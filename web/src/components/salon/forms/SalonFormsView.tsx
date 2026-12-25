'use client';

import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { MotionConfig } from 'framer-motion';
import { SalonSegmentedControl } from '../shared/SalonSegmentedControl';
import {
  buildSalonCacheKey,
  getSalonCached,
  setSalonCached,
} from '../shared/salonDataCache';
import { getFormSubmissionStatusMeta } from '../shared/SalonStatusTheme';
import { SalonPhoneInline } from '../shared/salonPhone';
import { TahoeSwitch } from '@/components/shared/TahoeSwitch';
import {
  SALON_MOBILE_CARD_GRID_CLASS,
  SALON_STANDARD_GRID_BREAKPOINTS,
  SALON_STANDARD_GRID_COLS_CLASS,
  SalonAdaptiveFilterDrawer,
  SalonEmptyState,
  SalonFilterDisclosureSection,
  SalonFilterSortSection,
  SalonFiltersToggleButton,
  SalonListPagination,
  SalonSortState,
  SalonSortableHeader,
  SalonToolbarBar,
  SalonToolbarOverflowMenu,
  SalonToolbarPrimaryButton,
  SalonToolbarSearch,
  SalonViewMode,
  paginateSalonItems,
  toggleSalonSortState,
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
  useSalonScrollSelectedIntoView,
} from '../shared/SalonSemanticAtlas';
import {
  ClipboardList,
  AlertTriangle,
  Plus,
  RefreshCw,
  Send,
  Share2,
  Copy,
  Check,
  Printer,
  QrCode,
  ShieldCheck,
  ArrowRight,
  Trash2,
  Edit2,
  PanelLeftClose,
  X,
  List,
  LayoutGrid,
  Eye,
} from 'lucide-react';
import { SalonMobileListContainer, SalonMobileListRow } from '../shared/SalonMobileListRow';
import { Tenant } from '@/types';
import {
  SalonClient,
  SalonFormField,
  SalonFormTemplate,
  SalonFormSubmission,
  SalonFormsStats
} from '@/types/salon';
import {
  SalonClientTierName,
  getClientTierNameClass,
  getClientTierTooltip,
  resolveClientMembershipTier,
} from '../shared/SalonClientTierBadge';
import { apiClient } from '@/lib/api';
import { FillFormModal } from './FillFormModal';
import { ViewSubmissionModal } from './ViewSubmissionModal';
import { DispatchWhatsAppModal } from './DispatchWhatsAppModal';
import { FormQrModal } from './FormQrModal';
import { isPhoneOrTabletDevice } from './SalonLandscapeSignaturePad';
import { printSalonFormSubmission } from './printSubmissionRecord';
import { SalonSplitInspector } from '../shared/SalonSplitInspector';
import {
  SALON_TABLE_ACTION_GROUP_CLASS,
  SalonViewActionButton,
  getSalonTableIconBtnClass,
} from '../shared/SalonInspectorPrimitives';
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
import { SalonDrilldownPayload } from '../shared/salonDrilldown';
import { SalonDrilldownFilterPill } from '../shared/SalonDrilldownFilterPill';

interface SalonFormsViewProps {
  tenant: Tenant | null;
  isDarkMode: boolean;
  onNavigateToChats?: () => void;
  onNavigateToSchedule?: () => void;
  showKpiWidgets?: boolean;
  drilldown?: SalonDrilldownPayload<'forms'> | null;
  onConsumeDrilldown?: () => void;
}

const FORMS_LEFT_RAIL_STORAGE_KEY = 'salon_forms_left_rail_open';

