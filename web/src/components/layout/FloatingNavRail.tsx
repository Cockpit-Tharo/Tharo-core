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
  HardHat,
  Search,
  ChevronsUpDown,
  Check,
  Terminal,
  ChevronDown,
  Layers,
  ArrowRight,
  LayoutGrid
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
  developerSubTab?: string;
  onDeveloperSubTabChange?: (subTab: string) => void;
  brokerSubTab?: string;
  onBrokerSubTabChange?: (subTab: string) => void;
  onSeedDemo: () => Promise<void>;
  isLoadingDemo: boolean;
  isMobileOpen: boolean;
  onCloseMobile: () => void;
  onOpenSystemLogs?: () => void;
  onOpenEditWidgets?: () => void;
}

interface OSDefinition {
  id: IndustryVerticalId;
  tabKey: TabType;
  name: string;
  shortName: string;
  tagline: string;
  badge?: string;
  accentBg: string;
  accentBorder: string;
  accentText: string;
  accentBadge: string;
  icon: (cls?: string) => React.ReactNode;
  keywords: string[];
}

export const OS_SWITCH_ORDER: IndustryVerticalId[] = [
  'developer_os',
  'broker_os',
  'dental',
  'salon'
];

const OS_CATALOG: OSDefinition[] = [
  {
    id: 'developer_os',
    tabKey: 'developer_os',
    name: 'Developer OS',
    shortName: 'Developer',
    tagline: 'Real Estate Developers, Builders & Infrastructure',
    badge: 'Builder',
    accentBg: 'bg-blue-500/10 hover:bg-blue-500/20',
    accentBorder: 'border-blue-500/30',
    accentText: 'text-blue-600 dark:text-blue-400',
    accentBadge: 'bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300 border-blue-200/60',
    icon: (cls = "w-4 h-4") => <HardHat className={cls} />,
    keywords: ['developer', 'builder', 'infrastructure', 'projects', 'towers', 'inventory', 'construction', 'rera', 'fsi', 'stacking', 'cost sheet', 'gdv', 'society', 'land']
  },
  {
    id: 'broker_os',
    tabKey: 'broker_os',
    name: 'Broker OS',
    shortName: 'Broker',
    tagline: 'Real Estate Brokerage, Agencies & Mandates',
    badge: 'Agency',
    accentBg: 'bg-amber-500/10 hover:bg-amber-500/20',
    accentBorder: 'border-amber-500/30',
    accentText: 'text-amber-600 dark:text-amber-400',
    accentBadge: 'bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300 border-amber-200/60',
    icon: (cls = "w-4 h-4") => <Building2 className={cls} />,
    keywords: ['broker', 'brokerage', 'agency', 'realty', 'listings', 'resale', 'buyers', 'tenants', 'viewing', 'site visit', 'commissions', 'splits', 'rental', 'portals', 'mandate']
  },
  {
    id: 'dental',
    tabKey: 'dental',
    name: 'Clinic OS',
    shortName: 'Clinic',
    tagline: 'Dental Clinics, Practices & Healthcare Chains',
    badge: 'Healthcare',
    accentBg: 'bg-teal-500/10 hover:bg-teal-500/20',
    accentBorder: 'border-teal-500/30',
    accentText: 'text-teal-600 dark:text-teal-400',
    accentBadge: 'bg-teal-50 text-teal-700 dark:bg-teal-950/60 dark:text-teal-300 border-teal-200/60',
    icon: (cls = "w-4 h-4") => <Stethoscope className={cls} />,
    keywords: ['dental', 'clinic', 'healthcare', 'dentist', 'teeth', 'odontogram', 'doctor', 'emr', 'prescriptions', 'patients', 'appointments']
  },
  {
    id: 'salon',
    tabKey: 'salon',
    name: 'Salon OS',
    shortName: 'Salon',
    tagline: 'Salons, Spas & Aesthetic Wellness Chains',
    badge: 'Wellness',
    accentBg: 'bg-rose-500/10 hover:bg-rose-500/20',
    accentBorder: 'border-rose-500/30',
    accentText: 'text-rose-600 dark:text-rose-400',
    accentBadge: 'bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300 border-rose-200/60',
    icon: (cls = "w-4 h-4") => <Scissors className={cls} />,
    keywords: ['salon', 'spa', 'beauty', 'hair', 'barber', 'stylist', 'wellness', 'aesthetics', 'chair', 'treatment']
  }
];

