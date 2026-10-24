'use client';

import React, { useState, useEffect } from 'react';
import { TabType, Tenant, Customer } from '@/types';
import { apiClient, getAuthToken, setStoredTenantId } from '@/lib/api';
import { Header } from '@/components/layout/Header';
import { FloatingNavRail } from '@/components/layout/FloatingNavRail';
import { ChatsView } from '@/components/chats/ChatsView';
import { SegmentsView } from '@/components/segments/SegmentsView';
import { TemplatesView } from '@/components/templates/TemplatesView';
import { SimulatorView } from '@/components/simulator/SimulatorView';
import { CalendarView } from '@/components/calendar/CalendarView';
import { BroadcastView } from '@/components/broadcast/BroadcastView';
import { ConnectorsView } from '@/components/connectors/ConnectorsView';
import { AutomationView } from '@/components/automation/AutomationView';
import { MessageSquare, Users, FileText, Calendar, Megaphone, Play, Plug, Workflow } from 'lucide-react';

export default function Home() {
  const [activeTab, setActiveTab] = useState<TabType>('chats');
  const [tenant, setTenant] = useState<Tenant | null>(null);
  const [activeCustomer, setActiveCustomer] = useState<Customer | null>(null);
  const [isLoadingDemo, setIsLoadingDemo] = useState(false);
  const [initialSegmentRules, setInitialSegmentRules] = useState<any>(null);
  const [seedNotice, setSeedNotice] = useState<string | null>(null);
  const [isDarkMode, setIsDarkMode] = useState(false);
  const [isWorkspaceOpen, setIsWorkspaceOpen] = useState(false);

  // Load tenant metadata & authentication
  const fetchTenantData = async () => {
    try {
      await getAuthToken();
      // Fetch tenant metadata
      let res;
      try {
        res = await apiClient('/api/tenants/tharo-demo/metadata');
      } catch (err: any) {
        if (err.message?.includes('Tenant not found') || err.message?.includes('404')) {
          console.log('Bootstrapping demo tenant on fresh run...');
          await apiClient('/api/dev/seed-demo', { method: 'POST' });
          res = await apiClient('/api/tenants/tharo-demo/metadata');
        } else {
          throw err;
        }
      }

      if (res && res.tenant) {
        setStoredTenantId(res.tenant.id);
        setTenant({
          id: res.tenant.id,
          name: res.tenant.name,
          slug: res.tenant.slug,
          vertical: res.tenant.vertical,
          planTier: res.tenant.planTier || 'GROWTH',
          walletBalance: res.tenant.walletBalance || 0,
          channelsCount: res.tenant.channelsCount || 1,
          channels: res.tenant.channels || [],
        });
      }
    } catch (err) {
      console.warn('Could not load tenant metadata:', err);
    }
  };

  useEffect(() => {
    fetchTenantData();
  }, []);

  const handleSeedDemo = async () => {
    setIsLoadingDemo(true);
    try {
      await apiClient('/api/dev/seed-demo', { method: 'POST' });
      await fetchTenantData();
      setSeedNotice('Demo data loaded successfully. Templates and conversations ready.');
      setTimeout(() => setSeedNotice(null), 4000);
    } catch (err: any) {
      setSeedNotice(err.message || 'Failed to seed demo data.');
      setTimeout(() => setSeedNotice(null), 5000);
    } finally {
      setIsLoadingDemo(false);
    }
  };

  const handleLaunchCampaignFromSegment = (segmentRules: any) => {
    setInitialSegmentRules(segmentRules);
    setActiveTab('broadcast');
  };

  return (
    <div className={`flex h-[100dvh] w-full overflow-hidden ${
      isDarkMode 
        ? 'dark bg-[#090d16] text-slate-100' 
        : 'bg-[#f8fafc] bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-slate-50 via-[#f8fafc] to-[#eef2f7] text-[#111b21]'
    } font-sans antialiased transition-colors duration-300 relative`}>
      {/* Subtle Studio UI Ambient Diffusion Lighting (Tactile Clean / Studio UI) */}
      <div className="pointer-events-none absolute -top-32 left-1/4 w-[500px] h-[250px] rounded-full bg-emerald-500/4 dark:bg-emerald-500/8 blur-[100px]" />
      <div className="pointer-events-none absolute -bottom-32 right-1/4 w-[500px] h-[250px] rounded-full bg-indigo-500/4 dark:bg-indigo-500/8 blur-[100px]" />

      {/* ── Left Floating Expandable Workspace Hub Sidebar (Expands on Hover on Desktop & Click on Phone) ── */}
      <FloatingNavRail
        isDarkMode={isDarkMode}
        onToggleDarkMode={() => setIsDarkMode(prev => !prev)}
        tenant={tenant}
        activeTab={activeTab}
        onTabChange={(tab) => {
          setActiveTab(tab);
          if (tab !== 'broadcast') setInitialSegmentRules(null);
        }}
        onSeedDemo={handleSeedDemo}
        isLoadingDemo={isLoadingDemo}
        isMobileOpen={isWorkspaceOpen}
        onCloseMobile={() => setIsWorkspaceOpen(false)}
      />

      {/* ── Main Viewport Column with Floating Top Bar & Bento Container ── */}
      <div className="flex-1 flex flex-col h-full min-w-0 overflow-hidden relative z-10">
        {/* Top Header */}
        <Header
          activeTab={activeTab}
          onTabChange={(tab) => {
            setActiveTab(tab);
            if (tab !== 'broadcast') {
              setInitialSegmentRules(null);
            }
          }}
          tenant={tenant}
          onSeedDemo={handleSeedDemo}
          isLoadingDemo={isLoadingDemo}
          isWorkspaceOpen={isWorkspaceOpen}
          setIsWorkspaceOpen={setIsWorkspaceOpen}
          onSelectCustomer={setActiveCustomer}
          onToggleDarkMode={() => setIsDarkMode((prev) => !prev)}
          isDarkMode={isDarkMode}
        />

      {/* Floating System Toast Notice */}
      {seedNotice && (
        <div className="fixed top-16 right-4 z-50 bg-[#111b21] text-white px-4 py-2.5 rounded-lg shadow-xl text-xs flex items-center gap-2 border border-white/10 animate-fade-in">
          <span>{seedNotice}</span>
          <button onClick={() => setSeedNotice(null)} className="text-white/60 hover:text-white font-bold ml-2">✕</button>
        </div>
      )}

        {/* Main Bento View Shell with Depth-of-Field Rack Focus Entrance */}
        <main 
          key={activeTab}
          className={`flex-1 flex overflow-hidden relative mr-0 lg:mr-3 mb-0 lg:mb-3 rounded-none lg:rounded-3xl border-0 lg:border border-slate-200/70 dark:border-slate-800/80 shadow-bento ${
            isDarkMode ? 'bg-[#0f172a]' : 'bg-white'
          } transition-all duration-300 animate-rack-focus`}
        >
          {activeTab === 'chats' && (
            <ChatsView
              tenant={tenant}
              activeCustomer={activeCustomer}
              onSelectCustomer={setActiveCustomer}
              onRefreshWallet={fetchTenantData}
              onOpenTemplates={() => setActiveTab('templates')}
              onOpenCalendar={() => setActiveTab('calendar')}
            />
          )}

          {activeTab === 'segments' && (
            <SegmentsView
              tenant={tenant}
              onLaunchCampaign={handleLaunchCampaignFromSegment}
            />
          )}

          {activeTab === 'templates' && (
            <TemplatesView
              tenant={tenant}
              activeCustomer={activeCustomer}
              onRefreshWallet={fetchTenantData}
              onSelectForBroadcast={(tplName) => {
                setActiveTab('broadcast');
              }}
            />
          )}

          {activeTab === 'simulator' && (
            <SimulatorView
              tenant={tenant}
              onRefreshData={fetchTenantData}
            />
          )}

          {activeTab === 'calendar' && (
            <CalendarView
              tenant={tenant}
              activeCustomer={activeCustomer}
              onRefreshWallet={fetchTenantData}
            />
          )}

          {activeTab === 'broadcast' && (
            <BroadcastView
              tenant={tenant}
              onRefreshWallet={fetchTenantData}
              initialSegmentRules={initialSegmentRules}
            />
          )}

          {activeTab === 'connectors' && (
            <ConnectorsView tenant={tenant} />
          )}

          {activeTab === 'automation' && (
            <AutomationView tenant={tenant} />
          )}
        </main>

        {/* Mobile Floating Pill Navigation Dock (matching iOS capsule dock) */}
        {!(activeTab === 'chats' && activeCustomer !== null) && (
          <nav className="xl:hidden mx-3 mb-3 h-14 bg-white/95 backdrop-blur-md border border-slate-200/90 rounded-full flex items-center justify-around text-[#54656f] shrink-0 z-30 select-none shadow-xl px-2">
            <button
              onClick={() => setActiveTab('chats')}
              className={`flex flex-col items-center justify-center gap-0.5 transition py-1 px-2.5 rounded-full min-w-0 ${
                activeTab === 'chats' ? 'text-white bg-[#111b21] px-3 font-bold shadow-xs' : 'text-slate-500 hover:text-[#111b21]'
              }`}
            >
              <MessageSquare className="w-3.5 h-3.5 shrink-0" />
              <span className="text-[9px] truncate">Chats</span>
            </button>

            <button
              onClick={() => setActiveTab('automation')}
              className={`flex flex-col items-center justify-center gap-0.5 transition py-1 px-2.5 rounded-full min-w-0 ${
                activeTab === 'automation' ? 'text-white bg-[#008069] px-3 font-bold shadow-xs' : 'text-slate-500 hover:text-[#111b21]'
              }`}
            >
              <Workflow className="w-3.5 h-3.5 shrink-0" />
              <span className="text-[9px] truncate">Studio</span>
            </button>

            <button
              onClick={() => setActiveTab('segments')}
              className={`flex flex-col items-center justify-center gap-0.5 transition py-1 px-2.5 rounded-full min-w-0 ${
                activeTab === 'segments' ? 'text-white bg-[#111b21] px-3 font-bold shadow-xs' : 'text-slate-500 hover:text-[#111b21]'
              }`}
            >
              <Users className="w-3.5 h-3.5 shrink-0" />
              <span className="text-[9px] truncate">Audience</span>
            </button>

            <button
              onClick={() => setActiveTab('templates')}
              className={`flex flex-col items-center justify-center gap-0.5 transition py-1 px-2.5 rounded-full min-w-0 ${
                activeTab === 'templates' ? 'text-white bg-[#111b21] px-3 font-bold shadow-xs' : 'text-slate-500 hover:text-[#111b21]'
              }`}
            >
              <FileText className="w-3.5 h-3.5 shrink-0" />
              <span className="text-[9px] truncate">Templates</span>
            </button>

            <button
              onClick={() => setActiveTab('broadcast')}
              className={`flex flex-col items-center justify-center gap-0.5 transition py-1 px-2.5 rounded-full min-w-0 ${
                activeTab === 'broadcast' ? 'text-white bg-[#111b21] px-3 font-bold shadow-xs' : 'text-slate-500 hover:text-[#111b21]'
              }`}
            >
              <Megaphone className="w-3.5 h-3.5 shrink-0" />
              <span className="text-[9px] truncate">Campaigns</span>
            </button>

            <button
              onClick={() => setActiveTab('connectors')}
              className={`flex flex-col items-center justify-center gap-0.5 transition py-1 px-2.5 rounded-full min-w-0 ${
                activeTab === 'connectors' ? 'text-white bg-[#111b21] px-3 font-bold shadow-xs' : 'text-slate-500 hover:text-[#111b21]'
              }`}
            >
              <Plug className="w-3.5 h-3.5 shrink-0" />
              <span className="text-[9px] truncate">Connect</span>
            </button>
          </nav>
        )}
      </div>
    </div>
  );
}
