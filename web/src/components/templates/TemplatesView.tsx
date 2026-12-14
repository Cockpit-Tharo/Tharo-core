'use client';

import React, {
  useState,
  useEffect,
  useRef,
  useMemo,
  useCallback,
  useSyncExternalStore,
} from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, MotionConfig, motion } from 'framer-motion';
import { useMobileSheetLock } from '@/hooks/useMobileSheetLock';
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
  ChevronDown,
  ChevronUp,
  Copy,
  AlertTriangle,
  X,
  List,
  LayoutGrid,
  PanelLeftClose,
  BookOpen,
  Pencil,
  ArrowRightLeft,
  IndianRupee,
  MapPin,
  Tag,
  Layers,
  Clock,
  CheckCircle2,
} from 'lucide-react';
import { MetaTemplate, Tenant, Customer, TabType } from '@/types';
import { apiClient } from '@/lib/api';
import { useBranch } from '@/context/BranchContext';
import {
  SALON_MOBILE_CARD_GRID_CLASS,
  SALON_STANDARD_GRID_BREAKPOINTS,
  SALON_STANDARD_GRID_COLS_CLASS,
  SalonAdaptiveFilterDrawer,
  SalonFilterDisclosureSection,
  SalonFilterSortSection,
  SalonFiltersToggleButton,
  SalonListPagination,
  SalonSortableHeader,
  SalonToolbarBar,
  SalonToolbarOverflowMenu,
  SalonToolbarPrimaryButton,
  SalonToolbarSearch,
  paginateSalonItems,
  toggleSalonSortState,
  useSalonDynamicPageSize,
  useSalonFilterController,
  type SalonSortState,
} from '@/components/salon/shared/SalonToolbarPrimitives';
import {
  SalonAtlasFilterSection,
  SalonSemanticAtlas,
  SalonZoomCanvas,
  appendAtlasViewOption,
  useSalonAnchorPage,
  useSalonAtlasReturnPulse,
  useSalonGridZoomGesture,
  useSalonScrollSelectedIntoView,
  type SalonAtlasItem,
} from '@/components/salon/shared/SalonSemanticAtlas';
import {
  SalonDateFilterSection,
  createDefaultSalonDateFilterState,
  matchesSalonDateWindow,
  resolveActiveSalonDateWindow,
  type SalonDateFilterState,
} from '@/components/salon/shared/SalonDateFilterSection';
import {
  SALON_TABLE_ACTION_GROUP_CLASS,
  SalonInspectorKvRow,
  SalonInspectorOverviewCard,
  SalonViewActionButton,
  getSalonTableIconBtnClass,
} from '@/components/salon/shared/SalonInspectorPrimitives';
import {
  SALON_BENTO_STATUS_SURFACES,
  SALON_STATUS_BADGE_BASE,
} from '@/components/salon/shared/SalonStatusTheme';
import { SalonKpiCard, SalonKpiStrip } from '@/components/salon/shared/SalonKpiStrip';
import { SalonPagedForm, type SalonPagedFormBlock } from '@/components/salon/shared/SalonPagedForm';
import { SalonSegmentedControl } from '@/components/salon/shared/SalonSegmentedControl';
import { SalonSelect } from '@/components/salon/shared/SalonSelect';
import { SalonSplitInspector } from '@/components/salon/shared/SalonSplitInspector';
import {
  SalonConfirmDialog,
  SalonNoticeToast,
} from '@/components/salon/shared/SalonConfirmPopover';
import {
  MicroCapsuleBars,
  MicroGradientRing,
  MicroProportionalTrack,
  MicroStepDots,
} from '@/components/widgets/SalonBentoCharts';
import { WhatsAppThreadPreview } from '../chats/WhatsAppThreadPreview';
import { getVerticalWhatsAppProfile } from '../chats/verticalWhatsAppPresets';
import { CreateTemplateModal } from './CreateTemplateModal';
import {
  DispatchTemplateModal,
  extractTemplateVariables,
  getTemplateEstimatedFee,
  getTemplateEstimatedFeeNumber,
} from './DispatchTemplateModal';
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

type ExtendedMetaTemplate = MetaTemplate & {
  wabaId?: string;
  metaTemplateId?: string;
  metaSubmittedAt?: string;
  createdAt?: string;
  updatedAt?: string;
  vertical?: string;
};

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
  header?: string;
  footer?: string;
  topic?: string;
  buttons?: Array<{ type?: string; text?: string; url?: string; phone_number?: string }>;
}

interface ChannelOption {
  channelId?: string;
  wabaId?: string;
  label?: string;
  displayPhoneNumber?: string;
}

type CategoryTab = 'ALL' | 'UTILITY' | 'MARKETING' | 'AUTHENTICATION';
type StatusFilter = 'ALL' | 'APPROVED' | 'PENDING' | 'REJECTED' | 'PAUSED' | 'DISABLED';
type HeaderTypeFilter = 'ALL' | 'TEXT' | 'IMAGE' | 'VIDEO' | 'DOCUMENT' | 'LOCATION' | 'NONE';
type QualityScoreFilter = 'ALL' | 'GREEN' | 'YELLOW' | 'RED' | 'UNKNOWN';
type TemplateViewMode = 'grid' | 'table' | 'atlas';
type TemplateSortField = 'default' | 'name' | 'language' | 'status' | 'fee' | 'syncedAt';
type InspectorTab = 'preview' | 'open_window' | 'details' | 'parameters';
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
  { value: 'PAUSED', label: 'Paused', dotClass: 'bg-violet-500' },
  { value: 'DISABLED', label: 'Disabled', dotClass: 'bg-slate-500 dark:bg-zinc-400' },
];

const HEADER_TYPE_OPTIONS: Array<{ value: HeaderTypeFilter; label: string }> = [
  { value: 'ALL', label: 'All Headers' },
  { value: 'TEXT', label: 'Text' },
  { value: 'IMAGE', label: 'Image' },
  { value: 'VIDEO', label: 'Video' },
  { value: 'DOCUMENT', label: 'Document' },
  { value: 'LOCATION', label: 'Location' },
  { value: 'NONE', label: 'None' },
];

const QUALITY_SCORE_OPTIONS: Array<{
  value: QualityScoreFilter;
  label: string;
  dotClass: string;
}> = [
  { value: 'ALL', label: 'All Quality Scores', dotClass: 'bg-slate-400 dark:bg-zinc-500' },
  { value: 'GREEN', label: 'Green (High)', dotClass: 'bg-emerald-500' },
  { value: 'YELLOW', label: 'Yellow (Medium)', dotClass: 'bg-amber-500' },
  { value: 'RED', label: 'Red (Low)', dotClass: 'bg-rose-500' },
  { value: 'UNKNOWN', label: 'Unknown / New', dotClass: 'bg-slate-400 dark:bg-zinc-500' },
];

const STANDARD_LANGUAGE_LABELS: Record<string, string> = {
  en: 'English (en)',
  en_US: 'English US (en_US)',
  en_GB: 'English UK (en_GB)',
  hi: 'Hindi (hi)',
  gu: 'Gujarati (gu)',
  mr: 'Marathi (mr)',
  ta: 'Tamil (ta)',
  te: 'Telugu (te)',
  kn: 'Kannada (kn)',
  ml: 'Malayalam (ml)',
  bn: 'Bengali (bn)',
  pa: 'Punjabi (pa)',
  es: 'Spanish (es)',
  fr: 'French (fr)',
  de: 'German (de)',
  ar: 'Arabic (ar)',
};

const TEMPLATE_SORT_OPTIONS: ReadonlyArray<{ value: TemplateSortField; label: string }> = [
  { value: 'default', label: 'Default Order' },
  { value: 'name', label: 'Template Name' },
  { value: 'language', label: 'Language' },
  { value: 'status', label: 'Status' },
  { value: 'fee', label: 'Est. Fee' },
  { value: 'syncedAt', label: 'Last Synced' },
];

const DEFAULT_SORT_STATE: SalonSortState<TemplateSortField> = {
  field: 'default',
  direction: 'asc',
};

const ACCORDION_TRANSITION = {
  duration: 0.18,
  ease: [0.22, 1, 0.36, 1] as const,
};

const KPI_STORAGE_KEY = 'tharo_templates_kpi_visible_v2';
const KPI_STORAGE_EVENT = 'tharo-templates-kpi-storage';

const subscribeKpiStorage = (callback: () => void) => {
  if (typeof window === 'undefined') return () => {};
  window.addEventListener('storage', callback);
  window.addEventListener(KPI_STORAGE_EVENT, callback);
  return () => {
    window.removeEventListener('storage', callback);
    window.removeEventListener(KPI_STORAGE_EVENT, callback);
  };
};

const subscribeAuthRole = (callback: () => void) => {
  if (typeof window === 'undefined') return () => {};
  window.addEventListener('storage', callback);
  window.addEventListener('tharo:auth_changed', callback);
  return () => {
    window.removeEventListener('storage', callback);
    window.removeEventListener('tharo:auth_changed', callback);
  };
};