const getVerticalIcon = (verticalId: string, className = "w-5 h-5") => {
  if (verticalId === 'salon') return <Scissors className={className} />;
  if (verticalId === 'developer_os') return <HardHat className={className} />;
  if (verticalId === 'broker_os') return <Building2 className={className} />;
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
  developerSubTab = 'dashboard',
  onDeveloperSubTabChange,
  brokerSubTab = 'dashboard',
  onBrokerSubTabChange,
  onSeedDemo,
  isLoadingDemo,
  isMobileOpen,
  onCloseMobile,
  onOpenSystemLogs,
  onOpenEditWidgets
}) => {
  const [isExpanded, setIsExpanded] = useState(true);
  const desktopScrollRef = useRef<HTMLDivElement>(null);
  const [hasMoreBelow, setHasMoreBelow] = useState(false);
  const [hasMoreAbove, setHasMoreAbove] = useState(false);

  // Searchable Dropdown State
  const [isDesktopSwitcherOpen, setIsDesktopSwitcherOpen] = useState(false);
  const [isMobileSwitcherOpen, setIsMobileSwitcherOpen] = useState(false);
  const [desktopSearchQuery, setDesktopSearchQuery] = useState('');
  const [mobileSearchQuery, setMobileSearchQuery] = useState('');

  const desktopDropdownRef = useRef<HTMLDivElement>(null);
  const desktopSearchInputRef = useRef<HTMLInputElement>(null);
  const mobileSearchInputRef = useRef<HTMLInputElement>(null);

  // Single-Click vs Double-Click Detection
  const clickTimerRef = useRef<NodeJS.Timeout | null>(null);
  const lastClickTimeRef = useRef<number>(0);
  const touchTimerRef = useRef<NodeJS.Timeout | null>(null);
  const lastTouchTimeRef = useRef<number>(0);
  const lastSwitchTimeRef = useRef<number>(0);

  // Active vertical ref to ensure atomic, accurate cycling even with rapid double-clicks
  const currentVerticalRef = useRef<IndustryVerticalId>(activeVertical);
  useEffect(() => {
    currentVerticalRef.current = activeVertical;
  }, [activeVertical]);

  const currentVertical = getVerticalConfig(activeVertical);
  const currentPages = currentVertical.navPages;

  // Active OS Metadata
  const activeOSMeta = OS_CATALOG.find(os => os.id === activeVertical) || OS_CATALOG[2];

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

  // Click outside to close desktop dropdown
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (desktopDropdownRef.current && !desktopDropdownRef.current.contains(e.target as Node)) {
        setIsDesktopSwitcherOpen(false);
        setDesktopSearchQuery('');
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsDesktopSwitcherOpen(false);
        setIsMobileSwitcherOpen(false);
        setDesktopSearchQuery('');
        setMobileSearchQuery('');
      }
    };

    if (isDesktopSwitcherOpen) {
      document.addEventListener('mousedown', handleClickOutside);
      document.addEventListener('keydown', handleKeyDown);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isDesktopSwitcherOpen]);

  // Auto-focus search input when opening switcher
  useEffect(() => {
    if (isDesktopSwitcherOpen) {
      const timer = setTimeout(() => {
        desktopSearchInputRef.current?.focus();
      }, 50);
      return () => clearTimeout(timer);
    }
  }, [isDesktopSwitcherOpen]);

  useEffect(() => {
    if (isMobileSwitcherOpen) {
      const timer = setTimeout(() => {
        mobileSearchInputRef.current?.focus();
      }, 50);
      return () => clearTimeout(timer);
    }
  }, [isMobileSwitcherOpen]);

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
    } else if (activeVertical === 'developer_os') {
      onDeveloperSubTabChange?.(pageId);
    } else if (activeVertical === 'broker_os') {
      onBrokerSubTabChange?.(pageId);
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
    if (activeVertical === 'developer_os') {
      return activeTab === 'developer_os' && developerSubTab === pageId;
    }
    if (activeVertical === 'broker_os') {
      return activeTab === 'broker_os' && brokerSubTab === pageId;
    }
    if (activeVertical === 'real_estate') {
      return activeTab === 'real_estate' && realEstateSubTab === pageId;
    }
    return activeTab === 'dental' && dentalSubTab === pageId;
  };

  const handleSelectVertical = (targetOS: OSDefinition) => {
    currentVerticalRef.current = targetOS.id;
    lastSwitchTimeRef.current = Date.now();
    setIsDesktopSwitcherOpen(false);
    setIsMobileSwitcherOpen(false);
    setDesktopSearchQuery('');
    setMobileSearchQuery('');
    onVerticalChange?.(targetOS.id);
    onTabChange(targetOS.tabKey);
  };

  // Immediate cycle to next OS in exact order of the search catalog
  const switchToNextVertical = () => {
    const now = Date.now();
    // Guard against duplicate execution (click2 + dblclick event collision)
    if (now - lastSwitchTimeRef.current < 400) {
      return;
    }
    lastSwitchTimeRef.current = now;

    setIsDesktopSwitcherOpen(false);
    setIsMobileSwitcherOpen(false);
    setDesktopSearchQuery('');
    setMobileSearchQuery('');

    // Advance by exactly 1 in the OS_SWITCH_ORDER
    const current = currentVerticalRef.current;
    const currentIdx = OS_SWITCH_ORDER.indexOf(current);
    const nextIdx = currentIdx >= 0 ? (currentIdx + 1) % OS_SWITCH_ORDER.length : 0;
    const nextId = OS_SWITCH_ORDER[nextIdx];
    const nextOS = OS_CATALOG.find(os => os.id === nextId) || OS_CATALOG[0];

    // Immediately update ref so any subsequent click advances from here
    currentVerticalRef.current = nextOS.id;

    onVerticalChange?.(nextOS.id);
    onTabChange(nextOS.tabKey);
  };

  // Desktop: Single click opens dropdown with search; Double click switches to next OS
  const handleSwitcherClick = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();

    // If a double-click switch happened within the last 400ms, ignore trailing click
    if (Date.now() - lastSwitchTimeRef.current < 400) {
      return;
    }

    const now = Date.now();
    const timeDiff = now - lastClickTimeRef.current;

    if (timeDiff > 0 && timeDiff < 320) {
      // ── DOUBLE CLICK DETECTED (via second click event) ──
      if (clickTimerRef.current) {
        clearTimeout(clickTimerRef.current);
        clickTimerRef.current = null;
      }
      lastClickTimeRef.current = 0;
      switchToNextVertical();
    } else {
      // ── FIRST CLICK: WAIT FOR POTENTIAL 2ND CLICK ──
      lastClickTimeRef.current = now;
      if (clickTimerRef.current) {
        clearTimeout(clickTimerRef.current);
      }
      clickTimerRef.current = setTimeout(() => {
        setIsDesktopSwitcherOpen(prev => !prev);
        clickTimerRef.current = null;
      }, 220);
    }
  };

  // Explicit native double-click fallback
  const handleSwitcherDoubleClick = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (clickTimerRef.current) {
      clearTimeout(clickTimerRef.current);
      clickTimerRef.current = null;
    }
    lastClickTimeRef.current = 0;
    switchToNextVertical();
  };

  // Mobile: Single tap opens search dropdown; Double tap switches to next OS
  const handleMobileSwitcherTouch = (e: React.TouchEvent | React.MouseEvent) => {
    const now = Date.now();
    const timeDiff = now - lastTouchTimeRef.current;

    if (timeDiff > 0 && timeDiff < 350) {
      // Double tap on mobile
      if (touchTimerRef.current) {
        clearTimeout(touchTimerRef.current);
        touchTimerRef.current = null;
      }
      lastTouchTimeRef.current = 0;
      switchToNextVertical();
      onCloseMobile();
    } else {
      lastTouchTimeRef.current = now;
      if (touchTimerRef.current) {
        clearTimeout(touchTimerRef.current);
      }
      touchTimerRef.current = setTimeout(() => {
        setIsMobileSwitcherOpen(prev => !prev);
        touchTimerRef.current = null;
      }, 220);
    }
  };

  // Filter OS catalog by query
  const filterOSList = (query: string) => {
    if (!query.trim()) return OS_CATALOG;
    const q = query.toLowerCase().trim();
    return OS_CATALOG.filter(os =>
      os.name.toLowerCase().includes(q) ||
      os.shortName.toLowerCase().includes(q) ||
      os.id.toLowerCase().includes(q) ||
      os.tagline.toLowerCase().includes(q) ||
      os.keywords.some(k => k.includes(q))
    );
  };

  const filteredDesktopOS = filterOSList(desktopSearchQuery);
  const filteredMobileOS = filterOSList(mobileSearchQuery);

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
        } ${isDarkMode ? 'bg-[#0f172a] text-slate-100' : 'bg-white text-slate-900'} relative`}
      >
        {/* Top of Sidebar: Brand Squircle + Active Vertical Identity (Switch OS is exclusively in the bottom menu) */}
        <div className="h-13 px-2.5 flex items-center shrink-0 border-b border-slate-100 dark:border-slate-800/80">
          {!isExpanded ? (
            <button
              type="button"
              onClick={() => setIsExpanded(true)}
              className={`w-9 h-9 mx-auto rounded-xl ${activeOSMeta.accentBg} ${activeOSMeta.accentText} flex items-center justify-center shrink-0 border ${activeOSMeta.accentBorder} transition shadow-2xs cursor-pointer group active:scale-95`}
              title={`${currentVertical.displayName} • Expand sidebar`}
              aria-label="Expand sidebar"
            >
              {activeOSMeta.icon("w-4.5 h-4.5")}
            </button>
          ) : (
            <div className="w-full flex items-center justify-between animate-in fade-in duration-200">
              {/* Brand Header Display */}
              <div className="flex items-center gap-2 min-w-0 p-1 -ml-1 text-left select-none">
                <div className={`w-8.5 h-8.5 rounded-xl ${activeOSMeta.accentBg} ${activeOSMeta.accentText} border ${activeOSMeta.accentBorder} flex items-center justify-center shrink-0 shadow-xs`}>
                  {activeOSMeta.icon("w-4.5 h-4.5")}
                </div>
                <div className="min-w-0">
                  <div className="font-extrabold text-xs tracking-tight text-slate-950 dark:text-white leading-tight truncate">
                    {currentVertical.displayName}
                  </div>
                  <div className="text-[10px] text-slate-400 dark:text-slate-500 truncate leading-tight">
                    {currentVertical.tagline || currentVertical.shortName}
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
        <div ref={desktopDropdownRef} className="p-2 shrink-0 border-t border-slate-100 dark:border-slate-800/80 space-y-1 relative">
          {/* SEARCHABLE OS SWITCHER DROPDOWN POPOVER (Floats Upwards) */}
          {isDesktopSwitcherOpen && (
            <div
              className={`absolute bottom-full mb-2 ${
                isExpanded ? 'left-2 right-2' : 'left-[74px] bottom-0 w-[295px]'
              } bg-white/95 dark:bg-[#0f172a]/95 rounded-2xl border border-slate-200/90 dark:border-slate-800 shadow-2xl p-2.5 z-50 animate-in fade-in zoom-in-95 duration-150 backdrop-blur-xl flex flex-col max-h-[360px]`}
            >
              {/* Header + Search Input */}
              <div className="pb-2 border-b border-slate-100 dark:border-slate-800/80 mb-2 shrink-0">
                <div className="flex items-center justify-between mb-1.5 px-1">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Switch Operating System
                  </span>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      switchToNextVertical();
                    }}
                    className="text-[9.5px] font-bold px-2 py-0.5 rounded-md bg-amber-500/10 hover:bg-amber-500/20 text-amber-700 dark:text-amber-400 flex items-center gap-1 transition cursor-pointer border border-amber-500/20 active:scale-95"
                    title="Cycle to next OS (or double-click the switcher button)"
                  >
                    <span>Next OS (2x click)</span>
                    <ArrowRight className="w-2.5 h-2.5" />
                  </button>
                </div>

                <div className="relative">
                  <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    ref={desktopSearchInputRef}
                    type="text"
                    value={desktopSearchQuery}
                    onChange={(e) => setDesktopSearchQuery(e.target.value)}
                    placeholder="Search OS (dev, broker, clinic)..."
                    className="w-full pl-8 pr-7 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-1.5 focus:ring-teal-500 transition"
                  />
                  {desktopSearchQuery && (
                    <button
                      type="button"
                      onClick={() => setDesktopSearchQuery('')}
                      className="absolute right-2 top-1/2 -translate-y-1/2 p-0.5 rounded text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  )}
                </div>
              </div>

              {/* OS List */}
              <div className="space-y-1 overflow-y-auto [scrollbar-width:thin] flex-1">
                {filteredDesktopOS.map((os) => {
                  const isCurrent = activeVertical === os.id;
                  return (
                    <button
                      key={os.id}
                      type="button"
                      onClick={() => handleSelectVertical(os)}
                      className={`w-full flex items-center justify-between p-2 rounded-xl transition cursor-pointer text-left group ${
                        isCurrent
                          ? 'bg-slate-100 dark:bg-slate-800/90 font-bold shadow-2xs'
                          : 'hover:bg-slate-50 dark:hover:bg-slate-800/50 text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className={`w-8 h-8 rounded-xl ${os.accentBg} ${os.accentText} border ${os.accentBorder} flex items-center justify-center shrink-0`}>
                          {os.icon("w-4 h-4")}
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="text-xs font-bold text-slate-900 dark:text-white truncate">
                              {os.name}
                            </span>
                            {os.badge && (
                              <span className={`text-[8.5px] font-semibold px-1 py-0.2 rounded ${os.accentBadge}`}>
                                {os.badge}
                              </span>
                            )}
                          </div>
                          <div className="text-[10px] text-slate-400 dark:text-slate-500 truncate max-w-[170px]">
                            {os.tagline}
                          </div>
                        </div>
                      </div>

                      {isCurrent ? (
                        <Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 ml-1.5" />
                      ) : (
                        <span className="text-[10px] font-semibold text-slate-400 opacity-0 group-hover:opacity-100 transition mr-1">
                          Switch
                        </span>
                      )}
                    </button>
                  );
                })}

                {filteredDesktopOS.length === 0 && (
                  <div className="py-4 text-center text-xs text-slate-400">
                    No OS found matching "{desktopSearchQuery}"
                    <div className="text-[10px] text-slate-500 mt-1">Try "dev", "broker", "clinic", or "salon"</div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Searchable Dropdown Trigger Button (Single-Click: Search Popover, Double-Click: Next OS) */}
          <button
            type="button"
            onClick={handleSwitcherClick}
            onDoubleClick={handleSwitcherDoubleClick}
            className={`w-full flex items-center ${
              isExpanded ? 'px-2.5 py-2' : 'justify-center p-1.5 w-9 h-9 mx-auto'
            } rounded-xl ${activeOSMeta.accentBg} ${activeOSMeta.accentText} transition-all cursor-pointer group relative text-left border ${activeOSMeta.accentBorder} shadow-2xs hover:shadow-xs active:scale-[0.98] select-none`}
            title={`Switch OS • Current: ${activeOSMeta.name} (Click to search • Double-click to cycle next)`}
          >
            <div className={`w-7.5 h-7.5 rounded-lg ${activeOSMeta.accentBg} ${activeOSMeta.accentText} flex items-center justify-center shrink-0 border ${activeOSMeta.accentBorder} group-hover:scale-105 transition-transform`}>
              {activeOSMeta.icon("w-4 h-4")}
            </div>

            {isExpanded && (
              <div className="ml-2 flex-1 min-w-0 flex items-center justify-between">
                <div className="min-w-0">
                  <div className="text-[11.5px] font-bold truncate leading-tight text-slate-900 dark:text-white flex items-center gap-1.5">
                    <span>{activeOSMeta.name}</span>
                    <span className="text-[8.5px] font-bold px-1.5 py-0.2 rounded bg-white/70 dark:bg-slate-800/70 text-slate-600 dark:text-slate-300 border border-slate-200/50 dark:border-slate-700/50">
                      Switch
                    </span>
                  </div>
                  <div className="text-[9.5px] text-slate-400 dark:text-slate-500 truncate leading-tight mt-0.5">
                    Click: Search • 2x: Next OS
                  </div>
                </div>
                <ChevronsUpDown className="w-3.5 h-3.5 text-slate-400 group-hover:text-slate-700 dark:group-hover:text-slate-200 transition shrink-0 ml-1" />
              </div>
            )}
          </button>

          {/* Dual Side-by-Side Footer Pills: Left = Edit Widgets, Right = Appearance */}
          {isExpanded ? (
            <div className="grid grid-cols-2 gap-1.5 pt-1">
              {/* Left Pill: Edit Widgets */}
              <button
                type="button"
                onClick={onOpenEditWidgets}
                className="flex items-center p-2 rounded-xl bg-slate-100/70 hover:bg-teal-50 dark:bg-slate-800/60 dark:hover:bg-teal-950/40 text-slate-700 dark:text-slate-200 hover:text-teal-700 dark:hover:text-teal-300 border border-slate-200/60 dark:border-slate-700/60 transition cursor-pointer text-left group shadow-2xs active:scale-95"
                title="Edit Widgets • Customize Cockpit"
              >
                <div className="w-6.5 h-6.5 rounded-lg bg-teal-50 dark:bg-teal-950/40 text-teal-600 dark:text-teal-400 flex items-center justify-center shrink-0 border border-teal-200/60 dark:border-teal-800/60 transition shadow-2xs group-hover:scale-105">
                  <LayoutGrid className="w-3.5 h-3.5" />
                </div>
                <div className="ml-1.5 flex-1 min-w-0">
                  <div className="text-[10.5px] font-bold text-slate-800 dark:text-slate-200 truncate leading-tight">Widgets</div>
                  <div className="text-[8.5px] text-slate-400 truncate leading-tight">Edit</div>
                </div>
              </button>

              {/* Right Pill: Appearance */}
              <button
                type="button"
                onClick={onToggleDarkMode}
                className="flex items-center p-2 rounded-xl bg-slate-100/70 hover:bg-slate-200/70 dark:bg-slate-800/60 dark:hover:bg-slate-700/60 text-slate-700 dark:text-slate-200 border border-slate-200/60 dark:border-slate-700/60 transition cursor-pointer text-left group shadow-2xs active:scale-95"
                title={isDarkMode ? 'Appearance • Switch to Clean Daylight' : 'Appearance • Switch to Night Charcoal'}
              >
                <div className="w-6.5 h-6.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-amber-500 dark:text-cyan-400 flex items-center justify-center shrink-0 border border-slate-200/60 dark:border-slate-700/60 transition shadow-2xs group-hover:scale-105">
                  {isDarkMode ? <Moon className="w-3.5 h-3.5 text-cyan-400" /> : <Sun className="w-3.5 h-3.5 text-amber-500" />}
                </div>
                <div className="ml-1.5 flex-1 min-w-0">
                  <div className="text-[10.5px] font-bold text-slate-800 dark:text-slate-200 truncate leading-tight">Appearance</div>
                  <div className="text-[8.5px] text-slate-400 truncate leading-tight">{isDarkMode ? 'Dark' : 'Light'}</div>
                </div>
              </button>
            </div>
          ) : (
            <div className="flex flex-col gap-1 items-center pt-1">
              <button
                type="button"
                onClick={onOpenEditWidgets}
                className="w-9 h-9 rounded-xl flex items-center justify-center bg-teal-50 dark:bg-teal-950/40 text-teal-600 dark:text-teal-400 hover:scale-105 border border-teal-200/60 dark:border-teal-800/60 transition cursor-pointer shadow-2xs"
                title="Edit Widgets • Customize Cockpit"
              >
                <LayoutGrid className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={onToggleDarkMode}
                className="w-9 h-9 rounded-xl flex items-center justify-center bg-slate-100 dark:bg-slate-800 text-amber-500 dark:text-cyan-400 hover:scale-105 border border-slate-200/60 dark:border-slate-700/60 transition cursor-pointer shadow-2xs"
                title={isDarkMode ? 'Appearance • Clean Daylight' : 'Appearance • Night Charcoal'}
              >
                {isDarkMode ? <Moon className="w-4 h-4 text-cyan-400" /> : <Sun className="w-4 h-4 text-amber-500" />}
              </button>
            </div>
          )}
        </div>
      </aside>

      {/* Floating Drawer Sheet for Mobile & Tablets */}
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
        {/* Header: Brand Identity (Switch OS is in the accordion below) */}
        <div className="h-14 sm:h-16 px-3.5 sm:px-4 flex items-center justify-between shrink-0 border-b border-slate-100 dark:border-slate-800/80 bg-slate-50/50 dark:bg-slate-900/50">
          <div className="flex items-center gap-2.5 text-left p-1 -ml-1 select-none">
            <div className={`w-8.5 h-8.5 rounded-xl ${activeOSMeta.accentBg} ${activeOSMeta.accentText} border ${activeOSMeta.accentBorder} flex items-center justify-center shadow-xs`}>
              {activeOSMeta.icon("w-4 h-4")}
            </div>
            <div>
              <div className="font-extrabold text-xs sm:text-sm text-slate-950 dark:text-white leading-tight">
                {activeOSMeta.name}
              </div>
              <div className="text-[10px] text-slate-400 leading-tight">
                {currentVertical.tagline || currentVertical.shortName}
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
          {/* Mobile OS Switcher Dropdown Accordion */}
          <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-900/60 p-2 space-y-2">
            <div className="flex items-center justify-between gap-1.5">
              <button
                type="button"
                onClick={handleMobileSwitcherTouch}
                className="flex-1 flex items-center justify-between text-left p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800/60 active:scale-[0.98] transition cursor-pointer select-none"
                title="Tap to search • Double tap to cycle next OS"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <div className={`w-7 h-7 rounded-lg ${activeOSMeta.accentBg} ${activeOSMeta.accentText} border ${activeOSMeta.accentBorder} flex items-center justify-center shrink-0`}>
                    {activeOSMeta.icon("w-3.5 h-3.5")}
                  </div>
                  <div className="min-w-0">
                    <div className="font-bold text-xs text-slate-900 dark:text-white truncate">
                      {activeOSMeta.name}
                    </div>
                    <div className="text-[9.5px] text-slate-400 truncate">
                      Tap: Search • 2x: Next OS
                    </div>
                  </div>
                </div>
                <ChevronsUpDown className="w-3.5 h-3.5 text-slate-400 shrink-0 ml-1" />
              </button>

              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  switchToNextVertical();
                  onCloseMobile();
                }}
                className="px-2 py-1.5 rounded-lg bg-amber-500/10 hover:bg-amber-500/20 active:bg-amber-500/30 text-amber-700 dark:text-amber-400 text-[10px] font-bold shrink-0 border border-amber-500/20 active:scale-95 transition cursor-pointer"
                title="Quick switch to next OS"
              >
                Next OS
              </button>
            </div>

            {isMobileSwitcherOpen && (
              <div className="pt-2 border-t border-slate-200/60 dark:border-slate-800 space-y-2 animate-in fade-in duration-150">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    ref={mobileSearchInputRef}
                    type="text"
                    value={mobileSearchQuery}
                    onChange={(e) => setMobileSearchQuery(e.target.value)}
                    placeholder="Search OS (dev, broker, clinic)..."
                    className="w-full pl-8 pr-7 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-1.5 focus:ring-teal-500"
                  />
                  {mobileSearchQuery && (
                    <button
                      type="button"
                      onClick={() => setMobileSearchQuery('')}
                      className="absolute right-2 top-1/2 -translate-y-1/2 p-0.5 rounded text-slate-400 hover:text-slate-600 cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  )}
                </div>

                <div className="space-y-1 max-h-52 overflow-y-auto [scrollbar-width:thin]">
                  {filteredMobileOS.map((os) => {
                    const isCurrent = activeVertical === os.id;
                    return (
                      <button
                        key={os.id}
                        type="button"
                        onClick={() => {
                          handleSelectVertical(os);
                          onCloseMobile();
                        }}
                        className={`w-full flex items-center justify-between p-2 rounded-lg text-left transition ${
                          isCurrent ? 'bg-white dark:bg-slate-800 font-bold shadow-2xs' : 'hover:bg-slate-100 dark:hover:bg-slate-800/50'
                        }`}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <div className={`w-6.5 h-6.5 rounded-md ${os.accentBg} ${os.accentText} border ${os.accentBorder} flex items-center justify-center shrink-0`}>
                            {os.icon("w-3.5 h-3.5")}
                          </div>
                          <div className="min-w-0">
                            <div className="text-xs font-semibold text-slate-900 dark:text-white truncate">{os.name}</div>
                            <div className="text-[9.5px] text-slate-400 truncate">{os.tagline}</div>
                          </div>
                        </div>
                        {isCurrent && <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0 ml-1.5" />}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          <div className="px-1 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
            {currentVertical.navGroupTitle}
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

        {/* Footer controls on Mobile: Dual Side-by-Side Pills */}
        <div className="p-3 border-t border-slate-100 dark:border-slate-800/80 bg-slate-50/50 dark:bg-slate-900/50 shrink-0">
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => {
                onOpenEditWidgets?.();
                onCloseMobile();
              }}
              className="flex items-center gap-2 p-2 rounded-xl bg-teal-50 dark:bg-teal-950/40 text-teal-700 dark:text-teal-300 text-xs font-bold transition border border-teal-200/60 dark:border-teal-800/60 cursor-pointer shadow-2xs active:scale-95 text-left"
            >
              <div className="w-6.5 h-6.5 rounded-lg bg-teal-100/60 dark:bg-teal-900/60 text-teal-600 dark:text-teal-400 flex items-center justify-center shrink-0">
                <LayoutGrid className="w-3.5 h-3.5" />
              </div>
              <div className="min-w-0">
                <div className="truncate leading-tight">Widgets</div>
                <div className="text-[9px] text-teal-600/70 dark:text-teal-400/70 truncate">Edit</div>
              </div>
            </button>

            <button
              type="button"
              onClick={onToggleDarkMode}
              className="flex items-center gap-2 p-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-bold transition border border-slate-200/60 dark:border-slate-700/60 cursor-pointer shadow-2xs active:scale-95 text-left"
            >
              <div className="w-6.5 h-6.5 rounded-lg bg-slate-200/60 dark:bg-slate-700/60 text-amber-500 dark:text-cyan-400 flex items-center justify-center shrink-0">
                {isDarkMode ? <Moon className="w-3.5 h-3.5 text-cyan-400" /> : <Sun className="w-3.5 h-3.5 text-amber-500" />}
              </div>
              <div className="min-w-0">
                <div className="truncate leading-tight">Appearance</div>
                <div className="text-[9px] text-slate-400 truncate">{isDarkMode ? 'Night' : 'Day'}</div>
              </div>
            </button>
          </div>
        </div>
      </aside>
    </>
  );
};
