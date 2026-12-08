'use client';

import React, { useEffect, useRef, useState } from 'react';
import { MotionConfig } from 'framer-motion';
import { Menu, Moon, Search, Sparkles, Sun, X } from 'lucide-react';
import { BranchProvider } from '@/context/BranchContext';
import { TahoeDelegatedTooltips } from '@/components/shared/TahoeHoverPill';
import { CommandSearchModal } from '@/components/layout/CommandSearchModal';
import { weddingConfig } from '@/config/verticals/weddingConfig';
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
  const [isMobileNavOpen, setIsMobileNavOpen] = useState(false);
  const [searchAnchorEl, setSearchAnchorEl] = useState<HTMLButtonElement | null>(null);
  const touchStartX = useRef<number | null>(null);
  const touchCurrentX = useRef<number | null>(null);

  const navGroups = React.useMemo(() => {
    const pageMap = new Map(weddingConfig.navPages.map((p) => [p.id, p]));
    return (weddingConfig.navGroups || []).map((g) => ({
      id: g.id,
      label: g.label,
      items: g.pageIds
        .map((pid) => pageMap.get(pid))
        .filter((p): p is NonNullable<typeof p> => Boolean(p)),
    }));
  }, []);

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
      } else if (e.key === 'Escape' && isMobileNavOpen) {
        setIsMobileNavOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isMobileNavOpen]);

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
          <div className="shrink-0 h-11 px-3 sm:px-3.5 border-b border-slate-200/80 dark:border-white/[0.08] bg-white/85 dark:bg-[#121216]/90 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <button
                type="button"
                onClick={() => setIsMobileNavOpen(true)}
                aria-label="Open planner operations menu"
                data-tahoe-tooltip="Operations Menu"
                className="h-8 w-8 rounded-lg border border-slate-200/85 dark:border-white/10 bg-white dark:bg-white/[0.06] text-slate-700 dark:text-zinc-200 inline-flex items-center justify-center cursor-pointer shrink-0 hover:bg-slate-100 dark:hover:bg-white/10 transition"
              >
                <Menu className="w-4 h-4" />
              </button>
              <span className="text-xs font-semibold tracking-tight text-slate-900 dark:text-white truncate">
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
                  else if (tab === 'contacts') setSubTab('households');
                  else if (tab === 'chats') setSubTab('triage');
                  else if (tab === 'automation' || tab === 'connectors') setSubTab('wedding_setup');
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

          {/* Left-Side Slide-Over Operations Drawer */}
          {isMobileNavOpen && (
            <div
              onClick={() => setIsMobileNavOpen(false)}
              aria-hidden="true"
              className="fixed inset-0 z-40 bg-black/[0.12] transition-opacity"
            />
          )}
          <aside
            onTouchStart={(e) => {
              touchStartX.current = e.touches[0].clientX;
            }}
            onTouchMove={(e) => {
              touchCurrentX.current = e.touches[0].clientX;
            }}
            onTouchEnd={() => {
              if (
                touchStartX.current !== null &&
                touchCurrentX.current !== null &&
                touchCurrentX.current - touchStartX.current < -45
              ) {
                setIsMobileNavOpen(false);
              }
              touchStartX.current = null;
              touchCurrentX.current = null;
            }}
            className={`fixed inset-y-2 left-2 w-[min(320px,calc(100vw-1rem))] bg-white/95 dark:bg-[#121216]/95 backdrop-blur-2xl border border-slate-200/80 dark:border-white/10 rounded-2xl text-slate-900 dark:text-zinc-100 flex flex-col shadow-2xl z-50 overflow-hidden transition-transform duration-200 ease-out ${
              isMobileNavOpen ? 'translate-x-0 pointer-events-auto' : '-translate-x-[112%] pointer-events-none'
            } motion-reduce:transition-none`}
            role="dialog"
            aria-modal="true"
            aria-label="Planner Operations Navigation"
          >
            <div className="h-13 px-3.5 flex items-center justify-between shrink-0 border-b border-slate-200/70 dark:border-white/10">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-xl bg-emerald-500/12 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                  <Sparkles className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <div className="font-semibold text-[13px] text-slate-900 dark:text-white leading-tight truncate">
                    Event Planner OS
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-zinc-400 leading-tight truncate">
                    {initialSlug ? `/${initialSlug}` : 'Operations & Hospitality'}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsMobileNavOpen(false)}
                aria-label="Close operations menu"
                className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/10 transition cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <nav
              aria-label="Event Planner Operations"
              className="flex-1 overflow-y-auto p-3 space-y-3 text-xs overscroll-contain scrollbar-none"
            >
              {navGroups.map((group, groupIdx) => (
                <div key={group.id} className="space-y-0.5">
                  {groupIdx > 0 && (
                    <div
                      className="mx-2 my-2 border-t border-slate-900/[0.075] dark:border-white/[0.08]"
                      aria-hidden="true"
                    />
                  )}
                  <div className="px-2 pb-1 text-[11px] font-semibold tracking-normal text-slate-400/95 dark:text-zinc-500">
                    {group.label}
                  </div>
                  {group.items.map((page) => {
                    const isActive = subTab === page.id;
                    return (
                      <button
                        key={page.id}
                        type="button"
                        onClick={() => {
                          setSubTab(page.id);
                          setIsMobileNavOpen(false);
                        }}
                        aria-current={isActive ? 'page' : undefined}
                        className={`w-full flex items-center px-2.5 py-2 gap-2.5 rounded-xl border transition-colors duration-150 cursor-pointer text-left ${
                          isActive
                            ? 'bg-emerald-500/10 border-emerald-600/20 text-emerald-900 dark:bg-emerald-500/15 dark:border-emerald-400/25 dark:text-emerald-100 font-semibold'
                            : 'border-transparent hover:bg-slate-900/5 dark:hover:bg-white/6 text-slate-700 dark:text-zinc-300'
                        }`}
                      >
                        <span
                          className={`w-5 h-5 flex items-center justify-center shrink-0 ${
                            isActive ? 'text-emerald-700 dark:text-emerald-400' : 'text-slate-500 dark:text-zinc-400'
                          }`}
                        >
                          {page.icon}
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="text-[12.5px] leading-tight whitespace-normal break-words">
                            {page.label}
                          </div>
                          {page.sublabel && (
                            <div className="text-[10.5px] opacity-70 leading-snug whitespace-normal break-words mt-0.5">
                              {page.sublabel}
                            </div>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              ))}
            </nav>
          </aside>

          <TahoeDelegatedTooltips />
        </div>
      </BranchProvider>
    </MotionConfig>
  );
}
