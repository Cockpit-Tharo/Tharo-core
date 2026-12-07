'use client';

import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';
import { AnimatePresence, MotionConfig, motion } from 'framer-motion';
import {
  AlertCircle,
  ArrowLeft,
  Check,
  CheckCheck,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Clock,
  Copy,
  Download,
  FileSpreadsheet,
  FileText,
  Filter,
  LayoutGrid,
  List,
  ListChecks,
  Megaphone,
  Pause,
  Play,
  Plus,
  RotateCw,
  Search,
  Send,
  ShieldCheck,
  SlidersHorizontal,
  Smartphone,
  Sparkles,
  Trash2,
  UploadCloud,
  UserCheck,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { MetaTemplate, TabType, Tenant } from '@/types';
import { apiClient, getAuthToken } from '@/lib/api';
import {
  SmartSegmentBuilder,
  SmartSegmentRuleSet,
  CustomAttributeDefinition,
} from '@/components/shared/SmartSegmentBuilder';
import { TahoeSwitch, TahoeSwitchRow } from '@/components/shared/TahoeSwitch';
import { TahoeAnchoredPopover } from '@/components/shared/TahoeAnchoredPopover';
import { TahoeConfirmPopover } from '@/components/shared/TahoeConfirmPopover';
import { TahoeDelegatedTooltips } from '@/components/shared/TahoeHoverPill';
import { emitWorkspaceAction } from '@/components/suggestions/useSuggestionsEngine';
import { useBranch } from '@/context/BranchContext';
import { SalonKpiCard, SalonKpiStrip } from '@/components/salon/shared/SalonKpiStrip';
import {
  SalonListPagination,
  SalonToolbarBar,
  SalonToolbarOverflowMenu,
  SalonToolbarPrimaryButton,
  SalonToolbarSearch,
  paginateSalonItems,
  useSalonDynamicPageSize,
} from '@/components/salon/shared/SalonToolbarPrimitives';
import { SalonSegmentedControl } from '@/components/salon/shared/SalonSegmentedControl';
import { SalonSelect } from '@/components/salon/shared/SalonSelect';
import { SalonDatePicker } from '@/components/salon/shared/SalonDatePicker';
import { SalonTimePicker } from '@/components/salon/shared/SalonTimePicker';
import { SalonSplitInspector } from '@/components/salon/shared/SalonSplitInspector';
import { SalonNoticeToast } from '@/components/salon/shared/SalonConfirmPopover';
import {
  MicroGradientRing,
  MicroProportionalTrack,
  MicroSmoothSparkline,
} from '@/components/widgets/SalonBentoCharts';
import { WhatsAppThreadPreview } from '../chats/WhatsAppThreadPreview';
import {
  BroadcastPresetItem,
  getVerticalWhatsAppProfile,
} from '../chats/verticalWhatsAppPresets';
import { RoleGuard } from '../auth/RoleGuard';
import styles from './BroadcastView.module.css';

export interface BroadcastInitialSegmentRules {
  templateName?: string;
  tags?: string[];
  customerIds?: string[];
  inactiveDays?: number | string;
}

export interface BroadcastViewProps {
  tenant: Tenant | null;
  onRefreshWallet: () => void;
  initialSegmentRules?: BroadcastInitialSegmentRules | null;
  isDarkMode?: boolean;
  onNavigateTab?: (tab: TabType) => void;
}

type CampaignStatusNormalized =
  | 'running'
  | 'scheduled'
  | 'paused'
  | 'completed'
  | 'failed'
  | 'cancelled'
  | 'draft'
  | 'pending_approval'
  | 'rejected';

type PipelineStatusFilter =
  | 'all'
  | 'pending_approval'
  | 'running'
  | 'scheduled'
  | 'paused'
  | 'completed'
  | 'failed'
  | 'rejected';
type AuditStatusFilter = 'all' | 'delivered' | 'read' | 'failed' | 'pending';

type BroadcastGroupType = 'static' | 'dynamic';
type DynamicRuleMatch = 'all' | 'any';
type DynamicRuleOperator = 'equals' | 'contains' | 'in' | 'exists';

interface DynamicRuleCondition {
  field: string;
  operator: DynamicRuleOperator;
  value?: string;
}

interface BroadcastGroupItem {
  _id: string;
  name: string;
  description?: string;
  type: BroadcastGroupType;
  customerIds: string[];
  dynamicRules: {
    match: DynamicRuleMatch;
    conditions: DynamicRuleCondition[];
  };
  allowedUserIds: string[];
  restrictedToTeams: boolean;
  memberCount?: number;
  createdAt?: string;
  updatedAt?: string;
}

interface TeamMemberOption {
  _id: string;
  name: string;
  email?: string;
  role?: string;
}

interface GroupContactOption {
  _id: string;
  name: string;
  phone: string;
  tags?: string[];
  leadStage?: string;
}

interface RetargetSegmentItem {
  key: string;
  label: string;
  description: string;
  count: number;
  customerIds: string[];
}

interface CampaignSegmentFilters {
  broadcastGroupId?: string;
  customerIds?: string[];
  tags?: string[];
  leadStages?: string[];
  chatStatus?: string[];
  excludeOptedOut?: boolean;
  lastInteractionBeforeDays?: number;
  lastInteractionAfterDays?: number;
  channelLabel?: string;
}

interface CampaignDomainFilters {
  dentalTreatments?: string[];
  dentalRecallOverdueDays?: string;
  hasPendingBalance?: boolean;
  salonServices?: string[];
  membershipExpiring?: boolean;
  propertyTags?: string[];
  budgetTier?: string;
}

interface CampaignLiveStats {
  sentCount: number;
  failedCount: number;
  pendingCount: number;
}

interface BroadcastCampaignItem {
  _id: string;
  name: string;
  description?: string;
  templateName: string;
  templateLanguage?: string;
  templateParams?: string[];
  category?: string;
  mediaHeaderUrl?: string;
  status: string;
  totalRecipients: number;
  queuedCount?: number;
  sentCount?: number;
  deliveredCount: number;
  readCount: number;
  failedCount?: number;
  optOutCount?: number;
  estimatedCost?: number;
  failureReason?: string;
  tags?: string[];
  scheduledAt?: string;
  startedAt?: string;
  completedAt?: string;
  createdAt?: string;
  pacing?: {
    ratePerSecond?: number;
    quietHoursEnabled?: boolean;
  };
  domainContext?: {
    industry?: string;
    filters?: CampaignDomainFilters;
  };
  broadcastGroupId?: string;
  rejectedReason?: string;
  segmentFilters?: CampaignSegmentFilters;
  liveStats?: CampaignLiveStats;
}

interface CampaignAuditRecipient {
  phone?: string | null;
  status?: string | null;
  error?: string | null;
  timestamp?: string | null;
}

interface CampaignAuditResponse {
  campaignId: string;
  name: string;
  status: string;
  totalRecipients: number;
  deliveredCount: number;
  readCount: number;
  failedCount: number;
  recipients: CampaignAuditRecipient[];
}

interface CsvRecipient {
  phone: string;
  name?: string;
}

interface CsvParseSummary {
  recipients: CsvRecipient[];
  totalDataRows: number;
  invalidCount: number;
  duplicateCount: number;
}

interface ParamMapping {
  source: string;
  customValue: string;
  fallback: string;
}

interface TagOption {
  name: string;
  count?: number;
}

interface NoticeState {
  id: string;
  message: string;
  tone: 'info' | 'success' | 'error';
}

const KPI_WIDGETS_STORAGE_KEY = 'tharo_broadcast_show_kpi_widgets';
const KPI_WIDGETS_STORAGE_EVENT = 'tharo-broadcast-widgets-storage';
const AUDIT_PAGE_SIZE = 25;

const DEFAULT_PARAM_MAPPINGS: Record<number, ParamMapping> = {
  1: { source: 'name', customValue: '', fallback: 'Valued Client' },
  2: { source: 'date', customValue: 'Tomorrow at 11:30 AM', fallback: 'Soon' },
  3: { source: 'doctor', customValue: 'Our Team', fallback: 'Our Specialist Team' },
  4: { source: 'treatment', customValue: 'Consultation', fallback: 'Scheduled Service' },
};

const INPUT_CLASS =
  'w-full h-9 px-3 text-xs rounded-xl bg-white/90 dark:bg-[#14161c] border border-slate-200/85 dark:border-white/12 text-slate-900 dark:text-zinc-100 placeholder:text-slate-400 dark:placeholder:text-zinc-500 focus:outline-none focus:border-slate-400 dark:focus:border-white/25 transition';

const SELECT_CLASS =
  'w-full px-3 py-2 text-xs rounded-xl bg-white/90 dark:bg-[#14161c] border border-slate-200/85 dark:border-white/12 text-slate-900 dark:text-zinc-100 font-medium';

const PICKER_CLASS =
  'w-full h-9 px-3 text-xs rounded-xl bg-white/90 dark:bg-[#14161c] border border-slate-200/85 dark:border-white/12 text-slate-900 dark:text-zinc-100 font-medium';

function subscribeDocumentDark(callback: () => void): () => void {
  if (typeof document === 'undefined') return () => {};
  const observer = new MutationObserver(callback);
  observer.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['class'],
  });
  return () => observer.disconnect();
}

function getDocumentDarkSnapshot(): boolean {
  if (typeof document === 'undefined') return false;
  return document.documentElement.classList.contains('dark');
}

function subscribeKpiWidgetsPref(callback: () => void): () => void {
  if (typeof window === 'undefined') return () => {};
  window.addEventListener('storage', callback);
  window.addEventListener(KPI_WIDGETS_STORAGE_EVENT, callback);
  return () => {
    window.removeEventListener('storage', callback);
    window.removeEventListener(KPI_WIDGETS_STORAGE_EVENT, callback);
  };
}

function getKpiWidgetsSnapshot(): boolean {
  if (typeof window === 'undefined') return true;
  try {
    const saved = window.localStorage.getItem(KPI_WIDGETS_STORAGE_KEY);
    if (saved === 'false') return false;
    if (saved === 'true') return true;
  } catch {
    // Ignore storage access restrictions
  }
  return true;
}

const DYNAMIC_RULE_FIELD_OPTIONS: Array<{ value: string; label: string }> = [
  { value: 'tags', label: 'Contact Label / Tag' },
  { value: 'leadStage', label: 'Lead Stage' },
  { value: 'chatStatus', label: 'Chat Status' },
  { value: 'sourceChannel', label: 'Source Channel' },
  { value: 'channelLabel', label: 'WhatsApp Line Label' },
  { value: 'city', label: 'City' },
  { value: 'name', label: 'Contact Name' },
  { value: 'phone', label: 'Phone Number' },
  { value: 'email', label: 'Email Address' },
];

const DYNAMIC_RULE_OPERATOR_OPTIONS: Array<{ value: DynamicRuleOperator; label: string }> = [
  { value: 'equals', label: 'Equals' },
  { value: 'contains', label: 'Contains' },
  { value: 'in', label: 'In List (comma-separated)' },
  { value: 'exists', label: 'Exists (true / false)' },
];

function normalizeCampaignStatus(status?: string | null): CampaignStatusNormalized {
  const normalized = String(status || 'draft').trim().toLowerCase();
  if (
    normalized === 'running' ||
    normalized === 'scheduled' ||
    normalized === 'paused' ||
    normalized === 'completed' ||
    normalized === 'failed' ||
    normalized === 'cancelled' ||
    normalized === 'draft' ||
    normalized === 'pending_approval' ||
    normalized === 'rejected'
  ) {
    return normalized;
  }
  return 'draft';
}

const CAMPAIGN_STATUS_META: Record<
  CampaignStatusNormalized,
  { label: string; badgeClass: string; dotClass: string }
> = {
  pending_approval: {
    label: 'Pending Approval',
    badgeClass:
      'bg-amber-500/12 text-amber-700 border-amber-500/25 dark:bg-amber-400/12 dark:text-amber-300 dark:border-amber-400/25',
    dotClass: 'bg-amber-500 dark:bg-amber-400 animate-pulse',
  },
  completed: {
    label: 'Completed',
    badgeClass:
      'bg-emerald-500/12 text-emerald-700 border-emerald-500/20 dark:bg-emerald-400/12 dark:text-emerald-300 dark:border-emerald-400/20',
    dotClass: 'bg-emerald-500 dark:bg-emerald-400',
  },
  running: {
    label: 'Running',
    badgeClass:
      'bg-sky-500/12 text-sky-700 border-sky-500/20 dark:bg-sky-400/12 dark:text-sky-300 dark:border-sky-400/20',
    dotClass: 'bg-sky-500 dark:bg-sky-400 animate-pulse',
  },
  scheduled: {
    label: 'Scheduled',
    badgeClass:
      'bg-amber-500/12 text-amber-700 border-amber-500/20 dark:bg-amber-400/12 dark:text-amber-300 dark:border-amber-400/20',
    dotClass: 'bg-amber-500 dark:bg-amber-400',
  },
  paused: {
    label: 'Paused',
    badgeClass:
      'bg-slate-500/10 text-slate-700 border-slate-400/25 dark:bg-white/[0.08] dark:text-zinc-200 dark:border-white/15',
    dotClass: 'bg-slate-500 dark:bg-zinc-400',
  },
  failed: {
    label: 'Failed',
    badgeClass:
      'bg-rose-500/12 text-rose-700 border-rose-500/20 dark:bg-rose-400/14 dark:text-rose-300 dark:border-rose-400/25',
    dotClass: 'bg-rose-500 dark:bg-rose-400',
  },
  rejected: {
    label: 'Rejected',
    badgeClass:
      'bg-rose-500/12 text-rose-700 border-rose-500/25 dark:bg-rose-400/14 dark:text-rose-300 dark:border-rose-400/25',
    dotClass: 'bg-rose-500 dark:bg-rose-400',
  },
  cancelled: {
    label: 'Cancelled',
    badgeClass:
      'bg-rose-500/10 text-rose-700 border-rose-500/20 dark:bg-rose-400/12 dark:text-rose-300 dark:border-rose-400/20',
    dotClass: 'bg-rose-400 dark:bg-rose-400',
  },
  draft: {
    label: 'Draft',
    badgeClass:
      'bg-slate-500/10 text-slate-600 border-slate-400/20 dark:bg-white/[0.06] dark:text-zinc-300 dark:border-white/12',
    dotClass: 'bg-slate-400 dark:bg-zinc-500',
  },
};

function formatAuditStatusMeta(rawStatus?: string | null): { label: string; badgeClass: string } {
  const s = String(rawStatus || 'pending').trim().toLowerCase();
  if (s === 'read') {
    return {
      label: 'Read',
      badgeClass:
        'bg-sky-500/12 text-sky-700 border-sky-500/20 dark:bg-sky-400/14 dark:text-sky-300 dark:border-sky-400/25',
    };
  }
  if (s === 'delivered') {
    return {
      label: 'Delivered',
      badgeClass:
        'bg-emerald-500/12 text-emerald-700 border-emerald-500/20 dark:bg-emerald-400/14 dark:text-emerald-300 dark:border-emerald-400/25',
    };
  }
  if (s === 'sent') {
    return {
      label: 'Sent',
      badgeClass:
        'bg-teal-500/12 text-teal-700 border-teal-500/20 dark:bg-teal-400/14 dark:text-teal-300 dark:border-teal-400/25',
    };
  }
  if (s === 'failed') {
    return {
      label: 'Failed',
      badgeClass:
        'bg-rose-500/12 text-rose-700 border-rose-500/20 dark:bg-rose-400/14 dark:text-rose-300 dark:border-rose-400/25',
    };
  }
  if (s === 'cancelled') {
    return {
      label: 'Cancelled',
      badgeClass:
        'bg-slate-500/12 text-slate-600 border-slate-400/20 dark:bg-white/[0.08] dark:text-zinc-300 dark:border-white/15',
    };
  }
  if (s === 'pending' || s === 'queued' || s === 'processing') {
    return {
      label: s === 'queued' ? 'Queued' : s === 'processing' ? 'Processing' : 'Pending',
      badgeClass:
        'bg-amber-500/12 text-amber-700 border-amber-500/20 dark:bg-amber-400/14 dark:text-amber-300 dark:border-amber-400/25',
    };
  }
  const title = s ? `${s.charAt(0).toUpperCase()}${s.slice(1)}` : 'Pending';
  return {
    label: title,
    badgeClass:
      'bg-slate-500/10 text-slate-600 border-slate-400/20 dark:bg-white/[0.06] dark:text-zinc-300 dark:border-white/12',
  };
}

function formatMessagingTier(tier?: string | null): string {
  if (!tier) return 'Standard Tier';
  const map: Record<string, string> = {
    TIER_250: '250 / day',
    TIER_1K: '1K / day',
    TIER_10K: '10K / day',
    TIER_100K: '100K / day',
    UNLIMITED: 'Unlimited',
  };
  return map[tier.toUpperCase()] || tier.replace(/_/g, ' ');
}

function formatQualityRating(rating?: 'GREEN' | 'YELLOW' | 'RED'): string | null {
  if (rating === 'GREEN') return 'High Quality';
  if (rating === 'YELLOW') return 'Medium Quality';
  if (rating === 'RED') return 'Low Quality';
  return null;
}

function extractErrorMessage(err: unknown, fallback: string): string {
  if (err instanceof Error && err.message.trim()) {
    return err.message.replace(/\.+$/, '');
  }
  if (typeof err === 'object' && err !== null) {
    const rec = err as { error?: unknown; message?: unknown };
    if (typeof rec.error === 'string' && rec.error.trim()) {
      return rec.error.replace(/\.+$/, '');
    }
    if (typeof rec.message === 'string' && rec.message.trim()) {
      return rec.message.replace(/\.+$/, '');
    }
  }
  return fallback;
}