const DEFAULT_FALLBACK_TEMPLATES: ExtendedMetaTemplate[] = [
  {
    _id: 'mock_tpl_001',
    name: 'appointment_reminder',
    displayName: 'Appointment Confirmation & Reminder',
    language: 'en',
    category: 'UTILITY',
    status: 'APPROVED',
    bodyVariableCount: 4,
    headerType: 'TEXT',
    hasButtons: true,
    qualityScore: 'HIGH',
    metaSubmissionStatus: 'approved',
    wabaId: 'waba_demo_001',
    metaTemplateId: 'meta_demo_001',
    syncedAt: '2026-12-01T10:00:00.000Z',
    createdAt: '2026-11-15T10:00:00.000Z',
    updatedAt: '2026-12-01T10:00:00.000Z',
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
    headerType: 'IMAGE',
    hasButtons: true,
    qualityScore: 'HIGH',
    metaSubmissionStatus: 'approved',
    wabaId: 'waba_demo_001',
    metaTemplateId: 'meta_demo_002',
    syncedAt: '2026-12-02T11:30:00.000Z',
    createdAt: '2026-11-18T11:30:00.000Z',
    updatedAt: '2026-12-02T11:30:00.000Z',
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
    headerType: 'DOCUMENT',
    hasButtons: true,
    qualityScore: 'HIGH',
    metaSubmissionStatus: 'approved',
    wabaId: 'waba_demo_001',
    metaTemplateId: 'meta_demo_003',
    syncedAt: '2026-12-03T09:15:00.000Z',
    createdAt: '2026-11-20T09:15:00.000Z',
    updatedAt: '2026-12-03T09:15:00.000Z',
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
    headerType: 'NONE',
    hasButtons: true,
    qualityScore: 'HIGH',
    metaSubmissionStatus: 'approved',
    wabaId: 'waba_demo_001',
    metaTemplateId: 'meta_demo_004',
    syncedAt: '2026-12-04T08:00:00.000Z',
    createdAt: '2026-11-22T08:00:00.000Z',
    updatedAt: '2026-12-04T08:00:00.000Z',
    components: [
      {
        type: 'BODY',
        text: 'Your Tharo Portal verification code is {{1}}. This passcode is valid for {{2}}. Never share this code with anyone.',
        add_security_recommendation: true,
      },
      { type: 'FOOTER', text: 'Security Verification Service', code_expiration_minutes: 10 },
      {
        type: 'BUTTONS',
        buttons: [{ type: 'COPY_CODE', text: 'Copy Verification Code', example: ['849201'] }],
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
    headerType: 'TEXT',
    hasButtons: false,
    qualityScore: 'LOW',
    metaSubmissionStatus: 'rejected',
    wabaId: 'waba_demo_001',
    metaTemplateId: 'meta_demo_005',
    syncedAt: '2026-12-05T14:20:00.000Z',
    createdAt: '2026-11-25T14:20:00.000Z',
    updatedAt: '2026-12-05T14:20:00.000Z',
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

function getStatusBentoMeta(status?: MetaTemplate['status']): {
  label: string;
  badgeClass: string;
  atlasTone: 'teal' | 'amber' | 'rose' | 'neutral';
} {
  switch (status) {
    case 'APPROVED':
      return {
        label: 'Approved',
        badgeClass: `${SALON_STATUS_BADGE_BASE} ${SALON_BENTO_STATUS_SURFACES.sage}`,
        atlasTone: 'teal',
      };
    case 'REJECTED':
      return {
        label: 'Rejected',
        badgeClass: `${SALON_STATUS_BADGE_BASE} ${SALON_BENTO_STATUS_SURFACES.cancelled}`,
        atlasTone: 'rose',
      };
    case 'PAUSED':
      return {
        label: 'Paused',
        badgeClass: `${SALON_STATUS_BADGE_BASE} ${SALON_BENTO_STATUS_SURFACES.lavender}`,
        atlasTone: 'amber',
      };
    case 'DISABLED':
      return {
        label: 'Disabled',
        badgeClass: `${SALON_STATUS_BADGE_BASE} ${SALON_BENTO_STATUS_SURFACES.slate}`,
        atlasTone: 'rose',
      };
    case 'PENDING':
    default:
      return {
        label: 'Pending',
        badgeClass: `${SALON_STATUS_BADGE_BASE} ${SALON_BENTO_STATUS_SURFACES.pastelYellow}`,
        atlasTone: 'amber',
      };
  }
}

function normalizeQualityScore(
  quality?: MetaTemplate['qualityScore'] | string
): 'GREEN' | 'YELLOW' | 'RED' | 'UNKNOWN' {
  const upper = String(quality || 'UNKNOWN').toUpperCase();
  if (upper === 'GREEN' || upper === 'HIGH') return 'GREEN';
  if (upper === 'YELLOW' || upper === 'MEDIUM') return 'YELLOW';
  if (upper === 'RED' || upper === 'LOW') return 'RED';
  return 'UNKNOWN';
}

function getQualityBentoMeta(quality?: MetaTemplate['qualityScore']): {
  label: string;
  badgeClass: string;
} {
  const norm = normalizeQualityScore(quality);
  const displayLabel = String(quality || 'UNKNOWN').toUpperCase();
  if (norm === 'GREEN') {
    return {
      label: displayLabel,
      badgeClass: `${SALON_STATUS_BADGE_BASE} ${SALON_BENTO_STATUS_SURFACES.mint}`,
    };
  }
  if (norm === 'YELLOW') {
    return {
      label: displayLabel,
      badgeClass: `${SALON_STATUS_BADGE_BASE} ${SALON_BENTO_STATUS_SURFACES.pastelYellow}`,
    };
  }
  if (norm === 'RED') {
    return {
      label: displayLabel,
      badgeClass: `${SALON_STATUS_BADGE_BASE} ${SALON_BENTO_STATUS_SURFACES.cancelled}`,
    };
  }
  return {
    label: displayLabel,
    badgeClass: `${SALON_STATUS_BADGE_BASE} ${SALON_BENTO_STATUS_SURFACES.slate}`,
  };
}

function getSubmissionBentoMeta(status?: MetaTemplate['metaSubmissionStatus']): {
  label: string;
  badgeClass: string;
} {
  switch (status) {
    case 'approved':
      return {
        label: 'Approved on Meta',
        badgeClass: `${SALON_STATUS_BADGE_BASE} ${SALON_BENTO_STATUS_SURFACES.sage}`,
      };
    case 'submitted':
      return {
        label: 'Submitted',
        badgeClass: `${SALON_STATUS_BADGE_BASE} ${SALON_BENTO_STATUS_SURFACES.cerulean}`,
      };
    case 'scheduled':
      return {
        label: 'Scheduled',
        badgeClass: `${SALON_STATUS_BADGE_BASE} ${SALON_BENTO_STATUS_SURFACES.pastelYellow}`,
      };
    case 'reclassified':
      return {
        label: 'Reclassified',
        badgeClass: `${SALON_STATUS_BADGE_BASE} ${SALON_BENTO_STATUS_SURFACES.lavender}`,
      };
    case 'rejected':
      return {
        label: 'Rejected',
        badgeClass: `${SALON_STATUS_BADGE_BASE} ${SALON_BENTO_STATUS_SURFACES.cancelled}`,
      };
    case 'not_submitted':
    default:
      return {
        label: 'Not Submitted',
        badgeClass: `${SALON_STATUS_BADGE_BASE} ${SALON_BENTO_STATUS_SURFACES.slate}`,
      };
  }
}

function getCategoryVisualMeta(category?: MetaTemplate['category']) {
  if (category === 'MARKETING') {
    return {
      badgeClass: `${SALON_STATUS_BADGE_BASE} ${SALON_BENTO_STATUS_SURFACES.lavender}`,
      label: 'Marketing',
    };
  }
  if (category === 'AUTHENTICATION') {
    return {
      badgeClass: `${SALON_STATUS_BADGE_BASE} ${SALON_BENTO_STATUS_SURFACES.obsidian}`,
      label: 'Auth',
    };
  }
  return {
    badgeClass: `${SALON_STATUS_BADGE_BASE} ${SALON_BENTO_STATUS_SURFACES.cerulean}`,
    label: 'Utility',
  };
}

function getEffectiveHeaderType(tpl: MetaTemplate): Exclude<HeaderTypeFilter, 'ALL'> {
  const headerComp = (tpl.components || []).find((c) => c.type === 'HEADER') as
    | { format?: string; text?: string }
    | undefined;
  const raw = String(
    headerComp?.format || tpl.headerType || (headerComp?.text ? 'TEXT' : 'NONE')
  ).toUpperCase();
  if (raw === 'TEXT' || raw === 'IMAGE' || raw === 'VIDEO' || raw === 'DOCUMENT' || raw === 'LOCATION') {
    return raw;
  }
  return 'NONE';
}

function getHeaderMediaRef(tpl?: MetaTemplate | null): string {
  if (!tpl) return '';
  const headerComp = (tpl.components || []).find((c) => c.type === 'HEADER') as
    | { example?: { header_handle?: string[] } }
    | undefined;
  return headerComp?.example?.header_handle?.[0] || '';
}

function isPreviewableHttpUrl(raw?: string | null): boolean {
  const val = (raw || '').trim();
  return /^(https?:\/\/|data:|blob:)/i.test(val);
}

function formatDateTimeDisplay(raw?: string | null): string {
  if (!raw) return '—';
  const dt = new Date(raw);
  if (Number.isNaN(dt.getTime())) return '—';
  return dt.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function formatLanguageLabel(code: string): string {
  if (code === 'ALL') return 'All Languages';
  return STANDARD_LANGUAGE_LABELS[code] || code;
}

function formatTemplateCardLanguage(code?: string): string {
  const clean = String(code || '').trim();
  if (!clean) return '—';
  const mapped = STANDARD_LANGUAGE_LABELS[clean];
  if (!mapped) return clean;
  const match = mapped.match(/^(.+?)\s*\(([^)]+)\)$/);
  return match ? `${match[2]} (${match[1]})` : mapped;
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

  const showKpiWidgets = useSyncExternalStore(
    subscribeKpiStorage,
    () => {
      try {
        const saved = window.localStorage.getItem(KPI_STORAGE_KEY);
        return saved === null ? true : saved === 'true';
      } catch {
        return true;
      }
    },
    () => true
  );

  const toggleKpiWidgets = useCallback(() => {
    const next = !showKpiWidgets;
    try {
      window.localStorage.setItem(KPI_STORAGE_KEY, String(next));
      window.dispatchEvent(new Event(KPI_STORAGE_EVENT));
    } catch {
      // Ignore storage errors
    }
  }, [showKpiWidgets]);

  const [templates, setTemplates] = useState<ExtendedMetaTemplate[]>([]);
  const [knownLanguages, setKnownLanguages] = useState<string[]>([]);
  const [isOfflineFallback, setIsOfflineFallback] = useState<boolean>(false);
  const [activeTemplate, setActiveTemplate] = useState<ExtendedMetaTemplate | null>(null);

  const [selectedCategory, setSelectedCategory] = useState<CategoryTab>('ALL');
  const [selectedStatus, setSelectedStatus] = useState<StatusFilter>('ALL');
  const [selectedLanguage, setSelectedLanguage] = useState<string>('ALL');
  const [selectedHeaderType, setSelectedHeaderType] = useState<HeaderTypeFilter>('ALL');
  const [selectedQualityScore, setSelectedQualityScore] = useState<QualityScoreFilter>('ALL');
  const [dateFilter, setDateFilter] = useState<SalonDateFilterState>(() =>
    createDefaultSalonDateFilterState()
  );
  const [sortState, setSortState] = useState<SalonSortState<TemplateSortField>>(DEFAULT_SORT_STATE);

  const [searchInput, setSearchInput] = useState<string>('');
  const [debouncedSearch, setDebouncedSearch] = useState<string>('');
  const [viewMode, setViewMode] = useState<TemplateViewMode>('table');
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [isSyncing, setIsSyncing] = useState<boolean>(false);
  const [stats, setStats] = useState({
    total: 0,
    approved: 0,
    pending: 0,
    rejected: 0,
    paused: 0,
    disabled: 0,
  });
  const [observedDarkMode, setObservedDarkMode] = useState<boolean>(false);

  // Filter disclosure states
  const [openFilterSections, setOpenFilterSections] = useState({
    status: true,
    language: true,
    headerType: false,
    quality: false,
    date: false,
    sort: true,
  });

  // Modal & Right Inspector States
  const [isPreviewOpen, setIsPreviewOpen] = useState<boolean>(false);
  const [simulatorTab, setSimulatorTab] = useState<InspectorTab>('preview');
  const [isDrawerOpen, setIsDrawerOpen] = useState<boolean>(false);

  // Template Library Sheet State
  const [isLibraryModalOpen, setIsLibraryModalOpen] = useState<boolean>(false);
  useMobileSheetLock(isLibraryModalOpen);
  const [libraryItems, setLibraryItems] = useState<TemplateLibraryCatalogItem[]>([]);
  const [metaGraphLibraryItems, setMetaGraphLibraryItems] = useState<MetaGraphLibraryItem[]>([]);
  const [isLoadingLibrary, setIsLoadingLibrary] = useState<boolean>(false);
  const [installingLibraryKey, setInstallingLibraryKey] = useState<string | null>(null);
  const [libraryPackFilter, setLibraryPackFilter] = useState<string>('ALL');
  const [librarySearchInput, setLibrarySearchInput] = useState<string>('');
  const [debouncedLibrarySearch, setDebouncedLibrarySearch] = useState<string>('');

  // Dynamic variable playground values
  const [variableValues, setVariableValues] = useState<Record<string, string>>({});
  const [headerVariableValues, setHeaderVariableValues] = useState<Record<string, string>>({});
  const [buttonVariableValues, setButtonVariableValues] = useState<Record<number, string>>({});
  const [copiedCodeNotice, setCopiedCodeNotice] = useState<string | null>(null);
  const [copiedToken, setCopiedToken] = useState<string | null>(null);

  // Create/Edit/Clone Modal, Dispatch, Confirm Delete & Notice Toast
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [isDispatchModalOpen, setIsDispatchModalOpen] = useState(false);
  const [templateToClone, setTemplateToClone] = useState<ExtendedMetaTemplate | null>(null);
  const [templateToEdit, setTemplateToEdit] = useState<ExtendedMetaTemplate | null>(null);
  const [templateNotice, setTemplateNotice] = useState<TemplateNoticeState | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<{
    template: ExtendedMetaTemplate;
    anchorEl: HTMLElement | null;
  } | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  // WABA Migration Drawer State
  const [isMigrateModalOpen, setIsMigrateModalOpen] = useState(false);
  const [migrateChannels, setMigrateChannels] = useState<ChannelOption[]>([]);
  const [migrateChannelsError, setMigrateChannelsError] = useState<string | null>(null);
  const [migrateSourceWaba, setMigrateSourceWaba] = useState('');
  const [migrateSourceCustom, setMigrateSourceCustom] = useState('');
  const [migrateTargetWaba, setMigrateTargetWaba] = useState('');
  const [migrateTargetWabaIds, setMigrateTargetWabaIds] = useState<string[]>([]);
  const [migrateTargetCustom, setMigrateTargetCustom] = useState('');
  const [migrateSelectedIds, setMigrateSelectedIds] = useState<string[]>([]);
  const [migrateErrorMsg, setMigrateErrorMsg] = useState<string | null>(null);
  const [isMigratingWaba, setIsMigratingWaba] = useState(false);

  // Canvas & Scroll Refs
  const templatesCanvasRef = useRef<HTMLDivElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const [hasScrollTop, setHasScrollTop] = useState(false);
  const [hasScrollBottom, setHasScrollBottom] = useState(false);
  const activeTemplateIdRef = useRef<string | null>(null);
  const [highlightedAtlasId, triggerAtlasPulse] = useSalonAtlasReturnPulse();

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

  // 250ms debounced library search
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedLibrarySearch(librarySearchInput);
    }, 250);
    return () => window.clearTimeout(timer);
  }, [librarySearchInput]);

  // Template Library Sheet Escape handler
  useEffect(() => {
    if (!isLibraryModalOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !e.defaultPrevented) {
        if (document.querySelector('[role="listbox"], [role="menu"]')) return;
        setIsLibraryModalOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isLibraryModalOpen]);

  const hydrateVariablesForTemplate = useCallback(
    (tpl: ExtendedMetaTemplate) => {
      const summary = extractTemplateVariables(tpl);
      const initialVars: Record<string, string> = {};
      summary.bodyIndices.forEach((num, idx) => {
        const token = `{{${num}}}`;
        if (tpl.category === 'AUTHENTICATION') {
          initialVars[token] = idx === 0 ? '849201' : '10 minutes';
        } else if (idx === 0) {
          initialVars[token] = activeCustomer?.name || 'Amit Patel';
        } else if (idx === 1) {
          initialVars[token] =
            Object.values(testPresets)[0]?.values?.[1] || 'Tomorrow at 11:30 AM';
        } else if (idx === 2) {
          initialVars[token] = verticalProfile.sampleStaffName;
        } else {
          initialVars[token] = verticalProfile.defaultOrgFallback;
        }
      });
      setVariableValues(initialVars);

      const headerComp = (tpl.components || []).find((c) => c.type === 'HEADER') as
        | { example?: { header_text?: string[] } }
        | undefined;
      const initialHeaderVars: Record<string, string> = {};
      summary.headerVarIndices.forEach((num, idx) => {
        initialHeaderVars[`{{${num}}}`] =
          headerComp?.example?.header_text?.[idx] || verticalProfile.defaultOrgFallback;
      });
      setHeaderVariableValues(initialHeaderVars);

      const initialBtnVars: Record<number, string> = {};
      summary.dynamicButtons.forEach((db) => {
        initialBtnVars[db.index] = db.defaultExample || (db.subType === 'copy_code' ? '849201' : 'ref_101');
      });
      setButtonVariableValues(initialBtnVars);
    },
    [
      activeCustomer?.name,
      testPresets,
      verticalProfile.defaultOrgFallback,
      verticalProfile.sampleStaffName,
    ]
  );

  const selectTemplate = useCallback(
    (tpl: ExtendedMetaTemplate, openInspector = true) => {
      setActiveTemplate(tpl);
      hydrateVariablesForTemplate(tpl);
      if (openInspector) {
        setIsMigrateModalOpen(false);
        setIsDispatchModalOpen(false);
        setIsPreviewOpen(true);
      }
    },
    [hydrateVariablesForTemplate]
  );

  const togglePreviewForTemplate = useCallback(
    (tpl: ExtendedMetaTemplate) => {
      if (isPreviewOpen && !isDispatchModalOpen && !isMigrateModalOpen && activeTemplate?._id === tpl._id) {
        setIsPreviewOpen(false);
        return;
      }
      selectTemplate(tpl, true);
    },
    [activeTemplate?._id, isDispatchModalOpen, isMigrateModalOpen, isPreviewOpen, selectTemplate]
  );

  const tenantSlug = tenant?.slug;

  const fetchTemplates = useCallback(async () => {
    if (!tenantSlug) return;
    setIsLoading(true);
    try {
      let url = `/api/tenants/${encodeURIComponent(
        tenantSlug
      )}/templates?category=${selectedCategory}&status=${selectedStatus}`;
      if (debouncedSearch.trim()) {
        url += `&search=${encodeURIComponent(debouncedSearch.trim())}`;
      }
      const res = await apiClient<{
        templates?: ExtendedMetaTemplate[];
        total?: number;
        approvedCount?: number;
        pendingCount?: number;
        rejectedCount?: number;
        pausedCount?: number;
        disabledCount?: number;
        stats?: {
          total?: number;
          approvedCount?: number;
          pendingCount?: number;
          rejectedCount?: number;
          pausedCount?: number;
          disabledCount?: number;
        };
      }>(url);

      let list: ExtendedMetaTemplate[] = res.templates || [];
      let fallbackActive = false;
      if (
        list.length === 0 &&
        activeDemoSize !== 'no_data' &&
        selectedCategory === 'ALL' &&
        selectedStatus === 'ALL' &&
        !debouncedSearch.trim()
      ) {
        list = DEFAULT_FALLBACK_TEMPLATES;
        fallbackActive = true;
      }
      setIsOfflineFallback(fallbackActive);
      setTemplates(list);
      setKnownLanguages((prev) =>
        Array.from(new Set([...prev, ...list.map((t) => t.language).filter(Boolean)]))
      );

      setStats({
        total: res.stats?.total ?? res.total ?? list.length,
        approved:
          res.stats?.approvedCount ??
          res.approvedCount ??
          list.filter((t) => t.status === 'APPROVED').length,
        pending:
          res.stats?.pendingCount ??
          res.pendingCount ??
          list.filter((t) => t.status === 'PENDING').length,
        rejected:
          res.stats?.rejectedCount ??
          res.rejectedCount ??
          list.filter((t) => t.status === 'REJECTED').length,
        paused:
          res.stats?.pausedCount ??
          res.pausedCount ??
          list.filter((t) => t.status === 'PAUSED').length,
        disabled:
          res.stats?.disabledCount ??
          res.disabledCount ??
          list.filter((t) => t.status === 'DISABLED').length,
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
        setHeaderVariableValues({});
        setButtonVariableValues({});
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Could not load templates';
      if (activeDemoSize === 'no_data') {
        setIsOfflineFallback(false);
        setTemplates([]);
        setActiveTemplate(null);
        setVariableValues({});
        setHeaderVariableValues({});
        setButtonVariableValues({});
        setStats({ total: 0, approved: 0, pending: 0, rejected: 0, paused: 0, disabled: 0 });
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
      setIsOfflineFallback(true);
      setTemplates(filteredFallback);
      setKnownLanguages((prev) =>
        Array.from(
          new Set([
            ...prev,
            ...DEFAULT_FALLBACK_TEMPLATES.map((t) => t.language).filter(Boolean),
          ])
        )
      );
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
        paused: DEFAULT_FALLBACK_TEMPLATES.filter((t) => t.status === 'PAUSED').length,
        disabled: DEFAULT_FALLBACK_TEMPLATES.filter((t) => t.status === 'DISABLED').length,
      });
    } finally {
      setIsLoading(false);
    }
  }, [
    tenantSlug,
    selectedCategory,
    selectedStatus,
    debouncedSearch,
    hydrateVariablesForTemplate,
    activeDemoSize,
    showNotice,
  ]);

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

  // Dynamic Language list from synced templates + standard locales
  const availableLanguageOptions = useMemo(() => {
    const merged = Array.from(
      new Set([...Object.keys(STANDARD_LANGUAGE_LABELS), ...knownLanguages])
    );
    return merged.sort((a, b) => formatLanguageLabel(a).localeCompare(formatLanguageLabel(b)));
  }, [knownLanguages]);

  const activeDateWindow = useMemo(
    () => resolveActiveSalonDateWindow(dateFilter),
    [dateFilter]
  );

  // Client-side Language, Header Type, Quality Score, Date/FY filters
  const filteredTemplates = useMemo(() => {
    return templates.filter((tpl) => {
      if (selectedLanguage !== 'ALL' && tpl.language !== selectedLanguage) {
        return false;
      }
      if (selectedHeaderType !== 'ALL' && getEffectiveHeaderType(tpl) !== selectedHeaderType) {
        return false;
      }
      if (
        selectedQualityScore !== 'ALL' &&
        normalizeQualityScore(tpl.qualityScore) !== selectedQualityScore
      ) {
        return false;
      }
      if (
        activeDateWindow &&
        !matchesSalonDateWindow(tpl.syncedAt || tpl.createdAt, activeDateWindow)
      ) {
        return false;
      }
      return true;
    });
  }, [
    templates,
    selectedLanguage,
    selectedHeaderType,
    selectedQualityScore,
    activeDateWindow,
  ]);

  // Bidirectional Sorting (preserves exact default order until sorted)
  const sortedTemplates = useMemo(() => {
    if (sortState.field === 'default') {
      return filteredTemplates;
    }
    const factor = sortState.direction === 'asc' ? 1 : -1;
    const statusOrder: Record<string, number> = {
      APPROVED: 1,
      PENDING: 2,
      PAUSED: 3,
      REJECTED: 4,
      DISABLED: 5,
    };
    return [...filteredTemplates].sort((a, b) => {
      let cmp = 0;
      switch (sortState.field) {
        case 'language':
          cmp = (a.language || '').localeCompare(b.language || '');
          break;
        case 'status':
          cmp = (statusOrder[a.status] || 99) - (statusOrder[b.status] || 99);
          break;
        case 'fee':
          cmp =
            getTemplateEstimatedFeeNumber(a.category) -
            getTemplateEstimatedFeeNumber(b.category);
          break;
        case 'syncedAt': {
          const ta = a.syncedAt ? new Date(a.syncedAt).getTime() : 0;
          const tb = b.syncedAt ? new Date(b.syncedAt).getTime() : 0;
          cmp = ta - tb;
          break;
        }
        case 'name':
        default:
          cmp = (a.displayName || a.name).localeCompare(b.displayName || b.name);
          break;
      }
      if (cmp === 0) {
        return (a.name || '').localeCompare(b.name || '');
      }
      return cmp * factor;
    });
  }, [filteredTemplates, sortState]);

  const isAnyRightPanelOpen = isPreviewOpen || isDispatchModalOpen || isMigrateModalOpen;

  const selectedTemplateId = useMemo(() => {
    if ((isPreviewOpen || isDispatchModalOpen) && activeTemplate?._id) {
      return activeTemplate._id;
    }
    return null;
  }, [isPreviewOpen, isDispatchModalOpen, activeTemplate?._id]);

  const filterController = useSalonFilterController(
    'tharo_templates_filter_rail',
    false,
    isAnyRightPanelOpen,
    'templates-workspace'
  );

  useSalonGridZoomGesture({
    containerRef: templatesCanvasRef,
    isGrid: viewMode === 'grid',
    isAtlas: viewMode === 'atlas',
    onZoomOut: () => setViewMode('atlas'),
    onZoomIn: () => setViewMode('grid'),
  });

  const dynamicPageSize = useSalonDynamicPageSize({
    workspaceId: 'templates-workspace',
    containerRef: templatesCanvasRef,
    viewMode: viewMode === 'table' ? 'table' : viewMode === 'atlas' ? 'atlas' : 'grid',
    isFilterRailDocked: filterController.isInlineDocked,
    isRightInspectorOpen: filterController.isRightDocked,
    rightInspectorSize: 'wide',
    hasKpiRow: showKpiWidgets,
    tableRowHeight: 74,
    gridCardHeight: 214,
    mobileCardHeight: 162,
    rowFillTolerance: 0.75,
    tableFillTolerance: 0.85,
    maxGridCols: 4,
    gridBreakpoints: SALON_STANDARD_GRID_BREAKPOINTS,
    deterministicTransition: true,
  });

  useSalonAnchorPage({
    items: sortedTemplates,
    getItemId: (tpl) => tpl._id,
    activeId: selectedTemplateId,
    pageSize: dynamicPageSize,
    currentPage,
    onPageChange: setCurrentPage,
    isActive: viewMode !== 'atlas',
  });

  useSalonScrollSelectedIntoView(
    templatesCanvasRef,
    selectedTemplateId,
    viewMode === 'grid'
  );

  const { pagedItems: paginatedTemplates, safePage } = paginateSalonItems(
    sortedTemplates,
    currentPage,
    dynamicPageSize
  );

  const isNonDefaultSort =
    sortState.field !== DEFAULT_SORT_STATE.field ||
    sortState.direction !== DEFAULT_SORT_STATE.direction;

  const activeFilterCount =
    (selectedStatus !== 'ALL' ? 1 : 0) +
    (selectedLanguage !== 'ALL' ? 1 : 0) +
    (selectedHeaderType !== 'ALL' ? 1 : 0) +
    (selectedQualityScore !== 'ALL' ? 1 : 0) +
    (dateFilter.mode !== 'all' ? 1 : 0) +
    (selectedCategory !== 'ALL' ? 1 : 0) +
    (isNonDefaultSort ? 1 : 0);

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
    setSelectedHeaderType('ALL');
    setSelectedQualityScore('ALL');
    setDateFilter(createDefaultSalonDateFilterState());
    setSortState(DEFAULT_SORT_STATE);
    setSearchInput('');
    setDebouncedSearch('');
    setCurrentPage(1);
  };

  const handleToggleSort = (field: TemplateSortField) => {
    const initialDir = field === 'syncedAt' || field === 'fee' ? 'desc' : 'asc';
    setSortState((prev) => toggleSalonSortState(prev, field, initialDir));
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
    const summary = extractTemplateVariables(activeTemplate);
    const updated: Record<string, string> = {};
    summary.bodyIndices.forEach((num, idx) => {
      updated[`{{${num}}}`] = preset.values[idx] || `Sample ${idx + 1}`;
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
      }>(`/api/tenants/${encodeURIComponent(tenant.slug)}/templates/sync`, { method: 'POST' });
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
        showNotice(res?.message || 'Templates synchronized with Meta WhatsApp Cloud.', 'success');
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

  // Library Catalog Fetch (with silent refresh option to avoid flashing spinner on single install)
  const fetchLibraryCatalog = useCallback(
    async (opts?: { silent?: boolean; search?: string }) => {
      if (!tenantSlug) return;
      if (!opts?.silent) setIsLoadingLibrary(true);
      try {
        const params = new URLSearchParams();
        const q = opts?.search !== undefined ? opts.search : debouncedLibrarySearch;
        if (q.trim()) params.set('search', q.trim());
        const qs = params.toString();
        const res = await apiClient<{
          curatedCatalog?: TemplateLibraryCatalogItem[];
          metaLibraryTemplates?: MetaGraphLibraryItem[];
        }>(
          `/api/tenants/${encodeURIComponent(tenantSlug)}/templates/library${qs ? `?${qs}` : ''}`
        );
        setLibraryItems(Array.isArray(res?.curatedCatalog) ? res.curatedCatalog : []);
        setMetaGraphLibraryItems(
          Array.isArray(res?.metaLibraryTemplates) ? res.metaLibraryTemplates : []
        );
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : 'Could not load template library.';
        showNotice(msg, 'error');
      } finally {
        if (!opts?.silent) setIsLoadingLibrary(false);
      }
    },
    [tenantSlug, debouncedLibrarySearch, showNotice]
  );

  useEffect(() => {
    if (!isLibraryModalOpen) return;
    void fetchLibraryCatalog({ silent: libraryItems.length > 0, search: debouncedLibrarySearch });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isLibraryModalOpen, debouncedLibrarySearch]);

  const openLibraryModal = () => {
    setIsLibraryModalOpen(true);
    void fetchLibraryCatalog({ silent: false, search: librarySearchInput });
  };

  const handleInstallLibraryItem = async (opts: { templateName?: string; pack?: string }) => {
    if (!tenant?.slug) return;
    const key = opts.templateName || opts.pack || 'pack';
    setInstallingLibraryKey(key);
    try {
      const res = await apiClient<{
        message?: string;
        templates?: Array<{ categoryWarning?: string }>;
      }>(`/api/tenants/${encodeURIComponent(tenant.slug)}/templates/library/install`, {
        method: 'POST',
        body: JSON.stringify({ ...opts, submitToMeta: true }),
      });
      await Promise.all([
        fetchTemplates(),
        fetchLibraryCatalog({ silent: true }),
      ]);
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

  const handleInstallMetaGraphItem = async (item: MetaGraphLibraryItem) => {
    if (!tenant?.slug || !item.name || !item.body) return;
    const key = `meta_graph_${item.name}`;
    setInstallingLibraryKey(key);
    try {
      const cleanName = item.name.trim().toLowerCase().replace(/[^a-z0-9_]/g, '_');
      const res = await apiClient<{ categoryWarning?: string | null }>(
        `/api/tenants/${encodeURIComponent(tenant.slug)}/templates`,
        {
          method: 'POST',
          body: JSON.stringify({
            name: cleanName,
            displayName: item.name.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()),
            category: (item.category || 'UTILITY').toUpperCase(),
            language: item.language || 'en_US',
            headerType: item.header ? 'TEXT' : 'NONE',
            headerText: item.header || undefined,
            bodyText: item.body,
            footerText: item.footer || undefined,
            buttons: item.buttons || [],
            libraryTemplateName: item.name,
            submitToMeta: true,
          }),
        }
      );
      await Promise.all([fetchTemplates(), fetchLibraryCatalog({ silent: true })]);
      if (res?.categoryWarning) {
        showNotice(res.categoryWarning, 'warning');
      } else {
        showNotice(`Installed "${item.name}" and submitted to Meta.`, 'success');
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to install Meta library template.';
      showNotice(msg, 'error');
    } finally {
      setInstallingLibraryKey(null);
    }
  };

  // WABA Migration Drawer Open & Execution
  const openMigrateDrawer = async () => {
    setIsPreviewOpen(false);
    setIsDispatchModalOpen(false);
    setMigrateErrorMsg(null);
    setMigrateChannelsError(null);
    setMigrateSelectedIds([]);
    setIsMigrateModalOpen(true);
    try {
      const url = tenant?.id
        ? `/api/channels?tenantId=${encodeURIComponent(tenant.id)}`
        : '/api/channels';
      const res = await apiClient<{ channels?: ChannelOption[] }>(url);
      const list = (res?.channels || []).filter((c) => Boolean(c.wabaId));
      setMigrateChannels(list);
      const uniqueWabas = Array.from(
        new Set(list.map((c) => c.wabaId).filter((id): id is string => Boolean(id)))
      );
      setMigrateSourceWaba(uniqueWabas[0] || '');
      setMigrateTargetWaba(uniqueWabas.length > 1 ? '__multi__' : uniqueWabas[0] || '');
      setMigrateTargetWabaIds(uniqueWabas.slice(1));
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to load connected WABA channels.';
      setMigrateChannels([]);
      setMigrateChannelsError(msg);
    }
  };

  const resolvedSourceWaba =
    migrateSourceWaba === '__custom__' ? migrateSourceCustom.trim() : migrateSourceWaba.trim();
  const resolvedTargetWaba =
    migrateTargetWaba === '__custom__' ? migrateTargetCustom.trim() : migrateTargetWaba.trim();
  const hasValidCloneTarget =
    resolvedTargetWaba === '__all__' ||
    (resolvedTargetWaba === '__multi__' && migrateTargetWabaIds.length > 0) ||
    (resolvedTargetWaba !== '__multi__' && Boolean(resolvedTargetWaba));

  const handleRunWabaMigration = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tenant?.slug) return;
    if (!hasValidCloneTarget) {
      setMigrateErrorMsg('Please select or enter at least one Target WABA ID.');
      return;
    }
    setIsMigratingWaba(true);
    setMigrateErrorMsg(null);
    try {
      const isBulkAll = resolvedTargetWaba === '__all__';
      const isMulti = resolvedTargetWaba === '__multi__';
      const res = await apiClient<{
        migratedCount?: number;
        skippedCount?: number;
        clonedTargetWabas?: string[];
        errors?: string[];
      }>(`/api/tenants/${encodeURIComponent(tenant.slug)}/templates/clone-wabas`, {
        method: 'POST',
        body: JSON.stringify({
          ...(resolvedSourceWaba ? { sourceWabaId: resolvedSourceWaba } : {}),
          ...(isBulkAll
            ? { cloneToAllOtherWabas: true }
            : isMulti
            ? { targetWabaIds: migrateTargetWabaIds }
            : { targetWabaId: resolvedTargetWaba }),
          ...(migrateSelectedIds.length > 0 ? { templateIds: migrateSelectedIds } : {}),
        }),
      });
      if (res.errors && res.errors.length > 0) {
        const msg = `Migrated ${res.migratedCount || 0} (${res.skippedCount || 0} skipped). Errors: ${res.errors.join('; ')}`;
        setMigrateErrorMsg(msg);
        showNotice(msg, 'error');
        await fetchTemplates();
        return;
      }
      showNotice(
        `Migrated ${res.migratedCount || 0} templates (${res.skippedCount || 0} skipped).`,
        'success'
      );
      setIsMigrateModalOpen(false);
      await fetchTemplates();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'WABA migration failed.';
      setMigrateErrorMsg(msg);
      showNotice(msg, 'error');
    } finally {
      setIsMigratingWaba(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget || !tenant?.slug) return;
    const tpl = deleteTarget.template;
    if (isOfflineFallback || tpl._id.startsWith('mock_tpl_')) {
      setDeleteTarget(null);
      showNotice('Offline sample templates are read-only. Sync with Meta to manage live templates.', 'warning');
      return;
    }
    setIsDeleting(true);
    try {
      await apiClient(
        `/api/tenants/${encodeURIComponent(tenant.slug)}/templates/${encodeURIComponent(tpl._id)}`,
        {
          method: 'DELETE',
        }
      );
      setDeleteTarget(null);
      if (activeTemplate?._id === tpl._id) {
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
    } finally {
      setIsDeleting(false);
    }
  };

  const handleCloneTemplate = (tpl: ExtendedMetaTemplate, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!tenant?.slug) {
      showNotice('Workspace is still loading. Try again in a moment.', 'warning');
      return;
    }
    setTemplateToEdit(null);
    setTemplateToClone(tpl);
    setIsCreateModalOpen(true);
  };

  const handleEditTemplate = (tpl: ExtendedMetaTemplate, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!tenant?.slug) {
      showNotice('Workspace is still loading. Try again in a moment.', 'warning');
      return;
    }
    if (isOfflineFallback || tpl._id.startsWith('mock_tpl_')) {
      showNotice(
        'Offline sample templates cannot be edited directly. Use Duplicate to author a live template.',
        'warning'
      );
      return;
    }
    setTemplateToClone(null);
    setTemplateToEdit(tpl);
    setIsCreateModalOpen(true);
  };

  const handleOpenCreateModal = () => {
    setTemplateToClone(null);
    setTemplateToEdit(null);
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

  const activeVarSummary = useMemo(
    () => extractTemplateVariables(activeTemplate),
    [activeTemplate]
  );

  const renderBubbleHeaderText = () => {
    if (!activeTemplate) return undefined;
    const hComp = (activeTemplate.components || []).find((c) => c.type === 'HEADER');
    if (!hComp?.text) return undefined;
    let text = hComp.text;
    for (const [key, val] of Object.entries(headerVariableValues)) {
      text = text.replaceAll(key, val || key);
    }
    return text;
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

  const getStatusCount = (status: StatusFilter): number => {
    if (status === 'ALL') return stats.total;
    if (status === 'APPROVED') return stats.approved;
    if (status === 'PENDING') return stats.pending;
    if (status === 'REJECTED') return stats.rejected;
    if (status === 'PAUSED') return stats.paused;
    return stats.disabled;
  };

  const getFilterRowClass = (isActive: boolean) =>
    `w-full min-h-[30px] px-2.5 py-1.5 rounded-xl flex items-center justify-between text-left text-[12.5px] transition cursor-pointer ${
      isActive
        ? 'bg-white/88 dark:bg-white/[0.11] text-[#0f766e] dark:text-teal-300 font-semibold shadow-[0_1px_3px_rgba(15,23,42,0.06),inset_0_1px_0_rgba(255,255,255,0.95)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.14)]'
        : 'text-slate-700 dark:text-zinc-300 font-medium hover:bg-white/55 dark:hover:bg-white/[0.06]'
    }`;

  const headerComp = (activeTemplate?.components || []).find((c) => c.type === 'HEADER');
  const bodyComp = (activeTemplate?.components || []).find((c) => c.type === 'BODY');
  const footerComp = (activeTemplate?.components || []).find((c) => c.type === 'FOOTER');
  const buttonsComp = (activeTemplate?.components || []).find((c) => c.type === 'BUTTONS');
  const ltoComp = (activeTemplate?.components || []).find((c) => c.type === 'LIMITED_TIME_OFFER');
  const carouselComp = (activeTemplate?.components || []).find((c) => c.type === 'CAROUSEL');
  const activeHeaderMediaRef = getHeaderMediaRef(activeTemplate);
  const activeCustomerFirstName = activeCustomer?.name?.trim()?.split(/\s+/)?.[0] || '';
  const approvedTemplates = useMemo(
    () => templates.filter((t) => t.status === 'APPROVED'),
    [templates]
  );

  // KPI metrics
  const attentionCount = stats.rejected + stats.paused + stats.disabled;
  const approvedPct = stats.total > 0 ? Math.round((stats.approved / stats.total) * 100) : 0;
  const categoryBreakdown = useMemo(() => {
    let utility = 0;
    let marketing = 0;
    let auth = 0;
    templates.forEach((t) => {
      if (t.category === 'MARKETING') marketing += 1;
      else if (t.category === 'AUTHENTICATION') auth += 1;
      else utility += 1;
    });
    return { utility, marketing, auth };
  }, [templates]);

  const attentionTargetStatus = useMemo<StatusFilter>(() => {
    if (stats.rejected > 0) return 'REJECTED';
    if (stats.paused > 0) return 'PAUSED';
    if (stats.disabled > 0) return 'DISABLED';
    return 'REJECTED';
  }, [stats.rejected, stats.paused, stats.disabled]);

  const atlasItems = useMemo<SalonAtlasItem[]>(
    () =>
      sortedTemplates.map((tpl, idx) => {
        const statusMeta = getStatusBentoMeta(tpl.status);
        const catMeta = getCategoryVisualMeta(tpl.category);
        const varSummary = extractTemplateVariables(tpl);
        const displayTitle = tpl.displayName || tpl.name;
        const subtitleParts = [
          tpl.displayName && tpl.displayName !== tpl.name ? tpl.name : '',
          formatLanguageLabel(tpl.language || 'en'),
          varSummary.unifiedCount > 0
            ? `${varSummary.unifiedCount} ${varSummary.unifiedCount === 1 ? 'var' : 'vars'}`
            : '',
        ].filter(Boolean);
        return {
          id: tpl._id,
          index: idx,
          title: displayTitle,
          subtitle: subtitleParts.join(' · '),
          metric: getTemplateEstimatedFee(tpl.category),
          statusLabel: statusMeta.label,
          statusBadgeClass: statusMeta.badgeClass,
          secondaryBadge: catMeta.label,
          secondaryBadgeClass: catMeta.badgeClass,
          statusTone: statusMeta.atlasTone,
          domainGroup: catMeta.label,
          dateValue: tpl.syncedAt || tpl.createdAt || null,
          isSelected: selectedTemplateId === tpl._id,
        };
      }),
    [sortedTemplates, selectedTemplateId]
  );

  const uniqueWabaChoices = useMemo(
    () =>
      Array.from(
        new Set(migrateChannels.map((c) => c.wabaId).filter((id): id is string => Boolean(id)))
      ),
    [migrateChannels]
  );

  const migrateFormBlocks = useMemo<SalonPagedFormBlock[]>(() => {
    const blocks: SalonPagedFormBlock[] = [
      {
        id: 'migrate-source-waba',
        pageTitle: 'WABAs',
        content: (
          <div className="space-y-2.5">
            <div>
              <span className="block text-[11.5px] font-semibold text-slate-700 dark:text-zinc-300 mb-1">
                Source WABA ID (Optional)
              </span>
              <SalonSelect
                hoverHighlightTone="default"
                value={migrateSourceWaba}
                onValueChange={setMigrateSourceWaba}
                aria-label="Source WABA ID"
                className="w-full h-9 px-3 rounded-xl border border-slate-200/85 dark:border-white/12 bg-white/80 dark:bg-white/[0.06] text-xs text-slate-900 dark:text-white"
              >
                <option value="">All Source WABAs (Any)</option>
                {uniqueWabaChoices.map((waba) => {
                  const ch = migrateChannels.find((c) => c.wabaId === waba);
                  return (
                    <option key={waba} value={waba}>
                      {waba}
                      {ch?.label || ch?.displayPhoneNumber
                        ? ` · ${ch?.label || ch?.displayPhoneNumber}`
                        : ''}
                    </option>
                  );
                })}
                <option value="__custom__">Enter custom WABA ID</option>
              </SalonSelect>
              {migrateSourceWaba === '__custom__' && (
                <input
                  type="text"
                  value={migrateSourceCustom}
                  onChange={(e) => setMigrateSourceCustom(e.target.value)}
                  placeholder="Enter source WABA ID"
                  className="mt-1.5 w-full h-8 px-3 rounded-xl border border-slate-200/85 dark:border-white/12 bg-white/80 dark:bg-white/[0.06] text-xs text-slate-900 dark:text-white outline-none"
                />
              )}
            </div>

            <div>
              <span className="block text-[11.5px] font-semibold text-slate-700 dark:text-zinc-300 mb-1">
                Target WABA ID
              </span>
              {uniqueWabaChoices.length > 0 ? (
                <>
                  <SalonSelect
                    hoverHighlightTone="default"
                    value={migrateTargetWaba}
                    onValueChange={setMigrateTargetWaba}
                    aria-label="Target WABA Mode"
                    className="w-full h-9 px-3 rounded-xl border border-slate-200/85 dark:border-white/12 bg-white/80 dark:bg-white/[0.06] text-xs text-slate-900 dark:text-white"
                  >
                    <option value="">Select Target WABA ID</option>
                    {uniqueWabaChoices.length > 1 && (
                      <option value="__all__">All Other Connected WABAs (Bulk Clone)</option>
                    )}
                    {uniqueWabaChoices.length > 1 && (
                      <option value="__multi__">Select Multiple Target WABAs</option>
                    )}
                    {uniqueWabaChoices.map((waba) => {
                      const ch = migrateChannels.find((c) => c.wabaId === waba);
                      return (
                        <option key={waba} value={waba}>
                          {waba}
                          {ch?.label || ch?.displayPhoneNumber
                            ? ` · ${ch?.label || ch?.displayPhoneNumber}`
                            : ''}
                        </option>
                      );
                    })}
                    <option value="__custom__">Enter custom target WABA ID</option>
                  </SalonSelect>
                  {migrateTargetWaba === '__multi__' && (
                    <div className="mt-2 max-h-36 overflow-y-auto space-y-1.5 rounded-xl border border-slate-200/80 dark:border-white/10 bg-white/70 dark:bg-white/[0.04] p-2">
                      {uniqueWabaChoices
                        .filter((w) => !resolvedSourceWaba || w !== resolvedSourceWaba)
                        .map((waba) => {
                          const ch = migrateChannels.find((c) => c.wabaId === waba);
                          const checked = migrateTargetWabaIds.includes(waba);
                          return (
                            <label
                              key={waba}
                              className="flex items-center gap-2 text-[11.5px] text-slate-800 dark:text-zinc-200 cursor-pointer"
                            >
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() =>
                                  setMigrateTargetWabaIds((prev) =>
                                    prev.includes(waba) ? prev.filter((id) => id !== waba) : [...prev, waba]
                                  )
                                }
                                className="rounded border-slate-300 dark:border-white/20"
                              />
                              <span className="font-mono tabular-nums">{waba}</span>
                              {(ch?.label || ch?.displayPhoneNumber) && (
                                <span className="text-slate-500 dark:text-zinc-400">
                                  · {ch?.label || ch?.displayPhoneNumber}
                                </span>
                              )}
                            </label>
                          );
                        })}
                    </div>
                  )}
                  {migrateTargetWaba === '__custom__' && (
                    <input
                      type="text"
                      required
                      value={migrateTargetCustom}
                      onChange={(e) => setMigrateTargetCustom(e.target.value)}
                      placeholder="Enter target WABA ID (e.g. 102938475610293)"
                      className="mt-1.5 w-full h-8 px-3 rounded-xl border border-slate-200/85 dark:border-white/12 bg-white/80 dark:bg-white/[0.06] text-xs text-slate-900 dark:text-white outline-none tabular-nums"
                    />
                  )}
                </>
              ) : (
                <input
                  type="text"
                  required
                  value={migrateTargetWaba === '__custom__' ? migrateTargetCustom : migrateTargetWaba}
                  onChange={(e) => setMigrateTargetWaba(e.target.value)}
                  placeholder="Enter target WABA ID (e.g. 102938475610293)"
                  className="w-full h-9 px-3 rounded-xl border border-slate-200/85 dark:border-white/12 bg-white/80 dark:bg-white/[0.06] text-xs text-slate-900 dark:text-white outline-none tabular-nums"
                />
              )}
            </div>
          </div>
        ),
      },
      {
        id: 'migrate-template-selection',
        pageTitle: 'Templates',
        content: (
          <div className="space-y-2 rounded-2xl border border-slate-200/80 dark:border-white/10 bg-white/60 dark:bg-white/[0.04] p-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11.5px] font-semibold text-slate-800 dark:text-zinc-200">
                Specific Templates (Optional)
              </span>
              <div className="flex items-center gap-2 text-[11px]">
                {migrateSelectedIds.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setMigrateSelectedIds([])}
                    className="text-rose-600 dark:text-rose-400 font-semibold hover:underline cursor-pointer"
                  >
                    Clear ({migrateSelectedIds.length})
                  </button>
                )}
                <button
                  type="button"
                  onClick={() =>
                    setMigrateSelectedIds(
                      templates.filter((t) => !t._id.startsWith('mock_tpl_')).map((t) => t._id)
                    )
                  }
                  className="text-teal-700 dark:text-teal-300 font-semibold hover:underline cursor-pointer"
                >
                  Select All
                </button>
              </div>
            </div>
            <p className="text-[11px] text-slate-500 dark:text-zinc-400">
              Leave unselected to migrate all templates from the source WABA.
            </p>
            <div className="max-h-44 overflow-y-auto space-y-1 pr-0.5 scrollbar-none">
              {templates.filter((t) => !t._id.startsWith('mock_tpl_')).length === 0 ? (
                <div className="px-2.5 py-2 rounded-xl bg-white/60 dark:bg-white/[0.04] text-[11px] text-slate-500 dark:text-zinc-400">
                  No synced templates available for individual selection — migration will apply to all source WABA templates.
                </div>
              ) : (
                templates
                  .filter((t) => !t._id.startsWith('mock_tpl_'))
                  .map((tpl) => {
                    const checked = migrateSelectedIds.includes(tpl._id);
                    return (
                      <label
                        key={tpl._id}
                        className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl bg-white/80 dark:bg-white/[0.05] border border-slate-200/70 dark:border-white/10 text-xs cursor-pointer"
                      >
                        <span className="min-w-0 flex-1">
                          <span className="font-medium text-slate-800 dark:text-zinc-200 block truncate">
                            {tpl.displayName || tpl.name}
                          </span>
                          <span className="text-[10.5px] text-slate-500 dark:text-zinc-400 block truncate tabular-nums">
                            {tpl.name} · {tpl.wabaId || 'default'}
                          </span>
                        </span>
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(e) => {
                            setMigrateSelectedIds((prev) =>
                              e.target.checked
                                ? [...prev, tpl._id]
                                : prev.filter((id) => id !== tpl._id)
                            );
                          }}
                          className="accent-teal-700 dark:accent-teal-500 shrink-0 cursor-pointer"
                        />
                      </label>
                    );
                  })
              )}
            </div>
          </div>
        ),
      },
    ];
    return blocks;
  }, [
    migrateChannels,
    migrateSelectedIds,
    migrateSourceCustom,
    migrateSourceWaba,
    migrateTargetCustom,
    migrateTargetWaba,
    templates,
    uniqueWabaChoices,
  ]);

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

  const filteredCuratedLibrary = useMemo(
    () =>
      libraryItems.filter(
        (item) => libraryPackFilter === 'ALL' || item.pack === libraryPackFilter
      ),
    [libraryItems, libraryPackFilter]
  );

  const filteredMetaGraphLibrary = useMemo(() => {
    const q = debouncedLibrarySearch.trim().toLowerCase();
    if (!q) return metaGraphLibraryItems;
    return metaGraphLibraryItems.filter(
      (m) =>
        (m.name || '').toLowerCase().includes(q) ||
        (m.body || '').toLowerCase().includes(q) ||
        (m.category || '').toLowerCase().includes(q)
    );
  }, [metaGraphLibraryItems, debouncedLibrarySearch]);

  const renderCardActions = (
    tpl: ExtendedMetaTemplate,
    isSelected: boolean,
    mode: 'table' | 'grid' | 'mobile' = 'table'
  ) => {
    const isFixed = Boolean(tpl.isFixedSystemTemplate);
    const isMock = isOfflineFallback || tpl._id.startsWith('mock_tpl_');
    const deleteDisabled = isFixed || isMock;

    if (mode === 'grid') {
      return (
        <div
          className="flex items-center gap-1.5 w-full"
          onClick={(e) => e.stopPropagation()}
        >
          <RoleGuard allowed={['TENANT_ADMIN', 'SUPER_ADMIN']}>
            <button
              type="button"
              onClick={(e) => handleCloneTemplate(tpl, e)}
              aria-label={`Clone ${tpl.displayName || tpl.name}`}
              data-tahoe-tooltip="Clone template"
              className="flex-1 min-w-0 h-7 px-2 rounded-lg border border-slate-200/85 dark:border-white/[0.12] bg-white/90 dark:bg-white/[0.05] text-slate-700 dark:text-zinc-200 hover:border-teal-300/85 hover:bg-teal-50/85 hover:text-teal-700 dark:hover:border-teal-500/40 dark:hover:bg-teal-500/15 dark:hover:text-teal-300 text-[11px] font-semibold inline-flex items-center justify-center transition cursor-pointer"
            >
              <span>Clone</span>
            </button>
          </RoleGuard>

          <RoleGuard allowed={['TENANT_ADMIN', 'SUPER_ADMIN']}>
            <button
              type="button"
              onClick={(e) => handleEditTemplate(tpl, e)}
              aria-label={`Edit ${tpl.displayName || tpl.name}`}
              data-tahoe-tooltip="Edit template"
              className="flex-1 min-w-0 h-7 px-2 rounded-lg border border-slate-200/85 dark:border-white/[0.12] bg-white/90 dark:bg-white/[0.05] text-slate-700 dark:text-zinc-200 hover:border-sky-300/85 hover:bg-sky-50/85 hover:text-sky-700 dark:hover:border-sky-500/40 dark:hover:bg-sky-500/15 dark:hover:text-sky-300 text-[11px] font-semibold inline-flex items-center justify-center transition cursor-pointer"
            >
              <span>Edit</span>
            </button>

            <button
              type="button"
              disabled={deleteDisabled}
              onClick={(e) => {
                e.stopPropagation();
                if (deleteDisabled) return;
                setDeleteTarget({ template: tpl, anchorEl: e.currentTarget });
              }}
              aria-label={`Delete ${tpl.displayName || tpl.name}`}
              data-tahoe-tooltip={
                isFixed
                  ? 'System workflow templates cannot be deleted'
                  : isMock
                  ? 'Offline sample template (read-only)'
                  : 'Delete template'
              }
              className="flex-1 min-w-0 h-7 px-2 rounded-lg border border-slate-200/85 dark:border-white/[0.12] bg-white/90 dark:bg-white/[0.05] text-rose-600 dark:text-rose-400 hover:border-rose-300/85 hover:bg-rose-50/90 hover:text-rose-700 dark:hover:border-rose-500/40 dark:hover:bg-rose-500/15 dark:hover:text-rose-300 text-[11px] font-semibold inline-flex items-center justify-center transition cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <span>Delete</span>
            </button>
          </RoleGuard>
        </div>
      );
    }

    return (
      <div
        className={`${SALON_TABLE_ACTION_GROUP_CLASS} shrink-0`}
        onClick={(e) => e.stopPropagation()}
      >
        {mode === 'table' && (
          <SalonViewActionButton
            variant="boxed"
            isSelected={isSelected}
            onClick={() => togglePreviewForTemplate(tpl)}
            label={`Preview ${tpl.displayName || tpl.name}`}
            tooltip={isSelected ? 'Close preview' : 'Preview & test template'}
          />
        )}

        <RoleGuard allowed={['TENANT_ADMIN', 'SUPER_ADMIN']}>
          <button
            type="button"
            onClick={(e) => handleCloneTemplate(tpl, e)}
            aria-label={`Duplicate ${tpl.displayName || tpl.name}`}
            data-tahoe-tooltip="Duplicate template"
            className={getSalonTableIconBtnClass('teal')}
          >
            <Copy className="w-3.5 h-3.5" />
          </button>
        </RoleGuard>

        <RoleGuard allowed={['TENANT_ADMIN', 'SUPER_ADMIN']}>
          <button
            type="button"
            onClick={(e) => handleEditTemplate(tpl, e)}
            aria-label={`Edit ${tpl.displayName || tpl.name}`}
            data-tahoe-tooltip="Edit template"
            className={getSalonTableIconBtnClass('sky')}
          >
            <Pencil className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            disabled={deleteDisabled}
            onClick={(e) => {
              e.stopPropagation();
              if (deleteDisabled) return;
              setDeleteTarget({ template: tpl, anchorEl: e.currentTarget });
            }}
            aria-label={`Delete ${tpl.displayName || tpl.name}`}
            data-tahoe-tooltip={
              isFixed
                ? 'System workflow templates cannot be deleted'
                : isMock
                ? 'Offline sample template (read-only)'
                : 'Delete template'
            }
            className={getSalonTableIconBtnClass('rose')}
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </RoleGuard>
      </div>
    );
  };

  return (
    <MotionConfig reducedMotion="user">
      <div
        id="templates-workspace"
        data-tahoe-tooltip-scope="true"
        className="@container relative flex-1 min-h-0 min-w-0 flex flex-col overflow-y-auto overflow-x-hidden lg:overflow-hidden scrollbar-none salon-tahoe-canvas text-slate-900 dark:text-zinc-100 font-sans"
      >
        {/* Tahoe Liquid Glass Notice Toasts */}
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
              className="fixed top-[max(1rem,env(safe-area-inset-top))] right-[max(1rem,env(safe-area-inset-right))] left-4 sm:left-auto z-[130] max-w-[calc(100vw-2rem)] sm:max-w-sm rounded-2xl salon-liquid-glass px-3.5 py-2.5 flex items-center gap-2.5"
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

        {/* Anchored Destructive Confirmation Popover */}
        <SalonConfirmDialog
          open={Boolean(deleteTarget)}
          title="Delete WhatsApp Template?"
          description={
            deleteTarget
              ? `Permanently delete "${
                  deleteTarget.template.displayName || deleteTarget.template.name
                }" (${deleteTarget.template.name}) from your library and Meta WABA?`
              : ''
          }
          confirmLabel="Delete Template"
          cancelLabel="Cancel"
          tone="danger"
          isBusy={isDeleting}
          anchorEl={deleteTarget?.anchorEl || null}
          onConfirm={() => void handleConfirmDelete()}
          onCancel={() => {
            if (!isDeleting) setDeleteTarget(null);
          }}
        />

        {/* ── 1. CLASSIC NON-STICKY UPPER ACTION HEADER ── */}
        <header className="px-3 sm:px-6 py-2.5 bg-transparent flex flex-row items-start sm:items-center justify-between gap-2.5 min-w-0 shrink-0">
          <div className="min-w-0 flex-1 py-0.5">
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-white leading-tight truncate">
              WhatsApp Templates
            </h1>
            <p className="text-xs sm:text-[13px] font-medium text-slate-500 dark:text-zinc-400 mt-0.5 leading-snug whitespace-normal break-words">
              Author, sync, and test Meta-approved message templates and dual open-window menus
            </p>
          </div>

          <div className="flex items-center flex-wrap justify-end gap-2 shrink-0">
            {isOfflineFallback && (
              <span className={`${SALON_STATUS_BADGE_BASE} ${SALON_BENTO_STATUS_SURFACES.pastelYellow}`}>
                Offline Sample Mode
              </span>
            )}

            <button
              type="button"
              onClick={toggleKpiWidgets}
              aria-pressed={showKpiWidgets}
              data-tahoe-tooltip={showKpiWidgets ? 'Hide Widgets' : 'Show Widgets'}
              aria-label={showKpiWidgets ? 'Hide Widgets' : 'Show Widgets'}
              className={`px-2.5 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition shrink-0 cursor-pointer ${
                showKpiWidgets
                  ? 'salon-tahoe-control-pill text-slate-700 dark:text-zinc-200'
                  : 'salon-tahoe-control-pill ring-1 ring-slate-900/12 dark:ring-white/20 text-slate-900 dark:text-white'
              }`}
            >
              <LayoutGrid
                className={`w-3.5 h-3.5 shrink-0 ${
                  showKpiWidgets
                    ? 'text-slate-600 dark:text-zinc-300'
                    : 'text-teal-600 dark:text-teal-400'
                }`}
              />
              <span className="hidden sm:inline whitespace-nowrap">
                {showKpiWidgets ? 'Hide Widgets' : 'Show Widgets'}
              </span>
              {showKpiWidgets ? (
                <ChevronUp className="w-3.5 h-3.5 shrink-0 opacity-75" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5 shrink-0 text-teal-600 dark:text-teal-400" />
              )}
            </button>
          </div>
        </header>

        {/* ── MAIN WORKSPACE: COLLAPSIBLE KPI STRIP + 3-COLUMN ADAPTIVE SPLIT ── */}
        <div className="flex-1 min-h-0 flex flex-col px-3 sm:px-5 pt-2.5 pb-[calc(5.75rem+env(safe-area-inset-bottom))] lg:py-2.5 lg:overflow-hidden">
            {/* Collapsible 4-Card Bento KPI Strip */}
            <SalonKpiStrip visible={showKpiWidgets} columns={4}>
              <SalonKpiCard
                label="Total Templates"
                value={stats.total.toLocaleString('en-IN')}
                tone="blue"
                badge={`${categoryBreakdown.utility}U · ${categoryBreakdown.marketing}M · ${categoryBreakdown.auth}A`}
                subtext={`${stats.approved} approved · ${stats.pending} pending`}
                tooltip={`Total templates: ${stats.total} · Utility: ${categoryBreakdown.utility} · Marketing: ${categoryBreakdown.marketing} · Auth: ${categoryBreakdown.auth}`}
                bottomVisual={
                  stats.total > 0 ? (
                    <MicroProportionalTrack
                      segments={[
                        {
                          pct: Math.round((stats.approved / stats.total) * 100),
                          tone: 'teal',
                          label: 'Approved',
                        },
                        {
                          pct: Math.round((stats.pending / stats.total) * 100),
                          tone: 'amber',
                          label: 'Pending',
                        },
                        {
                          pct: Math.round((attentionCount / stats.total) * 100),
                          tone: 'coral',
                          label: 'Attention',
                        },
                      ]}
                    />
                  ) : undefined
                }
                onClick={() => {
                  setSelectedStatus('ALL');
                  setCurrentPage(1);
                }}
                isActive={selectedStatus === 'ALL'}
              />

              <SalonKpiCard
                label="Approved"
                value={stats.approved.toLocaleString('en-IN')}
                tone="teal"
                badge={`${approvedPct}% ready`}
                subtext="Ready to dispatch & broadcast"
                tooltip={`Approved templates ready for live Meta dispatch: ${stats.approved} of ${stats.total} (${approvedPct}%)`}
                microVisual={<MicroGradientRing pct={approvedPct} tone="teal" />}
                onClick={() => {
                  setSelectedStatus((prev) => (prev === 'APPROVED' ? 'ALL' : 'APPROVED'));
                  setCurrentPage(1);
                }}
                isActive={selectedStatus === 'APPROVED'}
              />

              <SalonKpiCard
                label="Pending Review"
                value={stats.pending.toLocaleString('en-IN')}
                tone="amber"
                badge={stats.pending > 0 ? 'In Meta queue' : 'Clear'}
                subtext="Awaiting Meta Cloud approval"
                tooltip={`Templates currently pending Meta review: ${stats.pending}`}
                microVisual={
                  <MicroCapsuleBars
                    tone="amber"
                    labels={['Total', 'Approved', 'Pending', 'Attention']}
                    values={[
                      Math.max(1, stats.total),
                      Math.max(1, stats.approved),
                      Math.max(1, stats.pending),
                      Math.max(1, attentionCount),
                    ]}
                  />
                }
                onClick={() => {
                  setSelectedStatus((prev) => (prev === 'PENDING' ? 'ALL' : 'PENDING'));
                  setCurrentPage(1);
                }}
                isActive={selectedStatus === 'PENDING'}
              />

              <SalonKpiCard
                label="Rejected / Paused / Disabled"
                value={attentionCount.toLocaleString('en-IN')}
                tone={attentionCount > 0 ? 'coral' : 'neutral'}
                badge={
                  stats.rejected > 0
                    ? `${stats.rejected} rejected`
                    : stats.paused > 0
                    ? `${stats.paused} paused`
                    : stats.disabled > 0
                    ? `${stats.disabled} disabled`
                    : 'All clear'
                }
                subtext={`${stats.rejected} rejected · ${stats.paused} paused · ${stats.disabled} disabled`}
                tooltip={`Rejected: ${stats.rejected} · Paused: ${stats.paused} · Disabled: ${stats.disabled}`}
                microVisual={
                  <MicroStepDots
                    filled={Math.min(5, attentionCount)}
                    total={5}
                    tone={attentionCount > 0 ? 'coral' : 'neutral'}
                  />
                }
                onClick={() => {
                  setSelectedStatus((prev) =>
                    prev === 'REJECTED' || prev === 'PAUSED' || prev === 'DISABLED'
                      ? 'ALL'
                      : attentionTargetStatus
                  );
                  setCurrentPage(1);
                }}
                isActive={
                  selectedStatus === 'REJECTED' ||
                  selectedStatus === 'PAUSED' ||
                  selectedStatus === 'DISABLED'
                }
              />
            </SalonKpiStrip>

            {/* Lower Adaptive 3-Column Row */}
            <div className="relative lg:flex-1 lg:min-h-0 lg:overflow-y-clip overflow-x-visible flex items-start lg:items-stretch">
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
                      {(activeFilterCount > 0 || searchInput.trim() !== '') && (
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

                  {/* Ordered Filter Disclosure Sections (1..7) */}
                  <div className="px-3 pt-1 pb-3 space-y-2.5 min-h-0 overflow-y-auto overscroll-contain scrollbar-none">
                    {/* 1. Approval Status */}
                    <SalonFilterDisclosureSection
                      title="Approval Status"
                      isOpen={openFilterSections.status}
                      onToggle={() =>
                        setOpenFilterSections((prev) => ({ ...prev, status: !prev.status }))
                      }
                      summary={
                        STATUS_OPTIONS.find((s) => s.value === selectedStatus)?.label ||
                        'All Statuses'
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
                              <span
                                className={`w-1.5 h-1.5 rounded-full shrink-0 ${opt.dotClass}`}
                              />
                              <span className="truncate">{opt.label}</span>
                            </span>
                            <span
                              className={`text-[11.5px] tabular-nums shrink-0 ${
                                isSelected
                                  ? 'text-[#0f766e] dark:text-teal-300 font-semibold'
                                  : 'text-slate-500 dark:text-zinc-400 font-medium'
                              }`}
                            >
                              {count}
                            </span>
                          </button>
                        );
                      })}
                    </SalonFilterDisclosureSection>

                    {/* 2. Language */}
                    <SalonFilterDisclosureSection
                      title="Language"
                      isOpen={openFilterSections.language}
                      onToggle={() =>
                        setOpenFilterSections((prev) => ({ ...prev, language: !prev.language }))
                      }
                      summary={formatLanguageLabel(selectedLanguage)}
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
                          {availableLanguageOptions.map((lang) => (
                            <option key={lang} value={lang}>
                              {formatLanguageLabel(lang)}
                            </option>
                          ))}
                        </SalonSelect>
                      </div>
                    </SalonFilterDisclosureSection>

                    {/* 3. Header Type */}
                    <SalonFilterDisclosureSection
                      title="Header Type"
                      isOpen={openFilterSections.headerType}
                      onToggle={() =>
                        setOpenFilterSections((prev) => ({
                          ...prev,
                          headerType: !prev.headerType,
                        }))
                      }
                      summary={
                        HEADER_TYPE_OPTIONS.find((h) => h.value === selectedHeaderType)?.label ||
                        'All Headers'
                      }
                    >
                      {HEADER_TYPE_OPTIONS.map((opt) => {
                        const isSelected = selectedHeaderType === opt.value;
                        const count =
                          opt.value === 'ALL'
                            ? templates.length
                            : templates.filter((t) => getEffectiveHeaderType(t) === opt.value)
                                .length;
                        return (
                          <button
                            key={opt.value}
                            type="button"
                            onClick={() => {
                              setSelectedHeaderType(opt.value);
                              setCurrentPage(1);
                            }}
                            className={getFilterRowClass(isSelected)}
                          >
                            <span className="truncate">{opt.label}</span>
                            <span className="text-[11.5px] tabular-nums opacity-75 shrink-0">
                              {count}
                            </span>
                          </button>
                        );
                      })}
                    </SalonFilterDisclosureSection>

                    {/* 4. Quality Score */}
                    <SalonFilterDisclosureSection
                      title="Quality Score"
                      isOpen={openFilterSections.quality}
                      onToggle={() =>
                        setOpenFilterSections((prev) => ({ ...prev, quality: !prev.quality }))
                      }
                      summary={
                        QUALITY_SCORE_OPTIONS.find((q) => q.value === selectedQualityScore)
                          ?.label || 'All Quality Scores'
                      }
                    >
                      {QUALITY_SCORE_OPTIONS.map((opt) => {
                        const isSelected = selectedQualityScore === opt.value;
                        const count =
                          opt.value === 'ALL'
                            ? templates.length
                            : templates.filter(
                                (t) => normalizeQualityScore(t.qualityScore) === opt.value
                              ).length;
                        return (
                          <button
                            key={opt.value}
                            type="button"
                            onClick={() => {
                              setSelectedQualityScore(opt.value);
                              setCurrentPage(1);
                            }}
                            className={getFilterRowClass(isSelected)}
                          >
                            <span className="inline-flex items-center gap-2 min-w-0">
                              <span
                                className={`w-1.5 h-1.5 rounded-full shrink-0 ${opt.dotClass}`}
                              />
                              <span className="truncate">{opt.label}</span>
                            </span>
                            <span className="text-[11.5px] tabular-nums opacity-75 shrink-0">
                              {count}
                            </span>
                          </button>
                        );
                      })}
                    </SalonFilterDisclosureSection>

                    {/* 5. Date & Financial Year */}
                    <SalonDateFilterSection
                      title="Date & Financial Year"
                      state={dateFilter}
                      onChange={(next) => {
                        setDateFilter(next);
                        setCurrentPage(1);
                      }}
                      isOpen={openFilterSections.date}
                      onToggle={() =>
                        setOpenFilterSections((prev) => ({ ...prev, date: !prev.date }))
                      }
                      getCountForWindow={(win) =>
                        templates.filter((t) =>
                          matchesSalonDateWindow(t.syncedAt || t.createdAt, win)
                        ).length
                      }
                      ariaLabelPrefix="template"
                    />

                    {/* 6. Sort */}
                    <SalonFilterSortSection<TemplateSortField>
                      title="Sort"
                      options={TEMPLATE_SORT_OPTIONS}
                      activeValue={sortState.field}
                      activeDirection={sortState.direction}
                      defaultValue="default"
                      isOpen={openFilterSections.sort}
                      onToggle={() =>
                        setOpenFilterSections((prev) => ({ ...prev, sort: !prev.sort }))
                      }
                      onSelect={(field) => {
                        if (field === 'default') {
                          setSortState(DEFAULT_SORT_STATE);
                          setCurrentPage(1);
                          return;
                        }
                        handleToggleSort(field);
                      }}
                    />

                    {/* 7. Group Atlas By */}
                    <SalonAtlasFilterSection
                      layoutId="templates-atlas"
                      isVisible={viewMode === 'atlas'}
                      domainLabel="Category"
                      hasDateValues
                    />
                  </div>
                </div>
              </SalonAdaptiveFilterDrawer>

              {/* CENTER: Detached Toolbar + Templates Grid / Table / Atlas */}
              <div className="flex-1 min-w-0 flex flex-col lg:min-h-0 lg:overflow-y-clip overflow-x-visible gap-3">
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

                    <div className="max-w-full overflow-x-auto scrollbar-none">
                    <SalonSegmentedControl<CategoryTab>
                      layoutId="templates-category-tabs"
                      ariaLabel="Filter templates by category"
                      compact={filterController.isToolbarCompact || isAnyRightPanelOpen || undefined}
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
                    </div>

                    {filterController.showToolbarSearch && (
                      <SalonToolbarSearch
                        value={searchInput}
                        onChange={setSearchInput}
                        placeholder="Search templates"
                        compact={filterController.isSearchCompact}
                        ariaLabel="Search templates"
                        className="flex-1 min-w-0 max-w-[280px]"
                      />
                    )}
                  </div>

                  {/* Trailing: Pagination + Overflow Menu (Library, Sync, Migrate, View Toggle) + Primary CTA */}
                  <div className="flex items-center gap-1.5 shrink-0 ml-auto">
                    <SalonListPagination
                      totalItems={sortedTemplates.length}
                      currentPage={safePage}
                      pageSize={dynamicPageSize}
                      onPageChange={setCurrentPage}
                      onOpenAtlas={() => setViewMode('atlas')}
                      isAtlasMode={viewMode === 'atlas'}
                    />

                    <SalonToolbarOverflowMenu
                      hoverHighlightTone="default"
                      compact={
                        filterController.isToolbarCompact || isAnyRightPanelOpen || undefined
                      }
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
                          label: 'Clone WABAs',
                          title: 'Sync / Clone templates across connected WABAs',
                          icon: <ArrowRightLeft className="w-3.5 h-3.5 shrink-0" />,
                          onClick: () => {
                            void openMigrateDrawer();
                          },
                          hidden: !isAdminRole,
                          disabled: !tenant?.slug,
                        },
                      ]}
                      viewToggle={{
                        layoutId: 'templates-view-mode',
                        ariaLabel: 'Template view layout',
                        value: viewMode,
                        onChange: (next) => setViewMode(next as TemplateViewMode),
                        options: appendAtlasViewOption([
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
                        ]),
                      }}
                    />

                    <RoleGuard allowed={['TENANT_ADMIN', 'SUPER_ADMIN']}>
                      <SalonToolbarPrimaryButton
                        icon={<Plus className="w-3.5 h-3.5 shrink-0" />}
                        label="Create Template"
                        mobileLabel="Create"
                        compact={
                          filterController.isToolbarCompact || isAnyRightPanelOpen || undefined
                        }
                        disabled={!tenant?.slug}
                        onClick={handleOpenCreateModal}
                      />
                    </RoleGuard>
                  </div>
                </SalonToolbarBar>

                {/* Main Content Area: Empty State, Atlas View, Table View, or Grid View */}
                <div
                  ref={templatesCanvasRef}
                  data-salon-scroll-canvas="true"
                  className={`@container flex-1 min-w-0 min-h-0 ${
                    viewMode === 'table' && sortedTemplates.length > 0
                      ? 'flex flex-col overflow-hidden'
                      : `overflow-y-auto overscroll-contain scrollbar-none pb-2${
                          viewMode !== 'table' ? ' salon-grid-shadow-canvas' : ''
                        }`
                  }`}
                >
                  {isLoading && sortedTemplates.length === 0 ? (
                    <div className="h-full min-h-[240px] flex items-center justify-center">
                      <div className="flex items-center gap-2 text-xs font-medium text-slate-500 dark:text-zinc-400">
                        <RotateCw className="w-4 h-4 animate-spin text-teal-700 dark:text-teal-400" />
                        <span>Loading Meta templates</span>
                      </div>
                    </div>
                  ) : sortedTemplates.length === 0 ? (
                    <div className="flex flex-col items-center justify-center p-12 text-center rounded-2xl salon-tahoe-grid-card">
                      <FileText className="w-9 h-9 text-slate-400 dark:text-zinc-500 mb-2.5" />
                      <h2 className="text-sm font-semibold text-slate-800 dark:text-zinc-100">
                        No Meta Templates Found
                      </h2>
                      <p className="text-xs text-slate-500 dark:text-zinc-400 mt-1 max-w-sm">
                        Adjust category, status, language, header type, or quality filters, or
                        create a new template for Meta approval.
                      </p>
                      <div className="flex items-center gap-2 mt-4">
                        {(activeFilterCount > 0 || searchInput.trim() !== '') && (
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
                            onClick={handleOpenCreateModal}
                            className="h-8 px-3.5 rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 shadow-2xs transition cursor-pointer disabled:opacity-50"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            <span>Create Template</span>
                          </button>
                        </RoleGuard>
                      </div>
                    </div>
                  ) : viewMode === 'atlas' ? (
                    <SalonSemanticAtlas
                      layoutId="templates-atlas"
                      domainLabel="Category"
                      gridPageSize={dynamicPageSize}
                      items={atlasItems}
                      onSelectItem={(item, targetPage) => {
                        const target = sortedTemplates[item.index];
                        setCurrentPage(targetPage);
                        setViewMode('grid');
                        triggerAtlasPulse(item.id);
                        if (target) selectTemplate(target, true);
                      }}
                      onFocusGroup={(groupKey) => {
                        if (groupKey === 'Utility') setSelectedCategory('UTILITY');
                        else if (groupKey === 'Marketing') setSelectedCategory('MARKETING');
                        else if (groupKey === 'Auth') setSelectedCategory('AUTHENTICATION');
                        setCurrentPage(1);
                        setViewMode('grid');
                      }}
                      onExitAtlas={() => setViewMode('grid')}
                    />
                  ) : viewMode === 'table' ? (
                    /* ── TABLE VIEW (Sortable Desktop Table + <md Mobile Cards) ── */
                    <div className="h-fit max-h-full flex flex-col salon-tahoe-table-shell rounded-2xl overflow-hidden">
                      <div
                        ref={scrollRef}
                        onScroll={handleScrollUpdate}
                        data-scroll-top={hasScrollTop}
                        data-scroll-bottom={hasScrollBottom}
                        className="hidden lg:block overflow-x-auto overscroll-contain scrollbar-none flex-initial min-h-0 md:overflow-y-auto"
                      >
                        <table
                          data-tahoe-grid-table="true"
                          className="w-full text-left text-xs border-collapse"
                        >
                          <thead className="sticky top-0 z-10 backdrop-blur-sm">
                            <tr className="text-slate-500 dark:text-zinc-400 font-semibold text-[11px]">
                              <th className="py-2.5 px-3 text-center align-middle whitespace-nowrap">
                                <SalonSortableHeader
                                  label="Template"
                                  direction={
                                    sortState.field === 'name' ? sortState.direction : null
                                  }
                                  active={sortState.field === 'name'}
                                  onClick={() => handleToggleSort('name')}
                                />
                              </th>
                              <th className="hidden @[640px]:table-cell py-2.5 px-2.5 @[920px]:px-4 text-center align-middle whitespace-nowrap">
                                Category
                              </th>
                              <th className="hidden @[760px]:table-cell py-2.5 px-2.5 @[920px]:px-4 text-center align-middle whitespace-nowrap">
                                <SalonSortableHeader
                                  label="Language"
                                  direction={
                                    sortState.field === 'language' ? sortState.direction : null
                                  }
                                  active={sortState.field === 'language'}
                                  onClick={() => handleToggleSort('language')}
                                />
                              </th>
                              <th className="py-2.5 px-2.5 @[920px]:px-4 text-center align-middle whitespace-nowrap">
                                <SalonSortableHeader
                                  label="Status"
                                  direction={
                                    sortState.field === 'status' ? sortState.direction : null
                                  }
                                  active={sortState.field === 'status'}
                                  onClick={() => handleToggleSort('status')}
                                />
                              </th>
                              <th className="hidden @[880px]:table-cell py-2.5 px-2.5 @[920px]:px-4 text-center align-middle whitespace-nowrap">
                                <SalonSortableHeader
                                  label={
                                    <span className="inline-flex items-center gap-1">
                                      <IndianRupee className="w-3 h-3 shrink-0" />
                                      <span>Est. Fee</span>
                                    </span>
                                  }
                                  direction={
                                    sortState.field === 'fee' ? sortState.direction : null
                                  }
                                  active={sortState.field === 'fee'}
                                  onClick={() => handleToggleSort('fee')}
                                />
                              </th>
                              <th className="py-2.5 px-3 text-center align-middle whitespace-nowrap">
                                Actions
                              </th>
                            </tr>
                          </thead>
                          <tbody>
                            {paginatedTemplates.map((tpl) => {
                              const isSelected = selectedTemplateId === tpl._id;
                              const body = (tpl.components || []).find((c) => c.type === 'BODY');
                              const statusMeta = getStatusBentoMeta(tpl.status);
                              const qualityMeta = getQualityBentoMeta(tpl.qualityScore);
                              const catMeta = getCategoryVisualMeta(tpl.category);
                              const estimatedFee = getTemplateEstimatedFee(tpl.category);
                              const varCount = extractTemplateVariables(tpl).unifiedCount;

                              return (
                                <tr
                                  key={tpl._id}
                                  data-salon-selected={isSelected ? 'true' : undefined}
                                  onClick={() => selectTemplate(tpl, true)}
                                  className={`cursor-pointer ${
                                    isSelected ? 'salon-row-selected' : ''
                                  }`}
                                >
                                  <td className="py-2.5 px-3 text-left align-middle">
                                    <div className="min-w-0">
                                      <div className="font-semibold text-slate-900 dark:text-white break-words leading-snug">
                                        {tpl.displayName || tpl.name}
                                      </div>
                                      <div className="text-[11px] text-slate-500 dark:text-zinc-400 [overflow-wrap:anywhere] leading-snug mt-0.5 tabular-nums">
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
                                        <span>{varCount} vars</span>
                                        <span className="font-semibold text-slate-700 dark:text-zinc-200">
                                          {estimatedFee}
                                        </span>
                                      </div>
                                    </div>
                                  </td>

                                  <td className="hidden @[640px]:table-cell py-2.5 px-2.5 @[920px]:px-4 text-center align-middle whitespace-nowrap">
                                    <span className={catMeta.badgeClass}>{catMeta.label}</span>
                                  </td>

                                  <td className="hidden @[760px]:table-cell py-2.5 px-2.5 @[920px]:px-4 text-center align-middle text-slate-600 dark:text-zinc-300 font-medium tabular-nums whitespace-nowrap">
                                    {tpl.language}
                                  </td>

                                  <td className="py-2.5 px-2.5 @[920px]:px-4 text-center align-middle whitespace-nowrap">
                                    <div className="inline-flex items-center gap-1">
                                      <span className={statusMeta.badgeClass}>
                                        {statusMeta.label}
                                      </span>
                                      {normalizeQualityScore(tpl.qualityScore) !== 'UNKNOWN' && (
                                        <span className={qualityMeta.badgeClass}>
                                          {qualityMeta.label}
                                        </span>
                                      )}
                                    </div>
                                  </td>

                                  <td className="hidden @[880px]:table-cell py-2.5 px-2.5 @[920px]:px-4 text-center align-middle tabular-nums whitespace-nowrap">
                                    <div className="font-semibold text-slate-900 dark:text-zinc-100">
                                      {estimatedFee}
                                    </div>
                                    <div className="text-[10.5px] text-slate-500 dark:text-zinc-400">
                                      {varCount} vars
                                    </div>
                                  </td>

                                  <td
                                    className="py-2.5 px-3 text-center align-middle whitespace-nowrap"
                                    onClick={(e) => e.stopPropagation()}
                                  >
                                    <div className="inline-flex flex-nowrap items-center justify-center">
                                      {renderCardActions(tpl, isSelected, 'table')}
                                    </div>
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>

                      {/* <md Mobile Responsive Cards inside Table mode */}
                      <div
                        className={`${SALON_MOBILE_CARD_GRID_CLASS} p-2 min-h-0 overflow-y-auto scrollbar-none`}
                      >
                        {paginatedTemplates.map((tpl) => {
                          const isSelected = selectedTemplateId === tpl._id;
                          const body = (tpl.components || []).find((c) => c.type === 'BODY');
                          const statusMeta = getStatusBentoMeta(tpl.status);
                          const catMeta = getCategoryVisualMeta(tpl.category);
                          const estimatedFee = getTemplateEstimatedFee(tpl.category);
                          const varCount = extractTemplateVariables(tpl).unifiedCount;

                          return (
                            <div
                              key={tpl._id}
                              role="button"
                              tabIndex={0}
                              data-salon-selected={isSelected ? 'true' : undefined}
                              onClick={() => selectTemplate(tpl, true)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter' || e.key === ' ') {
                                  e.preventDefault();
                                  selectTemplate(tpl, true);
                                }
                              }}
                              className={`p-3 rounded-xl salon-tahoe-grid-card flex flex-col justify-between gap-2.5 cursor-pointer text-left ${
                                isSelected ? 'salon-card-selected' : ''
                              }`}
                            >
                              <div className="space-y-2 min-w-0">
                                <div className="flex items-start justify-between gap-2">
                                  <div className="min-w-0 flex-1">
                                    <div className="font-semibold text-xs text-slate-900 dark:text-white break-words leading-snug">
                                      {tpl.displayName || tpl.name}
                                    </div>
                                    <div className="text-[10.5px] text-slate-500 dark:text-zinc-400 break-all tabular-nums mt-0.5">
                                      {tpl.name} · {tpl.language}
                                    </div>
                                  </div>
                                  <div className="flex flex-col items-end gap-1 shrink-0">
                                    <span className={statusMeta.badgeClass}>
                                      {statusMeta.label}
                                    </span>
                                    <span className={catMeta.badgeClass}>{catMeta.label}</span>
                                  </div>
                                </div>

                                <div className="text-[11px] text-slate-700 dark:text-zinc-300 salon-tahoe-inset-well p-2 rounded-lg line-clamp-2 break-words">
                                  {renderFormattedCardBody(body?.text || '')}
                                </div>
                              </div>

                              <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-200/70 dark:border-white/[0.08] text-[11px] tabular-nums">
                                <div className="flex items-center gap-2 text-slate-500 dark:text-zinc-400">
                                  <span>{varCount} vars</span>
                                  <span className="font-semibold text-slate-800 dark:text-zinc-100">
                                    Est. {estimatedFee}
                                  </span>
                                </div>
                                {renderCardActions(tpl, isSelected, 'mobile')}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ) : (
                    /* ── GRID VIEW (SalonZoomCanvas + SALON_STANDARD_GRID_COLS_CLASS) ── */
                    <SalonZoomCanvas modeKey="templates-grid">
                      <div className={SALON_STANDARD_GRID_COLS_CLASS}>
                        {paginatedTemplates.map((tpl) => {
                          const isSelected = selectedTemplateId === tpl._id;
                          const body = (tpl.components || []).find((c) => c.type === 'BODY');
                          const statusMeta = getStatusBentoMeta(tpl.status);
                          const qualityMeta = getQualityBentoMeta(tpl.qualityScore);
                          const catMeta = getCategoryVisualMeta(tpl.category);
                          const estimatedFee = getTemplateEstimatedFee(tpl.category);
                          const isRejected = tpl.status === 'REJECTED';
                          const varCount = extractTemplateVariables(tpl).unifiedCount;

                          return (
                            <div
                              key={tpl._id}
                              role="button"
                              tabIndex={0}
                              data-salon-selected={isSelected ? 'true' : undefined}
                              onClick={() => selectTemplate(tpl, true)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter' || e.key === ' ') {
                                  e.preventDefault();
                                  selectTemplate(tpl, true);
                                }
                              }}
                              className={`h-full rounded-2xl p-3 flex flex-col justify-between gap-2.5 min-w-0 transition-[background-color,border-color,box-shadow,transform] duration-150 cursor-pointer text-left salon-tahoe-grid-card focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-900/25 dark:focus-visible:ring-white/30 ${
                                styles.cardWrapper
                              } ${isSelected ? 'salon-card-selected' : ''} ${
                                highlightedAtlasId === tpl._id ? 'salon-atlas-target-ring' : ''
                              }`}
                            >
                              <div className="space-y-2 min-w-0 flex-1">
                                {/* Card Header: Display Name + Status Pill */}
                                <div className="pb-2 border-b border-slate-200/70 dark:border-white/[0.08] flex items-start justify-between gap-2 min-w-0">
                                  <h3 className="font-semibold text-[13px] text-slate-900 dark:text-white leading-snug whitespace-normal break-words min-w-0 flex-1">
                                    {tpl.displayName || tpl.name}
                                  </h3>
                                  <span className={`shrink-0 mt-0.5 ${statusMeta.badgeClass}`}>
                                    {statusMeta.label}
                                  </span>
                                </div>

                                {/* Structured Metadata Lines */}
                                <div className="space-y-0.5 text-[11.5px] min-w-0">
                                  <div className="text-slate-700 dark:text-zinc-300 [overflow-wrap:anywhere] leading-snug">
                                    <span className="font-medium text-slate-500 dark:text-zinc-400">
                                      Template:{' '}
                                    </span>
                                    {tpl.name}
                                  </div>
                                  <div className="text-slate-700 dark:text-zinc-300 leading-snug">
                                    <span className="font-medium text-slate-500 dark:text-zinc-400">
                                      Category:{' '}
                                    </span>
                                    {catMeta.label}
                                  </div>
                                  <div className="text-slate-700 dark:text-zinc-300 leading-snug tabular-nums">
                                    <span className="font-medium text-slate-500 dark:text-zinc-400">
                                      Language:{' '}
                                    </span>
                                    {formatTemplateCardLanguage(tpl.language)}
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

                                {/* Body Preview Well (padding on wrapper prevents line-clamp ascender slicing) */}
                                <div className="salon-tahoe-inset-well p-2.5 rounded-xl">
                                  <p className="text-xs text-slate-700 dark:text-zinc-300 leading-relaxed font-sans line-clamp-4 break-words m-0">
                                    {renderFormattedCardBody(body?.text || '')}
                                  </p>
                                </div>

                                {/* Vars, Estimated Fee & Quality */}
                                <div className="flex items-center justify-between gap-2 text-[11.5px] text-slate-500 dark:text-zinc-400 tabular-nums pt-0.5">
                                  <div className="flex items-center gap-2.5 min-w-0">
                                    <span>{varCount} vars</span>
                                    <span>
                                      Est.{' '}
                                      <strong className="text-slate-800 dark:text-zinc-100 font-semibold">
                                        {estimatedFee}
                                      </strong>
                                    </span>
                                  </div>
                                  {tpl.qualityScore && tpl.qualityScore !== 'UNKNOWN' && (
                                    <span className={qualityMeta.badgeClass}>
                                      {qualityMeta.label}
                                    </span>
                                  )}
                                </div>
                              </div>

                              {/* Card Footer: Equal-Width Curved-Corner Action Row */}
                              <div className="mt-auto pt-2 border-t border-slate-200/70 dark:border-white/[0.08]">
                                {renderCardActions(tpl, isSelected, 'grid')}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </SalonZoomCanvas>
                  )}
                </div>
              </div>

              {/* RIGHT 1: Complete 3-Tab Viewing Drawer (`SalonSplitInspector surface="slate" size="wide"`) */}
              <SalonSplitInspector
                isOpen={isPreviewOpen && !isDispatchModalOpen && !isMigrateModalOpen}
                panelKey={activeTemplate?._id || 'empty-preview'}
                onClose={() => setIsPreviewOpen(false)}
                ariaLabel="Template Preview, Details and Parameter Simulator"
                surface="slate"
                size="wide"
                heightClassName="h-full max-h-full"
                workspaceId="templates-workspace"
              >
                <div className="flex flex-col flex-1 h-full min-h-0 overflow-hidden">
                  {/* Inspector Header + Curved-Cornered Rectangular Tab Control */}
                  <div className="px-4 pt-3.5 pb-2 space-y-2 shrink-0">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <h2 className="text-[15px] font-bold tracking-tight text-slate-900 dark:text-white break-words leading-snug">
                            {activeTemplate?.displayName ||
                              activeTemplate?.name ||
                              'Template Preview'}
                          </h2>
                          {activeTemplate && (
                            <span className={getStatusBentoMeta(activeTemplate.status).badgeClass}>
                              {getStatusBentoMeta(activeTemplate.status).label}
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

                    {/* Curved-cornered rectangular Tab Segmented Control: Template | Open Window | Details | Params (N) */}
                    <div className="max-w-full overflow-x-auto scrollbar-none">
                    <SalonSegmentedControl<InspectorTab>
                      layoutId="templates-simulator-tabs"
                      ariaLabel="Template inspector view"
                      compact={false}
                      shape="rect"
                      equalWidth={false}
                      className="w-max min-w-full justify-between"
                      buttonClassName="px-2 text-[11px] whitespace-nowrap"
                      value={simulatorTab}
                      onChange={setSimulatorTab}
                      options={[
                        { value: 'preview', label: 'Template' },
                        { value: 'open_window', label: 'Open Window' },
                        { value: 'details', label: 'Details' },
                        {
                          value: 'parameters',
                          label: `Params (${activeVarSummary.unifiedCount})`,
                        },
                      ]}
                    />
                    </div>
                  </div>

                  {/* Inspector Body */}
                  {simulatorTab === 'preview' || simulatorTab === 'open_window' ? (
                    <WhatsAppThreadPreview
                      isDarkMode={isDarkMode}
                      businessName={tenant?.name || verticalProfile.defaultOrgFallback}
                      subtitle={
                        simulatorTab === 'open_window'
                          ? '24h Open Window Plain Text Menu'
                          : 'Official Business Account'
                      }
                      headerFormat={
                        simulatorTab === 'open_window'
                          ? 'NONE'
                          : headerComp?.format || activeTemplate?.headerType
                      }
                      headerText={
                        simulatorTab === 'open_window' || !activeTemplate
                          ? undefined
                          : getEffectiveHeaderType(activeTemplate) === 'LOCATION'
                          ? headerComp?.text || 'Shared Business Location'
                          : renderBubbleHeaderText() || headerComp?.text
                      }
                      mediaHeaderUrl={
                        simulatorTab === 'open_window'
                          ? undefined
                          : isPreviewableHttpUrl(activeHeaderMediaRef)
                          ? activeHeaderMediaRef
                          : undefined
                      }
                      bodyContent={
                        simulatorTab === 'open_window' ? (
                          <span className="whitespace-pre-wrap">{renderOpenWindowPlainPreview()}</span>
                        ) : (
                          <div className="space-y-2">
                            {activeTemplate &&
                              getEffectiveHeaderType(activeTemplate) === 'LOCATION' && (
                                <div className="inline-flex items-center gap-1.5 px-2 py-1 rounded-lg bg-emerald-500/12 border border-emerald-600/20 text-[10.5px] font-semibold text-emerald-900 dark:text-emerald-200">
                                  <MapPin className="w-3 h-3 shrink-0" />
                                  <span>Location Header</span>
                                </div>
                              )}

                            {activeHeaderMediaRef && !isPreviewableHttpUrl(activeHeaderMediaRef) && (
                              <div className="inline-flex items-center gap-1.5 px-2 py-1 rounded-lg bg-slate-900/[0.06] dark:bg-white/[0.1] text-[10px] font-medium text-slate-700 dark:text-zinc-200 max-w-full truncate">
                                <span>Handle: {activeHeaderMediaRef}</span>
                              </div>
                            )}

                            {ltoComp?.limited_time_offer?.text && (
                              <div className="flex items-center justify-between gap-2 px-2.5 py-1 rounded-lg bg-amber-500/18 border border-amber-500/30 text-amber-900 dark:text-amber-200 text-[10.5px] font-semibold">
                                <span className="inline-flex items-center gap-1 truncate">
                                  <Tag className="w-3 h-3 shrink-0" />
                                  <span className="truncate">
                                    {ltoComp.limited_time_offer.text}
                                  </span>
                                </span>
                                {ltoComp.limited_time_offer.has_expiration && (
                                  <span className="inline-flex items-center gap-0.5 text-[10px] shrink-0">
                                    <Clock className="w-2.5 h-2.5" />
                                    <span>Limited</span>
                                  </span>
                                )}
                              </div>
                            )}

                            <div>{renderBubbleBody()}</div>

                            {activeTemplate?.category === 'AUTHENTICATION' && (
                              <div className="pt-1 border-t border-black/8 dark:border-white/10 space-y-0.5 text-[10.5px] text-slate-600 dark:text-zinc-300">
                                {bodyComp?.add_security_recommendation && (
                                  <div className="flex items-center gap-1 font-medium">
                                    <ShieldCheck className="w-3 h-3 text-indigo-600 dark:text-indigo-300 shrink-0" />
                                    <span>Security disclaimer included</span>
                                  </div>
                                )}
                                {footerComp?.code_expiration_minutes && (
                                  <div className="tabular-nums opacity-85">
                                    Expires in {footerComp.code_expiration_minutes} min
                                  </div>
                                )}
                              </div>
                            )}

                            {carouselComp?.cards && carouselComp.cards.length > 0 && (
                              <div className="pt-1 space-y-1">
                                <div className="text-[11px] font-semibold text-slate-500 dark:text-zinc-400 flex items-center gap-1">
                                  <Layers className="w-3 h-3 shrink-0" />
                                  <span>Carousel ({carouselComp.cards.length} cards)</span>
                                </div>
                                <div className="flex gap-1.5 overflow-x-auto pb-0.5 scrollbar-none">
                                  {carouselComp.cards.map((card, cIdx) => {
                                    const cComps = Array.isArray(card.components)
                                      ? card.components
                                      : [];
                                    const cBody = cComps.find((c) => c.type === 'BODY') as
                                      | { text?: string }
                                      | undefined;
                                    const cBtns = cComps.find((c) => c.type === 'BUTTONS') as
                                      | { buttons?: Array<{ text?: string }> }
                                      | undefined;
                                    return (
                                      <div
                                        key={cIdx}
                                        className="w-[136px] shrink-0 rounded-lg bg-white/85 dark:bg-black/25 border border-black/10 dark:border-white/10 p-1.5 space-y-1"
                                      >
                                        <div className="text-[10.5px] font-semibold text-slate-500 dark:text-zinc-400">
                                          Card {cIdx + 1}
                                        </div>
                                        <div className="text-[11px] text-slate-800 dark:text-zinc-100 line-clamp-2 leading-tight">
                                          {cBody?.text || 'Carousel card'}
                                        </div>
                                        <div className="text-[11px] font-semibold text-[#008069] dark:text-emerald-300 truncate pt-0.5 border-t border-black/5 dark:border-white/10">
                                          {cBtns?.buttons?.[0]?.text || 'View'}
                                        </div>
                                      </div>
                                    );
                                  })}
                                </div>
                              </div>
                            )}
                          </div>
                        )
                      }
                      footerText={
                        simulatorTab === 'open_window'
                          ? undefined
                          : footerComp?.text ||
                            (footerComp?.code_expiration_minutes
                              ? `Expires in ${footerComp.code_expiration_minutes} min`
                              : undefined)
                      }
                      buttons={simulatorTab === 'open_window' ? [] : buttonsComp?.buttons}
                      onButtonClick={(btn, idx) => {
                        if (btn.type === 'COPY_CODE') {
                          void handleCopyCodeAction(
                            buttonVariableValues[idx] || variableValues['{{1}}'] || '849201'
                          );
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
                        activeTemplate && activeVarSummary.unifiedCount > 0 ? (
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
                                  Test Params ({activeVarSummary.unifiedCount})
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
                                          onClick={() => void copyMergeToken(varKey)}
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
                  ) : simulatorTab === 'details' ? (
                    /* ── TAB 2: COMPLETE DETAILS & META INSPECTOR ── */
                    <div
                      className="flex-1 p-3.5 overflow-y-auto overscroll-contain scrollbar-none min-h-0 space-y-3"
                    >
                      {!activeTemplate ? (
                        <div className="p-6 text-center text-xs text-slate-500 dark:text-zinc-400">
                          Select a template to inspect its Meta metadata and component breakdown.
                        </div>
                      ) : (
                        <>
                          {activeTemplate.rejectionReason && (
                            <div className="p-3 rounded-2xl bg-rose-500/12 border border-rose-500/30 text-rose-800 dark:text-rose-200 text-xs space-y-1">
                              <div className="font-semibold flex items-center gap-1.5">
                                <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                                <span>Meta Rejection Reason</span>
                              </div>
                              <p className="text-[11.5px] leading-relaxed break-words">
                                {activeTemplate.rejectionReason}
                              </p>
                            </div>
                          )}

                          {activeTemplate.metaSubmissionError && (
                            <div className="p-3 rounded-2xl bg-rose-500/10 border border-rose-500/25 text-rose-800 dark:text-rose-200 text-xs space-y-1">
                              <div className="font-semibold">Submission Error</div>
                              <p className="text-[11.5px] leading-relaxed break-words">
                                {activeTemplate.metaSubmissionError}
                              </p>
                            </div>
                          )}

                          {activeTemplate.categoryWarning && (
                            <div className="p-3 rounded-2xl bg-amber-500/10 border border-amber-500/25 text-amber-900 dark:text-amber-200 text-xs space-y-1">
                              <div className="font-semibold">Category Notice</div>
                              <p className="text-[11.5px] leading-relaxed break-words">
                                {activeTemplate.categoryWarning}
                              </p>
                            </div>
                          )}

                          <SalonInspectorOverviewCard title="Template Identity & Status">
                            <SalonInspectorKvRow
                              label="Display Name"
                              value={activeTemplate.displayName}
                              emphasis
                            />
                            <SalonInspectorKvRow
                              label="Identifier (name)"
                              value={<span className="font-mono text-[11px]">{activeTemplate.name}</span>}
                            />
                            <SalonInspectorKvRow
                              label="Language"
                              value={activeTemplate.language}
                              tabular
                            />
                            <SalonInspectorKvRow
                              label="Approval Status"
                              value={
                                <span className={getStatusBentoMeta(activeTemplate.status).badgeClass}>
                                  {getStatusBentoMeta(activeTemplate.status).label}
                                </span>
                              }
                            />
                            <SalonInspectorKvRow
                              label="Quality Score"
                              value={
                                <span
                                  className={getQualityBentoMeta(activeTemplate.qualityScore).badgeClass}
                                >
                                  {getQualityBentoMeta(activeTemplate.qualityScore).label}
                                </span>
                              }
                            />
                            <SalonInspectorKvRow
                              label="Est. Meta Fee"
                              value={getTemplateEstimatedFee(activeTemplate.category)}
                              tabular
                            />
                            <SalonInspectorKvRow
                              label="System Workflow"
                              value={activeTemplate.isFixedSystemTemplate ? 'Yes (Locked)' : 'No'}
                            />
                            <SalonInspectorKvRow
                              label="Workflow Key"
                              value={activeTemplate.workflowKey || null}
                            />
                            <SalonInspectorKvRow
                              label="Rejection Reason"
                              value={
                                activeTemplate.rejectionReason ? (
                                  <span className="font-semibold text-rose-700 dark:text-rose-400">
                                    {activeTemplate.rejectionReason}
                                  </span>
                                ) : null
                              }
                            />
                          </SalonInspectorOverviewCard>

                          <SalonInspectorOverviewCard title="Category Classification">
                            <SalonInspectorKvRow
                              label="Active Category"
                              value={activeTemplate.category}
                            />
                            <SalonInspectorKvRow
                              label="Requested Category"
                              value={activeTemplate.requestedCategory}
                            />
                            <SalonInspectorKvRow
                              label="Previous Category"
                              value={activeTemplate.previousCategory}
                            />
                            <SalonInspectorKvRow
                              label="Detected Intent"
                              value={activeTemplate.detectedIntentCategory}
                            />
                            <SalonInspectorKvRow
                              label="Category Auto-Adjusted"
                              value={activeTemplate.categoryAutoAdjusted ? 'Yes' : 'No'}
                            />
                          </SalonInspectorOverviewCard>

                          <SalonInspectorOverviewCard title="Meta Cloud Sync & Library">
                            <SalonInspectorKvRow
                              label="Submission Status"
                              value={
                                <span
                                  className={
                                    getSubmissionBentoMeta(activeTemplate.metaSubmissionStatus)
                                      .badgeClass
                                  }
                                >
                                  {
                                    getSubmissionBentoMeta(activeTemplate.metaSubmissionStatus)
                                      .label
                                  }
                                </span>
                              }
                            />
                            <SalonInspectorKvRow
                              label="Meta Submitted At"
                              value={formatDateTimeDisplay(activeTemplate.metaSubmittedAt)}
                              tabular
                            />
                            <SalonInspectorKvRow
                              label="WABA ID"
                              value={activeTemplate.wabaId}
                              tabular
                            />
                            <SalonInspectorKvRow
                              label="Meta Template ID"
                              value={activeTemplate.metaTemplateId}
                              tabular
                            />
                            <SalonInspectorKvRow
                              label="Library Template Name"
                              value={activeTemplate.libraryTemplateName}
                            />
                            <SalonInspectorKvRow
                              label="Library Pack"
                              value={activeTemplate.libraryPack}
                            />
                            <SalonInspectorKvRow
                              label="Last Synced"
                              value={formatDateTimeDisplay(activeTemplate.syncedAt)}
                              tabular
                            />
                            <SalonInspectorKvRow
                              label="Created At"
                              value={formatDateTimeDisplay(activeTemplate.createdAt)}
                              tabular
                            />
                            <SalonInspectorKvRow
                              label="Updated At"
                              value={formatDateTimeDisplay(activeTemplate.updatedAt)}
                              tabular
                            />
                          </SalonInspectorOverviewCard>

                          <SalonInspectorOverviewCard title="Header, OTP & Rich Components">
                            <SalonInspectorKvRow
                              label="Header Type"
                              value={getEffectiveHeaderType(activeTemplate)}
                            />
                            <SalonInspectorKvRow
                              label="Media Header URL / Handle"
                              value={activeHeaderMediaRef || null}
                            />
                            <SalonInspectorKvRow
                              label="Body Variables"
                              value={`${activeVarSummary.unifiedCount} variable${
                                activeVarSummary.unifiedCount === 1 ? '' : 's'
                              }`}
                              tabular
                            />
                            <SalonInspectorKvRow
                              label="Footer Text"
                              value={footerComp?.text || null}
                            />
                            <SalonInspectorKvRow
                              label="Buttons"
                              value={`${buttonsComp?.buttons?.length ?? 0} button${
                                (buttonsComp?.buttons?.length ?? 0) === 1 ? '' : 's'
                              }`}
                              tabular
                            />
                            <SalonInspectorKvRow
                              label="Limited-Time Offer"
                              value={
                                ltoComp?.limited_time_offer
                                  ? `${ltoComp.limited_time_offer.text} (${
                                      ltoComp.limited_time_offer.has_expiration
                                        ? 'Countdown On'
                                        : 'No Countdown'
                                    })`
                                  : null
                              }
                            />
                            <SalonInspectorKvRow
                              label="Auth Security Notice"
                              value={
                                activeTemplate.category === 'AUTHENTICATION'
                                  ? bodyComp?.add_security_recommendation
                                    ? 'Included'
                                    : 'Omitted'
                                  : null
                              }
                            />
                            <SalonInspectorKvRow
                              label="OTP Expiry Minutes"
                              value={
                                footerComp?.code_expiration_minutes
                                  ? `${footerComp.code_expiration_minutes} min`
                                  : null
                              }
                              tabular
                            />
                            <SalonInspectorKvRow
                              label="Carousel Cards"
                              value={
                                carouselComp?.cards?.length
                                  ? `${carouselComp.cards.length} cards`
                                  : null
                              }
                              tabular
                            />
                          </SalonInspectorOverviewCard>

                          {carouselComp?.cards && carouselComp.cards.length > 0 && (
                            <div className="rounded-2xl bg-white/80 dark:bg-white/[0.05] border border-slate-200/80 dark:border-white/10 p-3 space-y-2 text-xs">
                              <div className="text-[11.5px] font-semibold text-slate-600 dark:text-zinc-300">
                                Carousel Cards Summary ({carouselComp.cards.length})
                              </div>
                              {carouselComp.cards.map((card, cIdx) => {
                                const comps = Array.isArray(card.components) ? card.components : [];
                                const cHeader = comps.find((c) => c.type === 'HEADER') as
                                  | { format?: string; example?: { header_handle?: string[] } }
                                  | undefined;
                                const cBody = comps.find((c) => c.type === 'BODY') as
                                  | { text?: string }
                                  | undefined;
                                const cBtns = comps.find((c) => c.type === 'BUTTONS') as
                                  | { buttons?: Array<{ type?: string; text?: string; url?: string }> }
                                  | undefined;
                                return (
                                  <div
                                    key={cIdx}
                                    className="p-2 rounded-xl salon-tahoe-inset-well space-y-1 text-[11px]"
                                  >
                                    <div className="font-semibold text-slate-800 dark:text-zinc-200">
                                      Card #{cIdx + 1} · {cHeader?.format || 'IMAGE'}
                                    </div>
                                    {cHeader?.example?.header_handle?.[0] && (
                                      <div className="text-slate-500 dark:text-zinc-400 break-all">
                                        Media: {cHeader.example.header_handle[0]}
                                      </div>
                                    )}
                                    <div className="text-slate-700 dark:text-zinc-300">
                                      {cBody?.text || '—'}
                                    </div>
                                    {(cBtns?.buttons || []).map((b, bIdx) => (
                                      <div
                                        key={bIdx}
                                        className="text-slate-700 dark:text-zinc-200 font-medium break-all"
                                      >
                                        CTA ({b.type}): {b.text}
                                        {b.url ? ` → ${b.url}` : ''}
                                      </div>
                                    ))}
                                  </div>
                                );
                              })}
                            </div>
                          )}

                          {buttonsComp?.buttons && buttonsComp.buttons.length > 0 && (
                            <div className="rounded-2xl bg-white/80 dark:bg-white/[0.05] border border-slate-200/80 dark:border-white/10 p-3 space-y-2 text-xs">
                              <div className="text-[11.5px] font-semibold text-slate-600 dark:text-zinc-300">
                                Buttons ({buttonsComp.buttons.length})
                              </div>
                              {buttonsComp.buttons.map((b, idx) => (
                                <div
                                  key={idx}
                                  className="p-2 rounded-xl salon-tahoe-inset-well space-y-0.5 text-[11px]"
                                >
                                  <div className="font-semibold text-slate-800 dark:text-zinc-200">
                                    #{idx + 1} {b.type} · {b.text || '—'}
                                  </div>
                                  {b.url && (
                                    <div className="text-slate-600 dark:text-zinc-300 break-all">
                                      URL: {b.url}
                                    </div>
                                  )}
                                  {b.phone_number && (
                                    <div className="text-slate-600 dark:text-zinc-300 tabular-nums">
                                      Phone: {b.phone_number}
                                    </div>
                                  )}
                                  {b.flow_id && (
                                    <div className="text-slate-600 dark:text-zinc-300 tabular-nums">
                                      Flow ID: {b.flow_id}
                                    </div>
                                  )}
                                  {b.example && b.example.length > 0 && (
                                    <div className="text-slate-500 dark:text-zinc-400 break-all">
                                      Example: {b.example.join(', ')}
                                    </div>
                                  )}
                                </div>
                              ))}
                            </div>
                          )}

                          {activeTemplate.interactiveOptions &&
                            activeTemplate.interactiveOptions.length > 0 && (
                              <div className="rounded-2xl bg-white/80 dark:bg-white/[0.05] border border-slate-200/80 dark:border-white/10 p-3 space-y-2 text-xs">
                                <div className="text-[11.5px] font-semibold text-slate-600 dark:text-zinc-300">
                                  Open-Window Interactive Options (
                                  {activeTemplate.interactiveOptions.length})
                                </div>
                                {activeTemplate.interactiveOptions.map((opt, idx) => (
                                  <div
                                    key={idx}
                                    className="p-2 rounded-xl salon-tahoe-inset-well text-[11px] space-y-0.5"
                                  >
                                    <div className="font-semibold text-slate-800 dark:text-zinc-200">
                                      {opt.index > 0 ? `#${opt.index} ` : ''}
                                      {opt.type} · {opt.label}
                                    </div>
                                    <div className="text-slate-500 dark:text-zinc-400 break-all">
                                      actionId: {opt.actionId}
                                      {opt.url ? ` · url: ${opt.url}` : ''}
                                      {opt.phoneNumber ? ` · phone: ${opt.phoneNumber}` : ''}
                                    </div>
                                  </div>
                                ))}
                              </div>
                            )}
                        </>
                      )}
                    </div>
                  ) : (
                    /* ── TAB 3: PARAMETERS TEST BENCH ── */
                    <div
                      className="flex-1 p-4 overflow-y-auto overscroll-contain scrollbar-none flex flex-col justify-between min-h-0 space-y-4"
                    >
                      <div className="space-y-3.5">
                        <div className="flex items-center justify-between gap-2">
                          <h3 className="font-semibold text-xs text-slate-900 dark:text-white">
                            Dynamic Parameters Test Bench
                          </h3>
                          <span className="text-[11px] text-slate-500 dark:text-zinc-400 tabular-nums">
                            {activeVarSummary.unifiedCount} parameter
                            {activeVarSummary.unifiedCount !== 1 ? 's' : ''}
                          </span>
                        </div>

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

                        {activeVarSummary.unifiedCount === 0 ? (
                          <div className="p-3 rounded-xl bg-white/70 dark:bg-white/[0.04] border border-slate-200/75 dark:border-white/10 text-xs text-slate-500 dark:text-zinc-400">
                            This template does not contain dynamic variables.
                          </div>
                        ) : (
                          <div className="space-y-2.5 pt-0.5">
                            {Object.keys(headerVariableValues).map((hKey) => (
                              <div key={`h-${hKey}`} className="space-y-1">
                                <span className="text-xs font-medium text-slate-700 dark:text-zinc-300 tabular-nums block">
                                  Header {hKey}
                                </span>
                                <input
                                  type="text"
                                  value={headerVariableValues[hKey]}
                                  onChange={(e) =>
                                    setHeaderVariableValues({
                                      ...headerVariableValues,
                                      [hKey]: e.target.value,
                                    })
                                  }
                                  className="w-full px-3 py-1.5 text-xs bg-white dark:bg-white/[0.06] border border-slate-200/90 dark:border-white/12 rounded-xl text-slate-900 dark:text-white outline-none focus:border-slate-400 dark:focus:border-white/30 transition font-medium"
                                />
                              </div>
                            ))}

                            {Object.keys(variableValues).map((varKey) => (
                              <div key={varKey} className="space-y-1">
                                <div className="flex items-center justify-between text-xs">
                                  <span className="font-medium text-slate-700 dark:text-zinc-300 tabular-nums">
                                    Body Placeholder {varKey}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => void copyMergeToken(varKey)}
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
                                    setVariableValues({
                                      ...variableValues,
                                      [varKey]: e.target.value,
                                    })
                                  }
                                  className="w-full px-3 py-1.5 text-xs bg-white dark:bg-white/[0.06] border border-slate-200/90 dark:border-white/12 rounded-xl text-slate-900 dark:text-white outline-none focus:border-slate-400 dark:focus:border-white/30 transition font-medium"
                                />
                              </div>
                            ))}

                            {activeVarSummary.dynamicButtons.map((db) => (
                              <div key={`b-${db.index}`} className="space-y-1">
                                <span className="text-xs font-medium text-slate-700 dark:text-zinc-300 block">
                                  {db.subType === 'copy_code'
                                    ? `Copy Code (${db.label})`
                                    : `URL Param (${db.label})`}
                                </span>
                                <input
                                  type="text"
                                  value={buttonVariableValues[db.index] || ''}
                                  onChange={(e) =>
                                    setButtonVariableValues({
                                      ...buttonVariableValues,
                                      [db.index]: e.target.value,
                                    })
                                  }
                                  className="w-full px-3 py-1.5 text-xs bg-white dark:bg-white/[0.06] border border-slate-200/90 dark:border-white/12 rounded-xl text-slate-900 dark:text-white outline-none focus:border-slate-400 dark:focus:border-white/30 transition font-medium"
                                />
                              </div>
                            ))}
                          </div>
                        )}
                      </div>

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

                  {/* Inspector Footer */}
                  <div className="px-4 py-3 flex items-center justify-between gap-2 shrink-0 !bg-transparent !border-t-0">
                    <button
                      type="button"
                      onClick={() => {
                        if (activeTemplate) onSelectForBroadcast(activeTemplate.name);
                      }}
                      disabled={!activeTemplate || activeTemplate.status !== 'APPROVED'}
                      className="h-8 px-3 rounded-xl border border-slate-200/85 dark:border-white/12 bg-white/80 dark:bg-white/[0.05] text-xs font-semibold text-slate-700 dark:text-zinc-200 hover:bg-slate-100 dark:hover:bg-white/10 transition disabled:opacity-40 cursor-pointer whitespace-nowrap shrink-0"
                    >
                      Use in Broadcast
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        if (!activeTemplate) return;
                        if (isOfflineFallback || activeTemplate._id.startsWith('mock_tpl_')) {
                          showNotice(
                            'Offline sample templates cannot be dispatched. Sync with Meta first.',
                            'warning'
                          );
                          return;
                        }
                        setIsMigrateModalOpen(false);
                        setIsDispatchModalOpen(true);
                      }}
                      disabled={!activeTemplate || activeTemplate.status !== 'APPROVED'}
                      className="h-8 px-3.5 rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 shadow-2xs transition cursor-pointer disabled:opacity-40 whitespace-nowrap shrink-0"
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

              {/* RIGHT 2: Dispatch Inspector */}
              <DispatchTemplateModal
                presentation="inspector"
                workspaceId="templates-workspace"
                isOpen={isDispatchModalOpen}
                tenant={tenant}
                templates={approvedTemplates}
                defaultTemplate={activeTemplate}
                activeCustomer={activeCustomer}
                onSelectedTemplateChange={(tpl) => {
                  if (tpl) setActiveTemplate(tpl as ExtendedMetaTemplate);
                }}
                onClose={() => setIsDispatchModalOpen(false)}
                onSuccess={() => {
                  onRefreshWallet();
                  window.dispatchEvent(new CustomEvent('tharo:metadata_updated'));
                }}
              />

              {/* RIGHT 3: WABA Template Migration Drawer (`SalonSplitInspector` + `SalonPagedForm`) */}
              <SalonSplitInspector
                isOpen={isMigrateModalOpen}
                panelKey="waba-migration-drawer"
                onClose={() => setIsMigrateModalOpen(false)}
                ariaLabel="Migrate Templates Between WABAs"
                surface="slate"
                size="wide"
                heightClassName="h-full max-h-full"
                workspaceId="templates-workspace"
              >
                <div className="flex flex-col flex-initial min-h-0 max-h-full overflow-hidden">
                  <div className="px-4 pt-3.5 pb-2 flex items-center justify-between gap-2 shrink-0">
                    <div className="min-w-0">
                      <h3 className="text-[13.5px] font-semibold text-slate-900 dark:text-white leading-tight whitespace-normal break-words">
                        Sync / Clone Templates Across WABAs
                      </h3>
                      <p className="text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5 whitespace-normal break-words">
                        Clone &amp; resubmit approved templates across selected or all connected WABAs
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setIsMigrateModalOpen(false)}
                      aria-label="Close"
                      className="tahoe-touch-target w-9 h-9 lg:w-8 lg:h-8 rounded-xl inline-flex items-center justify-center text-slate-500 hover:text-slate-900 dark:text-zinc-400 dark:hover:text-white hover:bg-slate-900/[0.06] dark:hover:bg-white/10 transition cursor-pointer shrink-0"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  <SalonPagedForm
                    blocks={migrateFormBlocks}
                    resetKey={`waba-migrate-${migrateChannels.length}`}
                    onSubmit={handleRunWabaMigration}
                    onCancel={() => setIsMigrateModalOpen(false)}
                    submitLabel={resolvedTargetWaba === '__all__' ? 'Clone Across All WABAs' : 'Clone Across WABAs'}
                    submittingLabel="Cloning"
                    isSubmitting={isMigratingWaba}
                    submitDisabled={!hasValidCloneTarget}
                    submitIcon={<ArrowRightLeft className="w-3.5 h-3.5 shrink-0" />}
                    footerClassName="!bg-transparent !border-t-0"
                    topBanner={
                      migrateChannelsError || migrateErrorMsg ? (
                        <div className="space-y-1.5">
                          {migrateChannelsError && (
                            <div className="px-3 py-2 rounded-xl bg-amber-500/10 border border-amber-500/25 text-amber-900 dark:text-amber-200 text-[11.5px] font-medium flex items-center gap-2">
                              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                              <span>{migrateChannelsError}</span>
                            </div>
                          )}
                          {migrateErrorMsg && (
                            <div className="px-3 py-2 rounded-xl bg-rose-500/10 border border-rose-500/25 text-rose-800 dark:text-rose-200 text-[11.5px] font-medium flex items-center gap-2">
                              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                              <span>{migrateErrorMsg}</span>
                            </div>
                          )}
                        </div>
                      ) : undefined
                    }
                  />
                </div>
              </SalonSplitInspector>
            </div>
          </div>

        {/* Create / Clone / Edit Template Tahoe Floating Glass Sheet */}
        {isCreateModalOpen && tenant?.slug && (
          <CreateTemplateModal
            presentation="modal"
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
        {typeof document !== 'undefined' &&
          createPortal(
            <AnimatePresence>
              {isLibraryModalOpen && (
                <div
                  data-salon-mobile-modal="true"
                  className="fixed inset-0 z-[120] flex items-center justify-center p-2.5 sm:p-5 bg-black/[0.20] dark:bg-black/[0.38]"
                  onClick={(e) => {
                    if (e.target === e.currentTarget) setIsLibraryModalOpen(false);
                  }}
                >
                  <motion.div
                    role="dialog"
                    aria-modal="true"
                    aria-labelledby="template-library-sheet-title"
                    initial={{ opacity: 0, scale: 0.985, y: 6 }}
                    animate={{ opacity: 1, scale: 1, y: 0 }}
                    exit={{ opacity: 0, scale: 0.985, y: 6 }}
                    transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
                    className="relative w-full max-w-[940px] max-h-[calc(100dvh-env(safe-area-inset-top)-max(1.25rem,env(safe-area-inset-bottom))-1rem)] lg:max-h-[min(86dvh,760px)] flex flex-col rounded-[22px] sm:rounded-[24px] salon-liquid-glass overflow-hidden pb-[max(0.5rem,env(safe-area-inset-bottom))] lg:pb-0"
                  >
                    {/* Sheet Header */}
                    <div className="px-4 sm:px-6 py-3.5 sm:py-4 border-b border-slate-200/75 dark:border-white/10 flex flex-wrap items-center justify-between gap-2.5 sm:gap-3 shrink-0">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-9 h-9 rounded-[10px] bg-teal-700 dark:bg-teal-600 text-white flex items-center justify-center shadow-2xs shrink-0">
                      <BookOpen className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <h3
                        id="template-library-sheet-title"
                        className="font-semibold text-base text-slate-900 dark:text-white leading-tight truncate"
                      >
                        {libraryTitle}
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5 truncate">
                        Pre-built Meta-compliant workflows with dual plain-text numbered menus
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      disabled={installingLibraryKey !== null || !tenant?.slug}
                      onClick={() => void handleInstallLibraryItem({ pack: 'salon_core' })}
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
                      className="tahoe-touch-target w-9 h-9 lg:h-8 lg:w-8 rounded-xl inline-flex items-center justify-center text-slate-500 hover:text-slate-900 dark:text-zinc-400 dark:hover:text-white hover:bg-slate-900/[0.06] dark:hover:bg-white/10 transition cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                    {/* Pack Filter & Search */}
                    <div className="px-4 sm:px-6 py-2.5 border-b border-slate-200/70 dark:border-white/10 flex flex-wrap items-center justify-between gap-2.5 shrink-0">
                      <div className="max-w-full overflow-x-auto scrollbar-none">
                        <SalonSegmentedControl<string>
                          layoutId="template-library-pack-tabs"
                          ariaLabel="Filter library packs"
                          compact={false}
                          equalWidth={false}
                          className="w-fit"
                          buttonClassName="px-2.5 text-[11.5px] whitespace-nowrap"
                          value={libraryPackFilter}
                          onChange={setLibraryPackFilter}
                          options={libraryPackTabs}
                        />
                      </div>

                  <div className="flex items-center gap-2.5 flex-1 justify-end min-w-[200px]">
                    <SalonToolbarSearch
                      value={librarySearchInput}
                      onChange={setLibrarySearchInput}
                      placeholder="Search template library"
                      compact={false}
                      enableSlashShortcut={false}
                      ariaLabel="Search template library"
                      className="w-full max-w-[280px]"
                    />
                    <span className="text-[11px] font-medium text-slate-500 dark:text-zinc-400 tabular-nums shrink-0">
                      {filteredCuratedLibrary.length} curated
                      {filteredMetaGraphLibrary.length > 0
                        ? ` · ${filteredMetaGraphLibrary.length} Meta`
                        : ''}
                    </span>
                  </div>
                </div>

                {/* Library Catalog Grid */}
                <div className="p-6 overflow-y-auto overscroll-contain scrollbar-none space-y-4 text-xs min-h-0 flex-1">
                  {isLoadingLibrary && libraryItems.length === 0 ? (
                    <div className="py-12 flex items-center justify-center gap-2 text-slate-500 dark:text-zinc-400">
                      <RotateCw className="w-4 h-4 animate-spin text-teal-700 dark:text-teal-400" />
                      <span>Loading curated and Meta library templates</span>
                    </div>
                  ) : (
                    <>
                      {filteredCuratedLibrary.length === 0 && filteredMetaGraphLibrary.length === 0 ? (
                        <div className="py-12 text-center text-slate-500 dark:text-zinc-400">
                          No library templates match your search or selected pack.
                        </div>
                      ) : (
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                          {filteredCuratedLibrary.map((item) => {
                            const catMeta = getCategoryVisualMeta(
                              item.category as MetaTemplate['category']
                            );
                            const statusMeta = item.installedStatus
                              ? getStatusBentoMeta(item.installedStatus as MetaTemplate['status'])
                              : null;
                            const isInstallingThis = installingLibraryKey === item.name;
                            return (
                              <div
                                key={item.name}
                                className="p-4 rounded-2xl salon-tahoe-grid-card flex flex-col justify-between gap-2.5"
                              >
                                <div className="space-y-2">
                                  <div className="flex items-start justify-between gap-3">
                                    <div className="min-w-0 flex-1">
                                      <div className="flex items-center gap-2 flex-wrap">
                                        <span className="font-semibold text-sm text-slate-900 dark:text-white break-words leading-snug">
                                          {item.displayName}
                                        </span>
                                        {statusMeta && (
                                          <span className={statusMeta.badgeClass}>
                                            {statusMeta.label}
                                          </span>
                                        )}
                                      </div>
                                      <div className="text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5 break-all flex items-center gap-1.5 flex-wrap">
                                        <span>{item.name}</span>
                                        <span className={catMeta.badgeClass}>{catMeta.label}</span>
                                        {item.libraryTemplateName && (
                                          <span>· Meta Library: {item.libraryTemplateName}</span>
                                        )}
                                      </div>
                                    </div>

                                    <button
                                      type="button"
                                      disabled={installingLibraryKey !== null}
                                      onClick={() =>
                                        void handleInstallLibraryItem({ templateName: item.name })
                                      }
                                      className={`h-8 px-3 rounded-xl text-xs font-semibold shrink-0 inline-flex items-center gap-1.5 transition cursor-pointer disabled:opacity-50 ${
                                        item.installed
                                          ? 'border border-slate-200/85 dark:border-white/12 bg-white/80 dark:bg-white/[0.08] text-slate-700 dark:text-zinc-200 hover:bg-white dark:hover:bg-white/[0.14]'
                                          : 'bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-700 text-white'
                                      }`}
                                    >
                                      {isInstallingThis ? (
                                        <RotateCw className="w-3 h-3 animate-spin shrink-0" />
                                      ) : item.installed ? (
                                        <CheckCircle2 className="w-3 h-3 text-emerald-600 dark:text-emerald-400 shrink-0" />
                                      ) : null}
                                      <span>
                                        {isInstallingThis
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
                                </div>

                                {item.categoryWarning && (
                                  <div className="text-[11px] text-amber-800 dark:text-amber-300 flex items-center gap-1.5">
                                    <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                                    <span>{item.categoryWarning}</span>
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      )}

                      {filteredMetaGraphLibrary.length > 0 && (
                        <div className="pt-3 space-y-2.5">
                          <div className="font-semibold text-sm text-slate-900 dark:text-white tabular-nums">
                            Live Meta Graph API Template Library ({filteredMetaGraphLibrary.length})
                          </div>
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                            {filteredMetaGraphLibrary.map((m, idx) => {
                              const cleanName = (m.name || '')
                                .trim()
                                .toLowerCase()
                                .replace(/[^a-z0-9_]/g, '_');
                              const matchedInstalled = templates.find(
                                (t) =>
                                  t.name === cleanName ||
                                  (m.name && t.libraryTemplateName === m.name)
                              );
                              const key = `meta_graph_${m.name || idx}`;
                              const isInstallingThis = installingLibraryKey === key;

                              return (
                                <div
                                  key={m.name || idx}
                                  className="p-3.5 rounded-2xl salon-tahoe-grid-card text-[11.5px] flex flex-col justify-between gap-2.5"
                                >
                                  <div className="space-y-1.5">
                                    <div className="flex items-start justify-between gap-2">
                                      <div className="min-w-0">
                                        <div className="font-semibold text-slate-900 dark:text-white tabular-nums break-words">
                                          {m.name}
                                        </div>
                                        <div className="text-[11px] text-slate-500 dark:text-zinc-400">
                                          {m.category} ({m.language || 'en_US'})
                                          {m.topic ? ` · ${m.topic}` : ''}
                                        </div>
                                      </div>
                                      <button
                                        type="button"
                                        disabled={
                                          installingLibraryKey !== null ||
                                          !m.name ||
                                          !m.body
                                        }
                                        onClick={() => void handleInstallMetaGraphItem(m)}
                                        className={`h-7 px-2.5 rounded-lg text-[11px] font-semibold shrink-0 inline-flex items-center gap-1 transition cursor-pointer disabled:opacity-50 ${
                                          matchedInstalled
                                            ? 'border border-slate-200/85 dark:border-white/12 bg-white/80 dark:bg-white/[0.08] text-slate-700 dark:text-zinc-200'
                                            : 'bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-700 text-white'
                                        }`}
                                      >
                                        {isInstallingThis && (
                                          <RotateCw className="w-3 h-3 animate-spin shrink-0" />
                                        )}
                                        <span>
                                          {isInstallingThis
                                            ? 'Submitting'
                                            : matchedInstalled
                                            ? `Synced (${matchedInstalled.status})`
                                            : 'Install & Submit'}
                                        </span>
                                      </button>
                                    </div>
                                    <div className="p-2.5 rounded-xl salon-tahoe-inset-well text-slate-600 dark:text-zinc-300 whitespace-pre-wrap leading-relaxed">
                                      {m.body}
                                    </div>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      )}
                    </>
                  )}
                    </div>
                  </motion.div>
                </div>
              )}
            </AnimatePresence>,
            document.body
          )}
      </div>
    </MotionConfig>
  );
};
