'use client';

import React, { useState } from 'react';
import { TabType, Tenant } from '@/types';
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
  ChevronRight
} from 'lucide-react';

interface HeaderProps {
  activeTab: TabType;
  onTabChange: (tab: TabType) => void;
  tenant: Tenant | null;
  onSeedDemo: () => Promise<void>;
  isLoadingDemo: boolean;
}

export const Header: React.FC<HeaderProps> = ({
  activeTab,
  onTabChange,
  tenant,
  onSeedDemo,
  isLoadingDemo,
}) => {
  const [isWorkspaceOpen, setIsWorkspaceOpen] = useState(false);

  // Core navigation tabs for desktop header
  const tabs: { id: TabType; label: string; icon: React.ReactNode }[] = [
    { id: 'chats', label: 'Chats', icon: <MessageSquare className="w-3.5 h-3.5" /> },
    { id: 'segments', label: 'Segments', icon: <Users className="w-3.5 h-3.5" /> },
    { id: 'templates', label: 'Templates', icon: <FileText className="w-3.5 h-3.5" /> },
    { id: 'calendar', label: 'Calendar', icon: <Calendar className="w-3.5 h-3.5" /> },
    { id: 'broadcast', label: 'Broadcast', icon: <Megaphone className="w-3.5 h-3.5" /> },
  ];

  return (
    <>
      <header className="h-[54px] bg-[#008069] text-white flex items-center justify-between px-3 md:px-4 select-none shrink-0 shadow-sm z-20">
        {/* Brand & Connection State */}
        <div className="flex items-center gap-2 md:gap-3">
          {/* Workspace & Settings Drawer Trigger */}
          <button
            onClick={() => setIsWorkspaceOpen(true)}
            className="p-1.5 -ml-1 rounded-md hover:bg-white/10 active:bg-white/20 text-white transition flex items-center gap-1.5"
            aria-label="Open Workspace & Adapters Menu"
            title="Open Workspace, Adapters & Settings"
          >
            <Menu className="w-5 h-5" />
          </button>

          <div className="flex items-center gap-2 font-bold text-[15px] md:text-[16px] tracking-tight">
            <MessageSquare className="w-5 h-5 fill-white text-[#008069]" />
            <span className="truncate">Tharo WhatsApp</span>
          </div>

          {/* Connection status */}
          <span
            className="w-2.5 h-2.5 rounded-full bg-[#25d366] animate-pulse md:hidden"
            title="Connected"
          />
          <div className="hidden md:flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-white/15 text-[11px] font-medium">
            <span className="w-2 h-2 rounded-full bg-[#25d366] animate-pulse" />
            <span>Connected</span>
          </div>
        </div>

        {/* Desktop Apple-style Segmented Control Pills (5 Core Operator Tabs) */}
        <nav className="hidden xl:flex items-center bg-black/15 p-1 rounded-lg gap-0.5 border border-white/10">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              onClick={() => onTabChange(tab.id)}
              className={`flex items-center gap-1.5 px-3 py-1 rounded-md text-[13px] font-medium transition-all ${
                activeTab === tab.id
                  ? 'bg-white text-[#008069] shadow-sm font-semibold'
                  : 'text-white/85 hover:text-white hover:bg-white/10'
              }`}
            >
              {tab.icon}
              <span>{tab.label}</span>
            </button>
          ))}

          {/* If Simulator is currently active, show a special pill */}
          {activeTab === 'simulator' && (
            <button
              onClick={() => onTabChange('simulator')}
              className="flex items-center gap-1.5 px-3 py-1 rounded-md text-[13px] font-semibold bg-amber-400 text-amber-950 shadow-sm"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              <span>Simulator</span>
            </button>
          )}
        </nav>

        {/* Account Info & Workspace Trigger */}
        <div className="flex items-center gap-2">
          {/* Line Name Clickable Pill */}
          <button
            onClick={() => setIsWorkspaceOpen(true)}
            className="text-[12px] bg-white/10 hover:bg-white/15 active:bg-white/20 px-2.5 py-1 rounded-md border border-white/10 max-w-[130px] sm:max-w-none truncate transition flex items-center gap-1"
            title="Click to view workspace & line details"
          >
            <span className="opacity-80 hidden sm:inline">Line: </span>
            <span className="font-semibold">{tenant?.name || 'Tharo Clinic'}</span>
          </button>

          {/* Desktop Wallet Balance */}
          <div
            onClick={() => setIsWorkspaceOpen(true)}
            className="hidden lg:flex items-center gap-1 text-[12px] bg-white/15 hover:bg-white/20 cursor-pointer px-2.5 py-1 rounded-md font-medium border border-white/15 transition"
            title="Meta WhatsApp Wallet Balance"
          >
            <span className="opacity-80 text-[11px]">Wallet: </span>
            <span className="font-semibold text-white">
              INR {(tenant?.walletBalance ?? 1450.5).toFixed(2)}
            </span>
          </div>
        </div>
      </header>

      {/* Workspace & Domain Adapters Slide-Over Drawer */}
      {isWorkspaceOpen && (
        <div className="fixed inset-0 z-50">
          {/* Backdrop */}
          <div
            className="fixed inset-0 bg-black/50 backdrop-blur-xs transition-opacity"
            onClick={() => setIsWorkspaceOpen(false)}
          />

          {/* Drawer Sheet */}
          <div className="fixed inset-y-0 left-0 w-84 max-w-[85vw] bg-white flex flex-col shadow-2xl z-50">
            {/* Drawer Header */}
            <div className="h-[54px] bg-[#008069] text-white px-4 flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2 font-bold text-[15px]">
                <Cpu className="w-5 h-5 fill-white text-[#008069]" />
                <span>Workspace Hub</span>
              </div>
              <button
                onClick={() => setIsWorkspaceOpen(false)}
                className="p-1 rounded-full hover:bg-white/15 text-white transition"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Drawer Body */}
            <div className="flex-1 overflow-y-auto p-4 space-y-4 text-[#111b21]">
              {/* Active Clinic Line Card */}
              <div className="p-3.5 rounded-xl border border-[#008069]/30 bg-[#008069]/5 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold text-[#008069] uppercase tracking-wider">
                    Connected WhatsApp Line
                  </span>
                  <span className="inline-flex items-center gap-1 text-[10px] bg-emerald-100 text-emerald-800 font-semibold px-2 py-0.5 rounded-full">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                    High Quality
                  </span>
                </div>
                <p className="font-bold text-sm text-[#111b21]">
                  {tenant?.name || 'Tharo Flagship Clinic'}
                </p>
                <div className="flex items-center gap-1.5 text-xs text-[#54656f] font-mono">
                  <Phone className="w-3.5 h-3.5 text-[#008069]" />
                  <span>+91 98765 43210</span>
                </div>
                <div className="flex items-center justify-between text-[11px] text-[#8696a0] pt-1 border-t border-[#008069]/10">
                  <span>Tier: {tenant?.planTier || 'GROWTH'}</span>
                  <span>Limit: 10k msgs/day</span>
                </div>
              </div>

              {/* Wallet Balance Card */}
              <div className="p-3 rounded-xl border border-[#e9edef] bg-[#f0f2f5]/60 flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-full bg-[#008069]/10 flex items-center justify-center text-[#008069]">
                    <Wallet className="w-4 h-4" />
                  </div>
                  <div>
                    <div className="text-[11px] text-[#54656f] font-medium">Meta Wallet Balance</div>
                    <div className="text-sm font-bold text-[#111b21]">
                      INR {(tenant?.walletBalance ?? 1450.5).toFixed(2)}
                    </div>
                  </div>
                </div>
              </div>

              {/* Domain Specific Adapters & Connectors Section */}
              <div className="pt-2 border-t border-[#e9edef] space-y-2.5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5 text-[11px] font-bold text-[#54656f] uppercase tracking-wider">
                    <Plug className="w-3.5 h-3.5 text-[#008069]" />
                    <span>Domain Adapters & Connectors</span>
                  </div>
                  <span className="text-[10px] font-semibold bg-[#e9edef] text-[#54656f] px-1.5 py-0.2 rounded">
                    Core OS
                  </span>
                </div>

                {/* Adapter Cards */}
                <div className="space-y-1.5">
                  <div className="p-2.5 rounded-lg border border-[#e9edef] bg-white flex items-center justify-between text-xs">
                    <div>
                      <div className="font-semibold text-[#111b21] flex items-center gap-1.5">
                        <span className="capitalize">{tenant?.vertical || 'Dental'} Clinic Adapter</span>
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                      </div>
                      <div className="text-[11px] text-[#54656f]">Appointment & EMR Schemas</div>
                    </div>
                    <span className="text-[10px] bg-emerald-50 text-emerald-700 font-semibold px-2 py-0.5 rounded border border-emerald-200">
                      Active
                    </span>
                  </div>

                  <div className="p-2.5 rounded-lg border border-[#e9edef] bg-white flex items-center justify-between text-xs">
                    <div>
                      <div className="font-semibold text-[#111b21]">CoEx Bot Engine</div>
                      <div className="text-[11px] text-[#54656f]">Human Takeover & Auto-Handover</div>
                    </div>
                    <span className="text-[10px] bg-blue-50 text-blue-700 font-semibold px-2 py-0.5 rounded border border-blue-200">
                      Syncing
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={() => alert('Domain Adapter Extensibility: Pluggable adapters for Dental EHR (Dentrix/CareStack), Real Estate CRM, or Salon Booking can be attached here.')}
                    className="w-full py-2 px-3 rounded-lg border border-dashed border-[#008069]/40 hover:border-[#008069] bg-[#008069]/5 text-[#008069] text-xs font-semibold flex items-center justify-center gap-1.5 transition"
                  >
                    <span>+ Connect Custom Adapter</span>
                  </button>
                </div>
              </div>

              {/* Developer & Sandbox Tools */}
              <div className="pt-2 border-t border-[#e9edef] space-y-2">
                <div className="text-[11px] font-bold text-[#54656f] uppercase tracking-wider">
                  Developer & Sandbox Tools
                </div>

                {/* WhatsApp Simulator Tool */}
                <button
                  onClick={() => {
                    onTabChange('simulator');
                    setIsWorkspaceOpen(false);
                  }}
                  className={`w-full flex items-center justify-between p-2.5 rounded-lg border text-xs font-medium transition ${
                    activeTab === 'simulator'
                      ? 'bg-amber-50 border-amber-300 text-amber-950 font-semibold'
                      : 'border-[#e9edef] bg-white hover:bg-[#f0f2f5] text-[#111b21]'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <div className="w-7 h-7 rounded-md bg-amber-100 text-amber-800 flex items-center justify-center">
                      <Play className="w-3.5 h-3.5 fill-current" />
                    </div>
                    <div className="text-left">
                      <div className="font-semibold">WhatsApp Simulator</div>
                      <div className="text-[10px] text-[#54656f]">Simulate webhooks & live chat</div>
                    </div>
                  </div>
                  <ChevronRight className="w-4 h-4 text-[#8696a0]" />
                </button>

                {/* Reset & Seed Demo Data */}
                <button
                  onClick={async () => {
                    await onSeedDemo();
                    setIsWorkspaceOpen(false);
                  }}
                  disabled={isLoadingDemo}
                  className="w-full flex items-center justify-center gap-2 bg-[#f0f2f5] hover:bg-[#e9edef] text-[#111b21] py-2 px-3 rounded-lg text-xs font-semibold border border-[#d1d7db] transition disabled:opacity-50"
                >
                  <RotateCw className={`w-3.5 h-3.5 ${isLoadingDemo ? 'animate-spin' : ''}`} />
                  <span>{isLoadingDemo ? 'Loading Demo Data...' : 'Reset & Load Demo Data'}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
