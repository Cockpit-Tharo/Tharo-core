'use client';

import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';
import { MotionConfig } from 'framer-motion';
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
  Megaphone,
  PanelLeftClose,
  Pause,
  Pencil,
  Play,
  Plus,
  RotateCw,
  Search,
  Send,
  ShieldCheck,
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
import { apiClient } from '@/lib/api';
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
  SALON_MOBILE_CARD_GRID_CLASS,
  SALON_STANDARD_GRID_BREAKPOINTS,
  SALON_STANDARD_GRID_COLS_CLASS,
  SalonAdaptiveFilterDrawer,
  SalonFilterDisclosureSection,
  SalonFilterSortSection,
  SalonFiltersToggleButton,
  SalonListPagination,
  SalonSortDirection,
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
} from '@/components/salon/shared/SalonToolbarPrimitives';
import {
  SalonAtlasFilterSection,
  SalonAtlasItem,
  SalonSemanticAtlas,
  SalonZoomCanvas,
  appendAtlasViewOption,
  groupAtlasItems,
  useSalonAnchorPage,
  useSalonAtlasGroupBy,
  useSalonAtlasReturnPulse,
  useSalonGridZoomGesture,
  useSalonScrollSelectedIntoView,
} from '@/components/salon/shared/SalonSemanticAtlas';
import {
  SalonDateFilterSection,
  SalonDateFilterState,
  createDefaultSalonDateFilterState,
  matchesSalonDateWindow,
  resolveActiveSalonDateWindow,
} from '@/components/salon/shared/SalonDateFilterSection';
import {
  SALON_BENTO_STATUS_SURFACES,
  SALON_STATUS_BADGE_BASE,
} from '@/components/salon/shared/SalonStatusTheme';
import {
  SALON_TABLE_ACTION_GROUP_CLASS,
  SalonInspectorKvRow,
  SalonInspectorOverviewCard,
  SalonViewActionButton,
  getSalonTableIconBtnClass,
} from '@/components/salon/shared/SalonInspectorPrimitives';
import {
  SalonPagedForm,
  SalonPagedFormBlock,
} from '@/components/salon/shared/SalonPagedForm';
import { SalonPhoneInline } from '@/components/salon/shared/salonPhone';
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
  formatSalonLocationLabel,
  getBroadcastDefaultMappingForRole,
  inferSalonTemplateSlots,
} from '@/components/salon/shared/salonTemplateAutoFill';
import {
  BroadcastPresetItem,
  getVerticalWhatsAppProfile,
} from '../chats/verticalWhatsAppPresets';
import { RoleGuard } from '../auth/RoleGuard';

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
  | 'pending_approval'
  | 'paused'
  | 'completed'
  | 'failed'
  | 'rejected'
  | 'cancelled'
  | 'draft';

type PipelineStatusFilter = 'all' | CampaignStatusNormalized;
type BroadcastChannelModeFilter = 'all' | 'whatsapp' | 'ai_voice_broadcast';
type BroadcastTemplateCategoryFilter = 'all' | 'UTILITY' | 'MARKETING' | 'AUTHENTICATION';
type BroadcastSortField =
  | 'createdAt'
  | 'name'
  | 'scheduledAt'
  | 'recipients'
  | 'estimatedCost'
  | 'status';

type AuditStatusFilter =
  | 'all'
  | 'sent'
  | 'delivered'
  | 'read'
  | 'failed'
  | 'pending'
  | 'cancelled';

type CampaignInspectorTab = 'overview' | 'recipients' | 'config';
type GroupsInspectorTab = 'groups' | 'view' | 'form';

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
  createdBy?: string;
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
  preset?: string;
  lastInteractionAfterDays?: number;
  channelLabel?: string;
  dynamicRules?: SmartSegmentRuleSet | {
    logic?: 'AND' | 'OR';
    match?: 'all' | 'any';
    conditions?: Array<{
      field: string;
      operator: string;
      value?: unknown;
    }>;
  };
}

interface CampaignDomainFilters {
  dentalTreatments?: string[];
  dentalRecallOverdueDays?: string;
  hasPendingBalance?: boolean;
  preset?: string;
  salonServices?: string[];
  membershipExpiring?: boolean;
  salonMembershipTier?: string;
  salonMinSpend?: string;
  salonMinVisits?: string;
  salonLastVisitDays?: string;
  propertyTags?: string[];
  budgetTier?: string;
}

function mergeSalonSegmentRules(
  baseSegment: SmartSegmentRuleSet,
  activeDomain: string,
  salonMembershipTier: string,
  salonMinSpend: string,
  salonMinVisits: string
): SmartSegmentRuleSet {
  if (activeDomain !== 'salon') {
    return baseSegment;
  }
  const extraConditions: SmartSegmentRuleSet['conditions'] = [];
  if (salonMembershipTier.trim()) {
    extraConditions.push({
      field: 'customFields.membershipTier',
      operator: 'equals',
      value: salonMembershipTier.trim(),
    });
  }
  const parsedMinSpend = Number(salonMinSpend);
  if (Number.isFinite(parsedMinSpend) && parsedMinSpend > 0) {
    extraConditions.push({
      field: 'customFields.totalSpent',
      operator: 'gt',
      value: String(Math.max(0, parsedMinSpend - 1)),
    });
  }
  const parsedMinVisits = Number(salonMinVisits);
  if (Number.isFinite(parsedMinVisits) && parsedMinVisits > 0) {
    extraConditions.push({
      field: 'customFields.totalVisits',
      operator: 'gt',
      value: String(Math.max(0, parsedMinVisits - 1)),
    });
  }
  if (extraConditions.length === 0) {
    return baseSegment;
  }
  const baseConditions = baseSegment.conditions || [];
  return {
    logic: 'AND',
    conditions: [...baseConditions, ...extraConditions],
  };
}

interface CampaignLiveStats {
  sentCount: number;
  failedCount: number;
  pendingCount: number;
}

interface CampaignAbTestConfig {
  enabled?: boolean;
  splitPercent?: number;
  variantBTemplateName?: string;
  variantBTemplateParams?: string[];
  metric?: 'read_rate' | 'reply_rate' | 'click_rate';
  winner?: 'A' | 'B' | null;
  stats?: {
    aSent?: number;
    bSent?: number;
    aReads?: number;
    bReads?: number;
    aReplies?: number;
    bReplies?: number;
  };
}

interface BroadcastCampaignItem {
  _id: string;
  name: string;
  description?: string;
  vertical?: string;
  templateName: string;
  templateLanguage?: string;
  templateCategory?: 'MARKETING' | 'UTILITY' | 'AUTHENTICATION' | string;
  templateParams?: string[];
  category?: string;
  mediaHeaderUrl?: string;
  channelMode?: 'whatsapp' | 'ai_voice_broadcast';
  voiceScript?: string;
  senderMode?: 'single_channel' | 'assigned_agent_channel' | 'contact_last_channel';
  channelPhoneNumberId?: string;
  csvVariableMap?: Record<string, string>;
  frequencyCapHours?: number;
  timezone?: string;
  abTest?: CampaignAbTestConfig;
  status: string;
  totalRecipients: number;
  queuedCount?: number;
  sentCount?: number;
  deliveredCount: number;
  readCount: number;
  repliedCount?: number;
  buttonClickCount?: number;
  failedCount?: number;
  optOutCount?: number;
  estimatedCost?: number;
  walletBalanceAtCreation?: number;
  failureReason?: string;
  tags?: string[];
  scheduledAt?: string;
  startedAt?: string;
  completedAt?: string;
  createdAt?: string;
  createdBy?: string;
  approvedBy?: string;
  approvedAt?: string;
  rejectedBy?: string;
  rejectedAt?: string;
  rejectedReason?: string;
  retargetFromCampaignId?: string;
  retargetSegment?: string;
  pacing?: {
    ratePerSecond?: number;
    quietHoursEnabled?: boolean;
  };
  domainContext?: {
    industry?: string;
    preset?: string;
    filters?: CampaignDomainFilters;
  };
  broadcastGroupId?: string;
  segmentFilters?: CampaignSegmentFilters;
  liveStats?: CampaignLiveStats;
}

interface CampaignAuditRecipient {
  phone?: string | null;
  status?: string | null;
  deliveryStatus?: string | null;
  deliveredAt?: string | null;
  readAt?: string | null;
  repliedAt?: string | null;
  clickedAt?: string | null;
  clickedButtonText?: string | null;
  wamid?: string | null;
  error?: string | null;
  timestamp?: string | null;
}

interface CampaignAuditResponse {
  campaignId: string;
  name: string;
  description?: string;
  vertical?: string;
  status: string;
  templateName?: string;
  templateLanguage?: string;
  templateCategory?: string;
  templateParams?: string[];
  mediaHeaderUrl?: string | null;
  channelMode?: 'whatsapp' | 'ai_voice_broadcast';
  voiceScript?: string | null;
  senderMode?: 'single_channel' | 'assigned_agent_channel' | 'contact_last_channel';
  channelPhoneNumberId?: string | null;
  scheduledAt?: string;
  startedAt?: string | null;
  completedAt?: string | null;
  createdAt?: string;
  timezone?: string;
  pacing?: {
    ratePerSecond?: number;
    quietHoursEnabled?: boolean;
  } | null;
  frequencyCapHours?: number | null;
  abTest?: CampaignAbTestConfig | null;
  totalRecipients: number;
  queuedCount?: number;
  sentCount?: number;
  deliveredCount: number;
  readCount: number;
  repliedCount?: number;
  buttonClickCount?: number;
  failedCount: number;
  optOutCount?: number;
  estimatedCost?: number;
  walletBalanceAtCreation?: number;
  broadcastGroupId?: string | null;
  segmentFilters?: CampaignSegmentFilters | null;
  domainContext?: {
    industry?: string;
    filters?: CampaignDomainFilters;
  } | null;
  retargetFromCampaignId?: string | null;
  retargetSegment?: string | null;
  createdBy?: string | null;
  approvedBy?: string | null;
  approvedAt?: string | null;
  rejectedBy?: string | null;
  rejectedAt?: string | null;
  rejectedReason?: string | null;
  failureReason?: string | null;
  recipients: CampaignAuditRecipient[];
}

interface CsvRecipient {
  phone: string;
  name?: string;
  extraFields?: Record<string, string>;
}

interface CsvParseSummary {
  recipients: CsvRecipient[];
  columns: string[];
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

const KPI_WIDGETS_STORAGE_KEY = 'tharo_broadcast_show_kpi_widgets_v2';
const KPI_WIDGETS_STORAGE_EVENT = 'tharo-broadcast-widgets-storage';
const BROADCAST_RAIL_STORAGE_KEY = 'tharo_broadcast_rail_open';
const AUDIT_PAGE_SIZE = 25;

const LEAD_STAGE_OPTIONS: Array<{ value: string; label: string }> = [
  { value: 'new_lead', label: 'New Lead' },
  { value: 'qualified', label: 'Qualified' },
  { value: 'consultation_booked', label: 'Consultation Booked' },
  { value: 'proposal_sent', label: 'Proposal Sent' },
  { value: 'won', label: 'Won / Converted' },
  { value: 'lost', label: 'Lost' },
];

const TIMEZONE_OPTIONS: Array<{ value: string; label: string }> = [
  { value: 'Asia/Kolkata', label: 'Asia/Kolkata (IST, UTC+5:30)' },
  { value: 'Asia/Dubai', label: 'Asia/Dubai (GST, UTC+4:00)' },
  { value: 'Asia/Singapore', label: 'Asia/Singapore (SGT, UTC+8:00)' },
  { value: 'Europe/London', label: 'Europe/London (GMT/BST)' },
  { value: 'America/New_York', label: 'America/New_York (ET)' },
  { value: 'America/Los_Angeles', label: 'America/Los_Angeles (PT)' },
  { value: 'Australia/Sydney', label: 'Australia/Sydney (AEST)' },
  { value: 'UTC', label: 'UTC' },
];

const DEFAULT_PARAM_MAPPINGS: Record<number, ParamMapping> = {
  1: { source: 'name', customValue: '', fallback: 'Valued Client' },
  2: { source: 'date', customValue: '', fallback: 'Tomorrow at 11:30 AM' },
  3: { source: 'doctor', customValue: '', fallback: 'Our Specialist Team' },
  4: { source: 'treatment', customValue: '', fallback: 'Scheduled Service' },
};

const INPUT_CLASS =
  'w-full h-9 px-3 text-xs rounded-xl bg-white/82 focus:bg-white dark:bg-white/[0.06] dark:focus:bg-white/[0.1] border border-slate-200/85 dark:border-white/10 text-slate-900 dark:text-zinc-100 placeholder:text-slate-400 dark:placeholder:text-zinc-500 focus:outline-none focus:border-slate-400 dark:focus:border-white/25 transition';

const SELECT_CLASS =
  'w-full px-3 py-2 text-xs rounded-xl bg-white/82 focus:bg-white dark:bg-white/[0.06] dark:focus:bg-white/[0.1] border border-slate-200/85 dark:border-white/10 text-slate-900 dark:text-zinc-100 font-medium';

const PICKER_CLASS =
  'w-full h-9 px-3 text-xs rounded-xl bg-white/82 focus:bg-white dark:bg-white/[0.06] dark:focus:bg-white/[0.1] border border-slate-200/85 dark:border-white/10 text-slate-900 dark:text-zinc-100 font-medium';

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
  { label: string; badgeClass: string }
> = {
  pending_approval: {
    label: 'Pending Approval',
    badgeClass: `${SALON_STATUS_BADGE_BASE} ${SALON_BENTO_STATUS_SURFACES.pastelYellow}`,
  },
  completed: {
    label: 'Completed',
    badgeClass: `${SALON_STATUS_BADGE_BASE} ${SALON_BENTO_STATUS_SURFACES.sage}`,
  },
  running: {
    label: 'Running',
    badgeClass: `${SALON_STATUS_BADGE_BASE} ${SALON_BENTO_STATUS_SURFACES.cerulean}`,
  },
  scheduled: {
    label: 'Scheduled',
    badgeClass: `${SALON_STATUS_BADGE_BASE} ${SALON_BENTO_STATUS_SURFACES.lavender}`,
  },
  paused: {
    label: 'Paused',
    badgeClass: `${SALON_STATUS_BADGE_BASE} ${SALON_BENTO_STATUS_SURFACES.obsidian}`,
  },
  failed: {
    label: 'Failed',
    badgeClass: `${SALON_STATUS_BADGE_BASE} ${SALON_BENTO_STATUS_SURFACES.cancelled}`,
  },
  rejected: {
    label: 'Rejected',
    badgeClass: `${SALON_STATUS_BADGE_BASE} ${SALON_BENTO_STATUS_SURFACES.cancelled}`,
  },
  cancelled: {
    label: 'Cancelled',
    badgeClass: `${SALON_STATUS_BADGE_BASE} ${SALON_BENTO_STATUS_SURFACES.cancelled}`,
  },
  draft: {
    label: 'Draft',
    badgeClass: `${SALON_STATUS_BADGE_BASE} ${SALON_BENTO_STATUS_SURFACES.slate}`,
  },
};

function formatAuditStatusMeta(rawStatus?: string | null): { label: string; badgeClass: string } {
  const s = String(rawStatus || 'pending').trim().toLowerCase();
  if (s === 'read') {
    return {
      label: 'Read',
      badgeClass: `${SALON_STATUS_BADGE_BASE} ${SALON_BENTO_STATUS_SURFACES.cerulean}`,
    };
  }
  if (s === 'delivered') {
    return {
      label: 'Delivered',
      badgeClass: `${SALON_STATUS_BADGE_BASE} ${SALON_BENTO_STATUS_SURFACES.sage}`,
    };
  }
  if (s === 'sent') {
    return {
      label: 'Sent',
      badgeClass: `${SALON_STATUS_BADGE_BASE} ${SALON_BENTO_STATUS_SURFACES.teal}`,
    };
  }
  if (s === 'failed') {
    return {
      label: 'Failed',
      badgeClass: `${SALON_STATUS_BADGE_BASE} ${SALON_BENTO_STATUS_SURFACES.cancelled}`,
    };
  }
  if (s === 'cancelled') {
    return {
      label: 'Cancelled',
      badgeClass: `${SALON_STATUS_BADGE_BASE} ${SALON_BENTO_STATUS_SURFACES.slate}`,
    };
  }
  if (s === 'pending' || s === 'queued' || s === 'processing') {
    return {
      label: s === 'queued' ? 'Queued' : s === 'processing' ? 'Processing' : 'Pending',
      badgeClass: `${SALON_STATUS_BADGE_BASE} ${SALON_BENTO_STATUS_SURFACES.pastelYellow}`,
    };
  }
  const title = s ? `${s.charAt(0).toUpperCase()}${s.slice(1)}` : 'Pending';
  return {
    label: title,
    badgeClass: `${SALON_STATUS_BADGE_BASE} ${SALON_BENTO_STATUS_SURFACES.slate}`,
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

function getTimeZoneOffsetMs(timeZone: string, utcDate: Date): number {
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone,
      hour12: false,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    }).formatToParts(utcDate);
    const lookup: Record<string, number> = {};
    for (const p of parts) {
      if (p.type !== 'literal') lookup[p.type] = Number(p.value);
    }
    const hour = lookup.hour === 24 ? 0 : lookup.hour;
    const asUtc = Date.UTC(
      lookup.year,
      (lookup.month || 1) - 1,
      lookup.day || 1,
      hour || 0,
      lookup.minute || 0,
      lookup.second || 0
    );
    return asUtc - Math.floor(utcDate.getTime() / 1000) * 1000;
  } catch {
    return -utcDate.getTimezoneOffset() * 60 * 1000;
  }
}

function zonedWallClockToUtcDate(dateIso: string, timeHm: string, timeZone: string): Date {
  const [y, m, d] = dateIso.split('-').map((n) => Number(n));
  const [hh, mm] = timeHm.split(':').map((n) => Number(n));
  if (!y || !m || !d || Number.isNaN(hh) || Number.isNaN(mm)) {
    return new Date(`${dateIso}T${timeHm}:00`);
  }
  const targetUtcGuess = Date.UTC(y, m - 1, d, hh, mm, 0);
  const firstOffset = getTimeZoneOffsetMs(timeZone, new Date(targetUtcGuess));
  const firstPass = new Date(targetUtcGuess - firstOffset);
  const secondOffset = getTimeZoneOffsetMs(timeZone, firstPass);
  return new Date(targetUtcGuess - secondOffset);
}

function utcDateToZonedDateAndTime(rawIso: string, timeZone: string): { date: string; time: string } {
  const parsed = new Date(rawIso);
  if (Number.isNaN(parsed.getTime())) {
    return getDefaultScheduleSlot();
  }
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone,
      hour12: false,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    }).formatToParts(parsed);
    const lookup: Record<string, string> = {};
    for (const p of parts) {
      if (p.type !== 'literal') lookup[p.type] = p.value;
    }
    const hh = lookup.hour === '24' ? '00' : (lookup.hour || '09').padStart(2, '0');
    const mm = (lookup.minute || '00').padStart(2, '0');
    return {
      date: `${lookup.year}-${lookup.month}-${lookup.day}`,
      time: `${hh}:${mm}`,
    };
  } catch {
    return {
      date: `${parsed.getFullYear()}-${String(parsed.getMonth() + 1).padStart(2, '0')}-${String(
        parsed.getDate()
      ).padStart(2, '0')}`,
      time: `${String(parsed.getHours()).padStart(2, '0')}:${String(parsed.getMinutes()).padStart(
        2,
        '0'
      )}`,
    };
  }
}

