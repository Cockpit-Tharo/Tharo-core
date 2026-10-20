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
import { MessageSquare, Users, FileText, Calendar, Megaphone, Play } from 'lucide-react';

export default function Home() {
  const [activeTab, setActiveTab] = useState<TabType>('chats');
  const [tenant, setTenant] = useState<Tenant | null>(null);
  const [activeCustomer, setActiveCustomer] = useState<Customer | null>(null);
  const [isLoadingDemo, setIsLoadingDemo] = useState(false);
  const [initialSegmentRules, setInitialSegmentRules] = useState<any>(null);

  // Load tenant metadata & authentication
  const fetchTenantData = async () => {
    try {
      await getAuthToken();
      // Fetch tenant metadata
      const res = await apiClient('/api/tenants/tharo-demo/metadata');
      if (res.tenant) {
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
      alert('Demo data successfully loaded. Templates, active conversations, and customer tags are ready.');
    } catch (err: any) {
      alert(err.message || 'Failed to seed demo data.');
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

      {/* Main View Shell */}
      <main className="flex-1 flex overflow-hidden relative">
        {activeTab === 'chats' && (
          <ChatsView
            tenant={tenant}
            activeCustomer={activeCustomer}
            onSelectCustomer={setActiveCustomer}
            onRefreshWallet={fetchTenantData}
            onOpenTemplates={() => setActiveTab('templates')}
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
      </main>

      {/* Mobile Bottom Navigation Bar (Hidden when inside active chat on mobile) */}
      {!(activeTab === 'chats' && activeCustomer !== null) && (
        <nav className="xl:hidden min-h-[58px] pb-2 pt-1 bg-white border-t border-[#e9edef] flex items-center justify-around text-[10px] text-[#54656f] shrink-0 z-30 select-none shadow-xs">
          <button
            onClick={() => setActiveTab('chats')}
            className={`flex flex-col items-center gap-0.5 transition px-2 py-1 ${
              activeTab === 'chats' ? 'text-[#008069] font-bold' : 'hover:text-[#111b21]'
            }`}
          >
            <MessageSquare className="w-4 h-4" />
            <span>Chats</span>
          </button>

          <button
            onClick={() => setActiveTab('segments')}
            className={`flex flex-col items-center gap-0.5 transition px-2 py-1 ${
              activeTab === 'segments' ? 'text-[#008069] font-bold' : 'hover:text-[#111b21]'
            }`}
          >
            <Users className="w-4 h-4" />
            <span>Segments</span>
          </button>

          <button
            onClick={() => setActiveTab('templates')}
            className={`flex flex-col items-center gap-0.5 transition px-2 py-1 ${
              activeTab === 'templates' ? 'text-[#008069] font-bold' : 'hover:text-[#111b21]'
            }`}
          >
            <FileText className="w-4 h-4" />
            <span>Templates</span>
          </button>

          <button
            onClick={() => setActiveTab('calendar')}
            className={`flex flex-col items-center gap-0.5 transition px-2 py-1 ${
              activeTab === 'calendar' ? 'text-[#008069] font-bold' : 'hover:text-[#111b21]'
            }`}
          >
            <Calendar className="w-4 h-4" />
            <span>Calendar</span>
          </button>

          <button
            onClick={() => setActiveTab('broadcast')}
            className={`flex flex-col items-center gap-0.5 transition px-2 py-1 ${
              activeTab === 'broadcast' ? 'text-[#008069] font-bold' : 'hover:text-[#111b21]'
            }`}
          >
            <Megaphone className="w-4 h-4" />
            <span>Broadcast</span>
          </button>

          <button
            onClick={() => setActiveTab('simulator')}
            className={`flex flex-col items-center gap-0.5 transition px-2 py-1 ${
              activeTab === 'simulator' ? 'text-[#008069] font-bold' : 'hover:text-[#111b21]'
            }`}
          >
            <Play className="w-4 h-4" />
            <span>Simulator</span>
          </button>
        </nav>
      )}
    </div>
  );
}
