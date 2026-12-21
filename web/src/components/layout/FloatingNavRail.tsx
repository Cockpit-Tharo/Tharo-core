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
  ArrowRight,
  MessageSquare,
  Megaphone,
  Users,
  FileText,
  Workflow,
  Plug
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
  disabledPages?: string[];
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
  onOpenSettings,
  disabledPages = []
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
    authUserProfile,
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
    if (disabledPages.includes(page.id)) return false;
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
  const [weddingAgencyName, setWeddingAgencyName] = useState<string>(() => {
    if (typeof window === 'undefined') return '';
    try {
      return (window.localStorage.getItem('tharo_wedding_agency_name') || '').trim();
    } catch {
      return '';
    }
  });

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const syncAgencyName = (ev?: Event) => {
      const detailName = (ev as CustomEvent<{ name?: string }>)?.detail?.name;
      if (typeof detailName === 'string' && detailName.trim()) {
        setWeddingAgencyName(detailName.trim());
        return;
      }
      try {
        setWeddingAgencyName((window.localStorage.getItem('tharo_wedding_agency_name') || '').trim());
      } catch {}
    };
    syncAgencyName();
    window.addEventListener('tharo:wedding-agency-updated', syncAgencyName);
    return () => window.removeEventListener('tharo:wedding-agency-updated', syncAgencyName);
  }, []);

  const activeOSMeta = OS_CATALOG.find((os) => os.id === activeVertical) || OS_CATALOG[2];
  const branchDisplayName =
    activeVertical === 'wedding_os'
      ? weddingAgencyName || currentVertical.displayName
      : currentBranch?.name?.trim() || currentVertical.displayName;
  const branchLocationLabel =
    activeVertical === 'wedding_os'
      ? isWeddingHostLocked
        ? 'Host Portal'
        : 'Event Planner Studio'
      : [currentBranch?.city, currentBranch?.state]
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

  // Swipe-to-close gesture for mobile drawer (horizontal predominance avoids accidental dismiss on vertical scroll)
  const touchStartX = useRef<number | null>(null);
  const touchStartY = useRef<number | null>(null);
  const touchCurrentX = useRef<number | null>(null);
  const touchCurrentY = useRef<number | null>(null);

  const handleTouchStart = (e: React.TouchEvent) => {
    touchStartX.current = e.touches[0].clientX;
    touchStartY.current = e.touches[0].clientY;
    touchCurrentX.current = e.touches[0].clientX;
    touchCurrentY.current = e.touches[0].clientY;
  };
  const handleTouchMove = (e: React.TouchEvent) => {
    touchCurrentX.current = e.touches[0].clientX;
    touchCurrentY.current = e.touches[0].clientY;
  };
  const handleTouchEnd = () => {
    if (
      touchStartX.current !== null &&
      touchCurrentX.current !== null &&
      touchStartY.current !== null &&
      touchCurrentY.current !== null
    ) {
      const dx = touchCurrentX.current - touchStartX.current;
      const dy = touchCurrentY.current - touchStartY.current;
      if (dx < -48 && Math.abs(dx) > Math.abs(dy) * 1.2) {
        onCloseMobile();
      }
    }
    touchStartX.current = null;
    touchStartY.current = null;
    touchCurrentX.current = null;
    touchCurrentY.current = null;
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
      if (activeTab === 'templates' && pageId === 'setup_templates') return true;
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
    const isLocked = Boolean(
      activeVertical === 'wedding_os' && !weddingHasActiveSlug && page.requiresActiveWedding
    );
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
            if (!isLocked) handlePageClick(page.id);
          }}
          onMouseEnter={(e) => handleShowTooltip(tooltipText, e.currentTarget)}
          onMouseLeave={handleHideTooltip}
          onFocus={(e) => {
            if (e.currentTarget.matches(':focus-visible')) {
              handleShowTooltip(tooltipText, e.currentTarget);
            }
          }}
          onBlur={handleHideTooltip}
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
              <div className="min-w-0">
                <div className="text-[0.78125rem] leading-snug whitespace-normal break-words">
                  {page.label}
                </div>
                {!isSalonVertical && page.sublabel && (
                  <div
                    className={`text-[0.6875rem] leading-tight whitespace-normal break-words ${
                      isActive
                        ? 'opacity-80'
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
                      : isActive
                      ? 'opacity-80'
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
    const isLocked = Boolean(
      activeVertical === 'wedding_os' && !weddingHasActiveSlug && page.requiresActiveWedding
    );
    return (
      <button
        key={page.id}
        type="button"
        disabled={isLocked}
        aria-disabled={isLocked || undefined}
        title={isLocked ? 'Select a wedding from All Weddings to unlock' : undefined}
        onClick={() => {
          if (isLocked) return;
          handlePageClick(page.id);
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
          <span
            className={`text-[11px] font-medium shrink-0 ${
              page.badge === 'Active'
                ? 'salon-active-shimmer'
                : isActive
                ? 'opacity-80'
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
                data-no-tahoe-pill="true"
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
        className={`lg:hidden fixed top-[max(0.5rem,env(safe-area-inset-top))] bottom-[max(0.5rem,env(safe-area-inset-bottom),var(--keyboard-inset,0px))] left-[max(0.5rem,env(safe-area-inset-left))] w-[min(320px,calc(100vw-1rem))] bg-white/95 dark:bg-[#121216]/95 backdrop-blur-2xl border border-slate-200/80 dark:border-white/10 rounded-2xl text-slate-900 dark:text-zinc-100 flex flex-col shadow-2xl z-[125] overflow-hidden transition-transform duration-250 ease-out ${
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
                {branchLocationLabel || authUserProfile?.name?.trim() || currentVertical.displayName}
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

          {activeVertical === 'wedding_os' && (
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
          )}

          {process.env.NODE_ENV !== 'production' && (
            <div className="pt-2 border-t border-slate-200/70 dark:border-white/8 space-y-1">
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

              {selectedBranchId && activeVertical !== 'salon' && (
                <div className="px-2.5 py-1 flex items-center justify-between text-[11px] text-slate-500 dark:text-zinc-400">
                  <button
                    type="button"
                    onClick={() => {
                      const nextIdx = (DEMO_PERSONAS.findIndex((x) => x.id === selectedPersona.id) + 1) % DEMO_PERSONAS.length;
                      setSelectedPersona(DEMO_PERSONAS[nextIdx]);
                    }}
                    className="underline cursor-pointer"
                  >
                    Persona: {authUserProfile?.role || selectedPersona.role}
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
              {selectedBranchId && activeVertical === 'salon' && (
                <div className="px-2.5 py-1 flex items-center justify-between text-[11px] text-slate-500 dark:text-zinc-400">
                  <span>{authUserProfile?.role || 'Salon Workspace'}</span>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Mobile Footer: Single Edit Widgets CTA (Profile, Settings, Language, Logs, Appearance live in Bottom Profile Tab) */}
        <div className="p-2.5 pb-[max(0.75rem,env(safe-area-inset-bottom))] border-t border-slate-200/70 dark:border-white/8 shrink-0">
          <button
            type="button"
            onClick={() => {
              onOpenEditWidgets?.();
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
