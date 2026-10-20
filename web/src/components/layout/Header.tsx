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
  Radio,
  CheckCircle2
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
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

  const tabs: { id: TabType; label: string; icon: React.ReactNode }[] = [
    { id: 'chats', label: 'Chats', icon: <MessageSquare className="w-3.5 h-3.5" /> },
    { id: 'segments', label: 'Segments', icon: <Users className="w-3.5 h-3.5" /> },
    { id: 'templates', label: 'Templates', icon: <FileText className="w-3.5 h-3.5" /> },
    { id: 'simulator', label: 'Simulator', icon: <Play className="w-3.5 h-3.5" /> },
    { id: 'calendar', label: 'Calendar', icon: <Calendar className="w-3.5 h-3.5" /> },
    { id: 'broadcast', label: 'Broadcast', icon: <Megaphone className="w-3.5 h-3.5" /> },
  ];

  return (
    <>
      <header className="h-[54px] bg-[#008069] text-white flex items-center justify-between px-3 md:px-4 select-none shrink-0 shadow-sm z-20">
        {/* Brand & Connection State */}
        <div className="flex items-center gap-2 md:gap-3">
          {/* Mobile Hamburger Button */}
          <button
            onClick={() => setIsMobileMenuOpen(true)}
            className="xl:hidden p-1.5 -ml-1 rounded-md hover:bg-white/10 active:bg-white/20 text-white transition"
            aria-label="Open Workspace Menu"
          >
            <Menu className="w-5 h-5" />
          </button>

          <div className="flex items-center gap-2 font-bold text-[15px] md:text-[16px] tracking-tight">
            <MessageSquare className="w-5 h-5 fill-white text-[#008069]" />
            <span className="truncate">Tharo WhatsApp</span>
          </div>

          {/* Connection status - dot on mobile, pill on desktop */}
          <span
            className="w-2.5 h-2.5 rounded-full bg-[#25d366] animate-pulse md:hidden"
            title="Online"
          />
          <div className="hidden md:flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-white/15 text-[11px] font-medium">
            <span className="w-2 h-2 rounded-full bg-[#25d366] animate-pulse" />
            <span>Online</span>
          </div>
        </div>

        {/* Desktop Apple-style Segmented Control Pills */}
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
        </nav>

        {/* Account Info, Wallet, & Seed Action */}
        <div className="flex items-center gap-2">
          {/* Line Name */}
          <div className="text-[12px] bg-white/10 px-2.5 py-1 rounded-md border border-white/10 max-w-[130px] sm:max-w-none truncate">
            <span className="opacity-80 hidden sm:inline">Line: </span>
            <span className="font-semibold">{tenant?.name || 'Tharo Clinic'}</span>
          </div>

          {/* Desktop Wallet Balance */}
          <div className="hidden lg:flex items-center gap-1 text-[12px] bg-white/15 px-2.5 py-1 rounded-md font-medium border border-white/15">
            <span className="opacity-80 text-[11px]">Wallet: </span>
            <span className="font-semibold text-white">
              INR {(tenant?.walletBalance ?? 1450.5).toFixed(2)}
            </span>
          </div>

          {/* Desktop Load Demo Data */}
          <button
            onClick={onSeedDemo}
            disabled={isLoadingDemo}
            className="hidden sm:flex items-center gap-1.5 bg-white text-[#008069] hover:bg-white/95 px-3 py-1 rounded-md text-[12px] font-semibold transition-all shadow-sm disabled:opacity-50"
          >
            <RotateCw className={`w-3.5 h-3.5 ${isLoadingDemo ? 'animate-spin' : ''}`} />
            <span>{isLoadingDemo ? 'Loading...' : 'Load Demo'}</span>
          </button>
        </div>
      </header>

      {/* Mobile Workspace Slide-Over Drawer */}
      {isMobileMenuOpen && (
        <div className="fixed inset-0 z-50 xl:hidden">
          {/* Backdrop */}
          <div
            className="fixed inset-0 bg-black/50 backdrop-blur-xs transition-opacity"
            onClick={() => setIsMobileMenuOpen(false)}
          />

          {/* Drawer Sheet */}
          <div className="fixed inset-y-0 left-0 w-80 max-w-[85vw] bg-white flex flex-col shadow-2xl z-50">
            {/* Drawer Header */}
            <div className="h-[54px] bg-[#008069] text-white px-4 flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2 font-bold text-[15px]">
                <MessageSquare className="w-5 h-5 fill-white text-[#008069]" />
                <span>Workspace Settings</span>
              </div>
              <button
                onClick={() => setIsMobileMenuOpen(false)}
                className="p-1 rounded-full hover:bg-white/15 text-white transition"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Drawer Body */}
            <div className="flex-1 overflow-y-auto p-4 space-y-5 text-[#111b21]">
              {/* Active Clinic Line Card */}
              <div className="p-3.5 rounded-xl border border-[#008069]/30 bg-[#008069]/5 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-[#008069] uppercase tracking-wider">
                    Connected Line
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
                <p className="text-[11px] text-[#8696a0]">
                  Tier: {tenant?.planTier || 'GROWTH'} • Daily Limit: 10,000 msgs
                </p>
              </div>

              {/* Wallet Balance Card */}
              <div className="p-3.5 rounded-xl border border-[#e9edef] bg-[#f0f2f5]/60 flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-full bg-[#008069]/10 flex items-center justify-center text-[#008069]">
                    <Wallet className="w-4 h-4" />
                  </div>
                  <div>
                    <div className="text-[11px] text-[#54656f] font-medium">Meta Wallet</div>
                    <div className="text-sm font-bold text-[#111b21]">
                      INR {(tenant?.walletBalance ?? 1450.5).toFixed(2)}
                    </div>
                  </div>
                </div>
              </div>

              {/* Seed Demo Action */}
              <div>
                <button
                  onClick={async () => {
                    await onSeedDemo();
                    setIsMobileMenuOpen(false);
                  }}
                  disabled={isLoadingDemo}
                  className="w-full flex items-center justify-center gap-2 bg-[#008069] hover:bg-[#00725c] text-white py-2.5 px-4 rounded-xl text-xs font-semibold shadow-xs transition disabled:opacity-50"
                >
                  <RotateCw className={`w-4 h-4 ${isLoadingDemo ? 'animate-spin' : ''}`} />
                  <span>{isLoadingDemo ? 'Loading Demo Data...' : 'Reset & Load Demo Data'}</span>
                </button>
                <p className="text-[11px] text-[#8696a0] text-center mt-1.5">
                  Seeds sample patients, WhatsApp templates, and chat threads.
                </p>
              </div>

              {/* Navigation Shortcuts in Drawer */}
              <div className="pt-2 border-t border-[#e9edef]">
                <div className="text-[11px] font-bold text-[#54656f] uppercase tracking-wider mb-2">
                  Navigation
                </div>
                <div className="space-y-1">
                  {tabs.map((tab) => (
                    <button
                      key={tab.id}
                      onClick={() => {
                        onTabChange(tab.id);
                        setIsMobileMenuOpen(false);
                      }}
                      className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-xs font-medium transition ${
                        activeTab === tab.id
                          ? 'bg-[#008069]/10 text-[#008069] font-semibold'
                          : 'text-[#111b21] hover:bg-[#f0f2f5]'
                      }`}
                    >
                      <span className={activeTab === tab.id ? 'text-[#008069]' : 'text-[#54656f]'}>
                        {tab.icon}
                      </span>
                      <span>{tab.label}</span>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
