'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { SalonSelect } from '../shared/SalonSelect';
import {
  Sparkles,
  Award,
  Crown,
  Gift,
  Plus,
  Search,
  Filter,
  RefreshCw,
  CheckCircle2,
  Clock,
  User,
  Phone,
  Layers,
  ArrowRight,
  TrendingUp,
  X,
  CreditCard,
  DollarSign
} from 'lucide-react';
import { Tenant } from '@/types';
import {
  SalonClient,
  SalonPackageTemplate,
  SalonActiveClientPackage,
  SalonLoyaltySummary
} from '@/types/salon';
import { apiClient } from '@/lib/api';
import { SalonSplitInspector } from '../shared/SalonSplitInspector';

interface SalonLoyaltyViewProps {
  tenant: Tenant | null;
  isDarkMode: boolean;
  onNavigateToPOS?: () => void;
  onNavigateToChats?: () => void;
}

type LoyaltyTab = 'members' | 'templates' | 'active_packages';

export const SalonLoyaltyView: React.FC<SalonLoyaltyViewProps> = ({
  tenant,
  isDarkMode,
  onNavigateToPOS,
  onNavigateToChats
}) => {
  const [activeTab, setActiveTab] = useState<LoyaltyTab>('members');
  const [loading, setLoading] = useState(true);

  // Data states
  const [summary, setSummary] = useState<SalonLoyaltySummary>({
    totalClients: 0,
    totalPointsOutstanding: 0,
    totalWalletBalance: 0,
    tierCounts: { Platinum: 0, Gold: 0, Silver: 0, None: 0 },
    activePackagesCount: 0,
    totalPackagesEnrolled: 0,
    templatesCount: 0
  });
  const [members, setMembers] = useState<SalonClient[]>([]);
  const [templates, setTemplates] = useState<SalonPackageTemplate[]>([]);
  const [activePackages, setActivePackages] = useState<SalonActiveClientPackage[]>([]);

  // Search & Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedTier, setSelectedTier] = useState<string>('all');

  // Modals
  const [isAdjustPointsModalOpen, setIsAdjustPointsModalOpen] = useState(false);
  const [selectedClient, setSelectedClient] = useState<SalonClient | null>(null);
  const [pointsAmount, setPointsAmount] = useState<number>(100);
  const [pointsAction, setPointsAction] = useState<'credit' | 'debit'>('credit');
  const [pointsReason, setPointsReason] = useState('Birthday reward / Loyalty bonus');

  const [isTierModalOpen, setIsTierModalOpen] = useState(false);
  const [newTier, setNewTier] = useState<'Platinum' | 'Gold' | 'Silver' | 'None'>('Gold');

  const [isCreateTemplateModalOpen, setIsCreateTemplateModalOpen] = useState(false);
  const [templateForm, setTemplateForm] = useState({
    name: '',
    category: 'Hair Therapy',
    description: '',
    sessionsCount: 3,
    validityDays: 90,
    price: 3500,
    originalValue: 4500,
    badgeText: 'Popular Pass',
    serviceName: 'Hydra-Gloss Keratin Spa & Smoothing'
  });

  const [isSellPackageModalOpen, setIsSellPackageModalOpen] = useState(false);
  const [sellForm, setSellForm] = useState({
    clientId: '',
    templateId: ''
  });

  const [submitting, setSubmitting] = useState(false);

  const fetchLoyaltyData = useCallback(async () => {
    try {
      setLoading(true);
      const [sumRes, memRes, templRes, activeRes] = await Promise.all([
        apiClient<{ success: boolean; summary: SalonLoyaltySummary }>('/api/salon/loyalty/summary'),
        apiClient<{ success: boolean; members: SalonClient[] }>(
          `/api/salon/loyalty/members?tier=${selectedTier}&search=${encodeURIComponent(searchQuery)}`
        ),
        apiClient<{ success: boolean; templates: SalonPackageTemplate[] }>('/api/salon/packages/templates'),
        apiClient<{ success: boolean; activePackages: SalonActiveClientPackage[] }>('/api/salon/packages/active')
      ]);

      if (sumRes?.summary) setSummary(sumRes.summary);
      if (memRes?.members) setMembers(memRes.members);
      if (templRes?.templates) setTemplates(templRes.templates);
      if (activeRes?.activePackages) setActivePackages(activeRes.activePackages);
    } catch (err) {
      console.warn('Could not load loyalty data:', err);
    } finally {
      setLoading(false);
    }
  }, [selectedTier, searchQuery]);

  useEffect(() => {
    fetchLoyaltyData();
  }, [fetchLoyaltyData]);

  // Handle Points Adjustment
  const handleAdjustPoints = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedClient) return;
    try {
      setSubmitting(true);
      await apiClient('/api/salon/loyalty/adjust-points', {
        method: 'POST',
        body: JSON.stringify({
          clientId: selectedClient._id,
          points: Number(pointsAmount),
          type: pointsAction,
          reason: pointsReason
        })
      });
      setIsAdjustPointsModalOpen(false);
      setSelectedClient(null);
      fetchLoyaltyData();
    } catch (err: any) {
      alert(`Could not adjust points: ${err.message}`);
    } finally {
      setSubmitting(false);
    }
  };

  // Handle Tier Upgrade
  const handleUpdateTier = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedClient) return;
    try {
      setSubmitting(true);
      await apiClient('/api/salon/loyalty/update-tier', {
        method: 'POST',
        body: JSON.stringify({
          clientId: selectedClient._id,
          membershipTier: newTier
        })
      });
      setIsTierModalOpen(false);
      setSelectedClient(null);
      fetchLoyaltyData();
    } catch (err: any) {
      alert(`Could not update tier: ${err.message}`);
    } finally {
      setSubmitting(false);
    }
  };

  // Handle Create Package Template
  const handleCreateTemplate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!templateForm.name.trim() || !templateForm.price) return;
    try {
      setSubmitting(true);
      await apiClient('/api/salon/packages/templates', {
        method: 'POST',
        body: JSON.stringify({
          ...templateForm,
          savingsAmount: Math.max(0, templateForm.originalValue - templateForm.price),
          servicesIncluded: [{ serviceName: templateForm.serviceName, quantity: templateForm.sessionsCount }]
        })
      });
      setIsCreateTemplateModalOpen(false);
      setTemplateForm({
        name: '',
        category: 'Hair Therapy',
        description: '',
        sessionsCount: 3,
        validityDays: 90,
        price: 3500,
        originalValue: 4500,
        badgeText: 'Popular Pass',
        serviceName: 'Hydra-Gloss Keratin Spa & Smoothing'
      });
      fetchLoyaltyData();
    } catch (err: any) {
      alert(`Failed to create template: ${err.message}`);
    } finally {
      setSubmitting(false);
    }
  };

  // Handle Redeem Session
  const handleRedeemSession = async (clientId: string, packageId: string, clientName: string) => {
    if (!confirm(`Redeem 1 package session for ${clientName}?`)) return;
    try {
      await apiClient('/api/salon/packages/redeem', {
        method: 'POST',
        body: JSON.stringify({ clientId, packageId })
      });
      fetchLoyaltyData();
    } catch (err: any) {
      alert(`Could not redeem session: ${err.message}`);
    }
  };

  // Handle Delete Template
  const handleDeleteTemplate = async (templateId: string) => {
    if (!confirm('Are you sure you want to delete this package template?')) return;
    try {
      await apiClient(`/api/salon/packages/templates/${templateId}`, { method: 'DELETE' });
      fetchLoyaltyData();
    } catch (err: any) {
      alert(`Could not delete template: ${err.message}`);
    }
  };

  // Handle Sell Package
  const handleSellPackage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sellForm.clientId || !sellForm.templateId) return;
    try {
      setSubmitting(true);
      await apiClient('/api/salon/packages/sell', {
        method: 'POST',
        body: JSON.stringify(sellForm)
      });
      setIsSellPackageModalOpen(false);
      setSellForm({ clientId: '', templateId: '' });
      fetchLoyaltyData();
    } catch (err: any) {
      alert(`Could not assign package: ${err.message}`);
    } finally {
      setSubmitting(false);
    }
  };

  const closeAllLoyaltyInspectors = () => {
    setIsAdjustPointsModalOpen(false);
    setIsTierModalOpen(false);
    setIsCreateTemplateModalOpen(false);
    setIsSellPackageModalOpen(false);
  };

  const handleToggleAdjustPoints = (client: SalonClient) => {
    if (isAdjustPointsModalOpen && selectedClient?._id === client._id) {
      closeAllLoyaltyInspectors();
      return;
    }
    closeAllLoyaltyInspectors();
    setSelectedClient(client);
    setPointsAmount(100);
    setPointsAction('credit');
    setIsAdjustPointsModalOpen(true);
  };

  const handleToggleTier = (client: SalonClient) => {
    if (isTierModalOpen && selectedClient?._id === client._id) {
      closeAllLoyaltyInspectors();
      return;
    }
    closeAllLoyaltyInspectors();
    setSelectedClient(client);
    setNewTier(client.membershipTier || 'Gold');
    setIsTierModalOpen(true);
  };

  const handleToggleSellPackage = () => {
    const next = !isSellPackageModalOpen;
    closeAllLoyaltyInspectors();
    setIsSellPackageModalOpen(next);
  };

  const handleToggleCreateTemplate = () => {
    const next = !isCreateTemplateModalOpen;
    closeAllLoyaltyInspectors();
    setIsCreateTemplateModalOpen(next);
  };

  const loyaltyPanelKey = isAdjustPointsModalOpen && selectedClient
    ? `loyalty-points-${selectedClient._id}`
    : isTierModalOpen && selectedClient
    ? `loyalty-tier-${selectedClient._id}`
    : isCreateTemplateModalOpen
    ? 'loyalty-create-template'
    : isSellPackageModalOpen
    ? 'loyalty-sell-package'
    : null;

  const isLoyaltyInspectorOpen = Boolean(loyaltyPanelKey);

  return (
    <div className="flex items-start min-w-0 animate-in fade-in duration-200">
      <div className="flex-1 min-w-0 space-y-4 sm:space-y-5">
      {/* ── Top Header & Action Controls ── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <span>Loyalty, Tiers & Prepaid Packages</span>
            <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-300 border border-teal-200/80 dark:border-teal-800/80">
              Retention Hub
            </span>
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Client rewards program, Silver/Gold/Platinum memberships, and prepaid session package bundles.
          </p>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto">
          <button
            type="button"
            onClick={fetchLoyaltyData}
            title="Refresh loyalty metrics"
            className="p-2 rounded-xl bg-white dark:bg-[#0f172a] border border-slate-200/80 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition cursor-pointer shadow-2xs"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin text-teal-600' : ''}`} />
          </button>

          <button
            type="button"
            onClick={handleToggleSellPackage}
            className={`px-3 py-1.5 rounded-xl border font-bold text-xs flex items-center gap-1.5 shadow-2xs transition cursor-pointer ${
              isSellPackageModalOpen
                ? 'border-amber-400 dark:border-amber-600 bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-200'
                : 'border-slate-200/80 dark:border-slate-700 bg-white dark:bg-[#0f172a] hover:bg-slate-50 text-slate-700 dark:text-slate-200'
            }`}
          >
            <Gift className="w-3.5 h-3.5 text-amber-500" />
            <span>Sell Package</span>
          </button>

          <button
            type="button"
            onClick={handleToggleCreateTemplate}
            className="px-3 py-1.5 rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-700 text-white font-bold text-xs flex items-center gap-1.5 shadow-2xs transition cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>New Package Pass</span>
          </button>
        </div>
      </div>

      {/* ── Metric Bento Grid (4 Cards) ── */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        {/* Total Points Outstanding */}
        <div className="p-3.5 sm:p-4 rounded-2xl bg-white dark:bg-[#0f172a] border border-slate-200/80 dark:border-slate-800 shadow-2xs flex flex-col justify-between">
          <div className="flex items-center justify-between text-slate-500 text-[11px] font-bold uppercase tracking-wider">
            <span>Points Outstanding</span>
            <Sparkles className="w-4 h-4 text-amber-500" />
          </div>
          <div className="text-2xl font-black font-mono text-slate-900 dark:text-white mt-1">
            {summary.totalPointsOutstanding.toLocaleString()} pts
          </div>
          <div className="text-[11px] text-teal-600 dark:text-teal-400 font-semibold mt-0.5">
            Active rewards balance
          </div>
        </div>

        {/* Prepaid Wallet Balance */}
        <div className="p-3.5 sm:p-4 rounded-2xl bg-white dark:bg-[#0f172a] border border-slate-200/80 dark:border-slate-800 shadow-2xs flex flex-col justify-between">
          <div className="flex items-center justify-between text-slate-500 text-[11px] font-bold uppercase tracking-wider">
            <span>Client Wallet Balances</span>
            <DollarSign className="w-4 h-4 text-emerald-500" />
          </div>
          <div className="text-2xl font-black font-mono text-emerald-600 dark:text-emerald-400 mt-1">
            ₹{summary.totalWalletBalance.toLocaleString()}
          </div>
          <div className="text-[11px] text-slate-500 font-medium mt-0.5">
            Pre-deposited store credit
          </div>
        </div>

        {/* Membership Tiers Distribution */}
        <div className="p-3.5 sm:p-4 rounded-2xl bg-white dark:bg-[#0f172a] border border-slate-200/80 dark:border-slate-800 shadow-2xs flex flex-col justify-between">
          <div className="flex items-center justify-between text-slate-500 text-[11px] font-bold uppercase tracking-wider">
            <span>Active Memberships</span>
            <Crown className="w-4 h-4 text-purple-500" />
          </div>
          <div className="flex items-baseline gap-2 mt-1">
            <span className="text-2xl font-black font-mono text-slate-900 dark:text-white">
              {summary.tierCounts.Platinum + summary.tierCounts.Gold + summary.tierCounts.Silver}
            </span>
            <span className="text-xs text-purple-600 dark:text-purple-400 font-bold">
              ({summary.tierCounts.Platinum} Platinum)
            </span>
          </div>
          <div className="text-[11px] text-slate-500 font-medium mt-0.5">
            {summary.tierCounts.Gold} Gold • {summary.tierCounts.Silver} Silver
          </div>
        </div>

        {/* Active Client Packages */}
        <div className="p-3.5 sm:p-4 rounded-2xl bg-white dark:bg-[#0f172a] border border-slate-200/80 dark:border-slate-800 shadow-2xs flex flex-col justify-between">
          <div className="flex items-center justify-between text-slate-500 text-[11px] font-bold uppercase tracking-wider">
            <span>Active Packages</span>
            <Layers className="w-4 h-4 text-teal-600 dark:text-teal-400" />
          </div>
          <div className="text-2xl font-black font-mono text-teal-600 dark:text-teal-400 mt-1">
            {summary.activePackagesCount}
          </div>
          <div className="text-[11px] text-slate-500 font-medium mt-0.5">
            Across {summary.templatesCount} package templates
          </div>
        </div>
      </div>

      {/* ── Segmented Navigation Subtabs ── */}
      <div className="flex items-center gap-2 border-b border-slate-200 dark:border-slate-800 pb-2">
        <button
          type="button"
          onClick={() => setActiveTab('members')}
          className={`px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer flex items-center gap-1.5 ${
            activeTab === 'members'
              ? 'bg-teal-600 text-white shadow-2xs'
              : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
        >
          <Award className="w-3.5 h-3.5" />
          <span>Loyalty Members & Tiers ({members.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('templates')}
          className={`px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer flex items-center gap-1.5 ${
            activeTab === 'templates'
              ? 'bg-teal-600 text-white shadow-2xs'
              : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
        >
          <Gift className="w-3.5 h-3.5" />
          <span>Package Templates ({templates.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('active_packages')}
          className={`px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer flex items-center gap-1.5 ${
            activeTab === 'active_packages'
              ? 'bg-teal-600 text-white shadow-2xs'
              : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
        >
          <Layers className="w-3.5 h-3.5" />
          <span>Client Package Passes ({activePackages.length})</span>
        </button>
      </div>

      {/* ── TAB 1: MEMBERS & LOYALTY TIERS ── */}
      {activeTab === 'members' && (
        <div className="space-y-3">
          {/* Filter Bar */}
          <div className="p-3 rounded-2xl bg-white dark:bg-[#0f172a] border border-slate-200/80 dark:border-slate-800 shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="relative flex-1">
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                placeholder="Search member by name, phone, or loyalty tag..."
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                className="w-full pl-9 pr-3 py-1.5 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-teal-500"
              />
            </div>

            <div className="flex items-center gap-1 overflow-x-auto pb-1 sm:pb-0 scrollbar-none">
              {(['all', 'Platinum', 'Gold', 'Silver', 'None'] as const).map(tier => (
                <button
                  key={tier}
                  type="button"
                  onClick={() => setSelectedTier(tier)}
                  className={`px-2.5 py-1 rounded-xl text-xs font-semibold whitespace-nowrap transition cursor-pointer ${
                    selectedTier === tier
                      ? 'bg-teal-600 text-white shadow-2xs'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-200/80'
                  }`}
                >
                  {tier === 'all' ? 'All Tiers' : tier}
                </button>
              ))}
            </div>
          </div>

          {/* Members Table */}
          <div className="bg-white dark:bg-[#0f172a] rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-2xs overflow-hidden">
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-100 dark:border-slate-800/80 bg-slate-50/50 dark:bg-slate-900/50 text-slate-400 font-bold uppercase tracking-wider text-[10px]">
                    <th className="py-3 px-4">Client Member</th>
                    <th className="py-3 px-4">Membership Tier</th>
                    <th className="py-3 px-4">Loyalty Points</th>
                    <th className="py-3 px-4">Prepaid Wallet</th>
                    <th className="py-3 px-4">Visits / Spent</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                  {members.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-12 text-center text-slate-400">
                        <Award className="w-8 h-8 mx-auto mb-2 opacity-30" />
                        <p className="font-semibold text-xs">No client members match your filter.</p>
                      </td>
                    </tr>
                  ) : (
                    members.map(client => (
                      <tr key={client._id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/50 transition">
                        <td className="py-3 px-4">
                          <div className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                            <span>{client.name}</span>
                            {client.segment === 'VIP' && (
                              <span className="text-[9.5px] px-1.5 py-0.2 rounded-md bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300 font-bold">
                                VIP
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-slate-400 font-mono flex items-center gap-1 mt-0.5">
                            <Phone className="w-3 h-3 text-slate-400" />
                            <span>{client.phone}</span>
                          </div>
                        </td>

                        <td className="py-3 px-4">
                          <span
                            className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10.5px] font-bold ${
                              client.membershipTier === 'Platinum'
                                ? 'bg-purple-50 dark:bg-purple-950/60 text-purple-700 dark:text-purple-300 border border-purple-200/80'
                                : client.membershipTier === 'Gold'
                                ? 'bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border border-amber-200/80'
                                : client.membershipTier === 'Silver'
                                ? 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200/80'
                                : 'bg-slate-50 dark:bg-slate-900 text-slate-400'
                            }`}
                          >
                            <Crown className="w-3 h-3" />
                            <span>{client.membershipTier}</span>
                          </span>
                        </td>

                        <td className="py-3 px-4 font-mono font-bold text-slate-900 dark:text-white">
                          <span className="text-amber-600 dark:text-amber-400 font-extrabold">{client.loyaltyPoints || 0}</span>
                          <span className="text-[10px] text-slate-400 font-normal ml-1">pts</span>
                        </td>

                        <td className="py-3 px-4 font-mono text-emerald-600 dark:text-emerald-400 font-bold">
                          ₹{(client.walletBalance || 0).toLocaleString()}
                        </td>

                        <td className="py-3 px-4 text-slate-600 dark:text-slate-300">
                          <div><span className="font-bold text-slate-900 dark:text-white">{client.totalVisits || 0}</span> visits</div>
                          <div className="text-[11px] text-slate-400 font-mono">₹{(client.totalSpent || 0).toLocaleString()} spent</div>
                        </td>

                        <td className="py-3 px-4 text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleToggleAdjustPoints(client)}
                              className="px-2 py-1 rounded-lg bg-teal-50 hover:bg-teal-100 dark:bg-teal-950/60 dark:hover:bg-teal-900 border border-teal-200/80 text-teal-700 dark:text-teal-300 font-semibold text-[11px] transition cursor-pointer"
                            >
                              Adjust Points
                            </button>

                            <button
                              type="button"
                              onClick={() => handleToggleTier(client)}
                              className="px-2 py-1 rounded-lg bg-purple-50 hover:bg-purple-100 dark:bg-purple-950/60 dark:hover:bg-purple-900 border border-purple-200/80 text-purple-700 dark:text-purple-300 font-semibold text-[11px] transition cursor-pointer"
                            >
                              Tier
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            {/* Mobile Cards for Members */}
            <div className="md:hidden divide-y divide-slate-100 dark:divide-slate-800/80">
              {members.map(client => (
                <div key={client._id} className="p-3.5 space-y-2">
                  <div className="flex items-center justify-between">
                    <div>
                      <div className="font-bold text-sm text-slate-900 dark:text-white">{client.name}</div>
                      <div className="text-xs text-slate-400 font-mono">{client.phone}</div>
                    </div>
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-purple-50 text-purple-700 dark:bg-purple-950/60 dark:text-purple-300 border border-purple-200/80">
                      {client.membershipTier}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-2 bg-slate-50 dark:bg-slate-900/60 p-2 rounded-xl text-xs font-mono">
                    <div>
                      <span className="text-[10px] text-slate-400 block font-sans">Loyalty Points</span>
                      <span className="font-bold text-amber-600">{client.loyaltyPoints || 0} pts</span>
                    </div>
                    <div>
                      <span className="text-[10px] text-slate-400 block font-sans">Prepaid Wallet</span>
                      <span className="font-bold text-emerald-600">₹{(client.walletBalance || 0).toLocaleString()}</span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => handleToggleAdjustPoints(client)}
                      className="flex-1 py-1 rounded-lg bg-teal-50 dark:bg-teal-950/60 border border-teal-200 text-teal-700 dark:text-teal-300 text-xs font-bold cursor-pointer"
                    >
                      Adjust Points
                    </button>
                    <button
                      type="button"
                      onClick={() => handleToggleTier(client)}
                      className="flex-1 py-1 rounded-lg bg-purple-50 dark:bg-purple-950/60 border border-purple-200 text-purple-700 dark:text-purple-300 text-xs font-bold cursor-pointer"
                    >
                      Change Tier
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ── TAB 2: PACKAGE TEMPLATES ── */}
      {activeTab === 'templates' && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          {templates.map(tmpl => (
            <div
              key={tmpl._id}
              className="p-4 rounded-3xl bg-white dark:bg-[#0f172a] border border-slate-200/80 dark:border-slate-800 shadow-2xs flex flex-col justify-between space-y-3 relative group"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-300 border border-teal-200/80">
                    {tmpl.badgeText || tmpl.category}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleDeleteTemplate(tmpl._id)}
                    className="opacity-0 group-hover:opacity-100 p-1 text-slate-400 hover:text-rose-500 transition cursor-pointer"
                    title="Delete package template"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>

                <h3 className="font-extrabold text-sm text-slate-900 dark:text-white mt-2 leading-tight">
                  {tmpl.name}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 line-clamp-2">
                  {tmpl.description}
                </p>
              </div>

              {/* Sessions & Pricing Details */}
              <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-100 dark:border-slate-800 space-y-1.5 text-xs">
                <div className="flex justify-between items-center">
                  <span className="text-slate-500">Sessions:</span>
                  <span className="font-bold text-slate-900 dark:text-white">{tmpl.sessionsCount} Treatments</span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-slate-500">Validity:</span>
                  <span className="font-semibold text-slate-700 dark:text-slate-300">{tmpl.validityDays} Days</span>
                </div>
                <div className="flex justify-between items-baseline pt-1 border-t border-slate-200/60 dark:border-slate-800">
                  <span className="text-xs font-bold text-slate-500">Package Fee:</span>
                  <div className="text-right">
                    <span className="text-base font-black font-mono text-teal-600 dark:text-teal-400">
                      ₹{tmpl.price.toLocaleString()}
                    </span>
                    {tmpl.originalValue > tmpl.price && (
                      <span className="text-[10px] text-slate-400 line-through ml-1.5 font-mono">
                        ₹{tmpl.originalValue.toLocaleString()}
                      </span>
                    )}
                  </div>
                </div>
                {tmpl.savingsAmount > 0 && (
                  <div className="text-[10.5px] font-bold text-emerald-600 dark:text-emerald-400 text-center bg-emerald-50 dark:bg-emerald-950/50 py-0.5 rounded-lg">
                    Client saves ₹{tmpl.savingsAmount.toLocaleString()}
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={() => {
                  setSellForm({ clientId: '', templateId: tmpl._id });
                  setIsSellPackageModalOpen(true);
                }}
                className="w-full py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-bold text-xs shadow-2xs flex items-center justify-center gap-1.5 transition cursor-pointer"
              >
                <Gift className="w-3.5 h-3.5" />
                <span>Sell This Package</span>
              </button>
            </div>
          ))}
        </div>
      )}

      {/* ── TAB 3: ACTIVE CLIENT PACKAGES & PASSES ── */}
      {activeTab === 'active_packages' && (
        <div className="bg-white dark:bg-[#0f172a] rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-2xs overflow-hidden">
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-100 dark:border-slate-800/80 bg-slate-50/50 dark:bg-slate-900/50 text-slate-400 font-bold uppercase tracking-wider text-[10px]">
                  <th className="py-3 px-4">Client</th>
                  <th className="py-3 px-4">Enrolled Package</th>
                  <th className="py-3 px-4">Sessions Remaining</th>
                  <th className="py-3 px-4">Expiry Date</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {activePackages.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-12 text-center text-slate-400">
                      <Layers className="w-8 h-8 mx-auto mb-2 opacity-30" />
                      <p className="font-semibold text-xs">No active package enrollments recorded.</p>
                      <p className="text-[11px] mt-0.5">Click "Sell Package" to assign a prepaid pass to a client.</p>
                    </td>
                  </tr>
                ) : (
                  activePackages.map((pkg, idx) => (
                    <tr key={idx} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/50 transition">
                      <td className="py-3 px-4">
                        <div className="font-bold text-slate-900 dark:text-white">{pkg.clientName}</div>
                        <div className="text-[11px] text-slate-400 font-mono">{pkg.clientPhone}</div>
                      </td>

                      <td className="py-3 px-4">
                        <div className="font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                          <Gift className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                          <span>{pkg.packageName}</span>
                        </div>
                      </td>

                      <td className="py-3 px-4 font-mono">
                        <div className="flex items-center gap-1.5">
                          <span className="font-extrabold text-sm text-teal-600 dark:text-teal-400">
                            {pkg.remainingSessions}
                          </span>
                          <span className="text-slate-400">/ {pkg.totalSessions} remaining</span>
                        </div>
                      </td>

                      <td className="py-3 px-4 font-mono text-slate-600 dark:text-slate-300">
                        {pkg.expiryDate ? new Date(pkg.expiryDate).toLocaleDateString() : 'No expiry'}
                      </td>

                      <td className="py-3 px-4">
                        <span
                          className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                            pkg.remainingSessions > 0
                              ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200/80'
                              : 'bg-slate-100 dark:bg-slate-800 text-slate-400'
                          }`}
                        >
                          {pkg.remainingSessions > 0 ? 'Active Pass' : 'Exhausted'}
                        </span>
                      </td>

                      <td className="py-3 px-4 text-right">
                        {pkg.remainingSessions > 0 ? (
                          <button
                            type="button"
                            onClick={() => handleRedeemSession(pkg.clientId, pkg.packageId, pkg.clientName)}
                            className="px-2.5 py-1 rounded-lg bg-teal-600 hover:bg-teal-700 text-white font-bold text-[11px] transition shadow-2xs cursor-pointer"
                          >
                            Redeem Session
                          </button>
                        ) : (
                          <span className="text-slate-400 text-xs italic">Completed</span>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {/* Mobile View for Active Packages */}
          <div className="md:hidden divide-y divide-slate-100 dark:divide-slate-800/80">
            {activePackages.map((pkg, idx) => (
              <div key={idx} className="p-3.5 space-y-2">
                <div className="flex items-center justify-between">
                  <div className="font-bold text-sm text-slate-900 dark:text-white">{pkg.clientName}</div>
                  <span className="font-bold font-mono text-teal-600 text-xs">
                    {pkg.remainingSessions} / {pkg.totalSessions} left
                  </span>
                </div>
                <div className="text-xs text-slate-600 dark:text-slate-300">{pkg.packageName}</div>
                <div className="flex items-center justify-between pt-1">
                  <span className="text-[11px] text-slate-400">
                    Expires: {pkg.expiryDate ? new Date(pkg.expiryDate).toLocaleDateString() : 'N/A'}
                  </span>
                  {pkg.remainingSessions > 0 && (
                    <button
                      type="button"
                      onClick={() => handleRedeemSession(pkg.clientId, pkg.packageId, pkg.clientName)}
                      className="px-3 py-1 rounded-lg bg-teal-600 text-white font-bold text-xs"
                    >
                      Redeem 1 Session
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
      </div>

      <SalonSplitInspector
        isOpen={isLoyaltyInspectorOpen}
        panelKey={loyaltyPanelKey}
        onClose={closeAllLoyaltyInspectors}
        ariaLabel="Loyalty Inspector"
      >
      {/* ── Modal: Adjust Points ── */}
      {isAdjustPointsModalOpen && selectedClient && (
        <div className="flex flex-col flex-1 min-h-0 overflow-hidden">
          <div className="px-4 py-3.5 border-b border-slate-200/70 dark:border-white/10 flex items-center justify-between shrink-0">
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-amber-500" />
              <h3 className="font-bold text-sm text-slate-900 dark:text-white">Adjust Loyalty Points</h3>
            </div>
            <button
              type="button"
              onClick={closeAllLoyaltyInspectors}
              className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <form onSubmit={handleAdjustPoints} className="p-4 space-y-3.5 text-xs overflow-y-auto overscroll-contain scrollbar-none flex-1">
              <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-900 border border-slate-100 dark:border-slate-800">
                <div className="font-bold text-slate-900 dark:text-white">{selectedClient.name}</div>
                <div className="text-slate-400 font-mono text-[11px]">{selectedClient.phone}</div>
                <div className="mt-1 text-amber-600 dark:text-amber-400 font-bold">
                  Current Balance: {selectedClient.loyaltyPoints || 0} pts
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setPointsAction('credit')}
                  className={`flex-1 py-1.5 rounded-xl font-bold transition ${
                    pointsAction === 'credit'
                      ? 'bg-emerald-600 text-white shadow-2xs'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
                  }`}
                >
                  + Credit (Add)
                </button>
                <button
                  type="button"
                  onClick={() => setPointsAction('debit')}
                  className={`flex-1 py-1.5 rounded-xl font-bold transition ${
                    pointsAction === 'debit'
                      ? 'bg-rose-600 text-white shadow-2xs'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
                  }`}
                >
                  - Debit (Redeem)
                </button>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Points Amount
                </label>
                <input
                  type="number"
                  min="1"
                  required
                  value={pointsAmount}
                  onChange={e => setPointsAmount(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 font-mono font-bold text-slate-900 dark:text-white"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Audit Reason / Note
                </label>
                <input
                  type="text"
                  required
                  value={pointsReason}
                  onChange={e => setPointsReason(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={closeAllLoyaltyInspectors}
                  className="px-3.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400 font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-1.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-bold cursor-pointer"
                >
                  {submitting ? 'Updating...' : 'Update Balance'}
                </button>
              </div>
            </form>
        </div>
      )}

      {/* ── Modal: Upgrade / Change Membership Tier ── */}
      {isTierModalOpen && selectedClient && (
        <div className="flex flex-col flex-1 min-h-0 overflow-hidden">
          <div className="px-4 py-3.5 border-b border-slate-200/70 dark:border-white/10 flex items-center justify-between shrink-0">
            <div className="flex items-center gap-2">
              <Crown className="w-4 h-4 text-purple-500" />
              <h3 className="font-bold text-sm text-slate-900 dark:text-white">Assign Membership Tier</h3>
            </div>
            <button
              type="button"
              onClick={closeAllLoyaltyInspectors}
              className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <form onSubmit={handleUpdateTier} className="p-4 space-y-3.5 text-xs overflow-y-auto overscroll-contain scrollbar-none flex-1">
              <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-900 border border-slate-100 dark:border-slate-800">
                <div className="font-bold text-slate-900 dark:text-white">{selectedClient.name}</div>
                <div className="text-slate-400 font-mono text-[11px]">{selectedClient.phone}</div>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Select Membership Tier
                </label>
                <SalonSelect
                  value={newTier}
                  onChange={e => setNewTier(e.target.value as any)}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white font-bold cursor-pointer"
                >
                  <option value="Platinum">👑 Platinum Tier (Highest privilege, 25% discount, complimentary valet)</option>
                  <option value="Gold">🌟 Gold Tier (Priority bookings, 15% discount, free blowout)</option>
                  <option value="Silver">✨ Silver Tier (10% discount on retail products)</option>
                  <option value="None">Standard / Non-member</option>
                </SalonSelect>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={closeAllLoyaltyInspectors}
                  className="px-3.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400 font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-1.5 rounded-xl bg-purple-600 hover:bg-purple-700 text-white font-bold cursor-pointer"
                >
                  {submitting ? 'Saving...' : 'Save Tier'}
                </button>
              </div>
            </form>
        </div>
      )}

      {/* ── Modal: Create Package Template ── */}
      {isCreateTemplateModalOpen && (
        <div className="flex flex-col flex-1 min-h-0 overflow-hidden">
          <div className="px-4 py-3.5 border-b border-slate-200/70 dark:border-white/10 flex items-center justify-between shrink-0">
            <div className="flex items-center gap-2">
              <Gift className="w-4 h-4 text-teal-600 dark:text-teal-400" />
              <h3 className="font-bold text-sm text-slate-900 dark:text-white">Create Reusable Package Pass</h3>
            </div>
            <button
              type="button"
              onClick={closeAllLoyaltyInspectors}
              className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <form onSubmit={handleCreateTemplate} className="p-4 space-y-3 text-xs overflow-y-auto overscroll-contain scrollbar-none flex-1">
              <div>
                <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Package Name *
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Bridal Glow VIP Pass (5 Sessions)"
                  value={templateForm.name}
                  onChange={e => setTemplateForm({ ...templateForm, name: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-teal-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Category
                  </label>
                  <SalonSelect
                    value={templateForm.category}
                    onChange={e => setTemplateForm({ ...templateForm, category: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white cursor-pointer"
                  >
                    <option value="Hair Therapy">Hair Therapy</option>
                    <option value="Bridal & Wellness">Bridal & Wellness</option>
                    <option value="Men's Grooming">Men's Grooming</option>
                    <option value="Spa & Aesthetics">Spa & Aesthetics</option>
                  </SalonSelect>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Badge Callout
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. Popular Pass"
                    value={templateForm.badgeText}
                    onChange={e => setTemplateForm({ ...templateForm, badgeText: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Total Sessions Included
                  </label>
                  <input
                    type="number"
                    min="1"
                    value={templateForm.sessionsCount}
                    onChange={e => setTemplateForm({ ...templateForm, sessionsCount: Number(e.target.value) })}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 font-mono text-slate-900 dark:text-white"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Validity (Days)
                  </label>
                  <input
                    type="number"
                    min="15"
                    value={templateForm.validityDays}
                    onChange={e => setTemplateForm({ ...templateForm, validityDays: Number(e.target.value) })}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 font-mono text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Offer Price (₹) *
                  </label>
                  <input
                    type="number"
                    required
                    value={templateForm.price}
                    onChange={e => setTemplateForm({ ...templateForm, price: Number(e.target.value) })}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 font-mono font-bold text-teal-600 dark:text-teal-400"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Individual Retail Value (₹)
                  </label>
                  <input
                    type="number"
                    value={templateForm.originalValue}
                    onChange={e => setTemplateForm({ ...templateForm, originalValue: Number(e.target.value) })}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 font-mono text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Primary Service
                </label>
                <input
                  type="text"
                  value={templateForm.serviceName}
                  onChange={e => setTemplateForm({ ...templateForm, serviceName: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Package Description
                </label>
                <textarea
                  rows={2}
                  value={templateForm.description}
                  onChange={e => setTemplateForm({ ...templateForm, description: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={closeAllLoyaltyInspectors}
                  className="px-3.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400 font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-1.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-bold cursor-pointer"
                >
                  {submitting ? 'Creating...' : 'Create Package'}
                </button>
              </div>
            </form>
        </div>
      )}

      {/* ── Modal: Sell Package to Client ── */}
      {isSellPackageModalOpen && (
        <div className="flex flex-col flex-1 min-h-0 overflow-hidden">
          <div className="px-4 py-3.5 border-b border-slate-200/70 dark:border-white/10 flex items-center justify-between shrink-0">
            <div className="flex items-center gap-2">
              <Gift className="w-4 h-4 text-amber-500" />
              <h3 className="font-bold text-sm text-slate-900 dark:text-white">Enroll Client in Package Pass</h3>
            </div>
            <button
              type="button"
              onClick={closeAllLoyaltyInspectors}
              className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <form onSubmit={handleSellPackage} className="p-4 space-y-3.5 text-xs overflow-y-auto overscroll-contain scrollbar-none flex-1">
              <div>
                <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Select Client *
                </label>
                <SalonSelect
                  required
                  value={sellForm.clientId}
                  onChange={e => setSellForm({ ...sellForm, clientId: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white cursor-pointer font-bold"
                >
                  <option value="">-- Choose Client --</option>
                  {members.map(m => (
                    <option key={m._id} value={m._id}>
                      {m.name} ({m.phone}) - {m.membershipTier} Tier
                    </option>
                  ))}
                </SalonSelect>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Select Package Template *
                </label>
                <SalonSelect
                  required
                  value={sellForm.templateId}
                  onChange={e => setSellForm({ ...sellForm, templateId: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white cursor-pointer font-bold"
                >
                  <option value="">-- Choose Package Definition --</option>
                  {templates.map(t => (
                    <option key={t._id} value={t._id}>
                      {t.name} (₹{t.price.toLocaleString()} • {t.sessionsCount} Sessions • {t.validityDays}d)
                    </option>
                  ))}
                </SalonSelect>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={closeAllLoyaltyInspectors}
                  className="px-3.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400 font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-1.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-bold cursor-pointer"
                >
                  {submitting ? 'Enrolling...' : 'Confirm Enrollment'}
                </button>
              </div>
            </form>
        </div>
      )}
      </SalonSplitInspector>
    </div>
  );
};

