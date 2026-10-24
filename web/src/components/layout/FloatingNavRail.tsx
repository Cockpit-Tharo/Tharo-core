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
  X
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
  const [isHovered, setIsHovered] = useState(false);
  const isExpanded = isHovered || isMobileOpen;

  // Rail icon shortcuts
  const railItems = [
    {
      id: 'lines',
      label: 'WhatsApp Line',
      sublabel: tenant?.name || 'Primary Clinic Line',
      icon: <Phone className="w-4 h-4" />
    },
    {
      id: 'wallet',
      label: 'Meta Wallet',
      sublabel: `INR ${(tenant?.walletBalance ?? 0).toFixed(2)}`,
      icon: <Wallet className="w-4 h-4" />
    },
    {
      id: 'adapters',
      label: 'Domain Adapters',
      sublabel: 'Dental & EHR Active',
      icon: <Cpu className="w-4 h-4" />
    },
    {
      id: 'meta',
      label: 'Cloud API Status',
      sublabel: 'Graph v21.0 Online',
      icon: <ShieldCheck className="w-4 h-4" />,
      hasDot: true
    },
    {
      id: 'simulator',
      label: 'Flow Simulator',
      sublabel: 'Interactive Sandbox',
      icon: <Play className="w-4 h-4" />
    },
  ];

  return (
    <>
      {/* Mobile Backdrop when expanded on mobile */}
      {isMobileOpen && (
        <div
          onClick={onCloseMobile}
          className="lg:hidden fixed inset-0 bg-black/50 backdrop-blur-xs z-40 animate-in fade-in duration-200"
        />
      )}

      {/* Outer Anchor Container (Fixed width placeholder on desktop to prevent layout jitter) */}
      <div
        className="hidden lg:block relative shrink-0 my-3 ml-3 select-none w-[68px] z-30"
        onMouseEnter={() => setIsHovered(true)}
        onMouseLeave={() => setIsHovered(false)}
      >
        {/* Floating Expandable Sidebar (Pill Rail -> Full Workspace Hub on hover) */}
        <aside
          className={`absolute top-0 left-0 bottom-0 rounded-3xl transition-all duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] flex flex-col overflow-hidden border border-slate-200/80 shadow-md ${
            isDarkMode ? 'bg-[#0f172a] text-slate-100' : 'bg-white text-[#111b21]'
          } ${isHovered ? 'w-[330px] shadow-2xl z-50' : 'w-[68px] shadow-xs'}`}
        >
          {!isHovered ? (
            /* ── COLLAPSED RAIL VIEW (w-[68px]) ── */
            <div className="flex-1 flex flex-col items-center justify-between py-4 w-[68px]">
              {/* Minimal Brand Mark (No sparkle icon) */}
              <div className="flex flex-col items-center gap-2">
                <div
                  className="w-10 h-10 rounded-2xl bg-[#008069] text-white flex items-center justify-center shadow-xs cursor-pointer hover:scale-105 transition"
                  title="Hover to open Workspace Hub"
                >
                  <MessageSquare className="w-4 h-4 fill-white" />
                </div>
                <div className="w-7 h-[1px] bg-slate-200/80 my-1" />
              </div>

              {/* Center Quick Action Icons */}
              <div className="flex flex-col items-center gap-3 my-auto">
                {railItems.map((item) => (
                  <button
                    key={item.id}
                    onClick={() => {
                      if (item.id === 'simulator') onTabChange('simulator');
                      if (item.id === 'adapters') onTabChange('connectors');
                    }}
                    className="w-10 h-10 rounded-xl flex items-center justify-center text-slate-500 hover:text-[#008069] hover:bg-[#008069]/10 transition relative group cursor-pointer"
                  >
                    {item.icon}
                    {item.hasDot && (
                      <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-emerald-500 ring-2 ring-white" />
                    )}
                    {/* Tooltip */}
                    <div className="opacity-0 group-hover:opacity-100 pointer-events-none absolute left-14 bg-[#111b21] text-white text-[11px] font-semibold py-1 px-2.5 rounded-lg whitespace-nowrap shadow-xl z-50 transition -translate-x-1 group-hover:translate-x-0 flex flex-col items-start gap-0.5">
                      <span>{item.label}</span>
                      <span className="text-[9.5px] text-slate-400 font-normal">{item.sublabel}</span>
                    </div>
                  </button>
                ))}
              </div>

              {/* Bottom Theme Toggle */}
              <div className="flex flex-col items-center gap-3 pt-2">
                <div className="w-7 h-[1px] bg-slate-200/80 mb-0.5" />
                <button
                  onClick={onToggleDarkMode}
                  title={isDarkMode ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
                  className="w-8 h-15 rounded-full bg-slate-100 p-1 flex flex-col items-center justify-between border border-slate-200 cursor-pointer shadow-2xs transition"
                >
                  <div className={`w-6 h-6 rounded-full flex items-center justify-center transition ${!isDarkMode ? 'bg-white shadow-xs text-amber-500 font-bold' : 'text-slate-400 opacity-60'}`}>
                    <Sun className="w-3.5 h-3.5" />
                  </div>
                  <div className={`w-6 h-6 rounded-full flex items-center justify-center transition ${isDarkMode ? 'bg-[#111b21] shadow-xs text-cyan-300 font-bold' : 'text-slate-400 opacity-60'}`}>
                    <Moon className="w-3.5 h-3.5" />
                  </div>
                </button>
              </div>
            </div>
          ) : (
            /* ── EXPANDED WORKSPACE HUB VIEW (Matching User Reference Image 2) ── */
            <div className="flex-1 flex flex-col h-full w-[330px] overflow-hidden animate-in fade-in duration-200">
              {/* Header */}
              <div className="h-[52px] bg-[#008069] text-white px-4 flex items-center justify-between shrink-0 shadow-xs">
                <div className="flex items-center gap-2 font-bold text-sm tracking-tight">
                  <MessageSquare className="w-4 h-4 fill-white" />
                  <span>Workspace Hub</span>
                </div>
                <span className="text-[10px] font-bold bg-white/20 px-2 py-0.5 rounded-full text-white">
                  v2.4 Core OS
                </span>
              </div>

              {/* Scrollable Body */}
              <div className="flex-1 overflow-y-auto p-4 space-y-3.5 text-[#111b21] text-xs">
                {/* 1. Active WhatsApp Line Card */}
                <div className="p-3 rounded-xl border border-emerald-500/30 bg-emerald-50/40 space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-bold text-[#008069] uppercase tracking-wider">
                      WHATSAPP LINE
                    </span>
                    <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                  </div>
                  <p className="font-bold text-sm text-[#111b21]">
                    {tenant?.name || 'Tharo Flagship Clinic & Salon'}
                  </p>
                  <div className="flex items-center gap-1.5 text-xs text-[#54656f] font-mono">
                    <Phone className="w-3.5 h-3.5 text-[#008069]" />
                    <span>+91 98765 43210</span>
                  </div>
                  <div className="flex items-center justify-between text-[10.5px] text-[#8696a0] pt-1 border-t border-emerald-500/15">
                    <span>Plan: {tenant?.planTier || 'enterprise'}</span>
                    <span className="capitalize">Vertical: {tenant?.vertical || 'Dental'}</span>
                  </div>
                </div>

                {/* 2. Meta Wallet Balance Card */}
                <div className="p-3 rounded-xl border border-[#e9edef] bg-white flex items-center justify-between shadow-2xs">
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-full bg-emerald-50 flex items-center justify-center text-[#008069]">
                      <Wallet className="w-4 h-4" />
                    </div>
                    <div>
                      <div className="text-[10.5px] text-slate-500 font-medium">Meta Wallet Balance</div>
                      <div className="text-sm font-bold text-[#111b21]">
                        INR {(tenant?.walletBalance ?? 0).toFixed(2)}
                      </div>
                    </div>
                  </div>
                  <span className="text-[10px] text-emerald-700 bg-emerald-50 font-bold px-2 py-0.5 rounded-full border border-emerald-200">
                    Active
                  </span>
                </div>

                {/* 3. Domain Specific Adapters & Connectors */}
                <div className="pt-1 border-t border-slate-100 space-y-2">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-1 text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                      <Cpu className="w-3.5 h-3.5 text-[#008069]" />
                      <span>Domain Adapters & Connectors</span>
                    </div>
                    <span className="text-[9.5px] font-bold bg-slate-100 text-slate-600 px-1.5 py-0.2 rounded">
                      Core OS
                    </span>
                  </div>

                  <div className="space-y-1.5">
                    {/* Dental Clinic Adapter */}
                    <div className="p-2.5 rounded-lg border border-slate-200/80 bg-white flex items-center justify-between">
                      <div>
                        <div className="font-semibold text-[#111b21]">Dental Clinic Adapter</div>
                        <div className="text-[10px] text-slate-500">EHR, Appointments & Recalls</div>
                      </div>
                      <span className="text-[9.5px] font-bold px-2 py-0.5 rounded border bg-emerald-50 text-emerald-700 border-emerald-200">
                        Active
                      </span>
                    </div>

                    {/* Real Estate Adapter */}
                    <div className="p-2.5 rounded-lg border border-slate-200/80 bg-white flex items-center justify-between">
                      <div>
                        <div className="font-semibold text-[#111b21]">Real Estate Adapter</div>
                        <div className="text-[10px] text-slate-500">Property Inquiries & Site Visits</div>
                      </div>
                      <span className="text-[9.5px] font-bold px-2 py-0.5 rounded border bg-slate-50 text-slate-600 border-slate-200">
                        Installed
                      </span>
                    </div>

                    {/* Salon & Spa Adapter */}
                    <div className="p-2.5 rounded-lg border border-slate-200/80 bg-white flex items-center justify-between">
                      <div>
                        <div className="font-semibold text-[#111b21]">Salon & Spa Adapter</div>
                        <div className="text-[10px] text-slate-500">Stylists & Service Catalogue</div>
                      </div>
                      <span className="text-[9.5px] font-bold px-2 py-0.5 rounded border bg-slate-50 text-slate-600 border-slate-200">
                        Installed
                      </span>
                    </div>

                    {/* CoEx Bot Engine */}
                    <div className="p-2.5 rounded-lg border border-slate-200/80 bg-white flex items-center justify-between">
                      <div>
                        <div className="font-semibold text-[#111b21]">CoEx Bot Engine</div>
                        <div className="text-[10px] text-slate-500">Human Takeover & Auto-Handover</div>
                      </div>
                      <span className="text-[9.5px] font-bold px-2 py-0.5 rounded border bg-blue-50 text-blue-700 border-blue-200">
                        Syncing
                      </span>
                    </div>

                    {/* Manage Connectors Hub Button */}
                    <button
                      type="button"
                      onClick={() => onTabChange('connectors')}
                      className="w-full py-2 px-3 rounded-lg bg-[#008069] hover:bg-[#00725c] text-white text-xs font-semibold flex items-center justify-center gap-1.5 transition shadow-2xs cursor-pointer"
                    >
                      <Plug className="w-3.5 h-3.5" />
                      <span>Manage Connectors Hub (Payments, CAPI, Calls)</span>
                    </button>

                    {/* Connect Custom Adapter */}
                    <button
                      type="button"
                      onClick={() => onTabChange('connectors')}
                      className="w-full py-1.5 px-3 rounded-lg border border-dashed border-[#008069]/40 hover:border-[#008069] bg-[#008069]/5 text-[#008069] text-xs font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer"
                    >
                      <span>+ Connect Custom Domain Adapter</span>
                    </button>
                  </div>
                </div>

                {/* 4. Developer & Sandbox Tools */}
                <div className="pt-1 border-t border-slate-100 space-y-2">
                  <div className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                    DEVELOPER & SANDBOX TOOLS
                  </div>

                  {/* Simulator button */}
                  <button
                    onClick={() => onTabChange('simulator')}
                    className="w-full flex items-center justify-between p-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 transition cursor-pointer"
                  >
                    <div className="flex items-center gap-2">
                      <div className="w-6 h-6 rounded-md bg-amber-100 text-amber-800 flex items-center justify-center">
                        <Play className="w-3 h-3 fill-current" />
                      </div>
                      <div className="text-left">
                        <div className="font-semibold text-[11.5px]">WhatsApp Simulator</div>
                        <div className="text-[9.5px] text-slate-500">Simulate webhooks & live chat</div>
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-slate-400" />
                  </button>

                  {/* Reset & Load Demo Data */}
                  <button
                    onClick={onSeedDemo}
                    disabled={isLoadingDemo}
                    className="w-full flex items-center justify-center gap-1.5 bg-slate-100 hover:bg-slate-200/80 text-slate-700 py-1.5 px-3 rounded-lg text-xs font-semibold border border-slate-200 transition cursor-pointer disabled:opacity-50"
                  >
                    <RotateCw className={`w-3.5 h-3.5 ${isLoadingDemo ? 'animate-spin' : ''}`} />
                    <span>{isLoadingDemo ? 'Loading Demo Data...' : 'Reset & Load Demo Data'}</span>
                  </button>
                </div>
              </div>

              {/* Bottom Theme Bar in Expanded State */}
              <div className="p-3 border-t border-slate-100 bg-slate-50/70 flex items-center justify-between">
                <span className="text-[11px] font-semibold text-slate-600">Theme</span>
                <button
                  onClick={onToggleDarkMode}
                  className="flex items-center gap-1 px-2.5 py-1 rounded-full bg-white border border-slate-200 text-xs font-medium cursor-pointer shadow-2xs"
                >
                  {isDarkMode ? <Moon className="w-3 h-3 text-cyan-400" /> : <Sun className="w-3 h-3 text-amber-500" />}
                  <span>{isDarkMode ? 'Dark' : 'Light'}</span>
                </button>
              </div>
            </div>
          )}
        </aside>
      </div>

      {/* ── MOBILE DRAWER MODAL (On phone, expands on click) ── */}
      {isMobileOpen && (
        <aside
          className="lg:hidden fixed inset-y-0 left-0 w-[320px] max-w-[85vw] bg-white text-[#111b21] flex flex-col shadow-2xl z-50 animate-in slide-in-from-left duration-250"
        >
          {/* Mobile Header */}
          <div className="h-[52px] bg-[#008069] text-white px-4 flex items-center justify-between shrink-0 shadow-xs">
            <div className="flex items-center gap-2 font-bold text-sm tracking-tight">
              <MessageSquare className="w-4 h-4 fill-white" />
              <span>Workspace Hub</span>
            </div>
            <button
              onClick={onCloseMobile}
              className="p-1 rounded-full hover:bg-white/15 text-white transition cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Scrollable Mobile Body */}
          <div className="flex-1 overflow-y-auto p-4 space-y-3.5 text-xs">
            {/* WhatsApp Line Card */}
            <div className="p-3 rounded-xl border border-emerald-500/30 bg-emerald-50/40 space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-bold text-[#008069] uppercase tracking-wider">
                  WHATSAPP LINE
                </span>
                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
              </div>
              <p className="font-bold text-sm text-[#111b21]">
                {tenant?.name || 'Tharo Flagship Clinic & Salon'}
              </p>
              <div className="flex items-center gap-1.5 text-xs text-[#54656f] font-mono">
                <Phone className="w-3.5 h-3.5 text-[#008069]" />
                <span>+91 98765 43210</span>
              </div>
              <div className="flex items-center justify-between text-[10.5px] text-[#8696a0] pt-1 border-t border-emerald-500/15">
                <span>Plan: {tenant?.planTier || 'enterprise'}</span>
                <span className="capitalize">Vertical: {tenant?.vertical || 'Dental'}</span>
              </div>
            </div>

            {/* Meta Wallet Balance Card */}
            <div className="p-3 rounded-xl border border-[#e9edef] bg-white flex items-center justify-between shadow-2xs">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-full bg-emerald-50 flex items-center justify-center text-[#008069]">
                  <Wallet className="w-4 h-4" />
                </div>
                <div>
                  <div className="text-[10.5px] text-slate-500 font-medium">Meta Wallet Balance</div>
                  <div className="text-sm font-bold text-[#111b21]">
                    INR {(tenant?.walletBalance ?? 0).toFixed(2)}
                  </div>
                </div>
              </div>
            </div>

            {/* Domain Adapters */}
            <div className="pt-1 border-t border-slate-100 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                  DOMAIN ADAPTERS & CONNECTORS
                </span>
                <span className="text-[9.5px] font-bold bg-slate-100 text-slate-600 px-1.5 py-0.2 rounded">
                  Core OS
                </span>
              </div>

              <div className="space-y-1.5">
                <div className="p-2.5 rounded-lg border border-slate-200/80 bg-white flex items-center justify-between">
                  <div>
                    <div className="font-semibold text-[#111b21]">Dental Clinic Adapter</div>
                    <div className="text-[10px] text-slate-500">EHR & Recalls</div>
                  </div>
                  <span className="text-[9.5px] font-bold px-2 py-0.5 rounded border bg-emerald-50 text-emerald-700 border-emerald-200">
                    Active
                  </span>
                </div>

                <div className="p-2.5 rounded-lg border border-slate-200/80 bg-white flex items-center justify-between">
                  <div>
                    <div className="font-semibold text-[#111b21]">Real Estate Adapter</div>
                    <div className="text-[10px] text-slate-500">Property Site Visits</div>
                  </div>
                  <span className="text-[9.5px] font-bold px-2 py-0.5 rounded border bg-slate-50 text-slate-600 border-slate-200">
                    Installed
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    onTabChange('connectors');
                    onCloseMobile();
                  }}
                  className="w-full py-2 px-3 rounded-lg bg-[#008069] text-white text-xs font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer"
                >
                  <Plug className="w-3.5 h-3.5" />
                  <span>Manage Connectors Hub</span>
                </button>
              </div>
            </div>

            {/* Sandbox Tools */}
            <div className="pt-1 border-t border-slate-100 space-y-2">
              <div className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                DEVELOPER TOOLS
              </div>
              <button
                onClick={() => {
                  onTabChange('simulator');
                  onCloseMobile();
                }}
                className="w-full flex items-center justify-between p-2 rounded-lg border border-slate-200 bg-white text-xs font-medium"
              >
                <div className="flex items-center gap-2">
                  <Play className="w-3.5 h-3.5 text-amber-600 fill-current" />
                  <span>WhatsApp Simulator</span>
                </div>
                <ChevronRight className="w-4 h-4 text-slate-400" />
              </button>

              <button
                onClick={async () => {
                  await onSeedDemo();
                  onCloseMobile();
                }}
                disabled={isLoadingDemo}
                className="w-full flex items-center justify-center gap-1.5 bg-slate-100 text-slate-700 py-1.5 px-3 rounded-lg text-xs font-semibold border border-slate-200 disabled:opacity-50"
              >
                <RotateCw className={`w-3.5 h-3.5 ${isLoadingDemo ? 'animate-spin' : ''}`} />
                <span>{isLoadingDemo ? 'Loading...' : 'Reset Demo Data'}</span>
              </button>
            </div>
          </div>
        </aside>
      )}
    </>
  );
};
