'use client';

import React, { useState, useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { TabType, Tenant } from '@/types';
import { IndustryVerticalId } from '@/config/verticals/types';
import { getVerticalConfig } from '@/config/verticals';
import { useBranch, DEMO_PERSONAS, DemoPlanTier } from '@/context/BranchContext';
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
  LayoutGrid,
  User,
  Settings,
  Globe,
  ChevronDown,
  Sparkles,
  ShieldCheck,
  ArrowRight
} from 'lucide-react';
import styles from './TahoeShell.module.css';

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
  weddingSubTab?: string;
  onWeddingSubTabChange?: (subTab: string) => void;
  weddingHasActiveSlug?: boolean;
  isWeddingHostLocked?: boolean;
  onSeedDemo: () => Promise<void>;
  isLoadingDemo: boolean;
  isMobileOpen: boolean;
  onCloseMobile: () => void;
  onOpenSystemLogs?: () => void;
  onOpenEditWidgets?: () => void;
  onOpenProfile?: () => void;
  onOpenSettings?: (options?: { focusSearch?: boolean }) => void;
}

export interface OSDefinition {
  id: IndustryVerticalId;
  tabKey: TabType;
  name: string;
  shortName: string;
  tagline: string;
  categoryLabel: string;
  accentBg: string;
  accentText: string;
  icon: (cls?: string) => React.ReactNode;
  keywords: string[];
}

export const OS_SWITCH_ORDER: IndustryVerticalId[] = [
  'developer_os',
  'broker_os',
  'dental',
  'salon',
  'wedding_os'
];

export const OS_CATALOG: OSDefinition[] = [
  {
    id: 'developer_os',
    tabKey: 'developer_os',
    name: 'Developer OS',
    shortName: 'Developer',
    tagline: 'Real Estate Developers, Builders & Infrastructure',
    categoryLabel: 'Builder',
    accentBg: 'bg-blue-500/12 dark:bg-blue-500/15',
    accentText: 'text-blue-600 dark:text-blue-400',
    icon: (cls = 'w-4 h-4') => <HardHat className={cls} />,
    keywords: ['developer', 'builder', 'infrastructure', 'projects', 'towers', 'inventory', 'construction', 'rera', 'fsi', 'stacking', 'cost sheet', 'gdv', 'society', 'land']
  },
  {
    id: 'broker_os',
    tabKey: 'broker_os',
    name: 'Channel Partner OS',
    shortName: 'Partner',
    tagline: 'Channel Partners, Brokerages & Developer Mandates',
    categoryLabel: 'Partner',
    accentBg: 'bg-amber-500/12 dark:bg-amber-500/15',
    accentText: 'text-amber-600 dark:text-amber-400',
    icon: (cls = 'w-4 h-4') => <Building2 className={cls} />,
    keywords: ['channel partner', 'cp', 'partner', 'broker', 'brokerage', 'agency', 'realty', 'listings', 'resale', 'buyers', 'tenants', 'viewing', 'site visit', 'commissions', 'splits', 'rental', 'portals', 'mandate']
  },
  {
    id: 'dental',
    tabKey: 'dental',
    name: 'Clinic OS',
    shortName: 'Clinic',
    tagline: 'Dental Clinics, Practices & Healthcare Chains',
    categoryLabel: 'Healthcare',
    accentBg: 'bg-teal-500/12 dark:bg-teal-500/15',
    accentText: 'text-teal-600 dark:text-teal-400',
    icon: (cls = 'w-4 h-4') => <Stethoscope className={cls} />,
    keywords: ['dental', 'clinic', 'healthcare', 'dentist', 'teeth', 'odontogram', 'doctor', 'emr', 'prescriptions', 'patients', 'appointments']
  },
  {
    id: 'salon',
    tabKey: 'salon',
    name: 'Salon OS',
    shortName: 'Salon',
    tagline: 'Salons, Spas & Aesthetic Wellness Chains',
    categoryLabel: 'Wellness',
    accentBg: 'bg-rose-500/12 dark:bg-rose-500/15',
    accentText: 'text-rose-600 dark:text-rose-400',
    icon: (cls = 'w-4 h-4') => <Scissors className={cls} />,
    keywords: ['salon', 'spa', 'beauty', 'hair', 'barber', 'stylist', 'wellness', 'aesthetics', 'chair', 'treatment']
  },
  {
    id: 'wedding_os',
    tabKey: 'wedding_os',
    name: 'Event Planner OS',
    shortName: 'Events',
    tagline: 'Luxury Indian Weddings, Live Ceremonies & Guest Hospitality',
    categoryLabel: 'Hospitality',
    accentBg: 'bg-emerald-500/12 dark:bg-emerald-500/15',
    accentText: 'text-emerald-600 dark:text-emerald-400',
    icon: (cls = 'w-4 h-4') => <Sparkles className={cls} />,
    keywords: ['wedding', 'event', 'planner', 'shaadi', 'hospitality', 'ceremony', 'guest', 'rsvp', 'rooms', 'pickups', 'invite']
  }
];

