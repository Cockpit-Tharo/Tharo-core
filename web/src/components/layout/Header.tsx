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
  onOpenWorkspace?: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  activeTab,
  onTabChange,
  tenant,
  onSeedDemo,
  isLoadingDemo,
}) => {
  const [isWorkspaceOpen, setIsWorkspaceOpen] = useState(false);
  const [showAdapterInfo, setShowAdapterInfo] = useState(false);

  // Tab metadata for clean section titles matching reference images
  const tabMeta: Record<TabType, { title: string; subtitle: string }> = {
    chats: { title: 'Live Inbox', subtitle: 'Real-time multi-agent routing & customer conversations' },
    automation: { title: 'Bot Studio', subtitle: 'Visual CTWA lead automation & Meta CAPI pipelines' },
    segments: { title: 'Audience Segments', subtitle: 'Dynamic high-intent cohort targeting' },
    templates: { title: 'Meta Templates', subtitle: 'Official WhatsApp Cloud API approved templates' },
    calendar: { title: 'Calendar & Bookings', subtitle: 'Automated consultation scheduling & slots' },
    broadcast: { title: 'Campaign Broadcast', subtitle: 'Targeted bulk CTWA messaging campaigns' },
    connectors: { title: 'Integration Hub', subtitle: 'Razorpay, Stripe & Meta CAPI connectors' },
    simulator: { title: 'Flow Simulator', subtitle: 'Interactive live test customer journey simulation' },
  };

  // Core navigation tabs for desktop header
  const tabs: { id: TabType; label: string; icon: React.ReactNode }[] = [
    { id: 'chats', label: 'Chats', icon: <MessageSquare className="w-3.5 h-3.5" /> },
    { id: 'automation', label: 'Automate', icon: <Workflow className="w-3.5 h-3.5" /> },
    { id: 'segments', label: 'Segments', icon: <Users className="w-3.5 h-3.5" /> },
    { id: 'templates', label: 'Templates', icon: <FileText className="w-3.5 h-3.5" /> },
    { id: 'calendar', label: 'Calendar', icon: <Calendar className="w-3.5 h-3.5" /> },
    { id: 'broadcast', label: 'Broadcast', icon: <Megaphone className="w-3.5 h-3.5" /> },
    { id: 'connectors', label: 'Connectors', icon: <Plug className="w-3.5 h-3.5" /> },
  ];

  return (
    <>
      <header className="h-[64px] px-3 md:px-5 flex items-center justify-between select-none shrink-0 z-20">
        {/* Left: Dynamic Modern Title matching Reference Image */}
        <div className="flex items-center gap-3">
          {/* Mobile Drawer Trigger */}
          <button
            onClick={() => setIsWorkspaceOpen(true)}
            className="lg:hidden p-2 rounded-xl bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 transition shadow-2xs cursor-pointer"
            title="Open Workspace Menu"
          >
            <Menu className="w-4 h-4" />
          </button>

          <div>
            <div className="flex items-center gap-2">
              <h1 className="font-bold text-lg md:text-xl tracking-tight text-[#111b21]">
                {tabMeta[activeTab]?.title || 'Dashboard'}
              </h1>
              <span className="hidden sm:inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-[#008069] border border-emerald-200/60">
                <span className="w-1.5 h-1.5 rounded-full bg-[#008069] animate-pulse" />
                Active
              </span>
            </div>
            <p className="hidden md:block text-[11px] text-slate-400 font-medium tracking-tight">
              {tabMeta[activeTab]?.subtitle || 'WhatsApp Operating System'}
            </p>
          </div>
        </div>

        {/* Center: Apple / Linear Style Segmented Pill Controller (Matching Reference Images) */}
        <nav className="hidden xl:flex items-center bg-white/90 backdrop-blur-md p-1 rounded-full border border-slate-200/80 shadow-xs gap-0.5">
          {tabs.map((tab) => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => onTabChange(tab.id)}
                className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold transition-all duration-250 cursor-pointer ${
                  isActive
                    ? 'bg-[#111b21] text-white shadow-xs scale-102 font-bold'
                    : 'text-slate-500 hover:text-slate-900 hover:bg-slate-100/70'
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
              className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-bold bg-amber-400 text-amber-950 shadow-xs"
            >
              <Play className="w-3 h-3 fill-current" />
              <span>Simulator</span>
            </button>
          )}
        </nav>

        {/* Right: Modern Floating Utility Group (Matching Reference Images) */}
        <div className="flex items-center gap-2">
          {/* Quick Search Capsule */}
          <button
            onClick={() => onTabChange('chats')}
            className="hidden sm:flex items-center gap-2 bg-white/90 hover:bg-white text-slate-500 hover:text-slate-900 px-3 py-1.5 rounded-full border border-slate-200/80 shadow-2xs text-xs font-medium transition cursor-pointer"
            title="Search chats, contacts or automations"
          >
            <Search className="w-3.5 h-3.5 text-slate-400" />
            <span className="hidden lg:inline text-slate-400">Search...</span>
            <kbd className="hidden lg:inline text-[9px] bg-slate-100 border border-slate-200 text-slate-500 px-1.5 py-0.2 rounded font-mono">
              ⌘K
            </kbd>
          </button>

          {/* Wallet Balance Capsule with Live Pulsing Indicator */}
          <div
            onClick={() => setIsWorkspaceOpen(true)}
            className="flex items-center gap-1.5 bg-white/90 hover:bg-white text-slate-800 px-3 py-1.5 rounded-full border border-slate-200/80 shadow-2xs text-xs font-semibold transition cursor-pointer"
            title="Meta WhatsApp Wallet Credits"
          >
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
            <span className="text-[11px] text-slate-400 hidden sm:inline">Balance:</span>
            <span className="font-bold text-[#111b21]">
              ₹{(tenant?.walletBalance ?? 0).toFixed(2)}
            </span>
          </div>

          {/* Demo Data Seeder Capsule */}
          <button
            onClick={onSeedDemo}
            disabled={isLoadingDemo}
            className="hidden md:flex items-center gap-1.5 bg-slate-100 hover:bg-slate-200/80 text-slate-700 px-3 py-1.5 rounded-full border border-slate-200 text-xs font-semibold transition cursor-pointer disabled:opacity-50"
            title="Re-seed demo customer journeys"
          >
            <RotateCw className={`w-3.5 h-3.5 ${isLoadingDemo ? 'animate-spin' : ''}`} />
            <span>{isLoadingDemo ? 'Seeding...' : 'Load Demo'}</span>
          </button>

          {/* Profile Avatar Capsule */}
          <button
            onClick={() => setIsWorkspaceOpen(true)}
            className="w-8.5 h-8.5 rounded-full bg-gradient-to-br from-[#008069] to-[#005c4b] text-white font-bold text-xs flex items-center justify-center border-2 border-white shadow-xs cursor-pointer hover:scale-105 active:scale-95 transition"
            title="Line profile & workspace settings"
          >
            {tenant?.name?.charAt(0) || 'T'}
          </button>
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
              {/* Active WhatsApp Line Card */}
              <div className="p-3.5 rounded-xl border border-[#008069]/30 bg-[#008069]/5 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold text-[#008069] uppercase tracking-wider">
                    WhatsApp Line
                  </span>
                </div>
                <p className="font-bold text-sm text-[#111b21]">
                  {tenant?.name || 'Tharo Clinic Line'}
                </p>
                <div className="flex items-center gap-1.5 text-xs text-[#54656f] font-mono">
                  <Phone className="w-3.5 h-3.5 text-[#008069]" />
                  <span>+91 98765 43210</span>
                </div>
                <div className="flex items-center justify-between text-[11px] text-[#8696a0] pt-1 border-t border-[#008069]/10">
                  <span>Plan: {tenant?.planTier || 'GROWTH'}</span>
                  <span className="capitalize">Vertical: {tenant?.vertical || 'dental'}</span>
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
                      INR {(tenant?.walletBalance ?? 0).toFixed(2)}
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
                  {/* Dental Clinic Adapter */}
                  <div className="p-2.5 rounded-lg border border-[#e9edef] bg-white flex items-center justify-between text-xs">
                    <div>
                      <div className="font-semibold text-[#111b21]">Dental Clinic Adapter</div>
                      <div className="text-[11px] text-[#54656f]">EHR, Appointments & Recalls</div>
                    </div>
                    <span className={`text-[10px] font-semibold px-2 py-0.5 rounded border ${
                      (!tenant?.vertical || tenant?.vertical === 'dental')
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        : 'bg-zinc-50 text-zinc-600 border-zinc-200'
                    }`}>
                      {(!tenant?.vertical || tenant?.vertical === 'dental') ? 'Active' : 'Installed'}
                    </span>
                  </div>

                  {/* Real Estate Adapter */}
                  <div className="p-2.5 rounded-lg border border-[#e9edef] bg-white flex items-center justify-between text-xs">
                    <div>
                      <div className="font-semibold text-[#111b21]">Real Estate Adapter</div>
                      <div className="text-[11px] text-[#54656f]">Property Inquiries & Site Visits</div>
                    </div>
                    <span className={`text-[10px] font-semibold px-2 py-0.5 rounded border ${
                      tenant?.vertical === 'real_estate'
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        : 'bg-zinc-50 text-zinc-600 border-zinc-200'
                    }`}>
                      {tenant?.vertical === 'real_estate' ? 'Active' : 'Installed'}
                    </span>
                  </div>

                  {/* Salon & Spa Adapter */}
                  <div className="p-2.5 rounded-lg border border-[#e9edef] bg-white flex items-center justify-between text-xs">
                    <div>
                      <div className="font-semibold text-[#111b21]">Salon & Spa Adapter</div>
                      <div className="text-[11px] text-[#54656f]">Stylists & Service Catalogue</div>
                    </div>
                    <span className={`text-[10px] font-semibold px-2 py-0.5 rounded border ${
                      tenant?.vertical === 'salon'
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        : 'bg-zinc-50 text-zinc-600 border-zinc-200'
                    }`}>
                      {tenant?.vertical === 'salon' ? 'Active' : 'Installed'}
                    </span>
                  </div>

                  {/* CoEx Bot Engine */}
                  <div className="p-2.5 rounded-lg border border-[#e9edef] bg-white flex items-center justify-between text-xs">
                    <div>
                      <div className="font-semibold text-[#111b21]">CoEx Bot Engine</div>
                      <div className="text-[11px] text-[#54656f]">Human Takeover & Auto-Handover</div>
                    </div>
                    <span className="text-[10px] bg-blue-50 text-blue-700 font-semibold px-2 py-0.5 rounded border border-blue-200">
                      Syncing
                    </span>
                  </div>

                  {/* Open Connectors Hub Button */}
                  <button
                    type="button"
                    onClick={() => {
                      onTabChange('connectors');
                      setIsWorkspaceOpen(false);
                    }}
                    className="w-full py-2 px-3 rounded-lg bg-[#008069] hover:bg-[#00725c] text-white text-xs font-semibold flex items-center justify-center gap-1.5 transition shadow-xs"
                  >
                    <Plug className="w-3.5 h-3.5" />
                    <span>Manage Connectors Hub (Payments, CAPI, Calls)</span>
                  </button>

                  {/* Add / Connect Custom Adapter Button */}
                  <button
                    type="button"
                    onClick={() => setShowAdapterInfo(true)}
                    className="w-full py-2 px-3 rounded-lg border border-dashed border-[#008069]/40 hover:border-[#008069] bg-[#008069]/5 text-[#008069] text-xs font-semibold flex items-center justify-center gap-1.5 transition"
                  >
                    <span>+ Connect Custom Domain Adapter</span>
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
    </>
  );
};