export const SalonFormsView: React.FC<SalonFormsViewProps> = ({
  tenant,
  showKpiWidgets = true,
  drilldown,
  onConsumeDrilldown,
}) => {
  const tenantCacheId = tenant?.id || tenant?.slug;
  const templatesCacheKey = buildSalonCacheKey(tenantCacheId, '/api/salon/forms/templates');
  const submissionsCacheKey = buildSalonCacheKey(tenantCacheId, '/api/salon/forms/submissions');
  const clientsCacheKey = buildSalonCacheKey(tenantCacheId, '/api/salon/clients');
  const cachedInitialTemplates = getSalonCached<SalonFormTemplate[]>(templatesCacheKey);
  const cachedInitialSubmissions = getSalonCached<SalonFormSubmission[]>(submissionsCacheKey);
  const [activeDrilldownLabel, setActiveDrilldownLabel] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'submissions' | 'templates' | 'allergies'>('submissions');
  const [templates, setTemplates] = useState<SalonFormTemplate[]>(() => cachedInitialTemplates || []);
  const [submissions, setSubmissions] = useState<SalonFormSubmission[]>(() => cachedInitialSubmissions || []);
  const [crmClients, setCrmClients] = useState<
    Pick<SalonClient, '_id' | 'phone' | 'membershipTier'>[]
  >(() => {
    const cachedClients = getSalonCached<SalonClient[]>(clientsCacheKey);
    return cachedClients
      ? cachedClients.map((c) => ({ _id: c._id, phone: c.phone, membershipTier: c.membershipTier }))
      : [];
  });
  const [stats, setStats] = useState<SalonFormsStats>({
    totalTemplates: 0,
    totalSubmissions: 0,
    signedToday: 0,
    pendingSignature: 0,
    flaggedAllergies: 0
  });

  const [loading, setLoading] = useState(() => !cachedInitialTemplates && !cachedInitialSubmissions);
  const [deleteTargetTpl, setDeleteTargetTpl] = useState<{
    id: string;
    title: string;
    anchorEl: HTMLElement | null;
  } | null>(null);
  const [isDeletingTpl, setIsDeletingTpl] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedSearchQuery, setDebouncedSearchQuery] = useState('');
  const [selectedStatus, setSelectedStatus] = useState<'all' | 'signed' | 'pending' | 'flagged'>('all');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [viewMode, setViewMode] = useState<SalonViewMode>('table');
  const [submissionsPage, setSubmissionsPage] = useState<number>(1);
  const [templatesPage, setTemplatesPage] = useState<number>(1);
  const [allergiesPage, setAllergiesPage] = useState<number>(1);
  const [submissionSort, setSubmissionSort] = useState<
    SalonSortState<'client' | 'form' | 'stylist' | 'date' | 'allergy' | 'status'>
  >({ field: 'date', direction: 'desc' });
  const [templateSort, setTemplateSort] = useState<
    SalonSortState<'title' | 'category' | 'duration' | 'patchTest' | 'signed'>
  >({ field: 'title', direction: 'asc' });
  const [allergySort, setAllergySort] = useState<SalonSortState<'client' | 'alert' | 'form' | 'date'>>({
    field: 'date',
    direction: 'desc',
  });
  const [openFilterSections, setOpenFilterSections] = useState({
    status: true,
    category: true,
    sort: true,
  });

  useEffect(() => {
    const trimmed = searchQuery.trim();
    const timer = window.setTimeout(
      () => {
        setDebouncedSearchQuery(trimmed);
      },
      trimmed ? 220 : 0
    );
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
    if (nextTab !== 'submissions') {
      setSelectedStatus('all');
    }
    if (nextTab === 'allergies') {
      setActiveViewSubmission(null);
    }
    setSubmissionsPage(1);
    setTemplatesPage(1);
    setAllergiesPage(1);
  };

  const sortedSubmissions = useMemo(() => {
    const dir = submissionSort.direction === 'asc' ? 1 : -1;
    return [...submissions].sort((a, b) => {
      if (submissionSort.field === 'client') {
        return (a.clientName || '').localeCompare(b.clientName || '') * dir;
      }
      if (submissionSort.field === 'form') {
        return (a.formTitle || '').localeCompare(b.formTitle || '') * dir;
      }
      if (submissionSort.field === 'stylist') {
        return (a.stylistName || '').localeCompare(b.stylistName || '') * dir;
      }
      if (submissionSort.field === 'allergy') {
        return ((a.hasAllergies ? 1 : 0) - (b.hasAllergies ? 1 : 0)) * dir || (a.clientName || '').localeCompare(b.clientName || '');
      }
      if (submissionSort.field === 'status') {
        return (a.status || '').localeCompare(b.status || '') * dir;
      }
      return (new Date(a.submittedAt || 0).getTime() - new Date(b.submittedAt || 0).getTime()) * dir;
    });
  }, [submissions, submissionSort]);

  const filteredTemplates = useMemo(() => {
    const q = debouncedSearchQuery.trim().toLowerCase();
    const dir = templateSort.direction === 'asc' ? 1 : -1;
    return templates
      .filter((tpl) => {
        if (selectedCategory !== 'all' && tpl.category !== selectedCategory) return false;
        if (!q) return true;
        return (
          tpl.title.toLowerCase().includes(q) ||
          tpl.description.toLowerCase().includes(q) ||
          tpl.category.toLowerCase().includes(q) ||
          tpl.requiredForServices?.some((srv) => srv.toLowerCase().includes(q))
        );
      })
      .sort((a, b) => {
        if (templateSort.field === 'category') return (a.category || '').localeCompare(b.category || '') * dir || a.title.localeCompare(b.title);
        if (templateSort.field === 'duration') return ((a.estimatedMinutes || 0) - (b.estimatedMinutes || 0)) * dir;
        if (templateSort.field === 'patchTest') return ((a.requiresPatchTest ? 1 : 0) - (b.requiresPatchTest ? 1 : 0)) * dir;
        if (templateSort.field === 'signed') return ((a.activeSubmissionsCount || 0) - (b.activeSubmissionsCount || 0)) * dir;
        return a.title.localeCompare(b.title) * dir;
      });
  }, [templates, selectedCategory, debouncedSearchQuery, templateSort]);

  const flaggedSubmissions = useMemo(() => {
    const q = debouncedSearchQuery.trim().toLowerCase();
    const dir = allergySort.direction === 'asc' ? 1 : -1;
    return submissions
      .filter((s) => {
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
      })
      .sort((a, b) => {
        if (allergySort.field === 'client') return (a.clientName || '').localeCompare(b.clientName || '') * dir;
        if (allergySort.field === 'alert') {
          const aAlert = (a.allergyDetails || []).join(', ');
          const bAlert = (b.allergyDetails || []).join(', ');
          return aAlert.localeCompare(bAlert) * dir;
        }
        if (allergySort.field === 'form') return (a.formTitle || '').localeCompare(b.formTitle || '') * dir;
        return (new Date(a.submittedAt || 0).getTime() - new Date(b.submittedAt || 0).getTime()) * dir;
      });
  }, [submissions, selectedCategory, debouncedSearchQuery, allergySort]);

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
  const [templateFormError, setTemplateFormError] = useState<string | null>(null);
  const [templateDraft, setTemplateDraft] = useState({
    title: '',
    category: 'Chemical & Color',
    estimatedMinutes: 3,
    requiresPatchTest: false,
    description: '',
    fields: [
      { id: 'f_1', label: 'Any known skin, scalp, or product allergies?', type: 'boolean' as SalonFormField['type'], required: true, isAllergyTrigger: true, options: '' },
      { id: 'f_2', label: 'Recent chemical / color treatments in last 6 months', type: 'text' as SalonFormField['type'], required: false, isAllergyTrigger: false, options: '' },
    ],
  });
  const [toastMsg, setToastMsg] = useState<{ message: string; tone: 'info' | 'success' | 'error' } | null>(null);
  const [sendingSubId, setSendingSubId] = useState<string | null>(null);
  const [copiedSubId, setCopiedSubId] = useState<string | null>(null);
  const [printingSubId, setPrintingSubId] = useState<string | null>(null);
  const [deleteTargetSub, setDeleteTargetSub] = useState<{
    id: string;
    clientName: string;
    anchorEl: HTMLElement | null;
  } | null>(null);
  const [isDeletingSub, setIsDeletingSub] = useState(false);
  const copySubTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (copySubTimerRef.current !== null) {
        window.clearTimeout(copySubTimerRef.current);
      }
    };
  }, []);

  const closeAllFormInspectors = () => {
    setActiveFillTemplate(null);
    setIsNewFormOpen(false);
    setActiveDispatchTemplate(null);
    setActiveQrTemplate(null);
    setActiveViewSubmission(null);
    setIsCreateTemplateOpen(false);
    setEditingTemplate(null);
    setTemplateFormError(null);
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
              type: (['boolean', 'text', 'textarea', 'select', 'radio', 'checkbox', 'date'].includes(f.type)
                ? f.type
                : 'text') as SalonFormField['type'],
              required: Boolean(f.required),
              isAllergyTrigger: Boolean(f.isAllergyTrigger),
              options: Array.isArray(f.options) ? f.options.join(', ') : '',
            }))
          : [
              { id: 'f_1', label: 'Any known skin, scalp, or product allergies?', type: 'boolean' as SalonFormField['type'], required: true, isAllergyTrigger: true, options: '' },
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
    if (!templateDraft.title.trim()) {
      setTemplateFormError('Form Title is required.');
      return;
    }
    const hasEmptyQuestion = templateDraft.fields.some((f) => !f.label.trim());
    if (hasEmptyQuestion) {
      setTemplateFormError('Every questionnaire field must have a question label.');
      return;
    }
    setTemplateFormError(null);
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
            f.type === 'select' || f.type === 'radio'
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
      const msg = err instanceof Error ? err.message : 'Failed to save form template';
      setTemplateFormError(msg);
      showToast(msg, 'error');
    } finally {
      setIsCreatingTemplate(false);
    }
  };

  const fetchCrmClients = useCallback(async () => {
    try {
      const res = await apiClient<{ clients?: SalonClient[] }>('/api/salon/clients');
      if (res && Array.isArray(res.clients)) {
        setSalonCached(clientsCacheKey, res.clients);
        setCrmClients(
          res.clients.map((c) => ({
            _id: c._id,
            phone: c.phone,
            membershipTier: c.membershipTier,
          }))
        );
      }
    } catch {
      // Retain backend-enriched sub.membershipTier gracefully
    }
  }, [clientsCacheKey]);

  const getSubmissionTier = useCallback(
    (sub: SalonFormSubmission) =>
      resolveClientMembershipTier(crmClients, {
        clientPhone: sub.clientPhone,
        fallbackTier: sub.membershipTier,
      }),
    [crmClients]
  );

  const [isPageVisible, setIsPageVisible] = useState<boolean>(() =>
    typeof document === 'undefined' ? true : document.visibilityState === 'visible'
  );
  const hasLoadedOnceRef = useRef(false);
  const prevTabForSyncRef = useRef<'submissions' | 'templates' | 'allergies'>('submissions');
  const prevStatusForSyncRef = useRef<'all' | 'signed' | 'pending' | 'flagged'>('all');

  const fetchFormsData = useCallback(async (silent = false) => {
    try {
      const hasCached = Boolean(cachedInitialTemplates || cachedInitialSubmissions);
      const shouldShowLoader = !silent && !hasLoadedOnceRef.current && !hasCached;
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
        if (!templateQuery) {
          setSalonCached(templatesCacheKey, tplRes.templates);
        }
        setTemplates(tplRes.templates);
      }
      if (subRes && subRes.submissions) {
        if (!queryParams.toString()) {
          setSalonCached(submissionsCacheKey, subRes.submissions);
        }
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
  }, [activeTab, selectedStatus, selectedCategory, debouncedSearchQuery, cachedInitialTemplates, cachedInitialSubmissions, templatesCacheKey, submissionsCacheKey]);

  useEffect(() => {
    const tabChangedOnly =
      prevTabForSyncRef.current !== activeTab && prevStatusForSyncRef.current === selectedStatus;
    prevTabForSyncRef.current = activeTab;
    prevStatusForSyncRef.current = selectedStatus;
    const isSilentTabSwitch = tabChangedOnly && hasLoadedOnceRef.current;
    const timer = window.setTimeout(() => {
      void fetchFormsData(isSilentTabSwitch);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [activeTab, selectedStatus, fetchFormsData]);

  useEffect(() => {
    void fetchCrmClients();
  }, [fetchCrmClients]);

  useEffect(() => {
    const onSalonUpdate = () => {
      void fetchFormsData(true);
      void fetchCrmClients();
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
  }, [fetchFormsData, fetchCrmClients]);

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

  const deleteSubmissionById = async (id: string) => {
    await apiClient(`/api/salon/forms/submissions/${id}`, { method: 'DELETE' });
    setSubmissions((prev) => prev.filter((s) => s._id !== id));
    if (activeViewSubmission?._id === id) {
      setActiveViewSubmission(null);
    }
    showToast('Submission deleted.');
    void fetchFormsData(true);
    window.dispatchEvent(new CustomEvent('salon-data-updated'));
  };

  const confirmDeleteSubmission = async () => {
    if (!deleteTargetSub) return;
    setIsDeletingSub(true);
    try {
      await deleteSubmissionById(deleteTargetSub.id);
      setDeleteTargetSub(null);
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Failed to delete submission', 'error');
    } finally {
      setIsDeletingSub(false);
    }
  };

  const handleRemindOrSendSub = async (sub: SalonFormSubmission) => {
    setSendingSubId(sub._id);
    try {
      await apiClient(`/api/salon/forms/submissions/${sub._id}/send-copy`, {
        method: 'POST',
      });
      showToast(
        sub.status === 'pending'
          ? `Reminder dispatched to ${sub.clientPhone} via WhatsApp`
          : `Signed consultation copy sent to ${sub.clientPhone} via WhatsApp`,
        'success'
      );
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Failed to dispatch via WhatsApp', 'error');
    } finally {
      setSendingSubId(null);
    }
  };

  const handleCopySubLink = (sub: SalonFormSubmission) => {
    if (typeof window === 'undefined') return;
    const url = `${window.location.origin}/forms/fill?id=${sub._id}${sub.publicToken ? `&token=${encodeURIComponent(sub.publicToken)}` : ''}`;
    navigator.clipboard.writeText(url).catch(() => {});
    setCopiedSubId(sub._id);
    if (copySubTimerRef.current !== null) {
      window.clearTimeout(copySubTimerRef.current);
    }
    copySubTimerRef.current = window.setTimeout(() => setCopiedSubId(null), 2500);
    showToast('Signing link copied to clipboard', 'success');
  };

  const handlePrintSub = async (sub: SalonFormSubmission) => {
    setPrintingSubId(sub._id);
    try {
      const tpl = templates.find((t) => t._id === sub.templateId) || null;
      await printSalonFormSubmission(sub, tpl, (updated) => {
        setSubmissions((prev) => prev.map((s) => (s._id === updated._id ? updated : s)));
        if (activeViewSubmission?._id === updated._id) {
          setActiveViewSubmission(updated);
        }
      });
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Failed to open print dialog', 'error');
    } finally {
      setPrintingSubId(null);
    }
  };

  const confirmDeleteTemplate = async () => {
    if (!deleteTargetTpl) return;
    setIsDeletingTpl(true);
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
      setIsDeletingTpl(false);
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
    (selectedCategory !== 'all' ? 1 : 0) +
    (activeTab === 'submissions' && (submissionSort.field !== 'date' || submissionSort.direction !== 'desc') ? 1 : 0) +
    (activeTab === 'templates' && (templateSort.field !== 'title' || templateSort.direction !== 'asc') ? 1 : 0) +
    (activeTab === 'allergies' && (allergySort.field !== 'date' || allergySort.direction !== 'desc') ? 1 : 0);

  const [highlightedFormId, triggerFormPulse] = useSalonAtlasReturnPulse();
  const formsCanvasRef = useRef<HTMLDivElement>(null);
  const filterController = useSalonFilterController(
    FORMS_LEFT_RAIL_STORAGE_KEY,
    false,
    isFormsInspectorOpen
  );
  useSalonGridZoomGesture({
    containerRef: formsCanvasRef,
    isGrid: activeTab === 'submissions' && viewMode === 'grid',
    isAtlas: activeTab === 'submissions' && viewMode === 'atlas',
    onZoomOut: () => setViewMode('atlas'),
    onZoomIn: () => setViewMode('grid'),
  });
  const dynamicPageSize = useSalonDynamicPageSize({
    layoutKey: `forms-${activeTab}`,
    viewMode: activeTab === 'submissions' ? viewMode : 'table',
    isFilterRailDocked: filterController.isInlineDocked,
    isRightInspectorOpen: filterController.isRightDocked,
    hasKpiRow: showKpiWidgets,
    extraTopOffset: activeTab === 'allergies' ? 56 : 0,
    tableRowHeight: activeTab === 'templates' ? 68 : activeTab === 'allergies' ? 62 : 56,
    gridCardHeight: activeTab === 'templates' ? 166 : activeTab === 'submissions' ? 242 : 196,
    mobileCardHeight: activeTab === 'submissions' ? 156 : 112,
    rowFillTolerance: 0.75,
    tableFillTolerance: 0.85,
    maxGridCols: 4,
    containerRef: formsCanvasRef,
    gridBreakpoints: SALON_STANDARD_GRID_BREAKPOINTS,
    deterministicTransition: true,
    rightInspectorSize: 'standard',
  });
  const activeAnchorId =
    activeViewSubmission?._id ||
    editingTemplate?._id ||
    activeDispatchTemplate?._id ||
    null;
  useSalonAnchorPage({
    items: sortedSubmissions,
    getItemId: (s) => s._id,
    activeId: activeAnchorId,
    pageSize: dynamicPageSize,
    currentPage: submissionsPage,
    onPageChange: setSubmissionsPage,
    isActive: activeTab === 'submissions' && viewMode !== 'atlas',
  });
  useSalonAnchorPage({
    items: filteredTemplates,
    getItemId: (t) => t._id,
    activeId: activeAnchorId,
    pageSize: dynamicPageSize,
    currentPage: templatesPage,
    onPageChange: setTemplatesPage,
    isActive: activeTab === 'templates',
  });
  useSalonAnchorPage({
    items: flaggedSubmissions,
    getItemId: (s) => s._id,
    activeId: activeAnchorId,
    pageSize: dynamicPageSize,
    currentPage: allergiesPage,
    onPageChange: setAllergiesPage,
    isActive: activeTab === 'allergies',
  });
  useSalonScrollSelectedIntoView(
    formsCanvasRef,
    activeAnchorId,
    activeTab === 'submissions' && viewMode === 'grid'
  );

  const { pagedItems: paginatedSubmissions, safePage: safeSubmissionsPage } = useMemo(
    () => paginateSalonItems(sortedSubmissions, submissionsPage, dynamicPageSize),
    [sortedSubmissions, submissionsPage, dynamicPageSize]
  );

  const { pagedItems: paginatedTemplates, safePage: safeTemplatesPage } = useMemo(
    () => paginateSalonItems(filteredTemplates, templatesPage, dynamicPageSize),
    [filteredTemplates, templatesPage, dynamicPageSize]
  );

  const { pagedItems: paginatedAllergies, safePage: safeAllergiesPage } = useMemo(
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
    setSubmissionSort({ field: 'date', direction: 'desc' });
    setTemplateSort({ field: 'title', direction: 'asc' });
    setAllergySort({ field: 'date', direction: 'desc' });
    setActiveDrilldownLabel(null);
  };

  useEffect(() => {
    if (!drilldown) return;
    const timer = window.setTimeout(() => {
      if (drilldown.subTab) {
        setActiveTab(drilldown.subTab);
        if (drilldown.subTab === 'allergies') setActiveViewSubmission(null);
        setSubmissionsPage(1);
        setTemplatesPage(1);
        setAllergiesPage(1);
      }
      if (drilldown.status) {
        setSelectedStatus(drilldown.status);
      }
      if (drilldown.submissionId) {
        const target = submissions.find((s) => s._id === drilldown.submissionId);
        if (target) setActiveViewSubmission(target);
      }
      setActiveDrilldownLabel(drilldown.label || null);
      onConsumeDrilldown?.();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [drilldown, submissions, onConsumeDrilldown]);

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

  const renderSubmissionCardActionBar = (sub: SalonFormSubmission, isMobile = false) => {
    const isSending = sendingSubId === sub._id;
    const isCopied = copiedSubId === sub._id;
    const isPending = sub.status === 'pending';
    const cellHeight = isMobile ? 'min-h-[40px]' : 'h-[30px]';
    const baseCell = `tahoe-touch-target relative ${cellHeight} px-1.5 rounded-lg border border-slate-200/85 dark:border-white/[0.12] bg-white/90 dark:bg-white/[0.05] flex items-center justify-center gap-1 text-[10.5px] font-semibold transition cursor-pointer min-w-0 whitespace-nowrap disabled:opacity-45 disabled:cursor-not-allowed`;
    const iconCls = 'w-3 h-3 shrink-0';

    return (
      <div
        className="mt-auto pt-2.5 border-t border-slate-100 dark:border-white/[0.06] grid grid-cols-3 gap-2 lg:gap-1.5"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          disabled={isSending}
          onClick={() => void handleRemindOrSendSub(sub)}
          title={isPending ? 'Send Reminder via WhatsApp' : 'Send Signed Copy via WhatsApp'}
          aria-label={`${isPending ? 'Remind' : 'Send'} ${sub.clientName}`}
          className={`${baseCell} text-slate-700 dark:text-zinc-200 hover:bg-emerald-50/85 hover:border-emerald-300/85 hover:text-emerald-800 dark:hover:bg-emerald-500/15 dark:hover:border-emerald-500/40 dark:hover:text-emerald-300`}
        >
          {isSending ? <RefreshCw className={`${iconCls} animate-spin`} /> : <Share2 className={iconCls} />}
          <span>{isSending ? '...' : isPending ? 'Remind' : 'Send'}</span>
        </button>

        <button
          type="button"
          onClick={() => handleCopySubLink(sub)}
          title="Copy Phone Signing Link"
          aria-label={`Copy link for ${sub.clientName}`}
          className={`${baseCell} text-slate-700 dark:text-zinc-200 hover:bg-teal-50/85 hover:border-teal-300/85 hover:text-teal-700 dark:hover:bg-teal-500/15 dark:hover:border-teal-500/40 dark:hover:text-teal-300`}
        >
          {isCopied ? <Check className={`${iconCls} text-emerald-600 dark:text-emerald-400`} /> : <Copy className={iconCls} />}
          <span>{isCopied ? 'Copied' : 'Copy Link'}</span>
        </button>

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            setDeleteTargetSub({
              id: sub._id,
              clientName: sub.clientName,
              anchorEl: e.currentTarget,
            });
          }}
          title="Delete Record"
          aria-label={`Delete submission for ${sub.clientName}`}
          className={`${baseCell} text-slate-700 dark:text-zinc-200 hover:bg-rose-50/90 hover:border-rose-300/85 hover:text-rose-600 dark:hover:bg-rose-500/15 dark:hover:border-rose-500/40 dark:hover:text-rose-400`}
        >
          <Trash2 className={iconCls} />
          <span>Delete</span>
        </button>
      </div>
    );
  };

  return (
    <div className="flex-1 min-w-0 space-y-3 lg:space-y-0 lg:h-full lg:flex lg:flex-col lg:min-h-0 lg:overflow-y-clip lg:overflow-x-visible @container animate-in fade-in duration-200">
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
          subtext={`${formsPulse.signedCount} signed · ${formsPulse.totalSubs} sent`}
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
          value={`${formsPulse.signedCount} Signed`}
          tone="purple"
          badge={`${stats.signedToday} today`}
          subtext={`of ${formsPulse.totalSubs} issued records`}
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
        <div className="relative flex items-start lg:items-stretch lg:flex-1 lg:min-h-0 lg:overflow-y-clip lg:overflow-x-visible min-w-0">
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
                      layoutId="salon-forms-submissions-atlas"
                      domainLabel="Status"
                      hasDateValues={true}
                      isVisible={activeTab === 'submissions' && viewMode === 'atlas'}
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
                        !openFilterSections.category && selectedCategory !== 'all'
                          ? selectedCategory
                          : undefined
                      }
                      isOpen={openFilterSections.category}
                      onToggle={() =>
                        setOpenFilterSections(prev => ({ ...prev, category: !prev.category }))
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

                    {activeTab === 'submissions' ? (
                      <SalonFilterSortSection
                        isOpen={openFilterSections.sort}
                        onToggle={() => setOpenFilterSections(prev => ({ ...prev, sort: !prev.sort }))}
                        activeValue={submissionSort.field}
                        activeDirection={submissionSort.direction}
                        defaultValue="date"
                        onSelect={(field) => {
                          setSubmissionsPage(1);
                          setSubmissionSort((prev) =>
                            toggleSalonSortState(
                              prev,
                              field,
                              field === 'date' || field === 'allergy' ? 'desc' : 'asc'
                            )
                          );
                        }}
                        options={[
                          { value: 'date', label: 'Submission Time' },
                          { value: 'client', label: 'Client Name' },
                          { value: 'form', label: 'Form Title' },
                          { value: 'stylist', label: 'Stylist' },
                          { value: 'allergy', label: 'Allergy Alert' },
                          { value: 'status', label: 'Status' },
                        ]}
                      />
                    ) : activeTab === 'templates' ? (
                      <SalonFilterSortSection
                        isOpen={openFilterSections.sort}
                        onToggle={() => setOpenFilterSections(prev => ({ ...prev, sort: !prev.sort }))}
                        activeValue={templateSort.field}
                        activeDirection={templateSort.direction}
                        defaultValue="title"
                        onSelect={(field) => {
                          setTemplatesPage(1);
                          setTemplateSort((prev) =>
                            toggleSalonSortState(
                              prev,
                              field,
                              field === 'signed' || field === 'patchTest' ? 'desc' : 'asc'
                            )
                          );
                        }}
                        options={[
                          { value: 'title', label: 'Template Title' },
                          { value: 'category', label: 'Category' },
                          { value: 'duration', label: 'Duration' },
                          { value: 'patchTest', label: 'Patch Test' },
                          { value: 'signed', label: 'Signed Count' },
                        ]}
                      />
                    ) : (
                      <SalonFilterSortSection
                        isOpen={openFilterSections.sort}
                        onToggle={() => setOpenFilterSections(prev => ({ ...prev, sort: !prev.sort }))}
                        activeValue={allergySort.field}
                        activeDirection={allergySort.direction}
                        defaultValue="date"
                        onSelect={(field) => {
                          setAllergiesPage(1);
                          setAllergySort((prev) =>
                            toggleSalonSortState(prev, field, field === 'date' ? 'desc' : 'asc')
                          );
                        }}
                        options={[
                          { value: 'date', label: 'Recorded Date' },
                          { value: 'client', label: 'Client Name' },
                          { value: 'alert', label: 'Allergy Details' },
                          { value: 'form', label: 'Source Form' },
                        ]}
                      />
                    )}
                  </div>
                </div>
          </SalonAdaptiveFilterDrawer>

          <div className="flex-1 min-w-0 space-y-3 lg:space-y-0 lg:flex lg:flex-col lg:min-h-0 lg:overflow-y-clip lg:overflow-x-visible lg:gap-3 @container">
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
                <SalonDrilldownFilterPill
                  label={activeDrilldownLabel}
                  onClear={handleResetFormsFilters}
                />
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
                      ? safeSubmissionsPage
                      : activeTab === 'templates'
                      ? safeTemplatesPage
                      : safeAllergiesPage
                  }
                  pageSize={dynamicPageSize}
                  onPageChange={(next) => {
                    if (activeTab === 'submissions') setSubmissionsPage(next);
                    else if (activeTab === 'templates') setTemplatesPage(next);
                    else setAllergiesPage(next);
                  }}
                  onOpenAtlas={activeTab === 'submissions' ? () => setViewMode('atlas') : undefined}
                />
                <SalonToolbarOverflowMenu
                  compact={filterController.isToolbarCompact || isFormsInspectorOpen ? true : undefined}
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
                    activeTab === 'submissions'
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
                  : isNewFormOpen && !activeDispatchTemplate) &&
                  ((activeTab === 'templates' && templates.length > 0) ||
                    (activeTab === 'submissions' && submissions.length > 0) ||
                    (activeTab === 'allergies' && flaggedSubmissions.length > 0)) && (
                  <SalonToolbarPrimaryButton
                    icon={<Plus className="w-3.5 h-3.5" />}
                    label={activeTab === 'templates' ? 'New Template' : 'New Form'}
                    mobileLabel="New"
                    compact={filterController.isToolbarCompact || isFormsInspectorOpen}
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

      {activeTab === 'allergies' && (
        <div className="px-3.5 py-2 rounded-xl bg-rose-50/75 dark:bg-rose-950/30 border border-rose-200/80 dark:border-rose-500/25 flex items-center gap-2.5 shrink-0">
          <div className="w-6 h-6 rounded-lg bg-rose-100 dark:bg-rose-900/60 text-rose-700 dark:text-rose-300 flex items-center justify-center shrink-0">
            <AlertTriangle className="w-3.5 h-3.5" />
          </div>
          <p className="text-[11.5px] text-rose-800 dark:text-rose-200 leading-snug">
            <span className="font-semibold">Floor Safety Precaution:</span> Stylists must review sensitivity alerts before applying chemical color, bleach, acids, or deep pressure massage.
          </p>
        </div>
      )}

      {/* ── MAIN TABBED VIEWS (Single Unified Canvas Wrapper) ── */}
      <div
        ref={formsCanvasRef}
        data-salon-scroll-canvas="true"
        className={`flex-1 min-w-0 lg:min-h-0 pb-1 @container ${
          !loading &&
          ((activeTab === 'submissions' && viewMode === 'table' && paginatedSubmissions.length > 0) ||
            (activeTab === 'templates' && paginatedTemplates.length > 0) ||
            (activeTab === 'allergies' && paginatedAllergies.length > 0))
            ? 'lg:flex lg:flex-col lg:overflow-hidden'
            : `lg:overflow-y-auto overscroll-contain scrollbar-none ${
                activeTab === 'submissions' &&
                !loading &&
                submissions.length > 0 &&
                (viewMode === 'grid' || viewMode === 'atlas')
                  ? 'salon-grid-shadow-canvas'
                  : ''
              }`
        }`}
      >
        {/* ── TAB 1: SUBMISSIONS FEED (GRID OR STICKY TABLE) ── */}
        {activeTab === 'submissions' && (
          loading ? (
            <div className="salon-tahoe-table-shell rounded-2xl p-12 text-center text-slate-400 text-xs">
              <span className="salon-active-shimmer">Loading digital consultation records...</span>
            </div>
          ) : submissions.length === 0 ? (
            <SalonEmptyState
              icon={<ClipboardList className="w-5 h-5" />}
              title="No client form submissions yet"
              hint={
                templates.length === 0
                  ? 'Create your first digital consent or allergy consultation template before sending forms to clients'
                  : 'Send a consent or consultation form to capture client patch-test approvals and allergy disclosures'
              }
              actionLabel={templates.length === 0 ? 'Create First Form Template' : 'Send First Form'}
              onAction={() => {
                if (templates.length === 0) {
                  setActiveTab('templates');
                  handleToggleCreateTemplate();
                } else {
                  handleToggleNewForm();
                }
              }}
            />
          ) : viewMode === 'atlas' ? (
            <SalonSemanticAtlas
              layoutId="salon-forms-submissions-atlas"
              domainLabel="Status"
              gridPageSize={dynamicPageSize}
              items={sortedSubmissions.map((sub, index) => {
                const tier = getSubmissionTier(sub);
                const statusMeta = getFormSubmissionStatusMeta(sub.status, sub.hasAllergies);
                return {
                  id: sub._id,
                  index,
                  title: sub.clientName,
                  titleClassName: getClientTierNameClass(tier) ?? undefined,
                  titleTooltip: getClientTierTooltip(tier),
                  subtitle: [sub.formTitle, sub.stylistName].filter(Boolean).join(' · '),
                  metric: sub.category || 'Consultation',
                  statusLabel: statusMeta.label,
                  statusBadgeClass: statusMeta.badgeClass,
                  secondaryBadge: sub.submittedAt
                    ? new Date(sub.submittedAt).toLocaleDateString('en-IN', {
                        day: '2-digit',
                        month: 'short',
                      })
                    : sub.status === 'pending'
                    ? 'Awaiting Sign'
                    : undefined,
                  statusTone:
                    sub.hasAllergies || sub.status === 'flagged'
                      ? 'rose'
                      : sub.status === 'signed'
                      ? 'teal'
                      : 'amber',
                  domainGroup: statusMeta.label,
                  dateValue: sub.submittedAt,
                  isSelected: activeViewSubmission?._id === sub._id,
                };
              })}
              onSelectItem={(item, targetPage) => {
                const target = sortedSubmissions[item.index];
                setSubmissionsPage(targetPage);
                setViewMode('grid');
                triggerFormPulse(item.id);
                if (target) handleToggleViewSubmission(target);
              }}
              onFocusGroup={(groupKey) => {
                if (groupKey === 'E-Signed' || groupKey === 'Signed') handleStatusFilterChange('signed');
                else if (groupKey === 'Pending') handleStatusFilterChange('pending');
                else if (groupKey === 'Allergy Flagged') handleStatusFilterChange('flagged');
                setViewMode('grid');
              }}
              onExitAtlas={() => setViewMode('grid')}
            />
          ) : viewMode === 'table' ? (
            <div className="@container h-fit max-h-full flex flex-col salon-tahoe-table-shell rounded-2xl overflow-hidden">
              <div className="hidden lg:block overflow-x-auto overscroll-x-contain flex-initial min-h-0 lg:overflow-y-auto overscroll-contain scrollbar-none">
                <table className="w-full text-left border-collapse text-xs">
                  <thead className="sticky top-0 z-10 bg-slate-50/95 dark:bg-[#16171e]/95 backdrop-blur-sm">
                    <tr className="bg-slate-50/70 dark:bg-[#181920]/70 border-b border-slate-100 dark:border-white/[0.09] text-slate-500 dark:text-slate-400 font-semibold text-[11px]">
                      <th className="py-2.5 px-3 text-center align-middle whitespace-nowrap">
                        <SalonSortableHeader
                          label="Client"
                          direction={submissionSort.field === 'client' ? submissionSort.direction : null}
                          onClick={() => {
                            setSubmissionsPage(1);
                            setSubmissionSort((prev) => toggleSalonSortState(prev, 'client', 'asc'));
                          }}
                        />
                      </th>
                      <th className="py-2.5 px-2.5 @[960px]:px-4 text-center align-middle whitespace-nowrap">
                        <SalonSortableHeader
                          label="Form & Category"
                          direction={submissionSort.field === 'form' ? submissionSort.direction : null}
                          onClick={() => {
                            setSubmissionsPage(1);
                            setSubmissionSort((prev) => toggleSalonSortState(prev, 'form', 'asc'));
                          }}
                        />
                      </th>
                      <th className="hidden @[760px]:table-cell py-2.5 px-2.5 @[960px]:px-4 text-center align-middle whitespace-nowrap">
                        <SalonSortableHeader
                          label="Stylist"
                          direction={submissionSort.field === 'stylist' ? submissionSort.direction : null}
                          onClick={() => {
                            setSubmissionsPage(1);
                            setSubmissionSort((prev) => toggleSalonSortState(prev, 'stylist', 'asc'));
                          }}
                        />
                      </th>
                      <th className="hidden @[880px]:table-cell py-2.5 px-2.5 @[960px]:px-4 text-center align-middle whitespace-nowrap">
                        <SalonSortableHeader
                          label="Time"
                          direction={submissionSort.field === 'date' ? submissionSort.direction : null}
                          onClick={() => {
                            setSubmissionsPage(1);
                            setSubmissionSort((prev) => toggleSalonSortState(prev, 'date', 'desc'));
                          }}
                        />
                      </th>
                      <th className="hidden @[680px]:table-cell py-2.5 px-2.5 @[960px]:px-4 text-center align-middle whitespace-nowrap @[960px]:w-[125px]">
                        <SalonSortableHeader
                          label="Allergies"
                          direction={submissionSort.field === 'allergy' ? submissionSort.direction : null}
                          onClick={() => {
                            setSubmissionsPage(1);
                            setSubmissionSort((prev) => toggleSalonSortState(prev, 'allergy', 'desc'));
                          }}
                        />
                      </th>
                      <th className="py-2.5 px-2.5 @[960px]:px-4 text-center align-middle whitespace-nowrap @[960px]:w-[116px]">
                        <SalonSortableHeader
                          label="Status"
                          direction={submissionSort.field === 'status' ? submissionSort.direction : null}
                          onClick={() => {
                            setSubmissionsPage(1);
                            setSubmissionSort((prev) => toggleSalonSortState(prev, 'status', 'asc'));
                          }}
                        />
                      </th>
                      <th className="py-2.5 px-3 text-center align-middle whitespace-nowrap">
                        Actions
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-white/[0.06]">
                    {paginatedSubmissions.map((sub) => {
                      const tier = getSubmissionTier(sub);
                      const isSelected = activeViewSubmission?._id === sub._id;
                      const allergySummary =
                        sub.hasAllergies && sub.allergyDetails && sub.allergyDetails.length > 0
                          ? sub.allergyDetails.join(', ')
                          : null;
                      return (
                        <tr
                          key={`tbl_${sub._id}`}
                          data-salon-selected={isSelected ? 'true' : undefined}
                          onClick={() => handleToggleViewSubmission(sub)}
                          className={`cursor-pointer ${
                            isSelected ? 'salon-row-selected' : ''
                          }`}
                        >
                          <td className="py-2 px-3 text-left align-middle">
                            <div className="whitespace-normal break-words leading-snug">
                              <SalonClientTierName name={sub.clientName} tier={tier} variant="table" />
                            </div>
                            <div className="text-[11px] text-slate-400 tabular-nums break-words mt-0.5">
                              {sub.clientPhone}
                            </div>
                            <div className="text-[10.5px] text-slate-500 dark:text-slate-400 break-words leading-snug mt-0.5 @[760px]:hidden">
                              <span className="font-semibold text-slate-600 dark:text-slate-300">Stylist:</span> {sub.stylistName}
                            </div>
                            {allergySummary && (
                              <div className="text-[10.5px] break-words leading-snug mt-0.5 @[680px]:hidden font-semibold text-rose-600 dark:text-rose-400">
                                Allergies: {allergySummary}
                              </div>
                            )}
                            <div className="text-[10.5px] text-slate-500 dark:text-slate-400 tabular-nums mt-0.5 @[880px]:hidden">
                              <span className="font-semibold text-slate-600 dark:text-slate-300">Time:</span>{' '}
                              {sub.submittedAt ? new Date(sub.submittedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'Today'}
                            </div>
                          </td>
                          <td className="py-2 px-2.5 @[960px]:px-4 text-center align-middle">
                            <div className="font-semibold text-slate-800 dark:text-zinc-200 break-words leading-snug">{sub.formTitle}</div>
                            <div className="text-[11px] text-slate-500 dark:text-zinc-400 font-medium break-words leading-snug mt-0.5">{sub.category}</div>
                          </td>
                          <td className="hidden @[760px]:table-cell py-2 px-2.5 @[960px]:px-4 text-center align-middle font-medium text-slate-700 dark:text-slate-300 break-words leading-snug">
                            {sub.stylistName}
                          </td>
                          <td className="hidden @[880px]:table-cell py-2 px-2.5 @[960px]:px-4 text-center align-middle text-slate-500 tabular-nums">
                            {sub.submittedAt
                              ? new Date(sub.submittedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
                              : sub.status === 'pending'
                              ? 'Awaiting'
                              : 'Today'}
                          </td>
                          <td className="hidden @[680px]:table-cell py-2 px-2.5 @[960px]:px-4 text-center align-middle @[960px]:w-[150px]">
                            {allergySummary ? (
                              <span
                                title={allergySummary}
                                className="inline-block max-w-[140px] mx-auto line-clamp-2 break-words leading-snug text-[11px] font-semibold text-rose-600 dark:text-rose-400"
                              >
                                {allergySummary}
                              </span>
                            ) : (
                              <span className="text-slate-400 dark:text-zinc-500">—</span>
                            )}
                          </td>
                          <td className="py-2 px-2.5 @[960px]:px-4 text-center align-middle">
                            {(() => {
                              const statusMeta = getFormSubmissionStatusMeta(sub.status, sub.hasAllergies);
                              return (
                                <span className={statusMeta.badgeClass}>
                                  {statusMeta.label}
                                </span>
                              );
                            })()}
                          </td>
                          <td
                            className="py-2 px-3 text-center align-middle whitespace-nowrap"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <div className={SALON_TABLE_ACTION_GROUP_CLASS}>
                              <SalonViewActionButton
                                isSelected={isSelected}
                                onClick={() => handleToggleViewSubmission(sub)}
                                label={`View form submission for ${sub.clientName}`}
                              />
                              <button
                                type="button"
                                disabled={sendingSubId === sub._id}
                                onClick={() => void handleRemindOrSendSub(sub)}
                                title={sub.status === 'pending' ? 'Send Reminder via WhatsApp' : 'Send Signed Copy via WhatsApp'}
                                aria-label={`${sub.status === 'pending' ? 'Remind' : 'Send'} ${sub.clientName}`}
                                className="tahoe-touch-target relative h-7 min-w-[28px] px-1.5 @[1060px]:px-2 rounded-lg border border-slate-200/85 dark:border-white/[0.12] bg-white/90 dark:bg-white/[0.05] hover:border-emerald-300/85 hover:bg-emerald-50/85 hover:text-emerald-800 dark:hover:border-emerald-500/40 dark:hover:bg-emerald-500/15 dark:hover:text-emerald-300 text-slate-700 dark:text-zinc-200 text-[11px] font-semibold inline-flex items-center justify-center gap-1 transition cursor-pointer disabled:opacity-45 shrink-0"
                              >
                                {sendingSubId === sub._id ? (
                                  <RefreshCw className="w-3 h-3 animate-spin shrink-0" />
                                ) : (
                                  <Share2 className="w-3 h-3 shrink-0" />
                                )}
                                <span className="hidden @[1060px]:inline">
                                  {sendingSubId === sub._id ? '...' : sub.status === 'pending' ? 'Remind' : 'Send'}
                                </span>
                              </button>
                              <button
                                type="button"
                                onClick={() => handleCopySubLink(sub)}
                                title="Copy Phone Signing Link"
                                aria-label={`Copy link for ${sub.clientName}`}
                                className="tahoe-touch-target relative h-7 min-w-[28px] px-1.5 @[1060px]:px-2 rounded-lg border border-slate-200/85 dark:border-white/[0.12] bg-white/90 dark:bg-white/[0.05] hover:border-teal-300/85 hover:bg-teal-50/85 hover:text-teal-700 dark:hover:border-teal-500/40 dark:hover:bg-teal-500/15 dark:hover:text-teal-300 text-slate-700 dark:text-zinc-200 text-[11px] font-semibold inline-flex items-center justify-center gap-1 transition cursor-pointer shrink-0"
                              >
                                {copiedSubId === sub._id ? (
                                  <Check className="w-3 h-3 text-emerald-600 dark:text-emerald-400 shrink-0" />
                                ) : (
                                  <Copy className="w-3 h-3 shrink-0" />
                                )}
                                <span className="hidden @[1060px]:inline">
                                  {copiedSubId === sub._id ? 'Copied' : 'Copy Link'}
                                </span>
                              </button>
                              <button
                                type="button"
                                disabled={printingSubId === sub._id}
                                onClick={() => void handlePrintSub(sub)}
                                title="Print Record"
                                aria-label={`Print record for ${sub.clientName}`}
                                className="tahoe-touch-target relative h-7 min-w-[28px] px-1.5 @[1060px]:px-2 rounded-lg border border-slate-200/85 dark:border-white/[0.12] bg-white/90 dark:bg-white/[0.05] hover:border-sky-300/85 hover:bg-sky-50/85 hover:text-sky-700 dark:hover:border-sky-500/40 dark:hover:bg-sky-500/15 dark:hover:text-sky-300 text-slate-700 dark:text-zinc-200 text-[11px] font-semibold inline-flex items-center justify-center gap-1 transition cursor-pointer disabled:opacity-45 shrink-0"
                              >
                                {printingSubId === sub._id ? (
                                  <RefreshCw className="w-3 h-3 animate-spin shrink-0" />
                                ) : (
                                  <Printer className="w-3 h-3 shrink-0" />
                                )}
                                <span className="hidden @[1060px]:inline">Print</span>
                              </button>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setDeleteTargetSub({
                                    id: sub._id,
                                    clientName: sub.clientName,
                                    anchorEl: e.currentTarget,
                                  });
                                }}
                                title="Delete Record"
                                aria-label={`Delete submission for ${sub.clientName}`}
                                className="tahoe-touch-target relative h-7 min-w-[28px] px-1.5 @[1060px]:px-2 rounded-lg border border-slate-200/85 dark:border-white/[0.12] bg-white/90 dark:bg-white/[0.05] hover:border-rose-300/85 hover:bg-rose-50/90 hover:text-rose-600 dark:hover:border-rose-500/40 dark:hover:bg-rose-500/15 dark:hover:text-rose-300 text-rose-500 dark:text-rose-400 text-[11px] font-semibold inline-flex items-center justify-center gap-1 transition cursor-pointer shrink-0"
                              >
                                <Trash2 className="w-3 h-3 shrink-0" />
                                <span className="hidden @[1060px]:inline">Delete</span>
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Salon Phone Single-Row List View (< md) */}
              <SalonMobileListContainer>
                {paginatedSubmissions.map((sub) => {
                  const tier = getSubmissionTier(sub);
                  const isSelected = activeViewSubmission?._id === sub._id;
                  const statusMeta = getFormSubmissionStatusMeta(sub.status, sub.hasAllergies);
                  return (
                    <SalonMobileListRow
                      key={`mob_list_sub_${sub._id}`}
                      isSelected={isSelected}
                      onClick={() => handleToggleViewSubmission(sub)}
                      title={<SalonClientTierName name={sub.clientName} tier={tier} variant="table" />}
                      subtitle={`${sub.formTitle} · ${sub.stylistName}`}
                      statusPill={
                        <span className={statusMeta.badgeClass}>{statusMeta.label}</span>
                      }
                      actions={[
                        {
                          id: 'view',
                          label: 'View Submission',
                          icon: <Eye className="w-3.5 h-3.5" />,
                          onClick: () => handleToggleViewSubmission(sub),
                        },
                        {
                          id: 'send',
                          label: sub.status === 'pending' ? 'Send Reminder' : 'Send Copy',
                          icon: <Share2 className="w-3.5 h-3.5" />,
                          tone: 'primary',
                          disabled: sendingSubId === sub._id,
                          onClick: () => void handleRemindOrSendSub(sub),
                        },
                        {
                          id: 'copy',
                          label: 'Copy Signing Link',
                          icon: <Copy className="w-3.5 h-3.5" />,
                          onClick: () => handleCopySubLink(sub),
                        },
                        {
                          id: 'print',
                          label: 'Print Record',
                          icon: <Printer className="w-3.5 h-3.5" />,
                          disabled: printingSubId === sub._id,
                          onClick: () => void handlePrintSub(sub),
                        },
                        {
                          id: 'delete',
                          label: 'Delete Record',
                          icon: <Trash2 className="w-3.5 h-3.5" />,
                          tone: 'danger',
                          onClick: () => {
                            setDeleteTargetSub({
                              id: sub._id,
                              clientName: sub.clientName,
                              anchorEl: document.body,
                            });
                          },
                        },
                      ]}
                    />
                  );
                })}
              </SalonMobileListContainer>

              {/* Tablet Submission Cards (768px - 1023px untouched) */}
              <div className={`hidden md:grid ${SALON_MOBILE_CARD_GRID_CLASS} p-2 md:pb-2 min-h-0 overflow-y-auto scrollbar-none`}>
                {paginatedSubmissions.map((sub) => {
                  const tier = getSubmissionTier(sub);
                  const isSelected = activeViewSubmission?._id === sub._id;
                  const statusMeta = getFormSubmissionStatusMeta(sub.status, sub.hasAllergies);
                  return (
                    <div
                      key={`mob_sub_${sub._id}`}
                      data-salon-selected={isSelected ? 'true' : undefined}
                      role="button"
                      tabIndex={0}
                      onClick={() => handleToggleViewSubmission(sub)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          handleToggleViewSubmission(sub);
                        }
                      }}
                      className={`p-2.5 rounded-xl salon-tahoe-grid-card flex flex-col justify-between gap-1.5 cursor-pointer text-left ${
                        isSelected ? 'salon-card-selected' : ''
                      }`}
                    >
                      <div className="space-y-1 min-w-0">
                        <div className="pb-1.5 border-b border-slate-100 dark:border-white/[0.06] flex items-start justify-between gap-2 min-w-0">
                          <div className="min-w-0 flex-1 whitespace-normal break-words leading-snug">
                            <SalonClientTierName name={sub.clientName} tier={tier} variant="card" />
                          </div>
                          <div className="flex items-center gap-1 shrink-0" onClick={(e) => e.stopPropagation()}>
                            <span className={`${statusMeta.badgeClass} shrink-0`}>
                              {statusMeta.label}
                            </span>
                            <button
                              type="button"
                              disabled={printingSubId === sub._id}
                              onClick={(e) => {
                                e.stopPropagation();
                                void handlePrintSub(sub);
                              }}
                              data-tahoe-tooltip="Print Record"
                              aria-label={`Print record for ${sub.clientName}`}
                              className="tahoe-touch-target relative w-6 h-6 rounded-md inline-flex items-center justify-center text-slate-500 hover:text-slate-800 dark:text-zinc-400 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/[0.08] transition-colors cursor-pointer disabled:opacity-45 shrink-0"
                            >
                              {printingSubId === sub._id ? (
                                <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                              ) : (
                                <Printer className="w-3.5 h-3.5" />
                              )}
                            </button>
                          </div>
                        </div>

                        <div className="space-y-0.5 text-[11px] leading-snug tabular-nums min-w-0">
                          <SalonPhoneInline
                            phone={sub.clientPhone}
                            className="text-slate-700 dark:text-zinc-200 font-medium"
                            iconClassName="w-3 h-3 text-slate-500 dark:text-zinc-400 shrink-0"
                          />
                          <div className="text-slate-800 dark:text-zinc-200 whitespace-normal break-words">
                            <span className="text-slate-500 dark:text-zinc-400 font-normal">Form: </span>
                            <span className="font-semibold">{sub.formTitle}</span>
                          </div>
                          <div className="text-slate-800 dark:text-zinc-200 truncate">
                            <span className="text-slate-500 dark:text-zinc-400 font-normal">Category: </span>
                            <span className="font-medium">{sub.category}</span>
                          </div>
                          <div className="text-slate-800 dark:text-zinc-200 truncate">
                            <span className="text-slate-500 dark:text-zinc-400 font-normal">Stylist: </span>
                            <span className="font-medium">{sub.stylistName}</span>
                          </div>
                          <div className="text-slate-700 dark:text-zinc-300 truncate">
                            <span className="text-slate-500 dark:text-zinc-400 font-normal">Notes: </span>
                            <span>
                              {sub.notes?.trim() ||
                                (sub.status === 'pending'
                                  ? 'Awaiting mobile sign'
                                  : sub.status === 'flagged'
                                  ? 'Sensitivity flagged'
                                  : 'Verified record')}
                            </span>
                          </div>
                          {sub.hasAllergies && sub.allergyDetails && sub.allergyDetails.length > 0 && (
                            <div className="pl-2 border-l-2 border-rose-500/85 text-[10.5px] text-rose-700 dark:text-rose-300 flex items-start gap-1 whitespace-normal break-words leading-snug mt-0.5">
                              <AlertTriangle className="w-3 h-3 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
                              <span>{sub.allergyDetails.join(', ')}</span>
                            </div>
                          )}
                        </div>
                      </div>

                      {renderSubmissionCardActionBar(sub, true)}
                    </div>
                  );
                })}
              </div>
            </div>
          ) : (
            <SalonZoomCanvas modeKey="forms-submissions-grid">
              <div className={SALON_STANDARD_GRID_COLS_CLASS}>
                {paginatedSubmissions.map((sub) => {
                  const tier = getSubmissionTier(sub);
                  const isSelected = activeViewSubmission?._id === sub._id;
                  const statusMeta = getFormSubmissionStatusMeta(sub.status, sub.hasAllergies);
                  return (
                    <div
                      key={sub._id}
                      data-salon-selected={isSelected ? 'true' : undefined}
                      role="button"
                      tabIndex={0}
                      onClick={() => handleToggleViewSubmission(sub)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          handleToggleViewSubmission(sub);
                        }
                      }}
                      className={`h-full p-2.5 sm:p-3 rounded-2xl salon-tahoe-grid-card cursor-pointer flex flex-col justify-between gap-2 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-900/25 dark:focus-visible:ring-white/30 ${
                        isSelected ? 'salon-card-selected' : ''
                      } ${highlightedFormId === sub._id ? 'salon-atlas-target-ring' : ''}`}
                    >
                      <div className="space-y-1 min-w-0">
                        <div className="pb-1.5 border-b border-slate-100 dark:border-white/[0.06] flex items-start justify-between gap-2 min-w-0">
                          <h3 className="min-w-0 flex-1 whitespace-normal break-words leading-snug">
                            <SalonClientTierName name={sub.clientName} tier={tier} variant="card" />
                          </h3>
                          <div className="flex items-center gap-1 shrink-0" onClick={(e) => e.stopPropagation()}>
                            <span className={`${statusMeta.badgeClass} shrink-0`}>
                              {statusMeta.label}
                            </span>
                            <button
                              type="button"
                              disabled={printingSubId === sub._id}
                              onClick={(e) => {
                                e.stopPropagation();
                                void handlePrintSub(sub);
                              }}
                              data-tahoe-tooltip="Print Record"
                              aria-label={`Print record for ${sub.clientName}`}
                              className="tahoe-touch-target relative w-6 h-6 rounded-md inline-flex items-center justify-center text-slate-500 hover:text-slate-800 dark:text-zinc-400 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/[0.08] transition-colors cursor-pointer disabled:opacity-45 shrink-0"
                            >
                              {printingSubId === sub._id ? (
                                <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                              ) : (
                                <Printer className="w-3.5 h-3.5" />
                              )}
                            </button>
                          </div>
                        </div>

                        <div className="grid grid-cols-2 gap-x-2.5 gap-y-1 md:block md:space-y-0.5 text-[11px] leading-snug tabular-nums min-w-0">
                          <SalonPhoneInline
                            phone={sub.clientPhone}
                            className="text-slate-700 dark:text-zinc-200 font-medium truncate"
                            iconClassName="w-3 h-3 text-slate-500 dark:text-zinc-400 shrink-0"
                          />

                          <div className="text-slate-800 dark:text-zinc-200 truncate text-right md:text-left">
                            <span className="text-slate-500 dark:text-zinc-400 font-normal">Stylist: </span>
                            <span className="font-medium">{sub.stylistName}</span>
                          </div>

                          <div
                            className="col-span-2 md:col-span-1 text-slate-800 dark:text-zinc-200 line-clamp-2 break-words"
                            title={`Form: ${sub.formTitle}`}
                          >
                            <span className="text-slate-500 dark:text-zinc-400 font-normal">Form: </span>
                            <span className="font-semibold text-slate-900 dark:text-zinc-100">{sub.formTitle}</span>
                          </div>

                          <div className="text-slate-800 dark:text-zinc-200 truncate">
                            <span className="text-slate-500 dark:text-zinc-400 font-normal">Cat: </span>
                            <span className="font-medium">{sub.category}</span>
                          </div>

                          <div
                            className="text-slate-700 dark:text-zinc-300 truncate text-right md:text-left"
                            title={
                              sub.notes?.trim() ||
                              (sub.status === 'pending'
                                ? 'Awaiting mobile sign'
                                : sub.status === 'flagged'
                                ? 'Sensitivity flagged'
                                : 'Verified record')
                            }
                          >
                            <span className="text-slate-500 dark:text-zinc-400 font-normal">Notes: </span>
                            <span>
                              {sub.notes?.trim() ||
                                (sub.status === 'pending'
                                  ? 'Awaiting sign'
                                  : sub.status === 'flagged'
                                  ? 'Sensitivity'
                                  : 'Verified')}
                            </span>
                          </div>

                          {sub.hasAllergies && sub.allergyDetails && sub.allergyDetails.length > 0 && (
                            <div className="pl-2 border-l-2 border-rose-500/85 text-[10.5px] text-rose-700 dark:text-rose-300 flex items-start gap-1 whitespace-normal break-words leading-snug pt-0.5">
                              <AlertTriangle className="w-3 h-3 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
                              <span>{sub.allergyDetails.join(', ')}</span>
                            </div>
                          )}
                        </div>
                      </div>

                      {renderSubmissionCardActionBar(sub, false)}
                    </div>
                  );
                })}
              </div>
            </SalonZoomCanvas>
          )
        )}

        {/* ── TAB 2: TEMPLATES LIBRARY ── */}
        {activeTab === 'templates' && (
          loading && templates.length === 0 ? (
            <div className="salon-tahoe-table-shell rounded-2xl p-12 text-center text-slate-400 text-xs">
              <span className="salon-active-shimmer">Loading consultation templates...</span>
            </div>
          ) : filteredTemplates.length === 0 ? (
            <SalonEmptyState
              icon={<ClipboardList className="w-5 h-5" />}
              title={templates.length === 0 ? 'No form templates created yet' : 'No matching templates found'}
              hint={
                templates.length === 0
                  ? 'Build your first digital intake, chemical consent, or patch-test form for clients to sign in studio or via WhatsApp'
                  : 'Adjust your search keywords or category filter to view matching templates'
              }
              actionLabel={templates.length === 0 ? 'Create First Form Template' : undefined}
              onAction={templates.length === 0 ? () => handleToggleCreateTemplate() : undefined}
              secondaryLabel={templates.length > 0 ? 'Clear Filters' : undefined}
              onSecondaryAction={templates.length > 0 ? handleResetFormsFilters : undefined}
            />
          ) : (
            <div className="@container h-fit max-h-full flex flex-col salon-tahoe-table-shell rounded-2xl overflow-hidden">
            <div className="hidden lg:block overflow-x-auto overscroll-x-contain flex-initial min-h-0 lg:overflow-y-auto overscroll-contain scrollbar-none">
              <table className="w-full text-left border-collapse text-xs">
                <thead className="sticky top-0 z-10 bg-slate-50/95 dark:bg-[#16171e]/95 backdrop-blur-sm">
                  <tr className="bg-slate-50/70 dark:bg-[#181920]/70 border-b border-slate-100 dark:border-white/[0.09] text-slate-500 dark:text-slate-400 font-semibold text-[11px]">
                    <th className="py-2.5 px-3 text-center align-middle whitespace-nowrap">
                      <SalonSortableHeader
                        label="Template Title"
                        direction={templateSort.field === 'title' ? templateSort.direction : null}
                        onClick={() => {
                          setTemplatesPage(1);
                          setTemplateSort((prev) => toggleSalonSortState(prev, 'title', 'asc'));
                        }}
                      />
                    </th>
                    <th className="hidden @[620px]:table-cell py-2.5 px-2.5 @[960px]:px-4 text-center align-middle whitespace-nowrap">
                      <SalonSortableHeader
                        label="Category"
                        direction={templateSort.field === 'category' ? templateSort.direction : null}
                        onClick={() => {
                          setTemplatesPage(1);
                          setTemplateSort((prev) => toggleSalonSortState(prev, 'category', 'asc'));
                        }}
                      />
                    </th>
                    <th className="hidden @[740px]:table-cell py-2.5 px-2.5 @[960px]:px-4 text-center align-middle whitespace-nowrap">
                      <SalonSortableHeader
                        label="Duration"
                        direction={templateSort.field === 'duration' ? templateSort.direction : null}
                        onClick={() => {
                          setTemplatesPage(1);
                          setTemplateSort((prev) => toggleSalonSortState(prev, 'duration', 'asc'));
                        }}
                      />
                    </th>
                    <th className="hidden @[840px]:table-cell py-2.5 px-2.5 @[960px]:px-4 text-center align-middle whitespace-nowrap">
                      <SalonSortableHeader
                        label="Patch Test"
                        direction={templateSort.field === 'patchTest' ? templateSort.direction : null}
                        onClick={() => {
                          setTemplatesPage(1);
                          setTemplateSort((prev) => toggleSalonSortState(prev, 'patchTest', 'desc'));
                        }}
                      />
                    </th>
                    <th className="py-2.5 px-2.5 @[960px]:px-4 text-center align-middle whitespace-nowrap">
                      <SalonSortableHeader
                        label="Signed"
                        direction={templateSort.field === 'signed' ? templateSort.direction : null}
                        onClick={() => {
                          setTemplatesPage(1);
                          setTemplateSort((prev) => toggleSalonSortState(prev, 'signed', 'desc'));
                        }}
                      />
                    </th>
                    <th className="py-2.5 px-3 text-center align-middle whitespace-nowrap">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-white/[0.06]">
                  {paginatedTemplates.map((tpl) => {
                    const isRowActive =
                      activeDispatchTemplate?._id === tpl._id ||
                      activeQrTemplate?._id === tpl._id ||
                      editingTemplate?._id === tpl._id ||
                      activeFillTemplate?._id === tpl._id;
                    return (
                    <tr
                      key={`tbl_tpl_${tpl._id}`}
                      data-salon-selected={isRowActive ? 'true' : undefined}
                      onClick={() =>
                        isMobileOrTablet ? handleToggleFillTemplate(tpl) : handleToggleDispatchTemplate(tpl)
                      }
                      className={`cursor-pointer ${
                        isRowActive ? 'salon-row-selected' : ''
                      }`}
                    >
                      <td className="py-2.5 px-3 text-left align-middle">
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
                      <td className="py-2.5 px-3 text-center align-middle whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                        <div className={SALON_TABLE_ACTION_GROUP_CLASS}>
                          <button
                            type="button"
                            onClick={() => handleToggleDispatchTemplate(tpl)}
                            className="tahoe-touch-target relative h-7 px-2.5 rounded-lg bg-white/90 hover:bg-teal-50/85 hover:border-teal-300/85 dark:bg-white/[0.05] dark:hover:bg-teal-500/15 dark:hover:border-teal-500/40 border border-slate-200/85 dark:border-white/[0.12] text-[11px] font-semibold text-slate-700 hover:text-teal-700 dark:text-zinc-200 dark:hover:text-teal-300 inline-flex items-center gap-1 transition cursor-pointer shrink-0"
                            title="Send signing link to client phone"
                          >
                            <Send className="w-3 h-3 text-slate-500 dark:text-zinc-400" />
                            <span>Send</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleToggleQrTemplate(tpl)}
                            className={getSalonTableIconBtnClass('sky')}
                            title="Show In-Salon Scan QR Code"
                            aria-label={`Show QR code for ${tpl.title}`}
                          >
                            <QrCode className="w-3.5 h-3.5" />
                          </button>
                          {isMobileOrTablet && (
                            <button
                              type="button"
                              onClick={() => handleToggleFillTemplate(tpl)}
                              className="tahoe-touch-target relative h-7 px-2 rounded-lg border border-slate-200/85 dark:border-white/[0.12] bg-white/90 dark:bg-white/[0.05] hover:bg-sky-50/85 hover:border-sky-300/85 dark:hover:bg-sky-500/15 text-slate-700 dark:text-zinc-200 text-[11px] font-semibold inline-flex items-center gap-1 transition cursor-pointer shrink-0"
                            >
                              <span>Chairside</span>
                              <ArrowRight className="w-3 h-3" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => handleOpenEditTemplate(tpl)}
                            className={getSalonTableIconBtnClass('sky')}
                            title="Edit template"
                            aria-label={`Edit ${tpl.title}`}
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setDeleteTargetTpl({ id: tpl._id, title: tpl.title, anchorEl: e.currentTarget });
                            }}
                            className={getSalonTableIconBtnClass('rose')}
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
            <div className={`${SALON_MOBILE_CARD_GRID_CLASS} p-2 pb-[calc(96px+env(safe-area-inset-bottom))] md:pb-2 min-h-0 overflow-y-auto scrollbar-none`}>
              {paginatedTemplates.map((tpl) => {
                const isTplActive =
                  activeDispatchTemplate?._id === tpl._id ||
                  activeQrTemplate?._id === tpl._id ||
                  editingTemplate?._id === tpl._id ||
                  activeFillTemplate?._id === tpl._id;
                return (
                <div
                  key={`mob_tpl_${tpl._id}`}
                  data-salon-selected={isTplActive ? 'true' : undefined}
                  className={`p-2.5 rounded-xl salon-tahoe-grid-card flex flex-col justify-between gap-1.5 ${
                    isTplActive ? 'salon-card-selected' : ''
                  }`}
                >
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
                );
              })}
            </div>
            </div>
          )
        )}

        {/* ── TAB 3: ALLERGY & FLOOR WATCHLIST ── */}
        {activeTab === 'allergies' && (
          loading && submissions.length === 0 ? (
            <div className="salon-tahoe-table-shell rounded-2xl p-12 text-center text-slate-400 text-xs">
              <span className="salon-active-shimmer">Loading allergy &amp; sensitivity alerts...</span>
            </div>
          ) : flaggedSubmissions.length === 0 ? (
            <SalonEmptyState
              icon={<ShieldCheck className="w-5 h-5" />}
              title="No allergy alerts reported yet"
              hint="Clients who report chemical sensitivities, patch-test reactions, or retinoid use in consultation forms appear here automatically"
              actionLabel={submissions.length === 0 && templates.length > 0 ? 'Send First Form' : undefined}
              onAction={
                submissions.length === 0 && templates.length > 0
                  ? () => handleToggleNewForm()
                  : undefined
              }
            />
          ) : (
            <div className="@container h-fit max-h-full flex flex-col salon-tahoe-table-shell rounded-2xl overflow-hidden">
              <div className="hidden lg:block overflow-x-auto overscroll-x-contain flex-initial min-h-0 lg:overflow-y-auto overscroll-contain scrollbar-none">
                <table className="w-full text-left border-collapse text-xs">
                  <thead className="sticky top-0 z-10 bg-slate-50/95 dark:bg-[#16171e]/95 backdrop-blur-sm">
                    <tr className="bg-slate-50/70 dark:bg-[#181920]/70 border-b border-slate-100 dark:border-white/[0.09] text-slate-500 dark:text-slate-400 font-semibold text-[11px]">
                      <th className="py-2.5 px-3 text-center align-middle whitespace-nowrap">
                        <SalonSortableHeader
                          label="Client"
                          direction={allergySort.field === 'client' ? allergySort.direction : null}
                          onClick={() => {
                            setAllergiesPage(1);
                            setAllergySort((prev) => toggleSalonSortState(prev, 'client', 'asc'));
                          }}
                        />
                      </th>
                      <th className="py-2.5 px-2.5 @[960px]:px-4 text-center align-middle whitespace-nowrap">
                        <SalonSortableHeader
                          label="Allergy / Sensitivity Alert"
                          direction={allergySort.field === 'alert' ? allergySort.direction : null}
                          onClick={() => {
                            setAllergiesPage(1);
                            setAllergySort((prev) => toggleSalonSortState(prev, 'alert', 'asc'));
                          }}
                        />
                      </th>
                      <th className="hidden @[640px]:table-cell py-2.5 px-2.5 @[960px]:px-4 text-center align-middle whitespace-nowrap">
                        <SalonSortableHeader
                          label="Source Form"
                          direction={allergySort.field === 'form' ? allergySort.direction : null}
                          onClick={() => {
                            setAllergiesPage(1);
                            setAllergySort((prev) => toggleSalonSortState(prev, 'form', 'asc'));
                          }}
                        />
                      </th>
                      <th className="hidden @[760px]:table-cell py-2.5 px-3 text-center align-middle whitespace-nowrap">
                        <SalonSortableHeader
                          label="Recorded Date"
                          direction={allergySort.field === 'date' ? allergySort.direction : null}
                          onClick={() => {
                            setAllergiesPage(1);
                            setAllergySort((prev) => toggleSalonSortState(prev, 'date', 'desc'));
                          }}
                        />
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-white/[0.06]">
                    {paginatedAllergies.map((s) => {
                      const tier = getSubmissionTier(s);
                      return (
                        <tr
                          key={`tbl_allergy_${s._id}`}
                        >
                          <td className="py-2 px-3 text-left align-middle">
                            <div className="whitespace-normal break-words leading-snug">
                              <SalonClientTierName name={s.clientName} tier={tier} variant="table" />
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

                          <td className="py-2 px-2.5 @[960px]:px-4 text-center align-middle">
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

                          <td className="hidden @[640px]:table-cell py-2 px-2.5 @[960px]:px-4 text-center align-middle">
                            <div className="font-semibold text-slate-800 dark:text-zinc-200 break-words leading-snug">
                              {s.formTitle}
                            </div>
                            {s.category && (
                              <div className="text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5">
                                {s.category}
                              </div>
                            )}
                          </td>

                          <td className="hidden @[760px]:table-cell py-2 px-3 text-center align-middle text-slate-500 dark:text-zinc-400 tabular-nums">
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
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Mobile Allergy Watchlist Cards */}
              <div className={`${SALON_MOBILE_CARD_GRID_CLASS} p-2 pb-[calc(96px+env(safe-area-inset-bottom))] md:pb-2 min-h-0 overflow-y-auto scrollbar-none`}>
                {paginatedAllergies.map((s) => {
                  const tier = getSubmissionTier(s);
                  return (
                    <div
                      key={`mob_allergy_${s._id}`}
                      className="p-2.5 rounded-xl salon-tahoe-grid-card flex flex-col justify-between gap-1.5 text-xs text-left"
                    >
                      <div className="space-y-0.5 min-w-0">
                        <div className="flex items-start justify-between gap-1.5">
                          <div className="min-w-0 flex-1 whitespace-normal break-words leading-snug">
                            <SalonClientTierName name={s.clientName} tier={tier} variant="card" />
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
                        <div className="text-[10.5px] text-slate-500 dark:text-zinc-400 tabular-nums flex flex-wrap items-center gap-x-1.5">
                          <SalonPhoneInline phone={s.clientPhone} />
                          {s.stylistName ? <span>· {s.stylistName}</span> : null}
                        </div>
                        <div className="text-[11px] font-medium text-slate-700 dark:text-zinc-300 break-words leading-snug">
                          {s.formTitle}
                        </div>
                        {s.allergyDetails && s.allergyDetails.length > 0 && (
                          <div className="pl-2 border-l-2 border-rose-500/85 text-[10.5px] text-rose-700 dark:text-rose-300 font-medium whitespace-normal break-words leading-snug mt-0.5">
                            {s.allergyDetails.join(', ')}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )
        )}
      </div>
      </div>

      <SalonSplitInspector
        isOpen={isFormsInspectorOpen}
        panelKey={formsPanelKey}
        onClose={closeAllFormInspectors}
        surface={
          activeViewSubmission &&
          !isCreateTemplateOpen &&
          !activeFillTemplate &&
          !isNewFormOpen &&
          !activeDispatchTemplate &&
          !activeQrTemplate
            ? 'slate'
            : 'glass'
        }
        size="standard"
        ariaLabel="Consultation Form Inspector"
      >
        {/* 0. Create / Edit Consultation Template */}
        {isCreateTemplateOpen && (
          <div className="flex flex-col flex-initial min-h-0 max-h-full overflow-hidden">
            <div className="px-4 py-3 flex items-center justify-between shrink-0">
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
                className="tahoe-touch-target relative w-8 h-8 rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-zinc-200 flex items-center justify-center hover:bg-white/70 dark:hover:bg-white/10 transition cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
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
              topBanner={
                templateFormError ? (
                  <div className="px-3 py-2 rounded-xl bg-white/85 dark:bg-white/[0.07] border border-amber-300/70 dark:border-amber-500/30 text-amber-900 dark:text-amber-200 text-xs font-medium shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
                    {templateFormError}
                  </div>
                ) : undefined
              }
              blocks={[
                {
                  id: 'tpl-title',
                  content: (
                    <div className="space-y-1 min-w-0">
                      <label className="block text-xs font-medium text-slate-700 dark:text-zinc-300">
                        Form Title *
                      </label>
                      <input
                        type="text"
                        required
                        data-field-label="Form Title"
                        placeholder="e.g. Keratin Treatment Consent Form"
                        value={templateDraft.title}
                        onChange={e => {
                          setTemplateDraft(d => ({ ...d, title: e.target.value }));
                          if (templateFormError) setTemplateFormError(null);
                        }}
                        className="w-full min-w-0 min-h-[44px] md:min-h-[34px] px-3 py-1.5 text-base md:text-xs rounded-xl bg-white/82 focus:bg-white dark:bg-white/[0.06] dark:focus:bg-white/[0.1] border border-slate-200/85 dark:border-white/10 text-slate-900 dark:text-white focus:outline-none focus:border-slate-400"
                      />
                    </div>
                  ),
                },
                {
                  id: 'tpl-meta',
                  content: (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <div className="space-y-1 min-w-0">
                        <label className="block text-xs font-medium text-slate-700 dark:text-zinc-300">
                          Category
                        </label>
                        <SalonSelect
                          aria-label="Category"
                          value={templateDraft.category}
                          onChange={e => setTemplateDraft(d => ({ ...d, category: e.target.value }))}
                          className="w-full min-w-0 min-h-[44px] md:min-h-[34px] px-2.5 py-1.5 text-base md:text-xs rounded-xl bg-white/82 focus:bg-white dark:bg-white/[0.06] dark:focus:bg-white/[0.1] border border-slate-200/85 dark:border-white/10 text-slate-900 dark:text-white cursor-pointer"
                        >
                          {categories.filter(c => c.id !== 'all').map(c => (
                            <option key={c.id} value={c.id}>
                              {c.label}
                            </option>
                          ))}
                        </SalonSelect>
                      </div>
                      <div className="space-y-1 min-w-0">
                        <label className="block text-xs font-medium text-slate-700 dark:text-zinc-300">
                          Est. Time (mins)
                        </label>
                        <input
                          type="number"
                          min="1"
                          max="30"
                          data-field-label="Est. Time (mins)"
                          value={templateDraft.estimatedMinutes}
                          onChange={e => setTemplateDraft(d => ({ ...d, estimatedMinutes: Number(e.target.value) || 3 }))}
                          className="w-full min-w-0 min-h-[44px] md:min-h-[34px] px-3 py-1.5 text-base md:text-xs rounded-xl bg-white/82 focus:bg-white dark:bg-white/[0.06] dark:focus:bg-white/[0.1] border border-slate-200/85 dark:border-white/10 text-slate-900 dark:text-white tabular-nums"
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
                    <div className="space-y-1 min-w-0">
                      <label className="block text-xs font-medium text-slate-700 dark:text-zinc-300">
                        Client Instructions
                      </label>
                      <textarea
                        rows={2}
                        data-field-label="Client Instructions"
                        placeholder="Brief client instruction shown above form..."
                        value={templateDraft.description}
                        onChange={e => setTemplateDraft(d => ({ ...d, description: e.target.value }))}
                        className="w-full min-w-0 px-3 py-2 text-base md:text-xs rounded-xl bg-white/82 focus:bg-white dark:bg-white/[0.06] dark:focus:bg-white/[0.1] border border-slate-200/85 dark:border-white/10 text-slate-900 dark:text-white resize-none"
                      />
                    </div>
                  ),
                },
                ...templateDraft.fields.map(
                  (field, idx): SalonPagedFormBlock => ({
                    id: `tpl-question-${field.id}`,
                    content: (
                      <div className="space-y-1.5 min-w-0">
                        {idx === 0 && (
                          <div className="flex items-center justify-between pt-0.5">
                            <span className="text-[11px] font-bold text-slate-700 dark:text-slate-300">
                              Questionnaire Fields ({templateDraft.fields.length})
                            </span>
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
                        )}
                        <div className="p-2.5 rounded-xl bg-white/75 dark:bg-white/[0.05] border border-slate-200/80 dark:border-white/10 space-y-1.5 min-w-0">
                          <div className="space-y-1 min-w-0">
                            <label className="block text-[11px] font-semibold text-slate-600 dark:text-zinc-300">
                              Question {idx + 1} *
                            </label>
                            <div className="flex items-center gap-1.5">
                              <input
                                type="text"
                                required
                                data-field-label={`Question ${idx + 1}`}
                                placeholder={`Question ${idx + 1} label`}
                                value={field.label}
                                onChange={e => {
                                  setTemplateDraft(d => ({
                                    ...d,
                                    fields: d.fields.map((item, i) =>
                                      i === idx ? { ...item, label: e.target.value } : item
                                    ),
                                  }));
                                  if (templateFormError) setTemplateFormError(null);
                                }}
                                className="flex-1 min-w-0 min-h-[40px] md:min-h-[32px] px-2.5 py-1 text-base md:text-xs rounded-lg bg-white/85 dark:bg-white/[0.06] border border-slate-200/85 dark:border-white/10 text-slate-900 dark:text-white"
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
                          </div>
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <SalonSelect
                              aria-label={`Question ${idx + 1} Type`}
                              value={field.type}
                              onChange={e =>
                                setTemplateDraft(d => ({
                                  ...d,
                                  fields: d.fields.map((item, i) =>
                                    i === idx
                                      ? { ...item, type: e.target.value as SalonFormField['type'] }
                                      : item
                                  ),
                                }))
                              }
                              className="min-w-0 px-2 py-1 text-base md:text-[11px] rounded-lg bg-white/85 dark:bg-white/[0.06] border border-slate-200/85 dark:border-white/10 text-slate-700 dark:text-slate-300"
                            >
                              <option value="boolean">Yes / No Toggle</option>
                              <option value="text">Text Response</option>
                              <option value="textarea">Long Text</option>
                              <option value="select">Multiple Choice</option>
                              <option value="radio">Radio Group</option>
                              <option value="checkbox">Consent Checkbox</option>
                              <option value="date">Date Picker</option>
                            </SalonSelect>
                            <div className="flex flex-wrap items-center gap-3">
                              {field.type !== 'date' && (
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
                          {(field.type === 'select' || field.type === 'radio') && (
                            <div className="space-y-1 min-w-0">
                              <label className="block text-[10.5px] font-medium text-slate-600 dark:text-zinc-400">
                                Choice Options
                              </label>
                              <input
                                type="text"
                                data-field-label={`Question ${idx + 1} Options`}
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
                                className="w-full min-w-0 px-2.5 py-1 text-base md:text-[11px] rounded-lg bg-white/85 dark:bg-white/[0.06] border border-slate-200/85 dark:border-white/10 text-slate-900 dark:text-white"
                              />
                            </div>
                          )}
                        </div>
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
            key={activeFillTemplate._id}
            template={activeFillTemplate}
            onClose={closeAllFormInspectors}
            onSuccess={handleFormSubmitted}
            tenantId={tenant?.id}
          />
        )}

        {/* 2. View Submission Document Modal */}
        {activeViewSubmission && (
          <ViewSubmissionModal
            key={activeViewSubmission._id}
            submission={activeViewSubmission}
            membershipTier={getSubmissionTier(activeViewSubmission)}
            template={templates.find(t => t._id === activeViewSubmission.templateId) || null}
            onClose={closeAllFormInspectors}
            onStatusChange={(updated, silent) => {
              setActiveViewSubmission(updated);
              setSubmissions(prev => prev.map(s => (s._id === updated._id ? updated : s)));
              if (!silent) {
                fetchFormsData(true);
                showToast('Consultation record status updated', 'success');
                window.dispatchEvent(new CustomEvent('salon-data-updated'));
              }
            }}
          />
        )}

        {/* 3. New Consultation Form / Send Phone Signing Link */}
        {(isNewFormOpen || activeDispatchTemplate) && (
          <DispatchWhatsAppModal
            key={activeDispatchTemplate?._id || 'new-dispatch'}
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
            key={activeQrTemplate._id}
            template={activeQrTemplate}
            tenantSlug={tenant?.slug}
            onClose={closeAllFormInspectors}
          />
        )}
      </SalonSplitInspector>
      </div>
      </MotionConfig>

      <SalonConfirmDialog
        open={Boolean(deleteTargetSub)}
        title="Delete Form Submission"
        description={
          deleteTargetSub
            ? `Permanently remove this consultation record for ${deleteTargetSub.clientName}?`
            : ''
        }
        confirmLabel="Delete Record"
        cancelLabel="Cancel"
        tone="danger"
        isBusy={isDeletingSub}
        anchorEl={deleteTargetSub?.anchorEl ?? null}
        onConfirm={confirmDeleteSubmission}
        onCancel={() => {
          setDeleteTargetSub(null);
        }}
      />

      <SalonConfirmDialog
        open={Boolean(deleteTargetTpl)}
        title="Delete Consultation Template"
        description={
          deleteTargetTpl
            ? `Delete template "${deleteTargetTpl.title}"? Previously signed client records will be preserved.`
            : ''
        }
        confirmLabel="Delete Template"
        isBusy={isDeletingTpl}
        anchorEl={deleteTargetTpl?.anchorEl ?? null}
        onConfirm={confirmDeleteTemplate}
        onCancel={() => {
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

