'use client';

import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { MotionConfig } from 'framer-motion';
import { SalonSegmentedControl } from '../shared/SalonSegmentedControl';
import { TahoeSwitch } from '@/components/shared/TahoeSwitch';
import {
  SALON_MOBILE_CARD_GRID_CLASS,
  SALON_STANDARD_GRID_BREAKPOINTS,
  SALON_STANDARD_GRID_COLS_CLASS,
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
  ClipboardList,
  FileCheck2,
  AlertTriangle,
  Clock,
  Plus,
  RefreshCw,
  Send,
  QrCode,
  ListChecks,
  CheckCircle2,
  XCircle,
  ShieldCheck,
  ArrowRight,
  Trash2,
  Edit2,
  PanelLeftClose,
  X,
  List,
  LayoutGrid,
} from 'lucide-react';
import { Tenant } from '@/types';
import {
  SalonFormTemplate,
  SalonFormSubmission,
  SalonFormsStats
} from '@/types/salon';
import { apiClient } from '@/lib/api';
import { FillFormModal } from './FillFormModal';
import { ViewSubmissionModal } from './ViewSubmissionModal';
import { DispatchWhatsAppModal } from './DispatchWhatsAppModal';
import { FormQrModal } from './FormQrModal';
import { isPhoneOrTabletDevice } from './SalonLandscapeSignaturePad';
import { SalonSplitInspector } from '../shared/SalonSplitInspector';
import { SalonKpiStrip, SalonKpiCard } from '../shared/SalonKpiStrip';
import {
  MicroCapsuleBars,
  MicroGradientRing,
  MicroProportionalTrack,
  MicroStepDots
} from '@/components/widgets/SalonBentoCharts';
import { SalonPagedForm, SalonPagedFormBlock } from '../shared/SalonPagedForm';
import { SalonSelect } from '../shared/SalonSelect';
import { SalonConfirmDialog, SalonNoticeToast } from '../shared/SalonConfirmPopover';

interface SalonFormsViewProps {
  tenant: Tenant | null;
  isDarkMode: boolean;
  onNavigateToChats?: () => void;
  onNavigateToSchedule?: () => void;
  showKpiWidgets?: boolean;
}

const FORMS_LEFT_RAIL_STORAGE_KEY = 'salon_forms_left_rail_open';

