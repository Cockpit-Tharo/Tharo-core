'use client';

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { MotionConfig } from 'framer-motion';
import { SalonSelect } from '../shared/SalonSelect';
import { SalonSegmentedControl } from '../shared/SalonSegmentedControl';
import {
  SalonAdaptiveFilterDrawer,
  SalonFilterDisclosureSection,
  SalonFiltersToggleButton,
  SalonListPagination,
  SalonToolbarBar,
  SalonToolbarIconButton,
  SalonToolbarPrimaryButton,
  SalonToolbarSearch,
  SalonViewMode,
  SalonViewModeToggle,
  paginateSalonItems,
  useSalonDynamicPageSize,
  useSalonFilterController,
} from '../shared/SalonToolbarPrimitives';
import {
  Sparkles,
  Award,
  Crown,
  Gift,
  Plus,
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
  DollarSign,
  PanelLeftClose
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

const LOYALTY_LEFT_RAIL_STORAGE_KEY = 'salon_loyalty_left_rail_open';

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
  const [selectedPassStatus, setSelectedPassStatus] = useState<'all' | 'active' | 'exhausted'>('all');
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [templatesPage, setTemplatesPage] = useState<number>(1);
  const [passesPage, setPassesPage] = useState<number>(1);
  const [membersViewMode, setMembersViewMode] = useState<SalonViewMode>('table');
  const [templatesViewMode, setTemplatesViewMode] = useState<SalonViewMode>('grid');
  const [passesViewMode, setPassesViewMode] = useState<SalonViewMode>('table');
  const [openFilterSections, setOpenFilterSections] = useState({
    tier: true,
    passStatus: true,
    operations: true,
  });

  useEffect(() => {
    setCurrentPage(1);
    setTemplatesPage(1);
    setPassesPage(1);
  }, [searchQuery, selectedTier, selectedPassStatus]);

  const filteredTemplates = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return templates;
    return templates.filter(
      tmpl =>
        tmpl.name.toLowerCase().includes(q) ||
        (tmpl.description || '').toLowerCase().includes(q) ||
        (tmpl.category || '').toLowerCase().includes(q) ||
        (tmpl.badgeText || '').toLowerCase().includes(q) ||
        (tmpl.servicesIncluded || []).some(srv => srv.serviceName.toLowerCase().includes(q))
    );
  }, [templates, searchQuery]);

  const filteredActivePackages = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return activePackages.filter(pkg => {
      if (selectedPassStatus === 'active' && pkg.remainingSessions <= 0) return false;
      if (selectedPassStatus === 'exhausted' && pkg.remainingSessions > 0) return false;
      if (!q) return true;
      return (
        pkg.clientName.toLowerCase().includes(q) ||
        pkg.clientPhone.toLowerCase().includes(q) ||
        pkg.packageName.toLowerCase().includes(q)
      );
    });
  }, [activePackages, searchQuery, selectedPassStatus]);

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
  const activeLoyaltyFilterCount =
    activeTab === 'members'
      ? (selectedTier !== 'all' ? 1 : 0)
      : activeTab === 'active_packages'
      ? (selectedPassStatus !== 'all' ? 1 : 0)
      : 0;
  const filterController = useSalonFilterController(
    LOYALTY_LEFT_RAIL_STORAGE_KEY,
    false,
    isLoyaltyInspectorOpen
  );
  const dynamicPageSize = useSalonDynamicPageSize({
    viewMode:
      activeTab === 'members'
        ? membersViewMode
        : activeTab === 'templates'
        ? templatesViewMode
        : passesViewMode,
    isFilterRailDocked: filterController.isInlineDocked,
    isRightInspectorOpen: isLoyaltyInspectorOpen,
    hasKpiRow: true,
    tableRowHeight: 58,
    gridCardHeight: 205,
    maxGridCols: 3,
  });

  const { pagedItems: paginatedMembers } = useMemo(
    () => paginateSalonItems(members, currentPage, dynamicPageSize),
    [members, currentPage, dynamicPageSize]
  );

  const { pagedItems: paginatedTemplates } = useMemo(
    () => paginateSalonItems(filteredTemplates, templatesPage, dynamicPageSize),
    [filteredTemplates, templatesPage, dynamicPageSize]
  );

  const { pagedItems: paginatedActivePackages } = useMemo(
    () => paginateSalonItems(filteredActivePackages, passesPage, dynamicPageSize),
    [filteredActivePackages, passesPage, dynamicPageSize]
  );

  const handleCloseLoyaltyDrawer = () => {
    if (filterController.mode === 'docked') {
      filterController.toggleFilters();
    } else {
      filterController.closeOverlay();
    }
  };

  const handleResetLoyaltyFilters = () => {
    setSelectedTier('all');
    setSelectedPassStatus('all');
    setSearchQuery('');
  };

  return (
    <div className="flex items-start lg:items-stretch lg:flex-1 lg:h-full lg:min-h-0 lg:overflow-hidden min-w-0 animate-in fade-in duration-200">
      <div className="flex-1 min-w-0 space-y-4 sm:space-y-5 lg:space-y-0 lg:flex lg:flex-col lg:min-h-0 lg:overflow-hidden lg:gap-4 @container">
      {/* ── Metric Bento Grid (4 Cards) ── */}
      <div className="grid gap-3 sm:gap-4 grid-cols-2 @[640px]:grid-cols-4 shrink-0">
        {/* Total Points Outstanding */}
        <div className="p-3.5 sm:p-4 rounded-2xl bg-white dark:bg-[#0f172a] border border-slate-200/80 dark:border-slate-800 shadow-2xs flex flex-col justify-between">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 text-xs font-medium">
            <span>Points Outstanding</span>
            <Sparkles className="w-4 h-4 text-amber-500" />
          </div>
          <div className="text-2xl font-bold text-slate-900 dark:text-white tabular-nums mt-1">
            {summary.totalPointsOutstanding.toLocaleString()} pts
          </div>
          <div className="text-[11px] text-teal-600 dark:text-teal-400 font-semibold mt-0.5">
            Active rewards balance
          </div>
        </div>

        {/* Prepaid Wallet Balance */}
        <div className="p-3.5 sm:p-4 rounded-2xl bg-white dark:bg-[#0f172a] border border-slate-200/80 dark:border-slate-800 shadow-2xs flex flex-col justify-between">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 text-xs font-medium">
            <span>Client Wallet Balances</span>
            <DollarSign className="w-4 h-4 text-emerald-500" />
          </div>
          <div className="text-2xl font-bold text-emerald-600 dark:text-emerald-400 tabular-nums mt-1">
            ₹{summary.totalWalletBalance.toLocaleString()}
          </div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400 font-medium mt-0.5">
            Pre-deposited store credit
          </div>
        </div>

        {/* Membership Tiers Distribution */}
        <div className="p-3.5 sm:p-4 rounded-2xl bg-white dark:bg-[#0f172a] border border-slate-200/80 dark:border-slate-800 shadow-2xs flex flex-col justify-between">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 text-xs font-medium">
            <span>Active Memberships</span>
            <Crown className="w-4 h-4 text-purple-500" />
          </div>
          <div className="flex items-baseline gap-2 mt-1">
            <span className="text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
              {summary.tierCounts.Platinum + summary.tierCounts.Gold + summary.tierCounts.Silver}
            </span>
            <span className="text-xs text-purple-600 dark:text-purple-400 font-bold tabular-nums">
              ({summary.tierCounts.Platinum} Platinum)
            </span>
          </div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400 font-medium tabular-nums mt-0.5">
            {summary.tierCounts.Gold} Gold · {summary.tierCounts.Silver} Silver
          </div>
        </div>

        {/* Active Client Packages */}
        <div className="p-3.5 sm:p-4 rounded-2xl bg-white dark:bg-[#0f172a] border border-slate-200/80 dark:border-slate-800 shadow-2xs flex flex-col justify-between">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 text-xs font-medium">
            <span>Active Packages</span>
            <Layers className="w-4 h-4 text-teal-600 dark:text-teal-400" />
          </div>
          <div className="text-2xl font-bold text-teal-600 dark:text-teal-400 tabular-nums mt-1">
            {summary.activePackagesCount}
          </div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400 font-medium tabular-nums mt-0.5">
            Across {summary.templatesCount} package templates
          </div>
        </div>
      </div>

      {/* ── ADAPTIVE LEFT FILTERS DRAWER + LOYALTY WORKSPACE ── */}
      <MotionConfig reducedMotion="user">
        <div className="relative flex items-start lg:items-stretch lg:flex-1 lg:min-h-0 lg:overflow-hidden min-w-0">
          <SalonAdaptiveFilterDrawer
            mode={filterController.mode}
            isDockedOpen={filterController.isDockedOpen}
            isOverlayOpen={filterController.isOverlayOpen}
            onCloseOverlay={filterController.closeOverlay}
            ariaLabel="Loyalty Filters and Operations"
          >
            <div className="flex flex-col h-full min-h-0 overflow-hidden">
                  {/* Pinned Header + Primary Action + Search */}
                  <div className="p-3 pb-2.5 space-y-2.5 shrink-0">
                    <div className="flex items-center justify-between gap-2 px-0.5">
                      <h3 className="text-[13.5px] font-semibold tracking-tight text-slate-900 dark:text-white truncate">
                        Filters &amp; Operations
                      </h3>
                      <div className="flex items-center gap-1 shrink-0">
                        {(activeLoyaltyFilterCount > 0 || searchQuery.trim() !== '') && (
                          <button
                            type="button"
                            onClick={handleResetLoyaltyFilters}
                            className="text-[11px] font-medium text-teal-700 dark:text-teal-400 hover:underline px-1.5 py-0.5 rounded-lg cursor-pointer"
                          >
                            Reset
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={handleCloseLoyaltyDrawer}
                          title="Close Filters Sidebar"
                          aria-label="Close Filters Sidebar"
                          className="w-7 h-7 rounded-xl inline-flex items-center justify-center text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-white hover:bg-white/70 dark:hover:bg-white/[0.08] transition cursor-pointer"
                        >
                          <PanelLeftClose className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={handleToggleCreateTemplate}
                      className="w-full h-9 px-3.5 rounded-xl bg-[#0f766e] hover:bg-[#0d655e] dark:bg-teal-600 dark:hover:bg-teal-700 text-white text-[12.5px] font-semibold shadow-xs flex items-center justify-center gap-1.5 transition cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5 shrink-0" />
                      <span>New Package</span>
                    </button>

                    <SalonToolbarSearch
                      value={searchQuery}
                      onChange={setSearchQuery}
                      placeholder={
                        activeTab === 'members'
                          ? 'Search member, phone...'
                          : activeTab === 'templates'
                          ? 'Search package templates...'
                          : 'Search passes, client...'
                      }
                      enableSlashShortcut={filterController.isFilterVisible && filterController.mode !== 'mobile'}
                      className="w-full"
                    />
                  </div>

                  {/* Scrollable Disclosure Sections */}
                  <div className="px-3 pt-1 pb-3 space-y-2.5 min-h-0 overflow-y-auto overscroll-contain scrollbar-none">
                    {activeTab === 'members' && (
                      <SalonFilterDisclosureSection
                        title="Membership Tier"
                        summary={!openFilterSections.tier && selectedTier !== 'all' ? selectedTier : undefined}
                        isOpen={openFilterSections.tier}
                        onToggle={() => setOpenFilterSections(prev => ({ ...prev, tier: !prev.tier }))}
                      >
                        <div className="space-y-0.5">
                          {[
                            { value: 'all', label: 'All Tiers', count: summary.totalClients },
                            { value: 'Platinum', label: 'Platinum', count: summary.tierCounts.Platinum },
                            { value: 'Gold', label: 'Gold', count: summary.tierCounts.Gold },
                            { value: 'Silver', label: 'Silver', count: summary.tierCounts.Silver },
                            { value: 'None', label: 'None', count: summary.tierCounts.None },
                          ].map(item => {
                            const active = selectedTier === item.value;
                            return (
                              <button
                                key={item.value}
                                type="button"
                                onClick={() => setSelectedTier(item.value)}
                                className={`w-full min-h-[30px] px-2.5 py-1.5 rounded-xl flex items-center justify-between text-left text-[12.5px] transition cursor-pointer ${
                                  active
                                    ? 'bg-white/88 dark:bg-white/[0.11] text-[#0f766e] dark:text-teal-300 font-semibold shadow-[0_1px_3px_rgba(15,23,42,0.06),inset_0_1px_0_rgba(255,255,255,0.95)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.14)]'
                                    : 'text-slate-700 dark:text-slate-300 hover:bg-white/55 dark:hover:bg-white/[0.06]'
                                }`}
                              >
                                <span className="truncate">{item.label}</span>
                                <span className="text-[11px] tabular-nums opacity-70">{item.count}</span>
                              </button>
                            );
                          })}
                        </div>
                      </SalonFilterDisclosureSection>
                    )}

                    {activeTab === 'active_packages' && (
                      <SalonFilterDisclosureSection
                        title="Pass Status"
                        summary={
                          !openFilterSections.passStatus && selectedPassStatus !== 'all'
                            ? selectedPassStatus === 'active'
                              ? 'Active'
                              : 'Exhausted'
                            : undefined
                        }
                        isOpen={openFilterSections.passStatus}
                        onToggle={() => setOpenFilterSections(prev => ({ ...prev, passStatus: !prev.passStatus }))}
                      >
                        <div className="space-y-0.5">
                          {[
                            { value: 'all' as const, label: 'All Passes', count: activePackages.length },
                            { value: 'active' as const, label: 'Active Passes', count: activePackages.filter(p => p.remainingSessions > 0).length },
                            { value: 'exhausted' as const, label: 'Exhausted', count: activePackages.filter(p => p.remainingSessions <= 0).length },
                          ].map(item => {
                            const active = selectedPassStatus === item.value;
                            return (
                              <button
                                key={item.value}
                                type="button"
                                onClick={() => setSelectedPassStatus(item.value)}
                                className={`w-full min-h-[30px] px-2.5 py-1.5 rounded-xl flex items-center justify-between text-left text-[12.5px] transition cursor-pointer ${
                                  active
                                    ? 'bg-white/88 dark:bg-white/[0.11] text-[#0f766e] dark:text-teal-300 font-semibold shadow-[0_1px_3px_rgba(15,23,42,0.06),inset_0_1px_0_rgba(255,255,255,0.95)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.14)]'
                                    : 'text-slate-700 dark:text-slate-300 hover:bg-white/55 dark:hover:bg-white/[0.06]'
                                }`}
                              >
                                <span className="truncate">{item.label}</span>
                                <span className="text-[11px] tabular-nums opacity-70">{item.count}</span>
                              </button>
                            );
                          })}
                        </div>
                      </SalonFilterDisclosureSection>
                    )}

                    <SalonFilterDisclosureSection
                      title="Quick Operations"
                      isOpen={openFilterSections.operations}
                      onToggle={() => setOpenFilterSections(prev => ({ ...prev, operations: !prev.operations }))}
                    >
                      <button
                        type="button"
                        onClick={handleToggleSellPackage}
                        className="w-full min-h-[32px] px-2.5 py-1.5 rounded-xl bg-white/75 dark:bg-white/[0.06] hover:bg-white dark:hover:bg-white/[0.1] border border-slate-200/70 dark:border-white/10 text-slate-700 dark:text-slate-200 text-xs font-medium flex items-center gap-2 transition cursor-pointer"
                      >
                        <Gift className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
                        <span>Sell Package to Client</span>
                      </button>
                    </SalonFilterDisclosureSection>
                  </div>
                </div>
          </SalonAdaptiveFilterDrawer>

          <div className="flex-1 min-w-0 space-y-4 sm:space-y-5 lg:space-y-0 lg:flex lg:flex-col lg:min-h-0 lg:overflow-hidden lg:gap-3 @container">
            {/* Unified Responsive Loyalty Toolbar */}
            <SalonToolbarBar className="shrink-0 flex-wrap">
              <div className="flex items-center gap-2 flex-wrap min-w-0 flex-1">
                <SalonFiltersToggleButton
                  isOpen={filterController.isFilterVisible}
                  onClick={filterController.toggleFilters}
                  activeCount={activeLoyaltyFilterCount}
                />

                <SalonSegmentedControl
                  layoutId="salon-loyalty-tabs"
                  ariaLabel="Loyalty and package views"
                  equalWidth={false}
                  className="w-fit self-start max-w-full overflow-x-auto scrollbar-none shrink-0"
                  value={activeTab}
                  onChange={setActiveTab}
                  options={[
                    { value: 'members', label: 'Members' },
                    { value: 'templates', label: 'Templates' },
                    { value: 'active_packages', label: 'Active Passes' },
                  ]}
                />

                {!filterController.isInlineDocked && (
                  <SalonToolbarSearch
                    value={searchQuery}
                    onChange={setSearchQuery}
                    placeholder={
                      activeTab === 'members'
                        ? 'Search member, phone...'
                        : activeTab === 'templates'
                        ? 'Search templates...'
                        : 'Search passes, client...'
                    }
                    enableSlashShortcut={false}
                    className="w-36 @[560px]:w-52 @[760px]:w-56 max-w-full shrink-0"
                  />
                )}

                {activeTab === 'members' && (
                  <span className="text-xs font-medium text-slate-500 dark:text-slate-400 tabular-nums shrink-0">
                    {members.length} members
                  </span>
                )}

                {activeTab === 'templates' && (
                  <span className="text-xs font-medium text-slate-500 dark:text-slate-400 tabular-nums shrink-0">
                    {filteredTemplates.length} templates
                  </span>
                )}

                {activeTab === 'active_packages' && (
                  <span className="text-xs font-medium text-slate-500 dark:text-slate-400 tabular-nums shrink-0">
                    {filteredActivePackages.length} passes
                  </span>
                )}
              </div>

              <div className="flex items-center gap-1.5 shrink-0 ml-auto">
                <SalonListPagination
                  totalItems={
                    activeTab === 'members'
                      ? members.length
                      : activeTab === 'templates'
                      ? filteredTemplates.length
                      : filteredActivePackages.length
                  }
                  currentPage={
                    activeTab === 'members'
                      ? currentPage
                      : activeTab === 'templates'
                      ? templatesPage
                      : passesPage
                  }
                  pageSize={dynamicPageSize}
                  onPageChange={(next) => {
                    if (activeTab === 'members') setCurrentPage(next);
                    else if (activeTab === 'templates') setTemplatesPage(next);
                    else setPassesPage(next);
                  }}
                />
                <SalonViewModeToggle
                  layoutId="salon-loyalty-view-mode"
                  value={
                    activeTab === 'members'
                      ? membersViewMode
                      : activeTab === 'templates'
                      ? templatesViewMode
                      : passesViewMode
                  }
                  onChange={(next) => {
                    if (activeTab === 'members') setMembersViewMode(next);
                    else if (activeTab === 'templates') setTemplatesViewMode(next);
                    else setPassesViewMode(next);
                  }}
                />
                <SalonToolbarIconButton
                  icon={
                    <RefreshCw
                      className={`w-4 h-4 shrink-0 ${loading ? 'animate-spin text-teal-700 dark:text-teal-400' : ''}`}
                    />
                  }
                  label="Refresh"
                  title="Refresh Loyalty Data"
                  onClick={fetchLoyaltyData}
                />
                {!filterController.isInlineDocked && (
                  <>
                    <SalonToolbarIconButton
                      icon={<Gift className="w-4 h-4 shrink-0 text-amber-600 dark:text-amber-400" />}
                      label="Sell Package"
                      title="Sell Package to Client"
                      onClick={handleToggleSellPackage}
                      isActive={isSellPackageModalOpen}
                    />
                    <SalonToolbarPrimaryButton
                      icon={<Plus className="w-3.5 h-3.5" />}
                      label="New Package"
                      mobileLabel="New"
                      onClick={handleToggleCreateTemplate}
                      isActive={isCreateTemplateModalOpen}
                    />
                  </>
                )}
              </div>
            </SalonToolbarBar>

      {/* ── TAB 1: MEMBERS & LOYALTY TIERS ── */}
      {activeTab === 'members' && (
        <div className="space-y-3 lg:space-y-0 lg:flex-1 lg:min-h-0 lg:flex lg:flex-col lg:overflow-hidden">
          {/* Members Table / Grid */}
          <div className="h-fit max-h-full lg:min-h-0 flex flex-col bg-white dark:bg-[#0f172a] rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-2xs overflow-hidden">
            {membersViewMode === 'grid' && members.length > 0 ? (
              <div className="grid grid-cols-1 @[520px]:grid-cols-2 @[860px]:grid-cols-3 gap-3.5 p-3.5 sm:p-4 lg:flex-1 lg:min-h-0 lg:overflow-y-auto overscroll-contain scrollbar-none">
                {paginatedMembers.map(client => (
                  <div
                    key={`grid_${client._id}`}
                    className="p-4 rounded-2xl bg-slate-50/50 dark:bg-slate-900/40 border border-slate-200/80 dark:border-slate-800 hover:border-teal-500/40 transition flex flex-col justify-between gap-3"
                  >
                    <div className="space-y-2.5">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="font-bold text-xs text-slate-900 dark:text-white flex items-center gap-1.5">
                            <span className="truncate">{client.name}</span>
                            {client.segment === 'VIP' && (
                              <span className="text-[10px] px-1.5 py-0.2 rounded-md bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300 font-semibold shrink-0">
                                VIP
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-slate-500 tabular-nums flex items-center gap-1 mt-0.5">
                            <Phone className="w-3 h-3 shrink-0" />
                            <span>{client.phone}</span>
                          </div>
                        </div>
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[10.5px] font-semibold border shrink-0 ${
                            client.membershipTier === 'Platinum'
                              ? 'bg-purple-50 dark:bg-purple-950/60 text-purple-700 dark:text-purple-300 border-purple-200/80 dark:border-purple-800/80'
                              : client.membershipTier === 'Gold'
                              ? 'bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border-amber-200/80 dark:border-amber-800/80'
                              : client.membershipTier === 'Silver'
                              ? 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200/80 dark:border-slate-700'
                              : 'bg-slate-50 dark:bg-slate-900 text-slate-500 border-slate-200 dark:border-slate-800'
                          }`}
                        >
                          <Crown className="w-3 h-3" />
                          <span>{client.membershipTier}</span>
                        </span>
                      </div>

                      <div className="grid grid-cols-3 gap-2 p-2.5 rounded-xl bg-white dark:bg-[#0f172a] border border-slate-200/70 dark:border-slate-800 text-[11px] tabular-nums">
                        <div>
                          <span className="text-[10px] text-slate-400 block">Points</span>
                          <span className="font-bold text-amber-600 dark:text-amber-400">
                            {client.loyaltyPoints || 0} pts
                          </span>
                        </div>
                        <div>
                          <span className="text-[10px] text-slate-400 block">Wallet</span>
                          <span className="font-bold text-emerald-600 dark:text-emerald-400">
                            ₹{(client.walletBalance || 0).toLocaleString('en-IN')}
                          </span>
                        </div>
                        <div className="text-right">
                          <span className="text-[10px] text-slate-400 block">
                            {client.totalVisits || 0} visits
                          </span>
                          <span className="font-semibold text-slate-800 dark:text-slate-200">
                            ₹{(client.totalSpent || 0).toLocaleString('en-IN')}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="pt-2 border-t border-slate-200/70 dark:border-slate-800 flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleToggleAdjustPoints(client)}
                        className="flex-1 py-1.5 px-2.5 rounded-lg bg-teal-50 hover:bg-teal-100 dark:bg-teal-950/60 border border-teal-200/80 dark:border-teal-800 text-teal-700 dark:text-teal-300 font-semibold text-[11px] transition cursor-pointer"
                      >
                        Adjust Points
                      </button>
                      <button
                        type="button"
                        onClick={() => handleToggleTier(client)}
                        className="px-2.5 py-1.5 rounded-lg bg-purple-50 hover:bg-purple-100 dark:bg-purple-950/60 border border-purple-200/80 dark:border-purple-800 text-purple-700 dark:text-purple-300 font-semibold text-[11px] transition cursor-pointer"
                      >
                        Tier
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
            <>
            <div className="hidden md:block overflow-x-auto lg:flex-1 lg:min-h-0 lg:overflow-y-auto overscroll-contain scrollbar-none">
              <table className="w-full text-left border-collapse text-xs">
                <thead className="sticky top-0 z-10 bg-slate-50/95 dark:bg-slate-900/95 backdrop-blur-sm">
                  <tr className="bg-slate-50/70 dark:bg-slate-900/60 border-b border-slate-100 dark:border-slate-800/80 text-slate-500 dark:text-slate-400 font-semibold text-[11px] whitespace-nowrap">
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
                    paginatedMembers.map(client => (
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
                          <div className="text-[11px] text-slate-400 tabular-nums flex items-center gap-1 mt-0.5">
                            <Phone className="w-3 h-3 text-slate-400" />
                            <span>{client.phone}</span>
                          </div>
                        </td>

                        <td className="py-3 px-4">
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10.5px] font-semibold ${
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

                        <td className="py-3 px-4 tabular-nums font-bold text-slate-900 dark:text-white">
                          <span className="text-amber-600 dark:text-amber-400 font-extrabold">{client.loyaltyPoints || 0}</span>
                          <span className="text-[10px] text-slate-400 font-normal ml-1">pts</span>
                        </td>

                        <td className="py-3 px-4 tabular-nums text-emerald-600 dark:text-emerald-400 font-bold">
                          ₹{(client.walletBalance || 0).toLocaleString()}
                        </td>

                        <td className="py-3 px-4 text-slate-600 dark:text-slate-300">
                          <div><span className="font-bold text-slate-900 dark:text-white">{client.totalVisits || 0}</span> visits</div>
                          <div className="text-[11px] text-slate-400 tabular-nums">₹{(client.totalSpent || 0).toLocaleString()} spent</div>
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
              {paginatedMembers.map(client => (
                <div key={client._id} className="p-3.5 space-y-2">
                  <div className="flex items-center justify-between">
                    <div>
                      <div className="font-bold text-sm text-slate-900 dark:text-white">{client.name}</div>
                      <div className="text-xs text-slate-400 tabular-nums">{client.phone}</div>
                    </div>
                    <span className="px-2 py-0.5 rounded-md text-[10.5px] font-semibold bg-purple-50 text-purple-700 dark:bg-purple-950/60 dark:text-purple-300 border border-purple-200/80">
                      {client.membershipTier}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-2 bg-slate-50 dark:bg-slate-900/60 p-2 rounded-xl text-xs tabular-nums">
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
            </>
            )}
          </div>
        </div>
      )}

      {/* ── TAB 2: PACKAGE TEMPLATES ── */}
      {activeTab === 'templates' && (
        templatesViewMode === 'table' ? (
          <div className="h-fit max-h-full lg:min-h-0 flex flex-col bg-white dark:bg-[#0f172a] rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-2xs overflow-hidden">
            <div className="overflow-x-auto lg:flex-1 lg:min-h-0 lg:overflow-y-auto overscroll-contain scrollbar-none">
              <table className="w-full text-left border-collapse text-xs">
                <thead className="sticky top-0 z-10 bg-slate-50/95 dark:bg-slate-900/95 backdrop-blur-sm">
                  <tr className="bg-slate-50/70 dark:bg-slate-900/60 border-b border-slate-100 dark:border-slate-800/80 text-slate-500 dark:text-slate-400 font-semibold text-[11px] whitespace-nowrap">
                    <th className="py-3 px-4">Package</th>
                    <th className="py-3 px-4">Category</th>
                    <th className="py-3 px-4">Sessions</th>
                    <th className="py-3 px-4">Validity</th>
                    <th className="py-3 px-4 text-right">Fee</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                  {paginatedTemplates.map(tmpl => (
                    <tr key={`tbl_${tmpl._id}`} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/50 transition">
                      <td className="py-3 px-4 max-w-[260px]">
                        <div className="font-bold text-slate-900 dark:text-white truncate">{tmpl.name}</div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                          {tmpl.description}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-teal-700 dark:text-teal-400 font-medium whitespace-nowrap">
                        {tmpl.badgeText || tmpl.category}
                      </td>
                      <td className="py-3 px-4 font-semibold text-slate-800 dark:text-slate-200 tabular-nums whitespace-nowrap">
                        {tmpl.sessionsCount} Treatments
                      </td>
                      <td className="py-3 px-4 text-slate-600 dark:text-slate-300 tabular-nums whitespace-nowrap">
                        {tmpl.validityDays} Days
                      </td>
                      <td className="py-3 px-4 text-right tabular-nums whitespace-nowrap">
                        <span className="font-bold text-slate-950 dark:text-white">
                          ₹{tmpl.price.toLocaleString('en-IN')}
                        </span>
                        {tmpl.savingsAmount > 0 && (
                          <span className="text-[10.5px] text-emerald-600 dark:text-emerald-400 block font-medium">
                            Save ₹{tmpl.savingsAmount.toLocaleString('en-IN')}
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setSellForm({ clientId: '', templateId: tmpl._id });
                              setIsSellPackageModalOpen(true);
                            }}
                            className="px-2.5 py-1 rounded-lg bg-teal-600 hover:bg-teal-700 text-white font-semibold text-[11px] inline-flex items-center gap-1 transition cursor-pointer"
                          >
                            <Gift className="w-3 h-3" />
                            <span>Sell</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteTemplate(tmpl._id)}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition cursor-pointer"
                            title="Delete package template"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ) : (
        <div className="lg:flex-1 lg:min-h-0 lg:overflow-y-auto overscroll-contain scrollbar-none pb-2">
        <div className="grid gap-4 grid-cols-1 @[520px]:grid-cols-2 @[860px]:grid-cols-3 @[1140px]:grid-cols-4">
          {paginatedTemplates.map(tmpl => (
            <div
              key={tmpl._id}
              className="p-4 rounded-3xl bg-white dark:bg-[#0f172a] border border-slate-200/80 dark:border-slate-800 shadow-2xs flex flex-col justify-between space-y-3 relative group"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <span className="px-2 py-0.5 rounded-md text-[10.5px] font-semibold bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-300 border border-teal-200/80">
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
                    <span className="text-base font-black tabular-nums text-teal-600 dark:text-teal-400">
                      ₹{tmpl.price.toLocaleString()}
                    </span>
                    {tmpl.originalValue > tmpl.price && (
                      <span className="text-[10px] text-slate-400 line-through ml-1.5 tabular-nums">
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
        </div>
        )
      )}

      {/* ── TAB 3: ACTIVE CLIENT PACKAGES & PASSES ── */}
      {activeTab === 'active_packages' && (
        <div className="h-fit max-h-full lg:min-h-0 flex flex-col bg-white dark:bg-[#0f172a] rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-2xs overflow-hidden">
          {passesViewMode === 'grid' && filteredActivePackages.length > 0 ? (
            <div className="grid grid-cols-1 @[520px]:grid-cols-2 @[860px]:grid-cols-3 gap-3.5 p-3.5 sm:p-4 lg:flex-1 lg:min-h-0 lg:overflow-y-auto overscroll-contain scrollbar-none">
              {paginatedActivePackages.map((pkg, idx) => (
                <div
                  key={`grid_pass_${idx}`}
                  className="p-4 rounded-2xl bg-slate-50/50 dark:bg-slate-900/40 border border-slate-200/80 dark:border-slate-800 hover:border-teal-500/40 transition flex flex-col justify-between gap-3"
                >
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="font-bold text-xs text-slate-900 dark:text-white truncate">
                          {pkg.clientName}
                        </div>
                        <div className="text-[11px] text-slate-400 tabular-nums mt-0.5">
                          {pkg.clientPhone}
                        </div>
                      </div>
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded-lg text-[10.5px] font-semibold border shrink-0 ${
                          pkg.remainingSessions > 0
                            ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-200/80 dark:border-emerald-800/80'
                            : 'bg-slate-100 dark:bg-slate-800 text-slate-500 border-slate-200 dark:border-slate-700'
                        }`}
                      >
                        {pkg.remainingSessions > 0 ? (
                          <span className="salon-active-shimmer-teal">Active Pass</span>
                        ) : (
                          'Exhausted'
                        )}
                      </span>
                    </div>

                    <div className="p-2.5 rounded-xl bg-white dark:bg-[#0f172a] border border-slate-200/70 dark:border-slate-800 space-y-1 text-[11px]">
                      <div className="font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                        <Gift className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400 shrink-0" />
                        <span className="truncate">{pkg.packageName}</span>
                      </div>
                      <div className="flex items-center justify-between text-slate-500 tabular-nums pt-0.5">
                        <span>
                          <strong className="text-teal-600 dark:text-teal-400">{pkg.remainingSessions}</strong> /{' '}
                          {pkg.totalSessions} sessions left
                        </span>
                        <span>
                          {pkg.expiryDate ? new Date(pkg.expiryDate).toLocaleDateString() : 'No expiry'}
                        </span>
                      </div>
                    </div>
                  </div>

                  {pkg.remainingSessions > 0 && (
                    <button
                      type="button"
                      onClick={() => handleRedeemSession(pkg.clientId, pkg.packageId, pkg.clientName)}
                      className="w-full py-1.5 rounded-lg bg-teal-600 hover:bg-teal-700 text-white font-semibold text-[11px] transition cursor-pointer"
                    >
                      Redeem Session
                    </button>
                  )}
                </div>
              ))}
            </div>
          ) : (
          <>
          <div className="hidden md:block overflow-x-auto lg:flex-1 lg:min-h-0 lg:overflow-y-auto overscroll-contain scrollbar-none">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="sticky top-0 z-10 bg-slate-50/95 dark:bg-slate-900/95 backdrop-blur-sm">
                <tr className="border-b border-slate-100 dark:border-slate-800/80 bg-slate-50/70 dark:bg-slate-900/60 text-slate-500 dark:text-slate-400 font-semibold text-[11px] whitespace-nowrap">
                  <th className="py-3 px-4">Client</th>
                  <th className="py-3 px-4">Enrolled Package</th>
                  <th className="py-3 px-4">Sessions Remaining</th>
                  <th className="py-3 px-4">Expiry Date</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {filteredActivePackages.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-12 text-center text-slate-400">
                      <Layers className="w-8 h-8 mx-auto mb-2 opacity-30" />
                      <p className="font-semibold text-xs">No matching package enrollments found</p>
                      <p className="text-[11px] mt-0.5">Click Sell Package to assign a prepaid pass to a client</p>
                    </td>
                  </tr>
                ) : (
                  paginatedActivePackages.map((pkg, idx) => (
                    <tr key={idx} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/50 transition">
                      <td className="py-3 px-4">
                        <div className="font-bold text-slate-900 dark:text-white">{pkg.clientName}</div>
                        <div className="text-[11px] text-slate-400 tabular-nums">{pkg.clientPhone}</div>
                      </td>

                      <td className="py-3 px-4">
                        <div className="font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                          <Gift className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                          <span>{pkg.packageName}</span>
                        </div>
                      </td>

                      <td className="py-3 px-4 tabular-nums">
                        <div className="flex items-center gap-1.5">
                          <span className="font-extrabold text-sm text-teal-600 dark:text-teal-400">
                            {pkg.remainingSessions}
                          </span>
                          <span className="text-slate-400">/ {pkg.totalSessions} remaining</span>
                        </div>
                      </td>

                      <td className="py-3 px-4 tabular-nums text-slate-600 dark:text-slate-300">
                        {pkg.expiryDate ? new Date(pkg.expiryDate).toLocaleDateString() : 'No expiry'}
                      </td>

                      <td className="py-3 px-4">
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10.5px] font-semibold ${
                            pkg.remainingSessions > 0
                              ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200/80'
                              : 'bg-slate-100 dark:bg-slate-800 text-slate-400'
                          }`}
                        >
                          {pkg.remainingSessions > 0 ? (
                            <span className="salon-active-shimmer-teal">Active Pass</span>
                          ) : (
                            'Exhausted'
                          )}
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
                          <span className="text-slate-400 text-xs">Completed</span>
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
            {paginatedActivePackages.map((pkg, idx) => (
              <div key={idx} className="p-3.5 space-y-2">
                <div className="flex items-center justify-between">
                  <div className="font-bold text-sm text-slate-900 dark:text-white">{pkg.clientName}</div>
                  <span className="font-bold tabular-nums text-teal-600 text-xs">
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
          </>
          )}
        </div>
      )}
      </div>
      </div>
      </MotionConfig>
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
                <div className="text-slate-400 tabular-nums text-[11px]">{selectedClient.phone}</div>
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
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 tabular-nums font-bold text-slate-900 dark:text-white"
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
                <div className="text-slate-400 tabular-nums text-[11px]">{selectedClient.phone}</div>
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
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-slate-400"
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
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 tabular-nums text-slate-900 dark:text-white"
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
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 tabular-nums text-slate-900 dark:text-white"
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
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 tabular-nums font-bold text-teal-600 dark:text-teal-400"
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
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 tabular-nums text-slate-900 dark:text-white"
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

