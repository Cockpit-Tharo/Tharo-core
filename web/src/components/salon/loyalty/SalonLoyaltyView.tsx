'use client';

import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { MotionConfig } from 'framer-motion';
import { SalonSelect } from '../shared/SalonSelect';
import { SalonSegmentedControl } from '../shared/SalonSegmentedControl';
import {
  SalonAdaptiveFilterDrawer,
  SalonFilterDisclosureSection,
  SalonFiltersToggleButton,
  SalonListPagination,
  SalonToolbarBar,
  SalonToolbarOverflowMenu,
  SalonToolbarPrimaryButton,
  SalonToolbarSearch,
  SalonViewMode,
  paginateSalonItems,
  useSalonDynamicPageSize,
  useSalonFilterController,
} from '../shared/SalonToolbarPrimitives';
import {
  SalonAtlasFilterSection,
  SalonSemanticAtlas,
  SalonZoomCanvas,
  appendAtlasViewOption,
  useSalonAnchorPage,
  useSalonAtlasReturnPulse,
  useSalonGridZoomGesture,
} from '../shared/SalonSemanticAtlas';
import {
  Sparkles,
  Award,
  Crown,
  Gift,
  Plus,
  RefreshCw,
  Phone,
  Layers,
  X,
  DollarSign,
  PanelLeftClose,
  Edit2,
  Table as TableIcon,
  LayoutGrid,
} from 'lucide-react';
import { Tenant } from '@/types';
import {
  SalonClient,
  SalonPackageTemplate,
  SalonActiveClientPackage,
  SalonLoyaltySummary,
  SalonService
} from '@/types/salon';
import { apiClient } from '@/lib/api';
import { SalonSplitInspector } from '../shared/SalonSplitInspector';
import { SalonKpiStrip, SalonKpiCard } from '../shared/SalonKpiStrip';
import { SalonPagedForm, SalonPagedFormBlock } from '../shared/SalonPagedForm';
import { SalonConfirmDialog, SalonNoticeToast } from '../shared/SalonConfirmPopover';

interface SalonLoyaltyViewProps {
  tenant: Tenant | null;
  isDarkMode: boolean;
  onNavigateToPOS?: () => void;
  onNavigateToChats?: () => void;
  showKpiWidgets?: boolean;
}

type LoyaltyTab = 'members' | 'templates' | 'active_packages';

const LOYALTY_LEFT_RAIL_STORAGE_KEY = 'salon_loyalty_left_rail_open';

