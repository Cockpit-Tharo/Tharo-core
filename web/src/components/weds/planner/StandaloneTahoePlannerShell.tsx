'use client';

import React, { useEffect, useState } from 'react';
import { MotionConfig } from 'framer-motion';
import { Moon, Search, Sun } from 'lucide-react';
import { BranchProvider } from '@/context/BranchContext';
import { TahoeDelegatedTooltips } from '@/components/shared/TahoeHoverPill';
import { CommandSearchModal } from '@/components/layout/CommandSearchModal';
import { WeddingPlannerHubView } from './WeddingPlannerHubView';

interface StandaloneTahoePlannerShellProps {
  host: string;
  initialSlug?: string;
  initialSubTab?: string;
}

export function StandaloneTahoePlannerShell({
  host,
  initialSlug,
  initialSubTab = 'dashboard',
}: StandaloneTahoePlannerShellProps) {
  const [subTab, setSubTab] = useState<string>(initialSubTab);
  const [isDarkMode, setIsDarkMode] = useState(false);
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [searchAnchorEl, setSearchAnchorEl] = useState<HTMLButtonElement | null>(null);

  useEffect(() => {
    try {
      const saved = localStorage.getItem('tharo_theme');
      const dark =
        saved === 'dark' || (!saved && window.matchMedia('(prefers-color-scheme: dark)').matches);
      setIsDarkMode(dark);
      document.documentElement.classList.toggle('dark', dark);
    } catch {
      // Safe fallback
    }
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setIsSearchOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const toggleTheme = () => {
    const next = !isDarkMode;
    setIsDarkMode(next);
    try {
      document.documentElement.classList.toggle('dark', next);
      localStorage.setItem('tharo_theme', next ? 'dark' : 'light');
    } catch {}
  };

  return (
    <MotionConfig reducedMotion="user">
      <BranchProvider>
        <div
          id="tharo-bento-viewport"
          className={`flex flex-col h-[100dvh] w-full overflow-hidden font-sans antialiased ${
            isDarkMode ? 'dark bg-[#0a0a0c] text-zinc-100' : 'bg-[#f8fafc] text-slate-900'
          }`}
        >
          {/* Minimal 44px Subdomain Top Bar for Independent `weds.tharo.tech` Deployment */}
          <div className="shrink-0 h-11 px-3.5 border-b border-slate-200/80 dark:border-white/[0.08] bg-white/85 dark:bg-[#121216]/90 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <span className="text-xs font-semibold tracking-tight text-slate-900 dark:text-white">
                Tharo Event Planner OS
              </span>
              {initialSlug && (
                <span className="text-[11px] font-mono text-slate-500 dark:text-zinc-400 truncate">
                  /{initialSlug}
                </span>
              )}
            </div>
            <div className="flex items-center gap-1.5">
              <button
                ref={setSearchAnchorEl}
                type="button"
                onClick={() => setIsSearchOpen((prev) => !prev)}
                aria-label="Search wedding workspace (⌘K)"
                data-tahoe-tooltip="Search Wedding Workspace"
                className="h-7 px-2.5 rounded-lg border border-slate-200/85 dark:border-white/10 bg-white dark:bg-white/[0.06] text-slate-600 dark:text-zinc-300 inline-flex items-center gap-1.5 text-[11px] font-semibold cursor-pointer"
              >
                <Search className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Search</span>
              </button>
              <CommandSearchModal
                isOpen={isSearchOpen}
                onClose={() => setIsSearchOpen(false)}
                tenant={null}
                activeVertical="wedding_os"
                isDarkMode={isDarkMode}
                anchorEl={searchAnchorEl}
                onTabChange={(tab) => {
                  if (tab === 'broadcast' || tab === 'templates') setSubTab('wedding_comms');
                  else if (tab === 'chats') setSubTab('triage');
                  else if (tab === 'automation' || tab === 'connectors') setSubTab('live_control');
                  else setSubTab('dashboard');
                }}
                onNavigateSubTab={(_, targetSubTab) => setSubTab(targetSubTab)}
                onSeedDemo={async () => {}}
              />
              <button
                type="button"
                onClick={toggleTheme}
                aria-label="Toggle appearance"
                data-tahoe-tooltip={isDarkMode ? 'Switch to Daylight' : 'Switch to Obsidian Dark'}
                className="h-7 w-7 rounded-lg border border-slate-200/85 dark:border-white/10 bg-white dark:bg-white/[0.06] text-slate-600 dark:text-zinc-300 inline-flex items-center justify-center cursor-pointer"
              >
                {isDarkMode ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
              </button>
            </div>
          </div>

          <main className="flex-1 min-h-0 flex overflow-hidden">
            <WeddingPlannerHubView
              isDarkMode={isDarkMode}
              controlledSubTab={subTab}
              onSubTabChange={setSubTab}
              initialSlug={initialSlug}
              standaloneMode
              host={host}
            />
          </main>
          <TahoeDelegatedTooltips />
        </div>
      </BranchProvider>
    </MotionConfig>
  );
}
