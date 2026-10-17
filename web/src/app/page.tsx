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
    <div className="flex flex-col h-screen w-screen overflow-hidden bg-[#efeae2] font-sans antialiased">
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
    </div>
  );
}
