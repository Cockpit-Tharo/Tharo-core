'use client';

import React, { useState, useEffect, useRef } from 'react';
import { TabType, Tenant, Customer } from '@/types';
import { useBranch, DemoPlanTier } from '@/context/BranchContext';
import { CommandSearchModal } from './CommandSearchModal';
import {
  MessageSquare,
  Users,
  FileText,
  Play,
  Calendar,
  Megaphone,
  RotateCw,
  Menu,
  Wallet,
  Plug,
  Sparkles,
  Workflow,
  Search,
  Bell,
  Home,
  ArrowLeft,
  Building2,
  ChevronDown,
  ChevronsUpDown,
  HardHat,
  Scissors,
  Stethoscope,
  Check,
  User,
  ShieldCheck,
  Sparkle,
  Layers,
  ArrowUpRight,
  MoreVertical,
  Settings
} from 'lucide-react';

interface HeaderProps {
  activeTab: TabType;
  onTabChange: (tab: TabType) => void;
  tenant: Tenant | null;
  onSeedDemo: () => Promise<void>;
  isLoadingDemo: boolean;
  isWorkspaceOpen?: boolean;
  setIsWorkspaceOpen?: (open: boolean) => void;
  onSelectCustomer?: (customer: Customer | null) => void;
  onToggleDarkMode?: () => void;
  isDarkMode?: boolean;
  onOpenNotifications?: () => void;
  unreadNotificationCount?: number;
  onOpenProfile?: () => void;
  onOpenSettings?: (section?: 'roles' | 'clinic' | 'integrations' | 'billing' | 'security' | null) => void;
  onOpenBilling?: () => void;
  onHomeClick?: () => void;
  onBack?: () => void;
}

export interface DemoPersona {
  id: string;
  name: string;
  role: string;
  designation: string;
  avatarInitials: string;
  description: string;
}

export const DEMO_PERSONAS: DemoPersona[] = [
  {
    id: 'super_admin',
    name: 'Dr. Aryan Mehta',
    role: 'Super Admin',
    designation: 'Chief Medical & Managing Director',
    avatarInitials: 'AM',
    description: 'Full unconstrained system authority across legal entities & financial controls.'
  },
  {
    id: 'developer_lead',
    name: 'Vikram Singhania',
    role: 'VP Developer Projects',
    designation: 'Real Estate Developer Lead & Master Asset Admin',
    avatarInitials: 'VS',
    description: 'Stacking plans, unit micro-listings, civil milestones & CP networks.'
  },
  {
    id: 'broker_admin',
    name: 'Rajesh Nair',
    role: 'Principal Broker',
    designation: 'Brokerage Ops & Commission Manager',
    avatarInitials: 'RN',
    description: 'Resale property inventory, viewing logistics & 50/50 split approvals.'
  },
  {
    id: 'branch_manager',
    name: 'Sarah Jenkins',
    role: 'Branch Manager',
    designation: 'Location Ops & Staff Lead',
    avatarInitials: 'SJ',
    description: 'Single-branch management, chair availability & daily receipts.'
  }
];

