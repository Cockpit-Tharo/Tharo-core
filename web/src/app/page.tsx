'use client';

import React, { useState, useEffect } from 'react';
import { TabType, Tenant, Customer } from '@/types';
import { apiClient, getAuthToken, setStoredTenantId } from '@/lib/api';
import { Header } from '@/components/layout/Header';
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
    <div className="flex flex-col h-[100dvh] w-full overflow-hidden bg-[#efeae2] font-sans antialiased">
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
      />

      {/* Floating System Toast Notice */}
      {seedNotice && (
        <div className="fixed top-16 right-4 z-50 bg-[#111b21] text-white px-4 py-2.5 rounded-lg shadow-xl text-xs flex items-center gap-2 border border-white/10 animate-fade-in">
          <span>{seedNotice}</span>
          <button onClick={() => setSeedNotice(null)} className="text-white/60 hover:text-white font-bold ml-2">✕</button>
        </div>
      )}

      {/* Main View Shell */}
      <main className="flex-1 flex overflow-hidden relative">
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

      {/* Mobile Bottom Navigation Dock (Hidden when inside active chat on mobile) */}
      {!(activeTab === 'chats' && activeCustomer !== null) && (
        <nav className="xl:hidden min-h-[56px] pb-2 pt-1 bg-white border-t border-[#e9edef] grid grid-cols-7 w-full text-[#54656f] shrink-0 z-30 select-none shadow-xs px-0.5">
          <button
            onClick={() => setActiveTab('chats')}
            className={`flex flex-col items-center justify-center gap-0.5 transition py-1 px-0.5 min-w-0 ${
              activeTab === 'chats' ? 'text-[#008069] font-bold' : 'hover:text-[#111b21]'
            }`}
          >
            <MessageSquare className="w-4 h-4 shrink-0" />
            <span className="text-[9px] truncate w-full text-center">Chats</span>
          </button>

          <button
            onClick={() => setActiveTab('automation')}
            className={`flex flex-col items-center justify-center gap-0.5 transition py-1 px-0.5 min-w-0 ${
              activeTab === 'automation' ? 'text-[#008069] font-bold' : 'hover:text-[#111b21]'
            }`}
          >
            <Workflow className="w-4 h-4 shrink-0" />
            <span className="text-[9px] truncate w-full text-center">Automate</span>
          </button>

          <button
            onClick={() => setActiveTab('segments')}
            className={`flex flex-col items-center justify-center gap-0.5 transition py-1 px-0.5 min-w-0 ${
              activeTab === 'segments' ? 'text-[#008069] font-bold' : 'hover:text-[#111b21]'
            }`}
          >
            <Users className="w-4 h-4 shrink-0" />
            <span className="text-[9px] truncate w-full text-center">Segments</span>
          </button>

          <button
            onClick={() => setActiveTab('templates')}
            className={`flex flex-col items-center justify-center gap-0.5 transition py-1 px-0.5 min-w-0 ${
              activeTab === 'templates' ? 'text-[#008069] font-bold' : 'hover:text-[#111b21]'
            }`}
          >
            <FileText className="w-4 h-4 shrink-0" />
            <span className="text-[9px] truncate w-full text-center">Templates</span>
          </button>

          <button
            onClick={() => setActiveTab('calendar')}
            className={`flex flex-col items-center justify-center gap-0.5 transition py-1 px-0.5 min-w-0 ${
              activeTab === 'calendar' ? 'text-[#008069] font-bold' : 'hover:text-[#111b21]'
            }`}
          >
            <Calendar className="w-4 h-4 shrink-0" />
            <span className="text-[9px] truncate w-full text-center">Calendar</span>
          </button>

          <button
            onClick={() => setActiveTab('broadcast')}
            className={`flex flex-col items-center justify-center gap-0.5 transition py-1 px-0.5 min-w-0 ${
              activeTab === 'broadcast' ? 'text-[#008069] font-bold' : 'hover:text-[#111b21]'
            }`}
          >
            <Megaphone className="w-4 h-4 shrink-0" />
            <span className="text-[9px] truncate w-full text-center">Broadcast</span>
          </button>

          <button
            onClick={() => setActiveTab('connectors')}
            className={`flex flex-col items-center justify-center gap-0.5 transition py-1 px-0.5 min-w-0 ${
              activeTab === 'connectors' ? 'text-[#008069] font-bold' : 'hover:text-[#111b21]'
            }`}
          >
            <Plug className="w-4 h-4 shrink-0" />
            <span className="text-[9px] truncate w-full text-center">Connect</span>
          </button>
        </nav>
      )}
    </div>
  );
}