function getTodayIsoInTimeZone(timeZone: string): string {
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(new Date());
    const lookup: Record<string, string> = {};
    for (const p of parts) {
      if (p.type !== 'literal') lookup[p.type] = p.value;
    }
    if (lookup.year && lookup.month && lookup.day) {
      return `${lookup.year}-${lookup.month}-${lookup.day}`;
    }
  } catch {
    // Fallback to browser local date
  }
  return getLocalTodayIso();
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
    return { recipients: [], columns: [], totalDataRows: 0, invalidCount: 0, duplicateCount: 0 };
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
  const headers = looksLikeHeader
    ? firstRow.map((h) => h.trim())
    : firstRow.map((_, idx) => `Column ${idx + 1}`);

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

  const seen = new Map<string, { name?: string; extraFields: Record<string, string> }>();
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
    const rowExtras: Record<string, string> = {};
    for (let col = 0; col < r.length; col++) {
      const headerName = (headers[col] || `Column ${col + 1}`).trim();
      const cellVal = (r[col] || '').trim();
      if (headerName && cellVal) {
        rowExtras[headerName] = cellVal;
      }
    }

    const existing = seen.get(normPhone);
    if (existing) {
      duplicateCount += 1;
      if (!existing.name && rawName) {
        existing.name = rawName;
      }
      for (const [k, v] of Object.entries(rowExtras)) {
        if (!existing.extraFields[k] && v) {
          existing.extraFields[k] = v;
        }
      }
    } else {
      seen.set(normPhone, {
        ...(rawName ? { name: rawName } : {}),
        extraFields: rowExtras,
      });
    }
  }

  const recipients: CsvRecipient[] = Array.from(seen.entries()).map(([phone, data]) => ({
    phone,
    ...(data.name ? { name: data.name } : {}),
    ...(Object.keys(data.extraFields).length > 0 ? { extraFields: data.extraFields } : {}),
  }));

  const columns = headers.filter((h, idx) => Boolean(h) && idx !== phoneIdx);

  return {
    recipients,
    columns: columns.length > 0 ? columns : headers.filter(Boolean),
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
  const { activeVertical, branches, currentBranch } = useBranch();
  const activeDomain = activeVertical || tenant?.vertical || 'salon';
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
  const [pipelineLayoutMode, setPipelineLayoutMode] = useState<SalonViewMode>('table');
  const [campaigns, setCampaigns] = useState<BroadcastCampaignItem[]>([]);
  const [templates, setTemplates] = useState<MetaTemplate[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [activeTabFilter, setActiveTabFilter] = useState<PipelineStatusFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const [dateFilter, setDateFilter] = useState<SalonDateFilterState>(() =>
    createDefaultSalonDateFilterState()
  );
  const [channelModeFilter, setChannelModeFilter] =
    useState<BroadcastChannelModeFilter>('all');
  const [categoryFilter, setCategoryFilter] =
    useState<BroadcastTemplateCategoryFilter>('all');
  const [sortState, setSortState] = useState<SalonSortState<BroadcastSortField>>({
    field: 'createdAt',
    direction: 'desc',
  });
  const [openFilterSections, setOpenFilterSections] = useState({
    status: true,
    dateRange: false,
    channelMode: false,
    category: false,
    sort: true,
  });

  // Inspector & delivery audit state
  const [selectedCampaignForAnalytics, setSelectedCampaignForAnalytics] =
    useState<BroadcastCampaignItem | null>(null);
  const [inspectorTab, setInspectorTab] = useState<CampaignInspectorTab>('overview');
  const [isEditingCampaign, setIsEditingCampaign] = useState(false);
  const [isSavingCampaignEdit, setIsSavingCampaignEdit] = useState(false);
  const [editCampaignName, setEditCampaignName] = useState('');
  const [editCampaignDescription, setEditCampaignDescription] = useState('');
  const [editCampaignCategory, setEditCampaignCategory] = useState<
    'MARKETING' | 'UTILITY' | 'AUTHENTICATION'
  >('MARKETING');
  const [editScheduledDate, setEditScheduledDate] = useState('');
  const [editScheduledTime, setEditScheduledTime] = useState('');
  const [editTimezone, setEditTimezone] = useState('Asia/Kolkata');
  const [editPacingRate, setEditPacingRate] = useState<number>(80);
  const [editQuietHoursEnabled, setEditQuietHoursEnabled] = useState<boolean>(true);
  const [editFrequencyCapHours, setEditFrequencyCapHours] = useState<number>(0);
  const [editVoiceScript, setEditVoiceScript] = useState('');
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
  const [groupsInspectorTab, setGroupsInspectorTab] = useState<GroupsInspectorTab>('groups');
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
  const [isDeletingGroup, setIsDeletingGroup] = useState(false);
  const [deleteGroupConfirm, setDeleteGroupConfirm] = useState<{
    group: BroadcastGroupItem;
    anchorEl: HTMLElement | null;
  } | null>(null);
  const [teamMembers, setTeamMembers] = useState<TeamMemberOption[]>([]);
  const [groupContacts, setGroupContacts] = useState<GroupContactOption[]>([]);
  const [groupContactsById, setGroupContactsById] = useState<Record<string, GroupContactOption>>({});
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
  const [campaignDescription, setCampaignDescription] = useState('');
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
  const [activeSalonPreset, setActiveSalonPreset] = useState<string | null>(null);

  // Salon-specific filter extensions
  const [salonServices, setSalonServices] = useState<string[]>([]);
  const [membershipExpiring, setMembershipExpiring] = useState<boolean>(false);
  const [salonMembershipTier, setSalonMembershipTier] = useState<string>('');
  const [salonMinSpend, setSalonMinSpend] = useState<string>('');
  const [salonMinVisits, setSalonMinVisits] = useState<string>('');
  const [salonLastVisitDays, setSalonLastVisitDays] = useState<string>('');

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

  const pipelineCanvasRef = useRef<HTMLDivElement>(null);
  const isCampaignInspectorOpen = Boolean(selectedCampaignForAnalytics);
  const isAnyPanelOpen =
    (viewMode === 'pipeline' && isCampaignInspectorOpen) || isGroupsModalOpen;

  const filterController = useSalonFilterController(
    BROADCAST_RAIL_STORAGE_KEY,
    false,
    isAnyPanelOpen,
    'broadcast-workspace'
  );
  const [atlasGroupBy] = useSalonAtlasGroupBy('broadcast-atlas', 'domain');
  const [highlightedCampaignId, triggerCampaignPulse] = useSalonAtlasReturnPulse();

  useSalonGridZoomGesture({
    containerRef: pipelineCanvasRef,
    isGrid: viewMode === 'pipeline' && pipelineLayoutMode === 'grid',
    isAtlas: viewMode === 'pipeline' && pipelineLayoutMode === 'atlas',
    onZoomOut: () => setPipelineLayoutMode('atlas'),
    onZoomIn: () => setPipelineLayoutMode('grid'),
  });

  const handleCloseFilterDrawer = useCallback(() => {
    if (filterController.mode === 'docked') {
      filterController.toggleFilters();
    } else {
      filterController.closeOverlay();
    }
  }, [filterController]);

  // Dynamic page size matching Salon OS standards
  const dynamicPageSize = useSalonDynamicPageSize({
    workspaceId: 'broadcast-workspace',
    layoutKey: `broadcast-${pipelineLayoutMode}`,
    containerRef: pipelineCanvasRef,
    viewMode: pipelineLayoutMode,
    isFilterRailDocked: filterController.isInlineDocked,
    isRightInspectorOpen: filterController.isRightDocked,
    rightInspectorSize: 'wide',
    hasKpiRow: showKpiWidgets,
    tableRowHeight: 72,
    gridCardHeight: 210,
    maxGridCols: 4,
    rowFillTolerance: 0.75,
    tableFillTolerance: 0.85,
    gridBreakpoints: SALON_STANDARD_GRID_BREAKPOINTS,
    deterministicTransition: true,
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
              limit: searchText.trim() ? 60 : 200,
            }),
          }
        );
        const list = Array.isArray(res?.customers) ? res.customers : [];
        setGroupContacts(list);
        if (list.length > 0) {
          setGroupContactsById((prev) => {
            const next = { ...prev };
            for (const c of list) {
              next[String(c._id)] = c;
            }
            return next;
          });
        }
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

  // Debounced contact search inside Broadcast Groups inspector
  useEffect(() => {
    if (!isGroupsModalOpen || !tenant) return;
    const timer = window.setTimeout(() => {
      void fetchGroupContacts(groupContactSearch);
    }, 220);
    return () => window.clearTimeout(timer);
  }, [isGroupsModalOpen, tenant, groupContactSearch, fetchGroupContacts]);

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
      setActiveSalonPreset(null);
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

  const salonBroadcastSlotsMap = useMemo(() => {
    if (activeVertical !== 'salon' || !currentTemplate) {
      return new Map<number, ReturnType<typeof inferSalonTemplateSlots>[number]>();
    }
    return new Map(inferSalonTemplateSlots(currentTemplate).map((slot) => [slot.index, slot]));
  }, [activeVertical, currentTemplate]);

  // Auto-map Salon Broadcast template variables using embedded variableSlots / smart role detection
  const lastAutoMappedBroadcastTplRef = useRef<string>('');
  useEffect(() => {
    if (activeVertical !== 'salon' || !currentTemplate || detectedVariableIndices.length === 0) return;
    const tplKey = `${currentTemplate._id || currentTemplate.name}:${currentBranch?.id || 'main'}`;
    if (lastAutoMappedBroadcastTplRef.current === tplKey) return;
    lastAutoMappedBroadcastTplRef.current = tplKey;

    const salonLocation = formatSalonLocationLabel(
      tenant?.name,
      currentBranch?.name,
      Math.max(1, branches.length)
    );
    const nextMappings: Record<number, ParamMapping> = {};
    detectedVariableIndices.forEach((varNum) => {
      const slot = salonBroadcastSlotsMap.get(varNum);
      if (slot) {
        nextMappings[varNum] = getBroadcastDefaultMappingForRole(slot.role, salonLocation);
      } else {
        nextMappings[varNum] =
          varNum === 1
            ? { source: 'name', customValue: '', fallback: 'Valued Client' }
            : { source: 'custom', customValue: salonLocation, fallback: salonLocation };
      }
    });
    const timer = window.setTimeout(() => {
      setParamMappings(nextMappings);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [
    activeVertical,
    currentTemplate,
    detectedVariableIndices,
    salonBroadcastSlotsMap,
    tenant?.name,
    currentBranch?.id,
    currentBranch?.name,
    branches.length,
  ]);

  // Real database audience calculation (forwards csvRecipients, dynamicRules, domainContext & segmentFilters)
  useEffect(() => {
    if (viewMode !== 'composer' || !tenant) return;

    let cancelled = false;
    const timer = window.setTimeout(async () => {
      if (cancelled) return;
      setIsCalculatingAudience(true);
      try {
        const parsedInactiveDays = targetInactiveDays ? parseInt(targetInactiveDays, 10) : NaN;
        const parsedSalonLastVisit =
          activeDomain === 'salon' && salonLastVisitDays ? parseInt(salonLastVisitDays, 10) : NaN;
        const resolvedInactiveDays =
          Number.isFinite(parsedSalonLastVisit) && parsedSalonLastVisit > 0
            ? parsedSalonLastVisit
            : Number.isFinite(parsedInactiveDays) && parsedInactiveDays > 0
              ? parsedInactiveDays
              : undefined;
        const effectiveDynamicRules = mergeSalonSegmentRules(
          dynamicSegment,
          activeDomain,
          salonMembershipTier,
          salonMinSpend,
          salonMinVisits
        );
        const hasDynamicRules = effectiveDynamicRules.conditions.length > 0;
        const payload: {
          tenantId: string;
          templateName?: string;
          templateLanguage?: string;
          templateCategory?: 'MARKETING' | 'UTILITY' | 'AUTHENTICATION';
          broadcastGroupId?: string;
          dynamicRules?: SmartSegmentRuleSet;
          domainContext?: BroadcastCampaignItem['domainContext'];
          segmentFilters: CampaignSegmentFilters;
          csvRecipients?: CsvRecipient[];
        } = {
          tenantId: tenant.id,
          ...(channelMode !== 'ai_voice_broadcast' && selectedTemplateName
            ? { templateName: selectedTemplateName }
            : {}),
          ...(currentTemplate?.language ? { templateLanguage: currentTemplate.language } : {}),
          templateCategory: currentTemplate?.category || 'MARKETING',
          ...(csvRecipients.length === 0 && selectedBroadcastGroupId
            ? { broadcastGroupId: selectedBroadcastGroupId }
            : {}),
          ...(csvRecipients.length === 0 && hasDynamicRules
            ? { dynamicRules: effectiveDynamicRules }
            : {}),
          domainContext: {
            industry: activeDomain,
            ...(activeSalonPreset ? { preset: activeSalonPreset } : {}),
            filters: {
              ...(activeSalonPreset ? { preset: activeSalonPreset } : {}),
              dentalTreatments,
              dentalRecallOverdueDays,
              hasPendingBalance,
              salonServices,
              membershipExpiring,
              salonMembershipTier,
              salonMinSpend,
              salonMinVisits,
              salonLastVisitDays,
              propertyTags,
              budgetTier,
            },
          },
          segmentFilters:
            csvRecipients.length > 0
              ? { excludeOptedOut: true }
              : {
                  ...(selectedBroadcastGroupId ? { broadcastGroupId: selectedBroadcastGroupId } : {}),
                  ...(activeSalonPreset ? { preset: activeSalonPreset } : {}),
                  customerIds: targetCustomerIds.length > 0 ? targetCustomerIds : undefined,
                  tags: targetTags.length > 0 ? targetTags : undefined,
                  leadStages: targetLeadStages.length > 0 ? targetLeadStages : undefined,
                  excludeOptedOut: true,
                  lastInteractionBeforeDays: resolvedInactiveDays,
                  ...(hasDynamicRules ? { dynamicRules: effectiveDynamicRules } : {}),
                },
          ...(csvRecipients.length > 0 ? { csvRecipients } : {}),
        };

        const res = await apiClient<{
          audienceSize?: number;
          matchingAudienceCount?: number;
          optOutExcluded?: number;
          optedOutCount?: number;
        }>('/api/campaigns/preview-audience', {
          method: 'POST',
          body: JSON.stringify(payload),
        });

        if (cancelled) return;
        const realCount = res.audienceSize ?? res.matchingAudienceCount ?? 0;
        setAudienceCount(realCount);
        setOptOutExcluded(Number(res.optedOutCount ?? res.optOutExcluded ?? 0));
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
    channelMode,
    selectedTemplateName,
    currentTemplate,
    selectedBroadcastGroupId,
    targetTags,
    targetLeadStages,
    targetInactiveDays,
    targetCustomerIds,
    csvRecipients,
    dynamicSegment,
    activeDomain,
    dentalTreatments,
    dentalRecallOverdueDays,
    hasPendingBalance,
    salonServices,
    membershipExpiring,
    salonMembershipTier,
    salonMinSpend,
    salonMinVisits,
    salonLastVisitDays,
    activeSalonPreset,
    propertyTags,
    budgetTier,
    pushNotice,
  ]);

  // ── Telemetry & Delivery Audit Fetch ──
  const loadCampaignAudit = useCallback(
    async (camp: BroadcastCampaignItem, silent = false) => {
      setSelectedCampaignForAnalytics(camp);
      if (!silent) {
        setIsGroupsModalOpen(false);
        setInspectorTab('overview');
        setIsEditingCampaign(false);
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

  const handleToggleInspectCampaign = useCallback(
    (camp: BroadcastCampaignItem) => {
      if (selectedCampaignForAnalytics?._id === camp._id && !isGroupsModalOpen) {
        setSelectedCampaignForAnalytics(null);
        setIsEditingCampaign(false);
        return;
      }
      void loadCampaignAudit(camp, false);
    },
    [selectedCampaignForAnalytics?._id, isGroupsModalOpen, loadCampaignAudit]
  );

  const handleStartEditCampaign = useCallback(() => {
    const active = selectedCampaignForAnalytics
      ? { ...selectedCampaignForAnalytics, ...(campaignAuditData || {}) }
      : null;
    if (!active) return;
    const tz = active.timezone || 'Asia/Kolkata';
    const slot = active.scheduledAt
      ? utcDateToZonedDateAndTime(active.scheduledAt, tz)
      : getDefaultScheduleSlot();
    setEditCampaignName(active.name || '');
    setEditCampaignDescription(active.description || '');
    const rawCat = String(active.templateCategory || active.category || 'MARKETING').toUpperCase();
    setEditCampaignCategory(
      rawCat === 'UTILITY' || rawCat === 'AUTHENTICATION' ? rawCat : 'MARKETING'
    );
    setEditTimezone(tz);
    setEditScheduledDate(slot.date);
    setEditScheduledTime(slot.time);
    setEditPacingRate(Number(active.pacing?.ratePerSecond || 80));
    setEditQuietHoursEnabled(active.pacing?.quietHoursEnabled ?? true);
    setEditFrequencyCapHours(Number(active.frequencyCapHours || 0));
    setEditVoiceScript(active.voiceScript || '');
    setIsEditingCampaign(true);
  }, [campaignAuditData, selectedCampaignForAnalytics]);

  const handleSaveCampaignEdit = async () => {
    const active = selectedCampaignForAnalytics
      ? { ...selectedCampaignForAnalytics, ...(campaignAuditData || {}) }
      : null;
    if (!active) return;
    const trimmedName = editCampaignName.trim();
    if (!trimmedName) {
      pushNotice('Campaign title is required', 'error');
      return;
    }

    let scheduledIso: string | undefined;
    if (editScheduledDate && editScheduledTime) {
      const converted = zonedWallClockToUtcDate(
        editScheduledDate,
        editScheduledTime,
        editTimezone || 'Asia/Kolkata'
      );
      if (Number.isNaN(converted.getTime())) {
        pushNotice('Enter a valid schedule date and time', 'error');
        return;
      }
      scheduledIso = converted.toISOString();
    }

    setIsSavingCampaignEdit(true);
    try {
      const res = await apiClient<{ campaign?: BroadcastCampaignItem }>(
        `/api/campaigns/${active._id}`,
        {
          method: 'PATCH',
          body: JSON.stringify({
            name: trimmedName,
            description: editCampaignDescription.trim(),
            templateCategory: editCampaignCategory,
            ...(scheduledIso ? { scheduledAt: scheduledIso } : {}),
            timezone: editTimezone || 'Asia/Kolkata',
            pacing: {
              ratePerSecond: editPacingRate,
              quietHoursEnabled: editQuietHoursEnabled,
            },
            frequencyCapHours: Math.max(0, editFrequencyCapHours),
            ...(active.channelMode === 'ai_voice_broadcast'
              ? { voiceScript: editVoiceScript.trim() }
              : {}),
          }),
        }
      );

      const updatedFields: Partial<BroadcastCampaignItem> = {
        ...(res?.campaign || {}),
        name: trimmedName,
        description: editCampaignDescription.trim(),
        templateCategory: editCampaignCategory,
        ...(scheduledIso ? { scheduledAt: scheduledIso } : {}),
        timezone: editTimezone || 'Asia/Kolkata',
        pacing: {
          ratePerSecond: editPacingRate,
          quietHoursEnabled: editQuietHoursEnabled,
        },
        frequencyCapHours: Math.max(0, editFrequencyCapHours),
        ...(active.channelMode === 'ai_voice_broadcast'
          ? { voiceScript: editVoiceScript.trim() }
          : {}),
      };

      setSelectedCampaignForAnalytics((prev) =>
        prev && prev._id === active._id ? { ...prev, ...updatedFields } : prev
      );
      setCampaigns((prev) =>
        prev.map((c) => (c._id === active._id ? { ...c, ...updatedFields } : c))
      );
      setIsEditingCampaign(false);
      if (selectedCampaignForAnalytics) {
        await loadCampaignAudit({ ...selectedCampaignForAnalytics, ...updatedFields }, true);
      }
      pushNotice(`Updated "${trimmedName}"`, 'success');
    } catch (err) {
      pushNotice(extractErrorMessage(err, 'Unable to save campaign edits'), 'error');
    } finally {
      setIsSavingCampaignEdit(false);
    }
  };

  const handleOpenRetargetComposer = (segment: { key: string; label: string; customerIds: string[] }) => {
    if (!selectedCampaignForAnalytics || segment.customerIds.length === 0) return;
    setCampaignTitle(`Retarget (${segment.label}): ${selectedCampaignForAnalytics.name}`);
    setCampaignDescription('');
    setSelectedBroadcastGroupId('');
    setTargetCustomerIds(segment.customerIds);
    setTargetTags([]);
    setTargetLeadStages([]);
    setTargetInactiveDays('');
    setDentalTreatments([]);
    setDentalRecallOverdueDays('');
    setHasPendingBalance(false);
    setActiveSalonPreset(null);
    setSalonServices([]);
    setMembershipExpiring(false);
    setPropertyTags([]);
    setBudgetTier('');
    setCsvRecipients([]);
    setCsvColumns([]);
    setCsvVariableMap({});
    setCsvFileName(null);
    setCsvParseMeta(null);
    if (csvInputRef.current) csvInputRef.current.value = '';
    setDynamicSegment({ logic: 'AND', conditions: [] });
    setChannelMode('whatsapp');
    setVoiceScript('');
    setRetargetMeta({
      campaignId: selectedCampaignForAnalytics._id,
      campaignName: selectedCampaignForAnalytics.name,
      segmentKey: segment.key,
      segmentLabel: segment.label,
    });
    setIsGroupsModalOpen(false);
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
      setSelectedCampaignForAnalytics(null);
      setIsEditingCampaign(false);
      setIsGroupsModalOpen(true);
      void fetchBroadcastGroups();
      void fetchTeamMembers();
      void fetchGroupContacts('');
      if (initialGroupId) {
        const found = broadcastGroups.find((g) => g._id === initialGroupId);
        if (found) {
          selectGroupForEdit(found);
          setGroupsInspectorTab('view');
          return;
        }
      }
      if (broadcastGroups.length > 0) {
        selectGroupForEdit(broadcastGroups[0]);
      } else {
        startNewGroupDraft();
      }
      setGroupsInspectorTab('groups');
    },
    [
      broadcastGroups,
      fetchBroadcastGroups,
      fetchTeamMembers,
      fetchGroupContacts,
      selectGroupForEdit,
      startNewGroupDraft,
    ]
  );

  const handleSaveBroadcastGroup = async (e?: React.FormEvent) => {
    e?.preventDefault();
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
        setGroupsInspectorTab('view');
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
        setGroupsInspectorTab('groups');
      }
      pushNotice(`Deleted "${target.name}"`, 'success');
    } catch (err) {
      pushNotice(extractErrorMessage(err, 'Unable to delete broadcast group'), 'error');
    } finally {
      setIsDeletingGroup(false);
    }
  };

  // Reset composer draft helper
  const resetComposerDraft = useCallback(() => {
    const slot = getDefaultScheduleSlot();
    setCampaignTitle(`Broadcast ${new Date().toLocaleDateString('en-IN')}`);
    setCampaignDescription('');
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
    setActiveSalonPreset(null);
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
    setCampaignTimezone('Asia/Kolkata');
    setSenderSelection('default');
    setAbTestEnabled(false);
    setAbSplitPercent(50);
    setAbVariantBTemplate('');
    setAbMetric('reply_rate');
    setRetargetMeta(null);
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
    setIsGroupsModalOpen(false);
    setViewMode('composer');
  }, [resetComposerDraft]);

  // Full Clone Campaign (fetches full config including segmentFilters, templateParams, pacing, media, A/B, voice & dynamic rules)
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
    setCampaignDescription(full.description || '');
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
    setDynamicSegment(
      seg?.dynamicRules && Array.isArray(seg.dynamicRules.conditions)
        ? {
            logic: seg.dynamicRules.logic === 'OR' ? 'OR' : 'AND',
            conditions: seg.dynamicRules.conditions.map((c) => ({
              field: c.field,
              operator: (c.operator || 'equals') as SmartSegmentRuleSet['conditions'][number]['operator'],
              value: c.value !== undefined && c.value !== null ? String(c.value) : '',
            })),
          }
        : { logic: 'AND', conditions: [] }
    );

    const domainFilters = full.domainContext?.filters;
    setDentalTreatments(domainFilters?.dentalTreatments || []);
    setDentalRecallOverdueDays(domainFilters?.dentalRecallOverdueDays || '');
    setHasPendingBalance(Boolean(domainFilters?.hasPendingBalance));
    setActiveSalonPreset(domainFilters?.preset || full.domainContext?.preset || seg?.preset || null);
    setSalonServices(domainFilters?.salonServices || []);
    setMembershipExpiring(Boolean(domainFilters?.membershipExpiring));
    setSalonMembershipTier(domainFilters?.salonMembershipTier || '');
    setSalonMinSpend(domainFilters?.salonMinSpend || '');
    setSalonMinVisits(domainFilters?.salonMinVisits || '');
    setSalonLastVisitDays(domainFilters?.salonLastVisitDays || '');
    setPropertyTags(domainFilters?.propertyTags || []);
    setBudgetTier(domainFilters?.budgetTier || '');

    setSenderSelection(
      full.senderMode === 'assigned_agent_channel'
        ? '__assigned_agent__'
        : full.senderMode === 'contact_last_channel'
          ? '__contact_last__'
          : full.channelPhoneNumberId || 'default'
    );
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
    setChannelMode(full.channelMode === 'ai_voice_broadcast' ? 'ai_voice_broadcast' : 'whatsapp');
    setVoiceScript(full.voiceScript || '');
    setFrequencyCapHours(Number(full.frequencyCapHours || 0));
    setCampaignTimezone(full.timezone || 'Asia/Kolkata');
    setAbTestEnabled(Boolean(full.abTest?.enabled));
    setAbSplitPercent(Number(full.abTest?.splitPercent || 50));
    setAbVariantBTemplate(full.abTest?.variantBTemplateName || '');
    setAbMetric(full.abTest?.metric || 'reply_rate');
    setRetargetMeta(null);
    if (csvInputRef.current) csvInputRef.current.value = '';
    setAudienceCount(null);
    setOptOutExcluded(0);
    setComposerError(null);
    setIsGroupsModalOpen(false);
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
        setCsvColumns([]);
        setCsvVariableMap({});
        setCsvParseMeta({ totalDataRows: 0, invalidCount: 0, duplicateCount: 0 });
        pushNotice('Uploaded CSV file is empty', 'error');
        return;
      }

      const parsed = parseBroadcastCsv(text);
      setCsvColumns(parsed.columns);
      setCsvVariableMap({});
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
    setCsvColumns([]);
    setCsvVariableMap({});
    setCsvFileName(null);
    setCsvParseMeta(null);
    if (csvInputRef.current) {
      csvInputRef.current.value = '';
    }
  };

  // ── Launch Broadcast Submission ──
  const handleLaunchBroadcast = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tenant) return;

    setComposerError(null);

    if (channelMode === 'ai_voice_broadcast') {
      if (!voiceScript.trim()) {
        setComposerError('Enter the AI voice broadcast script before launching');
        return;
      }
    } else if (!selectedTemplateName) {
      setComposerError('Select an approved Meta WhatsApp template');
      return;
    }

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
      scheduledDateObj = zonedWallClockToUtcDate(
        scheduledDate,
        scheduledTime,
        campaignTimezone || 'Asia/Kolkata'
      );
      if (Number.isNaN(scheduledDateObj.getTime()) || scheduledDateObj.getTime() <= Date.now()) {
        setComposerError('Scheduled date and time must be in the future');
        return;
      }
    }

    setIsSubmitting(true);
    try {
      const paramsArray: string[] = [];
      if (channelMode !== 'ai_voice_broadcast' && detectedVariableIndices.length > 0) {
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
          else if (mapping.source === 'doctor')
            paramsArray.push(mapping.fallback || verticalProfile.sampleStaffName || 'Our Specialist Team');
          else if (mapping.source === 'date')
            paramsArray.push(mapping.fallback || 'Tomorrow at 11:30 AM');
          else if (mapping.source === 'treatment')
            paramsArray.push(mapping.fallback || 'Scheduled Service');
          else if (mapping.source === 'custom') paramsArray.push(mapping.customValue || mapping.fallback || '');
          else paramsArray.push(mapping.fallback || mapping.customValue || '');
        }
      }

      const parsedInactiveDays = targetInactiveDays ? parseInt(targetInactiveDays, 10) : NaN;
      const parsedSalonLastVisit =
        activeDomain === 'salon' && salonLastVisitDays ? parseInt(salonLastVisitDays, 10) : NaN;
      const resolvedInactiveDays =
        Number.isFinite(parsedSalonLastVisit) && parsedSalonLastVisit > 0
          ? parsedSalonLastVisit
          : Number.isFinite(parsedInactiveDays) && parsedInactiveDays > 0
            ? parsedInactiveDays
            : undefined;
      const effectiveDynamicRules = mergeSalonSegmentRules(
        dynamicSegment,
        activeDomain,
        salonMembershipTier,
        salonMinSpend,
        salonMinVisits
      );
      const finalName =
        campaignTitle.trim() ||
        (channelMode === 'ai_voice_broadcast'
          ? `Voice Broadcast ${new Date().toLocaleDateString('en-IN')}`
          : `Broadcast ${selectedTemplateName}`);
      const isAdvisorMatched = senderSelection === '__assigned_agent__';
      const isContactLastLine = senderSelection === '__contact_last__';
      const resolvedSenderMode = isAdvisorMatched
        ? 'assigned_agent_channel'
        : isContactLastLine
          ? 'contact_last_channel'
          : 'single_channel';
      const primaryChannel =
        tenant?.channels?.find((ch) => ch.isDefault) || tenant?.channels?.[0] || null;
      const resolvedChannelPhoneId =
        senderSelection !== 'default' && !isAdvisorMatched && !isContactLastLine
          ? senderSelection
          : !isAdvisorMatched && !isContactLastLine
            ? primaryChannel?.phoneNumberId || primaryChannel?.channelId || undefined
            : undefined;

      const res = await apiClient<{
        message?: string;
        campaign?: { status?: string };
      }>('/api/campaigns', {
        method: 'POST',
        body: JSON.stringify({
          tenantId: tenant.id,
          name: finalName,
          ...(campaignDescription.trim() ? { description: campaignDescription.trim() } : {}),
          ...(channelMode !== 'ai_voice_broadcast' && selectedTemplateName
            ? {
                templateName: selectedTemplateName,
                templateLanguage: currentTemplate?.language || 'en',
                templateCategory: currentTemplate?.category || 'MARKETING',
              }
            : {
                templateLanguage: currentTemplate?.language || 'en',
                templateCategory: 'UTILITY',
              }),
          templateParams: paramsArray,
          senderMode: resolvedSenderMode,
          ...(resolvedChannelPhoneId ? { channelPhoneNumberId: resolvedChannelPhoneId } : {}),
          mediaHeaderUrl: mediaHeaderUrl.trim() || undefined,
          domainContext: {
            industry: activeDomain,
            ...(activeSalonPreset ? { preset: activeSalonPreset } : {}),
            filters: {
              ...(activeSalonPreset ? { preset: activeSalonPreset } : {}),
              dentalTreatments,
              dentalRecallOverdueDays,
              hasPendingBalance,
              salonServices,
              membershipExpiring,
              salonMembershipTier,
              salonMinSpend,
              salonMinVisits,
              salonLastVisitDays,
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
                  ...(activeSalonPreset ? { preset: activeSalonPreset } : {}),
                  customerIds: targetCustomerIds.length > 0 ? targetCustomerIds : undefined,
                  tags: targetTags.length > 0 ? targetTags : undefined,
                  leadStages: targetLeadStages.length > 0 ? targetLeadStages : undefined,
                  excludeOptedOut: true,
                  lastInteractionBeforeDays: resolvedInactiveDays,
                  ...(effectiveDynamicRules.conditions.length > 0
                    ? { dynamicRules: effectiveDynamicRules }
                    : {}),
                },
          csvRecipients: csvRecipients.length > 0 ? csvRecipients : undefined,
          ...(Object.keys(csvVariableMap).length > 0 ? { csvVariableMap } : {}),
          channelMode,
          ...(channelMode === 'ai_voice_broadcast' && voiceScript.trim()
            ? { voiceScript: voiceScript.trim() }
            : {}),
          ...(frequencyCapHours > 0 ? { frequencyCapHours } : {}),
          ...(channelMode !== 'ai_voice_broadcast' && abTestEnabled && abVariantBTemplate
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
    setSelectedBroadcastGroupId('');
    setTargetTags(preset.tags);
    setTargetCustomerIds([]);
    setActiveSalonPreset(preset.id);
    setHasPendingBalance(false);
    setSalonLastVisitDays('');
    handleClearCsv();
    if (preset.inactiveDays) {
      setTargetInactiveDays(preset.inactiveDays);
    } else {
      setTargetInactiveDays('');
    }
    if (preset.id === 'hygiene_recall') {
      setDentalTreatments(['Hygiene & Scaling']);
      setDentalRecallOverdueDays('180');
    } else if (preset.id === 'pending_ledger' || preset.id === 'pending_payment_t4h') {
      setHasPendingBalance(true);
    } else if (preset.id === 'post_visit_review_t2h') {
      setSalonLastVisitDays('1');
    } else if (preset.id === 'unbilled_pos_recovery') {
      setHasPendingBalance(false);
    }
    const matchedTpl = templates.find(
      (tpl) =>
        tpl.category === preset.category ||
        tpl.name.includes('recall') ||
        (preset.id === 'pending_payment_t4h' && tpl.name.includes('payment')) ||
        (preset.id === 'post_visit_review_t2h' && (tpl.name.includes('rebooking') || tpl.name.includes('review'))) ||
        (preset.id === 'unbilled_pos_recovery' && tpl.name.includes('receipt'))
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
    let cancelledCount = 0;
    let draftCount = 0;
    let totalRecipients = 0;
    let totalDispatchedOrCompletedRecipients = 0;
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
      else if (st === 'cancelled') cancelledCount += 1;
      else if (st === 'draft') draftCount += 1;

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
      if (
        st !== 'scheduled' &&
        st !== 'pending_approval' &&
        st !== 'cancelled' &&
        st !== 'rejected' &&
        st !== 'draft'
      ) {
        totalDispatchedOrCompletedRecipients += recipients;
      }
      totalSent += sent;
      totalDelivered += delivered;
      totalRead += read;
      totalFailedMessages += failed;
      totalEstimatedSpend += cost;
    }

    const deliveryRatePct =
      totalDispatchedOrCompletedRecipients > 0
        ? Math.min(100, Math.round((totalDelivered / totalDispatchedOrCompletedRecipients) * 100))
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
      cancelledCount,
      draftCount,
      totalRecipients,
      totalDispatchedOrCompletedRecipients,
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

  const activeDateWindow = useMemo(
    () => resolveActiveSalonDateWindow(dateFilter),
    [dateFilter]
  );

  // Live facet counts across all campaigns
  const campaignFacetCounts = useMemo(() => {
    const statuses: Record<PipelineStatusFilter, number> = {
      all: campaigns.length,
      running: 0,
      scheduled: 0,
      pending_approval: 0,
      paused: 0,
      completed: 0,
      failed: 0,
      rejected: 0,
      cancelled: 0,
      draft: 0,
    };
    const channels: Record<BroadcastChannelModeFilter, number> = {
      all: campaigns.length,
      whatsapp: 0,
      ai_voice_broadcast: 0,
    };
    const categories: Record<BroadcastTemplateCategoryFilter, number> = {
      all: campaigns.length,
      UTILITY: 0,
      MARKETING: 0,
      AUTHENTICATION: 0,
    };

    for (const c of campaigns) {
      const st = normalizeCampaignStatus(c.status);
      statuses[st] += 1;
      const ch = c.channelMode === 'ai_voice_broadcast' ? 'ai_voice_broadcast' : 'whatsapp';
      channels[ch] += 1;
      const cat = String(c.templateCategory || c.category || 'MARKETING').toUpperCase();
      if (cat === 'UTILITY' || cat === 'MARKETING' || cat === 'AUTHENTICATION') {
        categories[cat] += 1;
      }
    }

    return { statuses, channels, categories };
  }, [campaigns]);

  // Filtered campaigns (strictly case-normalized status + date + channel + category + search)
  const filteredCampaigns = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return campaigns.filter((c) => {
      const normalized = normalizeCampaignStatus(c.status);
      if (activeTabFilter !== 'all' && normalized !== activeTabFilter) {
        return false;
      }
      if (activeDateWindow) {
        const refDate = c.scheduledAt || c.startedAt || c.createdAt;
        if (!matchesSalonDateWindow(refDate, activeDateWindow)) {
          return false;
        }
      }
      if (channelModeFilter !== 'all') {
        const ch = c.channelMode === 'ai_voice_broadcast' ? 'ai_voice_broadcast' : 'whatsapp';
        if (ch !== channelModeFilter) return false;
      }
      if (categoryFilter !== 'all') {
        const cat = String(c.templateCategory || c.category || 'MARKETING').toUpperCase();
        if (cat !== categoryFilter) return false;
      }
      if (q) {
        const tagList = c.tags || c.segmentFilters?.tags || [];
        const matchName = (c.name || '').toLowerCase().includes(q);
        const matchDesc = (c.description || '').toLowerCase().includes(q);
        const matchTemplate = (c.templateName || '').toLowerCase().includes(q);
        const matchStatus = normalized.includes(q);
        const matchTag = tagList.some((t) => t.toLowerCase().includes(q));
        const matchChannel = (c.channelMode || 'whatsapp').toLowerCase().includes(q);
        if (!matchName && !matchDesc && !matchTemplate && !matchStatus && !matchTag && !matchChannel) {
          return false;
        }
      }
      return true;
    });
  }, [
    campaigns,
    activeTabFilter,
    activeDateWindow,
    channelModeFilter,
    categoryFilter,
    searchQuery,
  ]);

  // Bidirectionally synced sort (Drawer Sort <-> Table Column Headers)
  const sortedCampaigns = useMemo(() => {
    const dir = sortState.direction === 'asc' ? 1 : -1;
    return [...filteredCampaigns].sort((a, b) => {
      switch (sortState.field) {
        case 'name':
          return dir * (a.name || '').localeCompare(b.name || '', 'en-IN', { sensitivity: 'base' });
        case 'scheduledAt': {
          const ta = new Date(a.scheduledAt || a.startedAt || a.createdAt || 0).getTime();
          const tb = new Date(b.scheduledAt || b.startedAt || b.createdAt || 0).getTime();
          return dir * (ta - tb);
        }
        case 'recipients':
          return dir * (Number(a.totalRecipients || 0) - Number(b.totalRecipients || 0));
        case 'estimatedCost':
          return dir * (Number(a.estimatedCost || 0) - Number(b.estimatedCost || 0));
        case 'status': {
          const la = CAMPAIGN_STATUS_META[normalizeCampaignStatus(a.status)].label;
          const lb = CAMPAIGN_STATUS_META[normalizeCampaignStatus(b.status)].label;
          return dir * la.localeCompare(lb, 'en-IN', { sensitivity: 'base' });
        }
        case 'createdAt':
        default: {
          const ta = new Date(a.createdAt || a.scheduledAt || 0).getTime();
          const tb = new Date(b.createdAt || b.scheduledAt || 0).getTime();
          return dir * (ta - tb);
        }
      }
    });
  }, [filteredCampaigns, sortState]);

  const activeFilterCount =
    (activeTabFilter !== 'all' ? 1 : 0) +
    (dateFilter.mode !== 'all' ? 1 : 0) +
    (channelModeFilter !== 'all' ? 1 : 0) +
    (categoryFilter !== 'all' ? 1 : 0) +
    (sortState.field !== 'createdAt' || sortState.direction !== 'desc' ? 1 : 0);

  const handleResetPipelineFilters = useCallback(() => {
    setSearchQuery('');
    setActiveTabFilter('all');
    setDateFilter(createDefaultSalonDateFilterState());
    setChannelModeFilter('all');
    setCategoryFilter('all');
    setSortState({ field: 'createdAt', direction: 'desc' });
    setCurrentPage(1);
  }, []);

  const pipelineFilterKey = `${searchQuery}|${activeTabFilter}|${dateFilter.mode}|${activeDateWindow?.startIso || ''}|${activeDateWindow?.endIso || ''}|${channelModeFilter}|${categoryFilter}|${sortState.field}:${sortState.direction}`;
  const [prevPipelineFilterKey, setPrevPipelineFilterKey] = useState(pipelineFilterKey);
  if (prevPipelineFilterKey !== pipelineFilterKey) {
    setPrevPipelineFilterKey(pipelineFilterKey);
    setCurrentPage(1);
  }

  const handleToggleSortField = useCallback((field: BroadcastSortField) => {
    const initialDir: SalonSortDirection = field === 'name' || field === 'status' ? 'asc' : 'desc';
    setSortState((prev) => toggleSalonSortState(prev, field, initialDir));
  }, []);

  const atlasItems = useMemo<SalonAtlasItem[]>(() => {
    return sortedCampaigns.map((camp, index) => {
      const normalized = normalizeCampaignStatus(camp.status);
      const meta = CAMPAIGN_STATUS_META[normalized];
      const statusTone: SalonAtlasItem['statusTone'] =
        normalized === 'completed' || normalized === 'running'
          ? 'teal'
          : normalized === 'pending_approval' || normalized === 'scheduled'
            ? 'amber'
            : normalized === 'failed' || normalized === 'rejected' || normalized === 'cancelled'
              ? 'rose'
              : 'neutral';
      const channelLabel = camp.channelMode === 'ai_voice_broadcast' ? 'AI Voice' : 'WhatsApp';
      const recipientCount = Number(camp.totalRecipients || 0);
      const rawDate = camp.scheduledAt || camp.startedAt || camp.createdAt;
      const secondaryBadge =
        typeof camp.estimatedCost === 'number' &&
        Number.isFinite(camp.estimatedCost) &&
        camp.estimatedCost > 0
          ? `₹${camp.estimatedCost.toLocaleString('en-IN', { maximumFractionDigits: 0 })}`
          : rawDate
            ? formatDateTimeShort(rawDate)
            : undefined;
      return {
        id: camp._id,
        index,
        title: camp.name,
        subtitle: [
          camp.templateName || (camp.channelMode === 'ai_voice_broadcast' ? 'Voice Script' : ''),
          channelLabel,
        ]
          .filter(Boolean)
          .join(' · '),
        metric: `${recipientCount.toLocaleString('en-IN')} ${
          recipientCount === 1 ? 'recipient' : 'recipients'
        }`,
        statusLabel: meta.label,
        statusBadgeClass: meta.badgeClass,
        secondaryBadge,
        secondaryBadgeClass: `${SALON_STATUS_BADGE_BASE} ${SALON_BENTO_STATUS_SURFACES.slate}`,
        statusTone,
        domainGroup: meta.label,
        dateValue: rawDate,
        isSelected: Boolean(!isGroupsModalOpen && selectedCampaignForAnalytics?._id === camp._id),
      };
    });
  }, [sortedCampaigns, isGroupsModalOpen, selectedCampaignForAnalytics?._id]);

  const atlasClusterCount = useMemo(
    () => groupAtlasItems(atlasItems, atlasGroupBy, dynamicPageSize).length,
    [atlasItems, atlasGroupBy, dynamicPageSize]
  );

  useSalonAnchorPage({
    items: sortedCampaigns,
    getItemId: (c) => c._id,
    activeId:
      viewMode === 'pipeline' && !isGroupsModalOpen && selectedCampaignForAnalytics
        ? selectedCampaignForAnalytics._id
        : null,
    pageSize: dynamicPageSize,
    currentPage,
    onPageChange: setCurrentPage,
    isActive: viewMode === 'pipeline' && pipelineLayoutMode !== 'atlas',
  });

  useSalonScrollSelectedIntoView(
    pipelineCanvasRef,
    viewMode === 'pipeline' && !isGroupsModalOpen ? selectedCampaignForAnalytics?._id : null,
    viewMode === 'pipeline' && (pipelineLayoutMode === 'grid' || pipelineLayoutMode === 'table')
  );

  const { pagedItems: paginatedCampaigns, safePage } = useMemo(
    () => paginateSalonItems(sortedCampaigns, currentPage, dynamicPageSize),
    [sortedCampaigns, currentPage, dynamicPageSize]
  );

  // Audit table filtering & pagination (null-safe on r.phone, includes wamid & all statuses)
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
        const wamidStr = String(r.wamid || '').toLowerCase();
        const btnStr = String(r.clickedButtonText || '').toLowerCase();
        if (
          !phoneStr.includes(q) &&
          !st.includes(q) &&
          !errStr.includes(q) &&
          !wamidStr.includes(q) &&
          !btnStr.includes(q)
        ) {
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

  // Export Audit CSV (prefers server /api/campaigns/:id/audit/csv via apiClient, with local fallback)
  const handleExportAuditCsv = async () => {
    if (!selectedCampaignForAnalytics) return;
    const safeFileName = (selectedCampaignForAnalytics.name || 'broadcast')
      .replace(/[^a-z0-9-_]+/gi, '_')
      .toLowerCase();
    try {
      const csvText = await apiClient<string>(
        `/api/campaigns/${encodeURIComponent(selectedCampaignForAnalytics._id)}/audit/csv`
      );
      if (typeof csvText === 'string' && csvText.trim().length > 0) {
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
      ['Phone', 'Status', 'Timestamp', 'Delivered At', 'Read At', 'Replied At', 'Clicked At', 'Button', 'WAMID', 'Error']
        .map(escapeCsvCell)
        .join(','),
      ...rows.map((r) =>
        [
          r.phone || '',
          formatAuditStatusMeta(r.status).label,
          r.timestamp ? formatDateTimeShort(r.timestamp) : '',
          r.deliveredAt ? formatDateTimeShort(r.deliveredAt) : '',
          r.readAt ? formatDateTimeShort(r.readAt) : '',
          r.repliedAt ? formatDateTimeShort(r.repliedAt) : '',
          r.clickedAt ? formatDateTimeShort(r.clickedAt) : '',
          r.clickedButtonText || '',
          r.wamid || '',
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
    channelMode === 'ai_voice_broadcast'
      ? 1.25
      : templateCategory === 'MARKETING'
        ? 0.85
        : templateCategory === 'UTILITY'
          ? 0.4
          : 0.15;
  const estimatedTentativeSpend =
    audienceCount !== null ? (audienceCount * metaCategoryRate).toFixed(2) : null;
  const estimatedTentativeMax =
    audienceCount !== null ? (audienceCount * metaCategoryRate * 1.05).toFixed(2) : null;

  // Live preview sample substitution
  const previewBodyText = useMemo(() => {
    const sample =
      verticalProfile.previewSamples[activePreviewSampleIndex] || verticalProfile.previewSamples[0];
    if (channelMode === 'ai_voice_broadcast') {
      if (!voiceScript.trim()) {
        return `Hello ${sample.name}, enter an AI voice broadcast script to preview spoken delivery.`;
      }
      return voiceScript
        .replace(/\{\{\s*name\s*\}\}/gi, sample.name)
        .replace(/\{\{\s*first_name\s*\}\}/gi, sample.name.split(' ')[0])
        .replace(/\{\{\s*phone\s*\}\}/gi, sample.phone);
    }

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
      else if (mapping.source === 'doctor') val = mapping.fallback || sample.doctor;
      else if (mapping.source === 'date') val = mapping.fallback || sample.date;
      else if (mapping.source === 'treatment') val = mapping.fallback || sample.treatment;
      else if (mapping.source === 'custom') val = mapping.customValue || mapping.fallback;

      const regex = new RegExp(`\\{\\{${varNum}\\}\\}`, 'g');
      hydrated = hydrated.replace(regex, val);
    }
    return hydrated;
  }, [
    channelMode,
    voiceScript,
    currentTemplate,
    paramMappings,
    verticalProfile.previewSamples,
    activePreviewSampleIndex,
    detectedVariableIndices,
  ]);

  const inspectedStatusMeta = selectedCampaignForAnalytics
    ? CAMPAIGN_STATUS_META[normalizeCampaignStatus(selectedCampaignForAnalytics.status)]
    : null;

  const todayIso = useMemo(
    () => getTodayIsoInTimeZone(campaignTimezone || 'Asia/Kolkata'),
    [campaignTimezone]
  );
  const tierDisplay = formatMessagingTier(defaultChannel?.messagingLimitTier);
  const qualityDisplay = formatQualityRating(defaultChannel?.qualityRating);

  const auditStatusCounts = useMemo(() => {
    const counts: Record<AuditStatusFilter, number> = {
      all: 0,
      sent: 0,
      delivered: 0,
      read: 0,
      failed: 0,
      pending: 0,
      cancelled: 0,
    };
    const list = campaignAuditData?.recipients || [];
    counts.all = list.length;
    for (const r of list) {
      const st = String(r.status || 'pending').trim().toLowerCase();
      if (st === 'sent') counts.sent += 1;
      else if (st === 'delivered') counts.delivered += 1;
      else if (st === 'read') counts.read += 1;
      else if (st === 'failed') counts.failed += 1;
      else if (st === 'cancelled') counts.cancelled += 1;
      else counts.pending += 1;
    }
    return counts;
  }, [campaignAuditData]);

  const inspectedCampaign = useMemo<BroadcastCampaignItem | null>(() => {
    if (!selectedCampaignForAnalytics) return null;
    if (!campaignAuditData || campaignAuditData.campaignId !== selectedCampaignForAnalytics._id) {
      return selectedCampaignForAnalytics;
    }
    return {
      ...selectedCampaignForAnalytics,
      name: campaignAuditData.name || selectedCampaignForAnalytics.name,
      description: campaignAuditData.description ?? selectedCampaignForAnalytics.description,
      vertical: campaignAuditData.vertical ?? selectedCampaignForAnalytics.vertical,
      status: campaignAuditData.status || selectedCampaignForAnalytics.status,
      templateName: campaignAuditData.templateName || selectedCampaignForAnalytics.templateName,
      templateLanguage:
        campaignAuditData.templateLanguage ?? selectedCampaignForAnalytics.templateLanguage,
      templateCategory:
        campaignAuditData.templateCategory ?? selectedCampaignForAnalytics.templateCategory,
      templateParams:
        campaignAuditData.templateParams ?? selectedCampaignForAnalytics.templateParams,
      mediaHeaderUrl:
        (campaignAuditData.mediaHeaderUrl ?? selectedCampaignForAnalytics.mediaHeaderUrl) ||
        undefined,
      channelMode: campaignAuditData.channelMode ?? selectedCampaignForAnalytics.channelMode,
      voiceScript:
        (campaignAuditData.voiceScript ?? selectedCampaignForAnalytics.voiceScript) || undefined,
      senderMode: campaignAuditData.senderMode ?? selectedCampaignForAnalytics.senderMode,
      channelPhoneNumberId:
        (campaignAuditData.channelPhoneNumberId ??
          selectedCampaignForAnalytics.channelPhoneNumberId) ||
        undefined,
      scheduledAt: campaignAuditData.scheduledAt ?? selectedCampaignForAnalytics.scheduledAt,
      startedAt:
        (campaignAuditData.startedAt ?? selectedCampaignForAnalytics.startedAt) || undefined,
      completedAt:
        (campaignAuditData.completedAt ?? selectedCampaignForAnalytics.completedAt) || undefined,
      createdAt: campaignAuditData.createdAt ?? selectedCampaignForAnalytics.createdAt,
      timezone: campaignAuditData.timezone ?? selectedCampaignForAnalytics.timezone,
      pacing:
        (campaignAuditData.pacing ?? selectedCampaignForAnalytics.pacing) || undefined,
      frequencyCapHours:
        campaignAuditData.frequencyCapHours ?? selectedCampaignForAnalytics.frequencyCapHours ?? undefined,
      abTest:
        (campaignAuditData.abTest ?? selectedCampaignForAnalytics.abTest) || undefined,
      totalRecipients:
        campaignAuditData.totalRecipients ?? selectedCampaignForAnalytics.totalRecipients,
      queuedCount: campaignAuditData.queuedCount ?? selectedCampaignForAnalytics.queuedCount,
      sentCount: campaignAuditData.sentCount ?? selectedCampaignForAnalytics.sentCount,
      deliveredCount:
        campaignAuditData.deliveredCount ?? selectedCampaignForAnalytics.deliveredCount,
      readCount: campaignAuditData.readCount ?? selectedCampaignForAnalytics.readCount,
      repliedCount: campaignAuditData.repliedCount ?? selectedCampaignForAnalytics.repliedCount,
      buttonClickCount:
        campaignAuditData.buttonClickCount ?? selectedCampaignForAnalytics.buttonClickCount,
      failedCount: campaignAuditData.failedCount ?? selectedCampaignForAnalytics.failedCount,
      optOutCount: campaignAuditData.optOutCount ?? selectedCampaignForAnalytics.optOutCount,
      estimatedCost:
        campaignAuditData.estimatedCost ?? selectedCampaignForAnalytics.estimatedCost,
      walletBalanceAtCreation:
        campaignAuditData.walletBalanceAtCreation ??
        selectedCampaignForAnalytics.walletBalanceAtCreation,
      broadcastGroupId:
        (campaignAuditData.broadcastGroupId ?? selectedCampaignForAnalytics.broadcastGroupId) ||
        undefined,
      segmentFilters:
        (campaignAuditData.segmentFilters ?? selectedCampaignForAnalytics.segmentFilters) ||
        undefined,
      domainContext:
        (campaignAuditData.domainContext ?? selectedCampaignForAnalytics.domainContext) ||
        undefined,
      retargetFromCampaignId:
        (campaignAuditData.retargetFromCampaignId ??
          selectedCampaignForAnalytics.retargetFromCampaignId) ||
        undefined,
      retargetSegment:
        (campaignAuditData.retargetSegment ?? selectedCampaignForAnalytics.retargetSegment) ||
        undefined,
      createdBy:
        (campaignAuditData.createdBy ?? selectedCampaignForAnalytics.createdBy) || undefined,
      approvedBy:
        (campaignAuditData.approvedBy ?? selectedCampaignForAnalytics.approvedBy) || undefined,
      approvedAt:
        (campaignAuditData.approvedAt ?? selectedCampaignForAnalytics.approvedAt) || undefined,
      rejectedBy:
        (campaignAuditData.rejectedBy ?? selectedCampaignForAnalytics.rejectedBy) || undefined,
      rejectedAt:
        (campaignAuditData.rejectedAt ?? selectedCampaignForAnalytics.rejectedAt) || undefined,
      rejectedReason:
        (campaignAuditData.rejectedReason ?? selectedCampaignForAnalytics.rejectedReason) ||
        undefined,
      failureReason:
        (campaignAuditData.failureReason ?? selectedCampaignForAnalytics.failureReason) ||
        undefined,
    };
  }, [selectedCampaignForAnalytics, campaignAuditData]);

  const canEditInspectedCampaign = useMemo(() => {
    if (!inspectedCampaign) return false;
    const st = normalizeCampaignStatus(inspectedCampaign.status);
    return st === 'draft' || st === 'scheduled' || st === 'pending_approval';
  }, [inspectedCampaign]);

  const activeGroupRecord = useMemo(() => {
    if (activeGroupId === '__new__') return null;
    return broadcastGroups.find((g) => g._id === activeGroupId) || null;
  }, [broadcastGroups, activeGroupId]);

  const buildEditCampaignBlocks = (): SalonPagedFormBlock[] => {
    if (!inspectedCampaign) return [];
    const blocks: SalonPagedFormBlock[] = [
      {
        id: 'edit-campaign-basics',
        pageGroup: 0,
        pageTitle: 'Campaign Basics',
        content: (
          <div className="space-y-3">
            <div>
              <label className="block text-[11px] font-medium text-slate-500 dark:text-zinc-400 mb-1">
                Campaign Title <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                required
                value={editCampaignName}
                onChange={(e) => setEditCampaignName(e.target.value)}
                placeholder="Campaign title"
                className={INPUT_CLASS}
              />
            </div>

            <div>
              <label className="block text-[11px] font-medium text-slate-500 dark:text-zinc-400 mb-1">
                Description (Optional)
              </label>
              <textarea
                rows={2}
                value={editCampaignDescription}
                onChange={(e) => setEditCampaignDescription(e.target.value)}
                placeholder="Internal summary or goal for this campaign"
                className="w-full px-3 py-2 text-xs rounded-xl bg-white/82 focus:bg-white dark:bg-white/[0.06] dark:focus:bg-white/[0.1] border border-slate-200/85 dark:border-white/10 text-slate-900 dark:text-zinc-100 placeholder:text-slate-400 dark:placeholder:text-zinc-500 focus:outline-none focus:border-slate-400 dark:focus:border-white/25 transition"
              />
            </div>

            <div>
              <label className="block text-[11px] font-medium text-slate-500 dark:text-zinc-400 mb-1">
                Template Category
              </label>
              <SalonSelect
                value={editCampaignCategory}
                onValueChange={(v) =>
                  setEditCampaignCategory(
                    v === 'UTILITY' || v === 'AUTHENTICATION' ? v : 'MARKETING'
                  )
                }
                hoverHighlightTone="default"
                aria-label="Edit template category"
                className={SELECT_CLASS}
              >
                <option value="MARKETING">Marketing</option>
                <option value="UTILITY">Utility</option>
                <option value="AUTHENTICATION">Authentication</option>
              </SalonSelect>
            </div>

            {inspectedCampaign.channelMode === 'ai_voice_broadcast' && (
              <div>
                <label className="block text-[11px] font-medium text-slate-500 dark:text-zinc-400 mb-1">
                  AI Voice Script
                </label>
                <textarea
                  rows={3}
                  value={editVoiceScript}
                  onChange={(e) => setEditVoiceScript(e.target.value)}
                  placeholder="Voice call script with {{name}} or {{first_name}}"
                  className="w-full px-3 py-2 text-xs rounded-xl bg-white/82 focus:bg-white dark:bg-white/[0.06] dark:focus:bg-white/[0.1] border border-slate-200/85 dark:border-white/10 text-slate-900 dark:text-zinc-100 focus:outline-none"
                />
              </div>
            )}
          </div>
        ),
      },
      {
        id: 'edit-campaign-schedule-pacing',
        pageGroup: 1,
        strictPageBreak: true,
        pageTitle: 'Schedule & Pacing',
        content: (
          <div className="space-y-3">
            <div>
              <label className="block text-[11px] font-medium text-slate-500 dark:text-zinc-400 mb-1">
                Schedule Timezone
              </label>
              <SalonSelect
                value={editTimezone}
                onValueChange={setEditTimezone}
                hoverHighlightTone="default"
                aria-label="Edit campaign timezone"
                className={SELECT_CLASS}
              >
                {TIMEZONE_OPTIONS.map((tz) => (
                  <option key={tz.value} value={tz.value}>
                    {tz.label}
                  </option>
                ))}
              </SalonSelect>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] font-medium text-slate-500 dark:text-zinc-400 mb-1">
                  Scheduled Date
                </label>
                <SalonDatePicker
                  value={editScheduledDate}
                  onValueChange={setEditScheduledDate}
                  aria-label="Edit scheduled date"
                  className={PICKER_CLASS}
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-500 dark:text-zinc-400 mb-1">
                  Scheduled Time
                </label>
                <SalonTimePicker
                  value={editScheduledTime}
                  onValueChange={setEditScheduledTime}
                  step={300}
                  aria-label="Edit scheduled time"
                  className={PICKER_CLASS}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] font-medium text-slate-500 dark:text-zinc-400 mb-1">
                  Dispatch Rate Limit
                </label>
                <SalonSelect
                  value={String(editPacingRate)}
                  onChange={(e) => setEditPacingRate(Number(e.target.value))}
                  hoverHighlightTone="default"
                  aria-label="Edit dispatch rate limit"
                  className={SELECT_CLASS}
                >
                  <option value="15">15 msg/sec (CoEx Cap)</option>
                  <option value="40">40 msg/sec (Conservative)</option>
                  <option value="80">80 msg/sec (Recommended)</option>
                  <option value="120">120 msg/sec (High Volume)</option>
                </SalonSelect>
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-500 dark:text-zinc-400 mb-1">
                  Frequency Cap (Hours)
                </label>
                <input
                  type="number"
                  min={0}
                  value={editFrequencyCapHours}
                  onChange={(e) => setEditFrequencyCapHours(Math.max(0, Number(e.target.value || 0)))}
                  placeholder="0 = off"
                  className={`${INPUT_CLASS} tabular-nums`}
                />
              </div>
            </div>

            <div className="p-2.5 rounded-xl salon-tahoe-inset-well">
              <TahoeSwitchRow
                checked={editQuietHoursEnabled}
                onChange={setEditQuietHoursEnabled}
                title="Quiet Hours Guard (9 PM – 8 AM)"
                description="Pause automated outbound dispatch overnight in the selected timezone"
                size="mini"
                accent="teal"
              />
            </div>
          </div>
        ),
      },
    ];
    return blocks;
  };

  const buildGroupsFormBlocks = (): SalonPagedFormBlock[] => [
    {
      id: 'group-identity-audience',
      pageGroup: 0,
      pageTitle: 'Identity & Audience',
      content: (
        <div className="space-y-3.5">
          <div className="grid grid-cols-1 gap-3">
            <div>
              <label className="block text-[11px] font-medium text-slate-500 dark:text-zinc-400 mb-1">
                Group / Segment Name <span className="text-rose-500">*</span>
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
          </div>

          {groupType === 'dynamic' ? (
            <div className="p-3 rounded-xl salon-tahoe-inset-well space-y-2.5">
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
                  buttonClassName="px-2 text-[11px]"
                  value={groupRuleMatch}
                  onChange={setGroupRuleMatch}
                  options={[
                    { value: 'all', label: 'All (AND)' },
                    { value: 'any', label: 'Any (OR)' },
                  ]}
                />
              </div>

              <div className="space-y-2">
                {groupRuleConditions.map((cond, idx) => (
                  <div
                    key={idx}
                    className="p-2 rounded-xl bg-white/80 dark:bg-white/[0.04] border border-slate-200/75 dark:border-white/10 space-y-1.5"
                  >
                    <div className="grid grid-cols-2 gap-1.5">
                      <SalonSelect
                        value={
                          DYNAMIC_RULE_FIELD_OPTIONS.some((o) => o.value === cond.field)
                            ? cond.field
                            : 'tags'
                        }
                        onValueChange={(val) => {
                          setGroupRuleConditions((prev) =>
                            prev.map((item, i) => (i === idx ? { ...item, field: val } : item))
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
                              i === idx ? { ...item, operator: val as DynamicRuleOperator } : item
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
                    </div>

                    <div className="flex items-center gap-1.5">
                      <input
                        type="text"
                        value={cond.value ?? ''}
                        onChange={(e) => {
                          const nextVal = e.target.value;
                          setGroupRuleConditions((prev) =>
                            prev.map((item, i) => (i === idx ? { ...item, value: nextVal } : item))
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
                          setGroupRuleConditions((prev) => prev.filter((_, i) => i !== idx))
                        }
                        aria-label={`Remove rule ${idx + 1}`}
                        data-tahoe-tooltip="Remove condition"
                        className="h-8 w-8 rounded-xl inline-flex items-center justify-center text-slate-400 hover:text-rose-600 hover:bg-rose-500/10 transition cursor-pointer disabled:opacity-35 shrink-0"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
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
          ) : (
            <div className="p-3 rounded-xl salon-tahoe-inset-well space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-800 dark:text-zinc-100 flex items-center gap-1.5 tabular-nums">
                  <UserPlus className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                  <span>Static Members ({groupCustomerIds.length.toLocaleString('en-IN')})</span>
                </span>
                {groupCustomerIds.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setGroupCustomerIds([])}
                    className="text-[11px] font-semibold text-rose-600 dark:text-rose-400 hover:underline cursor-pointer"
                  >
                    Clear All
                  </button>
                )}
              </div>

              <div className="relative flex items-center h-8 rounded-xl salon-tahoe-search-well">
                <Search className="w-3.5 h-3.5 absolute left-2.5 text-slate-400 dark:text-zinc-400 pointer-events-none" />
                <input
                  type="text"
                  value={groupContactSearch}
                  onChange={(e) => setGroupContactSearch(e.target.value)}
                  placeholder="Search contacts by name or phone"
                  aria-label="Search contacts for group"
                  className="w-full h-full pl-8 pr-7 bg-transparent border-0 text-xs font-medium text-slate-800 dark:text-zinc-100 placeholder:font-normal placeholder:text-slate-400 dark:placeholder:text-zinc-500 focus:outline-none"
                />
                {groupContactSearch && (
                  <button
                    type="button"
                    onClick={() => setGroupContactSearch('')}
                    aria-label="Clear contact search"
                    className="absolute right-1.5 w-4 h-4 rounded-full bg-slate-300/75 hover:bg-slate-400/90 dark:bg-white/16 dark:hover:bg-white/28 text-slate-700 dark:text-zinc-200 inline-flex items-center justify-center cursor-pointer"
                  >
                    <X className="w-2.5 h-2.5" />
                  </button>
                )}
              </div>

              <div className="max-h-44 overflow-y-auto rounded-xl bg-white/85 dark:bg-[#14161c] border border-slate-200/80 dark:border-white/10 divide-y divide-slate-100 dark:divide-white/[0.06]">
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
                        className="px-2.5 py-2 flex items-center justify-between gap-2 text-xs"
                      >
                        <div className="min-w-0">
                          <div className="font-medium text-slate-900 dark:text-zinc-100 truncate">
                            {contact.name || contact.phone}
                          </div>
                          <div className="text-[10.5px] text-slate-500 dark:text-zinc-400 flex items-center gap-1.5 flex-wrap">
                            <SalonPhoneInline phone={contact.phone} />
                            {contact.leadStage ? <span>· {contact.leadStage}</span> : null}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            setGroupCustomerIds((prev) =>
                              isMember
                                ? prev.filter((id) => id !== contact._id)
                                : [...prev, contact._id]
                            )
                          }
                          className={`h-7 px-2.5 rounded-lg text-[11px] font-semibold transition cursor-pointer shrink-0 ${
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
        </div>
      ),
    },
    {
      id: 'group-team-access',
      pageGroup: 1,
      strictPageBreak: true,
      pageTitle: 'Team Access',
      content: (
        <div className="space-y-3">
          <div className="p-3 rounded-xl salon-tahoe-inset-well space-y-3">
            <div className="text-xs font-semibold text-slate-800 dark:text-zinc-100 flex items-center gap-1.5">
              <UserCheck className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
              <span>Team Access Controls</span>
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
                  <div className="flex flex-wrap gap-1.5 max-h-40 overflow-y-auto">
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
      ),
    },
  ];

  const renderGroupsSplitInspector = (hostView: 'pipeline' | 'composer') => {
    if (viewMode !== hostView) return null;
    return (
      <SalonSplitInspector
        isOpen={isGroupsModalOpen}
        panelKey="broadcast-groups-inspector"
        onClose={() => setIsGroupsModalOpen(false)}
        ariaLabel="Broadcast Groups and Dynamic Segments"
        workspaceId="broadcast-workspace"
        surface="slate"
        size="wide"
        heightClassName="h-full max-h-full"
      >
        <div className="flex flex-col flex-1 h-full min-h-0 overflow-hidden select-none">
          <div className="px-4 pt-3.5 pb-2 space-y-2 shrink-0">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <h2 className="text-[15px] font-bold tracking-tight text-slate-900 dark:text-white leading-snug flex items-center gap-1.5">
                  <Users className="w-4 h-4 text-teal-600 dark:text-teal-400 shrink-0" />
                  <span className="truncate">Groups &amp; Dynamic Segments</span>
                </h2>
                <p className="text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5 truncate">
                  Saved lists, rule-based segments &amp; team permissions
                </p>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    startNewGroupDraft();
                    setGroupsInspectorTab('form');
                  }}
                  className="h-7 px-2.5 rounded-lg bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-700 text-white text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3 h-3" />
                  <span>New</span>
                </button>
                <button
                  type="button"
                  onClick={() => setIsGroupsModalOpen(false)}
                  aria-label="Close Broadcast Groups"
                  data-tahoe-tooltip="Close"
                  className="w-7 h-7 rounded-lg inline-flex items-center justify-center text-slate-500 hover:text-slate-900 dark:text-zinc-400 dark:hover:text-white hover:bg-slate-900/[0.06] dark:hover:bg-white/10 transition cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <SalonSegmentedControl<GroupsInspectorTab>
              layoutId={`broadcast-groups-tabs-${hostView}`}
              ariaLabel="Broadcast groups inspector section"
              shape="rect"
              compact={false}
              equalWidth={true}
              className="w-full"
              buttonClassName="px-1.5 text-[11px]"
              value={groupsInspectorTab}
              onChange={setGroupsInspectorTab}
              options={[
                { value: 'groups', label: `Groups (${broadcastGroups.length})` },
                { value: 'view', label: 'View Details' },
                {
                  value: 'form',
                  label: activeGroupId === '__new__' ? 'Create' : 'Edit',
                },
              ]}
            />
          </div>

          {groupsInspectorTab === 'form' ? (
            <SalonPagedForm
              blocks={buildGroupsFormBlocks()}
              resetKey={`broadcast-group-${activeGroupId}`}
              onSubmit={() => {
                void handleSaveBroadcastGroup();
              }}
              onCancel={() =>
                setGroupsInspectorTab(activeGroupRecord ? 'view' : 'groups')
              }
              submitLabel={activeGroupId === '__new__' ? 'Create Group' : 'Save Changes'}
              submittingLabel="Saving"
              isSubmitting={isSavingGroup}
              submitDisabled={!groupName.trim()}
              footerClassName="!bg-transparent !border-t-0"
            />
          ) : groupsInspectorTab === 'view' ? (
            <div
              className="p-4 flex-1 min-h-0 overflow-y-auto overscroll-contain scrollbar-none space-y-3"
            >
              {!activeGroupRecord ? (
                <div className="p-6 text-center text-xs text-slate-500 dark:text-zinc-400 space-y-2">
                  <div>Select a saved group from the Groups tab to inspect its complete configuration.</div>
                  <button
                    type="button"
                    onClick={() => setGroupsInspectorTab('groups')}
                    className="h-8 px-3 rounded-xl bg-white/85 dark:bg-white/[0.08] border border-slate-200/85 dark:border-white/12 text-xs font-semibold text-slate-700 dark:text-zinc-200 cursor-pointer"
                  >
                    Browse Groups
                  </button>
                </div>
              ) : (
                <>
                  <SalonInspectorOverviewCard title="Group Overview">
                    <SalonInspectorKvRow label="Name" value={activeGroupRecord.name} emphasis />
                    <SalonInspectorKvRow
                      label="Description"
                      value={activeGroupRecord.description || '—'}
                    />
                    <SalonInspectorKvRow
                      label="Mode"
                      value={
                        <span
                          className={`${SALON_STATUS_BADGE_BASE} ${
                            activeGroupRecord.type === 'dynamic'
                              ? SALON_BENTO_STATUS_SURFACES.cerulean
                              : SALON_BENTO_STATUS_SURFACES.sage
                          }`}
                        >
                          {activeGroupRecord.type === 'dynamic' ? 'Dynamic Rules' : 'Static List'}
                        </span>
                      }
                    />
                    <SalonInspectorKvRow
                      label="Members Count"
                      value={`${(
                        activeGroupRecord.memberCount ??
                        activeGroupRecord.customerIds?.length ??
                        0
                      ).toLocaleString('en-IN')} contacts`}
                      tabular
                    />
                    <SalonInspectorKvRow
                      label="Team Restriction"
                      value={activeGroupRecord.restrictedToTeams ? 'Restricted' : 'All Workspace Users'}
                    />
                    <SalonInspectorKvRow
                      label="Allowed Members"
                      value={
                        activeGroupRecord.restrictedToTeams
                          ? (activeGroupRecord.allowedUserIds || [])
                              .map((uid) => teamMembers.find((m) => m._id === uid)?.name || uid)
                              .join(', ') || 'None selected'
                          : 'Everyone'
                      }
                    />
                    <SalonInspectorKvRow
                      label="Created By"
                      value={activeGroupRecord.createdBy || 'System'}
                    />
                    <SalonInspectorKvRow
                      label="Created At"
                      value={
                        activeGroupRecord.createdAt
                          ? formatDateTimeShort(activeGroupRecord.createdAt)
                          : '—'
                      }
                      tabular
                    />
                    <SalonInspectorKvRow
                      label="Updated At"
                      value={
                        activeGroupRecord.updatedAt
                          ? formatDateTimeShort(activeGroupRecord.updatedAt)
                          : '—'
                      }
                      tabular
                    />
                  </SalonInspectorOverviewCard>

                  {activeGroupRecord.type === 'dynamic' ? (
                    <SalonInspectorOverviewCard
                      title={`Dynamic Rules (${
                        activeGroupRecord.dynamicRules?.match === 'any' ? 'Match ANY' : 'Match ALL'
                      })`}
                    >
                      {(activeGroupRecord.dynamicRules?.conditions || []).length === 0 ? (
                        <div className="text-xs text-slate-500 dark:text-zinc-400">
                          No dynamic conditions configured.
                        </div>
                      ) : (
                        (activeGroupRecord.dynamicRules?.conditions || []).map((c, idx) => (
                          <SalonInspectorKvRow
                            key={idx}
                            label={c.field}
                            value={`${c.operator}: ${String(c.value ?? '—')}`}
                          />
                        ))
                      )}
                    </SalonInspectorOverviewCard>
                  ) : (
                    <SalonInspectorOverviewCard
                      title={`Static Members (${(activeGroupRecord.customerIds || []).length.toLocaleString('en-IN')})`}
                    >
                      {(activeGroupRecord.customerIds || []).length === 0 ? (
                        <div className="text-xs text-slate-500 dark:text-zinc-400">
                          No static contacts added to this group yet.
                        </div>
                      ) : (
                        <div className="space-y-1.5 max-h-48 overflow-y-auto">
                          {(activeGroupRecord.customerIds || []).map((cid) => {
                            const contact = groupContactsById[String(cid)];
                            return (
                              <div
                                key={cid}
                                className="flex items-center justify-between gap-2 text-xs py-1"
                              >
                                <span className="font-medium text-slate-800 dark:text-zinc-200 truncate">
                                  {contact?.name || cid}
                                </span>
                                {contact?.phone ? (
                                  <SalonPhoneInline phone={contact.phone} />
                                ) : null}
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </SalonInspectorOverviewCard>
                  )}

                  <div className="flex items-center justify-end gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedBroadcastGroupId(activeGroupRecord._id);
                        setIsGroupsModalOpen(false);
                        setViewMode('composer');
                      }}
                      className="h-8 px-3 rounded-xl text-xs font-semibold bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-700 text-white cursor-pointer"
                    >
                      Use in Composer
                    </button>
                    <button
                      type="button"
                      onClick={() => setGroupsInspectorTab('form')}
                      className="h-8 px-3 rounded-xl text-xs font-semibold salon-tahoe-control-pill text-slate-700 dark:text-zinc-200 inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                      <span>Edit Group</span>
                    </button>
                  </div>
                </>
              )}
            </div>
          ) : (
            <div
              className="p-3.5 flex-1 min-h-0 overflow-y-auto overscroll-contain scrollbar-none space-y-2"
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
                      data-salon-selected={isSelected ? 'true' : undefined}
                      onClick={() => {
                        selectGroupForEdit(grp);
                        setGroupsInspectorTab('view');
                      }}
                      className={`p-3 rounded-2xl salon-tahoe-grid-card transition cursor-pointer space-y-2 ${
                        isSelected ? 'salon-card-selected' : ''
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
                        <div
                          className="flex items-center gap-1 shrink-0"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <button
                            type="button"
                            onClick={() => {
                              selectGroupForEdit(grp);
                              setGroupsInspectorTab('form');
                            }}
                            aria-label={`Edit ${grp.name}`}
                            data-tahoe-tooltip="Edit group"
                            className="w-7 h-7 rounded-lg border border-slate-200/85 dark:border-white/[0.12] bg-slate-50/85 dark:bg-white/[0.06] inline-flex items-center justify-center text-slate-500 hover:text-slate-900 dark:text-zinc-400 dark:hover:text-white transition cursor-pointer"
                          >
                            <Pencil className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              setDeleteGroupConfirm({
                                group: grp,
                                anchorEl: e.currentTarget,
                              });
                            }}
                            aria-label={`Delete ${grp.name}`}
                            data-tahoe-tooltip="Delete group"
                            className="w-7 h-7 rounded-lg border border-slate-200/85 dark:border-white/[0.12] bg-slate-50/85 dark:bg-white/[0.06] inline-flex items-center justify-center text-slate-400 hover:text-rose-600 hover:bg-rose-500/10 transition cursor-pointer"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      </div>
                      <div className="flex items-center justify-between gap-2 text-[10.5px] tabular-nums">
                        <span
                          className={`${SALON_STATUS_BADGE_BASE} ${
                            grp.type === 'dynamic'
                              ? SALON_BENTO_STATUS_SURFACES.cerulean
                              : SALON_BENTO_STATUS_SURFACES.sage
                          }`}
                        >
                          {grp.type === 'dynamic' ? 'Dynamic' : 'Static'}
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
          )}
        </div>
      </SalonSplitInspector>
    );
  };

  return (
    <MotionConfig reducedMotion="user">
      <div
        id="broadcast-workspace"
        data-tahoe-tooltip-scope="true"
        className="@container relative flex-1 min-h-0 min-w-0 flex flex-col overflow-y-auto overflow-x-hidden lg:overflow-hidden scrollbar-none salon-tahoe-canvas text-slate-900 dark:text-zinc-100 font-sans"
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
        <header className="px-3 sm:px-6 py-2.5 bg-transparent flex flex-wrap sm:flex-nowrap items-start sm:items-center justify-between gap-2.5 shrink-0">
          <div className="min-w-0 flex-1 flex items-center gap-2.5 py-0.5">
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
          <div className="contents sm:flex sm:items-center sm:flex-wrap sm:gap-2 max-w-full shrink-0">
            <div className="order-3 sm:order-none w-full sm:w-auto flex items-center flex-wrap gap-2 max-w-full">
            <RoleGuard allowed={['AGENT', 'MANAGER', 'TENANT_ADMIN', 'SUPER_ADMIN']}>
              <button
                type="button"
                onClick={() => openGroupsModal()}
                data-tahoe-tooltip="Manage Broadcast Groups & Dynamic Segments"
                aria-pressed={isGroupsModalOpen}
                className={`px-2.5 py-1.5 rounded-xl text-xs font-semibold salon-tahoe-control-pill inline-flex items-center gap-1.5 cursor-pointer shrink-0 transition ${
                  isGroupsModalOpen
                    ? 'ring-1 ring-teal-600/40 dark:ring-teal-400/40 text-teal-800 dark:text-teal-200'
                    : 'text-slate-700 dark:text-zinc-200'
                }`}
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
              <div
                title="Require Admin Approval for Agent Campaigns"
                data-tahoe-tooltip="Require Admin Approval for Agent Campaigns"
                className="px-2.5 py-1 rounded-xl salon-tahoe-control-pill flex items-center gap-2 max-w-full"
              >
                <ShieldCheck className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400 shrink-0" />
                <span className="text-[11.5px] font-medium text-slate-700 dark:text-zinc-200 whitespace-nowrap">
                  Admin Approval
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

            <RoleGuard allowed={['AGENT', 'MANAGER', 'TENANT_ADMIN', 'SUPER_ADMIN']}>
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
            </div>

            {viewMode === 'pipeline' ? (
              <button
                type="button"
                onClick={toggleKpiWidgets}
                aria-pressed={showKpiWidgets}
                data-tahoe-tooltip={showKpiWidgets ? 'Hide Widgets' : 'Show Widgets'}
                aria-label={showKpiWidgets ? 'Hide Widgets' : 'Show Widgets'}
                className={`order-2 sm:order-none px-2.5 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition shrink-0 cursor-pointer ${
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
                className="order-2 sm:order-none px-3 py-1.5 rounded-xl text-xs font-semibold salon-tahoe-control-pill text-slate-700 dark:text-zinc-200 cursor-pointer shrink-0"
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
                tooltip={`Total broadcasts: ${pipelineMetrics.totalCampaigns} · Running: ${pipelineMetrics.runningCount} · Scheduled: ${pipelineMetrics.scheduledCount} · Approval: ${pipelineMetrics.pendingApprovalCount} · Paused: ${pipelineMetrics.pausedCount} · Completed: ${pipelineMetrics.completedCount} · Failed: ${pipelineMetrics.failedCampaignCount} · Rejected: ${pipelineMetrics.rejectedCount} · Cancelled: ${pipelineMetrics.cancelledCount} · Draft: ${pipelineMetrics.draftCount}`}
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
                          tone: 'purple',
                          label: 'Scheduled',
                        },
                        {
                          pct: Math.round(
                            (pipelineMetrics.pendingApprovalCount /
                              pipelineMetrics.totalCampaigns) *
                              100
                          ),
                          tone: 'amber',
                          label: 'Pending Approval',
                        },
                        {
                          pct: Math.round(
                            (pipelineMetrics.pausedCount / pipelineMetrics.totalCampaigns) * 100
                          ),
                          tone: 'slate',
                          label: 'Paused',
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
                        {
                          pct: Math.round(
                            (pipelineMetrics.rejectedCount / pipelineMetrics.totalCampaigns) * 100
                          ),
                          tone: 'pink',
                          label: 'Rejected',
                        },
                        {
                          pct: Math.round(
                            (pipelineMetrics.cancelledCount / pipelineMetrics.totalCampaigns) * 100
                          ),
                          tone: 'terracotta',
                          label: 'Cancelled',
                        },
                        {
                          pct: Math.round(
                            (pipelineMetrics.draftCount / pipelineMetrics.totalCampaigns) * 100
                          ),
                          tone: 'neutral',
                          label: 'Draft',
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
                    ? `Delivery rate: ${pipelineMetrics.deliveryRatePct}% (${pipelineMetrics.totalDelivered.toLocaleString('en-IN')}/${pipelineMetrics.totalDispatchedOrCompletedRecipients.toLocaleString('en-IN')}) · Read rate: ${pipelineMetrics.readRatePct ?? 0}%`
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

            {/* Lower Split Row: Left Adaptive Filter Rail + Main Pipeline Column + Right Split Inspector */}
            <div className="relative flex items-start lg:items-stretch lg:flex-1 lg:min-h-0 lg:overflow-y-clip overflow-x-visible min-w-0">
              <SalonAdaptiveFilterDrawer
                mode={filterController.mode}
                isDockedOpen={filterController.isDockedOpen}
                isOverlayOpen={filterController.isOverlayOpen}
                onCloseOverlay={filterController.closeOverlay}
                ariaLabel="Broadcast filters and sorting"
              >
                <div className="w-full lg:w-[252px] rounded-2xl salon-tahoe-filter-rail flex flex-col lg:h-full max-h-full overflow-hidden">
                  <div className="px-3.5 pt-3 pb-2 flex items-center justify-between gap-2 shrink-0">
                    <div className="min-w-0">
                      <span className="text-[12.5px] font-semibold tracking-tight text-slate-800 dark:text-slate-100">
                        Filters
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {activeFilterCount > 0 && (
                        <button
                          type="button"
                          onClick={handleResetPipelineFilters}
                          className="text-[11px] font-semibold text-teal-700 dark:text-teal-400 hover:underline cursor-pointer"
                        >
                          Reset
                        </button>
                      )}
                      {filterController.mode !== 'overlay' && (
                        <button
                          type="button"
                          onClick={handleCloseFilterDrawer}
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

                  <div className="px-3 pt-1 pb-3 space-y-2.5 min-h-0 overflow-y-auto overscroll-contain scrollbar-none">
                    <SalonAtlasFilterSection
                      layoutId="broadcast-atlas"
                      domainLabel="Status"
                      hasDateValues
                      isVisible={pipelineLayoutMode === 'atlas'}
                    />

                    {/* Section 1: Campaign Status (open by default) */}
                    <SalonFilterDisclosureSection
                      title="Campaign Status"
                      summary={
                        !openFilterSections.status && activeTabFilter !== 'all'
                          ? CAMPAIGN_STATUS_META[activeTabFilter].label
                          : undefined
                      }
                      isOpen={openFilterSections.status}
                      onToggle={() =>
                        setOpenFilterSections((prev) => ({ ...prev, status: !prev.status }))
                      }
                    >
                      <div className="space-y-0.5">
                        {(
                          [
                            { value: 'all', label: 'All Campaigns' },
                            { value: 'running', label: 'Running' },
                            { value: 'scheduled', label: 'Scheduled' },
                            { value: 'pending_approval', label: 'Pending Approval' },
                            { value: 'paused', label: 'Paused' },
                            { value: 'completed', label: 'Completed' },
                            { value: 'failed', label: 'Failed' },
                            { value: 'rejected', label: 'Rejected' },
                            { value: 'cancelled', label: 'Cancelled' },
                            { value: 'draft', label: 'Draft' },
                          ] as const
                        ).map((item) => {
                          const active = activeTabFilter === item.value;
                          return (
                            <button
                              key={item.value}
                              type="button"
                              onClick={() => {
                                setActiveTabFilter(item.value);
                                setCurrentPage(1);
                              }}
                              className={`w-full min-h-[30px] px-2.5 py-1.5 rounded-xl flex items-center justify-between text-left text-[12.5px] transition cursor-pointer ${
                                active
                                  ? 'bg-white/88 dark:bg-white/[0.11] text-[#0f766e] dark:text-teal-300 font-semibold shadow-[0_1px_3px_rgba(15,23,42,0.06),inset_0_1px_0_rgba(255,255,255,0.95)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.14)]'
                                  : 'text-slate-700 dark:text-slate-300 hover:bg-white/55 dark:hover:bg-white/[0.06]'
                              }`}
                            >
                              <span className="truncate">{item.label}</span>
                              <span className="text-[11px] tabular-nums opacity-70">
                                {campaignFacetCounts.statuses[item.value]}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </SalonFilterDisclosureSection>

                    {/* Section 2: Date & Financial Year */}
                    <SalonDateFilterSection
                      state={dateFilter}
                      onChange={(next) => {
                        setDateFilter(next);
                        setCurrentPage(1);
                      }}
                      isOpen={openFilterSections.dateRange}
                      onToggle={() =>
                        setOpenFilterSections((prev) => ({ ...prev, dateRange: !prev.dateRange }))
                      }
                      getCountForWindow={(windowBounds) =>
                        windowBounds === null
                          ? campaigns.length
                          : campaigns.filter((c) =>
                              matchesSalonDateWindow(
                                c.scheduledAt || c.startedAt || c.createdAt,
                                windowBounds
                              )
                            ).length
                      }
                      ariaLabelPrefix="broadcast"
                    />

                    {/* Section 3: Channel Mode */}
                    <SalonFilterDisclosureSection
                      title="Channel Mode"
                      summary={
                        !openFilterSections.channelMode && channelModeFilter !== 'all'
                          ? channelModeFilter === 'ai_voice_broadcast'
                            ? 'AI Voice'
                            : 'WhatsApp'
                          : undefined
                      }
                      isOpen={openFilterSections.channelMode}
                      onToggle={() =>
                        setOpenFilterSections((prev) => ({
                          ...prev,
                          channelMode: !prev.channelMode,
                        }))
                      }
                    >
                      <div className="space-y-0.5">
                        {(
                          [
                            { value: 'all', label: 'All Channels' },
                            { value: 'whatsapp', label: 'WhatsApp' },
                            { value: 'ai_voice_broadcast', label: 'AI Voice Broadcast' },
                          ] as const
                        ).map((item) => {
                          const active = channelModeFilter === item.value;
                          return (
                            <button
                              key={item.value}
                              type="button"
                              onClick={() => {
                                setChannelModeFilter(item.value);
                                setCurrentPage(1);
                              }}
                              className={`w-full min-h-[30px] px-2.5 py-1.5 rounded-xl flex items-center justify-between text-left text-[12.5px] transition cursor-pointer ${
                                active
                                  ? 'bg-white/88 dark:bg-white/[0.11] text-[#0f766e] dark:text-teal-300 font-semibold shadow-[0_1px_3px_rgba(15,23,42,0.06),inset_0_1px_0_rgba(255,255,255,0.95)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.14)]'
                                  : 'text-slate-700 dark:text-slate-300 hover:bg-white/55 dark:hover:bg-white/[0.06]'
                              }`}
                            >
                              <span className="truncate">{item.label}</span>
                              <span className="text-[11px] tabular-nums opacity-70">
                                {campaignFacetCounts.channels[item.value]}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </SalonFilterDisclosureSection>

                    {/* Section 4: Template Category */}
                    <SalonFilterDisclosureSection
                      title="Template Category"
                      summary={
                        !openFilterSections.category && categoryFilter !== 'all'
                          ? categoryFilter.charAt(0) + categoryFilter.slice(1).toLowerCase()
                          : undefined
                      }
                      isOpen={openFilterSections.category}
                      onToggle={() =>
                        setOpenFilterSections((prev) => ({ ...prev, category: !prev.category }))
                      }
                    >
                      <div className="space-y-0.5">
                        {(
                          [
                            { value: 'all', label: 'All Categories' },
                            { value: 'UTILITY', label: 'Utility' },
                            { value: 'MARKETING', label: 'Marketing' },
                            { value: 'AUTHENTICATION', label: 'Authentication' },
                          ] as const
                        ).map((item) => {
                          const active = categoryFilter === item.value;
                          return (
                            <button
                              key={item.value}
                              type="button"
                              onClick={() => {
                                setCategoryFilter(item.value);
                                setCurrentPage(1);
                              }}
                              className={`w-full min-h-[30px] px-2.5 py-1.5 rounded-xl flex items-center justify-between text-left text-[12.5px] transition cursor-pointer ${
                                active
                                  ? 'bg-white/88 dark:bg-white/[0.11] text-[#0f766e] dark:text-teal-300 font-semibold shadow-[0_1px_3px_rgba(15,23,42,0.06),inset_0_1px_0_rgba(255,255,255,0.95)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.14)]'
                                  : 'text-slate-700 dark:text-slate-300 hover:bg-white/55 dark:hover:bg-white/[0.06]'
                              }`}
                            >
                              <span className="truncate">{item.label}</span>
                              <span className="text-[11px] tabular-nums opacity-70">
                                {campaignFacetCounts.categories[item.value]}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </SalonFilterDisclosureSection>

                    {/* Section 5: Sort (open by default) */}
                    <SalonFilterSortSection<BroadcastSortField>
                      isOpen={openFilterSections.sort}
                      onToggle={() =>
                        setOpenFilterSections((prev) => ({ ...prev, sort: !prev.sort }))
                      }
                      activeValue={sortState.field}
                      activeDirection={sortState.direction}
                      defaultValue="createdAt"
                      onSelect={handleToggleSortField}
                      options={[
                        { value: 'createdAt', label: 'Created Date' },
                        { value: 'name', label: 'Campaign Name' },
                        { value: 'scheduledAt', label: 'Scheduled Date' },
                        { value: 'recipients', label: 'Recipients' },
                        { value: 'estimatedCost', label: 'Estimated Cost' },
                        { value: 'status', label: 'Status' },
                      ]}
                    />
                  </div>
                </div>
              </SalonAdaptiveFilterDrawer>

              <div className="flex-1 min-w-0 flex flex-col lg:min-h-0 lg:overflow-y-clip overflow-x-visible gap-3 @container">
                {/* Detached Single-Surface Tahoe Toolbar */}
                <SalonToolbarBar workspaceId="broadcast-workspace" className="shrink-0">
                  <div className="flex items-center gap-2 min-w-0 flex-1">
                    {!filterController.isInlineDocked && (
                      <SalonFiltersToggleButton
                        isOpen={filterController.isFilterVisible}
                        onClick={filterController.toggleFilters}
                        activeCount={activeFilterCount}
                        compact={filterController.isToolbarCompact}
                      />
                    )}

                    {filterController.showToolbarSearch && (
                      <SalonToolbarSearch
                        value={searchQuery}
                        onChange={(val) => {
                          setSearchQuery(val);
                          setCurrentPage(1);
                        }}
                        placeholder="Search campaigns, templates, tags"
                        enableSlashShortcut={true}
                        compact={filterController.isSearchCompact}
                        className="flex-1 min-w-0 max-w-[320px]"
                      />
                    )}
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0 ml-auto">
                    <SalonListPagination
                      totalItems={sortedCampaigns.length}
                      currentPage={safePage}
                      pageSize={dynamicPageSize}
                      onPageChange={setCurrentPage}
                      isAtlasMode={pipelineLayoutMode === 'atlas'}
                      atlasClusterCount={atlasClusterCount}
                      onOpenAtlas={() => setPipelineLayoutMode('atlas')}
                    />

                    <SalonToolbarOverflowMenu
                      compact={filterController.isToolbarCompact || isAnyPanelOpen ? true : undefined}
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
                          setPipelineLayoutMode(next as SalonViewMode);
                          setCurrentPage(1);
                        },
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

                    <RoleGuard allowed={['AGENT', 'MANAGER', 'TENANT_ADMIN', 'SUPER_ADMIN']}>
                      <SalonToolbarPrimaryButton
                        icon={<Plus className="w-3.5 h-3.5" />}
                        label="New Broadcast"
                        mobileLabel="New"
                        compact={filterController.isToolbarCompact || isAnyPanelOpen}
                        onClick={openFreshComposer}
                      />
                    </RoleGuard>
                  </div>
                </SalonToolbarBar>

                {/* Pipeline Data Surface (Atlas, Grid, or Table + Mobile Cards) */}
                <div
                  className={`flex-1 min-h-0 flex flex-col rounded-2xl ${
                    isLoading || sortedCampaigns.length === 0
                      ? 'salon-tahoe-table-shell overflow-hidden'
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
                  ) : sortedCampaigns.length === 0 ? (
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
                          : 'Try adjusting filters or clearing your search query'}
                      </p>
                      <div className="pt-1 flex items-center gap-2">
                        {campaigns.length > 0 ? (
                          <button
                            type="button"
                            onClick={handleResetPipelineFilters}
                            className="h-8 px-3.5 rounded-xl text-xs font-semibold salon-tahoe-control-pill text-slate-700 dark:text-zinc-200 cursor-pointer"
                          >
                            Reset Filters
                          </button>
                        ) : (
                          <RoleGuard allowed={['AGENT', 'MANAGER', 'TENANT_ADMIN', 'SUPER_ADMIN']}>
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
                  ) : pipelineLayoutMode === 'atlas' ? (
                    <div
                      ref={pipelineCanvasRef}
                      data-salon-scroll-canvas="true"
                      onScroll={handleListScroll}
                      data-scroll-top={hasScrollTop}
                      data-scroll-bottom={hasScrollBottom}
                      className="flex-1 min-h-0 pb-2 overflow-y-auto overscroll-contain scrollbar-none @container salon-grid-shadow-canvas"
                    >
                      <SalonSemanticAtlas
                        layoutId="broadcast-atlas"
                        domainLabel="Status"
                        gridPageSize={dynamicPageSize}
                        items={atlasItems}
                        onSelectItem={(item, targetPage) => {
                          const target = sortedCampaigns[item.index];
                          setCurrentPage(targetPage);
                          setPipelineLayoutMode('grid');
                          triggerCampaignPulse(item.id);
                          if (target) void loadCampaignAudit(target, false);
                        }}
                        onFocusGroup={(groupKey) => {
                          const matched = (
                            Object.entries(CAMPAIGN_STATUS_META) as Array<
                              [CampaignStatusNormalized, { label: string }]
                            >
                          ).find(
                            ([, meta]) =>
                              meta.label.toLowerCase() === groupKey.trim().toLowerCase()
                          );
                          if (matched) {
                            setActiveTabFilter(matched[0]);
                          }
                          setCurrentPage(1);
                          setPipelineLayoutMode('grid');
                        }}
                        onExitAtlas={() => setPipelineLayoutMode('grid')}
                      />
                    </div>
                  ) : pipelineLayoutMode === 'grid' ? (
                    <div
                      ref={pipelineCanvasRef}
                      data-salon-scroll-canvas="true"
                      onScroll={handleListScroll}
                      data-scroll-top={hasScrollTop}
                      data-scroll-bottom={hasScrollBottom}
                      className="flex-1 min-h-0 overflow-y-auto overscroll-contain scrollbar-none @container salon-grid-shadow-canvas"
                    >
                      <SalonZoomCanvas modeKey="broadcast-grid">
                        <div className={SALON_STANDARD_GRID_COLS_CLASS}>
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
                            const isSelected =
                              !isGroupsModalOpen &&
                              selectedCampaignForAnalytics?._id === camp._id;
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
                                data-salon-selected={isSelected ? 'true' : undefined}
                                onClick={() => handleToggleInspectCampaign(camp)}
                                className={`p-3 rounded-2xl salon-tahoe-grid-card flex flex-col justify-between gap-2 min-w-0 cursor-pointer ${
                                  isSelected ? 'salon-card-selected' : ''
                                } ${
                                  highlightedCampaignId === camp._id ? 'salon-atlas-target-ring' : ''
                                }`}
                              >
                                {/* Card Header: Title + Status Pill */}
                                <div className="pb-2 border-b border-slate-200/70 dark:border-white/[0.08] flex items-start justify-between gap-2 min-w-0">
                                  <div className="font-semibold text-[12.5px] text-slate-900 dark:text-zinc-100 leading-snug whitespace-normal break-words min-w-0 flex-1">
                                    {camp.name}
                                  </div>
                                  <span className={`shrink-0 mt-0.5 ${statusMeta.badgeClass}`}>
                                    {statusMeta.label}
                                  </span>
                                </div>

                                {/* Card Body: Template Label + Delivery Progress + Scheduled Date */}
                                <div className="space-y-2 min-w-0 flex-1">
                                  <div className="text-[11.5px] text-slate-700 dark:text-zinc-300 [overflow-wrap:anywhere] leading-snug">
                                    <span className="font-medium text-slate-500 dark:text-zinc-400">
                                      Template:{' '}
                                    </span>
                                    {camp.channelMode === 'ai_voice_broadcast'
                                      ? 'AI Voice Broadcast'
                                      : camp.templateName || 'WhatsApp Broadcast'}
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
                                      <span className="font-semibold text-slate-700 dark:text-zinc-200 inline-flex items-center gap-0.5">
                                        ₹{estimatedSpend.toLocaleString('en-IN', {
                                          minimumFractionDigits: 2,
                                          maximumFractionDigits: 2,
                                        })}
                                      </span>
                                    </div>
                                  </div>

                                  <div className="text-[11px] text-slate-500 dark:text-zinc-400 tabular-nums whitespace-normal leading-snug">
                                    Scheduled: {formatDateTimeShort(camp.scheduledAt)}
                                  </div>
                                </div>

                                {/* Card Footer: Aligned Curved-Corner Text Buttons */}
                                <div
                                  className="mt-auto pt-2 border-t border-slate-200/70 dark:border-white/[0.08]"
                                  onClick={(e) => e.stopPropagation()}
                                >
                                  <div className="flex flex-wrap items-center gap-1.5 w-full">
                                    <RoleGuard allowed={['TENANT_ADMIN', 'SUPER_ADMIN']}>
                                      {isPendingApproval && (
                                        <>
                                          <button
                                            type="button"
                                            disabled={busyActionId === camp._id}
                                            onClick={() => void handleApproveCampaign(camp)}
                                            data-tahoe-tooltip="Approve & Send Campaign"
                                            className="flex-1 min-w-0 h-7 px-2 rounded-lg border border-teal-700/20 bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-700 text-white text-[11px] font-semibold inline-flex items-center justify-center transition cursor-pointer disabled:opacity-40"
                                          >
                                            <span>Approve</span>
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
                                            className="flex-1 min-w-0 h-7 px-2 rounded-lg border border-slate-200/85 dark:border-white/[0.12] bg-white/90 dark:bg-white/[0.05] text-rose-600 dark:text-rose-400 hover:bg-rose-50/90 hover:border-rose-300/85 dark:hover:bg-rose-500/15 dark:hover:border-rose-500/40 text-[11px] font-semibold inline-flex items-center justify-center transition cursor-pointer disabled:opacity-40"
                                          >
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
                                          className="flex-1 min-w-0 h-7 px-2 rounded-lg border border-slate-200/85 dark:border-white/[0.12] bg-white/90 dark:bg-white/[0.05] text-slate-700 dark:text-zinc-200 hover:bg-slate-100/90 hover:border-slate-300 dark:hover:bg-white/[0.11] text-[11px] font-semibold inline-flex items-center justify-center transition cursor-pointer disabled:opacity-40"
                                        >
                                          <span>Pause</span>
                                        </button>
                                      )}
                                      {canResume && (
                                        <button
                                          type="button"
                                          disabled={busyActionId === camp._id}
                                          onClick={() => void handleTogglePause(camp)}
                                          data-tahoe-tooltip="Resume Campaign"
                                          aria-label="Resume Campaign"
                                          className="flex-1 min-w-0 h-7 px-2 rounded-lg border border-slate-200/85 dark:border-white/[0.12] bg-white/90 dark:bg-white/[0.05] text-teal-700 dark:text-teal-300 hover:bg-teal-50/85 hover:border-teal-300/85 dark:hover:bg-teal-500/15 dark:hover:border-teal-500/40 text-[11px] font-semibold inline-flex items-center justify-center transition cursor-pointer disabled:opacity-40"
                                        >
                                          <span>Resume</span>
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
                                          className="flex-1 min-w-0 h-7 px-2 rounded-lg border border-slate-200/85 dark:border-white/[0.12] bg-white/90 dark:bg-white/[0.05] text-rose-600 dark:text-rose-400 hover:bg-rose-50/90 hover:border-rose-300/85 dark:hover:bg-rose-500/15 dark:hover:border-rose-500/40 text-[11px] font-semibold inline-flex items-center justify-center transition cursor-pointer"
                                        >
                                          <span>Cancel</span>
                                        </button>
                                      )}
                                    </RoleGuard>
                                    <RoleGuard allowed={['AGENT', 'MANAGER', 'TENANT_ADMIN', 'SUPER_ADMIN']}>
                                      <button
                                        type="button"
                                        disabled={busyActionId === camp._id}
                                        onClick={() => void handleCloneCampaign(camp)}
                                        data-tahoe-tooltip="Clone Campaign"
                                        aria-label="Clone Campaign"
                                        className="flex-1 min-w-0 h-7 px-2 rounded-lg border border-slate-200/85 dark:border-white/[0.12] bg-white/90 dark:bg-white/[0.05] text-slate-700 dark:text-zinc-200 hover:bg-teal-50/85 hover:border-teal-300/85 hover:text-teal-700 dark:hover:bg-teal-500/15 dark:hover:border-teal-500/40 dark:hover:text-teal-300 text-[11px] font-semibold inline-flex items-center justify-center transition cursor-pointer disabled:opacity-40"
                                      >
                                        <span>Clone</span>
                                      </button>
                                    </RoleGuard>
                                  </div>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </SalonZoomCanvas>
                    </div>
                  ) : (
                    /* Pipeline Data Table + <md Mobile Card Stack */
                    <div
                      ref={pipelineCanvasRef}
                      data-salon-scroll-canvas="true"
                      className="@container flex-1 min-h-0 flex flex-col overflow-hidden"
                    >
                      <div className="flex-1 min-h-0 flex flex-col rounded-2xl salon-tahoe-table-shell overflow-y-auto lg:overflow-hidden">
                        <div
                          onScroll={handleListScroll}
                          data-scroll-top={hasScrollTop}
                          data-scroll-bottom={hasScrollBottom}
                          className="hidden lg:block overflow-x-auto overscroll-x-contain flex-initial min-h-0 md:overflow-y-auto overscroll-contain scrollbar-none"
                        >
                        <table
                          data-tahoe-grid-table="true"
                          className="w-full text-left text-xs border-collapse"
                        >
                          <thead className="sticky top-0 z-10 bg-slate-50/95 dark:bg-[#16171e]/95 backdrop-blur-sm">
                            <tr className="text-[11px] font-semibold text-slate-500 dark:text-zinc-400">
                              <th className="py-2.5 px-3 text-center align-middle whitespace-nowrap">
                                <SalonSortableHeader
                                  label="Campaign"
                                  direction={sortState.field === 'name' ? sortState.direction : null}
                                  active={sortState.field === 'name'}
                                  onClick={() => handleToggleSortField('name')}
                                />
                              </th>
                              <th className="hidden @[700px]:table-cell py-2.5 px-3 text-center align-middle whitespace-nowrap">
                                Template
                              </th>
                              <th className="hidden @[540px]:table-cell py-2.5 px-3 text-center align-middle whitespace-nowrap">
                                <SalonSortableHeader
                                  label="Status"
                                  direction={sortState.field === 'status' ? sortState.direction : null}
                                  active={sortState.field === 'status'}
                                  onClick={() => handleToggleSortField('status')}
                                />
                              </th>
                              <th className="hidden @[620px]:table-cell py-2.5 px-3 text-center align-middle whitespace-nowrap">
                                <SalonSortableHeader
                                  label="Delivery"
                                  direction={
                                    sortState.field === 'recipients' ? sortState.direction : null
                                  }
                                  active={sortState.field === 'recipients'}
                                  onClick={() => handleToggleSortField('recipients')}
                                />
                              </th>
                              <th className="hidden @[840px]:table-cell py-2.5 px-3 text-center align-middle whitespace-nowrap">
                                Reads
                              </th>
                              <th className="hidden @[940px]:table-cell py-2.5 px-3 text-center align-middle whitespace-nowrap">
                                <SalonSortableHeader
                                  label="Estimate"
                                  direction={
                                    sortState.field === 'estimatedCost' ? sortState.direction : null
                                  }
                                  active={sortState.field === 'estimatedCost'}
                                  onClick={() => handleToggleSortField('estimatedCost')}
                                />
                              </th>
                              <th className="hidden @[1040px]:table-cell py-2.5 px-3 text-center align-middle whitespace-nowrap">
                                <SalonSortableHeader
                                  label="Scheduled"
                                  direction={
                                    sortState.field === 'scheduledAt' ? sortState.direction : null
                                  }
                                  active={sortState.field === 'scheduledAt'}
                                  onClick={() => handleToggleSortField('scheduledAt')}
                                />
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
                              const isSelected =
                                !isGroupsModalOpen &&
                                selectedCampaignForAnalytics?._id === camp._id;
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
                                  data-salon-selected={isSelected ? 'true' : undefined}
                                  onClick={() => handleToggleInspectCampaign(camp)}
                                  className={`cursor-pointer ${
                                    isSelected ? 'salon-row-selected' : ''
                                  } ${
                                    highlightedCampaignId === camp._id
                                      ? 'salon-atlas-target-ring'
                                      : ''
                                  }`}
                                >
                                  {/* Campaign (+ @container labeled fallbacks when columns merge) */}
                                  <td className="py-2.5 px-3 align-middle text-left">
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
                                        {camp.channelMode === 'ai_voice_broadcast'
                                          ? 'AI Voice Broadcast'
                                          : camp.templateName}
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
                                      {camp.channelMode === 'ai_voice_broadcast'
                                        ? 'AI Voice Script'
                                        : camp.templateName}
                                    </div>
                                    <div className="text-[10px] text-slate-400 dark:text-zinc-500 mt-0.5 uppercase tracking-wide">
                                      {camp.channelMode === 'ai_voice_broadcast'
                                        ? 'Voice Call'
                                        : camp.templateCategory ||
                                          camp.category ||
                                          camp.templateLanguage ||
                                          'Template'}
                                    </div>
                                  </td>

                                  {/* Status */}
                                  <td className="hidden @[540px]:table-cell py-2.5 px-3 align-middle text-center whitespace-nowrap">
                                    <span className={statusMeta.badgeClass}>
                                      {statusMeta.label}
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

                                  {/* Reads */}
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

                                  {/* Actions */}
                                  <td
                                    className="py-2.5 px-3 align-middle text-center whitespace-nowrap"
                                    onClick={(e) => e.stopPropagation()}
                                  >
                                    <div className={SALON_TABLE_ACTION_GROUP_CLASS}>
                                      <SalonViewActionButton
                                        variant="boxed"
                                        isSelected={isSelected}
                                        onClick={() => handleToggleInspectCampaign(camp)}
                                        label={`Inspect ${camp.name}`}
                                        tooltip="Delivery Audit & Telemetry"
                                      />
                                      <RoleGuard allowed={['TENANT_ADMIN', 'SUPER_ADMIN']}>
                                        {isPendingApproval && (
                                          <>
                                            <button
                                              type="button"
                                              disabled={busyActionId === camp._id}
                                              onClick={() => void handleApproveCampaign(camp)}
                                              data-tahoe-tooltip="Approve & Send Campaign"
                                              className="h-7 px-2 rounded-lg border border-teal-700/20 bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-700 text-white text-[11px] font-semibold inline-flex items-center gap-1 transition cursor-pointer disabled:opacity-40 shrink-0"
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
                                              className="h-7 px-2 rounded-lg border border-rose-300/80 dark:border-rose-500/35 bg-white/90 dark:bg-white/[0.05] text-rose-600 dark:text-rose-400 hover:bg-rose-50/90 dark:hover:bg-rose-500/15 text-[11px] font-semibold inline-flex items-center gap-1 transition cursor-pointer disabled:opacity-40 shrink-0"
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
                                            className={getSalonTableIconBtnClass('amber')}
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
                                            className={getSalonTableIconBtnClass('emerald')}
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
                                            className={getSalonTableIconBtnClass('rose')}
                                          >
                                            <X className="w-3.5 h-3.5" />
                                          </button>
                                        )}
                                      </RoleGuard>
                                      <RoleGuard allowed={['AGENT', 'MANAGER', 'TENANT_ADMIN', 'SUPER_ADMIN']}>
                                        <button
                                          type="button"
                                          disabled={busyActionId === camp._id}
                                          onClick={() => void handleCloneCampaign(camp)}
                                          data-tahoe-tooltip="Clone Campaign"
                                          aria-label="Clone Campaign"
                                          className={getSalonTableIconBtnClass('sky')}
                                        >
                                          <Copy className="w-3.5 h-3.5" />
                                        </button>
                                      </RoleGuard>
                                    </div>
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>

                      {/* Mobile Card View (< lg) */}
                      <div
                        className={`${SALON_MOBILE_CARD_GRID_CLASS} flex-1 min-h-0 overflow-y-auto overscroll-contain scrollbar-none p-2 pb-[calc(1rem+env(safe-area-inset-bottom))]`}
                      >
                        {paginatedCampaigns.map((camp) => {
                          const normStatus = normalizeCampaignStatus(camp.status);
                          const statusMeta = CAMPAIGN_STATUS_META[normStatus];
                          const totalRecipients = Number(camp.totalRecipients || 0);
                          const deliveredCount = Number(camp.deliveredCount || 0);
                          const deliveredPct =
                            totalRecipients > 0
                              ? Math.min(100, Math.round((deliveredCount / totalRecipients) * 100))
                              : 0;
                          const estimatedSpend =
                            typeof camp.estimatedCost === 'number' &&
                            Number.isFinite(camp.estimatedCost)
                              ? camp.estimatedCost
                              : 0;
                          const isSelected =
                            !isGroupsModalOpen &&
                            selectedCampaignForAnalytics?._id === camp._id;
                          return (
                            <div
                              key={`mobile-${camp._id}`}
                              data-salon-selected={isSelected ? 'true' : undefined}
                              onClick={() => handleToggleInspectCampaign(camp)}
                              className={`p-3 rounded-2xl salon-tahoe-grid-card space-y-2 cursor-pointer ${
                                isSelected ? 'salon-card-selected' : ''
                              }`}
                            >
                              <div className="flex items-start justify-between gap-2">
                                <div className="min-w-0 flex-1">
                                  <div className="text-xs font-semibold text-slate-900 dark:text-zinc-100 leading-snug break-words">
                                    {camp.name}
                                  </div>
                                  <div className="text-[11px] text-slate-500 dark:text-zinc-400 truncate mt-0.5">
                                    {camp.channelMode === 'ai_voice_broadcast'
                                      ? 'AI Voice Broadcast'
                                      : camp.templateName}
                                  </div>
                                </div>
                                <span className={`shrink-0 ${statusMeta.badgeClass}`}>
                                  {statusMeta.label}
                                </span>
                              </div>
                              <div className="flex items-center justify-between text-[11px] text-slate-600 dark:text-zinc-300 tabular-nums">
                                <span>
                                  {deliveredCount.toLocaleString('en-IN')}/
                                  {totalRecipients.toLocaleString('en-IN')} delivered ({deliveredPct}
                                  %)
                                </span>
                                <span className="font-semibold text-slate-900 dark:text-white">
                                  ₹
                                  {estimatedSpend.toLocaleString('en-IN', {
                                    minimumFractionDigits: 2,
                                    maximumFractionDigits: 2,
                                  })}
                                </span>
                              </div>
                              <div
                                className="pt-2 border-t border-slate-200/70 dark:border-white/[0.08] flex flex-wrap items-center justify-between gap-2"
                                onClick={(e) => e.stopPropagation()}
                              >
                                <span className="text-[10.5px] text-slate-400 dark:text-zinc-500 tabular-nums">
                                  {formatDateTimeShort(camp.scheduledAt)}
                                </span>
                                <div className="inline-flex items-center gap-1">
                                  <SalonViewActionButton
                                    variant="boxed"
                                    isSelected={isSelected}
                                    onClick={() => handleToggleInspectCampaign(camp)}
                                    label={`Inspect ${camp.name}`}
                                  />
                                  <RoleGuard allowed={['AGENT', 'MANAGER', 'TENANT_ADMIN', 'SUPER_ADMIN']}>
                                    <button
                                      type="button"
                                      disabled={busyActionId === camp._id}
                                      onClick={() => void handleCloneCampaign(camp)}
                                      aria-label="Clone Campaign"
                                      className="w-7 h-7 rounded-lg border border-slate-200/85 dark:border-white/[0.12] bg-slate-50/85 dark:bg-white/[0.06] inline-flex items-center justify-center text-slate-600 dark:text-zinc-300 cursor-pointer"
                                    >
                                      <Copy className="w-3.5 h-3.5" />
                                    </button>
                                  </RoleGuard>
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* ── COMPLETE 3-TAB CAMPAIGN INSPECTOR + INLINE EDIT (`SalonSplitInspector` + `SalonPagedForm`) ── */}
              <SalonSplitInspector
                isOpen={Boolean(selectedCampaignForAnalytics) && !isGroupsModalOpen}
                panelKey={selectedCampaignForAnalytics?._id ?? null}
                onClose={() => {
                  setSelectedCampaignForAnalytics(null);
                  setIsEditingCampaign(false);
                }}
                ariaLabel="Campaign Delivery Audit Inspector"
                workspaceId="broadcast-workspace"
                surface="slate"
                size="wide"
                heightClassName="h-full max-h-full"
              >
                {inspectedCampaign && inspectedStatusMeta && (
                  <div className="flex flex-col h-full min-h-0 overflow-hidden select-none">
                    {/* Inspector Header */}
                    <div className="px-4 pt-3.5 pb-2 space-y-2 shrink-0">
                      <div className="flex items-start justify-between gap-2.5">
                        <div className="min-w-0 flex-1">
                          <h2 className="text-[15px] font-bold tracking-tight text-slate-900 dark:text-white leading-snug break-words">
                            {inspectedCampaign.name}
                          </h2>
                          <div className="mt-1 flex items-center gap-2 flex-wrap text-[11px] text-slate-500 dark:text-zinc-400">
                            <span className="break-words">
                              {inspectedCampaign.channelMode === 'ai_voice_broadcast'
                                ? 'AI Voice Broadcast'
                                : inspectedCampaign.templateName}
                            </span>
                            <span className={inspectedStatusMeta.badgeClass}>
                              {inspectedStatusMeta.label}
                            </span>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedCampaignForAnalytics(null);
                            setIsEditingCampaign(false);
                          }}
                          data-tahoe-tooltip="Close Inspector"
                          aria-label="Close Inspector"
                          className="w-7 h-7 rounded-lg inline-flex items-center justify-center text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-900/[0.06] dark:hover:bg-white/10 transition cursor-pointer shrink-0"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>

                      {isEditingCampaign ? (
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="font-semibold text-slate-800 dark:text-zinc-100 inline-flex items-center gap-1.5">
                            <Pencil className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                            <span>Edit Campaign Configuration</span>
                          </span>
                          <button
                            type="button"
                            onClick={() => setIsEditingCampaign(false)}
                            className="text-[11px] font-semibold text-slate-500 hover:text-slate-800 dark:text-zinc-400 dark:hover:text-zinc-200 cursor-pointer"
                          >
                            Back to View
                          </button>
                        </div>
                      ) : (
                        <SalonSegmentedControl<CampaignInspectorTab>
                          layoutId="broadcast-campaign-inspector-tabs"
                          ariaLabel="Campaign inspector view"
                          shape="rect"
                          compact={false}
                          equalWidth={true}
                          className="w-full"
                          buttonClassName="px-1.5 text-[11px]"
                          value={inspectorTab}
                          onChange={setInspectorTab}
                          options={[
                            { value: 'overview', label: 'Overview' },
                            {
                              value: 'recipients',
                              label: `Recipients (${Number(
                                campaignAuditData?.recipients?.length ??
                                  inspectedCampaign.totalRecipients ??
                                  0
                              ).toLocaleString('en-IN')})`,
                            },
                            { value: 'config', label: 'Config & A/B' },
                          ]}
                        />
                      )}
                    </div>

                    {/* Inspector Body */}
                    {isEditingCampaign ? (
                      <SalonPagedForm
                        blocks={buildEditCampaignBlocks()}
                        resetKey={`edit-camp-${inspectedCampaign._id}`}
                        onSubmit={() => {
                          void handleSaveCampaignEdit();
                        }}
                        onCancel={() => setIsEditingCampaign(false)}
                        submitLabel="Save Campaign"
                        submittingLabel="Saving"
                        isSubmitting={isSavingCampaignEdit}
                        submitDisabled={!editCampaignName.trim()}
                        footerClassName="!bg-transparent !border-t-0"
                      />
                    ) : inspectorTab === 'overview' ? (
                      <div
                        className="p-4 flex-1 min-h-0 overflow-y-auto overscroll-contain scrollbar-none space-y-3.5"
                      >
                        {inspectedCampaign.failureReason && (
                          <div className="p-2.5 rounded-xl bg-amber-50/90 dark:bg-amber-500/10 border border-amber-200/85 dark:border-amber-400/25 text-[11px] text-amber-900 dark:text-amber-200 flex items-start gap-2">
                            <AlertCircle className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                            <span className="break-words">{inspectedCampaign.failureReason}</span>
                          </div>
                        )}
                        {inspectedCampaign.rejectedReason && (
                          <div className="p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/25 text-[11px] text-rose-800 dark:text-rose-200 flex items-start gap-2">
                            <AlertCircle className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
                            <span className="break-words">
                              Rejected: {inspectedCampaign.rejectedReason}
                            </span>
                          </div>
                        )}

                        {normalizeCampaignStatus(inspectedCampaign.status) ===
                          'pending_approval' && (
                          <RoleGuard allowed={['TENANT_ADMIN', 'SUPER_ADMIN']}>
                            <div className="p-3 rounded-xl bg-amber-50/85 dark:bg-amber-500/10 border border-amber-200/85 dark:border-amber-400/25 space-y-2.5">
                              <div className="space-y-0.5">
                                <div className="text-xs font-semibold text-amber-950 dark:text-amber-100 flex items-center gap-1.5">
                                  <ShieldCheck className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                                  <span>Pending Admin Approval</span>
                                </div>
                                <p className="text-[11px] text-amber-800/90 dark:text-amber-200/85 leading-snug">
                                  Review audience size and template before dispatching this agent campaign
                                </p>
                              </div>
                              <div className="flex flex-wrap items-center gap-2">
                                <button
                                  type="button"
                                  disabled={busyActionId === inspectedCampaign._id}
                                  onClick={() => void handleApproveCampaign(inspectedCampaign)}
                                  className="h-8 px-3 rounded-xl text-xs font-semibold bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-700 text-white transition cursor-pointer inline-flex items-center gap-1.5 disabled:opacity-45"
                                >
                                  <Check className="w-3.5 h-3.5" />
                                  <span>Approve &amp; Send</span>
                                </button>
                                <button
                                  type="button"
                                  disabled={busyActionId === inspectedCampaign._id}
                                  onClick={(e) => {
                                    setRejectReason('');
                                    setRejectPopoverState({
                                      campaign: inspectedCampaign,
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
                              Delivery &amp; Engagement Funnel
                            </span>
                            {normalizeCampaignStatus(inspectedCampaign.status) === 'running' && (
                              <span className="inline-flex items-center gap-1.5 text-[10.5px] font-medium text-sky-700 dark:text-sky-300">
                                <span className="w-1.5 h-1.5 rounded-full bg-sky-500 animate-pulse" />
                                Live updates every 6s
                              </span>
                            )}
                          </div>
                          <div className="grid grid-cols-2 gap-2">
                            <div className="p-2.5 rounded-xl bg-white/85 dark:bg-white/[0.04] border border-slate-200/75 dark:border-white/10">
                              <div className="text-[11px] font-medium text-slate-500 dark:text-zinc-400">
                                Targeted
                              </div>
                              <div className="text-base font-bold text-slate-900 dark:text-white mt-0.5 tabular-nums">
                                {Number(inspectedCampaign.totalRecipients || 0).toLocaleString('en-IN')}
                              </div>
                            </div>
                            <div className="p-2.5 rounded-xl bg-white/85 dark:bg-white/[0.04] border border-slate-200/75 dark:border-white/10">
                              <div className="text-[11px] font-medium text-slate-500 dark:text-zinc-400">
                                Delivered
                              </div>
                              <div
                                className={`text-base font-bold mt-0.5 tabular-nums ${
                                  Number(inspectedCampaign.deliveredCount || 0) > 0
                                    ? 'text-teal-700 dark:text-teal-400'
                                    : 'text-slate-900 dark:text-white'
                                }`}
                              >
                                {Number(inspectedCampaign.deliveredCount || 0).toLocaleString('en-IN')}
                              </div>
                            </div>
                            <div className="p-2.5 rounded-xl bg-white/85 dark:bg-white/[0.04] border border-slate-200/75 dark:border-white/10">
                              <div className="text-[11px] font-medium text-slate-500 dark:text-zinc-400">
                                Read
                              </div>
                              <div
                                className={`text-base font-bold mt-0.5 tabular-nums ${
                                  Number(inspectedCampaign.readCount || 0) > 0
                                    ? 'text-sky-700 dark:text-sky-400'
                                    : 'text-slate-900 dark:text-white'
                                }`}
                              >
                                {Number(inspectedCampaign.readCount || 0).toLocaleString('en-IN')}
                              </div>
                            </div>
                            <div className="p-2.5 rounded-xl bg-white/85 dark:bg-white/[0.04] border border-slate-200/75 dark:border-white/10">
                              <div className="text-[11px] font-medium text-slate-500 dark:text-zinc-400">
                                Failed
                              </div>
                              <div
                                className={`text-base font-bold mt-0.5 tabular-nums ${
                                  Number(inspectedCampaign.failedCount || 0) > 0
                                    ? 'text-rose-600 dark:text-rose-400'
                                    : 'text-slate-900 dark:text-white'
                                }`}
                              >
                                {Number(inspectedCampaign.failedCount || 0).toLocaleString('en-IN')}
                              </div>
                            </div>
                          </div>

                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 text-[11px] tabular-nums">
                            <div className="px-2 py-1.5 rounded-lg bg-white/75 dark:bg-white/[0.03] border border-slate-200/70 dark:border-white/[0.08]">
                              <div className="text-slate-500 dark:text-zinc-400">Queued</div>
                              <div className="font-semibold text-slate-900 dark:text-white">
                                {Number(inspectedCampaign.queuedCount || 0).toLocaleString('en-IN')}
                              </div>
                            </div>
                            <div className="px-2 py-1.5 rounded-lg bg-white/75 dark:bg-white/[0.03] border border-slate-200/70 dark:border-white/[0.08]">
                              <div className="text-slate-500 dark:text-zinc-400">Replied</div>
                              <div className="font-semibold text-slate-900 dark:text-white">
                                {Number(inspectedCampaign.repliedCount || 0).toLocaleString('en-IN')}
                              </div>
                            </div>
                            <div className="px-2 py-1.5 rounded-lg bg-white/75 dark:bg-white/[0.03] border border-slate-200/70 dark:border-white/[0.08]">
                              <div className="text-slate-500 dark:text-zinc-400">Clicked</div>
                              <div className="font-semibold text-slate-900 dark:text-white">
                                {Number(inspectedCampaign.buttonClickCount || 0).toLocaleString('en-IN')}
                              </div>
                            </div>
                            <div className="px-2 py-1.5 rounded-lg bg-white/75 dark:bg-white/[0.03] border border-slate-200/70 dark:border-white/[0.08]">
                              <div className="text-slate-500 dark:text-zinc-400">Opt-Outs</div>
                              <div className="font-semibold text-rose-600 dark:text-rose-400">
                                {Number(inspectedCampaign.optOutCount || 0).toLocaleString('en-IN')}
                              </div>
                            </div>
                          </div>

                          {inspectedCampaign.liveStats && (
                            <div className="px-2.5 py-2 rounded-xl bg-white/70 dark:bg-white/[0.03] border border-slate-200/70 dark:border-white/[0.08] flex items-center justify-between text-[11px] text-slate-600 dark:text-zinc-300 tabular-nums">
                              <span>
                                Sent:{' '}
                                <strong className="text-slate-900 dark:text-white">
                                  {inspectedCampaign.liveStats.sentCount.toLocaleString('en-IN')}
                                </strong>
                              </span>
                              <span>
                                Pending:{' '}
                                <strong className="text-slate-900 dark:text-white">
                                  {inspectedCampaign.liveStats.pendingCount.toLocaleString('en-IN')}
                                </strong>
                              </span>
                              <span>
                                Failed:{' '}
                                <strong className="text-rose-600 dark:text-rose-400">
                                  {inspectedCampaign.liveStats.failedCount.toLocaleString('en-IN')}
                                </strong>
                              </span>
                            </div>
                          )}
                        </div>

                        {/* Campaign Metadata Summary */}
                        <SalonInspectorOverviewCard title="Campaign Details & Actors">
                          <SalonInspectorKvRow
                            label="Description"
                            value={inspectedCampaign.description || '—'}
                          />
                          <SalonInspectorKvRow
                            label="Channel"
                            value={
                              inspectedCampaign.channelMode === 'ai_voice_broadcast'
                                ? 'AI Voice Broadcast'
                                : 'WhatsApp Template'
                            }
                          />
                          <SalonInspectorKvRow
                            label="Category & Lang"
                            value={`${
                              inspectedCampaign.templateCategory ||
                              inspectedCampaign.category ||
                              'MARKETING'
                            } (${inspectedCampaign.templateLanguage || 'en'})`}
                          />
                          <SalonInspectorKvRow
                            label="Scheduled"
                            value={
                              inspectedCampaign.scheduledAt
                                ? `${formatDateTimeShort(inspectedCampaign.scheduledAt)} (${
                                    inspectedCampaign.timezone || 'Asia/Kolkata'
                                  })`
                                : 'Immediate'
                            }
                            tabular
                          />
                          <SalonInspectorKvRow
                            label="Wallet At Creation"
                            value={
                              typeof inspectedCampaign.walletBalanceAtCreation === 'number'
                                ? `₹${inspectedCampaign.walletBalanceAtCreation.toLocaleString(
                                    'en-IN',
                                    { minimumFractionDigits: 2, maximumFractionDigits: 2 }
                                  )}`
                                : '—'
                            }
                            tabular
                          />
                          <SalonInspectorKvRow
                            label="Created By"
                            value={inspectedCampaign.createdBy || 'System'}
                          />
                          {inspectedCampaign.approvedBy && (
                            <SalonInspectorKvRow
                              label="Approved By"
                              value={`${inspectedCampaign.approvedBy}${
                                inspectedCampaign.approvedAt
                                  ? ` · ${formatDateTimeShort(inspectedCampaign.approvedAt)}`
                                  : ''
                              }`}
                            />
                          )}
                          {inspectedCampaign.rejectedBy && (
                            <SalonInspectorKvRow
                              label="Rejected By"
                              value={`${inspectedCampaign.rejectedBy}${
                                inspectedCampaign.rejectedAt
                                  ? ` · ${formatDateTimeShort(inspectedCampaign.rejectedAt)}`
                                  : ''
                              }`}
                            />
                          )}
                          <SalonInspectorKvRow
                            label="Rejection Reason"
                            value={
                              inspectedCampaign.rejectedReason ? (
                                <span className="font-semibold text-rose-700 dark:text-rose-400">
                                  {inspectedCampaign.rejectedReason}
                                </span>
                              ) : null
                            }
                          />
                        </SalonInspectorOverviewCard>

                        {/* 2. In-Flight Controls */}
                        {(() => {
                          const st = normalizeCampaignStatus(inspectedCampaign.status);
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
                                      disabled={busyActionId === inspectedCampaign._id}
                                      onClick={() => void handleTogglePause(inspectedCampaign)}
                                      className="h-8 px-3 rounded-xl text-xs font-semibold bg-slate-900/[0.06] hover:bg-slate-900/[0.1] dark:bg-white/[0.08] dark:hover:bg-white/[0.14] text-slate-800 dark:text-zinc-100 transition cursor-pointer inline-flex items-center gap-1.5 disabled:opacity-40"
                                    >
                                      <Pause className="w-3.5 h-3.5" />
                                      <span>Pause Dispatch</span>
                                    </button>
                                  )}
                                  {st === 'paused' && (
                                    <button
                                      type="button"
                                      disabled={busyActionId === inspectedCampaign._id}
                                      onClick={() => void handleTogglePause(inspectedCampaign)}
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
                                        campaign: inspectedCampaign,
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
                              Launch follow-ups sliced by read, click &amp; reply state to cut wasted spend
                            </p>
                          </div>

                          {isLoadingRetarget ? (
                            <div className="text-[11px] text-slate-400 py-1.5">
                              Analyzing recipient engagement
                            </div>
                          ) : retargetSegments.length === 0 ? (
                            <div className="text-[11px] text-slate-400 py-1">
                              No retargetable audience data yet
                            </div>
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
                                      onClick={() =>
                                        handleOpenRetargetComposer({ ...seg, label: displayLabel })
                                      }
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
                      </div>
                    ) : inspectorTab === 'recipients' ? (
                      <div
                        className="p-4 flex-1 min-h-0 overflow-y-auto overscroll-contain scrollbar-none space-y-3"
                      >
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

                        {(campaignAuditData?.recipients?.length || 0) >= 500 && (
                          <div className="px-2.5 py-1.5 rounded-xl bg-sky-500/10 border border-sky-500/20 text-[10.5px] text-sky-900 dark:text-sky-200">
                            Showing latest 500 delivery logs inline. Use Export CSV for full audit history.
                          </div>
                        )}

                        <div className="relative flex items-center h-8 rounded-xl salon-tahoe-search-well">
                          <Search className="w-3.5 h-3.5 absolute left-2.5 text-slate-400 dark:text-zinc-400 pointer-events-none" />
                          <input
                            type="text"
                            placeholder="Filter by phone, WAMID, button, or error"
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

                        {/* Quick Audit Status Filter Chips (including Sent & Cancelled) */}
                        <div className="flex items-center gap-1 flex-wrap">
                          {(
                            [
                              { id: 'all', label: 'All' },
                              { id: 'sent', label: 'Sent' },
                              { id: 'delivered', label: 'Delivered' },
                              { id: 'read', label: 'Read' },
                              { id: 'failed', label: 'Failed' },
                              { id: 'pending', label: 'Pending' },
                              { id: 'cancelled', label: 'Cancelled' },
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
                                className={`px-2 py-0.5 rounded-lg text-[10.5px] font-semibold border transition cursor-pointer tabular-nums ${
                                  active
                                    ? 'bg-slate-900/[0.08] dark:bg-white/[0.14] border-slate-300 dark:border-white/25 text-slate-900 dark:text-white'
                                    : 'bg-white/70 dark:bg-white/[0.04] border-slate-200/75 dark:border-white/10 text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white'
                                }`}
                              >
                                {chip.label} ({auditStatusCounts[chip.id].toLocaleString('en-IN')})
                              </button>
                            );
                          })}
                        </div>

                        <div className="rounded-xl salon-tahoe-table-shell overflow-hidden">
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
                              className="max-h-[380px] overflow-y-auto overflow-x-auto scrollbar-none"
                            >
                              <table
                                data-tahoe-grid-table="true"
                                className="w-full text-left text-[11px] border-collapse"
                              >
                                <thead className="sticky top-0 z-10 bg-slate-50/95 dark:bg-[#181920]/95">
                                  <tr className="text-[11px] font-semibold text-slate-500 dark:text-zinc-400">
                                    <th className="py-2 px-2.5 text-center align-middle whitespace-nowrap">
                                      Recipient &amp; Trace
                                    </th>
                                    <th className="py-2 px-2.5 text-center align-middle whitespace-nowrap">
                                      Status
                                    </th>
                                    <th className="py-2 px-2.5 text-center align-middle whitespace-nowrap">
                                      Timeline
                                    </th>
                                  </tr>
                                </thead>
                                <tbody>
                                  {paginatedAuditRecipients.map((r, idx) => {
                                    const badge = formatAuditStatusMeta(r.status);
                                    return (
                                      <tr
                                        key={`${r.phone || 'row'}-${safeAuditPage}-${idx}`}
                                      >
                                        <td className="py-2 px-2.5 align-top text-left">
                                          <div className="font-medium text-slate-800 dark:text-zinc-100 tabular-nums whitespace-nowrap">
                                            {r.phone ? <SalonPhoneInline phone={r.phone} /> : 'Unknown'}
                                          </div>
                                          {r.clickedButtonText && (
                                            <div className="text-[11px] text-slate-700 dark:text-zinc-300 mt-0.5 break-words">
                                              Button: {r.clickedButtonText}
                                            </div>
                                          )}
                                          {r.wamid && (
                                            <div className="text-[10.5px] font-mono text-slate-400 dark:text-zinc-500 mt-0.5 break-all">
                                              {r.wamid}
                                            </div>
                                          )}
                                          {r.error && (
                                            <div className="text-[11px] text-rose-600 dark:text-rose-400 mt-0.5 break-words leading-snug">
                                              {r.error}
                                            </div>
                                          )}
                                        </td>
                                        <td className="py-2 px-2.5 align-top text-center whitespace-nowrap">
                                          <span className={badge.badgeClass}>{badge.label}</span>
                                        </td>
                                        <td className="py-2 px-2.5 align-top text-right text-slate-500 dark:text-zinc-400 tabular-nums whitespace-nowrap text-[11px] space-y-0.5">
                                          <div>{r.timestamp ? formatDateTimeShort(r.timestamp) : '—'}</div>
                                          {r.deliveredAt && (
                                            <div>Del: {formatDateTimeShort(r.deliveredAt)}</div>
                                          )}
                                          {r.readAt && (
                                            <div>Read: {formatDateTimeShort(r.readAt)}</div>
                                          )}
                                          {r.repliedAt && (
                                            <div className="text-emerald-700 dark:text-emerald-300">
                                              Rep: {formatDateTimeShort(r.repliedAt)}
                                            </div>
                                          )}
                                          {r.clickedAt && (
                                            <div className="text-sky-700 dark:text-sky-300">
                                              Clk: {formatDateTimeShort(r.clickedAt)}
                                            </div>
                                          )}
                                        </td>
                                      </tr>
                                    );
                                  })}
                                </tbody>
                              </table>
                            </div>
                          )}

                          {filteredAuditRecipients.length > AUDIT_PAGE_SIZE && (
                            <div className="px-2.5 py-1.5 border-t border-slate-200/75 dark:border-white/10 bg-slate-50/70 dark:bg-white/[0.02] flex items-center justify-between text-[10.5px] text-slate-500 dark:text-zinc-400 tabular-nums">
                              <span>
                                {((safeAuditPage - 1) * AUDIT_PAGE_SIZE + 1).toLocaleString('en-IN')}–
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
                                  onClick={() => setAuditPage((p) => Math.min(totalAuditPages, p + 1))}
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
                    ) : (
                      /* ── TAB 3: COMPLETE CONFIGURATION & A/B EXPERIMENT DETAILS ── */
                      <div
                        className="p-4 flex-1 min-h-0 overflow-y-auto overscroll-contain scrollbar-none space-y-3"
                      >
                        <SalonInspectorOverviewCard title="Template, Media & Channel">
                          <SalonInspectorKvRow
                            label="Template"
                            value={inspectedCampaign.templateName || '—'}
                          />
                          <SalonInspectorKvRow
                            label="Category & Language"
                            value={`${
                              inspectedCampaign.templateCategory ||
                              inspectedCampaign.category ||
                              'MARKETING'
                            } · ${inspectedCampaign.templateLanguage || 'en'}`}
                          />
                          <SalonInspectorKvRow
                            label="Template Variables"
                            value={
                              Array.isArray(inspectedCampaign.templateParams) &&
                              inspectedCampaign.templateParams.length > 0
                                ? inspectedCampaign.templateParams.join(' | ')
                                : 'None'
                            }
                          />
                          <SalonInspectorKvRow
                            label="Media Header URL"
                            value={inspectedCampaign.mediaHeaderUrl || '—'}
                          />
                          <SalonInspectorKvRow
                            label="Channel Mode"
                            value={
                              inspectedCampaign.channelMode === 'ai_voice_broadcast'
                                ? 'AI Voice Broadcast'
                                : 'WhatsApp Template'
                            }
                          />
                          {inspectedCampaign.voiceScript && (
                            <SalonInspectorKvRow
                              label="AI Voice Script"
                              value={inspectedCampaign.voiceScript}
                            />
                          )}
                          <SalonInspectorKvRow
                            label="Sender Routing"
                            value={inspectedCampaign.senderMode || 'single_channel'}
                          />
                          <SalonInspectorKvRow
                            label="Channel Phone ID"
                            value={inspectedCampaign.channelPhoneNumberId || 'Primary Default'}
                          />
                        </SalonInspectorOverviewCard>

                        <SalonInspectorOverviewCard title="Dispatch Pacing & Timeline">
                          <SalonInspectorKvRow
                            label="Rate Limit"
                            value={`${Number(inspectedCampaign.pacing?.ratePerSecond || 80)} msg/sec`}
                            tabular
                          />
                          <SalonInspectorKvRow
                            label="Quiet Hours (9 PM–8 AM)"
                            value={
                              (inspectedCampaign.pacing?.quietHoursEnabled ?? true)
                                ? 'Enabled'
                                : 'Disabled'
                            }
                          />
                          <SalonInspectorKvRow
                            label="Frequency Cap"
                            value={
                              inspectedCampaign.frequencyCapHours
                                ? `${inspectedCampaign.frequencyCapHours}h cooldown`
                                : 'Off'
                            }
                            tabular
                          />
                          <SalonInspectorKvRow
                            label="Timezone"
                            value={inspectedCampaign.timezone || 'Asia/Kolkata'}
                          />
                          <SalonInspectorKvRow
                            label="Scheduled At"
                            value={
                              inspectedCampaign.scheduledAt
                                ? formatDateTimeShort(inspectedCampaign.scheduledAt)
                                : 'Immediate'
                            }
                            tabular
                          />
                          <SalonInspectorKvRow
                            label="Started At"
                            value={
                              inspectedCampaign.startedAt
                                ? formatDateTimeShort(inspectedCampaign.startedAt)
                                : '—'
                            }
                            tabular
                          />
                          <SalonInspectorKvRow
                            label="Completed At"
                            value={
                              inspectedCampaign.completedAt
                                ? formatDateTimeShort(inspectedCampaign.completedAt)
                                : '—'
                            }
                            tabular
                          />
                          <SalonInspectorKvRow
                            label="Created At"
                            value={
                              inspectedCampaign.createdAt
                                ? formatDateTimeShort(inspectedCampaign.createdAt)
                                : '—'
                            }
                            tabular
                          />
                        </SalonInspectorOverviewCard>

                        <SalonInspectorOverviewCard title="A/B Split Test & Attribution">
                          <SalonInspectorKvRow
                            label="A/B Test Status"
                            value={inspectedCampaign.abTest?.enabled ? 'Enabled' : 'Disabled'}
                          />
                          {inspectedCampaign.abTest?.enabled && (
                            <>
                              <SalonInspectorKvRow
                                label="Variant B Template"
                                value={inspectedCampaign.abTest.variantBTemplateName || '—'}
                              />
                              <SalonInspectorKvRow
                                label="Traffic Split / Metric"
                                value={`${inspectedCampaign.abTest.splitPercent ?? 50}% · ${
                                  inspectedCampaign.abTest.metric || 'reply_rate'
                                }`}
                              />
                              <SalonInspectorKvRow
                                label="Winner"
                                value={inspectedCampaign.abTest.winner || 'Evaluating'}
                              />
                              {inspectedCampaign.abTest.stats && (
                                <SalonInspectorKvRow
                                  label="A vs B Reads / Replies"
                                  value={`A: ${
                                    inspectedCampaign.abTest.stats.aReads ?? 0
                                  }/${inspectedCampaign.abTest.stats.aSent ?? 0} sent (${
                                    inspectedCampaign.abTest.stats.aReplies ?? 0
                                  } rep) · B: ${
                                    inspectedCampaign.abTest.stats.bReads ?? 0
                                  }/${inspectedCampaign.abTest.stats.bSent ?? 0} sent (${
                                    inspectedCampaign.abTest.stats.bReplies ?? 0
                                  } rep)`}
                                  tabular
                                />
                              )}
                            </>
                          )}
                          <SalonInspectorKvRow
                            label="Retarget Origin"
                            value={
                              inspectedCampaign.retargetFromCampaignId
                                ? `${inspectedCampaign.retargetFromCampaignId}${
                                    inspectedCampaign.retargetSegment
                                      ? ` (${inspectedCampaign.retargetSegment})`
                                      : ''
                                  }`
                                : 'Direct Campaign'
                            }
                          />
                          <SalonInspectorKvRow
                            label="Vertical Context"
                            value={
                              inspectedCampaign.vertical ||
                              inspectedCampaign.domainContext?.industry ||
                              activeDomain
                            }
                          />
                        </SalonInspectorOverviewCard>

                        <SalonInspectorOverviewCard title="Audience & Segment Filters">
                          <SalonInspectorKvRow
                            label="Broadcast Group"
                            value={
                              inspectedCampaign.broadcastGroupId ||
                              inspectedCampaign.segmentFilters?.broadcastGroupId
                                ? broadcastGroups.find(
                                    (g) =>
                                      g._id ===
                                      (inspectedCampaign.broadcastGroupId ||
                                        inspectedCampaign.segmentFilters?.broadcastGroupId)
                                  )?.name ||
                                  inspectedCampaign.broadcastGroupId ||
                                  inspectedCampaign.segmentFilters?.broadcastGroupId ||
                                  '—'
                                : 'Custom / CSV'
                            }
                          />
                          <SalonInspectorKvRow
                            label="Tags"
                            value={
                              (inspectedCampaign.segmentFilters?.tags || inspectedCampaign.tags || [])
                                .join(', ') || 'All'
                            }
                          />
                          <SalonInspectorKvRow
                            label="Lead Stages"
                            value={
                              (inspectedCampaign.segmentFilters?.leadStages || []).join(', ') || 'All'
                            }
                          />
                          <SalonInspectorKvRow
                            label="Explicit Contacts"
                            value={
                              inspectedCampaign.segmentFilters?.customerIds?.length
                                ? `${inspectedCampaign.segmentFilters.customerIds.length} selected`
                                : 'None'
                            }
                            tabular
                          />
                          <SalonInspectorKvRow
                            label="Dormancy Filter"
                            value={
                              inspectedCampaign.segmentFilters?.lastInteractionBeforeDays
                                ? `${inspectedCampaign.segmentFilters.lastInteractionBeforeDays}+ days inactive`
                                : 'Any activity'
                            }
                          />
                          <SalonInspectorKvRow
                            label="Dynamic Rules"
                            value={
                              inspectedCampaign.segmentFilters?.dynamicRules &&
                              Array.isArray(inspectedCampaign.segmentFilters.dynamicRules.conditions) &&
                              inspectedCampaign.segmentFilters.dynamicRules.conditions.length > 0
                                ? `${inspectedCampaign.segmentFilters.dynamicRules.conditions.length} rules (${
                                    inspectedCampaign.segmentFilters.dynamicRules.logic ||
                                    ('match' in inspectedCampaign.segmentFilters.dynamicRules
                                      ? inspectedCampaign.segmentFilters.dynamicRules.match
                                      : 'AND')
                                  })`
                                : 'None'
                            }
                          />
                          {inspectedCampaign.domainContext?.filters && (
                            <SalonInspectorKvRow
                              label="OS Connectors"
                              value={
                                [
                                  ...(inspectedCampaign.domainContext.filters.dentalTreatments || []),
                                  ...(inspectedCampaign.domainContext.filters.salonServices || []),
                                  ...(inspectedCampaign.domainContext.filters.propertyTags || []),
                                  inspectedCampaign.domainContext.filters.membershipExpiring
                                    ? 'Membership Expiring'
                                    : '',
                                  inspectedCampaign.domainContext.filters.salonMembershipTier
                                    ? `Tier: ${inspectedCampaign.domainContext.filters.salonMembershipTier}`
                                    : '',
                                  inspectedCampaign.domainContext.filters.salonMinSpend
                                    ? `LTV ≥ ₹${inspectedCampaign.domainContext.filters.salonMinSpend}`
                                    : '',
                                  inspectedCampaign.domainContext.filters.salonMinVisits
                                    ? `Visits ≥ ${inspectedCampaign.domainContext.filters.salonMinVisits}`
                                    : '',
                                  inspectedCampaign.domainContext.filters.salonLastVisitDays
                                    ? `Last Visit ${inspectedCampaign.domainContext.filters.salonLastVisitDays}d+`
                                    : '',
                                  inspectedCampaign.domainContext.filters.hasPendingBalance
                                    ? 'Pending Balance'
                                    : '',
                                  inspectedCampaign.domainContext.filters.budgetTier || '',
                                ]
                                  .filter(Boolean)
                                  .join(', ') || 'None'
                              }
                            />
                          )}
                        </SalonInspectorOverviewCard>
                      </div>
                    )}

                    {/* Inspector Footer */}
                    {!isEditingCampaign && (
                      <div className="px-4 py-3 pb-3 sm:pb-4 lg:pb-3 flex items-center justify-between gap-2 text-xs shrink-0 !bg-transparent !border-t-0">
                        <span className="text-slate-500 dark:text-zinc-400 tabular-nums whitespace-nowrap">
                          Est. ₹
                          {Number(inspectedCampaign.estimatedCost || 0).toLocaleString('en-IN', {
                            minimumFractionDigits: 2,
                            maximumFractionDigits: 2,
                          })}
                        </span>
                        {canEditInspectedCampaign && (
                          <RoleGuard allowed={['TENANT_ADMIN', 'SUPER_ADMIN']}>
                            <button
                              type="button"
                              onClick={handleStartEditCampaign}
                              className="h-8 px-3 rounded-xl text-xs font-semibold salon-tahoe-control-pill text-slate-700 dark:text-zinc-200 inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                              <span>Edit Campaign</span>
                            </button>
                          </RoleGuard>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </SalonSplitInspector>

              {renderGroupsSplitInspector('pipeline')}
            </div>
          </div>
        ) : (
          /* ══════════════════════════════════════════════════════════════════
             VIEW MODE 2: @CONTAINER SPLIT-PANE BROADCAST CAMPAIGN STUDIO
             ══════════════════════════════════════════════════════════════════ */
          <div className="relative flex-1 min-h-0 flex items-stretch overflow-hidden min-w-0 px-3 sm:px-5 pt-3 pb-24 lg:pb-3">
            <div className="flex-1 min-w-0 min-h-0 overflow-y-auto @[920px]:overflow-hidden">
            <div className="min-h-full @[920px]:h-full min-h-0 grid grid-cols-1 @[920px]:grid-cols-[1.15fr_390px] gap-3">
              {/* ── LEFT PANE: COMPOSER & ADAPTIVE TARGETING ── */}
              <form
                onSubmit={handleLaunchBroadcast}
                className="rounded-2xl salon-tahoe-table-shell flex flex-col min-h-0 overflow-hidden"
              >
                <div
                  className="flex-1 min-h-0 p-4 sm:p-5 overflow-y-auto overscroll-contain scrollbar-none space-y-5"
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

                    <div>
                      <label
                        htmlFor="broadcast-campaign-description"
                        className="block text-[11px] font-medium text-slate-500 dark:text-zinc-400 mb-1"
                      >
                        Campaign Description (Optional)
                      </label>
                      <input
                        id="broadcast-campaign-description"
                        type="text"
                        placeholder="Brief internal note on offer, recall target, or audience"
                        value={campaignDescription}
                        onChange={(e) => setCampaignDescription(e.target.value)}
                        className={INPUT_CLASS}
                      />
                    </div>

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
                                  {salonBroadcastSlotsMap.get(varNum)
                                    ? `${salonBroadcastSlotsMap.get(varNum)!.label} {{${varNum}}}`
                                    : `Variable {{${varNum}}}`}
                                </span>
                                <span className="text-[10.5px] text-slate-400 dark:text-zinc-500">
                                  {mapping.source === 'custom'
                                    ? 'Pre-filled workspace value'
                                    : 'Substituted per recipient'}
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
                                onValueChange={(val) => {
                                  setActiveSalonPreset(null);
                                  setSelectedBroadcastGroupId(val);
                                }}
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
                                      onClick={() => {
                                        setActiveSalonPreset(null);
                                        setSelectedBroadcastGroupId('');
                                      }}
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
                                          setActiveSalonPreset(null);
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

                            {/* Contact Lead Stages */}
                            <div>
                              <label className="block text-[11px] font-medium text-slate-500 dark:text-zinc-400 mb-1.5">
                                Filter by Lead Stage
                              </label>
                              <div className="flex flex-wrap gap-1.5">
                                {LEAD_STAGE_OPTIONS.map((stage) => {
                                  const isSelected = targetLeadStages.includes(stage.value);
                                  return (
                                    <button
                                      key={stage.value}
                                      type="button"
                                      onClick={() => {
                                        setActiveSalonPreset(null);
                                        setTargetLeadStages((prev) =>
                                          isSelected
                                            ? prev.filter((item) => item !== stage.value)
                                            : [...prev, stage.value]
                                        );
                                      }}
                                      className={`px-2.5 py-1 rounded-lg text-xs border transition cursor-pointer ${
                                        isSelected
                                          ? 'bg-teal-700 border-teal-700 dark:bg-teal-600 dark:border-teal-600 text-white font-semibold'
                                          : 'bg-white/90 dark:bg-[#14161c] border-slate-200/85 dark:border-white/12 text-slate-700 dark:text-zinc-300 hover:border-slate-300 dark:hover:border-white/25'
                                      }`}
                                    >
                                      {stage.label}
                                    </button>
                                  );
                                })}
                              </div>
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
                                onChange={(e) => {
                                  setActiveSalonPreset(null);
                                  setTargetInactiveDays(e.target.value);
                                }}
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
                                      onChange={(e) => {
                                        setActiveSalonPreset(null);
                                        setSalonServices(e.target.value ? [e.target.value] : []);
                                      }}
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
                                  <div className="flex flex-col justify-end">
                                    <label className="block text-[10.5px] font-medium text-slate-500 dark:text-zinc-400 mb-1">
                                      Membership Tier
                                    </label>
                                    <SalonSelect
                                      value={salonMembershipTier}
                                      onChange={(e) => {
                                        setActiveSalonPreset(null);
                                        setSalonMembershipTier(e.target.value);
                                      }}
                                      hoverHighlightTone="default"
                                      aria-label="Salon membership tier filter"
                                      className={SELECT_CLASS}
                                    >
                                      <option value="">All Membership Tiers</option>
                                      <option value="Bronze">Bronze</option>
                                      <option value="Silver">Silver</option>
                                      <option value="Gold">Gold</option>
                                      <option value="Platinum">Platinum</option>
                                    </SalonSelect>
                                  </div>
                                  <div className="flex flex-col justify-end">
                                    <label
                                      htmlFor="broadcast-salon-min-ltv"
                                      className="block text-[10.5px] font-medium text-slate-500 dark:text-zinc-400 mb-1"
                                    >
                                      Minimum LTV Spend (₹)
                                    </label>
                                    <input
                                      id="broadcast-salon-min-ltv"
                                      type="number"
                                      min={0}
                                      placeholder="e.g. 10000"
                                      value={salonMinSpend}
                                      onChange={(e) => {
                                        setActiveSalonPreset(null);
                                        setSalonMinSpend(e.target.value);
                                      }}
                                      className={`${INPUT_CLASS} tabular-nums`}
                                    />
                                  </div>
                                  <div className="flex flex-col justify-end">
                                    <label
                                      htmlFor="broadcast-salon-min-visits"
                                      className="block text-[10.5px] font-medium text-slate-500 dark:text-zinc-400 mb-1"
                                    >
                                      Minimum Visits
                                    </label>
                                    <input
                                      id="broadcast-salon-min-visits"
                                      type="number"
                                      min={0}
                                      placeholder="e.g. 3"
                                      value={salonMinVisits}
                                      onChange={(e) => {
                                        setActiveSalonPreset(null);
                                        setSalonMinVisits(e.target.value);
                                      }}
                                      className={`${INPUT_CLASS} tabular-nums`}
                                    />
                                  </div>
                                  <div className="flex flex-col justify-end">
                                    <label
                                      htmlFor="broadcast-salon-last-visit"
                                      className="block text-[10.5px] font-medium text-slate-500 dark:text-zinc-400 mb-1"
                                    >
                                      Last Visit (Days+ Ago)
                                    </label>
                                    <input
                                      id="broadcast-salon-last-visit"
                                      type="number"
                                      min={1}
                                      placeholder="e.g. 45"
                                      value={salonLastVisitDays}
                                      onChange={(e) => {
                                        setActiveSalonPreset(null);
                                        setSalonLastVisitDays(e.target.value);
                                      }}
                                      className={`${INPUT_CLASS} tabular-nums`}
                                    />
                                  </div>
                                  <div className="pb-1">
                                    <TahoeSwitchRow
                                      checked={membershipExpiring}
                                      onChange={(next) => {
                                        setActiveSalonPreset(null);
                                        setMembershipExpiring(next);
                                      }}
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
                          <option value="15">15 msg/sec (CoEx Cap)</option>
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
                        onChange={(next) => {
                          setActiveSalonPreset(null);
                          setDynamicSegment(next);
                        }}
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
                        <div className="p-3 rounded-xl salon-tahoe-inset-well space-y-2.5">
                          <div className="flex items-center justify-between gap-2 flex-wrap">
                            <span className="text-[11px] font-medium text-slate-500 dark:text-zinc-400">
                              Broadcast Schedule ({campaignTimezone})
                            </span>
                          </div>
                          <div>
                            <label className="block text-[10.5px] font-medium text-slate-500 dark:text-zinc-400 mb-1">
                              Timezone
                            </label>
                            <SalonSelect
                              value={campaignTimezone}
                              onValueChange={setCampaignTimezone}
                              hoverHighlightTone="default"
                              aria-label="Broadcast schedule timezone"
                              className={SELECT_CLASS}
                            >
                              {TIMEZONE_OPTIONS.map((tz) => (
                                <option key={tz.value} value={tz.value}>
                                  {tz.label}
                                </option>
                              ))}
                            </SalonSelect>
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
                <div className="px-4 sm:px-5 py-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] border-t border-slate-200/75 dark:border-white/10 flex flex-wrap items-center justify-between gap-2.5 sm:gap-3 shrink-0 bg-white/60 dark:bg-[#14151a]/70">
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
                      (channelMode === 'ai_voice_broadcast'
                        ? !voiceScript.trim()
                        : !selectedTemplateName) ||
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
                className="rounded-2xl salon-tahoe-table-shell p-4 flex flex-col justify-between gap-4 @[920px]:min-h-0 @[920px]:overflow-y-auto overscroll-contain scrollbar-none"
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

                    {(audienceCount !== null || optOutExcluded > 0) && (
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="text-slate-500 dark:text-zinc-400">
                          Opted-out Excluded
                        </span>
                        <span
                          className={`font-medium ${
                            optOutExcluded > 0
                              ? 'text-amber-700 dark:text-amber-300'
                              : 'text-slate-600 dark:text-zinc-300'
                          }`}
                        >
                          {optOutExcluded.toLocaleString('en-IN')} excluded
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
                    Dispatch guard paces traffic at <strong>{pacingRate} msg/sec</strong>
                    {quietHoursEnabled
                      ? ' and enforces quiet hours (10 PM–8 AM IST) prior to dispatch'
                      : ' for compliant Meta throughput'}
                  </span>
                </div>
              </div>
            </div>
            </div>
            {renderGroupsSplitInspector('composer')}
          </div>
        )}
      </div>
    </MotionConfig>
  );
};
