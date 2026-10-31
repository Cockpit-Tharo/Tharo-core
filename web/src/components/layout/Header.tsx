'use client';

import React, { useState, useEffect, useRef } from 'react';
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
  Bell,
  MoreHorizontal,
  ChevronDown,
  ShieldCheck,
  Sliders,
  Activity,
  Server,
  Lock,
  ExternalLink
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
}) => {
  const [internalWorkspaceOpen, setInternalWorkspaceOpen] = useState(false);
  const isWorkspaceOpen = customIsWorkspaceOpen !== undefined ? customIsWorkspaceOpen : internalWorkspaceOpen;
  const setIsWorkspaceOpen = customSetIsWorkspaceOpen !== undefined ? customSetIsWorkspaceOpen : setInternalWorkspaceOpen;
  const [showAdapterInfo, setShowAdapterInfo] = useState(false);
  const [showSystemHealthModal, setShowSystemHealthModal] = useState(false);
  const [showWorkspaceRulesModal, setShowWorkspaceRulesModal] = useState(false);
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

  // Core primary workflow tabs always directly accessible in desktop header
  const primaryTabs: { id: TabType; label: string; icon: React.ReactNode }[] = [
    { id: 'chats', label: 'Chats', icon: <MessageSquare className="w-4 h-4" /> },
    { id: 'automation', label: 'Automate', icon: <Workflow className="w-4 h-4" /> },
    { id: 'segments', label: 'Segments', icon: <Users className="w-4 h-4" /> },
    { id: 'templates', label: 'Templates', icon: <FileText className="w-4 h-4" /> },
    { id: 'broadcast', label: 'Broadcast', icon: <Megaphone className="w-4 h-4" /> },
    { id: 'suggestions', label: 'Suggestions', icon: <Sparkles className="w-4 h-4" /> },
  ];

  // Secondary extension tabs housed gracefully in the More (···) popover menu
  const secondaryTabs: { id: TabType; label: string; icon: React.ReactNode; description: string }[] = [
    { id: 'calendar', label: 'Calendar', icon: <Calendar className="w-4 h-4 text-sky-500" />, description: 'Scheduled dispatches & bookings' },
    { id: 'connectors', label: 'Connectors Hub', icon: <Plug className="w-4 h-4 text-emerald-500" />, description: 'Payments, CAPI & Telephony integrations' },
    { id: 'simulator', label: 'Flow Simulator', icon: <Play className="w-4 h-4 text-amber-500" />, description: 'Interactive webhook & rule sandbox' },
  ];

  const [isMoreOpen, setIsMoreOpen] = useState(false);
  const moreRef = useRef<HTMLDivElement>(null);

  const isSecondaryActive = secondaryTabs.some((t) => t.id === activeTab);
  const activeSecondaryItem = secondaryTabs.find((t) => t.id === activeTab);

  // Close "More" dropdown when clicking outside
  useEffect(() => {
    const handleOutsideClick = (e: MouseEvent) => {
      if (moreRef.current && !moreRef.current.contains(e.target as Node)) {
        setIsMoreOpen(false);
      }
    };
    if (isMoreOpen) {
      document.addEventListener('mousedown', handleOutsideClick);
    }
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
    };
  }, [isMoreOpen]);

  return (
    <>
      <header className="h-[64px] px-3 sm:px-4 md:px-5 flex items-center justify-between gap-2 lg:gap-3 select-none shrink-0 z-20 w-full border-b border-slate-200/60 dark:border-slate-800/80 bg-white/95 dark:bg-[#0f172a]/95 backdrop-blur-sm">
        {/* Left Section: Mobile Drawer Trigger + Navigation Tabs */}
        <div className="flex items-center gap-1 sm:gap-1.5 min-w-0 flex-1 overflow-hidden h-full">
          {/* Mobile Drawer Trigger */}
          <button
            onClick={() => setIsWorkspaceOpen(true)}
            className="lg:hidden p-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 transition shadow-2xs cursor-pointer shrink-0"
            title="Open Domain Hub"
          >
            <Menu className="w-4 h-4" />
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

            {/* "More (···)" Adaptive Dropdown */}
            <div ref={moreRef} className="relative h-full flex items-center shrink-0">
              <button
                type="button"
                onClick={() => setIsMoreOpen(!isMoreOpen)}
                className={`relative flex items-center gap-1 px-2 xl:px-2.5 py-2 text-xs xl:text-[13px] font-medium transition-colors duration-150 cursor-pointer whitespace-nowrap h-full rounded-lg ${
                  isSecondaryActive
                    ? 'text-[#008069] dark:text-emerald-400 font-semibold'
                    : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
                }`}
                title="More tools & integrations"
              >
                <MoreHorizontal className="w-4 h-4" />
                <span className="hidden xl:inline">
                  {isSecondaryActive ? activeSecondaryItem?.label : 'More'}
                </span>
                <ChevronDown className={`w-3 h-3 text-slate-400 transition-transform duration-150 ${isMoreOpen ? 'rotate-180' : ''}`} />
                {isSecondaryActive && (
                  <span className="absolute bottom-0 left-1/2 -translate-x-1/2 h-0.5 w-5/6 bg-[#008069] rounded-full" />
                )}
              </button>

              {/* Popover Dropdown Menu */}
              {isMoreOpen && (
                <div className="absolute left-0 top-[calc(100%+4px)] w-72 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 shadow-2xl p-1.5 z-50 animate-in fade-in slide-in-from-top-1 duration-150 space-y-1.5">
                  {/* Category 1: Extensions */}
                  <div className="px-2.5 pt-1 pb-0.5 text-[9.5px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                    Extensions & Tools
                  </div>
                  {secondaryTabs.map((item) => {
                    const isItemActive = activeTab === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          onTabChange(item.id);
                          setIsMoreOpen(false);
                        }}
                        className={`w-full flex items-start gap-2.5 p-2 rounded-xl text-left transition cursor-pointer ${
                          isItemActive
                            ? 'bg-[#008069]/10 text-[#008069] dark:bg-emerald-500/15 dark:text-emerald-300 font-semibold'
                            : 'hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300'
                        }`}
                      >
                        <div className="mt-0.5 shrink-0">{item.icon}</div>
                        <div className="min-w-0 flex-1">
                          <div className="text-xs font-semibold leading-tight flex items-center justify-between">
                            <span>{item.label}</span>
                            {isItemActive && (
                              <span className="w-1.5 h-1.5 rounded-full bg-[#008069] dark:bg-emerald-400 shrink-0" />
                            )}
                          </div>
                          <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                            {item.description}
                          </div>
                        </div>
                      </button>
                    );
                  })}

                  {/* Category 2: System Telemetry & Rules (Moved from Sidebar) */}
                  <div className="pt-1.5 border-t border-slate-100 dark:border-slate-800">
                    <div className="px-2.5 pb-0.5 text-[9.5px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                      System & Telemetry
                    </div>

                    {/* Cloud API Status */}
                    <button
                      type="button"
                      onClick={() => {
                        setIsMoreOpen(false);
                        setShowSystemHealthModal(true);
                      }}
                      className="w-full flex items-start gap-2.5 p-2 rounded-xl text-left transition cursor-pointer hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 group"
                    >
                      <div className="mt-0.5 shrink-0">
                        <ShieldCheck className="w-4 h-4 text-emerald-500" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-semibold leading-tight flex items-center justify-between">
                          <span>Cloud API Status</span>
                          <span className="text-[9px] font-bold px-1.5 py-0.2 rounded-full bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800">
                            24ms Live
                          </span>
                        </div>
                        <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                          Graph v21.0 • CAPI HMAC Active
                        </div>
                      </div>
                    </button>

                    {/* Workspace Rules */}
                    <button
                      type="button"
                      onClick={() => {
                        setIsMoreOpen(false);
                        setShowWorkspaceRulesModal(true);
                      }}
                      className="w-full flex items-start gap-2.5 p-2 rounded-xl text-left transition cursor-pointer hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 group"
                    >
                      <div className="mt-0.5 shrink-0">
                        <Sliders className="w-4 h-4 text-slate-500 dark:text-slate-400" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-semibold leading-tight flex items-center justify-between">
                          <span>Workspace Rules</span>
                          <span className="text-[9px] font-bold px-1.5 py-0.2 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 border border-slate-200 dark:border-slate-700">
                            Enforced
                          </span>
                        </div>
                        <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                          Kernel v2.4 • Multi-Tenant Scope
                        </div>
                      </div>
                    </button>
                  </div>

                  {/* Category 3: Developer Environment */}
                  <div className="pt-1.5 border-t border-slate-100 dark:border-slate-800">
                    <button
                      type="button"
                      onClick={async () => {
                        setIsMoreOpen(false);
                        await onSeedDemo();
                      }}
                      disabled={isLoadingDemo}
                      className="w-full flex items-start gap-2.5 p-2 rounded-xl text-left transition cursor-pointer hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 group disabled:opacity-50"
                    >
                      <div className="mt-0.5 shrink-0">
                        <RotateCw className={`w-4 h-4 text-amber-500 ${isLoadingDemo ? 'animate-spin' : ''}`} />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-semibold leading-tight flex items-center justify-between">
                          <span>Reset Demo Data</span>
                          {isLoadingDemo && (
                            <span className="text-[9px] text-amber-600 dark:text-amber-400 font-bold">Seeding...</span>
                          )}
                        </div>
                        <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                          Reload sample chats, templates & leads
                        </div>
                      </div>
                    </button>
                  </div>
                </div>
              )}
            </div>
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

      {/* Cloud API & System Health Modal */}
      {showSystemHealthModal && (
        <div className="fixed inset-0 z-60 flex items-center justify-center bg-black/40 backdrop-blur-xs p-4 animate-in fade-in duration-150">
          <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-2xl max-w-md w-full p-5 border border-slate-200 dark:border-slate-800 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center border border-emerald-200 dark:border-emerald-800">
                  <ShieldCheck className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-bold text-sm text-slate-900 dark:text-white">Cloud API & System Health</h3>
                  <p className="text-[10px] text-slate-500 dark:text-slate-400">Real-time Meta Graph telemetry & gateway latency</p>
                </div>
              </div>
              <button
                onClick={() => setShowSystemHealthModal(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2 text-xs">
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700/60">
                <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Meta Graph API</div>
                <div className="font-bold text-sm text-slate-900 dark:text-white mt-0.5">v21.0 Online</div>
                <div className="text-[10px] text-emerald-600 dark:text-emerald-400 font-semibold mt-1 flex items-center gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                  Connected
                </div>
              </div>

              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700/60">
                <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Webhook Ingestion</div>
                <div className="font-bold text-sm text-emerald-600 dark:text-emerald-400 mt-0.5 font-mono">24 ms</div>
                <div className="text-[10px] text-slate-500 dark:text-slate-400 mt-1">P99 SLA &lt; 80ms</div>
              </div>

              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700/60">
                <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">CAPI Security</div>
                <div className="font-bold text-xs text-slate-900 dark:text-white mt-0.5">HMAC-SHA256</div>
                <div className="text-[10px] text-emerald-600 dark:text-emerald-400 font-semibold mt-1">Signatures Validated</div>
              </div>

              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700/60">
                <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Dispatch Rate</div>
                <div className="font-bold text-xs text-slate-900 dark:text-white mt-0.5">Leaky Bucket</div>
                <div className="text-[10px] text-slate-500 dark:text-slate-400 mt-1">80 msg/sec Safe Ceiling</div>
              </div>
            </div>

            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700/60 text-xs space-y-1 font-mono">
              <div className="text-[10px] text-slate-400 uppercase tracking-wider font-sans font-bold">Cloud Phone Number ID</div>
              <div className="text-slate-800 dark:text-slate-200 text-xs select-all">109283746592019</div>
            </div>

            <div className="flex justify-end pt-1">
              <button
                type="button"
                onClick={() => setShowSystemHealthModal(false)}
                className="px-4 py-1.5 bg-[#008069] hover:bg-[#00725c] text-white text-xs font-semibold rounded-xl transition cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Workspace Governance & Rules Modal */}
      {showWorkspaceRulesModal && (
        <div className="fixed inset-0 z-60 flex items-center justify-center bg-black/40 backdrop-blur-xs p-4 animate-in fade-in duration-150">
          <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-2xl max-w-md w-full p-5 border border-slate-200 dark:border-slate-800 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 flex items-center justify-center border border-slate-200 dark:border-slate-700">
                  <Sliders className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-bold text-sm text-slate-900 dark:text-white">Workspace Governance & Rules</h3>
                  <p className="text-[10px] text-slate-500 dark:text-slate-400">Multi-tenant policies & security parameters</p>
                </div>
              </div>
              <button
                onClick={() => setShowWorkspaceRulesModal(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2.5 text-xs">
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700/60 space-y-1">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Tenant Scope Isolation</span>
                  <span className="text-[9.5px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800">
                    Zero-Trust Enforced
                  </span>
                </div>
                <div className="text-[11.5px] text-slate-700 dark:text-slate-300 font-mono">
                  Tenant ID: {tenant?.id || 'tharo-demo'}
                </div>
                <div className="text-[10px] text-slate-500 dark:text-slate-400">
                  Strict cross-tenant parameter scanning across body, query, and headers with ACID MongoDB transaction boundaries.
                </div>
              </div>

              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700/60 space-y-1">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Queue Access Control</span>
                  <span className="text-[9.5px] font-bold px-2 py-0.5 rounded-full bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-400 border border-blue-200 dark:border-blue-800">
                    RBAC Active
                  </span>
                </div>
                <div className="text-[10px] text-slate-500 dark:text-slate-400">
                  Customer assignment strictly filtered by agent assigned queues (<span className="font-mono text-slate-700 dark:text-slate-300">assignedQueues</span>). Contact CSV exports gated to Admins.
                </div>
              </div>

              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700/60 space-y-1">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Messaging Kernel Version</span>
                  <span className="text-[10.5px] font-bold text-[#008069] dark:text-emerald-400">v2.4 Production</span>
                </div>
                <div className="text-[10px] text-slate-500 dark:text-slate-400">
                  Microsecond-accurate token pacing, auto-refund failure credits, and multi-location tenant parameter checks.
                </div>
              </div>
            </div>

            <div className="flex justify-end pt-1">
              <button
                type="button"
                onClick={() => setShowWorkspaceRulesModal(false)}
                className="px-4 py-1.5 bg-[#008069] hover:bg-[#00725c] text-white text-xs font-semibold rounded-xl transition cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}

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
                className="p-1 rounded-full text-[#54656f] hover:bg-[#e9edef] transition cursor-pointer"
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
                className="px-4 py-1.5 bg-[#008069] hover:bg-[#00725c] text-white text-xs font-semibold rounded-lg transition cursor-pointer"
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
