'use client';

import React, { useState } from 'react';
import { TabType, Tenant } from '@/types';
import {
  Phone,
  Cpu,
  Wallet,
  Play,
  Sun,
  Moon,
  Sliders,
  ShieldCheck,
  RotateCw,
  Plug,
  MessageSquare,
  ChevronRight,
  ChevronDown,
  X,
  PanelLeftOpen,
  PanelLeftClose
} from 'lucide-react';

interface FloatingNavRailProps {
  isDarkMode: boolean;
  onToggleDarkMode: () => void;
  tenant: Tenant | null;
  activeTab: TabType;
  onTabChange: (tab: TabType) => void;
  onSeedDemo: () => Promise<void>;
  isLoadingDemo: boolean;
  isMobileOpen: boolean;
  onCloseMobile: () => void;
}

export const FloatingNavRail: React.FC<FloatingNavRailProps> = ({
  isDarkMode,
  onToggleDarkMode,
  tenant,
  activeTab,
  onTabChange,
  onSeedDemo,
  isLoadingDemo,
  isMobileOpen,
  onCloseMobile
}) => {
  // Pure click-to-expand state (no automatic hover expansion)
  const [isExpanded, setIsExpanded] = useState(false);
  const [expandedSection, setExpandedSection] = useState<string | null>(null);

  // Navigation backbone items - exact vertical positions maintained in both collapsed and expanded states
  const navItems = [
    {
      id: 'lines',
      label: 'WhatsApp Line',
      sublabel: tenant?.name || 'Primary Clinic Line',
      icon: <Phone className="w-4 h-4" />,
      hasDot: true,
      badge: 'Live'
    },
    {
      id: 'wallet',
      label: 'Meta Wallet',
      sublabel: `INR ${(tenant?.walletBalance ?? 0).toFixed(2)}`,
      icon: <Wallet className="w-4 h-4" />,
      badge: `₹${(tenant?.walletBalance ?? 0).toFixed(0)}`
    },
    {
      id: 'adapters',
      label: 'Domain Adapters',
      sublabel: 'Dental & EHR Active',
      icon: <Cpu className="w-4 h-4" />,
      badge: '4 Active'
    },
    {
      id: 'meta',
      label: 'Cloud API Status',
      sublabel: 'Graph v21.0 Online',
      icon: <ShieldCheck className="w-4 h-4" />,
      hasDot: true,
      badge: '24ms'
    },
    {
      id: 'simulator',
      label: 'Flow Simulator',
      sublabel: 'Interactive Sandbox',
      icon: <Play className="w-4 h-4" />,
      badge: 'Test'
    },
    {
      id: 'settings',
      label: 'Workspace Rules',
      sublabel: 'Kernel & Multi-Tenant',
      icon: <Sliders className="w-4 h-4" />
    }
  ];

  const handleItemClick = (id: string) => {
    if (!isExpanded) {
      if (id === 'simulator') {
        onTabChange('simulator');
      } else if (id === 'adapters') {
        onTabChange('connectors');
      } else {
        setIsExpanded(true);
        setExpandedSection(id);
      }
    } else {
      setExpandedSection(prev => prev === id ? null : id);
    }
  };

  // Shared content for accordion details
  const renderAccordionContent = (id: string, isMobile = false) => {
    switch (id) {
      case 'lines':
        return (
          <div className="p-3 rounded-2xl border border-emerald-500/25 bg-emerald-50/60 dark:bg-emerald-950/30 dark:border-emerald-500/30 space-y-2 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-bold text-[#008069] dark:text-emerald-400 uppercase tracking-wider">
                ACTIVE WHATSAPP LINE
              </span>
              <span className="flex items-center gap-1 text-[10px] text-emerald-700 dark:text-emerald-400 font-bold">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                Live
              </span>
            </div>
            <p className="font-bold text-xs text-slate-900 dark:text-white">
              {tenant?.name || 'Tharo Flagship Clinic & Salon'}
            </p>
            <div className="flex items-center gap-1.5 text-xs text-slate-700 dark:text-slate-300 font-mono">
              <Phone className="w-3.5 h-3.5 text-[#008069] dark:text-emerald-400 shrink-0" />
              <span>+91 98765 43210</span>
            </div>
            <div className="flex items-center justify-between text-[10.5px] text-slate-600 dark:text-slate-400 pt-1.5 border-t border-emerald-500/15">
              <span>Plan: {tenant?.planTier || 'enterprise'}</span>
              <span className="capitalize">Vertical: {tenant?.vertical || 'Dental'}</span>
            </div>
          </div>
        );

      case 'wallet':
        return (
          <div className="p-3 rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-850 space-y-2 text-xs shadow-2xs">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-bold text-slate-600 dark:text-slate-400 uppercase tracking-wider">
                META MESSAGING BALANCE
              </span>
              <span className="text-[10px] text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/50 font-bold px-2 py-0.5 rounded-full border border-emerald-200 dark:border-emerald-800">
                Active
              </span>
            </div>
            <div className="text-base font-bold text-slate-950 dark:text-white">
              INR {(tenant?.walletBalance ?? 0).toFixed(2)}
            </div>
            <div className="text-[10.5px] text-slate-600 dark:text-slate-400 flex items-center justify-between pt-1 border-t border-slate-100 dark:border-slate-800">
              <span>CAPI prepaid credits</span>
              <span className="text-emerald-600 dark:text-emerald-400 font-semibold">Auto-Recharge ON</span>
            </div>
          </div>
        );

      case 'adapters':
        return (
          <div className="space-y-1.5 text-xs">
            <div className="p-2.5 rounded-xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-850 flex items-center justify-between shadow-2xs">
              <div>
                <div className="font-bold text-slate-900 dark:text-white text-[11.5px]">Dental Clinic Adapter</div>
                <div className="text-[10px] text-slate-500 dark:text-slate-400">EHR, Appointments & Recalls</div>
              </div>
              <span className="text-[9.5px] font-bold px-2 py-0.5 rounded-full border bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800">
                Active
              </span>
            </div>

            <div className="p-2.5 rounded-xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-850 flex items-center justify-between shadow-2xs">
              <div>
                <div className="font-bold text-slate-900 dark:text-white text-[11.5px]">Real Estate Adapter</div>
                <div className="text-[10px] text-slate-500 dark:text-slate-400">Site Visits & Inquiries</div>
              </div>
              <span className="text-[9.5px] font-bold px-2 py-0.5 rounded-full border bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700">
                Installed
              </span>
            </div>

            <div className="p-2.5 rounded-xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-850 flex items-center justify-between shadow-2xs">
              <div>
                <div className="font-bold text-slate-900 dark:text-white text-[11.5px]">Salon & Spa Adapter</div>
                <div className="text-[10px] text-slate-500 dark:text-slate-400">Stylists & Service Menu</div>
              </div>
              <span className="text-[9.5px] font-bold px-2 py-0.5 rounded-full border bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700">
                Installed
              </span>
            </div>

            <div className="p-2.5 rounded-xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-850 flex items-center justify-between shadow-2xs">
              <div>
                <div className="font-bold text-slate-900 dark:text-white text-[11.5px]">CoEx Bot Engine</div>
                <div className="text-[10px] text-slate-500 dark:text-slate-400">Human Takeover & Handover</div>
              </div>
              <span className="text-[9.5px] font-bold px-2 py-0.5 rounded-full border bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/50 dark:text-blue-300 dark:border-blue-800">
                Syncing
              </span>
            </div>

            <button
              type="button"
              onClick={() => {
                onTabChange('connectors');
                if (isMobile) onCloseMobile();
              }}
              className="w-full py-2 px-3 rounded-xl bg-[#008069] hover:bg-[#00725c] text-white text-xs font-semibold flex items-center justify-center gap-1.5 transition shadow-xs cursor-pointer"
            >
              <Plug className="w-3.5 h-3.5" />
              <span>Manage Connectors Hub</span>
            </button>
          </div>
        );

      case 'meta':
        return (
          <div className="p-3 rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-850 space-y-2 text-xs shadow-2xs">
            <div className="flex items-center justify-between">
              <span className="text-[10px] text-slate-600 dark:text-slate-400 font-semibold uppercase tracking-wider">Webhook Latency</span>
              <span className="font-mono text-emerald-600 dark:text-emerald-400 font-bold">24 ms</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-[10px] text-slate-600 dark:text-slate-400 font-semibold uppercase tracking-wider">Meta Graph API</span>
              <span className="font-mono text-slate-900 dark:text-slate-200 font-bold">v21.0</span>
            </div>
            <div className="flex items-center justify-between pt-1 border-t border-slate-100 dark:border-slate-800">
              <span className="text-[10px] text-slate-600 dark:text-slate-400 font-semibold uppercase tracking-wider">CAPI HMAC Security</span>
              <span className="text-emerald-600 dark:text-emerald-400 font-bold text-[10.5px]">Active</span>
            </div>
          </div>
        );

      case 'simulator':
        return (
          <div className="space-y-2 text-xs">
            <button
              onClick={() => {
                onTabChange('simulator');
                if (isMobile) onCloseMobile();
              }}
              className="w-full flex items-center justify-between p-2.5 rounded-xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-850 hover:bg-slate-50 dark:hover:bg-slate-800 transition cursor-pointer shadow-2xs"
            >
              <div className="flex items-center gap-2">
                <div className="w-6 h-6 rounded-md bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 flex items-center justify-center">
                  <Play className="w-3 h-3 fill-current" />
                </div>
                <div className="text-left">
                  <div className="font-bold text-[11.5px] text-slate-900 dark:text-white">WhatsApp Simulator</div>
                  <div className="text-[10px] text-slate-500 dark:text-slate-400">Simulate webhooks & live chat</div>
                </div>
              </div>
              <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
            </button>

            <button
              onClick={async () => {
                await onSeedDemo();
                if (isMobile) onCloseMobile();
              }}
              disabled={isLoadingDemo}
              className="w-full flex items-center justify-center gap-1.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200/80 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 py-2 px-3 rounded-xl text-xs font-semibold border border-slate-200 dark:border-slate-700 transition cursor-pointer disabled:opacity-50"
            >
              <RotateCw className={`w-3.5 h-3.5 ${isLoadingDemo ? 'animate-spin' : ''}`} />
              <span>{isLoadingDemo ? 'Loading Demo Data...' : 'Reset & Load Demo Data'}</span>
            </button>
          </div>
        );

      case 'settings':
        return (
          <div className="p-3 rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-850 space-y-2 text-xs shadow-2xs">
            <div className="flex items-center justify-between">
              <span className="text-[10px] text-slate-600 dark:text-slate-400 font-semibold uppercase tracking-wider">Tenant ID</span>
              <span className="font-mono text-[10.5px] text-slate-900 dark:text-slate-200 font-bold truncate max-w-[130px]">
                {tenant?.id || 'tenant_default'}
              </span>
            </div>
            <div className="flex items-center justify-between pt-1 border-t border-slate-100 dark:border-slate-800">
              <span className="text-[10px] text-slate-600 dark:text-slate-400 font-semibold uppercase tracking-wider">Kernel OS</span>
              <span className="text-[10.5px] font-bold text-[#008069] dark:text-emerald-400">v2.4 Production</span>
            </div>
          </div>
        );

      default:
        return null;
    }
  };

  return (
    <>
      {/* ── MOBILE BACKDROP MODAL ── */}
      {isMobileOpen && (
        <div
          onClick={onCloseMobile}
          className="lg:hidden fixed inset-0 bg-black/50 backdrop-blur-xs z-40 animate-in fade-in duration-200"
        />
      )}

      {/* ── DESKTOP SIDEBAR IN NORMAL FLEX FLOW (Pushes content on click, never on hover) ── */}
      <aside
        className={`hidden lg:flex flex-col shrink-0 my-3 ml-3 rounded-3xl transition-[width] duration-300 ease-in-out select-none border border-slate-200/80 dark:border-slate-800 ${
          isExpanded ? 'overflow-hidden w-[320px] shadow-bento-lg' : 'overflow-visible w-[72px] shadow-bento'
        } ${isDarkMode ? 'bg-[#0f172a] text-slate-100' : 'bg-white text-slate-900'} relative z-30`}
      >
        {/* 1. TOP OF SIDEBAR: SIDEBAR OPEN ICON (Click to expand / collapse) */}
        <div className="h-16 px-4 flex items-center shrink-0 border-b border-slate-100 dark:border-slate-800/80">
          {!isExpanded ? (
            /* Collapsed State: Centered 40x40 Sidebar Open Button with PanelLeftOpen icon */
            <button
              type="button"
              onClick={() => setIsExpanded(true)}
              className="w-10 h-10 rounded-2xl bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:text-[#008069] dark:hover:text-emerald-400 hover:bg-[#008069]/10 dark:hover:bg-emerald-500/15 flex items-center justify-center shrink-0 border border-slate-200/80 dark:border-slate-700/80 transition-all shadow-2xs cursor-pointer group relative"
              title="Open Sidebar"
            >
              <PanelLeftOpen className="w-5 h-5 transition-transform group-hover:scale-110 text-slate-600 dark:text-slate-300" />
              {/* Tooltip */}
              <div className="opacity-0 group-hover:opacity-100 pointer-events-none absolute left-[56px] top-1/2 -translate-y-1/2 bg-[#111b21] dark:bg-slate-800 text-white py-2 px-3 rounded-2xl whitespace-nowrap shadow-2xl z-50 transition-all duration-200 -translate-x-2 group-hover:translate-x-0 flex flex-col items-start gap-0.5 border border-white/10 drop-shadow-xl">
                <span className="font-bold text-xs text-white">Workspace Hub</span>
                <span className="text-[10px] text-slate-300 font-normal">Click to expand sidebar</span>
              </div>
            </button>
          ) : (
            /* Expanded State: Brand Squircle + "Workspace Hub" + Collapse Button */
            <div className="w-full flex items-center justify-between animate-in fade-in duration-200">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-10 h-10 rounded-2xl bg-[#008069] text-white flex items-center justify-center shrink-0 shadow-xs">
                  <MessageSquare className="w-4 h-4 fill-white" />
                </div>
                <div className="min-w-0">
                  <div className="font-extrabold text-sm tracking-tight text-slate-950 dark:text-white leading-tight truncate">
                    Workspace Hub
                  </div>
                  <div className="text-[10px] text-slate-500 dark:text-slate-400 font-semibold tracking-tight truncate">
                    Core OS Environment
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setIsExpanded(false)}
                className="p-2 rounded-xl text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
                title="Collapse Sidebar"
              >
                <PanelLeftClose className="w-5 h-5" />
              </button>
            </div>
          )}
        </div>

        {/* 2. NAVIGATION RAIL BACKBONE: Vertical icons never jump or swap */}
        <div className={`flex-1 p-3 space-y-1.5 scrollbar-none ${
          isExpanded ? 'overflow-y-auto overflow-x-hidden' : 'overflow-visible'
        }`}>
          {navItems.map((item) => {
            const isOpen = isExpanded && expandedSection === item.id;
            return (
              <div key={item.id} className="w-full flex flex-col">
                <button
                  type="button"
                  onClick={() => handleItemClick(item.id)}
                  className={`w-full flex items-center p-1 rounded-2xl transition-all cursor-pointer group relative text-left ${
                    isOpen
                      ? 'bg-[#008069]/10 text-[#008069] dark:bg-emerald-500/15 dark:text-emerald-300'
                      : 'hover:bg-slate-100/80 dark:hover:bg-slate-800/60'
                  }`}
                >
                  {/* Fixed Anchor Icon Container (40x40 perfectly centered when sidebar is 72px) */}
                  <div
                    className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 transition-all duration-200 relative ${
                      isOpen
                        ? 'bg-[#008069] text-white shadow-xs'
                        : 'text-slate-600 dark:text-slate-300 group-hover:text-[#008069] dark:group-hover:text-emerald-400 group-hover:bg-[#008069]/10 dark:group-hover:bg-emerald-500/15 group-hover:scale-105 shadow-2xs'
                    }`}
                  >
                    {item.icon}
                    {item.hasDot && (
                      <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-emerald-500 ring-2 ring-white dark:ring-[#0f172a]" />
                    )}
                  </div>

                  {/* Tooltip in Collapsed State */}
                  {!isExpanded && (
                    <div className="opacity-0 group-hover:opacity-100 pointer-events-none absolute left-[56px] top-1/2 -translate-y-1/2 bg-[#111b21] dark:bg-slate-800 text-white py-2 px-3.5 rounded-2xl whitespace-nowrap shadow-2xl z-50 transition-all duration-200 -translate-x-2 group-hover:translate-x-0 flex flex-col items-start gap-0.5 border border-white/10 drop-shadow-xl">
                      <div className="flex items-center gap-1.5">
                        <span className="font-bold text-xs text-white">{item.label}</span>
                        {item.badge && (
                          <span className="text-[9px] font-bold px-1.5 py-0.2 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                            {item.badge}
                          </span>
                        )}
                      </div>
                      <span className="text-[10px] text-slate-300 font-normal">{item.sublabel}</span>
                    </div>
                  )}

                  {/* Label & Details (Smoothly expands out to the right without moving icons) */}
                  <div
                    className={`ml-2.5 flex-1 min-w-0 flex items-center justify-between overflow-hidden transition-all duration-300 ${
                      isExpanded ? 'max-w-[240px] opacity-100' : 'max-w-0 opacity-0 pointer-events-none'
                    }`}
                  >
                    <div className="min-w-0 pr-1">
                      <div className={`text-xs font-bold truncate ${isOpen ? 'text-[#008069] dark:text-emerald-300' : 'text-slate-900 dark:text-white'}`}>
                        {item.label}
                      </div>
                      <div className="text-[10px] text-slate-500 dark:text-slate-400 font-medium truncate">
                        {item.sublabel}
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      {item.badge && (
                        <span className="text-[9px] font-bold px-1.5 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200/60 dark:border-slate-700/60">
                          {item.badge}
                        </span>
                      )}
                      <ChevronDown
                        className={`w-3.5 h-3.5 text-slate-400 transition-transform duration-200 ${
                          isOpen ? 'rotate-180 text-[#008069] dark:text-emerald-400' : ''
                        }`}
                      />
                    </div>
                  </div>
                </button>

                {/* 3. DEDICATED ACCORDION SUB-PANEL (Beneath navigation items, preserving rail backbone) */}
                {isOpen && (
                  <div className="ml-2 pl-3 border-l-2 border-[#008069]/30 dark:border-emerald-500/30 my-2 animate-in fade-in slide-in-from-top-1 duration-200">
                    {renderAccordionContent(item.id)}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* 4. BOTTOM ANCHORED THEME SWITCHER: Stays in the exact same corner position */}
        <div className={`p-3 shrink-0 border-t border-slate-100 dark:border-slate-800/80 ${
          isExpanded ? '' : 'overflow-visible'
        }`}>
          <button
            type="button"
            onClick={onToggleDarkMode}
            className="w-full flex items-center p-1 rounded-2xl hover:bg-slate-100/70 dark:hover:bg-slate-800/60 transition-colors cursor-pointer group relative text-left"
          >
            {/* Anchored Theme Icon: Same 40x40 position at bottom-left in both states */}
            <div className="w-10 h-10 rounded-xl bg-slate-100 dark:bg-slate-800 text-amber-500 dark:text-cyan-400 flex items-center justify-center shrink-0 border border-slate-200/60 dark:border-slate-700/60 transition-all group-hover:scale-105 active:scale-95 shadow-2xs">
              {isDarkMode ? <Moon className="w-4 h-4 text-cyan-400" /> : <Sun className="w-4 h-4 text-amber-500" />}
            </div>

            {/* Collapsed Tooltip */}
            {!isExpanded && (
              <div className="opacity-0 group-hover:opacity-100 pointer-events-none absolute left-[56px] top-1/2 -translate-y-1/2 bg-[#111b21] dark:bg-slate-800 text-white py-2 px-3 rounded-2xl whitespace-nowrap shadow-2xl z-50 transition-all duration-200 -translate-x-2 group-hover:translate-x-0 flex flex-col items-start gap-0.5 border border-white/10 drop-shadow-xl">
                <span className="font-bold text-xs text-white">{isDarkMode ? 'Light Mode' : 'Dark Mode'}</span>
                <span className="text-[10px] text-slate-300 font-normal">Switch appearance</span>
              </div>
            )}


            {/* Expanded Theme Label & Toggle Capsule */}
            <div
              className={`ml-2.5 flex-1 min-w-0 flex items-center justify-between overflow-hidden transition-all duration-300 ${
                isExpanded ? 'max-w-[240px] opacity-100' : 'max-w-0 opacity-0 pointer-events-none'
              }`}
            >
              <div>
                <div className="text-xs font-bold text-slate-900 dark:text-white">
                  Appearance
                </div>
                <div className="text-[10px] text-slate-500 dark:text-slate-400 font-medium">
                  {isDarkMode ? 'Dark Mode' : 'Light Mode'}
                </div>
              </div>

              {/* Toggle Switch */}
              <div
                className={`w-8 h-4.5 rounded-full p-0.5 transition-colors ${
                  isDarkMode ? 'bg-[#008069]' : 'bg-slate-300 dark:bg-slate-700'
                } flex items-center`}
              >
                <div
                  className={`w-3.5 h-3.5 rounded-full bg-white shadow-xs transition-transform duration-200 ${
                    isDarkMode ? 'translate-x-3.5' : 'translate-x-0'
                  }`}
                />
              </div>
            </div>
          </button>
        </div>
      </aside>

      {/* ── MOBILE SLIDE-IN DRAWER (On Phone, expands on click) ── */}
      {isMobileOpen && (
        <aside className="lg:hidden fixed inset-y-0 left-0 w-[320px] max-w-[85vw] bg-white dark:bg-[#0f172a] text-[#111b21] dark:text-slate-100 flex flex-col shadow-2xl z-50 animate-in slide-in-from-left duration-250">
          {/* Mobile Header */}
          <div className="h-16 px-4 flex items-center justify-between shrink-0 border-b border-slate-100 dark:border-slate-800">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-[#008069] text-white flex items-center justify-center shadow-xs">
                <MessageSquare className="w-4 h-4 fill-white" />
              </div>
              <div>
                <div className="font-extrabold text-sm tracking-tight text-slate-950 dark:text-white">
                  Workspace Hub
                </div>
                <div className="text-[10px] text-slate-500 dark:text-slate-400 font-semibold">
                  Core OS Environment
                </div>
              </div>
            </div>

            <button
              onClick={onCloseMobile}
              className="p-1.5 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 dark:text-slate-400 transition cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Mobile Scrollable Navigation List */}
          <div className="flex-1 overflow-y-auto p-4 space-y-2 text-xs">
            {navItems.map((item) => {
              const isOpen = expandedSection === item.id;
              return (
                <div key={item.id} className="w-full flex flex-col">
                  <button
                    type="button"
                    onClick={() => setExpandedSection(prev => prev === item.id ? null : item.id)}
                    className="w-full flex items-center justify-between p-2 rounded-xl bg-slate-50 dark:bg-slate-800/50 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
                  >
                    <div className="flex items-center gap-2.5">
                      <div className="w-8 h-8 rounded-lg bg-white dark:bg-slate-700/80 flex items-center justify-center text-[#008069] dark:text-emerald-400 shadow-2xs">
                        {item.icon}
                      </div>
                      <div className="text-left">
                        <div className="font-bold text-xs text-slate-900 dark:text-white">
                          {item.label}
                        </div>
                        <div className="text-[10px] text-slate-500 dark:text-slate-400 font-medium">
                          {item.sublabel}
                        </div>
                      </div>
                    </div>
                    <ChevronDown
                      className={`w-4 h-4 text-slate-400 transition-transform ${isOpen ? 'rotate-180 text-[#008069]' : ''}`}
                    />
                  </button>

                  {isOpen && (
                    <div className="ml-2 pl-3 border-l-2 border-[#008069]/30 dark:border-emerald-500/30 my-2 animate-in fade-in duration-200">
                      {renderAccordionContent(item.id, true)}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Mobile Theme Toggle Footer */}
          <div className="p-4 border-t border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/50 flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-white dark:bg-slate-800 flex items-center justify-center text-amber-500 dark:text-cyan-400 shadow-2xs">
                {isDarkMode ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
              </div>
              <span className="text-xs font-bold text-slate-900 dark:text-white">Appearance</span>
            </div>
            <button
              onClick={onToggleDarkMode}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-200 shadow-2xs"
            >
              <span>{isDarkMode ? 'Dark' : 'Light'}</span>
            </button>
          </div>
        </aside>
      )}
    </>
  );
};