function getLocalTodayIso(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
    now.getDate()
  ).padStart(2, '0')}`;
}

function getDefaultScheduleSlot(): { date: string; time: string } {
  const future = new Date(Date.now() + 30 * 60 * 1000);
  const roundedMin = Math.ceil(future.getMinutes() / 5) * 5;
  future.setMinutes(roundedMin, 0, 0);
  return {
    date: `${future.getFullYear()}-${String(future.getMonth() + 1).padStart(2, '0')}-${String(
      future.getDate()
    ).padStart(2, '0')}`,
    time: `${String(future.getHours()).padStart(2, '0')}:${String(future.getMinutes()).padStart(
      2,
      '0'
    )}`,
  };
}

function formatDateTimeShort(raw?: string | null): string {
  if (!raw) return 'Immediate';
  const parsed = new Date(raw);
  if (Number.isNaN(parsed.getTime())) return String(raw);
  return parsed.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function escapeCsvCell(value: unknown): string {
  const str = value === null || value === undefined ? '' : String(value);
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function parseRfc4180Csv(rawText: string): string[][] {
  const text = rawText.replace(/^\uFEFF/, '');
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field.trim());
      field = '';
    } else if (ch === '\r') {
      row.push(field.trim());
      field = '';
      if (row.some((c) => c.length > 0)) rows.push(row);
      row = [];
      if (text[i + 1] === '\n') i += 1;
    } else if (ch === '\n') {
      row.push(field.trim());
      field = '';
      if (row.some((c) => c.length > 0)) rows.push(row);
      row = [];
    } else {
      field += ch;
    }
  }

  row.push(field.trim());
  if (row.some((c) => c.length > 0)) {
    rows.push(row);
  }
  return rows;
}

function normalizePhoneForCsv(raw: string): string {
  const cleaned = String(raw || '').trim().replace(/[^0-9+]/g, '');
  if (!cleaned) return '';
  if (cleaned.startsWith('+')) {
    const digits = cleaned.slice(1).replace(/[^0-9]/g, '');
    if (digits.length < 8 || digits.length > 15) return '';
    return `+${digits}`;
  }
  const digits = cleaned.replace(/[^0-9]/g, '');
  if (digits.length < 8 || digits.length > 15) return '';
  return digits.length === 10 ? `+91${digits}` : `+${digits}`;
}

function parseBroadcastCsv(rawText: string): CsvParseSummary {
  const rows = parseRfc4180Csv(rawText);
  if (rows.length === 0) {
    return { recipients: [], totalDataRows: 0, invalidCount: 0, duplicateCount: 0 };
  }

  const firstRow = rows[0];
  const phoneHeaderPattern = /(phone|mobile|whatsapp|contact[\s_-]?no|number|tel|msisdn)/i;
  const nameHeaderPattern = /(full[\s_-]?name|first[\s_-]?name|contact[\s_-]?name|name|customer|client|patient|buyer)/i;

  let phoneIdx = firstRow.findIndex((c) => phoneHeaderPattern.test(c));
  let nameIdx = firstRow.findIndex((c, idx) => idx !== phoneIdx && nameHeaderPattern.test(c));

  const firstRowHasPhoneValue = firstRow.some((c) => normalizePhoneForCsv(c) !== '');
  const looksLikeHeader =
    !firstRowHasPhoneValue &&
    (phoneIdx >= 0 || nameIdx >= 0 || firstRow.some((c) => /[a-zA-Z]{2,}/.test(c)));

  const dataRows = looksLikeHeader ? rows.slice(1) : rows;

  if (phoneIdx < 0) {
    const maxCols = dataRows.reduce((m, r) => Math.max(m, r.length), 0);
    let bestCol = 0;
    let bestHits = -1;
    for (let col = 0; col < maxCols; col++) {
      let hits = 0;
      for (let r = 0; r < Math.min(dataRows.length, 20); r++) {
        if (normalizePhoneForCsv(dataRows[r]?.[col] || '')) hits += 1;
      }
      if (hits > bestHits) {
        bestHits = hits;
        bestCol = col;
      }
    }
    phoneIdx = bestCol;
  }

  if (nameIdx < 0) {
    const candidateCols = [0, 1, 2].filter((c) => c !== phoneIdx);
    const matchedCol = candidateCols.find((col) =>
      dataRows.slice(0, 10).some((r) => Boolean(r[col] && /[a-zA-Z]/.test(r[col])))
    );
    if (matchedCol !== undefined) {
      nameIdx = matchedCol;
    }
  }

  const seen = new Map<string, string | undefined>();
  let invalidCount = 0;
  let duplicateCount = 0;

  for (const r of dataRows) {
    const rawPhone = r[phoneIdx] || '';
    const normPhone = normalizePhoneForCsv(rawPhone);
    if (!normPhone) {
      invalidCount += 1;
      continue;
    }
    const rawName = nameIdx >= 0 ? (r[nameIdx] || '').trim() : '';
    if (seen.has(normPhone)) {
      duplicateCount += 1;
      if (!seen.get(normPhone) && rawName) {
        seen.set(normPhone, rawName);
      }
    } else {
      seen.set(normPhone, rawName || undefined);
    }
  }

  const recipients: CsvRecipient[] = Array.from(seen.entries()).map(([phone, name]) =>
    name ? { phone, name } : { phone }
  );

  return {
    recipients,
    totalDataRows: dataRows.length,
    invalidCount,
    duplicateCount,
  };
}

export const BroadcastView: React.FC<BroadcastViewProps> = ({
  tenant,
  onRefreshWallet,
  initialSegmentRules,
  isDarkMode,
  onNavigateTab,
}) => {
  const { activeVertical } = useBranch();
  const activeDomain = activeVertical || tenant?.vertical || 'dental';
  const verticalProfile = getVerticalWhatsAppProfile(activeDomain);

  // Dark mode sync without effect-body setState
  const domDark = useSyncExternalStore(
    subscribeDocumentDark,
    getDocumentDarkSnapshot,
    () => false
  );
  const isDark = isDarkMode !== undefined ? isDarkMode : domDark;

  // Persistent KPI Widgets visibility
  const showKpiWidgets = useSyncExternalStore(
    subscribeKpiWidgetsPref,
    getKpiWidgetsSnapshot,
    () => true
  );
  const toggleKpiWidgets = useCallback(() => {
    const next = !showKpiWidgets;
    try {
      window.localStorage.setItem(KPI_WIDGETS_STORAGE_KEY, String(next));
      window.dispatchEvent(new Event(KPI_WIDGETS_STORAGE_EVENT));
    } catch {
      // Ignore storage access restrictions
    }
  }, [showKpiWidgets]);

  // Notice toast
  const [notice, setNotice] = useState<NoticeState | null>(null);
  const pushNotice = useCallback(
    (message: string, tone: 'info' | 'success' | 'error' = 'info') => {
      setNotice({
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        message: message.replace(/\.+$/, ''),
        tone,
      });
    },
    []
  );
  const dismissNotice = useCallback(() => setNotice(null), []);

  // Main workspace navigation & list state
  const [viewMode, setViewMode] = useState<'pipeline' | 'composer'>('pipeline');
  const [pipelineLayoutMode, setPipelineLayoutMode] = useState<'table' | 'grid'>('table');
  const [campaigns, setCampaigns] = useState<BroadcastCampaignItem[]>([]);
  const [templates, setTemplates] = useState<MetaTemplate[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [activeTabFilter, setActiveTabFilter] = useState<PipelineStatusFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [currentPage, setCurrentPage] = useState(1);

  // Inspector & delivery audit state
  const [selectedCampaignForAnalytics, setSelectedCampaignForAnalytics] =
    useState<BroadcastCampaignItem | null>(null);
  const [campaignAuditData, setCampaignAuditData] = useState<CampaignAuditResponse | null>(null);
  const [isLoadingAudit, setIsLoadingAudit] = useState(false);
  const [auditSearchQuery, setAuditSearchQuery] = useState('');
  const [auditStatusFilter, setAuditStatusFilter] = useState<AuditStatusFilter>('all');
  const [auditPage, setAuditPage] = useState(1);
  const [busyActionId, setBusyActionId] = useState<string | null>(null);
  const [retargetSegments, setRetargetSegments] = useState<RetargetSegmentItem[]>([]);
  const [isLoadingRetarget, setIsLoadingRetarget] = useState(false);
  const [retargetMeta, setRetargetMeta] = useState<{ campaignId: string; campaignName: string; segmentKey: string; segmentLabel: string } | null>(null);

  // Maker-Checker Campaign Approval state
  const [campaignRequireApproval, setCampaignRequireApproval] = useState<boolean>(() =>
    Boolean(
      (tenant?.settings as (Tenant['settings'] & { campaignRequireApproval?: boolean }) | undefined)
        ?.campaignRequireApproval
    )
  );
  const [isUpdatingApprovalSetting, setIsUpdatingApprovalSetting] = useState(false);
  const [rejectPopoverState, setRejectPopoverState] = useState<{
    campaign: BroadcastCampaignItem;
    anchorEl: HTMLElement | null;
  } | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [isRejecting, setIsRejecting] = useState(false);

  // Broadcast Recipient Groups & Dynamic Saved Segments state
  const [broadcastGroups, setBroadcastGroups] = useState<BroadcastGroupItem[]>([]);
  const [selectedBroadcastGroupId, setSelectedBroadcastGroupId] = useState<string>('');
  const [isGroupsModalOpen, setIsGroupsModalOpen] = useState(false);
  const [isLoadingGroups, setIsLoadingGroups] = useState(false);
  const [activeGroupId, setActiveGroupId] = useState<string>('__new__');
  const [groupName, setGroupName] = useState('');
  const [groupDescription, setGroupDescription] = useState('');
  const [groupType, setGroupType] = useState<BroadcastGroupType>('static');
  const [groupRuleMatch, setGroupRuleMatch] = useState<DynamicRuleMatch>('all');
  const [groupRuleConditions, setGroupRuleConditions] = useState<DynamicRuleCondition[]>([
    { field: 'tags', operator: 'equals', value: '' },
  ]);
  const [groupCustomerIds, setGroupCustomerIds] = useState<string[]>([]);
  const [groupRestrictedToTeams, setGroupRestrictedToTeams] = useState(false);
  const [groupAllowedUserIds, setGroupAllowedUserIds] = useState<string[]>([]);
  const [isSavingGroup, setIsSavingGroup] = useState(false);
  const [isMutatingGroupMember, setIsMutatingGroupMember] = useState(false);
  const [isSavingGroupAccess, setIsSavingGroupAccess] = useState(false);
  const [isDeletingGroup, setIsDeletingGroup] = useState(false);
  const [deleteGroupConfirm, setDeleteGroupConfirm] = useState<{
    group: BroadcastGroupItem;
    anchorEl: HTMLElement | null;
  } | null>(null);
  const [teamMembers, setTeamMembers] = useState<TeamMemberOption[]>([]);
  const [groupContacts, setGroupContacts] = useState<GroupContactOption[]>([]);
  const [groupContactSearch, setGroupContactSearch] = useState('');
  const [isLoadingGroupContacts, setIsLoadingGroupContacts] = useState(false);

  // Anchored Tahoe confirmation popover for destructive campaign cancel
  const [cancelConfirmState, setCancelConfirmState] = useState<{
    campaign: BroadcastCampaignItem;
    anchorEl: HTMLElement | null;
  } | null>(null);
  const [isCancelling, setIsCancelling] = useState(false);

  // Available labels from contacts
  const [availableTags, setAvailableTags] = useState<TagOption[]>([]);

  // ── Composer Studio State ──
  const [campaignTitle, setCampaignTitle] = useState('');
  const [selectedTemplateName, setSelectedTemplateName] = useState('');
  const [senderSelection, setSenderSelection] = useState<string>('default');
  const [mediaHeaderUrl, setMediaHeaderUrl] = useState('');
  const [paramMappings, setParamMappings] =
    useState<Record<number, ParamMapping>>(DEFAULT_PARAM_MAPPINGS);

  // Adaptive Domain Targeting State
  const [targetTags, setTargetTags] = useState<string[]>([]);
  const [targetLeadStages, setTargetLeadStages] = useState<string[]>([]);
  const [targetInactiveDays, setTargetInactiveDays] = useState<string>('');
  const [targetCustomerIds, setTargetCustomerIds] = useState<string[]>([]);

  // Domain-specific filter extensions
  const [dentalTreatments, setDentalTreatments] = useState<string[]>([]);
  const [dentalRecallOverdueDays, setDentalRecallOverdueDays] = useState<string>('');
  const [hasPendingBalance, setHasPendingBalance] = useState<boolean>(false);

  // Salon-specific filter extensions
  const [salonServices, setSalonServices] = useState<string[]>([]);
  const [membershipExpiring, setMembershipExpiring] = useState<boolean>(false);

  // Real estate / developer / broker filter extensions
  const [propertyTags, setPropertyTags] = useState<string[]>([]);
  const [budgetTier, setBudgetTier] = useState<string>('');

  // Real RFC-4180 CSV Contacts upload
  const [csvRecipients, setCsvRecipients] = useState<CsvRecipient[]>([]);
  const [csvFileName, setCsvFileName] = useState<string | null>(null);
  const [csvParseMeta, setCsvParseMeta] = useState<{
    totalDataRows: number;
    invalidCount: number;
    duplicateCount: number;
  } | null>(null);
  const csvInputRef = useRef<HTMLInputElement>(null);

  // Safety Pacing, Frequency Cap, A/B Split, Voice Mode & Schedule
  const [pacingRate, setPacingRate] = useState<number>(80);
  const [quietHoursEnabled, setQuietHoursEnabled] = useState<boolean>(true);
  const [channelMode, setChannelMode] = useState<'whatsapp' | 'ai_voice_broadcast'>('whatsapp');
  const [voiceScript, setVoiceScript] = useState<string>('');
  const [frequencyCapHours, setFrequencyCapHours] = useState<number>(0);
  const [campaignTimezone, setCampaignTimezone] = useState<string>('Asia/Kolkata');
  const [abTestEnabled, setAbTestEnabled] = useState<boolean>(false);
  const [abSplitPercent, setAbSplitPercent] = useState<number>(50);
  const [abVariantBTemplate, setAbVariantBTemplate] = useState<string>('');
  const [abMetric, setAbMetric] = useState<'read_rate' | 'reply_rate' | 'click_rate'>('reply_rate');
  const [csvColumns, setCsvColumns] = useState<string[]>([]);
  const [csvVariableMap, setCsvVariableMap] = useState<Record<string, string>>({});
  const [dynamicSegment, setDynamicSegment] = useState<SmartSegmentRuleSet>({ logic: 'AND', conditions: [] });
  const [customAttributes, setCustomAttributes] = useState<CustomAttributeDefinition[]>([]);
  const [scheduleType, setScheduleType] = useState<'immediate' | 'later'>('immediate');
  const [scheduledDate, setScheduledDate] = useState<string>(() => getDefaultScheduleSlot().date);
  const [scheduledTime, setScheduledTime] = useState<string>(() => getDefaultScheduleSlot().time);

  // Audience & Cost Live Calculation (starts null — never fake 340)
  const [audienceCount, setAudienceCount] = useState<number | null>(null);
  const [optOutExcluded, setOptOutExcluded] = useState<number>(0);
  const [isCalculatingAudience, setIsCalculatingAudience] = useState<boolean>(false);
  const [activePreviewSampleIndex, setActivePreviewSampleIndex] = useState<number>(0);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [composerError, setComposerError] = useState<string | null>(null);

  // Scroll edge fade tracking
  const [hasScrollTop, setHasScrollTop] = useState(false);
  const [hasScrollBottom, setHasScrollBottom] = useState(false);

  const handleListScroll = (e: React.UIEvent<HTMLDivElement>) => {
    const target = e.currentTarget;
    setHasScrollTop(target.scrollTop > 8);
    setHasScrollBottom(target.scrollHeight - target.scrollTop - target.clientHeight > 8);
  };

  // Dynamic page size matching Salon OS standards
  const dynamicPageSize = useSalonDynamicPageSize({
    viewMode: pipelineLayoutMode,
    isRightInspectorOpen: Boolean(selectedCampaignForAnalytics),
    hasKpiRow: showKpiWidgets,
    tableRowHeight: 62,
    gridCardHeight: 210,
    maxGridCols: 3,
  });

  // ── Data Fetching ──
  const fetchCampaigns = useCallback(async () => {
    if (!tenant) return;
    setIsLoading(true);
    try {
      const res = await apiClient<{ campaigns?: BroadcastCampaignItem[] }>(
        `/api/campaigns?tenantId=${tenant.id}`
      );
      setCampaigns(res.campaigns || []);
    } catch (err) {
      pushNotice(extractErrorMessage(err, 'Unable to load broadcast campaigns'), 'error');
    } finally {
      setIsLoading(false);
    }
  }, [tenant, pushNotice]);

  const fetchTemplates = useCallback(async () => {
    if (!tenant) return;
    try {
      const res = await apiClient<{ templates?: MetaTemplate[] }>(
        `/api/tenants/${tenant.slug}/templates?status=APPROVED`
      );
      const approved = res.templates || [];
      setTemplates(approved);
      setSelectedTemplateName((prev) => {
        if (prev && approved.some((t) => t.name === prev)) return prev;
        return approved[0]?.name || '';
      });
    } catch (err) {
      pushNotice(extractErrorMessage(err, 'Unable to load approved templates'), 'error');
    }
  }, [tenant, pushNotice]);

  useEffect(() => {
    if (!tenant?.id) return;
    apiClient<{ attributes?: CustomAttributeDefinition[] }>(`/api/customers/attributes?tenantId=${tenant.id}`)
      .then((res) => setCustomAttributes(Array.isArray(res?.attributes) ? res.attributes : []))
      .catch(() => setCustomAttributes([]));
  }, [tenant?.id]);

  const fetchTags = useCallback(async () => {
    if (!tenant) return;
    try {
      const res = await apiClient<{ tags?: Array<string | { name?: string; count?: number }> }>(
        `/api/customers/tags?tenantId=${tenant.id}`
      );
      const raw = res.tags || [];
      setAvailableTags(
        raw.map((t) =>
          typeof t === 'string'
            ? { name: t }
            : { name: t.name || String(t), count: t.count }
        )
      );
    } catch {
      setAvailableTags([]);
    }
  }, [tenant]);

  const fetchBroadcastGroups = useCallback(async () => {
    if (!tenant) return;
    setIsLoadingGroups(true);
    try {
      const res = await apiClient<{ groups?: BroadcastGroupItem[] }>(
        `/api/broadcast-groups?tenantId=${tenant.id}`
      );
      setBroadcastGroups(Array.isArray(res.groups) ? res.groups : []);
    } catch {
      setBroadcastGroups([]);
    } finally {
      setIsLoadingGroups(false);
    }
  }, [tenant]);

  const fetchTenantApprovalSetting = useCallback(async () => {
    if (!tenant?.slug) return;
    try {
      const res = await apiClient<{
        settings?: { campaignRequireApproval?: boolean };
      }>(`/api/tenants/${encodeURIComponent(tenant.slug)}/settings`);
      if (res?.settings && res.settings.campaignRequireApproval !== undefined) {
        setCampaignRequireApproval(Boolean(res.settings.campaignRequireApproval));
      }
    } catch {
      // Keep prop-initialized fallback if settings endpoint is unavailable
    }
  }, [tenant]);

  const fetchGroupContacts = useCallback(
    async (searchText: string) => {
      if (!tenant) return;
      setIsLoadingGroupContacts(true);
      try {
        const res = await apiClient<{ customers?: GroupContactOption[] }>(
          '/api/customers/contacts-query',
          {
            method: 'POST',
            body: JSON.stringify({
              tenantId: tenant.id,
              search: searchText.trim() || undefined,
              optOutMode: 'active_only',
              page: 1,
              limit: 60,
            }),
          }
        );
        setGroupContacts(Array.isArray(res?.customers) ? res.customers : []);
      } catch {
        setGroupContacts([]);
      } finally {
        setIsLoadingGroupContacts(false);
      }
    },
    [tenant]
  );

  const fetchTeamMembers = useCallback(async () => {
    if (!tenant) return;
    try {
      const res = await apiClient<{ agents?: TeamMemberOption[] }>('/api/agents');
      setTeamMembers(Array.isArray(res?.agents) ? res.agents : []);
    } catch {
      setTeamMembers([]);
    }
  }, [tenant]);

  useEffect(() => {
    if (!tenant) return;
    let active = true;
    const rafId = window.requestAnimationFrame(() => {
      if (!active) return;
      void fetchCampaigns();
      void fetchTemplates();
      void fetchTags();
      void fetchBroadcastGroups();
      void fetchTenantApprovalSetting();
    });

    const handleMetadataSync = () => {
      void fetchTemplates();
      void fetchTags();
      void fetchCampaigns();
      void fetchBroadcastGroups();
    };
    window.addEventListener('tharo:metadata_updated', handleMetadataSync);
    window.addEventListener('tharo:vertical_changed', handleMetadataSync);
    return () => {
      active = false;
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('tharo:metadata_updated', handleMetadataSync);
      window.removeEventListener('tharo:vertical_changed', handleMetadataSync);
    };
  }, [
    tenant,
    fetchCampaigns,
    fetchTemplates,
    fetchTags,
    fetchBroadcastGroups,
    fetchTenantApprovalSetting,
  ]);

  // Debounced contact search inside Broadcast Groups modal
  useEffect(() => {
    if (!isGroupsModalOpen || !tenant) return;
    const timer = window.setTimeout(() => {
      void fetchGroupContacts(groupContactSearch);
    }, 220);
    return () => window.clearTimeout(timer);
  }, [isGroupsModalOpen, tenant, groupContactSearch, fetchGroupContacts]);

  // Escape handler for Broadcast Groups modal
  useEffect(() => {
    if (!isGroupsModalOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !e.defaultPrevented) {
        setIsGroupsModalOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isGroupsModalOpen]);

  // Initial segment rules passed from Contacts or Templates view
  useEffect(() => {
    if (!initialSegmentRules) return;
    const rafId = window.requestAnimationFrame(() => {
      if (initialSegmentRules.templateName) {
        setSelectedTemplateName(initialSegmentRules.templateName);
      }
      setCampaignTitle(`Broadcast ${new Date().toLocaleDateString('en-IN')}`);
      setTargetTags(initialSegmentRules.tags || []);
      setTargetCustomerIds(initialSegmentRules.customerIds || []);
      setTargetInactiveDays(
        initialSegmentRules.inactiveDays ? String(initialSegmentRules.inactiveDays) : ''
      );
      setSelectedBroadcastGroupId('');
      setCsvRecipients([]);
      setCsvFileName(null);
      setCsvParseMeta(null);
      setSelectedCampaignForAnalytics(null);
      setViewMode('composer');
    });
    return () => window.cancelAnimationFrame(rafId);
  }, [initialSegmentRules]);

  // Selected template & derived header format
  const currentTemplate = useMemo(() => {
    return templates.find((t) => t.name === selectedTemplateName) || templates[0] || null;
  }, [templates, selectedTemplateName]);

  const mediaHeaderType = useMemo<'IMAGE' | 'DOCUMENT' | 'VIDEO' | 'NONE'>(() => {
    const headerComp = currentTemplate?.components?.find((c) => c.type === 'HEADER');
    if (
      headerComp?.format === 'IMAGE' ||
      headerComp?.format === 'DOCUMENT' ||
      headerComp?.format === 'VIDEO'
    ) {
      return headerComp.format;
    }
    return 'NONE';
  }, [currentTemplate]);

  // Deduplicated body variable indices (returns 0 when template has zero {{N}} placeholders)
  const detectedVariableIndices = useMemo(() => {
    if (!currentTemplate) return [] as number[];
    const bodyComp = currentTemplate.components?.find((c) => c.type === 'BODY');
    if (!bodyComp?.text) return [] as number[];
    const matches = bodyComp.text.match(/\{\{(\d+)\}\}/g);
    if (!matches || matches.length === 0) return [] as number[];
    const unique = new Set<number>();
    for (const token of matches) {
      const idx = parseInt(token.replace(/[^\d]/g, ''), 10);
      if (Number.isFinite(idx) && idx >= 1) {
        unique.add(idx);
      }
    }
    return Array.from(unique).sort((a, b) => a - b);
  }, [currentTemplate]);

  const detectedVariableCount = detectedVariableIndices.length;

  // Real database audience calculation (forwards csvRecipients AND segmentFilters)
  useEffect(() => {
    if (viewMode !== 'composer' || !tenant) return;

    let cancelled = false;
    const timer = window.setTimeout(async () => {
      if (cancelled) return;
      setIsCalculatingAudience(true);
      try {
        const parsedInactiveDays = targetInactiveDays ? parseInt(targetInactiveDays, 10) : NaN;
        const payload: {
          tenantId: string;
          templateName?: string;
          templateLanguage?: string;
          templateCategory?: 'MARKETING' | 'UTILITY' | 'AUTHENTICATION';
          broadcastGroupId?: string;
          segmentFilters: CampaignSegmentFilters;
          csvRecipients?: CsvRecipient[];
        } = {
          tenantId: tenant.id,
          ...(selectedTemplateName ? { templateName: selectedTemplateName } : {}),
          ...(currentTemplate?.language ? { templateLanguage: currentTemplate.language } : {}),
          templateCategory: currentTemplate?.category || 'MARKETING',
          ...(csvRecipients.length === 0 && selectedBroadcastGroupId
            ? { broadcastGroupId: selectedBroadcastGroupId }
            : {}),
          segmentFilters:
            csvRecipients.length > 0
              ? { excludeOptedOut: true }
              : {
                  ...(selectedBroadcastGroupId ? { broadcastGroupId: selectedBroadcastGroupId } : {}),
                  customerIds: targetCustomerIds.length > 0 ? targetCustomerIds : undefined,
                  tags: targetTags.length > 0 ? targetTags : undefined,
                  leadStages: targetLeadStages.length > 0 ? targetLeadStages : undefined,
                  excludeOptedOut: true,
                  lastInteractionBeforeDays:
                    Number.isFinite(parsedInactiveDays) && parsedInactiveDays > 0
                      ? parsedInactiveDays
                      : undefined,
                  ...(dynamicSegment.conditions.length > 0 ? { dynamicRules: dynamicSegment } : {}),
                },
          ...(csvRecipients.length > 0 ? { csvRecipients } : {}),
        };

        const res = await apiClient<{
          audienceSize?: number;
          matchingAudienceCount?: number;
          optOutExcluded?: number;
        }>('/api/campaigns/preview-audience', {
          method: 'POST',
          body: JSON.stringify(payload),
        });

        if (cancelled) return;
        const realCount = res.audienceSize ?? res.matchingAudienceCount ?? 0;
        setAudienceCount(realCount);
        setOptOutExcluded(Number(res.optOutExcluded || 0));
      } catch (err) {
        if (cancelled) return;
        setAudienceCount(null);
        setOptOutExcluded(0);
        pushNotice(extractErrorMessage(err, 'Unable to preview audience size'), 'error');
      } finally {
        if (!cancelled) {
          setIsCalculatingAudience(false);
        }
      }
    }, 250);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [
    viewMode,
    tenant,
    selectedTemplateName,
    currentTemplate,
    selectedBroadcastGroupId,
    targetTags,
    targetLeadStages,
    targetInactiveDays,
    targetCustomerIds,
    csvRecipients,
    dynamicSegment,
    pushNotice,
  ]);

  // ── Telemetry & Delivery Audit Fetch ──
  const loadCampaignAudit = useCallback(
    async (camp: BroadcastCampaignItem, silent = false) => {
      setSelectedCampaignForAnalytics(camp);
      if (!silent) {
        setAuditSearchQuery('');
        setAuditStatusFilter('all');
        setAuditPage(1);
        setIsLoadingAudit(true);
        setRetargetSegments([]);
        setIsLoadingRetarget(true);
      }
      try {
        const [res, retargetRes] = await Promise.all([
          apiClient<CampaignAuditResponse>(`/api/campaigns/${camp._id}/audit`),
          silent
            ? Promise.resolve(null)
            : apiClient<{ segments?: RetargetSegmentItem[] }>(`/api/campaigns/${camp._id}/retarget-segments`).catch(() => ({ segments: [] })),
        ]);
        setCampaignAuditData(res);
        if (retargetRes && Array.isArray(retargetRes.segments)) {
          setRetargetSegments(retargetRes.segments);
        }
      } catch (err) {
        if (!silent) {
          pushNotice(extractErrorMessage(err, 'Unable to load campaign delivery audit'), 'error');
        }
      } finally {
        if (!silent) {
          setIsLoadingAudit(false);
          setIsLoadingRetarget(false);
        }
      }
    },
    [pushNotice]
  );

  const handleOpenRetargetComposer = (segment: { key: string; label: string; customerIds: string[] }) => {
    if (!selectedCampaignForAnalytics || segment.customerIds.length === 0) return;
    setCampaignTitle(`Retarget (${segment.label}): ${selectedCampaignForAnalytics.name}`);
    setTargetCustomerIds(segment.customerIds);
    setTargetTags([]);
    setTargetLeadStages([]);
    setTargetInactiveDays('');
    setRetargetMeta({
      campaignId: selectedCampaignForAnalytics._id,
      campaignName: selectedCampaignForAnalytics.name,
      segmentKey: segment.key,
      segmentLabel: segment.label,
    });
    setSelectedCampaignForAnalytics(null);
    setViewMode('composer');
  };

  // Live 6s status polling when inspecting a running campaign
  const inspectedCampaignId = selectedCampaignForAnalytics?._id || null;
  const inspectedCampaignStatus = selectedCampaignForAnalytics
    ? normalizeCampaignStatus(selectedCampaignForAnalytics.status)
    : null;

  useEffect(() => {
    if (
      viewMode !== 'pipeline' ||
      !inspectedCampaignId ||
      inspectedCampaignStatus !== 'running'
    ) {
      return;
    }

    let cancelled = false;
    const pollStatus = async () => {
      try {
        const live = await apiClient<BroadcastCampaignItem>(
          `/api/campaigns/${inspectedCampaignId}/status`
        );
        if (cancelled) return;
        setSelectedCampaignForAnalytics((prev) =>
          prev && prev._id === inspectedCampaignId ? { ...prev, ...live } : prev
        );
        setCampaigns((prev) =>
          prev.map((c) => (c._id === inspectedCampaignId ? { ...c, ...live } : c))
        );
        const auditRes = await apiClient<CampaignAuditResponse>(
          `/api/campaigns/${inspectedCampaignId}/audit`
        );
        if (!cancelled) {
          setCampaignAuditData(auditRes);
        }
      } catch {
        // Keep silent during background polling; next tick retries cleanly
      }
    };

    const intervalId = window.setInterval(() => {
      void pollStatus();
    }, 6000);

    return () => {
      cancelled = true;
      window.clearInterval(intervalId);
    };
  }, [viewMode, inspectedCampaignId, inspectedCampaignStatus]);

  // In-flight Pause / Resume (case-normalized)
  const handleTogglePause = async (camp: BroadcastCampaignItem) => {
    const normalized = normalizeCampaignStatus(camp.status);
    const isResuming = normalized === 'paused';
    const endpoint = isResuming ? 'resume' : 'pause';
    setBusyActionId(camp._id);
    try {
      await apiClient(`/api/campaigns/${camp._id}/${endpoint}`, { method: 'POST' });
      const nextStatus = isResuming ? 'scheduled' : 'paused';
      if (selectedCampaignForAnalytics?._id === camp._id) {
        setSelectedCampaignForAnalytics((prev) => (prev ? { ...prev, status: nextStatus } : prev));
      }
      await fetchCampaigns();
      pushNotice(
        isResuming ? `Resumed "${camp.name}"` : `Paused "${camp.name}"`,
        'success'
      );
    } catch (err) {
      pushNotice(
        extractErrorMessage(
          err,
          isResuming ? 'Unable to resume campaign' : 'Unable to pause campaign'
        ),
        'error'
      );
    } finally {
      setBusyActionId(null);
    }
  };

  // In-flight Cancel (confirmed via TahoeConfirmPopover)
  const handleConfirmCancelCampaign = async () => {
    if (!cancelConfirmState) return;
    const target = cancelConfirmState.campaign;
    setIsCancelling(true);
    try {
      await apiClient(`/api/campaigns/${target._id}/cancel`, { method: 'POST' });
      setCancelConfirmState(null);
      if (selectedCampaignForAnalytics?._id === target._id) {
        setSelectedCampaignForAnalytics((prev) =>
          prev ? { ...prev, status: 'cancelled' } : prev
        );
        void loadCampaignAudit({ ...target, status: 'cancelled' }, true);
      }
      await fetchCampaigns();
      pushNotice(`Cancelled remaining dispatches for "${target.name}"`, 'success');
    } catch (err) {
      pushNotice(extractErrorMessage(err, 'Unable to cancel campaign'), 'error');
    } finally {
      setIsCancelling(false);
    }
  };

  // Maker-Checker Approval Toggle & Actions
  const handleToggleRequireApproval = async (nextVal: boolean) => {
    if (!tenant?.slug) return;
    const prev = campaignRequireApproval;
    setCampaignRequireApproval(nextVal);
    setIsUpdatingApprovalSetting(true);
    try {
      await apiClient(`/api/tenants/${encodeURIComponent(tenant.slug)}/settings`, {
        method: 'PUT',
        body: JSON.stringify({
          settings: { campaignRequireApproval: nextVal },
        }),
      });
      pushNotice(
        nextVal
          ? 'Agent campaigns now require admin approval before dispatch'
          : 'Agent campaigns will schedule directly without approval',
        'success'
      );
    } catch (err) {
      setCampaignRequireApproval(prev);
      pushNotice(extractErrorMessage(err, 'Unable to update approval setting'), 'error');
    } finally {
      setIsUpdatingApprovalSetting(false);
    }
  };

  const handleApproveCampaign = async (camp: BroadcastCampaignItem) => {
    setBusyActionId(camp._id);
    try {
      await apiClient(`/api/campaigns/${camp._id}/approve`, { method: 'POST' });
      if (selectedCampaignForAnalytics?._id === camp._id) {
        setSelectedCampaignForAnalytics((prev) =>
          prev ? { ...prev, status: 'scheduled' } : prev
        );
      }
      await fetchCampaigns();
      pushNotice(`Approved and scheduled "${camp.name}"`, 'success');
    } catch (err) {
      pushNotice(extractErrorMessage(err, 'Unable to approve campaign'), 'error');
    } finally {
      setBusyActionId(null);
    }
  };

  const handleConfirmRejectCampaign = async () => {
    if (!rejectPopoverState) return;
    const target = rejectPopoverState.campaign;
    const trimmedReason = rejectReason.trim() || 'Rejected by administrator';
    setIsRejecting(true);
    try {
      await apiClient(`/api/campaigns/${target._id}/reject`, {
        method: 'POST',
        body: JSON.stringify({ reason: trimmedReason }),
      });
      setRejectPopoverState(null);
      setRejectReason('');
      if (selectedCampaignForAnalytics?._id === target._id) {
        setSelectedCampaignForAnalytics((prev) =>
          prev ? { ...prev, status: 'rejected', rejectedReason: trimmedReason } : prev
        );
      }
      await fetchCampaigns();
      pushNotice(`Rejected "${target.name}"`, 'info');
    } catch (err) {
      pushNotice(extractErrorMessage(err, 'Unable to reject campaign'), 'error');
    } finally {
      setIsRejecting(false);
    }
  };

  // Broadcast Recipient Groups & Dynamic Saved Segments Handlers
  const startNewGroupDraft = useCallback(() => {
    setActiveGroupId('__new__');
    setGroupName('');
    setGroupDescription('');
    setGroupType('static');
    setGroupRuleMatch('all');
    setGroupRuleConditions([{ field: 'tags', operator: 'equals', value: '' }]);
    setGroupCustomerIds([]);
    setGroupRestrictedToTeams(false);
    setGroupAllowedUserIds([]);
  }, []);

  const selectGroupForEdit = useCallback((group: BroadcastGroupItem) => {
    setActiveGroupId(group._id);
    setGroupName(group.name || '');
    setGroupDescription(group.description || '');
    setGroupType(group.type === 'dynamic' ? 'dynamic' : 'static');
    setGroupRuleMatch(group.dynamicRules?.match === 'any' ? 'any' : 'all');
    setGroupRuleConditions(
      Array.isArray(group.dynamicRules?.conditions) && group.dynamicRules.conditions.length > 0
        ? group.dynamicRules.conditions.map((c) => ({
            field: c.field || 'tags',
            operator: c.operator || 'equals',
            value: c.value !== undefined && c.value !== null ? String(c.value) : '',
          }))
        : [{ field: 'tags', operator: 'equals', value: '' }]
    );
    setGroupCustomerIds(Array.isArray(group.customerIds) ? group.customerIds.map(String) : []);
    setGroupRestrictedToTeams(Boolean(group.restrictedToTeams));
    setGroupAllowedUserIds(
      Array.isArray(group.allowedUserIds) ? group.allowedUserIds.map(String) : []
    );
  }, []);

  const openGroupsModal = useCallback(
    (initialGroupId?: string) => {
      setIsGroupsModalOpen(true);
      void fetchBroadcastGroups();
      void fetchTeamMembers();
      if (initialGroupId) {
        const found = broadcastGroups.find((g) => g._id === initialGroupId);
        if (found) {
          selectGroupForEdit(found);
          return;
        }
      }
      if (broadcastGroups.length > 0) {
        selectGroupForEdit(broadcastGroups[0]);
      } else {
        startNewGroupDraft();
      }
    },
    [broadcastGroups, fetchBroadcastGroups, fetchTeamMembers, selectGroupForEdit, startNewGroupDraft]
  );

  const handleSaveBroadcastGroup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tenant) return;
    const trimmedName = groupName.trim();
    if (!trimmedName) {
      pushNotice('Group name is required', 'error');
      return;
    }

    const cleanedConditions =
      groupType === 'dynamic'
        ? groupRuleConditions
            .filter((c) => c.field.trim().length > 0)
            .map((c) => ({
              field: c.field.trim(),
              operator: c.operator,
              value:
                c.operator === 'exists'
                  ? String(c.value || 'true').toLowerCase() !== 'false'
                  : c.value ?? '',
            }))
        : [];

    setIsSavingGroup(true);
    try {
      const payload = {
        tenantId: tenant.id,
        name: trimmedName,
        description: groupDescription.trim(),
        type: groupType,
        ...(groupType === 'static' ? { customerIds: groupCustomerIds } : {}),
        dynamicRules: {
          match: groupRuleMatch,
          conditions: cleanedConditions,
        },
        restrictedToTeams: groupRestrictedToTeams,
        allowedUserIds: groupAllowedUserIds,
      };

      const isCreating = activeGroupId === '__new__';
      const res = await apiClient<{ group?: BroadcastGroupItem }>(
        isCreating ? '/api/broadcast-groups' : `/api/broadcast-groups/${activeGroupId}`,
        {
          method: isCreating ? 'POST' : 'PUT',
          body: JSON.stringify(payload),
        }
      );

      await fetchBroadcastGroups();
      if (res?.group?._id) {
        selectGroupForEdit(res.group);
      }
      pushNotice(
        isCreating
          ? `Created "${trimmedName}"`
          : `Updated "${trimmedName}"`,
        'success'
      );
    } catch (err) {
      pushNotice(extractErrorMessage(err, 'Unable to save broadcast group'), 'error');
    } finally {
      setIsSavingGroup(false);
    }
  };

  const handleConfirmDeleteGroup = async () => {
    if (!deleteGroupConfirm) return;
    const target = deleteGroupConfirm.group;
    setIsDeletingGroup(true);
    try {
      await apiClient(`/api/broadcast-groups/${target._id}`, { method: 'DELETE' });
      setDeleteGroupConfirm(null);
      if (selectedBroadcastGroupId === target._id) {
        setSelectedBroadcastGroupId('');
      }
      await fetchBroadcastGroups();
      if (activeGroupId === target._id) {
        startNewGroupDraft();
      }
      pushNotice(`Deleted "${target.name}"`, 'success');
    } catch (err) {
      pushNotice(extractErrorMessage(err, 'Unable to delete broadcast group'), 'error');
    } finally {
      setIsDeletingGroup(false);
    }
  };

  const handleAddStaticMember = async (customerId: string) => {
    if (activeGroupId === '__new__') {
      setGroupCustomerIds((prev) => (prev.includes(customerId) ? prev : [...prev, customerId]));
      return;
    }
    setIsMutatingGroupMember(true);
    try {
      const res = await apiClient<{ group?: BroadcastGroupItem }>(
        `/api/broadcast-groups/${activeGroupId}/members`,
        {
          method: 'POST',
          body: JSON.stringify({ customerIds: [customerId] }),
        }
      );
      if (res?.group) {
        selectGroupForEdit(res.group);
        setBroadcastGroups((prev) =>
          prev.map((g) => (g._id === res.group!._id ? res.group! : g))
        );
      }
      pushNotice('Added recipient to group', 'success');
    } catch (err) {
      pushNotice(extractErrorMessage(err, 'Unable to add recipient'), 'error');
    } finally {
      setIsMutatingGroupMember(false);
    }
  };

  const handleRemoveStaticMember = async (customerId: string) => {
    if (activeGroupId === '__new__') {
      setGroupCustomerIds((prev) => prev.filter((id) => id !== customerId));
      return;
    }
    setIsMutatingGroupMember(true);
    try {
      const res = await apiClient<{ group?: BroadcastGroupItem }>(
        `/api/broadcast-groups/${activeGroupId}/members`,
        {
          method: 'DELETE',
          body: JSON.stringify({ customerIds: [customerId] }),
        }
      );
      if (res?.group) {
        selectGroupForEdit(res.group);
        setBroadcastGroups((prev) =>
          prev.map((g) => (g._id === res.group!._id ? res.group! : g))
        );
      }
      pushNotice('Removed recipient from group', 'info');
    } catch (err) {
      pushNotice(extractErrorMessage(err, 'Unable to remove recipient'), 'error');
    } finally {
      setIsMutatingGroupMember(false);
    }
  };

  const handleSaveGroupAccess = async () => {
    if (activeGroupId === '__new__') return;
    setIsSavingGroupAccess(true);
    try {
      const res = await apiClient<{ group?: BroadcastGroupItem }>(
        `/api/broadcast-groups/${activeGroupId}/access`,
        {
          method: 'PUT',
          body: JSON.stringify({
            restrictedToTeams: groupRestrictedToTeams,
            allowedUserIds: groupAllowedUserIds,
          }),
        }
      );
      if (res?.group) {
        selectGroupForEdit(res.group);
        setBroadcastGroups((prev) =>
          prev.map((g) => (g._id === res.group!._id ? res.group! : g))
        );
      }
      pushNotice('Updated team access controls', 'success');
    } catch (err) {
      pushNotice(extractErrorMessage(err, 'Unable to update team access'), 'error');
    } finally {
      setIsSavingGroupAccess(false);
    }
  };

  // Reset composer draft helper
  const resetComposerDraft = useCallback(() => {
    const slot = getDefaultScheduleSlot();
    setCampaignTitle(`Broadcast ${new Date().toLocaleDateString('en-IN')}`);
    setMediaHeaderUrl('');
    setParamMappings(DEFAULT_PARAM_MAPPINGS);
    setSelectedBroadcastGroupId('');
    setTargetTags([]);
    setTargetLeadStages([]);
    setTargetCustomerIds([]);
    setTargetInactiveDays('');
    setDentalTreatments([]);
    setDentalRecallOverdueDays('');
    setHasPendingBalance(false);
    setSalonServices([]);
    setMembershipExpiring(false);
    setPropertyTags([]);
    setBudgetTier('');
    setCsvRecipients([]);
    setCsvColumns([]);
    setCsvVariableMap({});
    setCsvFileName(null);
    setCsvParseMeta(null);
    setDynamicSegment({ logic: 'AND', conditions: [] });
    setChannelMode('whatsapp');
    setVoiceScript('');
    setFrequencyCapHours(0);
    setAbTestEnabled(false);
    setAbVariantBTemplate('');
    if (csvInputRef.current) csvInputRef.current.value = '';
    setPacingRate(80);
    setQuietHoursEnabled(true);
    setScheduleType('immediate');
    setScheduledDate(slot.date);
    setScheduledTime(slot.time);
    setAudienceCount(null);
    setOptOutExcluded(0);
    setComposerError(null);
  }, []);

  const openFreshComposer = useCallback(() => {
    resetComposerDraft();
    setSelectedCampaignForAnalytics(null);
    setViewMode('composer');
  }, [resetComposerDraft]);

  // Full Clone Campaign (fetches full config including segmentFilters, templateParams, pacing, media)
  const handleCloneCampaign = async (camp: BroadcastCampaignItem) => {
    setBusyActionId(camp._id);
    let full: BroadcastCampaignItem = camp;
    try {
      const detailed = await apiClient<BroadcastCampaignItem>(
        `/api/campaigns/${camp._id}/status`
      );
      if (detailed && detailed._id) {
        full = detailed;
      }
    } catch {
      // Fallback to list record if status endpoint is unreachable
    } finally {
      setBusyActionId(null);
    }

    const slot = getDefaultScheduleSlot();
    setCampaignTitle(`${full.name} (Copy)`);
    if (full.templateName) {
      setSelectedTemplateName(full.templateName);
    }
    setMediaHeaderUrl(full.mediaHeaderUrl || '');

    // Restore template parameters into paramMappings
    if (Array.isArray(full.templateParams) && full.templateParams.length > 0) {
      const restored: Record<number, ParamMapping> = { ...DEFAULT_PARAM_MAPPINGS };
      full.templateParams.forEach((rawParam, idx) => {
        const varNum = idx + 1;
        const trimmed = String(rawParam || '').trim();
        if (/^\{\{\s*name\s*\}\}$/i.test(trimmed)) {
          restored[varNum] = { source: 'name', customValue: '', fallback: 'Valued Client' };
        } else if (/^\{\{\s*first_name\s*\}\}$/i.test(trimmed)) {
          restored[varNum] = { source: 'first_name', customValue: '', fallback: 'Valued Client' };
        } else if (/^\{\{\s*phone\s*\}\}$/i.test(trimmed)) {
          restored[varNum] = { source: 'phone', customValue: '', fallback: '' };
        } else {
          restored[varNum] = { source: 'custom', customValue: trimmed, fallback: trimmed };
        }
      });
      setParamMappings(restored);
    } else {
      setParamMappings(DEFAULT_PARAM_MAPPINGS);
    }

    const seg = full.segmentFilters;
    setSelectedBroadcastGroupId(
      full.broadcastGroupId || seg?.broadcastGroupId || ''
    );
    setTargetTags(seg?.tags || full.tags || []);
    setTargetLeadStages(seg?.leadStages || []);
    setTargetCustomerIds(seg?.customerIds || []);
    setTargetInactiveDays(
      seg?.lastInteractionBeforeDays ? String(seg.lastInteractionBeforeDays) : ''
    );

    const domainFilters = full.domainContext?.filters;
    setDentalTreatments(domainFilters?.dentalTreatments || []);
    setDentalRecallOverdueDays(domainFilters?.dentalRecallOverdueDays || '');
    setHasPendingBalance(Boolean(domainFilters?.hasPendingBalance));
    setSalonServices(domainFilters?.salonServices || []);
    setMembershipExpiring(Boolean(domainFilters?.membershipExpiring));
    setPropertyTags(domainFilters?.propertyTags || []);
    setBudgetTier(domainFilters?.budgetTier || '');

    setPacingRate(full.pacing?.ratePerSecond || 80);
    setQuietHoursEnabled(full.pacing?.quietHoursEnabled ?? true);
    setScheduleType('immediate');
    setScheduledDate(slot.date);
    setScheduledTime(slot.time);

    setCsvRecipients([]);
    setCsvColumns([]);
    setCsvVariableMap({});
    setCsvFileName(null);
    setCsvParseMeta(null);
    setDynamicSegment({ logic: 'AND', conditions: [] });
    setChannelMode('whatsapp');
    setVoiceScript('');
    setFrequencyCapHours(0);
    setAbTestEnabled(false);
    setAbVariantBTemplate('');
    if (csvInputRef.current) csvInputRef.current.value = '';
    setAudienceCount(null);
    setOptOutExcluded(0);
    setComposerError(null);
    setSelectedCampaignForAnalytics(null);
    setViewMode('composer');
    pushNotice(`Cloned settings from "${full.name}"`, 'info');
  };

  // Real RFC-4180 CSV Upload Handler
  const handleCsvUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setCsvFileName(file.name);
    setComposerError(null);
    const reader = new FileReader();
    reader.onload = (event) => {
      const text = typeof event.target?.result === 'string' ? event.target.result : '';
      if (!text.trim()) {
        setCsvRecipients([]);
        setCsvParseMeta({ totalDataRows: 0, invalidCount: 0, duplicateCount: 0 });
        pushNotice('Uploaded CSV file is empty', 'error');
        return;
      }

      const parsed = parseBroadcastCsv(text);
      const firstHeaderLine = text.split(/\r?\n/).find((l) => l.trim().length > 0) || '';
      const parsedHeaders = firstHeaderLine
        .split(',')
        .map((h) => h.replace(/^"|"$/g, '').trim())
        .filter(Boolean);
      setCsvColumns(parsedHeaders);
      setCsvRecipients(parsed.recipients);
      setCsvParseMeta({
        totalDataRows: parsed.totalDataRows,
        invalidCount: parsed.invalidCount,
        duplicateCount: parsed.duplicateCount,
      });

      if (parsed.recipients.length === 0) {
        pushNotice('No valid phone numbers detected in CSV file', 'error');
      } else {
        pushNotice(
          `Parsed ${parsed.recipients.length.toLocaleString('en-IN')} valid contacts from ${file.name}`,
          'success'
        );
      }
    };
    reader.onerror = () => {
      pushNotice('Unable to read the selected CSV file', 'error');
    };
    reader.readAsText(file);
  };

  const handleClearCsv = () => {
    setCsvRecipients([]);
    setCsvFileName(null);
    setCsvParseMeta(null);
    if (csvInputRef.current) {
      csvInputRef.current.value = '';
    }
  };

  // ── Launch Broadcast Submission ──
  const handleLaunchBroadcast = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tenant || !selectedTemplateName) return;

    setComposerError(null);

    if (audienceCount === null || audienceCount === 0) {
      setComposerError('No eligible recipients match this audience selection');
      return;
    }

    let scheduledDateObj: Date;
    if (scheduleType === 'immediate') {
      scheduledDateObj = new Date(Date.now() + 60 * 1000);
    } else {
      if (!scheduledDate || !scheduledTime) {
        setComposerError('Choose both a date and time for a scheduled broadcast');
        return;
      }
      scheduledDateObj = new Date(`${scheduledDate}T${scheduledTime}:00`);
      if (Number.isNaN(scheduledDateObj.getTime()) || scheduledDateObj.getTime() <= Date.now()) {
        setComposerError('Scheduled date and time must be in the future');
        return;
      }
    }

    setIsSubmitting(true);
    try {
      const paramsArray: string[] = [];
      if (detectedVariableIndices.length > 0) {
        const maxVarIndex = Math.max(...detectedVariableIndices);
        for (let i = 1; i <= maxVarIndex; i++) {
          const mapping = paramMappings[i] || {
            source: 'name',
            customValue: '',
            fallback: 'Valued Client',
          };
          if (mapping.source === 'name') paramsArray.push('{{name}}');
          else if (mapping.source === 'first_name') paramsArray.push('{{first_name}}');
          else if (mapping.source === 'phone') paramsArray.push('{{phone}}');
          else paramsArray.push(mapping.customValue || mapping.fallback);
        }
      }

      const parsedInactiveDays = targetInactiveDays ? parseInt(targetInactiveDays, 10) : NaN;
      const finalName = campaignTitle.trim() || `Broadcast ${selectedTemplateName}`;
      const isAdvisorMatched = senderSelection === '__assigned_agent__';
      const isContactLastLine = senderSelection === '__contact_last__';
      const resolvedSenderMode = isAdvisorMatched
        ? 'assigned_agent_channel'
        : isContactLastLine
          ? 'contact_last_channel'
          : 'single_channel';
      const resolvedChannelPhoneId =
        senderSelection !== 'default' && !isAdvisorMatched && !isContactLastLine
          ? senderSelection
          : undefined;

      const res = await apiClient<{
        message?: string;
        campaign?: { status?: string };
      }>('/api/campaigns', {
        method: 'POST',
        body: JSON.stringify({
          tenantId: tenant.id,
          name: finalName,
          templateName: selectedTemplateName,
          templateLanguage: currentTemplate?.language || 'en',
          templateCategory: currentTemplate?.category || 'MARKETING',
          templateParams: paramsArray,
          senderMode: resolvedSenderMode,
          ...(resolvedChannelPhoneId ? { channelPhoneNumberId: resolvedChannelPhoneId } : {}),
          mediaHeaderUrl: mediaHeaderUrl.trim() || undefined,
          domainContext: {
            industry: activeDomain,
            filters: {
              dentalTreatments,
              dentalRecallOverdueDays,
              hasPendingBalance,
              salonServices,
              membershipExpiring,
              propertyTags,
              budgetTier,
            },
          },
          pacing: {
            ratePerSecond: pacingRate,
            quietHoursEnabled,
          },
          ...(csvRecipients.length === 0 && selectedBroadcastGroupId
            ? { broadcastGroupId: selectedBroadcastGroupId }
            : {}),
          segmentFilters:
            csvRecipients.length > 0
              ? { excludeOptedOut: true }
              : {
                  ...(selectedBroadcastGroupId ? { broadcastGroupId: selectedBroadcastGroupId } : {}),
                  customerIds: targetCustomerIds.length > 0 ? targetCustomerIds : undefined,
                  tags: targetTags.length > 0 ? targetTags : undefined,
                  leadStages: targetLeadStages.length > 0 ? targetLeadStages : undefined,
                  excludeOptedOut: true,
                  lastInteractionBeforeDays:
                    Number.isFinite(parsedInactiveDays) && parsedInactiveDays > 0
                      ? parsedInactiveDays
                      : undefined,
                  ...(dynamicSegment.conditions.length > 0 ? { dynamicRules: dynamicSegment } : {}),
                },
          csvRecipients: csvRecipients.length > 0 ? csvRecipients : undefined,
          ...(Object.keys(csvVariableMap).length > 0 ? { csvVariableMap } : {}),
          channelMode,
          ...(channelMode === 'ai_voice_broadcast' && voiceScript.trim()
            ? { voiceScript: voiceScript.trim() }
            : {}),
          ...(frequencyCapHours > 0 ? { frequencyCapHours } : {}),
          ...(abTestEnabled && abVariantBTemplate
            ? {
                abTest: {
                  enabled: true,
                  splitPercent: abSplitPercent,
                  variantBTemplateName: abVariantBTemplate,
                  metric: abMetric,
                },
              }
            : {}),
          scheduledAt: scheduledDateObj.toISOString(),
          timezone: campaignTimezone || 'Asia/Kolkata',
          ...(retargetMeta ? { retargetFromCampaignId: retargetMeta.campaignId, retargetSegment: retargetMeta.segmentKey } : {}),
        }),
      });

      setRetargetMeta(null);
      setViewMode('pipeline');
      onRefreshWallet();
      await fetchCampaigns();
      emitWorkspaceAction('campaign_launched', { targetName: finalName });
      const createdPendingApproval = res?.campaign?.status === 'pending_approval';
      pushNotice(
        createdPendingApproval
          ? `Broadcast "${finalName}" submitted for admin approval`
          : scheduleType === 'immediate'
            ? `Broadcast "${finalName}" queued for dispatch`
            : `Broadcast "${finalName}" scheduled`,
        createdPendingApproval ? 'info' : 'success'
      );
    } catch (err) {
      const msg = extractErrorMessage(err, 'Failed to queue broadcast campaign');
      setComposerError(msg);
      pushNotice(msg, 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  // Quick Vertical Preset Handlers
  const applyDomainPreset = (preset: BroadcastPresetItem) => {
    setCampaignTitle(preset.title);
    setTargetTags(preset.tags);
    setTargetCustomerIds([]);
    handleClearCsv();
    if (preset.inactiveDays) {
      setTargetInactiveDays(preset.inactiveDays);
    } else {
      setTargetInactiveDays('');
    }
    if (preset.id === 'hygiene_recall') {
      setDentalTreatments(['Hygiene & Scaling']);
      setDentalRecallOverdueDays('180');
    } else if (preset.id === 'pending_ledger') {
      setHasPendingBalance(true);
    }
    const matchedTpl = templates.find(
      (tpl) => tpl.category === preset.category || tpl.name.includes('recall')
    );
    if (matchedTpl) setSelectedTemplateName(matchedTpl.name);
  };

  // ── Real Live Aggregates from DB Campaigns (zero mock data) ──
  const pipelineMetrics = useMemo(() => {
    let pendingApprovalCount = 0;
    let runningCount = 0;
    let scheduledCount = 0;
    let pausedCount = 0;
    let completedCount = 0;
    let failedCampaignCount = 0;
    let rejectedCount = 0;
    let totalRecipients = 0;
    let totalSent = 0;
    let totalDelivered = 0;
    let totalRead = 0;
    let totalFailedMessages = 0;
    let totalEstimatedSpend = 0;

    for (const c of campaigns) {
      const st = normalizeCampaignStatus(c.status);
      if (st === 'pending_approval') pendingApprovalCount += 1;
      else if (st === 'running') runningCount += 1;
      else if (st === 'scheduled') scheduledCount += 1;
      else if (st === 'paused') pausedCount += 1;
      else if (st === 'completed') completedCount += 1;
      else if (st === 'failed') failedCampaignCount += 1;
      else if (st === 'rejected') rejectedCount += 1;

      const recipients = Number(c.totalRecipients || 0);
      const delivered = Number(c.deliveredCount || 0);
      const sent = Math.max(Number(c.sentCount || 0), delivered);
      const read = Number(c.readCount || 0);
      const failed = Number(c.failedCount || 0);
      const cost =
        typeof c.estimatedCost === 'number' && Number.isFinite(c.estimatedCost)
          ? c.estimatedCost
          : 0;

      totalRecipients += recipients;
      totalSent += sent;
      totalDelivered += delivered;
      totalRead += read;
      totalFailedMessages += failed;
      totalEstimatedSpend += cost;
    }

    const deliveryRatePct =
      totalRecipients > 0
        ? Math.min(100, Math.round((totalDelivered / totalRecipients) * 100))
        : null;
    const readRatePct =
      totalDelivered > 0
        ? Math.min(100, Math.round((totalRead / totalDelivered) * 100))
        : null;

    const recentDispatches = campaigns
      .slice(0, 7)
      .reverse()
      .map((c) => Math.max(Number(c.sentCount || 0), Number(c.deliveredCount || 0), Number(c.totalRecipients || 0)));

    return {
      totalCampaigns: campaigns.length,
      pendingApprovalCount,
      runningCount,
      scheduledCount,
      pausedCount,
      completedCount,
      failedCampaignCount,
      rejectedCount,
      totalRecipients,
      totalSent,
      totalDelivered,
      totalRead,
      totalFailedMessages,
      totalEstimatedSpend,
      deliveryRatePct,
      readRatePct,
      recentDispatches,
    };
  }, [campaigns]);

  // Real tenant default WhatsApp channel metadata
  const defaultChannel = useMemo(() => {
    if (!tenant?.channels || tenant.channels.length === 0) return null;
    return tenant.channels.find((ch) => ch.isDefault) || tenant.channels[0] || null;
  }, [tenant]);

  // Filtered campaigns (strictly case-normalized status!)
  const filteredCampaigns = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return campaigns.filter((c) => {
      const normalized = normalizeCampaignStatus(c.status);
      if (activeTabFilter !== 'all' && normalized !== activeTabFilter) {
        return false;
      }
      if (q) {
        const tagList = c.tags || c.segmentFilters?.tags || [];
        const matchName = (c.name || '').toLowerCase().includes(q);
        const matchTemplate = (c.templateName || '').toLowerCase().includes(q);
        const matchStatus = normalized.includes(q);
        const matchTag = tagList.some((t) => t.toLowerCase().includes(q));
        if (!matchName && !matchTemplate && !matchStatus && !matchTag) {
          return false;
        }
      }
      return true;
    });
  }, [campaigns, activeTabFilter, searchQuery]);

  const { pagedItems: paginatedCampaigns, safePage } = useMemo(
    () => paginateSalonItems(filteredCampaigns, currentPage, dynamicPageSize),
    [filteredCampaigns, currentPage, dynamicPageSize]
  );

  // Audit table filtering & pagination (null-safe on r.phone, zero silent .slice(0, 30) truncation)
  const filteredAuditRecipients = useMemo(() => {
    const all = campaignAuditData?.recipients || [];
    const q = auditSearchQuery.trim().toLowerCase();
    return all.filter((r) => {
      const st = String(r.status || 'pending').trim().toLowerCase();
      if (auditStatusFilter !== 'all') {
        if (auditStatusFilter === 'pending') {
          if (st !== 'pending' && st !== 'queued' && st !== 'processing') return false;
        } else if (st !== auditStatusFilter) {
          return false;
        }
      }
      if (q) {
        const phoneStr = String(r.phone || '').toLowerCase();
        const errStr = String(r.error || '').toLowerCase();
        if (!phoneStr.includes(q) && !st.includes(q) && !errStr.includes(q)) {
          return false;
        }
      }
      return true;
    });
  }, [campaignAuditData, auditSearchQuery, auditStatusFilter]);

  const {
    pagedItems: paginatedAuditRecipients,
    safePage: safeAuditPage,
    totalPages: totalAuditPages,
  } = useMemo(
    () => paginateSalonItems(filteredAuditRecipients, auditPage, AUDIT_PAGE_SIZE),
    [filteredAuditRecipients, auditPage]
  );

  // Export Audit CSV (prefers server /api/campaigns/:id/audit/csv, with local fallback)
  const handleExportAuditCsv = async () => {
    if (!selectedCampaignForAnalytics) return;
    const safeFileName = (selectedCampaignForAnalytics.name || 'broadcast')
      .replace(/[^a-z0-9-_]+/gi, '_')
      .toLowerCase();
    try {
      const token = await getAuthToken();
      const res = await fetch(`/api/campaigns/${encodeURIComponent(selectedCampaignForAnalytics._id)}/audit/csv`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (res.ok) {
        const csvText = await res.text();
        const blob = new Blob([csvText], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `${safeFileName}_delivery_audit.csv`;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(url);
        pushNotice('Exported server delivery audit CSV', 'success');
        return;
      }
    } catch {
      // fallback to client CSV below
    }
    const rows = filteredAuditRecipients;
    const lines = [
      ['Phone', 'Status', 'Timestamp', 'Error'].map(escapeCsvCell).join(','),
      ...rows.map((r) =>
        [
          r.phone || '',
          formatAuditStatusMeta(r.status).label,
          r.timestamp ? formatDateTimeShort(r.timestamp) : '',
          r.error || '',
        ]
          .map(escapeCsvCell)
          .join(',')
      ),
    ];

    const blob = new Blob([lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${safeFileName}_delivery_audit.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    pushNotice(
      `Exported ${rows.length.toLocaleString('en-IN')} audit rows to CSV`,
      'success'
    );
  };

  // Meta Pay-As-You-Go Estimated Rate Card (Composer Forecast)
  const templateCategory = currentTemplate?.category || 'MARKETING';
  const metaCategoryRate =
    templateCategory === 'MARKETING' ? 0.85 : templateCategory === 'UTILITY' ? 0.4 : 0.15;
  const estimatedTentativeSpend =
    audienceCount !== null ? (audienceCount * metaCategoryRate).toFixed(2) : null;
  const estimatedTentativeMax =
    audienceCount !== null ? (audienceCount * metaCategoryRate * 1.05).toFixed(2) : null;

  // Live preview sample substitution
  const previewBodyText = useMemo(() => {
    const sample =
      verticalProfile.previewSamples[activePreviewSampleIndex] || verticalProfile.previewSamples[0];
    const bodyComp = currentTemplate?.components?.find((c) => c.type === 'BODY');
    if (!bodyComp?.text) {
      return `Hello ${sample.name}, select an approved WhatsApp template to preview message formatting`;
    }

    let hydrated = bodyComp.text;
    for (const varNum of detectedVariableIndices) {
      const mapping = paramMappings[varNum] || {
        source: 'name',
        customValue: '',
        fallback: 'Valued Client',
      };
      let val = mapping.fallback;
      if (mapping.source === 'name') val = sample.name;
      else if (mapping.source === 'first_name') val = sample.name.split(' ')[0];
      else if (mapping.source === 'phone') val = sample.phone;
      else if (mapping.source === 'doctor') val = sample.doctor;
      else if (mapping.source === 'date') val = sample.date;
      else if (mapping.source === 'treatment') val = sample.treatment;
      else if (mapping.source === 'custom') val = mapping.customValue || mapping.fallback;

      const regex = new RegExp(`\\{\\{${varNum}\\}\\}`, 'g');
      hydrated = hydrated.replace(regex, val);
    }
    return hydrated;
  }, [
    currentTemplate,
    paramMappings,
    verticalProfile.previewSamples,
    activePreviewSampleIndex,
    detectedVariableIndices,
  ]);

  const inspectedStatusMeta = selectedCampaignForAnalytics
    ? CAMPAIGN_STATUS_META[normalizeCampaignStatus(selectedCampaignForAnalytics.status)]
    : null;

  const todayIso = useMemo(() => getLocalTodayIso(), []);
  const tierDisplay = formatMessagingTier(defaultChannel?.messagingLimitTier);
  const qualityDisplay = formatQualityRating(defaultChannel?.qualityRating);

  return (
    <MotionConfig reducedMotion="user">
      <div
        id="broadcast-workspace"
        data-tahoe-tooltip-scope="true"
        className="@container relative flex-1 min-h-0 min-w-0 flex flex-col overflow-hidden salon-tahoe-canvas text-slate-900 dark:text-zinc-100 font-sans"
      >
        <TahoeDelegatedTooltips />
        <SalonNoticeToast notice={notice} onDismiss={dismissNotice} />

        {/* Anchored macOS Tahoe Confirmation Popover for Campaign Cancellation */}
        <TahoeConfirmPopover
          open={Boolean(cancelConfirmState)}
          title="Cancel Broadcast Campaign"
          description={
            cancelConfirmState
              ? `Stop remaining queued messages for "${cancelConfirmState.campaign.name}"? Messages already sent cannot be recalled`
              : ''
          }
          confirmLabel="Cancel Remaining"
          cancelLabel="Keep Active"
          tone="danger"
          accentTheme="teal"
          isBusy={isCancelling}
          anchorEl={cancelConfirmState?.anchorEl ?? null}
          onConfirm={handleConfirmCancelCampaign}
          onCancel={() => {
            if (!isCancelling) setCancelConfirmState(null);
          }}
        />

        {/* Anchored macOS Tahoe Confirmation Popover for Broadcast Group Deletion */}
        <TahoeConfirmPopover
          open={Boolean(deleteGroupConfirm)}
          title="Delete Broadcast Group"
          description={
            deleteGroupConfirm
              ? `Delete "${deleteGroupConfirm.group.name}"? Campaigns referencing past dispatches will remain in audit history`
              : ''
          }
          confirmLabel="Delete Group"
          cancelLabel="Keep Group"
          tone="danger"
          accentTheme="teal"
          isBusy={isDeletingGroup}
          anchorEl={deleteGroupConfirm?.anchorEl ?? null}
          onConfirm={handleConfirmDeleteGroup}
          onCancel={() => {
            if (!isDeletingGroup) setDeleteGroupConfirm(null);
          }}
        />

        {/* Anchored macOS Tahoe Reject Campaign Reason Popover */}
        <TahoeAnchoredPopover
          open={Boolean(rejectPopoverState)}
          onClose={() => {
            if (!isRejecting) {
              setRejectPopoverState(null);
              setRejectReason('');
            }
          }}
          anchorEl={rejectPopoverState?.anchorEl ?? null}
          preferredPlacement="auto"
          width={336}
          ariaLabel="Reject campaign with reason"
          role="dialog"
        >
          {rejectPopoverState && (
            <div className="p-4 space-y-3">
              <div className="space-y-1">
                <h3 className="text-[13.5px] font-semibold text-slate-900 dark:text-white leading-snug">
                  Reject Campaign
                </h3>
                <p className="text-xs text-slate-500 dark:text-zinc-400 leading-relaxed break-words">
                  Provide a reason for rejecting &ldquo;{rejectPopoverState.campaign.name}&rdquo;
                </p>
              </div>
              <textarea
                rows={3}
                value={rejectReason}
                onChange={(e) => setRejectReason(e.target.value)}
                placeholder="Reason for rejection (e.g. Update template copy or narrow audience)"
                aria-label="Rejection reason"
                className="w-full px-3 py-2 text-xs rounded-xl bg-white/90 dark:bg-[#14161c] border border-slate-200/85 dark:border-white/12 text-slate-900 dark:text-zinc-100 placeholder:text-slate-400 dark:placeholder:text-zinc-500 focus:outline-none focus:border-slate-400 dark:focus:border-white/25 resize-none"
              />
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  disabled={isRejecting}
                  onClick={() => {
                    setRejectPopoverState(null);
                    setRejectReason('');
                  }}
                  className="h-8 px-3 rounded-xl text-xs font-semibold bg-slate-900/[0.06] hover:bg-slate-900/[0.1] dark:bg-white/[0.08] dark:hover:bg-white/[0.14] text-slate-700 dark:text-zinc-200 transition cursor-pointer disabled:opacity-45"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={isRejecting}
                  onClick={() => void handleConfirmRejectCampaign()}
                  className="h-8 px-3.5 rounded-xl text-xs font-semibold bg-rose-600 hover:bg-rose-700 text-white transition cursor-pointer disabled:opacity-45"
                >
                  {isRejecting ? 'Rejecting' : 'Confirm Reject'}
                </button>
              </div>
            </div>
          )}
        </TahoeAnchoredPopover>

        {/* ── CLASSIC NON-STICKY TOP ACTION HEADER ── */}
        <header className="px-3 sm:px-6 py-2.5 bg-white/75 dark:bg-[#121215]/80 backdrop-blur-xl border-b border-white/60 dark:border-white/10 flex flex-wrap items-center justify-between gap-2.5 shrink-0">
          <div className="min-w-[min(100%,280px)] flex-1 flex items-center gap-2.5">
            {viewMode === 'composer' && (
              <button
                type="button"
                onClick={() => setViewMode('pipeline')}
                data-tahoe-tooltip="Back to Broadcast Pipeline"
                aria-label="Back to Broadcast Pipeline"
                className="w-8 h-8 rounded-xl salon-tahoe-control-pill inline-flex items-center justify-center text-slate-700 dark:text-zinc-200 cursor-pointer shrink-0"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
            )}
            <div className="min-w-0">
              <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-white leading-tight truncate">
                {viewMode === 'composer' ? 'Broadcast Studio' : 'Broadcasts'}
              </h1>
              <p className="text-xs sm:text-[13px] font-medium text-slate-500 dark:text-zinc-400 mt-0.5 leading-snug whitespace-normal break-words">
                {viewMode === 'composer'
                  ? 'Target segmented audiences or CSV lists with Meta pacing and live variable substitution'
                  : 'Schedule, pace, and audit WhatsApp template campaigns across customer segments'}
              </p>
            </div>
          </div>

          {/* Trailing Header Controls */}
          <div className="flex items-center flex-wrap gap-2 max-w-full">
            <RoleGuard allowed={['AGENT', 'TENANT_ADMIN', 'SUPER_ADMIN']}>
              <button
                type="button"
                onClick={() => openGroupsModal()}
                data-tahoe-tooltip="Manage Broadcast Groups & Dynamic Segments"
                className="px-2.5 py-1.5 rounded-xl text-xs font-semibold salon-tahoe-control-pill text-slate-700 dark:text-zinc-200 inline-flex items-center gap-1.5 cursor-pointer shrink-0"
              >
                <Users className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400 shrink-0" />
                <span>Groups &amp; Segments</span>
                {broadcastGroups.length > 0 && (
                  <span className="px-1.5 py-0.5 rounded-md text-[10px] font-semibold bg-slate-900/[0.06] dark:bg-white/[0.1] text-slate-700 dark:text-zinc-200 tabular-nums">
                    {broadcastGroups.length}
                  </span>
                )}
              </button>
            </RoleGuard>

            <RoleGuard allowed={['TENANT_ADMIN', 'SUPER_ADMIN']}>
              <div className="px-2.5 py-1 rounded-xl salon-tahoe-control-pill flex items-center gap-2 max-w-full">
                <ShieldCheck className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400 shrink-0" />
                <span className="text-[11.5px] font-medium text-slate-700 dark:text-zinc-200 whitespace-normal sm:whitespace-nowrap">
                  Require Admin Approval for Agent Campaigns
                </span>
                <TahoeSwitch
                  checked={campaignRequireApproval}
                  disabled={isUpdatingApprovalSetting}
                  onChange={(next) => void handleToggleRequireApproval(next)}
                  label="Require Admin Approval for Agent Campaigns"
                  size="mini"
                  accent="teal"
                />
              </div>
            </RoleGuard>

            <RoleGuard allowed={['AGENT', 'TENANT_ADMIN', 'SUPER_ADMIN']}>
              <SalonSegmentedControl<'pipeline' | 'composer'>
                layoutId="broadcast-header-mode"
                ariaLabel="Broadcast workspace mode"
                compact={false}
                equalWidth={false}
                buttonClassName="px-3"
                value={viewMode}
                onChange={(next) => {
                  if (next === 'composer') {
                    if (!campaignTitle.trim()) {
                      setCampaignTitle(`Broadcast ${new Date().toLocaleDateString('en-IN')}`);
                    }
                    setSelectedCampaignForAnalytics(null);
                  }
                  setViewMode(next);
                }}
                options={[
                  { value: 'pipeline', label: 'Pipeline' },
                  { value: 'composer', label: 'Studio' },
                ]}
              />
            </RoleGuard>

            {viewMode === 'pipeline' ? (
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
            ) : (
              <button
                type="button"
                onClick={resetComposerDraft}
                className="px-3 py-1.5 rounded-xl text-xs font-semibold salon-tahoe-control-pill text-slate-700 dark:text-zinc-200 cursor-pointer shrink-0"
              >
                Reset Draft
              </button>
            )}
          </div>
        </header>

        {/* ── MAIN WORKSPACE CONTENT ── */}
        {viewMode === 'pipeline' ? (
          /* ══════════════════════════════════════════════════════════════════
             VIEW MODE 1: CAMPAIGN PIPELINE & OBSERVABILITY
             ══════════════════════════════════════════════════════════════════ */
          <div className="flex-1 min-h-0 min-w-0 flex flex-col overflow-hidden px-3 sm:px-5 pt-3 pb-24 lg:pb-4">
            {/* Collapsible Real-Data 4-Card KPI Strip (pb-3 inside SalonKpiStrip keeps exact 12px rhythm) */}
            <SalonKpiStrip visible={showKpiWidgets} columns={4}>
              <SalonKpiCard
                label="Total Campaigns"
                value={pipelineMetrics.totalCampaigns.toLocaleString('en-IN')}
                tone="blue"
                badge={
                  pipelineMetrics.runningCount > 0
                    ? `${pipelineMetrics.runningCount} running`
                    : pipelineMetrics.scheduledCount > 0
                    ? `${pipelineMetrics.scheduledCount} scheduled`
                    : `${pipelineMetrics.completedCount} completed`
                }
                subtext={`${pipelineMetrics.runningCount} active · ${pipelineMetrics.scheduledCount} scheduled · ${pipelineMetrics.completedCount} done`}
                tooltip={`Total broadcasts: ${pipelineMetrics.totalCampaigns} · Running: ${pipelineMetrics.runningCount} · Scheduled: ${pipelineMetrics.scheduledCount} · Completed: ${pipelineMetrics.completedCount}`}
                bottomVisual={
                  pipelineMetrics.totalCampaigns > 0 ? (
                    <MicroProportionalTrack
                      segments={[
                        {
                          pct: Math.round(
                            (pipelineMetrics.runningCount / pipelineMetrics.totalCampaigns) * 100
                          ),
                          tone: 'sky',
                          label: 'Running',
                        },
                        {
                          pct: Math.round(
                            (pipelineMetrics.scheduledCount / pipelineMetrics.totalCampaigns) * 100
                          ),
                          tone: 'amber',
                          label: 'Scheduled',
                        },
                        {
                          pct: Math.round(
                            (pipelineMetrics.completedCount / pipelineMetrics.totalCampaigns) * 100
                          ),
                          tone: 'teal',
                          label: 'Completed',
                        },
                        {
                          pct: Math.round(
                            (pipelineMetrics.failedCampaignCount /
                              pipelineMetrics.totalCampaigns) *
                              100
                          ),
                          tone: 'coral',
                          label: 'Failed',
                        },
                      ]}
                    />
                  ) : undefined
                }
                onClick={() => {
                  setActiveTabFilter('all');
                  setCurrentPage(1);
                }}
                isActive={activeTabFilter === 'all'}
              />

              <SalonKpiCard
                label="Messages Dispatched"
                value={pipelineMetrics.totalSent.toLocaleString('en-IN')}
                tone="teal"
                badge={`${pipelineMetrics.totalRecipients.toLocaleString('en-IN')} targeted`}
                subtext={
                  pipelineMetrics.totalRecipients > 0
                    ? `${pipelineMetrics.totalDelivered.toLocaleString('en-IN')} delivered across ${pipelineMetrics.totalCampaigns.toLocaleString('en-IN')} campaigns`
                    : 'No dispatches recorded yet'
                }
                tooltip={`Dispatched: ${pipelineMetrics.totalSent.toLocaleString('en-IN')} · Targeted recipients: ${pipelineMetrics.totalRecipients.toLocaleString('en-IN')} · Delivered: ${pipelineMetrics.totalDelivered.toLocaleString('en-IN')}`}
                microVisual={
                  pipelineMetrics.recentDispatches.length >= 2 ? (
                    <MicroSmoothSparkline
                      values={pipelineMetrics.recentDispatches}
                      tone="teal"
                    />
                  ) : undefined
                }
              />

              <SalonKpiCard
                label="Delivery & Read Rate"
                value={
                  pipelineMetrics.deliveryRatePct !== null
                    ? `${pipelineMetrics.deliveryRatePct}%`
                    : '—'
                }
                tone="sky"
                badge={
                  pipelineMetrics.readRatePct !== null
                    ? `${pipelineMetrics.readRatePct}% read`
                    : 'No reads yet'
                }
                subtext={
                  pipelineMetrics.totalDelivered > 0
                    ? `${pipelineMetrics.totalRead.toLocaleString('en-IN')} read of ${pipelineMetrics.totalDelivered.toLocaleString('en-IN')} delivered`
                    : 'Awaiting delivery receipts'
                }
                tooltip={
                  pipelineMetrics.deliveryRatePct !== null
                    ? `Delivery rate: ${pipelineMetrics.deliveryRatePct}% (${pipelineMetrics.totalDelivered.toLocaleString('en-IN')}/${pipelineMetrics.totalRecipients.toLocaleString('en-IN')}) · Read rate: ${pipelineMetrics.readRatePct ?? 0}%`
                    : 'Delivery and read rates populate from live Meta webhook receipts'
                }
                microVisual={
                  pipelineMetrics.deliveryRatePct !== null ? (
                    <MicroGradientRing pct={pipelineMetrics.deliveryRatePct} tone="sky" />
                  ) : undefined
                }
              />

              <SalonKpiCard
                label="Channel & Estimate"
                value={`₹${pipelineMetrics.totalEstimatedSpend.toLocaleString('en-IN', {
                  minimumFractionDigits: 2,
                  maximumFractionDigits: 2,
                })}`}
                tone={pipelineMetrics.totalFailedMessages > 0 ? 'coral' : 'amber'}
                badge={
                  pipelineMetrics.totalFailedMessages > 0
                    ? `${pipelineMetrics.totalFailedMessages.toLocaleString('en-IN')} failed`
                    : tierDisplay
                }
                subtext={
                  defaultChannel
                    ? `${defaultChannel.label || defaultChannel.displayPhoneNumber} · ${tierDisplay}${
                        qualityDisplay ? ` · ${qualityDisplay}` : ''
                      }`
                    : 'Estimated Meta conversation spend'
                }
                tooltip={
                  defaultChannel
                    ? `Channel: ${defaultChannel.label} (${defaultChannel.displayPhoneNumber}) · Tier: ${tierDisplay} · Failed dispatches: ${pipelineMetrics.totalFailedMessages.toLocaleString('en-IN')}`
                    : `Estimated spend: ₹${pipelineMetrics.totalEstimatedSpend.toFixed(2)} · Failed dispatches: ${pipelineMetrics.totalFailedMessages.toLocaleString('en-IN')}`
                }
                onClick={
                  pipelineMetrics.failedCampaignCount > 0
                    ? () => {
                        setActiveTabFilter((prev) => (prev === 'failed' ? 'all' : 'failed'));
                        setCurrentPage(1);
                      }
                    : undefined
                }
                isActive={activeTabFilter === 'failed'}
              />
            </SalonKpiStrip>

            {/* Lower Split Row: Main Pipeline Column + Adaptive Right Split Inspector */}
            <div className="relative flex items-start lg:items-stretch flex-1 min-h-0 overflow-hidden min-w-0">
              <div className="flex-1 min-w-0 flex flex-col min-h-0 overflow-hidden gap-3 @container">
                {/* Detached Single-Surface Tahoe Toolbar */}
                <SalonToolbarBar workspaceId="broadcast-workspace" className="shrink-0">
                  <div className="flex items-center gap-2 min-w-0 flex-1">
                    <SalonSegmentedControl<PipelineStatusFilter>
                      layoutId="broadcast-pipeline-status"
                      ariaLabel="Filter broadcasts by status"
                      equalWidth={false}
                      buttonClassName="px-2.5"
                      value={activeTabFilter}
                      onChange={(next) => {
                        setActiveTabFilter(next);
                        setCurrentPage(1);
                      }}
                      options={[
                        { value: 'all', label: 'All' },
                        { value: 'pending_approval', label: 'Pending Approval' },
                        { value: 'running', label: 'Running' },
                        { value: 'scheduled', label: 'Scheduled' },
                        { value: 'paused', label: 'Paused' },
                        { value: 'completed', label: 'Completed' },
                        { value: 'failed', label: 'Failed' },
                        { value: 'rejected', label: 'Rejected' },
                      ]}
                    />

                    <SalonToolbarSearch
                      value={searchQuery}
                      onChange={(val) => {
                        setSearchQuery(val);
                        setCurrentPage(1);
                      }}
                      placeholder="Search campaigns, templates, tags"
                      enableSlashShortcut={true}
                      className="flex-1 min-w-0 max-w-[300px]"
                    />
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0 ml-auto">
                    <SalonListPagination
                      totalItems={filteredCampaigns.length}
                      currentPage={safePage}
                      pageSize={dynamicPageSize}
                      onPageChange={setCurrentPage}
                      isAtlasMode={false}
                    />

                    <SalonToolbarOverflowMenu
                      hoverHighlightTone="default"
                      items={[
                        {
                          id: 'refresh-broadcasts',
                          label: 'Refresh',
                          title: 'Sync live Meta delivery status',
                          icon: (
                            <RotateCw
                              className={`w-3.5 h-3.5 shrink-0 ${
                                isLoading ? 'animate-spin text-teal-600 dark:text-teal-400' : ''
                              }`}
                            />
                          ),
                          onClick: () => {
                            void fetchCampaigns();
                          },
                        },
                      ]}
                      viewToggle={{
                        layoutId: 'broadcast-pipeline-layout',
                        ariaLabel: 'Broadcast list layout',
                        value: pipelineLayoutMode,
                        onChange: (next) => {
                          setPipelineLayoutMode(next as 'table' | 'grid');
                          setCurrentPage(1);
                        },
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

                    <RoleGuard allowed={['AGENT', 'TENANT_ADMIN', 'SUPER_ADMIN']}>
                      <SalonToolbarPrimaryButton
                        icon={<Plus className="w-3.5 h-3.5" />}
                        label="New Broadcast"
                        mobileLabel="New"
                        onClick={openFreshComposer}
                      />
                    </RoleGuard>
                  </div>
                </SalonToolbarBar>

                {/* Pipeline Data Surface (Table or Grid) */}
                <div
                  className={`flex-1 min-h-0 flex flex-col rounded-2xl overflow-hidden ${
                    pipelineLayoutMode === 'table' ||
                    isLoading ||
                    filteredCampaigns.length === 0
                      ? 'salon-tahoe-table-shell'
                      : ''
                  }`}
                >
                  {isLoading && campaigns.length === 0 ? (
                    <div className="flex-1 p-12 text-center text-slate-400 dark:text-zinc-400 flex flex-col items-center justify-center gap-2">
                      <RotateCw className="w-5 h-5 animate-spin text-teal-600 dark:text-teal-400" />
                      <span className="text-xs font-medium salon-active-shimmer">
                        Loading broadcast campaigns
                      </span>
                    </div>
                  ) : filteredCampaigns.length === 0 ? (
                    <div className="flex-1 p-12 text-center flex flex-col items-center justify-center gap-2.5">
                      <div className="w-11 h-11 rounded-2xl bg-slate-900/[0.04] dark:bg-white/[0.06] border border-slate-200/80 dark:border-white/10 flex items-center justify-center text-slate-400 dark:text-zinc-400">
                        <Megaphone className="w-5 h-5" />
                      </div>
                      <div className="text-sm font-semibold text-slate-800 dark:text-zinc-100">
                        {campaigns.length === 0
                          ? 'No broadcast campaigns yet'
                          : 'No campaigns match this filter'}
                      </div>
                      <p className="text-xs text-slate-500 dark:text-zinc-400 max-w-sm">
                        {campaigns.length === 0
                          ? 'Launch your first WhatsApp template broadcast to segmented contacts or an uploaded CSV list'
                          : 'Try switching status tabs or clearing your search query'}
                      </p>
                      <div className="pt-1 flex items-center gap-2">
                        {campaigns.length > 0 ? (
                          <button
                            type="button"
                            onClick={() => {
                              setActiveTabFilter('all');
                              setSearchQuery('');
                              setCurrentPage(1);
                            }}
                            className="h-8 px-3.5 rounded-xl text-xs font-semibold salon-tahoe-control-pill text-slate-700 dark:text-zinc-200 cursor-pointer"
                          >
                            Reset Filters
                          </button>
                        ) : (
                          <RoleGuard allowed={['AGENT', 'TENANT_ADMIN', 'SUPER_ADMIN']}>
                            <button
                              type="button"
                              onClick={openFreshComposer}
                              className="h-8 px-3.5 rounded-xl text-xs font-semibold bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-700 text-white inline-flex items-center gap-1.5 transition cursor-pointer shadow-2xs"
                            >
                              <Plus className="w-3.5 h-3.5" />
                              <span>New Broadcast</span>
                            </button>
                          </RoleGuard>
                        )}
                      </div>
                    </div>
                  ) : pipelineLayoutMode === 'grid' ? (
                    <div
                      onScroll={handleListScroll}
                      data-scroll-top={hasScrollTop}
                      data-scroll-bottom={hasScrollBottom}
                      className={`flex-1 min-h-0 overflow-y-auto overscroll-contain ${styles.tahoeScrollbar}`}
                    >
                      <div className="grid grid-cols-1 @[600px]:grid-cols-2 @[1020px]:grid-cols-3 gap-3 p-0.5">
                        {paginatedCampaigns.map((camp) => {
                          const normStatus = normalizeCampaignStatus(camp.status);
                          const statusMeta = CAMPAIGN_STATUS_META[normStatus];
                          const totalRecipients = Number(camp.totalRecipients || 0);
                          const deliveredCount = Number(camp.deliveredCount || 0);
                          const readCount = Number(camp.readCount || 0);
                          const deliveredPct =
                            totalRecipients > 0
                              ? Math.min(100, Math.round((deliveredCount / totalRecipients) * 100))
                              : 0;
                          const readPct =
                            deliveredCount > 0
                              ? Math.min(100, Math.round((readCount / deliveredCount) * 100))
                              : 0;
                          const estimatedSpend =
                            typeof camp.estimatedCost === 'number' &&
                            Number.isFinite(camp.estimatedCost)
                              ? camp.estimatedCost
                              : 0;
                          const isSelected = selectedCampaignForAnalytics?._id === camp._id;
                          const isPendingApproval = normStatus === 'pending_approval';
                          const canPause = normStatus === 'running' || normStatus === 'scheduled';
                          const canResume = normStatus === 'paused';
                          const canCancel =
                            normStatus === 'scheduled' ||
                            normStatus === 'running' ||
                            normStatus === 'paused';

                          return (
                            <div
                              key={camp._id}
                              onClick={() => void loadCampaignAudit(camp)}
                              className={`p-3.5 rounded-2xl salon-tahoe-grid-card flex flex-col justify-between gap-3 cursor-pointer ${
                                isSelected
                                  ? 'ring-1 ring-teal-600/45 dark:ring-teal-400/45'
                                  : ''
                              }`}
                            >
                              <div className="space-y-2.5">
                                <div className="flex items-start justify-between gap-2">
                                  <div className="min-w-0 flex-1">
                                    <div className="font-semibold text-xs text-slate-900 dark:text-zinc-100 leading-snug break-words">
                                      {camp.name}
                                    </div>
                                    <div className="text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5 break-words">
                                      {camp.templateName}
                                    </div>
                                  </div>
                                  <span
                                    className={`shrink-0 inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-[10.5px] font-semibold border ${statusMeta.badgeClass}`}
                                  >
                                    <span
                                      className={`w-1.5 h-1.5 rounded-full shrink-0 ${statusMeta.dotClass}`}
                                    />
                                    <span>{statusMeta.label}</span>
                                  </span>
                                </div>

                                {/* Delivery Progress Well */}
                                <div className="p-2.5 rounded-xl salon-tahoe-inset-well space-y-1.5">
                                  <div className="flex items-center justify-between text-[11px] tabular-nums">
                                    <span className="text-slate-500 dark:text-zinc-400">
                                      Delivered
                                    </span>
                                    <span className="font-semibold text-slate-900 dark:text-zinc-100">
                                      {deliveredCount.toLocaleString('en-IN')} /{' '}
                                      {totalRecipients.toLocaleString('en-IN')} ({deliveredPct}%)
                                    </span>
                                  </div>
                                  <div className="w-full h-1.5 rounded-full bg-slate-200/80 dark:bg-white/10 overflow-hidden">
                                    <div
                                      className="h-full rounded-full bg-teal-600 dark:bg-teal-400 transition-all"
                                      style={{ width: `${deliveredPct}%` }}
                                    />
                                  </div>
                                  <div className="flex items-center justify-between text-[10.5px] text-slate-500 dark:text-zinc-400 tabular-nums pt-0.5">
                                    <span className="inline-flex items-center gap-1">
                                      <CheckCheck className="w-3 h-3 text-sky-500 dark:text-sky-400" />
                                      {readCount.toLocaleString('en-IN')} read ({readPct}%)
                                    </span>
                                    <span className="font-semibold text-slate-700 dark:text-zinc-200">
                                      ₹{estimatedSpend.toLocaleString('en-IN', {
                                        minimumFractionDigits: 2,
                                        maximumFractionDigits: 2,
                                      })}
                                    </span>
                                  </div>
                                </div>
                              </div>

                              <div
                                className="flex items-center justify-between gap-2 pt-2 border-t border-slate-200/70 dark:border-white/[0.08]"
                                onClick={(e) => e.stopPropagation()}
                              >
                                <span className="text-[10.5px] text-slate-500 dark:text-zinc-400 tabular-nums">
                                  {formatDateTimeShort(camp.scheduledAt)}
                                </span>
                                <div className="inline-flex items-center gap-1 flex-wrap justify-end">
                                  <RoleGuard allowed={['TENANT_ADMIN', 'SUPER_ADMIN']}>
                                    {isPendingApproval && (
                                      <>
                                        <button
                                          type="button"
                                          disabled={busyActionId === camp._id}
                                          onClick={() => void handleApproveCampaign(camp)}
                                          data-tahoe-tooltip="Approve & Send Campaign"
                                          className="h-7 px-2 rounded-lg text-[11px] font-semibold bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-700 text-white inline-flex items-center gap-1 transition cursor-pointer disabled:opacity-40"
                                        >
                                          <Check className="w-3 h-3 shrink-0" />
                                          <span>Approve &amp; Send</span>
                                        </button>
                                        <button
                                          type="button"
                                          disabled={busyActionId === camp._id}
                                          onClick={(e) => {
                                            setRejectReason('');
                                            setRejectPopoverState({
                                              campaign: camp,
                                              anchorEl: e.currentTarget,
                                            });
                                          }}
                                          data-tahoe-tooltip="Reject Campaign"
                                          className="h-7 px-2 rounded-lg text-[11px] font-semibold bg-rose-500/12 text-rose-700 dark:text-rose-300 hover:bg-rose-500/20 inline-flex items-center gap-1 transition cursor-pointer disabled:opacity-40"
                                        >
                                          <X className="w-3 h-3 shrink-0" />
                                          <span>Reject</span>
                                        </button>
                                      </>
                                    )}
                                    {canPause && (
                                      <button
                                        type="button"
                                        disabled={busyActionId === camp._id}
                                        onClick={() => void handleTogglePause(camp)}
                                        data-tahoe-tooltip="Pause Campaign"
                                        aria-label="Pause Campaign"
                                        className="w-7 h-7 rounded-lg inline-flex items-center justify-center text-slate-600 dark:text-zinc-300 hover:bg-slate-900/[0.06] dark:hover:bg-white/10 transition cursor-pointer disabled:opacity-40"
                                      >
                                        <Pause className="w-3.5 h-3.5" />
                                      </button>
                                    )}
                                    {canResume && (
                                      <button
                                        type="button"
                                        disabled={busyActionId === camp._id}
                                        onClick={() => void handleTogglePause(camp)}
                                        data-tahoe-tooltip="Resume Campaign"
                                        aria-label="Resume Campaign"
                                        className="w-7 h-7 rounded-lg inline-flex items-center justify-center text-teal-700 dark:text-teal-300 hover:bg-teal-500/10 transition cursor-pointer disabled:opacity-40"
                                      >
                                        <Play className="w-3.5 h-3.5" />
                                      </button>
                                    )}
                                    {canCancel && (
                                      <button
                                        type="button"
                                        onClick={(e) =>
                                          setCancelConfirmState({
                                            campaign: camp,
                                            anchorEl: e.currentTarget,
                                          })
                                        }
                                        data-tahoe-tooltip="Cancel Campaign"
                                        aria-label="Cancel Campaign"
                                        className="w-7 h-7 rounded-lg inline-flex items-center justify-center text-rose-500 hover:text-rose-600 hover:bg-rose-500/10 transition cursor-pointer"
                                      >
                                        <X className="w-3.5 h-3.5" />
                                      </button>
                                    )}
                                    <button
                                      type="button"
                                      disabled={busyActionId === camp._id}
                                      onClick={() => void handleCloneCampaign(camp)}
                                      data-tahoe-tooltip="Clone Campaign"
                                      aria-label="Clone Campaign"
                                      className="w-7 h-7 rounded-lg inline-flex items-center justify-center text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-900/[0.06] dark:hover:bg-white/10 transition cursor-pointer disabled:opacity-40"
                                    >
                                      <Copy className="w-3.5 h-3.5" />
                                    </button>
                                  </RoleGuard>
                                  <button
                                    type="button"
                                    onClick={() => void loadCampaignAudit(camp)}
                                    data-tahoe-tooltip="Delivery Audit & Telemetry"
                                    aria-label="Delivery Audit & Telemetry"
                                    className="w-7 h-7 rounded-lg inline-flex items-center justify-center text-slate-600 dark:text-zinc-300 hover:text-teal-700 dark:hover:text-teal-300 hover:bg-slate-900/[0.06] dark:hover:bg-white/10 transition cursor-pointer"
                                  >
                                    <ListChecks className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ) : (
                    /* Pipeline Data Table */
                    <div
                      onScroll={handleListScroll}
                      data-scroll-top={hasScrollTop}
                      data-scroll-bottom={hasScrollBottom}
                      className={`flex-1 min-h-0 overflow-x-auto overflow-y-auto overscroll-contain ${styles.tahoeScrollbar}`}
                    >
                      <table
                        data-tahoe-grid-table="true"
                        className="w-full text-left text-xs border-collapse"
                      >
                        <thead className="sticky top-0 z-10 bg-slate-50/95 dark:bg-[#16171e]/95 backdrop-blur-sm">
                          <tr className="text-[11px] font-semibold text-slate-500 dark:text-zinc-400">
                            <th className="py-2.5 px-3 @[960px]:px-4 text-center align-middle whitespace-nowrap">
                              Campaign
                            </th>
                            <th className="hidden @[700px]:table-cell py-2.5 px-3 text-center align-middle whitespace-nowrap">
                              Template
                            </th>
                            <th className="hidden @[540px]:table-cell py-2.5 px-3 text-center align-middle whitespace-nowrap">
                              Status
                            </th>
                            <th className="hidden @[620px]:table-cell py-2.5 px-3 text-center align-middle whitespace-nowrap">
                              Delivery
                            </th>
                            <th className="hidden @[840px]:table-cell py-2.5 px-3 text-center align-middle whitespace-nowrap">
                              Reads
                            </th>
                            <th className="hidden @[940px]:table-cell py-2.5 px-3 text-center align-middle whitespace-nowrap">
                              Estimate
                            </th>
                            <th className="hidden @[1040px]:table-cell py-2.5 px-3 text-center align-middle whitespace-nowrap">
                              Scheduled
                            </th>
                            <th className="py-2.5 px-3 text-center align-middle whitespace-nowrap">
                              Actions
                            </th>
                          </tr>
                        </thead>
                        <tbody>
                          {paginatedCampaigns.map((camp) => {
                            const normStatus = normalizeCampaignStatus(camp.status);
                            const statusMeta = CAMPAIGN_STATUS_META[normStatus];
                            const totalRecipients = Number(camp.totalRecipients || 0);
                            const deliveredCount = Number(camp.deliveredCount || 0);
                            const readCount = Number(camp.readCount || 0);
                            const failedCount = Number(camp.failedCount || 0);
                            const deliveredPct =
                              totalRecipients > 0
                                ? Math.min(
                                    100,
                                    Math.round((deliveredCount / totalRecipients) * 100)
                                  )
                                : 0;
                            const readPct =
                              deliveredCount > 0
                                ? Math.min(100, Math.round((readCount / deliveredCount) * 100))
                                : 0;
                            const estimatedSpend =
                              typeof camp.estimatedCost === 'number' &&
                              Number.isFinite(camp.estimatedCost)
                                ? camp.estimatedCost
                                : 0;
                            const tagList = camp.tags || camp.segmentFilters?.tags || [];
                            const isSelected = selectedCampaignForAnalytics?._id === camp._id;
                            const isPendingApproval = normStatus === 'pending_approval';
                            const canPause =
                              normStatus === 'running' || normStatus === 'scheduled';
                            const canResume = normStatus === 'paused';
                            const canCancel =
                              normStatus === 'scheduled' ||
                              normStatus === 'running' ||
                              normStatus === 'paused';

                            return (
                              <tr
                                key={camp._id}
                                onClick={() => void loadCampaignAudit(camp)}
                                className={`transition-colors cursor-pointer ${
                                  isSelected
                                    ? 'bg-teal-500/[0.06] dark:bg-teal-400/[0.08]'
                                    : 'hover:bg-slate-900/[0.025] dark:hover:bg-white/[0.04]'
                                }`}
                              >
                                {/* Campaign (+ @container labeled fallbacks when columns merge) */}
                                <td className="py-2.5 px-3 @[960px]:px-4 align-middle text-left">
                                  <div className="font-semibold text-slate-900 dark:text-zinc-100 text-xs leading-snug break-words">
                                    {camp.name}
                                  </div>
                                  {tagList.length > 0 && (
                                    <div className="text-[10.5px] text-slate-400 dark:text-zinc-500 mt-0.5 break-words">
                                      {tagList.join(', ')}
                                    </div>
                                  )}
                                  {normStatus === 'failed' && camp.failureReason && (
                                    <div className="text-[10.5px] text-rose-600 dark:text-rose-400 mt-0.5 break-words">
                                      {camp.failureReason}
                                    </div>
                                  )}
                                  {normStatus === 'rejected' && camp.rejectedReason && (
                                    <div className="text-[10.5px] text-rose-600 dark:text-rose-400 mt-0.5 break-words">
                                      Rejected: {camp.rejectedReason}
                                    </div>
                                  )}
                                  <div className="mt-1 space-y-0.5 text-[10.5px] text-slate-500 dark:text-zinc-400">
                                    <div className="@[700px]:hidden break-words">
                                      <span className="font-semibold text-slate-600 dark:text-zinc-300">
                                        Template:
                                      </span>{' '}
                                      {camp.templateName}
                                    </div>
                                    <div className="@[540px]:hidden">
                                      <span className="font-semibold text-slate-600 dark:text-zinc-300">
                                        Status:
                                      </span>{' '}
                                      <span>{statusMeta.label}</span>
                                    </div>
                                    <div className="@[620px]:hidden tabular-nums">
                                      <span className="font-semibold text-slate-600 dark:text-zinc-300">
                                        Sent:
                                      </span>{' '}
                                      {deliveredCount.toLocaleString('en-IN')}/
                                      {totalRecipients.toLocaleString('en-IN')} ({deliveredPct}%)
                                    </div>
                                    <div className="@[1040px]:hidden tabular-nums">
                                      <span className="font-semibold text-slate-600 dark:text-zinc-300">
                                        Scheduled:
                                      </span>{' '}
                                      {formatDateTimeShort(camp.scheduledAt)}
                                    </div>
                                  </div>
                                </td>

                                {/* Template */}
                                <td className="hidden @[700px]:table-cell py-2.5 px-3 align-middle text-center">
                                  <div className="text-xs font-medium text-slate-700 dark:text-zinc-200 break-words">
                                    {camp.templateName}
                                  </div>
                                  <div className="text-[10px] text-slate-400 dark:text-zinc-500 mt-0.5 uppercase tracking-wide">
                                    {camp.category || camp.templateLanguage || 'Template'}
                                  </div>
                                </td>

                                {/* Status */}
                                <td className="hidden @[540px]:table-cell py-2.5 px-3 align-middle text-center whitespace-nowrap">
                                  <span
                                    className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-[11px] font-semibold border ${statusMeta.badgeClass}`}
                                  >
                                    <span
                                      className={`w-1.5 h-1.5 rounded-full shrink-0 ${statusMeta.dotClass}`}
                                    />
                                    <span>{statusMeta.label}</span>
                                  </span>
                                </td>

                                {/* Delivery */}
                                <td className="hidden @[620px]:table-cell py-2.5 px-3 align-middle text-center tabular-nums">
                                  <div className="inline-flex items-center gap-2">
                                    <div className="w-14 h-1.5 rounded-full bg-slate-200/80 dark:bg-white/10 overflow-hidden">
                                      <div
                                        className="h-full rounded-full bg-teal-600 dark:bg-teal-400"
                                        style={{ width: `${deliveredPct}%` }}
                                      />
                                    </div>
                                    <span className="text-xs font-semibold text-slate-800 dark:text-zinc-100 whitespace-nowrap">
                                      {deliveredCount.toLocaleString('en-IN')}/
                                      {totalRecipients.toLocaleString('en-IN')}
                                    </span>
                                  </div>
                                  <div className="text-[10px] text-slate-400 dark:text-zinc-500 mt-0.5">
                                    {deliveredPct}% delivered
                                    {failedCount > 0
                                      ? ` · ${failedCount.toLocaleString('en-IN')} failed`
                                      : ''}
                                  </div>
                                </td>

                                {/* Reads (strictly real readCount, zero fabricated * 0.75) */}
                                <td className="hidden @[840px]:table-cell py-2.5 px-3 align-middle text-center tabular-nums">
                                  <div className="inline-flex items-center justify-center gap-1 text-xs font-semibold text-slate-800 dark:text-zinc-100">
                                    <CheckCheck className="w-3.5 h-3.5 text-sky-500 dark:text-sky-400 shrink-0" />
                                    <span>{readPct}%</span>
                                  </div>
                                  <div className="text-[10px] text-slate-400 dark:text-zinc-500 mt-0.5">
                                    {readCount.toLocaleString('en-IN')} read
                                  </div>
                                </td>

                                {/* Estimated Spend */}
                                <td className="hidden @[940px]:table-cell py-2.5 px-3 align-middle text-center text-xs font-semibold text-slate-900 dark:text-zinc-100 tabular-nums whitespace-nowrap">
                                  ₹
                                  {estimatedSpend.toLocaleString('en-IN', {
                                    minimumFractionDigits: 2,
                                    maximumFractionDigits: 2,
                                  })}
                                </td>

                                {/* Scheduled */}
                                <td className="hidden @[1040px]:table-cell py-2.5 px-3 align-middle text-center text-xs text-slate-500 dark:text-zinc-400 tabular-nums whitespace-nowrap">
                                  {formatDateTimeShort(camp.scheduledAt)}
                                </td>

                                {/* Actions (28×28 hit targets with data-tahoe-tooltip) */}
                                <td
                                  className="py-2.5 px-3 align-middle text-center whitespace-nowrap"
                                  onClick={(e) => e.stopPropagation()}
                                >
                                  <div className="inline-flex flex-nowrap items-center justify-center gap-1">
                                    <RoleGuard allowed={['TENANT_ADMIN', 'SUPER_ADMIN']}>
                                      {isPendingApproval && (
                                        <>
                                          <button
                                            type="button"
                                            disabled={busyActionId === camp._id}
                                            onClick={() => void handleApproveCampaign(camp)}
                                            data-tahoe-tooltip="Approve & Send Campaign"
                                            className="h-7 px-2 rounded-lg text-[11px] font-semibold bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-700 text-white inline-flex items-center gap-1 transition cursor-pointer disabled:opacity-40"
                                          >
                                            <Check className="w-3 h-3 shrink-0" />
                                            <span>Approve &amp; Send</span>
                                          </button>
                                          <button
                                            type="button"
                                            disabled={busyActionId === camp._id}
                                            onClick={(e) => {
                                              setRejectReason('');
                                              setRejectPopoverState({
                                                campaign: camp,
                                                anchorEl: e.currentTarget,
                                              });
                                            }}
                                            data-tahoe-tooltip="Reject Campaign"
                                            className="h-7 px-2 rounded-lg text-[11px] font-semibold bg-rose-500/12 text-rose-700 dark:text-rose-300 hover:bg-rose-500/20 inline-flex items-center gap-1 transition cursor-pointer disabled:opacity-40"
                                          >
                                            <X className="w-3 h-3 shrink-0" />
                                            <span>Reject</span>
                                          </button>
                                        </>
                                      )}
                                      {canPause && (
                                        <button
                                          type="button"
                                          disabled={busyActionId === camp._id}
                                          onClick={() => void handleTogglePause(camp)}
                                          data-tahoe-tooltip="Pause Campaign"
                                          aria-label="Pause Campaign"
                                          className="w-7 h-7 rounded-lg inline-flex items-center justify-center text-slate-600 dark:text-zinc-300 hover:bg-slate-900/[0.06] dark:hover:bg-white/10 transition cursor-pointer disabled:opacity-40"
                                        >
                                          <Pause className="w-3.5 h-3.5" />
                                        </button>
                                      )}
                                      {canResume && (
                                        <button
                                          type="button"
                                          disabled={busyActionId === camp._id}
                                          onClick={() => void handleTogglePause(camp)}
                                          data-tahoe-tooltip="Resume Campaign"
                                          aria-label="Resume Campaign"
                                          className="w-7 h-7 rounded-lg inline-flex items-center justify-center text-teal-700 dark:text-teal-300 hover:bg-teal-500/10 transition cursor-pointer disabled:opacity-40"
                                        >
                                          <Play className="w-3.5 h-3.5" />
                                        </button>
                                      )}
                                      {canCancel && (
                                        <button
                                          type="button"
                                          onClick={(e) =>
                                            setCancelConfirmState({
                                              campaign: camp,
                                              anchorEl: e.currentTarget,
                                            })
                                          }
                                          data-tahoe-tooltip="Cancel Campaign"
                                          aria-label="Cancel Campaign"
                                          className="w-7 h-7 rounded-lg inline-flex items-center justify-center text-rose-500 hover:text-rose-600 hover:bg-rose-500/10 transition cursor-pointer"
                                        >
                                          <X className="w-3.5 h-3.5" />
                                        </button>
                                      )}
                                      <button
                                        type="button"
                                        disabled={busyActionId === camp._id}
                                        onClick={() => void handleCloneCampaign(camp)}
                                        data-tahoe-tooltip="Clone Campaign"
                                        aria-label="Clone Campaign"
                                        className="w-7 h-7 rounded-lg inline-flex items-center justify-center text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-900/[0.06] dark:hover:bg-white/10 transition cursor-pointer disabled:opacity-40"
                                      >
                                        <Copy className="w-3.5 h-3.5" />
                                      </button>
                                    </RoleGuard>
                                    <button
                                      type="button"
                                      onClick={() => void loadCampaignAudit(camp)}
                                      data-tahoe-tooltip="Delivery Audit & Telemetry"
                                      aria-label="Delivery Audit & Telemetry"
                                      className={`w-7 h-7 rounded-lg inline-flex items-center justify-center transition cursor-pointer ${
                                        isSelected
                                          ? 'bg-teal-600/15 text-teal-700 dark:bg-teal-400/15 dark:text-teal-300'
                                          : 'text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-900/[0.06] dark:hover:bg-white/10'
                                      }`}
                                    >
                                      <ListChecks className="w-3.5 h-3.5" />
                                    </button>
                                  </div>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </div>

              {/* ── ANALYTICS & DELIVERY AUDIT INSPECTOR (Non-Glass Surface) ── */}
              <SalonSplitInspector
                isOpen={Boolean(selectedCampaignForAnalytics)}
                panelKey={selectedCampaignForAnalytics?._id ?? null}
                onClose={() => setSelectedCampaignForAnalytics(null)}
                ariaLabel="Campaign Delivery Audit Inspector"
                workspaceId="broadcast-workspace"
                surface="slate"
                size="wide"
              >
                {selectedCampaignForAnalytics && inspectedStatusMeta && (
                  <div className="flex flex-col h-full min-h-0 overflow-hidden">
                    {/* Inspector Header */}
                    <div className="px-4 py-3 border-b border-slate-200/80 dark:border-white/10 flex items-start justify-between gap-2.5 shrink-0">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <h2 className="text-sm font-semibold text-slate-900 dark:text-white leading-snug break-words">
                            {selectedCampaignForAnalytics.name}
                          </h2>
                        </div>
                        <div className="mt-1 flex items-center gap-2 flex-wrap text-[11px] text-slate-500 dark:text-zinc-400">
                          <span className="break-words">
                            {selectedCampaignForAnalytics.templateName}
                          </span>
                          <span
                            className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[10px] font-semibold border ${inspectedStatusMeta.badgeClass}`}
                          >
                            <span
                              className={`w-1.5 h-1.5 rounded-full shrink-0 ${inspectedStatusMeta.dotClass}`}
                            />
                            <span>{inspectedStatusMeta.label}</span>
                          </span>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setSelectedCampaignForAnalytics(null)}
                        data-tahoe-tooltip="Close Inspector"
                        aria-label="Close Inspector"
                        className="w-7 h-7 rounded-lg inline-flex items-center justify-center text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-900/[0.06] dark:hover:bg-white/10 transition cursor-pointer shrink-0"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>

                    {/* Inspector Body */}
                    <div
                      className={`p-4 flex-1 min-h-0 overflow-y-auto overscroll-contain space-y-4 ${styles.tahoeScrollbar}`}
                    >
                      {/* Failure or rejection reason banner */}
                      {selectedCampaignForAnalytics.failureReason && (
                        <div className="p-2.5 rounded-xl bg-amber-50/90 dark:bg-amber-500/10 border border-amber-200/85 dark:border-amber-400/25 text-[11px] text-amber-900 dark:text-amber-200 flex items-start gap-2">
                          <AlertCircle className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                          <span className="break-words">
                            {selectedCampaignForAnalytics.failureReason}
                          </span>
                        </div>
                      )}
                      {selectedCampaignForAnalytics.rejectedReason && (
                        <div className="p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/25 text-[11px] text-rose-800 dark:text-rose-200 flex items-start gap-2">
                          <AlertCircle className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
                          <span className="break-words">
                            Rejected: {selectedCampaignForAnalytics.rejectedReason}
                          </span>
                        </div>
                      )}

                      {/* Maker-Checker Admin Approval Controls */}
                      {normalizeCampaignStatus(selectedCampaignForAnalytics.status) ===
                        'pending_approval' && (
                        <RoleGuard allowed={['TENANT_ADMIN', 'SUPER_ADMIN']}>
                          <div className="p-3 rounded-xl bg-amber-50/85 dark:bg-amber-500/10 border border-amber-200/85 dark:border-amber-400/25 space-y-2.5">
                            <div className="space-y-0.5">
                              <div className="text-xs font-semibold text-amber-950 dark:text-amber-100 flex items-center gap-1.5">
                                <ShieldCheck className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                                <span>Pending Admin Approval</span>
                              </div>
                              <p className="text-[11px] text-amber-800/90 dark:text-amber-200/85 leading-snug">
                                Review audience size and template before dispatching this agent-created campaign
                              </p>
                            </div>
                            <div className="flex flex-wrap items-center gap-2">
                              <button
                                type="button"
                                disabled={busyActionId === selectedCampaignForAnalytics._id}
                                onClick={() =>
                                  void handleApproveCampaign(selectedCampaignForAnalytics)
                                }
                                className="h-8 px-3 rounded-xl text-xs font-semibold bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-700 text-white transition cursor-pointer inline-flex items-center gap-1.5 disabled:opacity-45"
                              >
                                <Check className="w-3.5 h-3.5" />
                                <span>Approve &amp; Send</span>
                              </button>
                              <button
                                type="button"
                                disabled={busyActionId === selectedCampaignForAnalytics._id}
                                onClick={(e) => {
                                  setRejectReason('');
                                  setRejectPopoverState({
                                    campaign: selectedCampaignForAnalytics,
                                    anchorEl: e.currentTarget,
                                  });
                                }}
                                className="h-8 px-3 rounded-xl text-xs font-semibold bg-rose-600 hover:bg-rose-700 text-white transition cursor-pointer inline-flex items-center gap-1.5 disabled:opacity-45"
                              >
                                <X className="w-3.5 h-3.5" />
                                <span>Reject</span>
                              </button>
                            </div>
                          </div>
                        </RoleGuard>
                      )}

                      {/* 1. Delivery & Engagement Funnel */}
                      <div className="space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-slate-800 dark:text-zinc-100">
                            Delivery Funnel
                          </span>
                          {normalizeCampaignStatus(selectedCampaignForAnalytics.status) ===
                            'running' && (
                            <span className="inline-flex items-center gap-1.5 text-[10.5px] font-medium text-sky-700 dark:text-sky-300">
                              <span className="w-1.5 h-1.5 rounded-full bg-sky-500 animate-pulse" />
                              Live updates every 6s
                            </span>
                          )}
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                          <div className="p-2.5 rounded-xl bg-white/85 dark:bg-white/[0.04] border border-slate-200/75 dark:border-white/10">
                            <div className="text-[10px] font-medium text-slate-500 dark:text-zinc-400">
                              Targeted
                            </div>
                            <div className="text-base font-bold text-slate-900 dark:text-white mt-0.5 tabular-nums">
                              {Number(
                                campaignAuditData?.totalRecipients ??
                                  selectedCampaignForAnalytics.totalRecipients ??
                                  0
                              ).toLocaleString('en-IN')}
                            </div>
                          </div>
                          <div className="p-2.5 rounded-xl bg-white/85 dark:bg-white/[0.04] border border-slate-200/75 dark:border-white/10">
                            <div className="text-[10px] font-medium text-slate-500 dark:text-zinc-400">
                              Delivered
                            </div>
                            <div className="text-base font-bold text-emerald-700 dark:text-emerald-400 mt-0.5 tabular-nums">
                              {Number(
                                campaignAuditData?.deliveredCount ??
                                  selectedCampaignForAnalytics.deliveredCount ??
                                  0
                              ).toLocaleString('en-IN')}
                            </div>
                          </div>
                          <div className="p-2.5 rounded-xl bg-white/85 dark:bg-white/[0.04] border border-slate-200/75 dark:border-white/10">
                            <div className="text-[10px] font-medium text-slate-500 dark:text-zinc-400">
                              Read
                            </div>
                            <div className="text-base font-bold text-sky-700 dark:text-sky-400 mt-0.5 tabular-nums">
                              {Number(
                                campaignAuditData?.readCount ??
                                  selectedCampaignForAnalytics.readCount ??
                                  0
                              ).toLocaleString('en-IN')}
                            </div>
                          </div>
                          <div className="p-2.5 rounded-xl bg-white/85 dark:bg-white/[0.04] border border-slate-200/75 dark:border-white/10">
                            <div className="text-[10px] font-medium text-slate-500 dark:text-zinc-400">
                              Failed
                            </div>
                            <div className="text-base font-bold text-rose-600 dark:text-rose-400 mt-0.5 tabular-nums">
                              {Number(
                                campaignAuditData?.failedCount ??
                                  selectedCampaignForAnalytics.failedCount ??
                                  0
                              ).toLocaleString('en-IN')}
                            </div>
                          </div>
                        </div>

                        {selectedCampaignForAnalytics.liveStats && (
                          <div className="px-2.5 py-2 rounded-xl bg-white/70 dark:bg-white/[0.03] border border-slate-200/70 dark:border-white/[0.08] flex items-center justify-between text-[11px] text-slate-600 dark:text-zinc-300 tabular-nums">
                            <span>
                              Sent:{' '}
                              <strong className="text-slate-900 dark:text-white">
                                {selectedCampaignForAnalytics.liveStats.sentCount.toLocaleString(
                                  'en-IN'
                                )}
                              </strong>
                            </span>
                            <span>
                              Pending:{' '}
                              <strong className="text-slate-900 dark:text-white">
                                {selectedCampaignForAnalytics.liveStats.pendingCount.toLocaleString(
                                  'en-IN'
                                )}
                              </strong>
                            </span>
                            <span>
                              Failed:{' '}
                              <strong className="text-rose-600 dark:text-rose-400">
                                {selectedCampaignForAnalytics.liveStats.failedCount.toLocaleString(
                                  'en-IN'
                                )}
                              </strong>
                            </span>
                          </div>
                        )}
                      </div>

                      {/* 2. In-Flight Controls (normalized status check + TahoeConfirmPopover) */}
                      {(() => {
                        const st = normalizeCampaignStatus(selectedCampaignForAnalytics.status);
                        if (st !== 'running' && st !== 'paused' && st !== 'scheduled') {
                          return null;
                        }
                        return (
                          <RoleGuard allowed={['TENANT_ADMIN', 'SUPER_ADMIN']}>
                            <div className="p-3 rounded-xl bg-white/80 dark:bg-white/[0.04] border border-slate-200/75 dark:border-white/10 space-y-2">
                              <div className="text-xs font-semibold text-slate-800 dark:text-zinc-100">
                                In-Flight Controls
                              </div>
                              <div className="flex flex-wrap items-center gap-2">
                                {(st === 'running' || st === 'scheduled') && (
                                  <button
                                    type="button"
                                    disabled={busyActionId === selectedCampaignForAnalytics._id}
                                    onClick={() =>
                                      void handleTogglePause(selectedCampaignForAnalytics)
                                    }
                                    className="h-8 px-3 rounded-xl text-xs font-semibold bg-slate-900/[0.06] hover:bg-slate-900/[0.1] dark:bg-white/[0.08] dark:hover:bg-white/[0.14] text-slate-800 dark:text-zinc-100 transition cursor-pointer inline-flex items-center gap-1.5 disabled:opacity-40"
                                  >
                                    <Pause className="w-3.5 h-3.5" />
                                    <span>Pause Dispatch</span>
                                  </button>
                                )}
                                {st === 'paused' && (
                                  <button
                                    type="button"
                                    disabled={busyActionId === selectedCampaignForAnalytics._id}
                                    onClick={() =>
                                      void handleTogglePause(selectedCampaignForAnalytics)
                                    }
                                    className="h-8 px-3 rounded-xl text-xs font-semibold bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-700 text-white transition cursor-pointer inline-flex items-center gap-1.5 disabled:opacity-40"
                                  >
                                    <Play className="w-3.5 h-3.5" />
                                    <span>Resume Dispatch</span>
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={(e) =>
                                    setCancelConfirmState({
                                      campaign: selectedCampaignForAnalytics,
                                      anchorEl: e.currentTarget,
                                    })
                                  }
                                  className="h-8 px-3 rounded-xl text-xs font-semibold bg-rose-600 hover:bg-rose-700 text-white transition cursor-pointer inline-flex items-center gap-1.5"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                  <span>Cancel Remaining</span>
                                </button>
                              </div>
                            </div>
                          </RoleGuard>
                        );
                      })()}

                      {/* 2.5 Smart Broadcast Retargeting */}
                      <div className="p-3.5 rounded-xl bg-white/85 dark:bg-white/[0.04] border border-slate-200/80 dark:border-white/[0.09] space-y-2.5">
                        <div>
                          <div className="text-xs font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                            <Sparkles className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                            <span>Smart Retargeting</span>
                          </div>
                          <p className="text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5">
                            Launch follow-ups sliced by read &amp; reply state to cut wasted template spend
                          </p>
                        </div>

                        {isLoadingRetarget ? (
                          <div className="text-[11px] text-slate-400 py-1.5">Analyzing recipient engagement</div>
                        ) : retargetSegments.length === 0 ? (
                          <div className="text-[11px] text-slate-400 py-1">No retargetable audience data yet</div>
                        ) : (
                          <div className="grid grid-cols-1 gap-1.5">
                            {retargetSegments.map((seg) => {
                              const displayLabel =
                                seg.label ||
                                (seg.key === 'button_clicked'
                                  ? 'Button Clicked'
                                  : seg.key === 'not_replied'
                                    ? 'All Non-Repliers'
                                    : seg.key);
                              return (
                                <div
                                  key={seg.key}
                                  className="p-2.5 rounded-xl bg-slate-50/90 dark:bg-white/[0.03] border border-slate-200/70 dark:border-white/[0.08] flex items-center justify-between gap-2"
                                >
                                  <div className="min-w-0">
                                    <div className="text-xs font-semibold text-slate-900 dark:text-white flex items-center gap-2 flex-wrap">
                                      <span>{displayLabel}</span>
                                      <span className="text-[10.5px] font-bold px-1.5 py-0.5 rounded-md bg-white dark:bg-white/10 text-slate-700 dark:text-zinc-200 tabular-nums">
                                        {seg.count}
                                      </span>
                                    </div>
                                    <div className="text-[10.5px] text-slate-500 dark:text-zinc-400 mt-0.5 leading-snug">
                                      {seg.description}
                                    </div>
                                  </div>
                                  <button
                                    type="button"
                                    disabled={seg.count === 0}
                                    onClick={() => handleOpenRetargetComposer({ ...seg, label: displayLabel })}
                                    className="px-2.5 py-1.5 rounded-lg text-[11px] font-semibold text-white bg-[#0f766e] hover:bg-[#0d655e] disabled:opacity-40 disabled:cursor-not-allowed shrink-0 transition cursor-pointer"
                                  >
                                    Retarget
                                  </button>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>

                      {/* 3. Recipient Delivery Telemetry Audit */}
                      <div className="space-y-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-slate-800 dark:text-zinc-100 tabular-nums">
                            Recipient Audit ({filteredAuditRecipients.length.toLocaleString('en-IN')})
                          </span>
                          <button
                            type="button"
                            disabled={filteredAuditRecipients.length === 0}
                            onClick={handleExportAuditCsv}
                            className="inline-flex items-center gap-1 text-[11px] font-semibold text-teal-700 dark:text-teal-300 hover:underline cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                          >
                            <Download className="w-3 h-3" />
                            <span>Export CSV</span>
                          </button>
                        </div>

                        {/* Tahoe Search Well (null-safe filter) */}
                        <div className="relative flex items-center h-8 rounded-xl salon-tahoe-search-well">
                          <Search className="w-3.5 h-3.5 absolute left-2.5 text-slate-400 dark:text-zinc-400 pointer-events-none" />
                          <input
                            type="text"
                            placeholder="Filter by phone, status, or error"
                            value={auditSearchQuery}
                            onChange={(e) => {
                              setAuditSearchQuery(e.target.value);
                              setAuditPage(1);
                            }}
                            aria-label="Filter recipient audit records"
                            className="w-full h-full pl-8 pr-7 bg-transparent border-0 text-xs font-medium text-slate-800 dark:text-zinc-100 placeholder:font-normal placeholder:text-slate-400 dark:placeholder:text-zinc-500 focus:outline-none"
                          />
                          {auditSearchQuery && (
                            <button
                              type="button"
                              onClick={() => {
                                setAuditSearchQuery('');
                                setAuditPage(1);
                              }}
                              aria-label="Clear audit filter"
                              className="absolute right-1.5 w-4 h-4 rounded-full bg-slate-300/75 hover:bg-slate-400/90 dark:bg-white/16 dark:hover:bg-white/28 text-slate-700 dark:text-zinc-200 inline-flex items-center justify-center cursor-pointer"
                            >
                              <X className="w-2.5 h-2.5" />
                            </button>
                          )}
                        </div>

                        {/* Quick Audit Status Filter Chips */}
                        <div className="flex items-center gap-1 flex-wrap">
                          {(
                            [
                              { id: 'all', label: 'All' },
                              { id: 'delivered', label: 'Delivered' },
                              { id: 'read', label: 'Read' },
                              { id: 'failed', label: 'Failed' },
                              { id: 'pending', label: 'Pending' },
                            ] as const
                          ).map((chip) => {
                            const active = auditStatusFilter === chip.id;
                            return (
                              <button
                                key={chip.id}
                                type="button"
                                onClick={() => {
                                  setAuditStatusFilter(chip.id);
                                  setAuditPage(1);
                                }}
                                className={`px-2 py-0.5 rounded-lg text-[10.5px] font-semibold border transition cursor-pointer ${
                                  active
                                    ? 'bg-slate-900/[0.08] dark:bg-white/[0.14] border-slate-300 dark:border-white/25 text-slate-900 dark:text-white'
                                    : 'bg-white/70 dark:bg-white/[0.04] border-slate-200/75 dark:border-white/10 text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white'
                                }`}
                              >
                                {chip.label}
                              </button>
                            );
                          })}
                        </div>

                        {/* Scrollable Paginated Audit Table (all rows accessible, visible error details) */}
                        <div className="rounded-xl bg-white/90 dark:bg-[#14151a] border border-slate-200/80 dark:border-white/10 overflow-hidden">
                          {isLoadingAudit ? (
                            <div className="p-6 text-center text-xs text-slate-400 dark:text-zinc-500">
                              Loading delivery records
                            </div>
                          ) : filteredAuditRecipients.length === 0 ? (
                            <div className="p-6 text-center text-xs text-slate-400 dark:text-zinc-500">
                              No recipient delivery records match this filter
                            </div>
                          ) : (
                            <div
                              className={`max-h-[300px] overflow-y-auto overflow-x-auto ${styles.tahoeScrollbar}`}
                            >
                              <table
                                data-tahoe-grid-table="true"
                                className="w-full text-left text-[11px] border-collapse"
                              >
                                <thead className="sticky top-0 z-10 bg-slate-50/95 dark:bg-[#181920]/95">
                                  <tr className="text-[10px] font-semibold text-slate-500 dark:text-zinc-400">
                                    <th className="py-2 px-2.5 text-center align-middle whitespace-nowrap">
                                      Recipient
                                    </th>
                                    <th className="py-2 px-2.5 text-center align-middle whitespace-nowrap">
                                      Status
                                    </th>
                                    <th className="py-2 px-2.5 text-center align-middle whitespace-nowrap">
                                      Time
                                    </th>
                                  </tr>
                                </thead>
                                <tbody>
                                  {paginatedAuditRecipients.map((r, idx) => {
                                    const badge = formatAuditStatusMeta(r.status);
                                    return (
                                      <tr
                                        key={`${r.phone || 'row'}-${safeAuditPage}-${idx}`}
                                        className="hover:bg-slate-900/[0.025] dark:hover:bg-white/[0.04]"
                                      >
                                        <td className="py-2 px-2.5 align-middle text-left">
                                          <div className="font-medium text-slate-800 dark:text-zinc-100 tabular-nums whitespace-nowrap">
                                            {r.phone || 'Unknown'}
                                          </div>
                                          {r.error && (
                                            <div className="text-[10px] text-rose-600 dark:text-rose-400 mt-0.5 break-words leading-snug">
                                              {r.error}
                                            </div>
                                          )}
                                        </td>
                                        <td className="py-2 px-2.5 align-middle text-center whitespace-nowrap">
                                          <span
                                            className={`inline-flex items-center px-1.5 py-0.5 rounded-md text-[10px] font-semibold border ${badge.badgeClass}`}
                                          >
                                            {badge.label}
                                          </span>
                                        </td>
                                        <td className="py-2 px-2.5 align-middle text-center text-slate-500 dark:text-zinc-400 tabular-nums whitespace-nowrap">
                                          {r.timestamp ? formatDateTimeShort(r.timestamp) : '—'}
                                        </td>
                                      </tr>
                                    );
                                  })}
                                </tbody>
                              </table>
                            </div>
                          )}

                          {/* Audit Pagination Bar */}
                          {filteredAuditRecipients.length > AUDIT_PAGE_SIZE && (
                            <div className="px-2.5 py-1.5 border-t border-slate-200/75 dark:border-white/10 bg-slate-50/70 dark:bg-white/[0.02] flex items-center justify-between text-[10.5px] text-slate-500 dark:text-zinc-400 tabular-nums">
                              <span>
                                {((safeAuditPage - 1) * AUDIT_PAGE_SIZE + 1).toLocaleString(
                                  'en-IN'
                                )}
                                –
                                {Math.min(
                                  safeAuditPage * AUDIT_PAGE_SIZE,
                                  filteredAuditRecipients.length
                                ).toLocaleString('en-IN')}{' '}
                                of {filteredAuditRecipients.length.toLocaleString('en-IN')}
                              </span>
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  disabled={safeAuditPage <= 1}
                                  onClick={() => setAuditPage((p) => Math.max(1, p - 1))}
                                  aria-label="Previous audit page"
                                  className="w-6 h-6 rounded-md inline-flex items-center justify-center hover:bg-slate-900/[0.06] dark:hover:bg-white/10 disabled:opacity-35 cursor-pointer"
                                >
                                  <ChevronLeft className="w-3.5 h-3.5" />
                                </button>
                                <span>
                                  {safeAuditPage}/{totalAuditPages}
                                </span>
                                <button
                                  type="button"
                                  disabled={safeAuditPage >= totalAuditPages}
                                  onClick={() =>
                                    setAuditPage((p) => Math.min(totalAuditPages, p + 1))
                                  }
                                  aria-label="Next audit page"
                                  className="w-6 h-6 rounded-md inline-flex items-center justify-center hover:bg-slate-900/[0.06] dark:hover:bg-white/10 disabled:opacity-35 cursor-pointer"
                                >
                                  <ChevronRight className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Inspector Footer */}
                    <div className="px-4 py-3 border-t border-slate-200/80 dark:border-white/10 flex items-center justify-between text-xs shrink-0">
                      <span className="text-slate-500 dark:text-zinc-400 tabular-nums">
                        Estimate ₹
                        {Number(selectedCampaignForAnalytics.estimatedCost || 0).toLocaleString(
                          'en-IN',
                          { minimumFractionDigits: 2, maximumFractionDigits: 2 }
                        )}
                      </span>
                      <div className="flex items-center gap-1.5">
                        <RoleGuard allowed={['TENANT_ADMIN', 'SUPER_ADMIN']}>
                          <button
                            type="button"
                            onClick={() => void handleCloneCampaign(selectedCampaignForAnalytics)}
                            className="h-8 px-3 rounded-xl text-xs font-semibold salon-tahoe-control-pill text-slate-700 dark:text-zinc-200 inline-flex items-center gap-1.5 cursor-pointer"
                          >
                            <Copy className="w-3.5 h-3.5" />
                            <span>Clone</span>
                          </button>
                        </RoleGuard>
                        <button
                          type="button"
                          onClick={() => setSelectedCampaignForAnalytics(null)}
                          className="h-8 px-3 rounded-xl text-xs font-semibold bg-slate-900/[0.06] hover:bg-slate-900/[0.1] dark:bg-white/[0.08] dark:hover:bg-white/[0.14] text-slate-700 dark:text-zinc-200 transition cursor-pointer"
                        >
                          Close
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </SalonSplitInspector>
            </div>
          </div>
        ) : (
          /* ══════════════════════════════════════════════════════════════════
             VIEW MODE 2: @CONTAINER SPLIT-PANE BROADCAST CAMPAIGN STUDIO
             ══════════════════════════════════════════════════════════════════ */
          <div className="flex-1 min-h-0 overflow-y-auto @[920px]:overflow-hidden px-3 sm:px-5 pt-3 pb-24 lg:pb-3">
            <div className="min-h-full @[920px]:h-full min-h-0 grid grid-cols-1 @[920px]:grid-cols-[1.15fr_390px] gap-3">
              {/* ── LEFT PANE: COMPOSER & ADAPTIVE TARGETING ── */}
              <form
                onSubmit={handleLaunchBroadcast}
                className="rounded-2xl salon-tahoe-table-shell flex flex-col min-h-0 overflow-hidden"
              >
                <div
                  className={`flex-1 min-h-0 p-4 sm:p-5 overflow-y-auto overscroll-contain space-y-5 ${styles.tahoeScrollbar}`}
                >
                  {/* Calm Amber/White Tahoe Validation Banner */}
                  {composerError && (
                    <div className="px-3.5 py-2.5 bg-amber-50/90 dark:bg-amber-500/10 border border-amber-200/85 dark:border-amber-400/25 rounded-xl text-xs text-amber-900 dark:text-amber-200 flex items-start justify-between gap-2.5">
                      <div className="flex items-start gap-2 min-w-0">
                        <AlertCircle className="w-4 h-4 shrink-0 text-amber-600 dark:text-amber-400 mt-0.5" />
                        <span className="break-words">{composerError}</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setComposerError(null)}
                        aria-label="Dismiss warning"
                        className="p-0.5 rounded-md text-amber-700/70 hover:text-amber-900 dark:text-amber-300/70 dark:hover:text-amber-100 cursor-pointer shrink-0"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}

                  {/* Campaign Title & Vertical Smart Presets */}
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <label
                        htmlFor="broadcast-campaign-title"
                        className="text-xs font-semibold text-slate-800 dark:text-zinc-100"
                      >
                        Campaign Title
                      </label>
                      <span className="text-[11px] text-slate-500 dark:text-zinc-400">
                        Workspace:{' '}
                        <strong className="text-slate-700 dark:text-zinc-200">
                          {verticalProfile.osDisplayName}
                        </strong>
                      </span>
                    </div>
                    <input
                      id="broadcast-campaign-title"
                      type="text"
                      placeholder={`e.g. ${verticalProfile.broadcastPresets[0]?.title || 'Seasonal Campaign'}`}
                      value={campaignTitle}
                      onChange={(e) => setCampaignTitle(e.target.value)}
                      className={INPUT_CLASS}
                      required
                    />

                    {/* 1-Click Vertical Smart Presets */}
                    <div className="flex items-center gap-1.5 flex-wrap pt-0.5">
                      <span className="text-[11px] text-slate-500 dark:text-zinc-400">
                        Quick Presets:
                      </span>
                      {verticalProfile.broadcastPresets.map((preset) => (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() => applyDomainPreset(preset)}
                          className="px-2.5 py-1 rounded-full text-[11px] font-medium bg-slate-900/[0.045] dark:bg-white/[0.06] hover:bg-teal-600/12 hover:text-teal-700 dark:hover:bg-teal-400/15 dark:hover:text-teal-300 text-slate-700 dark:text-zinc-300 transition cursor-pointer"
                        >
                          {preset.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Step 1: Approved Meta Template Selector */}
                  <div className="space-y-2.5 pt-3 border-t border-slate-200/75 dark:border-white/10">
                    <div className="flex items-center justify-between gap-2">
                      <label className="text-xs font-semibold text-slate-800 dark:text-zinc-100">
                        1. Meta-Approved Template
                      </label>
                      <span className="text-[11px] text-teal-700 dark:text-teal-300 font-semibold tabular-nums">
                        {templates.length.toLocaleString('en-IN')} approved
                      </span>
                    </div>

                    {templates.length === 0 ? (
                      <div className="p-3.5 rounded-xl bg-amber-50/80 dark:bg-amber-500/10 border border-amber-200/80 dark:border-amber-400/25 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                        <div className="space-y-0.5">
                          <div className="text-xs font-semibold text-amber-900 dark:text-amber-200">
                            No approved WhatsApp templates available
                          </div>
                          <p className="text-[11px] text-amber-800/85 dark:text-amber-200/80">
                            Submit and sync at least one Meta-approved template before dispatching a
                            broadcast
                          </p>
                        </div>
                        {onNavigateTab && (
                          <button
                            type="button"
                            onClick={() => onNavigateTab('templates')}
                            className="h-8 px-3 rounded-xl text-xs font-semibold bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-700 text-white transition cursor-pointer shrink-0"
                          >
                            Open Templates
                          </button>
                        )}
                      </div>
                    ) : (
                      <SalonSelect
                        value={selectedTemplateName}
                        onChange={(e) => setSelectedTemplateName(e.target.value)}
                        hoverHighlightTone="default"
                        aria-label="Select Meta-approved template"
                        className={SELECT_CLASS}
                        required
                      >
                        {templates.map((tpl) => (
                          <option key={tpl._id} value={tpl.name}>
                            {tpl.displayName || tpl.name} — {tpl.category} ({tpl.language})
                          </option>
                        ))}
                      </SalonSelect>
                    )}

                    {(Boolean(tenant?.settings?.multiNumberEnabled) || (tenant?.channels?.length || 0) > 1) && (
                      <div className="pt-2 space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <label className="text-[11px] font-semibold text-slate-700 dark:text-zinc-300">
                            Sender WhatsApp Line
                          </label>
                          <span className="text-[10.5px] text-slate-500 dark:text-zinc-400">
                            Cloud API &amp; CoEx
                          </span>
                        </div>
                        <SalonSelect
                          value={senderSelection}
                          onValueChange={(val) => {
                            setSenderSelection(val);
                            const chosen = (tenant?.channels || []).find(
                              (ch) => (ch.phoneNumberId || ch.channelId) === val
                            );
                            if (chosen?.connectionMode === 'coex') {
                              setPacingRate((prev) => Math.min(prev, chosen.throughputMps || 15));
                            }
                          }}
                          hoverHighlightTone="default"
                          aria-label="Select sender WhatsApp line"
                          className={SELECT_CLASS}
                        >
                          <option value="default">
                            Default Business Number ({defaultChannel?.displayPhoneNumber || 'Primary'})
                          </option>
                          {Boolean(tenant?.settings?.leadAssignmentEnabled) && (
                            <option value="__assigned_agent__">
                              Match Contact&apos;s Assigned Advisor Number (Multi-Number)
                            </option>
                          )}
                          <option value="__contact_last__">
                            Reply on Contact&apos;s Last Active Line
                          </option>
                          {(tenant?.channels || []).map((ch) => {
                            const val = ch.phoneNumberId || ch.channelId;
                            const modeText = ch.connectionMode === 'coex' ? 'CoEx · 15/s' : 'Cloud API';
                            return (
                              <option key={ch.channelId} value={val}>
                                {ch.label} ({ch.displayPhoneNumber}) · {modeText}
                              </option>
                            );
                          })}
                        </SalonSelect>
                        {(() => {
                          const chosen = (tenant?.channels || []).find(
                            (ch) => (ch.phoneNumberId || ch.channelId) === senderSelection
                          );
                          if (chosen?.connectionMode === 'coex') {
                            return (
                              <p className="text-[11px] text-amber-700 dark:text-amber-300">
                                CoEx line selected — throughput is automatically capped at {chosen.throughputMps || 15} msg/sec
                              </p>
                            );
                          }
                          return null;
                        })()}
                      </div>
                    )}
                  </div>

                  {/* Delivery Channel Mode: WhatsApp Template vs AI Voice Broadcast */}
                  <div className="space-y-2.5 pt-2">
                    <span className="text-xs font-semibold text-slate-800 dark:text-zinc-100 block">
                      Broadcast Delivery Mode
                    </span>
                    <SalonSegmentedControl<'whatsapp' | 'ai_voice_broadcast'>
                      layoutId="broadcast-channel-mode"
                      ariaLabel="Broadcast channel mode"
                      compact={false}
                      equalWidth={true}
                      className="w-full"
                      value={channelMode}
                      onChange={setChannelMode}
                      options={[
                        { value: 'whatsapp', label: 'WhatsApp Template' },
                        { value: 'ai_voice_broadcast', label: 'AI Voice Broadcast' },
                      ]}
                    />
                    {channelMode === 'ai_voice_broadcast' && (
                      <textarea
                        rows={2}
                        value={voiceScript}
                        onChange={(e) => setVoiceScript(e.target.value)}
                        placeholder="Enter AI Voice call script (uses {{name}} or {{first_name}})..."
                        className="w-full px-3 py-2 rounded-xl border border-slate-200/85 dark:border-white/12 bg-white/80 dark:bg-white/[0.05] text-xs text-slate-900 dark:text-white focus:outline-none focus:border-slate-400"
                      />
                    )}
                  </div>

                  {/* Step 2: Dynamic Variable Mapping & Media Header */}
                  <div className="space-y-3 pt-3 border-t border-slate-200/75 dark:border-white/10">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-slate-800 dark:text-zinc-100">
                        2. Personalization Variables &amp; Media
                      </span>
                      <span className="text-[11px] text-slate-500 dark:text-zinc-400 tabular-nums">
                        {detectedVariableCount === 0
                          ? 'No variables required'
                          : `${detectedVariableCount} variable${
                              detectedVariableCount === 1 ? '' : 's'
                            } detected`}
                      </span>
                    </div>

                    {/* Media Header URL input if template has media format */}
                    {mediaHeaderType !== 'NONE' && (
                      <div className="p-3 rounded-xl salon-tahoe-inset-well space-y-1.5">
                        <label
                          htmlFor="broadcast-media-header"
                          className="text-[11px] font-semibold text-slate-700 dark:text-zinc-200 flex items-center gap-1.5"
                        >
                          <FileText className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                          <span>Campaign Media Header ({mediaHeaderType})</span>
                        </label>
                        <input
                          id="broadcast-media-header"
                          type="url"
                          placeholder="https://example.com/assets/promotional-banner.jpg"
                          value={mediaHeaderUrl}
                          onChange={(e) => setMediaHeaderUrl(e.target.value)}
                          className={INPUT_CLASS}
                        />
                      </div>
                    )}

                    {/* Variable Mappings (only rendered for actual detected {{N}} placeholders) */}
                    {detectedVariableIndices.length === 0 ? (
                      mediaHeaderType === 'NONE' && (
                        <div className="px-3 py-2.5 rounded-xl salon-tahoe-inset-well text-[11.5px] text-slate-500 dark:text-zinc-400">
                          This template uses static body copy with no dynamic parameters
                        </div>
                      )
                    ) : (
                      <div className="space-y-2.5">
                        {detectedVariableIndices.map((varNum) => {
                          const mapping = paramMappings[varNum] || {
                            source: 'name',
                            customValue: '',
                            fallback: 'Valued Client',
                          };

                          return (
                            <div
                              key={varNum}
                              className="p-3 rounded-xl salon-tahoe-inset-well space-y-2"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-xs font-semibold text-slate-800 dark:text-zinc-200 tabular-nums">
                                  Variable {`{{${varNum}}}`}
                                </span>
                                <span className="text-[10.5px] text-slate-400 dark:text-zinc-500">
                                  Substituted per recipient
                                </span>
                              </div>

                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 items-end">
                                <div className="flex flex-col justify-end">
                                  <label className="block text-[10.5px] font-medium text-slate-500 dark:text-zinc-400 mb-1">
                                    Data Source
                                  </label>
                                  <SalonSelect
                                    value={mapping.source}
                                    onChange={(e) => {
                                      const newSource = e.target.value;
                                      setParamMappings((prev) => ({
                                        ...prev,
                                        [varNum]: { ...mapping, source: newSource },
                                      }));
                                    }}
                                    hoverHighlightTone="default"
                                    aria-label={`Data source for variable ${varNum}`}
                                    className={SELECT_CLASS}
                                  >
                                    <option value="name">Customer Full Name</option>
                                    <option value="first_name">First Name Only</option>
                                    <option value="phone">Contact Phone</option>
                                    <option value="doctor">{verticalProfile.staffRoleLabel}</option>
                                    <option value="date">Appointment / Next Date</option>
                                    <option value="treatment">Service / Treatment</option>
                                    <option value="custom">Static Text</option>
                                  </SalonSelect>
                                </div>

                                <div>
                                  <label className="block text-[10.5px] font-medium text-slate-500 dark:text-zinc-400 mb-1">
                                    {mapping.source === 'custom'
                                      ? 'Static Value'
                                      : 'Fallback (If Empty)'}
                                  </label>
                                  <input
                                    type="text"
                                    value={
                                      mapping.source === 'custom'
                                        ? mapping.customValue
                                        : mapping.fallback
                                    }
                                    onChange={(e) => {
                                      const val = e.target.value;
                                      setParamMappings((prev) => ({
                                        ...prev,
                                        [varNum]: {
                                          ...mapping,
                                          [mapping.source === 'custom'
                                            ? 'customValue'
                                            : 'fallback']: val,
                                        },
                                      }));
                                    }}
                                    placeholder={
                                      mapping.source === 'custom'
                                        ? 'e.g. Special Offer'
                                        : 'Valued Client'
                                    }
                                    className={INPUT_CLASS}
                                  />
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {/* Step 3: Adaptive Audience Segmentation & Real CSV Upload */}
                  <div className="space-y-3 pt-3 border-t border-slate-200/75 dark:border-white/10">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-slate-800 dark:text-zinc-100">
                        3. Audience Segmentation &amp; CSV List
                      </span>
                      {targetCustomerIds.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setTargetCustomerIds([])}
                          className="text-xs font-semibold text-teal-700 dark:text-teal-300 hover:underline cursor-pointer tabular-nums"
                        >
                          Clear {targetCustomerIds.length.toLocaleString('en-IN')} selected
                        </button>
                      )}
                    </div>

                    {targetCustomerIds.length > 0 && csvRecipients.length === 0 ? (
                      <div className="p-3 bg-teal-500/10 dark:bg-teal-400/10 border border-teal-500/20 dark:border-teal-400/20 rounded-xl text-xs text-teal-800 dark:text-teal-200 tabular-nums">
                        Targeting <strong>{targetCustomerIds.length.toLocaleString('en-IN')}</strong>{' '}
                        checked contact{targetCustomerIds.length === 1 ? '' : 's'} from Contacts
                      </div>
                    ) : (
                      <div className="space-y-3">
                        {/* Real RFC-4180 CSV Upload Zone */}
                        <div className="p-3 rounded-xl salon-tahoe-inset-well space-y-2.5">
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="text-xs font-semibold text-slate-800 dark:text-zinc-100 flex items-center gap-1.5">
                                <FileSpreadsheet className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400 shrink-0" />
                                <span>Upload Custom CSV Audience (Optional)</span>
                              </div>
                              <p className="text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5">
                                Columns: phone (required) and name (optional), overrides CRM filters
                                when attached
                              </p>
                            </div>
                            {csvFileName && (
                              <button
                                type="button"
                                onClick={handleClearCsv}
                                className="text-[11px] font-semibold text-rose-600 dark:text-rose-400 hover:underline cursor-pointer shrink-0"
                              >
                                Remove CSV
                              </button>
                            )}
                          </div>

                          <label className="flex items-start gap-2 px-3 py-2 text-xs bg-white/90 dark:bg-[#14161c] border border-dashed border-slate-300 dark:border-white/20 rounded-xl text-slate-700 dark:text-zinc-200 cursor-pointer hover:border-teal-600/60 dark:hover:border-teal-400/50 transition">
                            <UploadCloud className="w-4 h-4 text-teal-600 dark:text-teal-400 shrink-0 mt-0.5" />
                            <span className="min-w-0 flex-1 whitespace-normal break-words leading-snug">
                              {csvFileName ? (
                                <>
                                  <strong className="font-semibold text-slate-900 dark:text-white">
                                    {csvFileName}
                                  </strong>{' '}
                                  <span className="text-teal-700 dark:text-teal-300 font-semibold tabular-nums">
                                    ({csvRecipients.length.toLocaleString('en-IN')} valid)
                                  </span>
                                </>
                              ) : (
                                'Choose CSV file'
                              )}
                            </span>
                            <input
                              ref={csvInputRef}
                              type="file"
                              accept=".csv,text/csv"
                              onChange={handleCsvUpload}
                              className="hidden"
                            />
                          </label>

                          {/* Parsed CSV Summary & Preview Sample */}
                          {csvFileName && csvParseMeta && (
                            <div className="space-y-2 pt-0.5">
                              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-600 dark:text-zinc-300 tabular-nums">
                                <span>
                                  Valid:{' '}
                                  <strong className="text-teal-700 dark:text-teal-300">
                                    {csvRecipients.length.toLocaleString('en-IN')}
                                  </strong>
                                </span>
                                {csvParseMeta.duplicateCount > 0 && (
                                  <span>
                                    Duplicates merged:{' '}
                                    <strong>
                                      {csvParseMeta.duplicateCount.toLocaleString('en-IN')}
                                    </strong>
                                  </span>
                                )}
                                {csvParseMeta.invalidCount > 0 && (
                                  <span className="text-amber-700 dark:text-amber-300">
                                    Skipped invalid:{' '}
                                    <strong>
                                      {csvParseMeta.invalidCount.toLocaleString('en-IN')}
                                    </strong>
                                  </span>
                                )}
                              </div>

                              {csvRecipients.length > 0 && (
                                <div className="rounded-xl bg-white/90 dark:bg-[#14161c] border border-slate-200/75 dark:border-white/10 divide-y divide-slate-100 dark:divide-white/[0.06]">
                                  {csvRecipients.slice(0, 4).map((r) => (
                                    <div
                                      key={r.phone}
                                      className="px-2.5 py-1.5 flex items-center justify-between gap-2 text-[11px]"
                                    >
                                      <span className="font-medium text-slate-800 dark:text-zinc-200 truncate">
                                        {r.name || 'No name'}
                                      </span>
                                      <span className="text-slate-500 dark:text-zinc-400 tabular-nums shrink-0">
                                        {r.phone}
                                      </span>
                                    </div>
                                  ))}
                                  {csvRecipients.length > 4 && (
                                    <div className="px-2.5 py-1 text-[10.5px] text-slate-400 dark:text-zinc-500 tabular-nums">
                                      +{(csvRecipients.length - 4).toLocaleString('en-IN')} more
                                      recipients in CSV
                                    </div>
                                  )}
                                </div>
                              )}
                              {csvColumns.length > 0 && detectedVariableIndices.length > 0 && (
                                <div className="p-2.5 rounded-xl bg-white/85 dark:bg-[#14161c] border border-slate-200/75 dark:border-white/10 space-y-2">
                                  <span className="text-[11px] font-semibold text-slate-800 dark:text-zinc-100 block">
                                    Map CSV Columns to Template Variables
                                  </span>
                                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                    {detectedVariableIndices.map((varIdx) => (
                                      <div key={varIdx} className="space-y-1">
                                        <label className="text-[10.5px] text-slate-500 dark:text-zinc-400 tabular-nums">
                                          Variable {`{{${varIdx}}}`}
                                        </label>
                                        <SalonSelect
                                          value={csvVariableMap[String(varIdx)] || ''}
                                          onValueChange={(val) =>
                                            setCsvVariableMap((prev) => {
                                              const next = { ...prev };
                                              if (val) next[String(varIdx)] = val;
                                              else delete next[String(varIdx)];
                                              return next;
                                            })
                                          }
                                          className={SELECT_CLASS}
                                        >
                                          <option value="">Use Step 2 Mapping</option>
                                          {csvColumns.map((col) => (
                                            <option key={col} value={col}>
                                              CSV: {col}
                                            </option>
                                          ))}
                                        </SalonSelect>
                                      </div>
                                    ))}
                                  </div>
                                </div>
                              )}
                            </div>
                          )}
                        </div>

                        {/* CRM Segment Controls (shown when no CSV overrides) */}
                        {csvRecipients.length === 0 && (
                          <>
                            {/* Saved Broadcast Group / Dynamic Segment */}
                            <div className="p-3 rounded-xl salon-tahoe-inset-well space-y-2">
                              <div className="flex items-center justify-between gap-2">
                                <label className="text-xs font-semibold text-slate-800 dark:text-zinc-100 flex items-center gap-1.5">
                                  <Users className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400 shrink-0" />
                                  <span>Saved Broadcast Group / Dynamic Segment</span>
                                </label>
                                <button
                                  type="button"
                                  onClick={() =>
                                    openGroupsModal(selectedBroadcastGroupId || undefined)
                                  }
                                  className="text-[11px] font-semibold text-teal-700 dark:text-teal-300 hover:underline cursor-pointer shrink-0"
                                >
                                  Manage Groups &amp; Segments
                                </button>
                              </div>
                              <SalonSelect
                                value={selectedBroadcastGroupId}
                                onValueChange={(val) => setSelectedBroadcastGroupId(val)}
                                hoverHighlightTone="default"
                                aria-label="Select saved broadcast group or dynamic segment"
                                className={SELECT_CLASS}
                              >
                                <option value="">
                                  Custom CRM Filters (No Saved Group)
                                </option>
                                {broadcastGroups.map((grp) => (
                                  <option key={grp._id} value={grp._id}>
                                    {grp.name} ({grp.type === 'dynamic' ? 'Dynamic' : 'Static'} ·{' '}
                                    {(grp.memberCount ?? grp.customerIds?.length ?? 0).toLocaleString(
                                      'en-IN'
                                    )}
                                    )
                                  </option>
                                ))}
                              </SalonSelect>
                              {selectedBroadcastGroupId && (() => {
                                const selectedGrp = broadcastGroups.find(
                                  (g) => g._id === selectedBroadcastGroupId
                                );
                                if (!selectedGrp) return null;
                                return (
                                  <div className="flex items-center justify-between gap-2 text-[11px] text-slate-600 dark:text-zinc-300 tabular-nums">
                                    <span>
                                      {selectedGrp.type === 'dynamic'
                                        ? `Dynamic rule segment (${selectedGrp.dynamicRules?.conditions?.length || 0} rules, match ${selectedGrp.dynamicRules?.match || 'all'})`
                                        : 'Static recipient list'}
                                      {selectedGrp.restrictedToTeams ? ' · Team restricted' : ''}
                                    </span>
                                    <button
                                      type="button"
                                      onClick={() => setSelectedBroadcastGroupId('')}
                                      className="text-rose-600 dark:text-rose-400 font-semibold hover:underline cursor-pointer"
                                    >
                                      Clear
                                    </button>
                                  </div>
                                );
                              })()}
                            </div>

                            {/* Contact Labels */}
                            <div>
                              <label className="block text-[11px] font-medium text-slate-500 dark:text-zinc-400 mb-1.5">
                                Filter by Contact Labels
                              </label>
                              {availableTags.length === 0 ? (
                                <p className="text-xs text-slate-400 dark:text-zinc-500">
                                  No contact labels configured yet
                                </p>
                              ) : (
                                <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto">
                                  {availableTags.map((t) => {
                                    const isSelected = targetTags.includes(t.name);
                                    return (
                                      <button
                                        key={t.name}
                                        type="button"
                                        onClick={() => {
                                          setTargetTags((prev) =>
                                            isSelected
                                              ? prev.filter((item) => item !== t.name)
                                              : [...prev, t.name]
                                          );
                                        }}
                                        className={`px-2.5 py-1 rounded-lg text-xs border transition cursor-pointer tabular-nums ${
                                          isSelected
                                            ? 'bg-teal-700 border-teal-700 dark:bg-teal-600 dark:border-teal-600 text-white font-semibold'
                                            : 'bg-white/90 dark:bg-[#14161c] border-slate-200/85 dark:border-white/12 text-slate-700 dark:text-zinc-300 hover:border-slate-300 dark:hover:border-white/25'
                                        }`}
                                      >
                                        {t.name}
                                        {t.count !== undefined
                                          ? ` (${t.count.toLocaleString('en-IN')})`
                                          : ''}
                                      </button>
                                    );
                                  })}
                                </div>
                              )}
                            </div>

                            {/* Dormancy Window */}
                            <div>
                              <label
                                htmlFor="broadcast-inactive-days"
                                className="block text-[11px] font-medium text-slate-500 dark:text-zinc-400 mb-1"
                              >
                                Inactive Dormancy Days
                              </label>
                              <input
                                id="broadcast-inactive-days"
                                type="number"
                                min={1}
                                placeholder="e.g. 30 (inactive 30+ days)"
                                value={targetInactiveDays}
                                onChange={(e) => setTargetInactiveDays(e.target.value)}
                                className={`${INPUT_CLASS} tabular-nums`}
                              />
                            </div>

                            {/* Dynamic 4-OS Domain Smart Connectors */}
                            {activeDomain === 'dental' && (
                              <div className="p-3 rounded-xl salon-tahoe-inset-well space-y-2.5">
                                <div className="text-xs font-semibold text-slate-800 dark:text-zinc-200">
                                  Clinic OS Smart Connectors
                                </div>
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
                                  <div className="flex flex-col justify-end">
                                    <label className="block text-[10.5px] font-medium text-slate-500 dark:text-zinc-400 mb-1">
                                      Hygiene Recall Due
                                    </label>
                                    <SalonSelect
                                      value={dentalRecallOverdueDays}
                                      onChange={(e) => setDentalRecallOverdueDays(e.target.value)}
                                      hoverHighlightTone="default"
                                      aria-label="Hygiene recall due filter"
                                      className={SELECT_CLASS}
                                    >
                                      <option value="">Any Hygiene Status</option>
                                      <option value="180">Overdue &gt; 6 Months</option>
                                      <option value="365">Overdue &gt; 1 Year</option>
                                    </SalonSelect>
                                  </div>
                                  <div className="pb-1">
                                    <TahoeSwitchRow
                                      checked={hasPendingBalance}
                                      onChange={setHasPendingBalance}
                                      title="Pending Ledger Balance"
                                      size="mini"
                                      accent="teal"
                                    />
                                  </div>
                                </div>
                              </div>
                            )}

                            {activeDomain === 'salon' && (
                              <div className="p-3 rounded-xl salon-tahoe-inset-well space-y-2.5">
                                <div className="text-xs font-semibold text-slate-800 dark:text-zinc-200">
                                  Salon OS Smart Connectors
                                </div>
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
                                  <div className="flex flex-col justify-end">
                                    <label className="block text-[10.5px] font-medium text-slate-500 dark:text-zinc-400 mb-1">
                                      Service Category
                                    </label>
                                    <SalonSelect
                                      value={salonServices[0] || ''}
                                      onChange={(e) =>
                                        setSalonServices(e.target.value ? [e.target.value] : [])
                                      }
                                      hoverHighlightTone="default"
                                      aria-label="Salon service category filter"
                                      className={SELECT_CLASS}
                                    >
                                      <option value="">All Salon &amp; Spa Treatments</option>
                                      <option value="Hair Color & Balayage">
                                        Hair Color &amp; Balayage
                                      </option>
                                      <option value="Keratin & Hair Spa">
                                        Keratin &amp; Hair Spa
                                      </option>
                                      <option value="Bridal & Grooming">
                                        Bridal &amp; Grooming
                                      </option>
                                    </SalonSelect>
                                  </div>
                                  <div className="pb-1">
                                    <TahoeSwitchRow
                                      checked={membershipExpiring}
                                      onChange={setMembershipExpiring}
                                      title="VIP Membership Expiring"
                                      size="mini"
                                      accent="teal"
                                    />
                                  </div>
                                </div>
                              </div>
                            )}

                            {(activeDomain === 'developer_os' ||
                              activeDomain === 'real_estate' ||
                              activeDomain === 'broker_os') && (
                              <div className="p-3 rounded-xl salon-tahoe-inset-well space-y-2.5">
                                <div className="text-xs font-semibold text-slate-800 dark:text-zinc-200">
                                  {verticalProfile.osDisplayName} Smart Connectors
                                </div>
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
                                  <div className="flex flex-col justify-end">
                                    <label className="block text-[10.5px] font-medium text-slate-500 dark:text-zinc-400 mb-1">
                                      {activeDomain === 'broker_os'
                                        ? 'Mandate / Listing Focus'
                                        : 'Project & Tower Focus'}
                                    </label>
                                    <SalonSelect
                                      value={propertyTags[0] || ''}
                                      onChange={(e) =>
                                        setPropertyTags(e.target.value ? [e.target.value] : [])
                                      }
                                      hoverHighlightTone="default"
                                      aria-label="Property focus filter"
                                      className={SELECT_CLASS}
                                    >
                                      <option value="">All Inventory Inquiries</option>
                                      <option value="3BHK Luxury">3BHK Luxury Residences</option>
                                      <option value="Penthouse">Skyline Penthouses</option>
                                      <option value="Commercial Lease">
                                        Commercial &amp; Retail
                                      </option>
                                    </SalonSelect>
                                  </div>
                                  <div className="flex flex-col justify-end">
                                    <label className="block text-[10.5px] font-medium text-slate-500 dark:text-zinc-400 mb-1">
                                      Ticket Budget Band
                                    </label>
                                    <SalonSelect
                                      value={budgetTier}
                                      onChange={(e) => setBudgetTier(e.target.value)}
                                      hoverHighlightTone="default"
                                      aria-label="Ticket budget band filter"
                                      className={SELECT_CLASS}
                                    >
                                      <option value="">All Budgets</option>
                                      <option value="1Cr-3Cr">₹1 Cr – ₹3 Cr</option>
                                      <option value="3Cr+">₹3 Cr+ Luxury</option>
                                    </SalonSelect>
                                  </div>
                                </div>
                              </div>
                            )}
                          </>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Step 4: Anti-Ban Safety Pacing & Schedule */}
                  <div className="space-y-3 pt-3 border-t border-slate-200/75 dark:border-white/10">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-slate-800 dark:text-zinc-100">
                        4. Safety Pacing &amp; Schedule
                      </span>
                      <span className="text-[11px] text-slate-500 dark:text-zinc-400">
                        Meta Quality Protection
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
                      <div className="flex flex-col justify-end">
                        <label className="block text-[11px] font-medium text-slate-500 dark:text-zinc-400 mb-1">
                          Dispatch Rate Limit
                        </label>
                        <SalonSelect
                          value={String(pacingRate)}
                          onChange={(e) => setPacingRate(Number(e.target.value))}
                          hoverHighlightTone="default"
                          aria-label="Dispatch rate limit"
                          className={SELECT_CLASS}
                        >
                          <option value="40">40 msg/sec (Conservative)</option>
                          <option value="80">80 msg/sec (Recommended)</option>
                          <option value="120">120 msg/sec (High Volume)</option>
                        </SalonSelect>
                      </div>

                      <div className="p-2.5 rounded-xl salon-tahoe-inset-well">
                        <div
                          onClick={() => setQuietHoursEnabled((prev) => !prev)}
                          className="flex items-center justify-between gap-2 text-xs text-slate-700 dark:text-zinc-200 cursor-pointer select-none"
                        >
                          <span className="font-medium">Quiet Hours (9 PM – 8 AM)</span>
                          <TahoeSwitch
                            checked={quietHoursEnabled}
                            onChange={setQuietHoursEnabled}
                            label="Quiet Hours Guard (9 PM to 8 AM)"
                            size="mini"
                            accent="teal"
                          />
                        </div>
                      </div>
                    </div>

                    {/* Frequency Cap, Timezone & A/B Split Testing */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
                      <div className="flex flex-col justify-end">
                        <label className="block text-[11px] font-medium text-slate-500 dark:text-zinc-400 mb-1">
                          Frequency Cap
                        </label>
                        <SalonSelect
                          value={String(frequencyCapHours)}
                          onValueChange={(val) => setFrequencyCapHours(Number(val) || 0)}
                          hoverHighlightTone="default"
                          aria-label="Frequency cap"
                          className={SELECT_CLASS}
                        >
                          <option value="0">No Cap</option>
                          <option value="24">Max 1 / 24 Hours</option>
                          <option value="48">Max 1 / 48 Hours</option>
                          <option value="72">Max 1 / 72 Hours</option>
                          <option value="168">Max 1 / 7 Days</option>
                        </SalonSelect>
                      </div>
                      <div className="flex flex-col justify-end">
                        <label className="block text-[11px] font-medium text-slate-500 dark:text-zinc-400 mb-1">
                          Schedule Timezone
                        </label>
                        <SalonSelect
                          value={campaignTimezone}
                          onValueChange={setCampaignTimezone}
                          hoverHighlightTone="default"
                          aria-label="Campaign timezone"
                          className={SELECT_CLASS}
                        >
                          <option value="Asia/Kolkata">Asia/Kolkata (IST)</option>
                          <option value="UTC">UTC</option>
                          <option value="Asia/Dubai">Asia/Dubai (GST)</option>
                          <option value="Europe/London">Europe/London</option>
                          <option value="America/New_York">America/New_York</option>
                        </SalonSelect>
                      </div>
                    </div>

                    <div className="p-3 rounded-xl salon-tahoe-inset-well space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-slate-800 dark:text-zinc-100">
                          A/B Split Testing
                        </span>
                        <TahoeSwitch
                          checked={abTestEnabled}
                          onChange={setAbTestEnabled}
                          label="Enable A/B split testing"
                          size="mini"
                          accent="teal"
                        />
                      </div>
                      {abTestEnabled && (
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 items-end">
                          <div>
                            <label className="block text-[10.5px] font-medium text-slate-500 dark:text-zinc-400 mb-1">
                              Variant A Share ({abSplitPercent}%)
                            </label>
                            <SalonSelect
                              value={String(abSplitPercent)}
                              onValueChange={(v) => setAbSplitPercent(Number(v) || 50)}
                              className={SELECT_CLASS}
                            >
                              <option value="20">20% A / 80% B</option>
                              <option value="50">50% A / 50% B</option>
                              <option value="80">80% A / 20% B</option>
                            </SalonSelect>
                          </div>
                          <div>
                            <label className="block text-[10.5px] font-medium text-slate-500 dark:text-zinc-400 mb-1">
                              Variant B Template
                            </label>
                            <SalonSelect
                              value={abVariantBTemplate}
                              onValueChange={setAbVariantBTemplate}
                              className={SELECT_CLASS}
                            >
                              <option value="">Select Variant B...</option>
                              {templates.map((t) => (
                                <option key={t._id} value={t.name}>
                                  {t.displayName || t.name}
                                </option>
                              ))}
                            </SalonSelect>
                          </div>
                          <div>
                            <label className="block text-[10.5px] font-medium text-slate-500 dark:text-zinc-400 mb-1">
                              Winning Metric
                            </label>
                            <SalonSelect
                              value={abMetric}
                              onValueChange={(v) => setAbMetric(v as 'read_rate' | 'reply_rate' | 'click_rate')}
                              className={SELECT_CLASS}
                            >
                              <option value="reply_rate">Reply Rate</option>
                              <option value="read_rate">Read Rate</option>
                              <option value="click_rate">Click Rate</option>
                            </SalonSelect>
                          </div>
                        </div>
                      )}
                    </div>

                    {tenant && (
                      <SmartSegmentBuilder
                        tenantId={tenant.id}
                        value={dynamicSegment}
                        onChange={setDynamicSegment}
                        attributes={customAttributes}
                        compact
                      />
                    )}

                    {/* Scheduling Mode Segmented Control */}
                    <div className="space-y-2.5">
                      <SalonSegmentedControl<'immediate' | 'later'>
                        layoutId="broadcast-schedule-mode"
                        ariaLabel="Broadcast dispatch timing"
                        compact={false}
                        equalWidth={true}
                        className="w-full"
                        value={scheduleType}
                        onChange={(next) => {
                          setScheduleType(next);
                          if (next === 'later' && (!scheduledDate || !scheduledTime)) {
                            const slot = getDefaultScheduleSlot();
                            setScheduledDate(slot.date);
                            setScheduledTime(slot.time);
                          }
                        }}
                        options={[
                          {
                            value: 'immediate',
                            label: (
                              <span className="inline-flex items-center gap-1.5">
                                <Send className="w-3.5 h-3.5 shrink-0" />
                                <span>Send Now</span>
                              </span>
                            ),
                          },
                          {
                            value: 'later',
                            label: (
                              <span className="inline-flex items-center gap-1.5">
                                <Clock className="w-3.5 h-3.5 shrink-0" />
                                <span>Schedule Later</span>
                              </span>
                            ),
                          },
                        ]}
                      />

                      {scheduleType === 'later' && (
                        <div className="p-3 rounded-xl salon-tahoe-inset-well space-y-2">
                          <div className="text-[11px] font-medium text-slate-500 dark:text-zinc-400">
                            Broadcast Schedule (Asia/Kolkata)
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                            <div>
                              <label className="block text-[10.5px] font-medium text-slate-500 dark:text-zinc-400 mb-1">
                                Date
                              </label>
                              <SalonDatePicker
                                value={scheduledDate}
                                onValueChange={setScheduledDate}
                                min={todayIso}
                                required
                                aria-label="Broadcast date"
                                className={PICKER_CLASS}
                              />
                            </div>
                            <div>
                              <label className="block text-[10.5px] font-medium text-slate-500 dark:text-zinc-400 mb-1">
                                Time
                              </label>
                              <SalonTimePicker
                                value={scheduledTime}
                                onValueChange={setScheduledTime}
                                step={300}
                                required
                                aria-label="Broadcast time"
                                className={PICKER_CLASS}
                              />
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                {/* Form Sticky Footer */}
                <div className="px-4 sm:px-5 py-3 border-t border-slate-200/75 dark:border-white/10 flex items-center justify-between gap-3 shrink-0 bg-white/60 dark:bg-[#14151a]/70">
                  <button
                    type="button"
                    onClick={() => setViewMode('pipeline')}
                    disabled={isSubmitting}
                    className="h-8 px-3.5 rounded-xl text-xs font-semibold text-slate-600 dark:text-zinc-300 hover:bg-slate-900/[0.05] dark:hover:bg-white/[0.08] transition cursor-pointer disabled:opacity-40"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={
                      isSubmitting ||
                      !selectedTemplateName ||
                      isCalculatingAudience ||
                      audienceCount === null ||
                      audienceCount === 0
                    }
                    className="h-8 px-4 rounded-xl text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-700 shadow-2xs transition inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed tabular-nums"
                  >
                    <Send className="w-3.5 h-3.5 shrink-0" />
                    <span>
                      {isSubmitting
                        ? 'Queueing dispatches'
                        : isCalculatingAudience || audienceCount === null
                        ? 'Calculating audience'
                        : scheduleType === 'immediate'
                        ? `Dispatch to ${audienceCount.toLocaleString('en-IN')} Contacts`
                        : `Schedule for ${audienceCount.toLocaleString('en-IN')} Contacts`}
                    </span>
                  </button>
                </div>
              </form>

              {/* ── RIGHT PANE: WHATSAPP SIMULATOR & AUDIENCE FORECAST ── */}
              <div
                className={`rounded-2xl salon-tahoe-table-shell p-4 flex flex-col justify-between gap-4 @[920px]:min-h-0 @[920px]:overflow-y-auto overscroll-contain ${styles.tahoeScrollbar}`}
              >
                <div className="space-y-3.5">
                  {/* Simulator Header & Sample Switcher */}
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-800 dark:text-zinc-100 shrink-0">
                      <Smartphone className="w-4 h-4 text-teal-600 dark:text-teal-400" />
                      <span>WhatsApp Preview</span>
                    </div>

                    <div className="w-44 min-w-0">
                      <SalonSelect
                        value={String(activePreviewSampleIndex)}
                        onChange={(e) => setActivePreviewSampleIndex(Number(e.target.value))}
                        hoverHighlightTone="default"
                        aria-label="Select preview contact sample"
                        className="w-full px-2.5 py-1 text-[11px] rounded-xl bg-white/90 dark:bg-[#14161c] border border-slate-200/85 dark:border-white/12 text-slate-700 dark:text-zinc-200 font-medium"
                      >
                        {verticalProfile.previewSamples.map((s, idx) => (
                          <option key={s.name} value={String(idx)}>
                            Sample: {s.name}
                          </option>
                        ))}
                      </SalonSelect>
                    </div>
                  </div>

                  {/* Shared WhatsApp Thread Preview (zero decorative "Live" pill) */}
                  <WhatsAppThreadPreview
                    isDarkMode={isDark}
                    businessName={tenant?.name || verticalProfile.defaultOrgFallback}
                    subtitle="Official Business Account"
                    headerFormat={
                      mediaHeaderType !== 'NONE'
                        ? mediaHeaderType
                        : currentTemplate?.components?.find((c) => c.type === 'HEADER')?.format ||
                          'TEXT'
                    }
                    headerText={
                      currentTemplate?.components?.find((c) => c.type === 'HEADER')?.text ||
                      currentTemplate?.displayName ||
                      currentTemplate?.name
                    }
                    mediaHeaderUrl={mediaHeaderUrl.trim() || undefined}
                    bodyContent={previewBodyText}
                    footerText={
                      currentTemplate?.components?.find((c) => c.type === 'FOOTER')?.text ||
                      `${templateCategory} Campaign`
                    }
                    timestamp="12:00 PM"
                    buttons={currentTemplate?.components?.find((c) => c.type === 'BUTTONS')?.buttons}
                    showComposerPreview={true}
                    className="min-h-[320px]"
                  />

                  {/* Audience & Cost Forecast Card */}
                  <div className="p-3.5 rounded-xl bg-white/85 dark:bg-[#14161c] border border-slate-200/80 dark:border-white/10 space-y-2 text-xs tabular-nums">
                    <div className="flex items-center justify-between pb-1.5 border-b border-slate-200/70 dark:border-white/[0.08]">
                      <span className="font-semibold text-slate-800 dark:text-zinc-100">
                        Audience &amp; Cost Forecast
                      </span>
                      <span className="text-[10.5px] font-medium text-slate-500 dark:text-zinc-400">
                        {isCalculatingAudience
                          ? 'Calculating'
                          : audienceCount === null
                          ? 'Pending'
                          : 'Ready'}
                      </span>
                    </div>

                    <div className="flex items-center justify-between">
                      <span className="text-slate-500 dark:text-zinc-400">
                        {csvRecipients.length > 0 ? 'Eligible CSV Contacts' : 'Target Contacts'}
                      </span>
                      <span className="font-semibold text-slate-900 dark:text-white">
                        {audienceCount === null
                          ? '—'
                          : audienceCount.toLocaleString('en-IN')}
                      </span>
                    </div>

                    {optOutExcluded > 0 && (
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="text-slate-500 dark:text-zinc-400">
                          Opted-out Excluded
                        </span>
                        <span className="font-medium text-amber-700 dark:text-amber-300">
                          {optOutExcluded.toLocaleString('en-IN')}
                        </span>
                      </div>
                    )}

                    <div className="flex items-center justify-between">
                      <span className="text-slate-500 dark:text-zinc-400">Rate Tier</span>
                      <span className="font-medium text-slate-700 dark:text-zinc-200">
                        {templateCategory} (₹{metaCategoryRate.toFixed(2)}/msg)
                      </span>
                    </div>

                    <div className="flex items-center justify-between pt-1.5 border-t border-slate-200/70 dark:border-white/[0.08]">
                      <span className="text-slate-500 dark:text-zinc-400">
                        Estimated Meta Spend
                      </span>
                      <span className="font-semibold text-teal-700 dark:text-teal-300">
                        {estimatedTentativeSpend !== null && estimatedTentativeMax !== null
                          ? `₹${estimatedTentativeSpend} – ₹${estimatedTentativeMax}`
                          : '—'}
                      </span>
                    </div>

                    <p className="text-[10.5px] text-slate-400 dark:text-zinc-500 pt-0.5 leading-snug">
                      Service conversations inside an active 24h customer window are billed at
                      ₹0.00 by Meta
                    </p>
                  </div>
                </div>

                {/* Anti-Ban Safety Notice */}
                <div className="p-3 rounded-xl bg-teal-500/[0.07] dark:bg-teal-400/[0.08] border border-teal-500/20 dark:border-teal-400/20 text-[11px] text-teal-900 dark:text-teal-200 flex items-start gap-2">
                  <ShieldCheck className="w-4 h-4 text-teal-600 dark:text-teal-400 shrink-0 mt-0.5" />
                  <span className="tabular-nums leading-snug">
                    Dispatch guard paces traffic at <strong>{pacingRate} msg/sec</strong> with
                    automatic pause if delivery errors exceed 2%
                  </span>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ── BROADCAST RECIPIENT GROUPS & DYNAMIC SAVED SEGMENTS MODAL ── */}
        <AnimatePresence>
          {isGroupsModalOpen && (
            <div
              className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-black/[0.08] dark:bg-black/[0.24] select-none"
              onClick={(e) => {
                if (e.target === e.currentTarget) setIsGroupsModalOpen(false);
              }}
            >
              <motion.div
                role="dialog"
                aria-modal="true"
                aria-labelledby="broadcast-groups-modal-title"
                initial={{ opacity: 0, scale: 0.985, y: 6 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.985, y: 6 }}
                transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
                className="relative w-full max-w-[980px] h-[min(86dvh,720px)] flex flex-col rounded-[24px] salon-liquid-glass overflow-hidden"
              >
                {/* Modal Header */}
                <div className="px-6 py-4 border-b border-slate-200/75 dark:border-white/10 flex flex-wrap items-center justify-between gap-3 shrink-0">
                  <div className="min-w-0">
                    <h3
                      id="broadcast-groups-modal-title"
                      className="font-semibold text-base text-slate-900 dark:text-white leading-tight flex items-center gap-2"
                    >
                      <Users className="w-4 h-4 text-teal-600 dark:text-teal-400 shrink-0" />
                      <span>Broadcast Groups &amp; Dynamic Segments</span>
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
                      Build static recipient lists or rule-based dynamic segments with optional team access controls
                    </p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={startNewGroupDraft}
                      className="h-8 px-3 rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 shadow-2xs transition cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>New Group</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setIsGroupsModalOpen(false)}
                      aria-label="Close Broadcast Groups"
                      data-tahoe-tooltip="Close"
                      className="h-8 w-8 rounded-xl inline-flex items-center justify-center text-slate-500 hover:text-slate-900 dark:text-zinc-400 dark:hover:text-white hover:bg-slate-900/[0.06] dark:hover:bg-white/10 transition cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Split Modal Body: Left List + Right Editor */}
                <div className="flex-1 min-h-0 grid grid-cols-1 md:grid-cols-[300px_1fr] overflow-hidden">
                  {/* Left: Saved Groups & Segments */}
                  <div
                    className={`border-b md:border-b-0 md:border-r border-slate-200/75 dark:border-white/10 p-3.5 overflow-y-auto overscroll-contain space-y-2 ${styles.tahoeScrollbar}`}
                  >
                    <div className="flex items-center justify-between px-1 pb-1">
                      <span className="text-[11px] font-semibold text-slate-500 dark:text-zinc-400 tabular-nums">
                        Saved Groups ({broadcastGroups.length})
                      </span>
                      {isLoadingGroups && (
                        <RotateCw className="w-3 h-3 animate-spin text-teal-600 dark:text-teal-400" />
                      )}
                    </div>

                    {broadcastGroups.length === 0 ? (
                      <div className="p-4 rounded-xl salon-tahoe-inset-well text-center text-xs text-slate-500 dark:text-zinc-400">
                        No broadcast groups or dynamic segments yet
                      </div>
                    ) : (
                      broadcastGroups.map((grp) => {
                        const isSelected = activeGroupId === grp._id;
                        const count = grp.memberCount ?? grp.customerIds?.length ?? 0;
                        return (
                          <div
                            key={grp._id}
                            onClick={() => selectGroupForEdit(grp)}
                            className={`p-3 rounded-xl border transition cursor-pointer space-y-1.5 ${
                              isSelected
                                ? 'bg-teal-500/10 border-teal-600/35 dark:bg-teal-400/12 dark:border-teal-400/35'
                                : 'bg-white/75 dark:bg-white/[0.04] border-slate-200/80 dark:border-white/10 hover:bg-white dark:hover:bg-white/[0.07]'
                            }`}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0 flex-1">
                                <div className="text-xs font-semibold text-slate-900 dark:text-white break-words leading-snug">
                                  {grp.name}
                                </div>
                                {grp.description && (
                                  <div className="text-[10.5px] text-slate-500 dark:text-zinc-400 mt-0.5 break-words">
                                    {grp.description}
                                  </div>
                                )}
                              </div>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setDeleteGroupConfirm({
                                    group: grp,
                                    anchorEl: e.currentTarget,
                                  });
                                }}
                                aria-label={`Delete ${grp.name}`}
                                data-tahoe-tooltip="Delete group"
                                className="relative w-7 h-7 rounded-lg inline-flex items-center justify-center text-slate-400 hover:text-rose-600 hover:bg-rose-500/10 transition cursor-pointer shrink-0 after:content-[''] after:absolute after:-inset-1.5 md:after:hidden"
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            </div>
                            <div className="flex items-center justify-between gap-2 text-[10.5px] tabular-nums">
                              <span
                                className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md font-semibold ${
                                  grp.type === 'dynamic'
                                    ? 'bg-sky-500/12 text-sky-700 dark:text-sky-300'
                                    : 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                                }`}
                              >
                                {grp.type === 'dynamic' ? (
                                  <SlidersHorizontal className="w-2.5 h-2.5" />
                                ) : (
                                  <Users className="w-2.5 h-2.5" />
                                )}
                                <span>{grp.type === 'dynamic' ? 'Dynamic' : 'Static'}</span>
                              </span>
                              <span className="text-slate-500 dark:text-zinc-400 font-medium">
                                {count.toLocaleString('en-IN')} contacts
                                {grp.restrictedToTeams ? ' · Restricted' : ''}
                              </span>
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>

                  {/* Right: Create / Edit Group, Members & Team Access */}
                  <div
                    className={`p-4 sm:p-5 overflow-y-auto overscroll-contain space-y-5 ${styles.tahoeScrollbar}`}
                  >
                    <form onSubmit={handleSaveBroadcastGroup} className="space-y-4">
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <h4 className="text-sm font-semibold text-slate-900 dark:text-white">
                          {activeGroupId === '__new__'
                            ? 'Create Broadcast Group or Dynamic Segment'
                            : `Edit "${groupName || 'Group'}"`}
                        </h4>
                        {activeGroupId !== '__new__' && (
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedBroadcastGroupId(activeGroupId);
                              setIsGroupsModalOpen(false);
                              setViewMode('composer');
                            }}
                            className="h-7 px-2.5 rounded-lg text-[11px] font-semibold bg-teal-500/12 text-teal-800 dark:text-teal-300 hover:bg-teal-500/20 transition cursor-pointer"
                          >
                            Use in Composer
                          </button>
                        )}
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-[11px] font-medium text-slate-500 dark:text-zinc-400 mb-1">
                            Group / Segment Name
                          </label>
                          <input
                            type="text"
                            required
                            value={groupName}
                            onChange={(e) => setGroupName(e.target.value)}
                            placeholder="e.g. VIP Repeat Clients"
                            className={INPUT_CLASS}
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-medium text-slate-500 dark:text-zinc-400 mb-1">
                            Audience Mode
                          </label>
                          <SalonSegmentedControl<BroadcastGroupType>
                            layoutId="broadcast-group-type"
                            ariaLabel="Broadcast group type"
                            compact={false}
                            equalWidth={true}
                            className="w-full"
                            value={groupType}
                            onChange={setGroupType}
                            options={[
                              { value: 'static', label: 'Static List' },
                              { value: 'dynamic', label: 'Dynamic Rules' },
                            ]}
                          />
                        </div>
                      </div>

                      <div>
                        <label className="block text-[11px] font-medium text-slate-500 dark:text-zinc-400 mb-1">
                          Description (Optional)
                        </label>
                        <input
                          type="text"
                          value={groupDescription}
                          onChange={(e) => setGroupDescription(e.target.value)}
                          placeholder="Notes on who belongs in this audience"
                          className={INPUT_CLASS}
                        />
                      </div>

                      {/* Dynamic Rule Builder */}
                      {groupType === 'dynamic' && (
                        <div className="p-3.5 rounded-xl salon-tahoe-inset-well space-y-3">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-xs font-semibold text-slate-800 dark:text-zinc-100 flex items-center gap-1.5">
                              <Filter className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                              <span>Dynamic Segment Rules</span>
                            </span>
                            <SalonSegmentedControl<DynamicRuleMatch>
                              layoutId="broadcast-group-rule-match"
                              ariaLabel="Rule match logic"
                              compact={false}
                              equalWidth={false}
                              buttonClassName="px-2.5 text-[11px]"
                              value={groupRuleMatch}
                              onChange={setGroupRuleMatch}
                              options={[
                                { value: 'all', label: 'Match All (AND)' },
                                { value: 'any', label: 'Match Any (OR)' },
                              ]}
                            />
                          </div>

                          <div className="space-y-2">
                            {groupRuleConditions.map((cond, idx) => (
                              <div
                                key={idx}
                                className="grid grid-cols-1 sm:grid-cols-[1fr_1fr_1fr_auto] gap-2 items-center"
                              >
                                <SalonSelect
                                  value={
                                    DYNAMIC_RULE_FIELD_OPTIONS.some((o) => o.value === cond.field)
                                      ? cond.field
                                      : 'tags'
                                  }
                                  onValueChange={(val) => {
                                    setGroupRuleConditions((prev) =>
                                      prev.map((item, i) =>
                                        i === idx ? { ...item, field: val } : item
                                      )
                                    );
                                  }}
                                  hoverHighlightTone="default"
                                  aria-label={`Condition ${idx + 1} field`}
                                  className={SELECT_CLASS}
                                >
                                  {DYNAMIC_RULE_FIELD_OPTIONS.map((opt) => (
                                    <option key={opt.value} value={opt.value}>
                                      {opt.label}
                                    </option>
                                  ))}
                                </SalonSelect>

                                <SalonSelect
                                  value={cond.operator}
                                  onValueChange={(val) => {
                                    setGroupRuleConditions((prev) =>
                                      prev.map((item, i) =>
                                        i === idx
                                          ? { ...item, operator: val as DynamicRuleOperator }
                                          : item
                                      )
                                    );
                                  }}
                                  hoverHighlightTone="default"
                                  aria-label={`Condition ${idx + 1} operator`}
                                  className={SELECT_CLASS}
                                >
                                  {DYNAMIC_RULE_OPERATOR_OPTIONS.map((opt) => (
                                    <option key={opt.value} value={opt.value}>
                                      {opt.label}
                                    </option>
                                  ))}
                                </SalonSelect>

                                <input
                                  type="text"
                                  value={cond.value ?? ''}
                                  onChange={(e) => {
                                    const nextVal = e.target.value;
                                    setGroupRuleConditions((prev) =>
                                      prev.map((item, i) =>
                                        i === idx ? { ...item, value: nextVal } : item
                                      )
                                    );
                                  }}
                                  placeholder={
                                    cond.operator === 'exists'
                                      ? 'true or false'
                                      : cond.operator === 'in'
                                        ? 'vip, repeat'
                                        : 'Value'
                                  }
                                  className={INPUT_CLASS}
                                />

                                <button
                                  type="button"
                                  disabled={groupRuleConditions.length <= 1}
                                  onClick={() =>
                                    setGroupRuleConditions((prev) =>
                                      prev.filter((_, i) => i !== idx)
                                    )
                                  }
                                  aria-label={`Remove rule ${idx + 1}`}
                                  data-tahoe-tooltip="Remove condition"
                                  className="h-8 w-8 rounded-xl inline-flex items-center justify-center text-slate-400 hover:text-rose-600 hover:bg-rose-500/10 transition cursor-pointer disabled:opacity-35"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            ))}
                          </div>

                          <button
                            type="button"
                            onClick={() =>
                              setGroupRuleConditions((prev) => [
                                ...prev,
                                { field: 'tags', operator: 'equals', value: '' },
                              ])
                            }
                            className="h-7 px-2.5 rounded-lg text-[11px] font-semibold bg-white/90 dark:bg-white/[0.08] border border-slate-200/85 dark:border-white/12 text-slate-700 dark:text-zinc-200 inline-flex items-center gap-1 hover:bg-white dark:hover:bg-white/12 transition cursor-pointer"
                          >
                            <Plus className="w-3 h-3" />
                            <span>Add Condition</span>
                          </button>
                        </div>
                      )}

                      {/* Save Group Button */}
                      <div className="flex items-center justify-end gap-2">
                        <button
                          type="submit"
                          disabled={isSavingGroup || !groupName.trim()}
                          className="h-8 px-4 rounded-xl text-xs font-semibold bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-700 text-white shadow-2xs transition cursor-pointer disabled:opacity-45"
                        >
                          {isSavingGroup
                            ? 'Saving'
                            : activeGroupId === '__new__'
                              ? 'Create Group'
                              : 'Save Changes'}
                        </button>
                      </div>
                    </form>

                    {/* Static Members Manager */}
                    {groupType === 'static' && (
                      <div className="p-3.5 rounded-xl salon-tahoe-inset-well space-y-3">
                        <div className="flex items-center justify-between gap-2 flex-wrap">
                          <span className="text-xs font-semibold text-slate-800 dark:text-zinc-100 flex items-center gap-1.5 tabular-nums">
                            <UserPlus className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                            <span>
                              Static Members ({groupCustomerIds.length.toLocaleString('en-IN')})
                            </span>
                          </span>
                          {isMutatingGroupMember && (
                            <span className="text-[11px] text-teal-700 dark:text-teal-300">
                              Updating members
                            </span>
                          )}
                        </div>

                        <div className="relative flex items-center h-8 rounded-xl salon-tahoe-search-well">
                          <Search className="w-3.5 h-3.5 absolute left-2.5 text-slate-400 dark:text-zinc-400 pointer-events-none" />
                          <input
                            type="text"
                            value={groupContactSearch}
                            onChange={(e) => setGroupContactSearch(e.target.value)}
                            placeholder="Search contacts by name or phone to add/remove"
                            aria-label="Search contacts for group"
                            className="w-full h-full pl-8 pr-7 bg-transparent border-0 text-xs font-medium text-slate-800 dark:text-zinc-100 placeholder:font-normal placeholder:text-slate-400 dark:placeholder:text-zinc-500 focus:outline-none"
                          />
                          {groupContactSearch && (
                            <button
                              type="button"
                              onClick={() => setGroupContactSearch('')}
                              aria-label="Clear contact search"
                              data-tahoe-tooltip="Clear search"
                              className="absolute right-1.5 w-4 h-4 rounded-full bg-slate-300/75 hover:bg-slate-400/90 dark:bg-white/16 dark:hover:bg-white/28 text-slate-700 dark:text-zinc-200 inline-flex items-center justify-center cursor-pointer"
                            >
                              <X className="w-2.5 h-2.5" />
                            </button>
                          )}
                        </div>

                        <div className="max-h-48 overflow-y-auto rounded-xl bg-white/85 dark:bg-[#14161c] border border-slate-200/80 dark:border-white/10 divide-y divide-slate-100 dark:divide-white/[0.06]">
                          {isLoadingGroupContacts ? (
                            <div className="p-4 text-center text-xs text-slate-400 dark:text-zinc-500">
                              Loading contacts
                            </div>
                          ) : groupContacts.length === 0 ? (
                            <div className="p-4 text-center text-xs text-slate-400 dark:text-zinc-500">
                              No matching active contacts found
                            </div>
                          ) : (
                            groupContacts.map((contact) => {
                              const isMember = groupCustomerIds.includes(contact._id);
                              return (
                                <div
                                  key={contact._id}
                                  className="px-3 py-2 flex items-center justify-between gap-2 text-xs"
                                >
                                  <div className="min-w-0">
                                    <div className="font-medium text-slate-900 dark:text-zinc-100 truncate">
                                      {contact.name || contact.phone}
                                    </div>
                                    <div className="text-[10.5px] text-slate-500 dark:text-zinc-400 tabular-nums">
                                      {contact.phone}
                                      {contact.leadStage ? ` · ${contact.leadStage}` : ''}
                                    </div>
                                  </div>
                                  <button
                                    type="button"
                                    disabled={isMutatingGroupMember}
                                    onClick={() =>
                                      void (isMember
                                        ? handleRemoveStaticMember(contact._id)
                                        : handleAddStaticMember(contact._id))
                                    }
                                    className={`h-7 px-2.5 rounded-lg text-[11px] font-semibold transition cursor-pointer shrink-0 disabled:opacity-45 ${
                                      isMember
                                        ? 'bg-rose-500/12 text-rose-700 dark:text-rose-300 hover:bg-rose-500/20'
                                        : 'bg-teal-500/12 text-teal-800 dark:text-teal-300 hover:bg-teal-500/20'
                                    }`}
                                  >
                                    {isMember ? 'Remove' : 'Add'}
                                  </button>
                                </div>
                              );
                            })
                          )}
                        </div>
                      </div>
                    )}

                    {/* Team Access Controls */}
                    <div className="p-3.5 rounded-xl salon-tahoe-inset-well space-y-3">
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <span className="text-xs font-semibold text-slate-800 dark:text-zinc-100 flex items-center gap-1.5">
                          <UserCheck className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                          <span>Team Access Controls</span>
                        </span>
                        {activeGroupId !== '__new__' && (
                          <button
                            type="button"
                            disabled={isSavingGroupAccess}
                            onClick={() => void handleSaveGroupAccess()}
                            className="h-7 px-2.5 rounded-lg text-[11px] font-semibold bg-white/90 dark:bg-white/[0.08] border border-slate-200/85 dark:border-white/12 text-slate-800 dark:text-zinc-100 hover:bg-white dark:hover:bg-white/14 transition cursor-pointer disabled:opacity-45"
                          >
                            {isSavingGroupAccess ? 'Saving' : 'Save Team Access'}
                          </button>
                        )}
                      </div>

                      <TahoeSwitchRow
                        checked={groupRestrictedToTeams}
                        onChange={setGroupRestrictedToTeams}
                        title="Restrict to Specific Team Members"
                        description="When enabled, only selected team members and workspace admins can target this group"
                        size="mini"
                        accent="teal"
                      />

                      {groupRestrictedToTeams && (
                        <div className="space-y-1.5 pt-1">
                          <div className="text-[11px] font-medium text-slate-500 dark:text-zinc-400">
                            Allowed Team Members ({groupAllowedUserIds.length} selected)
                          </div>
                          {teamMembers.length === 0 ? (
                            <p className="text-xs text-slate-400 dark:text-zinc-500">
                              No active team members found
                            </p>
                          ) : (
                            <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto">
                              {teamMembers.map((member) => {
                                const isAllowed = groupAllowedUserIds.includes(member._id);
                                return (
                                  <button
                                    key={member._id}
                                    type="button"
                                    onClick={() =>
                                      setGroupAllowedUserIds((prev) =>
                                        isAllowed
                                          ? prev.filter((id) => id !== member._id)
                                          : [...prev, member._id]
                                      )
                                    }
                                    className={`px-2.5 py-1 rounded-lg text-xs border transition cursor-pointer ${
                                      isAllowed
                                        ? 'bg-teal-700 border-teal-700 dark:bg-teal-600 dark:border-teal-600 text-white font-semibold'
                                        : 'bg-white/90 dark:bg-[#14161c] border-slate-200/85 dark:border-white/12 text-slate-700 dark:text-zinc-300 hover:border-slate-300 dark:hover:border-white/25'
                                    }`}
                                  >
                                    {member.name}
                                  </button>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </motion.div>
            </div>
          )}
        </AnimatePresence>
      </div>
    </MotionConfig>
  );
};
