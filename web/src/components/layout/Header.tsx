'use client';

import React, { useState, useEffect } from 'react';
import { TabType, Tenant, Customer } from '@/types';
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
    { id: 'segments', label: 'Segments', icon: <Users className="w-4 h-4" /> },
    { id: 'templates', label: 'Templates', icon: <FileText className="w-4 h-4" /> },
    { id: 'broadcast', label: 'Broadcast', icon: <Megaphone className="w-4 h-4" /> },
    { id: 'suggestions', label: 'Suggestions', icon: <Sparkles className="w-4 h-4" /> },
  ];

  // Secondary extension tabs (accessible if active via ⌘K Command Search)
  const secondaryTabs: { id: TabType; label: string; icon: React.ReactNode }[] = [
    { id: 'calendar', label: 'Calendar', icon: <Calendar className="w-4 h-4 text-sky-500" /> },
    { id: 'connectors', label: 'Connectors Hub', icon: <Plug className="w-4 h-4 text-emerald-500" /> },
    { id: 'simulator', label: 'Flow Simulator', icon: <Play className="w-4 h-4 text-amber-500" /> },
  ];

  const activeSecondaryItem = secondaryTabs.find((t) => t.id === activeTab);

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

          {/* Profile Avatar Capsule */}
          <button
            type="button"
            onClick={onOpenProfile || (() => setIsWorkspaceOpen(true))}
            className="w-8 h-8 rounded-full bg-gradient-to-br from-[#008069] to-[#005c4b] text-white font-bold text-xs flex items-center justify-center border-2 border-white dark:border-slate-700 shadow-xs cursor-pointer hover:scale-105 active:scale-95 transition shrink-0"
            title="Line profile & operator settings"
          >
            {tenant?.name?.charAt(0) || 'T'}
          </button>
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