export const SalonFormsView: React.FC<SalonFormsViewProps> = ({
  tenant,
  isDarkMode,
  onNavigateToChats,
  onNavigateToSchedule,
  showKpiWidgets = true,
}) => {
  const [activeTab, setActiveTab] = useState<'submissions' | 'templates' | 'allergies'>('submissions');
  const [templates, setTemplates] = useState<SalonFormTemplate[]>([]);
  const [submissions, setSubmissions] = useState<SalonFormSubmission[]>([]);
  const [stats, setStats] = useState<SalonFormsStats>({
    totalTemplates: 0,
    totalSubmissions: 0,
    signedToday: 0,
    pendingSignature: 0,
    flaggedAllergies: 0
  });

  const [loading, setLoading] = useState(true);
  const [deleteTargetSub, setDeleteTargetSub] = useState<{
    id: string;
    anchorEl: HTMLElement | null;
  } | null>(null);
  const [deleteTargetTpl, setDeleteTargetTpl] = useState<{
    id: string;
    title: string;
    anchorEl: HTMLElement | null;
  } | null>(null);
  const [isDeletingSub, setIsDeletingSub] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedSearchQuery, setDebouncedSearchQuery] = useState('');
  const [selectedStatus, setSelectedStatus] = useState<'all' | 'signed' | 'pending' | 'flagged'>('all');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [viewMode, setViewMode] = useState<SalonViewMode>('grid');
  const [submissionsPage, setSubmissionsPage] = useState<number>(1);
  const [templatesPage, setTemplatesPage] = useState<number>(1);
  const [allergiesPage, setAllergiesPage] = useState<number>(1);
  const [openFilterSections, setOpenFilterSections] = useState({
    status: true,
    category: false,
    templateCategory: true,
  });

  useEffect(() => {
    const trimmed = searchQuery.trim();
    if (!trimmed) {
      setDebouncedSearchQuery('');
      return;
    }
    const timer = window.setTimeout(() => {
      setDebouncedSearchQuery(trimmed);
    }, 220);
    return () => window.clearTimeout(timer);
  }, [searchQuery]);

  const handleStatusFilterChange = (nextStatus: 'all' | 'signed' | 'pending' | 'flagged') => {
    setSelectedStatus(nextStatus);
    setSubmissionsPage(1);
    setTemplatesPage(1);
    setAllergiesPage(1);
  };

  const handleCategoryFilterChange = (nextCat: string) => {
    setSelectedCategory(nextCat);
    setSubmissionsPage(1);
    setTemplatesPage(1);
    setAllergiesPage(1);
  };

  const handleSearchChange = (q: string) => {
    setSearchQuery(q);
    setSubmissionsPage(1);
    setTemplatesPage(1);
    setAllergiesPage(1);
  };

  const handleTabChange = (nextTab: 'submissions' | 'templates' | 'allergies') => {
    setActiveTab(nextTab);
    setSubmissionsPage(1);
    setTemplatesPage(1);
    setAllergiesPage(1);
  };

  const filteredTemplates = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return templates.filter((tpl) => {
      if (selectedCategory !== 'all' && tpl.category !== selectedCategory) return false;
      if (!q) return true;
      return (
        tpl.title.toLowerCase().includes(q) ||
        tpl.description.toLowerCase().includes(q) ||
        tpl.category.toLowerCase().includes(q) ||
        tpl.requiredForServices?.some((srv) => srv.toLowerCase().includes(q))
      );
    });
  }, [templates, selectedCategory, searchQuery]);

  const flaggedSubmissions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return submissions.filter((s) => {
      if (!s.hasAllergies) return false;
      if (selectedCategory !== 'all' && s.category !== selectedCategory) return false;
      if (!q) return true;
      return (
        s.clientName.toLowerCase().includes(q) ||
        s.clientPhone.toLowerCase().includes(q) ||
        s.formTitle.toLowerCase().includes(q) ||
        s.stylistName.toLowerCase().includes(q) ||
        s.allergyDetails?.some((detail) => detail.toLowerCase().includes(q))
      );
    });
  }, [submissions, selectedCategory, searchQuery]);

  // Modals / Split Inspector
  const [isMobileOrTablet, setIsMobileOrTablet] = useState<boolean>(() => isPhoneOrTabletDevice());
  useEffect(() => {
    const syncDevice = () => setIsMobileOrTablet(isPhoneOrTabletDevice());
    syncDevice();
    window.addEventListener('resize', syncDevice);
    return () => window.removeEventListener('resize', syncDevice);
  }, []);

  const [activeFillTemplate, setActiveFillTemplate] = useState<SalonFormTemplate | null>(null);
  const [isNewFormOpen, setIsNewFormOpen] = useState(false);
  const [activeDispatchTemplate, setActiveDispatchTemplate] = useState<SalonFormTemplate | null>(null);
  const [activeQrTemplate, setActiveQrTemplate] = useState<SalonFormTemplate | null>(null);
  const [activeViewSubmission, setActiveViewSubmission] = useState<SalonFormSubmission | null>(null);
  const [isCreateTemplateOpen, setIsCreateTemplateOpen] = useState(false);
  const [editingTemplate, setEditingTemplate] = useState<SalonFormTemplate | null>(null);
  const [isCreatingTemplate, setIsCreatingTemplate] = useState(false);
  const [templateDraft, setTemplateDraft] = useState({
    title: '',
    category: 'Chemical & Color',
    estimatedMinutes: 3,
    requiresPatchTest: false,
    description: '',
    fields: [
      { id: 'f_1', label: 'Any known skin, scalp, or product allergies?', type: 'boolean' as 'boolean' | 'text' | 'select', required: true, isAllergyTrigger: true, options: '' },
      { id: 'f_2', label: 'Recent chemical / color treatments in last 6 months', type: 'text' as 'boolean' | 'text' | 'select', required: false, isAllergyTrigger: false, options: '' },
    ],
  });
  const [toastMsg, setToastMsg] = useState<{ message: string; tone: 'info' | 'success' | 'error' } | null>(null);

  const closeAllFormInspectors = () => {
    setActiveFillTemplate(null);
    setIsNewFormOpen(false);
    setActiveDispatchTemplate(null);
    setActiveQrTemplate(null);
    setActiveViewSubmission(null);
    setIsCreateTemplateOpen(false);
    setEditingTemplate(null);
  };

  const handleToggleNewForm = () => {
    const next = !(isNewFormOpen && !activeDispatchTemplate);
    closeAllFormInspectors();
    setIsNewFormOpen(next);
  };

  const handleToggleCreateTemplate = () => {
    const next = !(isCreateTemplateOpen && !editingTemplate);
    closeAllFormInspectors();
    if (next) {
      setTemplateDraft({
        title: '',
        category: 'Chemical & Color',
        estimatedMinutes: 3,
        requiresPatchTest: false,
        description: '',
        fields: [
          { id: 'f_1', label: 'Any known skin, scalp, or product allergies?', type: 'boolean', required: true, isAllergyTrigger: true, options: '' },
          { id: 'f_2', label: 'Recent chemical / color treatments in last 6 months', type: 'text', required: false, isAllergyTrigger: false, options: '' },
        ],
      });
    }
    setIsCreateTemplateOpen(next);
  };

  const handleOpenEditTemplate = (tpl: SalonFormTemplate) => {
    if (editingTemplate?._id === tpl._id && isCreateTemplateOpen) {
      closeAllFormInspectors();
      return;
    }
    closeAllFormInspectors();
    setEditingTemplate(tpl);
    setTemplateDraft({
      title: tpl.title,
      category: tpl.category || 'Chemical & Color',
      estimatedMinutes: tpl.estimatedMinutes || 3,
      requiresPatchTest: Boolean(tpl.requiresPatchTest),
      description: tpl.description || '',
      fields:
        tpl.fields && tpl.fields.length > 0
          ? tpl.fields.map((f) => ({
              id: f.id,
              label: f.label,
              type: (['boolean', 'text', 'select'].includes(f.type) ? f.type : 'text') as 'boolean' | 'text' | 'select',
              required: Boolean(f.required),
              isAllergyTrigger: Boolean(f.isAllergyTrigger),
              options: Array.isArray(f.options) ? f.options.join(', ') : '',
            }))
          : [
              { id: 'f_1', label: 'Any known skin, scalp, or product allergies?', type: 'boolean', required: true, isAllergyTrigger: true, options: '' },
            ],
    });
    setIsCreateTemplateOpen(true);
  };

  const handleToggleFillTemplate = (tpl: SalonFormTemplate) => {
    if (activeFillTemplate?._id === tpl._id) {
      closeAllFormInspectors();
      return;
    }
    closeAllFormInspectors();
    setActiveFillTemplate(tpl);
  };

  const handleToggleViewSubmission = (sub: SalonFormSubmission) => {
    if (activeViewSubmission?._id === sub._id) {
      closeAllFormInspectors();
      return;
    }
    closeAllFormInspectors();
    setActiveViewSubmission(sub);
  };

  const handleToggleDispatchTemplate = (tpl: SalonFormTemplate) => {
    if (activeDispatchTemplate?._id === tpl._id) {
      closeAllFormInspectors();
      return;
    }
    closeAllFormInspectors();
    setActiveDispatchTemplate(tpl);
  };

  const handleToggleQrTemplate = (tpl: SalonFormTemplate) => {
    if (activeQrTemplate?._id === tpl._id) {
      closeAllFormInspectors();
      return;
    }
    closeAllFormInspectors();
    setActiveQrTemplate(tpl);
  };

  const formsPanelKey = isCreateTemplateOpen
    ? `form-create-template-${editingTemplate?._id || 'new'}`
    : isNewFormOpen || activeDispatchTemplate
    ? `form-new-dispatch-${activeDispatchTemplate?._id || 'picker'}`
    : activeFillTemplate
    ? `form-fill-${activeFillTemplate._id}`
    : activeViewSubmission
    ? `form-sub-${activeViewSubmission._id}`
    : activeQrTemplate
    ? `form-qr-${activeQrTemplate._id}`
    : null;

  const isFormsInspectorOpen = Boolean(formsPanelKey);

  const showToast = (msg: string, tone: 'info' | 'success' | 'error' = 'success') => {
    setToastMsg({ message: msg, tone });
    setTimeout(() => setToastMsg(null), 3500);
  };

  const handleCreateTemplate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!templateDraft.title.trim()) return;
    setIsCreatingTemplate(true);
    try {
      const cleanedFields = templateDraft.fields
        .filter(f => f.label.trim())
        .map((f, idx) => ({
          id: f.id || `field_${idx + 1}`,
          label: f.label.trim(),
          type: f.type,
          required: f.required,
          isAllergyTrigger: Boolean(f.isAllergyTrigger),
          options:
            f.type === 'select'
              ? f.options
                  .split(',')
                  .map(o => o.trim())
                  .filter(Boolean)
              : undefined,
        }));
      const payload = {
        title: templateDraft.title.trim(),
        category: templateDraft.category,
        estimatedMinutes: Number(templateDraft.estimatedMinutes) || 3,
        requiresPatchTest: templateDraft.requiresPatchTest,
        description: templateDraft.description.trim() || `${templateDraft.category} client consent & intake form`,
        fields: cleanedFields,
      };
      if (editingTemplate) {
        const res = await apiClient<{ success: boolean; template: SalonFormTemplate }>(
          `/api/salon/forms/templates/${editingTemplate._id}`,
          {
            method: 'PUT',
            body: JSON.stringify(payload),
          }
        );
        if (res?.success && res.template) {
          setTemplates(prev => prev.map(t => (t._id === res.template._id ? res.template : t)));
          setIsCreateTemplateOpen(false);
          setEditingTemplate(null);
          showToast(`Updated template "${res.template.title}"`, 'success');
          window.dispatchEvent(new CustomEvent('salon-data-updated'));
        }
      } else {
        const res = await apiClient<{ success: boolean; template: SalonFormTemplate }>(
          '/api/salon/forms/templates',
          {
            method: 'POST',
            body: JSON.stringify(payload),
          }
        );
        if (res?.success && res.template) {
          setTemplates(prev => [res.template, ...prev]);
          setIsCreateTemplateOpen(false);
          showToast(`Created consultation template "${res.template.title}"`, 'success');
          window.dispatchEvent(new CustomEvent('salon-data-updated'));
        }
      }
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Failed to save form template', 'error');
    } finally {
      setIsCreatingTemplate(false);
    }
  };

  const [isPageVisible, setIsPageVisible] = useState<boolean>(() =>
    typeof document === 'undefined' ? true : document.visibilityState === 'visible'
  );
  const hasLoadedOnceRef = useRef(false);
  const prevTabForSyncRef = useRef<'submissions' | 'templates' | 'allergies'>('submissions');

  const fetchFormsData = useCallback(async (silent = false) => {
    try {
      const shouldShowLoader = !silent && !hasLoadedOnceRef.current;
      if (shouldShowLoader) setLoading(true);
      const queryParams = new URLSearchParams();
      if (activeTab !== 'allergies' && selectedStatus !== 'all') queryParams.append('status', selectedStatus);
      if (selectedCategory !== 'all') queryParams.append('category', selectedCategory);
      if (debouncedSearchQuery) queryParams.append('search', debouncedSearchQuery);

      const templateParams = new URLSearchParams();
      if (selectedCategory !== 'all') templateParams.append('category', selectedCategory);
      if (debouncedSearchQuery) templateParams.append('search', debouncedSearchQuery);
      const templateQuery = templateParams.toString();

      const [tplRes, subRes] = await Promise.all([
        apiClient<{ success: boolean; templates: SalonFormTemplate[] }>(
          templateQuery ? `/api/salon/forms/templates?${templateQuery}` : '/api/salon/forms/templates'
        ),
        apiClient<{
          success: boolean;
          submissions: SalonFormSubmission[];
          stats: SalonFormsStats;
        }>(`/api/salon/forms/submissions?${queryParams.toString()}`)
      ]);

      if (tplRes && tplRes.templates) {
        setTemplates(tplRes.templates);
      }
      if (subRes && subRes.submissions) {
        setSubmissions(subRes.submissions);
        setActiveViewSubmission(prev => {
          if (!prev) return null;
          return subRes.submissions.find(s => s._id === prev._id) || prev;
        });
        if (subRes.stats) setStats(subRes.stats);
      }
      hasLoadedOnceRef.current = true;
    } catch (err) {
      if (!silent) console.warn('Could not fetch salon forms data:', err);
    } finally {
      setLoading(false);
    }
  }, [activeTab, selectedStatus, selectedCategory, debouncedSearchQuery]);

  useEffect(() => {
    const tabChangedOnly = prevTabForSyncRef.current !== activeTab;
    prevTabForSyncRef.current = activeTab;
    const isSilentTabSwitch = tabChangedOnly && hasLoadedOnceRef.current;
    if (isSilentTabSwitch && selectedStatus === 'all') {
      // Switching tabs when no status filter is active reuses loaded data with zero flash
      return;
    }
    const timer = window.setTimeout(() => {
      void fetchFormsData(isSilentTabSwitch);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [activeTab, selectedStatus, fetchFormsData]);

  useEffect(() => {
    const onSalonUpdate = () => {
      void fetchFormsData(true);
    };
    const onFocusSync = () => {
      if (document.visibilityState === 'visible') {
        void fetchFormsData(true);
      }
    };
    const onVisibilityChange = () => {
      const visible = document.visibilityState === 'visible';
      setIsPageVisible(visible);
      if (visible) {
        void fetchFormsData(true);
      }
    };
    window.addEventListener('salon-data-updated', onSalonUpdate);
    window.addEventListener('focus', onFocusSync);
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      window.removeEventListener('salon-data-updated', onSalonUpdate);
      window.removeEventListener('focus', onFocusSync);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [fetchFormsData]);

  const hasPendingForms = useMemo(
    () => stats.pendingSignature > 0 || submissions.some(s => s.status === 'pending'),
    [stats.pendingSignature, submissions]
  );

  useEffect(() => {
    if (!isPageVisible) return;
    if (!hasPendingForms && activeViewSubmission?.status !== 'pending') return;
    const intervalId = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void fetchFormsData(true);
      }
    }, 4000);
    return () => window.clearInterval(intervalId);
  }, [isPageVisible, hasPendingForms, activeViewSubmission?.status, fetchFormsData]);

  const handleFormSubmitted = (newSub: SalonFormSubmission) => {
    setSubmissions(prev => [newSub, ...prev]);
    fetchFormsData();
    showToast('Consultation form completed & signed successfully!');
  };

  const handleFormDispatched = (newSub: SalonFormSubmission) => {
    setSubmissions(prev => [newSub, ...prev]);
    fetchFormsData();
    showToast('Direct consultation form link dispatched on WhatsApp!');
  };

  const handleDeleteSubmission = (id: string, e: React.MouseEvent<HTMLElement>) => {
    e.stopPropagation();
    setDeleteTargetTpl(null);
    setDeleteTargetSub({ id, anchorEl: e.currentTarget });
  };

  const confirmDeleteSubmission = async () => {
    if (!deleteTargetSub) return;
    setIsDeletingSub(true);
    try {
      await apiClient(`/api/salon/forms/submissions/${deleteTargetSub.id}`, { method: 'DELETE' });
      if (activeViewSubmission?._id === deleteTargetSub.id) {
        setActiveViewSubmission(null);
      }
      setDeleteTargetSub(null);
      showToast('Submission deleted.');
      window.dispatchEvent(new CustomEvent('salon-data-updated'));
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Failed to delete submission', 'error');
    } finally {
      setIsDeletingSub(false);
    }
  };

  const confirmDeleteTemplate = async () => {
    if (!deleteTargetTpl) return;
    setIsDeletingSub(true);
    try {
      await apiClient(`/api/salon/forms/templates/${deleteTargetTpl.id}`, { method: 'DELETE' });
      if (editingTemplate?._id === deleteTargetTpl.id) {
        setIsCreateTemplateOpen(false);
        setEditingTemplate(null);
      }
      setDeleteTargetTpl(null);
      showToast(`Deleted template "${deleteTargetTpl.title}".`);
      fetchFormsData();
      window.dispatchEvent(new CustomEvent('salon-data-updated'));
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Failed to delete template', 'error');
    } finally {
      setIsDeletingSub(false);
    }
  };

  const categories = [
    { id: 'all', label: 'All Categories' },
    { id: 'Chemical & Color', label: 'Chemical & Color' },
    { id: 'Skin & Spa', label: 'Skin & Spa' },
    { id: 'Hair', label: 'Hair & Keratin' },
    { id: 'Nails & Lashes', label: 'Nails & Lashes' },
    { id: 'Body & Massage', label: 'Body & Massage' }
  ];

  const activeFormsFilterCount =
    (activeTab === 'submissions' && selectedStatus !== 'all' ? 1 : 0) +
    (selectedCategory !== 'all' ? 1 : 0);

  const [highlightedFormId, triggerFormPulse] = useSalonAtlasReturnPulse();
  const formsCanvasRef = useRef<HTMLDivElement>(null);
  const filterController = useSalonFilterController(
    FORMS_LEFT_RAIL_STORAGE_KEY,
    true,
    isFormsInspectorOpen
  );
  useSalonGridZoomGesture({
    containerRef: formsCanvasRef,
    isGrid: activeTab !== 'allergies' && viewMode === 'grid',
    isAtlas: activeTab !== 'allergies' && viewMode === 'atlas',
    onZoomOut: () => setViewMode('atlas'),
    onZoomIn: () => setViewMode('grid'),
  });
  const dynamicPageSize = useSalonDynamicPageSize({
    viewMode: activeTab === 'allergies' ? 'table' : viewMode,
    isFilterRailDocked: filterController.isInlineDocked,
    isRightInspectorOpen: isFormsInspectorOpen,
    hasKpiRow: showKpiWidgets,
    tableRowHeight: activeTab === 'templates' ? 72 : activeTab === 'allergies' ? 66 : 56,
    gridCardHeight: activeTab === 'templates' ? 158 : 136,
    mobileCardHeight: 108,
    maxGridCols: 4,
    containerRef: formsCanvasRef,
    gridBreakpoints: SALON_STANDARD_GRID_BREAKPOINTS,
    layoutKey: `${activeTab}-${viewMode}`,
  });
  useSalonAnchorPage({
    items: submissions,
    getItemId: (s) => `sub-${s._id}`,
    activeId: highlightedFormId?.startsWith('sub-') ? highlightedFormId : null,
    pageSize: dynamicPageSize,
    currentPage: submissionsPage,
    onPageChange: setSubmissionsPage,
    isActive: activeTab === 'submissions' && viewMode !== 'atlas',
  });
  useSalonAnchorPage({
    items: filteredTemplates,
    getItemId: (t) => `tpl-${t._id}`,
    activeId: highlightedFormId?.startsWith('tpl-') ? highlightedFormId : null,
    pageSize: dynamicPageSize,
    currentPage: templatesPage,
    onPageChange: setTemplatesPage,
    isActive: activeTab === 'templates' && viewMode !== 'atlas',
  });
  useSalonAnchorPage({
    items: flaggedSubmissions,
    getItemId: (s) => `sub-${s._id}`,
    activeId: highlightedFormId?.startsWith('sub-') ? highlightedFormId : null,
    pageSize: dynamicPageSize,
    currentPage: allergiesPage,
    onPageChange: setAllergiesPage,
    isActive: activeTab === 'allergies',
  });

  const { pagedItems: paginatedSubmissions } = useMemo(
    () => paginateSalonItems(submissions, submissionsPage, dynamicPageSize),
    [submissions, submissionsPage, dynamicPageSize]
  );

  const { pagedItems: paginatedTemplates } = useMemo(
    () => paginateSalonItems(filteredTemplates, templatesPage, dynamicPageSize),
    [filteredTemplates, templatesPage, dynamicPageSize]
  );

  const { pagedItems: paginatedAllergies } = useMemo(
    () => paginateSalonItems(flaggedSubmissions, allergiesPage, dynamicPageSize),
    [flaggedSubmissions, allergiesPage, dynamicPageSize]
  );

  const handleCloseFormsDrawer = () => {
    if (filterController.mode === 'docked') {
      filterController.toggleFilters();
    } else {
      filterController.closeOverlay();
    }
  };

  const handleResetFormsFilters = () => {
    handleStatusFilterChange('all');
    handleCategoryFilterChange('all');
    handleSearchChange('');
  };

  const [formsNowMs] = useState<number>(() => Date.now());
  const formsPulse = useMemo(() => {
    const totalSubs = stats.totalSubmissions || submissions.length;
    const pending = stats.pendingSignature || 0;
    const signedCount = Math.max(0, totalSubs - pending);
    const compliancePct = totalSubs > 0 ? Math.round((signedCount / totalSubs) * 100) : 100;
    const flagPct = totalSubs > 0 ? Math.round(((stats.flaggedAllergies || 0) / totalSubs) * 100) : 0;
    const stalePending = submissions.filter(
      (s) =>
        s.status === 'pending' &&
        s.expiresAt &&
        new Date(s.expiresAt).getTime() - formsNowMs < 86400000
    ).length;
    const requiredTemplates = templates.filter(
      (t) => t.requiresPatchTest || (t.requiredForServices && t.requiredForServices.length > 0)
    ).length;
    return { totalSubs, pending, signedCount, compliancePct, flagPct, stalePending, requiredTemplates };
  }, [stats, submissions, templates, formsNowMs]);

  return (
    <div className="flex-1 min-w-0 space-y-3 lg:space-y-0 lg:h-full lg:flex lg:flex-col lg:min-h-0 lg:overflow-hidden @container animate-in fade-in duration-200">
      {/* ── 4 COMPLIANCE & SAFETY BENTO KPI CARDS ── */}
      <SalonKpiStrip visible={showKpiWidgets} columns={4}>
        <SalonKpiCard
          label="Allergy & Safety Flags"
          value={stats.flaggedAllergies}
          tone={stats.flaggedAllergies > 0 ? 'coral' : 'purple'}
          badge={stats.flaggedAllergies > 0 ? `${formsPulse.flagPct}% flagged` : 'All clear'}
          subtext="Pre-chemical precaution alerts · Inspect"
          tooltip={`Submissions flagging chemical/skin allergies: ${stats.flaggedAllergies} of ${formsPulse.totalSubs} total records`}
          bottomVisual={
            <MicroProportionalTrack
              segments={[
                { pct: formsPulse.flagPct, tone: 'coral', label: 'Allergy Flagged' },
                { pct: 100 - formsPulse.flagPct, tone: 'purple', label: 'Cleared' },
              ]}
            />
          }
          onClick={() => {
            handleTabChange('allergies');
          }}
          isActive={activeTab === 'allergies'}
        />
        <SalonKpiCard
          label="Unsigned WhatsApp Links"
          value={stats.pendingSignature}
          tone={stats.pendingSignature > 0 ? 'amber' : 'purple'}
          badge={
            formsPulse.stalePending > 0
              ? `${formsPulse.stalePending} >24h aging`
              : stats.pendingSignature > 0
              ? 'Awaiting sign'
              : 'Zero backlog'
          }
          subtext={`${formsPulse.signedCount} signed · Tap to chase pending`}
          tooltip={`Pending digital signatures: ${stats.pendingSignature} (${formsPulse.stalePending} waiting more than 24 hours)`}
          microVisual={
            <MicroStepDots
              filled={Math.round((formsPulse.compliancePct / 100) * 5)}
              total={5}
              tone={stats.pendingSignature > 0 ? 'amber' : 'purple'}
            />
          }
          onClick={() => {
            handleTabChange('submissions');
            handleStatusFilterChange(selectedStatus === 'pending' ? 'all' : 'pending');
          }}
          isActive={activeTab === 'submissions' && selectedStatus === 'pending'}
        />
        <SalonKpiCard
          label="Signed Compliance"
          value={`${formsPulse.compliancePct}%`}
          tone="purple"
          badge={`${stats.signedToday} today`}
          subtext={`${formsPulse.signedCount} of ${formsPulse.totalSubs} records signed`}
          tooltip={`Consultation & waiver sign-off rate: ${formsPulse.compliancePct}% (${stats.signedToday} completed today)`}
          microVisual={<MicroGradientRing pct={formsPulse.compliancePct} tone="purple" />}
          onClick={() => {
            handleTabChange('submissions');
            handleStatusFilterChange(selectedStatus === 'signed' ? 'all' : 'signed');
          }}
          isActive={activeTab === 'submissions' && selectedStatus === 'signed'}
        />
        <SalonKpiCard
          label="Active Form Templates"
          value={stats.totalTemplates || templates.length}
          tone="purple"
          badge={`${formsPulse.requiredTemplates} mandatory`}
          subtext={`${formsPulse.totalSubs} total client submissions`}
          tooltip={`${stats.totalTemplates || templates.length} consultation & waiver templates (${formsPulse.requiredTemplates} required before booking)`}
          microVisual={
            <MicroCapsuleBars
              tone="purple"
              labels={['Mandatory', 'Optional', 'Signed', 'Total']}
              values={[
                Math.max(1, formsPulse.requiredTemplates),
                Math.max(1, templates.length - formsPulse.requiredTemplates),
                Math.max(1, formsPulse.signedCount),
                Math.max(1, formsPulse.totalSubs)
              ]}
            />
          }
          onClick={() => {
            handleTabChange('templates');
            handleStatusFilterChange('all');
          }}
          isActive={activeTab === 'templates'}
        />
      </SalonKpiStrip>

      {/* ── COLLAPSIBLE LEFT FILTERS RAIL + FORMS WORKSPACE ── */}
      <MotionConfig reducedMotion="user">
        <div className="relative flex items-start lg:items-stretch lg:flex-1 lg:min-h-0 lg:overflow-hidden min-w-0">
          <SalonAdaptiveFilterDrawer
            mode={filterController.mode}
            isDockedOpen={filterController.isDockedOpen}
            isOverlayOpen={filterController.isOverlayOpen}
            onCloseOverlay={filterController.closeOverlay}
            ariaLabel="Consultation Form Filters and Operations"
          >
            <div className="flex flex-col h-full min-h-0 overflow-hidden">
              {/* Pinned Header + Primary Action + Search */}
              <div className="p-3 pb-2.5 space-y-2.5 shrink-0">
                <div className="flex items-center justify-between gap-2 px-0.5">
                  <h3 className="text-[13.5px] font-semibold tracking-tight text-slate-900 dark:text-white truncate">
                    Filters
                  </h3>
                  <div className="flex items-center gap-1 shrink-0">
                    {(activeFormsFilterCount > 0 || searchQuery.trim() !== '') && (
                      <button
                        type="button"
                        onClick={handleResetFormsFilters}
                        className="tahoe-touch-target relative text-[11px] font-medium text-teal-700 dark:text-teal-400 hover:underline px-1.5 py-0.5 rounded-lg cursor-pointer"
                      >
                        Reset
                      </button>
                    )}
                    {filterController.mode !== 'overlay' && (
                      <button
                        type="button"
                        onClick={handleCloseFormsDrawer}
                        title="Hide Filters"
                        aria-label="Hide Filters"
                        className="tahoe-touch-target relative w-7 h-7 rounded-xl inline-flex items-center justify-center text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-white hover:bg-white/70 dark:hover:bg-white/[0.08] transition cursor-pointer"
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

                  {/* Scrollable Disclosure Sections (all ON by default) */}
                  <div className="px-3 pt-1 pb-3 space-y-2.5 min-h-0 overflow-y-auto overscroll-contain scrollbar-none">
                    <SalonAtlasFilterSection
                      layoutId={
                        activeTab === 'submissions'
                          ? 'salon-forms-submissions-atlas'
                          : 'salon-forms-templates-atlas'
                      }
                      domainLabel={activeTab === 'submissions' ? 'Status' : 'Category'}
                      hasDateValues={activeTab === 'submissions'}
                      isVisible={activeTab !== 'allergies' && viewMode === 'atlas'}
                    />

                    {activeTab === 'submissions' && (
                      <SalonFilterDisclosureSection
                        title="Status"
                        summary={!openFilterSections.status && selectedStatus !== 'all' ? selectedStatus : undefined}
                        isOpen={openFilterSections.status}
                        onToggle={() => setOpenFilterSections(prev => ({ ...prev, status: !prev.status }))}
                      >
                        <div className="space-y-0.5">
                          {([
                            { value: 'all', label: 'All Statuses' },
                            { value: 'signed', label: 'Signed' },
                            { value: 'pending', label: 'Pending' },
                            { value: 'flagged', label: 'Flagged' },
                          ] as const).map(item => {
                            const active = selectedStatus === item.value;
                            return (
                              <button
                                key={item.value}
                                type="button"
                                onClick={() => handleStatusFilterChange(item.value)}
                                className={`tahoe-touch-target relative w-full min-h-[38px] sm:min-h-[30px] px-2.5 py-1.5 rounded-xl flex items-center justify-between text-left text-[12.5px] transition cursor-pointer ${
                                  active
                                    ? 'bg-white/88 dark:bg-white/[0.11] text-[#0f766e] dark:text-teal-300 font-semibold shadow-[0_1px_3px_rgba(15,23,42,0.06),inset_0_1px_0_rgba(255,255,255,0.95)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.14)]'
                                    : 'text-slate-700 dark:text-slate-300 hover:bg-white/55 dark:hover:bg-white/[0.06]'
                                }`}
                              >
                                <span className="truncate">{item.label}</span>
                              </button>
                            );
                          })}
                        </div>
                      </SalonFilterDisclosureSection>
                    )}

                    <SalonFilterDisclosureSection
                      title="Treatment Category"
                      summary={
                        !(activeTab === 'templates' ? openFilterSections.templateCategory : openFilterSections.category) &&
                        selectedCategory !== 'all'
                          ? selectedCategory
                          : undefined
                      }
                      isOpen={activeTab === 'templates' ? openFilterSections.templateCategory : openFilterSections.category}
                      onToggle={() =>
                        setOpenFilterSections(prev =>
                          activeTab === 'templates'
                            ? { ...prev, templateCategory: !prev.templateCategory }
                            : { ...prev, category: !prev.category }
                        )
                      }
                    >
                      <div className="space-y-0.5">
                        {categories.map(cat => {
                          const active = selectedCategory === cat.id;
                          return (
                            <button
                              key={cat.id}
                              type="button"
                              onClick={() => handleCategoryFilterChange(cat.id)}
                              className={`tahoe-touch-target relative w-full min-h-[38px] sm:min-h-[30px] px-2.5 py-1.5 rounded-xl flex items-center justify-between text-left text-[12.5px] transition cursor-pointer ${
                                active
                                  ? 'bg-white/88 dark:bg-white/[0.11] text-[#0f766e] dark:text-teal-300 font-semibold shadow-[0_1px_3px_rgba(15,23,42,0.06),inset_0_1px_0_rgba(255,255,255,0.95)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.14)]'
                                  : 'text-slate-700 dark:text-slate-300 hover:bg-white/55 dark:hover:bg-white/[0.06]'
                              }`}
                            >
                              <span className="truncate">{cat.label}</span>
                            </button>
                          );
                        })}
                      </div>
                    </SalonFilterDisclosureSection>
                  </div>
                </div>
          </SalonAdaptiveFilterDrawer>

          <div className="flex-1 min-w-0 space-y-3 lg:space-y-0 lg:flex lg:flex-col lg:min-h-0 lg:overflow-hidden lg:gap-3 @container">
            {/* Unified Forms Top Command Bar */}
            <SalonToolbarBar compactThreshold={980} className="shrink-0">
              <div className="flex items-center gap-2 min-w-0 flex-1">
                {!filterController.isInlineDocked && (
                  <SalonFiltersToggleButton
                    isOpen={filterController.isFilterVisible}
                    onClick={filterController.toggleFilters}
                    activeCount={activeFormsFilterCount}
                    compact={filterController.isToolbarCompact}
                  />
                )}

                <SalonSegmentedControl
                  layoutId="salon-forms-tabs"
                  ariaLabel="Consultation form sections"
                  equalWidth={false}
                  className="w-fit self-start max-w-full shrink-0"
                  buttonClassName="whitespace-nowrap px-2.5 sm:px-3"
                  value={activeTab}
                  onChange={handleTabChange}
                  options={[
                    { value: 'submissions', label: 'Submissions' },
                    { value: 'templates', label: 'Templates' },
                    {
                      value: 'allergies',
                      label: 'Allergies',
                      activeTextClassName: 'text-rose-700 dark:text-rose-400',
                    },
                  ]}
                />

                {filterController.showToolbarSearch && (
                  <SalonToolbarSearch
                    value={searchQuery}
                    onChange={handleSearchChange}
                    placeholder="Search client or form"
                    compact={filterController.isSearchCompact}
                    className="flex-1 min-w-0 max-w-[320px]"
                  />
                )}
              </div>

              <div className="flex items-center gap-1.5 shrink-0 ml-auto">
                <SalonListPagination
                  totalItems={
                    activeTab === 'submissions'
                      ? submissions.length
                      : activeTab === 'templates'
                      ? filteredTemplates.length
                      : flaggedSubmissions.length
                  }
                  currentPage={
                    activeTab === 'submissions'
                      ? submissionsPage
                      : activeTab === 'templates'
                      ? templatesPage
                      : allergiesPage
                  }
                  pageSize={dynamicPageSize}
                  onPageChange={(next) => {
                    if (activeTab === 'submissions') setSubmissionsPage(next);
                    else if (activeTab === 'templates') setTemplatesPage(next);
                    else setAllergiesPage(next);
                  }}
                  onOpenAtlas={activeTab !== 'allergies' ? () => setViewMode('atlas') : undefined}
                />
                <SalonToolbarOverflowMenu
                  items={[
                    {
                      id: 'refresh-forms',
                      label: 'Refresh Forms',
                      title: 'Refresh Forms',
                      icon: (
                        <RefreshCw
                          className={`w-4 h-4 shrink-0 ${loading ? 'animate-spin text-teal-700 dark:text-teal-400' : ''}`}
                        />
                      ),
                      onClick: () => void fetchFormsData(),
                    },
                  ]}
                  viewToggle={
                    activeTab !== 'allergies'
                      ? {
                          layoutId: 'salon-forms-view-mode',
                          ariaLabel: 'Forms view mode',
                          value: viewMode,
                          onChange: (next) => setViewMode(next as SalonViewMode),
                          options: appendAtlasViewOption([
                            { value: 'table', label: 'Table View', icon: <List className="w-3.5 h-3.5 shrink-0" /> },
                            { value: 'grid', label: 'Grid View', icon: <LayoutGrid className="w-3.5 h-3.5 shrink-0" /> },
                          ]),
                        }
                      : undefined
                  }
                />
                {!(activeTab === 'templates'
                  ? isCreateTemplateOpen && !editingTemplate
                  : isNewFormOpen && !activeDispatchTemplate) && (
                  <SalonToolbarPrimaryButton
                    icon={<Plus className="w-3.5 h-3.5" />}
                    label={activeTab === 'templates' ? 'New Template' : 'New Form'}
                    mobileLabel="New"
                    compact={filterController.isToolbarCompact}
                    onClick={() => {
                      if (activeTab === 'templates') {
                        handleToggleCreateTemplate();
                      } else {
                        handleToggleNewForm();
                      }
                    }}
                    disabled={activeTab !== 'templates' && templates.length === 0}
                    isActive={
                      activeTab === 'templates'
                        ? isCreateTemplateOpen && !editingTemplate
                        : isNewFormOpen && !activeDispatchTemplate
                    }
                  />
                )}
              </div>
            </SalonToolbarBar>

      {/* ── MAIN TABBED VIEWS ── */}
      <div className="lg:flex-1 lg:min-h-0 flex flex-col overflow-y-auto lg:overflow-hidden overscroll-contain scrollbar-none">

        {/* ── TAB 1: SUBMISSIONS FEED (GRID OR STICKY TABLE) ── */}
        {activeTab === 'submissions' && (
          <div className="lg:flex-1 lg:min-h-0 flex flex-col">
            {loading ? (
              <div className="salon-tahoe-table-shell rounded-2xl p-12 text-center text-slate-400 text-xs">
                <span className="salon-active-shimmer">Loading digital consultation records...</span>
              </div>
            ) : submissions.length === 0 ? (
              <div className="salon-tahoe-table-shell rounded-2xl p-12 text-center text-slate-400 text-xs">
                No consultation submissions found matching the selected filter.
              </div>
            ) : viewMode === 'atlas' ? (
              <div ref={formsCanvasRef} className="min-w-0 lg:flex-1 lg:min-h-0 lg:overflow-y-auto overscroll-contain scrollbar-none pb-2 @container">
                <SalonSemanticAtlas
                  layoutId="salon-forms-submissions-atlas"
                  domainLabel="Status"
                  gridPageSize={dynamicPageSize}
                  items={submissions.map((sub, index) => ({
                    id: sub._id,
                    index,
                    title: sub.clientName,
                    subtitle: [sub.formTitle, sub.stylistName].filter(Boolean).join(' · '),
                    metric: sub.category || 'Form',
                    statusLabel:
                      sub.status === 'signed'
                        ? 'Signed'
                        : sub.status === 'flagged' || sub.hasAllergies
                        ? 'Flagged'
                        : 'Pending',
                    secondaryBadge: sub.submittedAt
                      ? new Date(sub.submittedAt).toLocaleDateString('en-IN', {
                          day: '2-digit',
                          month: 'short',
                        })
                      : undefined,
                    statusTone:
                      sub.hasAllergies || sub.status === 'flagged'
                        ? 'rose'
                        : sub.status === 'signed'
                        ? 'teal'
                        : 'amber',
                    domainGroup:
                      sub.status === 'signed'
                        ? 'Signed'
                        : sub.status === 'flagged' || sub.hasAllergies
                        ? 'Allergy Flagged'
                        : 'Pending',
                    dateValue: sub.submittedAt,
                  }))}
                  onSelectItem={(item, targetPage) => {
                    const target = submissions[item.index];
                    setSubmissionsPage(targetPage);
                    setViewMode('grid');
                    triggerFormPulse(`sub-${item.id}`);
                    if (target) handleToggleViewSubmission(target);
                  }}
                  onFocusGroup={(groupKey) => {
                    if (groupKey === 'Signed') handleStatusFilterChange('signed');
                    else if (groupKey === 'Pending') handleStatusFilterChange('pending');
                    else if (groupKey === 'Allergy Flagged') handleStatusFilterChange('flagged');
                    setViewMode('grid');
                  }}
                  onExitAtlas={() => setViewMode('grid')}
                />
              </div>
            ) : viewMode === 'table' ? (
              <div ref={formsCanvasRef} className="@container lg:flex-1 lg:min-h-0 flex flex-col">
              <div className="h-fit max-h-full flex flex-col salon-tahoe-table-shell rounded-2xl overflow-hidden">
              <div className="hidden md:block overflow-x-auto overscroll-x-contain lg:flex-1 lg:min-h-0 lg:overflow-y-auto overscroll-contain scrollbar-none">
                <table className="w-full text-left border-collapse text-xs">
                  <thead className="sticky top-0 z-10 bg-slate-50/95 dark:bg-[#16171e]/95 backdrop-blur-sm">
                    <tr className="bg-slate-50/70 dark:bg-[#181920]/70 border-b border-slate-100 dark:border-white/[0.09] text-slate-500 dark:text-slate-400 font-semibold text-[11px]">
                      <th className="py-2.5 px-3 @[960px]:px-4 text-center align-middle whitespace-nowrap">Client</th>
                      <th className="py-2.5 px-2.5 @[960px]:px-4 text-center align-middle whitespace-nowrap">Form &amp; Category</th>
                      <th className="hidden @[760px]:table-cell py-2.5 px-2.5 @[960px]:px-4 text-center align-middle whitespace-nowrap">Stylist</th>
                      <th className="hidden @[880px]:table-cell py-2.5 px-2.5 @[960px]:px-4 text-center align-middle whitespace-nowrap">Time</th>
                      <th className="hidden @[680px]:table-cell py-2.5 px-2.5 @[960px]:px-4 text-center align-middle whitespace-nowrap @[960px]:w-[126px]">Allergies</th>
                      <th className="py-2.5 px-2.5 @[960px]:px-4 text-center align-middle whitespace-nowrap @[960px]:w-[132px]">Status</th>
                      <th className="py-2.5 pl-2 pr-3 @[960px]:px-4 text-center align-middle whitespace-nowrap">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-white/[0.06]">
                    {paginatedSubmissions.map((sub) => (
                      <tr
                        key={`tbl_${sub._id}`}
                        onClick={() => handleToggleViewSubmission(sub)}
                        className={`transition cursor-pointer ${
                          activeViewSubmission?._id === sub._id
                            ? 'bg-teal-50/50 dark:bg-teal-950/20'
                            : 'hover:bg-slate-50/70 dark:hover:bg-white/[0.04]'
                        }`}
                      >
                        <td className="py-2.5 px-3 @[960px]:px-4 text-left align-middle">
                          <div className="font-bold text-slate-900 dark:text-white break-words leading-snug">{sub.clientName}</div>
                          <div className="text-[11px] text-slate-400 tabular-nums break-words mt-0.5">{sub.clientPhone}</div>
                          <div className="text-[10.5px] text-slate-500 dark:text-slate-400 break-words leading-snug mt-0.5 @[760px]:hidden">
                            <span className="font-semibold text-slate-600 dark:text-slate-300">Stylist:</span> {sub.stylistName}
                          </div>
                          <div className="text-[10.5px] break-words leading-snug mt-0.5 @[680px]:hidden">
                            <span className="font-semibold text-slate-600 dark:text-slate-300">Allergies:</span>{' '}
                            {sub.hasAllergies && sub.allergyDetails && sub.allergyDetails.length > 0 ? (
                              <span className="font-semibold text-rose-600 dark:text-rose-400">
                                {sub.allergyDetails.join(', ')}
                              </span>
                            ) : (
                              <span className="text-slate-400">None</span>
                            )}
                          </div>
                          <div className="text-[10.5px] text-slate-500 dark:text-slate-400 tabular-nums mt-0.5 @[880px]:hidden">
                            <span className="font-semibold text-slate-600 dark:text-slate-300">Time:</span>{' '}
                            {sub.submittedAt ? new Date(sub.submittedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'Today'}
                          </div>
                        </td>
                        <td className="py-2.5 px-2.5 @[960px]:px-4 text-center align-middle">
                          <div className="font-semibold text-slate-800 dark:text-zinc-200 break-words leading-snug">{sub.formTitle}</div>
                          <div className="text-[11px] text-slate-500 dark:text-zinc-400 font-medium break-words leading-snug mt-0.5">{sub.category}</div>
                        </td>
                        <td className="hidden @[760px]:table-cell py-2.5 px-2.5 @[960px]:px-4 text-center align-middle font-medium text-slate-700 dark:text-slate-300 break-words leading-snug">
                          {sub.stylistName}
                        </td>
                        <td className="hidden @[880px]:table-cell py-2.5 px-2.5 @[960px]:px-4 text-center align-middle text-slate-500 tabular-nums">
                          {sub.submittedAt
                            ? new Date(sub.submittedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
                            : sub.status === 'pending'
                            ? 'Awaiting'
                            : 'Today'}
                        </td>
                        <td className="hidden @[680px]:table-cell py-2.5 px-2.5 @[960px]:px-4 text-center align-middle @[960px]:w-[126px]">
                          {sub.hasAllergies && sub.allergyDetails && sub.allergyDetails.length > 0 ? (
                            <span className="block max-w-[116px] mx-auto break-words leading-snug text-[11px] font-semibold text-rose-600 dark:text-rose-400 max-h-14 overflow-y-auto overscroll-contain scrollbar-none">
                              {sub.allergyDetails.join(', ')}
                            </span>
                          ) : (
                            <span className="text-slate-400">None</span>
                          )}
                        </td>
                        <td className="py-2.5 px-2.5 @[960px]:px-4 text-center align-middle">
                          <span
                            className={`whitespace-nowrap text-[10.5px] font-semibold px-2 py-0.5 rounded-lg inline-flex items-center gap-1.5 border ${
                              sub.status === 'signed'
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-200/80 dark:bg-white/[0.05] dark:text-zinc-200 dark:border-white/[0.1]'
                                : sub.status === 'flagged'
                                ? 'bg-rose-50 dark:bg-rose-500/[0.1] text-rose-700 dark:text-rose-300 border-rose-200/80 dark:border-rose-500/25'
                                : 'bg-amber-50 text-amber-700 border-amber-200/80 dark:bg-white/[0.05] dark:text-zinc-300 dark:border-white/[0.1]'
                            }`}
                          >
                            <span
                              className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                                sub.status === 'signed'
                                  ? 'bg-emerald-500 dark:bg-emerald-400'
                                  : sub.status === 'flagged'
                                  ? 'bg-rose-500 dark:bg-rose-400'
                                  : 'bg-amber-500 dark:bg-amber-400'
                              }`}
                            />
                            {sub.status === 'signed' ? (
                              'E-Signed'
                            ) : sub.status === 'flagged' ? (
                              'Allergy Flagged'
                            ) : (
                              <span>Pending</span>
                            )}
                          </span>
                        </td>
                        <td className="py-2.5 pl-2 pr-3 @[960px]:px-4 text-center align-middle whitespace-nowrap">
                          <div className="inline-flex flex-nowrap items-center justify-center gap-1 whitespace-nowrap" onClick={e => e.stopPropagation()}>
                            <button
                              type="button"
                              onClick={() => handleToggleViewSubmission(sub)}
                              className="tahoe-touch-target relative px-2.5 py-1 rounded-lg bg-slate-50 hover:bg-slate-100 dark:bg-white/[0.06] dark:hover:bg-white/[0.11] border border-slate-200 dark:border-white/[0.12] text-[11px] font-semibold text-slate-700 dark:text-zinc-200 inline-flex items-center gap-1 transition cursor-pointer"
                            >
                              <ListChecks className="w-3.5 h-3.5 text-slate-500 dark:text-zinc-400" />
                              <span>View</span>
                            </button>
                            <button
                              type="button"
                              onClick={(e) => handleDeleteSubmission(sub._id, e)}
                              className="tahoe-touch-target relative p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition cursor-pointer"
                              title="Delete record"
                              aria-label={`Delete ${sub.clientName} submission`}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Mobile Submission Cards */}
              <div className={`${SALON_MOBILE_CARD_GRID_CLASS} p-2`}>
                {paginatedSubmissions.map((sub) => (
                  <div
                    key={`mob_sub_${sub._id}`}
                    onClick={() => handleToggleViewSubmission(sub)}
                    className="p-2.5 rounded-xl salon-tahoe-grid-card flex flex-col justify-between gap-1.5 cursor-pointer"
                  >
                    <div className="space-y-1.5 min-w-0">
                      <div className="flex items-start justify-between gap-1.5">
                        <div className="min-w-0 flex-1">
                          <div className="font-bold text-[13px] text-slate-900 dark:text-white break-words leading-snug">
                            {sub.clientName}
                          </div>
                          <div className="text-[11px] text-slate-500 tabular-nums mt-0.5 break-all">
                            {sub.clientPhone}
                          </div>
                        </div>
                        <span
                          className={`text-[10px] font-semibold px-1.5 py-0.5 rounded-md inline-flex items-center gap-1 border shrink-0 ${
                            sub.status === 'signed'
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200/80 dark:bg-white/[0.05] dark:text-zinc-200 dark:border-white/[0.1]'
                              : sub.status === 'flagged'
                              ? 'bg-rose-50 dark:bg-rose-500/[0.1] text-rose-700 dark:text-rose-300 border-rose-200/80 dark:border-rose-500/25'
                              : 'bg-amber-50 text-amber-700 border-amber-200/80 dark:bg-white/[0.05] dark:text-zinc-300 dark:border-white/[0.1]'
                          }`}
                        >
                          {sub.status === 'signed' ? 'E-Signed' : sub.status === 'flagged' ? 'Flagged' : 'Pending'}
                        </span>
                      </div>

                      <div className="p-1.5 rounded-lg bg-slate-50 dark:bg-[#181920]/70 border border-slate-100 dark:border-white/[0.09] text-[11px] space-y-0.5">
                        <div className="font-semibold text-slate-800 dark:text-zinc-200 break-words leading-snug">
                          {sub.formTitle}
                        </div>
                        <div className="text-[10.5px] text-slate-500 dark:text-zinc-400 flex flex-wrap items-center gap-1">
                          <span>{sub.category}</span>
                          <span>·</span>
                          <span>{sub.stylistName}</span>
                          {sub.submittedAt && (
                            <>
                              <span>·</span>
                              <span className="tabular-nums">
                                {new Date(sub.submittedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                              </span>
                            </>
                          )}
                        </div>
                      </div>

                      {sub.hasAllergies && sub.allergyDetails && sub.allergyDetails.length > 0 && (
                        <div className="flex flex-wrap gap-1">
                          {sub.allergyDetails.map((a, i) => (
                            <span
                              key={i}
                              className="inline-flex items-center gap-1 text-[9.5px] font-semibold px-1.5 py-0.5 rounded-md bg-rose-100 dark:bg-rose-500/15 text-rose-800 dark:text-rose-300 border border-rose-300 dark:border-rose-500/25"
                            >
                              <AlertTriangle className="w-2.5 h-2.5 shrink-0" />
                              <span>{a}</span>
                            </span>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="flex items-center justify-end gap-1.5 pt-1 border-t border-slate-100 dark:border-white/[0.07]" onClick={(e) => e.stopPropagation()}>
                      <button
                        type="button"
                        onClick={() => handleToggleViewSubmission(sub)}
                        className="tahoe-touch-target relative flex-1 min-h-[38px] py-1.5 px-2.5 rounded-xl border border-slate-200 dark:border-white/[0.12] bg-white dark:bg-white/[0.06] text-[11.5px] font-semibold text-slate-700 dark:text-zinc-200 inline-flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <ListChecks className="w-3.5 h-3.5 text-slate-500 dark:text-zinc-400" />
                        <span>Inspect</span>
                      </button>
                      <button
                        type="button"
                        onClick={(e) => handleDeleteSubmission(sub._id, e)}
                        className="tahoe-touch-target relative min-h-[38px] min-w-[38px] p-1.5 rounded-xl border border-slate-200 dark:border-white/[0.12] text-slate-400 hover:text-rose-600 inline-flex items-center justify-center cursor-pointer"
                        title="Delete record"
                        aria-label={`Delete ${sub.clientName} submission`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
              </div>
              </div>
            ) : (
              <div ref={formsCanvasRef} className="min-w-0 lg:flex-1 lg:min-h-0 lg:overflow-y-auto overscroll-contain scrollbar-none pb-2 @container">
              <SalonZoomCanvas modeKey="forms-submissions-grid">
              <div className={SALON_STANDARD_GRID_COLS_CLASS}>
              {paginatedSubmissions.map((sub) => (
                <div
                  key={sub._id}
                  onClick={() => handleToggleViewSubmission(sub)}
                  className={`p-2.5 sm:p-3 rounded-2xl salon-tahoe-grid-card cursor-pointer flex flex-col justify-between gap-1.5 ${highlightedFormId === `sub-${sub._id}` ? 'salon-atlas-target-ring' : ''}`}
                >
                  {/* Client & Form Details */}
                  <div className="min-w-0 space-y-1.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-start gap-2 min-w-0">
                        <div className={`w-7 h-7 rounded-lg flex items-center justify-center font-bold text-[11px] shrink-0 ${
                          sub.hasAllergies
                            ? 'bg-rose-100 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300 border border-rose-200/70 dark:border-rose-500/25'
                            : 'bg-slate-100 text-slate-700 dark:bg-white/[0.07] dark:text-zinc-300 border border-slate-200/80 dark:border-white/[0.1]'
                        }`}>
                          {sub.clientName.charAt(0).toUpperCase()}
                        </div>
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-slate-900 dark:text-zinc-100 whitespace-normal break-words leading-snug">
                            {sub.clientName}
                          </div>
                          <div className="text-[10.5px] text-slate-500 dark:text-zinc-400 tabular-nums mt-0.5">
                            {sub.clientPhone}
                          </div>
                        </div>
                      </div>

                      <span className={`text-[10px] font-semibold px-1.5 py-0.5 rounded-md inline-flex items-center gap-1 border shrink-0 ${
                        sub.status === 'signed'
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200/80 dark:bg-white/[0.05] dark:text-zinc-200 dark:border-white/[0.1]'
                          : sub.status === 'flagged'
                          ? 'bg-rose-50 dark:bg-rose-500/[0.1] text-rose-700 dark:text-rose-300 border-rose-200/80 dark:border-rose-500/25'
                          : 'bg-amber-50 text-amber-700 border-amber-200/80 dark:bg-white/[0.05] dark:text-zinc-300 dark:border-white/[0.1]'
                      }`}>
                        {sub.status === 'signed' ? (
                          <>
                            <CheckCircle2 className="w-2.5 h-2.5 text-emerald-600 dark:text-emerald-400/85" />
                            <span>E-Signed</span>
                          </>
                        ) : sub.status === 'flagged' ? (
                          <>
                            <AlertTriangle className="w-2.5 h-2.5 text-rose-600 dark:text-rose-400" />
                            <span>Flagged</span>
                          </>
                        ) : (
                          <>
                            <Clock className="w-2.5 h-2.5 text-amber-600 dark:text-amber-400/85" />
                            <span>Pending Sign</span>
                          </>
                        )}
                      </span>
                    </div>

                    <div className="px-2 py-1.5 rounded-xl salon-tahoe-inset-well space-y-0.5">
                      <div className="text-[11.5px] font-semibold text-slate-800 dark:text-zinc-200 whitespace-normal break-words leading-snug">
                        {sub.formTitle}
                      </div>
                      <div className="text-[10.5px] text-slate-500 dark:text-zinc-400 flex items-center gap-1 flex-wrap leading-snug">
                        <span className="text-slate-700 dark:text-zinc-300 font-medium">{sub.category}</span>
                        <span>·</span>
                        <span>{sub.stylistName}</span>
                        {sub.submittedAt && (
                          <>
                            <span>·</span>
                            <span className="tabular-nums">
                              {new Date(sub.submittedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                            </span>
                          </>
                        )}
                      </div>
                    </div>

                    {/* Allergy Warning Chips */}
                    {sub.hasAllergies && sub.allergyDetails && sub.allergyDetails.length > 0 && (
                      <div className="flex flex-wrap gap-1">
                        {sub.allergyDetails.map((a, i) => (
                          <span
                            key={i}
                            className="inline-flex items-center gap-1 text-[9.5px] font-semibold px-1.5 py-0.5 rounded-md bg-rose-100 dark:bg-rose-500/15 text-rose-800 dark:text-rose-300 border border-rose-300 dark:border-rose-500/25"
                          >
                            <AlertTriangle className="w-2.5 h-2.5 shrink-0" />
                            <span>{a}</span>
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Card Footer */}
                  <div className="flex flex-wrap items-center justify-between gap-1.5 pt-1.5 border-t border-slate-200/70 dark:border-white/[0.09]">
                    <span className="text-[10px] text-slate-400 dark:text-zinc-500 tabular-nums whitespace-normal break-words">
                      {sub.status === 'pending' ? 'Awaiting mobile sign' : 'Verified record'}
                    </span>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleToggleViewSubmission(sub);
                        }}
                        className="tahoe-touch-target relative min-h-[34px] sm:min-h-0 px-2 py-1 rounded-lg border border-slate-200 dark:border-white/[0.12] bg-white dark:bg-white/[0.06] hover:bg-slate-50 dark:hover:bg-white/[0.11] text-[10.5px] font-semibold text-slate-700 dark:text-zinc-200 inline-flex items-center gap-1 transition cursor-pointer"
                      >
                        <ListChecks className="w-3 h-3 text-slate-500 dark:text-zinc-400" />
                        <span>Inspect</span>
                      </button>

                      <button
                        type="button"
                        onClick={(e) => handleDeleteSubmission(sub._id, e)}
                        className="tahoe-touch-target relative min-h-[34px] min-w-[34px] sm:min-h-0 sm:min-w-0 p-1 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 inline-flex items-center justify-center transition cursor-pointer"
                        title="Delete record"
                        aria-label={`Delete ${sub.clientName} submission`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
              </div>
              </SalonZoomCanvas>
              </div>
            )}
          </div>
        )}

        {/* ── TAB 2: TEMPLATES LIBRARY ── */}
        {activeTab === 'templates' && (
          filteredTemplates.length === 0 ? (
            <div className="salon-tahoe-table-shell rounded-2xl p-12 text-center text-slate-400 text-xs">
              No consultation templates found matching the selected filter.
            </div>
          ) : viewMode === 'atlas' ? (
            <div ref={formsCanvasRef} className="min-w-0 lg:flex-1 lg:min-h-0 lg:overflow-y-auto overscroll-contain scrollbar-none pb-2 @container">
              <SalonSemanticAtlas
                layoutId="salon-forms-templates-atlas"
                domainLabel="Category"
                gridPageSize={dynamicPageSize}
                items={filteredTemplates.map((tpl, index) => ({
                  id: tpl._id,
                  index,
                  title: tpl.title,
                  subtitle: `${tpl.estimatedMinutes} mins`,
                  metric: `${tpl.activeSubmissionsCount || 0} Signed`,
                  statusLabel: tpl.category || 'General',
                  secondaryBadge: tpl.requiresPatchTest ? '48h Test' : `${tpl.estimatedMinutes}m`,
                  statusTone: tpl.requiresPatchTest ? 'amber' : 'teal',
                  domainGroup: tpl.category || 'General',
                }))}
                onSelectItem={(item, targetPage) => {
                  const target = filteredTemplates[item.index];
                  setTemplatesPage(targetPage);
                  setViewMode('grid');
                  triggerFormPulse(`tpl-${item.id}`);
                  if (target) {
                    if (isMobileOrTablet) handleToggleFillTemplate(target);
                    else handleToggleDispatchTemplate(target);
                  }
                }}
                onFocusGroup={(groupKey) => {
                  handleCategoryFilterChange(groupKey);
                  setViewMode('grid');
                }}
                onExitAtlas={() => setViewMode('grid')}
              />
            </div>
          ) : viewMode === 'table' ? (
            <div ref={formsCanvasRef} className="@container lg:flex-1 lg:min-h-0 flex flex-col">
            <div className="h-fit max-h-full flex flex-col salon-tahoe-table-shell rounded-2xl overflow-hidden">
            <div className="hidden md:block overflow-x-auto overscroll-x-contain lg:flex-1 lg:min-h-0 lg:overflow-y-auto overscroll-contain scrollbar-none">
              <table className="w-full text-left border-collapse text-xs">
                <thead className="sticky top-0 z-10 bg-slate-50/95 dark:bg-[#16171e]/95 backdrop-blur-sm">
                  <tr className="bg-slate-50/70 dark:bg-[#181920]/70 border-b border-slate-100 dark:border-white/[0.09] text-slate-500 dark:text-slate-400 font-semibold text-[11px]">
                    <th className="py-2.5 px-3 @[960px]:px-4 text-center align-middle whitespace-nowrap">Template Title</th>
                    <th className="hidden @[620px]:table-cell py-2.5 px-2.5 @[960px]:px-4 text-center align-middle whitespace-nowrap">Category</th>
                    <th className="hidden @[740px]:table-cell py-2.5 px-2.5 @[960px]:px-4 text-center align-middle whitespace-nowrap">Duration</th>
                    <th className="hidden @[840px]:table-cell py-2.5 px-2.5 @[960px]:px-4 text-center align-middle whitespace-nowrap">Patch Test</th>
                    <th className="py-2.5 px-2.5 @[960px]:px-4 text-center align-middle whitespace-nowrap">Signed</th>
                    <th className="py-2.5 pl-2 pr-3 @[960px]:px-4 text-center align-middle whitespace-nowrap">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-white/[0.06]">
                  {paginatedTemplates.map((tpl) => {
                    const isRowActive =
                      activeDispatchTemplate?._id === tpl._id ||
                      activeQrTemplate?._id === tpl._id ||
                      editingTemplate?._id === tpl._id;
                    return (
                    <tr
                      key={`tbl_tpl_${tpl._id}`}
                      onClick={() =>
                        isMobileOrTablet ? handleToggleFillTemplate(tpl) : handleToggleDispatchTemplate(tpl)
                      }
                      className={`transition cursor-pointer ${
                        isRowActive
                          ? 'bg-teal-50/50 dark:bg-teal-950/20'
                          : 'hover:bg-slate-50/70 dark:hover:bg-white/[0.04]'
                      }`}
                    >
                      <td className="py-2.5 px-3 @[960px]:px-4 text-left align-middle">
                        <div className="font-bold text-slate-900 dark:text-white break-words leading-snug">{tpl.title}</div>
                        <div
                          className="text-[11px] text-slate-500 dark:text-slate-400 break-words leading-snug mt-0.5 max-h-14 overflow-y-auto overscroll-contain scrollbar-none"
                          title={tpl.description}
                        >
                          {tpl.description}
                        </div>
                        <div className="text-[10.5px] text-slate-500 dark:text-slate-400 break-words leading-snug mt-0.5 @[620px]:hidden">
                          <span className="font-semibold text-slate-600 dark:text-slate-300">Category:</span> {tpl.category}
                        </div>
                        <div className="text-[10.5px] text-slate-500 dark:text-slate-400 break-words leading-snug mt-0.5 @[740px]:hidden tabular-nums">
                          <span className="font-semibold text-slate-600 dark:text-slate-300">Duration:</span> {tpl.estimatedMinutes} mins
                        </div>
                        <div className="text-[10.5px] text-slate-500 dark:text-slate-400 break-words leading-snug mt-0.5 @[840px]:hidden">
                          <span className="font-semibold text-slate-600 dark:text-slate-300">Patch Test:</span> {tpl.requiresPatchTest ? '48h Required' : 'Optional'}
                        </div>
                      </td>
                      <td className="hidden @[620px]:table-cell py-2.5 px-2.5 @[960px]:px-4 text-center align-middle text-slate-700 dark:text-zinc-300 font-medium break-words leading-snug">
                        {tpl.category}
                      </td>
                      <td className="hidden @[740px]:table-cell py-2.5 px-2.5 @[960px]:px-4 text-center align-middle text-slate-600 dark:text-zinc-400 tabular-nums">
                        {tpl.estimatedMinutes} mins
                      </td>
                      <td className="hidden @[840px]:table-cell py-2.5 px-2.5 @[960px]:px-4 text-center align-middle">
                        {tpl.requiresPatchTest ? (
                          <span className="text-[11px] font-semibold text-amber-700 dark:text-amber-300/85">
                            48h Required
                          </span>
                        ) : (
                          <span className="text-slate-400 dark:text-zinc-500">Optional</span>
                        )}
                      </td>
                      <td className="py-2.5 px-2.5 @[960px]:px-4 text-center align-middle font-semibold text-slate-800 dark:text-zinc-200 tabular-nums">
                        {tpl.activeSubmissionsCount || 0} Signed
                      </td>
                      <td className="py-2.5 pl-2 pr-3 @[960px]:px-4 text-center align-middle whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                        <div className="inline-flex flex-nowrap items-center justify-center gap-1 whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => handleToggleDispatchTemplate(tpl)}
                            className="tahoe-touch-target relative px-2.5 py-1 rounded-lg bg-slate-50 hover:bg-slate-100 dark:bg-white/[0.06] dark:hover:bg-white/[0.11] border border-slate-200 dark:border-white/[0.12] text-[11px] font-semibold text-slate-700 dark:text-zinc-200 inline-flex items-center gap-1 transition cursor-pointer"
                            title="Send signing link to client phone"
                          >
                            <Send className="w-3 h-3 text-slate-500 dark:text-zinc-400" />
                            <span>Send</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleToggleQrTemplate(tpl)}
                            className="tahoe-touch-target relative p-1.5 rounded-lg text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/[0.08] transition cursor-pointer"
                            title="Show In-Salon Scan QR Code"
                            aria-label={`Show QR code for ${tpl.title}`}
                          >
                            <QrCode className="w-3.5 h-3.5" />
                          </button>
                          {isMobileOrTablet && (
                            <button
                              type="button"
                              onClick={() => handleToggleFillTemplate(tpl)}
                              className="tahoe-touch-target relative px-2 py-1 rounded-lg border border-slate-200 dark:border-white/[0.12] bg-slate-50 dark:bg-white/[0.06] hover:bg-slate-100 dark:hover:bg-white/[0.11] text-slate-700 dark:text-zinc-200 text-[11px] font-semibold inline-flex items-center gap-1 transition cursor-pointer"
                            >
                              <span>Chairside</span>
                              <ArrowRight className="w-3 h-3" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => handleOpenEditTemplate(tpl)}
                            className="tahoe-touch-target relative p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/[0.08] transition cursor-pointer"
                            title="Edit template"
                            aria-label={`Edit ${tpl.title}`}
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setDeleteTargetSub(null);
                              setDeleteTargetTpl({ id: tpl._id, title: tpl.title, anchorEl: e.currentTarget });
                            }}
                            className="tahoe-touch-target relative p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition cursor-pointer"
                            title="Delete template"
                            aria-label={`Delete ${tpl.title}`}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile Template Cards */}
            <div className={`${SALON_MOBILE_CARD_GRID_CLASS} p-2`}>
              {paginatedTemplates.map((tpl) => (
                <div key={`mob_tpl_${tpl._id}`} className="p-2.5 rounded-xl salon-tahoe-grid-card flex flex-col justify-between gap-1.5">
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-start justify-between gap-1.5">
                      <span className="inline-block text-[10px] font-semibold px-1.5 py-0.5 rounded-md bg-slate-100 dark:bg-white/[0.06] text-slate-700 dark:text-zinc-300 border border-slate-200/80 dark:border-white/[0.1]">
                        {tpl.category}
                      </span>
                      <div className="text-right shrink-0 tabular-nums text-[10.5px] text-slate-500 dark:text-slate-400">
                        <span className="font-semibold text-slate-800 dark:text-zinc-200">
                          {tpl.activeSubmissionsCount || 0} Signed
                        </span>
                        <span> · {tpl.estimatedMinutes}m · {tpl.fields?.length || 0}Q</span>
                      </div>
                    </div>
                    <div className="font-bold text-[13px] text-slate-900 dark:text-white break-words leading-snug">
                      {tpl.title}
                    </div>
                    {tpl.description && (
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 break-words leading-snug max-h-12 overflow-y-auto overscroll-contain scrollbar-none">
                        {tpl.description}
                      </p>
                    )}

                    {tpl.requiresPatchTest && (
                      <div className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-50 dark:bg-white/[0.05] border border-amber-200/80 dark:border-white/[0.1] text-[10px] font-semibold text-amber-800 dark:text-zinc-300">
                        <ShieldCheck className="w-3 h-3 text-amber-600 dark:text-amber-400/85" />
                        <span>48h Patch Test</span>
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 pt-1.5 border-t border-slate-100 dark:border-white/[0.07]">
                    <button
                      type="button"
                      onClick={() => handleToggleDispatchTemplate(tpl)}
                      className="tahoe-touch-target relative flex-1 min-w-[96px] min-h-[38px] py-1.5 px-2.5 rounded-xl bg-slate-900 dark:bg-white/[0.08] border border-transparent dark:border-white/[0.12] text-white dark:text-zinc-100 text-[11.5px] font-semibold inline-flex items-center justify-center gap-1 cursor-pointer"
                    >
                      <Send className="w-3 h-3" />
                      <span>Send</span>
                    </button>
                    {isMobileOrTablet && (
                      <button
                        type="button"
                        onClick={() => handleToggleFillTemplate(tpl)}
                        className="tahoe-touch-target relative min-h-[38px] px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-white/[0.12] bg-slate-50 dark:bg-white/[0.06] text-slate-700 dark:text-zinc-200 text-[11.5px] font-semibold inline-flex items-center justify-center gap-1 cursor-pointer"
                      >
                        <span>Fill</span>
                        <ArrowRight className="w-3 h-3" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleToggleQrTemplate(tpl)}
                      className="tahoe-touch-target relative min-h-[38px] min-w-[38px] p-1.5 rounded-xl border border-slate-200 dark:border-white/[0.12] text-slate-600 dark:text-zinc-300 inline-flex items-center justify-center cursor-pointer"
                      title="Show In-Salon Scan QR Code"
                      aria-label={`Show QR code for ${tpl.title}`}
                    >
                      <QrCode className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleOpenEditTemplate(tpl)}
                      className="tahoe-touch-target relative min-h-[38px] min-w-[38px] p-1.5 rounded-xl border border-slate-200 dark:border-white/[0.12] text-slate-500 hover:text-slate-700 dark:text-slate-300 inline-flex items-center justify-center cursor-pointer"
                      title="Edit template"
                      aria-label={`Edit ${tpl.title}`}
                    >
                      <Edit2 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setDeleteTargetSub(null);
                        setDeleteTargetTpl({ id: tpl._id, title: tpl.title, anchorEl: e.currentTarget });
                      }}
                      className="tahoe-touch-target relative min-h-[38px] min-w-[38px] p-1.5 rounded-xl border border-slate-200 dark:border-white/[0.12] text-slate-500 hover:text-rose-600 dark:text-slate-300 inline-flex items-center justify-center cursor-pointer"
                      title="Delete template"
                      aria-label={`Delete ${tpl.title}`}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
            </div>
            </div>
          ) : (
          <div ref={formsCanvasRef} className="min-w-0 lg:flex-1 lg:min-h-0 lg:overflow-y-auto overscroll-contain scrollbar-none pb-2 @container">
          <SalonZoomCanvas modeKey="forms-templates-grid">
          <div className={SALON_STANDARD_GRID_COLS_CLASS}>
            {paginatedTemplates.map((tpl) => (
              <div
                key={tpl._id}
                className={`p-2.5 sm:p-3 rounded-2xl salon-tahoe-grid-card flex flex-col justify-between space-y-1.5 ${highlightedFormId === `tpl-${tpl._id}` ? 'salon-atlas-target-ring' : ''}`}
              >
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-1.5">
                    <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-md bg-slate-100 dark:bg-white/[0.06] text-slate-700 dark:text-zinc-300 border border-slate-200/80 dark:border-white/[0.1]">
                      {tpl.category}
                    </span>
                    <div className="flex items-center gap-1 text-[10px] text-slate-500 font-medium">
                      <Clock className="w-3 h-3 text-slate-400" />
                      <span className="tabular-nums">{tpl.estimatedMinutes}m · {tpl.fields?.length || 0} Qs</span>
                      <button
                        type="button"
                        onClick={() => handleOpenEditTemplate(tpl)}
                        className="tahoe-touch-target relative p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/[0.08] transition cursor-pointer"
                        title="Edit template"
                        aria-label={`Edit ${tpl.title}`}
                      >
                        <Edit2 className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setDeleteTargetSub(null);
                          setDeleteTargetTpl({ id: tpl._id, title: tpl.title, anchorEl: e.currentTarget });
                        }}
                        className="tahoe-touch-target relative p-1 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition cursor-pointer"
                        title="Delete template"
                        aria-label={`Delete ${tpl.title}`}
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  </div>

                  <h3 className="text-[13px] font-bold text-slate-900 dark:text-white leading-snug whitespace-normal break-words">
                    {tpl.title}
                  </h3>

                  <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug max-h-12 overflow-y-auto overscroll-contain scrollbar-none">
                    {tpl.description}
                  </p>

                  {tpl.requiresPatchTest && (
                    <div className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-50 dark:bg-white/[0.05] border border-amber-200/80 dark:border-white/[0.1] text-[10px] font-semibold text-amber-800 dark:text-zinc-300">
                      <ShieldCheck className="w-3 h-3 text-amber-600 dark:text-amber-400/85" />
                      <span>48h Patch Test Required</span>
                    </div>
                  )}

                  {/* Required services tags */}
                  {tpl.requiredForServices && tpl.requiredForServices.length > 0 && (
                    <div className="flex flex-wrap gap-1 pt-0.5">
                      {tpl.requiredForServices.map((srv, idx) => (
                        <span
                          key={idx}
                          className="text-[9.5px] font-medium px-1.5 py-0.5 rounded-md bg-slate-50 dark:bg-[#22242c] border border-slate-200 dark:border-white/[0.12] text-slate-700 dark:text-slate-300"
                        >
                          {srv}
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                {/* 1-Click Action Buttons */}
                <div className="pt-1.5 border-t border-slate-200/70 dark:border-white/[0.09] flex flex-wrap items-center justify-between gap-1.5">
                  <div className="flex items-center gap-1 text-[10.5px] text-slate-500 tabular-nums">
                    <CheckCircle2 className="w-3 h-3 text-emerald-500" />
                    <span>{tpl.activeSubmissionsCount || 0} Signed</span>
                  </div>

                  <div className="flex flex-wrap items-center gap-1">
                    <button
                      type="button"
                      onClick={() => handleToggleQrTemplate(tpl)}
                      className="tahoe-touch-target relative min-h-[34px] min-w-[34px] sm:min-h-0 sm:min-w-0 p-1 rounded-lg border border-slate-200 dark:border-white/[0.12] hover:bg-slate-50 dark:hover:bg-white/[0.08] text-slate-600 dark:text-slate-300 inline-flex items-center justify-center transition cursor-pointer"
                      title="Show In-Salon Scan QR Code"
                      aria-label={`Show QR code for ${tpl.title}`}
                    >
                      <QrCode className="w-3.5 h-3.5" />
                    </button>

                    <button
                      type="button"
                      onClick={() => handleToggleDispatchTemplate(tpl)}
                      className="tahoe-touch-target relative min-h-[34px] sm:min-h-0 px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 dark:bg-white/[0.08] dark:hover:bg-white/[0.14] border border-transparent dark:border-white/[0.12] text-white dark:text-zinc-100 text-[11px] font-semibold transition inline-flex items-center gap-1 cursor-pointer shadow-2xs"
                    >
                      <Send className="w-3 h-3" />
                      <span>Send Form</span>
                    </button>

                    {isMobileOrTablet && (
                      <button
                        type="button"
                        onClick={() => handleToggleFillTemplate(tpl)}
                        className="tahoe-touch-target relative min-h-[34px] sm:min-h-0 px-2 py-1 rounded-lg border border-slate-200 dark:border-white/[0.12] bg-slate-50 dark:bg-white/[0.06] hover:bg-slate-100 dark:hover:bg-white/[0.11] text-slate-700 dark:text-zinc-200 text-[11px] font-semibold transition inline-flex items-center gap-1 cursor-pointer"
                      >
                        <span>Fill</span>
                        <ArrowRight className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
          </SalonZoomCanvas>
          </div>
          )
        )}

        {/* ── TAB 3: ALLERGY & FLOOR WATCHLIST ── */}
        {activeTab === 'allergies' && (
          <div className="lg:flex-1 lg:min-h-0 flex flex-col gap-2.5">
            <div className="px-3.5 py-2 rounded-xl bg-rose-50/75 dark:bg-rose-950/30 border border-rose-200/80 dark:border-rose-500/25 flex items-center gap-2.5 shrink-0">
              <div className="w-6 h-6 rounded-lg bg-rose-100 dark:bg-rose-900/60 text-rose-700 dark:text-rose-300 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-3.5 h-3.5" />
              </div>
              <p className="text-[11.5px] text-rose-800 dark:text-rose-200 leading-snug">
                <span className="font-semibold">Floor Safety Precaution:</span> Stylists must review sensitivity alerts before applying chemical color, bleach, acids, or deep pressure massage.
              </p>
            </div>

            {flaggedSubmissions.length === 0 ? (
              <div className="salon-tahoe-table-shell rounded-2xl p-12 text-center text-xs text-slate-400">
                No active allergy or sensitivity flags reported for this period.
              </div>
            ) : (
              <div ref={formsCanvasRef} className="@container lg:flex-1 lg:min-h-0 flex flex-col">
                <div className="h-fit max-h-full flex flex-col salon-tahoe-table-shell rounded-2xl overflow-hidden">
                  <div className="hidden md:block overflow-x-auto overscroll-x-contain lg:flex-1 lg:min-h-0 lg:overflow-y-auto overscroll-contain scrollbar-none">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead className="sticky top-0 z-10 bg-slate-50/95 dark:bg-[#16171e]/95 backdrop-blur-sm">
                        <tr className="bg-slate-50/70 dark:bg-[#181920]/70 border-b border-slate-100 dark:border-white/[0.09] text-slate-500 dark:text-slate-400 font-semibold text-[11px]">
                          <th className="py-2.5 px-3 @[960px]:px-4 text-center align-middle whitespace-nowrap">Client</th>
                          <th className="py-2.5 px-2.5 @[960px]:px-4 text-center align-middle whitespace-nowrap">Allergy / Sensitivity Alert</th>
                          <th className="hidden @[640px]:table-cell py-2.5 px-2.5 @[960px]:px-4 text-center align-middle whitespace-nowrap">Source Form</th>
                          <th className="hidden @[760px]:table-cell py-2.5 px-2.5 @[960px]:px-4 text-center align-middle whitespace-nowrap">Recorded Date</th>
                          <th className="py-2.5 pl-2 pr-3 @[960px]:px-4 text-center align-middle whitespace-nowrap">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-white/[0.06]">
                        {paginatedAllergies.map((s) => (
                          <tr
                            key={`tbl_allergy_${s._id}`}
                            onClick={() => handleToggleViewSubmission(s)}
                            className={`transition cursor-pointer ${
                              activeViewSubmission?._id === s._id
                                ? 'bg-teal-50/50 dark:bg-teal-950/20'
                                : 'hover:bg-slate-50/70 dark:hover:bg-white/[0.04]'
                            }`}
                          >
                            <td className="py-2.5 px-3 @[960px]:px-4 text-left align-middle">
                              <div className="font-bold text-slate-900 dark:text-white break-words leading-snug">
                                {s.clientName}
                              </div>
                              <div className="text-[11px] text-slate-400 tabular-nums break-words mt-0.5">
                                {s.clientPhone}
                                {s.stylistName ? ` · ${s.stylistName}` : ''}
                              </div>
                              <div className="text-[10.5px] text-slate-500 dark:text-slate-400 break-words leading-snug mt-0.5 @[640px]:hidden">
                                <span className="font-semibold text-slate-600 dark:text-slate-300">Source Form:</span>{' '}
                                {s.formTitle}
                              </div>
                              <div className="text-[10.5px] text-slate-500 dark:text-slate-400 tabular-nums mt-0.5 @[760px]:hidden">
                                <span className="font-semibold text-slate-600 dark:text-slate-300">Recorded Date:</span>{' '}
                                {s.submittedAt
                                  ? new Date(s.submittedAt).toLocaleDateString('en-IN', {
                                      day: '2-digit',
                                      month: 'short',
                                      year: 'numeric',
                                    })
                                  : 'Today'}
                              </div>
                            </td>

                            <td className="py-2.5 px-2.5 @[960px]:px-4 text-center align-middle">
                              <div className="inline-flex flex-wrap items-center justify-center gap-1">
                                {s.allergyDetails && s.allergyDetails.length > 0 ? (
                                  s.allergyDetails.map((a, i) => (
                                    <span
                                      key={i}
                                      className="inline-flex items-center gap-1 text-[10.5px] font-semibold px-2 py-0.5 rounded-md bg-rose-50 dark:bg-rose-500/[0.12] text-rose-700 dark:text-rose-300 border border-rose-200/80 dark:border-rose-500/25"
                                    >
                                      <AlertTriangle className="w-3 h-3 shrink-0" />
                                      <span>{a}</span>
                                    </span>
                                  ))
                                ) : (
                                  <span className="text-[11px] font-semibold text-rose-600 dark:text-rose-400">
                                    Flagged for Review
                                  </span>
                                )}
                              </div>
                            </td>

                            <td className="hidden @[640px]:table-cell py-2.5 px-2.5 @[960px]:px-4 text-center align-middle">
                              <div className="font-semibold text-slate-800 dark:text-zinc-200 break-words leading-snug">
                                {s.formTitle}
                              </div>
                              {s.category && (
                                <div className="text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5">
                                  {s.category}
                                </div>
                              )}
                            </td>

                            <td className="hidden @[760px]:table-cell py-2.5 px-2.5 @[960px]:px-4 text-center align-middle text-slate-500 dark:text-zinc-400 tabular-nums">
                              {s.submittedAt ? (
                                <>
                                  <div>
                                    {new Date(s.submittedAt).toLocaleDateString('en-IN', {
                                      day: '2-digit',
                                      month: 'short',
                                      year: 'numeric',
                                    })}
                                  </div>
                                  <div className="text-[10.5px] text-slate-400 mt-0.5">
                                    {new Date(s.submittedAt).toLocaleTimeString([], {
                                      hour: '2-digit',
                                      minute: '2-digit',
                                    })}
                                  </div>
                                </>
                              ) : (
                                'Today'
                              )}
                            </td>

                            <td
                              className="py-2.5 pl-2 pr-3 @[960px]:px-4 text-center align-middle whitespace-nowrap"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <div className="inline-flex flex-nowrap items-center justify-center gap-1 whitespace-nowrap">
                                <button
                                  type="button"
                                  onClick={() => handleToggleViewSubmission(s)}
                                  className="tahoe-touch-target relative px-2.5 py-1 rounded-lg bg-slate-50 hover:bg-slate-100 dark:bg-white/[0.06] dark:hover:bg-white/[0.11] border border-slate-200 dark:border-white/[0.12] text-[11px] font-semibold text-slate-700 dark:text-zinc-200 inline-flex items-center gap-1 transition cursor-pointer"
                                >
                                  <ListChecks className="w-3.5 h-3.5 text-slate-500 dark:text-zinc-400" />
                                  <span>View</span>
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  {/* Mobile Allergy Watchlist Cards */}
                  <div className={`${SALON_MOBILE_CARD_GRID_CLASS} p-2`}>
                    {paginatedAllergies.map((s) => (
                      <div
                        key={`mob_allergy_${s._id}`}
                        onClick={() => handleToggleViewSubmission(s)}
                        className="p-2.5 rounded-xl salon-tahoe-grid-card flex flex-col justify-between gap-1.5 cursor-pointer text-xs"
                      >
                        <div className="space-y-1 min-w-0">
                          <div className="flex items-start justify-between gap-1.5">
                            <div className="min-w-0">
                              <div className="font-bold text-[13px] text-slate-900 dark:text-white break-words leading-snug">
                                {s.clientName}
                              </div>
                              <div className="text-[10.5px] text-slate-500 dark:text-zinc-400 tabular-nums mt-0.5">
                                {s.clientPhone}
                                {s.stylistName ? ` · ${s.stylistName}` : ''}
                              </div>
                            </div>
                            <span className="text-[10px] text-slate-500 dark:text-zinc-400 tabular-nums shrink-0">
                              {s.submittedAt
                                ? new Date(s.submittedAt).toLocaleDateString('en-IN', {
                                    day: '2-digit',
                                    month: 'short',
                                  })
                                : 'Today'}
                            </span>
                          </div>
                          <div className="text-[11px] font-medium text-slate-700 dark:text-zinc-300 break-words leading-snug">
                            {s.formTitle}
                          </div>
                          <div className="flex flex-wrap gap-1">
                            {s.allergyDetails?.map((a, i) => (
                              <span
                                key={i}
                                className="inline-flex items-center gap-1 text-[9.5px] font-semibold px-1.5 py-0.5 rounded-md bg-rose-50 dark:bg-rose-500/[0.12] text-rose-700 dark:text-rose-300 border border-rose-200/80 dark:border-rose-500/25"
                              >
                                <AlertTriangle className="w-2.5 h-2.5 shrink-0" />
                                <span>{a}</span>
                              </span>
                            ))}
                          </div>
                        </div>
                        <div className="pt-1 border-t border-slate-100 dark:border-white/[0.07] flex justify-end" onClick={(e) => e.stopPropagation()}>
                          <button
                            type="button"
                            onClick={() => handleToggleViewSubmission(s)}
                            className="tahoe-touch-target relative min-h-[36px] px-2.5 py-1 rounded-xl border border-slate-200 dark:border-white/[0.12] bg-white dark:bg-white/[0.06] text-[11px] font-semibold text-slate-700 dark:text-zinc-200 inline-flex items-center gap-1 cursor-pointer"
                          >
                            <ListChecks className="w-3.5 h-3.5 text-slate-500 dark:text-zinc-400" />
                            <span>View</span>
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
      </div>

      <SalonSplitInspector
        isOpen={isFormsInspectorOpen}
        panelKey={formsPanelKey}
        onClose={closeAllFormInspectors}
        surface="glass"
        size="standard"
        ariaLabel="Consultation Form Inspector"
      >
        {/* 0. Create / Edit Consultation Template */}
        {isCreateTemplateOpen && (
          <div className="flex flex-col flex-initial min-h-0 max-h-full overflow-hidden">
            <div className="px-4 py-3.5 flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2 min-w-0">
                <div className="w-8 h-8 rounded-lg bg-teal-50 dark:bg-teal-950/60 border border-teal-200/80 dark:border-teal-800/80 text-teal-600 dark:text-teal-400 flex items-center justify-center shrink-0">
                  <ClipboardList className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white truncate">
                    {editingTemplate ? 'Edit Consultation Template' : 'Create Consultation Template'}
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                    Custom digital consent &amp; intake form
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={closeAllFormInspectors}
                aria-label="Close template builder"
                className="tahoe-touch-target relative w-7 h-7 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 flex items-center justify-center hover:bg-white/70 dark:hover:bg-white/[0.08] transition cursor-pointer shrink-0"
              >
                <XCircle className="w-4 h-4" />
              </button>
            </div>

            <SalonPagedForm
              resetKey={`create-form-tpl-${isCreateTemplateOpen}-${editingTemplate?._id || 'new'}`}
              onSubmit={handleCreateTemplate}
              onCancel={closeAllFormInspectors}
              submitLabel={editingTemplate ? 'Save Changes' : 'Create Template'}
              submittingLabel="Saving..."
              isSubmitting={isCreatingTemplate}
              footerClassName="!bg-transparent !border-t-0"
              blocks={[
                {
                  id: 'tpl-title',
                  content: (
                    <div className="space-y-1 min-w-0">
                      <label className="text-[11px] font-bold text-slate-700 dark:text-slate-300">
                        Form Title *
                      </label>
                      <input
                        type="text"
                        required
                        placeholder="e.g. Keratin Treatment Consent Form"
                        value={templateDraft.title}
                        onChange={e => setTemplateDraft(d => ({ ...d, title: e.target.value }))}
                        className="w-full min-w-0 px-3 py-2 text-base sm:text-xs rounded-xl bg-white/82 focus:bg-white dark:bg-white/[0.06] dark:focus:bg-white/[0.1] border border-slate-200/85 dark:border-white/10 text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-slate-400"
                      />
                    </div>
                  ),
                },
                {
                  id: 'tpl-meta',
                  content: (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <div className="space-y-1 min-w-0">
                        <label className="text-[11px] font-bold text-slate-700 dark:text-slate-300">
                          Category
                        </label>
                        <SalonSelect
                          value={templateDraft.category}
                          onChange={e => setTemplateDraft(d => ({ ...d, category: e.target.value }))}
                          className="w-full min-w-0 px-2.5 py-2 text-base sm:text-xs rounded-xl bg-white/82 focus:bg-white dark:bg-white/[0.06] dark:focus:bg-white/[0.1] border border-slate-200/85 dark:border-white/10 text-slate-900 dark:text-white cursor-pointer"
                        >
                          {categories.filter(c => c.id !== 'all').map(c => (
                            <option key={c.id} value={c.id}>
                              {c.label}
                            </option>
                          ))}
                        </SalonSelect>
                      </div>
                      <div className="space-y-1 min-w-0">
                        <label className="text-[11px] font-bold text-slate-700 dark:text-slate-300">
                          Est. Time (mins)
                        </label>
                        <input
                          type="number"
                          min="1"
                          max="30"
                          value={templateDraft.estimatedMinutes}
                          onChange={e => setTemplateDraft(d => ({ ...d, estimatedMinutes: Number(e.target.value) || 3 }))}
                          className="w-full min-w-0 px-3 py-2 text-base sm:text-xs rounded-xl bg-white/82 focus:bg-white dark:bg-white/[0.06] dark:focus:bg-white/[0.1] border border-slate-200/85 dark:border-white/10 text-slate-900 dark:text-white tabular-nums"
                        />
                      </div>
                    </div>
                  ),
                },
                {
                  id: 'tpl-patch-toggle',
                  content: (
                    <div
                      onClick={() =>
                        setTemplateDraft(d => ({ ...d, requiresPatchTest: !d.requiresPatchTest }))
                      }
                      className="min-h-[44px] sm:min-h-0 flex items-center justify-between gap-3 px-3 py-2 rounded-xl bg-white/80 dark:bg-white/[0.06] border border-slate-200/85 dark:border-white/10 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer select-none"
                    >
                      <span>Require 48-hour patch test verification date</span>
                      <TahoeSwitch
                        checked={templateDraft.requiresPatchTest}
                        onChange={(next) =>
                          setTemplateDraft(d => ({ ...d, requiresPatchTest: next }))
                        }
                        label="Require 48-hour patch test verification date"
                        size="mini"
                      />
                    </div>
                  ),
                },
                {
                  id: 'tpl-description',
                  content: (
                    <textarea
                      rows={2}
                      placeholder="Brief client instruction shown above form..."
                      value={templateDraft.description}
                      onChange={e => setTemplateDraft(d => ({ ...d, description: e.target.value }))}
                      className="w-full min-w-0 px-3 py-2 text-base sm:text-xs rounded-xl bg-white/82 focus:bg-white dark:bg-white/[0.06] dark:focus:bg-white/[0.1] border border-slate-200/85 dark:border-white/10 text-slate-900 dark:text-white resize-none"
                    />
                  ),
                },
                {
                  id: 'tpl-questions-header',
                  content: (
                    <div className="flex items-center justify-between pt-0.5">
                      <label className="text-[11px] font-bold text-slate-700 dark:text-slate-300">
                        Questionnaire Fields ({templateDraft.fields.length})
                      </label>
                      <button
                        type="button"
                        onClick={() =>
                          setTemplateDraft(d => ({
                            ...d,
                            fields: [
                              ...d.fields,
                              {
                                id: `f_${Date.now().toString(36)}`,
                                label: '',
                                type: 'text',
                                required: false,
                                isAllergyTrigger: false,
                                options: '',
                              },
                            ],
                          }))
                        }
                        className="tahoe-touch-target relative text-[11px] font-semibold text-teal-600 dark:text-teal-400 hover:underline cursor-pointer"
                      >
                        + Add Question
                      </button>
                    </div>
                  ),
                },
                ...templateDraft.fields.map(
                  (field, idx): SalonPagedFormBlock => ({
                    id: `tpl-question-${field.id}`,
                    content: (
                      <div className="p-2.5 rounded-xl bg-white/75 dark:bg-white/[0.05] border border-slate-200/80 dark:border-white/10 space-y-1.5 min-w-0">
                        <div className="flex items-center gap-1.5">
                          <input
                            type="text"
                            required
                            placeholder={`Question ${idx + 1} label`}
                            value={field.label}
                            onChange={e =>
                              setTemplateDraft(d => ({
                                ...d,
                                fields: d.fields.map((item, i) =>
                                  i === idx ? { ...item, label: e.target.value } : item
                                ),
                              }))
                            }
                            className="flex-1 min-w-0 px-2.5 py-1.5 text-base sm:text-xs rounded-lg bg-white/85 dark:bg-white/[0.06] border border-slate-200/85 dark:border-white/10 text-slate-900 dark:text-white"
                          />
                          {templateDraft.fields.length > 1 && (
                            <button
                              type="button"
                              onClick={() =>
                                setTemplateDraft(d => ({
                                  ...d,
                                  fields: d.fields.filter((_, i) => i !== idx),
                                }))
                              }
                              className="tahoe-touch-target relative p-1.5 rounded-lg text-slate-400 hover:text-rose-500 cursor-pointer shrink-0"
                              title="Remove field"
                              aria-label={`Remove question ${idx + 1}`}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <SalonSelect
                            value={field.type}
                            onChange={e =>
                              setTemplateDraft(d => ({
                                ...d,
                                fields: d.fields.map((item, i) =>
                                  i === idx
                                    ? { ...item, type: e.target.value as 'boolean' | 'text' | 'select' }
                                    : item
                                ),
                              }))
                            }
                            className="min-w-0 px-2 py-1 text-base sm:text-[11px] rounded-lg bg-white/85 dark:bg-white/[0.06] border border-slate-200/85 dark:border-white/10 text-slate-700 dark:text-slate-300"
                          >
                            <option value="boolean">Yes / No Toggle</option>
                            <option value="text">Text Response</option>
                            <option value="select">Multiple Choice</option>
                          </SalonSelect>
                          <div className="flex flex-wrap items-center gap-3">
                            {field.type === 'boolean' && (
                              <label className="tahoe-touch-target relative min-h-[36px] sm:min-h-0 flex items-center gap-1.5 text-[11px] text-amber-700 dark:text-amber-300 cursor-pointer">
                                <input
                                  type="checkbox"
                                  checked={Boolean(field.isAllergyTrigger)}
                                  onChange={e =>
                                    setTemplateDraft(d => ({
                                      ...d,
                                      fields: d.fields.map((item, i) =>
                                        i === idx ? { ...item, isAllergyTrigger: e.target.checked } : item
                                      ),
                                    }))
                                  }
                                  className="w-4 h-4 sm:w-3.5 sm:h-3.5 rounded border-amber-300 text-amber-600"
                                />
                                <span>Allergy alert</span>
                              </label>
                            )}
                            <label className="tahoe-touch-target relative min-h-[36px] sm:min-h-0 flex items-center gap-1.5 text-[11px] text-slate-500 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={field.required}
                                onChange={e =>
                                  setTemplateDraft(d => ({
                                    ...d,
                                    fields: d.fields.map((item, i) =>
                                      i === idx ? { ...item, required: e.target.checked } : item
                                    ),
                                  }))
                                }
                                className="w-4 h-4 sm:w-3.5 sm:h-3.5 rounded border-slate-300 text-teal-600"
                              />
                              <span>Required</span>
                            </label>
                          </div>
                        </div>
                        {field.type === 'select' && (
                          <input
                            type="text"
                            placeholder="Options (comma separated, e.g. Mild, Moderate, Sensitive)"
                            value={field.options}
                            onChange={e =>
                              setTemplateDraft(d => ({
                                ...d,
                                fields: d.fields.map((item, i) =>
                                  i === idx ? { ...item, options: e.target.value } : item
                                ),
                              }))
                            }
                            className="w-full min-w-0 px-2.5 py-1 text-base sm:text-[11px] rounded-lg bg-white/85 dark:bg-white/[0.06] border border-slate-200/85 dark:border-white/10 text-slate-900 dark:text-white"
                          />
                        )}
                      </div>
                    ),
                  })
                ),
              ] satisfies SalonPagedFormBlock[]}
            />
          </div>
        )}

        {/* 1. Fill Form Modal (Tablet) */}
        {activeFillTemplate && (
          <FillFormModal
            template={activeFillTemplate}
            onClose={closeAllFormInspectors}
            onSuccess={handleFormSubmitted}
            tenantId={tenant?.id}
          />
        )}

        {/* 2. View Submission Document Modal */}
        {activeViewSubmission && (
          <ViewSubmissionModal
            submission={activeViewSubmission}
            template={templates.find(t => t._id === activeViewSubmission.templateId) || null}
            onClose={closeAllFormInspectors}
            onStatusChange={(updated) => {
              setActiveViewSubmission(updated);
              setSubmissions(prev => prev.map(s => (s._id === updated._id ? updated : s)));
              fetchFormsData();
              showToast('Consultation record status updated', 'success');
              window.dispatchEvent(new CustomEvent('salon-data-updated'));
            }}
            onSendWhatsApp={async () => {
              try {
                await apiClient(
                  `/api/salon/forms/submissions/${activeViewSubmission._id}/send-copy`,
                  { method: 'POST' }
                );
                showToast(`Signed consultation copy sent to ${activeViewSubmission.clientPhone} via WhatsApp`, 'success');
              } catch (err: unknown) {
                showToast(err instanceof Error ? err.message : 'Failed to dispatch signed copy via WhatsApp', 'error');
              }
            }}
          />
        )}

        {/* 3. New Consultation Form / Send Phone Signing Link */}
        {(isNewFormOpen || activeDispatchTemplate) && (
          <DispatchWhatsAppModal
            template={activeDispatchTemplate}
            templates={templates}
            onClose={closeAllFormInspectors}
            onSuccess={handleFormDispatched}
            tenantId={tenant?.id}
            tenantName={tenant?.name}
          />
        )}

        {/* 4. In-Salon QR Scan Modal */}
        {activeQrTemplate && (
          <FormQrModal
            template={activeQrTemplate}
            tenantSlug={tenant?.slug}
            onClose={closeAllFormInspectors}
          />
        )}
      </SalonSplitInspector>
      </div>
      </MotionConfig>

      <SalonConfirmDialog
        open={Boolean(deleteTargetSub || deleteTargetTpl)}
        title={deleteTargetTpl ? 'Delete Consultation Template' : 'Delete Form Submission'}
        description={
          deleteTargetTpl
            ? `Delete template "${deleteTargetTpl.title}"? Previously signed client records will be preserved.`
            : 'Permanently remove this client consultation record?'
        }
        confirmLabel={deleteTargetTpl ? 'Delete Template' : 'Delete Record'}
        isBusy={isDeletingSub}
        anchorEl={deleteTargetTpl?.anchorEl ?? deleteTargetSub?.anchorEl ?? null}
        onConfirm={deleteTargetTpl ? confirmDeleteTemplate : confirmDeleteSubmission}
        onCancel={() => {
          setDeleteTargetSub(null);
          setDeleteTargetTpl(null);
        }}
      />

      {/* ── Toast Floating Notice ── */}
      <SalonNoticeToast
        notice={toastMsg}
        onDismiss={() => setToastMsg(null)}
      />
    </div>
  );
};

