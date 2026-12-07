'use client';

import React, {
  useState,
  useEffect,
  useRef,
  useMemo,
  useCallback,
  useSyncExternalStore,
} from 'react';
import { AnimatePresence, MotionConfig, motion } from 'framer-motion';
import { emitWorkspaceAction } from '@/components/suggestions/useSuggestionsEngine';
import {
  FileText,
  Plus,
  RotateCw,
  Check,
  Send,
  Trash2,
  Sparkles,
  ShieldCheck,
  SlidersHorizontal,
  KeyRound,
  ChevronDown,
  ChevronUp,
  Copy,
  AlertTriangle,
  X,
  List,
  LayoutGrid,
  ListChecks,
  PanelLeftClose,
  BookOpen,
  Pencil,
  ArrowRightLeft,
} from 'lucide-react';
import { MetaTemplate, Tenant, Customer, TabType } from '@/types';
import { apiClient } from '@/lib/api';
import { useBranch } from '@/context/BranchContext';
import {
  SalonAdaptiveFilterDrawer,
  SalonFilterDisclosureSection,
  SalonFiltersToggleButton,
  SalonListPagination,
  SalonToolbarBar,
  SalonToolbarOverflowMenu,
  SalonToolbarPrimaryButton,
  SalonToolbarSearch,
  paginateSalonItems,
  useSalonDynamicPageSize,
  useSalonFilterController,
} from '@/components/salon/shared/SalonToolbarPrimitives';
import { SalonSegmentedControl } from '@/components/salon/shared/SalonSegmentedControl';
import { SalonSelect } from '@/components/salon/shared/SalonSelect';
import { SalonSplitInspector } from '@/components/salon/shared/SalonSplitInspector';
import { SalonNoticeToast } from '@/components/salon/shared/SalonConfirmPopover';
import { WhatsAppThreadPreview } from '../chats/WhatsAppThreadPreview';
import { getVerticalWhatsAppProfile } from '../chats/verticalWhatsAppPresets';
import { CreateTemplateModal } from './CreateTemplateModal';
import { DispatchTemplateModal } from './DispatchTemplateModal';
import { RoleGuard, getStoredUserRole } from '../auth/RoleGuard';
import styles from './TemplatesView.module.css';

export interface TemplatesViewProps {
  tenant: Tenant | null;
  activeCustomer: Customer | null;
  onRefreshWallet: () => void;
  onSelectForBroadcast: (templateName: string) => void;
  isDarkMode?: boolean;
  onNavigateTab?: (tab: TabType) => void;
}

interface TemplateLibraryCatalogItem {
  name: string;
  displayName: string;
  category: string;
  pack: string;
  description: string;
  libraryTemplateName?: string;
  plainTextBody?: string;
  plainTextMenuPreview?: string;
  installed?: boolean;
  installedStatus?: string | null;
  categoryWarning?: string | null;
}

interface MetaGraphLibraryItem {
  name?: string;
  category?: string;
  language?: string;
  body?: string;
}

type CategoryTab = 'ALL' | 'UTILITY' | 'MARKETING' | 'AUTHENTICATION';
type StatusFilter = 'ALL' | 'APPROVED' | 'PENDING' | 'REJECTED' | 'PAUSED' | 'DISABLED';
type TemplateViewMode = 'grid' | 'table';
type SimulatorTab = 'preview' | 'open_window' | 'parameters';
type NoticeTone = 'success' | 'error' | 'warning';

interface TemplateNoticeState {
  id: string;
  message: string;
  tone: NoticeTone;
}

const STATUS_OPTIONS: Array<{
  value: StatusFilter;
  label: string;
  dotClass: string;
}> = [
  { value: 'ALL', label: 'All Statuses', dotClass: 'bg-slate-400 dark:bg-zinc-500' },
  { value: 'APPROVED', label: 'Approved', dotClass: 'bg-emerald-500' },
  { value: 'PENDING', label: 'Pending', dotClass: 'bg-amber-500' },
  { value: 'REJECTED', label: 'Rejected', dotClass: 'bg-rose-500' },
  { value: 'PAUSED', label: 'Paused', dotClass: 'bg-orange-500' },
  { value: 'DISABLED', label: 'Disabled', dotClass: 'bg-slate-500 dark:bg-zinc-400' },
];

const LANGUAGE_LABELS: Record<string, string> = {
  ALL: 'All Languages',
  en: 'English (en)',
  en_US: 'English US (en_US)',
  hi: 'Hindi (hi)',
  gu: 'Gujarati (gu)',
  mr: 'Marathi (mr)',
  es: 'Spanish (es)',
};

const ACCORDION_TRANSITION = {
  duration: 0.18,
  ease: [0.22, 1, 0.36, 1] as const,
};

const DEFAULT_FALLBACK_TEMPLATES: MetaTemplate[] = [
  {
    _id: 'mock_tpl_001',
    name: 'appointment_reminder',
    displayName: 'Appointment Confirmation & Reminder',
    language: 'en',
    category: 'UTILITY',
    status: 'APPROVED',
    bodyVariableCount: 4,
    hasButtons: true,
    qualityScore: 'HIGH',
    components: [
      { type: 'HEADER', format: 'TEXT', text: 'Appointment Confirmation' },
      {
        type: 'BODY',
        text: 'Hello {{1}}, this is a reminder for your upcoming appointment with {{2}} scheduled on {{3}} at {{4}}. Please let us know if you need to reschedule.',
      },
      { type: 'FOOTER', text: 'Tharo Health & Wellness' },
      {
        type: 'BUTTONS',
        buttons: [
          { type: 'QUICK_REPLY', text: 'Confirm Booking' },
          { type: 'QUICK_REPLY', text: 'Reschedule Visit' },
        ],
      },
    ],
  },
  {
    _id: 'mock_tpl_002',
    name: 'consultation_followup',
    displayName: 'Post Consultation Care & Privilege Offer',
    language: 'en',
    category: 'MARKETING',
    status: 'APPROVED',
    bodyVariableCount: 2,
    hasButtons: true,
    qualityScore: 'HIGH',
    components: [
      { type: 'HEADER', format: 'IMAGE', text: 'Personalized Care Plan' },
      {
        type: 'BODY',
        text: 'Hi {{1}}, thank you for visiting us today. As discussed, your personalized treatment plan is ready. Book your next appointment within 7 days to receive {{2}} courtesy savings.',
      },
      { type: 'FOOTER', text: 'Valid for one week from visit' },
      {
        type: 'BUTTONS',
        buttons: [
          { type: 'URL', text: 'View Care Plan', url: 'https://tharo.tech/plan' },
          { type: 'PHONE_NUMBER', text: 'Call Clinic Desk', phone_number: '+919876543210' },
        ],
      },
    ],
  },
  {
    _id: 'mock_tpl_003',
    name: 'payment_receipt_ack',
    displayName: 'Payment Acknowledgment & Invoice Receipt',
    language: 'en',
    category: 'UTILITY',
    status: 'APPROVED',
    bodyVariableCount: 3,
    hasButtons: true,
    qualityScore: 'HIGH',
    components: [
      { type: 'HEADER', format: 'DOCUMENT', text: 'Payment Receipt' },
      {
        type: 'BODY',
        text: 'Dear {{1}}, we have confirmed your transaction of INR {{2}} for invoice #{{3}}. Your treatment file has been updated.',
      },
      { type: 'FOOTER', text: 'Billing Department' },
      {
        type: 'BUTTONS',
        buttons: [{ type: 'URL', text: 'Download Tax Invoice', url: 'https://tharo.tech/invoices' }],
      },
    ],
  },
  {
    _id: 'mock_tpl_004',
    name: 'security_verification_code',
    displayName: 'Portal One-Time Passcode',
    language: 'en',
    category: 'AUTHENTICATION',
    status: 'APPROVED',
    bodyVariableCount: 2,
    hasButtons: true,
    qualityScore: 'HIGH',
    components: [
      {
        type: 'BODY',
        text: 'Your Tharo Portal verification code is {{1}}. This passcode is valid for {{2}}. Never share this code with anyone.',
      },
      { type: 'FOOTER', text: 'Security Verification Service' },
      {
        type: 'BUTTONS',
        buttons: [{ type: 'COPY_CODE', text: 'Copy Verification Code' }],
      },
    ],
  },
  {
    _id: 'mock_tpl_005',
    name: 'festive_discount_blast',
    displayName: 'Seasonal Aesthetic Privilege Announcement',
    language: 'en',
    category: 'MARKETING',
    status: 'REJECTED',
    bodyVariableCount: 2,
    hasButtons: false,
    qualityScore: 'LOW',
    rejectionReason:
      'PROMOTIONAL_CONTENT_IN_UTILITY: Template classified as Utility but contains commercial promotional offers. Re-submit under Marketing category.',
    components: [
      { type: 'HEADER', format: 'TEXT', text: 'Exclusive Festive Offer' },
      {
        type: 'BODY',
        text: 'Dear {{1}}, celebrate the festive season with exclusive privileges. Enjoy {{2}} courtesy savings on featured bookings.',
      },
      { type: 'FOOTER', text: 'Terms and conditions apply' },
    ],
  },
];

const subscribeAuthRole = (callback: () => void) => {
  if (typeof window === 'undefined') return () => {};
  window.addEventListener('storage', callback);
  window.addEventListener('tharo:auth_changed', callback);
  return () => {
    window.removeEventListener('storage', callback);
    window.removeEventListener('tharo:auth_changed', callback);
  };
};

function getTemplateEstimatedFee(category?: MetaTemplate['category']): string {
  if (category === 'MARKETING') return '₹0.85';
  if (category === 'UTILITY') return '₹0.40';
  return '₹0.15';
}

function getStatusBadgeMeta(status?: MetaTemplate['status']): {
  label: string;
  className: string;
} {
  switch (status) {
    case 'APPROVED':
      return {
        label: 'Approved',
        className: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300',
      };
    case 'REJECTED':
      return {
        label: 'Rejected',
        className: 'bg-rose-500/15 text-rose-700 dark:text-rose-300',
      };
    case 'PAUSED':
      return {
        label: 'Paused',
        className: 'bg-orange-500/15 text-orange-700 dark:text-orange-300',
      };
    case 'DISABLED':
      return {
        label: 'Disabled',
        className: 'bg-slate-500/15 text-slate-600 dark:text-zinc-400',
      };
    case 'PENDING':
    default:
      return {
        label: 'Pending',
        className: 'bg-amber-500/15 text-amber-700 dark:text-amber-300',
      };
  }
}

function getCategoryVisualMeta(category?: MetaTemplate['category']) {
  if (category === 'MARKETING') {
    return {
      squircleClass: 'bg-rose-600 text-white',
      Icon: Sparkles,
      label: 'Marketing',
    };
  }
  if (category === 'AUTHENTICATION') {
    return {
      squircleClass: 'bg-indigo-600 text-white',
      Icon: KeyRound,
      label: 'Auth',
    };
  }
  return {
    squircleClass: 'bg-sky-600 text-white',
    Icon: ShieldCheck,
    label: 'Utility',
  };
}

