'use client';

import React, { useState, useEffect, useRef } from 'react';
import { TabType } from '@/types';
import { weddingConfig } from '@/config/verticals/weddingConfig';
import {
  X,
  PanelLeftOpen,
  PanelLeftClose,
  ChevronDown,
  Sparkles,
  LayoutGrid,
  MessageSquare,
  Megaphone,
  Users,
  FileText,
  Workflow,
  Plug,
} from 'lucide-react';
import styles from '@/components/layout/TahoeShell.module.css';

interface WeddingNavRailProps {
  isDarkMode: boolean;
  activeTab: TabType;
  onTabChange: (tab: TabType) => void;
  weddingSubTab: string;
  onWeddingSubTabChange: (subTab: string) => void;
  weddingHasActiveSlug: boolean;
  isWeddingHostLocked: boolean;
  isMobileOpen: boolean;
  onCloseMobile: () => void;
  onOpenEditWidgets: () => void;
  plannerLabel?: string;
}

export const WeddingNavRail: React.FC<WeddingNavRailProps> = ({
  isDarkMode,
  activeTab,
  onTabChange,
  weddingSubTab,
  onWeddingSubTabChange,
  weddingHasActiveSlug,
  isWeddingHostLocked,
  isMobileOpen,
  onCloseMobile,
  onOpenEditWidgets,
  plannerLabel,
}) => {
  const [isExpanded, setIsExpanded] = useState(true);
  const desktopScrollRef = useRef<HTMLDivElement>(null);
  const [hasVerticalOverflow, setHasVerticalOverflow] = useState(false);
  const [hasMoreBelow, setHasMoreBelow] = useState(false);
  const asideRef = useRef<HTMLElement>(null);
  const [hoverTooltip, setHoverTooltip] = useState<{ label: string; top: number } | null>(null);

  const [agencyName, setAgencyName] = useState<string>(() => {
    if (typeof window === 'undefined') return weddingConfig.displayName;
    try {
      return (window.localStorage.getItem('tharo_wedding_agency_name') || '').trim() || weddingConfig.displayName;
    } catch {
      return weddingConfig.displayName;
    }
  });

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const syncAgencyName = (ev?: Event) => {
      const detailName = (ev as CustomEvent<{ name?: string }> | undefined)?.detail?.name;
      if (typeof detailName === 'string' && detailName.trim()) {
        setAgencyName(detailName.trim());
        return;
      }
      try {
        const stored = (window.localStorage.getItem('tharo_wedding_agency_name') || '').trim();
        if (stored) setAgencyName(stored);
      } catch {}
    };
    syncAgencyName();
    window.addEventListener('tharo:wedding-agency-updated', syncAgencyName);
    return () => window.removeEventListener('tharo:wedding-agency-updated', syncAgencyName);
  }, []);

  useEffect(() => {
    queueMicrotask(() => {
      try {
        const saved = localStorage.getItem('tharo_features_expanded');
        if (saved === 'false') setIsExpanded(false);
      } catch {}
    });
  }, []);

  const toggleExpanded = (next: boolean) => {
    setHoverTooltip(null);
    setIsExpanded(next);
    try {
      localStorage.setItem('tharo_features_expanded', String(next));
    } catch {}
  };

  const navGroups = React.useMemo(() => {
    const pageMap = new Map(weddingConfig.navPages.map((p) => [p.id, p]));
    const assigned = new Set<string>();
    const groups = (weddingConfig.navGroups || [])
      .map((g) => {
        const items = g.pageIds
          .map((pid) => {
            const found = pageMap.get(pid);
            if (found) assigned.add(pid);
            return found;
          })
          .filter((p): p is NonNullable<typeof p> => Boolean(p));
        return { id: g.id, label: g.label, items };
      })
      .filter((g) => g.items.length > 0);
    const extras = weddingConfig.navPages.filter((p) => !assigned.has(p.id));
    if (extras.length > 0) {
      groups.push({ id: 'more', label: 'More', items: extras });
    }
    return groups;
  }, []);

  const handleShowTooltip = (label: string, el: HTMLElement) => {
    if (isExpanded) return;
    const buttonRect = el.getBoundingClientRect();
    const asideRect = asideRef.current?.getBoundingClientRect();
    const asideTop = asideRect ? asideRect.top : 0;
    setHoverTooltip({
      label,
      top: buttonRect.top - asideTop + buttonRect.height / 2,
    });
  };

  const checkScroll = () => {
    const el = desktopScrollRef.current;
    if (el) {
      const remainingBelow = el.scrollHeight - el.scrollTop - el.clientHeight;
      setHasVerticalOverflow(el.scrollHeight > el.clientHeight + 8);
      setHasMoreBelow(remainingBelow > 16);
    }
  };

  useEffect(() => {
    checkScroll();
    const timer = setTimeout(checkScroll, 220);
    window.addEventListener('resize', checkScroll);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('resize', checkScroll);
    };
  }, [isExpanded]);

  useEffect(() => {
    if (!isMobileOpen) return;
    const originalOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = originalOverflow;
    };
  }, [isMobileOpen]);

  const touchStartX = useRef<number | null>(null);
  const touchStartY = useRef<number | null>(null);
  const touchCurrentX = useRef<number | null>(null);
  const touchCurrentY = useRef<number | null>(null);

  const isPageActive = (pageId: string) => {
    if (activeTab === 'wedding_os') return weddingSubTab === pageId;
    if (activeTab === 'templates' && pageId === 'setup_templates') return true;
    return false;
  };

  const handlePageClick = (pageId: string, requiresActiveWedding?: boolean) => {
    setHoverTooltip(null);
    if (!weddingHasActiveSlug && requiresActiveWedding) return;
    onTabChange('wedding_os');
    onWeddingSubTabChange(pageId);
  };

  const studioSubtitle = isWeddingHostLocked ? 'Host Portal' : 'Event Planner Studio';

  const renderDesktopNavItem = (page: (typeof weddingConfig.navPages)[number]) => {
    const isActive = isPageActive(page.id);
    const isLocked = Boolean(!weddingHasActiveSlug && page.requiresActiveWedding);
    const tooltipText = isLocked
      ? `${page.label} — Select a wedding from All Weddings to unlock`
      : page.label;
    return (
      <div key={page.id} className="relative">
        <button
          type="button"
          disabled={isLocked}
          aria-disabled={isLocked || undefined}
          onClick={() => {
            if (!isLocked) handlePageClick(page.id, page.requiresActiveWedding);
          }}
          onMouseEnter={(e) => handleShowTooltip(tooltipText, e.currentTarget)}
          onMouseLeave={() => setHoverTooltip(null)}
          onFocus={(e) => {
            if (e.currentTarget.matches(':focus-visible')) {
              handleShowTooltip(tooltipText, e.currentTarget);
            }
          }}
          onBlur={() => setHoverTooltip(null)}
          aria-label={!isExpanded ? tooltipText : undefined}
          aria-current={isActive ? 'page' : undefined}
          data-no-tahoe-pill="true"
          className={`salon-tahoe-nav-item ${isActive ? 'salon-nav-selected font-semibold' : ''} ${
            isLocked ? 'opacity-45 cursor-not-allowed' : 'cursor-pointer'
          } group w-full flex items-center ${
            isExpanded ? 'px-2.5 py-1.5 gap-2.5' : 'justify-center w-9 h-9 mx-auto'
          } rounded-xl border relative text-left`}
        >
          <span
            className={`w-5 h-5 flex items-center justify-center shrink-0 transition-colors ${
              isActive
                ? 'text-current'
                : 'text-slate-500 dark:text-zinc-400 group-hover:text-slate-950 dark:group-hover:text-zinc-100'
            }`}
          >
            {page.icon}
          </span>

          {isExpanded && (
            <div className="flex-1 min-w-0 flex items-center justify-between gap-2">
              <div className="text-[0.78125rem] leading-snug whitespace-normal break-words">
                {page.label}
              </div>
              {page.badge && (
                <span className="text-[0.6875rem] font-medium shrink-0 tabular-nums text-slate-500 dark:text-zinc-400">
                  {page.badge}
                </span>
              )}
            </div>
          )}
        </button>
      </div>
    );
  };

  const renderMobileNavItem = (page: (typeof weddingConfig.navPages)[number]) => {
    const isActive = isPageActive(page.id);
    const isLocked = Boolean(!weddingHasActiveSlug && page.requiresActiveWedding);
    return (
      <button
        key={page.id}
        type="button"
        disabled={isLocked}
        aria-disabled={isLocked || undefined}
        title={isLocked ? 'Select a wedding from All Weddings to unlock' : undefined}
        onClick={() => {
          if (isLocked) return;
          handlePageClick(page.id, page.requiresActiveWedding);
          onCloseMobile();
        }}
        className={`salon-tahoe-nav-item ${isActive ? 'salon-nav-selected font-semibold' : ''} ${
          isLocked ? 'opacity-45 cursor-not-allowed' : 'cursor-pointer'
        } group w-full flex items-center justify-between px-2.5 py-2 rounded-xl border text-left relative`}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <span
            className={
              isActive
                ? 'text-current'
                : 'text-slate-500 dark:text-zinc-400 group-hover:text-slate-950 dark:group-hover:text-zinc-100'
            }
          >
            {page.icon}
          </span>
          <span className="text-[13px] leading-snug whitespace-normal break-words">{page.label}</span>
        </div>
        {page.badge && (
          <span className="text-[11px] font-medium shrink-0 text-slate-500 dark:text-zinc-400">
            {page.badge}
          </span>
        )}
      </button>
    );
  };

  return (
    <>
      {isMobileOpen && (
        <div
          onClick={onCloseMobile}
          aria-hidden="true"
          className="lg:hidden fixed inset-0 bg-black/25 z-40"
        />
      )}

      <aside
        ref={asideRef}
        aria-label="Event Planner OS Features"
        data-testid="features-drawer"
        data-expanded={isExpanded ? 'true' : 'false'}
        className={`hidden lg:flex flex-col shrink-0 h-full select-none z-20 relative ${
          isExpanded ? 'w-[224px]' : 'w-[56px]'
        } ${isDarkMode ? styles.featuresRailDark : styles.featuresRailLight}`}
      >
        <div className="h-[46px] px-2.5 flex items-center justify-between shrink-0 border-b border-slate-200/70 dark:border-white/8">
          {!isExpanded ? (
            <div className="w-full flex justify-center">
              <button
                type="button"
                onClick={() => toggleExpanded(true)}
                onMouseEnter={(e) => handleShowTooltip('Toggle Sidebar', e.currentTarget)}
                onMouseLeave={() => setHoverTooltip(null)}
                aria-label="Toggle Sidebar"
                data-no-tahoe-pill="true"
                data-testid="features-collapse-toggle"
                className="w-9 h-9 rounded-xl bg-emerald-500/12 dark:bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center transition-colors cursor-pointer group"
              >
                <span className="group-hover:hidden flex items-center justify-center">
                  <Sparkles className="w-4 h-4" />
                </span>
                <PanelLeftOpen className="w-4 h-4 hidden group-hover:block" />
              </button>
            </div>
          ) : (
            <div className="w-full flex items-center justify-between gap-2 min-w-0">
              <div className="flex items-center gap-2 min-w-0">
                <div className="w-7 h-7 rounded-lg bg-emerald-500/12 dark:bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                  <Sparkles className="w-4 h-4" />
                </div>
                <div className="min-w-0 flex-1">
                  <div
                    className="text-[13px] font-semibold text-slate-900 dark:text-zinc-100 leading-tight truncate"
                    title={agencyName}
                  >
                    {agencyName}
                  </div>
                  <div
                    className="text-[11px] font-normal text-slate-500 dark:text-zinc-400 leading-tight truncate mt-0.5"
                    title={studioSubtitle}
                  >
                    {studioSubtitle}
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => toggleExpanded(false)}
                aria-label="Collapse features drawer"
                title="Collapse features drawer"
                data-testid="features-collapse-toggle"
                className="w-7 h-7 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-800 dark:text-zinc-400 dark:hover:text-zinc-100 hover:bg-slate-900/5 dark:hover:bg-white/8 transition-colors cursor-pointer shrink-0"
              >
                <PanelLeftClose className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>

        <div
          ref={desktopScrollRef}
          onScroll={() => {
            checkScroll();
            if (hoverTooltip) setHoverTooltip(null);
          }}
          className={`flex-1 min-h-0 overflow-y-auto overflow-x-visible py-2 px-1.5 space-y-0.5 overscroll-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden ${
            hasVerticalOverflow ? styles.scrollEdgeMask : ''
          }`}
        >
          {isExpanded
            ? navGroups.map((group, groupIdx) => (
                <div key={group.id} className="space-y-0.5">
                  {groupIdx > 0 && (
                    <div
                      className="mx-2.5 my-2 border-t border-slate-900/[0.075] dark:border-white/[0.08]"
                      aria-hidden="true"
                    />
                  )}
                  <div className="px-2.5 pt-0.5 pb-1 text-[11px] font-semibold tracking-normal text-slate-400/95 dark:text-zinc-500">
                    {group.label}
                  </div>
                  {group.items.map(renderDesktopNavItem)}
                </div>
              ))
            : navGroups.map((group, groupIdx) => (
                <div key={group.id} className="space-y-0.5">
                  {groupIdx > 0 && (
                    <div
                      className="w-5 mx-auto my-1.5 border-t border-slate-900/[0.09] dark:border-white/[0.1]"
                      aria-hidden="true"
                    />
                  )}
                  {group.items.map(renderDesktopNavItem)}
                </div>
              ))}
        </div>

        {hasMoreBelow && (
          <div className="absolute bottom-2 inset-x-0 flex items-center justify-center pointer-events-none z-10">
            <button
              type="button"
              onClick={() => desktopScrollRef.current?.scrollBy({ top: 160, behavior: 'smooth' })}
              className={`pointer-events-auto flex items-center gap-1.5 ${
                isExpanded ? 'px-3 py-1' : 'w-7.5 h-7.5 justify-center'
              } rounded-full bg-white dark:bg-[#1e1e24] text-slate-700 dark:text-zinc-200 border border-slate-200/90 dark:border-white/15 shadow-sm hover:shadow hover:text-slate-950 dark:hover:text-white transition cursor-pointer active:scale-95`}
              aria-label="Scroll down to view remaining operations"
            >
              <ChevronDown className="w-3.5 h-3.5 text-slate-400 dark:text-zinc-400" />
              {isExpanded && <span className="text-[11px] font-semibold tracking-tight">Scroll for more</span>}
            </button>
          </div>
        )}

        {!isExpanded && hoverTooltip && (
          <div
            role="tooltip"
            style={{ top: `${hoverTooltip.top}px` }}
            className={isDarkMode ? styles.floatingTooltipPillDark : styles.floatingTooltipPillLight}
          >
            {hoverTooltip.label}
          </div>
        )}
      </aside>

      <aside
        onTouchStart={(e) => {
          touchStartX.current = e.touches[0].clientX;
          touchStartY.current = e.touches[0].clientY;
          touchCurrentX.current = e.touches[0].clientX;
          touchCurrentY.current = e.touches[0].clientY;
        }}
        onTouchMove={(e) => {
          touchCurrentX.current = e.touches[0].clientX;
          touchCurrentY.current = e.touches[0].clientY;
        }}
        onTouchEnd={() => {
          if (
            touchStartX.current !== null &&
            touchCurrentX.current !== null &&
            touchStartY.current !== null &&
            touchCurrentY.current !== null
          ) {
            const dx = touchCurrentX.current - touchStartX.current;
            const dy = touchCurrentY.current - touchStartY.current;
            if (dx < -48 && Math.abs(dx) > Math.abs(dy) * 1.2) onCloseMobile();
          }
          touchStartX.current = null;
          touchStartY.current = null;
          touchCurrentX.current = null;
          touchCurrentY.current = null;
        }}
        className={`lg:hidden fixed top-[max(0.5rem,env(safe-area-inset-top))] bottom-[max(0.5rem,env(safe-area-inset-bottom),var(--keyboard-inset,0px))] left-[max(0.5rem,env(safe-area-inset-left))] w-[min(320px,calc(100vw-1rem))] bg-white/95 dark:bg-[#121216]/95 backdrop-blur-2xl border border-slate-200/80 dark:border-white/10 rounded-2xl text-slate-900 dark:text-zinc-100 flex flex-col shadow-2xl z-[125] overflow-hidden transition-transform duration-250 ease-out ${
          isMobileOpen ? 'translate-x-0 pointer-events-auto' : '-translate-x-[112%] pointer-events-none'
        } motion-reduce:transition-none`}
        role="dialog"
        aria-modal="true"
        aria-label="Mobile Wedding Studio Navigation"
      >
        <div className="h-13 px-3.5 flex items-center justify-between shrink-0 border-b border-slate-200/70 dark:border-white/10">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-emerald-500/12 dark:bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
              <Sparkles className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="font-semibold text-[13px] text-slate-900 dark:text-white leading-tight truncate">
                {agencyName}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-zinc-400 leading-tight truncate">
                {plannerLabel || studioSubtitle}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onCloseMobile}
            className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/10 transition cursor-pointer"
            aria-label="Close navigation"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-3 space-y-3 text-xs overscroll-contain">
          <div className="space-y-0.5">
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
                {group.items.map(renderMobileNavItem)}
              </div>
            ))}
          </div>

          <div className="space-y-0.5 pt-2 border-t border-slate-900/[0.075] dark:border-white/[0.08]">
            <div className="px-2 pb-1 text-[11px] font-semibold tracking-normal text-slate-400/95 dark:text-zinc-500">
              Communication &amp; Studio
            </div>
            {(
              [
                {
                  id: 'chats',
                  label: 'WhatsApp Chats',
                  icon: <MessageSquare className="w-4 h-4" />,
                  locked: false,
                },
                {
                  id: 'broadcast',
                  label: 'Broadcast',
                  icon: <Megaphone className="w-4 h-4" />,
                  locked: !weddingHasActiveSlug,
                },
                {
                  id: 'contacts',
                  label: 'Contacts',
                  icon: <Users className="w-4 h-4" />,
                  locked: false,
                },
                {
                  id: 'templates',
                  label: 'Templates',
                  icon: <FileText className="w-4 h-4" />,
                  locked: false,
                },
                {
                  id: 'automation',
                  label: 'Automate',
                  icon: <Workflow className="w-4 h-4" />,
                  locked: !weddingHasActiveSlug,
                },
                {
                  id: 'connectors',
                  label: 'Connectors',
                  icon: <Plug className="w-4 h-4" />,
                  locked: false,
                },
                {
                  id: 'suggestions',
                  label: 'Suggestions',
                  icon: <Sparkles className="w-4 h-4" />,
                  locked: false,
                },
              ] as Array<{ id: TabType; label: string; icon: React.ReactNode; locked: boolean }>
            ).map((item) => {
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  disabled={item.locked}
                  aria-disabled={item.locked || undefined}
                  onClick={() => {
                    if (item.locked) return;
                    onTabChange(item.id);
                    onCloseMobile();
                  }}
                  className={`salon-tahoe-nav-item ${isActive ? 'salon-nav-selected font-semibold' : ''} ${
                    item.locked ? 'opacity-45 cursor-not-allowed' : 'cursor-pointer'
                  } group w-full flex items-center justify-between px-2.5 py-2 rounded-xl border text-left relative`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className={
                        isActive
                          ? 'text-current'
                          : 'text-slate-500 dark:text-zinc-400 group-hover:text-slate-950 dark:group-hover:text-zinc-100'
                      }
                    >
                      {item.icon}
                    </span>
                    <span className="text-[13px] leading-snug whitespace-normal break-words">
                      {item.label}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        <div className="p-2.5 pb-[max(0.75rem,env(safe-area-inset-bottom))] border-t border-slate-200/70 dark:border-white/8 shrink-0">
          <button
            type="button"
            onClick={() => {
              onOpenEditWidgets();
              onCloseMobile();
            }}
            className="w-full flex items-center justify-center gap-2 min-h-[44px] py-2 rounded-xl bg-slate-100 hover:bg-slate-200/80 dark:bg-white/8 dark:hover:bg-white/12 text-slate-800 dark:text-zinc-100 text-xs font-semibold cursor-pointer transition-colors"
          >
            <LayoutGrid className="w-4 h-4 text-[#008069] dark:text-emerald-400 shrink-0" />
            <span>Edit Widgets</span>
          </button>
        </div>
      </aside>
    </>
  );
};