export const SalonLoyaltyView: React.FC<SalonLoyaltyViewProps> = ({
  tenant,
  isDarkMode,
  onNavigateToPOS,
  onNavigateToChats,
  showKpiWidgets = true,
}) => {
  const [activeTab, setActiveTab] = useState<LoyaltyTab>(() => {
    try {
      const target = window.sessionStorage.getItem('tharo_salon_loyalty_target_tab');
      if (target === 'members' || target === 'templates' || target === 'active_packages') {
        window.sessionStorage.removeItem('tharo_salon_loyalty_target_tab');
        return target;
      }
      if (target === 'passes') {
        window.sessionStorage.removeItem('tharo_salon_loyalty_target_tab');
        return 'active_packages';
      }
    } catch {}
    return 'members';
  });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const handleDrilldown = (event: Event) => {
      const detail = (
        event as CustomEvent<{
          vertical?: string;
          widgetId?: string;
          targetSubTab?: string;
        }>
      ).detail;
      if (!detail || (detail.vertical && detail.vertical !== 'salon')) return;
      if (
        detail.widgetId === 'salon_loyalty_expiries' ||
        detail.widgetId === 'salon_client_packages' ||
        detail.widgetId === 'salon_loyalty_passes'
      ) {
        try {
          window.sessionStorage.removeItem('tharo_salon_loyalty_target_tab');
        } catch {}
        setActiveTab('active_packages');
      }
    };
    window.addEventListener('tharo:widget-drilldown', handleDrilldown);
    return () => window.removeEventListener('tharo:widget-drilldown', handleDrilldown);
  }, []);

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
  const [selectedPassStatus, setSelectedPassStatus] = useState<'all' | 'active' | 'expired' | 'exhausted'>('all');
  const [allClientsForEnroll, setAllClientsForEnroll] = useState<SalonClient[]>([]);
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

  const handleResetPageOnFilter = () => {
    setCurrentPage(1);
    setTemplatesPage(1);
    setPassesPage(1);
  };

  const handleTierChange = (nextTier: string) => {
    setSelectedTier(nextTier);
    handleResetPageOnFilter();
  };

  const handlePassStatusChange = (nextStatus: 'all' | 'active' | 'expired' | 'exhausted') => {
    setSelectedPassStatus(nextStatus);
    handleResetPageOnFilter();
  };

  const handleSearchChange = (q: string) => {
    setSearchQuery(q);
    handleResetPageOnFilter();
  };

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

  const [nowRefMs, setNowRefMs] = useState<number>(() => Date.now());

  const isPassExpired = useCallback(
    (pkg: SalonActiveClientPackage) => {
      if (pkg.isExpired) return true;
      if (!pkg.expiryDate || !nowRefMs) return false;
      return new Date(pkg.expiryDate).getTime() < nowRefMs;
    },
    [nowRefMs]
  );

  const filteredActivePackages = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return activePackages.filter(pkg => {
      const expired = isPassExpired(pkg);
      const exhausted = (pkg.remainingSessions || 0) <= 0;
      const active = !expired && !exhausted && pkg.isActive !== false;
      if (selectedPassStatus === 'active' && !active) return false;
      if (selectedPassStatus === 'expired' && !(expired && !exhausted)) return false;
      if (selectedPassStatus === 'exhausted' && !exhausted) return false;
      if (!q) return true;
      return (
        pkg.clientName.toLowerCase().includes(q) ||
        pkg.clientPhone.toLowerCase().includes(q) ||
        pkg.packageName.toLowerCase().includes(q)
      );
    });
  }, [activePackages, searchQuery, selectedPassStatus, isPassExpired]);

  // Modals
  const [isAdjustPointsModalOpen, setIsAdjustPointsModalOpen] = useState(false);
  const [selectedClient, setSelectedClient] = useState<SalonClient | null>(null);
  const [pointsAmount, setPointsAmount] = useState<number>(100);
  const [pointsAction, setPointsAction] = useState<'credit' | 'debit'>('credit');
  const [pointsReason, setPointsReason] = useState('Birthday reward / Loyalty bonus');

  const [isTierModalOpen, setIsTierModalOpen] = useState(false);
  const [newTier, setNewTier] = useState<'Platinum' | 'Gold' | 'Silver' | 'None'>('Gold');

  const [isCreateTemplateModalOpen, setIsCreateTemplateModalOpen] = useState(false);
  const [editingTemplate, setEditingTemplate] = useState<SalonPackageTemplate | null>(null);
  const [serviceOptions, setServiceOptions] = useState<SalonService[]>([]);
  const [templateForm, setTemplateForm] = useState({
    name: '',
    category: 'Hair Therapy',
    description: '',
    sessionsCount: 3,
    validityDays: 90,
    price: 3500,
    originalValue: 4500,
    badgeText: 'Popular Pass',
    serviceName: ''
  });

  const [isSellPackageModalOpen, setIsSellPackageModalOpen] = useState(false);
  const [sellForm, setSellForm] = useState({
    clientId: '',
    templateId: '',
    paymentMethod: 'UPI' as 'UPI' | 'Cash' | 'Card' | 'Wallet' | 'Complimentary',
  });

  const [submitting, setSubmitting] = useState(false);
  const [notice, setNotice] = useState<{ message: string; tone: 'info' | 'success' | 'error' } | null>(null);
  const [confirmAction, setConfirmAction] = useState<{
    kind: 'redeem' | 'delete-template';
    clientId?: string;
    packageId?: string;
    clientName?: string;
    templateId?: string;
    templateName?: string;
    anchorEl?: HTMLElement | null;
  } | null>(null);
  const [isConfirmPending, setIsConfirmPending] = useState(false);

  const showNotice = useCallback((message: string, tone: 'info' | 'success' | 'error' = 'info') => {
    setNotice({ message, tone });
    setTimeout(() => setNotice(null), 3500);
  }, []);

  const fetchLoyaltyData = useCallback(async () => {
    try {
      setLoading(true);
      const [sumRes, memRes, allMemRes, templRes, activeRes, svcRes] = await Promise.allSettled([
        apiClient<{ success: boolean; summary: SalonLoyaltySummary }>('/api/salon/loyalty/summary'),
        apiClient<{ success: boolean; members: SalonClient[] }>(
          `/api/salon/loyalty/members?tier=${selectedTier}&search=${encodeURIComponent(searchQuery)}`
        ),
        apiClient<{ success: boolean; members: SalonClient[] }>('/api/salon/loyalty/members?tier=all&limit=250'),
        apiClient<{ success: boolean; templates: SalonPackageTemplate[] }>('/api/salon/packages/templates'),
        apiClient<{ success: boolean; activePackages: SalonActiveClientPackage[] }>('/api/salon/packages/active'),
        apiClient<{ services: SalonService[] }>('/api/salon/services'),
      ]);

      if (sumRes.status === 'fulfilled' && sumRes.value?.summary) setSummary(sumRes.value.summary);
      if (memRes.status === 'fulfilled' && memRes.value?.members) setMembers(memRes.value.members);
      if (allMemRes.status === 'fulfilled' && allMemRes.value?.members) {
        setAllClientsForEnroll(allMemRes.value.members);
      } else if (memRes.status === 'fulfilled' && memRes.value?.members) {
        setAllClientsForEnroll(memRes.value.members);
      }
      if (templRes.status === 'fulfilled' && templRes.value?.templates) setTemplates(templRes.value.templates);
      if (activeRes.status === 'fulfilled' && activeRes.value?.activePackages) {
        setActivePackages(activeRes.value.activePackages);
        setNowRefMs(Date.now());
      }
      if (svcRes.status === 'fulfilled' && svcRes.value?.services) {
        setServiceOptions(svcRes.value.services);
        setTemplateForm(prev => ({
          ...prev,
          serviceName: prev.serviceName || svcRes.value.services[0]?.name || ''
        }));
      }
    } catch (err) {
      console.warn('Could not load loyalty data:', err);
    } finally {
      setLoading(false);
    }
  }, [selectedTier, searchQuery]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void fetchLoyaltyData();
    }, 0);
    const onSalonUpdate = () => {
      void fetchLoyaltyData();
    };
    window.addEventListener('salon-data-updated', onSalonUpdate);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('salon-data-updated', onSalonUpdate);
    };
  }, [fetchLoyaltyData]);

  // Handle Points Adjustment
  const handleAdjustPoints = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedClient) return;
    const numericPts = Math.round(Number(pointsAmount));
    if (!Number.isFinite(numericPts) || numericPts <= 0) {
      showNotice('Enter a valid positive points amount.', 'error');
      return;
    }
    if (pointsAction === 'debit' && numericPts > (selectedClient.loyaltyPoints || 0)) {
      showNotice(
        `Cannot redeem ${numericPts} pts — ${selectedClient.name} only has ${selectedClient.loyaltyPoints || 0} pts available.`,
        'error'
      );
      return;
    }
    try {
      setSubmitting(true);
      await apiClient('/api/salon/loyalty/adjust-points', {
        method: 'POST',
        body: JSON.stringify({
          clientId: selectedClient._id,
          points: numericPts,
          type: pointsAction,
          reason: pointsReason.trim() || 'Manual adjustment'
        })
      });
      showNotice(
        `${pointsAction === 'credit' ? 'Credited' : 'Redeemed'} ${numericPts} points for ${selectedClient.name}`,
        'success'
      );
      setIsAdjustPointsModalOpen(false);
      setSelectedClient(null);
      window.dispatchEvent(new CustomEvent('salon-data-updated'));
    } catch (err: unknown) {
      showNotice(err instanceof Error ? err.message : 'Could not adjust points', 'error');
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
      showNotice(`Updated ${selectedClient.name} to ${newTier} tier`, 'success');
      setIsTierModalOpen(false);
      setSelectedClient(null);
      window.dispatchEvent(new CustomEvent('salon-data-updated'));
    } catch (err: unknown) {
      showNotice(err instanceof Error ? err.message : 'Could not update tier', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  // Handle Create / Update Package Template
  const handleSaveTemplate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!templateForm.name.trim()) {
      showNotice('Package name is required.', 'error');
      return;
    }
    const safePrice = Math.max(0, Number(templateForm.price) || 0);
    if (safePrice <= 0) {
      showNotice('Package offer price must be greater than ₹0.', 'error');
      return;
    }
    const safeSessions = Math.max(1, Math.round(Number(templateForm.sessionsCount) || 1));
    const safeValidity = Math.max(1, Math.round(Number(templateForm.validityDays) || 30));
    const safeOriginal = Math.max(safePrice, Number(templateForm.originalValue) || safePrice);
    try {
      setSubmitting(true);
      const bodyPayload = {
        ...templateForm,
        name: templateForm.name.trim(),
        price: safePrice,
        sessionsCount: safeSessions,
        validityDays: safeValidity,
        originalValue: safeOriginal,
        savingsAmount: Math.max(0, safeOriginal - safePrice),
        servicesIncluded: [{ serviceName: templateForm.serviceName || serviceOptions[0]?.name || 'Treatment Session', quantity: safeSessions }]
      };
      if (editingTemplate) {
        await apiClient(`/api/salon/packages/templates/${editingTemplate._id}`, {
          method: 'PUT',
          body: JSON.stringify(bodyPayload)
        });
        showNotice(`Updated package pass "${templateForm.name}"`, 'success');
      } else {
        await apiClient('/api/salon/packages/templates', {
          method: 'POST',
          body: JSON.stringify(bodyPayload)
        });
        showNotice(`Created package pass "${templateForm.name}"`, 'success');
      }
      setIsCreateTemplateModalOpen(false);
      setEditingTemplate(null);
      setTemplateForm({
        name: '',
        category: 'Hair Therapy',
        description: '',
        sessionsCount: 3,
        validityDays: 90,
        price: 3500,
        originalValue: 4500,
        badgeText: 'Popular Pass',
        serviceName: serviceOptions[0]?.name || ''
      });
      window.dispatchEvent(new CustomEvent('salon-data-updated'));
    } catch (err: unknown) {
      showNotice(err instanceof Error ? err.message : 'Failed to save template', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  // Handle Redeem Session (via confirm dialog)
  const handleRedeemSession = (
    clientId: string,
    packageId: string,
    clientName: string,
    anchorEl?: HTMLElement | null
  ) => {
    setConfirmAction({
      kind: 'redeem',
      clientId,
      packageId,
      clientName,
      anchorEl: anchorEl ?? null,
    });
  };

  // Handle Delete Template (via confirm dialog)
  const handleDeleteTemplate = (
    templateId: string,
    templateName?: string,
    anchorEl?: HTMLElement | null
  ) => {
    setConfirmAction({
      kind: 'delete-template',
      templateId,
      templateName,
      anchorEl: anchorEl ?? null,
    });
  };

  const handleExecuteConfirmAction = async () => {
    if (!confirmAction) return;
    setIsConfirmPending(true);
    try {
      if (confirmAction.kind === 'redeem' && confirmAction.clientId && confirmAction.packageId) {
        await apiClient('/api/salon/packages/redeem', {
          method: 'POST',
          body: JSON.stringify({ clientId: confirmAction.clientId, packageId: confirmAction.packageId })
        });
        showNotice(`Redeemed 1 package session for ${confirmAction.clientName || 'client'}`, 'success');
      } else if (confirmAction.kind === 'delete-template' && confirmAction.templateId) {
        await apiClient(`/api/salon/packages/templates/${confirmAction.templateId}`, {
          method: 'DELETE'
        });
        if (editingTemplate?._id === confirmAction.templateId) {
          setIsCreateTemplateModalOpen(false);
          setEditingTemplate(null);
        }
        showNotice(`Deleted package template${confirmAction.templateName ? ` "${confirmAction.templateName}"` : ''}`, 'info');
      }
      setConfirmAction(null);
      window.dispatchEvent(new CustomEvent('salon-data-updated'));
    } catch (err: unknown) {
      showNotice(err instanceof Error ? err.message : 'Action failed', 'error');
    } finally {
      setIsConfirmPending(false);
    }
  };

  // Handle Sell Package
  const handleSellPackage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sellForm.clientId || !sellForm.templateId) {
      showNotice('Select both a client and a package template.', 'error');
      return;
    }
    try {
      setSubmitting(true);
      const res = await apiClient<{ success: boolean; invoice?: { invoiceId?: string; invoiceNumber?: string } }>('/api/salon/packages/sell', {
        method: 'POST',
        body: JSON.stringify(sellForm)
      });
      const invId = res?.invoice?.invoiceId || res?.invoice?.invoiceNumber;
      const invSuffix = invId ? ` · Invoice ${invId}` : '';
      showNotice(`Assigned package pass and recorded revenue${invSuffix}`, 'success');
      setIsSellPackageModalOpen(false);
      setSellForm({ clientId: '', templateId: '', paymentMethod: 'UPI' });
      window.dispatchEvent(new CustomEvent('salon-data-updated'));
    } catch (err: unknown) {
      showNotice(err instanceof Error ? err.message : 'Could not assign package', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const closeAllLoyaltyInspectors = () => {
    setIsAdjustPointsModalOpen(false);
    setIsTierModalOpen(false);
    setIsCreateTemplateModalOpen(false);
    setEditingTemplate(null);
    setIsSellPackageModalOpen(false);
  };

  const handleOpenSellPackageForTemplate = (templateId: string) => {
    closeAllLoyaltyInspectors();
    setSellForm({ clientId: '', templateId, paymentMethod: 'UPI' });
    setIsSellPackageModalOpen(true);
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
    if (next) {
      setSellForm({ clientId: '', templateId: '', paymentMethod: 'UPI' });
    }
    setIsSellPackageModalOpen(next);
  };

  const handleToggleCreateTemplate = () => {
    const next = !(isCreateTemplateModalOpen && !editingTemplate);
    closeAllLoyaltyInspectors();
    if (next) {
      setTemplateForm({
        name: '',
        category: 'Hair Therapy',
        description: '',
        sessionsCount: 3,
        validityDays: 90,
        price: 3500,
        originalValue: 4500,
        badgeText: 'Popular Pass',
        serviceName: serviceOptions[0]?.name || ''
      });
    }
    setIsCreateTemplateModalOpen(next);
  };

  const handleOpenEditTemplate = (tmpl: SalonPackageTemplate) => {
    closeAllLoyaltyInspectors();
    setEditingTemplate(tmpl);
    setTemplateForm({
      name: tmpl.name,
      category: tmpl.category || 'Hair Therapy',
      description: tmpl.description || '',
      sessionsCount: tmpl.sessionsCount || 3,
      validityDays: tmpl.validityDays || 90,
      price: tmpl.price,
      originalValue: (tmpl.price || 0) + (tmpl.savingsAmount || 0),
      badgeText: tmpl.badgeText || 'Popular Pass',
      serviceName: tmpl.servicesIncluded?.[0]?.serviceName || serviceOptions[0]?.name || ''
    });
    setIsCreateTemplateModalOpen(true);
  };

  const loyaltyPanelKey = isAdjustPointsModalOpen && selectedClient
    ? `loyalty-points-${selectedClient._id}`
    : isTierModalOpen && selectedClient
    ? `loyalty-tier-${selectedClient._id}`
    : isCreateTemplateModalOpen
    ? `loyalty-template-${editingTemplate?._id || 'new'}`
    : isSellPackageModalOpen
    ? 'loyalty-sell-package'
    : null;

  const isTemplatesNoFilters = activeTab === 'templates' && templatesViewMode !== 'atlas';
  const isLoyaltyInspectorOpen = Boolean(loyaltyPanelKey);
  const [highlightedLoyaltyId, triggerLoyaltyPulse] = useSalonAtlasReturnPulse();
  const loyaltyCanvasRef = useRef<HTMLDivElement>(null);
  const activeLoyaltyViewMode =
    activeTab === 'members'
      ? membersViewMode
      : activeTab === 'templates'
      ? templatesViewMode
      : passesViewMode;
  const setActiveLoyaltyViewMode = useCallback(
    (nextMode: SalonViewMode) => {
      if (activeTab === 'members') setMembersViewMode(nextMode);
      else if (activeTab === 'templates') setTemplatesViewMode(nextMode);
      else setPassesViewMode(nextMode);
    },
    [activeTab]
  );
  useSalonGridZoomGesture({
    containerRef: loyaltyCanvasRef,
    isGrid: activeLoyaltyViewMode === 'grid',
    isAtlas: activeLoyaltyViewMode === 'atlas',
    onZoomOut: () => setActiveLoyaltyViewMode('atlas'),
    onZoomIn: () => setActiveLoyaltyViewMode('grid'),
  });
  const activeLoyaltyFilterCount =
    activeTab === 'members'
      ? (selectedTier !== 'all' ? 1 : 0)
      : activeTab === 'active_packages'
      ? (selectedPassStatus !== 'all' ? 1 : 0)
      : 0;
  const filterController = useSalonFilterController(
    LOYALTY_LEFT_RAIL_STORAGE_KEY,
    true,
    isLoyaltyInspectorOpen
  );
  const dynamicPageSize = useSalonDynamicPageSize({
    viewMode:
      activeTab === 'members'
        ? membersViewMode
        : activeTab === 'templates'
        ? templatesViewMode
        : passesViewMode,
    isFilterRailDocked: !isTemplatesNoFilters && filterController.isInlineDocked,
    isRightInspectorOpen: isLoyaltyInspectorOpen,
    hasKpiRow: showKpiWidgets,
    tableRowHeight: 58,
    gridCardHeight: 205,
    maxGridCols: 3,
  });
  useSalonAnchorPage({
    items: members,
    getItemId: (c) => `member-${c._id}`,
    activeId: highlightedLoyaltyId?.startsWith('member-') ? highlightedLoyaltyId : null,
    pageSize: dynamicPageSize,
    currentPage,
    onPageChange: setCurrentPage,
    isActive: activeTab === 'members' && membersViewMode !== 'atlas',
  });
  useSalonAnchorPage({
    items: filteredTemplates,
    getItemId: (t) => `tpl-${t._id}`,
    activeId: highlightedLoyaltyId?.startsWith('tpl-') ? highlightedLoyaltyId : null,
    pageSize: dynamicPageSize,
    currentPage: templatesPage,
    onPageChange: setTemplatesPage,
    isActive: activeTab === 'templates' && templatesViewMode !== 'atlas',
  });
  useSalonAnchorPage({
    items: filteredActivePackages,
    getItemId: (_, idx) => `pass-${idx}`,
    activeId: highlightedLoyaltyId?.startsWith('pass-') ? highlightedLoyaltyId : null,
    pageSize: dynamicPageSize,
    currentPage: passesPage,
    onPageChange: setPassesPage,
    isActive: activeTab === 'active_packages' && passesViewMode !== 'atlas',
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
    handleTierChange('all');
    handlePassStatusChange('all');
    handleSearchChange('');
  };

  return (
    <div className="flex-1 min-w-0 space-y-3 lg:space-y-0 lg:h-full lg:flex lg:flex-col lg:min-h-0 lg:overflow-hidden @container animate-in fade-in duration-200">
      {/* ── Metric Bento Grid (4 Cards) ── */}
      <SalonKpiStrip visible={showKpiWidgets}>
        <SalonKpiCard
          label="Points Outstanding"
          value={`${summary.totalPointsOutstanding.toLocaleString()} pts`}
          subtext="View member balances"
          subtextClassName="text-teal-600 dark:text-teal-400"
          icon={<Sparkles className="w-4 h-4 text-amber-500" />}
          onClick={() => {
            setActiveTab('members');
            handleTierChange('all');
          }}
        />
        <SalonKpiCard
          label="Client Wallet Balances"
          value={<span className="text-emerald-600 dark:text-emerald-400">₹{summary.totalWalletBalance.toLocaleString()}</span>}
          subtext="Pre-deposited store credit"
          icon={<DollarSign className="w-4 h-4 text-emerald-500" />}
          onClick={() => {
            setActiveTab('members');
            handleTierChange('all');
          }}
        />
        <SalonKpiCard
          label="Active Memberships"
          value={
            <span className="inline-flex items-baseline gap-2">
              <span>{summary.tierCounts.Platinum + summary.tierCounts.Gold + summary.tierCounts.Silver}</span>
              <span className="text-xs font-semibold text-purple-600 dark:text-purple-400">
                {summary.tierCounts.Platinum} Platinum
              </span>
            </span>
          }
          subtext={`${summary.tierCounts.Gold} Gold · ${summary.tierCounts.Silver} Silver`}
          icon={<Crown className="w-4 h-4 text-purple-500" />}
          onClick={() => {
            setActiveTab('members');
            handleTierChange(selectedTier === 'Platinum' ? 'all' : 'Platinum');
          }}
          isActive={activeTab === 'members' && selectedTier === 'Platinum'}
        />
        <SalonKpiCard
          label="Active Packages"
          value={<span className="text-teal-600 dark:text-teal-400">{summary.activePackagesCount}</span>}
          subtext={`Across ${summary.templatesCount} package templates`}
          icon={<Layers className="w-4 h-4 text-teal-600 dark:text-teal-400" />}
          onClick={() => {
            setActiveTab('active_packages');
          }}
          isActive={activeTab === 'active_packages'}
        />
      </SalonKpiStrip>

      {/* ── ADAPTIVE LEFT FILTERS DRAWER + LOYALTY WORKSPACE ── */}
      <MotionConfig reducedMotion="user">
        <div className="relative flex items-start lg:items-stretch lg:flex-1 lg:min-h-0 lg:overflow-hidden min-w-0">
          <SalonAdaptiveFilterDrawer
            mode={filterController.mode}
            isDockedOpen={!isTemplatesNoFilters && filterController.isDockedOpen}
            isOverlayOpen={!isTemplatesNoFilters && filterController.isOverlayOpen}
            onCloseOverlay={filterController.closeOverlay}
            ariaLabel="Loyalty Filters and Operations"
          >
            <div className="flex flex-col h-full min-h-0 overflow-hidden">
                  {/* Pinned Header + Search */}
                  <div className="p-3 pb-2.5 space-y-2.5 shrink-0">
                    <div className="flex items-center justify-between gap-2 px-0.5">
                      <h3 className="text-[13.5px] font-semibold tracking-tight text-slate-900 dark:text-white truncate">
                        Filters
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
                        {filterController.mode !== 'overlay' && (
                          <button
                            type="button"
                            onClick={handleCloseLoyaltyDrawer}
                            title="Close Filters Sidebar"
                            aria-label="Close Filters Sidebar"
                            className="w-7 h-7 rounded-xl inline-flex items-center justify-center text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-white hover:bg-white/70 dark:hover:bg-white/[0.08] transition cursor-pointer"
                          >
                            {filterController.mode === 'docked' ? (
                              <PanelLeftClose className="w-3.5 h-3.5" />
                            ) : (
                              <X className="w-3.5 h-3.5" />
                            )}
                          </button>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Scrollable Disclosure Sections */}
                  <div className="px-3 pt-1 pb-3 space-y-2.5 min-h-0 overflow-y-auto overscroll-contain scrollbar-none">
                    <SalonAtlasFilterSection
                      layoutId={
                        activeTab === 'members'
                          ? 'salon-loyalty-members-atlas'
                          : activeTab === 'templates'
                          ? 'salon-loyalty-templates-atlas'
                          : 'salon-loyalty-passes-atlas'
                      }
                      domainLabel={
                        activeTab === 'members'
                          ? 'Tier'
                          : activeTab === 'templates'
                          ? 'Category'
                          : 'Status'
                      }
                      hasDateValues={activeTab !== 'templates'}
                      isVisible={activeLoyaltyViewMode === 'atlas'}
                    />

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
                                onClick={() => handleTierChange(item.value)}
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
                              : selectedPassStatus === 'expired'
                              ? 'Expired'
                              : 'Exhausted'
                            : undefined
                        }
                        isOpen={openFilterSections.passStatus}
                        onToggle={() => setOpenFilterSections(prev => ({ ...prev, passStatus: !prev.passStatus }))}
                      >
                        <div className="space-y-0.5">
                          {[
                            { value: 'all' as const, label: 'All Passes', count: activePackages.length },
                            {
                              value: 'active' as const,
                              label: 'Active Passes',
                              count: activePackages.filter(
                                p => p.remainingSessions > 0 && !isPassExpired(p)
                              ).length
                            },
                            {
                              value: 'expired' as const,
                              label: 'Expired Passes',
                              count: activePackages.filter(
                                p => p.remainingSessions > 0 && isPassExpired(p)
                              ).length
                            },
                            { value: 'exhausted' as const, label: 'Exhausted', count: activePackages.filter(p => p.remainingSessions <= 0).length },
                          ].map(item => {
                            const active = selectedPassStatus === item.value;
                            return (
                              <button
                                key={item.value}
                                type="button"
                                onClick={() => handlePassStatusChange(item.value)}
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

                    {isTemplatesNoFilters && (
                      <div className="py-8 px-3 text-center text-xs text-slate-500 dark:text-slate-400 select-none">
                        No filters
                      </div>
                    )}
                  </div>
                </div>
          </SalonAdaptiveFilterDrawer>

          <div className="flex-1 min-w-0 space-y-3 lg:space-y-0 lg:flex lg:flex-col lg:min-h-0 lg:overflow-hidden lg:gap-3 @container">
            {/* Unified Responsive Loyalty Toolbar */}
            <SalonToolbarBar className="shrink-0">
              <div className="flex items-center gap-2 min-w-0 flex-1">
                {(!filterController.isInlineDocked || isTemplatesNoFilters) && (
                  <SalonFiltersToggleButton
                    isOpen={!isTemplatesNoFilters && filterController.isFilterVisible}
                    disabled={isTemplatesNoFilters}
                    compact={filterController.isToolbarCompact}
                    title={isTemplatesNoFilters ? 'No filters available on Templates' : undefined}
                    onClick={() => {
                      if (!isTemplatesNoFilters) filterController.toggleFilters();
                    }}
                    activeCount={activeLoyaltyFilterCount}
                  />
                )}

                <SalonSegmentedControl
                  layoutId="salon-loyalty-tabs"
                  ariaLabel="Loyalty and package views"
                  equalWidth={false}
                  className="w-fit self-start max-w-full shrink-0"
                  buttonClassName="whitespace-nowrap px-2.5 sm:px-3"
                  value={activeTab}
                  onChange={setActiveTab}
                  options={[
                    { value: 'members', label: 'Members' },
                    { value: 'templates', label: 'Templates' },
                    { value: 'active_packages', label: 'Active Passes' },
                  ]}
                />

                {(filterController.showToolbarSearch || isTemplatesNoFilters) && (
                  <SalonToolbarSearch
                    value={searchQuery}
                    onChange={handleSearchChange}
                    placeholder={
                      activeTab === 'members'
                        ? 'Search member, phone'
                        : activeTab === 'templates'
                        ? 'Search templates'
                        : 'Search passes, client'
                    }
                    enableSlashShortcut={false}
                    compact={filterController.isSearchCompact}
                    className="flex-1 min-w-[135px] @[520px]:min-w-[175px] @[760px]:min-w-[210px] max-w-[320px]"
                  />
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
                  onOpenAtlas={() => setActiveLoyaltyViewMode('atlas')}
                />
                <SalonToolbarOverflowMenu
                  items={[
                    {
                      id: 'sell-package',
                      label: 'Sell Package to Client',
                      title: 'Sell Package to Client',
                      icon: <Gift className="w-4 h-4 shrink-0 text-amber-600 dark:text-amber-400" />,
                      onClick: handleToggleSellPackage,
                      isActive: isSellPackageModalOpen,
                    },
                    {
                      id: 'refresh-loyalty',
                      label: 'Refresh Loyalty Data',
                      title: 'Refresh Loyalty Data',
                      icon: (
                        <RefreshCw
                          className={`w-4 h-4 shrink-0 ${loading ? 'animate-spin text-teal-700 dark:text-teal-400' : ''}`}
                        />
                      ),
                      onClick: fetchLoyaltyData,
                    },
                  ]}
                  viewToggle={{
                    layoutId: 'salon-loyalty-view-mode',
                    ariaLabel: 'Loyalty view layout',
                    value: activeLoyaltyViewMode,
                    onChange: (next) => setActiveLoyaltyViewMode(next as SalonViewMode),
                    options: appendAtlasViewOption([
                      { value: 'table', label: 'Table View', icon: <TableIcon className="w-3.5 h-3.5 shrink-0" /> },
                      { value: 'grid', label: 'Grid View', icon: <LayoutGrid className="w-3.5 h-3.5 shrink-0" /> },
                    ]),
                  }}
                />
                {!(isCreateTemplateModalOpen && !editingTemplate) && (
                  <SalonToolbarPrimaryButton
                    icon={<Plus className="w-3.5 h-3.5" />}
                    label="New Package"
                    mobileLabel="New"
                    compact={filterController.isToolbarCompact}
                    onClick={handleToggleCreateTemplate}
                    isActive={isCreateTemplateModalOpen}
                  />
                )}
              </div>
            </SalonToolbarBar>

      {/* ── TAB 1: MEMBERS & LOYALTY TIERS ── */}
      {activeTab === 'members' && (
        <div className="space-y-3 lg:space-y-0 lg:flex-1 lg:min-h-0 lg:flex lg:flex-col lg:overflow-hidden">
          {/* Members Table / Grid */}
          <div className="h-fit max-h-full lg:min-h-0 flex flex-col bg-white dark:bg-[#0f172a] rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-2xs overflow-hidden">
            {membersViewMode === 'atlas' && members.length > 0 ? (
              <div ref={loyaltyCanvasRef} className="p-3.5 sm:p-4 lg:flex-1 lg:min-h-0 lg:overflow-y-auto overscroll-contain scrollbar-none">
                <SalonSemanticAtlas
                  layoutId="salon-loyalty-members-atlas"
                  domainLabel="Tier"
                  gridPageSize={dynamicPageSize}
                  items={members.map((client, index) => ({
                    id: client._id,
                    index,
                    title: client.name,
                    subtitle: client.phone,
                    metric: `${(client.loyaltyPoints || 0).toLocaleString('en-IN')} pts`,
                    statusLabel: client.membershipTier === 'None' ? 'Standard' : client.membershipTier,
                    secondaryBadge:
                      client.walletBalance > 0
                        ? `₹${Math.round(client.walletBalance).toLocaleString('en-IN')}`
                        : `${client.totalVisits || 0} visits`,
                    statusTone:
                      client.membershipTier === 'Platinum' || client.membershipTier === 'Gold'
                        ? 'teal'
                        : 'neutral',
                    domainGroup: client.membershipTier === 'None' ? 'Standard' : client.membershipTier,
                    dateValue: client.lastVisit || client.createdAt,
                  }))}
                  onSelectItem={(item, targetPage) => {
                    const target = members[item.index];
                    setCurrentPage(targetPage);
                    setMembersViewMode('grid');
                    triggerLoyaltyPulse(`member-${item.id}`);
                    if (target) handleToggleAdjustPoints(target);
                  }}
                  onFocusGroup={(groupKey) => {
                    handleTierChange(groupKey === 'Standard' ? 'None' : groupKey);
                    setMembersViewMode('grid');
                  }}
                  onExitAtlas={() => setMembersViewMode('grid')}
                />
              </div>
            ) : membersViewMode === 'grid' && members.length > 0 ? (
              <div ref={loyaltyCanvasRef} className="lg:flex-1 lg:min-h-0 lg:overflow-y-auto overscroll-contain scrollbar-none">
                <SalonZoomCanvas modeKey="loyalty-members-grid">
                <div className="grid grid-cols-1 @[520px]:grid-cols-2 @[860px]:grid-cols-3 gap-3.5 p-3.5 sm:p-4">
                {paginatedMembers.map(client => (
                  <div
                    key={`grid_${client._id}`}
                    className={`p-4 rounded-2xl bg-slate-50/50 dark:bg-slate-900/40 border border-slate-200/80 dark:border-slate-800 hover:border-teal-500/40 transition flex flex-col justify-between gap-3 ${highlightedLoyaltyId === `member-${client._id}` ? 'salon-atlas-target-ring' : ''}`}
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
                </SalonZoomCanvas>
              </div>
            ) : (
            <>
            <div className="hidden md:block overflow-x-auto lg:flex-1 lg:min-h-0 lg:overflow-y-auto overscroll-contain scrollbar-none">
              <table className="w-full text-left border-collapse text-xs">
                <thead className="sticky top-0 z-10 bg-slate-50/95 dark:bg-slate-900/95 backdrop-blur-sm">
                  <tr className="bg-slate-50/70 dark:bg-slate-900/60 border-b border-slate-100 dark:border-slate-800/80 text-slate-500 dark:text-slate-400 font-semibold text-[11px]">
                    <th className="py-2.5 px-3 @[960px]:px-4 text-center align-middle whitespace-nowrap">Client Member</th>
                    <th className="py-2.5 px-2.5 @[960px]:px-4 text-center align-middle whitespace-nowrap">Membership Tier</th>
                    <th className="py-2.5 px-2.5 @[960px]:px-4 text-center align-middle whitespace-nowrap">Loyalty Points</th>
                    <th className="hidden @[680px]:table-cell py-2.5 px-2.5 @[960px]:px-4 text-center align-middle whitespace-nowrap">Prepaid Wallet</th>
                    <th className="hidden @[820px]:table-cell py-2.5 px-2.5 @[960px]:px-4 text-center align-middle whitespace-nowrap">Visits / Spent</th>
                    <th className="py-2.5 pl-2 pr-3 @[960px]:px-4 text-center align-middle whitespace-nowrap">Actions</th>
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
                        <td className="py-2.5 px-3 @[960px]:px-4 text-left align-middle">
                          <div className="font-bold text-slate-900 dark:text-white flex flex-wrap items-center gap-1.5 min-w-0">
                            <span className="break-words leading-snug">{client.name}</span>
                            {client.segment === 'VIP' && (
                              <span className="text-[9.5px] px-1.5 py-0.2 rounded-md bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300 font-bold shrink-0">
                                VIP
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-slate-400 tabular-nums flex items-center gap-1 mt-0.5">
                            <Phone className="w-3 h-3 text-slate-400 shrink-0" />
                            <span className="break-words">{client.phone}</span>
                          </div>
                        </td>

                        <td className="py-2.5 px-2.5 @[960px]:px-4 text-center align-middle">
                          <span
                            className={`inline-flex items-center justify-center gap-1 px-2 py-0.5 rounded-md text-[10.5px] font-semibold ${
                              client.membershipTier === 'Platinum'
                                ? 'bg-purple-50 dark:bg-purple-950/60 text-purple-700 dark:text-purple-300 border border-purple-200/80'
                                : client.membershipTier === 'Gold'
                                ? 'bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border border-amber-200/80'
                                : client.membershipTier === 'Silver'
                                ? 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200/80'
                                : 'bg-slate-50 dark:bg-slate-900 text-slate-400'
                            }`}
                          >
                            <Crown className="w-3 h-3 shrink-0" />
                            <span>{client.membershipTier}</span>
                          </span>
                        </td>

                        <td className="py-2.5 px-2.5 @[960px]:px-4 text-center align-middle tabular-nums font-bold text-slate-900 dark:text-white">
                          <div>
                            <span className="text-amber-600 dark:text-amber-400 font-extrabold">{client.loyaltyPoints || 0}</span>
                            <span className="text-[10px] text-slate-400 font-normal ml-1">pts</span>
                          </div>
                          <div className="text-[10.5px] font-semibold text-emerald-600 dark:text-emerald-400 mt-0.5 @[680px]:hidden">
                            <span className="font-semibold text-slate-500 dark:text-slate-400">Prepaid Wallet:</span> ₹{(client.walletBalance || 0).toLocaleString()}
                          </div>
                          <div className="text-[10.5px] font-normal text-slate-500 dark:text-slate-400 mt-0.5 @[820px]:hidden">
                            <span className="font-semibold text-slate-600 dark:text-slate-300">Visits / Spent:</span> {client.totalVisits || 0} · ₹{(client.totalSpent || 0).toLocaleString()}
                          </div>
                        </td>

                        <td className="hidden @[680px]:table-cell py-2.5 px-2.5 @[960px]:px-4 text-center align-middle tabular-nums text-emerald-600 dark:text-emerald-400 font-bold">
                          ₹{(client.walletBalance || 0).toLocaleString()}
                        </td>

                        <td className="hidden @[820px]:table-cell py-2.5 px-2.5 @[960px]:px-4 text-center align-middle text-slate-600 dark:text-slate-300">
                          <div><span className="font-bold text-slate-900 dark:text-white">{client.totalVisits || 0}</span> visits</div>
                          <div className="text-[11px] text-slate-400 tabular-nums">₹{(client.totalSpent || 0).toLocaleString()} spent</div>
                        </td>

                        <td className="py-2.5 pl-2 pr-3 @[960px]:px-4 text-center align-middle whitespace-nowrap">
                          <div className="inline-flex flex-nowrap items-center justify-center gap-1 whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => handleToggleAdjustPoints(client)}
                              className="px-2 py-1 rounded-lg bg-teal-50 hover:bg-teal-100 dark:bg-teal-950/60 dark:hover:bg-teal-900 border border-teal-200/80 text-teal-700 dark:text-teal-300 font-semibold text-[11px] transition cursor-pointer"
                            >
                              Adjust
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
              {paginatedMembers.length === 0 ? (
                <div className="py-10 text-center text-slate-400">
                  <Award className="w-7 h-7 mx-auto mb-1.5 opacity-30" />
                  <p className="font-semibold text-xs">No client members match your filter.</p>
                </div>
              ) : (
                paginatedMembers.map(client => (
                <div key={client._id} className="p-3.5 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-bold text-sm text-slate-900 dark:text-white whitespace-normal break-words leading-snug">{client.name}</div>
                      <div className="text-xs text-slate-400 tabular-nums">{client.phone}</div>
                    </div>
                    <span className={`px-2 py-0.5 rounded-md text-[10.5px] font-semibold border shrink-0 ${
                      client.membershipTier === 'Platinum'
                        ? 'bg-purple-50 text-purple-700 dark:bg-purple-950/60 dark:text-purple-300 border-purple-200/80'
                        : client.membershipTier === 'Gold'
                        ? 'bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300 border-amber-200/80'
                        : client.membershipTier === 'Silver'
                        ? 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300 border-slate-200/80'
                        : 'bg-slate-50 text-slate-500 dark:bg-slate-900 border-slate-200/80'
                    }`}>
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
                ))
              )}
            </div>
            </>
            )}
          </div>
        </div>
      )}

      {/* ── TAB 2: PACKAGE TEMPLATES ── */}
      {activeTab === 'templates' && (
        templatesViewMode === 'atlas' ? (
          <div ref={loyaltyCanvasRef} className="lg:flex-1 lg:min-h-0 lg:overflow-y-auto overscroll-contain scrollbar-none pb-2 @container">
            <SalonSemanticAtlas
              layoutId="salon-loyalty-templates-atlas"
              domainLabel="Category"
              gridPageSize={dynamicPageSize}
              items={filteredTemplates.map((tmpl, index) => ({
                id: tmpl._id,
                index,
                title: tmpl.name,
                subtitle: `${tmpl.sessionsCount} sessions · ${tmpl.validityDays} days`,
                metric: `₹${Math.round(tmpl.price || 0).toLocaleString('en-IN')}`,
                statusLabel: tmpl.badgeText || tmpl.category,
                secondaryBadge: `${tmpl.sessionsCount} sessions`,
                statusTone: 'teal',
                domainGroup: tmpl.category || 'Packages',
              }))}
              onSelectItem={(item, targetPage) => {
                const target = filteredTemplates[item.index];
                setTemplatesPage(targetPage);
                setTemplatesViewMode('grid');
                triggerLoyaltyPulse(`tpl-${item.id}`);
                if (target) handleOpenEditTemplate(target);
              }}
              onExitAtlas={() => setTemplatesViewMode('grid')}
            />
          </div>
        ) : templatesViewMode === 'table' ? (
          <div className="h-fit max-h-full lg:min-h-0 flex flex-col bg-white dark:bg-[#0f172a] rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-2xs overflow-hidden">
            <div className="overflow-x-auto lg:flex-1 lg:min-h-0 lg:overflow-y-auto overscroll-contain scrollbar-none">
              <table className="w-full text-left border-collapse text-xs">
                <thead className="sticky top-0 z-10 bg-slate-50/95 dark:bg-slate-900/95 backdrop-blur-sm">
                  <tr className="bg-slate-50/70 dark:bg-slate-900/60 border-b border-slate-100 dark:border-slate-800/80 text-slate-500 dark:text-slate-400 font-semibold text-[11px]">
                    <th className="py-2.5 px-3 @[960px]:px-4 text-center align-middle whitespace-nowrap">Package</th>
                    <th className="hidden @[640px]:table-cell py-2.5 px-2.5 @[960px]:px-4 text-center align-middle whitespace-nowrap">Category</th>
                    <th className="hidden @[760px]:table-cell py-2.5 px-2.5 @[960px]:px-4 text-center align-middle whitespace-nowrap">Sessions</th>
                    <th className="hidden @[860px]:table-cell py-2.5 px-2.5 @[960px]:px-4 text-center align-middle whitespace-nowrap">Validity</th>
                    <th className="py-2.5 px-2.5 @[960px]:px-4 text-center align-middle whitespace-nowrap">Fee</th>
                    <th className="py-2.5 pl-2 pr-3 @[960px]:px-4 text-center align-middle whitespace-nowrap">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                  {paginatedTemplates.map(tmpl => (
                    <tr key={`tbl_${tmpl._id}`} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/50 transition">
                      <td className="py-2.5 px-3 @[960px]:px-4 text-left align-middle">
                        <div className="font-bold text-slate-900 dark:text-white break-words leading-snug">{tmpl.name}</div>
                        <div
                          className="text-[11px] text-slate-500 dark:text-slate-400 break-words leading-snug mt-0.5 max-h-14 overflow-y-auto overscroll-contain scrollbar-none"
                          title={tmpl.description}
                        >
                          {tmpl.description}
                        </div>
                        <div className="text-[10.5px] text-slate-500 dark:text-slate-400 break-words leading-snug mt-0.5 @[640px]:hidden">
                          <span className="font-semibold text-slate-600 dark:text-slate-300">Category:</span> {tmpl.badgeText || tmpl.category}
                        </div>
                        <div className="text-[10.5px] text-slate-500 dark:text-slate-400 break-words leading-snug mt-0.5 @[760px]:hidden tabular-nums">
                          <span className="font-semibold text-slate-600 dark:text-slate-300">Sessions:</span> {tmpl.sessionsCount} Treatments
                        </div>
                        <div className="text-[10.5px] text-slate-500 dark:text-slate-400 break-words leading-snug mt-0.5 @[860px]:hidden tabular-nums">
                          <span className="font-semibold text-slate-600 dark:text-slate-300">Validity:</span> {tmpl.validityDays} Days
                        </div>
                      </td>
                      <td className="hidden @[640px]:table-cell py-2.5 px-2.5 @[960px]:px-4 text-center align-middle text-teal-700 dark:text-teal-400 font-medium break-words leading-snug">
                        {tmpl.badgeText || tmpl.category}
                      </td>
                      <td className="hidden @[760px]:table-cell py-2.5 px-2.5 @[960px]:px-4 text-center align-middle font-semibold text-slate-800 dark:text-slate-200 tabular-nums">
                        {tmpl.sessionsCount} Treatments
                      </td>
                      <td className="hidden @[860px]:table-cell py-2.5 px-2.5 @[960px]:px-4 text-center align-middle text-slate-600 dark:text-slate-300 tabular-nums">
                        {tmpl.validityDays} Days
                      </td>
                      <td className="py-2.5 px-2.5 @[960px]:px-4 text-center align-middle tabular-nums">
                        <span className="font-bold text-slate-950 dark:text-white">
                          ₹{tmpl.price.toLocaleString('en-IN')}
                        </span>
                        {tmpl.savingsAmount > 0 && (
                          <span className="text-[10.5px] text-emerald-600 dark:text-emerald-400 block font-medium">
                            Save ₹{tmpl.savingsAmount.toLocaleString('en-IN')}
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 pl-2 pr-3 @[960px]:px-4 text-center align-middle whitespace-nowrap">
                        <div className="inline-flex flex-nowrap items-center justify-center gap-1.5 whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => handleOpenSellPackageForTemplate(tmpl._id)}
                            className="px-2.5 py-1 rounded-lg bg-teal-600 hover:bg-teal-700 text-white font-semibold text-[11px] inline-flex items-center gap-1 transition cursor-pointer"
                          >
                            <Gift className="w-3 h-3" />
                            <span>Sell</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleOpenEditTemplate(tmpl)}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
                            title="Edit package template"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={(e) => handleDeleteTemplate(tmpl._id, tmpl.name, e.currentTarget)}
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
        <div ref={loyaltyCanvasRef} className="lg:flex-1 lg:min-h-0 lg:overflow-y-auto overscroll-contain scrollbar-none pb-2">
        <SalonZoomCanvas modeKey="loyalty-templates-grid">
        <div className="grid gap-4 grid-cols-1 @[520px]:grid-cols-2 @[860px]:grid-cols-3 @[1140px]:grid-cols-4">
          {paginatedTemplates.map(tmpl => (
            <div
              key={tmpl._id}
              className={`p-4 rounded-3xl bg-white dark:bg-[#0f172a] border border-slate-200/80 dark:border-slate-800 shadow-2xs flex flex-col justify-between space-y-3 relative group ${highlightedLoyaltyId === `tpl-${tmpl._id}` ? 'salon-atlas-target-ring' : ''}`}
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <span className="px-2 py-0.5 rounded-md text-[10.5px] font-semibold bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-300 border border-teal-200/80">
                    {tmpl.badgeText || tmpl.category}
                  </span>
                  <div className="flex items-center gap-1 opacity-75 group-hover:opacity-100 transition">
                    <button
                      type="button"
                      onClick={() => handleOpenEditTemplate(tmpl)}
                      className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 transition cursor-pointer"
                      title="Edit package template"
                    >
                      <Edit2 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={(e) => handleDeleteTemplate(tmpl._id, tmpl.name, e.currentTarget)}
                      className="p-1 text-slate-400 hover:text-rose-500 transition cursor-pointer"
                      title="Delete package template"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <h3 className="font-extrabold text-sm text-slate-900 dark:text-white mt-2 leading-tight">
                  {tmpl.name}
                </h3>
                <p
                  className="text-xs text-slate-500 dark:text-slate-400 mt-1 whitespace-normal break-words leading-snug max-h-14 overflow-y-auto overscroll-contain scrollbar-none"
                  title={tmpl.description}
                >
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
                onClick={() => handleOpenSellPackageForTemplate(tmpl._id)}
                className="w-full py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-bold text-xs shadow-2xs flex items-center justify-center gap-1.5 transition cursor-pointer"
              >
                <Gift className="w-3.5 h-3.5" />
                <span>Sell This Package</span>
              </button>
            </div>
          ))}
        </div>
        </SalonZoomCanvas>
        </div>
        )
      )}

      {/* ── TAB 3: ACTIVE CLIENT PACKAGES & PASSES ── */}
      {activeTab === 'active_packages' && (
        <div className="h-fit max-h-full lg:min-h-0 flex flex-col bg-white dark:bg-[#0f172a] rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-2xs overflow-hidden">
          {passesViewMode === 'atlas' && filteredActivePackages.length > 0 ? (
            <div ref={loyaltyCanvasRef} className="p-3.5 sm:p-4 lg:flex-1 lg:min-h-0 lg:overflow-y-auto overscroll-contain scrollbar-none">
              <SalonSemanticAtlas
                layoutId="salon-loyalty-passes-atlas"
                domainLabel="Status"
                gridPageSize={dynamicPageSize}
                items={filteredActivePackages.map((pkg, index) => {
                  const expired = isPassExpired(pkg);
                  const exhausted = pkg.remainingSessions <= 0;
                  const active = !expired && !exhausted;
                  return {
                    id: `${pkg.clientId}-${pkg.packageId}-${index}`,
                    index,
                    title: pkg.clientName,
                    subtitle: [pkg.packageName, pkg.clientPhone].filter(Boolean).join(' · '),
                    metric: `${pkg.remainingSessions}/${pkg.totalSessions} left`,
                    statusLabel: exhausted ? 'Exhausted' : expired ? 'Expired' : 'Active Pass',
                    secondaryBadge: pkg.expiryDate
                      ? `${expired ? 'Expired ' : 'Exp '}${new Date(pkg.expiryDate).toLocaleDateString('en-IN', {
                          day: '2-digit',
                          month: 'short',
                        })}`
                      : undefined,
                    statusTone: active ? 'teal' : expired ? 'amber' : 'neutral',
                    domainGroup: exhausted ? 'Exhausted' : expired ? 'Expired' : 'Active Pass',
                    dateValue: pkg.expiryDate,
                  };
                })}
                onSelectItem={(item, targetPage) => {
                  setPassesPage(targetPage);
                  setPassesViewMode('grid');
                  triggerLoyaltyPulse(`pass-${item.index}`);
                }}
                onFocusGroup={(groupKey) => {
                  setSelectedPassStatus(
                    groupKey === 'Active Pass' ? 'active' : groupKey === 'Expired' ? 'expired' : 'exhausted'
                  );
                  setPassesPage(1);
                  setPassesViewMode('grid');
                }}
                onExitAtlas={() => setPassesViewMode('grid')}
              />
            </div>
          ) : passesViewMode === 'grid' && filteredActivePackages.length > 0 ? (
            <div ref={loyaltyCanvasRef} className="lg:flex-1 lg:min-h-0 lg:overflow-y-auto overscroll-contain scrollbar-none">
              <SalonZoomCanvas modeKey="loyalty-passes-grid">
              <div className="grid grid-cols-1 @[520px]:grid-cols-2 @[860px]:grid-cols-3 gap-3.5 p-3.5 sm:p-4">
              {paginatedActivePackages.map((pkg, idx) => {
                const expired = isPassExpired(pkg);
                const exhausted = pkg.remainingSessions <= 0;
                const active = !expired && !exhausted;
                return (
                <div
                  key={`grid_pass_${pkg.packageId || idx}`}
                  className={`p-4 rounded-2xl bg-slate-50/50 dark:bg-slate-900/40 border border-slate-200/80 dark:border-slate-800 hover:border-teal-500/40 transition flex flex-col justify-between gap-3 ${highlightedLoyaltyId === `pass-${(passesPage - 1) * dynamicPageSize + idx}` ? 'salon-atlas-target-ring' : ''}`}
                >
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="font-bold text-xs text-slate-900 dark:text-white whitespace-normal break-words leading-snug">
                          {pkg.clientName}
                        </div>
                        <div className="text-[11px] text-slate-400 tabular-nums mt-0.5">
                          {pkg.clientPhone}
                        </div>
                      </div>
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded-lg text-[10.5px] font-semibold border shrink-0 ${
                          active
                            ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-200/80 dark:border-emerald-800/80'
                            : expired && !exhausted
                            ? 'bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border-amber-200/80 dark:border-amber-800/80'
                            : 'bg-slate-100 dark:bg-slate-800 text-slate-500 border-slate-200 dark:border-slate-700'
                        }`}
                      >
                        {active ? (
                          <span className="salon-active-shimmer-teal">Active Pass</span>
                        ) : expired && !exhausted ? (
                          'Expired'
                        ) : (
                          'Exhausted'
                        )}
                      </span>
                    </div>

                    <div className="p-2.5 rounded-xl bg-white dark:bg-[#0f172a] border border-slate-200/70 dark:border-slate-800 space-y-1 text-[11px]">
                      <div className="font-semibold text-slate-800 dark:text-slate-200 flex items-start gap-1.5">
                        <Gift className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400 shrink-0 mt-0.5" />
                        <span className="whitespace-normal break-words leading-snug">{pkg.packageName}</span>
                      </div>
                      <div className="flex items-center justify-between text-slate-500 tabular-nums pt-0.5">
                        <span>
                          <strong className="text-teal-600 dark:text-teal-400">{pkg.remainingSessions}</strong> /{' '}
                          {pkg.totalSessions} sessions left
                        </span>
                        <span className={expired && !exhausted ? 'text-amber-600 dark:text-amber-400 font-semibold' : ''}>
                          {pkg.expiryDate ? new Date(pkg.expiryDate).toLocaleDateString('en-IN') : 'No expiry'}
                        </span>
                      </div>
                    </div>
                  </div>

                  {active ? (
                    <button
                      type="button"
                      onClick={(e) => handleRedeemSession(pkg.clientId, pkg.packageId, pkg.clientName, e.currentTarget)}
                      className="w-full py-1.5 rounded-lg bg-teal-600 hover:bg-teal-700 text-white font-semibold text-[11px] transition cursor-pointer"
                    >
                      Redeem Session
                    </button>
                  ) : (
                    <div className="text-center text-[11px] font-medium text-slate-400 py-1">
                      {expired && !exhausted ? 'Validity Expired' : 'All Sessions Used'}
                    </div>
                  )}
                </div>
                );
              })}
              </div>
              </SalonZoomCanvas>
            </div>
          ) : (
          <>
          <div className="hidden md:block overflow-x-auto lg:flex-1 lg:min-h-0 lg:overflow-y-auto overscroll-contain scrollbar-none">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="sticky top-0 z-10 bg-slate-50/95 dark:bg-slate-900/95 backdrop-blur-sm">
                <tr className="border-b border-slate-100 dark:border-slate-800/80 bg-slate-50/70 dark:bg-slate-900/60 text-slate-500 dark:text-slate-400 font-semibold text-[11px]">
                  <th className="py-2.5 px-3 @[960px]:px-4 text-center align-middle whitespace-nowrap">Client</th>
                  <th className="py-2.5 px-2.5 @[960px]:px-4 text-center align-middle whitespace-nowrap">Enrolled Package</th>
                  <th className="py-2.5 px-2.5 @[960px]:px-4 text-center align-middle whitespace-nowrap">Sessions Remaining</th>
                  <th className="hidden @[820px]:table-cell py-2.5 px-2.5 @[960px]:px-4 text-center align-middle whitespace-nowrap">Expiry Date</th>
                  <th className="hidden @[680px]:table-cell py-2.5 px-2.5 @[960px]:px-4 text-center align-middle whitespace-nowrap">Status</th>
                  <th className="py-2.5 pl-2 pr-3 @[960px]:px-4 text-center align-middle whitespace-nowrap">Action</th>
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
                  paginatedActivePackages.map((pkg, idx) => {
                    const expired = isPassExpired(pkg);
                    const exhausted = pkg.remainingSessions <= 0;
                    const active = !expired && !exhausted;
                    return (
                    <tr key={pkg.packageId || idx} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/50 transition">
                      <td className="py-2.5 px-3 @[960px]:px-4 text-left align-middle">
                        <div className="font-bold text-slate-900 dark:text-white break-words leading-snug">{pkg.clientName}</div>
                        <div className="text-[11px] text-slate-400 tabular-nums mt-0.5 break-words">{pkg.clientPhone}</div>
                      </td>

                      <td className="py-2.5 px-2.5 @[960px]:px-4 text-center align-middle">
                        <div className="font-semibold text-slate-800 dark:text-slate-200 inline-flex items-start justify-center gap-1.5 min-w-0">
                          <Gift className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400 shrink-0 mt-0.5" />
                          <span className="break-words leading-snug min-w-0">{pkg.packageName}</span>
                        </div>
                      </td>

                      <td className="py-2.5 px-2.5 @[960px]:px-4 text-center align-middle tabular-nums">
                        <div className="inline-flex flex-wrap items-baseline justify-center gap-1">
                          <span className="font-extrabold text-sm text-teal-600 dark:text-teal-400">
                            {pkg.remainingSessions}
                          </span>
                          <span className="text-slate-400">/ {pkg.totalSessions} left</span>
                        </div>
                        <div className="text-[10.5px] text-slate-500 dark:text-slate-400 mt-0.5 @[820px]:hidden">
                          <span className="font-semibold text-slate-600 dark:text-slate-300">Expiry Date:</span>{' '}
                          {pkg.expiryDate ? new Date(pkg.expiryDate).toLocaleDateString('en-IN') : 'No expiry'}
                        </div>
                        <div className="text-[10.5px] text-slate-500 dark:text-slate-400 mt-0.5 @[680px]:hidden">
                          <span className="font-semibold text-slate-600 dark:text-slate-300">Status:</span>{' '}
                          {active ? 'Active Pass' : expired ? 'Expired' : 'Exhausted'}
                        </div>
                      </td>

                      <td className={`hidden @[820px]:table-cell py-2.5 px-2.5 @[960px]:px-4 text-center align-middle tabular-nums ${expired && !exhausted ? 'text-amber-600 dark:text-amber-400 font-semibold' : 'text-slate-600 dark:text-slate-300'}`}>
                        {pkg.expiryDate ? new Date(pkg.expiryDate).toLocaleDateString('en-IN') : 'No expiry'}
                      </td>

                      <td className="hidden @[680px]:table-cell py-2.5 px-2.5 @[960px]:px-4 text-center align-middle">
                        <span
                          className={`inline-flex items-center justify-center gap-1 px-2 py-0.5 rounded-md text-[10.5px] font-semibold ${
                            active
                              ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200/80'
                              : expired && !exhausted
                              ? 'bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border border-amber-200/80'
                              : 'bg-slate-100 dark:bg-slate-800 text-slate-400'
                          }`}
                        >
                          {active ? (
                            <span className="salon-active-shimmer-teal">Active Pass</span>
                          ) : expired && !exhausted ? (
                            'Expired'
                          ) : (
                            'Exhausted'
                          )}
                        </span>
                      </td>

                      <td className="py-2.5 pl-2 pr-3 @[960px]:px-4 text-center align-middle whitespace-nowrap">
                        {active ? (
                          <button
                            type="button"
                            onClick={(e) => handleRedeemSession(pkg.clientId, pkg.packageId, pkg.clientName, e.currentTarget)}
                            className="px-2.5 py-1 rounded-lg bg-teal-600 hover:bg-teal-700 text-white font-bold text-[11px] transition shadow-2xs cursor-pointer"
                          >
                            Redeem Session
                          </button>
                        ) : (
                          <span className="text-slate-400 text-xs">{expired && !exhausted ? 'Expired' : 'Completed'}</span>
                        )}
                      </td>
                    </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* Mobile View for Active Packages */}
          <div className="md:hidden divide-y divide-slate-100 dark:divide-slate-800/80">
            {paginatedActivePackages.length === 0 ? (
              <div className="py-10 text-center text-slate-400">
                <Layers className="w-7 h-7 mx-auto mb-1.5 opacity-30" />
                <p className="font-semibold text-xs">No matching package enrollments found</p>
              </div>
            ) : (
              paginatedActivePackages.map((pkg, idx) => {
                const expired = isPassExpired(pkg);
                const exhausted = pkg.remainingSessions <= 0;
                const active = !expired && !exhausted;
                return (
                <div key={pkg.packageId || idx} className="p-3.5 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <div className="font-bold text-sm text-slate-900 dark:text-white whitespace-normal break-words leading-snug">{pkg.clientName}</div>
                    <span className="font-bold tabular-nums text-teal-600 text-xs shrink-0">
                      {pkg.remainingSessions} / {pkg.totalSessions} left
                    </span>
                  </div>
                  <div className="text-xs text-slate-600 dark:text-slate-300 whitespace-normal break-words leading-snug">{pkg.packageName}</div>
                  <div className="flex items-center justify-between pt-1">
                    <span className={`text-[11px] tabular-nums ${expired && !exhausted ? 'text-amber-600 font-semibold' : 'text-slate-400'}`}>
                      {expired && !exhausted ? 'Expired: ' : 'Expires: '}
                      {pkg.expiryDate ? new Date(pkg.expiryDate).toLocaleDateString('en-IN') : 'N/A'}
                    </span>
                    {active && (
                      <button
                        type="button"
                        onClick={(e) => handleRedeemSession(pkg.clientId, pkg.packageId, pkg.clientName, e.currentTarget)}
                        className="px-3 py-1 rounded-lg bg-teal-600 text-white font-bold text-xs cursor-pointer"
                      >
                        Redeem 1 Session
                      </button>
                    )}
                  </div>
                </div>
                );
              })
            )}
          </div>
          </>
          )}
        </div>
      )}
      </div>

      <SalonSplitInspector
        isOpen={isLoyaltyInspectorOpen}
        panelKey={loyaltyPanelKey}
        onClose={closeAllLoyaltyInspectors}
        surface="slate"
        size={isCreateTemplateModalOpen ? 'standard' : 'compact'}
        ariaLabel="Loyalty Inspector"
      >
      {/* ── Modal: Adjust Points ── */}
      {isAdjustPointsModalOpen && selectedClient && (
        <div className="flex flex-col flex-initial min-h-0 max-h-full overflow-hidden">
          <div className="px-4 py-3.5 flex items-center justify-between shrink-0">
            <div className="flex items-center gap-2 min-w-0">
              <Sparkles className="w-4 h-4 text-amber-500 shrink-0" />
              <h3 className="font-bold text-sm text-slate-900 dark:text-white truncate">Adjust Loyalty Points</h3>
            </div>
            <button
              type="button"
              onClick={closeAllLoyaltyInspectors}
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-white/70 dark:hover:bg-white/[0.08] cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <SalonPagedForm
            resetKey={`adjust-points-${selectedClient._id}-${isAdjustPointsModalOpen}`}
            onSubmit={handleAdjustPoints}
            onCancel={closeAllLoyaltyInspectors}
            submitLabel="Update Balance"
            submittingLabel="Updating..."
            isSubmitting={submitting}
            footerClassName="!bg-transparent !border-t-0"
            blocks={[
              {
                id: 'points-client-card',
                content: (
                  <div className="p-3 rounded-2xl bg-white/75 dark:bg-white/[0.05] border border-slate-200/80 dark:border-white/10 text-xs">
                    <div className="font-bold text-slate-900 dark:text-white">{selectedClient.name}</div>
                    <div className="text-slate-400 tabular-nums text-[11px]">{selectedClient.phone}</div>
                    <div className="mt-1 text-amber-600 dark:text-amber-400 font-bold">
                      Current Balance: {selectedClient.loyaltyPoints || 0} pts
                    </div>
                  </div>
                ),
              },
              {
                id: 'points-action',
                content: (
                  <div className="flex items-center gap-2 text-xs">
                    <button
                      type="button"
                      onClick={() => setPointsAction('credit')}
                      className={`flex-1 py-1.5 rounded-xl font-bold transition cursor-pointer ${
                        pointsAction === 'credit'
                          ? 'bg-emerald-600 text-white shadow-2xs'
                          : 'bg-white/75 dark:bg-white/[0.06] border border-slate-200/80 dark:border-white/10 text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      + Credit (Add)
                    </button>
                    <button
                      type="button"
                      onClick={() => setPointsAction('debit')}
                      className={`flex-1 py-1.5 rounded-xl font-bold transition cursor-pointer ${
                        pointsAction === 'debit'
                          ? 'bg-rose-600 text-white shadow-2xs'
                          : 'bg-white/75 dark:bg-white/[0.06] border border-slate-200/80 dark:border-white/10 text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      - Debit (Redeem)
                    </button>
                  </div>
                ),
              },
              {
                id: 'points-amount-reason',
                content: (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                        Points Amount *
                      </label>
                      <input
                        type="number"
                        min="1"
                        required
                        value={pointsAmount}
                        onChange={e => setPointsAmount(Number(e.target.value))}
                        className="w-full px-3 py-2 rounded-xl bg-white/82 focus:bg-white dark:bg-white/[0.06] dark:focus:bg-white/[0.1] border border-slate-200/85 dark:border-white/10 tabular-nums font-bold text-xs text-slate-900 dark:text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                        Audit Reason / Note *
                      </label>
                      <input
                        type="text"
                        required
                        value={pointsReason}
                        onChange={e => setPointsReason(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl bg-white/82 focus:bg-white dark:bg-white/[0.06] dark:focus:bg-white/[0.1] border border-slate-200/85 dark:border-white/10 text-xs text-slate-900 dark:text-white"
                      />
                    </div>
                  </div>
                ),
              },
            ] satisfies SalonPagedFormBlock[]}
          />
        </div>
      )}

      {/* ── Modal: Upgrade / Change Membership Tier ── */}
      {isTierModalOpen && selectedClient && (
        <div className="flex flex-col flex-initial min-h-0 max-h-full overflow-hidden">
          <div className="px-4 py-3.5 flex items-center justify-between shrink-0">
            <div className="flex items-center gap-2 min-w-0">
              <Crown className="w-4 h-4 text-purple-500 shrink-0" />
              <h3 className="font-bold text-sm text-slate-900 dark:text-white truncate">Assign Membership Tier</h3>
            </div>
            <button
              type="button"
              onClick={closeAllLoyaltyInspectors}
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-white/70 dark:hover:bg-white/[0.08] cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <SalonPagedForm
            resetKey={`tier-${selectedClient._id}-${isTierModalOpen}`}
            onSubmit={handleUpdateTier}
            onCancel={closeAllLoyaltyInspectors}
            submitLabel="Save Tier"
            submittingLabel="Saving..."
            isSubmitting={submitting}
            submitButtonClassName="px-4 py-1.5 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
            footerClassName="!bg-transparent !border-t-0"
            blocks={[
              {
                id: 'tier-client',
                content: (
                  <div className="p-3 rounded-2xl bg-white/75 dark:bg-white/[0.05] border border-slate-200/80 dark:border-white/10 text-xs">
                    <div className="font-bold text-slate-900 dark:text-white">{selectedClient.name}</div>
                    <div className="text-slate-400 tabular-nums text-[11px]">{selectedClient.phone}</div>
                  </div>
                ),
              },
              {
                id: 'tier-select',
                content: (
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                      Select Membership Tier
                    </label>
                    <SalonSelect
                      value={newTier}
                      onChange={e => setNewTier(e.target.value as 'Platinum' | 'Gold' | 'Silver' | 'None')}
                      className="w-full px-3 py-2 rounded-xl bg-white/82 focus:bg-white dark:bg-white/[0.06] dark:focus:bg-white/[0.1] border border-slate-200/85 dark:border-white/10 text-slate-900 dark:text-white font-bold text-xs cursor-pointer"
                    >
                      <option value="Platinum">Platinum Tier (25% discount, complimentary valet)</option>
                      <option value="Gold">Gold Tier (Priority bookings, 15% discount, free blowout)</option>
                      <option value="Silver">Silver Tier (10% discount on retail products)</option>
                      <option value="None">Standard / Non-member</option>
                    </SalonSelect>
                  </div>
                ),
              },
            ] satisfies SalonPagedFormBlock[]}
          />
        </div>
      )}

      {/* ── Modal: Create Package Template ── */}
      {isCreateTemplateModalOpen && (
        <div className="flex flex-col flex-initial min-h-0 max-h-full overflow-hidden">
          <div className="px-4 py-3.5 flex items-center justify-between shrink-0">
            <div className="flex items-center gap-2 min-w-0">
              <Gift className="w-4 h-4 text-teal-600 dark:text-teal-400 shrink-0" />
              <h3 className="font-bold text-sm text-slate-900 dark:text-white truncate">
                {editingTemplate ? 'Edit Package Pass' : 'Create Reusable Package Pass'}
              </h3>
            </div>
            <button
              type="button"
              onClick={closeAllLoyaltyInspectors}
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-white/70 dark:hover:bg-white/[0.08] cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <SalonPagedForm
            resetKey={`create-tpl-${isCreateTemplateModalOpen}-${editingTemplate?._id || 'new'}`}
            onSubmit={handleSaveTemplate}
            onCancel={closeAllLoyaltyInspectors}
            submitLabel={editingTemplate ? 'Save Changes' : 'Create Package'}
            submittingLabel={editingTemplate ? 'Saving...' : 'Creating...'}
            isSubmitting={submitting}
            footerClassName="!bg-transparent !border-t-0"
            blocks={[
              {
                id: 'tpl-name',
                content: (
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
                      className="w-full px-3 py-2 rounded-xl bg-white/82 focus:bg-white dark:bg-white/[0.06] dark:focus:bg-white/[0.1] border border-slate-200/85 dark:border-white/10 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-slate-400"
                    />
                  </div>
                ),
              },
              {
                id: 'tpl-category-badge',
                content: (
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                        Category
                      </label>
                      <SalonSelect
                        value={templateForm.category}
                        onChange={e => setTemplateForm({ ...templateForm, category: e.target.value })}
                        className="w-full px-2.5 py-2 rounded-xl bg-white/82 focus:bg-white dark:bg-white/[0.06] dark:focus:bg-white/[0.1] border border-slate-200/85 dark:border-white/10 text-xs text-slate-900 dark:text-white cursor-pointer"
                      >
                        <option value="Hair Therapy">Hair Therapy</option>
                        <option value="Bridal & Wellness">Bridal &amp; Wellness</option>
                        <option value="Men's Grooming">Men&apos;s Grooming</option>
                        <option value="Spa & Aesthetics">Spa &amp; Aesthetics</option>
                      </SalonSelect>
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                        Callout Label
                      </label>
                      <input
                        type="text"
                        placeholder="e.g. Popular Pass"
                        value={templateForm.badgeText}
                        onChange={e => setTemplateForm({ ...templateForm, badgeText: e.target.value })}
                        className="w-full px-3 py-2 rounded-xl bg-white/82 focus:bg-white dark:bg-white/[0.06] dark:focus:bg-white/[0.1] border border-slate-200/85 dark:border-white/10 text-xs text-slate-900 dark:text-white"
                      />
                    </div>
                  </div>
                ),
              },
              {
                id: 'tpl-sessions-validity',
                content: (
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                        Sessions Included
                      </label>
                      <input
                        type="number"
                        min="1"
                        value={templateForm.sessionsCount}
                        onChange={e => setTemplateForm({ ...templateForm, sessionsCount: Number(e.target.value) })}
                        className="w-full px-3 py-2 rounded-xl bg-white/82 focus:bg-white dark:bg-white/[0.06] dark:focus:bg-white/[0.1] border border-slate-200/85 dark:border-white/10 tabular-nums text-xs text-slate-900 dark:text-white"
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
                        className="w-full px-3 py-2 rounded-xl bg-white/82 focus:bg-white dark:bg-white/[0.06] dark:focus:bg-white/[0.1] border border-slate-200/85 dark:border-white/10 tabular-nums text-xs text-slate-900 dark:text-white"
                      />
                    </div>
                  </div>
                ),
              },
              {
                id: 'tpl-pricing',
                content: (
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
                        className="w-full px-3 py-2 rounded-xl bg-white/82 focus:bg-white dark:bg-white/[0.06] dark:focus:bg-white/[0.1] border border-slate-200/85 dark:border-white/10 tabular-nums font-bold text-xs text-teal-600 dark:text-teal-400"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                        Retail Value (₹)
                      </label>
                      <input
                        type="number"
                        value={templateForm.originalValue}
                        onChange={e => setTemplateForm({ ...templateForm, originalValue: Number(e.target.value) })}
                        className="w-full px-3 py-2 rounded-xl bg-white/82 focus:bg-white dark:bg-white/[0.06] dark:focus:bg-white/[0.1] border border-slate-200/85 dark:border-white/10 tabular-nums text-xs text-slate-900 dark:text-white"
                      />
                    </div>
                  </div>
                ),
              },
              {
                id: 'tpl-service',
                content: (
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                      Primary Service
                    </label>
                    <SalonSelect
                      value={templateForm.serviceName}
                      onChange={e => setTemplateForm({ ...templateForm, serviceName: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl bg-white/82 focus:bg-white dark:bg-white/[0.06] dark:focus:bg-white/[0.1] border border-slate-200/85 dark:border-white/10 text-xs text-slate-900 dark:text-white cursor-pointer"
                    >
                      <option value="">Select treatment</option>
                      {templateForm.serviceName &&
                        !serviceOptions.some(s => s.name === templateForm.serviceName) && (
                          <option value={templateForm.serviceName}>{templateForm.serviceName}</option>
                        )}
                      {serviceOptions.map(s => (
                        <option key={s._id} value={s.name}>
                          {s.name} · ₹{s.price}
                        </option>
                      ))}
                    </SalonSelect>
                  </div>
                ),
              },
              {
                id: 'tpl-description',
                content: (
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                      Package Description
                    </label>
                    <textarea
                      rows={2}
                      value={templateForm.description}
                      onChange={e => setTemplateForm({ ...templateForm, description: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl bg-white/82 focus:bg-white dark:bg-white/[0.06] dark:focus:bg-white/[0.1] border border-slate-200/85 dark:border-white/10 text-xs text-slate-900 dark:text-white resize-none"
                    />
                  </div>
                ),
              },
            ] satisfies SalonPagedFormBlock[]}
          />
        </div>
      )}

      {/* ── Modal: Sell Package to Client ── */}
      {isSellPackageModalOpen && (
        <div className="flex flex-col flex-initial min-h-0 max-h-full overflow-hidden">
          <div className="px-4 py-3.5 flex items-center justify-between shrink-0">
            <div className="flex items-center gap-2 min-w-0">
              <Gift className="w-4 h-4 text-amber-500 shrink-0" />
              <h3 className="font-bold text-sm text-slate-900 dark:text-white truncate">Enroll Client in Package Pass</h3>
            </div>
            <button
              type="button"
              onClick={closeAllLoyaltyInspectors}
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-white/70 dark:hover:bg-white/[0.08] cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <SalonPagedForm
            resetKey={`sell-pkg-${isSellPackageModalOpen}`}
            onSubmit={handleSellPackage}
            onCancel={closeAllLoyaltyInspectors}
            submitLabel="Confirm Enrollment"
            submittingLabel="Enrolling..."
            isSubmitting={submitting}
            footerClassName="!bg-transparent !border-t-0"
            blocks={[
              {
                id: 'sell-client',
                content: (
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                      Select Client *
                    </label>
                    <SalonSelect
                      required
                      value={sellForm.clientId}
                      onChange={e => setSellForm({ ...sellForm, clientId: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl bg-white/82 focus:bg-white dark:bg-white/[0.06] dark:focus:bg-white/[0.1] border border-slate-200/85 dark:border-white/10 text-xs text-slate-900 dark:text-white cursor-pointer font-bold"
                    >
                      <option value="">Choose Client</option>
                      {(allClientsForEnroll.length > 0 ? allClientsForEnroll : members).map(m => (
                        <option key={m._id} value={m._id}>
                          {m.name} ({m.phone}) · {m.membershipTier} Tier
                        </option>
                      ))}
                    </SalonSelect>
                  </div>
                ),
              },
              {
                id: 'sell-template',
                content: (
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                      Select Package Template *
                    </label>
                    <SalonSelect
                      required
                      value={sellForm.templateId}
                      onChange={e => setSellForm({ ...sellForm, templateId: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl bg-white/82 focus:bg-white dark:bg-white/[0.06] dark:focus:bg-white/[0.1] border border-slate-200/85 dark:border-white/10 text-xs text-slate-900 dark:text-white cursor-pointer font-bold"
                    >
                      <option value="">Choose Package Definition</option>
                      {templates.map(t => (
                        <option key={t._id} value={t._id}>
                          {t.name} (₹{t.price.toLocaleString('en-IN')} · {t.sessionsCount} Sessions · {t.validityDays}d)
                        </option>
                      ))}
                    </SalonSelect>
                  </div>
                ),
              },
              {
                id: 'sell-payment-mode',
                content: (
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                      Payment Mode (Generates Invoice &amp; Points)
                    </label>
                    <SalonSelect
                      value={sellForm.paymentMethod}
                      onChange={e =>
                        setSellForm({
                          ...sellForm,
                          paymentMethod: e.target.value as 'UPI' | 'Cash' | 'Card' | 'Wallet' | 'Complimentary',
                        })
                      }
                      className="w-full px-3 py-2 rounded-xl bg-white/82 focus:bg-white dark:bg-white/[0.06] dark:focus:bg-white/[0.1] border border-slate-200/85 dark:border-white/10 text-xs text-slate-900 dark:text-white cursor-pointer font-semibold"
                    >
                      <option value="UPI">UPI / QR Payment</option>
                      <option value="Card">Debit / Credit Card</option>
                      <option value="Cash">Cash Counter</option>
                      <option value="Wallet">Deduct from Client Wallet</option>
                      <option value="Complimentary">Complimentary Gift (₹0 Invoice)</option>
                    </SalonSelect>
                  </div>
                ),
              },
            ] satisfies SalonPagedFormBlock[]}
          />
        </div>
      )}
      </SalonSplitInspector>

      <SalonConfirmDialog
        open={Boolean(confirmAction)}
        title={
          confirmAction?.kind === 'redeem'
            ? 'Redeem Package Session'
            : 'Delete Package Template'
        }
        description={
          confirmAction?.kind === 'redeem'
            ? `Redeem 1 treatment session from ${confirmAction.clientName || 'this client'}'s pass?`
            : `Delete package template${confirmAction?.templateName ? ` "${confirmAction.templateName}"` : ''}? Active client passes issued earlier remain valid.`
        }
        confirmLabel={confirmAction?.kind === 'redeem' ? 'Redeem Session' : 'Delete Template'}
        tone={confirmAction?.kind === 'delete-template' ? 'danger' : 'primary'}
        isBusy={isConfirmPending}
        anchorEl={confirmAction?.anchorEl ?? null}
        onCancel={() => setConfirmAction(null)}
        onConfirm={handleExecuteConfirmAction}
      />

      <SalonNoticeToast
        notice={notice}
        onDismiss={() => setNotice(null)}
      />
      </div>
      </MotionConfig>
    </div>
  );
};

