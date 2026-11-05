'use client';

import React, { useState, useEffect, useRef } from 'react';
import { TabType, Tenant } from '@/types';
import { IndustryVerticalId } from '@/config/verticals/types';
import { getVerticalConfig, AVAILABLE_VERTICALS } from '@/config/verticals';
import {
  Sun,
  Moon,
  X,
  PanelLeftOpen,
  PanelLeftClose,
  Stethoscope,
  Scissors,
  Building2,
  Shuffle,
  Terminal,
  ChevronDown
} from 'lucide-react';

interface FloatingNavRailProps {
  isDarkMode: boolean;
  onToggleDarkMode: () => void;
  tenant: Tenant | null;
  activeTab: TabType;
  onTabChange: (tab: TabType) => void;
  activeVertical?: IndustryVerticalId;
  onVerticalChange?: (vertical: IndustryVerticalId) => void;
  dentalSubTab?: string;
  onDentalSubTabChange?: (subTab: string) => void;
  salonSubTab?: string;
  onSalonSubTabChange?: (subTab: string) => void;
  realEstateSubTab?: string;
  onRealEstateSubTabChange?: (subTab: string) => void;
  onSeedDemo: () => Promise<void>;
  isLoadingDemo: boolean;
  isMobileOpen: boolean;
  onCloseMobile: () => void;
  onOpenSystemLogs?: () => void;
}

const getVerticalIcon = (verticalId: string, className = "w-5 h-5") => {
  if (verticalId === 'salon') return <Scissors className={className} />;
  if (verticalId === 'real_estate') return <Building2 className={className} />;
  return <Stethoscope className={className} />;
};

