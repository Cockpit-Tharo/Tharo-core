'use client';

import React, { useState, useEffect, useRef } from 'react';
import { TabType, Tenant, Customer } from '@/types';
import { useBranch } from '@/context/BranchContext';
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
  Check,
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
  onHomeClick?: () => void;
  onBack?: () => void;
}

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
  onHomeClick,
  onBack,
}) => {
  const [internalWorkspaceOpen, setInternalWorkspaceOpen] = useState(false);
  const isWorkspaceOpen = customIsWorkspaceOpen !== undefined ? customIsWorkspaceOpen : internalWorkspaceOpen;
  const setIsWorkspaceOpen = customSetIsWorkspaceOpen !== undefined ? customSetIsWorkspaceOpen : setInternalWorkspaceOpen;
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [isBranchDropdownOpen, setIsBranchDropdownOpen] = useState(false);
  const branchDropdownRef = useRef<HTMLDivElement>(null);

  // Global branch context
  const { branches, currentBranch, selectedBranchId, switchBranch, presenceStatus } = useBranch();

  // Close branch dropdown on outside click
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (branchDropdownRef.current && !branchDropdownRef.current.contains(e.target as Node)) {
        setIsBranchDropdownOpen(false);
      }
    };
    if (isBranchDropdownOpen) {
      window.addEventListener('mousedown', handleClickOutside);
    }
    return () => window.removeEventListener('mousedown', handleClickOutside);
  }, [isBranchDropdownOpen]);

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

  const isDentalActive = tenant?.vertical === 'dental' || activeTab === 'dental';

  // Core primary workflow tabs always directly accessible in desktop header
  const primaryTabs: { id: TabType; label: string; icon: React.ReactNode }[] = [
    { id: 'chats', label: 'Chats', icon: <MessageSquare className="w-4 h-4" /> },
    { id: 'automation', label: 'Automate', icon: <Workflow className="w-4 h-4" /> },
    { id: 'connectors', label: 'Connectors', icon: <Plug className="w-4 h-4" /> },
    { id: 'segments', label: 'Segments', icon: <Users className="w-4 h-4" /> },
    { id: 'templates', label: 'Templates', icon: <FileText className="w-4 h-4" /> },
    { id: 'broadcast', label: 'Broadcast', icon: <Megaphone className="w-4 h-4" /> },
    { id: 'suggestions', label: 'Suggestions', icon: <Sparkles className="w-4 h-4" /> },
  ];

  // Secondary extension tabs (accessible if active via ⌘K Command Search)
  const secondaryTabs: { id: TabType; label: string; icon: React.ReactNode }[] = [
    { id: 'calendar', label: 'Calendar', icon: <Calendar className="w-4 h-4 text-sky-500" /> },
    { id: 'simulator', label: 'Flow Simulator', icon: <Play className="w-4 h-4 text-amber-500" /> },
  ];

  const activeSecondaryItem = secondaryTabs.find((t) => t.id === activeTab);

  // Presence status styling
  const presenceConfig: Record<string, { color: string; label: string }> = {
    online: { color: 'bg-emerald-500', label: 'Online' },
    inclinic: { color: 'bg-amber-500', label: 'In Clinic' },
    away: { color: 'bg-slate-400', label: 'Away' },
    offline: { color: 'bg-rose-500', label: 'Offline' }
  };
  const activePresence = presenceConfig[presenceStatus] || presenceConfig.online;

  return (
    <>
      <header className="h-[64px] px-3 sm:px-4 md:px-5 flex items-center justify-between gap-2 lg:gap-3 select-none shrink-0 z-20 w-full border-b border-slate-200/60 dark:border-slate-800/80 bg-white/95 dark:bg-[#0f172a]/95 backdrop-blur-sm">
        {/* Left Section: Back Button + Mobile Drawer Trigger + Navigation Tabs */}
        <div className="flex items-center gap-1 sm:gap-1.5 min-w-0 flex-1 overflow-hidden h-full">
          {/* Small Back Button (Desktop & Mobile) */}
          {onBack && (
            <button
              type="button"
              onClick={onBack}
              className="p-2 sm:px-2.5 sm:py-1.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700/80 transition shadow-2xs cursor-pointer flex items-center gap-1 text-xs font-semibold shrink-0 group"
              title="Go back to previous page"
            >
              <ArrowLeft className="w-4 h-4 text-slate-500 dark:text-slate-400 group-hover:text-slate-900 dark:group-hover:text-white transition" />
              <span className="hidden sm:inline">Back</span>
            </button>
          )}

          {/* Mobile Drawer Trigger */}
          <button
            onClick={() => setIsWorkspaceOpen(true)}
            className="lg:hidden p-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 transition shadow-2xs cursor-pointer shrink-0"
            title="Open Domain Hub"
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
            className="lg:hidden p-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 transition shadow-2xs cursor-pointer shrink-0"
            title="Home Dashboard"
          >
            <Home className="w-4 h-4" />
          </button>

          {/* Navigation Tabs — Adaptive Primary Tabs + "More" Popover with Zero Overlap Guarantee */}
          <nav className="hidden lg:flex items-center gap-0.5 h-full overflow-x-auto scrollbar-none min-w-0">
            {primaryTabs.map((tab) => {
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  onClick={() => onTabChange(tab.id)}
                  className={`relative flex items-center gap-1.5 px-2 xl:px-2.5 2xl:px-3 py-2 text-xs xl:text-[13px] font-medium transition-colors duration-150 cursor-pointer whitespace-nowrap shrink-0 h-full group ${
                    isActive
                      ? 'text-[#111b21] dark:text-white font-semibold'
                      : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
                  }`}
                >
                  {tab.icon}
                  <span>{tab.label}</span>
                  {isActive && (
                    <span className="absolute bottom-0 left-1/2 -translate-x-1/2 h-0.5 w-5/6 bg-[#008069] rounded-full" />
                  )}
                </button>
              );
            })}

            {/* If a secondary extension tab is active via Command Search, display it cleanly in nav */}
            {activeSecondaryItem && (
              <button
                key={activeSecondaryItem.id}
                onClick={() => onTabChange(activeSecondaryItem.id)}
                className="relative flex items-center gap-1.5 px-2 xl:px-2.5 2xl:px-3 py-2 text-xs xl:text-[13px] font-semibold text-[#008069] dark:text-emerald-400 transition-colors duration-150 cursor-pointer whitespace-nowrap shrink-0 h-full group"
              >
                {activeSecondaryItem.icon}
                <span>{activeSecondaryItem.label}</span>
                <span className="absolute bottom-0 left-1/2 -translate-x-1/2 h-0.5 w-5/6 bg-[#008069] rounded-full" />
              </button>
            )}
          </nav>
        </div>

        {/* Right Section: Compact Floating Utility Group (Strictly Anchored to the right) */}
        <div className="flex items-center justify-end gap-1.5 sm:gap-2 shrink-0 ml-auto">
          {/* Global Branch Switcher Capsule */}
          <div className="relative" ref={branchDropdownRef}>
            <button
              type="button"
              onClick={() => setIsBranchDropdownOpen((prev) => !prev)}
              className="flex items-center gap-1 sm:gap-1.5 bg-slate-100/90 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 px-2 sm:px-2.5 py-1.5 rounded-xl text-xs font-semibold transition cursor-pointer shrink-0 border border-slate-200/60 dark:border-slate-700/60 shadow-2xs"
              title={`Active Clinic Branch: ${currentBranch?.name || 'ABC Clinic Calicut'} • Click to switch`}
            >
              <Building2 className="w-3.5 h-3.5 text-[#008069] dark:text-emerald-400 shrink-0" />
              <span className="truncate max-w-[100px] sm:max-w-[130px] md:max-w-[150px] text-[11px] sm:text-xs">
                {currentBranch?.name || 'ABC Clinic Calicut'}
              </span>
              <ChevronDown className={`w-3 h-3 text-slate-400 transition-transform duration-200 shrink-0 ${isBranchDropdownOpen ? 'rotate-180' : ''}`} />
            </button>

            {/* Branch Switcher Dropdown Menu */}
            {isBranchDropdownOpen && (
              <div
                onClick={(e) => e.stopPropagation()}
                className="absolute right-0 mt-2 w-72 sm:w-80 bg-white dark:bg-[#0f172a] rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xl p-2 z-50 animate-in fade-in zoom-in-95 duration-150"
              >
                <div className="px-3 py-2 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
                  <div className="text-[10.5px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                    Switch Clinic Branch
                  </div>
                  <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400">
                    {branches.length} Location{branches.length > 1 ? 's' : ''}
                  </span>
                </div>

                <div className="py-1 max-h-60 overflow-y-auto space-y-1">
                  {branches.map((b) => {
                    const isSelected = (b.id || b.branchId) === selectedBranchId;
                    return (
                      <button
                        key={b.id || b.branchId}
                        type="button"
                        onClick={async () => {
                          const targetId = b.id || b.branchId || '';
                          const ok = await switchBranch(targetId);
                          if (ok) setIsBranchDropdownOpen(false);
                        }}
                        className={`w-full text-left p-2.5 rounded-xl flex items-start justify-between gap-2 transition cursor-pointer ${
                          isSelected
                            ? 'bg-emerald-50/80 dark:bg-emerald-950/40 border border-emerald-300/80 dark:border-emerald-700/80'
                            : 'hover:bg-slate-50 dark:hover:bg-slate-800/60 border border-transparent'
                        }`}
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            <span className={`text-xs font-bold truncate ${isSelected ? 'text-[#008069] dark:text-emerald-300' : 'text-slate-800 dark:text-slate-200'}`}>
                              {b.name}
                            </span>
                            {b.isPrimary && (
                              <span className="text-[9px] font-extrabold uppercase px-1.5 py-0.2 rounded bg-indigo-50 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800">
                                HQ
                              </span>
                            )}
                          </div>
                          <p className="text-[10.5px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                            {b.address}
                          </p>
                          <div className="text-[10px] text-slate-400 mt-0.5 flex items-center gap-2">
                            <span>{b.chairsCount} Chairs</span>
                            <span>•</span>
                            <span>{b.type || 'Satellite'}</span>
                          </div>
                        </div>

                        {isSelected && (
                          <div className="w-5 h-5 rounded-full bg-[#008069] text-white flex items-center justify-center shrink-0 mt-0.5 shadow-2xs">
                            <Check className="w-3 h-3" />
                          </div>
                        )}
                      </button>
                    );
                  })}
                </div>

                <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs px-1">
                  <button
                    type="button"
                    onClick={() => {
                      setIsBranchDropdownOpen(false);
                      onOpenProfile?.();
                    }}
                    className="w-full py-1.5 text-center font-bold text-xs text-[#008069] dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 rounded-xl transition cursor-pointer flex items-center justify-center gap-1"
                  >
                    <Building2 className="w-3.5 h-3.5" />
                    <span>Manage & Add Branches</span>
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Quick Search Capsule */}
          <button
            onClick={() => setIsSearchOpen(true)}
            className="flex items-center gap-1.5 bg-slate-100/80 dark:bg-slate-800 hover:bg-slate-200/80 dark:hover:bg-slate-700 text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200 px-2 sm:px-2.5 py-1.5 rounded-xl border-0 text-xs font-medium transition cursor-pointer shrink-0"
            title="Search chats, contacts, pages or actions (⌘K)"
          >
            <Search className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            <span className="hidden 2xl:inline text-slate-400 dark:text-slate-500 text-[11px]">Search...</span>
            <kbd className="hidden sm:inline text-[9px] bg-white dark:bg-slate-700 border border-slate-200 dark:border-slate-600 text-slate-500 dark:text-slate-400 px-1 py-0.2 rounded font-mono shadow-2xs">
              ⌘K
            </kbd>
          </button>

          {/* Wallet Balance Capsule */}
          <div
            onClick={() => setIsWorkspaceOpen(true)}
            className="flex items-center gap-1.5 bg-slate-100/80 dark:bg-slate-800 hover:bg-slate-200/80 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 px-2 sm:px-2.5 py-1.5 rounded-xl text-xs font-semibold transition cursor-pointer shrink-0"
            title="Meta WhatsApp Wallet Credits — click to view"
          >
            <Wallet className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <span className="font-bold text-[#111b21] dark:text-white">
              ₹{(tenant?.walletBalance ?? 0).toFixed(2)}
            </span>
          </div>

          {/* Real-time Notification Bell Capsule */}
          <button
            type="button"
            onClick={onOpenNotifications}
            className="relative flex items-center justify-center w-8 h-8 rounded-xl bg-slate-100/80 dark:bg-slate-800 hover:bg-slate-200/80 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 transition cursor-pointer shrink-0"
            title="Real-time WhatsApp Notification Center"
          >
            <Bell className="w-4 h-4 text-slate-600 dark:text-slate-300" />
            {unreadNotificationCount > 0 && (
              <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 bg-red-500 text-white text-[9px] font-bold rounded-full flex items-center justify-center animate-pulse shadow-xs">
                {unreadNotificationCount > 9 ? '9+' : unreadNotificationCount}
              </span>
            )}
          </button>

          {/* Demo Data Seeder Capsule */}
          <button
            onClick={onSeedDemo}
            disabled={isLoadingDemo}
            className="hidden xl:flex items-center gap-1.5 bg-transparent hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 dark:text-slate-400 px-2 py-1.5 rounded-xl text-xs font-medium transition cursor-pointer disabled:opacity-40 shrink-0"
            title="Re-seed demo customer journeys"
          >
            <RotateCw className={`w-3.5 h-3.5 ${isLoadingDemo ? 'animate-spin' : ''}`} />
            <span className="hidden 2xl:inline">{isLoadingDemo ? 'Seeding...' : 'Load Demo'}</span>
          </button>

          {/* Profile Avatar Capsule with Presence Indicator Dot */}
          <div className="relative shrink-0">
            <button
              type="button"
              onClick={onOpenProfile || (() => setIsWorkspaceOpen(true))}
              className="w-8 h-8 rounded-full bg-gradient-to-br from-[#008069] to-[#005c4b] text-white font-bold text-xs flex items-center justify-center border-2 border-white dark:border-slate-700 shadow-xs cursor-pointer hover:scale-105 active:scale-95 transition shrink-0"
              title={`Super Admin: Dr. Aryan Mehta • Availability: ${activePresence.label}`}
            >
              {tenant?.name?.charAt(0) || 'T'}
            </button>
            <span
              className={`absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full border-2 border-white dark:border-slate-900 ${activePresence.color} shadow-xs`}
              title={`Status: ${activePresence.label}`}
            />
          </div>
        </div>
      </header>

      {/* Command Search Palette Modal */}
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
      />
    </>
  );
};