export const TemplatesView: React.FC<TemplatesViewProps> = ({
  tenant,
  activeCustomer,
  onRefreshWallet,
  onSelectForBroadcast,
  isDarkMode: controlledDarkMode,
}) => {
  const { activeVertical, activeDemoSize } = useBranch();
  const resolvedVertical = activeVertical || tenant?.vertical;
  const verticalProfile = getVerticalWhatsAppProfile(resolvedVertical);
  const testPresets = verticalProfile.templateTestPresets;
  const isSalonVertical = resolvedVertical === 'salon';

  const storedRole = useSyncExternalStore(
    subscribeAuthRole,
    () => getStoredUserRole(),
    () => null
  );
  const isAdminRole = storedRole === 'TENANT_ADMIN' || storedRole === 'SUPER_ADMIN';

  const [templates, setTemplates] = useState<MetaTemplate[]>([]);
  const [activeTemplate, setActiveTemplate] = useState<MetaTemplate | null>(null);
  const [selectedCategory, setSelectedCategory] = useState<CategoryTab>('ALL');
  const [selectedStatus, setSelectedStatus] = useState<StatusFilter>('ALL');
  const [selectedLanguage, setSelectedLanguage] = useState<string>('ALL');
  const [searchInput, setSearchInput] = useState<string>('');
  const [debouncedSearch, setDebouncedSearch] = useState<string>('');
  const [viewMode, setViewMode] = useState<TemplateViewMode>('grid');
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [isSyncing, setIsSyncing] = useState<boolean>(false);
  const [stats, setStats] = useState({ total: 0, approved: 0, pending: 0, rejected: 0 });
  const [observedDarkMode, setObservedDarkMode] = useState<boolean>(false);

  // Filter disclosure states
  const [openFilterSections, setOpenFilterSections] = useState({
    status: true,
    language: true,
  });

  // Right Inspector & Simulator States
  const [isPreviewOpen, setIsPreviewOpen] = useState<boolean>(false);
  const [simulatorTab, setSimulatorTab] = useState<SimulatorTab>('preview');
  const [isDrawerOpen, setIsDrawerOpen] = useState<boolean>(false);

  // Template Library Sheet State
  const [isLibraryModalOpen, setIsLibraryModalOpen] = useState<boolean>(false);
  const [libraryItems, setLibraryItems] = useState<TemplateLibraryCatalogItem[]>([]);
  const [metaGraphLibraryItems, setMetaGraphLibraryItems] = useState<MetaGraphLibraryItem[]>([]);
  const [isLoadingLibrary, setIsLoadingLibrary] = useState<boolean>(false);
  const [installingLibraryKey, setInstallingLibraryKey] = useState<string | null>(null);
  const [libraryPackFilter, setLibraryPackFilter] = useState<string>('ALL');

  // Dynamic variable playground values
  const [variableValues, setVariableValues] = useState<Record<string, string>>({});
  const [copiedCodeNotice, setCopiedCodeNotice] = useState<string | null>(null);
  const [copiedToken, setCopiedToken] = useState<string | null>(null);

  // Modals & Notice Toast
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [isDispatchModalOpen, setIsDispatchModalOpen] = useState(false);
  const [templateToClone, setTemplateToClone] = useState<MetaTemplate | null>(null);
  const [templateToEdit, setTemplateToEdit] = useState<MetaTemplate | null>(null);
  const [templateNotice, setTemplateNotice] = useState<TemplateNoticeState | null>(null);

  // Two-Step Destructive Morph Delete State
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);

  // Scroll edge fade state
  const scrollRef = useRef<HTMLDivElement>(null);
  const [hasScrollTop, setHasScrollTop] = useState(false);
  const [hasScrollBottom, setHasScrollBottom] = useState(false);
  const activeTemplateIdRef = useRef<string | null>(null);

  useEffect(() => {
    activeTemplateIdRef.current = activeTemplate?._id || null;
  }, [activeTemplate?._id]);

  const isDarkMode = controlledDarkMode !== undefined ? controlledDarkMode : observedDarkMode;

  const showNotice = useCallback((message: string, tone: NoticeTone = 'success') => {
    setTemplateNotice({
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      message,
      tone,
    });
  }, []);

  // Auto-dismiss warning toast (SalonNoticeToast handles success/error dismissal)
  useEffect(() => {
    if (!templateNotice || templateNotice.tone !== 'warning') return;
    const timer = window.setTimeout(() => setTemplateNotice(null), 5000);
    return () => window.clearTimeout(timer);
  }, [templateNotice]);

  // Observe dark mode when not explicitly controlled
  useEffect(() => {
    if (controlledDarkMode !== undefined || typeof document === 'undefined') return;
    const syncDark = () => {
      setObservedDarkMode(document.documentElement.classList.contains('dark'));
    };
    const rafId = window.requestAnimationFrame(syncDark);
    const observer = new MutationObserver(syncDark);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    return () => {
      window.cancelAnimationFrame(rafId);
      observer.disconnect();
    };
  }, [controlledDarkMode]);

  // 300ms debounced backend search
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(searchInput);
      setCurrentPage(1);
    }, 300);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  // Template Library Sheet Escape handler
  useEffect(() => {
    if (!isLibraryModalOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !e.defaultPrevented) {
        setIsLibraryModalOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isLibraryModalOpen]);

  // Cancel pending delete on outside click, Escape, OR 6000ms auto-revert timer
  useEffect(() => {
    if (!pendingDeleteId) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setPendingDeleteId(null);
      }
    };
    const handlePointerDown = (e: PointerEvent) => {
      const target = e.target as HTMLElement | null;
      if (target?.closest('[data-delete-confirm-group="true"]')) return;
      setPendingDeleteId(null);
    };
    const autoRevertTimer = window.setTimeout(() => {
      setPendingDeleteId(null);
    }, 6000);

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('pointerdown', handlePointerDown);
    return () => {
      window.clearTimeout(autoRevertTimer);
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('pointerdown', handlePointerDown);
    };
  }, [pendingDeleteId]);

  const hydrateVariablesForTemplate = useCallback(
    (tpl: MetaTemplate) => {
      const bodyComp = (tpl.components || []).find((c) => c.type === 'BODY');
      const rawBody = bodyComp?.text || '';
      const matches = rawBody.match(/\{\{\d+\}\}/g) || [];
      const unique: string[] = Array.from(new Set(matches));

      const initialVars: Record<string, string> = {};
      unique.forEach((v: string, idx: number) => {
        if (idx === 0) initialVars[v] = activeCustomer?.name || 'Amit Patel';
        else if (idx === 1)
          initialVars[v] = Object.values(testPresets)[0]?.values?.[1] || 'Tomorrow at 11:30 AM';
        else if (idx === 2) initialVars[v] = verticalProfile.sampleStaffName;
        else initialVars[v] = verticalProfile.defaultOrgFallback;
      });
      setVariableValues(initialVars);
    },
    [activeCustomer?.name, testPresets, verticalProfile.defaultOrgFallback, verticalProfile.sampleStaffName]
  );

  const selectTemplate = useCallback(
    (tpl: MetaTemplate, openInspector = true) => {
      setActiveTemplate(tpl);
      hydrateVariablesForTemplate(tpl);
      setPendingDeleteId(null);
      if (openInspector) {
        setIsDispatchModalOpen(false);
        setIsPreviewOpen(true);
      }
    },
    [hydrateVariablesForTemplate]
  );

  const togglePreviewForTemplate = useCallback(
    (tpl: MetaTemplate) => {
      if (isPreviewOpen && !isDispatchModalOpen && activeTemplate?._id === tpl._id) {
        setIsPreviewOpen(false);
        return;
      }
      selectTemplate(tpl, true);
    },
    [activeTemplate?._id, isDispatchModalOpen, isPreviewOpen, selectTemplate]
  );

  const tenantSlug = tenant?.slug;

  const fetchTemplates = useCallback(async () => {
    if (!tenantSlug) return;
    setIsLoading(true);
    try {
      let url = `/api/tenants/${tenantSlug}/templates?category=${selectedCategory}&status=${selectedStatus}`;
      if (debouncedSearch.trim()) {
        url += `&search=${encodeURIComponent(debouncedSearch.trim())}`;
      }
      const res = await apiClient<{
        templates?: MetaTemplate[];
        total?: number;
        approvedCount?: number;
        pendingCount?: number;
        rejectedCount?: number;
      }>(url);
      let list: MetaTemplate[] = res.templates || [];
      if (
        list.length === 0 &&
        activeDemoSize !== 'no_data' &&
        selectedCategory === 'ALL' &&
        selectedStatus === 'ALL' &&
        !debouncedSearch.trim()
      ) {
        list = DEFAULT_FALLBACK_TEMPLATES;
      }
      setTemplates(list);
      setStats({
        total: res.total ?? list.length,
        approved: res.approvedCount ?? list.filter((t) => t.status === 'APPROVED').length,
        pending: res.pendingCount ?? list.filter((t) => t.status === 'PENDING').length,
        rejected: res.rejectedCount ?? list.filter((t) => t.status === 'REJECTED').length,
      });

      const currentActiveId = activeTemplateIdRef.current;
      if (list.length > 0) {
        const matched = currentActiveId ? list.find((t) => t._id === currentActiveId) : null;
        const target = matched || list[0];
        setActiveTemplate(target);
        hydrateVariablesForTemplate(target);
      } else {
        setActiveTemplate(null);
        setVariableValues({});
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Could not load templates';
      if (activeDemoSize === 'no_data') {
        setTemplates([]);
        setActiveTemplate(null);
        setVariableValues({});
        setStats({ total: 0, approved: 0, pending: 0, rejected: 0 });
        showNotice(msg, 'error');
        return;
      }
      console.warn('Could not load templates, using verified fallback library:', msg);
      const q = debouncedSearch.trim().toLowerCase();
      const filteredFallback = DEFAULT_FALLBACK_TEMPLATES.filter((t) => {
        if (selectedCategory !== 'ALL' && t.category !== selectedCategory) return false;
        if (selectedStatus !== 'ALL' && t.status !== selectedStatus) return false;
        if (
          q &&
          !t.name.toLowerCase().includes(q) &&
          !(t.displayName || '').toLowerCase().includes(q)
        ) {
          return false;
        }
        return true;
      });
      setTemplates(filteredFallback);
      if (filteredFallback.length > 0) {
        setActiveTemplate(filteredFallback[0]);
        hydrateVariablesForTemplate(filteredFallback[0]);
      } else {
        setActiveTemplate(null);
      }
      setStats({
        total: DEFAULT_FALLBACK_TEMPLATES.length,
        approved: DEFAULT_FALLBACK_TEMPLATES.filter((t) => t.status === 'APPROVED').length,
        pending: DEFAULT_FALLBACK_TEMPLATES.filter((t) => t.status === 'PENDING').length,
        rejected: DEFAULT_FALLBACK_TEMPLATES.filter((t) => t.status === 'REJECTED').length,
      });
    } finally {
      setIsLoading(false);
    }
  }, [tenantSlug, selectedCategory, selectedStatus, debouncedSearch, hydrateVariablesForTemplate, activeDemoSize, showNotice]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void fetchTemplates();
    }, 0);

    const handleSync = () => {
      void fetchTemplates();
    };
    window.addEventListener('tharo:metadata_updated', handleSync);
    window.addEventListener('tharo:vertical_changed', handleSync);
    const handleRealtime = (ev: Event) => {
      const detail = (ev as CustomEvent<{ event?: string }>).detail;
      if (detail?.event === 'template:status_updated' || detail?.event === 'template:category_updated') {
        void fetchTemplates();
      }
    };
    window.addEventListener('tharo:realtime_event', handleRealtime);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('tharo:metadata_updated', handleSync);
      window.removeEventListener('tharo:vertical_changed', handleSync);
      window.removeEventListener('tharo:realtime_event', handleRealtime);
    };
  }, [fetchTemplates]);

  const [isMigrateModalOpen, setIsMigrateModalOpen] = useState(false);
  const [migrateChannels, setMigrateChannels] = useState<Array<{ wabaId?: string; label?: string; displayPhoneNumber?: string }>>([]);
  const [migrateSourceWaba, setMigrateSourceWaba] = useState('');
  const [migrateTargetWaba, setMigrateTargetWaba] = useState('');
  const [isMigratingWaba, setIsMigratingWaba] = useState(false);

  const openMigrateModal = async () => {
    setIsMigrateModalOpen(true);
    try {
      const res = await apiClient<{ channels?: Array<{ wabaId?: string; label?: string; displayPhoneNumber?: string }> }>('/api/channels');
      const list = (res?.channels || []).filter((c) => Boolean(c.wabaId));
      setMigrateChannels(list);
      const uniqueWabas = Array.from(new Set(list.map((c) => c.wabaId).filter(Boolean))) as string[];
      if (uniqueWabas[0]) setMigrateSourceWaba(uniqueWabas[0]);
      if (uniqueWabas[1]) setMigrateTargetWaba(uniqueWabas[1]);
      else if (uniqueWabas[0]) setMigrateTargetWaba(uniqueWabas[0]);
    } catch {
      setMigrateChannels([]);
    }
  };

  const handleRunWabaMigration = async () => {
    if (!tenant?.slug || !migrateTargetWaba.trim()) return;
    setIsMigratingWaba(true);
    try {
      const res = await apiClient<{ migratedCount?: number; skippedCount?: number; errors?: string[] }>(
        `/api/tenants/${tenant.slug}/templates/migrate`,
        {
          method: 'POST',
          body: JSON.stringify({
            ...(migrateSourceWaba ? { sourceWabaId: migrateSourceWaba } : {}),
            targetWabaId: migrateTargetWaba.trim(),
          }),
        }
      );
      showNotice(
        `Migrated ${res.migratedCount || 0} templates (${res.skippedCount || 0} skipped)`,
        res.errors?.length ? 'error' : 'success'
      );
      setIsMigrateModalOpen(false);
      await fetchTemplates();
    } catch (err: unknown) {
      showNotice(err instanceof Error ? err.message : 'WABA migration failed', 'error');
    } finally {
      setIsMigratingWaba(false);
    }
  };

  // Language filter
  const filteredTemplates = useMemo(() => {
    return templates.filter((tpl) => {
      if (selectedLanguage !== 'ALL' && tpl.language !== selectedLanguage) {
        return false;
      }
      return true;
    });
  }, [templates, selectedLanguage]);

  const isRightInspectorOpen = isPreviewOpen || isDispatchModalOpen;

  const filterController = useSalonFilterController(
    'tharo_templates_filter_rail',
    false,
    isRightInspectorOpen,
    'templates-workspace'
  );

  const dynamicPageSize = useSalonDynamicPageSize({
    viewMode,
    isFilterRailDocked: filterController.isInlineDocked,
    isRightInspectorOpen,
    hasKpiRow: false,
    tableRowHeight: 62,
    gridCardHeight: 205,
    maxGridCols: 3,
  });

  const { pagedItems: paginatedTemplates } = paginateSalonItems(
    filteredTemplates,
    currentPage,
    dynamicPageSize
  );

  const activeFilterCount =
    (selectedStatus !== 'ALL' ? 1 : 0) + (selectedLanguage !== 'ALL' ? 1 : 0);

  const handleCloseFilterDrawer = () => {
    if (filterController.mode === 'docked') {
      filterController.toggleFilters();
    } else {
      filterController.closeOverlay();
    }
  };

  const handleResetFilters = () => {
    setSelectedCategory('ALL');
    setSelectedStatus('ALL');
    setSelectedLanguage('ALL');
    setSearchInput('');
    setDebouncedSearch('');
    setCurrentPage(1);
  };

  // Scroll edge fades
  const handleScrollUpdate = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    setHasScrollTop(el.scrollTop > 8);
    setHasScrollBottom(el.scrollHeight - el.scrollTop - el.clientHeight > 8);
  }, []);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    handleScrollUpdate();
    const ro = new ResizeObserver(handleScrollUpdate);
    ro.observe(el);
    return () => ro.disconnect();
  }, [handleScrollUpdate, paginatedTemplates, viewMode]);

  const applyTestPreset = (presetKey: string) => {
    const preset = testPresets[presetKey];
    if (!preset || !activeTemplate) return;
    const bodyComp = (activeTemplate.components || []).find((c) => c.type === 'BODY');
    const rawBody = bodyComp?.text || '';
    const matches = rawBody.match(/\{\{\d+\}\}/g) || [];
    const unique: string[] = Array.from(new Set(matches));

    const updated: Record<string, string> = {};
    unique.forEach((token, idx) => {
      updated[token] = preset.values[idx] || `Sample ${idx + 1}`;
    });
    setVariableValues(updated);
  };

  const handleSyncFromMeta = async () => {
    if (!tenant?.slug) return;
    setIsSyncing(true);
    try {
      const res = await apiClient<{
        message?: string;
        synced?: number;
        metaSynced?: number;
        errors?: number;
        warnings?: string[];
      }>(`/api/tenants/${tenant.slug}/templates/sync`, { method: 'POST' });
      await fetchTemplates();
      emitWorkspaceAction('templates_synced');
      const hasWarnings = (res?.warnings?.length ?? 0) > 0 || (res?.errors ?? 0) > 0;
      if (hasWarnings) {
        showNotice(
          res?.warnings?.[0] ||
            res?.message ||
            `Sync completed with ${res?.errors} warning(s) from Meta.`,
          'warning'
        );
      } else {
        showNotice(
          res?.message || 'Templates synchronized with Meta WhatsApp Cloud.',
          'success'
        );
      }
    } catch (err: unknown) {
      showNotice(
        err instanceof Error ? err.message : 'Failed to sync templates with Meta.',
        'error'
      );
    } finally {
      setIsSyncing(false);
    }
  };

  const openLibraryModal = async () => {
    if (!tenant?.slug) return;
    setIsLibraryModalOpen(true);
    setIsLoadingLibrary(true);
    try {
      const res = await apiClient<{
        curatedCatalog?: TemplateLibraryCatalogItem[];
        metaLibraryTemplates?: MetaGraphLibraryItem[];
      }>(`/api/tenants/${tenant.slug}/templates/library`);
      setLibraryItems(Array.isArray(res?.curatedCatalog) ? res.curatedCatalog : []);
      setMetaGraphLibraryItems(
        Array.isArray(res?.metaLibraryTemplates) ? res.metaLibraryTemplates : []
      );
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Could not load template library.';
      showNotice(msg, 'error');
    } finally {
      setIsLoadingLibrary(false);
    }
  };

  const handleInstallLibraryItem = async (opts: { templateName?: string; pack?: string }) => {
    if (!tenant?.slug) return;
    const key = opts.templateName || opts.pack || 'pack';
    setInstallingLibraryKey(key);
    try {
      const res = await apiClient<{
        message?: string;
        templates?: Array<{ categoryWarning?: string }>;
      }>(`/api/tenants/${tenant.slug}/templates/library/install`, {
        method: 'POST',
        body: JSON.stringify({ ...opts, submitToMeta: true }),
      });
      await fetchTemplates();
      await openLibraryModal();
      const warnings = (res?.templates || [])
        .map((t) => t.categoryWarning)
        .filter((w): w is string => Boolean(w));
      if (warnings.length > 0) {
        showNotice(warnings[0], 'warning');
      } else {
        showNotice(
          res?.message || 'Installed and submitted library template(s) for Meta approval.',
          'success'
        );
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to install library template.';
      showNotice(msg, 'error');
    } finally {
      setInstallingLibraryKey(null);
    }
  };

  const handleConfirmDelete = async (templateId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!tenant?.slug) return;
    try {
      await apiClient(`/api/tenants/${tenant.slug}/templates/${templateId}`, {
        method: 'DELETE',
      });
      setPendingDeleteId(null);
      if (activeTemplate?._id === templateId) {
        setActiveTemplate(null);
        setIsPreviewOpen(false);
      }
      await fetchTemplates();
      emitWorkspaceAction('template_deleted');
      showNotice('Template deleted successfully.', 'success');
    } catch (err: unknown) {
      showNotice(
        err instanceof Error ? err.message : 'Failed to delete template.',
        'error'
      );
    }
  };

  const handleCloneTemplate = (tpl: MetaTemplate, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!tenant?.slug) {
      showNotice('Workspace is still loading. Try again in a moment.', 'warning');
      return;
    }
    setTemplateToEdit(null);
    setTemplateToClone(tpl);
    setIsCreateModalOpen(true);
  };

  const handleEditTemplate = (tpl: MetaTemplate, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!tenant?.slug) {
      showNotice('Workspace is still loading. Try again in a moment.', 'warning');
      return;
    }
    setTemplateToClone(null);
    setTemplateToEdit(tpl);
    setIsCreateModalOpen(true);
  };

  const copyMergeToken = async (token: string) => {
    try {
      await navigator.clipboard.writeText(token);
      setCopiedToken(token);
      window.setTimeout(() => setCopiedToken(null), 1800);
    } catch {
      showNotice('Unable to copy token to clipboard.', 'error');
    }
  };

  const handleCopyCodeAction = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedCodeNotice('Verification code copied to clipboard');
      window.setTimeout(() => setCopiedCodeNotice(null), 2500);
    } catch {
      showNotice('Unable to copy verification code to clipboard.', 'error');
    }
  };

  const renderFormattedCardBody = (rawText: string) => {
    if (!rawText) return 'No content defined';
    const parts = rawText.split(/(\{\{\d+\}\})/g);
    return parts.map((part, idx) => {
      if (/^\{\{\d+\}\}$/.test(part)) {
        return (
          <span
            key={idx}
            className="inline-block px-1.5 py-0.5 mx-0.5 rounded-md bg-teal-500/15 text-teal-800 dark:text-teal-300 tabular-nums text-[11px] font-semibold"
          >
            {part}
          </span>
        );
      }
      return part;
    });
  };

  const renderBubbleBody = () => {
    if (!activeTemplate) {
      return 'Select a template to preview its WhatsApp bubble and test dynamic parameters';
    }
    const bodyComp = (activeTemplate.components || []).find((c) => c.type === 'BODY');
    let text = bodyComp?.text || '';
    for (const [key, val] of Object.entries(variableValues)) {
      text = text.replaceAll(key, val || key);
    }
    return text;
  };

  const renderOpenWindowPlainPreview = () => {
    if (!activeTemplate) return '';
    let text = activeTemplate.plainTextMenuPreview || activeTemplate.plainTextBody || '';
    if (!text) {
      const bodyComp = (activeTemplate.components || []).find((c) => c.type === 'BODY');
      text = bodyComp?.text || '';
      const btns =
        (activeTemplate.components || []).find((c) => c.type === 'BUTTONS')?.buttons || [];
      const quickLines = btns
        .filter((b) => b.type === 'QUICK_REPLY')
        .map((b, i) => `Press ${i + 1} for ${b.text}`);
      if (quickLines.length > 0) text = `${text}\n\n${quickLines.join('\n')}`;
    }
    for (const [key, val] of Object.entries(variableValues)) {
      text = text.replaceAll(key, val || key);
    }
    return text;
  };

  const getStatusCount = (status: StatusFilter): number | null => {
    if (status === 'ALL') return stats.total;
    if (status === 'APPROVED') return stats.approved;
    if (status === 'PENDING') return stats.pending;
    if (status === 'REJECTED') return stats.rejected;
    const count = templates.filter((t) => t.status === status).length;
    return selectedStatus === 'ALL' || selectedStatus === status ? count : null;
  };

  const getFilterRowClass = (isActive: boolean) =>
    `w-full min-h-[30px] px-2.5 py-1.5 rounded-xl flex items-center justify-between text-left text-[12.5px] transition cursor-pointer ${
      isActive
        ? 'bg-white/88 dark:bg-white/[0.11] text-[#0f766e] dark:text-teal-300 font-semibold shadow-[0_1px_3px_rgba(15,23,42,0.06),inset_0_1px_0_rgba(255,255,255,0.95)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.14)]'
        : 'text-slate-700 dark:text-zinc-300 font-medium hover:bg-white/55 dark:hover:bg-white/[0.06]'
    }`;

  const headerComp = (activeTemplate?.components || []).find((c) => c.type === 'HEADER');
  const footerComp = (activeTemplate?.components || []).find((c) => c.type === 'FOOTER');
  const buttonsComp = (activeTemplate?.components || []).find((c) => c.type === 'BUTTONS');
  const activeCustomerFirstName = activeCustomer?.name?.trim()?.split(/\s+/)?.[0] || '';
  const approvedTemplates = useMemo(
    () => templates.filter((t) => t.status === 'APPROVED'),
    [templates]
  );

  const libraryTitle = isSalonVertical
    ? 'Meta & Salon Template Library'
    : `Meta & ${verticalProfile.osDisplayName} Template Library`;

  const libraryPackTabs = useMemo(
    () => [
      { value: 'ALL', label: 'All Packs' },
      {
        value: 'salon_core',
        label: isSalonVertical ? 'Salon Core Workflows' : 'Core Workflows',
      },
      { value: 'meta_utility_library', label: 'Meta Utility' },
      { value: 'salon_engagement', label: 'Engagement & Recall' },
    ],
    [isSalonVertical]
  );

  return (
    <MotionConfig reducedMotion="user">
      <div
        id="templates-workspace"
        data-tahoe-tooltip-scope="true"
        className="@container relative flex-1 min-h-0 min-w-0 flex flex-col overflow-hidden salon-tahoe-canvas text-slate-900 dark:text-zinc-100 font-sans select-none"
      >
        {/* Tahoe Liquid Glass Notice Toasts (success / error via SalonNoticeToast; warning via matching amber glass toast) */}
        <SalonNoticeToast
          notice={
            templateNotice && templateNotice.tone !== 'warning'
              ? {
                  id: templateNotice.id,
                  message: templateNotice.message,
                  tone: templateNotice.tone,
                }
              : null
          }
          onDismiss={() => setTemplateNotice(null)}
        />
        <AnimatePresence>
          {templateNotice && templateNotice.tone === 'warning' && (
            <motion.div
              key={templateNotice.id}
              initial={{ opacity: 0, y: -10, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -8, scale: 0.97 }}
              transition={{ duration: 0.16 }}
              role="status"
              className="fixed top-4 right-4 z-50 max-w-sm rounded-2xl salon-liquid-glass px-3.5 py-2.5 flex items-center gap-2.5"
            >
              <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0" />
              <p className="text-xs font-medium text-slate-800 dark:text-slate-100 leading-snug flex-1">
                {templateNotice.message}
              </p>
              <button
                type="button"
                onClick={() => setTemplateNotice(null)}
                aria-label="Dismiss message"
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </motion.div>
          )}
        </AnimatePresence>

        {/* ── 1. CLASSIC NON-STICKY UPPER ACTION HEADER (Zero KPI Strip) ── */}
        <header className="px-4 sm:px-6 py-2.5 bg-white/75 dark:bg-[#121215]/80 backdrop-blur-xl border-b border-slate-200/75 dark:border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-2 min-w-0 shrink-0">
          <div className="min-w-0">
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-white leading-tight">
              WhatsApp Templates
            </h1>
            <p className="text-xs sm:text-[13px] font-medium text-slate-500 dark:text-zinc-400 mt-0.5 leading-snug whitespace-normal break-words">
              Author, sync, and test Meta-approved message templates and dual open-window menus
            </p>
          </div>
        </header>

        {/* ── 2. TAHOE ADAPTIVE 3-COLUMN WORKSPACE (Filter Rail + Main + Right Split Inspector) ── */}
        <div className="relative flex-1 min-h-0 overflow-hidden px-3 sm:px-5 py-3 flex">
          {/* LEFT: Adaptive Tahoe Filter Drawer */}
          <SalonAdaptiveFilterDrawer
            mode={filterController.mode}
            isDockedOpen={filterController.isDockedOpen}
            isOverlayOpen={filterController.isOverlayOpen}
            onCloseOverlay={filterController.closeOverlay}
            ariaLabel="Template Filters"
          >
            <div className="flex flex-col h-full min-h-0 overflow-hidden">
              {/* Drawer Header */}
              <div className="px-3 pt-3 pb-2 shrink-0 flex items-center justify-between gap-2">
                <span className="text-[13px] font-semibold text-slate-900 dark:text-white px-1">
                  Filters
                </span>
                <div className="flex items-center gap-1.5 -mr-1">
                  {(activeFilterCount > 0 ||
                    selectedCategory !== 'ALL' ||
                    searchInput.trim() !== '') && (
                    <button
                      type="button"
                      onClick={handleResetFilters}
                      className="text-[11.5px] font-semibold text-rose-600 dark:text-rose-400 hover:underline cursor-pointer px-1"
                    >
                      Reset
                    </button>
                  )}
                  {filterController.mode !== 'overlay' && (
                    <button
                      type="button"
                      onClick={handleCloseFilterDrawer}
                      aria-label="Close Filters Panel"
                      data-tahoe-tooltip="Close Filters Panel"
                      className="h-7 w-7 rounded-lg inline-flex items-center justify-center text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white hover:bg-white/60 dark:hover:bg-white/10 transition cursor-pointer"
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

              {/* Scrollable Filter Sections */}
              <div className="px-3 pt-1 pb-3 space-y-2.5 min-h-0 overflow-y-auto overscroll-contain scrollbar-none">
                {/* Status Filter */}
                <SalonFilterDisclosureSection
                  title="Approval Status"
                  isOpen={openFilterSections.status}
                  onToggle={() =>
                    setOpenFilterSections((prev) => ({ ...prev, status: !prev.status }))
                  }
                  summary={
                    STATUS_OPTIONS.find((s) => s.value === selectedStatus)?.label || 'All Statuses'
                  }
                >
                  {STATUS_OPTIONS.map((opt) => {
                    const isSelected = selectedStatus === opt.value;
                    const count = getStatusCount(opt.value);
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => {
                          setSelectedStatus(opt.value);
                          setCurrentPage(1);
                        }}
                        className={getFilterRowClass(isSelected)}
                      >
                        <span className="inline-flex items-center gap-2 min-w-0">
                          <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${opt.dotClass}`} />
                          <span className="truncate">{opt.label}</span>
                        </span>
                        {count !== null && (
                          <span
                            className={`text-[11.5px] tabular-nums shrink-0 ${
                              isSelected
                                ? 'text-[#0f766e] dark:text-teal-300 font-semibold'
                                : 'text-slate-500 dark:text-zinc-400 font-medium'
                            }`}
                          >
                            {count}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </SalonFilterDisclosureSection>

                {/* Language Filter (SalonSelect with default monochrome hover) */}
                <SalonFilterDisclosureSection
                  title="Language"
                  isOpen={openFilterSections.language}
                  onToggle={() =>
                    setOpenFilterSections((prev) => ({ ...prev, language: !prev.language }))
                  }
                  summary={LANGUAGE_LABELS[selectedLanguage] || selectedLanguage}
                >
                  <div className="px-1 pt-0.5 pb-1">
                    <SalonSelect
                      aria-label="Filter templates by language"
                      hoverHighlightTone="default"
                      value={selectedLanguage}
                      onValueChange={(val) => {
                        setSelectedLanguage(val);
                        setCurrentPage(1);
                      }}
                      className="w-full px-2.5 py-1.5 min-h-[34px] rounded-xl border border-slate-200/90 dark:border-white/12 bg-white/80 dark:bg-white/[0.06] text-xs font-medium text-slate-800 dark:text-zinc-100 cursor-pointer"
                    >
                      <option value="ALL">All Languages</option>
                      <option value="en">English (en)</option>
                      <option value="en_US">English US (en_US)</option>
                      <option value="hi">Hindi (hi)</option>
                      <option value="gu">Gujarati (gu)</option>
                      <option value="mr">Marathi (mr)</option>
                      <option value="es">Spanish (es)</option>
                    </SalonSelect>
                  </div>
                </SalonFilterDisclosureSection>
              </div>
            </div>
          </SalonAdaptiveFilterDrawer>

          {/* CENTER: Detached Toolbar + Templates Grid / Table */}
          <div className="flex-1 min-w-0 flex flex-col min-h-0 overflow-hidden gap-3">
            {/* Detached macOS 26 Tahoe Toolbar */}
            <SalonToolbarBar workspaceId="templates-workspace" className="shrink-0">
              {/* Leading: Filters Toggle + Category Segmented Control + Search */}
              <div className="flex items-center gap-2 min-w-0 flex-1">
                {!filterController.isInlineDocked && (
                  <SalonFiltersToggleButton
                    isOpen={filterController.isFilterVisible}
                    compact={filterController.isToolbarCompact}
                    onClick={filterController.toggleFilters}
                    activeCount={activeFilterCount}
                  />
                )}

                <SalonSegmentedControl<CategoryTab>
                  layoutId="templates-category-tabs"
                  ariaLabel="Filter templates by category"
                  equalWidth={false}
                  className="w-fit shrink-0"
                  buttonClassName="px-2.5"
                  value={selectedCategory}
                  onChange={(val) => {
                    setSelectedCategory(val);
                    setCurrentPage(1);
                  }}
                  options={[
                    { value: 'ALL', label: 'All' },
                    { value: 'UTILITY', label: 'Utility' },
                    { value: 'MARKETING', label: 'Marketing' },
                    { value: 'AUTHENTICATION', label: 'Auth' },
                  ]}
                />

                <SalonToolbarSearch
                  value={searchInput}
                  onChange={setSearchInput}
                  placeholder="Search templates"
                  compact={filterController.isSearchCompact}
                  ariaLabel="Search templates"
                  className="flex-1 min-w-0 max-w-[280px]"
                />
              </div>

              {/* Trailing: Pagination + Overflow Menu (Library, Sync, View Toggle) + Primary CTA */}
              <div className="flex items-center gap-1.5 shrink-0 ml-auto">
                <SalonListPagination
                  totalItems={filteredTemplates.length}
                  currentPage={currentPage}
                  pageSize={dynamicPageSize}
                  onPageChange={setCurrentPage}
                  isAtlasMode={false}
                />

                <SalonToolbarOverflowMenu
                  hoverHighlightTone="default"
                  items={[
                    {
                      id: 'template-library',
                      label: 'Template Library',
                      title: 'Browse Meta & Curated Template Library',
                      icon: <BookOpen className="w-3.5 h-3.5 shrink-0" />,
                      onClick: openLibraryModal,
                      hidden: !isAdminRole,
                      disabled: !tenant?.slug,
                    },
                    {
                      id: 'sync-meta',
                      label: 'Sync Meta',
                      title: 'Sync live status with Meta Cloud API',
                      icon: (
                        <RotateCw
                          className={`w-3.5 h-3.5 shrink-0 ${
                            isSyncing ? 'animate-spin text-teal-700 dark:text-teal-400' : ''
                          }`}
                        />
                      ),
                      onClick: handleSyncFromMeta,
                      hidden: !isAdminRole,
                      disabled: isSyncing || !tenant?.slug,
                    },
                    {
                      id: 'migrate-waba',
                      label: 'Migrate WABA',
                      title: 'Copy/resubmit templates to another WABA',
                      icon: <ArrowRightLeft className="w-3.5 h-3.5 shrink-0" />,
                      onClick: () => { void openMigrateModal(); },
                      hidden: !isAdminRole,
                      disabled: !tenant?.slug,
                    },
                  ]}
                  viewToggle={{
                    layoutId: 'templates-view-mode',
                    ariaLabel: 'Template view layout',
                    value: viewMode,
                    onChange: (next) => setViewMode(next as TemplateViewMode),
                    options: [
                      {
                        value: 'table',
                        label: 'Table View',
                        icon: <List className="w-3.5 h-3.5 shrink-0" />,
                      },
                      {
                        value: 'grid',
                        label: 'Grid View',
                        icon: <LayoutGrid className="w-3.5 h-3.5 shrink-0" />,
                      },
                    ],
                  }}
                />

                <RoleGuard allowed={['TENANT_ADMIN', 'SUPER_ADMIN']}>
                  <SalonToolbarPrimaryButton
                    icon={<Plus className="w-3.5 h-3.5 shrink-0" />}
                    label="Create Template"
                    mobileLabel="Create"
                    disabled={!tenant?.slug}
                    onClick={() => {
                      setTemplateToClone(null);
                      setTemplateToEdit(null);
                      setIsCreateModalOpen(true);
                    }}
                  />
                </RoleGuard>
              </div>
            </SalonToolbarBar>

            {/* Main Content Area: Empty State, Table View, or Grid View */}
            {isLoading && filteredTemplates.length === 0 ? (
              <div className="flex-1 flex items-center justify-center">
                <div className="flex items-center gap-2 text-xs font-medium text-slate-500 dark:text-zinc-400">
                  <RotateCw className="w-4 h-4 animate-spin text-teal-700 dark:text-teal-400" />
                  <span>Loading Meta templates</span>
                </div>
              </div>
            ) : filteredTemplates.length === 0 ? (
              <div className="flex flex-col items-center justify-center p-12 text-center rounded-2xl salon-tahoe-grid-card">
                <FileText className="w-9 h-9 text-slate-400 dark:text-zinc-500 mb-2.5" />
                <h2 className="text-sm font-semibold text-slate-800 dark:text-zinc-100">
                  No Meta Templates Found
                </h2>
                <p className="text-xs text-slate-500 dark:text-zinc-400 mt-1 max-w-sm">
                  Adjust category, status, or language filters, or create a new template for Meta approval.
                </p>
                <div className="flex items-center gap-2 mt-4">
                  {(activeFilterCount > 0 ||
                    selectedCategory !== 'ALL' ||
                    searchInput.trim() !== '') && (
                    <button
                      type="button"
                      onClick={handleResetFilters}
                      className="h-8 px-3.5 rounded-xl border border-slate-200 dark:border-white/12 bg-white/80 dark:bg-white/[0.06] text-xs font-semibold text-slate-700 dark:text-zinc-200 hover:bg-slate-100 dark:hover:bg-white/10 transition cursor-pointer"
                    >
                      Reset Filters
                    </button>
                  )}
                  <RoleGuard allowed={['TENANT_ADMIN', 'SUPER_ADMIN']}>
                    <button
                      type="button"
                      disabled={!tenant?.slug}
                      onClick={() => {
                        setTemplateToClone(null);
                        setTemplateToEdit(null);
                        setIsCreateModalOpen(true);
                      }}
                      className="h-8 px-3.5 rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 shadow-2xs transition cursor-pointer disabled:opacity-50"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Create Template</span>
                    </button>
                  </RoleGuard>
                </div>
              </div>
            ) : viewMode === 'table' ? (
              /* ── TABLE VIEW (.salon-tahoe-table-shell + data-tahoe-grid-table) ── */
              <div className="@container flex-1 min-h-0 flex flex-col">
                <div className="h-fit max-h-full flex flex-col salon-tahoe-table-shell rounded-2xl overflow-hidden">
                  <div
                    ref={scrollRef}
                    onScroll={handleScrollUpdate}
                    className={`overflow-x-auto flex-1 min-h-0 ${styles.scrollViewport}`}
                  >
                    <table
                      data-tahoe-grid-table="true"
                      className="w-full text-left text-xs border-collapse"
                    >
                      <thead className="sticky top-0 z-10 backdrop-blur-sm">
                        <tr className="text-slate-500 dark:text-zinc-400 font-semibold text-[11px]">
                          <th className="py-2.5 px-3 @[920px]:px-4 text-center align-middle whitespace-nowrap">
                            Template
                          </th>
                          <th className="hidden @[640px]:table-cell py-2.5 px-2.5 @[920px]:px-4 text-center align-middle whitespace-nowrap">
                            Category
                          </th>
                          <th className="hidden @[760px]:table-cell py-2.5 px-2.5 @[920px]:px-4 text-center align-middle whitespace-nowrap">
                            Language
                          </th>
                          <th className="py-2.5 px-2.5 @[920px]:px-4 text-center align-middle whitespace-nowrap">
                            Status
                          </th>
                          <th className="hidden @[880px]:table-cell py-2.5 px-2.5 @[920px]:px-4 text-center align-middle whitespace-nowrap">
                            Est. Fee
                          </th>
                          <th className="py-2.5 px-2.5 @[920px]:px-4 text-center align-middle whitespace-nowrap">
                            Actions
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        {paginatedTemplates.map((tpl) => {
                          const isSelected = isPreviewOpen && activeTemplate?._id === tpl._id;
                          const body = (tpl.components || []).find((c) => c.type === 'BODY');
                          const statusMeta = getStatusBadgeMeta(tpl.status);
                          const catMeta = getCategoryVisualMeta(tpl.category);
                          const estimatedFee = getTemplateEstimatedFee(tpl.category);
                          const isPendingDelete = pendingDeleteId === tpl._id;

                          return (
                            <tr
                              key={tpl._id}
                              onClick={() => selectTemplate(tpl, true)}
                              className={`transition-colors duration-150 cursor-pointer ${
                                isSelected
                                  ? 'bg-teal-500/[0.07] dark:bg-teal-400/[0.09]'
                                  : 'hover:bg-slate-900/[0.025] dark:hover:bg-white/[0.035]'
                              }`}
                            >
                              {/* Template Name, Identifier, Body Snippet & @container Merged Metadata */}
                              <td className="py-2.5 px-3 @[920px]:px-4 text-left align-middle">
                                <div className="flex items-start gap-2.5 min-w-0">
                                  <div
                                    className={`w-7 h-7 rounded-[8px] flex items-center justify-center shrink-0 mt-0.5 shadow-2xs ${catMeta.squircleClass}`}
                                  >
                                    <catMeta.Icon className="w-3.5 h-3.5" />
                                  </div>
                                  <div className="min-w-0 flex-1">
                                    <div className="font-semibold text-slate-900 dark:text-white break-words leading-snug">
                                      {tpl.displayName || tpl.name}
                                    </div>
                                    <div className="text-[11px] text-slate-500 dark:text-zinc-400 break-all leading-snug mt-0.5 tabular-nums">
                                      {tpl.name}
                                      <span className="@[760px]:hidden"> · {tpl.language}</span>
                                    </div>
                                    {body?.text && (
                                      <div className="text-[11px] text-slate-600 dark:text-zinc-400 line-clamp-1 mt-0.5">
                                        {body.text}
                                      </div>
                                    )}
                                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[10.5px] text-slate-500 dark:text-zinc-400 mt-1 tabular-nums @[880px]:hidden">
                                      <span className="@[640px]:hidden font-medium text-slate-600 dark:text-zinc-300">
                                        {catMeta.label}
                                      </span>
                                      <span>{tpl.bodyVariableCount || 0} vars</span>
                                      <span className="font-semibold text-slate-700 dark:text-zinc-200">
                                        {estimatedFee}
                                      </span>
                                    </div>
                                  </div>
                                </div>
                              </td>

                              {/* Category */}
                              <td className="hidden @[640px]:table-cell py-2.5 px-2.5 @[920px]:px-4 text-center align-middle whitespace-nowrap">
                                <span className="text-[11px] font-medium px-2 py-0.5 rounded-md bg-slate-900/[0.045] dark:bg-white/[0.07] text-slate-700 dark:text-zinc-300">
                                  {catMeta.label}
                                </span>
                              </td>

                              {/* Language */}
                              <td className="hidden @[760px]:table-cell py-2.5 px-2.5 @[920px]:px-4 text-center align-middle text-slate-600 dark:text-zinc-300 font-medium tabular-nums whitespace-nowrap">
                                {tpl.language}
                              </td>

                              {/* Status & Quality */}
                              <td className="py-2.5 px-2.5 @[920px]:px-4 text-center align-middle whitespace-nowrap">
                                <div className="inline-flex items-center gap-1">
                                  <span
                                    className={`inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-semibold ${statusMeta.className}`}
                                  >
                                    {statusMeta.label}
                                  </span>
                                  {tpl.qualityScore && tpl.qualityScore !== 'UNKNOWN' && (
                                    <span
                                      className={`inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold tabular-nums ${
                                        tpl.qualityScore === 'GREEN' || tpl.qualityScore === 'HIGH'
                                          ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                                          : tpl.qualityScore === 'YELLOW' || tpl.qualityScore === 'MEDIUM'
                                          ? 'bg-amber-500/15 text-amber-800 dark:text-amber-300'
                                          : 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                                      }`}
                                    >
                                      {tpl.qualityScore}
                                    </span>
                                  )}
                                </div>
                              </td>

                              {/* Est. Fee + Variables */}
                              <td className="hidden @[880px]:table-cell py-2.5 px-2.5 @[920px]:px-4 text-center align-middle tabular-nums whitespace-nowrap">
                                <div className="font-semibold text-slate-900 dark:text-zinc-100">
                                  {estimatedFee}
                                </div>
                                <div className="text-[10.5px] text-slate-500 dark:text-zinc-400">
                                  {tpl.bodyVariableCount || 0} vars
                                </div>
                              </td>

                              {/* Actions */}
                              <td className="py-2.5 px-2.5 @[920px]:px-4 text-center align-middle whitespace-nowrap">
                                <div
                                  className="inline-flex flex-nowrap items-center justify-center gap-1"
                                  onClick={(e) => e.stopPropagation()}
                                >
                                  <button
                                    type="button"
                                    onClick={() => togglePreviewForTemplate(tpl)}
                                    aria-label={`Preview ${tpl.displayName || tpl.name}`}
                                    data-tahoe-tooltip="Preview & test template"
                                    className={`h-7 w-7 rounded-lg inline-flex items-center justify-center transition cursor-pointer ${
                                      isSelected
                                        ? 'bg-teal-700 text-white dark:bg-teal-600'
                                        : 'text-slate-600 dark:text-zinc-300 hover:bg-slate-900/[0.06] dark:hover:bg-white/10 hover:text-slate-900 dark:hover:text-white'
                                    }`}
                                  >
                                    <ListChecks className="w-3.5 h-3.5" />
                                  </button>

                                  <button
                                    type="button"
                                    onClick={(e) => handleCloneTemplate(tpl, e)}
                                    aria-label={`Duplicate ${tpl.displayName || tpl.name}`}
                                    data-tahoe-tooltip="Duplicate template"
                                    className="h-7 w-7 rounded-lg inline-flex items-center justify-center text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-900/[0.06] dark:hover:bg-white/10 transition cursor-pointer"
                                  >
                                    <Copy className="w-3.5 h-3.5" />
                                  </button>

                                  <RoleGuard allowed={['TENANT_ADMIN', 'SUPER_ADMIN']}>
                                    <button
                                      type="button"
                                      onClick={(e) => handleEditTemplate(tpl, e)}
                                      aria-label={`Edit ${tpl.displayName || tpl.name}`}
                                      data-tahoe-tooltip="Edit template"
                                      className="h-7 w-7 rounded-lg inline-flex items-center justify-center text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-900/[0.06] dark:hover:bg-white/10 transition cursor-pointer"
                                    >
                                      <Pencil className="w-3.5 h-3.5" />
                                    </button>
                                    {isPendingDelete ? (
                                      <div
                                        data-delete-confirm-group="true"
                                        className="inline-flex items-center gap-1"
                                      >
                                        <button
                                          type="button"
                                          onClick={(e) => handleConfirmDelete(tpl._id, e)}
                                          className="h-7 px-2 rounded-lg text-[11px] font-semibold bg-rose-600 text-white hover:bg-rose-700 transition cursor-pointer"
                                        >
                                          Confirm
                                        </button>
                                        <button
                                          type="button"
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            setPendingDeleteId(null);
                                          }}
                                          className="h-7 px-2 rounded-lg text-[11px] font-medium bg-slate-200/80 dark:bg-white/10 text-slate-700 dark:text-zinc-300 hover:bg-slate-300/80 dark:hover:bg-white/15 transition cursor-pointer"
                                        >
                                          Cancel
                                        </button>
                                      </div>
                                    ) : (
                                      <button
                                        type="button"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          setPendingDeleteId(tpl._id);
                                        }}
                                        aria-label={`Delete ${tpl.displayName || tpl.name}`}
                                        data-tahoe-tooltip="Delete template"
                                        className="h-7 w-7 rounded-lg inline-flex items-center justify-center text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-500/10 transition cursor-pointer"
                                      >
                                        <Trash2 className="w-3.5 h-3.5" />
                                      </button>
                                    )}
                                  </RoleGuard>
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            ) : (
              /* ── GRID VIEW (60fps Monochrome .salon-tahoe-grid-card) ── */
              <div
                ref={scrollRef}
                onScroll={handleScrollUpdate}
                data-scroll-top={hasScrollTop}
                data-scroll-bottom={hasScrollBottom}
                className={`@container flex-1 min-h-0 pb-4 pr-0.5 ${styles.scrollViewport}`}
              >
                <div className="grid grid-cols-1 @[600px]:grid-cols-2 @[1020px]:grid-cols-3 gap-3">
                  {paginatedTemplates.map((tpl) => {
                    const isSelected = isPreviewOpen && activeTemplate?._id === tpl._id;
                    const body = (tpl.components || []).find((c) => c.type === 'BODY');
                    const statusMeta = getStatusBadgeMeta(tpl.status);
                    const catMeta = getCategoryVisualMeta(tpl.category);
                    const estimatedFee = getTemplateEstimatedFee(tpl.category);
                    const isRejected = tpl.status === 'REJECTED';
                    const isPendingDelete = pendingDeleteId === tpl._id;

                    return (
                      <div
                        key={tpl._id}
                        onClick={() => selectTemplate(tpl, true)}
                        className={`rounded-2xl p-4 flex flex-col justify-between min-w-0 transition-all duration-150 cursor-pointer salon-tahoe-grid-card ${styles.cardWrapper} ${
                          isSelected
                            ? 'ring-2 ring-teal-700/35 dark:ring-teal-400/40 border-teal-700/45 dark:border-teal-400/45'
                            : ''
                        }`}
                      >
                        <div className="space-y-2.5 min-w-0">
                          {/* Card Top Bar */}
                          <div className="flex items-start justify-between gap-2.5">
                            <div className="flex items-start gap-2.5 min-w-0 flex-1">
                              <div
                                className={`w-9 h-9 rounded-[9px] flex items-center justify-center shrink-0 shadow-2xs ${catMeta.squircleClass}`}
                              >
                                <catMeta.Icon className="w-4 h-4" />
                              </div>

                              <div className="min-w-0 flex-1">
                                <h3 className="font-semibold text-[13.5px] text-slate-900 dark:text-white break-words leading-snug">
                                  {tpl.displayName || tpl.name}
                                </h3>
                                <div className="text-[11px] text-slate-500 dark:text-zinc-400 break-all leading-snug mt-0.5 tabular-nums">
                                  {tpl.name} · {tpl.language}
                                </div>
                              </div>
                            </div>

                            <div className="flex flex-col items-end gap-1 shrink-0">
                              <span
                                className={`text-[11px] font-semibold px-2 py-0.5 rounded-md ${statusMeta.className}`}
                              >
                                {statusMeta.label}
                              </span>
                              <span className="text-[10.5px] font-medium px-1.5 py-0.5 rounded-md bg-slate-900/[0.045] dark:bg-white/[0.07] text-slate-600 dark:text-zinc-300">
                                {catMeta.label}
                              </span>
                            </div>
                          </div>

                          {/* Rejection Diagnostics */}
                          {isRejected && tpl.rejectionReason && (
                            <div className="p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-700 dark:text-rose-300 text-xs flex items-start gap-2">
                              <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                              <div className="min-w-0">
                                <span className="font-semibold block text-[11px]">
                                  Meta Rejection Diagnosis
                                </span>
                                <p className="text-[11px] leading-relaxed mt-0.5 opacity-90 break-words">
                                  {tpl.rejectionReason}
                                </p>
                              </div>
                            </div>
                          )}

                          {/* Category Advisory */}
                          {tpl.categoryWarning && (
                            <div className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-800 dark:text-amber-200 text-xs flex items-start gap-2">
                              <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                              <div className="min-w-0">
                                <span className="font-semibold block text-[11px]">
                                  {tpl.categoryAutoAdjusted
                                    ? 'Meta Category Reclassification'
                                    : 'Category Advisory'}
                                </span>
                                <p className="text-[11px] leading-relaxed mt-0.5 opacity-90 break-words">
                                  {tpl.categoryWarning}
                                </p>
                              </div>
                            </div>
                          )}

                          {/* Body Preview Well */}
                          <div className="text-xs text-slate-700 dark:text-zinc-300 salon-tahoe-inset-well p-2.5 rounded-xl leading-relaxed font-sans line-clamp-3 break-words">
                            {renderFormattedCardBody(body?.text || '')}
                          </div>
                        </div>

                        {/* Card Footer */}
                        <div className="flex items-center justify-between gap-2 mt-3 pt-2.5 border-t border-slate-200/70 dark:border-white/[0.08] text-xs">
                          <div className="flex items-center gap-2.5 text-[11.5px] text-slate-500 dark:text-zinc-400 tabular-nums min-w-0 flex-wrap">
                            <span>{tpl.bodyVariableCount || 0} vars</span>
                            <span>
                              Est.{' '}
                              <strong className="text-slate-800 dark:text-zinc-100 font-semibold">
                                {estimatedFee}
                              </strong>
                            </span>
                            {tpl.qualityScore && tpl.qualityScore !== 'UNKNOWN' && (
                              <span
                                className={`inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold ${
                                  tpl.qualityScore === 'GREEN' || tpl.qualityScore === 'HIGH'
                                    ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                                    : tpl.qualityScore === 'YELLOW' || tpl.qualityScore === 'MEDIUM'
                                    ? 'bg-amber-500/15 text-amber-800 dark:text-amber-300'
                                    : 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                                }`}
                              >
                                {tpl.qualityScore}
                              </span>
                            )}
                          </div>

                          <div
                            className="flex items-center gap-1 shrink-0"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <button
                              type="button"
                              onClick={(e) => handleCloneTemplate(tpl, e)}
                              aria-label={`Duplicate ${tpl.displayName || tpl.name}`}
                              data-tahoe-tooltip="Duplicate template"
                              className={`h-7 w-7 rounded-lg inline-flex items-center justify-center text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-900/[0.06] dark:hover:bg-white/10 cursor-pointer ${styles.stationaryAction} ${styles.hoverOnlyAction}`}
                            >
                              <Copy className="w-3.5 h-3.5" />
                            </button>

                            <RoleGuard allowed={['TENANT_ADMIN', 'SUPER_ADMIN']}>
                              {isPendingDelete ? (
                                <div
                                  data-delete-confirm-group="true"
                                  className="inline-flex items-center gap-1"
                                >
                                  <button
                                    type="button"
                                    onClick={(e) => handleConfirmDelete(tpl._id, e)}
                                    className="h-7 px-2 rounded-lg text-[11px] font-semibold bg-rose-600 text-white hover:bg-rose-700 transition cursor-pointer"
                                  >
                                    Confirm Delete
                                  </button>
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setPendingDeleteId(null);
                                    }}
                                    className="h-7 px-2 rounded-lg text-[11px] font-medium bg-slate-200/80 dark:bg-white/10 text-slate-700 dark:text-zinc-300 hover:bg-slate-300/80 dark:hover:bg-white/15 transition cursor-pointer"
                                  >
                                    Cancel
                                  </button>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setPendingDeleteId(tpl._id);
                                  }}
                                  aria-label={`Delete ${tpl.displayName || tpl.name}`}
                                  data-tahoe-tooltip="Delete template"
                                  className={`h-7 w-7 rounded-lg inline-flex items-center justify-center text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-500/10 cursor-pointer ${styles.stationaryAction} ${styles.hoverOnlyAction}`}
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </RoleGuard>

                            <RoleGuard allowed={['TENANT_ADMIN', 'SUPER_ADMIN']}>
                              <button
                                type="button"
                                onClick={(e) => handleEditTemplate(tpl, e)}
                                aria-label={`Edit ${tpl.displayName || tpl.name}`}
                                data-tahoe-tooltip="Edit template"
                                className="h-7 px-2 rounded-lg text-[11.5px] font-semibold inline-flex items-center gap-1 bg-slate-900/[0.06] dark:bg-white/[0.09] text-slate-700 dark:text-zinc-200 hover:bg-slate-900/[0.1] dark:hover:bg-white/[0.15] transition cursor-pointer"
                              >
                                <Pencil className="w-3 h-3 shrink-0" />
                                <span>Edit</span>
                              </button>
                            </RoleGuard>

                            <button
                              type="button"
                              onClick={() => togglePreviewForTemplate(tpl)}
                              aria-label={`Preview ${tpl.displayName || tpl.name}`}
                              data-tahoe-tooltip={
                                isSelected ? 'Close preview' : 'Preview & test template'
                              }
                              className={`h-7 px-2.5 rounded-lg text-[11.5px] font-semibold inline-flex items-center gap-1 transition cursor-pointer ${
                                isSelected
                                  ? 'bg-teal-700 dark:bg-teal-600 text-white shadow-2xs'
                                  : 'bg-slate-900/[0.06] dark:bg-white/[0.09] text-slate-700 dark:text-zinc-200 hover:bg-slate-900/[0.1] dark:hover:bg-white/[0.15]'
                              }`}
                            >
                              <ListChecks className="w-3.5 h-3.5 shrink-0" />
                              <span>Preview</span>
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* RIGHT: Non-Glass Viewing Preview Inspector (SalonSplitInspector surface="slate") */}
          <SalonSplitInspector
            isOpen={isPreviewOpen && !isDispatchModalOpen}
            panelKey={activeTemplate?._id || 'empty-preview'}
            onClose={() => setIsPreviewOpen(false)}
            ariaLabel="Template Preview and Parameter Simulator"
            surface="slate"
            size="wide"
            heightClassName="h-full max-h-full"
            workspaceId="templates-workspace"
          >
            <div className="flex flex-col flex-1 h-full min-h-0 overflow-hidden">
              {/* Inspector Header + Persistent 3-Tab Switcher */}
              <div className="px-4 pt-3 pb-2.5 border-b border-slate-200/80 dark:border-white/10 space-y-2.5 shrink-0">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h2 className="text-sm font-semibold text-slate-900 dark:text-white break-words leading-snug">
                        {activeTemplate?.displayName || activeTemplate?.name || 'Template Preview'}
                      </h2>
                      {activeTemplate && (
                        <span
                          className={`text-[10.5px] font-semibold px-1.5 py-0.5 rounded-md ${
                            getStatusBadgeMeta(activeTemplate.status).className
                          }`}
                        >
                          {getStatusBadgeMeta(activeTemplate.status).label}
                        </span>
                      )}
                    </div>
                    {activeTemplate && (
                      <div className="text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5 tabular-nums break-all">
                        {activeTemplate.name} · {activeTemplate.language} · Est.{' '}
                        {getTemplateEstimatedFee(activeTemplate.category)}
                      </div>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => setIsPreviewOpen(false)}
                    aria-label="Close preview"
                    data-tahoe-tooltip="Close preview"
                    className="h-7 w-7 rounded-lg inline-flex items-center justify-center text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-900/[0.06] dark:hover:bg-white/10 transition cursor-pointer shrink-0"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                {/* Persistent 3-Tab Segmented Control (Template | Open Window | Params) */}
                <SalonSegmentedControl<SimulatorTab>
                  layoutId="templates-simulator-tabs"
                  ariaLabel="Template simulator view"
                  compact={false}
                  equalWidth={true}
                  className="w-full"
                  buttonClassName="px-2 text-[11px]"
                  value={simulatorTab}
                  onChange={setSimulatorTab}
                  options={[
                    { value: 'preview', label: 'Template' },
                    { value: 'open_window', label: 'Open Window' },
                    {
                      value: 'parameters',
                      label: `Params (${Object.keys(variableValues).length})`,
                    },
                  ]}
                />
              </div>

              {/* Inspector Body */}
              {simulatorTab !== 'parameters' ? (
                <WhatsAppThreadPreview
                  isDarkMode={isDarkMode}
                  businessName={tenant?.name || verticalProfile.defaultOrgFallback}
                  subtitle={
                    simulatorTab === 'open_window'
                      ? 'Open 24h Window · Plain Text Menu'
                      : 'Official Business Account'
                  }
                  headerFormat={simulatorTab === 'open_window' ? 'NONE' : headerComp?.format}
                  headerText={simulatorTab === 'open_window' ? undefined : headerComp?.text}
                  bodyContent={
                    simulatorTab === 'open_window' ? (
                      <span className="whitespace-pre-wrap">{renderOpenWindowPlainPreview()}</span>
                    ) : (
                      renderBubbleBody()
                    )
                  }
                  footerText={simulatorTab === 'open_window' ? undefined : footerComp?.text}
                  buttons={simulatorTab === 'open_window' ? [] : buttonsComp?.buttons}
                  onButtonClick={(btn) => {
                    if (btn.type === 'COPY_CODE') {
                      handleCopyCodeAction(variableValues['{{1}}'] || '849201');
                    }
                  }}
                  showComposerPreview={true}
                  className="flex-1 min-h-0 rounded-none border-0 shadow-none"
                  emptyState={
                    !activeTemplate ? (
                      <div className="flex-1 flex flex-col items-center justify-center p-6 text-center text-slate-400 my-auto">
                        <Sparkles className="w-8 h-8 opacity-35 text-teal-600 mb-2" />
                        <div className="font-semibold text-sm text-slate-700 dark:text-zinc-200">
                          Select a template
                        </div>
                        <p className="text-xs text-slate-500 mt-1">
                          Pick any template to preview its WhatsApp bubble and test parameters
                        </p>
                      </div>
                    ) : undefined
                  }
                  noticeBanner={
                    copiedCodeNotice ? (
                      <div className="p-2 rounded-xl bg-slate-900 text-white text-[11px] text-center font-medium shadow-md flex items-center justify-center gap-1.5">
                        <Check className="w-3.5 h-3.5 text-emerald-400" />
                        <span>{copiedCodeNotice}</span>
                      </div>
                    ) : activeTemplate?.categoryWarning ? (
                      <div className="p-2 rounded-xl bg-amber-50 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-800/60 text-amber-900 dark:text-amber-100 text-[11px] font-medium">
                        {activeTemplate.categoryWarning}
                      </div>
                    ) : undefined
                  }
                  bottomOverlaySlot={
                    activeTemplate && Object.keys(variableValues).length > 0 ? (
                      <div
                        className={`shrink-0 transition-colors ${
                          isDarkMode
                            ? styles.parameterDrawerSurfaceDark
                            : styles.parameterDrawerSurfaceLight
                        }`}
                      >
                        <div className="px-3.5 py-2 flex items-center justify-between gap-2 border-b border-black/5 dark:border-white/5">
                          <button
                            type="button"
                            onClick={() => setIsDrawerOpen((prev) => !prev)}
                            className="flex items-center gap-1.5 text-xs font-semibold text-slate-800 dark:text-zinc-200 hover:text-teal-700 dark:hover:text-teal-300 transition cursor-pointer shrink-0"
                          >
                            <SlidersHorizontal className="w-3.5 h-3.5 text-teal-700 dark:text-teal-400" />
                            <span className="tabular-nums">
                              Test Params ({Object.keys(variableValues).length})
                            </span>
                            {isDrawerOpen ? (
                              <ChevronDown className="w-3.5 h-3.5" />
                            ) : (
                              <ChevronUp className="w-3.5 h-3.5" />
                            )}
                          </button>

                          <div className="flex items-center gap-1 overflow-x-auto scrollbar-none">
                            {Object.entries(testPresets).map(([k, p]) => (
                              <button
                                key={k}
                                type="button"
                                onClick={() => applyTestPreset(k)}
                                className="px-2 py-0.5 rounded-full text-[10px] font-medium bg-slate-200/75 dark:bg-white/10 text-slate-700 dark:text-zinc-300 hover:bg-slate-300/80 dark:hover:bg-white/15 transition cursor-pointer whitespace-nowrap"
                              >
                                {p.label}
                              </button>
                            ))}
                          </div>
                        </div>

                        <AnimatePresence initial={false}>
                          {isDrawerOpen && (
                            <motion.div
                              initial={{ height: 0, opacity: 0 }}
                              animate={{ height: 'auto', opacity: 1 }}
                              exit={{ height: 0, opacity: 0 }}
                              transition={ACCORDION_TRANSITION}
                              className="overflow-hidden"
                            >
                              <div className="p-3 max-h-[148px] overflow-y-auto space-y-1.5">
                                {Object.keys(variableValues).map((varKey) => (
                                  <div key={varKey} className="flex items-center gap-2">
                                    <button
                                      type="button"
                                      onClick={() => copyMergeToken(varKey)}
                                      data-tahoe-tooltip="Copy placeholder token"
                                      aria-label={`Copy ${varKey}`}
                                      className="tabular-nums text-[11px] font-semibold bg-teal-500/10 text-teal-800 dark:text-teal-300 px-2 h-7 rounded-lg min-w-[38px] inline-flex items-center justify-center border border-teal-500/20 hover:bg-teal-500/20 transition cursor-pointer shrink-0"
                                    >
                                      {copiedToken === varKey ? (
                                        <Check className="w-3 h-3" />
                                      ) : (
                                        varKey
                                      )}
                                    </button>
                                    <input
                                      type="text"
                                      value={variableValues[varKey]}
                                      onChange={(e) =>
                                        setVariableValues({
                                          ...variableValues,
                                          [varKey]: e.target.value,
                                        })
                                      }
                                      className="flex-1 px-2.5 py-1 text-xs bg-white dark:bg-white/[0.06] border border-slate-200/90 dark:border-white/12 rounded-lg text-slate-900 dark:text-white outline-none focus:border-slate-400 dark:focus:border-white/30 transition font-medium"
                                    />
                                  </div>
                                ))}
                              </div>
                            </motion.div>
                          )}
                        </AnimatePresence>
                      </div>
                    ) : undefined
                  }
                />
              ) : (
                /* Dedicated Parameters Test Bench */
                <div
                  className={`flex-1 p-4 overflow-y-auto flex flex-col justify-between min-h-0 space-y-4 ${styles.chatCanvas}`}
                >
                  <div className="space-y-3.5">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="font-semibold text-xs text-slate-900 dark:text-white">
                        Dynamic Parameters Test Bench
                      </h3>
                      <span className="text-[11px] text-slate-500 dark:text-zinc-400 tabular-nums">
                        {Object.keys(variableValues).length} placeholder
                        {Object.keys(variableValues).length !== 1 ? 's' : ''}
                      </span>
                    </div>

                    {/* Domain Presets */}
                    <div>
                      <span className="text-[11px] font-medium text-slate-500 dark:text-zinc-400 block mb-1.5">
                        One-Click Domain Presets
                      </span>
                      <div className="grid grid-cols-2 gap-1.5">
                        {Object.entries(testPresets).map(([k, p]) => (
                          <button
                            key={k}
                            type="button"
                            onClick={() => applyTestPreset(k)}
                            className="px-2.5 py-1.5 rounded-xl text-xs font-semibold bg-white/80 dark:bg-white/[0.06] border border-slate-200/80 dark:border-white/10 text-slate-700 dark:text-zinc-200 hover:bg-white dark:hover:bg-white/10 transition text-left cursor-pointer"
                          >
                            {p.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Parameter Inputs */}
                    {Object.keys(variableValues).length === 0 ? (
                      <div className="p-3 rounded-xl bg-white/70 dark:bg-white/[0.04] border border-slate-200/75 dark:border-white/10 text-xs text-slate-500 dark:text-zinc-400">
                        This template does not contain dynamic body variables.
                      </div>
                    ) : (
                      <div className="space-y-2.5 pt-0.5">
                        <span className="text-[11px] font-medium text-slate-500 dark:text-zinc-400 block">
                          Parameter Values
                        </span>
                        {Object.keys(variableValues).map((varKey) => (
                          <div key={varKey} className="space-y-1">
                            <div className="flex items-center justify-between text-xs">
                              <span className="font-medium text-slate-700 dark:text-zinc-300 tabular-nums">
                                Placeholder {varKey}
                              </span>
                              <button
                                type="button"
                                onClick={() => copyMergeToken(varKey)}
                                className="text-[11px] text-teal-700 dark:text-teal-300 hover:underline cursor-pointer inline-flex items-center gap-1 tabular-nums"
                              >
                                {copiedToken === varKey ? (
                                  <Check className="w-3 h-3" />
                                ) : (
                                  <Copy className="w-3 h-3" />
                                )}
                                <span>{copiedToken === varKey ? 'Copied' : 'Copy Token'}</span>
                              </button>
                            </div>
                            <input
                              type="text"
                              value={variableValues[varKey]}
                              onChange={(e) =>
                                setVariableValues({ ...variableValues, [varKey]: e.target.value })
                              }
                              className="w-full px-3 py-1.5 text-xs bg-white dark:bg-white/[0.06] border border-slate-200/90 dark:border-white/12 rounded-xl text-slate-900 dark:text-white outline-none focus:border-slate-400 dark:focus:border-white/30 transition font-medium"
                            />
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Resolved Output Preview */}
                  <div className="p-3 rounded-xl bg-white/80 dark:bg-white/[0.05] border border-slate-200/80 dark:border-white/10 text-xs">
                    <span className="font-semibold text-slate-700 dark:text-zinc-200 block mb-1">
                      Resolved Output Preview
                    </span>
                    <p className="text-slate-600 dark:text-zinc-300 text-[11.5px] leading-relaxed whitespace-pre-wrap break-words">
                      {renderBubbleBody()}
                    </p>
                  </div>
                </div>
              )}

              {/* Inspector Action Footer (Clean spacing, zero hardcoded mic padding hack) */}
              <div className="px-4 py-3 bg-white/80 dark:bg-[#14161c] border-t border-slate-200/80 dark:border-white/10 flex items-center justify-between gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    if (activeTemplate) onSelectForBroadcast(activeTemplate.name);
                  }}
                  disabled={!activeTemplate || activeTemplate.status !== 'APPROVED'}
                  className="h-8 px-3 rounded-xl text-xs font-semibold text-slate-700 dark:text-zinc-300 hover:text-slate-950 dark:hover:text-white hover:bg-slate-900/[0.05] dark:hover:bg-white/10 transition disabled:opacity-40 cursor-pointer"
                >
                  Use in Broadcast
                </button>

                <button
                  type="button"
                  onClick={() => setIsDispatchModalOpen(true)}
                  disabled={!activeTemplate || activeTemplate.status !== 'APPROVED'}
                  className="h-8 px-3.5 rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 shadow-2xs transition cursor-pointer disabled:opacity-40"
                >
                  <Send className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    {activeCustomerFirstName
                      ? `Dispatch to ${activeCustomerFirstName}`
                      : 'Dispatch Test'}
                  </span>
                </button>
              </div>
            </div>
          </SalonSplitInspector>

          {/* RIGHT: Tahoe Glass Dispatch Inspector (when triggered from TemplatesView) */}
          <DispatchTemplateModal
            presentation="inspector"
            workspaceId="templates-workspace"
            isOpen={isDispatchModalOpen}
            tenant={tenant}
            templates={approvedTemplates}
            defaultTemplate={activeTemplate}
            activeCustomer={activeCustomer}
            onClose={() => setIsDispatchModalOpen(false)}
            onSuccess={() => {
              onRefreshWallet();
              window.dispatchEvent(new CustomEvent('tharo:metadata_updated'));
            }}
          />
        </div>

        {/* Create / Clone / Edit Template Tahoe Floating Glass Sheet */}
        {isCreateModalOpen && tenant?.slug && (
          <CreateTemplateModal
            tenantSlug={tenant.slug}
            templateToClone={templateToClone}
            templateToEdit={templateToEdit}
            onClose={() => {
              setIsCreateModalOpen(false);
              setTemplateToClone(null);
              setTemplateToEdit(null);
            }}
            onSuccess={async (result) => {
              setIsCreateModalOpen(false);
              setTemplateToClone(null);
              setTemplateToEdit(null);
              await fetchTemplates();
              if (result?.categoryWarning) {
                showNotice(result.categoryWarning, 'warning');
              } else if (result?.edited) {
                showNotice(
                  result.liveMetaUpdated
                    ? 'Template updated and synced with Meta.'
                    : 'Template updated.',
                  'success'
                );
              } else {
                showNotice('Template saved and submitted to Meta.', 'success');
              }
              if (!result?.edited) {
                emitWorkspaceAction('template_created');
              }
              window.dispatchEvent(new CustomEvent('tharo:metadata_updated'));
            }}
          />
        )}

        {/* Template Library Tahoe Floating Glass Sheet */}
        <AnimatePresence>
          {isLibraryModalOpen && (
            <div
              className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-black/[0.08] dark:bg-black/[0.24] select-none"
              onClick={(e) => {
                if (e.target === e.currentTarget) setIsLibraryModalOpen(false);
              }}
            >
              <motion.div
                role="dialog"
                aria-modal="true"
                aria-labelledby="template-library-modal-title"
                initial={{ opacity: 0, scale: 0.985, y: 6 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.985, y: 6 }}
                transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
                className="relative w-full max-w-[920px] max-h-[calc(100dvh-2rem)] flex flex-col rounded-[24px] salon-liquid-glass overflow-hidden"
              >
                {/* Sheet Header */}
                <div className="px-6 py-4 border-b border-slate-200/75 dark:border-white/10 flex flex-wrap items-center justify-between gap-3 shrink-0">
                  <div className="min-w-0">
                    <h3
                      id="template-library-modal-title"
                      className="font-semibold text-base text-slate-900 dark:text-white leading-tight"
                    >
                      {libraryTitle}
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
                      Pre-built Meta-compliant workflows with dual plain-text numbered menus
                    </p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      disabled={installingLibraryKey !== null || !tenant?.slug}
                      onClick={() => handleInstallLibraryItem({ pack: 'salon_core' })}
                      className="h-8 px-3.5 rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 shadow-2xs transition cursor-pointer disabled:opacity-50"
                    >
                      {installingLibraryKey === 'salon_core' && (
                        <RotateCw className="w-3.5 h-3.5 animate-spin shrink-0" />
                      )}
                      <span>
                        {installingLibraryKey === 'salon_core'
                          ? 'Submitting'
                          : isSalonVertical
                          ? 'Install & Submit Salon Core'
                          : 'Install & Submit Core Pack'}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setIsLibraryModalOpen(false)}
                      aria-label="Close Template Library"
                      data-tahoe-tooltip="Close"
                      className="h-8 w-8 rounded-xl inline-flex items-center justify-center text-slate-500 hover:text-slate-900 dark:text-zinc-400 dark:hover:text-white hover:bg-slate-900/[0.06] dark:hover:bg-white/10 transition cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Pack Filter Tabs */}
                <div className="px-6 py-2.5 border-b border-slate-200/70 dark:border-white/10 flex items-center justify-between gap-2 overflow-x-auto shrink-0">
                  <SalonSegmentedControl<string>
                    layoutId="template-library-pack-tabs"
                    ariaLabel="Filter library packs"
                    compact={false}
                    equalWidth={false}
                    className="w-fit"
                    buttonClassName="px-2.5 text-[11.5px]"
                    value={libraryPackFilter}
                    onChange={setLibraryPackFilter}
                    options={libraryPackTabs}
                  />
                  <span className="text-[11px] font-medium text-slate-500 dark:text-zinc-400 tabular-nums shrink-0">
                    {
                      libraryItems.filter(
                        (item) =>
                          libraryPackFilter === 'ALL' || item.pack === libraryPackFilter
                      ).length
                    }{' '}
                    curated
                  </span>
                </div>

                {/* Library Catalog Body */}
                <div className="flex-1 p-5 overflow-y-auto overscroll-contain space-y-3 text-xs min-h-0">
                  {isLoadingLibrary ? (
                    <div className="py-12 flex items-center justify-center gap-2 text-slate-500 dark:text-zinc-400">
                      <RotateCw className="w-4 h-4 animate-spin text-teal-700 dark:text-teal-400" />
                      <span>Loading curated and Meta library templates</span>
                    </div>
                  ) : (
                    <>
                      {libraryItems
                        .filter(
                          (item) =>
                            libraryPackFilter === 'ALL' || item.pack === libraryPackFilter
                        )
                        .map((item) => (
                          <div
                            key={item.name}
                            className="p-4 rounded-2xl salon-tahoe-grid-card space-y-2"
                          >
                            <div className="flex items-start justify-between gap-3">
                              <div className="min-w-0">
                                <div className="font-semibold text-sm text-slate-900 dark:text-white break-words leading-snug">
                                  {item.displayName}
                                </div>
                                <div className="text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5 break-all">
                                  {item.name} · {item.category}
                                  {item.libraryTemplateName
                                    ? ` · Meta Library: ${item.libraryTemplateName}`
                                    : ''}
                                </div>
                              </div>
                              <button
                                type="button"
                                disabled={installingLibraryKey !== null}
                                onClick={() =>
                                  handleInstallLibraryItem({ templateName: item.name })
                                }
                                className={`h-8 px-3 rounded-xl text-xs font-semibold shrink-0 inline-flex items-center gap-1.5 transition cursor-pointer disabled:opacity-50 ${
                                  item.installed
                                    ? 'bg-slate-200/80 dark:bg-white/10 text-slate-700 dark:text-zinc-200 hover:bg-slate-300/80 dark:hover:bg-white/15'
                                    : 'bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-700 text-white'
                                }`}
                              >
                                {installingLibraryKey === item.name && (
                                  <RotateCw className="w-3 h-3 animate-spin shrink-0" />
                                )}
                                <span>
                                  {installingLibraryKey === item.name
                                    ? 'Submitting'
                                    : item.installed
                                    ? `Synced (${item.installedStatus || 'READY'})`
                                    : 'Add & Submit'}
                                </span>
                              </button>
                            </div>

                            <p className="text-[11.5px] text-slate-600 dark:text-zinc-300 leading-relaxed">
                              {item.description}
                            </p>

                            <div className="p-2.5 rounded-xl salon-tahoe-inset-well text-[11px] text-slate-700 dark:text-zinc-300 whitespace-pre-wrap leading-relaxed">
                              {item.plainTextMenuPreview || item.plainTextBody}
                            </div>

                            {item.categoryWarning && (
                              <div className="text-[11px] text-amber-800 dark:text-amber-300 flex items-center gap-1.5">
                                <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                                <span>{item.categoryWarning}</span>
                              </div>
                            )}
                          </div>
                        ))}

                      {metaGraphLibraryItems.length > 0 && (
                        <div className="pt-3 space-y-2">
                          <div className="font-semibold text-slate-900 dark:text-white tabular-nums">
                            Live Meta Graph API Template Library ({metaGraphLibraryItems.length})
                          </div>
                          {metaGraphLibraryItems.map((m, idx) => (
                            <div
                              key={m.name || idx}
                              className="p-3 rounded-xl salon-tahoe-inset-well text-[11px] space-y-1"
                            >
                              <div className="font-semibold text-slate-900 dark:text-white tabular-nums">
                                {m.name} · {m.category} ({m.language})
                              </div>
                              <div className="text-slate-600 dark:text-zinc-300 whitespace-pre-wrap">
                                {m.body}
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </>
                  )}
                </div>
              </motion.div>
            </div>
          )}
        </AnimatePresence>

        {/* WABA Template Migration Modal */}
        {isMigrateModalOpen && (
          <div className="fixed inset-0 z-[265] flex items-center justify-center p-4 bg-black/45">
            <div className="w-full max-w-md rounded-2xl border border-slate-200/80 dark:border-white/12 bg-white dark:bg-[#181a20] p-4 shadow-2xl space-y-3 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-sm font-semibold text-slate-900 dark:text-white">
                  Migrate Templates Between WABAs
                </span>
                <button
                  type="button"
                  onClick={() => setIsMigrateModalOpen(false)}
                  className="p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="space-y-2">
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-zinc-300 mb-1">
                    Source WABA ID (Optional)
                  </label>
                  <input
                    type="text"
                    value={migrateSourceWaba}
                    onChange={(e) => setMigrateSourceWaba(e.target.value)}
                    placeholder="Source WABA ID"
                    className="w-full px-3 py-1.5 rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50/70 dark:bg-white/[0.04]"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-zinc-300 mb-1">
                    Target WABA ID
                  </label>
                  <input
                    type="text"
                    value={migrateTargetWaba}
                    onChange={(e) => setMigrateTargetWaba(e.target.value)}
                    placeholder="Enter target WABA ID"
                    className="w-full px-3 py-1.5 rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50/70 dark:bg-white/[0.04]"
                  />
                </div>
                {migrateChannels.length > 0 && (
                  <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                    Detected WABAs: {Array.from(new Set(migrateChannels.map((c) => c.wabaId))).join(', ')}
                  </p>
                )}
              </div>
              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setIsMigrateModalOpen(false)}
                  className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-white/15 font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={isMigratingWaba || !migrateTargetWaba.trim()}
                  onClick={() => void handleRunWabaMigration()}
                  className="px-3.5 py-1.5 rounded-xl bg-[#008069] text-white font-semibold cursor-pointer disabled:opacity-50"
                >
                  {isMigratingWaba ? 'Migrating...' : 'Migrate Templates'}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </MotionConfig>
  );
};