export const FloatingNavRail: React.FC<FloatingNavRailProps> = ({
  isDarkMode,
  onToggleDarkMode,
  tenant,
  activeTab,
  onTabChange,
  activeVertical = 'dental',
  onVerticalChange,
  dentalSubTab = 'dashboard',
  onDentalSubTabChange,
  salonSubTab = 'dashboard',
  onSalonSubTabChange,
  realEstateSubTab = 'dashboard',
  onRealEstateSubTabChange,
  onSeedDemo,
  isLoadingDemo,
  isMobileOpen,
  onCloseMobile,
  onOpenSystemLogs
}) => {
  const [isExpanded, setIsExpanded] = useState(true);
  const desktopScrollRef = useRef<HTMLDivElement>(null);
  const [hasMoreBelow, setHasMoreBelow] = useState(false);
  const [hasMoreAbove, setHasMoreAbove] = useState(false);

  const currentVertical = getVerticalConfig(activeVertical);
  const currentPages = currentVertical.navPages;

  const nextVerticalIndex = (AVAILABLE_VERTICALS.findIndex(v => v === activeVertical) + 1) % AVAILABLE_VERTICALS.length;
  const nextVerticalId = AVAILABLE_VERTICALS[nextVerticalIndex];
  const nextVertical = getVerticalConfig(nextVerticalId);

  const checkScroll = () => {
    const el = desktopScrollRef.current;
    if (el) {
      const remainingBelow = el.scrollHeight - el.scrollTop - el.clientHeight;
      setHasMoreBelow(remainingBelow > 16);
      setHasMoreAbove(el.scrollTop > 16);
    }
  };

  useEffect(() => {
    checkScroll();
    const timer1 = setTimeout(checkScroll, 50);
    const timer2 = setTimeout(checkScroll, 200);
    const timer3 = setTimeout(checkScroll, 350);
    window.addEventListener('resize', checkScroll);
    return () => {
      clearTimeout(timer1);
      clearTimeout(timer2);
      clearTimeout(timer3);
      window.removeEventListener('resize', checkScroll);
    };
  }, [currentPages, isExpanded, activeVertical]);

  // Lock body scroll when mobile drawer is open
  useEffect(() => {
    if (isMobileOpen) {
      const originalOverflow = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
      return () => {
        document.body.style.overflow = originalOverflow;
      };
    }
  }, [isMobileOpen]);

  // Swipe-to-close touch gesture handling for mobile drawer
  const touchStartX = useRef<number | null>(null);
  const touchCurrentX = useRef<number | null>(null);

  const handleTouchStart = (e: React.TouchEvent) => {
    touchStartX.current = e.touches[0].clientX;
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    touchCurrentX.current = e.touches[0].clientX;
  };

  const handleTouchEnd = () => {
    if (touchStartX.current !== null && touchCurrentX.current !== null) {
      const deltaX = touchCurrentX.current - touchStartX.current;
      if (deltaX < -45) {
        onCloseMobile();
      }
    }
    touchStartX.current = null;
    touchCurrentX.current = null;
  };

  const handlePageClick = (pageId: string) => {
    onTabChange(currentVertical.tabKey);
    if (activeVertical === 'salon') {
      onSalonSubTabChange?.(pageId);
    } else if (activeVertical === 'real_estate') {
      onRealEstateSubTabChange?.(pageId);
    } else {
      onDentalSubTabChange?.(pageId);
    }
  };

  const isPageActive = (pageId: string) => {
    if (activeVertical === 'salon') {
      return activeTab === 'salon' && salonSubTab === pageId;
    }
    if (activeVertical === 'real_estate') {
      return activeTab === 'real_estate' && realEstateSubTab === pageId;
    }
    return activeTab === 'dental' && dentalSubTab === pageId;
  };

  const handleToggleVertical = () => {
    onVerticalChange?.(nextVertical.id);
    onTabChange(nextVertical.tabKey);
  };

  return (
    <>
      {/* Mobile Backdrop Modal */}
      {isMobileOpen && (
        <div
          onClick={onCloseMobile}
          className="lg:hidden fixed inset-0 bg-black/50 backdrop-blur-xs z-40 animate-in fade-in duration-200"
        />
      )}

      {/* Desktop Sidebar */}
      <aside
        className={`hidden lg:flex flex-col shrink-0 my-2.5 ml-2.5 mr-3 h-[calc(100vh-1.25rem)] max-h-[calc(100vh-1.25rem)] rounded-2xl transition-[width] duration-300 ease-in-out select-none border border-slate-200/80 dark:border-slate-800 ${
          isExpanded ? 'w-[260px] shadow-bento-lg' : 'w-[68px] shadow-bento'
        } ${isDarkMode ? 'bg-[#0f172a] text-slate-100' : 'bg-white text-slate-900'} relative overflow-hidden`}
      >
        {/* Top of Sidebar: Brand Squircle + Active Vertical Name */}
        <div className="h-13 px-2.5 flex items-center shrink-0 border-b border-slate-100 dark:border-slate-800/80">
          {!isExpanded ? (
            <button
              type="button"
              onClick={() => setIsExpanded(true)}
              className="w-9 h-9 mx-auto rounded-xl bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-300 hover:bg-teal-100 dark:hover:bg-teal-900 flex items-center justify-center shrink-0 border border-teal-200/80 dark:border-teal-800/80 transition shadow-2xs cursor-pointer group"
              title={`Expand Sidebar • ${currentVertical.displayName}`}
              aria-label="Expand sidebar"
            >
              <PanelLeftOpen className="w-4.5 h-4.5 text-teal-600 dark:text-teal-400" />
            </button>
          ) : (
            <div className="w-full flex items-center justify-between animate-in fade-in duration-200">
              <div className="flex items-center gap-2 min-w-0">
                <div className="w-8.5 h-8.5 rounded-xl bg-teal-600 text-white flex items-center justify-center shrink-0 shadow-xs">
                  {getVerticalIcon(activeVertical, "w-4.5 h-4.5")}
                </div>
                <div className="min-w-0">
                  <div className="font-extrabold text-xs tracking-tight text-slate-950 dark:text-white leading-tight truncate">
                    {currentVertical.displayName}
                  </div>
                  <div className="text-[10px] text-slate-400 dark:text-slate-500 truncate leading-tight">
                    {currentVertical.shortName}
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setIsExpanded(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
                title="Collapse Sidebar"
                aria-label="Collapse sidebar"
              >
                <PanelLeftClose className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>

        {/* Scrollable Navigation Body Wrapper */}
        <div className="relative flex-1 min-h-0 flex flex-col">
          {/* Subtle Top Gradient when scrolled down */}
          {hasMoreAbove && (
            <div className="absolute top-0 inset-x-0 h-3 bg-gradient-to-b from-white/90 dark:from-[#0f172a]/90 to-transparent pointer-events-none z-10" />
          )}

          {/* Scrollable Navigation Body */}
          <div
            ref={desktopScrollRef}
            onScroll={checkScroll}
            className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden p-2 space-y-2 overscroll-contain [scrollbar-width:thin] [scrollbar-color:rgba(148,163,184,0.5)_transparent] dark:[scrollbar-color:rgba(100,116,139,0.5)_transparent] [&::-webkit-scrollbar]:w-1.5 [&::-webkit-scrollbar-thumb]:bg-slate-300 dark:[&::-webkit-scrollbar-thumb]:bg-slate-700 hover:[&::-webkit-scrollbar-thumb]:bg-slate-400 dark:hover:[&::-webkit-scrollbar-thumb]:bg-slate-600 [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-track]:bg-transparent"
          >
            <div className="space-y-0.5">
              {isExpanded && (
                <div className="px-2 pt-0.5 pb-1 text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                  {currentVertical.navGroupTitle}
                </div>
              )}

              {currentPages.map(page => {
                const isActive = isPageActive(page.id);
                const tooltipText = page.badge
                  ? `${page.label} (${page.badge}) • ${page.sublabel}`
                  : `${page.label} • ${page.sublabel}`;

                return (
                  <button
                    key={page.id}
                    type="button"
                    onClick={() => handlePageClick(page.id)}
                    title={tooltipText}
                    className={`w-full flex items-center ${
                      isExpanded ? 'px-2.5 py-1.5' : 'justify-center p-1.5 w-9 h-9 mx-auto'
                    } rounded-xl transition cursor-pointer group relative text-left ${
                      isActive
                        ? 'bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white font-semibold shadow-2xs'
                        : 'hover:bg-slate-100/70 dark:hover:bg-slate-800/50 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    {/* Accent Indicator Line */}
                    {isActive && (
                      <span className="absolute left-0 top-1/2 -translate-y-1/2 w-1 h-4.5 bg-teal-600 dark:bg-teal-400 rounded-r-full" />
                    )}

                    {/* Icon */}
                    <div
                      className={`w-7.5 h-7.5 rounded-lg flex items-center justify-center shrink-0 transition relative ${
                        isActive
                          ? 'text-teal-600 dark:text-teal-400'
                          : 'text-slate-500 dark:text-slate-400 group-hover:text-slate-800 dark:group-hover:text-slate-200'
                      }`}
                    >
                      {page.icon}
                      {/* Badge indicator dot in collapsed mode */}
                      {!isExpanded && page.badge && (
                        <span className="absolute top-0.5 right-0.5 w-2 h-2 rounded-full bg-teal-500 ring-2 ring-white dark:ring-slate-900" />
                      )}
                    </div>

                    {/* Expanded Label */}
                    {isExpanded && (
                      <div className="ml-2 flex-1 min-w-0 flex items-center justify-between">
                        <div className="min-w-0">
                          <div className={`text-xs font-semibold truncate leading-tight ${
                            isActive ? 'text-slate-900 dark:text-white font-bold' : 'text-slate-700 dark:text-slate-300'
                          }`}>
                            {page.label}
                          </div>
                          <div className="text-[10px] truncate text-slate-400 dark:text-slate-500 leading-tight">
                            {page.sublabel}
                          </div>
                        </div>

                        {page.badge && (
                          <span
                            className={`text-[9px] font-semibold px-1.5 py-0.2 rounded-md ${
                              isActive
                                ? 'bg-teal-50 text-teal-700 dark:bg-teal-950/60 dark:text-teal-300 border border-teal-200/60 dark:border-teal-800/60'
                                : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 border border-slate-200/60 dark:border-slate-700/60'
                            }`}
                          >
                            {page.badge}
                          </span>
                        )}
                      </div>
                    )}
                  </button>
                );
              })}
            </div>

            {/* Section 2: System Governance & Logs */}
            <div className="space-y-0.5 pt-1.5 border-t border-slate-100 dark:border-slate-800/80">
              {isExpanded && (
                <div className="px-2 pt-0.5 pb-1 text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                  System Governance
                </div>
              )}

              <button
                type="button"
                onClick={onOpenSystemLogs}
                title="System Audit Logs • Milestones & Diagnostics (Live)"
                className={`w-full flex items-center ${
                  isExpanded ? 'px-2.5 py-1.5' : 'justify-center p-1.5 w-9 h-9 mx-auto'
                } rounded-xl transition cursor-pointer group relative text-left hover:bg-indigo-50/80 dark:hover:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300`}
              >
                <div className="w-7.5 h-7.5 rounded-lg flex items-center justify-center shrink-0 text-indigo-600 dark:text-indigo-400 group-hover:scale-105 transition">
                  <Terminal className="w-4 h-4" />
                </div>

                {/* Expanded Label */}
                {isExpanded && (
                  <div className="ml-2 flex-1 min-w-0 flex items-center justify-between">
                    <div className="min-w-0">
                      <div className="text-xs font-bold truncate text-indigo-950 dark:text-indigo-200 leading-tight">
                        Audit & System Logs
                      </div>
                      <div className="text-[10px] truncate text-indigo-600/80 dark:text-indigo-400 leading-tight">
                        Milestones & Diagnostics
                      </div>
                    </div>

                    <span className="text-[9px] font-semibold px-1.5 py-0.2 rounded-md bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200/60 dark:border-indigo-800/60">
                      Live
                    </span>
                  </div>
                )}
              </button>
            </div>
          </div>

          {/* Bottom Scroll Cue when more items exist below */}
          {hasMoreBelow && (
            <div className="absolute bottom-0 inset-x-0 pt-6 pb-1.5 bg-gradient-to-t from-white via-white/95 to-transparent dark:from-[#0f172a] dark:via-[#0f172a]/95 dark:to-transparent flex items-center justify-center pointer-events-none z-10 transition-all duration-200">
              {isExpanded ? (
                <button
                  type="button"
                  onClick={() => desktopScrollRef.current?.scrollBy({ top: 160, behavior: 'smooth' })}
                  className="pointer-events-auto flex items-center gap-1.5 px-3 py-1 rounded-full bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200/90 dark:border-slate-700 shadow-sm hover:shadow hover:text-slate-950 dark:hover:text-white hover:border-slate-300 dark:hover:border-slate-600 transition cursor-pointer active:scale-95"
                  title="Scroll down to view remaining operations"
                  aria-label="Scroll down to view remaining operations"
                >
                  <ChevronDown className="w-3.5 h-3.5 text-slate-400 dark:text-slate-400" />
                  <span className="text-[11px] font-semibold tracking-tight">Scroll for more</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => desktopScrollRef.current?.scrollBy({ top: 160, behavior: 'smooth' })}
                  className="pointer-events-auto w-7.5 h-7.5 rounded-full bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200/90 dark:border-slate-700 shadow-sm hover:shadow hover:text-slate-950 dark:hover:text-white hover:border-slate-300 dark:hover:border-slate-600 flex items-center justify-center transition cursor-pointer active:scale-95"
                  title="Scroll down to view remaining operations"
                  aria-label="Scroll down to view remaining operations"
                >
                  <ChevronDown className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          )}
        </div>

        {/* Bottom Switcher & Theme Control */}
        <div className="p-2 shrink-0 border-t border-slate-100 dark:border-slate-800/80 space-y-1">
          {/* Vertical Switcher Button */}
          <button
            type="button"
            onClick={handleToggleVertical}
            className={`w-full flex items-center ${
              isExpanded ? 'px-2.5 py-1.5' : 'justify-center p-1.5 w-9 h-9 mx-auto'
            } rounded-xl bg-amber-500/10 hover:bg-amber-500/20 text-amber-700 dark:text-amber-400 transition cursor-pointer group relative text-left`}
            title={`Switch Vertical • Current: ${currentVertical.displayName} (Click to switch to ${nextVertical.displayName})`}
          >
            <div className="w-7.5 h-7.5 rounded-lg bg-amber-500/20 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0 border border-amber-500/30">
              <Shuffle className="w-3.5 h-3.5" />
            </div>

            {isExpanded && (
              <div className="ml-2 flex-1 min-w-0">
                <div className="text-[11px] font-bold truncate leading-tight">Switch Vertical</div>
                <div className="text-[9px] text-amber-600/80 dark:text-amber-400/80 truncate leading-tight">
                  Current: {currentVertical.shortName}
                </div>
              </div>
            )}
          </button>

          {/* Theme Appearance Switcher */}
          <button
            type="button"
            onClick={onToggleDarkMode}
            className={`w-full flex items-center ${
              isExpanded ? 'px-2.5 py-1.5' : 'justify-center p-1.5 w-9 h-9 mx-auto'
            } rounded-xl hover:bg-slate-100/70 dark:hover:bg-slate-800/60 transition cursor-pointer group relative text-left`}
            title={isDarkMode ? 'Appearance • Switch to Clean Daylight' : 'Appearance • Switch to Night Charcoal'}
          >
            <div className="w-7.5 h-7.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-amber-500 dark:text-cyan-400 flex items-center justify-center shrink-0 border border-slate-200/60 dark:border-slate-700/60 transition shadow-2xs">
              {isDarkMode ? <Moon className="w-3.5 h-3.5 text-cyan-400" /> : <Sun className="w-3.5 h-3.5 text-amber-500" />}
            </div>

            {isExpanded && (
              <div className="ml-2 flex-1 min-w-0">
                <div className="text-[11px] font-bold text-slate-800 dark:text-slate-200 truncate leading-tight">Appearance</div>
                <div className="text-[9px] text-slate-400 truncate leading-tight">
                  {isDarkMode ? 'Night Charcoal' : 'Clean Daylight'}
                </div>
              </div>
            )}
          </button>
        </div>
      </aside>

      {/* Floating Drawer Sheet: Rectangular with small curved corners & fluid translateX */}
      <aside
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        className={`lg:hidden fixed inset-y-2 left-2 sm:inset-y-3 sm:left-3 w-[min(320px,calc(100vw-1.25rem))] bg-white/95 dark:bg-[#0f172a]/95 backdrop-blur-xl rounded-xl sm:rounded-2xl border border-slate-200/80 dark:border-slate-800/80 text-[#111b21] dark:text-slate-100 flex flex-col shadow-2xl z-50 overflow-hidden transition-all duration-300 ease-out transform ${
          isMobileOpen
            ? 'translate-x-0 opacity-100 pointer-events-auto'
            : '-translate-x-[110%] opacity-0 pointer-events-none'
        } motion-reduce:transition-none motion-reduce:transform-none`}
        role="dialog"
        aria-modal="true"
      >
        {/* Header */}
        <div className="h-14 sm:h-16 px-3.5 sm:px-4 flex items-center justify-between shrink-0 border-b border-slate-100 dark:border-slate-800/80 bg-slate-50/50 dark:bg-slate-900/50">
          <div className="flex items-center gap-2.5">
            <div className="w-8.5 h-8.5 rounded-xl bg-teal-600 text-white flex items-center justify-center shadow-xs">
              {getVerticalIcon(activeVertical, "w-4 h-4")}
            </div>
            <div>
              <div className="font-extrabold text-xs sm:text-sm text-slate-950 dark:text-white">
                {currentVertical.displayName}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onCloseMobile}
            className="p-1.5 rounded-lg hover:bg-slate-200/60 dark:hover:bg-slate-800 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 transition cursor-pointer active:scale-95"
            title="Close navigation"
            aria-label="Close navigation"
          >
            <X className="w-4.5 h-4.5" />
          </button>
        </div>

        {/* Scrollable Navigation Body */}
        <div className="flex-1 overflow-y-auto p-2.5 sm:p-3 space-y-2 sm:space-y-3 text-xs overscroll-contain">
          <div className="flex items-center justify-between px-2">
            <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
              {currentVertical.navGroupTitle}
            </span>
            <button
              type="button"
              onClick={handleToggleVertical}
              className="text-[10px] font-bold text-amber-600 dark:text-amber-400 flex items-center gap-1 bg-amber-500/10 px-2 py-0.5 rounded-lg"
            >
              <Shuffle className="w-3 h-3" />
              <span>Switch to {nextVertical.shortName}</span>
            </button>
          </div>

          {currentPages.map((page) => {
            const isActive = isPageActive(page.id);
            return (
              <button
                key={page.id}
                type="button"
                onClick={() => {
                  handlePageClick(page.id);
                  onCloseMobile();
                }}
                className={`w-full flex items-center justify-between p-2 sm:p-2.5 rounded-lg sm:rounded-xl transition text-left relative ${
                  isActive
                    ? 'bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white font-semibold shadow-2xs'
                    : 'hover:bg-slate-100 dark:hover:bg-slate-800/60 text-slate-600 dark:text-slate-400'
                }`}
              >
                {isActive && (
                  <span className="absolute left-0 top-1/2 -translate-y-1/2 w-1 h-5 bg-teal-600 dark:bg-teal-400 rounded-r-full" />
                )}
                <div className="flex items-center gap-2.5">
                  <div className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${
                    isActive
                      ? 'text-teal-600 dark:text-teal-400'
                      : 'text-slate-500 dark:text-slate-400'
                  }`}>
                    {page.icon}
                  </div>
                  <span className="text-xs">{page.label}</span>
                </div>
                {page.badge && (
                  <span className={`text-[9.5px] px-1.5 py-0.5 rounded-md ${
                    isActive
                      ? 'bg-teal-50 text-teal-700 dark:bg-teal-950/60 dark:text-teal-300 border border-teal-200/60'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-500'
                  }`}>
                    {page.badge}
                  </span>
                )}
              </button>
            );
          })}

          {/* Mobile Section: System Governance */}
          <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 px-2 pt-2 border-t border-slate-100 dark:border-slate-800">
            System Governance
          </div>
          <button
            type="button"
            onClick={() => {
              onOpenSystemLogs?.();
              onCloseMobile();
            }}
            className="w-full flex items-center justify-between p-2 sm:p-2.5 rounded-lg sm:rounded-xl transition text-left hover:bg-indigo-50 dark:hover:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300"
          >
            <div className="flex items-center gap-2.5">
              <div className="w-7 h-7 rounded-lg flex items-center justify-center shrink-0 text-indigo-600 dark:text-indigo-400">
                <Terminal className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="text-xs font-bold text-slate-900 dark:text-slate-100">Audit & System Logs</div>
                <div className="text-[10px] text-slate-400">Milestones & Diagnostics</div>
              </div>
            </div>
            <span className="text-[9.5px] font-bold px-1.5 py-0.5 rounded-md bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200/60">
              Live
            </span>
          </button>
        </div>

        {/* Footer controls on Mobile */}
        <div className="p-3 border-t border-slate-100 dark:border-slate-800/80 bg-slate-50/50 dark:bg-slate-900/50 shrink-0">
          <button
            type="button"
            onClick={onToggleDarkMode}
            className="w-full flex items-center justify-between p-2 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-bold transition"
          >
            <div className="flex items-center gap-2">
              {isDarkMode ? <Moon className="w-4 h-4 text-cyan-400" /> : <Sun className="w-4 h-4 text-amber-500" />}
              <span>{isDarkMode ? 'Night Charcoal Mode' : 'Clean Daylight Mode'}</span>
            </div>
            <span className="text-[10px] text-slate-400">Tap to toggle</span>
          </button>
        </div>
      </aside>
    </>
  );
};
