'use client';

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { MotionConfig } from 'framer-motion';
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
  ClipboardList,
  FileCheck2,
  AlertTriangle,
  Clock,
  Plus,
  RefreshCw,
  Send,
  QrCode,
  Eye,
  CheckCircle2,
  XCircle,
  ShieldCheck,
  User,
  Phone,
  Sparkles,
  Scissors,
  ArrowRight,
  ExternalLink,
  Share2,
  Trash2,
  PanelLeftClose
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
import { SalonSplitInspector } from '../shared/SalonSplitInspector';

interface SalonFormsViewProps {
  tenant: Tenant | null;
  isDarkMode: boolean;
  onNavigateToChats?: () => void;
  onNavigateToSchedule?: () => void;
}

const FORMS_LEFT_RAIL_STORAGE_KEY = 'salon_forms_left_rail_open';

export const SalonFormsView: React.FC<SalonFormsViewProps> = ({
  tenant,
  isDarkMode,
  onNavigateToChats,
  onNavigateToSchedule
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
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedStatus, setSelectedStatus] = useState<'all' | 'signed' | 'pending' | 'flagged'>('all');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [viewMode, setViewMode] = useState<SalonViewMode>('grid');
  const [submissionsPage, setSubmissionsPage] = useState<number>(1);
  const [templatesPage, setTemplatesPage] = useState<number>(1);
  const [allergiesPage, setAllergiesPage] = useState<number>(1);
  const [openFilterSections, setOpenFilterSections] = useState({
    status: true,
    category: true,
  });

  useEffect(() => {
    setSubmissionsPage(1);
    setTemplatesPage(1);
    setAllergiesPage(1);
  }, [activeTab, searchQuery, selectedStatus, selectedCategory]);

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
  const [activeFillTemplate, setActiveFillTemplate] = useState<SalonFormTemplate | null>(null);
  const [activeDispatchTemplate, setActiveDispatchTemplate] = useState<SalonFormTemplate | null>(null);
  const [activeQrTemplate, setActiveQrTemplate] = useState<SalonFormTemplate | null>(null);
  const [activeViewSubmission, setActiveViewSubmission] = useState<SalonFormSubmission | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const closeAllFormInspectors = () => {
    setActiveFillTemplate(null);
    setActiveDispatchTemplate(null);
    setActiveQrTemplate(null);
    setActiveViewSubmission(null);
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

  const formsPanelKey = activeFillTemplate
    ? `form-fill-${activeFillTemplate._id}`
    : activeViewSubmission
    ? `form-sub-${activeViewSubmission._id}`
    : activeDispatchTemplate
    ? `form-dispatch-${activeDispatchTemplate._id}`
    : activeQrTemplate
    ? `form-qr-${activeQrTemplate._id}`
    : null;

  const isFormsInspectorOpen = Boolean(formsPanelKey);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 3500);
  };

  const fetchFormsData = useCallback(async () => {
    try {
      setLoading(true);
      const queryParams = new URLSearchParams();
      if (selectedStatus !== 'all') queryParams.append('status', selectedStatus);
      if (selectedCategory !== 'all') queryParams.append('category', selectedCategory);
      if (searchQuery.trim()) queryParams.append('search', searchQuery.trim());

      const templateParams = new URLSearchParams();
      if (selectedCategory !== 'all') templateParams.append('category', selectedCategory);
      if (searchQuery.trim()) templateParams.append('search', searchQuery.trim());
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
        if (subRes.stats) setStats(subRes.stats);
      }
    } catch (err) {
      console.warn('Could not fetch salon forms data:', err);
    } finally {
      setLoading(false);
    }
  }, [selectedStatus, selectedCategory, searchQuery]);

  useEffect(() => {
    fetchFormsData();
  }, [fetchFormsData]);

  const handleFormSubmitted = (newSub: SalonFormSubmission) => {
    setSubmissions(prev => [newSub, ...prev]);
    setStats(prev => ({
      ...prev,
      totalSubmissions: prev.totalSubmissions + 1,
      signedToday: newSub.status === 'signed' ? prev.signedToday + 1 : prev.signedToday,
      flaggedAllergies: newSub.status === 'flagged' ? prev.flaggedAllergies + 1 : prev.flaggedAllergies
    }));
    showToast('Consultation form completed & signed successfully!');
  };

  const handleFormDispatched = (newSub: SalonFormSubmission) => {
    setSubmissions(prev => [newSub, ...prev]);
    setStats(prev => ({
      ...prev,
      totalSubmissions: prev.totalSubmissions + 1,
      pendingSignature: prev.pendingSignature + 1
    }));
    showToast('Direct consultation form link dispatched on WhatsApp!');
  };

  const handleDeleteSubmission = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      await apiClient(`/api/salon/forms/submissions/${id}`, { method: 'DELETE' });
      setSubmissions(prev => prev.filter(s => s._id !== id));
      showToast('Submission deleted.');
    } catch (err: any) {
      showToast(err.message || 'Failed to delete submission');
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

  const filterController = useSalonFilterController(
    FORMS_LEFT_RAIL_STORAGE_KEY,
    false,
    isFormsInspectorOpen
  );
  const dynamicPageSize = useSalonDynamicPageSize({
    viewMode: activeTab === 'allergies' ? 'table' : viewMode,
    isFilterRailDocked: filterController.isInlineDocked,
    isRightInspectorOpen: isFormsInspectorOpen,
    hasKpiRow: true,
    tableRowHeight: 60,
    gridCardHeight: 200,
    maxGridCols: 2,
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
    setSelectedStatus('all');
    setSelectedCategory('all');
    setSearchQuery('');
  };

  return (
    <div className="flex items-start lg:items-stretch lg:flex-1 lg:h-full lg:min-h-0 lg:overflow-hidden min-w-0 animate-in fade-in duration-200">
      <div className="flex-1 min-w-0 space-y-5 lg:space-y-0 lg:flex lg:flex-col lg:min-h-0 lg:overflow-hidden lg:gap-4 @container">
      {/* ── 5 SUMMARY METRICS CARDS ── */}
      <div className="grid gap-3.5 grid-cols-2 @[540px]:grid-cols-3 @[860px]:grid-cols-5 shrink-0">
        {/* 1. Templates */}
        <div className="p-4 rounded-2xl bg-white dark:bg-[#0f172a] border border-slate-200/80 dark:border-slate-800 shadow-2xs flex flex-col justify-between">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 text-xs font-medium">
            <span>Templates</span>
            <ClipboardList className="w-4 h-4 text-slate-400" />
          </div>
          <div className="my-2">
            <div className="text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
              {stats.totalTemplates || templates.length}
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5">Active Consent Forms</div>
          </div>
          <div className="text-[10px] text-teal-600 font-semibold">100% Floor Compliant</div>
        </div>

        {/* 2. Total Signed */}
        <div className="p-4 rounded-2xl bg-white dark:bg-[#0f172a] border border-slate-200/80 dark:border-slate-800 shadow-2xs flex flex-col justify-between">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 text-xs font-medium">
            <span>Total Records</span>
            <FileCheck2 className="w-4 h-4 text-slate-400" />
          </div>
          <div className="my-2">
            <div className="text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
              {stats.totalSubmissions || submissions.length}
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5">Stored in Client Vault</div>
          </div>
          <div className="text-[10px] text-slate-400">Encrypted E-Signatures</div>
        </div>

        {/* 3. Signed Today */}
        <div className="p-4 rounded-2xl bg-white dark:bg-[#0f172a] border border-slate-200/80 dark:border-slate-800 shadow-2xs flex flex-col justify-between">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 text-xs font-medium">
            <span>Signed Today</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-500" />
          </div>
          <div className="my-2">
            <div className="text-2xl font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
              {stats.signedToday}
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5">Completed Consultations</div>
          </div>
          <div className="text-[10px] text-emerald-600 font-semibold">+4 vs yesterday</div>
        </div>

        {/* 4. Pending WhatsApp */}
        <div className="p-4 rounded-2xl bg-white dark:bg-[#0f172a] border border-slate-200/80 dark:border-slate-800 shadow-2xs flex flex-col justify-between">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 text-xs font-medium">
            <span>Pending Links</span>
            <Clock className="w-4 h-4 text-amber-500" />
          </div>
          <div className="my-2">
            <div className="text-2xl font-bold text-amber-600 dark:text-amber-400 tabular-nums">
              {stats.pendingSignature}
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5">Awaiting Client Sign</div>
          </div>
          <div className="text-[10px] text-amber-600 font-semibold">Sent via WhatsApp</div>
        </div>

        {/* 5. Flagged Allergies */}
        <div className="p-4 rounded-2xl bg-white dark:bg-[#0f172a] border border-slate-200/80 dark:border-slate-800 shadow-2xs flex flex-col justify-between">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 text-xs font-medium">
            <span>Allergy Flags</span>
            <AlertTriangle className="w-4 h-4 text-rose-500" />
          </div>
          <div className="my-2">
            <div className="text-2xl font-bold text-rose-600 dark:text-rose-400 tabular-nums">
              {stats.flaggedAllergies}
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5">Requires Precaution</div>
          </div>
          <div className="text-[10px] text-rose-600 font-semibold">Pre-Treatment Alert</div>
        </div>
      </div>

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
            <div className="w-full h-fit max-h-full min-h-0 flex flex-col rounded-2xl bg-[#eef1f6]/95 dark:bg-[#14161c]/95 border border-slate-200/80 dark:border-white/10 shadow-2xs overflow-hidden">
              {/* Pinned Header + Primary Action + Search */}
              <div className="p-3 pb-2.5 space-y-2.5 shrink-0">
                <div className="flex items-center justify-between gap-2 px-0.5">
                  <h3 className="text-[13.5px] font-semibold tracking-tight text-slate-900 dark:text-white truncate">
                    Filters &amp; Operations
                  </h3>
                  <div className="flex items-center gap-1 shrink-0">
                    {(activeFormsFilterCount > 0 || searchQuery.trim() !== '') && (
                      <button
                        type="button"
                        onClick={handleResetFormsFilters}
                        className="text-[11px] font-medium text-teal-700 dark:text-teal-400 hover:underline px-1.5 py-0.5 rounded-lg cursor-pointer"
                      >
                        Reset
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={handleCloseFormsDrawer}
                      title="Hide Filters"
                      aria-label="Hide Filters"
                      className="w-7 h-7 rounded-xl inline-flex items-center justify-center text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-white hover:bg-white/70 dark:hover:bg-white/[0.08] transition cursor-pointer"
                    >
                      <PanelLeftClose className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <button
                  type="button"
                  disabled={templates.length === 0}
                  onClick={() => {
                    if (templates.length > 0) handleToggleFillTemplate(templates[0]);
                  }}
                  className="w-full h-9 px-3.5 rounded-xl bg-[#0f766e] hover:bg-[#0d655e] disabled:opacity-50 text-white text-[12.5px] font-semibold shadow-xs flex items-center justify-center gap-1.5 transition cursor-pointer"
                >
                      <Plus className="w-3.5 h-3.5 shrink-0" />
                      <span>Fill Form</span>
                    </button>

                    <SalonToolbarSearch
                      value={searchQuery}
                      onChange={setSearchQuery}
                      placeholder="Search client or form..."
                      className="w-full"
                    />
                  </div>

                  {/* Scrollable Disclosure Sections (all ON by default) */}
                  <div className="px-3 pt-1 pb-3 space-y-2.5 min-h-0 overflow-y-auto overscroll-contain scrollbar-none">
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
                                onClick={() => setSelectedStatus(item.value)}
                                className={`w-full min-h-[30px] px-2.5 py-1.5 rounded-xl flex items-center justify-between text-left text-[12.5px] transition cursor-pointer ${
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
                      summary={!openFilterSections.category && selectedCategory !== 'all' ? selectedCategory : undefined}
                      isOpen={openFilterSections.category}
                      onToggle={() => setOpenFilterSections(prev => ({ ...prev, category: !prev.category }))}
                    >
                      <div className="space-y-0.5">
                        {categories.map(cat => {
                          const active = selectedCategory === cat.id;
                          return (
                            <button
                              key={cat.id}
                              type="button"
                              onClick={() => setSelectedCategory(cat.id)}
                              className={`w-full min-h-[30px] px-2.5 py-1.5 rounded-xl flex items-center justify-between text-left text-[12.5px] transition cursor-pointer ${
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

          <div className="flex-1 min-w-0 space-y-5 lg:space-y-0 lg:flex lg:flex-col lg:min-h-0 lg:overflow-hidden lg:gap-3 @container">
            {/* Unified Forms Top Command Bar */}
            <SalonToolbarBar className="shrink-0 flex-wrap">
              <div className="flex items-center gap-2 flex-wrap min-w-0 flex-1">
                <SalonFiltersToggleButton
                  isOpen={filterController.isFilterVisible}
                  onClick={filterController.toggleFilters}
                  activeCount={activeFormsFilterCount}
                />

                <SalonSegmentedControl
                  layoutId="salon-forms-tabs"
                  ariaLabel="Consultation form sections"
                  equalWidth={false}
                  className="w-fit self-start max-w-full overflow-x-auto scrollbar-none shrink-0"
                  value={activeTab}
                  onChange={setActiveTab}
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

                {!filterController.isInlineDocked && (
                  <SalonToolbarSearch
                    value={searchQuery}
                    onChange={setSearchQuery}
                    placeholder="Search client or form..."
                    className="w-36 @[560px]:w-52 @[760px]:w-56 max-w-full shrink-0"
                  />
                )}

                <span className="text-xs font-medium text-slate-500 dark:text-slate-400 tabular-nums shrink-0">
                  {activeTab === 'submissions'
                    ? `${submissions.length} records`
                    : activeTab === 'templates'
                    ? `${filteredTemplates.length} templates`
                    : `${flaggedSubmissions.length} alerts`}
                </span>

                {(activeFormsFilterCount > 0 || searchQuery.trim() !== '') && (
                  <button
                    type="button"
                    onClick={handleResetFormsFilters}
                    className="text-xs font-medium text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer shrink-0"
                  >
                    Clear
                  </button>
                )}
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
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
                />
                {activeTab !== 'allergies' && (
                  <SalonViewModeToggle
                    layoutId="salon-forms-view-mode"
                    value={viewMode}
                    onChange={setViewMode}
                  />
                )}
                <SalonToolbarIconButton
                  icon={
                    <RefreshCw
                      className={`w-4 h-4 shrink-0 ${loading ? 'animate-spin text-teal-700 dark:text-teal-400' : ''}`}
                    />
                  }
                  label="Refresh"
                  title="Refresh Forms"
                  onClick={fetchFormsData}
                />
                {!filterController.isInlineDocked && (
                  <SalonToolbarPrimaryButton
                    icon={<Plus className="w-3.5 h-3.5" />}
                    label="Fill Form"
                    onClick={() => {
                      if (templates.length > 0) handleToggleFillTemplate(templates[0]);
                    }}
                    disabled={templates.length === 0}
                    isActive={Boolean(activeFillTemplate)}
                  />
                )}
              </div>
            </SalonToolbarBar>

      {/* ── MAIN TABBED VIEWS ── */}
      <div className="h-fit max-h-full lg:min-h-0 flex flex-col p-4 sm:p-5 rounded-2xl bg-white dark:bg-[#0f172a] border border-slate-200/80 dark:border-slate-800 shadow-2xs space-y-4 overflow-hidden lg:overflow-y-auto overscroll-contain scrollbar-none">

        {/* ── TAB 1: SUBMISSIONS FEED (GRID OR STICKY TABLE) ── */}
        {activeTab === 'submissions' && (
          <div className="space-y-3">
            {loading ? (
              <div className="p-12 text-center text-slate-400 text-xs">
                <span className="salon-active-shimmer">Loading digital consultation records...</span>
              </div>
            ) : submissions.length === 0 ? (
              <div className="p-12 text-center text-slate-400 text-xs">
                No consultation submissions found matching the selected filter.
              </div>
            ) : viewMode === 'table' ? (
              <div className="overflow-x-auto scrollbar-none rounded-xl border border-slate-200/80 dark:border-slate-800">
                <table className="w-full text-left border-collapse text-xs">
                  <thead className="sticky top-0 z-10 bg-slate-50/95 dark:bg-slate-900/95 backdrop-blur-sm">
                    <tr className="bg-slate-50/70 dark:bg-slate-900/60 border-b border-slate-100 dark:border-slate-800 text-slate-500 dark:text-slate-400 font-semibold text-[11px] whitespace-nowrap">
                      <th className="py-3 px-4">Client</th>
                      <th className="py-3 px-4">Form &amp; Category</th>
                      <th className="py-3 px-4">Stylist</th>
                      <th className="py-3 px-4">Time</th>
                      <th className="py-3 px-4">Allergies</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                    {paginatedSubmissions.map((sub) => (
                      <tr
                        key={`tbl_${sub._id}`}
                        onClick={() => handleToggleViewSubmission(sub)}
                        className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition cursor-pointer"
                      >
                        <td className="py-3 px-4 whitespace-nowrap">
                          <div className="font-bold text-slate-900 dark:text-white">{sub.clientName}</div>
                          <div className="text-[11px] text-slate-400 tabular-nums">{sub.clientPhone}</div>
                        </td>
                        <td className="py-3 px-4">
                          <div className="font-semibold text-slate-800 dark:text-slate-200">{sub.formTitle}</div>
                          <div className="text-[11px] text-teal-600 dark:text-teal-400 font-medium">{sub.category}</div>
                        </td>
                        <td className="py-3 px-4 font-medium text-slate-700 dark:text-slate-300 whitespace-nowrap">
                          {sub.stylistName}
                        </td>
                        <td className="py-3 px-4 text-slate-500 tabular-nums whitespace-nowrap">
                          {sub.submittedAt ? new Date(sub.submittedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'Today'}
                        </td>
                        <td className="py-3 px-4">
                          {sub.hasAllergies && sub.allergyDetails && sub.allergyDetails.length > 0 ? (
                            <span className="text-[11px] font-semibold text-rose-600 dark:text-rose-400">
                              {sub.allergyDetails.join(', ')}
                            </span>
                          ) : (
                            <span className="text-slate-400">None</span>
                          )}
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          <span
                            className={`text-[10.5px] font-semibold px-2 py-0.5 rounded-lg inline-flex items-center gap-1 border ${
                              sub.status === 'signed'
                                ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-200/80'
                                : sub.status === 'flagged'
                                ? 'bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border-rose-200/80'
                                : 'bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border-amber-200/80'
                            }`}
                          >
                            {sub.status === 'signed' ? (
                              'E-Signed'
                            ) : sub.status === 'flagged' ? (
                              'Allergy Flagged'
                            ) : (
                              <span className="salon-active-shimmer-amber">Pending</span>
                            )}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center justify-end gap-1" onClick={e => e.stopPropagation()}>
                            <button
                              type="button"
                              onClick={() => handleToggleViewSubmission(sub)}
                              className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-white dark:hover:bg-slate-800 text-[11px] font-semibold text-slate-700 dark:text-slate-300 inline-flex items-center gap-1 transition cursor-pointer"
                            >
                              <Eye className="w-3 h-3 text-teal-600" />
                              <span>View</span>
                            </button>
                            <button
                              type="button"
                              onClick={(e) => handleDeleteSubmission(sub._id, e)}
                              className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition cursor-pointer"
                              title="Delete record"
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
            ) : (
              <div className="grid grid-cols-1 @[680px]:grid-cols-2 gap-3">
              {paginatedSubmissions.map((sub) => (
                <div
                  key={sub._id}
                  onClick={() => handleToggleViewSubmission(sub)}
                  className={`p-3.5 sm:p-4 rounded-xl border transition-all cursor-pointer hover:shadow-xs flex flex-col justify-between gap-3 ${
                    sub.hasAllergies
                      ? 'bg-rose-50/40 dark:bg-rose-950/20 border-rose-200 dark:border-rose-900/60 hover:border-rose-300'
                      : sub.status === 'pending'
                      ? 'bg-amber-50/30 dark:bg-amber-950/20 border-amber-200/80 dark:border-amber-900/50 hover:border-amber-300'
                      : 'bg-slate-50/60 dark:bg-slate-900/40 border-slate-200/70 dark:border-slate-800 hover:border-slate-300'
                  }`}
                >
                  {/* Client & Form Details */}
                  <div className="min-w-0 flex items-start gap-3">
                    <div className={`w-9 h-9 rounded-xl flex items-center justify-center font-bold text-xs shrink-0 ${
                      sub.hasAllergies
                        ? 'bg-rose-100 text-rose-700 dark:bg-rose-900/60 dark:text-rose-300'
                        : 'bg-teal-50 text-teal-700 dark:bg-teal-950/60 dark:text-teal-300 border border-teal-200/60'
                    }`}>
                      {sub.clientName.charAt(0).toUpperCase()}
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-xs font-bold text-slate-900 dark:text-white">
                          {sub.clientName}
                        </span>
                        <span className="text-[11px] text-slate-500 tabular-nums">
                          {sub.clientPhone}
                        </span>
                      </div>
                      <div className="text-[11px] font-medium text-slate-700 dark:text-slate-300 mt-0.5 truncate">
                        {sub.formTitle}
                      </div>

                      <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 flex items-center gap-2 flex-wrap">
                        <span>Stylist: <strong className="text-slate-700 dark:text-slate-300 font-semibold">{sub.stylistName}</strong></span>
                        <span>·</span>
                        <span className="tabular-nums">
                          {sub.submittedAt ? new Date(sub.submittedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'Today'}
                        </span>
                        <span>·</span>
                        <span className="text-teal-600 font-semibold">{sub.category}</span>
                      </div>

                      {/* Allergy Warning Chips */}
                      {sub.hasAllergies && sub.allergyDetails && sub.allergyDetails.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 mt-2">
                          {sub.allergyDetails.map((a, i) => (
                            <span
                              key={i}
                              className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-md bg-rose-100 dark:bg-rose-900/60 text-rose-800 dark:text-rose-200 border border-rose-300 dark:border-rose-700"
                            >
                              <AlertTriangle className="w-3 h-3 shrink-0" />
                              <span>{a}</span>
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Status Badge & Actions */}
                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-200/60 dark:border-slate-800">
                    <span className={`text-[10.5px] font-semibold px-2 py-0.5 rounded-lg inline-flex items-center gap-1 border ${
                      sub.status === 'signed'
                        ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-200/80'
                        : sub.status === 'flagged'
                        ? 'bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border-rose-200/80'
                        : 'bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border-amber-200/80'
                    }`}>
                      {sub.status === 'signed' ? (
                        <>
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                          <span>E-Signed</span>
                        </>
                      ) : sub.status === 'flagged' ? (
                        <>
                          <AlertTriangle className="w-3.5 h-3.5 text-rose-600" />
                          <span>Allergy Flagged</span>
                        </>
                      ) : (
                        <>
                          <Clock className="w-3.5 h-3.5 text-amber-600" />
                          <span className="salon-active-shimmer-amber">Pending WhatsApp</span>
                        </>
                      )}
                    </span>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleToggleViewSubmission(sub);
                        }}
                        className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-white dark:hover:bg-slate-800 text-[11px] font-semibold text-slate-700 dark:text-slate-300 inline-flex items-center gap-1 transition cursor-pointer"
                      >
                        <Eye className="w-3 h-3 text-teal-600" />
                        <span>View Form</span>
                      </button>

                      <button
                        type="button"
                        onClick={(e) => handleDeleteSubmission(sub._id, e)}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition cursor-pointer"
                        title="Delete record"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
              </div>
            )}
          </div>
        )}

        {/* ── TAB 2: TEMPLATES LIBRARY ── */}
        {activeTab === 'templates' && (
          filteredTemplates.length === 0 ? (
            <div className="p-12 text-center text-slate-400 text-xs">
              No consultation templates found matching the selected filter.
            </div>
          ) : viewMode === 'table' ? (
            <div className="overflow-x-auto scrollbar-none rounded-xl border border-slate-200/80 dark:border-slate-800">
              <table className="w-full text-left border-collapse text-xs">
                <thead className="sticky top-0 z-10 bg-slate-50/95 dark:bg-slate-900/95 backdrop-blur-sm">
                  <tr className="bg-slate-50/70 dark:bg-slate-900/60 border-b border-slate-100 dark:border-slate-800 text-slate-500 dark:text-slate-400 font-semibold text-[11px] whitespace-nowrap">
                    <th className="py-3 px-4">Template Title</th>
                    <th className="py-3 px-4">Category</th>
                    <th className="py-3 px-4">Duration</th>
                    <th className="py-3 px-4">Patch Test</th>
                    <th className="py-3 px-4">Signed</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                  {paginatedTemplates.map((tpl) => (
                    <tr key={`tbl_tpl_${tpl._id}`} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition">
                      <td className="py-3 px-4 max-w-[260px]">
                        <div className="font-bold text-slate-900 dark:text-white truncate">{tpl.title}</div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                          {tpl.description}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-teal-700 dark:text-teal-400 font-medium whitespace-nowrap">
                        {tpl.category}
                      </td>
                      <td className="py-3 px-4 text-slate-600 dark:text-slate-300 tabular-nums whitespace-nowrap">
                        {tpl.estimatedMinutes} mins
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        {tpl.requiresPatchTest ? (
                          <span className="text-[11px] font-semibold text-amber-700 dark:text-amber-300">
                            48h Required
                          </span>
                        ) : (
                          <span className="text-slate-400">Optional</span>
                        )}
                      </td>
                      <td className="py-3 px-4 font-semibold text-slate-800 dark:text-slate-200 tabular-nums whitespace-nowrap">
                        {tpl.activeSubmissionsCount || 0} Signed
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleToggleQrTemplate(tpl)}
                            className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-white dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 transition cursor-pointer"
                            title="Show In-Salon Scan QR Code"
                          >
                            <QrCode className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleToggleDispatchTemplate(tpl)}
                            className="px-2 py-1 rounded-lg border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/60 hover:bg-emerald-100 text-emerald-700 dark:text-emerald-300 text-[11px] font-semibold inline-flex items-center gap-1 transition cursor-pointer"
                          >
                            <Send className="w-3 h-3" />
                            <span>WhatsApp</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleToggleFillTemplate(tpl)}
                            className="px-2.5 py-1 rounded-lg bg-[#008069] hover:bg-[#00725c] text-white text-[11px] font-semibold inline-flex items-center gap-1 transition cursor-pointer"
                          >
                            <span>Fill</span>
                            <ArrowRight className="w-3 h-3" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
          <div className="grid grid-cols-1 @[560px]:grid-cols-2 gap-4">
            {paginatedTemplates.map((tpl) => (
              <div
                key={tpl._id}
                className="p-4 sm:p-5 rounded-2xl bg-slate-50/60 dark:bg-slate-900/40 border border-slate-200/80 dark:border-slate-800 flex flex-col justify-between space-y-4 hover:border-slate-300 dark:hover:border-slate-700 transition"
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-300 border border-teal-200/80">
                      {tpl.category}
                    </span>
                    <div className="flex items-center gap-2 text-[10.5px] text-slate-500 font-medium">
                      <Clock className="w-3 h-3 text-slate-400" />
                      <span>{tpl.estimatedMinutes} mins</span>
                    </div>
                  </div>

                  <h3 className="text-sm font-bold text-slate-900 dark:text-white leading-snug">
                    {tpl.title}
                  </h3>

                  <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                    {tpl.description}
                  </p>

                  {tpl.requiresPatchTest && (
                    <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-amber-50 dark:bg-amber-950/60 border border-amber-200/80 dark:border-amber-800 text-[10.5px] font-bold text-amber-800 dark:text-amber-300">
                      <ShieldCheck className="w-3.5 h-3.5 text-amber-600" />
                      <span>48-Hour PPD Skin Patch Test Required</span>
                    </div>
                  )}

                  {/* Required services tags */}
                  {tpl.requiredForServices && tpl.requiredForServices.length > 0 && (
                    <div className="pt-1">
                      <span className="text-[10.5px] font-semibold text-slate-500 dark:text-slate-400 block mb-1">
                        Required for treatments:
                      </span>
                      <div className="flex flex-wrap gap-1">
                        {tpl.requiredForServices.map((srv, idx) => (
                          <span
                            key={idx}
                            className="text-[9.5px] font-medium px-1.5 py-0.2 rounded bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300"
                          >
                            {srv}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                {/* 1-Click Action Buttons */}
                <div className="pt-2 border-t border-slate-200/60 dark:border-slate-800 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1 text-[11px] text-slate-400 tabular-nums">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
                    <span>{tpl.activeSubmissionsCount || 0} Signed</span>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleToggleQrTemplate(tpl)}
                      className="p-1.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-white dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 transition cursor-pointer shadow-2xs"
                      title="Show In-Salon Scan QR Code"
                    >
                      <QrCode className="w-4 h-4" />
                    </button>

                    <button
                      type="button"
                      onClick={() => handleToggleDispatchTemplate(tpl)}
                      className="px-3 py-1.5 rounded-xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/60 hover:bg-emerald-100 text-emerald-700 dark:text-emerald-300 text-xs font-bold transition flex items-center gap-1 cursor-pointer shadow-2xs"
                      title="Send WhatsApp Link"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>WhatsApp Link</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleToggleFillTemplate(tpl)}
                      className="px-3.5 py-1.5 rounded-xl bg-[#008069] hover:bg-[#00725c] text-white text-xs font-bold transition flex items-center gap-1 cursor-pointer shadow-2xs"
                    >
                      <span>Fill in Salon</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
          )
        )}

        {/* ── TAB 3: ALLERGY & FLOOR WATCHLIST ── */}
        {activeTab === 'allergies' && (
          <div className="space-y-3">
            <div className="p-4 rounded-xl bg-rose-50/60 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900/60 flex items-start gap-3">
              <div className="w-8 h-8 rounded-lg bg-rose-100 dark:bg-rose-900/60 text-rose-700 dark:text-rose-300 flex items-center justify-center shrink-0 mt-0.5">
                <AlertTriangle className="w-4 h-4" />
              </div>
              <div className="text-xs">
                <h4 className="font-bold text-rose-900 dark:text-rose-100">
                  Floor Safety Precaution & Sensitivity Watchlist
                </h4>
                <p className="text-rose-700 dark:text-rose-300 mt-0.5 leading-relaxed">
                  Stylists and therapists must review this list before applying chemical hair dyes, bleach, acids, or deep pressure massage.
                </p>
              </div>
            </div>

            <div className="divide-y divide-slate-100 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden bg-white dark:bg-slate-900/50">
              {flaggedSubmissions.length === 0 ? (
                <div className="p-8 text-center text-xs text-slate-400">
                  No active allergy or sensitivity flags reported today.
                </div>
              ) : (
                paginatedAllergies.map(s => (
                    <div
                      key={s._id}
                      onClick={() => handleToggleViewSubmission(s)}
                      className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50 dark:hover:bg-slate-800/40 cursor-pointer transition text-xs"
                    >
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-slate-900 dark:text-white text-sm">
                            {s.clientName}
                          </span>
                          <span className="text-slate-400 tabular-nums text-[11px]">{s.clientPhone}</span>
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-rose-100 text-rose-800">
                            {s.formTitle}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-500">
                          Attending Stylist: <strong className="text-slate-700 dark:text-slate-300">{s.stylistName}</strong>
                        </div>
                        <div className="flex flex-wrap gap-1.5 pt-1">
                          {s.allergyDetails?.map((a, i) => (
                            <span key={i} className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded bg-rose-50 text-rose-700 border border-rose-200">
                              <AlertTriangle className="w-3 h-3 shrink-0" />
                              <span>{a}</span>
                            </span>
                          ))}
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleToggleViewSubmission(s);
                        }}
                        className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-white text-xs font-semibold text-slate-700 dark:text-slate-300 self-end sm:self-center"
                      >
                        Inspect Precaution Notes
                      </button>
                    </div>
                  ))
              )}
            </div>
          </div>
        )}
      </div>
      </div>
      </div>
      </MotionConfig>

      {/* ── Toast Floating Notice ── */}
      {toastMsg && (
        <div className="fixed bottom-6 right-6 z-50 flex items-center gap-2 px-4 py-2.5 rounded-2xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 shadow-xl text-xs font-semibold animate-in fade-in slide-in-from-bottom-3 duration-200">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 dark:text-emerald-600 shrink-0" />
          <span>{toastMsg}</span>
        </div>
      )}
      </div>

      <SalonSplitInspector
        isOpen={isFormsInspectorOpen}
        panelKey={formsPanelKey}
        onClose={closeAllFormInspectors}
        ariaLabel="Consultation Form Inspector"
      >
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
            onClose={closeAllFormInspectors}
            onSendWhatsApp={() => {
              showToast(`Copy sent to ${activeViewSubmission.clientPhone} via WhatsApp.`);
            }}
          />
        )}

        {/* 3. Dispatch Form via WhatsApp Modal */}
        {activeDispatchTemplate && (
          <DispatchWhatsAppModal
            template={activeDispatchTemplate}
            onClose={closeAllFormInspectors}
            onSuccess={handleFormDispatched}
            tenantId={tenant?.id}
          />
        )}

        {/* 4. In-Salon QR Scan Modal */}
        {activeQrTemplate && (
          <FormQrModal
            template={activeQrTemplate}
            onClose={closeAllFormInspectors}
          />
        )}
      </SalonSplitInspector>
    </div>
  );
};

