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
  X,
  Wallet,
  Phone,
  Plug,
  Sparkles,
  CheckCircle2,
  Cpu,
  Settings,
  ChevronRight,
  Workflow,
  Search,
  Bell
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
}) => {
  const [internalWorkspaceOpen, setInternalWorkspaceOpen] = useState(false);
  const isWorkspaceOpen = customIsWorkspaceOpen !== undefined ? customIsWorkspaceOpen : internalWorkspaceOpen;
  const setIsWorkspaceOpen = customSetIsWorkspaceOpen !== undefined ? customSetIsWorkspaceOpen : setInternalWorkspaceOpen;
  const [showAdapterInfo, setShowAdapterInfo] = useState(false);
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

  // Core navigation tabs for desktop header
  const tabs: { id: TabType; label: string; icon: React.ReactNode }[] = [
    { id: 'chats', label: 'Chats', icon: <MessageSquare className="w-4 h-4" /> },
    { id: 'automation', label: 'Automate', icon: <Workflow className="w-4 h-4" /> },
    { id: 'segments', label: 'Segments', icon: <Users className="w-4 h-4" /> },
    { id: 'templates', label: 'Templates', icon: <FileText className="w-4 h-4" /> },
    { id: 'calendar', label: 'Calendar', icon: <Calendar className="w-4 h-4" /> },
    { id: 'broadcast', label: 'Broadcast', icon: <Megaphone className="w-4 h-4" /> },
    { id: 'connectors', label: 'Connectors', icon: <Plug className="w-4 h-4" /> },
  ];

  return (
    <>
      <header className="h-[68px] px-3 sm:px-4 md:px-5 flex items-center justify-between gap-4 select-none shrink-0 z-20">
        {/* Left Anchor: Balanced width for true-center symmetry */}
        <div className="flex items-center gap-3 shrink-0 lg:flex-1 lg:max-w-[380px]">
          {/* Mobile Drawer Trigger */}
          <button
            onClick={() => setIsWorkspaceOpen(true)}
            className="lg:hidden p-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 transition shadow-2xs cursor-pointer"
            title="Open Workspace Menu"
          >
            <Menu className="w-4 h-4" />
          </button>
        </div>

        {/* Center: Broadened Completely with Symmetrically Orgasmic Squircle Edges */}
        <div className="hidden lg:flex flex-1 justify-center max-w-4xl min-w-0">
          <nav className="w-full flex items-center bg-white/90 dark:bg-slate-800/90 backdrop-blur-xl p-1.5 rounded-[22px] border border-slate-200/90 dark:border-slate-700/90 shadow-bento gap-1">
            {tabs.map((tab) => {
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  onClick={() => onTabChange(tab.id)}
                  className={`flex-1 flex items-center justify-center gap-2 py-2 px-3 sm:px-4 rounded-[16px] text-xs sm:text-[13px] font-semibold transition-all duration-200 cursor-pointer whitespace-nowrap ${
                    isActive
                      ? 'bg-[#111b21] dark:bg-white text-white dark:text-[#111b21] shadow-xs font-bold scale-[1.01]'
                      : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-slate-100/80 dark:hover:bg-slate-700/60'
                  }`}
                >
                  {tab.icon}
                  <span>{tab.label}</span>
                </button>
              );
            })}

            {/* Simulator Special Pill */}
            {activeTab === 'simulator' && (
              <button
                onClick={() => onTabChange('simulator')}
                className="flex-1 flex items-center justify-center gap-2 py-2 px-3 rounded-[16px] text-xs sm:text-[13px] font-bold bg-amber-400 text-amber-950 shadow-xs cursor-pointer scale-[1.01]"
              >
                <Play className="w-4 h-4 fill-current" />
                <span>Simulator</span>
              </button>
            )}
          </nav>
        </div>

        {/* Right: Modern Floating Utility Group (Symmetrically balanced width) */}
        <div className="flex items-center justify-end gap-2 shrink-0 lg:flex-1 lg:max-w-[380px]">
          {/* Quick Search Capsule */}
          <button
            onClick={() => setIsSearchOpen(true)}
            className="flex items-center gap-2 bg-white/80 dark:bg-slate-800/80 hover:bg-white dark:hover:bg-slate-750 text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white px-2.5 sm:px-3 py-1.5 rounded-full border border-slate-200/80 dark:border-slate-700/80 shadow-2xs text-xs font-medium transition cursor-pointer"
            title="Search chats, contacts, pages or actions (⌘K)"
          >
            <Search className="w-3.5 h-3.5 text-slate-400" />
            <span className="hidden sm:inline text-slate-400 dark:text-slate-500">Search...</span>
            <kbd className="hidden lg:inline text-[9px] bg-slate-100 dark:bg-slate-700 border border-slate-200 dark:border-slate-600 text-slate-500 dark:text-slate-400 px-1.5 py-0.2 rounded font-mono">
              ⌘K
            </kbd>
          </button>

          {/* Wallet Balance Capsule */}
          <div
            onClick={() => setIsWorkspaceOpen(true)}
            className="flex items-center gap-1.5 bg-white/80 dark:bg-slate-800/80 hover:bg-white dark:hover:bg-slate-750 text-slate-800 dark:text-slate-200 px-3 py-1.5 rounded-full border border-slate-200/80 dark:border-slate-700/80 shadow-2xs text-xs font-semibold transition cursor-pointer"
            title="Meta WhatsApp Wallet Credits"
          >
            <span className="text-[11px] text-slate-400 hidden sm:inline">Balance:</span>
            <span className="font-bold text-[#111b21] dark:text-white">
              ₹{(tenant?.walletBalance ?? 0).toFixed(2)}
            </span>
          </div>

          {/* Demo Data Seeder Capsule */}
          <button
            onClick={onSeedDemo}
            disabled={isLoadingDemo}
            className="hidden md:flex items-center gap-1.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200/80 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 px-3 py-1.5 rounded-full border border-slate-200 dark:border-slate-700 text-xs font-semibold transition cursor-pointer disabled:opacity-50"
            title="Re-seed demo customer journeys"
          >
            <RotateCw className={`w-3.5 h-3.5 ${isLoadingDemo ? 'animate-spin' : ''}`} />
            <span>{isLoadingDemo ? 'Seeding...' : 'Load Demo'}</span>
          </button>

          {/* Profile Avatar Capsule */}
          <button
            onClick={() => setIsWorkspaceOpen(true)}
            className="w-8.5 h-8.5 rounded-full bg-gradient-to-br from-[#008069] to-[#005c4b] text-white font-bold text-xs flex items-center justify-center border-2 border-white dark:border-slate-700 shadow-xs cursor-pointer hover:scale-105 active:scale-95 transition"
            title="Line profile & workspace settings"
          >
            {tenant?.name?.charAt(0) || 'T'}
          </button>
        </div>
      </header>

      {/* Domain Adapter Extensibility Modal */}
      {showAdapterInfo && (
        <div className="fixed inset-0 z-60 flex items-center justify-center bg-black/40 backdrop-blur-xs p-4">
          <div className="bg-white rounded-xl shadow-2xl max-w-md w-full p-5 border border-[#e9edef] space-y-3.5">
            <div className="flex items-center justify-between border-b border-[#e9edef] pb-2.5">
              <div className="flex items-center gap-2">
                <Plug className="w-4 h-4 text-[#008069]" />
                <h3 className="font-bold text-sm text-[#111b21]">Domain Adapter Framework</h3>
              </div>
              <button
                onClick={() => setShowAdapterInfo(false)}
                className="p-1 rounded-full text-[#54656f] hover:bg-[#e9edef] transition"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs text-[#54656f] leading-relaxed">
              Tharo OS is designed as a headless messaging kernel. You can plug in custom industry adapters by implementing the <code className="px-1.5 py-0.5 rounded bg-[#f0f2f5] font-mono text-[11px] text-[#111b21]">IVerticalAdapter</code> interface:
            </p>

            <div className="p-3 bg-[#f0f2f5] rounded-lg font-mono text-[11px] text-[#111b21] space-y-1 border border-[#e9edef]">
              <div className="text-[#008069] font-semibold">// Location: kernel-os/src/adapters/</div>
              <div>• DentalAdapter (EHR, Appointments)</div>
              <div>• RealEstateAdapter (Site Visits, Inquiries)</div>
              <div>• SalonAdapter (Services & Stylists)</div>
              <div className="text-[#54656f] pt-1">
                Register any new vertical in <span className="font-semibold">adaptersRegistry</span> Map.
              </div>
            </div>

            <div className="flex justify-end pt-2">
              <button
                type="button"
                onClick={() => setShowAdapterInfo(false)}
                className="px-4 py-1.5 bg-[#008069] hover:bg-[#00725c] text-white text-xs font-semibold rounded-lg transition"
              >
                Got It
              </button>
            </div>
          </div>
        </div>
      )}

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