export const FloatingNavRail: React.FC<FloatingNavRailProps> = ({
  isDarkMode,
  onToggleDarkMode,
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
  weddingSubTab = 'dashboard',
  onWeddingSubTabChange,
  weddingHasActiveSlug = false,
  isWeddingHostLocked = false,
  onSeedDemo,
  isLoadingDemo,
  isMobileOpen,
  onCloseMobile,
  onOpenSystemLogs,
  onOpenEditWidgets,
  onOpenProfile,
  onOpenSettings
}) => {
  const [isExpanded, setIsExpanded] = useState(true);
  const desktopScrollRef = useRef<HTMLDivElement>(null);
  const [hasVerticalOverflow, setHasVerticalOverflow] = useState(false);
  const [hasMoreBelow, setHasMoreBelow] = useState(false);
  const [isMobileSwitcherOpen, setIsMobileSwitcherOpen] = useState(false);
  const [mobileSearchQuery, setMobileSearchQuery] = useState('');
  const mobileSearchInputRef = useRef<HTMLInputElement>(null);

  const asideRef = useRef<HTMLElement>(null);

  // Floating hover pill for collapsed mode (anchored tightly to the rail's right border)
  const [hoverTooltip, setHoverTooltip] = useState<{ label: string; top: number } | null>(null);

  const handleShowTooltip = (label: string, el: HTMLElement) => {
    if (isExpanded) return;
    const buttonRect = el.getBoundingClientRect();
    const asideRect = asideRef.current?.getBoundingClientRect();
    const asideTop = asideRect ? asideRect.top : 0;
    setHoverTooltip({
      label,
      top: buttonRect.top - asideTop + buttonRect.height / 2
    });
  };

  const handleHideTooltip = () => {
    setHoverTooltip(null);
  };

  const router = useRouter();
  const {
    language,
    setLanguage,
    selectedPersona,
    setSelectedPersona,
    demoPlan,
    setDemoPlan,
    branches,
    currentBranch,
    selectedBranchId,
    canViewAuditLogs,
    vastuEnabledByOs
  } = useBranch();

  // Restore saved collapse preference post-mount (zero SSR mismatch)
  useEffect(() => {
    queueMicrotask(() => {
      try {
        const saved = localStorage.getItem('tharo_features_expanded');
        if (saved === 'false') {
          setIsExpanded(false);
        }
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

  const currentVertical = getVerticalConfig(activeVertical);
  const currentPages = currentVertical.navPages.filter((page) => {
    if (page.id === 'vastu_analyse' || page.id === 'vastu_builder') {
      if (activeVertical === 'developer_os') return vastuEnabledByOs.developer_os;
      if (activeVertical === 'broker_os') return vastuEnabledByOs.broker_os;
    }
    return true;
  });
  const isSalonVertical = activeVertical === 'salon' || activeVertical === 'wedding_os';
  const salonNavGroups = React.useMemo(() => {
    if (!isSalonVertical || !currentVertical.navGroups?.length) return null;
    const pageMap = new Map(currentPages.map((p) => [p.id, p]));
    const assigned = new Set<string>();
    const groups = currentVertical.navGroups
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
    const extras = currentPages.filter((p) => !assigned.has(p.id));
    if (extras.length > 0) {
      groups.push({ id: 'more', label: 'More', items: extras });
    }
    return groups;
  }, [isSalonVertical, currentVertical.navGroups, currentPages]);
  const activeOSMeta = OS_CATALOG.find((os) => os.id === activeVertical) || OS_CATALOG[2];
  const branchDisplayName = currentBranch?.name?.trim() || currentVertical.displayName;
  const branchLocationLabel =
    [currentBranch?.city, currentBranch?.state]
      .map((part) => part?.trim())
      .filter(Boolean)
      .join(', ') ||
    currentBranch?.address?.trim() ||
    '';

  const checkScroll = () => {
    const el = desktopScrollRef.current;
    if (el) {
      const remainingBelow = el.scrollHeight - el.scrollTop - el.clientHeight;
      setHasVerticalOverflow(el.scrollHeight > el.clientHeight + 8);
      setHasMoreBelow(remainingBelow > 16);
    }
  };

  const handleDesktopScroll = () => {
    checkScroll();
    if (hoverTooltip) {
      setHoverTooltip(null);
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
  }, [currentPages, isExpanded, activeVertical]);

  useEffect(() => {
    if (isMobileSwitcherOpen) {
      const timer = setTimeout(() => mobileSearchInputRef.current?.focus(), 50);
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

  // Swipe-to-close gesture for mobile drawer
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
      if (touchCurrentX.current - touchStartX.current < -45) {
        onCloseMobile();
      }
    }
    touchStartX.current = null;
    touchCurrentX.current = null;
  };

  const handlePageClick = (pageId: string) => {
    handleHideTooltip();
    const targetPage = currentVertical.navPages.find((p) => p.id === pageId);
    if (
      activeVertical === 'wedding_os' &&
      !weddingHasActiveSlug &&
      targetPage?.requiresActiveWedding
    ) {
      return;
    }
    if (targetPage?.href) {
      try {
        localStorage.setItem('tharo_active_vertical', activeVertical);
      } catch {}
      router.push(targetPage.href);
      return;
    }

    onTabChange(currentVertical.tabKey);
    if (activeVertical === 'salon') {
      onSalonSubTabChange?.(pageId);
    } else if (activeVertical === 'wedding_os') {
      onWeddingSubTabChange?.(pageId);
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
    if (activeVertical === 'salon') return activeTab === 'salon' && salonSubTab === pageId;
    if (activeVertical === 'wedding_os') {
      if (activeTab === 'wedding_os') return weddingSubTab === pageId;
      if (activeTab === 'broadcast' && pageId === 'wedding_comms') return true;
      if (activeTab === 'contacts' && pageId === 'households') return true;
      if (activeTab === 'chats' && pageId === 'triage') return true;
      return false;
    }
    if (activeVertical === 'developer_os') return activeTab === 'developer_os' && developerSubTab === pageId;
    if (activeVertical === 'broker_os') return activeTab === 'broker_os' && brokerSubTab === pageId;
    if (activeVertical === 'real_estate') return activeTab === 'real_estate' && realEstateSubTab === pageId;
    if (activeTab !== 'dental') return false;
    if (pageId === 'prescriptions') return dentalSubTab === 'prescriptions' || dentalSubTab === 'forms';
    if (pageId === 'invoices') return dentalSubTab === 'invoices' || dentalSubTab === 'insurance' || dentalSubTab === 'expenses';
    if (pageId === 'inventory') return dentalSubTab === 'inventory';
    if (pageId === 'sterilization') return dentalSubTab === 'sterilization';
    if (pageId === 'staff') return dentalSubTab === 'staff' || dentalSubTab === 'payroll';
    return dentalSubTab === pageId;
  };

  const handleSelectVertical = (targetOS: OSDefinition) => {
    setIsMobileSwitcherOpen(false);
    setMobileSearchQuery('');
    onVerticalChange?.(targetOS.id);
    onTabChange(targetOS.tabKey);
  };

  const filteredMobileOS = !mobileSearchQuery.trim()
    ? OS_CATALOG
    : OS_CATALOG.filter((os) => {
        const q = mobileSearchQuery.toLowerCase().trim();
        return (
          os.name.toLowerCase().includes(q) ||
          os.shortName.toLowerCase().includes(q) ||
          os.tagline.toLowerCase().includes(q) ||
          os.keywords.some((k) => k.includes(q))
        );
      });

  const renderDesktopNavItem = (page: (typeof currentPages)[number]) => {
    const isActive = isPageActive(page.id);
    const isLockedOverview =
      activeVertical === 'wedding_os' &&
      !weddingHasActiveSlug &&
      Boolean(page.requiresActiveWedding);
    const tooltipText = isLockedOverview
      ? 'Select a wedding from All Weddings to unlock'
      : page.label;
    return (
      <div key={page.id} className="relative">
        <button
          type="button"
          disabled={isLockedOverview}
          aria-disabled={isLockedOverview || undefined}
          onClick={() => handlePageClick(page.id)}
          onMouseEnter={(e) => handleShowTooltip(tooltipText, e.currentTarget)}
          onMouseLeave={handleHideTooltip}
          onFocus={(e) => {
            if (e.currentTarget.matches(':focus-visible')) {
              handleShowTooltip(tooltipText, e.currentTarget);
            }
          }}
          onBlur={handleHideTooltip}
          data-tahoe-tooltip={isLockedOverview ? tooltipText : undefined}
          aria-label={!isExpanded ? tooltipText : undefined}
          aria-current={isActive ? 'page' : undefined}
          className={`w-full flex items-center ${
            isExpanded ? 'px-2.5 py-1.5 gap-2.5' : 'justify-center w-9 h-9 mx-auto'
          } rounded-xl border transition-colors duration-150 relative text-left ${
            isLockedOverview
              ? 'border-transparent opacity-45 cursor-not-allowed text-slate-400 dark:text-zinc-500'
              : isActive
              ? 'cursor-pointer bg-emerald-500/10 border-emerald-600/20 text-emerald-900 dark:bg-emerald-500/15 dark:border-emerald-400/25 dark:text-emerald-100 font-semibold'
              : 'cursor-pointer border-transparent hover:bg-slate-900/5 dark:hover:bg-white/6 text-slate-600 dark:text-zinc-400 hover:text-slate-950 dark:hover:text-zinc-100'
          }`}
        >
          <span
            className={`w-5 h-5 flex items-center justify-center shrink-0 transition-colors ${
              isActive
                ? 'text-emerald-700 dark:text-emerald-400'
                : 'text-slate-500 dark:text-zinc-400'
            }`}
          >
            {page.icon}
          </span>

          {isExpanded && (
            <div className="flex-1 min-w-0 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="text-[0.78125rem] leading-snug whitespace-normal break-words">
                  {page.label}
                </div>
                {!isSalonVertical && page.sublabel && (
                  <div
                    className={`text-[0.6875rem] leading-tight whitespace-normal break-words ${
                      isActive
                        ? 'text-emerald-800/80 dark:text-emerald-200/75'
                        : 'text-slate-500 dark:text-zinc-400'
                    }`}
                  >
                    {page.sublabel}
                  </div>
                )}
              </div>
              {page.badge && (
                <span
                  className={`text-[0.6875rem] font-medium shrink-0 tabular-nums ${
                    page.badge === 'Active'
                      ? 'salon-active-shimmer'
                      : 'text-slate-500 dark:text-zinc-400'
                  }`}
                >
                  {page.badge}
                </span>
              )}
            </div>
          )}
        </button>
      </div>
    );
  };

  const renderMobileNavItem = (page: (typeof currentPages)[number]) => {
    const isActive = isPageActive(page.id);
    const isLockedOverview =
      activeVertical === 'wedding_os' &&
      !weddingHasActiveSlug &&
      Boolean(page.requiresActiveWedding);
    return (
      <button
        key={page.id}
        type="button"
        disabled={isLockedOverview}
        aria-disabled={isLockedOverview || undefined}
        title={isLockedOverview ? 'Select a wedding from All Weddings to unlock' : undefined}
        onClick={() => {
          if (isLockedOverview) return;
          handlePageClick(page.id);
          onCloseMobile();
        }}
        className={`w-full flex items-center justify-between px-2.5 py-2 rounded-xl border transition-colors text-left relative ${
          isLockedOverview
            ? 'border-transparent opacity-45 cursor-not-allowed text-slate-400 dark:text-zinc-500'
            : isActive
            ? 'bg-emerald-500/10 border-emerald-600/20 text-emerald-900 dark:bg-emerald-500/15 dark:border-emerald-400/25 dark:text-emerald-100 font-semibold'
            : 'border-transparent hover:bg-slate-100 dark:hover:bg-white/5 text-slate-600 dark:text-zinc-400'
        }`}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <span className={isActive ? 'text-emerald-700 dark:text-emerald-400' : 'text-slate-500 dark:text-zinc-400'}>
            {page.icon}
          </span>
          <span className="text-[13px] truncate">{page.label}</span>
        </div>
        {page.badge && (
          <span
            className={`text-[11px] font-medium shrink-0 ${
              page.badge === 'Active'
                ? 'salon-active-shimmer'
                : 'text-slate-500 dark:text-zinc-400'
            }`}
          >
            {page.badge}
          </span>
        )}
      </button>
    );
  };

  const tooltipClass = isDarkMode ? styles.railTooltipPillDark : styles.railTooltipPillLight;

  return (
    <>
      {/* Mobile Drawer Outside-Click Catcher */}
      {isMobileOpen && (
        <div
          onClick={onCloseMobile}
          aria-hidden="true"
          className="lg:hidden fixed inset-0 bg-black/25 z-40"
        />
      )}

      {/* Desktop Column 2: Collapsible Pure-OS Features Drawer */}
      <aside
        ref={asideRef}
        aria-label={`${currentVertical.displayName} Features`}
        data-testid="features-drawer"
        data-expanded={isExpanded ? 'true' : 'false'}
        className={`hidden lg:flex flex-col shrink-0 h-full select-none z-20 relative ${
          isExpanded ? 'w-[224px]' : 'w-[56px]'
        } ${isDarkMode ? styles.featuresRailDark : styles.featuresRailLight}`}
      >
        {/* Top Header aligned exactly to Upper Bar 46px height */}
        <div className="h-[46px] px-2.5 flex items-center justify-between shrink-0 border-b border-slate-200/70 dark:border-white/8">
          {!isExpanded ? (
            <div className="w-full flex justify-center">
              <button
                type="button"
                onClick={() => toggleExpanded(true)}
                onMouseEnter={(e) => handleShowTooltip('Toggle Sidebar', e.currentTarget)}
                onMouseLeave={handleHideTooltip}
                onFocus={(e) => {
                  if (e.currentTarget.matches(':focus-visible')) {
                    handleShowTooltip('Toggle Sidebar', e.currentTarget);
                  }
                }}
                onBlur={handleHideTooltip}
                aria-label="Toggle Sidebar"
                data-testid="features-collapse-toggle"
                className={`w-9 h-9 rounded-xl ${activeOSMeta.accentBg} ${activeOSMeta.accentText} flex items-center justify-center transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500/40 group`}
              >
                <span className="group-hover:hidden flex items-center justify-center">
                  {activeOSMeta.icon('w-4 h-4')}
                </span>
                <PanelLeftOpen className="w-4 h-4 hidden group-hover:block" />
              </button>
            </div>
          ) : (
            <div className="w-full flex items-center justify-between gap-2 min-w-0">
              <div className="flex items-center gap-2 min-w-0">
                <div
                  className={`w-7 h-7 rounded-lg ${activeOSMeta.accentBg} ${activeOSMeta.accentText} flex items-center justify-center shrink-0`}
                >
                  {activeOSMeta.icon('w-4 h-4')}
                </div>
                <div className="min-w-0 flex-1">
                  <div
                    className="text-[13px] font-semibold text-slate-900 dark:text-zinc-100 leading-tight truncate"
                    title={branchDisplayName}
                  >
                    {branchDisplayName}
                  </div>
                  {branchLocationLabel && (
                    <div
                      className="text-[11px] font-normal text-slate-500 dark:text-zinc-400 leading-tight truncate mt-0.5"
                      title={branchLocationLabel}
                    >
                      {branchLocationLabel}
                    </div>
                  )}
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

        {/* Pure Vertical OS Features Navigation List */}
        <div
          ref={desktopScrollRef}
          onScroll={handleDesktopScroll}
          className={`flex-1 min-h-0 overflow-y-auto overflow-x-visible py-2 px-1.5 space-y-0.5 overscroll-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden ${
            hasVerticalOverflow ? styles.scrollEdgeMask : ''
          }`}
        >
          {isExpanded && !isSalonVertical && (
            <div className="px-2.5 pt-0.5 pb-1.5 text-[11px] font-semibold text-slate-500 dark:text-zinc-400">
              {currentVertical.navGroupTitle}
            </div>
          )}

          {isExpanded && salonNavGroups
            ? salonNavGroups.map((group, groupIdx) => (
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
            : !isExpanded && salonNavGroups
            ? salonNavGroups.map((group, groupIdx) => (
                <div key={group.id} className="space-y-0.5">
                  {groupIdx > 0 && (
                    <div
                      className="w-5 mx-auto my-1.5 border-t border-slate-900/[0.09] dark:border-white/[0.1]"
                      aria-hidden="true"
                    />
                  )}
                  {group.items.map(renderDesktopNavItem)}
                </div>
              ))
            : currentPages.map(renderDesktopNavItem)}
        </div>

        {/* Bottom Scroll Cue when more items exist below */}
        {hasMoreBelow && (
          <div className="absolute bottom-2 inset-x-0 flex items-center justify-center pointer-events-none z-10">
            {isExpanded ? (
              <button
                type="button"
                onClick={() => desktopScrollRef.current?.scrollBy({ top: 160, behavior: 'smooth' })}
                className="pointer-events-auto flex items-center gap-1.5 px-3 py-1 rounded-full bg-white dark:bg-[#1e1e24] text-slate-700 dark:text-zinc-200 border border-slate-200/90 dark:border-white/15 shadow-sm hover:shadow hover:text-slate-950 dark:hover:text-white hover:border-slate-300 dark:hover:border-white/25 transition cursor-pointer active:scale-95"
                title="Scroll down to view remaining operations"
                aria-label="Scroll down to view remaining operations"
              >
                <ChevronDown className="w-3.5 h-3.5 text-slate-400 dark:text-zinc-400" />
                <span className="text-[11px] font-semibold tracking-tight">Scroll for more</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => desktopScrollRef.current?.scrollBy({ top: 160, behavior: 'smooth' })}
                className="pointer-events-auto w-7.5 h-7.5 rounded-full bg-white dark:bg-[#1e1e24] text-slate-700 dark:text-zinc-200 border border-slate-200/90 dark:border-white/15 shadow-sm hover:shadow hover:text-slate-950 dark:hover:text-white hover:border-slate-300 dark:hover:border-white/25 flex items-center justify-center transition cursor-pointer active:scale-95"
                title="Scroll down to view remaining operations"
                aria-label="Scroll down to view remaining operations"
              >
                <ChevronDown className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        )}

        {/* Floating Breakout Tooltip Pill (Active Only When Drawer is Collapsed) */}
        {!isExpanded && hoverTooltip && (
          <div
            role="tooltip"
            style={{
              top: `${hoverTooltip.top}px`
            }}
            className={isDarkMode ? styles.floatingTooltipPillDark : styles.floatingTooltipPillLight}
          >
            {hoverTooltip.label}
          </div>
        )}
      </aside>

      {/* Mobile & Tablet Drawer Sheet (< 1024px) */}
      <aside
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        className={`lg:hidden fixed inset-y-2 left-2 w-[min(320px,calc(100vw-1rem))] bg-white/95 dark:bg-[#121216]/95 backdrop-blur-2xl border border-slate-200/80 dark:border-white/10 rounded-2xl text-slate-900 dark:text-zinc-100 flex flex-col shadow-2xl z-50 overflow-hidden transition-transform duration-250 ease-out ${
          isMobileOpen ? 'translate-x-0 pointer-events-auto' : '-translate-x-[112%] pointer-events-none'
        } motion-reduce:transition-none`}
        role="dialog"
        aria-modal="true"
        aria-label="Mobile Workspace Navigation"
      >
        {/* Mobile Header */}
        <div className="h-13 px-3.5 flex items-center justify-between shrink-0 border-b border-slate-200/70 dark:border-white/10">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className={`w-8 h-8 rounded-xl ${activeOSMeta.accentBg} ${activeOSMeta.accentText} flex items-center justify-center shrink-0`}>
              {activeOSMeta.icon('w-4 h-4')}
            </div>
            <div className="min-w-0">
              <div className="font-semibold text-[13px] text-slate-900 dark:text-white leading-tight truncate">
                {branchDisplayName}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-zinc-400 leading-tight truncate">
                {branchLocationLabel || selectedPersona.name}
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

        {/* Scrollable Mobile Content */}
        <div className="flex-1 overflow-y-auto p-3 space-y-3 text-xs overscroll-contain">
          {/* OS Vertical Features */}
          <div className="space-y-0.5">
            {!isSalonVertical && (
              <div className="px-2 pb-1 text-[11px] font-semibold text-slate-500 dark:text-zinc-400">
                {currentVertical.navGroupTitle}
              </div>
            )}
            {salonNavGroups
              ? salonNavGroups.map((group, groupIdx) => (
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
                ))
              : currentPages.map(renderMobileNavItem)}
          </div>

          {/* Switch OS Verticals (Moved to Settings on desktop; accessible cleanly here on mobile, hidden when locked to weds.* host) */}
          {!isWeddingHostLocked && (
          <div className="pt-2 border-t border-slate-200/70 dark:border-white/8 space-y-1.5">
            <button
              type="button"
              onClick={() => setIsMobileSwitcherOpen((prev) => !prev)}
              className="w-full flex items-center justify-between px-2.5 py-2 rounded-xl bg-slate-100/80 dark:bg-white/5 text-slate-800 dark:text-zinc-200 font-medium cursor-pointer"
            >
              <span>Switch Operating System ({activeOSMeta.shortName})</span>
              <ChevronsUpDown className="w-3.5 h-3.5 text-slate-400" />
            </button>

            {isMobileSwitcherOpen && (
              <div className="p-2 rounded-xl bg-slate-50 dark:bg-white/4 border border-slate-200/70 dark:border-white/8 space-y-1.5">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    ref={mobileSearchInputRef}
                    type="text"
                    value={mobileSearchQuery}
                    onChange={(e) => setMobileSearchQuery(e.target.value)}
                    placeholder="Filter OS..."
                    className="w-full pl-8 pr-2.5 py-1.5 rounded-lg bg-white dark:bg-[#18181d] border border-slate-200 dark:border-white/10 text-xs focus:outline-none"
                  />
                </div>
                {filteredMobileOS.map((os) => (
                  <button
                    key={os.id}
                    type="button"
                    onClick={() => {
                      handleSelectVertical(os);
                      onCloseMobile();
                    }}
                    className={`w-full flex items-center justify-between p-2 rounded-lg text-left ${
                      activeVertical === os.id
                        ? 'bg-slate-900/7 dark:bg-white/10 font-semibold'
                        : 'hover:bg-slate-100 dark:hover:bg-white/5'
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <span className={os.accentText}>{os.icon('w-3.5 h-3.5')}</span>
                      <span className="text-xs">{os.name}</span>
                    </div>
                    {activeVertical === os.id && <Check className="w-3.5 h-3.5 text-emerald-500" />}
                  </button>
                ))}
                <div className="pt-1.5 mt-1 border-t border-slate-200/70 dark:border-white/8">
                  <button
                    type="button"
                    onClick={() => {
                      onCloseMobile();
                      if (typeof window !== 'undefined') {
                        window.location.href = '/hq';
                      }
                    }}
                    className="w-full flex items-center justify-between p-2 rounded-lg text-left hover:bg-slate-100 dark:hover:bg-white/5"
                  >
                    <div className="flex items-center gap-2">
                      <ShieldCheck className="w-3.5 h-3.5 text-slate-900 dark:text-white" />
                      <span className="text-xs font-semibold">Owner HQ</span>
                    </div>
                    <ArrowRight className="w-3.5 h-3.5 text-slate-400" />
                  </button>
                </div>
              </div>
            )}
          </div>
          )}

          {/* Mobile Quick System Controls */}
          <div className="pt-2 border-t border-slate-200/70 dark:border-white/8 space-y-1">
            <button
              type="button"
              onClick={() => {
                onOpenProfile?.();
                onCloseMobile();
              }}
              className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl hover:bg-slate-100 dark:hover:bg-white/5 text-left"
            >
              <User className="w-4 h-4 text-slate-500 dark:text-zinc-400" />
              <span className="text-[13px] font-medium">Profile</span>
            </button>

            <button
              type="button"
              onClick={() => {
                onOpenSettings?.({ focusSearch: true });
                onCloseMobile();
              }}
              className="w-full flex items-center gap-2.5 px-2.5 py-2.5 rounded-xl hover:bg-slate-100 dark:hover:bg-white/5 text-left"
            >
              <Search className="w-4 h-4 text-[#0f766e] dark:text-teal-400" />
              <span className="text-[13px] font-medium">Search Settings</span>
            </button>

            <button
              type="button"
              onClick={() => {
                onOpenSettings?.();
                onCloseMobile();
              }}
              className="w-full flex items-center justify-between px-2.5 py-2.5 rounded-xl hover:bg-slate-100 dark:hover:bg-white/5 text-left"
            >
              <span className="flex items-center gap-2.5">
                <Settings className="w-4 h-4 text-slate-500 dark:text-zinc-400" />
                <span className="text-[13px] font-medium">Settings</span>
              </span>
              <span className="text-xs text-slate-500 dark:text-zinc-400 tabular-nums">
                {branches.length} {branches.length === 1 ? 'location' : 'locations'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setLanguage(language === 'en' ? 'hi' : 'en')}
              className="w-full flex items-center justify-between px-2.5 py-2 rounded-xl hover:bg-slate-100 dark:hover:bg-white/5 text-left"
            >
              <div className="flex items-center gap-2.5">
                <Globe className="w-4 h-4 text-slate-500 dark:text-zinc-400" />
                <span className="text-[13px] font-medium">Language</span>
              </div>
              <span className="text-xs text-slate-500 dark:text-zinc-400">
                {language === 'hi' ? 'हिन्दी' : 'English'}
              </span>
            </button>

            {canViewAuditLogs && (
              <button
                type="button"
                onClick={() => {
                  onOpenSystemLogs?.();
                  onCloseMobile();
                }}
                className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl hover:bg-slate-100 dark:hover:bg-white/5 text-left"
              >
                <Terminal className="w-4 h-4 text-slate-500 dark:text-zinc-400" />
                <span className="text-[13px] font-medium">Audit & System Logs</span>
              </button>
            )}

            {process.env.NODE_ENV !== 'production' && (
              <>
                <div className="px-2.5 py-1.5 flex items-center justify-between text-[11px] text-slate-500 dark:text-zinc-400">
                  <span>Demo Plan: {demoPlan}</span>
                  <div className="flex gap-1">
                    {(['BASIC', 'PRO', 'ULTRA'] as DemoPlanTier[]).map((p) => (
                      <button
                        key={p}
                        type="button"
                        onClick={() => setDemoPlan(p)}
                        className={`px-1.5 py-0.5 rounded text-[10px] font-semibold ${
                          demoPlan === p
                            ? 'bg-[#008069] text-white'
                            : 'bg-slate-100 dark:bg-white/8'
                        }`}
                      >
                        {p}
                      </button>
                    ))}
                  </div>
                </div>

                {selectedBranchId && (
                  <div className="px-2.5 py-1 flex items-center justify-between text-[11px] text-slate-500 dark:text-zinc-400">
                    <button
                      type="button"
                      onClick={() => {
                        const nextIdx = (DEMO_PERSONAS.findIndex((x) => x.id === selectedPersona.id) + 1) % DEMO_PERSONAS.length;
                        setSelectedPersona(DEMO_PERSONAS[nextIdx]);
                      }}
                      className="underline cursor-pointer"
                    >
                      Persona: {selectedPersona.role}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        void onSeedDemo();
                        onCloseMobile();
                      }}
                      disabled={isLoadingDemo}
                      className="underline text-[#008069] dark:text-emerald-400 cursor-pointer"
                    >
                      {isLoadingDemo ? 'Seeding...' : 'Seed Demo'}
                    </button>
                  </div>
                )}
              </>
            )}
          </div>
        </div>

        {/* Mobile Footer: Edit Widgets + Appearance */}
        <div className="p-2.5 border-t border-slate-200/70 dark:border-white/8 grid grid-cols-2 gap-2 shrink-0">
          <button
            type="button"
            onClick={() => {
              onOpenEditWidgets?.();
              onCloseMobile();
            }}
            className="flex items-center justify-center gap-1.5 py-2 rounded-xl bg-slate-100 dark:bg-white/8 text-slate-800 dark:text-zinc-100 text-xs font-medium cursor-pointer"
          >
            <LayoutGrid className="w-3.5 h-3.5 text-[#008069] dark:text-emerald-400" />
            <span>Edit Widgets</span>
          </button>

          <button
            type="button"
            onClick={onToggleDarkMode}
            className="flex items-center justify-center gap-1.5 py-2 rounded-xl bg-slate-100 dark:bg-white/8 text-slate-800 dark:text-zinc-100 text-xs font-medium cursor-pointer"
          >
            {isDarkMode ? <Moon className="w-3.5 h-3.5 text-amber-400" /> : <Sun className="w-3.5 h-3.5 text-amber-500" />}
            <span>{isDarkMode ? 'Dark' : 'Light'}</span>
          </button>
        </div>
      </aside>
    </>
  );
};