export const Header: React.FC<HeaderProps> = ({
  activeTab,
  onTabChange,
  tenant,
  onSeedDemo,
  isLoadingDemo,
  isWorkspaceOpen: customIsWorkspaceOpen,
  setIsWorkspaceOpen: customSetIsWorkspaceOpen,
  onSelectCustomer,
  onToggleDarkMode,
  isDarkMode,
  onOpenNotifications,
  unreadNotificationCount = 0,
  onOpenProfile,
  onOpenSettings,
  onOpenBilling,
  onHomeClick,
  onBack,
}) => {
  const [internalWorkspaceOpen, setInternalWorkspaceOpen] = useState(false);
  const isWorkspaceOpen = customIsWorkspaceOpen !== undefined ? customIsWorkspaceOpen : internalWorkspaceOpen;
  const setIsWorkspaceOpen = customSetIsWorkspaceOpen !== undefined ? customSetIsWorkspaceOpen : setInternalWorkspaceOpen;
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  
  // Profile avatar dropdown menu state
  const [isAvatarMenuOpen, setIsAvatarMenuOpen] = useState(false);
  const [isDemoAccordionOpen, setIsDemoAccordionOpen] = useState(false);
  const [isBranchAccordionOpen, setIsBranchAccordionOpen] = useState(false);
  const avatarMenuRef = useRef<HTMLDivElement>(null);

  // Global branch context & subscription state
  const {
    activeVertical,
    setActiveVertical,
    verticalConfig,
    branches,
    currentBranch,
    selectedBranchId,
    switchBranch,
    presenceStatus,
    demoPlan,
    setDemoPlan,
    openUpgradeModal,
    isMultiBranch,
    terminology
  } = useBranch();

  // Mobile Header OS Switcher: Single-click opens drawer, Double-click cycles next OS
  const lastHeaderClickTimeRef = useRef<number>(0);
  const headerClickTimerRef = useRef<NodeJS.Timeout | null>(null);
  const lastHeaderSwitchTimeRef = useRef<number>(0);
  const currentHeaderVerticalRef = useRef(activeVertical);

  useEffect(() => {
    currentHeaderVerticalRef.current = activeVertical;
  }, [activeVertical]);

  const cycleToNextVertical = () => {
    const now = Date.now();
    // Guard against duplicate execution (click2 + dblclick event collision)
    if (now - lastHeaderSwitchTimeRef.current < 400) {
      return;
    }
    lastHeaderSwitchTimeRef.current = now;

    const sequence = ['developer_os', 'broker_os', 'dental', 'salon'] as const;
    const current = currentHeaderVerticalRef.current;
    const currentIdx = sequence.indexOf(current as any);
    const nextIdx = currentIdx >= 0 ? (currentIdx + 1) % sequence.length : 0;
    const nextId = sequence[nextIdx];

    currentHeaderVerticalRef.current = nextId;
    setActiveVertical(nextId);
    onTabChange(nextId as TabType);
  };

  const handleHeaderOSClick = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();

    if (Date.now() - lastHeaderSwitchTimeRef.current < 400) {
      return;
    }

    const now = Date.now();
    const diff = now - lastHeaderClickTimeRef.current;

    if (diff > 0 && diff < 320) {
      if (headerClickTimerRef.current) {
        clearTimeout(headerClickTimerRef.current);
        headerClickTimerRef.current = null;
      }
      lastHeaderClickTimeRef.current = 0;
      cycleToNextVertical();
    } else {
      lastHeaderClickTimeRef.current = now;
      if (headerClickTimerRef.current) {
        clearTimeout(headerClickTimerRef.current);
      }
      headerClickTimerRef.current = setTimeout(() => {
        setIsWorkspaceOpen(true);
        headerClickTimerRef.current = null;
      }, 220);
    }
  };

  const handleHeaderOSDoubleClick = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (headerClickTimerRef.current) {
      clearTimeout(headerClickTimerRef.current);
      headerClickTimerRef.current = null;
    }
    lastHeaderClickTimeRef.current = 0;
    cycleToNextVertical();
  };

  const getHeaderVerticalIcon = (verticalId: string, className = "w-3.5 h-3.5") => {
    if (verticalId === 'salon') return <Scissors className={className} />;
    if (verticalId === 'developer_os') return <HardHat className={className} />;
    if (verticalId === 'broker_os') return <Building2 className={className} />;
    if (verticalId === 'real_estate') return <Building2 className={className} />;
    return <Stethoscope className={className} />;
  };

  // Developer authorization verification: only authorized developers in development/demo environments
  const [isDevAuthorized, setIsDevAuthorized] = useState(false);
  useEffect(() => {
    const isDev =
      process.env.NODE_ENV !== 'production' ||
      (typeof window !== 'undefined' && (
        window.location.hostname === 'localhost' ||
        window.location.hostname === '127.0.0.1' ||
        window.location.search.includes('developer=true')
      ));
    setIsDevAuthorized(isDev);
  }, []);

  // Close menus on outside click
  const searchMenuRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (avatarMenuRef.current && !avatarMenuRef.current.contains(e.target as Node)) {
        setIsAvatarMenuOpen(false);
      }
      if (searchMenuRef.current && !searchMenuRef.current.contains(e.target as Node)) {
        setIsSearchOpen(false);
      }
    };
    if (isAvatarMenuOpen || isSearchOpen) {
      window.addEventListener('mousedown', handleClickOutside);
    }
    return () => window.removeEventListener('mousedown', handleClickOutside);
  }, [isAvatarMenuOpen, isSearchOpen]);

  // Global ⌘K / Ctrl+K keyboard shortcut listener
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setIsSearchOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  // Primary workflow tabs in Mac floating dock toolbar (Connectors included exclusively here)
  const primaryTabs: { id: TabType; label: string; icon: React.ReactNode }[] = [
    { id: 'chats', label: 'Chats', icon: <MessageSquare className="w-4 h-4" /> },
    { id: 'automation', label: 'Automate', icon: <Workflow className="w-4 h-4" /> },
    { id: 'connectors', label: 'Connectors', icon: <Plug className="w-4 h-4" /> },
    { id: 'segments', label: 'Segments', icon: <Users className="w-4 h-4" /> },
    { id: 'templates', label: 'Templates', icon: <FileText className="w-4 h-4" /> },
    { id: 'broadcast', label: 'Broadcast', icon: <Megaphone className="w-4 h-4" /> },
    { id: 'suggestions', label: 'Suggestions', icon: <Sparkles className="w-4 h-4" /> },
  ];

  // Secondary extension tabs
  const secondaryTabs: { id: TabType; label: string; icon: React.ReactNode }[] = [
    { id: 'calendar', label: 'Calendar', icon: <Calendar className="w-4 h-4 text-sky-500" /> },
    { id: 'simulator', label: 'Flow Simulator', icon: <Play className="w-4 h-4 text-amber-500" /> },
  ];

  const activeSecondaryItem = secondaryTabs.find((t) => t.id === activeTab);

  // Operator presence status styling
  const presenceConfig: Record<string, { color: string; label: string; dot: string }> = {
    online: { color: 'bg-emerald-500', dot: 'bg-emerald-500', label: 'Online' },
    inclinic: { color: 'bg-amber-500', dot: 'bg-amber-500', label: 'In Clinic' },
    away: { color: 'bg-slate-400', dot: 'bg-slate-400', label: 'Away' },
    offline: { color: 'bg-rose-500', dot: 'bg-rose-500', label: 'Offline' }
  };
  const activePresence = presenceConfig[presenceStatus] || presenceConfig.online;

  // Demo simulated persona state for developer testing & simulation
  const [selectedPersona, setSelectedPersona] = useState<DemoPersona>(() => {
    if (typeof window !== 'undefined') {
      try {
        const saved = localStorage.getItem('tharo_demo_persona');
        if (saved) return JSON.parse(saved);
      } catch {}
    }
    return DEMO_PERSONAS[0];
  });

  const handleSelectPersona = (persona: DemoPersona) => {
    setSelectedPersona(persona);
    if (typeof window !== 'undefined') {
      try {
        localStorage.setItem('tharo_demo_persona', JSON.stringify(persona));
      } catch {}
    }
  };

  const adminName = selectedPersona.name;
  const initials = selectedPersona.avatarInitials;

  // Handle plan simulation selection
  const handleSelectDemoPlan = (plan: DemoPlanTier) => {
    setDemoPlan(plan);
    setIsAvatarMenuOpen(false);
  };

  return (
    <>
      {/* ── TOP NAVIGATION WRAPPER: RECTANGULAR FLOATING TRANSLUCENT TOOLBAR (MACOS DOCK INSPIRED) ── */}
      <div className="w-full pt-[calc(env(safe-area-inset-top,0px)+0.5rem)] pb-1.5 sm:pb-2 px-2 sm:px-3 lg:px-0 lg:pr-3 select-none shrink-0 z-30 transition-all duration-300">
        {/* The Floating Toolbar Rectangular Shell — Minimal curved corners, aligned symmetrically with main content container */}
        <header className="w-full h-[52px] sm:h-[58px] px-2 sm:px-3 md:px-4 flex items-center justify-between gap-1 sm:gap-2.5 rounded-xl sm:rounded-2xl bg-white/85 dark:bg-[#0f172a]/85 backdrop-blur-xl border border-slate-200/80 dark:border-slate-800/80 shadow-[0_8px_30px_rgb(0,0,0,0.06)] dark:shadow-[0_8px_30px_rgb(0,0,0,0.3)] transition-all duration-300 motion-reduce:transition-none">
          
          {/* Left Section: Back Button (desktop) + Mobile Drawer Trigger + Mobile Home + Primary Tabs */}
          <div className="flex items-center gap-1 sm:gap-1.5 min-w-0 flex-1 overflow-hidden h-full">
            {/* Back Button (Hidden on Mobile < 768px per Section 4) */}
            {onBack && (
              <button
                type="button"
                onClick={onBack}
                className="hidden md:flex p-2 sm:px-2.5 sm:py-1.5 rounded-lg sm:rounded-xl bg-slate-100/80 dark:bg-slate-800/80 hover:bg-slate-200/80 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-200/60 dark:border-slate-700/60 transition shadow-2xs cursor-pointer items-center gap-1 text-xs font-semibold shrink-0 group active:scale-95"
                title="Go back to previous page"
              >
                <ArrowLeft className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400 group-hover:text-slate-900 dark:group-hover:text-white transition" />
                <span className="hidden sm:inline text-[11.5px]">Back</span>
              </button>
            )}

            {/* Mobile Drawer Trigger (Mobile Only) */}
            <button
              onClick={() => setIsWorkspaceOpen(true)}
              className="lg:hidden p-1.5 sm:p-2 rounded-lg sm:rounded-xl bg-slate-100/80 dark:bg-slate-800/80 hover:bg-slate-200/80 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-200/60 dark:border-slate-700/60 transition shadow-2xs cursor-pointer shrink-0 active:scale-95"
              title="Open Navigation"
              aria-label="Open Navigation"
            >
              <Menu className="w-4 h-4" />
            </button>

            {/* Mobile Home Button */}
            <button
              onClick={() => {
                if (onHomeClick) {
                  onHomeClick();
                } else if (tenant?.vertical === 'dental') {
                  onTabChange('dental');
                } else {
                  onTabChange('chats');
                }
              }}
              className="lg:hidden p-1.5 sm:p-2 rounded-lg sm:rounded-xl bg-slate-100/80 dark:bg-slate-800/80 hover:bg-slate-200/80 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-200/60 dark:border-slate-700/60 transition shadow-2xs cursor-pointer shrink-0 active:scale-95"
              title="Home Dashboard"
              aria-label="Home Dashboard"
            >
              <Home className="w-4 h-4" />
            </button>

            {/* Mobile & Tablet OS Switcher Pill (Single tap: opens switcher drawer, Double tap: cycles next OS) */}
            <button
              type="button"
              onClick={handleHeaderOSClick}
              onDoubleClick={handleHeaderOSDoubleClick}
              className="lg:hidden flex items-center gap-1 sm:gap-1.5 px-2 py-1 sm:py-1.5 rounded-lg sm:rounded-xl bg-slate-100/90 dark:bg-slate-800/90 hover:bg-slate-200/80 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 border border-slate-200/60 dark:border-slate-700/60 transition shadow-2xs cursor-pointer active:scale-95 shrink-0 select-none"
              title={`${verticalConfig.displayName} • Tap: Open Switcher • Double tap: Next OS`}
            >
              <div className="w-4 h-4 rounded flex items-center justify-center shrink-0 text-teal-600 dark:text-teal-400">
                {getHeaderVerticalIcon(activeVertical, "w-3.5 h-3.5")}
              </div>
              <span className="text-[11px] font-bold truncate max-w-[85px] sm:max-w-none">
                {verticalConfig.shortName}
              </span>
              <ChevronsUpDown className="w-3 h-3 text-slate-400 shrink-0" />
            </button>

            {/* Desktop Mac Dock Navigation Tabs (Chats, Automate, Connectors, Segments, Templates, Broadcast, Suggestions) */}
            <nav className="hidden lg:flex items-center gap-0.5 xl:gap-1 h-full overflow-x-auto scrollbar-none min-w-0">
              {primaryTabs.map((tab) => {
                const isActive = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    onClick={() => onTabChange(tab.id)}
                    className={`relative flex items-center gap-1.5 px-2.5 xl:px-3 py-1.5 rounded-xl text-xs xl:text-[13px] font-medium transition-all duration-150 cursor-pointer whitespace-nowrap shrink-0 group ${
                      isActive
                        ? 'bg-[#008069]/10 dark:bg-emerald-500/15 text-[#008069] dark:text-emerald-400 font-bold shadow-2xs'
                        : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100/70 dark:hover:bg-slate-800/50'
                    }`}
                  >
                    <span className={`transition-transform duration-150 group-hover:scale-110 ${isActive ? 'text-[#008069] dark:text-emerald-400' : 'text-slate-500 dark:text-slate-400'}`}>
                      {tab.icon}
                    </span>
                    <span>{tab.label}</span>
                    {isActive && (
                      <span className="absolute bottom-0.5 left-1/2 -translate-x-1/2 h-0.5 w-1/2 bg-[#008069] dark:bg-emerald-400 rounded-full" />
                    )}
                  </button>
                );
              })}

              {/* Secondary extension tab (if active via Command Search) */}
              {activeSecondaryItem && (
                <button
                  key={activeSecondaryItem.id}
                  onClick={() => onTabChange(activeSecondaryItem.id)}
                  className="relative flex items-center gap-1.5 px-2.5 xl:px-3 py-1.5 rounded-xl text-xs xl:text-[13px] font-bold bg-[#008069]/10 text-[#008069] dark:text-emerald-400 transition-colors duration-150 cursor-pointer whitespace-nowrap shrink-0 group"
                >
                  {activeSecondaryItem.icon}
                  <span>{activeSecondaryItem.label}</span>
                  <span className="absolute bottom-0.5 left-1/2 -translate-x-1/2 h-0.5 w-1/2 bg-[#008069] rounded-full" />
                </button>
              )}
            </nav>
          </div>

          {/* Right Section: Icon-Only Search + Wallet + Notifications + Profile Avatar */}
          <div className="flex items-center justify-end gap-1 sm:gap-2 shrink-0 ml-auto">
            
            {/* 1. Icon-Only Search (⌘K) with Floating Dropdown Bar */}
            <div className="relative shrink-0" ref={searchMenuRef}>
              <button
                type="button"
                onClick={() => setIsSearchOpen((prev) => !prev)}
                className={`flex items-center justify-center w-7.5 h-7.5 sm:w-8 sm:h-8 rounded-lg sm:rounded-xl transition cursor-pointer shrink-0 border shadow-2xs hover:scale-105 active:scale-95 ${
                  isSearchOpen
                    ? 'bg-slate-200 dark:bg-slate-700 text-slate-900 dark:text-white border-slate-300 dark:border-slate-600'
                    : 'bg-slate-100/80 dark:bg-slate-800/80 hover:bg-slate-200/80 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 border-slate-200/60 dark:border-slate-700/60'
                }`}
                title="Search commands, OS, contacts, or actions (⌘K)"
                aria-label="Open Command Search"
              >
                <Search className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />
              </button>

              {/* Small Dropdown Bar appearing when clicked (styled like 2nd image) */}
              <CommandSearchModal
                isOpen={isSearchOpen}
                onClose={() => setIsSearchOpen(false)}
                tenant={tenant}
                onTabChange={onTabChange}
                onSelectCustomer={onSelectCustomer}
                onSeedDemo={onSeedDemo}
                onToggleWorkspace={() => setIsWorkspaceOpen(true)}
                onToggleDarkMode={onToggleDarkMode}
                isDarkMode={isDarkMode}
                activeVertical={activeVertical}
                onSwitchVertical={(v) => {
                  setActiveVertical(v as any);
                  if (v === 'developer_os') onTabChange('developer_os');
                  else if (v === 'broker_os') onTabChange('broker_os');
                  else if (v === 'salon') onTabChange('salon');
                  else onTabChange('chats');
                }}
              />
            </div>

            {/* 2. Wallet Balance Capsule — Direct Billing & Subscription Routing */}
            <button
              type="button"
              onClick={() => {
                if (onOpenBilling) {
                  onOpenBilling();
                } else if (onOpenSettings) {
                  onOpenSettings('billing');
                } else {
                  onOpenProfile?.();
                }
              }}
              className="flex items-center gap-1 sm:gap-1.5 bg-slate-100/80 dark:bg-slate-800/80 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 text-slate-700 dark:text-slate-200 hover:text-emerald-700 dark:hover:text-emerald-300 px-1.5 sm:px-2.5 py-1 sm:py-1.5 rounded-lg sm:rounded-xl text-[11px] sm:text-xs font-semibold transition cursor-pointer shrink-0 border border-slate-200/60 dark:border-slate-700/60 hover:border-emerald-300 dark:hover:border-emerald-700 shadow-2xs active:scale-95 group"
              title="Wallet Credits — click to manage Billing & Subscription"
              aria-label="Manage Billing and Subscription"
            >
              <Wallet className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 group-hover:scale-110 transition-transform shrink-0" />
              <span className="font-bold text-[#111b21] dark:text-white group-hover:text-emerald-700 dark:group-hover:text-emerald-300 text-[10.5px] sm:text-xs">
                ₹{(tenant?.walletBalance ?? 0).toFixed(2)}
              </span>
            </button>

            {/* 3. Real-time Notification Bell Capsule */}
            <button
              type="button"
              onClick={onOpenNotifications}
              className="relative flex items-center justify-center w-7.5 h-7.5 sm:w-8 sm:h-8 rounded-lg sm:rounded-xl bg-slate-100/80 dark:bg-slate-800/80 hover:bg-slate-200/80 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 transition cursor-pointer shrink-0 border border-slate-200/60 dark:border-slate-700/60 shadow-2xs hover:scale-105 active:scale-95"
              title="Notification Center"
              aria-label="Notifications"
            >
              <Bell className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-slate-600 dark:text-slate-300" />
              {unreadNotificationCount > 0 && (
                <span className="absolute -top-1 -right-1 min-w-[15px] sm:min-w-[17px] h-[15px] sm:h-[17px] px-1 bg-rose-500 text-white text-[8.5px] sm:text-[9px] font-bold rounded-full flex items-center justify-center animate-pulse shadow-xs">
                  {unreadNotificationCount > 9 ? '9+' : unreadNotificationCount}
                </span>
              )}
            </button>

            {/* 4. Options Menu (3 Vertical Dots) */}
            <div className="relative shrink-0" ref={avatarMenuRef}>
              <button
                type="button"
                onClick={() => setIsAvatarMenuOpen((prev) => !prev)}
                className={`flex items-center justify-center w-7.5 h-7.5 sm:w-8 sm:h-8 rounded-lg sm:rounded-xl transition cursor-pointer shrink-0 border shadow-2xs hover:scale-105 active:scale-95 ${
                  isAvatarMenuOpen
                    ? 'bg-slate-200 dark:bg-slate-700 text-slate-900 dark:text-white border-slate-300 dark:border-slate-600'
                    : 'bg-slate-100/80 dark:bg-slate-800/80 hover:bg-slate-200/80 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 border-slate-200/60 dark:border-slate-700/60'
                }`}
                title="Options Menu (Profile, Settings, Switch Branches & Demo)"
                aria-label="Options Menu"
              >
                <MoreVertical className="w-4 h-4 text-slate-600 dark:text-slate-300" />
              </button>

              {/* ── OPTIONS FLOATING RECTANGULAR DROPDOWN ── */}
              {isAvatarMenuOpen && (
                <div
                  onClick={(e) => e.stopPropagation()}
                  className="absolute right-0 mt-2 w-[calc(100vw-1.5rem)] max-w-[320px] sm:w-80 bg-white/95 dark:bg-[#0f172a]/95 backdrop-blur-xl rounded-xl sm:rounded-2xl border border-slate-200/80 dark:border-slate-800/80 shadow-2xl p-2.5 z-50 animate-in fade-in zoom-in-95 duration-150 text-xs max-h-[85vh] overflow-y-auto motion-reduce:animate-none"
                >
                  {/* Account Header Information */}
                  <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/60 dark:border-slate-700/60 mb-2">
                    <div className="flex items-center gap-2.5">
                      <div className="w-9 h-9 rounded-full bg-gradient-to-br from-[#008069] to-[#005c4b] text-white font-extrabold text-xs flex items-center justify-center shrink-0 shadow-2xs">
                        {initials}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <span className="font-extrabold text-slate-900 dark:text-white truncate">
                            {adminName}
                          </span>
                          <span className="text-[9.5px] font-bold px-1.5 py-0.2 rounded bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
                            {selectedPersona.role}
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                          <span className={`w-1.5 h-1.5 rounded-full ${activePresence.dot}`} />
                          <span className="capitalize">{activePresence.label}</span>
                          <span>•</span>
                          <span className="truncate">{currentBranch?.name || terminology.orgEntityNameDefault}</span>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* ── CLIENT OPTION 1: Go to Profile ── */}
                  <button
                    type="button"
                    onClick={() => {
                      setIsAvatarMenuOpen(false);
                      onOpenProfile?.();
                    }}
                    className="w-full flex items-center justify-between p-2.5 rounded-xl hover:bg-slate-100/80 dark:hover:bg-slate-800/80 transition text-left cursor-pointer group mb-1 border border-transparent hover:border-slate-200/60 dark:hover:border-slate-700/60"
                  >
                    <div className="flex items-center gap-2.5">
                      <div className="w-8 h-8 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 text-[#008069] dark:text-emerald-400 flex items-center justify-center shrink-0">
                        <User className="w-4 h-4" />
                      </div>
                      <div>
                        <div className="font-bold text-slate-900 dark:text-white group-hover:text-[#008069] dark:group-hover:text-emerald-400 transition-colors">
                          Go to Profile
                        </div>
                        <div className="text-[10.5px] text-slate-500 dark:text-slate-400">
                          Edit identity, credentials & avatar
                        </div>
                      </div>
                    </div>
                    <ArrowUpRight className="w-4 h-4 text-slate-400 group-hover:text-[#008069] group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-all" />
                  </button>

                  {/* ── CLIENT OPTION 2: Settings ── */}
                  <button
                    type="button"
                    onClick={() => {
                      setIsAvatarMenuOpen(false);
                      if (onOpenSettings) {
                        onOpenSettings(null);
                      } else {
                        onOpenProfile?.();
                      }
                    }}
                    className="w-full flex items-center justify-between p-2.5 rounded-xl hover:bg-slate-100/80 dark:hover:bg-slate-800/80 transition text-left cursor-pointer group mb-1 border border-transparent hover:border-slate-200/60 dark:hover:border-slate-700/60"
                  >
                    <div className="flex items-center gap-2.5">
                      <div className="w-8 h-8 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 flex items-center justify-center shrink-0">
                        <Settings className="w-4 h-4" />
                      </div>
                      <div>
                        <div className="font-bold text-slate-900 dark:text-white group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors">
                          Settings
                        </div>
                        <div className="text-[10.5px] text-slate-500 dark:text-slate-400">
                          Roles, branches, integrations, billing & security
                        </div>
                      </div>
                    </div>
                    <ArrowUpRight className="w-4 h-4 text-slate-400 group-hover:text-blue-600 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-all" />
                  </button>

                  {/* ── CLIENT OPTION 3: Switch Branches ── */}
                  <div className="border-t border-slate-100 dark:border-slate-800/80 pt-1 mb-1">
                    <button
                      type="button"
                      onClick={() => {
                        setIsBranchAccordionOpen((prev) => !prev);
                        if (!isBranchAccordionOpen) setIsDemoAccordionOpen(false);
                      }}
                      className="w-full flex items-center justify-between p-2.5 rounded-xl hover:bg-slate-100/80 dark:hover:bg-slate-800/80 transition text-left cursor-pointer group border border-transparent hover:border-slate-200/60 dark:hover:border-slate-700/60"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="w-8 h-8 rounded-lg bg-sky-50 dark:bg-sky-950/60 text-sky-600 dark:text-sky-400 flex items-center justify-center shrink-0">
                          <Building2 className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                          <div className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                            <span>Switch Branches</span>
                            <span className="text-[9.5px] font-mono px-1.5 py-0.2 rounded bg-slate-100 dark:bg-slate-800 text-slate-500 font-semibold">
                              {branches.length}
                            </span>
                          </div>
                          <div className="text-[10.5px] text-slate-500 dark:text-slate-400 truncate">
                            Active: <span className="font-semibold text-slate-700 dark:text-slate-300">{currentBranch?.name || terminology.orgEntityNameDefault}</span>
                          </div>
                        </div>
                      </div>
                      <ChevronDown className={`w-4 h-4 text-slate-400 transition-transform duration-200 ${isBranchAccordionOpen ? 'rotate-180' : ''}`} />
                    </button>

                    {/* Branch List Accordion Panel */}
                    {isBranchAccordionOpen && (
                      <div className="mt-1.5 p-1 rounded-xl bg-slate-50/80 dark:bg-slate-800/50 border border-slate-200/60 dark:border-slate-700/60 space-y-1 max-h-56 overflow-y-auto animate-in fade-in duration-150">
                        {/* Basic plan restriction warning */}
                        {demoPlan === 'BASIC' && (
                          <div className="p-2 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-[10.5px] text-amber-800 dark:text-amber-200 font-medium">
                            <span className="font-bold">Basic Plan:</span> 1 Branch allowance. Multi-branch switching requires Pro or Ultra.
                          </div>
                        )}

                        {branches.map((b) => {
                          const isSelected = (b.id || b.branchId) === selectedBranchId;
                          return (
                            <button
                              key={b.id || b.branchId}
                              type="button"
                              onClick={async () => {
                                if (demoPlan === 'BASIC' && !b.isPrimary) {
                                  openUpgradeModal();
                                  setIsAvatarMenuOpen(false);
                                  return;
                                }
                                const targetId = b.id || b.branchId || '';
                                const ok = await switchBranch(targetId);
                                if (ok) {
                                  setIsAvatarMenuOpen(false);
                                }
                              }}
                              className={`w-full text-left p-2 rounded-lg flex items-start justify-between gap-2 transition cursor-pointer ${
                                isSelected
                                  ? 'bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-300 dark:border-emerald-700 text-[#008069] dark:text-emerald-300'
                                  : 'hover:bg-white dark:hover:bg-slate-700/60 border border-transparent text-slate-700 dark:text-slate-300'
                              }`}
                            >
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center gap-1.5">
                                  <span className="font-bold text-xs truncate">
                                    {b.name}
                                  </span>
                                  {b.isPrimary && (
                                    <span className="text-[9px] font-extrabold uppercase px-1.5 py-0.2 rounded bg-indigo-50 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300 border border-indigo-200">
                                      HQ
                                    </span>
                                  )}
                                </div>
                                <p className="text-[10px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                                  {b.address}
                                </p>
                                <div className="text-[9.5px] text-slate-400 mt-0.5 flex items-center gap-1.5">
                                  <span>{b.chairsCount} Units</span>
                                  <span>•</span>
                                  <span>{b.city || 'Regional'}</span>
                                </div>
                              </div>

                              {isSelected ? (
                                <div className="w-5 h-5 rounded-full bg-[#008069] text-white flex items-center justify-center shrink-0 mt-0.5 shadow-2xs">
                                  <Check className="w-3 h-3" />
                                </div>
                              ) : demoPlan === 'BASIC' && !b.isPrimary ? (
                                <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300 shrink-0">
                                  Upgrade
                                </span>
                              ) : null}
                            </button>
                          );
                        })}

                        {/* Upgrade or Manage Branches Link */}
                        <div className="pt-1.5 border-t border-slate-200/60 dark:border-slate-700/60 flex items-center justify-between text-[11px] px-1">
                          <button
                            type="button"
                            onClick={() => {
                              setIsAvatarMenuOpen(false);
                              if (onOpenSettings) {
                                onOpenSettings('clinic');
                              } else {
                                onOpenProfile?.();
                              }
                            }}
                            className="w-full py-1 text-center font-bold text-[#008069] dark:text-emerald-400 hover:underline transition cursor-pointer flex items-center justify-center gap-1"
                          >
                            <span>Manage & Add Branches in Settings</span>
                            <ArrowUpRight className="w-3 h-3" />
                          </button>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* ── DEVELOPER OPTION 4: Demo (Testing & Simulation Utility) ── */}
                  <div className="border-t border-slate-100 dark:border-slate-800/80 pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        setIsDemoAccordionOpen((prev) => !prev);
                        if (!isDemoAccordionOpen) setIsBranchAccordionOpen(false);
                      }}
                      className="w-full flex items-center justify-between p-2.5 rounded-xl hover:bg-slate-100/80 dark:hover:bg-slate-800/80 transition text-left cursor-pointer group border border-transparent hover:border-slate-200/60 dark:hover:border-slate-700/60"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="w-8 h-8 rounded-lg bg-purple-50 dark:bg-purple-950/60 text-purple-600 dark:text-purple-400 flex items-center justify-center shrink-0">
                          <RotateCw className={`w-4 h-4 ${isLoadingDemo ? 'animate-spin' : ''}`} />
                        </div>
                        <div className="min-w-0">
                          <div className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                            <span>Demo (Developers)</span>
                            <span className="text-[9px] font-extrabold uppercase px-1.5 py-0.2 rounded bg-purple-100 dark:bg-purple-950 text-purple-700 dark:text-purple-300 border border-purple-200 dark:border-purple-800">
                              {demoPlan}
                            </span>
                          </div>
                          <div className="text-[10.5px] text-slate-500 dark:text-slate-400 truncate">
                            Switch plans, user personas & test seed data
                          </div>
                        </div>
                      </div>
                      <ChevronDown className={`w-4 h-4 text-slate-400 transition-transform duration-200 ${isDemoAccordionOpen ? 'rotate-180' : ''}`} />
                    </button>

                    {/* Demo Plan & User Persona Expandable Panel */}
                    {isDemoAccordionOpen && (
                      <div className="mt-1.5 p-2 rounded-xl bg-slate-50/90 dark:bg-slate-800/60 border border-slate-200/60 dark:border-slate-700/60 space-y-2.5 max-h-72 overflow-y-auto animate-in fade-in duration-150">
                        {/* 1. Plans Simulation */}
                        <div>
                          <div className="px-1 text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1 flex items-center justify-between">
                            <span>1. Switch Plan Tier</span>
                            <span className="text-purple-600 dark:text-purple-400 font-semibold">{demoPlan} Active</span>
                          </div>
                          <div className="space-y-1">
                            {/* Basic Plan */}
                            <button
                              type="button"
                              onClick={() => {
                                setDemoPlan('BASIC');
                              }}
                              className={`w-full text-left p-2 rounded-lg flex items-start justify-between gap-2 transition cursor-pointer ${
                                demoPlan === 'BASIC'
                                  ? 'bg-purple-50 dark:bg-purple-950/60 border border-purple-300 dark:border-purple-700 text-purple-700 dark:text-purple-300'
                                  : 'hover:bg-white dark:hover:bg-slate-700/60 border border-transparent text-slate-700 dark:text-slate-300'
                              }`}
                            >
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center gap-1.5">
                                  <span className="text-xs font-bold text-slate-900 dark:text-white">Basic Plan</span>
                                  <span className="text-[9px] font-mono px-1 py-0.2 rounded bg-slate-100 dark:bg-slate-800 text-slate-600">1 Branch</span>
                                </div>
                                <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5">
                                  Single branch only. Branch switching & adding triggers Upgrade Plan.
                                </p>
                              </div>
                              {demoPlan === 'BASIC' && <Check className="w-4 h-4 text-purple-600 shrink-0 mt-0.5" />}
                            </button>

                            {/* Pro Plan */}
                            <button
                              type="button"
                              onClick={() => {
                                setDemoPlan('PRO');
                              }}
                              className={`w-full text-left p-2 rounded-lg flex items-start justify-between gap-2 transition cursor-pointer ${
                                demoPlan === 'PRO'
                                  ? 'bg-purple-50 dark:bg-purple-950/60 border border-purple-300 dark:border-purple-700 text-purple-700 dark:text-purple-300'
                                  : 'hover:bg-white dark:hover:bg-slate-700/60 border border-transparent text-slate-700 dark:text-slate-300'
                              }`}
                            >
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center gap-1.5">
                                  <span className="text-xs font-bold text-slate-900 dark:text-white">Pro Plan</span>
                                  <span className="text-[9px] font-mono px-1 py-0.2 rounded bg-purple-100 dark:bg-purple-950 text-purple-700 dark:text-purple-300 border border-purple-200">3 Branches</span>
                                </div>
                                <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5">
                                  Multi-branch enabled. Switch branches across 3 authorized locations.
                                </p>
                              </div>
                              {demoPlan === 'PRO' && <Check className="w-4 h-4 text-purple-600 shrink-0 mt-0.5" />}
                            </button>

                            {/* Ultra Plan */}
                            <button
                              type="button"
                              onClick={() => {
                                setDemoPlan('ULTRA');
                              }}
                              className={`w-full text-left p-2 rounded-lg flex items-start justify-between gap-2 transition cursor-pointer ${
                                demoPlan === 'ULTRA'
                                  ? 'bg-purple-50 dark:bg-purple-950/60 border border-purple-300 dark:border-purple-700 text-purple-700 dark:text-purple-300'
                                  : 'hover:bg-white dark:hover:bg-slate-700/60 border border-transparent text-slate-700 dark:text-slate-300'
                              }`}
                            >
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center gap-1.5">
                                  <span className="text-xs font-bold text-slate-900 dark:text-white">Ultra / Enterprise Plan</span>
                                  <span className="text-[9px] font-mono px-1 py-0.2 rounded bg-purple-100 dark:bg-purple-950 text-purple-700 dark:text-purple-300 border border-purple-200">15 Branches</span>
                                </div>
                                <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5">
                                  Enterprise network with full multi-branch topology & unlimited access.
                                </p>
                              </div>
                              {demoPlan === 'ULTRA' && <Check className="w-4 h-4 text-purple-600 shrink-0 mt-0.5" />}
                            </button>
                          </div>
                        </div>

                        {/* 2. Switch Demo Users / Personas */}
                        <div className="pt-2 border-t border-slate-200/60 dark:border-slate-700/60">
                          <div className="px-1 text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1 flex items-center justify-between">
                            <span>2. Switch User Persona</span>
                            <span className="text-blue-600 dark:text-blue-400 font-semibold">{selectedPersona.role}</span>
                          </div>
                          <div className="space-y-1">
                            {DEMO_PERSONAS.map((persona) => {
                              const isPersonaSelected = selectedPersona.id === persona.id;
                              return (
                                <button
                                  key={persona.id}
                                  type="button"
                                  onClick={() => handleSelectPersona(persona)}
                                  className={`w-full text-left p-2 rounded-lg flex items-start justify-between gap-2 transition cursor-pointer ${
                                    isPersonaSelected
                                      ? 'bg-blue-50 dark:bg-blue-950/60 border border-blue-300 dark:border-blue-700 text-blue-700 dark:text-blue-300'
                                      : 'hover:bg-white dark:hover:bg-slate-700/60 border border-transparent text-slate-700 dark:text-slate-300'
                                  }`}
                                >
                                  <div className="min-w-0 flex-1">
                                    <div className="flex items-center gap-1.5">
                                      <span className="text-xs font-bold text-slate-900 dark:text-white truncate">{persona.name}</span>
                                      <span className="text-[9px] font-bold px-1.5 py-0.2 rounded bg-blue-100 dark:bg-blue-950 text-blue-700 dark:text-blue-300 shrink-0">
                                        {persona.role}
                                      </span>
                                    </div>
                                    <p className="text-[10px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                                      {persona.description}
                                    </p>
                                  </div>
                                  {isPersonaSelected && <Check className="w-3.5 h-3.5 text-blue-600 shrink-0 mt-0.5" />}
                                </button>
                              );
                            })}
                          </div>
                        </div>

                        {/* 3. Re-seed Mock Dataset */}
                        <div className="pt-2 border-t border-slate-200/60 dark:border-slate-700/60">
                          <button
                            type="button"
                            onClick={() => {
                              setIsAvatarMenuOpen(false);
                              onSeedDemo();
                            }}
                            className="w-full py-1.5 text-center font-bold text-xs text-indigo-600 dark:text-indigo-400 bg-indigo-50/70 hover:bg-indigo-100 dark:bg-indigo-950/40 dark:hover:bg-indigo-950/80 rounded-lg transition cursor-pointer flex items-center justify-center gap-1.5"
                          >
                            <RotateCw className={`w-3.5 h-3.5 ${isLoadingDemo ? 'animate-spin' : ''}`} />
                            <span>Reset & Re-Seed Mock Datasets</span>
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>

          </div>
        </header>
      </div>
    </>
  );
};
