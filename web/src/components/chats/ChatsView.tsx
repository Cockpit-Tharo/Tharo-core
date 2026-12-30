'use client';

import React, { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { Customer, Message, Tenant, MetaTemplate, WhatsAppGroup } from '@/types';
import { apiClient, getVerifiedUserRole } from '@/lib/api';
import { sanitizeHref } from '@/lib/sanitizeUrl';
import { useBranch } from '@/context/BranchContext';
import { TahoeDelegatedTooltips } from '@/components/shared/TahoeHoverPill';
import { TahoeAnchoredPopover } from '@/components/shared/TahoeAnchoredPopover';
import { SalonSegmentedControl } from '@/components/salon/shared/SalonSegmentedControl';
import { SalonSelect } from '@/components/salon/shared/SalonSelect';
import { SalonDatePicker } from '@/components/salon/shared/SalonDatePicker';
import { SalonTimePicker } from '@/components/salon/shared/SalonTimePicker';
import { emitWorkspaceAction } from '@/components/suggestions/useSuggestionsEngine';
import { getVerticalWhatsAppProfile } from './verticalWhatsAppPresets';
import styles from './ChatsView.module.css';
import {
  Search,
  Check,
  CheckCheck,
  Lock,
  Send,
  FileText,
  MousePointerClick,
  FileSpreadsheet,
  AlertTriangle,
  Clock,
  Sparkles,
  Bot,
  User,
  Phone,
  PhoneCall,
  Volume2,
  Info,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ArrowLeft,
  Plus,
  X,
  Calendar,
  MoreVertical,
  Pencil,
  Trash2,
  UserX,
  Ban,
  ShieldCheck,
  CornerUpLeft,
  Copy,
  Forward,
  CheckSquare,
  Smile,
  ThumbsUp,
  Heart,
  Frown,
  Hand,
  Pin,
  Archive,
  RotateCcw,
  Download,
  Mic,
  MessageSquare,
  Mail,
  MailOpen,
  Users,
  Link2,
  ClipboardList,
  Loader2,
  Paperclip,
  UserPlus,
  MapPin,
  Bookmark,
  Tag,
  ExternalLink,
  Eye,
  LocateFixed,
  Wand2,
  AlarmClock,
  ShoppingBag,
  Layers,
  Smartphone
} from 'lucide-react';
import { SnippetsModal, SnippetItem, SnippetMediaType } from './SnippetsModal';
import { QuickButtonsModal } from './QuickButtonsModal';
import { WhatsAppFlowsModal } from './WhatsAppFlowsModal';
import { PdfModal } from './PdfModal';
import { CustomerDrawer } from './CustomerDrawer';
import { DispatchTemplateForm, DispatchTemplateModal } from '../templates/DispatchTemplateModal';
import { WhatsAppEmojiPicker } from './WhatsAppEmojiPicker';
import { CreateGroupModal } from './CreateGroupModal';
import { CallCustomerModal } from './CallCustomerModal';
import { EditProfileModal } from './EditProfileModal';
import { ConfirmActionModal } from './ConfirmActionModal';
import { ForwardMessageModal } from './ForwardMessageModal';
import { InteractiveComposerModal, InteractiveDispatchPayload } from './InteractiveComposerModal';
import { RoleGuard } from '../auth/RoleGuard';
import {
  ChatHeaderAssignmentControls,
  getAgentInitials,
  resolveAssigneeObject,
  TeamAgentOption,
} from './ChatAssignmentControls';

type PolishTone = 'professional' | 'friendly' | 'concise' | 'fix_grammar';

let optimisticMessageSequence = 0;
function nextOptimisticMessageId(): string {
  optimisticMessageSequence += 1;
  return `temp_${Date.now()}_${optimisticMessageSequence}`;
}

interface LocationPayload {
  latitude: number;
  longitude: number;
  name?: string;
  address?: string;
}

type ChatMessage = Omit<Message, 'messageType'> & {
  messageType: Message['messageType'] | 'location';
  location?: LocationPayload;
};

interface SavedInboxViewFilters {
  selectedQueue?: string;
  selectedLabel?: string;
  ownershipFilter?: 'all' | 'me' | 'unassigned';
  selectedAgentFilter?: string;
  selectedChannelPhoneId?: string;
  searchQuery?: string;
}

interface SavedInboxView {
  _id: string;
  name: string;
  filters?: SavedInboxViewFilters;
  isShared?: boolean;
  createdBy?: string;
}

interface UnmaskedMessageState {
  content?: string;
  transcription?: string | null;
}

interface UnmaskedCustomerState {
  phone?: string;
  email?: string | null;
  customFields?: Record<string, string>;
}

interface ExportAppointmentItem {
  date?: string;
  serviceName?: string;
  status?: string;
  staffName?: string;
  price?: number;
}

interface ExportInvoiceItem {
  date?: string;
  invoiceId?: string;
  amount?: number;
  status?: string;
  paymentMethod?: string;
  itemsSummary?: string;
}

interface ExportDossierAnalytics {
  ltvFormatted?: string;
  ltvSource?: string;
  loyaltyAndProfile?: {
    preferredStaff?: string;
    segment?: string;
    membershipTier?: string;
    loyaltyPoints?: number;
    walletBalance?: number;
    activePackages?: string[];
    allergiesOrAlerts?: string;
    treatmentNotes?: string;
    totalVisits?: number;
    formsCount?: number;
    signedFormsCount?: number;
    waitlistSummary?: string;
    waitlistCount?: number;
  };
  appointments?: {
    total?: number;
    completed?: number;
    upcoming?: number;
    cancelledOrNoShow?: number;
    lastAppointmentAt?: string;
    lastService?: string;
    nextAppointmentAt?: string;
    recent?: ExportAppointmentItem[];
  };
  billing?: {
    invoicesCount?: number;
    paidCount?: number;
    totalPaidAmount?: number;
    pendingCount?: number;
    pendingDueAmount?: number;
    preferredPaymentMethod?: string;
    lastPaymentAt?: string;
    recent?: ExportInvoiceItem[];
  };
}

interface ExportCallItem {
  createdAt?: string;
  mode?: string;
  outcome?: string;
  status?: string;
  durationSeconds?: number;
  sentiment?: string;
  summary?: string;
  transcript?: string;
}

interface ExportCustomerProfile {
  _id?: string;
  name?: string;
  whatsappName?: string;
  phone?: string;
  email?: string;
  chatStatus?: string;
  leadStage?: string;
  chatQueue?: string;
  tags?: string[];
  createdAt?: string;
  lastInteraction?: string;
  customFields?: Record<string, string>;
  lastMessagePreview?: { content?: string } | null;
}

interface ScheduledMessageJob {
  _id: string;
  scheduledAt: string;
  payload?: { customText?: string; reminderText?: string };
  jobType: string;
}

interface GroupSummaryData {
  overview?: string;
  topics?: Array<{ title: string; summary: string }>;
  actionItems?: string[];
  activeParticipants?: Array<{ name: string; phone?: string; messageCount: number }>;
  messageCount?: number;
  timeframeDays?: number;
}

const nowEpochMs = (): number => Date.now();

function extractR2KeyFromMedia(mediaUrl?: string | null, r2Key?: string | null): string | null {
  if (r2Key && typeof r2Key === 'string' && r2Key.trim().startsWith('tenants/')) {
    return r2Key.trim();
  }
  if (!mediaUrl || typeof mediaUrl !== 'string') return null;
  const trimmed = mediaUrl.trim();
  if (trimmed.startsWith('tenants/')) return trimmed;
  if (/^https?:\/\/[^/]+\/tenants\//i.test(trimmed) && !/[?&]X-Amz-Signature=/i.test(trimmed)) {
    const match = trimmed.match(/^https?:\/\/[^/]+\/(tenants\/[^?#]+)/i);
    if (match?.[1]) return match[1];
  }
  return null;
}

function hasMaskedPiiValue(val: unknown): boolean {
  return typeof val === 'string' && (val.includes('••••') || val.includes('[MASKED'));
}

function getErrorMessage(err: unknown, fallback: string): string {
  if (err instanceof Error && err.message.trim()) return err.message;
  return fallback;
}

function isCreditExhaustedError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const typed = err as { status?: number; code?: string };
  return typed.status === 402 || typed.code === 'PIPO_CREDITS_EXHAUSTED';
}

function parseLocationFallback(content?: string): LocationPayload | null {
  if (!content) return null;
  const match = content.match(/(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)/);
  if (!match) return null;
  const lat = Number(match[1]);
  const lng = Number(match[2]);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  return { latitude: lat, longitude: lng };
}

const REACTION_OPTIONS = [
  { id: 'like', label: 'Like', Icon: ThumbsUp, color: 'text-amber-500 fill-amber-500' },
  { id: 'love', label: 'Love', Icon: Heart, color: 'text-rose-500 fill-rose-500' },
  { id: 'laugh', label: 'Laugh', Icon: Smile, color: 'text-amber-500' },
  { id: 'wow', label: 'Surprised', Icon: Sparkles, color: 'text-amber-500' },
  { id: 'sad', label: 'Sad', Icon: Frown, color: 'text-blue-500' },
  { id: 'pray', label: 'Thanks', Icon: Hand, color: 'text-amber-500' },
];

const renderReactionIcon = (reactionId: string, className = 'w-3 h-3') => {
  const opt = REACTION_OPTIONS.find(o => o.id === reactionId);
  if (!opt) return null;
  const { Icon, color } = opt;
  return <Icon className={`${className} ${color}`} />;
};

interface ChatsViewProps {
  tenant: Tenant | null;
  activeCustomer: Customer | null;
  onSelectCustomer: (customer: Customer | null) => void;
  onRefreshWallet: () => void;
  onOpenTemplates: () => void;
  onOpenCalendar?: () => void;
  isDarkMode?: boolean;
  /** Forces phone-style single-column drill-down inside the desktop right companion drawer */
  compactDrawerMode?: boolean;
  /** Optional initial search prefill when opening the side drawer for a salon client */
  initialSearchQuery?: string;
  /** Optional callback to jump straight to Contacts when inbox/search is empty */
  onOpenContacts?: () => void;
}

function buildZonedIsoDateTime(dateStr: string, timeStr: string, timeZone: string): string {
  const safeTime = timeStr && /^\d{2}:\d{2}$/.test(timeStr) ? timeStr : '10:00';
  const [year, month, day] = dateStr.split('-').map(Number);
  const [hour, minute] = safeTime.split(':').map(Number);
  if (!year || !month || !day || Number.isNaN(hour) || Number.isNaN(minute)) {
    return `${dateStr}T${safeTime}:00+05:30`;
  }

  const computeOffsetMinutes = (tz: string): number => {
    const formatter = new Intl.DateTimeFormat('en-US', {
      timeZone: tz,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    });
    const getWallUtcMs = (utcMs: number) => {
      const parts = formatter.formatToParts(new Date(utcMs));
      const val = (type: string) => Number(parts.find((p) => p.type === type)?.value || 0);
      const h = val('hour') === 24 ? 0 : val('hour');
      return Date.UTC(val('year'), val('month') - 1, val('day'), h, val('minute'), val('second'));
    };
    const utcGuess = Date.UTC(year, month - 1, day, hour, minute, 0);
    const initialOffsetMin = Math.round((getWallUtcMs(utcGuess) - utcGuess) / 60000);
    const targetUtc = utcGuess - initialOffsetMin * 60000;
    return Math.round((getWallUtcMs(targetUtc) - targetUtc) / 60000);
  };

  let offsetMinutes = 330;
  try {
    offsetMinutes = computeOffsetMinutes(timeZone || 'Asia/Kolkata');
  } catch {
    try {
      offsetMinutes = computeOffsetMinutes('Asia/Kolkata');
    } catch {
      offsetMinutes = 330;
    }
  }

  const sign = offsetMinutes >= 0 ? '+' : '-';
  const abs = Math.abs(offsetMinutes);
  const offH = String(Math.floor(abs / 60)).padStart(2, '0');
  const offM = String(abs % 60).padStart(2, '0');
  return `${dateStr}T${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}:00${sign}${offH}:${offM}`;
}

export const ChatsView: React.FC<ChatsViewProps> = ({
  tenant,
  activeCustomer,
  onSelectCustomer,
  onRefreshWallet,
  onOpenCalendar,
  isDarkMode,
  compactDrawerMode = false,
  initialSearchQuery,
  onOpenContacts,
}) => {
  const { activeVertical, currentBranch, selectedBranchId } = useBranch();
  const verticalProfile = getVerticalWhatsAppProfile(activeVertical || tenant?.vertical);
  const isSalonChatWallpaper = verticalProfile.vertical === 'salon';
  const isSalonInbox = verticalProfile.vertical === 'salon';
  const [observedDark, setObservedDark] = useState<boolean>(() =>
    typeof document !== 'undefined' ? document.documentElement.classList.contains('dark') : false
  );
  useEffect(() => {
    if (isDarkMode !== undefined || typeof document === 'undefined') return;
    const syncDark = () => setObservedDark(document.documentElement.classList.contains('dark'));
    const observer = new MutationObserver(syncDark);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    return () => observer.disconnect();
  }, [isDarkMode]);
  const isDark = isDarkMode !== undefined ? isDarkMode : observedDark;

  const [listScrollTop, setListScrollTop] = useState(false);
  const [listScrollBottom, setListScrollBottom] = useState(false);
  const [msgScrollTop, setMsgScrollTop] = useState(false);
  const [msgScrollBottom, setMsgScrollBottom] = useState(false);

  const [customers, setCustomers] = useState<Customer[]>([]);
  const [messages, setMessages] = useState<Message[]>([]);
  const [selectedQueue, setSelectedQueue] = useState<string>('all');
  const effectiveQueue =
    isSalonInbox && ['urgent', 'sla', 'snoozed', 'groups'].includes(selectedQueue)
      ? 'all'
      : selectedQueue;
  const [selectedSourceChannel, setSelectedSourceChannel] = useState<string>('all');
  const hasNonWhatsappChannels =
    selectedSourceChannel !== 'all' ||
    customers.some((c) => c.sourceChannel && c.sourceChannel !== 'whatsapp');
  const [selectedLabel, setSelectedLabel] = useState<string>('all');
  const [availableLabels, setAvailableLabels] = useState<{ name: string; count?: number }[]>([]);
  const [ownershipFilter, setOwnershipFilter] = useState<'all' | 'me' | 'unassigned'>('all');
  const [selectedAgentFilter, setSelectedAgentFilter] = useState<string>('all');
  const [selectedChannelPhoneId, setSelectedChannelPhoneId] = useState<string>(() => {
    const chs = tenant?.channels || [];
    if (chs.length > 1) {
      const def = chs.find((c) => c.isDefault) || chs[0];
      return def?.phoneNumberId || def?.channelId || 'all';
    }
    return 'all';
  });
  const [replyChannelId, setReplyChannelId] = useState<string>('auto');
  const [teamAgents, setTeamAgents] = useState<TeamAgentOption[]>([]);
  const [currentAgent, setCurrentAgent] = useState<TeamAgentOption | null>(null);
  const [agentDirectoryLoaded, setAgentDirectoryLoaded] = useState(false);
  const [liveChannelHealthMap, setLiveChannelHealthMap] = useState<
    Record<
      string,
      {
        healthStatus?: 'active' | 'needs_reauth' | 'disconnected';
        status?: string;
        circuitBreakerReason?: string;
        lastAppActivityAt?: string;
      }
    >
  >({});

  const storedRoleUpper = getVerifiedUserRole();
  const storedUserId =
    typeof window !== 'undefined' ? String(localStorage.getItem('tharo_user_id') || '') : '';
  const effectiveRoleUpper = currentAgent?.role || storedRoleUpper;
  const isAdminInboxUser =
    effectiveRoleUpper === 'SUPER_ADMIN' ||
    effectiveRoleUpper === 'TENANT_ADMIN' ||
    currentAgent?.membershipRole === 'owner';
  const meAgentId = String(currentAgent?.id || currentAgent?._id || storedUserId || '');

  const visibleTenantChannels = (() => {
    const allChannels = (tenant?.channels || []).map((ch) => {
      const key = ch.phoneNumberId || ch.channelId;
      const patch = key ? liveChannelHealthMap[key] : undefined;
      return patch ? { ...ch, ...patch } : ch;
    });
    if (isAdminInboxUser) return allChannels;
    return allChannels.filter((ch) =>
      Boolean(
        (meAgentId && ch.assignedAgentId && String(ch.assignedAgentId) === meAgentId) ||
          (currentAgent?.assignedChannelId &&
            (ch.channelId === currentAgent.assignedChannelId ||
              ch.phoneNumberId === currentAgent.assignedChannelId)) ||
          (Array.isArray(currentAgent?.assignedChannelIds) &&
            (currentAgent.assignedChannelIds.includes(ch.channelId) ||
              (ch.phoneNumberId && currentAgent.assignedChannelIds.includes(ch.phoneNumberId))))
      )
    );
  })();

  const effectiveInboxVisibilityMode = (() => {
    if (isAdminInboxUser) return 'all_team' as const;
    const override = currentAgent?.chatVisibilityOverride;
    if (override && override !== 'inherit') return override;
    const baseMode = tenant?.settings?.chatVisibilityMode || 'all_team';
    if (
      currentAgent?.membershipRole === 'sales_rep' ||
      currentAgent?.membershipRole === 'event_host' ||
      (baseMode === 'all_team' && visibleTenantChannels.length > 0)
    ) {
      return 'channel_only' as const;
    }
    return baseMode;
  })();

  const canFilterAllOwners =
    isAdminInboxUser || effectiveInboxVisibilityMode === 'all_team';

  const leadAssignmentEnabled = Boolean(tenant?.settings?.leadAssignmentEnabled);
  const multiNumberEnabled =
    Boolean(tenant?.settings?.multiNumberEnabled) || (tenant?.channels?.length || 0) > 1;
  const hasBranchChannelSwitcher = visibleTenantChannels.length > 1;
  const activeBranchIdForMatch = String(
    currentBranch?.branchId || currentBranch?.id || selectedBranchId || ''
  );
  const activeBranchChannel = hasBranchChannelSwitcher
    ? visibleTenantChannels.find(
        (ch) => (ch.phoneNumberId || ch.channelId) === selectedChannelPhoneId
      ) ||
      visibleTenantChannels.find(
        (ch) => ch.branchId && activeBranchIdForMatch && ch.branchId === activeBranchIdForMatch
      ) ||
      visibleTenantChannels.find((ch) => ch.isDefault) ||
      visibleTenantChannels[0]
    : visibleTenantChannels[0] || null;
  const activeChannelKey = hasBranchChannelSwitcher
    ? activeBranchChannel?.phoneNumberId || activeBranchChannel?.channelId || 'all'
    : 'all';

  const resolveOutboundChannelId = (cust?: Customer | null): string | undefined => {
    if (multiNumberEnabled && replyChannelId !== 'auto') return replyChannelId;
    if (
      cust &&
      !cust.lastChannelPhoneNumberId &&
      hasBranchChannelSwitcher &&
      activeBranchChannel?.channelId
    ) {
      return activeBranchChannel.channelId;
    }
    return undefined;
  };

  useEffect(() => {
    if (hasBranchChannelSwitcher && selectedChannelPhoneId !== activeChannelKey) {
      queueMicrotask(() => {
        setSelectedChannelPhoneId(activeChannelKey);
      });
    } else if (!hasBranchChannelSwitcher && selectedChannelPhoneId !== 'all') {
      queueMicrotask(() => {
        setSelectedChannelPhoneId('all');
      });
    }
  }, [hasBranchChannelSwitcher, activeChannelKey, selectedChannelPhoneId]);
  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [searchMessagesEnabled, setSearchMessagesEnabled] = useState(true);
  const [tenantTimezone, setTenantTimezone] = useState<string>(
    () =>
      (tenant?.settings as { businessHours?: { timezone?: string } } | undefined)?.businessHours
        ?.timezone || 'Asia/Kolkata'
  );
  const [inputText, setInputText] = useState('');
  const [isInternalNote, setIsInternalNote] = useState(false);
  const [isLoadingCustomers, setIsLoadingCustomers] = useState(false);
  const [isLoadingMessages, setIsLoadingMessages] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);

  // AI Co-Pilot Magic Replies, Location Pin, Draft Polish & 1:1 Scheduled Sends
  const [magicReplyBtnEl, setMagicReplyBtnEl] = useState<HTMLButtonElement | null>(null);
  const [scheduleSendBtnEl, setScheduleSendBtnEl] = useState<HTMLButtonElement | null>(null);
  const [locationBtnEl, setLocationBtnEl] = useState<HTMLButtonElement | null>(null);
  const [mobileToolsBtnEl, setMobileToolsBtnEl] = useState<HTMLButtonElement | null>(null);
  const [isMobileToolsOpen, setIsMobileToolsOpen] = useState(false);
  const [viewsBtnEl, setViewsBtnEl] = useState<HTMLButtonElement | null>(null);
  const noteTextareaRef = useRef<HTMLTextAreaElement>(null);
  const focusScrollTimersRef = useRef<number[]>([]);
  const lastTypingSentRef = useRef<{ customerId: string; sentAt: number } | null>(null);
  const [nowMs, setNowMs] = useState<number>(() => nowEpochMs());

  // Saved Custom Inbox Views
  const [savedViews, setSavedViews] = useState<SavedInboxView[]>([]);
  const [isLoadingViews, setIsLoadingViews] = useState(false);
  const [isViewsMenuOpen, setIsViewsMenuOpen] = useState(false);
  const [newViewName, setNewViewName] = useState('');
  const [newViewShared, setNewViewShared] = useState(false);
  const [isSavingView, setIsSavingView] = useState(false);
  const [deletingViewId, setDeletingViewId] = useState<string | null>(null);
  const [viewsError, setViewsError] = useState<string | null>(null);

  // Location Pin Composer Tool
  const [isLocationPopoverOpen, setIsLocationPopoverOpen] = useState(false);
  const [locLatitude, setLocLatitude] = useState('');
  const [locLongitude, setLocLongitude] = useState('');
  const [locName, setLocName] = useState('');
  const [locAddress, setLocAddress] = useState('');
  const [isLocatingGps, setIsLocatingGps] = useState(false);
  const [isSendingLocation, setIsSendingLocation] = useState(false);
  const [locationError, setLocationError] = useState<string | null>(null);

  // Audited PII Unmask Reveal (session state)
  const [unmaskedMessages, setUnmaskedMessages] = useState<Record<string, UnmaskedMessageState>>({});
  const [unmaskedCustomers, setUnmaskedCustomers] = useState<Record<string, UnmaskedCustomerState>>({});
  const [unmaskTarget, setUnmaskTarget] = useState<{
    customerId: string;
    messageId?: string;
    fieldType: 'message' | 'phone' | 'all';
    anchorEl: HTMLElement | null;
  } | null>(null);
  const [unmaskReason, setUnmaskReason] = useState('');
  const [isUnmasking, setIsUnmasking] = useState(false);
  const [unmaskError, setUnmaskError] = useState<string | null>(null);

  // On-Demand Polish Draft (explicit click only, 1 credit)
  const [polishTone, setPolishTone] = useState<PolishTone>('professional');
  const [isPolishingDraft, setIsPolishingDraft] = useState(false);
  const [polishError, setPolishError] = useState<string | null>(null);
  const [mentionTriggerState, setMentionTriggerState] = useState<{
    query: string;
    startIdx: number;
    caretIdx: number;
  } | null>(null);
  const [mentionActiveIdx, setMentionActiveIdx] = useState<number>(0);
  const [composerSnippets, setComposerSnippets] = useState<SnippetItem[]>([]);
  const [slashTriggerState, setSlashTriggerState] = useState<{
    query: string;
    startIdx: number;
    caretIdx: number;
  } | null>(null);
  const [slashActiveIdx, setSlashActiveIdx] = useState<number>(0);
  const [pendingMediaAttachment, setPendingMediaAttachment] = useState<{
    url: string;
    type: SnippetMediaType;
    title?: string;
  } | null>(null);
  const [isMagicReplyOpen, setIsMagicReplyOpen] = useState(false);
  const [isLoadingMagicReplies, setIsLoadingMagicReplies] = useState(false);
  const [isLoadingPipoReplies, setIsLoadingPipoReplies] = useState(false);
  const [magicReplyProvider, setMagicReplyProvider] = useState<string>('deterministic');
  const [magicReplyOptions, setMagicReplyOptions] = useState<Array<{ title: string; tone: string; text: string }>>([]);
  const [isManagingQuickReplies, setIsManagingQuickReplies] = useState(false);
  const [customQuickRepliesOverride, setCustomQuickRepliesOverride] = useState<{
    tenantId: string;
    items: Array<{ id: string; title: string; tone?: string; text: string }>;
  } | null>(null);
  const customQuickReplies =
    customQuickRepliesOverride?.tenantId === (tenant?.id || '')
      ? customQuickRepliesOverride.items
      : Array.isArray(tenant?.settings?.quickReplyPresets)
      ? tenant.settings.quickReplyPresets
      : [];
  const [newQuickReplyTitle, setNewQuickReplyTitle] = useState('');
  const [newQuickReplyTone, setNewQuickReplyTone] = useState('Custom');
  const [newQuickReplyText, setNewQuickReplyText] = useState('');
  const [isSavingQuickReplies, setIsSavingQuickReplies] = useState(false);
  const [isScheduleSendOpen, setIsScheduleSendOpen] = useState(false);
  const [scheduleDate, setScheduleDate] = useState<string>(() => {
    const d = new Date(nowEpochMs() + 24 * 60 * 60 * 1000);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  });
  const [scheduleTime, setScheduleTime] = useState<string>('10:00');
  const [scheduleDraftText, setScheduleDraftText] = useState<string>('');
  const [isSchedulingSend, setIsSchedulingSend] = useState(false);
  const [pendingScheduledMsgs, setPendingScheduledMsgs] = useState<ScheduledMessageJob[]>([]);
  const [showQuickActions, setShowQuickActions] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const [hasMoreCustomers, setHasMoreCustomers] = useState(false);
  const [isLoadingMore, setIsLoadingMore] = useState(false);

  // Modals
  const [isSnippetsOpen, setIsSnippetsOpen] = useState(false);
  const [isButtonsOpen, setIsButtonsOpen] = useState(false);
  const [isInteractiveComposerOpen, setIsInteractiveComposerOpen] = useState(false);
  const [isUploadingMedia, setIsUploadingMedia] = useState(false);
  const mediaFileInputRef = useRef<HTMLInputElement>(null);
  const [signedMediaUrlMap, setSignedMediaUrlMap] = useState<Record<string, string>>({});
  const signedMediaRequestedRef = useRef<Set<string>>(new Set());
  const [lightboxMediaUrl, setLightboxMediaUrl] = useState<string | null>(null);

  const resolveSafeMediaUrl = React.useCallback(
    (rawUrl?: string | null, r2Key?: string | null): string | undefined => {
      const extractedKey = extractR2KeyFromMedia(rawUrl, r2Key);
      if (extractedKey) {
        return signedMediaUrlMap[extractedKey];
      }
      if (!rawUrl || typeof rawUrl !== 'string') return undefined;
      const trimmed = rawUrl.trim();
      if (
        /^https?:\/\//i.test(trimmed) ||
        trimmed.startsWith('data:') ||
        trimmed.startsWith('blob:') ||
        trimmed.startsWith('/api/')
      ) {
        return trimmed;
      }
      return undefined;
    },
    [signedMediaUrlMap]
  );

  useEffect(() => {
    if (!tenant?.id || messages.length === 0) return;
    const keysToFetch: string[] = [];
    for (const msg of messages) {
      const k = extractR2KeyFromMedia(msg.mediaUrl, msg.r2Key);
      if (k && !signedMediaUrlMap[k] && !signedMediaRequestedRef.current.has(k)) {
        signedMediaRequestedRef.current.add(k);
        keysToFetch.push(k);
      }
      const rawCards = (msg.interactiveData?.cards ||
        msg.interactiveData?.rawPayload?.action?.cards ||
        msg.interactiveData?.action?.cards) as
        | Array<{ imageUrl?: string; headerMediaUrl?: string }>
        | undefined;
      if (Array.isArray(rawCards)) {
        for (const c of rawCards) {
          const ck = extractR2KeyFromMedia(c?.imageUrl || c?.headerMediaUrl, null);
          if (ck && !signedMediaUrlMap[ck] && !signedMediaRequestedRef.current.has(ck)) {
            signedMediaRequestedRef.current.add(ck);
            keysToFetch.push(ck);
          }
        }
      }
    }
    if (keysToFetch.length === 0) return;

    let active = true;
    void Promise.allSettled(
      keysToFetch.map(async (key) => {
        const res = await apiClient<{ url?: string }>(
          `/api/media/signed-url?key=${encodeURIComponent(key)}&expiresIn=900`
        );
        return { key, url: res?.url };
      })
    ).then((results) => {
      if (!active) return;
      const updates: Record<string, string> = {};
      for (const r of results) {
        if (r.status === 'fulfilled' && r.value.url) {
          updates[r.value.key] = r.value.url;
        }
      }
      if (Object.keys(updates).length > 0) {
        setSignedMediaUrlMap((prev) => ({ ...prev, ...updates }));
      }
    });

    return () => {
      active = false;
    };
  }, [messages, tenant?.id, signedMediaUrlMap]);

  useEffect(() => {
    if (!lightboxMediaUrl) return;
    const onKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') {
        ev.preventDefault();
        setLightboxMediaUrl(null);
      } else if (ev.key === 'ArrowLeft' || ev.key === 'ArrowRight') {
        const imgs = messages
          .filter((msg) => msg.messageType === 'image')
          .map((msg) => resolveSafeMediaUrl(msg.mediaUrl, msg.r2Key))
          .filter((u): u is string => Boolean(u));
        const idx = imgs.indexOf(lightboxMediaUrl);
        if (idx >= 0) {
          const nextIdx = ev.key === 'ArrowLeft' ? idx - 1 : idx + 1;
          if (nextIdx >= 0 && nextIdx < imgs.length) {
            setLightboxMediaUrl(imgs[nextIdx]);
          }
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [lightboxMediaUrl, messages, resolveSafeMediaUrl]);
  const [activeViewers, setActiveViewers] = useState<
    Array<{ userId: string; userName: string; state: 'viewing' | 'typing' }>
  >([]);
  const [inboundTypingCustomerId, setInboundTypingCustomerId] = useState<string | null>(null);
  const [isSnoozePopoverOpen, setIsSnoozePopoverOpen] = useState(false);
  const [snoozeAnchorEl, setSnoozeAnchorEl] = useState<HTMLElement | null>(null);
  const [isApplyingBulkChatAction, setIsApplyingBulkChatAction] = useState(false);
  const [bulkTagInput, setBulkTagInput] = useState('');
  const [isBulkTagOpen, setIsBulkTagOpen] = useState(false);
  const [bulkTagBtnEl, setBulkTagBtnEl] = useState<HTMLElement | null>(null);
  const [isBulkAssignOpen, setIsBulkAssignOpen] = useState(false);
  const [bulkAssignBtnEl, setBulkAssignBtnEl] = useState<HTMLElement | null>(null);
  const [isFlowsOpen, setIsFlowsOpen] = useState(false);
  const [isPdfOpen, setIsPdfOpen] = useState(false);
  const [isTemplateModalOpen, setIsTemplateModalOpen] = useState(false);
  const [preselectedTemplate, setPreselectedTemplate] = useState<MetaTemplate | null>(null);
  const [approvedTemplates, setApprovedTemplates] = useState<MetaTemplate[]>([]);
  const [selectedCallCustomer, setSelectedCallCustomer] = useState<Customer | null>(null);

  // 3-Dot Conversation Options Menu & Modals State
  const [isActionMenuOpen, setIsActionMenuOpen] = useState(false);
  const [isEditProfileOpen, setIsEditProfileOpen] = useState(false);
  const [isDeleteContactOpen, setIsDeleteContactOpen] = useState(false);
  const [isDeleteChatOpen, setIsDeleteChatOpen] = useState(false);
  const [isBlockModalOpen, setIsBlockModalOpen] = useState(false);
  const [isBulkDeleteMsgsOpen, setIsBulkDeleteMsgsOpen] = useState(false);
  const [isActionLoading, setIsActionLoading] = useState(false);
  const [bubbleMenuTriggerEl, setBubbleMenuTriggerEl] = useState<HTMLElement | null>(null);
  const [moreActionsBtnEl, setMoreActionsBtnEl] = useState<HTMLButtonElement | null>(null);
  const [bulkDeleteBtnEl, setBulkDeleteBtnEl] = useState<HTMLButtonElement | null>(null);
  const composerTextareaRef = useRef<HTMLTextAreaElement>(null);
  const [emojiTriggerEl, setEmojiTriggerEl] = useState<HTMLButtonElement | null>(null);
  const [isEmojiPickerOpen, setIsEmojiPickerOpen] = useState(false);
  const [isRecordingVoice, setIsRecordingVoice] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [isSendingVoice, setIsSendingVoice] = useState(false);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const recordedChunksRef = useRef<Blob[]>([]);
  const recordingTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const recordingStartedAtRef = useRef<number>(0);
  const shouldSendOnStopRef = useRef<boolean>(false);
  const activeCustomerIdRef = useRef<string | null>(activeCustomer?._id || null);
  const hasInitialAutoSelectRef = useRef<boolean>(false);
  const didUserCloseChatRef = useRef<boolean>(false);
  const [toastNotice, setToastNotice] = useState<{ message: string; type: 'success' | 'error' } | null>(null);
  const [rowMenuState, setRowMenuState] = useState<{ customer: Customer; anchorEl: HTMLElement | null } | null>(null);
  const [templateSubmenuRect, setTemplateSubmenuRect] = useState<{ menuRect: DOMRect; rowRect: DOMRect } | null>(null);
  const templateSubmenuCloseTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isTemplateSelectOpenRef = useRef<boolean>(false);
  const isTemplatePopoverPinnedRef = useRef<boolean>(false);

  const openTemplateSubmenu = (rowEl: HTMLElement) => {
    if (templateSubmenuCloseTimerRef.current) {
      clearTimeout(templateSubmenuCloseTimerRef.current);
      templateSubmenuCloseTimerRef.current = null;
    }
    const menuBox = (rowEl.closest('[role="menu"]') as HTMLElement | null) || rowEl;
    setTemplateSubmenuRect({
      menuRect: menuBox.getBoundingClientRect(),
      rowRect: rowEl.getBoundingClientRect(),
    });
  };

  const keepTemplateSubmenuOpen = () => {
    if (templateSubmenuCloseTimerRef.current) {
      clearTimeout(templateSubmenuCloseTimerRef.current);
      templateSubmenuCloseTimerRef.current = null;
    }
  };

  const scheduleCloseTemplateSubmenu = () => {
    if (isTemplateSelectOpenRef.current || isTemplatePopoverPinnedRef.current) return;
    if (templateSubmenuCloseTimerRef.current) clearTimeout(templateSubmenuCloseTimerRef.current);
    templateSubmenuCloseTimerRef.current = setTimeout(() => {
      if (isTemplateSelectOpenRef.current || isTemplatePopoverPinnedRef.current) return;
      setTemplateSubmenuRect(null);
    }, 170);
  };

  const closeRowMenuAndSubmenu = () => {
    if (templateSubmenuCloseTimerRef.current) {
      clearTimeout(templateSubmenuCloseTimerRef.current);
      templateSubmenuCloseTimerRef.current = null;
    }
    isTemplateSelectOpenRef.current = false;
    isTemplatePopoverPinnedRef.current = false;
    setTemplateSubmenuRect(null);
    setRowMenuState(null);
  };
  const [pinnedCustomerIds, setPinnedCustomerIds] = useState<string[]>(() => {
    if (typeof window === 'undefined') return [];
    try {
      const raw = window.localStorage.getItem('tharo_pinned_chats');
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });

  const [chatReadState, setChatReadState] = useState<
    Record<string, { status: 'read' | 'unread'; seenAt?: number }>
  >(() => {
    if (typeof window === 'undefined') return {};
    try {
      const raw = window.localStorage.getItem('tharo_chat_read_state');
      const parsed = raw ? JSON.parse(raw) : {};
      return parsed && typeof parsed === 'object' ? parsed : {};
    } catch {
      return {};
    }
  });

  const updateChatReadEntry = (
    custId: string,
    nextEntry: { status: 'read' | 'unread'; seenAt?: number }
  ) => {
    const key = `${tenant?.id || 'default'}:${custId}`;
    setChatReadState((prev) => {
      const next = { ...prev, [key]: nextEntry };
      try {
        window.localStorage.setItem('tharo_chat_read_state', JSON.stringify(next));
      } catch {
        // Ignore storage restrictions
      }
      return next;
    });
  };

  const currentUserId = String(currentAgent?.id || currentAgent?._id || '');

  const isCustomerPinned = (cust: Customer): boolean => {
    const serverPinnedBy = (cust as unknown as { pinnedBy?: unknown[] }).pinnedBy;
    if (currentUserId && Array.isArray(serverPinnedBy)) {
      return serverPinnedBy.some((id) => String(id) === currentUserId);
    }
    return pinnedCustomerIds.includes(cust._id);
  };

  const markCustomerAsRead = (cust: Customer, syncToServer = false) => {
    const eventMs = cust.lastInteraction ? new Date(cust.lastInteraction).getTime() : 0;
    updateChatReadEntry(cust._id, {
      status: 'read',
      seenAt: Math.max(Date.now(), eventMs),
    });

    const serverManualUnreadBy = (cust as unknown as { manualUnreadBy?: unknown[] }).manualUnreadBy;
    const hadServerManualUnread = Boolean(
      currentUserId &&
        Array.isArray(serverManualUnreadBy) &&
        serverManualUnreadBy.some((id) => String(id) === currentUserId)
    );

    if (currentUserId) {
      setCustomers((prev) =>
        prev.map((c) => {
          if (c._id !== cust._id) return c;
          const existing = Array.isArray((c as unknown as { manualUnreadBy?: unknown[] }).manualUnreadBy)
            ? ((c as unknown as { manualUnreadBy?: unknown[] }).manualUnreadBy as unknown[])
            : [];
          return {
            ...c,
            manualUnreadBy: existing.filter((id) => String(id) !== currentUserId),
          } as Customer;
        })
      );
    }

    if (tenant?.id && currentAgent?.role !== 'VIEWER' && (syncToServer || hadServerManualUnread)) {
      apiClient<{ manualUnreadBy?: string[] }>(
        `/api/customers/${cust._id}/read-state?tenantId=${tenant.id}`,
        {
          method: 'PUT',
          body: JSON.stringify({ unread: false, tenantId: tenant.id }),
        }
      )
        .then((res) => {
          if (Array.isArray(res?.manualUnreadBy)) {
            setCustomers((prev) =>
              prev.map((c) =>
                c._id === cust._id ? ({ ...c, manualUnreadBy: res.manualUnreadBy } as Customer) : c
              )
            );
          }
        })
        .catch(() => {
          // Keep responsive local state if offline or viewer
        });
    }
  };

  const markCustomerAsUnread = (cust: Customer) => {
    updateChatReadEntry(cust._id, { status: 'unread' });

    if (currentUserId) {
      setCustomers((prev) =>
        prev.map((c) => {
          if (c._id !== cust._id) return c;
          const existing = Array.isArray((c as unknown as { manualUnreadBy?: unknown[] }).manualUnreadBy)
            ? [...((c as unknown as { manualUnreadBy?: unknown[] }).manualUnreadBy as unknown[])]
            : [];
          if (!existing.some((id) => String(id) === currentUserId)) {
            existing.push(currentUserId);
          }
          return { ...c, manualUnreadBy: existing } as Customer;
        })
      );
    }

    if (tenant?.id && currentAgent?.role !== 'VIEWER') {
      apiClient<{ manualUnreadBy?: string[] }>(
        `/api/customers/${cust._id}/read-state?tenantId=${tenant.id}`,
        {
          method: 'PUT',
          body: JSON.stringify({ unread: true, tenantId: tenant.id }),
        }
      )
        .then((res) => {
          if (Array.isArray(res?.manualUnreadBy)) {
            setCustomers((prev) =>
              prev.map((c) =>
                c._id === cust._id ? ({ ...c, manualUnreadBy: res.manualUnreadBy } as Customer) : c
              )
            );
          }
        })
        .catch((err: unknown) => {
          showToast(err instanceof Error ? err.message : 'Unable to mark chat unread.', 'error');
        });
    }
  };

  const isCustomerUnread = (cust: Customer): boolean => {
    const serverManualUnreadBy = (cust as unknown as { manualUnreadBy?: unknown[] }).manualUnreadBy;
    if (currentUserId && Array.isArray(serverManualUnreadBy)) {
      if (serverManualUnreadBy.some((id) => String(id) === currentUserId)) {
        return true;
      }
    }
    const key = `${tenant?.id || 'default'}:${cust._id}`;
    const entry = chatReadState[key];
    const lastEventMs = cust.lastInteraction ? new Date(cust.lastInteraction).getTime() : 0;
    if (entry?.status === 'unread') {
      if (currentUserId && Array.isArray(serverManualUnreadBy)) {
        return false;
      }
      return true;
    }
    if (entry?.status === 'read') {
      return (
        cust.lastMessagePreview?.direction === 'inbound' &&
        lastEventMs > (entry.seenAt || 0)
      );
    }
    return cust.lastMessagePreview?.direction === 'inbound';
  };

  const togglePinCustomer = (custId: string) => {
    const targetCust =
      customers.find((c) => c._id === custId) ||
      (activeCustomer?._id === custId ? activeCustomer : undefined);
    const currentlyPinned = targetCust
      ? isCustomerPinned(targetCust)
      : pinnedCustomerIds.includes(custId);
    const nextPinned = !currentlyPinned;

    setPinnedCustomerIds((prev) => {
      const exists = prev.includes(custId);
      const next = nextPinned
        ? exists
          ? prev
          : [custId, ...prev]
        : prev.filter((id) => id !== custId);
      try {
        window.localStorage.setItem('tharo_pinned_chats', JSON.stringify(next));
      } catch {
        // Ignore storage restrictions
      }
      return next;
    });

    if (currentUserId) {
      setCustomers((prev) =>
        prev.map((c) => {
          if (c._id !== custId) return c;
          const existing = Array.isArray((c as unknown as { pinnedBy?: unknown[] }).pinnedBy)
            ? [...((c as unknown as { pinnedBy?: unknown[] }).pinnedBy as unknown[])]
            : [];
          const nextPinnedBy = nextPinned
            ? existing.some((id) => String(id) === currentUserId)
              ? existing
              : [...existing, currentUserId]
            : existing.filter((id) => String(id) !== currentUserId);
          return { ...c, pinnedBy: nextPinnedBy } as Customer;
        })
      );
    }

    if (tenant?.id && currentAgent?.role !== 'VIEWER') {
      apiClient<{ pinned?: boolean; pinnedBy?: string[] }>(
        `/api/customers/${custId}/pin?tenantId=${tenant.id}`,
        {
          method: 'POST',
          body: JSON.stringify({ pinned: nextPinned, tenantId: tenant.id }),
        }
      )
        .then((res) => {
          if (Array.isArray(res?.pinnedBy)) {
            setCustomers((prev) =>
              prev.map((c) =>
                c._id === custId ? ({ ...c, pinnedBy: res.pinnedBy } as Customer) : c
              )
            );
            if (activeCustomerIdRef.current === custId && activeCustomer) {
              onSelectCustomer({ ...activeCustomer, pinnedBy: res.pinnedBy } as Customer);
            }
          }
        })
        .catch((err: unknown) => {
          showToast(err instanceof Error ? err.message : 'Unable to update pin state.', 'error');
        });
    }
  };

  const handleToggleResolveChat = async (cust: Customer) => {
    if (!tenant) return;
    const nextStatus = cust.chatStatus === 'resolved' ? 'open' : 'resolved';
    try {
      await apiClient(`/api/customers/${cust._id}/status?tenantId=${tenant.id}`, {
        method: 'PUT',
        body: JSON.stringify({ chatStatus: nextStatus, tenantId: tenant.id }),
      });
      showToast(nextStatus === 'resolved' ? 'Chat resolved.' : 'Chat reopened.');
      await fetchCustomers();
      if (activeCustomer?._id === cust._id) {
        onSelectCustomer({ ...cust, chatStatus: nextStatus });
      }
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Could not update chat status.', 'error');
    }
  };

  const handleExportSingleChat = async (cust: Customer) => {
    try {
      const qs = tenant?.id ? `?tenantId=${encodeURIComponent(tenant.id)}&format=json` : '?format=json';
      const dossier = await apiClient<{
        customer?: ExportCustomerProfile;
        analytics?: ExportDossierAnalytics;
        calls?: ExportCallItem[];
        messages?: Message[];
      }>(`/api/customers/${cust._id}/export${qs}`);

      const thread: Message[] = Array.isArray(dossier?.messages) ? dossier.messages : [];
      const calls: ExportCallItem[] = Array.isArray(dossier?.calls) ? dossier.calls : [];
      const profile: ExportCustomerProfile = dossier?.customer || cust;
      const cf = (profile?.customFields || {}) as Record<string, string | undefined>;
      const op = dossier?.analytics;

      const headerLines = [
        `Client Name: ${profile.name || cust.name || 'Unnamed'}`,
        `WhatsApp Verified Name: ${profile.whatsappName || 'N/A'}`,
        `Phone: ${profile.phone || cust.phone || ''}`,
        `Email: ${profile.email || 'N/A'}`,
        `Status: ${profile.chatStatus || 'open'} | Stage: ${profile.leadStage || 'new_lead'} | Queue: ${profile.chatQueue || 'General'}`,
        `Labels: ${(profile.tags || []).join(', ') || 'None'}`,
        `Created At: ${profile.createdAt ? new Date(profile.createdAt).toLocaleString('en-IN') : 'N/A'}`,
        `Lifetime Spend / LTV: ${op?.ltvFormatted || cf.budgetRange || '₹0.00'} | Preferred Staff: ${op?.loyaltyAndProfile?.preferredStaff || cf.assignedStaffName || 'N/A'} | Source: ${cf.source || 'Direct'}`,
        ...(op
          ? [
              `Segment & Tier: ${op.loyaltyAndProfile?.segment || 'N/A'} · Tier ${op.loyaltyAndProfile?.membershipTier || 'None'} | Points: ${op.loyaltyAndProfile?.loyaltyPoints ?? 0} | Wallet: ₹${Number(op.loyaltyAndProfile?.walletBalance || 0).toLocaleString('en-IN')}`,
              `Appointments: ${op.appointments?.total ?? 0} total (${op.appointments?.completed ?? 0} completed, ${op.appointments?.upcoming ?? 0} upcoming, ${op.appointments?.cancelledOrNoShow ?? 0} cancelled/no-show)`,
              `Billing & Payments: ${op.billing?.paidCount ?? 0} paid (₹${Number(op.billing?.totalPaidAmount || 0).toLocaleString('en-IN')}) | ${op.billing?.pendingCount ?? 0} pending (₹${Number(op.billing?.pendingDueAmount || 0).toLocaleString('en-IN')} due)${op.billing?.preferredPaymentMethod ? ` | Method: ${op.billing.preferredPaymentMethod}` : ''}`,
              ...(op.loyaltyAndProfile?.activePackages?.length
                ? [`Active Packages: ${op.loyaltyAndProfile.activePackages.join('; ')}`]
                : []),
              ...(op.loyaltyAndProfile?.allergiesOrAlerts
                ? [`Allergies / Patch Alerts: ${op.loyaltyAndProfile.allergiesOrAlerts}`]
                : []),
              ...(op.loyaltyAndProfile?.treatmentNotes
                ? [`Notes / Formula: ${op.loyaltyAndProfile.treatmentNotes}`]
                : []),
            ]
          : []),
        '',
        ...(op?.appointments?.recent?.length
          ? [
              `--- RECENT APPOINTMENTS (${op.appointments.recent.length}) ---`,
              ...op.appointments.recent.map(
                (a) =>
                  `[${a.date ? new Date(a.date).toLocaleString('en-IN') : 'N/A'}] ${a.serviceName || ''} · ${a.status || ''}${a.staffName ? ` · Staff: ${a.staffName}` : ''}${a.price ? ` · ₹${a.price}` : ''}`
              ),
              '',
            ]
          : []),
        ...(op?.billing?.recent?.length
          ? [
              `--- RECENT INVOICES & PAYMENTS (${op.billing.recent.length}) ---`,
              ...op.billing.recent.map(
                (inv) =>
                  `[${inv.date ? new Date(inv.date).toLocaleString('en-IN') : 'N/A'}] ${inv.invoiceId || ''} · ₹${Number(inv.amount || 0).toLocaleString('en-IN')} · ${inv.status || ''}${inv.paymentMethod ? ` (${inv.paymentMethod})` : ''}${inv.itemsSummary ? ` — ${inv.itemsSummary}` : ''}`
              ),
              '',
            ]
          : []),
        `--- CALLS & SUMMARIES (${calls.length}) ---`,
        ...(calls.length > 0
          ? calls.map(
              (call) =>
                `[${call.createdAt ? new Date(call.createdAt).toLocaleString('en-IN') : ''}] ${call.mode || 'call'} · ${call.outcome || call.status || ''} (${call.durationSeconds || 0}s, ${call.sentiment || 'neutral'}): ${call.summary || 'No summary'}${call.transcript ? `\n  Transcript: ${call.transcript}` : ''}`
            )
          : ['No calls logged.']),
        '',
        `--- CONVERSATION TRANSCRIPT (${thread.length} messages) ---`,
      ];

      const messageLines =
        thread.length > 0
          ? thread.map((m) => {
              const ts = new Date(m.createdAt).toLocaleString('en-IN');
              const who = m.isInternalNote
                ? `[Internal Note · ${m.senderName || 'Staff'}]`
                : m.direction === 'outbound'
                ? `You (${m.senderName || m.senderType || 'Agent'})`
                : cust.name || cust.phone;
              const typeTag = m.messageType && m.messageType !== 'text' ? ` [${m.messageType.toUpperCase()}]` : '';
              const statusTag = m.status === 'failed' && m.errorDetails ? ` (Failed: ${m.errorDetails})` : '';
              const extras = [
                m.fileName ? `File: ${m.fileName}` : '',
                m.mediaUrl ? `Media: ${m.mediaUrl}` : '',
                m.transcription ? `Transcription: "${m.transcription}"` : '',
                m.interactiveData?.actionTitle ? `Selected: ${m.interactiveData.actionTitle}` : '',
                m.customerReaction ? `Client Reaction: ${m.customerReaction}` : '',
              ]
                .filter(Boolean)
                .join(' | ');
              return `[${ts}] ${who}${typeTag}: ${m.content}${statusTag}${extras ? `\n  ${extras}` : ''}`;
            })
          : ['No messages yet.'];

      const fullText = [...headerLines, ...messageLines].join('\n');
      const blob = new Blob([fullText], { type: 'text/plain;charset=utf-8' });
      const dlUrl = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = dlUrl;
      a.download = `${(cust.name || cust.phone || 'chat').replace(/[^a-z0-9_-]+/gi, '_')}_chat_${nowEpochMs()}.txt`;
      a.click();
      window.URL.revokeObjectURL(dlUrl);
      showToast('Complete chat, summary & client data exported.');
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Failed to export chat.', 'error');
    }
  };

  const formatChatRowTimestamp = (iso?: string) => {
    if (!iso) return '';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '';
    const today = new Date();
    if (d.toDateString() === today.toDateString()) {
      return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    }
    const yesterday = new Date(today);
    yesterday.setDate(yesterday.getDate() - 1);
    if (d.toDateString() === yesterday.toDateString()) return 'Yesterday';
    return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
  };

  const showToast = (message: string, type: 'success' | 'error' = 'success') => {
    setToastNotice({ message, type });
    setTimeout(() => {
      setToastNotice(null);
    }, 3500);
  };

  const handleDeleteContact = async () => {
    if (!activeCustomer) return;
    setIsActionLoading(true);
    try {
      const url = tenant
        ? `/api/customers/${activeCustomer._id}?tenantId=${tenant.id}`
        : `/api/customers/${activeCustomer._id}`;
      await apiClient(url, { method: 'DELETE' });
      setCustomers(prev => prev.filter(c => c._id !== activeCustomer._id));
      onSelectCustomer(null);
      setIsDeleteContactOpen(false);
      showToast('Contact deleted successfully.');
    } catch (err: unknown) {
      showToast(getErrorMessage(err, 'Failed to delete contact.'), 'error');
    } finally {
      setIsActionLoading(false);
    }
  };

  const handleDeleteChat = async () => {
    if (!activeCustomer) return;
    setIsActionLoading(true);
    try {
      const url = tenant
        ? `/api/customers/${activeCustomer._id}/messages?tenantId=${tenant.id}`
        : `/api/customers/${activeCustomer._id}/messages`;
      await apiClient(url, { method: 'DELETE' });
      setMessages([]);
      const updated = { ...activeCustomer, lastMessagePreview: null };
      onSelectCustomer(updated);
      setCustomers(prev => prev.map(c => c._id === activeCustomer._id ? updated : c));
      setIsDeleteChatOpen(false);
      showToast('Chat history cleared successfully.');
    } catch (err: unknown) {
      showToast(getErrorMessage(err, 'Failed to clear chat.'), 'error');
    } finally {
      setIsActionLoading(false);
    }
  };

  const handleToggleBlock = async () => {
    if (!activeCustomer) return;
    setIsActionLoading(true);
    try {
      const shouldBlock = !activeCustomer.optOut;
      const url = tenant
        ? `/api/customers/${activeCustomer._id}/block?tenantId=${tenant.id}`
        : `/api/customers/${activeCustomer._id}/block`;
      const res = await apiClient(url, {
        method: 'PUT',
        body: JSON.stringify({ blocked: shouldBlock, tenantId: tenant?.id })
      });
      const updated = res.customer || { ...activeCustomer, optOut: shouldBlock };
      onSelectCustomer(updated);
      setCustomers(prev => prev.map(c => c._id === activeCustomer._id ? updated : c));
      setIsBlockModalOpen(false);
      showToast(shouldBlock ? 'Contact blocked.' : 'Contact unblocked.');
    } catch (err: unknown) {
      showToast(getErrorMessage(err, 'Failed to update contact block status.'), 'error');
    } finally {
      setIsActionLoading(false);
    }
  };

  // Message Interactive Features (Reactions, Reply, Multi-Select, Forward, Touch Swipe)
  const [bubbleMenuMessageId, setBubbleMenuMessageId] = useState<string | null>(null);
  const [reactionPickerMessageId, setReactionPickerMessageId] = useState<string | null>(null);
  // Swipe-to-Reply State
  const [replyingToMessage, setReplyingToMessage] = useState<Message | null>(null);
  const [isLabelsMenuOpen, setIsLabelsMenuOpen] = useState<boolean>(false);
  const [labelsBtnEl, setLabelsBtnEl] = useState<HTMLButtonElement | null>(null);
  const [isSelectionMode, setIsSelectionMode] = useState<boolean>(false);
  const [selectedMessageIds, setSelectedMessageIds] = useState<string[]>([]);
  const [isContactSelectionMode, setIsContactSelectionMode] = useState<boolean>(false);
  const [selectedCustomerIds, setSelectedCustomerIds] = useState<string[]>([]);
  const [isExportingSelectedContacts, setIsExportingSelectedContacts] = useState<boolean>(false);
  const [isExportMenuOpen, setIsExportMenuOpen] = useState<boolean>(false);
  const [exportMenuBtnEl, setExportMenuBtnEl] = useState<HTMLButtonElement | null>(null);
  const [groups, setGroups] = useState<WhatsAppGroup[]>([]);
  const [activeGroup, setActiveGroup] = useState<WhatsAppGroup | null>(null);
  const [groupMessages, setGroupMessages] = useState<Message[]>([]);
  const [isLoadingGroups, setIsLoadingGroups] = useState<boolean>(false);
  const [isLoadingGroupMessages, setIsLoadingGroupMessages] = useState<boolean>(false);
  const [isCreateGroupOpen, setIsCreateGroupOpen] = useState<boolean>(false);
  const [isGroupDrawerOpen, setIsGroupDrawerOpen] = useState<boolean>(false);
  const [isGroupSummaryOpen, setIsGroupSummaryOpen] = useState<boolean>(false);
  const [groupSummaryDays, setGroupSummaryDays] = useState<'1' | '3' | '7'>('7');
  const [inviteMemberQuery, setInviteMemberQuery] = useState('');
  const [selectedInviteIds, setSelectedInviteIds] = useState<string[]>([]);
  const [isInvitingGroupMembers, setIsInvitingGroupMembers] = useState(false);
  const [isLoadingGroupSummary, setIsLoadingGroupSummary] = useState<boolean>(false);
  const [groupSummaryData, setGroupSummaryData] = useState<GroupSummaryData | null>(null);
  const [groupSummaryBtnEl, setGroupSummaryBtnEl] = useState<HTMLButtonElement | null>(null);
  const [groupInputText, setGroupInputText] = useState<string>('');
  const [isSendingGroupMsg, setIsSendingGroupMsg] = useState<boolean>(false);
  const activeGroupIdRef = useRef<string | null>(null);
  const [forwardingMessages, setForwardingMessages] = useState<Message[] | null>(null);
  const [isForwardingLoading, setIsForwardingLoading] = useState<boolean>(false);
  const [highlightedMessageId, setHighlightedMessageId] = useState<string | null>(null);
  const [expandedCallTranscriptIds, setExpandedCallTranscriptIds] = useState<Record<string, boolean>>({});

  // Long-press timer ref for mobile touch-and-hold reaction trigger
  const longPressTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  // Close menus/pickers when clicking outside
  useEffect(() => {
    const handleDocumentClick = (e: MouseEvent) => {
      const target = e.target as HTMLElement;
      if (
        !target.closest('.message-bubble-menu') &&
        !target.closest('.message-reaction-picker') &&
        !target.closest('.message-menu-trigger') &&
        !target.closest('.message-reaction-trigger')
      ) {
        setBubbleMenuMessageId(null);
        setReactionPickerMessageId(null);
      }
    };
    document.addEventListener('click', handleDocumentClick);
    return () => document.removeEventListener('click', handleDocumentClick);
  }, []);

  // Reset interactive states and mark newly opened chat as read
  const activeCustId = activeCustomer?._id;
  useEffect(() => {
    let active = true;
    queueMicrotask(() => {
      if (!active) return;
      setReplyingToMessage(null);
      setIsSelectionMode(false);
      setSelectedMessageIds([]);
      setBubbleMenuMessageId(null);
      setReactionPickerMessageId(null);
      setIsLocationPopoverOpen(false);
      setLocationError(null);
      setPolishError(null);
      setNowMs(nowEpochMs());
    });
    if (activeCustomer) {
      queueMicrotask(() => {
        if (active) markCustomerAsRead(activeCustomer);
      });
    }
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeCustId]);

  // Escape exits selection modes first, or closes the active chat/group when no modal/popover is open
  useEffect(() => {
    if (!isSelectionMode && !isContactSelectionMode && !activeCustomer && !activeGroup && !isCreateGroupOpen) return;
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (isCreateGroupOpen) {
        setIsCreateGroupOpen(false);
        return;
      }
      if (isFlowsOpen) {
        setIsFlowsOpen(false);
        return;
      }
      if (isGroupSummaryOpen) {
        setIsGroupSummaryOpen(false);
        return;
      }
      if (
        slashTriggerState ||
        mentionTriggerState ||
        isBulkDeleteMsgsOpen ||
        forwardingMessages !== null ||
        isSnippetsOpen ||
        isButtonsOpen ||
        isFlowsOpen ||
        isLocationPopoverOpen ||
        isViewsMenuOpen ||
        unmaskTarget !== null ||
        isPdfOpen ||
        isTemplateModalOpen ||
        isEditProfileOpen ||
        isDeleteContactOpen ||
        isDeleteChatOpen ||
        isBlockModalOpen ||
        selectedCallCustomer !== null ||
        isEmojiPickerOpen ||
        isActionMenuOpen ||
        isExportMenuOpen ||
        rowMenuState !== null
      ) {
        return;
      }
      if (isSelectionMode) {
        setIsSelectionMode(false);
        setSelectedMessageIds([]);
      } else if (isContactSelectionMode) {
        setIsContactSelectionMode(false);
        setSelectedCustomerIds([]);
      } else if (isGroupDrawerOpen) {
        setIsGroupDrawerOpen(false);
      } else if (activeGroup) {
        setActiveGroup(null);
      } else if (isDrawerOpen) {
        setIsDrawerOpen(false);
      } else if (activeCustomer) {
        didUserCloseChatRef.current = true;
        onSelectCustomer(null);
      }
    };
    window.addEventListener('keydown', handleEscape);
    return () => window.removeEventListener('keydown', handleEscape);
  }, [
    isSelectionMode,
    isContactSelectionMode,
    activeCustomer,
    activeGroup,
    isCreateGroupOpen,
    isGroupDrawerOpen,
    isDrawerOpen,
    isBulkDeleteMsgsOpen,
    slashTriggerState,
    mentionTriggerState,
    forwardingMessages,
    isSnippetsOpen,
    isButtonsOpen,
    isFlowsOpen,
    isGroupSummaryOpen,
    isLocationPopoverOpen,
    isViewsMenuOpen,
    unmaskTarget,
    isPdfOpen,
    isTemplateModalOpen,
    isEditProfileOpen,
    isDeleteContactOpen,
    isDeleteChatOpen,
    isBlockModalOpen,
    selectedCallCustomer,
    isEmojiPickerOpen,
    isActionMenuOpen,
    isExportMenuOpen,
    rowMenuState,
    onSelectCustomer,
  ]);

  const focusReplyComposer = () => {
    window.requestAnimationFrame(() => {
      if (isInternalNote && noteTextareaRef.current) {
        noteTextareaRef.current.focus();
      } else if (composerTextareaRef.current) {
        composerTextareaRef.current.focus();
      }
    });
  };

  const handleSetReply = (m: Message) => {
    setReplyingToMessage(m);
    focusReplyComposer();
  };

  // Native compositor scroll-snap swipe tracking: holds mid-pull while trackpad/touch fingers stay down
  // and snaps back cleanly via OS physics when fingers lift.
  const REPLY_SWIPE_THRESHOLD = 56;

  const assistSnapBack = (el: HTMLDivElement) => {
    if (el.dataset.snapAssisting === '1') return;
    el.dataset.snapAssisting = '1';
    const step = () => {
      if (el.dataset.snapAssisting !== '1') return;
      const rest = Math.max(0, el.scrollWidth - el.clientWidth);
      const rem = rest - el.scrollLeft;
      if (rem <= 1.5) {
        el.scrollLeft = rest;
        delete el.dataset.snapAssisting;
        return;
      }
      el.scrollLeft += Math.max(rem * 0.48, 6);
      window.requestAnimationFrame(step);
    };
    window.requestAnimationFrame(step);
  };

  const handleTrackSwipeScroll = (e: React.UIEvent<HTMLDivElement>, m: Message) => {
    const el = e.currentTarget;
    if (el.dataset.snapInit !== '1' || isSelectionMode) return;
    const restScroll = Math.max(0, el.scrollWidth - el.clientWidth);
    if (restScroll <= 0) return;

    const pullX = Math.max(0, restScroll - el.scrollLeft);
    const prevPull = Number(el.dataset.prevPull || 0);
    el.dataset.prevPull = String(pullX);

    if (pullX > 6 && longPressTimeoutRef.current) {
      clearTimeout(longPressTimeoutRef.current);
      longPressTimeoutRef.current = null;
    }

    const badgeEl = el.parentElement?.querySelector('[data-swipe-reply-badge="true"]') as HTMLDivElement | null;
    if (badgeEl) {
      badgeEl.style.opacity = String(Math.min(pullX / 48, 1));
      if (pullX >= REPLY_SWIPE_THRESHOLD) {
        badgeEl.style.transform = 'scale(1.12)';
        badgeEl.dataset.armed = 'true';
      } else {
        const progress = Math.min(pullX / REPLY_SWIPE_THRESHOLD, 1);
        badgeEl.style.transform = `scale(${0.6 + 0.4 * progress})`;
        delete badgeEl.dataset.armed;
      }
    }

    if (pullX >= REPLY_SWIPE_THRESHOLD) {
      if (el.dataset.swipeArmed !== '1') {
        el.dataset.swipeArmed = '1';
      }
    }

    // Show the composer reply highlight early during return, then focus once snap finishes so focus() doesn't abort the slide
    if (pullX <= 36 && el.dataset.swipeArmed === '1') {
      el.dataset.swipeArmed = '2';
      if (typeof navigator !== 'undefined' && navigator.vibrate) {
        try { navigator.vibrate(15); } catch { }
      }
      setReplyingToMessage(m);
    }

    if (pullX <= 8 && el.dataset.swipeArmed === '2') {
      delete el.dataset.swipeArmed;
      delete el.dataset.snapAssisting;
      focusReplyComposer();
      return;
    }

    // Accelerate native scroll-snap return once fingers lift (no wait time)
    if (
      pullX > 4 &&
      pullX < prevPull - 1.5 &&
      el.dataset.touchActive !== '1' &&
      el.dataset.snapAssisting !== '1'
    ) {
      const sinceWheel = e.timeStamp - Number(el.dataset.lastWheelTs || 0);
      if (sinceWheel > 28 || prevPull - pullX >= 5) {
        assistSnapBack(el);
      }
    }
  };

  const scrollToQuotedMessage = (messageId?: string) => {
    if (!messageId) return;
    const el = document.getElementById(`msg-${messageId}`);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      setHighlightedMessageId(messageId);
      setTimeout(() => {
        setHighlightedMessageId(null);
      }, 850);
    } else {
      showToast('Original quoted message is further up in history.');
    }
  };

  const handleSendReaction = async (messageId: string, reactionId: string) => {
    const currentStatus = get24HourStatus();
    if (!currentStatus.isOpen) {
      showToast('Reactions can only be sent when the 24-hour customer window is active.', 'error');
      setReactionPickerMessageId(null);
      return;
    }
    if (!activeCustomer || !tenant) return;

    const msg = messages.find(item => item._id === messageId);
    const currentReaction = msg?.agentReaction;
    const newReaction = currentReaction === reactionId ? '' : reactionId;

    // Optimistic update
    setMessages(prev => prev.map(item => item._id === messageId ? { ...item, agentReaction: newReaction || undefined } : item));
    setReactionPickerMessageId(null);

    try {
      const url = tenant
        ? `/api/customers/${activeCustomer._id}/messages/${messageId}/react?tenantId=${tenant.id}`
        : `/api/customers/${activeCustomer._id}/messages/${messageId}/react`;
      await apiClient(url, {
        method: 'POST',
        body: JSON.stringify({ reaction: newReaction })
      });
      showToast(newReaction ? 'Reaction sent.' : 'Reaction removed.');
    } catch (err: unknown) {
      // Revert optimistic update
      setMessages(prev => prev.map(item => item._id === messageId ? { ...item, agentReaction: currentReaction } : item));
      showToast(getErrorMessage(err, 'Failed to send reaction.'), 'error');
    }
  };

  const handleDeleteSingleMessage = async (messageId: string) => {
    if (!activeCustomer || !tenant) return;
    try {
      const url = tenant
        ? `/api/customers/${activeCustomer._id}/messages/${messageId}?tenantId=${tenant.id}`
        : `/api/customers/${activeCustomer._id}/messages/${messageId}`;
      await apiClient(url, { method: 'DELETE' });
      setMessages(prev => prev.filter(item => item._id !== messageId));
      showToast('Message deleted.');
    } catch (err: unknown) {
      showToast(getErrorMessage(err, 'Failed to delete message.'), 'error');
    }
  };

  const handleCopyMessage = (text: string) => {
    navigator.clipboard.writeText(text);
    showToast('Copied to clipboard.');
  };

  const toggleSelectMessage = (msgId: string) => {
    setSelectedMessageIds(prev =>
      prev.includes(msgId) ? prev.filter(id => id !== msgId) : [...prev, msgId]
    );
  };

  const handleCopySelectedMessages = () => {
    const selectedMsgs = messages.filter(item => selectedMessageIds.includes(item._id));
    const fullText = selectedMsgs.map(m => {
      const time = new Date(m.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      const sender = m.direction === 'outbound' ? 'You' : (activeCustomer?.name || 'Customer');
      return `[${time}] ${sender}: ${m.content}`;
    }).join('\n\n');

    navigator.clipboard.writeText(fullText);
    showToast(`${selectedMsgs.length} message(s) copied.`);
    setIsSelectionMode(false);
    setSelectedMessageIds([]);
  };

  const handleExportSelectedMessages = () => {
    if (!activeCustomer || selectedMessageIds.length === 0) return;
    const selectedMsgs = messages.filter((item) => selectedMessageIds.includes(item._id));
    const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;

    const csvRows: string[] = [
      ['Client', 'Phone', 'Status', 'Labels', 'Timestamp', 'Direction', 'Sender', 'Type', 'DeliveryStatus', 'Content', 'Transcription', 'MediaUrl', 'FileName', 'InternalNote'].map(esc).join(','),
      ...selectedMsgs.map((m) =>
        [
          activeCustomer.name || '',
          activeCustomer.phone || '',
          activeCustomer.chatStatus || '',
          (activeCustomer.tags || []).join('; '),
          m.createdAt ? new Date(m.createdAt).toISOString() : '',
          m.direction || '',
          m.direction === 'outbound' ? m.senderName || 'You' : activeCustomer.name || activeCustomer.phone || 'Customer',
          m.messageType || 'text',
          m.status || '',
          m.content || '',
          m.transcription || '',
          m.mediaUrl || '',
          m.fileName || '',
          m.isInternalNote ? 'YES' : 'NO',
        ]
          .map(esc)
          .join(',')
      ),
    ];

    const blob = new Blob(['\uFEFF' + csvRows.join('\n')], { type: 'text/csv;charset=utf-8' });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    const safeName = (activeCustomer.name || activeCustomer.phone || 'chat').replace(/[^a-z0-9_-]+/gi, '_');
    a.download = `${safeName}_selected_messages_${nowEpochMs()}.csv`;
    a.click();
    window.URL.revokeObjectURL(url);
    showToast(`Exported ${selectedMsgs.length} selected message(s).`);
    setIsSelectionMode(false);
    setSelectedMessageIds([]);
  };

  const toggleSelectCustomer = (custId: string) => {
    setSelectedCustomerIds((prev) =>
      prev.includes(custId) ? prev.filter((id) => id !== custId) : [...prev, custId]
    );
  };

  const handleExportSelectedContacts = async () => {
    if (selectedCustomerIds.length === 0 || isExportingSelectedContacts) return;
    setIsExportingSelectedContacts(true);

    const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;

    try {
      const qs = tenant?.id ? `?tenantId=${encodeURIComponent(tenant.id)}&format=json` : '?format=json';
      const dossiers = await Promise.all(
        selectedCustomerIds.map(async (custId) => {
          const fallbackCustomer = customers.find((c) => c._id === custId);
          try {
            const res = await apiClient<{
              customer?: ExportCustomerProfile;
              analytics?: ExportDossierAnalytics;
              calls?: ExportCallItem[];
              messages?: Message[];
            }>(`/api/customers/${custId}/export${qs}`);
            return {
              profile: res?.customer || fallbackCustomer || { _id: custId },
              analytics: res?.analytics || null,
              calls: Array.isArray(res?.calls) ? res.calls : [],
              messages: Array.isArray(res?.messages) ? res.messages : [],
            };
          } catch {
            return {
              profile: fallbackCustomer || { _id: custId },
              analytics: null,
              calls: [],
              messages: [],
            };
          }
        })
      );

      const headers = [
        'Client ID',
        'Name',
        'WhatsApp Name',
        'Phone',
        'Email',
        'Status',
        'Lead Stage',
        'Client Segment',
        'Membership Tier',
        'Loyalty Points',
        'Wallet Balance (INR)',
        'Lifetime Spend / LTV',
        'LTV Source',
        'Total Appointments',
        'Completed Visits',
        'Upcoming Appointments',
        'Cancelled / No-Show',
        'Last Visit Date',
        'Last Service / Visit',
        'Next Upcoming Visit',
        'Invoices Total',
        'Paid Invoices',
        'Total Paid Amount (INR)',
        'Pending Invoices',
        'Pending Due Amount (INR)',
        'Preferred Payment Method',
        'Last Payment Date',
        'Active Packages',
        'Consent Forms Signed',
        'Allergies & Patch Alerts',
        'Waitlist Requests',
        'Treatment / Formula Notes',
        'Queue',
        'Labels',
        'Preferred Staff',
        'Source Channel',
        'Created At',
        'Last Interaction',
        'Calls Count',
        'Call Summaries',
        'Messages Count',
        'Latest Message',
        'Full Conversation Transcript',
      ];

      const rows = dossiers.map(({ profile, analytics: op, calls, messages: thread }) => {
        const cf = (profile?.customFields || {}) as Record<string, string | undefined>;
        const callSummaryText = calls
          .map((call) => {
            const when = call.createdAt ? new Date(call.createdAt).toLocaleString('en-IN') : '';
            return `[${when}] ${call.mode || 'call'} · ${call.outcome || call.status || ''}: ${call.summary || 'No summary'}`;
          })
          .join(' | ');

        const transcriptText = thread
          .map((m: Message) => {
            const ts = m.createdAt ? new Date(m.createdAt).toLocaleString('en-IN') : '';
            const sender =
              m.direction === 'outbound'
                ? m.senderName || 'Agent'
                : profile?.name || profile?.phone || 'Client';
            return `[${ts}] ${sender}: ${m.content || ''}`;
          })
          .join('\n');

        const latestMsg = thread.length > 0 ? thread[thread.length - 1]?.content || '' : profile?.lastMessagePreview?.content || '';

        return [
          profile?._id || '',
          profile?.name || '',
          profile?.whatsappName || '',
          profile?.phone || '',
          profile?.email || '',
          profile?.chatStatus || '',
          profile?.leadStage || '',
          op?.loyaltyAndProfile?.segment || '',
          op?.loyaltyAndProfile?.membershipTier || 'None',
          op?.loyaltyAndProfile?.loyaltyPoints ?? 0,
          op?.loyaltyAndProfile?.walletBalance ?? 0,
          op?.ltvFormatted || cf.budgetRange || '₹0.00',
          op?.ltvSource || 'none',
          op?.appointments?.total ?? 0,
          op?.loyaltyAndProfile?.totalVisits ?? 0,
          op?.appointments?.upcoming ?? 0,
          op?.appointments?.cancelledOrNoShow ?? 0,
          op?.appointments?.lastAppointmentAt || '',
          op?.appointments?.lastService || '',
          op?.appointments?.nextAppointmentAt || '',
          op?.billing?.invoicesCount ?? 0,
          op?.billing?.paidCount ?? 0,
          op?.billing?.totalPaidAmount ?? 0,
          op?.billing?.pendingCount ?? 0,
          op?.billing?.pendingDueAmount ?? 0,
          op?.billing?.preferredPaymentMethod || '',
          op?.billing?.lastPaymentAt || '',
          Array.isArray(op?.loyaltyAndProfile?.activePackages)
            ? op.loyaltyAndProfile.activePackages.join('; ')
            : '',
          op?.loyaltyAndProfile?.formsCount
            ? `${op.loyaltyAndProfile.signedFormsCount}/${op.loyaltyAndProfile.formsCount}`
            : '0',
          op?.loyaltyAndProfile?.allergiesOrAlerts || '',
          op?.loyaltyAndProfile?.waitlistSummary || String(op?.loyaltyAndProfile?.waitlistCount ?? 0),
          op?.loyaltyAndProfile?.treatmentNotes || cf.notes || '',
          profile?.chatQueue || '',
          Array.isArray(profile?.tags) ? profile.tags.join('; ') : '',
          op?.loyaltyAndProfile?.preferredStaff || cf.assignedStaffName || '',
          cf.source || '',
          (profile as ExportCustomerProfile)?.createdAt
            ? new Date((profile as ExportCustomerProfile).createdAt!).toISOString()
            : '',
          profile?.lastInteraction ? new Date(profile.lastInteraction).toISOString() : '',
          calls.length,
          callSummaryText,
          thread.length,
          latestMsg,
          transcriptText,
        ]
          .map(esc)
          .join(',');
      });

      const csvContent = [headers.map(esc).join(','), ...rows].join('\n');
      const blob = new Blob(['\uFEFF' + csvContent], { type: 'text/csv;charset=utf-8' });
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `selected_contacts_export_${nowEpochMs()}.csv`;
      a.click();
      window.URL.revokeObjectURL(url);

      showToast(`Exported ${dossiers.length} selected contact(s) with full summaries & chats.`);
      setIsContactSelectionMode(false);
      setSelectedCustomerIds([]);
    } catch (err: unknown) {
      showToast(getErrorMessage(err, 'Failed to export selected contacts.'), 'error');
    } finally {
      setIsExportingSelectedContacts(false);
    }
  };

  const handleDeleteSelectedMessages = async () => {
    if (selectedMessageIds.length === 0 || !activeCustomer || !tenant) return;
    setIsActionLoading(true);

    try {
      for (const msgId of selectedMessageIds) {
        const url = tenant
          ? `/api/customers/${activeCustomer._id}/messages/${msgId}?tenantId=${tenant.id}`
          : `/api/customers/${activeCustomer._id}/messages/${msgId}`;
        await apiClient(url, { method: 'DELETE' });
      }
      setMessages(prev => prev.filter(item => !selectedMessageIds.includes(item._id)));
      showToast(`${selectedMessageIds.length} message(s) deleted.`);
      setIsSelectionMode(false);
      setSelectedMessageIds([]);
      setIsBulkDeleteMsgsOpen(false);
    } catch (err: unknown) {
      showToast(getErrorMessage(err, 'Failed to delete messages.'), 'error');
    } finally {
      setIsActionLoading(false);
    }
  };

  const handleForwardToCustomer = async (targetCustomer: Customer) => {
    if (!forwardingMessages || forwardingMessages.length === 0 || !tenant) return;
    setIsForwardingLoading(true);
    try {
      for (const msg of forwardingMessages) {
        const sourceCustId = activeCustomer?._id || msg.customerId;
        if (sourceCustId && msg._id && !msg._id.startsWith('temp_')) {
          await apiClient(`/api/customers/${sourceCustId}/messages/${msg._id}/forward?tenantId=${tenant.id}`, {
            method: 'POST',
            body: JSON.stringify({ targetCustomerIds: [targetCustomer._id] }),
          });
        } else {
          await apiClient('/api/messages/send', {
            method: 'POST',
            body: JSON.stringify({
              tenantId: tenant.id,
              customerId: targetCustomer._id,
              to: targetCustomer.phone,
              customText: msg.content,
              ...(msg.mediaUrl && ['image', 'video', 'document', 'audio'].includes(msg.messageType)
                ? { mediaUrl: msg.mediaUrl, mediaType: msg.messageType }
                : {}),
            }),
          });
        }
      }
      showToast(`Forwarded to ${targetCustomer.name || targetCustomer.phone || targetCustomer.bsuid || 'contact'}.`);
      setForwardingMessages(null);
      setIsSelectionMode(false);
      setSelectedMessageIds([]);
    } catch (err: unknown) {
      showToast(getErrorMessage(err, 'Failed to forward message.'), 'error');
    } finally {
      setIsForwardingLoading(false);
    }
  };

  const touchLongPressOriginRef = useRef<{ x: number; y: number } | null>(null);

  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>, m: Message) => {
    if (isSelectionMode || e.touches.length !== 1) return;
    const touch = e.touches[0];
    touchLongPressOriginRef.current = { x: touch.clientX, y: touch.clientY };

    // Long-press timer (420ms): native mobile WhatsApp gesture to react
    if (longPressTimeoutRef.current) clearTimeout(longPressTimeoutRef.current);
    longPressTimeoutRef.current = setTimeout(() => {
      if (typeof navigator !== 'undefined' && navigator.vibrate) {
        try { navigator.vibrate(20); } catch { }
      }
      setReactionPickerMessageId(m._id);
      setBubbleMenuMessageId(null);
    }, 420);
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    if (!touchLongPressOriginRef.current || e.touches.length !== 1) return;
    const touch = e.touches[0];
    const dx = Math.abs(touch.clientX - touchLongPressOriginRef.current.x);
    const dy = Math.abs(touch.clientY - touchLongPressOriginRef.current.y);
    if ((dx > 8 || dy > 8) && longPressTimeoutRef.current) {
      clearTimeout(longPressTimeoutRef.current);
      longPressTimeoutRef.current = null;
    }
  };

  const handleTouchEnd = () => {
    if (longPressTimeoutRef.current) {
      clearTimeout(longPressTimeoutRef.current);
      longPressTimeoutRef.current = null;
    }
    touchLongPressOriginRef.current = null;
  };

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const searchDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const releaseVoiceRecorderResources = () => {
    if (recordingTimerRef.current) {
      clearInterval(recordingTimerRef.current);
      recordingTimerRef.current = null;
    }
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((track) => track.stop());
      mediaStreamRef.current = null;
    }
    mediaRecorderRef.current = null;
  };

  useEffect(() => {
    return () => {
      shouldSendOnStopRef.current = false;
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        try {
          mediaRecorderRef.current.stop();
        } catch {
          // Ignore recorder stop failure on unmount
        }
      }
      releaseVoiceRecorderResources();
    };
  }, []);

  // Auto-restore customer draft from sessionStorage across tab navigation & unmounts
  useEffect(() => {
    let active = true;
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      shouldSendOnStopRef.current = false;
      try {
        mediaRecorderRef.current.stop();
      } catch {
        // Ignore
      }
    }
    releaseVoiceRecorderResources();

    const custId = activeCustomer?._id;
    let restored = '';
    if (custId) {
      try {
        const draftKey = `tharo_chat_draft_${tenant?.id || 'default'}_${custId}`;
        restored = localStorage.getItem(draftKey) || sessionStorage.getItem(`draft_${custId}`) || '';
      } catch {
        // Safe fallback
      }
    }
    queueMicrotask(() => {
      if (!active) return;
      setIsEmojiPickerOpen(false);
      setIsRecordingVoice(false);
      setRecordingSeconds(0);
      setInputText(restored);
      setActiveViewers([]);
    });
    return () => {
      active = false;
    };
  }, [activeCustomer?._id, tenant?.id]);

  // Keep 24-hour window timer fresh without calling Date.now() during render
  useEffect(() => {
    const id = setInterval(() => {
      setNowMs(nowEpochMs());
    }, 60000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    const el = composerTextareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 124)}px`;
  }, [inputText, activeCustomer?._id, isInternalNote]);

  const handleInputChange = (val: string, caretPos?: number) => {
    setInputText(val);
    if (polishError) setPolishError(null);
    const caret = typeof caretPos === 'number' ? caretPos : val.length;
    const beforeCaret = val.slice(0, caret);

    if (isInternalNote) {
      if (slashTriggerState) setSlashTriggerState(null);
      const match = beforeCaret.match(/(?:^|\s)(@[A-Za-z0-9._-]*)$/);
      if (match) {
        const tokenWithAt = match[1];
        const startIdx = beforeCaret.length - tokenWithAt.length;
        setMentionTriggerState({
          query: tokenWithAt.slice(1).toLowerCase(),
          startIdx,
          caretIdx: caret,
        });
        setMentionActiveIdx(0);
      } else {
        setMentionTriggerState(null);
      }
    } else {
      if (mentionTriggerState) setMentionTriggerState(null);
      const slashMatch = beforeCaret.match(/(?:^|\s)(\/[A-Za-z0-9_-]*)$/);
      if (slashMatch) {
        const tokenWithSlash = slashMatch[1];
        const startIdx = beforeCaret.length - tokenWithSlash.length;
        setSlashTriggerState({
          query: tokenWithSlash.slice(1).toLowerCase(),
          startIdx,
          caretIdx: caret,
        });
        setSlashActiveIdx(0);
      } else if (slashTriggerState) {
        setSlashTriggerState(null);
      }

      // Throttled 1:1 WhatsApp typing indicator (max once every 8s when 24h window is open)
      if (
        tenant?.id &&
        activeCustomer?._id &&
        !activeCustomer.optOut &&
        activeCustomer.sourceChannel !== 'instagram' &&
        currentAgent?.role !== 'VIEWER' &&
        val.trim().length > 0 &&
        get24HourStatus().isOpen
      ) {
        const now = nowEpochMs();
        const prevTyping = lastTypingSentRef.current;
        if (
          !prevTyping ||
          prevTyping.customerId !== activeCustomer._id ||
          now - prevTyping.sentAt >= 8000
        ) {
          lastTypingSentRef.current = { customerId: activeCustomer._id, sentAt: now };
          const chosenChannel =
            multiNumberEnabled && replyChannelId !== 'auto'
              ? tenant.channels?.find((ch) => ch.channelId === replyChannelId)
              : !activeCustomer.lastChannelPhoneNumberId && hasBranchChannelSwitcher
              ? activeBranchChannel || undefined
              : undefined;
          const channelPhoneNumberId =
            chosenChannel?.phoneNumberId || activeCustomer.lastChannelPhoneNumberId || undefined;
          void apiClient(
            `/api/customers/${activeCustomer._id}/typing?tenantId=${encodeURIComponent(tenant.id)}`,
            {
              method: 'POST',
              body: JSON.stringify(channelPhoneNumberId ? { channelPhoneNumberId } : {}),
            }
          ).catch(() => {});
        }
      }
    }
    const custId = activeCustomer?._id;
    if (custId) {
      try {
        const draftKey = `tharo_chat_draft_${tenant?.id || 'default'}_${custId}`;
        if (val.trim()) {
          localStorage.setItem(draftKey, val);
          sessionStorage.setItem(`draft_${custId}`, val);
        } else {
          localStorage.removeItem(draftKey);
          sessionStorage.removeItem(`draft_${custId}`);
        }
      } catch {
        // Safe fallback
      }
    }
  };

  const handleSelectBranchChannel = (nextChannelKey: string) => {
    if (!nextChannelKey || nextChannelKey === activeChannelKey) return;
    setSelectedChannelPhoneId(nextChannelKey);
    setReplyChannelId('auto');
    setIsContactSelectionMode(false);
    setSelectedCustomerIds([]);
    setActiveGroup(null);
    hasInitialAutoSelectRef.current = false;
    didUserCloseChatRef.current = false;
    onSelectCustomer(null);
  };

  // Debounce search input
  const lastAppliedInitialSearchRef = useRef<string | undefined>(undefined);
  const handleSearchChange = (val: string) => {
    setSearchQuery(val);
    if (searchDebounceRef.current) clearTimeout(searchDebounceRef.current);
    searchDebounceRef.current = setTimeout(() => setDebouncedSearch(val), 300);
  };

  useEffect(() => {
    if (!compactDrawerMode) return;
    const clean = (initialSearchQuery || '').trim();
    if (!clean || lastAppliedInitialSearchRef.current === clean) return;
    lastAppliedInitialSearchRef.current = clean;
    queueMicrotask(() => {
      setSearchQuery(clean);
      setDebouncedSearch(clean);
    });
  }, [compactDrawerMode, initialSearchQuery]);

  const handleExportCsv = async () => {
    try {
      const res = await apiClient<string | { csvContent?: string }>('/api/customers/export/csv');
      const csvContent = typeof res === 'string' ? res : res?.csvContent || '';
      const blob = new Blob([csvContent], { type: 'text/csv' });
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `customers_${nowEpochMs()}.csv`;
      a.click();
      window.URL.revokeObjectURL(url);
    } catch (err: unknown) {
      console.error('Failed to export CSV:', err);
    }
  };

  // Fetch customers list with cursor/page pagination
  const fetchCustomers = async (pageToFetch = 1) => {
    if (!tenant) return;
    await Promise.resolve();
    if (pageToFetch === 1) {
      setIsLoadingCustomers(true);
    } else {
      setIsLoadingMore(true);
    }

    try {
      let url = `/api/customers?tenantId=${tenant.id}&page=${pageToFetch}&limit=100`;
      if (effectiveQueue === 'unread') {
        url += `&unreadOnly=true`;
      } else if (effectiveQueue === 'snoozed') {
        url += `&snoozedOnly=true`;
      } else if (effectiveQueue === 'awaiting') {
        url += `&needsReply=true`;
      } else if (effectiveQueue === 'urgent') {
        url += `&chatQueue=urgent`;
      } else if (effectiveQueue === 'sla') {
        url += `&slaBreached=true`;
      } else if (effectiveQueue === 'resolved') {
        url += `&status=resolved`;
      } else {
        url += `&status=open`;
      }
      if (selectedSourceChannel !== 'all') {
        url += `&sourceChannel=${encodeURIComponent(selectedSourceChannel)}`;
      }
      if (debouncedSearch.trim()) {
        url += `&search=${encodeURIComponent(debouncedSearch.trim())}`;
        if (searchMessagesEnabled) {
          url += `&searchMessages=true`;
        }
      }
      if (selectedLabel && selectedLabel !== 'all') {
        url += `&tag=${encodeURIComponent(selectedLabel)}`;
      }
      if (isAdminInboxUser && selectedAgentFilter !== 'all') {
        url += `&assignedTo=${encodeURIComponent(selectedAgentFilter)}`;
      } else if (leadAssignmentEnabled && ownershipFilter !== 'all') {
        url += `&assignedTo=${encodeURIComponent(ownershipFilter)}`;
      }
      if (activeChannelKey !== 'all') {
        url += `&channelPhoneNumberId=${encodeURIComponent(activeChannelKey)}`;
      } else if (multiNumberEnabled && selectedChannelPhoneId !== 'all') {
        url += `&channelPhoneNumberId=${encodeURIComponent(selectedChannelPhoneId)}`;
      }

      const res = await apiClient(url);
      const newItems: Customer[] = res.customers || [];
      const total = res.total || 0;

      if (pageToFetch === 1) {
        setCustomers(newItems);
        setCurrentPage(1);
        // Only auto-select the first conversation on initial full-page desktop load — never in compact side drawer or after an explicit Close Chat
        if (
          !compactDrawerMode &&
          !activeCustomerIdRef.current &&
          !hasInitialAutoSelectRef.current &&
          !didUserCloseChatRef.current &&
          newItems.length > 0
        ) {
          hasInitialAutoSelectRef.current = true;
          if (typeof window !== 'undefined' && window.innerWidth >= 768) {
            onSelectCustomer(newItems[0]);
          }
        } else {
          hasInitialAutoSelectRef.current = true;
        }
      } else {
        setCustomers((prev) => {
          const existingIds = new Set(prev.map(c => c._id));
          const uniqueNew = newItems.filter(c => !existingIds.has(c._id));
          return [...prev, ...uniqueNew];
        });
        setCurrentPage(pageToFetch);
      }

      setHasMoreCustomers(pageToFetch * 100 < total);
    } catch (err: unknown) {
      showToast(getErrorMessage(err, 'Unable to load conversations'), 'error');
    } finally {
      setIsLoadingCustomers(false);
      setIsLoadingMore(false);
    }
  };

  // Fetch active conversation messages
  const fetchMessages = async (custId: string) => {
    await Promise.resolve();
    setIsLoadingMessages(true);
    try {
      const url = tenant ? `/api/customers/${custId}/messages?tenantId=${tenant.id}` : `/api/customers/${custId}/messages`;
      const res = await apiClient<{ messages?: Message[] }>(url);
      setMessages(res.messages || []);
    } catch (err: unknown) {
      const msg = getErrorMessage(err, 'Unable to load messages');
      if (msg.toLowerCase().includes('visibility scope') || msg.toLowerCase().includes('access denied')) {
        showToast(msg, 'error');
        onSelectCustomer(null);
      } else {
        showToast(msg, 'error');
      }
    } finally {
      setIsLoadingMessages(false);
    }
  };

  // Fetch approved templates for dispatch modal
  const fetchTemplates = async () => {
    if (!tenant) return;
    try {
      const res = await apiClient(`/api/tenants/${tenant.slug}/templates?status=APPROVED`);
      setApprovedTemplates(res.templates || []);
    } catch (err) {
      console.error('Failed to load templates for chat:', err);
    }
  };

  const fetchLabels = async () => {
    if (!tenant) return;
    try {
      const res = await apiClient<{
        tags?: Array<string | { name?: string; count?: number }>;
      }>(`/api/customers/tags?tenantId=${tenant.id}`);
      const raw = res.tags || [];
      setAvailableLabels(
        raw.map((t) =>
          typeof t === 'string' ? { name: t } : { name: t.name || String(t), count: t.count }
        )
      );
    } catch {
      setAvailableLabels([]);
    }
  };

  const fetchSavedViews = async () => {
    if (!tenant?.id) return;
    await Promise.resolve();
    setIsLoadingViews(true);
    try {
      const res = await apiClient<{ views?: SavedInboxView[] }>(
        `/api/customers/views?tenantId=${encodeURIComponent(tenant.id)}`
      );
      setSavedViews(Array.isArray(res?.views) ? res.views : []);
    } catch {
      setSavedViews([]);
    } finally {
      setIsLoadingViews(false);
    }
  };

  const handleApplySavedView = (view: SavedInboxView) => {
    const f = view.filters || {};
    setSelectedQueue(typeof f.selectedQueue === 'string' ? f.selectedQueue : 'all');
    setSelectedLabel(typeof f.selectedLabel === 'string' ? f.selectedLabel : 'all');
    setOwnershipFilter(
      f.ownershipFilter === 'me' || f.ownershipFilter === 'unassigned' ? f.ownershipFilter : 'all'
    );
    setSelectedAgentFilter(
      typeof f.selectedAgentFilter === 'string' ? f.selectedAgentFilter : 'all'
    );
    setSelectedChannelPhoneId(
      typeof f.selectedChannelPhoneId === 'string' ? f.selectedChannelPhoneId : 'all'
    );
    const nextSearch = typeof f.searchQuery === 'string' ? f.searchQuery : '';
    setSearchQuery(nextSearch);
    setDebouncedSearch(nextSearch);
    setIsViewsMenuOpen(false);
    showToast(`Applied view "${view.name}"`);
  };

  const handleSaveInboxView = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tenant?.id || isSavingView) return;
    const name = newViewName.trim();
    if (!name) {
      setViewsError('Enter a name for this view.');
      return;
    }
    setIsSavingView(true);
    setViewsError(null);
    try {
      const res = await apiClient<{ view?: SavedInboxView }>(
        `/api/customers/views?tenantId=${encodeURIComponent(tenant.id)}`,
        {
          method: 'POST',
          body: JSON.stringify({
            name,
            isShared: newViewShared,
            filters: {
              selectedQueue,
              selectedLabel,
              ownershipFilter,
              selectedAgentFilter,
              selectedChannelPhoneId,
              searchQuery,
            },
          }),
        }
      );
      if (res?.view) {
        setSavedViews((prev) => [res.view!, ...prev]);
      } else {
        await fetchSavedViews();
      }
      setNewViewName('');
      setNewViewShared(false);
      showToast(`Saved view "${name}"`);
    } catch (err: unknown) {
      setViewsError(getErrorMessage(err, 'Could not save inbox view.'));
    } finally {
      setIsSavingView(false);
    }
  };

  const handleDeleteSavedView = async (viewId: string) => {
    if (!tenant?.id || deletingViewId) return;
    setDeletingViewId(viewId);
    setViewsError(null);
    try {
      await apiClient(
        `/api/customers/views/${encodeURIComponent(viewId)}?tenantId=${encodeURIComponent(tenant.id)}`,
        { method: 'DELETE' }
      );
      setSavedViews((prev) => prev.filter((v) => v._id !== viewId));
      showToast('Saved view deleted');
    } catch (err: unknown) {
      setViewsError(getErrorMessage(err, 'Could not delete saved view.'));
    } finally {
      setDeletingViewId(null);
    }
  };

  const handleUseMyGps = () => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setLocationError('Geolocation is not supported in this browser.');
      return;
    }
    setIsLocatingGps(true);
    setLocationError(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocLatitude(pos.coords.latitude.toFixed(6));
        setLocLongitude(pos.coords.longitude.toFixed(6));
        setIsLocatingGps(false);
      },
      (geoErr) => {
        setIsLocatingGps(false);
        setLocationError(
          geoErr?.code === 1
            ? 'Location access denied. Allow location permission or enter coordinates manually.'
            : geoErr?.message || 'Unable to detect GPS coordinates.'
        );
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 }
    );
  };

  const handleSendLocationPin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tenant?.id || !activeCustomer || isSendingLocation) return;
    const lat = Number(locLatitude);
    const lng = Number(locLongitude);
    if (!Number.isFinite(lat) || lat < -90 || lat > 90) {
      setLocationError('Enter a valid latitude between -90 and 90.');
      return;
    }
    if (!Number.isFinite(lng) || lng < -180 || lng > 180) {
      setLocationError('Enter a valid longitude between -180 and 180.');
      return;
    }
    setIsSendingLocation(true);
    setLocationError(null);
    try {
      await apiClient('/api/messages/send', {
        method: 'POST',
        body: JSON.stringify({
          tenantId: tenant.id,
          customerId: activeCustomer._id,
          type: 'location',
          location: {
            latitude: lat,
            longitude: lng,
            ...(locName.trim() ? { name: locName.trim() } : {}),
            ...(locAddress.trim() ? { address: locAddress.trim() } : {}),
          },
          ...(multiNumberEnabled && replyChannelId !== 'auto'
            ? { channelId: replyChannelId }
            : {}),
        }),
      });
      setIsLocationPopoverOpen(false);
      setLocName('');
      setLocAddress('');
      onRefreshWallet();
      showToast('Location pin sent');
      await fetchMessages(activeCustomer._id);
      await fetchCustomers();
    } catch (err: unknown) {
      setLocationError(getErrorMessage(err, 'Failed to send location pin.'));
    } finally {
      setIsSendingLocation(false);
    }
  };

  const handleConfirmUnmask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tenant?.id || !unmaskTarget || isUnmasking) return;
    setIsUnmasking(true);
    setUnmaskError(null);
    try {
      const res = await apiClient<{
        success?: boolean;
        auditLogId?: string;
        unmasked?: {
          phone?: string;
          email?: string | null;
          customFields?: Record<string, string>;
          messageId?: string;
          content?: string;
          transcription?: string | null;
        };
      }>(
        `/api/customers/${encodeURIComponent(unmaskTarget.customerId)}/unmask?tenantId=${encodeURIComponent(tenant.id)}`,
        {
          method: 'POST',
          body: JSON.stringify({
            ...(unmaskTarget.messageId ? { messageId: unmaskTarget.messageId } : {}),
            fieldType: unmaskTarget.fieldType,
            ...(unmaskReason.trim() ? { reason: unmaskReason.trim() } : {}),
          }),
        }
      );
      if (res?.unmasked) {
        if (unmaskTarget.messageId && res.unmasked.content !== undefined) {
          const msgId = unmaskTarget.messageId;
          setUnmaskedMessages((prev) => ({
            ...prev,
            [msgId]: {
              content: res.unmasked?.content,
              transcription: res.unmasked?.transcription ?? null,
            },
          }));
        }
        setUnmaskedCustomers((prev) => ({
          ...prev,
          [unmaskTarget.customerId]: {
            phone: res.unmasked?.phone ?? prev[unmaskTarget.customerId]?.phone,
            email:
              res.unmasked?.email !== undefined
                ? res.unmasked.email
                : prev[unmaskTarget.customerId]?.email,
            customFields:
              res.unmasked?.customFields ?? prev[unmaskTarget.customerId]?.customFields,
          },
        }));
      }
      setUnmaskTarget(null);
      setUnmaskReason('');
      showToast('Revealed for this session (logged to audit trail)');
    } catch (err: unknown) {
      setUnmaskError(getErrorMessage(err, 'Unable to reveal masked value.'));
    } finally {
      setIsUnmasking(false);
    }
  };

  const handlePolishDraft = async () => {
    if (!tenant?.id || !activeCustomer || !inputText.trim() || isPolishingDraft) return;
    setIsPolishingDraft(true);
    setPolishError(null);
    try {
      const res = await apiClient<{
        polishedDraft?: string;
        tone?: PolishTone;
        creditsUsed?: number;
      }>(
        `/api/customers/${encodeURIComponent(activeCustomer._id)}/polish-draft?tenantId=${encodeURIComponent(tenant.id)}`,
        {
          method: 'POST',
          body: JSON.stringify({
            draft: inputText.trim(),
            tone: polishTone,
          }),
        }
      );
      if (res?.polishedDraft) {
        const nextDraft = res.polishedDraft.slice(0, 1024);
        setInputText(nextDraft);
        try {
          sessionStorage.setItem(`draft_${activeCustomer._id}`, nextDraft);
        } catch {
          // Safe fallback
        }
        requestAnimationFrame(() => {
          composerTextareaRef.current?.focus();
        });
        showToast(`Draft polished (${res.creditsUsed ?? 1} Pipo credit)`);
      }
    } catch (err: unknown) {
      if (isCreditExhaustedError(err)) {
        setPolishError(
          getErrorMessage(err, 'Pipo AI credits exhausted. Top up credits in Billing to polish drafts.')
        );
      } else {
        setPolishError(getErrorMessage(err, 'Could not polish draft.'));
      }
    } finally {
      setIsPolishingDraft(false);
    }
  };

  const fetchSnippetsForComposer = async () => {
    if (!tenant?.slug) return;
    try {
      const res = await apiClient<{ snippets?: SnippetItem[] }>(
        `/api/tenants/${tenant.slug}/snippets`
      );
      setComposerSnippets(Array.isArray(res?.snippets) ? res.snippets : []);
    } catch {
      // Non-fatal fallback
    }
  };

  const fetchTenantTimezone = async () => {
    if (!tenant?.slug) return;
    const inlineTz = (tenant?.settings as { businessHours?: { timezone?: string } } | undefined)
      ?.businessHours?.timezone;
    if (inlineTz) {
      setTenantTimezone(inlineTz);
      return;
    }
    try {
      const res = await apiClient<{ settings?: { businessHours?: { timezone?: string } } }>(
        `/api/tenants/${encodeURIComponent(tenant.slug)}/settings`
      );
      const fetchedTz = res?.settings?.businessHours?.timezone;
      if (fetchedTz) setTenantTimezone(fetchedTz);
    } catch {
      // Keep default Asia/Kolkata
    }
  };

  const fetchAgentsDirectory = async () => {
    if (!tenant) return;
    try {
      const [agentsRes, meRes] = await Promise.all([
        apiClient<{ agents?: TeamAgentOption[] }>('/api/agents').catch(() => ({ agents: [] })),
        apiClient<{ user?: TeamAgentOption }>('/api/agents/me').catch(() => ({ user: null })),
      ]);
      setTeamAgents(agentsRes.agents || []);
      if (meRes?.user) {
        setCurrentAgent(meRes.user);
      }
    } catch {
      setTeamAgents([]);
    } finally {
      setAgentDirectoryLoaded(true);
    }
  };

  const handleAssignAgent = async (agentId: string | null, chatQueue?: string) => {
    if (!activeCustomer || !tenant) return;
    try {
      const res = await apiClient<{
        assignedTo?: Customer['assignedTo'];
        chatQueue?: string;
        message?: string;
      }>(`/api/customers/${activeCustomer._id}/assign?tenantId=${tenant.id}`, {
        method: 'POST',
        body: JSON.stringify({
          agentId,
          ...(chatQueue ? { chatQueue } : {}),
        }),
      });
      const updatedCustomer: Customer = {
        ...activeCustomer,
        assignedTo: res.assignedTo ?? null,
        chatQueue: res.chatQueue || activeCustomer.chatQueue,
      };
      onSelectCustomer(updatedCustomer);
      setCustomers((prev) =>
        prev.map((c) => (c._id === activeCustomer._id ? { ...c, ...updatedCustomer } : c))
      );
      showToast(res.message ? res.message.replace(/\.$/, '') : 'Lead owner updated');
      fetchMessages(activeCustomer._id);
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Failed to assign chat', 'error');
    }
  };

  const handleSaveCollaborators = async (collaboratorIds: string[]) => {
    if (!activeCustomer || !tenant) return;
    try {
      const res = await apiClient<{
        collaborators?: Customer['collaborators'];
        customer?: Customer;
      }>(`/api/customers/${activeCustomer._id}/collaborators?tenantId=${tenant.id}`, {
        method: 'POST',
        body: JSON.stringify({ collaboratorIds }),
      });
      const updatedCollabs = res.customer?.collaborators ?? res.collaborators ?? [];
      const updatedCustomer: Customer = {
        ...activeCustomer,
        collaborators: updatedCollabs,
      };
      onSelectCustomer(updatedCustomer);
      setCustomers((prev) =>
        prev.map((c) => (c._id === activeCustomer._id ? { ...c, ...updatedCustomer } : c))
      );
      showToast('Collaborators updated');
      fetchMessages(activeCustomer._id);
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Failed to update collaborators', 'error');
    }
  };

  useEffect(() => {
    let active = true;
    let metaSyncTimer: ReturnType<typeof setTimeout> | null = null;
    queueMicrotask(() => {
      if (!active) return;
      fetchCustomers();
      fetchTemplates();
      fetchLabels();
      fetchSavedViews();
      fetchAgentsDirectory();
      fetchSnippetsForComposer();
      fetchTenantTimezone();
    });

    const handleMetadataSync = () => {
      if (metaSyncTimer) clearTimeout(metaSyncTimer);
      metaSyncTimer = setTimeout(() => {
        if (!active) return;
        fetchCustomers();
        fetchTemplates();
        fetchLabels();
        fetchSavedViews();
      }, 1200);
    };

    const handleVerticalSync = () => {
      fetchCustomers();
      fetchTemplates();
      fetchLabels();
      fetchSavedViews();
      fetchAgentsDirectory();
      fetchSnippetsForComposer();
      fetchTenantTimezone();
      if (activeCustomerIdRef.current) {
        fetchMessages(activeCustomerIdRef.current);
      }
    };
    window.addEventListener('tharo:metadata_updated', handleMetadataSync);
    window.addEventListener('tharo:vertical_changed', handleVerticalSync);
    return () => {
      active = false;
      if (metaSyncTimer) clearTimeout(metaSyncTimer);
      window.removeEventListener('tharo:metadata_updated', handleMetadataSync);
      window.removeEventListener('tharo:vertical_changed', handleVerticalSync);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tenant, effectiveQueue, selectedSourceChannel, selectedLabel, debouncedSearch, searchMessagesEnabled, ownershipFilter, selectedAgentFilter, activeChannelKey]);

  // Live SSE synchronization with role-based visibility scoping
  useEffect(() => {
    interface RealtimeCustomerPayload {
      id?: string;
      _id?: string;
      assignedTo?: string | { _id?: string; id?: string } | null;
      collaborators?: Array<string | { _id?: string; id?: string }>;
      lastChannelPhoneNumberId?: string;
    }

    const canSeeRealtimeCustomer = (payloadCustomer?: RealtimeCustomerPayload | null): boolean => {
      if (!currentAgent) {
        if (storedRoleUpper === 'SUPER_ADMIN' || storedRoleUpper === 'TENANT_ADMIN') {
          return true;
        }
        // Fail closed while /api/agents/me is loading so reps never receive another rep's realtime thread
        if (!agentDirectoryLoaded) return false;
      }
      if (isAdminInboxUser) return true;
      const mode = effectiveInboxVisibilityMode;
      if (mode === 'all_team') return true;

      const meId = String(currentAgent?.id || currentAgent?._id || storedUserId || '');
      const assignedId =
        typeof payloadCustomer?.assignedTo === 'object'
          ? String(payloadCustomer?.assignedTo?._id || payloadCustomer?.assignedTo?.id || '')
          : String(payloadCustomer?.assignedTo || '');
      const isCollab = Array.isArray(payloadCustomer?.collaborators)
        ? payloadCustomer.collaborators.some((c) => {
            const cId = typeof c === 'object' ? c?._id || c?.id : c;
            return String(cId || '') === meId;
          })
        : false;

      if (mode === 'assigned_and_collaborating') {
        return Boolean(meId && (assignedId === meId || isCollab));
      }
      if (mode === 'assigned_and_unassigned') {
        return !assignedId || Boolean(meId && (assignedId === meId || isCollab));
      }
      if (mode === 'channel_only') {
        const boundPhoneIds = new Set(
          visibleTenantChannels
            .map((ch) => ch.phoneNumberId)
            .filter((pid): pid is string => Boolean(pid))
        );
        if (
          payloadCustomer?.lastChannelPhoneNumberId &&
          boundPhoneIds.has(payloadCustomer.lastChannelPhoneNumberId)
        ) {
          return true;
        }
        return Boolean(meId && (assignedId === meId || isCollab));
      }
      return true;
    };

    interface RealtimeEventData {
      customerId?: string;
      pinnedBy?: string[];
      manualUnreadBy?: string[];
      cxRisk?: Customer['cxRisk'];
      botMode?: 'pipo' | 'human';
      assignedTo?: Customer['assignedTo'];
      chatQueue?: string;
      message?: Message;
      customer?: RealtimeCustomerPayload & {
        botMode?: 'pipo' | 'human';
        botMutedUntil?: string | null;
        aiAutoReplyDisabled?: boolean;
      };
      name?: string;
      phone?: string;
      newAgentName?: string;
      targetUserName?: string;
      mentionedBy?: string;
      customerName?: string;
      reminderText?: string;
    }

    const onRealtime = (ev: Event) => {
      const detail = (ev as CustomEvent<{ eventName?: string; data?: RealtimeEventData }>).detail;
      if (!detail?.eventName) return;
      const { eventName, data } = detail;

      if (eventName === 'customer:updated') {
        const targetId = String(data?.customerId || '');
        if (!targetId) return;
        const incomingCust = data?.customer;
        const resolvedBotMode = data?.botMode ?? incomingCust?.botMode;
        const hasBotMuteUpdate = incomingCust && 'botMutedUntil' in incomingCust;
        const hasAiDisableUpdate = incomingCust && 'aiAutoReplyDisabled' in incomingCust;
        const applyPatch = (c: Customer): Customer => ({
          ...c,
          ...(Array.isArray(data?.pinnedBy) ? { pinnedBy: data.pinnedBy } : {}),
          ...(Array.isArray(data?.manualUnreadBy) ? { manualUnreadBy: data.manualUnreadBy } : {}),
          ...(data?.cxRisk !== undefined ? { cxRisk: data.cxRisk } : {}),
          ...(resolvedBotMode ? { botMode: resolvedBotMode } : {}),
          ...(hasBotMuteUpdate ? { botMutedUntil: incomingCust?.botMutedUntil || undefined } : {}),
          ...(hasAiDisableUpdate ? { aiAutoReplyDisabled: Boolean(incomingCust?.aiAutoReplyDisabled) } : {}),
        });
        setCustomers((prev) => prev.map((c) => (c._id === targetId ? applyPatch(c) : c)));
        if (activeCustomerIdRef.current === targetId && activeCustomer) {
          onSelectCustomer(applyPatch(activeCustomer));
        }
        return;
      }

      if (eventName === 'customer:assigned') {
        const targetId = String(data?.customerId || '');
        if (!targetId) return;
        setCustomers((prev) =>
          prev.map((c) =>
            c._id === targetId
              ? { ...c, assignedTo: data?.assignedTo ?? null, chatQueue: data?.chatQueue || c.chatQueue }
              : c
          )
        );
        if (activeCustomerIdRef.current === targetId && activeCustomer) {
          onSelectCustomer({
            ...activeCustomer,
            assignedTo: data?.assignedTo ?? null,
            chatQueue: data?.chatQueue || activeCustomer.chatQueue,
          });
        }
        return;
      }

      if (eventName === 'message:new') {
        const incomingMsg = data?.message;
        const payloadCust = data?.customer;
        const custId = String(payloadCust?.id || payloadCust?._id || incomingMsg?.customerId || '');
        if (!custId || !canSeeRealtimeCustomer(payloadCust)) return;
        if (
          hasBranchChannelSwitcher &&
          activeBranchChannel &&
          payloadCust?.lastChannelPhoneNumberId &&
          payloadCust.lastChannelPhoneNumberId !== activeBranchChannel.phoneNumberId &&
          payloadCust.lastChannelPhoneNumberId !== activeBranchChannel.channelId
        ) {
          return;
        }

        if (activeCustomerIdRef.current === custId && incomingMsg?._id) {
          setMessages((prev) =>
            prev.some((m) => m._id === incomingMsg._id || (incomingMsg.whatsappMessageId && m.whatsappMessageId === incomingMsg.whatsappMessageId))
              ? prev
              : [...prev, incomingMsg]
          );
          if (incomingMsg.direction === 'inbound') {
            setInboundTypingCustomerId((prevId) => (prevId === custId ? null : prevId));
          }
        }
        setCustomers((prev) => {
          const exists = prev.some((c) => c._id === custId);
          if (!exists) return prev;
          const updated = prev.map((c) => {
            if (c._id !== custId) return c;
            const nextDirection: 'inbound' | 'outbound' =
              incomingMsg?.direction === 'outbound' || incomingMsg?.direction === 'inbound'
                ? incomingMsg.direction
                : c.lastMessagePreview?.direction || 'inbound';
            return {
              ...c,
              lastInteraction: incomingMsg?.createdAt || new Date().toISOString(),
              ...(incomingMsg?.direction === 'inbound'
                ? {
                    lastMessageReceivedAt: incomingMsg.createdAt || new Date().toISOString(),
                    unreadCount:
                      activeCustomerIdRef.current === custId ? 0 : (c.unreadCount || 0) + 1,
                  }
                : {}),
              lastMessagePreview: {
                content: incomingMsg?.content || c.lastMessagePreview?.content || '',
                direction: nextDirection,
                createdAt: incomingMsg?.createdAt || new Date().toISOString(),
              },
            };
          });
          return [...updated].sort((a, b) => {
            const ta = a.lastInteraction ? new Date(a.lastInteraction).getTime() : 0;
            const tb = b.lastInteraction ? new Date(b.lastInteraction).getTime() : 0;
            return tb - ta;
          });
        });
        return;
      }

      if (eventName === 'message:reaction') {
        const d = data as unknown as {
          messageId?: string;
          whatsappMessageId?: string;
          agentReaction?: string;
          customerReaction?: string;
          customerId?: string;
        };
        const targetMsgId = d?.messageId ? String(d.messageId) : '';
        const targetWamid = d?.whatsappMessageId || '';
        if (targetMsgId || targetWamid) {
          setMessages((prev) =>
            prev.map((m) =>
              (targetMsgId && m._id === targetMsgId) ||
              (targetWamid && m.whatsappMessageId === targetWamid)
                ? {
                    ...m,
                    ...(d.agentReaction !== undefined ? { agentReaction: d.agentReaction } : {}),
                    ...(d.customerReaction !== undefined ? { customerReaction: d.customerReaction } : {}),
                  }
                : m
            )
          );
        }
        return;
      }

      if (eventName === 'message:deleted') {
        const d = data as unknown as { messageId?: string; messageIds?: string[] };
        const idSet = new Set<string>([
          ...(d?.messageId ? [String(d.messageId)] : []),
          ...(Array.isArray(d?.messageIds) ? d.messageIds.map(String) : []),
        ]);
        if (idSet.size > 0) {
          setMessages((prev) => prev.filter((m) => !idSet.has(m._id)));
        }
        return;
      }

      if (eventName === 'message:edited' || eventName === 'message:updated') {
        const d = data as unknown as {
          messageId?: string;
          content?: string;
          transcription?: string;
          status?: Message['status'];
        };
        if (d?.messageId) {
          const targetId = String(d.messageId);
          setMessages((prev) =>
            prev.map((m) =>
              m._id === targetId
                ? {
                    ...m,
                    ...(d.content !== undefined ? { content: d.content } : {}),
                    ...(d.transcription !== undefined ? { transcription: d.transcription } : {}),
                    ...(d.status !== undefined ? { status: d.status } : {}),
                  }
                : m
            )
          );
        }
        return;
      }

      if (eventName === 'message:status_updated') {
        const d = data as unknown as {
          messageId?: string;
          whatsappMessageId?: string;
          wamid?: string;
          status?: Message['status'];
          customerId?: string;
        };
        const nextStatus = d?.status;
        const targetMsgId = d?.messageId ? String(d.messageId) : '';
        const targetWamid = d?.whatsappMessageId || d?.wamid || '';
        if (nextStatus && (targetMsgId || targetWamid)) {
          setMessages((prev) =>
            prev.map((m) => {
              if (
                (targetMsgId && m._id === targetMsgId) ||
                (targetWamid && m.whatsappMessageId === targetWamid)
              ) {
                return { ...m, status: nextStatus };
              }
              return m;
            })
          );
        }
        return;
      }

      if (eventName === 'presence:viewing') {
        const d = data as unknown as {
          customerId?: string;
          viewers?: Array<{ userId: string; userName: string; state: 'viewing' | 'typing' }>;
        };
        if (d?.customerId && String(d.customerId) === activeCustomerIdRef.current) {
          const meId = String(currentAgent?.id || currentAgent?._id || '');
          setActiveViewers(
            (Array.isArray(d.viewers) ? d.viewers : []).filter((v) => String(v.userId) !== meId)
          );
        }
        return;
      }

      if (eventName === 'typing:inbound') {
        const d = data as unknown as { customerId?: string };
        if (d?.customerId) {
          setInboundTypingCustomerId(String(d.customerId));
          window.setTimeout(() => {
            setInboundTypingCustomerId((cur) => (cur === String(d.customerId) ? null : cur));
          }, 6000);
        }
        return;
      }

      if (eventName === 'cx:risk_flagged') {
        showToast(`CX Risk Flagged (${data?.name || 'Client'}): ${data?.cxRisk?.reason || 'Manager attention needed'}`, 'error');
        fetchCustomers();
        return;
      }

      if (eventName === 'sla:reassigned') {
        showToast(`SLA Reassigned: ${data?.name || data?.phone || 'Lead'} -> ${data?.newAgentName || 'Next Agent'}`);
        fetchCustomers();
        return;
      }

      if (eventName === 'notification:mention') {
        showToast(`@${data?.targetUserName || 'Team'} mentioned by ${data?.mentionedBy || 'Staff'} in ${data?.customerName || 'chat'}`);
        return;
      }

      if (eventName === 'notification:reminder') {
        showToast(`Reminder: ${data?.customerName || ''} — ${data?.reminderText || 'Follow up'}`);
        return;
      }

      if (eventName === 'channel:coex_health_warning' || eventName === 'channel:health_updated') {
        const chEvt = (data || {}) as Record<string, unknown>;
        const pid = String(chEvt.phoneNumberId || chEvt.channelId || '');
        if (pid) {
          setLiveChannelHealthMap((prev) => ({
            ...prev,
            [pid]: {
              ...prev[pid],
              ...(chEvt.healthStatus
                ? { healthStatus: chEvt.healthStatus as 'active' | 'needs_reauth' | 'disconnected' }
                : {}),
              ...(chEvt.lastAppActivityAt
                ? { lastAppActivityAt: String(chEvt.lastAppActivityAt) }
                : {}),
            },
          }));
        }
        if (chEvt.message) {
          showToast(String(chEvt.message), chEvt.severity === 'critical' ? 'error' : undefined);
        }
        return;
      }

      if (eventName === 'channel:circuit_breaker_tripped' || eventName === 'channel:circuit_breaker_reset') {
        const chEvt = (data || {}) as Record<string, unknown>;
        const pid = String(chEvt.phoneNumberId || chEvt.channelId || '');
        if (pid) {
          setLiveChannelHealthMap((prev) => ({
            ...prev,
            [pid]: {
              ...prev[pid],
              status: eventName === 'channel:circuit_breaker_reset' ? 'CONNECTED' : String(chEvt.status || 'PAYMENT_ISSUE'),
              circuitBreakerReason:
                eventName === 'channel:circuit_breaker_reset' ? undefined : String(chEvt.reason || ''),
            },
          }));
        }
        window.dispatchEvent(new Event('tharo:metadata_updated'));
      }
    };

    window.addEventListener('tharo:realtime', onRealtime);
    return () => window.removeEventListener('tharo:realtime', onRealtime);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentAgent, agentDirectoryLoaded, tenant, activeCustomer]);

  const fetchGroups = async () => {
    if (!tenant) return;
    await Promise.resolve();
    setIsLoadingGroups(true);
    try {
      const qs = new URLSearchParams({ tenantId: tenant.id });
      if (debouncedSearch) qs.set('search', debouncedSearch);
      const res = await apiClient<{ groups?: WhatsAppGroup[] }>(`/api/groups?${qs.toString()}`);
      const list = Array.isArray(res?.groups) ? res.groups : [];
      setGroups(list);
      if (activeGroupIdRef.current) {
        const updated = list.find((g) => g._id === activeGroupIdRef.current);
        if (updated) setActiveGroup(updated);
      }
    } catch {
      setGroups([]);
    } finally {
      setIsLoadingGroups(false);
    }
  };

  const fetchGroupMessages = async (groupId: string) => {
    if (!tenant) return;
    await Promise.resolve();
    setIsLoadingGroupMessages(true);
    try {
      const res = await apiClient<{ group?: WhatsAppGroup; messages?: Message[] }>(
        `/api/groups/${groupId}/messages?tenantId=${tenant.id}`
      );
      setGroupMessages(Array.isArray(res?.messages) ? res.messages : []);
      if (res?.group) setActiveGroup(res.group);
    } catch {
      setGroupMessages([]);
    } finally {
      setIsLoadingGroupMessages(false);
    }
  };

  const handleSendGroupMessage = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!tenant || !activeGroup || !groupInputText.trim() || isSendingGroupMsg) return;
    const text = groupInputText.trim();
    setIsSendingGroupMsg(true);
    setGroupInputText('');
    try {
      await apiClient(`/api/groups/${activeGroup._id}/messages`, {
        method: 'POST',
        body: JSON.stringify({ tenantId: tenant.id, text }),
      });
      await fetchGroupMessages(activeGroup._id);
      await fetchGroups();
    } catch (err: unknown) {
      setGroupInputText(text);
      showToast(getErrorMessage(err, 'Failed to send group message.'), 'error');
    } finally {
      setIsSendingGroupMsg(false);
    }
  };

  const handleDeleteGroup = async (group: WhatsAppGroup) => {
    if (!tenant) return;
    try {
      await apiClient(`/api/groups/${group._id}?tenantId=${tenant.id}`, { method: 'DELETE' });
      if (activeGroup?._id === group._id) {
        setActiveGroup(null);
        setGroupMessages([]);
        setIsGroupDrawerOpen(false);
      }
      showToast(`Group "${group.subject}" removed.`);
      await fetchGroups();
    } catch (err: unknown) {
      showToast(getErrorMessage(err, 'Could not remove group.'), 'error');
    }
  };

  useEffect(() => {
    let active = true;
    queueMicrotask(() => {
      if (active) fetchGroups();
    });
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tenant?.id, debouncedSearch]);

  const activeGrpId = activeGroup?._id;
  useEffect(() => {
    activeGroupIdRef.current = activeGrpId || null;
    let active = true;
    queueMicrotask(() => {
      if (!active) return;
      if (activeGrpId) {
        fetchGroupMessages(activeGrpId);
        setIsGroupSummaryOpen(false);
        setGroupSummaryData(null);
        setInviteMemberQuery('');
        setSelectedInviteIds([]);
      } else {
        setGroupMessages([]);
        setIsGroupDrawerOpen(false);
        setIsGroupSummaryOpen(false);
        setGroupSummaryData(null);
        setInviteMemberQuery('');
        setSelectedInviteIds([]);
      }
    });
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeGrpId]);

  const handleInviteGroupMembers = async () => {
    if (!tenant || !activeGroup || selectedInviteIds.length === 0 || isInvitingGroupMembers) return;
    setIsInvitingGroupMembers(true);
    try {
      const res = await apiClient<{ group?: WhatsAppGroup; invitedCount?: number }>(
        `/api/groups/${activeGroup._id}/invite?tenantId=${tenant.id}`,
        {
          method: 'POST',
          body: JSON.stringify({ customerIds: selectedInviteIds }),
        }
      );
      if (res?.group) {
        setActiveGroup(res.group);
        setGroups((prev) => prev.map((g) => (g._id === res.group!._id ? res.group! : g)));
      } else {
        await fetchGroups();
      }
      const count = res?.invitedCount ?? selectedInviteIds.length;
      setSelectedInviteIds([]);
      setInviteMemberQuery('');
      showToast(`Invited ${count} member${count === 1 ? '' : 's'} to ${activeGroup.subject}`);
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Unable to invite members.', 'error');
    } finally {
      setIsInvitingGroupMembers(false);
    }
  };

  const fetchGroupAiSummary = async (groupId: string, days: string = groupSummaryDays) => {
    if (!tenant) return;
    setIsLoadingGroupSummary(true);
    try {
      const res = await apiClient<GroupSummaryData>(
        `/api/groups/${groupId}/ai-summary?tenantId=${tenant.id}&days=${encodeURIComponent(days)}`
      );
      setGroupSummaryData(res || null);
    } catch (err: unknown) {
      showToast(getErrorMessage(err, 'Could not generate group AI summary.'), 'error');
    } finally {
      setIsLoadingGroupSummary(false);
    }
  };

  useEffect(() => {
    activeCustomerIdRef.current = activeCustId || null;
    let active = true;
    queueMicrotask(() => {
      if (!active) return;
      if (activeCustId) {
        setActiveGroup(null);
        didUserCloseChatRef.current = false;
        fetchMessages(activeCustId);
        setIsInternalNote(false); // Reset note mode when switching customers
        setSlashTriggerState(null);
        setPendingMediaAttachment(null);
        setReplyChannelId('auto');
        setSendError(null);
      } else {
        setMessages([]);
        setSlashTriggerState(null);
        setPendingMediaAttachment(null);
      }
    });
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeCustId]);

  // Periodic silent catch-up sync for active chat thread (with document.hidden battery/CPU guard)
  useEffect(() => {
    if (!activeCustomer) return;

    const interval = setInterval(() => {
      if (typeof document !== 'undefined' && !document.hidden) {
        const custId = activeCustomer._id;
        const url = tenant ? `/api/customers/${custId}/messages?tenantId=${tenant.id}` : `/api/customers/${custId}/messages`;
        apiClient(url).then(res => {
          if (res?.messages) {
            setMessages(prev => {
              const existingIds = new Set(prev.map(m => m._id));
              const hasNew = res.messages.some((m: Message) => !existingIds.has(m._id));
              const hasChanges = res.messages.some((m: Message) => {
                const existing = prev.find(p => p._id === m._id);
                if (!existing) return true;
                return (
                  existing.agentReaction !== m.agentReaction ||
                  existing.customerReaction !== m.customerReaction ||
                  existing.status !== m.status ||
                  existing.isDeleted !== m.isDeleted
                );
              });
              if (!hasNew && !hasChanges && prev.length === res.messages.length) return prev;
              return [...res.messages].sort(
                (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
              );
            });
          }
        }).catch(() => { });
      }
    }, 5000);

    return () => clearInterval(interval);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeCustomer?._id, tenant?.id]);

  // Re-sync messages and contacts on window focus or network reconnect
  useEffect(() => {
    const handleReconnected = () => {
      if (activeCustomer) {
        fetchMessages(activeCustomer._id);
      }
      fetchCustomers();
    };

    window.addEventListener('focus', handleReconnected);
    window.addEventListener('online', handleReconnected);
    return () => {
      window.removeEventListener('focus', handleReconnected);
      window.removeEventListener('online', handleReconnected);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeCustomer?._id]);

  const messagesContainerRef = useRef<HTMLDivElement>(null);
  const isNearBottomRef = useRef<boolean>(true);
  const prevScrollCustomerIdRef = useRef<string | null>(null);

  const scrollToBottom = (behavior: ScrollBehavior = 'smooth', allowWindowScroll = true) => {
    if (messagesContainerRef.current) {
      messagesContainerRef.current.scrollTo({
        top: messagesContainerRef.current.scrollHeight,
        behavior
      });
    }
    if (allowWindowScroll && messagesEndRef.current) {
      messagesEndRef.current.scrollIntoView({ behavior, block: 'end' });
    }
  };

  const clearFocusScrollTimers = () => {
    if (focusScrollTimersRef.current.length > 0) {
      focusScrollTimersRef.current.forEach((id) => window.clearTimeout(id));
      focusScrollTimersRef.current = [];
    }
  };

  const scheduleKeyboardPinScroll = () => {
    clearFocusScrollTimers();
    scrollToBottom('auto', false);
    const t1 = window.setTimeout(() => scrollToBottom('smooth', false), 140);
    const t2 = window.setTimeout(() => scrollToBottom('smooth', false), 320);
    focusScrollTimersRef.current = [t1, t2];
  };

  useEffect(() => {
    return () => clearFocusScrollTimers();
  }, []);

  useEffect(() => {
    const curCustId = activeCustomer?._id || null;
    const isThreadSwitch = prevScrollCustomerIdRef.current !== curCustId;
    if (isThreadSwitch) {
      prevScrollCustomerIdRef.current = curCustId;
      isNearBottomRef.current = true;
      scrollToBottom('auto', false);
      return;
    }
    if (isNearBottomRef.current) {
      scrollToBottom('auto', false);
    }
  }, [messages, activeCustomer?._id]);

  // Keep chat pinned to bottom when mobile keyboard opens or visualViewport shrinks (without scrollIntoView viewport pan loop)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    let resizeRaf: number | null = null;
    let lastHeight = window.visualViewport?.height ?? window.innerHeight;

    const handleViewportChange = () => {
      const nextHeight = window.visualViewport?.height ?? window.innerHeight;
      if (Math.abs(nextHeight - lastHeight) < 8) return;
      lastHeight = nextHeight;
      if (resizeRaf !== null) return;
      resizeRaf = window.requestAnimationFrame(() => {
        resizeRaf = null;
        if (isNearBottomRef.current) {
          scrollToBottom('auto', false);
        }
      });
    };

    window.visualViewport?.addEventListener('resize', handleViewportChange);
    window.addEventListener('resize', handleViewportChange);

    return () => {
      if (resizeRaf !== null) window.cancelAnimationFrame(resizeRaf);
      window.visualViewport?.removeEventListener('resize', handleViewportChange);
      window.removeEventListener('resize', handleViewportChange);
    };
  }, []);

  // Ephemeral Agent Collision Presence Heartbeat (12s TTL on backend)
  useEffect(() => {
    if (!tenant?.id || !activeCustomer?._id) return;
    const custId = activeCustomer._id;
    const sendPresence = (state: 'viewing' | 'typing' | 'left') => {
      void apiClient(`/api/customers/${custId}/presence?tenantId=${encodeURIComponent(tenant.id)}`, {
        method: 'POST',
        body: JSON.stringify({
          state,
          userName: currentAgent?.name || 'Teammate',
        }),
      })
        .then((res: { viewers?: Array<{ userId: string; userName: string; state: 'viewing' | 'typing' }> }) => {
          if (state !== 'left' && Array.isArray(res?.viewers)) {
            const meId = String(currentAgent?.id || currentAgent?._id || '');
            setActiveViewers(res.viewers.filter((v) => String(v.userId) !== meId));
          }
        })
        .catch(() => {});
    };

    sendPresence(inputText.trim() ? 'typing' : 'viewing');
    const hb = window.setInterval(() => {
      if (!document.hidden) {
        sendPresence(inputText.trim() ? 'typing' : 'viewing');
      }
    }, 9000);

    return () => {
      window.clearInterval(hb);
      sendPresence('left');
    };
  }, [tenant?.id, activeCustomer?._id, currentAgent?.id, currentAgent?._id, currentAgent?.name, inputText]);

  // Compute 24-hour window status + 72-hour CTWA free-entry countdown
  const get24HourStatus = () => {
    if (!activeCustomer || !activeCustomer.lastMessageReceivedAt) {
      return {
        isOpen: false,
        text: '24h Window Closed: Template Required',
        shortText: '24h Closed · Template',
        hoursLeft: 0,
      };
    }
    const lastReceived = new Date(activeCustomer.lastMessageReceivedAt).getTime();
    const diffHours = (nowMs - lastReceived) / (1000 * 60 * 60);

    if (diffHours < 24) {
      const remaining = Math.max(0, Math.floor(24 - diffHours));
      return {
        isOpen: true,
        text: `24h Window Active (${remaining}h remaining)`,
        shortText: `24h Active · ${remaining}h left`,
        hoursLeft: remaining,
      };
    } else {
      return {
        isOpen: false,
        text: '24h Window Expired: Template Required',
        shortText: '24h Expired · Template',
        hoursLeft: 0,
      };
    }
  };

  const ctwaFreeHoursLeft = (() => {
    const exp = activeCustomer?.ctwaFreeEntryPointExpiresAt;
    if (!exp) return 0;
    const msLeft = new Date(exp).getTime() - nowMs;
    return msLeft > 0 ? Math.max(1, Math.ceil(msLeft / (1000 * 60 * 60))) : 0;
  })();

  // Date separator helpers
  const getDateLabel = (dateStr: string) => {
    const date = new Date(dateStr);
    const today = new Date();
    const yesterday = new Date(today);
    yesterday.setDate(yesterday.getDate() - 1);
    if (date.toDateString() === today.toDateString()) return 'Today';
    if (date.toDateString() === yesterday.toDateString()) return 'Yesterday';
    return date.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
  };

  const shouldShowDateSeparator = (messages: Message[], index: number): boolean => {
    if (index === 0) return true;
    const curr = new Date(messages[index].createdAt).toDateString();
    const prev = new Date(messages[index - 1].createdAt).toDateString();
    return curr !== prev;
  };

  const fetchMagicRepliesForCurrent = async (mode: 'deterministic' | 'pipo' = 'deterministic') => {
    if (!tenant || !activeCustomer) return;
    if (mode === 'pipo') {
      setIsLoadingPipoReplies(true);
    } else {
      setIsLoadingMagicReplies(true);
    }
    try {
      const res = await apiClient<{
        suggestions?: Array<{ title: string; tone: string; text: string }>;
        provider?: string;
      }>(
        `/api/customers/${activeCustomer._id}/suggest-reply?tenantId=${tenant.id}`,
        {
          method: 'POST',
          body: JSON.stringify({
            draftHint: inputText.trim() || undefined,
            ...(mode === 'pipo' ? { mode: 'pipo' } : {}),
          }),
        }
      );
      setMagicReplyOptions(Array.isArray(res.suggestions) ? res.suggestions : []);
      setMagicReplyProvider(res.provider || mode);
    } catch (err: unknown) {
      showToast(getErrorMessage(err, 'Unable to generate AI suggestions right now'), 'error');
      if (mode === 'deterministic') {
        setIsMagicReplyOpen(false);
      }
    } finally {
      if (mode === 'pipo') {
        setIsLoadingPipoReplies(false);
      } else {
        setIsLoadingMagicReplies(false);
      }
    }
  };

  const handleOpenMagicReplies = async () => {
    if (!tenant || !activeCustomer) return;
    const nextOpen = !isMagicReplyOpen;
    setIsScheduleSendOpen(false);
    setIsLocationPopoverOpen(false);
    setIsEmojiPickerOpen(false);
    setShowQuickActions(false);
    setIsManagingQuickReplies(false);
    setIsMagicReplyOpen(nextOpen);
    if (!nextOpen) return;
    await fetchMagicRepliesForCurrent();
  };

  const persistQuickReplyPresets = async (
    nextPresets: Array<{ id: string; title: string; tone?: string; text: string }>,
    toastMsg: string
  ) => {
    if (!tenant) return;
    setIsSavingQuickReplies(true);
    try {
      await apiClient(`/api/tenants/${encodeURIComponent(tenant.slug || tenant.id)}/settings`, {
        method: 'PUT',
        body: JSON.stringify({ settings: { quickReplyPresets: nextPresets } }),
      });
      setCustomQuickRepliesOverride({ tenantId: tenant.id, items: nextPresets });
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new Event('tharo:metadata_updated'));
      }
      showToast(toastMsg);
      await fetchMagicRepliesForCurrent();
    } catch (err: unknown) {
      showToast(getErrorMessage(err, 'Failed to save quick replies'), 'error');
    } finally {
      setIsSavingQuickReplies(false);
    }
  };

  const handleAddQuickReplyPreset = async (e: React.FormEvent) => {
    e.preventDefault();
    const title = newQuickReplyTitle.trim();
    const text = newQuickReplyText.trim();
    if (!title || !text) {
      showToast('Enter both a title and message text', 'error');
      return;
    }
    const nextItem = {
      id: `qr_${nowEpochMs()}`,
      title,
      tone: newQuickReplyTone.trim() || 'Custom',
      text,
    };
    await persistQuickReplyPresets([nextItem, ...customQuickReplies], 'Quick reply added');
    setNewQuickReplyTitle('');
    setNewQuickReplyText('');
  };

  const handleDeleteQuickReplyPreset = async (presetId: string) => {
    const nextList = customQuickReplies.filter((q) => q.id !== presetId);
    await persistQuickReplyPresets(nextList, 'Quick reply removed');
  };

  const loadPendingScheduledMessages = async (custId: string) => {
    if (!tenant) return;
    try {
      const res = await apiClient<{ scheduledMessages?: ScheduledMessageJob[] }>(
        `/api/customers/${custId}/scheduled-messages?tenantId=${tenant.id}`
      );
      setPendingScheduledMsgs(Array.isArray(res.scheduledMessages) ? res.scheduledMessages : []);
    } catch {
      setPendingScheduledMsgs([]);
    }
  };

  const handleOpenSchedulePopover = async () => {
    if (!tenant || !activeCustomer) return;
    const nextOpen = !isScheduleSendOpen;
    setIsMagicReplyOpen(false);
    setIsLocationPopoverOpen(false);
    setIsEmojiPickerOpen(false);
    setShowQuickActions(false);
    setIsScheduleSendOpen(nextOpen);
    if (!nextOpen) return;
    setScheduleDraftText(inputText.trim());
    await loadPendingScheduledMessages(activeCustomer._id);
  };

  const handleConfirmScheduleSend = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!tenant || !activeCustomer || isSchedulingSend) return;
    const textToSchedule = (scheduleDraftText || inputText).trim();
    if (!textToSchedule) {
      showToast('Type a message before scheduling.', 'error');
      return;
    }
    const isoTarget = buildZonedIsoDateTime(scheduleDate, scheduleTime || '10:00', tenantTimezone);
    setIsSchedulingSend(true);
    try {
      await apiClient(`/api/customers/${activeCustomer._id}/schedule-message?tenantId=${tenant.id}`, {
        method: 'POST',
        body: JSON.stringify({
          scheduledAt: isoTarget,
          customText: textToSchedule,
          channelId: resolveOutboundChannelId(activeCustomer),
        }),
      });
      setInputText('');
      setScheduleDraftText('');
      showToast(`Message scheduled for ${scheduleDate} ${scheduleTime}`);
      await loadPendingScheduledMessages(activeCustomer._id);
      await fetchMessages(activeCustomer._id);
    } catch (err: unknown) {
      showToast(getErrorMessage(err, 'Failed to schedule message'), 'error');
    } finally {
      setIsSchedulingSend(false);
    }
  };

  const handleCancelScheduledSend = async (jobId: string) => {
    if (!tenant || !activeCustomer) return;
    try {
      await apiClient(`/api/customers/${activeCustomer._id}/scheduled-messages/${jobId}?tenantId=${tenant.id}`, {
        method: 'DELETE',
      });
      await loadPendingScheduledMessages(activeCustomer._id);
      showToast('Scheduled send cancelled.');
    } catch (err: unknown) {
      showToast(getErrorMessage(err, 'Unable to cancel scheduled send'), 'error');
    }
  };

  const handleResolveCxRisk = async () => {
    if (!tenant || !activeCustomer) return;
    try {
      await apiClient(`/api/customers/${activeCustomer._id}/cx-surveillance/resolve?tenantId=${tenant.id}`, {
        method: 'POST',
      });
      const updated = { ...activeCustomer, cxRisk: { flagged: false } };
      onSelectCustomer(updated);
      setCustomers((prev) => prev.map((c) => (c._id === activeCustomer._id ? updated : c)));
      showToast('CX Risk alert resolved.');
    } catch (err: unknown) {
      showToast(getErrorMessage(err, 'Could not resolve CX Risk alert'), 'error');
    }
  };

  const dispatchMessagePayload = async (params: {
    tempId?: string;
    content: string;
    attachment?: { url: string; type: SnippetMediaType; title?: string } | null;
    replyPayload?: Message['replyTo'];
    replyToMessageId?: string;
    isNote: boolean;
  }) => {
    if (!tenant || !activeCustomer) return;
    const { tempId, content, attachment, replyPayload, replyToMessageId, isNote } = params;

    if (isNote) {
      await apiClient(`/api/customers/${activeCustomer._id}/notes?tenantId=${tenant.id}`, {
        method: 'POST',
        body: JSON.stringify({
          content,
          note: content,
          tenantId: tenant.id,
          replyTo: replyPayload,
        }),
      });
      await fetchMessages(activeCustomer._id);
      await fetchCustomers();
      return;
    }

    const res = await apiClient<{
      message?: Message;
      savedMessage?: Message;
      wamid?: string;
    }>('/api/messages/send', {
      method: 'POST',
      body: JSON.stringify({
        tenantId: tenant.id,
        customerId: activeCustomer._id,
        to: activeCustomer.phone,
        ...(resolveOutboundChannelId(activeCustomer)
          ? { channelId: resolveOutboundChannelId(activeCustomer) }
          : {}),
        ...(content ? { customText: content } : {}),
        ...(attachment
          ? {
              mediaUrl: attachment.url,
              mediaType: attachment.type,
              fileName: attachment.title,
            }
          : {}),
        replyTo: replyPayload,
        replyToMessageId,
      }),
    });

    const serverMsg = res?.message || res?.savedMessage;
    if (tempId) {
      setMessages((prev) =>
        prev.map((m) =>
          m._id === tempId
            ? serverMsg
              ? serverMsg
              : {
                  ...m,
                  _id: res?.wamid ? `srv_${res.wamid}` : m._id,
                  whatsappMessageId: res?.wamid || m.whatsappMessageId,
                  status: 'sent',
                }
            : m
        )
      );
    } else if (serverMsg) {
      setMessages((prev) => (prev.some((m) => m._id === serverMsg._id) ? prev : [...prev, serverMsg]));
    }
    onRefreshWallet();
    emitWorkspaceAction('message_sent', {
      targetName: activeCustomer.name || activeCustomer.phone,
    });
    void fetchCustomers();
  };

  const handleUploadMediaFile = async (file: File) => {
    if (!tenant || !file) return;
    setIsUploadingMedia(true);
    setSendError(null);
    try {
      const formData = new FormData();
      formData.append('file', file);
      formData.append('tenantId', tenant.id);
      const token = await (await import('@/lib/api')).getAuthToken();
      const uploadRes = await fetch(`/api/media/upload?tenantId=${encodeURIComponent(tenant.id)}`, {
        method: 'POST',
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        body: formData,
      });
      const json = (await uploadRes.json().catch(() => ({}))) as {
        mediaUrl?: string;
        publicUrl?: string;
        url?: string;
        error?: string;
      };
      if (!uploadRes.ok) {
        throw new Error(json?.error || 'Failed to upload media file.');
      }
      const resolvedUrl = json.mediaUrl || json.publicUrl || json.url;
      if (!resolvedUrl) throw new Error('Upload succeeded without a public media URL.');

      const mime = String(file.type || '').toLowerCase();
      const detectedType: SnippetMediaType = mime.startsWith('video/')
        ? 'video'
        : mime.startsWith('image/')
        ? 'image'
        : 'document';
      setPendingMediaAttachment({ url: resolvedUrl, type: detectedType, title: file.name });
      showToast(`Attached ${file.name}`);
    } catch (err: unknown) {
      setSendError(getErrorMessage(err, 'Failed to upload file.'));
    } finally {
      setIsUploadingMedia(false);
    }
  };

  const [updatingBotMode, setUpdatingBotMode] = useState(false);

  const handleToggleBotMode = async (nextMode: 'pipo' | 'human') => {
    if (!tenant || !activeCustomer || updatingBotMode) return;
    const prevCustomer = activeCustomer;
    const optimisticCustomer: Customer = {
      ...activeCustomer,
      botMode: nextMode,
      botMutedUntil: undefined,
      aiAutoReplyDisabled: nextMode === 'pipo' ? false : activeCustomer.aiAutoReplyDisabled,
    };
    setUpdatingBotMode(true);
    onSelectCustomer(optimisticCustomer);
    setCustomers((prev) => prev.map((c) => (c._id === activeCustomer._id ? optimisticCustomer : c)));
    try {
      const res = await apiClient<{ botMode?: 'pipo' | 'human'; customer?: Customer }>(
        `/api/customers/${activeCustomer._id}/bot-mode?tenantId=${tenant.id}`,
        {
          method: 'PATCH',
          body: JSON.stringify({ botMode: nextMode }),
        }
      );
      const committed = res?.customer || optimisticCustomer;
      onSelectCustomer(committed);
      setCustomers((prev) => prev.map((c) => (c._id === activeCustomer._id ? committed : c)));
      showToast(
        nextMode === 'human'
          ? 'Human mode active — Pipo AI paused on this thread'
          : 'Pipo 24×7 active — AI auto-replies resumed'
      );
    } catch (err: unknown) {
      onSelectCustomer(prevCustomer);
      setCustomers((prev) => prev.map((c) => (c._id === prevCustomer._id ? prevCustomer : c)));
      showToast(getErrorMessage(err, 'Failed to switch Pipo / Human mode'), 'error');
    } finally {
      setUpdatingBotMode(false);
    }
  };

  const handleSnoozeCustomer = async (minutes: number | null) => {
    if (!tenant || !activeCustomer) return;
    try {
      const res = await apiClient<{ snoozedUntil?: string | null; customer?: Customer }>(
        `/api/customers/${activeCustomer._id}/snooze?tenantId=${tenant.id}`,
        {
          method: 'POST',
          body: JSON.stringify(minutes === null ? { clear: true, snoozedUntil: null } : { minutes }),
        }
      );
      setIsSnoozePopoverOpen(false);
      onSelectCustomer({
        ...activeCustomer,
        snoozedUntil: res?.snoozedUntil || undefined,
      });
      showToast(minutes === null ? 'Conversation unsnoozed' : `Snoozed for ${minutes >= 60 ? `${Math.round(minutes / 60)}h` : `${minutes}m`}`);
      void fetchCustomers();
    } catch (err: unknown) {
      showToast(getErrorMessage(err, 'Failed to update snooze'), 'error');
    }
  };

  const handleBulkChatAction = async (
    action: 'resolve' | 'snooze_2h' | 'assign' | 'add_tag',
    extra?: { agentId?: string; tag?: string }
  ) => {
    if (!tenant || selectedCustomerIds.length === 0 || isApplyingBulkChatAction) return;
    setIsApplyingBulkChatAction(true);
    try {
      if (action === 'resolve') {
        await apiClient(`/api/customers/bulk-action?tenantId=${tenant.id}`, {
          method: 'POST',
          body: JSON.stringify({
            customerIds: selectedCustomerIds,
            action: 'set_status',
            chatStatus: 'resolved',
          }),
        });
        showToast(`Resolved ${selectedCustomerIds.length} conversation(s)`);
      } else if (action === 'snooze_2h') {
        await apiClient(`/api/customers/bulk-action?tenantId=${tenant.id}`, {
          method: 'POST',
          body: JSON.stringify({
            customerIds: selectedCustomerIds,
            action: 'snooze',
            minutes: 120,
          }),
        });
        showToast(`Snoozed ${selectedCustomerIds.length} conversation(s) for 2h`);
      } else if (action === 'assign' && extra?.agentId !== undefined) {
        await apiClient(`/api/customers/bulk-assign?tenantId=${tenant.id}`, {
          method: 'POST',
          body: JSON.stringify({
            customerIds: selectedCustomerIds,
            agentId: extra.agentId || null,
          }),
        });
        setIsBulkAssignOpen(false);
        showToast(`Assigned ${selectedCustomerIds.length} conversation(s)`);
      } else if (action === 'add_tag' && extra?.tag?.trim()) {
        await apiClient(`/api/customers/bulk-tags?tenantId=${tenant.id}`, {
          method: 'POST',
          body: JSON.stringify({
            customerIds: selectedCustomerIds,
            action: 'add',
            tags: [extra.tag.trim()],
          }),
        });
        setBulkTagInput('');
        setIsBulkTagOpen(false);
        showToast(`Tagged ${selectedCustomerIds.length} conversation(s)`);
      }
      setIsContactSelectionMode(false);
      setSelectedCustomerIds([]);
      void fetchCustomers();
    } catch (err: unknown) {
      showToast(getErrorMessage(err, 'Bulk action failed'), 'error');
    } finally {
      setIsApplyingBulkChatAction(false);
    }
  };

  const handleDispatchInteractive = async (payload: InteractiveDispatchPayload) => {
    if (!tenant || !activeCustomer) return;
    await apiClient('/api/messages/send', {
      method: 'POST',
      body: JSON.stringify({
        tenantId: tenant.id,
        customerId: activeCustomer._id,
        to: activeCustomer.phone,
        ...(resolveOutboundChannelId(activeCustomer)
          ? { channelId: resolveOutboundChannelId(activeCustomer) }
          : {}),
        ...payload,
      }),
    });
    await fetchMessages(activeCustomer._id);
    onRefreshWallet();
    showToast('Interactive message sent');
  };

  const handleRetryFailedMessage = async (failedMsg: Message) => {
    if (!tenant || !activeCustomer) return;
    setMessages((prev) =>
      prev.map((m) => (m._id === failedMsg._id ? { ...m, status: 'pending' } : m))
    );
    try {
      await dispatchMessagePayload({
        tempId: failedMsg._id,
        content: failedMsg.content,
        attachment: failedMsg.mediaUrl
          ? {
              url: failedMsg.mediaUrl,
              type: (['video', 'document', 'audio'].includes(failedMsg.messageType)
                ? failedMsg.messageType
                : 'image') as SnippetMediaType,
              title: failedMsg.fileName,
            }
          : null,
        replyPayload: failedMsg.replyTo,
        replyToMessageId: failedMsg.contextMessageId,
        isNote: false,
      });
    } catch {
      setMessages((prev) =>
        prev.map((m) => (m._id === failedMsg._id ? { ...m, status: 'failed' } : m))
      );
    }
  };

  const handleSendMessage = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!tenant || !activeCustomer || (!inputText.trim() && !pendingMediaAttachment) || isSending) return;

    setIsSending(true);
    setSendError(null);
    const content = inputText.trim();
    const currentReply = replyingToMessage;
    const currentAttachment = pendingMediaAttachment;
    setInputText('');
    setReplyingToMessage(null);
    setSlashTriggerState(null);
    setPendingMediaAttachment(null);

    const replyPayload = currentReply ? {
      messageId: currentReply._id,
      content: currentReply.content,
      senderName: currentReply.direction === 'outbound' ? 'You' : (activeCustomer.name || activeCustomer.phone),
      direction: currentReply.direction
    } : undefined;

    let tempId: string | undefined;
    if (!isInternalNote) {
      tempId = nextOptimisticMessageId();
      const optimisticType: Message['messageType'] = currentAttachment
        ? (currentAttachment.type as Message['messageType'])
        : 'text';
      const optimisticMsg: Message = {
        _id: tempId,
        tenantId: tenant.id,
        customerId: activeCustomer._id,
        senderType: 'agent',
        senderName: currentAgent?.name || 'You',
        direction: 'outbound',
        isInternalNote: false,
        messageType: optimisticType,
        status: 'pending',
        content: content || (currentAttachment ? `[${currentAttachment.type.toUpperCase()}]` : ''),
        ...(currentAttachment
          ? { mediaUrl: currentAttachment.url, fileName: currentAttachment.title }
          : {}),
        ...(replyPayload ? { replyTo: replyPayload, contextMessageId: currentReply?._id } : {}),
        createdAt: new Date().toISOString(),
      };
      setMessages((prev) => [...prev, optimisticMsg]);
    }

    try {
      await dispatchMessagePayload({
        tempId,
        content,
        attachment: currentAttachment,
        replyPayload,
        replyToMessageId: currentReply?._id,
        isNote: isInternalNote,
      });

      const custId = activeCustomer._id;
      lastTypingSentRef.current = null;
      if (custId) {
        try {
          localStorage.removeItem(`tharo_chat_draft_${tenant.id}_${custId}`);
          sessionStorage.removeItem(`draft_${custId}`);
        } catch {
          // Safe fallback
        }
      }
    } catch (err: unknown) {
      const msg = getErrorMessage(err, 'Failed to send message.');
      setSendError(msg);
      if (tempId) {
        setMessages((prev) =>
          prev.map((m) =>
            m._id === tempId ? { ...m, status: 'failed', errorDetails: msg } : m
          )
        );
      } else {
        setInputText(content);
        if (currentAttachment) setPendingMediaAttachment(currentAttachment);
      }
    } finally {
      setIsSending(false);
    }
  };

  const noteSuggestions = React.useMemo(() => {
    if (!isInternalNote || !mentionTriggerState) return [];
    const q = mentionTriggerState.query;
    const memberItems = (teamAgents || [])
      .filter((a) => {
        if (!q) return true;
        const name = String(a.name || '').toLowerCase();
        const email = String(a.email || '').toLowerCase();
        return name.includes(q) || email.includes(q);
      })
      .slice(0, 5)
      .map((a) => {
        const cleanFirst = String(a.name || '').trim().split(/\s+/)[0]?.replace(/[^A-Za-z0-9._-]/g, '') ||
          String(a.email || '').split('@')[0];
        const initials = String(a.name || a.email || 'U')
          .trim()
          .split(/\s+/)
          .map((p) => p[0])
          .join('')
          .slice(0, 2)
          .toUpperCase();
        return {
          kind: 'member' as const,
          id: String(a.id || a._id || a.email),
          label: a.name || a.email,
          sublabel: a.role || a.email,
          initials,
          insertText: `@${cleanFirst} `,
        };
      });

    const remindPresets = [
      { kind: 'remind' as const, id: 'rem-30m', label: '@remind in 30m', sublabel: 'Alarm in 30 minutes', initials: '', insertText: '@remind in 30m ' },
      { kind: 'remind' as const, id: 'rem-2h', label: '@remind in 2h', sublabel: 'Alarm in 2 hours', initials: '', insertText: '@remind in 2h ' },
      { kind: 'remind' as const, id: 'rem-tmrw', label: '@remind tomorrow 10am', sublabel: 'Alarm tomorrow 10:00 AM', initials: '', insertText: '@remind tomorrow 10am ' },
    ].filter((r) => !q || 'remind'.startsWith(q) || r.label.toLowerCase().includes(q));

    return [...memberItems, ...remindPresets];
  }, [isInternalNote, mentionTriggerState, teamAgents]);

  useEffect(() => {
    let active = true;
    if (tenant?.id && teamAgents.length === 0) {
      queueMicrotask(() => {
        if (active) fetchAgentsDirectory();
      });
    }
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tenant?.id]);

  useEffect(() => {
    let active = true;
    queueMicrotask(() => {
      if (!active) return;
      if (isInternalNote && teamAgents.length === 0 && tenant) {
        fetchAgentsDirectory();
      }
      if (!isInternalNote) {
        setMentionTriggerState(null);
      }
    });
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isInternalNote, tenant?.id]);

  const applyNoteSuggestion = (insertText: string) => {
    if (!mentionTriggerState) return;
    const { startIdx, caretIdx } = mentionTriggerState;
    const nextVal = `${inputText.slice(0, startIdx)}${insertText}${inputText.slice(caretIdx)}`.slice(0, 1024);
    const nextCaret = Math.min(startIdx + insertText.length, nextVal.length);
    setMentionTriggerState(null);
    setInputText(nextVal);
    requestAnimationFrame(() => {
      if (noteTextareaRef.current) {
        noteTextareaRef.current.focus();
        noteTextareaRef.current.setSelectionRange(nextCaret, nextCaret);
      }
    });
  };

  const slashSuggestions = React.useMemo(() => {
    if (isInternalNote || !slashTriggerState) return [];
    const q = slashTriggerState.query;
    return composerSnippets
      .filter((s) => {
        if (!q) return true;
        const cleanCode = s.code.replace(/^\/+/, '').toLowerCase();
        return (
          cleanCode.includes(q) ||
          (s.title || '').toLowerCase().includes(q) ||
          (s.content || '').toLowerCase().includes(q)
        );
      })
      .slice(0, 8);
  }, [isInternalNote, slashTriggerState, composerSnippets]);

  const applySlashSnippet = (snippet: SnippetItem) => {
    if (!slashTriggerState) return;
    const { startIdx, caretIdx } = slashTriggerState;
    const nextVal = `${inputText.slice(0, startIdx)}${snippet.content}${inputText.slice(caretIdx)}`.slice(0, 1024);
    const nextCaret = Math.min(startIdx + snippet.content.length, nextVal.length);
    setSlashTriggerState(null);
    setInputText(nextVal);
    if (snippet.mediaUrl) {
      setPendingMediaAttachment({
        url: snippet.mediaUrl,
        type: snippet.mediaType || 'document',
        title: snippet.title,
      });
    }
    const custId = activeCustomer?._id;
    if (custId) {
      try {
        if (nextVal.trim()) {
          sessionStorage.setItem(`draft_${custId}`, nextVal);
        }
      } catch {
        // Safe fallback
      }
    }
    requestAnimationFrame(() => {
      if (composerTextareaRef.current) {
        composerTextareaRef.current.focus();
        composerTextareaRef.current.setSelectionRange(nextCaret, nextCaret);
      }
    });
  };

  const applyModalSnippetItem = (snippet: SnippetItem) => {
    const nextVal = (inputText ? `${inputText} ${snippet.content}` : snippet.content).slice(0, 1024);
    setInputText(nextVal);
    if (snippet.mediaUrl) {
      setPendingMediaAttachment({
        url: snippet.mediaUrl,
        type: snippet.mediaType || 'document',
        title: snippet.title,
      });
    }
    requestAnimationFrame(() => {
      composerTextareaRef.current?.focus();
    });
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (!isInternalNote && slashTriggerState) {
      if (slashSuggestions.length > 0) {
        if (e.key === 'ArrowDown') {
          e.preventDefault();
          setSlashActiveIdx((prev) => (prev + 1) % slashSuggestions.length);
          return;
        }
        if (e.key === 'ArrowUp') {
          e.preventDefault();
          setSlashActiveIdx((prev) => (prev - 1 + slashSuggestions.length) % slashSuggestions.length);
          return;
        }
        if (e.key === 'Enter' || e.key === 'Tab') {
          e.preventDefault();
          const chosen = slashSuggestions[Math.min(slashActiveIdx, slashSuggestions.length - 1)];
          if (chosen) applySlashSnippet(chosen);
          return;
        }
      }
      if (e.key === 'Escape') {
        e.preventDefault();
        setSlashTriggerState(null);
        return;
      }
    }
    if (isInternalNote && mentionTriggerState && noteSuggestions.length > 0) {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setMentionActiveIdx((prev) => (prev + 1) % noteSuggestions.length);
        return;
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        setMentionActiveIdx((prev) => (prev - 1 + noteSuggestions.length) % noteSuggestions.length);
        return;
      }
      if (e.key === 'Enter' || e.key === 'Tab') {
        e.preventDefault();
        const chosen = noteSuggestions[Math.min(mentionActiveIdx, noteSuggestions.length - 1)];
        if (chosen) applyNoteSuggestion(chosen.insertText);
        return;
      }
      if (e.key === 'Escape') {
        e.preventDefault();
        setMentionTriggerState(null);
        return;
      }
    }
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSendMessage();
    }
  };

  const handleInsertEmoji = (emoji: string) => {
    const textarea = composerTextareaRef.current;
    const start = textarea?.selectionStart ?? inputText.length;
    const end = textarea?.selectionEnd ?? inputText.length;
    const nextValue = `${inputText.slice(0, start)}${emoji}${inputText.slice(end)}`.slice(0, 1024);
    handleInputChange(nextValue);

    const nextCaret = Math.min(start + emoji.length, nextValue.length);
    requestAnimationFrame(() => {
      if (composerTextareaRef.current) {
        composerTextareaRef.current.focus();
        composerTextareaRef.current.setSelectionRange(nextCaret, nextCaret);
      }
    });
  };

  const formatRecordingTimer = (seconds: number): string => {
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  const startVoiceRecording = async () => {
    if (!tenant || !activeCustomer || activeCustomer.optOut || isSendingVoice) return;
    const currentWindow = get24HourStatus();
    if (!currentWindow.isOpen) {
      setSendError('Voice messages can only be sent when the 24-hour window is open.');
      return;
    }
    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices?.getUserMedia ||
      typeof MediaRecorder === 'undefined'
    ) {
      setSendError('Voice recording is not supported in this browser.');
      return;
    }

    setSendError(null);
    setIsEmojiPickerOpen(false);
    setShowQuickActions(false);

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mimeCandidates = [
        'audio/ogg;codecs=opus',
        'audio/mp4',
        'audio/mpeg',
        'audio/webm;codecs=opus',
        'audio/webm',
      ];
      const preferredMime =
        typeof MediaRecorder.isTypeSupported === 'function'
          ? mimeCandidates.find((candidate) => MediaRecorder.isTypeSupported(candidate)) || ''
          : '';

      const recorder = new MediaRecorder(
        stream,
        preferredMime ? { mimeType: preferredMime } : undefined
      );

      mediaStreamRef.current = stream;
      mediaRecorderRef.current = recorder;
      recordedChunksRef.current = [];
      shouldSendOnStopRef.current = false;
      recordingStartedAtRef.current = nowEpochMs();
      setRecordingSeconds(0);
      setIsRecordingVoice(true);

      recorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
          recordedChunksRef.current.push(event.data);
        }
      };

      recorder.onstop = async () => {
        const shouldSend = shouldSendOnStopRef.current;
        const chunks = [...recordedChunksRef.current];
        const elapsedSeconds = Math.max(
          1,
          Math.round((Date.now() - recordingStartedAtRef.current) / 1000)
        );
        const actualMime = recorder.mimeType || preferredMime || 'audio/webm';
        recordedChunksRef.current = [];
        releaseVoiceRecorderResources();
        setIsRecordingVoice(false);
        setRecordingSeconds(0);

        if (!shouldSend || chunks.length === 0) {
          setIsSendingVoice(false);
          return;
        }

        const audioBlob = new Blob(chunks, { type: actualMime });
        const ext = actualMime.includes('mp4')
          ? 'm4a'
          : actualMime.includes('mpeg')
          ? 'mp3'
          : actualMime.includes('ogg')
          ? 'ogg'
          : 'webm';

        const currentReply = replyingToMessage;
        const replyPayload = currentReply
          ? {
              messageId: currentReply._id,
              content: currentReply.content,
              senderName:
                currentReply.direction === 'outbound'
                  ? 'You'
                  : activeCustomer.name || activeCustomer.phone,
              direction: currentReply.direction,
            }
          : undefined;

        const formData = new FormData();
        formData.append('audio', audioBlob, `voice-note-${Date.now()}.${ext}`);
        formData.append('tenantId', tenant.id);
        formData.append('customerId', activeCustomer._id);
        formData.append('durationSeconds', String(elapsedSeconds));
        const outboundVoiceChannelId = resolveOutboundChannelId(activeCustomer);
        if (outboundVoiceChannelId) {
          formData.append('channelId', outboundVoiceChannelId);
        }
        if (currentReply?._id) {
          formData.append('replyToMessageId', currentReply._id);
        }
        if (replyPayload) {
          formData.append('replyTo', JSON.stringify(replyPayload));
        }

        try {
          await apiClient('/api/messages/send-voice', {
            method: 'POST',
            body: formData,
          });
          setReplyingToMessage(null);
          onRefreshWallet();
          emitWorkspaceAction('message_sent', {
            targetName: activeCustomer.name || activeCustomer.phone,
          });
          await fetchMessages(activeCustomer._id);
          await fetchCustomers();
        } catch (err: unknown) {
          setSendError(getErrorMessage(err, 'Failed to send voice message.'));
        } finally {
          setIsSendingVoice(false);
        }
      };

      recorder.start(250);
      recordingTimerRef.current = setInterval(() => {
        setRecordingSeconds(
          Math.max(0, Math.floor((Date.now() - recordingStartedAtRef.current) / 1000))
        );
      }, 250);
    } catch (err: unknown) {
      releaseVoiceRecorderResources();
      setIsRecordingVoice(false);
      setRecordingSeconds(0);
      const errName = err instanceof Error ? err.name : '';
      setSendError(
        errName === 'NotAllowedError'
          ? 'Microphone permission was denied. Enable mic access to record voice notes.'
          : getErrorMessage(err, 'Unable to start voice recording.')
      );
    }
  };

  const cancelVoiceRecording = () => {
    shouldSendOnStopRef.current = false;
    setIsRecordingVoice(false);
    setRecordingSeconds(0);
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    } else {
      releaseVoiceRecorderResources();
    }
  };

  const sendVoiceRecording = () => {
    if (!isRecordingVoice || isSendingVoice) return;
    shouldSendOnStopRef.current = true;
    setIsSendingVoice(true);
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    } else {
      setIsSendingVoice(false);
      releaseVoiceRecorderResources();
    }
  };

  const windowStatus = get24HourStatus();

  return (
    <div
      data-tahoe-tooltip-scope="true"
      className="flex-1 flex overflow-hidden bg-transparent select-none relative font-sans"
    >
      <TahoeDelegatedTooltips />

      {/* LAYER 1: Feathered Sibling Outer Tray Backdrop */}
      {!compactDrawerMode && (
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute -top-2.5 -right-2.5 -bottom-3 -left-3.5 rounded-[34px] z-0 ${
            isDark ? styles.trayGlassDark : styles.trayGlassLight
          }`}
        />
      )}

      {/* Inner Content Container: Optional Multi-Branch Toggle Strip + Split Inbox Columns */}
      <div className="relative z-10 flex-1 flex flex-col min-w-0 min-h-0 overflow-hidden">
        {hasBranchChannelSwitcher && (
          <>
            {isSalonInbox && (
              <div
                data-no-ptr="true"
                className={`${compactDrawerMode ? 'flex' : 'flex md:hidden'} shrink-0 h-9 px-3 border-b border-slate-200/70 dark:border-white/10 items-center gap-4 overflow-x-auto scrollbar-none bg-white/90 dark:bg-[#14151a]/90 ${
                  activeCustomer || activeGroup ? 'hidden' : ''
                }`}
                role="tablist"
                aria-label="WhatsApp branch inbox switcher"
              >
                {visibleTenantChannels.map((ch) => {
                  const key = ch.phoneNumberId || ch.channelId;
                  const isActive = activeChannelKey === key || activeBranchChannel?.channelId === ch.channelId;
                  return (
                    <button
                      key={key}
                      type="button"
                      role="tab"
                      aria-selected={isActive}
                      onClick={() => handleSelectBranchChannel(key)}
                      className={`relative h-full inline-flex items-center text-[12.5px] whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                        isActive
                          ? 'font-semibold text-[#0f766e] dark:text-emerald-300'
                          : 'font-medium text-slate-500 dark:text-zinc-400 hover:text-slate-800 dark:hover:text-zinc-200'
                      }`}
                    >
                      <span>{ch.label || ch.displayPhoneNumber}</span>
                      {isActive && (
                        <span
                          aria-hidden="true"
                          className="absolute bottom-0 inset-x-0 h-[2px] rounded-full bg-[#008069] dark:bg-emerald-400"
                        />
                      )}
                    </button>
                  );
                })}
              </div>
            )}
            <div
              className={`shrink-0 px-3 pt-2.5 pb-2 border-b border-slate-200/60 dark:border-white/10 items-center justify-between gap-2.5 bg-white/55 dark:bg-[#14151a]/55 backdrop-blur-md ${
                compactDrawerMode
                  ? 'hidden'
                  : isSalonInbox
                  ? 'hidden md:flex'
                  : activeCustomer || activeGroup
                  ? 'hidden md:flex'
                  : 'flex'
              }`}
            >
              <div className="flex items-center gap-2 min-w-0 flex-1 overflow-x-auto scrollbar-none">
                <SalonSegmentedControl
                  layoutId="chats-branch-channel-tabs"
                  ariaLabel="WhatsApp branch inbox switcher"
                  compact={false}
                  equalWidth={false}
                  className="shrink-0"
                  buttonClassName="px-3 text-[12px] whitespace-nowrap"
                  value={activeChannelKey}
                  onChange={handleSelectBranchChannel}
                  options={visibleTenantChannels.map((ch) => ({
                    value: ch.phoneNumberId || ch.channelId,
                    label: ch.label || ch.displayPhoneNumber,
                    title: `${ch.label}${ch.displayPhoneNumber ? ` (${ch.displayPhoneNumber})` : ''}`,
                  }))}
                />
              </div>
              {activeBranchChannel?.displayPhoneNumber && (
                <div className="hidden sm:flex items-center gap-1.5 shrink-0 text-[11.5px] font-medium text-slate-600 dark:text-zinc-300 tabular-nums">
                  <Smartphone className="w-3.5 h-3.5 text-[#008069] dark:text-emerald-400 shrink-0" />
                  <span>{activeBranchChannel.displayPhoneNumber}</span>
                </div>
              )}
            </div>
          </>
        )}

        <div className="flex-1 flex min-w-0 min-h-0 overflow-hidden">
      {/* ── COLUMN 1: LIQUID GLASS QUEUES & CONVERSATION SIDEBAR ── */}
      <div
        className={`relative z-10 ${
          compactDrawerMode ? 'w-full' : 'w-full md:w-[296px] xl:w-[348px]'
        } flex flex-col h-full shrink-0 ${
          isDark ? styles.sidebarGlassDark : styles.sidebarGlassLight
        } ${
          compactDrawerMode
            ? activeCustomer || activeGroup
              ? 'hidden'
              : 'flex'
            : activeCustomer || activeGroup
            ? 'hidden md:flex'
            : 'flex'
        }`}
      >
        {/* Streamlined Search, Labels & Full-Width Concentric Queue Segmented Control */}
        <div className="p-3 border-b border-slate-200/60 dark:border-white/10 space-y-2.5 shrink-0">
          {/* Row 1: Optical Search + Portaled Labels Picker + CSV Export */}
          <div className="flex items-center gap-1.5 min-w-0">
            <div className="group/search relative flex-1 min-w-0 h-8 rounded-xl salon-tahoe-search-well flex items-center transition-all">
              <Search className="w-3.5 h-3.5 text-slate-400 group-hover/search:text-slate-600 group-focus-within/search:text-slate-700 dark:text-zinc-400 dark:group-focus-within/search:text-zinc-200 absolute left-2.5 pointer-events-none transition-colors" />
              <input
                type="text"
                placeholder={
                  searchMessagesEnabled
                    ? 'Search...'
                    : `Search ${verticalProfile.contactNoun.toLowerCase()}s`
                }
                value={searchQuery}
                onChange={(e) => handleSearchChange(e.target.value)}
                className={`w-full h-full pl-8 ${
                  searchQuery ? 'pr-14' : 'pr-9'
                } rounded-xl bg-transparent border-0 text-xs font-medium text-slate-800 dark:text-zinc-100 placeholder:font-normal placeholder:text-slate-400/95 dark:placeholder:text-zinc-400/80 focus:outline-none truncate`}
              />
              <div className="absolute right-1.5 flex items-center gap-1">
                {searchQuery && (
                  <button
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => handleSearchChange('')}
                    aria-label="Clear search"
                    className="w-4 h-4 rounded-full bg-slate-300/75 hover:bg-slate-400/90 dark:bg-white/16 dark:hover:bg-white/28 text-slate-700 dark:text-zinc-200 inline-flex items-center justify-center cursor-pointer transition-colors"
                  >
                    <X className="w-2.5 h-2.5 stroke-[2.5]" />
                  </button>
                )}
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => setSearchMessagesEnabled((prev) => !prev)}
                  data-tahoe-tooltip={
                    searchMessagesEnabled
                      ? 'Searching contacts & message content'
                      : 'Searching contacts only (click to include messages)'
                  }
                  aria-label="Toggle message content search"
                  aria-pressed={searchMessagesEnabled}
                  className={`w-5 h-5 rounded-md inline-flex items-center justify-center cursor-pointer transition-colors ${
                    searchMessagesEnabled
                      ? 'bg-[#008069]/15 text-[#008069] dark:bg-emerald-500/20 dark:text-emerald-300'
                      : 'text-slate-400 hover:text-slate-600 dark:text-zinc-500 dark:hover:text-zinc-300'
                  }`}
                >
                  <MessageSquare className="w-3 h-3" />
                </button>
              </div>
            </div>

            {!isContactSelectionMode && (
              <>
                {effectiveQueue !== 'groups' && availableLabels.length > 0 && (
                  <>
                    <button
                      ref={setLabelsBtnEl}
                      type="button"
                      onClick={() => setIsLabelsMenuOpen((prev) => !prev)}
                      data-tahoe-tooltip={
                        selectedLabel === 'all' ? 'Filter by label' : `Label: ${selectedLabel}`
                      }
                      aria-label="Filter chats by label"
                      aria-haspopup="menu"
                      aria-expanded={isLabelsMenuOpen}
                      className={`w-8 h-8 rounded-xl inline-flex items-center justify-center border cursor-pointer shrink-0 relative transition-colors ${
                        isLabelsMenuOpen || selectedLabel !== 'all'
                          ? 'bg-[#008069] border-[#008069] text-white shadow-2xs'
                          : 'bg-slate-100/85 hover:bg-slate-200/80 dark:bg-white/[0.08] dark:hover:bg-white/[0.13] border-slate-200/80 dark:border-white/[0.12] text-slate-600 dark:text-zinc-300 hover:text-[#008069] dark:hover:text-emerald-400'
                      }`}
                    >
                      <Tag className="w-3.5 h-3.5 shrink-0" />
                    </button>

                    <TahoeAnchoredPopover
                      open={isLabelsMenuOpen}
                      anchorEl={labelsBtnEl}
                      onClose={() => setIsLabelsMenuOpen(false)}
                      preferredPlacement="bottom-start"
                      width={200}
                      maxHeight={320}
                      mobileMode="popover"
                      showArrow={false}
                      role="menu"
                      ariaLabel="Filter chats by label"
                      className="p-1.5"
                    >
                      <div className="space-y-0.5">
                        <button
                          type="button"
                          role="menuitemradio"
                          aria-checked={selectedLabel === 'all'}
                          onClick={() => {
                            setSelectedLabel('all');
                            setIsLabelsMenuOpen(false);
                          }}
                          className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg text-[12px] font-medium text-left cursor-pointer transition-colors ${
                            selectedLabel === 'all'
                              ? 'bg-[#008069] text-white'
                              : 'text-slate-800 dark:text-zinc-100 hover:bg-slate-900/5 dark:hover:bg-white/10'
                          }`}
                        >
                          <span>All Labels</span>
                          {selectedLabel === 'all' && <Check className="w-3.5 h-3.5 shrink-0" />}
                        </button>
                        {availableLabels.map((lbl) => (
                          <button
                            key={lbl.name}
                            type="button"
                            role="menuitemradio"
                            aria-checked={selectedLabel === lbl.name}
                            onClick={() => {
                              setSelectedLabel(lbl.name);
                              setIsLabelsMenuOpen(false);
                            }}
                            className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg text-[12px] font-medium text-left cursor-pointer transition-colors ${
                              selectedLabel === lbl.name
                                ? 'bg-[#008069] text-white'
                                : 'text-slate-800 dark:text-zinc-100 hover:bg-slate-900/5 dark:hover:bg-white/10'
                            }`}
                          >
                            <span className="truncate">{lbl.name}</span>
                            {selectedLabel === lbl.name && <Check className="w-3.5 h-3.5 shrink-0" />}
                          </button>
                        ))}
                      </div>
                    </TahoeAnchoredPopover>
                  </>
                )}

                {!isSalonInbox && (
                  <>
                    <button
                      ref={setViewsBtnEl}
                      type="button"
                      onClick={() => {
                        setViewsError(null);
                        setIsViewsMenuOpen((prev) => !prev);
                      }}
                      data-tahoe-tooltip="Saved inbox filter views"
                      aria-label="Saved inbox views"
                      aria-haspopup="dialog"
                      aria-expanded={isViewsMenuOpen}
                      className={`w-8 h-8 xl:w-auto xl:px-2.5 rounded-xl inline-flex items-center justify-center gap-1.5 border text-[11.5px] font-semibold cursor-pointer shrink-0 transition-colors ${
                        isViewsMenuOpen
                          ? 'bg-[#008069] border-[#008069] text-white shadow-2xs'
                          : 'bg-slate-100/85 hover:bg-slate-200/80 dark:bg-white/[0.08] dark:hover:bg-white/[0.13] border-slate-200/80 dark:border-white/[0.12] text-slate-700 dark:text-zinc-200 hover:text-[#008069] dark:hover:text-emerald-400'
                      }`}
                    >
                      <Bookmark className="w-3.5 h-3.5 shrink-0" />
                      <span className="hidden xl:inline">Views</span>
                    </button>

                    <TahoeAnchoredPopover
                      open={isViewsMenuOpen}
                      anchorEl={viewsBtnEl}
                      onClose={() => setIsViewsMenuOpen(false)}
                      preferredPlacement="bottom-start"
                      width={304}
                      maxHeight={440}
                      mobileMode="sheet"
                      showArrow={false}
                      role="dialog"
                      ariaLabel="Saved inbox views"
                      className="p-3 space-y-2.5"
                    >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-slate-900 dark:text-white">
                      <Bookmark className="w-3.5 h-3.5 text-[#008069] dark:text-emerald-400" />
                      <span>Saved Inbox Views</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      {(selectedQueue !== 'all' ||
                        selectedLabel !== 'all' ||
                        ownershipFilter !== 'all' ||
                        selectedAgentFilter !== 'all' ||
                        selectedChannelPhoneId !== 'all' ||
                        searchQuery.trim() !== '') && (
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedQueue('all');
                            setSelectedLabel('all');
                            setOwnershipFilter('all');
                            setSelectedAgentFilter('all');
                            setSelectedChannelPhoneId('all');
                            setSearchQuery('');
                            setDebouncedSearch('');
                            setIsViewsMenuOpen(false);
                          }}
                          className="text-[11px] font-semibold text-[#008069] dark:text-emerald-400 hover:underline cursor-pointer"
                        >
                          Reset
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setIsViewsMenuOpen(false)}
                        aria-label="Close saved views"
                        className="w-6 h-6 rounded-full inline-flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {isLoadingViews ? (
                    <div className="py-4 text-center text-xs text-slate-500 dark:text-zinc-400">
                      Loading saved views
                    </div>
                  ) : savedViews.length === 0 ? (
                    <div className="py-3 text-center text-[11px] text-slate-500 dark:text-zinc-400">
                      No saved views yet. Save your active filter combination below.
                    </div>
                  ) : (
                    <div className="max-h-48 overflow-y-auto space-y-1 pr-0.5">
                      {savedViews.map((v) => {
                        const isAdmin =
                          currentAgent?.role === 'SUPER_ADMIN' ||
                          currentAgent?.role === 'TENANT_ADMIN';
                        const isOwner = Boolean(
                          currentUserId && v.createdBy && String(v.createdBy) === currentUserId
                        );
                        const canDelete = isAdmin || isOwner || !v.createdBy;
                        return (
                          <div
                            key={v._id}
                            className="flex items-center justify-between gap-1.5 px-2 py-1.5 rounded-xl bg-white/80 dark:bg-white/[0.05] border border-slate-200/70 dark:border-white/[0.08] hover:border-[#008069]/40 transition"
                          >
                            <button
                              type="button"
                              onClick={() => handleApplySavedView(v)}
                              className="flex-1 min-w-0 text-left cursor-pointer"
                            >
                              <div className="flex items-center gap-1.5">
                                <span className="text-xs font-semibold text-slate-900 dark:text-zinc-100 whitespace-normal break-words">
                                  {v.name}
                                </span>
                                {v.isShared && (
                                  <span className="px-1.5 py-0.5 rounded-md bg-[#008069]/12 text-[#008069] dark:text-emerald-300 text-[10.5px] font-semibold shrink-0">
                                    Shared
                                  </span>
                                )}
                              </div>
                              <div className="text-[10.5px] text-slate-500 dark:text-zinc-400 whitespace-normal break-words">
                                {[
                                  v.filters?.selectedQueue && v.filters.selectedQueue !== 'all'
                                    ? `Queue: ${v.filters.selectedQueue}`
                                    : null,
                                  v.filters?.selectedLabel && v.filters.selectedLabel !== 'all'
                                    ? `Label: ${v.filters.selectedLabel}`
                                    : null,
                                  v.filters?.ownershipFilter && v.filters.ownershipFilter !== 'all'
                                    ? `Owner: ${v.filters.ownershipFilter}`
                                    : null,
                                  v.filters?.searchQuery?.trim()
                                    ? `"${v.filters.searchQuery.trim()}"`
                                    : null,
                                ]
                                  .filter(Boolean)
                                  .join(' · ') || 'All active chats'}
                              </div>
                            </button>
                            {canDelete && currentAgent?.role !== 'VIEWER' && (
                              <button
                                type="button"
                                disabled={deletingViewId === v._id}
                                onClick={() => handleDeleteSavedView(v._id)}
                                aria-label={`Delete view ${v.name}`}
                                className="w-7 h-7 rounded-lg inline-flex items-center justify-center text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 disabled:opacity-40 cursor-pointer shrink-0"
                              >
                                {deletingViewId === v._id ? (
                                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                ) : (
                                  <Trash2 className="w-3.5 h-3.5" />
                                )}
                              </button>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {currentAgent?.role !== 'VIEWER' && (
                    <form
                      onSubmit={handleSaveInboxView}
                      className="pt-2 border-t border-slate-200/70 dark:border-white/[0.08] space-y-2"
                    >
                      <div className="text-[11px] font-semibold text-slate-700 dark:text-zinc-300">
                        Save Current Filters
                      </div>
                      <input
                        type="text"
                        value={newViewName}
                        onChange={(e) => setNewViewName(e.target.value)}
                        placeholder="View name (e.g. Urgent Mine)"
                        maxLength={100}
                        className="w-full h-8 px-2.5 rounded-xl text-xs bg-white/85 dark:bg-white/[0.06] border border-slate-200/80 dark:border-white/[0.10] text-slate-900 dark:text-zinc-100 placeholder:text-slate-400 focus:outline-none focus:ring-1 focus:ring-slate-400"
                      />
                      <div className="flex items-center justify-between gap-2">
                        <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-600 dark:text-zinc-300 cursor-pointer select-none">
                          <input
                            type="checkbox"
                            checked={newViewShared}
                            onChange={(e) => setNewViewShared(e.target.checked)}
                            className="rounded border-slate-300 text-[#008069] focus:ring-[#008069]"
                          />
                          <span>Share with team</span>
                        </label>
                        <button
                          type="submit"
                          disabled={isSavingView || !newViewName.trim()}
                          className="h-7 px-3 rounded-lg bg-[#008069] hover:bg-[#00725c] text-white text-[11px] font-semibold inline-flex items-center gap-1 disabled:opacity-50 cursor-pointer"
                        >
                          {isSavingView && <Loader2 className="w-3 h-3 animate-spin" />}
                          <span>Save View</span>
                        </button>
                      </div>
                      {viewsError && (
                        <div className="text-[11px] text-rose-600 dark:text-rose-400">
                          {viewsError}
                        </div>
                      )}
                    </form>
                  )}
                    </TahoeAnchoredPopover>

                    <button
                      type="button"
                      onClick={() => setIsCreateGroupOpen(true)}
                      data-tahoe-tooltip="New WhatsApp Group"
                      aria-label="New WhatsApp Group"
                      className="w-8 h-8 rounded-xl inline-flex items-center justify-center border bg-slate-100/85 hover:bg-slate-200/80 dark:bg-white/[0.08] dark:hover:bg-white/[0.13] border-slate-200/80 dark:border-white/[0.12] text-slate-600 dark:text-zinc-300 hover:text-[#008069] dark:hover:text-emerald-400 cursor-pointer shrink-0 transition-colors"
                    >
                      <Users className="w-4 h-4" />
                    </button>
                  </>
                )}

                <button
                  ref={setExportMenuBtnEl}
                  type="button"
                  onClick={() => setIsExportMenuOpen((prev) => !prev)}
                  data-tahoe-tooltip="Export chats"
                  aria-label="Export chats"
                  aria-haspopup="menu"
                  aria-expanded={isExportMenuOpen}
                  className={`w-8 h-8 rounded-xl inline-flex items-center justify-center border cursor-pointer shrink-0 transition-colors ${
                    isExportMenuOpen
                      ? 'bg-[#008069] border-[#008069] text-white shadow-2xs'
                      : 'bg-slate-100/85 hover:bg-slate-200/80 dark:bg-white/[0.08] dark:hover:bg-white/[0.13] border-slate-200/80 dark:border-white/[0.12] text-slate-600 dark:text-zinc-300 hover:text-[#008069] dark:hover:text-emerald-400'
                  }`}
                >
                  <Download className="w-4 h-4" />
                </button>

                <TahoeAnchoredPopover
                  open={isExportMenuOpen}
                  anchorEl={exportMenuBtnEl}
                  onClose={() => setIsExportMenuOpen(false)}
                  preferredPlacement="bottom-end"
                  width={220}
                  mobileMode="popover"
                  showArrow={false}
                  role="menu"
                  ariaLabel="Export options"
                  className="p-1.5"
                >
                  <div className="space-y-0.5">
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setIsExportMenuOpen(false);
                        closeRowMenuAndSubmenu();
                        setIsContactSelectionMode(true);
                        setSelectedCustomerIds([]);
                      }}
                      className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-[12.5px] font-medium text-slate-800 dark:text-zinc-100 hover:bg-[#00a884] hover:text-white dark:hover:bg-[#00a884] dark:hover:text-white transition-colors text-left cursor-pointer"
                    >
                      <CheckSquare className="w-3.5 h-3.5 shrink-0 opacity-85" />
                      <span>Select chats to export</span>
                    </button>

                    <RoleGuard allowed={['TENANT_ADMIN', 'SUPER_ADMIN']}>
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setIsExportMenuOpen(false);
                          handleExportCsv();
                        }}
                        className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-[12.5px] font-medium text-slate-800 dark:text-zinc-100 hover:bg-[#00a884] hover:text-white dark:hover:bg-[#00a884] dark:hover:text-white transition-colors text-left cursor-pointer"
                      >
                        <FileSpreadsheet className="w-3.5 h-3.5 shrink-0 opacity-85" />
                        <span className="truncate">Export all chats ({customers.length})</span>
                      </button>
                    </RoleGuard>
                  </div>
                </TahoeAnchoredPopover>
              </>
            )}
          </div>

          {/* Row 2: Contextual Morph — Multi-Contact Export Bar during Selection, else Queue Tabs */}
          {isContactSelectionMode ? (
            <div className="h-9 px-2 rounded-xl flex items-center justify-between gap-2 bg-[#008069]/[0.09] dark:bg-emerald-500/[0.12] border border-[#008069]/25 dark:border-emerald-400/20">
              <div className="flex items-center gap-1.5 min-w-0">
                <button
                  type="button"
                  onClick={() => {
                    setIsContactSelectionMode(false);
                    setSelectedCustomerIds([]);
                  }}
                  aria-label="Exit contact selection"
                  data-tahoe-tooltip="Cancel (Esc)"
                  className="w-6 h-6 rounded-full inline-flex items-center justify-center bg-white/80 hover:bg-white dark:bg-white/10 dark:hover:bg-white/20 text-slate-600 dark:text-zinc-200 cursor-pointer shrink-0 transition-colors"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
                <span className="text-xs font-semibold text-slate-900 dark:text-white tabular-nums truncate">
                  {selectedCustomerIds.length} selected
                </span>
                {customers.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      if (selectedCustomerIds.length === customers.length) {
                        setSelectedCustomerIds([]);
                      } else {
                        setSelectedCustomerIds(customers.map((item) => item._id));
                      }
                    }}
                    className="text-[11px] font-semibold text-[#008069] dark:text-emerald-400 hover:underline cursor-pointer shrink-0 ml-0.5"
                  >
                    {selectedCustomerIds.length === customers.length ? 'Clear' : 'Select all'}
                  </button>
                )}
              </div>

              <div className="flex items-center gap-1 shrink-0 flex-wrap justify-end">
                <button
                  type="button"
                  disabled={selectedCustomerIds.length === 0 || isApplyingBulkChatAction}
                  onClick={() => void handleBulkChatAction('resolve')}
                  data-tahoe-tooltip="Resolve selected"
                  className="h-7 px-2 rounded-lg bg-white/85 hover:bg-white dark:bg-white/10 dark:hover:bg-white/20 text-slate-800 dark:text-zinc-100 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer shrink-0 disabled:opacity-45"
                >
                  <CheckCircle2 className="w-3 h-3 text-[#008069] dark:text-emerald-400" />
                  <span className="hidden sm:inline">Resolve</span>
                </button>
                <button
                  type="button"
                  disabled={selectedCustomerIds.length === 0 || isApplyingBulkChatAction}
                  onClick={() => void handleBulkChatAction('snooze_2h')}
                  data-tahoe-tooltip="Snooze selected for 2h"
                  className="h-7 px-2 rounded-lg bg-white/85 hover:bg-white dark:bg-white/10 dark:hover:bg-white/20 text-slate-800 dark:text-zinc-100 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer shrink-0 disabled:opacity-45"
                >
                  <AlarmClock className="w-3 h-3 text-amber-600 dark:text-amber-400" />
                  <span className="hidden sm:inline">2h</span>
                </button>
                <button
                  ref={setBulkTagBtnEl}
                  type="button"
                  disabled={selectedCustomerIds.length === 0 || isApplyingBulkChatAction}
                  onClick={() => setIsBulkTagOpen((p) => !p)}
                  data-tahoe-tooltip="Add tag to selected"
                  className="h-7 px-2 rounded-lg bg-white/85 hover:bg-white dark:bg-white/10 dark:hover:bg-white/20 text-slate-800 dark:text-zinc-100 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer shrink-0 disabled:opacity-45"
                >
                  <Tag className="w-3 h-3 text-[#008069] dark:text-emerald-400" />
                </button>
                <button
                  ref={setBulkAssignBtnEl}
                  type="button"
                  disabled={selectedCustomerIds.length === 0 || isApplyingBulkChatAction}
                  onClick={() => setIsBulkAssignOpen((p) => !p)}
                  data-tahoe-tooltip="Assign owner to selected"
                  className="h-7 px-2 rounded-lg bg-white/85 hover:bg-white dark:bg-white/10 dark:hover:bg-white/20 text-slate-800 dark:text-zinc-100 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer shrink-0 disabled:opacity-45"
                >
                  <UserPlus className="w-3 h-3 text-[#008069] dark:text-emerald-400" />
                </button>
                {selectedCustomerIds.length >= 1 && selectedCustomerIds.length <= 8 && (
                  <button
                    type="button"
                    onClick={() => setIsCreateGroupOpen(true)}
                    data-tahoe-tooltip="Create WhatsApp group from selected"
                    className="h-7 px-2 rounded-lg bg-white/85 hover:bg-white dark:bg-white/10 dark:hover:bg-white/20 text-slate-800 dark:text-zinc-100 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer shrink-0 transition"
                  >
                    <Users className="w-3 h-3 text-[#008069] dark:text-emerald-400" />
                  </button>
                )}

                <button
                  type="button"
                  disabled={selectedCustomerIds.length === 0 || isExportingSelectedContacts}
                  onClick={handleExportSelectedContacts}
                  className="h-7 px-2.5 rounded-lg bg-[#008069] hover:bg-[#00725c] text-white text-[11.5px] font-semibold inline-flex items-center gap-1.5 disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer shrink-0 shadow-2xs transition tabular-nums"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>
                    {isExportingSelectedContacts
                      ? 'Exporting...'
                      : selectedCustomerIds.length > 0
                      ? `Export (${selectedCustomerIds.length})`
                      : 'Export'}
                  </span>
                </button>
              </div>
              <TahoeAnchoredPopover
                open={isBulkTagOpen}
                onClose={() => setIsBulkTagOpen(false)}
                anchorEl={bulkTagBtnEl}
                preferredPlacement="bottom-end"
                width={220}
                mobileMode="popover"
                ariaLabel="Add tag to selected chats"
              >
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void handleBulkChatAction('add_tag', { tag: bulkTagInput });
                  }}
                  className="p-2.5 space-y-2"
                >
                  <input
                    type="text"
                    value={bulkTagInput}
                    onChange={(e) => setBulkTagInput(e.target.value)}
                    placeholder="Tag name (e.g. vip-lead)"
                    className="w-full h-10 sm:h-8 px-2.5 rounded-xl bg-white dark:bg-white/5 border border-slate-200 dark:border-white/10 text-base sm:text-xs"
                  />
                  <button
                    type="submit"
                    disabled={!bulkTagInput.trim() || isApplyingBulkChatAction}
                    className="w-full h-8 rounded-xl bg-[#008069] text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                  >
                    Apply Tag
                  </button>
                </form>
              </TahoeAnchoredPopover>
              <TahoeAnchoredPopover
                open={isBulkAssignOpen}
                onClose={() => setIsBulkAssignOpen(false)}
                anchorEl={bulkAssignBtnEl}
                preferredPlacement="bottom-end"
                width={220}
                mobileMode="popover"
                ariaLabel="Assign selected chats"
              >
                <div className="p-1.5 space-y-0.5 max-h-56 overflow-y-auto">
                  {teamAgents.map((agent) => {
                    const aid = String(agent._id || agent.id || '');
                    if (!aid) return null;
                    return (
                      <button
                        key={aid}
                        type="button"
                        onClick={() => void handleBulkChatAction('assign', { agentId: aid })}
                        className="w-full px-2.5 py-1.5 rounded-lg text-left text-xs font-medium text-slate-800 dark:text-zinc-100 hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer truncate"
                      >
                        {agent.name || agent.email}
                      </button>
                    );
                  })}
                </div>
              </TahoeAnchoredPopover>
            </div>
          ) : (
            <div className="space-y-1.5">
              <SalonSegmentedControl
                layoutId={isSalonInbox ? 'chats-queue-segment-salon' : 'chats-queue-segment'}
                ariaLabel="Chat queues"
                compact={false}
                equalWidth={isSalonInbox}
                className={
                  isSalonInbox
                    ? 'w-full [@media(pointer:coarse)]:!h-[40px]'
                    : 'w-full max-w-full overflow-x-auto scrollbar-none'
                }
                buttonClassName={isSalonInbox ? 'px-1 text-[11px] whitespace-nowrap' : 'px-1.5 text-[10.5px]'}
                value={effectiveQueue}
                onChange={(val) => setSelectedQueue(val)}
                options={
                  isSalonInbox
                    ? [
                        { value: 'all', label: `All (${customers.length})` },
                        { value: 'unread', label: 'Unread' },
                        {
                          value: 'awaiting',
                          label: 'Reply',
                          title: 'Clients genuinely awaiting a reply',
                        },
                        { value: 'resolved', label: 'Resolved' },
                      ]
                    : [
                        { value: 'all', label: `All (${customers.length})` },
                        { value: 'unread', label: 'Unread' },
                        {
                          value: 'awaiting',
                          label: 'Reply',
                          title: 'Threads genuinely awaiting reply (excludes closing acks like Ok thanks)',
                        },
                        { value: 'urgent', label: 'Urgent' },
                        { value: 'sla', label: 'SLA' },
                        { value: 'snoozed', label: 'Snoozed' },
                        { value: 'groups', label: groups.length > 0 ? `Groups (${groups.length})` : 'Groups' },
                        { value: 'resolved', label: 'Resolved' },
                      ]
                }
              />

              {effectiveQueue !== 'groups' &&
                (!isSalonInbox || hasNonWhatsappChannels || leadAssignmentEnabled) && (
                <div className="flex items-center gap-1.5 flex-wrap pt-0.5">
                  {(!isSalonInbox || hasNonWhatsappChannels) && (
                    <div className="min-w-[116px]">
                      <SalonSelect
                        aria-label="Filter chats by source channel"
                        value={selectedSourceChannel}
                        onValueChange={(val) => setSelectedSourceChannel(val)}
                        className="w-full min-h-[30px] h-8 px-2 rounded-xl text-[11px] font-semibold bg-white/80 dark:bg-white/[0.06] border border-slate-200/75 dark:border-white/10 text-slate-700 dark:text-zinc-200"
                      >
                        <option value="all">All Channels</option>
                        <option value="whatsapp">WhatsApp</option>
                        <option value="web_widget">Web Chat</option>
                        <option value="instagram">Instagram DM</option>
                        <option value="meta_ads">Meta Ads</option>
                      </SalonSelect>
                    </div>
                  )}
                  {leadAssignmentEnabled && canFilterAllOwners && (
                    <SalonSegmentedControl
                      layoutId="chats-ownership-segment"
                      ariaLabel="Lead ownership filter"
                      compact={false}
                      equalWidth={false}
                      buttonClassName="px-2 text-[11px]"
                      value={ownershipFilter}
                      onChange={(val) => {
                        setSelectedAgentFilter('all');
                        setOwnershipFilter(val as 'all' | 'me' | 'unassigned');
                      }}
                      options={[
                        { value: 'all', label: 'All Owners' },
                        { value: 'me', label: 'Mine' },
                        { value: 'unassigned', label: 'Unassigned' },
                      ]}
                    />
                  )}

                  {leadAssignmentEnabled && !canFilterAllOwners && effectiveInboxVisibilityMode === 'assigned_and_unassigned' && (
                    <SalonSegmentedControl
                      layoutId="chats-ownership-segment-rep"
                      ariaLabel="Assigned lead filter"
                      compact={false}
                      equalWidth={false}
                      buttonClassName="px-2 text-[11px]"
                      value={ownershipFilter === 'unassigned' ? 'unassigned' : 'me'}
                      onChange={(val) => setOwnershipFilter(val as 'me' | 'unassigned')}
                      options={[
                        { value: 'me', label: 'Mine' },
                        { value: 'unassigned', label: 'Unassigned' },
                      ]}
                    />
                  )}

                  {isAdminInboxUser && leadAssignmentEnabled && teamAgents.length > 0 && (
                    <div className="min-w-[116px]">
                      <SalonSelect
                        aria-label="Filter chats by assigned rep"
                        value={selectedAgentFilter}
                        onValueChange={(val) => setSelectedAgentFilter(val)}
                        className="w-full min-h-[32px] h-8 px-2.5 rounded-xl text-[11px] font-semibold bg-white/80 dark:bg-white/[0.06] border border-slate-200/75 dark:border-white/10 text-slate-700 dark:text-zinc-200"
                      >
                        <option value="all">All Reps</option>
                        <option value="unassigned">Unassigned</option>
                        {teamAgents.map((agent) => {
                          const aid = String(agent.id || agent._id || '');
                          if (!aid) return null;
                          return (
                            <option key={aid} value={aid}>
                              {agent.name || agent.email}
                            </option>
                          );
                        })}
                      </SalonSelect>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Customer Feed with Dynamic Scroll Edge Fade */}
        <div
          onScroll={(e) => {
            const el = e.currentTarget;
            setListScrollTop(el.scrollTop > 8);
            setListScrollBottom(el.scrollHeight - el.scrollTop - el.clientHeight > 8);
          }}
          data-scroll-top={listScrollTop}
          data-scroll-bottom={listScrollBottom}
          className={`flex-1 px-2 py-2 ${isSalonInbox ? 'pb-[calc(96px+env(safe-area-inset-bottom))] md:pb-2' : ''} space-y-0.5 ${styles.scrollViewport}`}
        >
          {effectiveQueue === 'groups' ? (
            isLoadingGroups ? (
              <div className="p-8 text-center text-xs text-slate-400 dark:text-zinc-500">
                Loading WhatsApp groups...
              </div>
            ) : groups.length === 0 ? (
              <div className="p-8 text-center space-y-2.5">
                <p className="text-xs text-slate-400 dark:text-zinc-500">
                  No WhatsApp Cloud API groups yet
                </p>
                <button
                  type="button"
                  onClick={() => setIsCreateGroupOpen(true)}
                  className="px-3.5 py-1.5 rounded-xl bg-[#008069] hover:bg-[#00725c] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition"
                >
                  <Users className="w-3.5 h-3.5" />
                  <span>Create Group</span>
                </button>
              </div>
            ) : (
              groups.map((g) => {
                const isGroupSelected = activeGroup?._id === g._id;
                const activeMembers = (g.participants || []).filter((p) => p.status !== 'left').length;
                const gTime = formatChatRowTimestamp(g.lastInteraction || g.createdAt);
                return (
                  <div
                    key={g._id}
                    onClick={() => {
                      onSelectCustomer(null);
                      setActiveGroup(g);
                    }}
                    className={`group rounded-[14px] px-2.5 py-2.5 flex items-center gap-3 cursor-pointer ${
                      isDark
                        ? isGroupSelected
                          ? styles.rowCardSelectedDark
                          : styles.rowCardDark
                        : isGroupSelected
                        ? styles.rowCardSelectedLight
                        : styles.rowCardLight
                    }`}
                  >
                    <div className="w-10 h-10 rounded-full bg-[#008069]/15 dark:bg-emerald-500/20 text-[#008069] dark:text-emerald-300 flex items-center justify-center shrink-0">
                      <Users className="w-4.5 h-4.5" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2 mb-0.5">
                        <span className="text-[13.5px] font-semibold text-slate-900 dark:text-zinc-100 truncate">
                          {g.subject}
                        </span>
                        {gTime && (
                          <span className="text-[11px] tabular-nums text-slate-400 dark:text-zinc-400 shrink-0">
                            {gTime}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[12px] text-slate-500 dark:text-zinc-400 truncate">
                          {g.lastMessagePreview?.content || `${activeMembers}/${g.maxParticipants || 8} members`}
                        </span>
                        {(g.unreadCount ?? 0) > 0 && (
                          <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-[#00a884] dark:bg-[#25D366] text-white dark:text-slate-950 text-[10.5px] font-bold tabular-nums inline-flex items-center justify-center shrink-0">
                            {g.unreadCount}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })
            )
          ) : isLoadingCustomers ? (
            <div className="p-8 text-center text-xs text-slate-400 dark:text-zinc-500">
              Loading contacts
            </div>
          ) : customers.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-400 dark:text-zinc-500 space-y-3">
              <div>
                {debouncedSearch.trim()
                  ? `No chats matching "${debouncedSearch.trim()}"`
                  : 'No conversations in this queue'}
              </div>
              {compactDrawerMode && onOpenContacts && (
                <button
                  type="button"
                  onClick={onOpenContacts}
                  className="h-8 px-3.5 rounded-xl bg-[#008069] hover:bg-[#00725c] text-white text-[11.5px] font-semibold inline-flex items-center justify-center gap-1.5 shadow-2xs transition cursor-pointer"
                >
                  <UserPlus className="w-3.5 h-3.5 shrink-0" />
                  <span>Add / Import Contact</span>
                </button>
              )}
            </div>
          ) : (
            [...customers]
              .sort((a, b) => {
                const aPin = isCustomerPinned(a) ? 0 : 1;
                const bPin = isCustomerPinned(b) ? 0 : 1;
                return aPin - bPin;
              })
              .map((c) => {
                const isSelected = activeCustomer?._id === c._id;
                const isContactChecked = selectedCustomerIds.includes(c._id);
                const isMenuOpen = rowMenuState?.customer._id === c._id;
                const isPinned = isCustomerPinned(c);
                const initial = (c.name || c.phone || c.whatsappUsername || c.bsuid || 'C').charAt(0).toUpperCase();
                const hasUnread = isCustomerUnread(c);
                const isOutboundPreview =
                  Boolean(c.lastMessagePreview?.content) &&
                  c.lastMessagePreview?.direction === 'outbound';
                const unmaskedCust = unmaskedCustomers[c._id];
                const displayRowPhone =
                  unmaskedCust?.phone ??
                  c.phone ??
                  (c.whatsappUsername ? `@${c.whatsappUsername}` : c.bsuid || '');
                const preview = c.lastMessagePreview?.content
                  ? c.lastMessagePreview.content.replace(/\n/g, ' ').slice(0, 56) +
                    (c.lastMessagePreview.content.length > 56 ? '…' : '')
                  : null;
                const isRowMasked =
                  !unmaskedCust &&
                  (hasMaskedPiiValue(c.phone) || hasMaskedPiiValue(c.lastMessagePreview?.content));
                const formattedTs = formatChatRowTimestamp(c.lastInteraction);

                return (
                  <div
                    key={c._id}
                    onClick={() => {
                      if (isContactSelectionMode) {
                        toggleSelectCustomer(c._id);
                        return;
                      }
                      didUserCloseChatRef.current = false;
                      markCustomerAsRead(c);
                      onSelectCustomer(c);
                    }}
                    className={`group rounded-[14px] px-2.5 py-2.5 flex items-center gap-3 cursor-pointer ${
                      isContactSelectionMode && isContactChecked
                        ? 'bg-[#008069]/12 dark:bg-emerald-500/16'
                        : isDark
                        ? isSelected || isMenuOpen
                          ? styles.rowCardSelectedDark
                          : styles.rowCardDark
                        : isSelected || isMenuOpen
                        ? styles.rowCardSelectedLight
                        : styles.rowCardLight
                    }`}
                  >
                    {isContactSelectionMode && (
                      <div
                        className="shrink-0 cursor-pointer"
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleSelectCustomer(c._id);
                        }}
                      >
                        <div
                          className={`w-4.5 h-4.5 rounded-md border flex items-center justify-center transition-colors ${
                            isContactChecked
                              ? 'bg-[#008069] border-[#008069] text-white shadow-2xs'
                              : 'border-slate-300 dark:border-slate-600 bg-white/90 dark:bg-[#202c33]'
                          }`}
                        >
                          {isContactChecked && <Check className="w-3 h-3 stroke-[3]" />}
                        </div>
                      </div>
                    )}

                    <div className="relative shrink-0">
                      <div
                        className={`w-10 h-10 rounded-full flex items-center justify-center font-semibold text-sm transition-colors ${
                          isSelected
                            ? 'bg-[#008069] text-white shadow-xs'
                            : hasUnread
                            ? 'bg-[#008069]/15 dark:bg-emerald-500/20 text-[#008069] dark:text-emerald-300'
                            : 'bg-slate-200/80 dark:bg-white/[0.11] text-slate-700 dark:text-zinc-200'
                        }`}
                      >
                        {initial}
                      </div>
                    </div>

                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2 mb-0.5">
                        <span
                          className={`text-[13.5px] truncate ${
                            hasUnread && !isSelected
                              ? 'font-semibold text-slate-950 dark:text-white'
                              : 'font-semibold text-slate-900 dark:text-zinc-100'
                          }`}
                        >
                          {c.name || c.phone || (c.whatsappUsername ? `@${c.whatsappUsername}` : c.bsuid)}
                        </span>

                        <div className="flex items-center gap-1.5 shrink-0">
                          {formattedTs && (
                            <span
                              className={`text-[11px] tabular-nums whitespace-nowrap ${
                                hasUnread
                                  ? 'font-semibold text-[#008069] dark:text-[#25D366]'
                                  : 'text-slate-400 dark:text-zinc-400'
                              }`}
                            >
                              {formattedTs}
                            </span>
                          )}
                          {!isContactSelectionMode && (
                            <button
                              type="button"
                              aria-label={`Chat options for ${c.name || c.phone || c.whatsappUsername || c.bsuid || 'contact'}`}
                              aria-haspopup="menu"
                              aria-expanded={isMenuOpen}
                              onClick={(e) => {
                                e.stopPropagation();
                                const trigger = e.currentTarget;
                                setRowMenuState((prev) =>
                                  prev?.customer._id === c._id ? null : { customer: c, anchorEl: trigger }
                                );
                              }}
                              className={`h-5 rounded-full inline-flex items-center justify-center bg-white/95 dark:bg-[#2b2c33] text-slate-600 dark:text-zinc-200 border border-slate-300/80 dark:border-white/25 shadow-2xs transition-all duration-150 cursor-pointer shrink-0 ${
                                isMenuOpen
                                  ? 'w-5 opacity-100'
                                  : 'w-5 opacity-85 [@media(hover:hover)]:w-0 [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:border-0 [@media(hover:hover)]:overflow-hidden [@media(hover:hover)]:group-hover:w-5 [@media(hover:hover)]:group-hover:opacity-100 [@media(hover:hover)]:group-hover:border group-focus-within:w-5 group-focus-within:opacity-100 group-focus-within:border'
                              }`}
                            >
                              <ChevronDown className="w-3.5 h-3.5 stroke-[2.2]" />
                            </button>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1 min-w-0 flex-1">
                          {isOutboundPreview && (
                            <CheckCheck className="w-3.5 h-3.5 shrink-0 text-sky-500 dark:text-sky-400" />
                          )}
                          <span
                            className={`text-[12px] truncate tabular-nums ${
                              hasUnread && !isSelected
                                ? 'text-slate-700 dark:text-zinc-200 font-medium'
                                : 'text-slate-500 dark:text-zinc-400'
                            }`}
                          >
                            {preview ?? displayRowPhone}
                          </span>
                          {isRowMasked && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setUnmaskError(null);
                                setUnmaskTarget({
                                  customerId: c._id,
                                  fieldType: 'phone',
                                  anchorEl: e.currentTarget,
                                });
                              }}
                              className="px-1.5 py-0.5 rounded-md bg-amber-500/15 hover:bg-amber-500/25 text-amber-800 dark:text-amber-200 text-[10px] font-semibold inline-flex items-center gap-1 shrink-0 cursor-pointer"
                            >
                              <Eye className="w-2.5 h-2.5" />
                              <span>Reveal (Logged)</span>
                            </button>
                          )}
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          {leadAssignmentEnabled && c.assignedTo && (
                            <span
                              data-tahoe-tooltip={`Owner: ${resolveAssigneeObject(c.assignedTo, teamAgents)?.name || 'Assigned'}`}
                              className="h-5 px-1.5 rounded-md bg-slate-200/80 dark:bg-white/10 text-slate-700 dark:text-zinc-200 text-[10.5px] font-semibold tracking-tight inline-flex items-center justify-center shrink-0"
                            >
                              {resolveAssigneeObject(c.assignedTo, teamAgents)?.initials}
                            </span>
                          )}
                          {!hasBranchChannelSwitcher && multiNumberEnabled && c.channelLabel && (
                            <span className="hidden sm:inline-flex h-5 px-1.5 rounded-md bg-teal-500/10 text-teal-700 dark:text-teal-300 text-[10.5px] font-semibold items-center shrink-0">
                              {c.channelLabel}
                            </span>
                          )}
                          {hasUnread && (
                            (c.unreadCount ?? 0) > 0 ? (
                              <span
                                data-tahoe-tooltip={`${c.unreadCount} unread message${c.unreadCount === 1 ? '' : 's'}`}
                                className="min-w-[18px] h-[18px] px-1 rounded-full bg-[#00a884] dark:bg-[#25D366] text-white dark:text-slate-950 text-[10.5px] font-bold tabular-nums inline-flex items-center justify-center shrink-0"
                              >
                                {c.unreadCount! > 99 ? '99+' : c.unreadCount}
                              </span>
                            ) : (
                              <span
                                data-tahoe-tooltip="Marked unread"
                                className="w-2.5 h-2.5 rounded-full bg-[#00a884] dark:bg-[#25D366] shrink-0"
                              />
                            )
                          )}
                          {c.sourceChannel && c.sourceChannel !== 'whatsapp' && (
                            <span
                              data-tahoe-tooltip={`Inbound source: ${c.sourceChannel}`}
                              className="h-5 px-1.5 rounded-md bg-slate-100 dark:bg-white/10 text-slate-600 dark:text-zinc-300 text-[10.5px] font-semibold inline-flex items-center shrink-0"
                            >
                              {c.sourceChannel === 'instagram'
                                ? 'IG'
                                : c.sourceChannel === 'magicbricks'
                                ? 'MB'
                                : c.sourceChannel === 'meta_ads'
                                ? 'Meta Ads'
                                : c.sourceChannel === 'google_ads'
                                ? 'Google Ads'
                                : c.sourceChannel === 'housing'
                                ? 'Housing'
                                : c.sourceChannel}
                            </span>
                          )}
                          {c.cxRisk?.flagged && (
                            <span
                              data-tahoe-tooltip={c.cxRisk.reason || 'Manager CX Risk Flagged'}
                              className="inline-flex items-center text-rose-600 dark:text-rose-400 shrink-0"
                            >
                              <AlertTriangle className="w-3.5 h-3.5" />
                            </span>
                          )}
                          {c.slaBreached && (
                            <span
                              data-tahoe-tooltip="SLA response overdue"
                              className="w-2 h-2 rounded-full bg-rose-500 shrink-0"
                            />
                          )}
                          {isPinned && (
                            <Pin className="w-3.5 h-3.5 text-slate-400 dark:text-zinc-400 rotate-45 shrink-0" />
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })
          )}
          {hasMoreCustomers && (
            <div className="p-3 text-center">
              <button
                type="button"
                onClick={() => fetchCustomers(currentPage + 1)}
                disabled={isLoadingMore}
                className="text-xs font-semibold text-[#008069] dark:text-emerald-400 hover:underline cursor-pointer disabled:opacity-50"
              >
                {isLoadingMore ? 'Loading more contacts...' : 'Load more contacts'}
              </button>
            </div>
          )}
        </div>
      </div>

      {/* ── COLUMN 2: ACTIVE CONVERSATION THREAD ── */}
      {activeCustomer ? (
        <div
          className={`@container flex-1 flex flex-col h-full relative min-w-0 z-10 overflow-hidden overscroll-x-none ${
            isSalonChatWallpaper
              ? isDark
                ? styles.chatCanvasSalonDark
                : styles.chatCanvasSalonLight
              : isDark
              ? styles.chatCanvasDark
              : styles.chatCanvasLight
          } ${
            compactDrawerMode
              ? activeCustomer
                ? 'flex w-full'
                : 'hidden'
              : activeCustomer
              ? 'flex w-full'
              : 'hidden md:flex'
          }`}
        >
          {/* Floating Specular Liquid Glass Thread Header (Overlaying scroll viewport) */}
          <div
            className={`absolute top-0 inset-x-0 z-20 ${
              compactDrawerMode ? 'h-[52px] px-2.5 gap-1.5' : 'h-[56px] px-3 md:px-4 gap-2'
            } flex items-center justify-between shrink-0 select-none ${
              isDark ? styles.floatingHeaderDark : styles.floatingHeaderLight
            }`}
          >
            {/* Customer Info & Mobile / Compact Drawer Back Button */}
            <div className={`flex items-center ${compactDrawerMode ? 'gap-2' : 'gap-2 sm:gap-2.5'} flex-1 min-w-0 overflow-hidden`}>
              <button
                type="button"
                onClick={() => onSelectCustomer(null)}
                className={`${compactDrawerMode ? 'flex w-7 h-7 items-center justify-center' : 'md:hidden p-1.5 -ml-1'} rounded-full transition shrink-0 cursor-pointer ${
                  isDark ? styles.specularPillDark : styles.specularPillLight
                } text-slate-600 dark:text-slate-300`}
                aria-label="Back to contacts"
                title="Back to contacts"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>

              <div
                onClick={() => setIsDrawerOpen(true)}
                className={`flex items-center ${compactDrawerMode ? 'gap-2' : 'gap-2 sm:gap-2.5'} flex-1 min-w-0 overflow-hidden cursor-pointer hover:opacity-90 transition`}
                title={`View ${verticalProfile.contactNoun.toLowerCase()} details`}
              >
                <div className={`${compactDrawerMode ? 'w-8 h-8 text-[11px]' : 'w-9 h-9 text-xs'} rounded-full bg-[#008069] text-white flex items-center justify-center font-semibold shrink-0 shadow-xs`}>
                  {(activeCustomer.name || unmaskedCustomers[activeCustomer._id]?.phone || activeCustomer.phone || activeCustomer.whatsappUsername || activeCustomer.bsuid || 'C').charAt(0).toUpperCase()}
                </div>
                <div className="flex-1 min-w-0">
                  <div className={`${compactDrawerMode ? 'text-[13px]' : 'text-xs md:text-sm'} font-semibold text-slate-950 dark:text-white flex items-center gap-1.5 sm:gap-2 min-w-0 leading-tight`}>
                    <span className="truncate min-w-0">{activeCustomer.name || unmaskedCustomers[activeCustomer._id]?.phone || activeCustomer.phone || (activeCustomer.whatsappUsername ? `@${activeCustomer.whatsappUsername}` : activeCustomer.bsuid)}</span>
                    <span className="text-[11px] font-normal text-slate-500 dark:text-slate-400 tabular-nums hidden @[560px]:inline truncate max-w-[132px]">
                      {unmaskedCustomers[activeCustomer._id]?.phone ?? activeCustomer.phone ?? (activeCustomer.whatsappUsername ? `@${activeCustomer.whatsappUsername}` : activeCustomer.bsuid)}
                    </span>
                    {!unmaskedCustomers[activeCustomer._id]?.phone &&
                      hasMaskedPiiValue(activeCustomer.phone) && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setUnmaskError(null);
                            setUnmaskTarget({
                              customerId: activeCustomer._id,
                              fieldType: 'phone',
                              anchorEl: e.currentTarget,
                            });
                          }}
                          className="px-1.5 py-0.5 rounded-md bg-amber-500/15 hover:bg-amber-500/25 text-amber-800 dark:text-amber-200 text-[10px] font-semibold inline-flex items-center gap-1 shrink-0 whitespace-nowrap cursor-pointer"
                        >
                          <Eye className="w-2.5 h-2.5 shrink-0" />
                          <span className="hidden sm:inline">Reveal (Logged)</span>
                          <span className="sm:hidden">Reveal</span>
                        </button>
                      )}
                  </div>
                  <div className="text-[10.5px] sm:text-[11px] text-slate-500 dark:text-slate-400 font-medium flex items-center gap-1 sm:gap-1.5 min-w-0 flex-nowrap overflow-x-auto scrollbar-none">
                    <span className={`${compactDrawerMode ? 'inline' : 'sm:hidden'} whitespace-nowrap shrink-0 tabular-nums`}>{windowStatus.shortText}</span>
                    <span className={`${compactDrawerMode ? 'hidden' : 'hidden sm:inline'} truncate min-w-0 tabular-nums`}>{windowStatus.text}</span>
                    {ctwaFreeHoursLeft > 0 && (
                      <span className="px-1.5 py-0.5 rounded-md bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 text-[10px] sm:text-[10.5px] font-semibold tabular-nums whitespace-nowrap shrink-0">
                        <span className="hidden sm:inline">CTWA 72h Free · {ctwaFreeHoursLeft}h</span>
                        <span className="sm:hidden">CTWA · {ctwaFreeHoursLeft}h</span>
                      </span>
                    )}
                    {activeViewers.length > 0 && (
                      <span className="px-1.5 py-0.5 rounded-md bg-amber-500/15 text-amber-800 dark:text-amber-300 text-[10px] sm:text-[10.5px] font-semibold inline-flex items-center gap-1 whitespace-nowrap shrink-0">
                        <Eye className="w-3 h-3 shrink-0" />
                        <span>
                          {activeViewers[0].userName}{' '}
                          {activeViewers[0].state === 'typing' ? 'is typing...' : 'is viewing'}
                        </span>
                      </span>
                    )}
                    {multiNumberEnabled && activeCustomer.channelLabel && !compactDrawerMode && (
                      <span className="hidden sm:inline-flex px-1.5 py-0.5 rounded-md bg-teal-500/10 text-teal-700 dark:text-teal-300 text-[10.5px] font-semibold whitespace-nowrap shrink-0">
                        Line: {activeCustomer.channelLabel}
                      </span>
                    )}
                    {activeCustomer.sourceChannel && activeCustomer.sourceChannel !== 'whatsapp' && !compactDrawerMode && (
                      <span className="hidden sm:inline-flex px-1.5 py-0.5 rounded-md bg-slate-200/80 dark:bg-white/10 text-slate-700 dark:text-zinc-200 text-[10.5px] font-semibold whitespace-nowrap shrink-0">
                        Source: {activeCustomer.sourceChannel}
                      </span>
                    )}
                    {activeCustomer.cxRisk?.flagged && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleResolveCxRisk();
                        }}
                        data-tahoe-tooltip={`${activeCustomer.cxRisk.reason || 'CX Risk Flagged'} — Click to resolve`}
                        className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-rose-500/12 text-rose-700 dark:text-rose-300 text-[10px] sm:text-[10.5px] font-semibold cursor-pointer hover:bg-rose-500/20 whitespace-nowrap shrink-0"
                      >
                        <AlertTriangle className="w-3 h-3 shrink-0" />
                        <span className="hidden sm:inline">CX Risk · Resolve</span>
                        <span className="sm:hidden">CX Risk</span>
                      </button>
                    )}
                    {activeCustomer.optOut && (
                      <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-rose-600 dark:text-rose-400 whitespace-nowrap shrink-0">
                        <Ban className="w-3 h-3 shrink-0" />
                        <span>Blocked</span>
                      </span>
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* Action Bar (Specular Glass Pills & Lenses) */}
            <div className={`flex items-center ${compactDrawerMode ? 'gap-1' : 'gap-1 sm:gap-1.5'} shrink-0`}>
              {(() => {
                const isHumanLocked =
                  activeCustomer.botMode === 'human' || Boolean(activeCustomer.aiAutoReplyDisabled);
                const isTimedMuted =
                  !isHumanLocked &&
                  Boolean(activeCustomer.botMutedUntil && new Date(activeCustomer.botMutedUntil) > new Date());
                const showHumanActive = isHumanLocked || isTimedMuted;
                return (
                  <div
                    role="group"
                    aria-label="Conversation automation mode"
                    data-tahoe-tooltip={
                      isHumanLocked
                        ? 'Human mode active — Pipo AI is paused indefinitely on this thread'
                        : isTimedMuted
                        ? 'Temporarily paused for staff reply — click Pipo 24×7 to resume immediately'
                        : 'Pipo 24×7 AI auto-replies are active'
                    }
                    className={`inline-flex items-center p-0.5 rounded-full border shrink-0 ${
                      isDark
                        ? 'bg-[#17181b]/95 border-white/10'
                        : 'bg-white/85 border-slate-200/80 shadow-2xs'
                    }`}
                  >
                    <button
                      type="button"
                      disabled={updatingBotMode}
                      onClick={() => void handleToggleBotMode('pipo')}
                      aria-pressed={!showHumanActive}
                      aria-label="Switch to Pipo 24x7 AI mode"
                      className={`relative ${
                        compactDrawerMode ? 'w-6 h-6 justify-center' : 'px-1.5 @[560px]:px-2.5 py-1 gap-1'
                      } rounded-full text-[10.5px] @[560px]:text-[11px] font-semibold inline-flex items-center transition cursor-pointer disabled:opacity-60 after:content-[''] after:absolute after:-inset-y-1.5 after:inset-x-0 sm:after:hidden ${
                        !showHumanActive
                          ? 'bg-[#008069] text-white dark:bg-[#80ef80] dark:text-slate-950 shadow-2xs'
                          : 'text-slate-600 dark:text-zinc-300 hover:bg-black/5 dark:hover:bg-white/10'
                      }`}
                    >
                      <Bot className="w-3 h-3 shrink-0" />
                      {!compactDrawerMode && (
                        <>
                          <span className="hidden @[560px]:inline">Pipo 24×7</span>
                          <span className="@[560px]:hidden">AI</span>
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      disabled={updatingBotMode}
                      onClick={() => void handleToggleBotMode('human')}
                      aria-pressed={showHumanActive}
                      aria-label="Switch to Human mode"
                      className={`relative ${
                        compactDrawerMode ? 'w-6 h-6 justify-center' : 'px-1.5 @[560px]:px-2.5 py-1 gap-1'
                      } rounded-full text-[10.5px] @[560px]:text-[11px] font-semibold inline-flex items-center transition cursor-pointer disabled:opacity-60 after:content-[''] after:absolute after:-inset-y-1.5 after:inset-x-0 sm:after:hidden ${
                        showHumanActive
                          ? 'bg-amber-500/20 text-amber-900 dark:bg-amber-400/20 dark:text-amber-200 border border-amber-400/40'
                          : 'text-slate-600 dark:text-zinc-300 hover:bg-black/5 dark:hover:bg-white/10'
                      }`}
                    >
                      <User className="w-3 h-3 shrink-0" />
                      {!compactDrawerMode && <span className="hidden @[420px]:inline">Human</span>}
                    </button>
                  </div>
                );
              })()}
              {leadAssignmentEnabled && !compactDrawerMode && (
                <div className="hidden sm:flex items-center">
                  <ChatHeaderAssignmentControls
                    customer={activeCustomer}
                    agents={teamAgents}
                    isDark={isDark}
                    pillClassLight={styles.specularPillLight}
                    pillClassDark={styles.specularPillDark}
                    onAssign={handleAssignAgent}
                    onSaveCollaborators={handleSaveCollaborators}
                  />
                </div>
              )}
              {!compactDrawerMode && (
                <button
                  ref={setSnoozeAnchorEl}
                  type="button"
                  onClick={() => setIsSnoozePopoverOpen((prev) => !prev)}
                  data-tahoe-tooltip={activeCustomer.snoozedUntil ? 'Snoozed — Click to adjust' : 'Snooze conversation'}
                  className={`hidden sm:flex w-8 h-8 rounded-full items-center justify-center transition cursor-pointer ${
                    activeCustomer.snoozedUntil
                      ? 'bg-amber-500/20 text-amber-700 dark:text-amber-300'
                      : `${isDark ? styles.specularPillDark : styles.specularPillLight} text-slate-600 dark:text-slate-300`
                  }`}
                  aria-label="Snooze conversation"
                >
                  <AlarmClock className="w-3.5 h-3.5" />
                </button>
              )}
              <TahoeAnchoredPopover
                open={isSnoozePopoverOpen}
                onClose={() => setIsSnoozePopoverOpen(false)}
                anchorEl={snoozeAnchorEl}
                preferredPlacement="bottom-end"
                width={210}
                mobileMode="popover"
                ariaLabel="Snooze conversation"
              >
                <div className="p-1.5 space-y-0.5 text-xs">
                  <button
                    type="button"
                    onClick={() => void handleSnoozeCustomer(60)}
                    className="w-full px-3 py-1.5 rounded-lg text-left hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
                  >
                    Snooze 1 hour
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleSnoozeCustomer(180)}
                    className="w-full px-3 py-1.5 rounded-lg text-left hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
                  >
                    Snooze 3 hours
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleSnoozeCustomer(1440)}
                    className="w-full px-3 py-1.5 rounded-lg text-left hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
                  >
                    Tomorrow (24 hours)
                  </button>
                  {activeCustomer.snoozedUntil && (
                    <button
                      type="button"
                      onClick={() => void handleSnoozeCustomer(null)}
                      className="w-full px-3 py-1.5 rounded-lg text-left text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 cursor-pointer font-semibold"
                    >
                      Clear Snooze
                    </button>
                  )}
                </div>
              </TahoeAnchoredPopover>
              <button
                type="button"
                onClick={() => setSelectedCallCustomer(activeCustomer)}
                className={`${
                  compactDrawerMode
                    ? 'w-7 h-7'
                    : 'w-8 h-8 sm:w-auto sm:px-3 sm:py-1.5 gap-1.5'
                } flex items-center justify-center rounded-full text-xs font-semibold text-[#008069] dark:text-emerald-400 transition cursor-pointer shrink-0 ${
                  isDark ? styles.specularPillDark : styles.specularPillLight
                }`}
                title="Call Customer (Twilio Voice or WhatsApp)"
                aria-label="Call Customer"
              >
                <Phone className="w-3.5 h-3.5" />
                {!compactDrawerMode && <span className="hidden sm:inline">Call</span>}
              </button>

              {!compactDrawerMode && (
                <button
                  type="button"
                  onClick={() => setIsDrawerOpen((prev) => !prev)}
                  className={`w-8 h-8 rounded-full flex items-center justify-center transition cursor-pointer ${
                    isDrawerOpen
                      ? 'bg-[#008069] text-white shadow-xs'
                      : `${isDark ? styles.specularPillDark : styles.specularPillLight} text-slate-600 dark:text-slate-300`
                  }`}
                  title={`${verticalProfile.contactNoun} Details`}
                  aria-label={`${verticalProfile.contactNoun} Details`}
                >
                  <Info className="w-4 h-4" />
                </button>
              )}

              {/* 3-Dot Options Dropdown */}
              <div className="relative">
                <button
                  ref={setMoreActionsBtnEl}
                  type="button"
                  onClick={() => setIsActionMenuOpen(!isActionMenuOpen)}
                  className={`${compactDrawerMode ? 'w-7 h-7' : 'w-8 h-8'} rounded-full flex items-center justify-center transition cursor-pointer ${
                    isDark ? styles.specularPillDark : styles.specularPillLight
                  } text-slate-600 dark:text-slate-300`}
                  title="More options"
                  aria-label="More options"
                >
                  <MoreVertical className="w-4 h-4" />
                </button>

                <TahoeAnchoredPopover
                  open={isActionMenuOpen}
                  onClose={() => setIsActionMenuOpen(false)}
                  anchorEl={moreActionsBtnEl}
                  preferredPlacement="bottom-end"
                  width={208}
                  mobileMode="sheet"
                  showArrow={false}
                  role="menu"
                  ariaLabel="Conversation options"
                  className="py-1.5 overflow-hidden"
                >
                  <button
                    type="button"
                    onClick={() => {
                      setIsActionMenuOpen(false);
                      setIsDrawerOpen((prev) => !prev);
                    }}
                    className="w-full flex items-center gap-3 px-4 py-2 text-[12.5px] font-medium text-slate-800 dark:text-slate-100 hover:bg-black/5 dark:hover:bg-white/10 transition-colors text-left cursor-pointer"
                  >
                    <Info className="w-4 h-4 text-slate-500 dark:text-slate-400 shrink-0" />
                    <span>Contact info</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setIsActionMenuOpen(false);
                      void handleSnoozeCustomer(activeCustomer.snoozedUntil ? null : 60);
                    }}
                    className={`${compactDrawerMode ? 'flex' : 'sm:hidden flex'} w-full items-center gap-3 px-4 py-2 text-[12.5px] font-medium text-slate-800 dark:text-slate-100 hover:bg-black/5 dark:hover:bg-white/10 transition-colors text-left cursor-pointer`}
                  >
                    <AlarmClock className="w-4 h-4 text-slate-500 dark:text-slate-400 shrink-0" />
                    <span>{activeCustomer.snoozedUntil ? 'Clear snooze' : 'Snooze 1 hour'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setIsActionMenuOpen(false);
                      setIsSelectionMode((prev) => {
                        if (prev) setSelectedMessageIds([]);
                        return !prev;
                      });
                    }}
                    className="w-full flex items-center gap-3 px-4 py-2 text-[12.5px] font-medium text-slate-800 dark:text-slate-100 hover:bg-black/5 dark:hover:bg-white/10 transition-colors text-left cursor-pointer"
                  >
                    <CheckSquare className="w-4 h-4 text-slate-500 dark:text-slate-400 shrink-0" />
                    <span>{isSelectionMode ? 'Cancel selection' : 'Select messages'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setIsActionMenuOpen(false);
                      handleExportSingleChat(activeCustomer);
                    }}
                    className="w-full flex items-center gap-3 px-4 py-2 text-[12.5px] font-medium text-slate-800 dark:text-slate-100 hover:bg-black/5 dark:hover:bg-white/10 transition-colors text-left cursor-pointer"
                  >
                    <Download className="w-4 h-4 text-slate-500 dark:text-slate-400 shrink-0" />
                    <span>Export chat</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setIsActionMenuOpen(false);
                      setIsEditProfileOpen(true);
                    }}
                    className="w-full flex items-center gap-3 px-4 py-2 text-[12.5px] font-medium text-slate-800 dark:text-slate-100 hover:bg-black/5 dark:hover:bg-white/10 transition-colors text-left cursor-pointer"
                  >
                    <Pencil className="w-4 h-4 text-slate-500 dark:text-slate-400 shrink-0" />
                    <span>Edit profile</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setIsActionMenuOpen(false);
                      didUserCloseChatRef.current = true;
                      setIsDrawerOpen(false);
                      onSelectCustomer(null);
                    }}
                    className="w-full flex items-center gap-3 px-4 py-2 text-[12.5px] font-medium text-slate-800 dark:text-slate-100 hover:bg-black/5 dark:hover:bg-white/10 transition-colors text-left cursor-pointer"
                  >
                    <X className="w-4 h-4 text-slate-500 dark:text-slate-400 shrink-0" />
                    <span>Close chat</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setIsActionMenuOpen(false);
                      setIsDeleteChatOpen(true);
                    }}
                    className="w-full flex items-center gap-3 px-4 py-2 text-[12.5px] font-medium text-slate-800 dark:text-slate-100 hover:bg-black/5 dark:hover:bg-white/10 transition-colors text-left cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4 text-slate-500 dark:text-slate-400 shrink-0" />
                    <span>Delete chat</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setIsActionMenuOpen(false);
                      setIsBlockModalOpen(true);
                    }}
                    className="w-full flex items-center gap-3 px-4 py-2 text-[12.5px] font-medium text-slate-800 dark:text-slate-100 hover:bg-black/5 dark:hover:bg-white/10 transition-colors text-left cursor-pointer"
                  >
                    {activeCustomer.optOut ? (
                      <>
                        <ShieldCheck className="w-4 h-4 text-slate-500 dark:text-slate-400 shrink-0" />
                        <span>Unblock</span>
                      </>
                    ) : (
                      <>
                        <Ban className="w-4 h-4 text-slate-500 dark:text-slate-400 shrink-0" />
                        <span>Block</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setIsActionMenuOpen(false);
                      setIsDeleteContactOpen(true);
                    }}
                    className="w-full flex items-center gap-3 px-4 py-2 text-[12.5px] font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 transition-colors text-left cursor-pointer border-t border-slate-200/60 dark:border-white/10 mt-1 pt-2"
                  >
                    <UserX className="w-4 h-4 shrink-0" />
                    <span>Delete contact</span>
                  </button>
                </TahoeAnchoredPopover>
              </div>
            </div>
          </div>

          {/* P2.2 Coexistence Health / Reauth & Meta 131042 Billing Recovery Banners */}
          {(() => {
            const activeCh =
              visibleTenantChannels.find(
                (c) => c.phoneNumberId && c.phoneNumberId === activeCustomer.lastChannelPhoneNumberId
              ) || visibleTenantChannels[0];
            const isBillingBlocked =
              activeCh?.status === 'PAYMENT_ISSUE' ||
              String(activeCh?.circuitBreakerReason || '').includes('131042') ||
              messages.some(
                (m) => m.status === 'failed' && (m.errorCode === 131042 || String(m.errorDetails || '').includes('131042'))
              );
            const coexWarningCh = visibleTenantChannels.find((c) => {
              if (c.healthStatus === 'needs_reauth') return true;
              const isCoex = c.connectionMode === 'coex' || c.connectionMode === 'coexistence';
              if (!isCoex || c.healthStatus === 'disconnected') return false;
              const ref = c.lastAppActivityAt || c.connectedAt;
              if (!ref) return false;
              const days = (nowMs - new Date(ref).getTime()) / (24 * 60 * 60 * 1000);
              return days >= 11;
            });
            const coexDays = coexWarningCh
              ? Math.floor(
                  (nowMs -
                    new Date(
                      coexWarningCh.lastAppActivityAt || coexWarningCh.connectedAt || nowMs
                    ).getTime()) /
                    (24 * 60 * 60 * 1000)
                )
              : 0;

            const subLower = String(tenant?.subscriptionStatus || tenant?.billingStatus || '').toLowerCase();
            const isSubscriptionLapsed =
              subLower === 'past_due' || subLower === 'cancelled' || subLower === 'paused';

            if (!isBillingBlocked && !coexWarningCh && !isSubscriptionLapsed) return null;

            return (
              <div className="px-4 py-2 space-y-1.5 border-b border-slate-200/75 dark:border-white/[0.08] bg-white/85 dark:bg-[#14151a]/90 shrink-0">
                {isSubscriptionLapsed && (
                  <div className="px-3 py-2 rounded-xl border border-amber-200/90 dark:border-amber-500/30 bg-amber-50/85 dark:bg-amber-950/30 flex items-center justify-between gap-3 text-xs">
                    <div className="flex items-center gap-2 min-w-0">
                      <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                      <div className="min-w-0">
                        <div className="font-semibold text-amber-900 dark:text-amber-200">
                          Workspace subscription is {subLower.replace('_', ' ')}
                        </div>
                        <div className="text-[11px] text-amber-800/90 dark:text-amber-200/85 whitespace-normal break-words">
                          Outbound messaging and automated workflows are paused while inbound messages continue saving safely.
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {isBillingBlocked && (
                  <div className="px-3 py-2 rounded-xl border border-rose-200/90 dark:border-rose-500/30 bg-rose-50/85 dark:bg-rose-950/30 flex items-center justify-between gap-3 text-xs">
                    <div className="flex items-center gap-2 min-w-0">
                      <AlertTriangle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />
                      <div className="min-w-0">
                        <div className="font-semibold text-rose-900 dark:text-rose-200">
                          Payment method needed in Meta Business Manager (Error 131042)
                        </div>
                        <div className="text-[11px] text-rose-700/90 dark:text-rose-300/80 whitespace-normal break-words">
                          {activeCh?.displayPhoneNumber || 'This WhatsApp line'} requires a valid Meta billing card to resume template/cloud sends.
                        </div>
                      </div>
                    </div>
                    <a
                      href="https://business.facebook.com/billing_hub/payment_settings"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-semibold inline-flex items-center gap-1 shrink-0 transition"
                    >
                      <span>Meta Billing</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  </div>
                )}

                {coexWarningCh && (
                  <div
                    className={`px-3 py-2 rounded-xl border flex items-center justify-between gap-3 text-xs ${
                      coexWarningCh.healthStatus === 'needs_reauth' || coexDays >= 14
                        ? 'border-rose-200/90 dark:border-rose-500/30 bg-rose-50/85 dark:bg-rose-950/30 text-rose-900 dark:text-rose-200'
                        : 'border-amber-200/90 dark:border-amber-500/30 bg-amber-50/85 dark:bg-amber-950/25 text-amber-900 dark:text-amber-200'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <Smartphone className="w-4 h-4 shrink-0" />
                      <div className="min-w-0">
                        <div className="font-semibold">
                          {coexWarningCh.healthStatus === 'needs_reauth'
                            ? `Channel re-authentication required (${coexWarningCh.label})`
                            : coexDays >= 14
                            ? `Coexistence inactive for ${coexDays} days (${coexWarningCh.label})`
                            : `Coexistence activity warning (${coexDays} of 14 days)`}
                        </div>
                        <div className="text-[11px] opacity-85 whitespace-normal break-words">
                          {coexWarningCh.healthStatus === 'needs_reauth'
                            ? 'Reconnect WhatsApp in Settings > Integrations to renew the Meta token (Error 190).'
                            : 'Open WhatsApp Business App on the linked phone to keep the Coexistence bridge connected.'}
                        </div>
                      </div>
                    </div>
                    {coexWarningCh.healthStatus === 'needs_reauth' && (
                      <Link
                        href="/?openSettings=whatsapp"
                        className="px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-semibold inline-flex items-center gap-1 shrink-0 transition"
                      >
                        Re-authenticate
                      </Link>
                    )}
                  </div>
                )}
              </div>
            );
          })()}

          {/* Message Stream with Dynamic Scroll Edge Fade */}
          <div
            ref={messagesContainerRef}
            onDragOver={(e) => {
              if (e.dataTransfer?.types?.includes('Files')) e.preventDefault();
            }}
            onDrop={(e) => {
              const file = e.dataTransfer?.files?.[0];
              if (!file) return;
              e.preventDefault();
              void handleUploadMediaFile(file);
            }}
            onClick={(e) => {
              if (!isSelectionMode) return;
              if (!(e.target as HTMLElement)?.closest('.msg-selection-keep')) {
                setIsSelectionMode(false);
                setSelectedMessageIds([]);
              }
            }}
            onScroll={(e) => {
              const el = e.currentTarget;
              const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
              isNearBottomRef.current = distanceFromBottom < 140;
              setMsgScrollTop(el.scrollTop > 8);
              setMsgScrollBottom(distanceFromBottom > 8);
            }}
            data-scroll-top={msgScrollTop}
            data-scroll-bottom={msgScrollBottom}
            className={`relative z-10 flex-1 ${
              compactDrawerMode ? 'px-3 pt-[64px] pb-[118px]' : 'px-4 sm:px-6 pt-[72px] pb-[128px]'
            } space-y-2.5 ${styles.scrollViewport}`}
          >
            {isLoadingMessages ? (
              <div className="text-center text-xs text-slate-500 dark:text-slate-400 py-8">Loading messages...</div>
            ) : messages.length === 0 ? (
              <div className="text-center text-xs text-slate-500 dark:text-slate-400 py-14 max-w-xs mx-auto">
                No messages yet. Send a message or dispatch an approved template below.
              </div>
            ) : (
              messages.map((m, idx) => {
                const isOutbound = m.direction === 'outbound';
                const isInternal = m.isInternalNote;
                const showSep = shouldShowDateSeparator(messages, idx);

                return (
                  <React.Fragment key={m._id}>
                    {/* Floating Specular Glass Date Capsule */}
                    {showSep && (
                      <div className="flex justify-center my-2.5">
                        <span
                          className={`inline-flex items-center px-3 py-0.5 rounded-full text-[10.5px] font-medium text-slate-600 dark:text-slate-300 select-none ${
                            isDark ? styles.specularPillDark : styles.specularPillLight
                          }`}
                        >
                          {getDateLabel(m.createdAt)}
                        </span>
                      </div>
                    )}

                    {m.senderType === 'system' ? (
                      <div className="flex justify-center my-2">
                        <span
                          className={`inline-flex items-center px-3.5 py-1 rounded-full text-[11px] font-semibold select-none shadow-2xs ${
                            m.interactiveData?.kind === 'assignment'
                              ? 'bg-[#008069] text-white'
                              : isDark
                              ? styles.specularPillDark + ' text-slate-300'
                              : 'bg-white/95 border border-slate-200/80 text-slate-700'
                          }`}
                        >
                          {m.content}
                        </span>
                      </div>
                    ) : isInternal ? (
                      m.interactiveData?.kind === 'call_summary' ? (
                        <div className="max-w-lg mx-auto p-3.5 bg-white/95 dark:bg-[#1a2228] border border-slate-200/80 dark:border-white/10 rounded-xl shadow-xs text-xs space-y-2">
                          <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-slate-100 dark:border-white/10">
                            <div className="flex items-center gap-1.5 font-semibold text-slate-900 dark:text-white">
                              {m.interactiveData.mode === 'twilio' ? (
                                <PhoneCall className="w-3.5 h-3.5 text-[#008069] dark:text-emerald-400" />
                              ) : (
                                <Phone className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
                              )}
                              <span>
                                {m.interactiveData.mode === 'twilio'
                                  ? 'Twilio Call Summary'
                                  : 'Manual Call Summary'}
                              </span>
                              {m.interactiveData.outcome && (
                                <span className="font-normal text-slate-500 dark:text-slate-400">
                                  · {m.interactiveData.outcome}
                                </span>
                              )}
                            </div>
                            <span className="text-[10.5px] text-slate-500 dark:text-slate-400 tabular-nums shrink-0">
                              {m.interactiveData.durationSeconds
                                ? `${Math.floor(Number(m.interactiveData.durationSeconds) / 60)}m ${
                                    Number(m.interactiveData.durationSeconds) % 60
                                  }s · `
                                : ''}
                              {new Date(m.createdAt).toLocaleTimeString([], {
                                hour: '2-digit',
                                minute: '2-digit'
                              })}
                            </span>
                          </div>

                          {m.interactiveData.summary ? (
                            <p className="text-slate-800 dark:text-slate-200 leading-relaxed">
                              {m.interactiveData.summary}
                            </p>
                          ) : (
                            <p className="text-slate-800 dark:text-slate-200 whitespace-pre-wrap break-words [overflow-wrap:anywhere]">
                              {m.content}
                            </p>
                          )}

                          {Array.isArray(m.interactiveData.summaryBullets) &&
                            m.interactiveData.summaryBullets.length > 0 && (
                              <ul className="list-disc pl-4 space-y-0.5 text-[11px] text-slate-600 dark:text-slate-300">
                                {m.interactiveData.summaryBullets.map((b: string, bIdx: number) => (
                                  <li key={bIdx}>{b}</li>
                                ))}
                              </ul>
                            )}

                          {Array.isArray(m.interactiveData.actionItems) &&
                            m.interactiveData.actionItems.length > 0 && (
                              <div className="text-[11px] text-slate-600 dark:text-slate-300 pt-0.5">
                                <span className="font-semibold text-slate-800 dark:text-slate-200">
                                  Action Items:{' '}
                                </span>
                                {m.interactiveData.actionItems.join(' · ')}
                              </div>
                            )}

                          {(m.interactiveData.transcript || m.transcription || m.interactiveData.recordingUrl) && (
                            <div className="pt-1.5 border-t border-slate-100 dark:border-white/10 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                              {(m.interactiveData.transcript || m.transcription) && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setExpandedCallTranscriptIds((prev) => ({
                                      ...prev,
                                      [m._id]: !prev[m._id]
                                    }))
                                  }
                                  className="font-semibold text-[#008069] dark:text-emerald-400 hover:underline cursor-pointer"
                                >
                                  {expandedCallTranscriptIds[m._id]
                                    ? 'Hide Full Transcript'
                                    : 'View Full Transcript'}
                                </button>
                              )}
                              {(() => {
                                const safeRecordingUrl = sanitizeHref(m.interactiveData.recordingUrl);
                                return safeRecordingUrl ? (
                                  <a
                                    href={safeRecordingUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1 font-medium text-slate-600 dark:text-slate-300 hover:underline"
                                  >
                                    <Volume2 className="w-3 h-3" />
                                    <span>Recording</span>
                                  </a>
                                ) : null;
                              })()}
                            </div>
                          )}

                          {expandedCallTranscriptIds[m._id] &&
                            (m.interactiveData.transcript || m.transcription) && (
                              <pre className="whitespace-pre-wrap break-words [overflow-wrap:anywhere] font-sans text-[11px] leading-relaxed p-2.5 rounded-lg bg-slate-50 dark:bg-black/30 border border-slate-200/70 dark:border-white/10 text-slate-700 dark:text-slate-300">
                                {m.interactiveData.transcript || m.transcription}
                              </pre>
                            )}
                        </div>
                      ) : (
                        <div className="max-w-md mx-auto p-3.5 bg-amber-50/95 dark:bg-amber-950/45 border border-amber-200/80 dark:border-amber-700/50 rounded-2xl shadow-xs text-xs">
                          {m.replyTo && (
                            <div
                              onClick={(e) => {
                                e.stopPropagation();
                                scrollToQuotedMessage(m.replyTo!.messageId);
                              }}
                              className="mb-1.5 p-2 rounded-xl border-l-4 border-amber-600 bg-amber-100/70 dark:bg-amber-900/40 text-[11px] leading-tight cursor-pointer"
                            >
                              <div className="font-semibold text-amber-800 dark:text-amber-200">
                                {m.replyTo.senderName || 'Staff Agent'}
                              </div>
                              <div className="truncate text-amber-900/80 dark:text-amber-300">
                                {m.replyTo.content}
                              </div>
                            </div>
                          )}
                          <div className="flex items-center gap-1.5 text-[11px] font-semibold text-amber-900 dark:text-amber-200 mb-1">
                            <Lock className="w-3 h-3 text-amber-700 dark:text-amber-400" />
                            <span>Internal Note (Team Only)</span>
                            <span className="text-[10px] text-amber-700 dark:text-amber-400 tabular-nums ml-auto">
                              {new Date(m.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                            </span>
                          </div>
                          <p className="text-amber-950 dark:text-amber-100 whitespace-pre-wrap break-words [overflow-wrap:anywhere]">{m.content}</p>
                        </div>
                      )
                    ) : (
                      <div
                        id={`msg-${m._id}`}
                        data-swipe-msg-id={m._id}
                        className={`relative flex items-center group overscroll-x-none transition-colors duration-150 ${
                          selectedMessageIds.includes(m._id)
                            ? 'bg-[#008069]/10 dark:bg-emerald-500/15 -mx-4 px-4 py-1.5 rounded-xl'
                            : ''
                        }`}
                      >
                        {/* Stationary Left Reply Badge (↩, 28x28) */}
                        {!isSelectionMode && (
                          <div
                            aria-hidden="true"
                            data-swipe-reply-badge="true"
                            style={{ opacity: 0, transform: 'scale(0.6)' }}
                            className="pointer-events-none absolute left-1 z-0 w-7 h-7 rounded-full flex items-center justify-center bg-white/95 dark:bg-[#24262c]/95 border border-slate-200/80 dark:border-white/15 shadow-[0_2px_8px_rgba(15,23,42,0.12)] dark:shadow-[0_2px_8px_rgba(0,0,0,0.45)] text-slate-700 dark:text-zinc-200 data-[armed=true]:text-[#008069] dark:data-[armed=true]:text-emerald-400 transition-[color] duration-100 will-change-transform"
                          >
                            <CornerUpLeft className="w-3.5 h-3.5" />
                          </div>
                        )}

                        {/* Floating Specular Reaction Picker (outside horizontal scroll-snap track so never clipped) */}
                        <AnimatePresence>
                          {reactionPickerMessageId === m._id && (
                            <motion.div
                              initial={{ opacity: 0, scale: 0.94, y: 4 }}
                              animate={{ opacity: 1, scale: 1, y: 0 }}
                              exit={{ opacity: 0, scale: 0.94, y: 4 }}
                              transition={{ duration: 0.14 }}
                              className={`message-reaction-picker absolute z-50 rounded-full px-2 py-1 flex items-center gap-1 -top-11 select-none ${
                                isDark ? styles.modalGlassDark : styles.modalGlassLight
                              } ${isOutbound ? 'right-1' : 'left-1'}`}
                              onClick={(e) => e.stopPropagation()}
                            >
                              {REACTION_OPTIONS.map(({ id, label, Icon, color }) => (
                                <button
                                  key={id}
                                  type="button"
                                  onClick={() => handleSendReaction(m._id, id)}
                                  className={`w-7 h-7 sm:w-8 sm:h-8 rounded-full flex items-center justify-center hover:bg-black/5 dark:hover:bg-white/10 transition-colors cursor-pointer ${
                                    m.agentReaction === id ? 'bg-black/5 dark:bg-white/10 ring-2 ring-[#008069]' : ''
                                  }`}
                                  title={label}
                                  aria-label={label}
                                >
                                  <Icon className={`w-4 h-4 ${color}`} />
                                </button>
                              ))}
                              <button
                                type="button"
                                onClick={() => setReactionPickerMessageId(null)}
                                className="w-5 h-5 rounded-full flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 ml-0.5 cursor-pointer"
                                title="Close"
                                aria-label="Close"
                              >
                                <X className="w-3 h-3" />
                              </button>
                            </motion.div>
                          )}
                        </AnimatePresence>

                        {/* Native Scroll-Snap Track: compositor holds pull mid-swipe while fingers stay on trackpad */}
                        <div
                          ref={(el) => {
                            if (el && el.dataset.snapInit !== '1') {
                              el.scrollLeft = 104;
                              el.dataset.snapInit = '1';
                              window.requestAnimationFrame(() => {
                                if (el.scrollWidth > el.clientWidth && el.scrollLeft < 10) {
                                  el.scrollLeft = el.scrollWidth - el.clientWidth;
                                }
                              });
                            }
                          }}
                          onScroll={(e) => handleTrackSwipeScroll(e, m)}
                          onWheelCapture={(e) => {
                            e.currentTarget.dataset.lastWheelTs = String(e.timeStamp);
                            if (e.deltaX < -2) {
                              delete e.currentTarget.dataset.snapAssisting;
                            }
                          }}
                          onTouchStartCapture={(e) => {
                            e.currentTarget.dataset.touchActive = '1';
                            delete e.currentTarget.dataset.snapAssisting;
                          }}
                          onTouchEndCapture={(e) => {
                            const el = e.currentTarget;
                            delete el.dataset.touchActive;
                            const rest = Math.max(0, el.scrollWidth - el.clientWidth);
                            if (rest - el.scrollLeft > 4) {
                              assistSnapBack(el);
                            }
                          }}
                          onTouchCancelCapture={(e) => {
                            const el = e.currentTarget;
                            delete el.dataset.touchActive;
                            const rest = Math.max(0, el.scrollWidth - el.clientWidth);
                            if (rest - el.scrollLeft > 4) {
                              assistSnapBack(el);
                            }
                          }}
                          className={`relative z-10 w-full flex items-center overscroll-x-none scrollbar-none ${
                            isSelectionMode
                              ? 'overflow-visible'
                              : 'overflow-x-auto overflow-y-hidden snap-x snap-mandatory'
                          } ${(m.agentReaction || m.customerReaction) ? 'pb-3 -mb-1' : ''}`}
                        >
                          {!isSelectionMode && (
                            <div aria-hidden="true" className="shrink-0 w-[104px] h-1" />
                          )}

                          <div
                            data-swipe-row="true"
                            className={`shrink-0 w-full snap-end flex items-center gap-1.5 ${
                              isOutbound ? 'justify-end' : 'justify-start'
                            }`}
                          >
                        {/* Selection Checkbox */}
                        {isSelectionMode && (
                          <div
                            className={`msg-selection-keep shrink-0 cursor-pointer ${isOutbound ? 'order-last pl-1' : 'order-first pr-1'}`}
                            onClick={(e) => {
                              e.stopPropagation();
                              toggleSelectMessage(m._id);
                            }}
                          >
                            <div
                              className={`w-5 h-5 rounded-lg border flex items-center justify-center transition-colors ${
                                selectedMessageIds.includes(m._id)
                                  ? 'bg-[#008069] border-[#008069] text-white shadow-2xs'
                                  : 'border-slate-300 dark:border-slate-600 bg-white dark:bg-[#202c33]'
                              }`}
                            >
                              {selectedMessageIds.includes(m._id) && (
                                <Check className="w-3.5 h-3.5 stroke-[3]" />
                              )}
                            </div>
                          </div>
                        )}

                        {/* Stationary Reaction Picker Trigger (Synced 120ms group-hover with chevron) */}
                        {!isSelectionMode && (
                          <div className={`relative flex items-center shrink-0 ${isOutbound ? 'order-first' : 'order-last'}`}>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setBubbleMenuMessageId(null);
                                setReactionPickerMessageId(reactionPickerMessageId === m._id ? null : m._id);
                              }}
                              className={`message-reaction-trigger w-7 h-7 rounded-full flex items-center justify-center text-slate-500 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white cursor-pointer transition-opacity duration-[120ms] ease-out ${
                                styles.stationaryAction
                              } ${isDark ? styles.specularPillDark : styles.specularPillLight} ${
                                reactionPickerMessageId === m._id
                                  ? 'opacity-100 ring-2 ring-[#008069]'
                                  : 'opacity-70 [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover:opacity-100 group-focus-within:opacity-100 focus-visible:opacity-100'
                              }`}
                              title="React to message"
                              aria-label="React to message"
                            >
                              <Smile className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}

                        {/* Authentic WhatsApp for Mac Bubble */}
                        <div
                          data-swipe-bubble="true"
                          onClick={(e) => {
                            if (isSelectionMode) {
                              e.stopPropagation();
                              toggleSelectMessage(m._id);
                            }
                          }}
                          onTouchStart={(e) => handleTouchStart(e, m)}
                          onTouchMove={handleTouchMove}
                          onTouchEnd={handleTouchEnd}
                          onTouchCancel={handleTouchEnd}
                          className={`msg-selection-keep ${
                            compactDrawerMode ? 'max-w-[86%]' : 'max-w-[82%] sm:max-w-[70%]'
                          } px-3 py-2.5 rounded-[18px] text-[12.5px] leading-relaxed relative group/bubble ${
                            isSelectionMode ? 'cursor-pointer select-none' : 'select-text'
                          } ${
                            isOutbound
                              ? `rounded-tr-[4px] ${isDark ? styles.bubbleOutboundDark : styles.bubbleOutboundLight}`
                              : `rounded-tl-[4px] ${isDark ? styles.bubbleInboundDark : styles.bubbleInboundLight}`
                          } ${highlightedMessageId === m._id ? 'ring-2 ring-[#008069] ring-offset-2' : ''}`}
                        >

                          {/* Quoted Message Block */}
                          {m.replyTo && (
                            <div
                              onClick={(e) => {
                                e.stopPropagation();
                                scrollToQuotedMessage(m.replyTo!.messageId);
                              }}
                              className={`mb-2 p-2 rounded-xl border-l-4 text-[11px] leading-snug cursor-pointer select-none transition ${
                                isOutbound
                                  ? 'bg-black/5 dark:bg-black/25 border-[#008069] dark:border-emerald-400 text-slate-800 dark:text-slate-200 hover:bg-black/10'
                                  : 'bg-slate-100/90 dark:bg-white/5 border-[#008069] dark:border-emerald-400 text-slate-800 dark:text-slate-200 hover:bg-slate-200/70'
                              }`}
                            >
                              <div className="font-semibold text-[10.5px] text-[#008069] dark:text-emerald-400 truncate mb-0.5">
                                {m.replyTo.senderName || (m.replyTo.direction === 'outbound' ? 'You' : activeCustomer.name || activeCustomer.phone)}
                              </div>
                              <div className="truncate text-slate-600 dark:text-slate-300 text-[10.5px]">
                                {m.replyTo.content}
                              </div>
                            </div>
                          )}

                          {/* Stationary Top-Right Context Menu Trigger */}
                          {!isSelectionMode && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setReactionPickerMessageId(null);
                                if (bubbleMenuMessageId === m._id) {
                                  setBubbleMenuMessageId(null);
                                  setBubbleMenuTriggerEl(null);
                                } else {
                                  setBubbleMenuTriggerEl(e.currentTarget);
                                  setBubbleMenuMessageId(m._id);
                                }
                              }}
                              className={`message-menu-trigger absolute top-1.5 right-1.5 w-5 h-5 rounded-full flex items-center justify-center cursor-pointer z-20 transition-opacity duration-[120ms] ease-out ${
                                styles.stationaryAction
                              } ${
                                bubbleMenuMessageId === m._id
                                  ? 'opacity-100 bg-black/15 dark:bg-white/20 text-slate-900 dark:text-white'
                                  : 'opacity-75 [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover:opacity-100 group-focus-within:opacity-100 focus-visible:opacity-100 hover:opacity-100 bg-black/5 dark:bg-white/10 hover:bg-black/15 text-slate-600 dark:text-slate-300'
                              }`}
                              title="Message options"
                              aria-label="Message options"
                            >
                              <ChevronDown className="w-3.5 h-3.5" />
                            </button>
                          )}

                          {/* Tahoe Glass Message Dropdown Menu */}
                          <TahoeAnchoredPopover
                            open={bubbleMenuMessageId === m._id}
                            onClose={() => {
                              setBubbleMenuMessageId(null);
                              setBubbleMenuTriggerEl(null);
                            }}
                            anchorEl={bubbleMenuTriggerEl}
                            preferredPlacement="bottom-end"
                            width={180}
                            mobileMode="sheet"
                            showArrow={false}
                            role="menu"
                            ariaLabel="Message options"
                            className="message-bubble-menu py-1 text-xs overflow-hidden"
                          >
                            <button
                              type="button"
                              onClick={() => {
                                setBubbleMenuMessageId(null);
                                setBubbleMenuTriggerEl(null);
                                handleSetReply(m);
                              }}
                              className="w-full flex items-center gap-2.5 px-3 py-2 text-slate-700 dark:text-slate-100 hover:bg-black/5 dark:hover:bg-white/10 transition cursor-pointer text-left"
                            >
                              <CornerUpLeft className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />
                              <span>Reply</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => {
                                setBubbleMenuMessageId(null);
                                setBubbleMenuTriggerEl(null);
                                setReactionPickerMessageId(m._id);
                              }}
                              className="w-full flex items-center gap-2.5 px-3 py-2 text-slate-700 dark:text-slate-100 hover:bg-black/5 dark:hover:bg-white/10 transition cursor-pointer text-left"
                            >
                              <Smile className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />
                              <span>React to message</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => {
                                setBubbleMenuMessageId(null);
                                setBubbleMenuTriggerEl(null);
                                setForwardingMessages([m]);
                              }}
                              className="w-full flex items-center gap-2.5 px-3 py-2 text-slate-700 dark:text-slate-100 hover:bg-black/5 dark:hover:bg-white/10 transition cursor-pointer text-left"
                            >
                              <Forward className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />
                              <span>Forward</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => {
                                setBubbleMenuMessageId(null);
                                setBubbleMenuTriggerEl(null);
                                handleCopyMessage(m.content);
                              }}
                              className="w-full flex items-center gap-2.5 px-3 py-2 text-slate-700 dark:text-slate-100 hover:bg-black/5 dark:hover:bg-white/10 transition cursor-pointer text-left"
                            >
                              <Copy className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />
                              <span>Copy</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => {
                                setBubbleMenuMessageId(null);
                                setBubbleMenuTriggerEl(null);
                                setIsSelectionMode(true);
                                setSelectedMessageIds([m._id]);
                              }}
                              className="w-full flex items-center gap-2.5 px-3 py-2 text-slate-700 dark:text-slate-100 hover:bg-black/5 dark:hover:bg-white/10 transition cursor-pointer text-left"
                            >
                              <CheckSquare className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />
                              <span>Select message</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => {
                                setBubbleMenuMessageId(null);
                                setBubbleMenuTriggerEl(null);
                                handleDeleteSingleMessage(m._id);
                              }}
                              className="w-full flex items-center gap-2.5 px-3 py-2 text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 transition cursor-pointer text-left border-t border-slate-200/60 dark:border-white/10"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              <span>Delete</span>
                            </button>
                          </TahoeAnchoredPopover>

                          {m.senderType === 'coex_mobile_app' ? (
                            <div className="flex items-center gap-1.5 text-[10.5px] font-semibold text-teal-700 dark:text-teal-300 mb-1">
                              <Smartphone className="w-3 h-3 shrink-0" />
                              <span>
                                {m.senderName && m.senderName !== 'WhatsApp Business App'
                                  ? `${m.senderName} · Sent from WhatsApp Business App`
                                  : 'Sent from WhatsApp Business App'}
                              </span>
                            </div>
                          ) : m.senderType === 'ai' ? (
                            <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#0f766e] dark:text-teal-300 mb-1">
                              <Sparkles className="w-3 h-3 shrink-0" />
                              <span>{m.senderName || 'Pipo Assist'}</span>
                              <span className="px-1.5 py-0.5 rounded-full bg-slate-900/[0.06] dark:bg-white/[0.10] text-[10px] font-semibold tracking-wide text-slate-700 dark:text-zinc-200">
                                AI Agent
                              </span>
                            </div>
                          ) : isOutbound && m.senderName && m.senderType !== 'customer' ? (
                            <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#008069] dark:text-emerald-300 mb-1">
                              <span className="px-1 py-0.5 rounded bg-[#008069]/12 dark:bg-emerald-500/20 text-[10px] font-bold">
                                {getAgentInitials(m.senderName)}
                              </span>
                              <span>{m.senderName}</span>
                            </div>
                          ) : !isOutbound && m.senderType && m.senderType !== 'customer' ? (
                            <div className="text-[10.5px] font-semibold text-[#008069] dark:text-emerald-400 mb-1">
                              {m.senderType.charAt(0).toUpperCase() + m.senderType.slice(1)}
                            </div>
                          ) : null}

                          {m.messageType === 'template' && (
                            <div className="flex items-center gap-1.5 text-[10.5px] font-medium text-[#008069] dark:text-emerald-400 mb-1 pb-1 border-b border-black/5 dark:border-white/10">
                              <Sparkles className="w-3 h-3 shrink-0" />
                              <span>Meta Template Message</span>
                            </div>
                          )}
                          {m.messageType === 'audio' ? (
                            <div className="space-y-1.5 pr-4">
                              {(() => {
                                const audioSrc = resolveSafeMediaUrl(m.mediaUrl, m.r2Key);
                                return audioSrc ? (
                                  <div className="flex items-center gap-2 min-w-[220px] sm:min-w-[250px]">
                                    <div className="w-8 h-8 rounded-full bg-[#008069]/15 dark:bg-emerald-500/20 text-[#008069] dark:text-emerald-300 flex items-center justify-center shrink-0">
                                      <Mic className="w-4 h-4" />
                                    </div>
                                    <audio
                                      controls
                                      preload="metadata"
                                      src={audioSrc}
                                      className="h-8 w-full max-w-[220px] sm:max-w-[250px] accent-[#008069]"
                                    />
                                  </div>
                                ) : (
                                  <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
                                    <Volume2 className="w-4 h-4 text-[#008069] dark:text-emerald-400 shrink-0" />
                                    <span>{m.content || 'Voice message'}</span>
                                  </div>
                                );
                              })()}
                              {m.transcription && (
                                <p className="text-[11px] italic text-slate-600 dark:text-slate-300/90 whitespace-pre-wrap break-words">
                                  “{m.transcription}”
                                </p>
                              )}
                            </div>
                          ) : m.interactiveData?.actionId === 'flow_submission' && m.interactiveData?.flowResponse ? (
                            <div className="space-y-1.5 pr-4">
                              <div className="flex items-center gap-1.5 text-[10.5px] font-semibold text-[#008069] dark:text-emerald-400 pb-1 border-b border-black/5 dark:border-white/10">
                                <ClipboardList className="w-3 h-3 shrink-0" />
                                <span>{m.interactiveData?.flowName || 'WhatsApp Flow Submitted'}</span>
                              </div>
                              <div className="space-y-1">
                                {Object.entries(m.interactiveData.flowResponse as Record<string, unknown>)
                                  .filter(([k, v]) => k !== 'flow_token' && v !== undefined && v !== null && String(v).trim() !== '')
                                  .map(([k, v]) => (
                                    <div key={k} className="text-[11.5px] flex items-baseline gap-1.5">
                                      <span className="font-semibold text-slate-600 dark:text-slate-300 capitalize">
                                        {k.replace(/_/g, ' ')}:
                                      </span>
                                      <span className="text-slate-900 dark:text-white break-words">
                                        {Array.isArray(v) ? v.join(', ') : String(v)}
                                      </span>
                                    </div>
                                  ))}
                              </div>
                            </div>
                          ) : m.interactiveData?.rawPayload?.type === 'flow' ? (
                            <div className="space-y-1.5 pr-4">
                              <div className="flex items-center gap-1.5 text-[10.5px] font-semibold text-[#008069] dark:text-emerald-400 pb-1 border-b border-black/5 dark:border-white/10">
                                <ClipboardList className="w-3 h-3 shrink-0" />
                                <span>{m.interactiveData?.flowName || 'WhatsApp Flow'}</span>
                              </div>
                              <p className="whitespace-pre-wrap break-words">{m.content}</p>
                              <div className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#008069]/10 dark:bg-emerald-500/15 text-[11px] font-semibold text-[#008069] dark:text-emerald-300">
                                <ClipboardList className="w-3 h-3" />
                                <span>{m.interactiveData?.ctaLabel || m.interactiveData?.rawPayload?.action?.flowCta || 'Open Form'}</span>
                              </div>
                            </div>
                          ) : (m as ChatMessage).messageType === 'location' ? (
                            (() => {
                              const chatMsg = m as ChatMessage;
                              const loc = chatMsg.location || parseLocationFallback(m.content);
                              const hasCoords = Boolean(
                                loc &&
                                  Number.isFinite(loc.latitude) &&
                                  Number.isFinite(loc.longitude)
                              );
                              const mapsHref = hasCoords
                                ? `https://www.google.com/maps?q=${loc!.latitude},${loc!.longitude}`
                                : null;
                              return (
                                <div className="space-y-1.5 pr-4 min-w-[200px]">
                                  <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#008069] dark:text-emerald-400 pb-1 border-b border-black/5 dark:border-white/10">
                                    <MapPin className="w-3.5 h-3.5 shrink-0" />
                                    <span className="whitespace-normal break-words">
                                      {loc?.name || 'Shared Location'}
                                    </span>
                                  </div>
                                  {loc?.address && (
                                    <div className="text-[11.5px] text-slate-700 dark:text-slate-200 whitespace-normal break-words">
                                      {loc.address}
                                    </div>
                                  )}
                                  {hasCoords ? (
                                    <div className="text-[11px] text-slate-500 dark:text-slate-300 tabular-nums">
                                      {loc!.latitude.toFixed(5)}, {loc!.longitude.toFixed(5)}
                                    </div>
                                  ) : (
                                    <p className="whitespace-pre-wrap break-words">{m.content}</p>
                                  )}
                                  {mapsHref && (
                                    <a
                                      href={mapsHref}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      onClick={(e) => e.stopPropagation()}
                                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#008069]/12 hover:bg-[#008069]/20 dark:bg-emerald-500/20 dark:hover:bg-emerald-500/30 text-[11px] font-semibold text-[#008069] dark:text-emerald-300 transition"
                                    >
                                      <ExternalLink className="w-3 h-3 shrink-0" />
                                      <span>Open in Google Maps</span>
                                    </a>
                                  )}
                                </div>
                              );
                            })()
                          ) : m.messageType === 'image' && (m.mediaUrl || m.r2Key) ? (
                            <div className="space-y-1.5 pr-4">
                              {(() => {
                                const imgSrc = resolveSafeMediaUrl(m.mediaUrl, m.r2Key);
                                return imgSrc ? (
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setLightboxMediaUrl(imgSrc);
                                    }}
                                    className="block rounded-xl overflow-hidden border border-black/10 dark:border-white/10 bg-black/5 max-w-[260px] cursor-pointer hover:opacity-95 transition"
                                  >
                                    {/* eslint-disable-next-line @next/next/no-img-element */}
                                    <img
                                      src={imgSrc}
                                      alt={m.fileName || 'Shared image'}
                                      className="max-h-[240px] w-auto object-cover"
                                    />
                                  </button>
                                ) : (
                                  <div className="text-xs italic text-slate-500 dark:text-slate-300">
                                    Loading signed image...
                                  </div>
                                );
                              })()}
                              {m.content && !/^\[Image/i.test(m.content.trim()) && (
                                <p className="whitespace-pre-wrap break-words text-[13px]">{m.content}</p>
                              )}
                            </div>
                          ) : m.messageType === 'video' && (m.mediaUrl || m.r2Key) ? (
                            <div className="space-y-1.5 pr-4">
                              {(() => {
                                const videoSrc = resolveSafeMediaUrl(m.mediaUrl, m.r2Key);
                                return videoSrc ? (
                                  <video
                                    controls
                                    playsInline
                                    preload="metadata"
                                    src={videoSrc}
                                    className="max-w-[260px] max-h-[220px] rounded-xl border border-black/10 dark:border-white/10 bg-black"
                                  />
                                ) : (
                                  <div className="text-xs italic text-slate-500 dark:text-slate-300">
                                    Loading signed video...
                                  </div>
                                );
                              })()}
                              {m.content && !/^\[Video/i.test(m.content.trim()) && (
                                <p className="whitespace-pre-wrap break-words text-[13px]">{m.content}</p>
                              )}
                            </div>
                          ) : m.messageType === 'document' && (m.mediaUrl || m.r2Key) ? (
                            <div className="space-y-1.5 pr-4">
                              {(() => {
                                const docSrc = sanitizeHref(resolveSafeMediaUrl(m.mediaUrl, m.r2Key));
                                return docSrc ? (
                                  <a
                                    href={docSrc}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    onClick={(e) => e.stopPropagation()}
                                    className="flex items-center gap-2.5 px-3 py-2 rounded-xl bg-black/[0.04] dark:bg-white/[0.08] border border-black/10 dark:border-white/10 hover:bg-black/[0.07] dark:hover:bg-white/[0.12] transition max-w-[260px]"
                                  >
                                    <div className="w-8 h-8 rounded-lg bg-[#008069]/15 dark:bg-emerald-500/20 flex items-center justify-center shrink-0">
                                      <FileText className="w-4 h-4 text-[#008069] dark:text-emerald-300" />
                                    </div>
                                    <div className="min-w-0 flex-1">
                                      <div className="text-[12px] font-semibold text-slate-900 dark:text-slate-100 whitespace-normal break-words">
                                        {m.fileName || 'Document Attachment'}
                                      </div>
                                      <div className="text-[10px] text-slate-500 dark:text-slate-400">Tap to download</div>
                                    </div>
                                    <Download className="w-3.5 h-3.5 text-slate-500 dark:text-slate-300 shrink-0" />
                                  </a>
                                ) : (
                                  <div className="text-xs italic text-slate-500 dark:text-slate-300">
                                    Loading signed document...
                                  </div>
                                );
                              })()}
                              {m.content && !/^\[Document/i.test(m.content.trim()) && (
                                <p className="whitespace-pre-wrap break-words text-[13px]">{m.content}</p>
                              )}
                            </div>
                          ) : m.messageType === 'sticker' ? (
                            <div className="py-0.5 pr-4">
                              {(() => {
                                const stickerSrc = resolveSafeMediaUrl(m.mediaUrl, m.r2Key);
                                return stickerSrc ? (
                                  // eslint-disable-next-line @next/next/no-img-element
                                  <img
                                    src={stickerSrc}
                                    alt="Sticker"
                                    className="w-28 h-28 object-contain select-none"
                                  />
                                ) : (
                                  <span className="text-xs italic text-slate-500 dark:text-slate-300">[Sticker]</span>
                                );
                              })()}
                            </div>
                          ) : m.messageType === 'contacts' ? (
                            <div className="space-y-1.5 pr-4 min-w-[210px]">
                              {Array.isArray(m.interactiveData?.contacts) && m.interactiveData.contacts.length > 0 ? (
                                m.interactiveData.contacts.map((ct: { name?: { formatted_name?: string; first_name?: string }; phones?: Array<{ phone?: string; type?: string }> }, cIdx: number) => (
                                  <div
                                    key={cIdx}
                                    className="flex items-center gap-2.5 p-2 rounded-xl bg-black/[0.04] dark:bg-white/[0.08] border border-black/10 dark:border-white/10"
                                  >
                                    <div className="w-8 h-8 rounded-full bg-[#008069]/15 dark:bg-emerald-500/20 flex items-center justify-center shrink-0">
                                      <User className="w-4 h-4 text-[#008069] dark:text-emerald-300" />
                                    </div>
                                    <div className="min-w-0">
                                      <div className="text-[12px] font-semibold text-slate-900 dark:text-slate-100">
                                        {ct.name?.formatted_name || ct.name?.first_name || 'Shared Contact'}
                                      </div>
                                      {ct.phones?.[0]?.phone && (
                                        <div className="text-[11px] text-slate-600 dark:text-slate-300 tabular-nums">
                                          {ct.phones[0].phone}
                                        </div>
                                      )}
                                    </div>
                                  </div>
                                ))
                              ) : (
                                <p className="whitespace-pre-wrap break-words text-[13px]">{m.content}</p>
                              )}
                            </div>
                          ) : m.messageType === 'interactive' && m.interactiveData ? (
                            (() => {
                              const inter = m.interactiveData as Record<string, unknown>;
                              const raw = (inter.rawPayload && typeof inter.rawPayload === 'object'
                                ? inter.rawPayload
                                : {}) as Record<string, unknown>;
                              const rawAction = (raw.action && typeof raw.action === 'object'
                                ? raw.action
                                : {}) as Record<string, unknown>;
                              const topAction = (inter.action && typeof inter.action === 'object'
                                ? inter.action
                                : {}) as Record<string, unknown>;
                              const interactiveType = String(inter.interactiveType || raw.type || '');
                              const rawCtaUrl =
                                inter.url ||
                                topAction.url ||
                                rawAction.url ||
                                (rawAction.parameters as Record<string, unknown> | undefined)?.url ||
                                '';
                              const safeCtaUrl =
                                interactiveType === 'cta_url' && rawCtaUrl
                                  ? sanitizeHref(String(rawCtaUrl))
                                  : undefined;
                              const ctaLabel = String(
                                inter.displayText ||
                                  inter.display_text ||
                                  topAction.display_text ||
                                  rawAction.display_text ||
                                  (rawAction.parameters as Record<string, unknown> | undefined)?.display_text ||
                                  'Open Link'
                              );
                              const carouselCards = (inter.cards ||
                                topAction.cards ||
                                rawAction.cards) as
                                | Array<{
                                    imageUrl?: string;
                                    headerMediaUrl?: string;
                                    bodyText?: string;
                                    buttonLabel?: string;
                                    buttonText?: string;
                                    buttonUrl?: string;
                                  }>
                                | undefined;
                              const replyButtons = (rawAction.buttons || inter.buttons || topAction.buttons) as
                                | Array<{ title?: string; reply?: { id?: string; title?: string } }>
                                | undefined;
                              const listSections = (rawAction.sections || inter.sections || topAction.sections) as
                                | Array<{ title?: string; rows?: Array<{ id?: string; title?: string; description?: string }> }>
                                | undefined;
                              const replyTitle =
                                (raw.button_reply as { title?: string } | undefined)?.title ||
                                (raw.list_reply as { title?: string } | undefined)?.title ||
                                (inter.actionTitle ? String(inter.actionTitle) : '');
                              const headerText = (raw.header as { text?: string } | undefined)?.text;
                              const footerText = (raw.footer as { text?: string } | undefined)?.text;
                              const displayBody =
                                m.content ||
                                (raw.body as { text?: string } | undefined)?.text ||
                                '';

                              return (
                                <div className="space-y-2 pr-4 min-w-[220px] max-w-[300px]">
                                  {headerText && (
                                    <div className="text-[11px] font-semibold text-[#008069] dark:text-emerald-400 pb-0.5 border-b border-black/5 dark:border-white/10">
                                      {headerText}
                                    </div>
                                  )}
                                  {displayBody && <p className="whitespace-pre-wrap break-words text-[13px]">{displayBody}</p>}
                                  {footerText && (
                                    <div className="text-[10.5px] text-slate-500 dark:text-slate-400">
                                      {footerText}
                                    </div>
                                  )}
                                  {replyTitle && !displayBody && (
                                    <div className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#008069]/10 dark:bg-emerald-500/15 text-[11px] font-semibold text-[#008069] dark:text-emerald-300">
                                      <span>{replyTitle}</span>
                                    </div>
                                  )}
                                  {Array.isArray(replyButtons) && replyButtons.length > 0 && (
                                    <div className="flex flex-wrap gap-1.5 pt-0.5">
                                      {replyButtons.map((btn, bIdx) => (
                                        <span
                                          key={bIdx}
                                          className="px-2.5 py-1 rounded-xl bg-[#008069]/10 dark:bg-emerald-500/15 border border-[#008069]/20 text-[11px] font-semibold text-[#008069] dark:text-emerald-300"
                                        >
                                          {btn.reply?.title || btn.title || `Option ${bIdx + 1}`}
                                        </span>
                                      ))}
                                    </div>
                                  )}
                                  {Array.isArray(listSections) && listSections.length > 0 && (
                                    <div className="rounded-xl p-2 bg-black/[0.04] dark:bg-white/[0.08] border border-black/10 dark:border-white/10 space-y-1">
                                      <div className="text-[10.5px] font-semibold text-[#008069] dark:text-emerald-300">
                                        {String(rawAction.button || 'Menu Options')}
                                      </div>
                                      {listSections.slice(0, 3).map((sec, sIdx) => (
                                        <div key={sIdx} className="space-y-0.5">
                                          {sec.title && (
                                            <div className="text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                                              {sec.title}
                                            </div>
                                          )}
                                          {(sec.rows || []).slice(0, 4).map((row, rIdx) => (
                                            <div key={rIdx} className="text-[11px] text-slate-800 dark:text-slate-100 truncate">
                                              • {row.title}
                                            </div>
                                          ))}
                                        </div>
                                      ))}
                                    </div>
                                  )}
                                  {safeCtaUrl && (
                                    <a
                                      href={safeCtaUrl}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      onClick={(e) => e.stopPropagation()}
                                      className="flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#008069]/12 dark:bg-emerald-500/20 border border-[#008069]/25 text-[#008069] dark:text-emerald-300 text-xs font-semibold hover:bg-[#008069]/20 transition"
                                    >
                                      <span>{ctaLabel}</span>
                                      <ExternalLink className="w-3 h-3 shrink-0" />
                                    </a>
                                  )}
                                  {interactiveType === 'carousel' && Array.isArray(carouselCards) && (
                                    <div className="flex gap-2 overflow-x-auto pb-1 scrollbar-none">
                                      {carouselCards.map((card, cIdx) => {
                                        const cardImgSrc = resolveSafeMediaUrl(card.imageUrl || card.headerMediaUrl, null);
                                        return (
                                          <div
                                            key={cIdx}
                                            className="w-40 shrink-0 rounded-xl overflow-hidden border border-black/10 dark:border-white/10 bg-white/80 dark:bg-white/10 flex flex-col"
                                          >
                                            {cardImgSrc && (
                                              // eslint-disable-next-line @next/next/no-img-element
                                              <img
                                                src={cardImgSrc}
                                                alt={card.bodyText || `Card ${cIdx + 1}`}
                                                className="w-full h-24 object-cover"
                                              />
                                            )}
                                            <div className="p-2 flex-1 flex flex-col justify-between gap-1.5">
                                              <p className="text-[11px] text-slate-800 dark:text-slate-100 whitespace-pre-wrap break-words">
                                                {card.bodyText}
                                              </p>
                                              {(card.buttonLabel || card.buttonText) && (
                                                <span className="text-[10.5px] font-semibold text-[#008069] dark:text-emerald-300">
                                                  {card.buttonLabel || card.buttonText}
                                                </span>
                                              )}
                                            </div>
                                          </div>
                                        );
                                      })}
                                    </div>
                                  )}
                                  {(interactiveType === 'catalog_message' ||
                                    interactiveType === 'product' ||
                                    interactiveType === 'product_list') && (
                                    <div className="flex items-center gap-2 px-2.5 py-2 rounded-xl bg-black/[0.04] dark:bg-white/[0.08] border border-black/10 dark:border-white/10">
                                      <ShoppingBag className="w-4 h-4 text-[#008069] dark:text-emerald-300 shrink-0" />
                                      <span className="text-[11.5px] font-semibold text-slate-800 dark:text-slate-100">
                                        Meta Catalog Showcase
                                      </span>
                                    </div>
                                  )}
                                  {(interactiveType === 'location_request_message' ||
                                    interactiveType === 'address_message') && (
                                    <div className="flex items-center gap-2 px-2.5 py-2 rounded-xl bg-black/[0.04] dark:bg-white/[0.08] border border-black/10 dark:border-white/10">
                                      <MapPin className="w-4 h-4 text-[#008069] dark:text-emerald-300 shrink-0" />
                                      <span className="text-[11.5px] font-semibold text-slate-800 dark:text-slate-100">
                                        Location Request Sent
                                      </span>
                                    </div>
                                  )}
                                  {inter.kind === 'whatsapp_order' && Array.isArray(inter.items) && (
                                    <div className="rounded-xl p-2 bg-black/[0.04] dark:bg-white/[0.08] border border-black/10 dark:border-white/10 space-y-1">
                                      <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#008069] dark:text-emerald-300">
                                        <ShoppingBag className="w-3.5 h-3.5 shrink-0" />
                                        <span>Cart Order ({inter.items.length} items)</span>
                                      </div>
                                      {(inter.items as Array<{ product_retailer_id?: string; quantity?: number; item_price?: number; currency?: string }>).map(
                                        (item, iIdx) => (
                                          <div key={iIdx} className="flex justify-between text-[11px] tabular-nums">
                                            <span>{item.product_retailer_id || 'Item'} × {item.quantity || 1}</span>
                                            <span>{item.currency || 'INR'} {item.item_price ?? ''}</span>
                                          </div>
                                        )
                                      )}
                                    </div>
                                  )}
                                </div>
                              );
                            })()
                          ) : (
                            (() => {
                              const revealed = unmaskedMessages[m._id];
                              const displayBody = revealed?.content ?? m.content;
                              const isMaskedBody =
                                !revealed &&
                                (hasMaskedPiiValue(m.content) || hasMaskedPiiValue(m.transcription));
                              return (
                                <div className="space-y-1.5 pr-4">
                                  <p className="whitespace-pre-wrap break-words">{displayBody}</p>
                                  {revealed?.transcription && (
                                    <p className="text-[11px] italic text-slate-600 dark:text-slate-300/90 whitespace-pre-wrap break-words">
                                      “{revealed.transcription}”
                                    </p>
                                  )}
                                  {isMaskedBody && (
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        setUnmaskError(null);
                                        setUnmaskTarget({
                                          customerId: activeCustomer._id,
                                          messageId: m._id,
                                          fieldType: 'message',
                                          anchorEl: e.currentTarget,
                                        });
                                      }}
                                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/30 text-[10.5px] font-semibold text-amber-900 dark:text-amber-200 cursor-pointer transition"
                                    >
                                      <Eye className="w-3 h-3 shrink-0" />
                                      <span>Reveal (Logged)</span>
                                    </button>
                                  )}
                                  {revealed && (
                                    <div className="text-[10px] font-medium text-amber-700 dark:text-amber-300">
                                      Revealed for this session (Audited)
                                    </div>
                                  )}
                                </div>
                              );
                            })()
                          )}

                          <div className="flex items-center justify-end gap-1 mt-1 text-[10px] text-[#54656f] dark:text-slate-300/75 tabular-nums select-none">
                            <span>
                              {new Date(m.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                            </span>
                            {isOutbound && (
                              <span className="inline-flex items-center gap-1">
                                {m.status === 'pending' ? (
                                  <Clock className="w-3 h-3 text-[#54656f] dark:text-slate-300/75" />
                                ) : m.status === 'failed' ? (
                                  <span className="inline-flex items-center gap-1.5 flex-wrap justify-end">
                                    {(m.errorCode === 131042 || String(m.errorDetails || '').includes('131042')) && (
                                      <a
                                        href="https://business.facebook.com/billing_hub/payment_settings"
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        onClick={(e) => e.stopPropagation()}
                                        className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-rose-500/15 hover:bg-rose-500/25 text-rose-800 dark:text-rose-200 text-[10px] font-semibold transition"
                                      >
                                        <span>Payment method needed in Meta Business Manager (Error 131042)</span>
                                        <ExternalLink className="w-2.5 h-2.5 shrink-0" />
                                      </a>
                                    )}
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        void handleRetryFailedMessage(m);
                                      }}
                                      className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-rose-500/15 hover:bg-rose-500/25 text-rose-700 dark:text-rose-300 text-[10px] font-semibold cursor-pointer transition"
                                      title={m.errorDetails || 'Delivery failed. Click to retry.'}
                                    >
                                      <RotateCcw className="w-2.5 h-2.5 shrink-0" />
                                      <span>Retry</span>
                                    </button>
                                  </span>
                                ) : m.status === 'read' ? (
                                  <CheckCheck className="w-3.5 h-3.5 text-[#53bdeb]" />
                                ) : m.status === 'delivered' ? (
                                  <CheckCheck className="w-3.5 h-3.5 text-[#54656f] dark:text-slate-300/75" />
                                ) : (
                                  <Check className="w-3.5 h-3.5 text-[#54656f] dark:text-slate-300/75" />
                                )}
                              </span>
                            )}
                          </div>

                          {/* Reaction Badge on Bottom Corner */}
                          {(m.agentReaction || m.customerReaction) && (
                            <div
                              onClick={(e) => {
                                e.stopPropagation();
                                if (m.agentReaction) handleSendReaction(m._id, m.agentReaction);
                              }}
                              className={`absolute -bottom-2.5 right-2 rounded-full px-1.5 py-0.5 flex items-center gap-1 cursor-pointer select-none ${
                                isDark ? styles.specularPillDark : styles.specularPillLight
                              }`}
                              title={m.agentReaction ? 'Click to remove reaction' : 'Reaction'}
                            >
                              {m.customerReaction && renderReactionIcon(m.customerReaction, 'w-3 h-3')}
                              {m.agentReaction && renderReactionIcon(m.agentReaction, 'w-3 h-3')}
                            </div>
                          )}
                        </div>
                        </div>
                        </div>
                      </div>
                    )}
                  </React.Fragment>
                );
              })
            )}
            {activeCustomer && inboundTypingCustomerId === activeCustomer._id && (
              <div className="flex justify-start">
                <div
                  className={`px-3.5 py-2 rounded-2xl text-xs text-slate-600 dark:text-slate-300 flex items-center gap-1.5 ${
                    isDark ? styles.bubbleInboundDark : styles.bubbleInboundLight
                  }`}
                >
                  <span className="w-1.5 h-1.5 rounded-full bg-slate-400 animate-bounce" />
                  <span className="w-1.5 h-1.5 rounded-full bg-slate-400 animate-bounce [animation-delay:120ms]" />
                  <span className="w-1.5 h-1.5 rounded-full bg-slate-400 animate-bounce [animation-delay:240ms]" />
                  <span className="ml-1 text-[11px] font-medium">Typing...</span>
                </div>
              </div>
            )}
            <div ref={messagesEndRef} className="h-4 shrink-0" />
          </div>

          {/* Floating Tahoe Liquid Glass Composer Area (Overlaying scroll viewport) */}
          <div className={isSalonInbox ? 'px-2.5 sm:px-4 pt-1 pb-[max(0.5rem,env(safe-area-inset-bottom))] sm:pb-3 absolute bottom-0 inset-x-0 z-20 pointer-events-none' : 'px-3 sm:px-4 pt-1 pb-3 absolute bottom-0 inset-x-0 z-20 pointer-events-none'}>
            <div className="pointer-events-auto">
            {sendError && (
              <div className="mb-2 px-3 py-1.5 bg-rose-50/95 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800/60 rounded-xl text-[11px] text-rose-700 dark:text-rose-200 flex items-center justify-between gap-2">
                <span>{sendError}</span>
                <button type="button" onClick={() => setSendError(null)} className="shrink-0 text-rose-500 hover:text-rose-700 transition cursor-pointer">
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {/* Expandable Quick Actions Tray (non-template actions disabled when 24h window is closed) */}
            <AnimatePresence>
              {showQuickActions && (windowStatus.isOpen || isInternalNote || activeCustomer.sourceChannel === 'instagram') && (
                <motion.div
                  initial={{ opacity: 0, height: 0, y: 6 }}
                  animate={{ opacity: 1, height: 'auto', y: 0 }}
                  exit={{ opacity: 0, height: 0, y: 6 }}
                  transition={{ duration: 0.16 }}
                  className="overflow-hidden pb-2"
                >
                  <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-none py-0.5">
                    <button
                      type="button"
                      disabled={isUploadingMedia}
                      onClick={() => {
                        mediaFileInputRef.current?.click();
                        setShowQuickActions(false);
                      }}
                      className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-800 dark:text-slate-100 rounded-xl shrink-0 cursor-pointer disabled:opacity-50 ${
                        isDark ? styles.specularPillDark : styles.specularPillLight
                      }`}
                      title="Upload Image, Video, or Document"
                    >
                      <Paperclip className="w-3.5 h-3.5 text-[#008069] dark:text-emerald-400" />
                      <span>{isUploadingMedia ? 'Uploading...' : 'Attach Media'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setIsInteractiveComposerOpen(true);
                        setShowQuickActions(false);
                      }}
                      className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-800 dark:text-slate-100 rounded-xl shrink-0 cursor-pointer ${
                        isDark ? styles.specularPillDark : styles.specularPillLight
                      }`}
                      title="Send Rich Interactive Card (CTA URL, List, Carousel, Catalog, Location, Contact)"
                    >
                      <Layers className="w-3.5 h-3.5 text-[#008069] dark:text-emerald-400" />
                      <span>Rich Card</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setIsSnippetsOpen(true);
                        setShowQuickActions(false);
                      }}
                      className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-800 dark:text-slate-100 rounded-xl shrink-0 cursor-pointer ${
                        isDark ? styles.specularPillDark : styles.specularPillLight
                      }`}
                      title="Canned Quick Responses"
                    >
                      <FileText className="w-3.5 h-3.5 text-[#008069] dark:text-emerald-400" />
                      <span>Snippets</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setIsButtonsOpen(true);
                        setShowQuickActions(false);
                      }}
                      className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-800 dark:text-slate-100 rounded-xl shrink-0 cursor-pointer ${
                        isDark ? styles.specularPillDark : styles.specularPillLight
                      }`}
                      title="Interactive Quick Reply CTA Buttons"
                    >
                      <MousePointerClick className="w-3.5 h-3.5 text-[#008069] dark:text-emerald-400" />
                      <span>Buttons</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setIsFlowsOpen(true);
                        setShowQuickActions(false);
                      }}
                      className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-800 dark:text-slate-100 rounded-xl shrink-0 cursor-pointer ${
                        isDark ? styles.specularPillDark : styles.specularPillLight
                      }`}
                      title="Send Native WhatsApp Flow Booking or Intake Form"
                    >
                      <ClipboardList className="w-3.5 h-3.5 text-[#008069] dark:text-emerald-400" />
                      <span>Flows</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setIsPdfOpen(true);
                        setShowQuickActions(false);
                      }}
                      className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-800 dark:text-slate-100 rounded-xl shrink-0 cursor-pointer ${
                        isDark ? styles.specularPillDark : styles.specularPillLight
                      }`}
                      title="Generate & Send PDF Receipt / Bill"
                    >
                      <FileSpreadsheet className="w-3.5 h-3.5 text-[#008069] dark:text-emerald-400" />
                      <span>PDF Receipt</span>
                    </button>

                    {onOpenCalendar && (
                      <button
                        type="button"
                        onClick={() => {
                          onOpenCalendar();
                          setShowQuickActions(false);
                        }}
                        className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-800 dark:text-slate-100 rounded-xl shrink-0 cursor-pointer ${
                          isDark ? styles.specularPillDark : styles.specularPillLight
                        }`}
                        title="Book Calendar Appointment Slot"
                      >
                        <Calendar className="w-3.5 h-3.5 text-[#008069] dark:text-emerald-400" />
                        <span>Book Slot</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => {
                        setIsTemplateModalOpen(true);
                        setShowQuickActions(false);
                      }}
                      className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#008069] hover:bg-[#00725c] rounded-xl shrink-0 shadow-xs transition cursor-pointer"
                      title="Dispatch Meta-Approved Template"
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>Template</span>
                    </button>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            {/* Message Selection Bar (Docked cleanly inside right chat pane) */}
            {isSelectionMode ? (
              <div
                className={`rounded-[22px] p-2.5 sm:px-3.5 sm:py-2.5 flex items-center justify-between gap-2 ${
                  isDark ? styles.floatingComposerDark : styles.floatingComposerLight
                }`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <button
                    type="button"
                    onClick={() => {
                      setIsSelectionMode(false);
                      setSelectedMessageIds([]);
                    }}
                    className={`w-7 h-7 rounded-full inline-flex items-center justify-center text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white cursor-pointer shrink-0 ${
                      isDark ? styles.specularPillDark : styles.specularPillLight
                    }`}
                    title="Deselect messages"
                    aria-label="Deselect messages"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                  <span className="text-xs font-semibold text-slate-900 dark:text-white tabular-nums truncate">
                    {selectedMessageIds.length} selected
                  </span>
                  {messages.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        if (selectedMessageIds.length === messages.length) {
                          setSelectedMessageIds([]);
                        } else {
                          setSelectedMessageIds(messages.map((item) => item._id));
                        }
                      }}
                      className="text-[11.5px] font-medium text-[#008069] dark:text-emerald-400 hover:underline cursor-pointer shrink-0"
                    >
                      {selectedMessageIds.length === messages.length ? 'Clear' : 'Select all'}
                    </button>
                  )}
                </div>

                <div className="flex items-center gap-1.5 flex-wrap shrink-0">
                  <button
                    type="button"
                    disabled={selectedMessageIds.length === 0}
                    onClick={handleCopySelectedMessages}
                    className={`px-2.5 py-1.5 rounded-xl text-slate-700 dark:text-slate-200 disabled:opacity-40 cursor-pointer inline-flex items-center gap-1.5 text-xs font-semibold ${
                      isDark ? styles.specularPillDark : styles.specularPillLight
                    }`}
                    title="Copy selected messages"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">Copy</span>
                  </button>

                  <button
                    type="button"
                    disabled={selectedMessageIds.length === 0}
                    onClick={handleExportSelectedMessages}
                    className={`px-2.5 py-1.5 rounded-xl text-slate-700 dark:text-slate-200 disabled:opacity-40 cursor-pointer inline-flex items-center gap-1.5 text-xs font-semibold ${
                      isDark ? styles.specularPillDark : styles.specularPillLight
                    }`}
                    title="Export selected messages"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Export</span>
                  </button>

                  <button
                    type="button"
                    disabled={selectedMessageIds.length === 0}
                    onClick={() => {
                      const selectedMsgs = messages.filter((item) =>
                        selectedMessageIds.includes(item._id)
                      );
                      setForwardingMessages(selectedMsgs);
                    }}
                    className={`px-2.5 py-1.5 rounded-xl text-slate-700 dark:text-slate-200 disabled:opacity-40 cursor-pointer inline-flex items-center gap-1.5 text-xs font-semibold ${
                      isDark ? styles.specularPillDark : styles.specularPillLight
                    }`}
                    title="Forward selected messages"
                  >
                    <Forward className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">Forward</span>
                  </button>

                  <button
                    ref={setBulkDeleteBtnEl}
                    type="button"
                    disabled={selectedMessageIds.length === 0}
                    onClick={() => setIsBulkDeleteMsgsOpen(true)}
                    className="px-2.5 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white disabled:opacity-40 transition cursor-pointer inline-flex items-center gap-1.5 text-xs font-semibold"
                    title="Delete selected messages"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Delete</span>
                  </button>
                </div>
              </div>
            ) : activeCustomer.optOut ? (
              <div
                className={`p-3.5 sm:p-4 rounded-[20px] text-center space-y-2 ${
                  isDark ? styles.floatingComposerDark : styles.floatingComposerLight
                }`}
              >
                <div className="flex items-center justify-center gap-1.5 text-xs font-semibold text-rose-600 dark:text-rose-400">
                  <Ban className="w-4 h-4 shrink-0" />
                  <span>Contact is Blocked / Opted Out</span>
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 max-w-sm mx-auto leading-relaxed">
                  WhatsApp messaging and notifications are suspended for this contact.
                </p>
                <div className="pt-0.5">
                  <button
                    type="button"
                    onClick={() => setIsBlockModalOpen(true)}
                    className={`px-3.5 py-1.5 rounded-xl text-rose-600 dark:text-rose-300 text-xs font-semibold cursor-pointer ${
                      isDark ? styles.specularPillDark : styles.specularPillLight
                    }`}
                  >
                    Unblock Contact
                  </button>
                </div>
              </div>
            ) : !windowStatus.isOpen && !isInternalNote && activeCustomer.sourceChannel !== 'instagram' ? (
              /* Case 1: 24h Customer Care Window Closed */
              <div
                className={`p-3.5 sm:p-4 rounded-[20px] text-center space-y-2.5 ${
                  isDark ? styles.floatingComposerDark : styles.floatingComposerLight
                }`}
              >
                <div className="flex items-center justify-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-white">
                  <Clock className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                  <span>24-Hour Customer Care Window is Closed</span>
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 max-w-sm mx-auto leading-relaxed">
                  Meta WhatsApp policy requires an approved template message to resume messaging this contact.
                </p>
                <div className="flex items-center justify-center gap-2 pt-0.5">
                  <button
                    type="button"
                    onClick={() => setIsTemplateModalOpen(true)}
                    className="px-4 py-2 rounded-xl bg-[#008069] hover:bg-[#00725c] text-white text-xs font-semibold transition shadow-xs flex items-center gap-1.5 cursor-pointer"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Dispatch Template</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsInternalNote(true)}
                    className={`px-3.5 py-2 rounded-xl text-slate-700 dark:text-slate-200 text-xs font-semibold transition cursor-pointer flex items-center gap-1.5 ${
                      isDark ? styles.specularPillDark : styles.specularPillLight
                    }`}
                  >
                    <Lock className="w-3 h-3 text-amber-600 dark:text-amber-400" />
                    <span>Private Note</span>
                  </button>
                </div>
              </div>
            ) : (
              <>
                {/* Docked WhatsApp Reply Preview Banner */}
                {replyingToMessage && (
                  <div
                    className={`flex items-center justify-between p-2.5 border-l-4 border-[#008069] rounded-2xl mb-1.5 ${
                      isDark ? styles.floatingComposerDark : styles.floatingComposerLight
                    }`}
                  >
                    <div className="min-w-0 flex-1 pr-2">
                      <div className="flex items-center gap-1.5 text-xs font-semibold text-[#008069] dark:text-emerald-400">
                        <CornerUpLeft className="w-3.5 h-3.5" />
                        <span>{replyingToMessage.direction === 'outbound' ? 'You' : (activeCustomer.name || activeCustomer.phone)}</span>
                      </div>
                      <p className="text-xs text-slate-500 dark:text-slate-300 truncate mt-0.5">
                        {replyingToMessage.content}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setReplyingToMessage(null)}
                      className="p-1 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-black/5 dark:hover:bg-white/10 transition cursor-pointer"
                      title="Cancel reply"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                )}

                {isInternalNote ? (
                  /* Case 2: Private Internal Team Note Composer */
                  <div
                    className={`p-3 rounded-[22px] space-y-2 ${
                      isDark ? styles.floatingComposerDark : styles.floatingComposerLight
                    }`}
                  >
                    <div className="flex items-center justify-between px-1 text-xs">
                      <div className="flex items-center gap-1.5 text-amber-700 dark:text-amber-300 font-semibold">
                        <Lock className="w-3.5 h-3.5" />
                        <span>{verticalProfile.noteVisibilityHint}</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setIsInternalNote(false)}
                        className="text-[11px] font-medium text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-white cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                    <form onSubmit={handleSendMessage} className="flex items-end gap-2">
                      <div className="relative flex-1">
                        {mentionTriggerState && (
                          <div
                            role="listbox"
                            aria-label="Mention teammate or add reminder"
                            className="absolute bottom-full left-0 mb-2 w-72 max-w-full rounded-2xl salon-liquid-glass p-1.5 z-40 space-y-0.5 max-h-56 overflow-y-auto"
                          >
                            <div className="px-2.5 py-1 text-[10.5px] font-semibold text-slate-500 dark:text-zinc-400">
                              Tag teammate or add @remind
                            </div>
                            {noteSuggestions.length === 0 ? (
                              <div className="px-2.5 py-2 text-xs text-slate-500 dark:text-zinc-400">
                                No teammate matching @{mentionTriggerState.query}
                              </div>
                            ) : (
                              noteSuggestions.map((item, idx) => {
                                const isActive = idx === mentionActiveIdx;
                                return (
                                  <button
                                    key={item.id}
                                    type="button"
                                    role="option"
                                    aria-selected={isActive}
                                    onMouseDown={(e) => {
                                      e.preventDefault();
                                      applyNoteSuggestion(item.insertText);
                                    }}
                                    className={`w-full min-h-[34px] px-2.5 py-1.5 rounded-xl flex items-center gap-2.5 text-left transition cursor-pointer ${
                                      isActive
                                        ? 'bg-[#008069]/12 text-[#0f766e] dark:bg-emerald-500/20 dark:text-emerald-300'
                                        : 'text-slate-800 dark:text-zinc-100 hover:bg-slate-900/5 dark:hover:bg-white/10'
                                    }`}
                                  >
                                    {item.kind === 'member' ? (
                                      <span className="w-6 h-6 rounded-full bg-[#008069] text-white text-[10px] font-bold flex items-center justify-center shrink-0">
                                        {item.initials}
                                      </span>
                                    ) : (
                                      <span className="w-6 h-6 rounded-full bg-amber-500/15 text-amber-700 dark:text-amber-300 flex items-center justify-center shrink-0">
                                        <Clock className="w-3.5 h-3.5" />
                                      </span>
                                    )}
                                    <div className="min-w-0 flex-1">
                                      <div className="text-xs font-semibold leading-tight whitespace-normal break-words">
                                        {item.label}
                                      </div>
                                      <div className="text-[10.5px] text-slate-500 dark:text-zinc-400 leading-tight whitespace-normal break-words">
                                        {item.sublabel}
                                      </div>
                                    </div>
                                  </button>
                                );
                              })
                            )}
                          </div>
                        )}
                        <textarea
                          ref={noteTextareaRef}
                          rows={2}
                          value={inputText}
                          onChange={(e) => handleInputChange(e.target.value, e.target.selectionStart ?? undefined)}
                          onKeyDown={handleKeyDown}
                          onFocus={scheduleKeyboardPinScroll}
                          onBlur={clearFocusScrollTimers}
                          placeholder="Write a private note (@name to mention team, @remind in 30m or tomorrow 10am)"
                          maxLength={1024}
                          className="w-full px-3.5 py-2 text-base md:text-sm rounded-2xl bg-amber-50/80 dark:bg-amber-950/40 border border-amber-300/80 dark:border-amber-700/60 focus:border-amber-500 text-amber-950 dark:text-amber-100 placeholder-amber-700/60 focus:outline-none resize-none leading-snug transition"
                        />
                      </div>
                      <button
                        type="submit"
                        disabled={!inputText.trim() || isSending}
                        className="w-9 h-9 rounded-full flex items-center justify-center text-white shrink-0 shadow-xs transition bg-amber-600 hover:bg-amber-700 disabled:opacity-50 cursor-pointer"
                        title="Save internal note"
                        aria-label="Save internal note"
                      >
                        <Lock className="w-4 h-4" />
                      </button>
                    </form>
                  </div>
                ) : isRecordingVoice || isSendingVoice ? (
                  /* Case 3B: Active Voice Message Recording Pill (24h Window Open) */
                  <div
                    className={`px-2.5 py-2 rounded-[22px] flex items-center gap-2.5 ${
                      isDark ? styles.floatingComposerDark : styles.floatingComposerLight
                    }`}
                  >
                    <button
                      type="button"
                      onClick={cancelVoiceRecording}
                      disabled={isSendingVoice}
                      className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 disabled:opacity-40 transition cursor-pointer ${
                        isDark ? styles.specularPillDark : styles.specularPillLight
                      }`}
                      title="Discard voice message"
                      aria-label="Discard voice message"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>

                    <div className="flex-1 min-w-0 flex items-center justify-between gap-3 px-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="w-2.5 h-2.5 rounded-full bg-rose-500 animate-pulse shrink-0" />
                        <span className="text-xs font-medium text-slate-800 dark:text-slate-100 truncate">
                          {isSendingVoice ? 'Sending voice note...' : 'Recording voice note'}
                        </span>
                      </div>
                      <span className="text-xs font-semibold tabular-nums text-slate-700 dark:text-slate-200 shrink-0">
                        {formatRecordingTimer(recordingSeconds)}
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={sendVoiceRecording}
                      disabled={isSendingVoice}
                      className="w-9 h-9 rounded-full flex items-center justify-center text-white shrink-0 shadow-xs transition bg-[#008069] hover:bg-[#00725c] disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                      title="Send voice message"
                      aria-label="Send voice message"
                    >
                      <Send className="w-4 h-4" />
                    </button>
                  </div>
                ) : (
                  /* Case 3: Active WhatsApp Floating Specular Glass Composer Pill */
                  <>
                    {pendingMediaAttachment && (
                      <div
                        className={`flex items-center justify-between gap-2 px-3 py-1.5 rounded-xl mb-1.5 text-xs ${
                          isDark ? styles.floatingComposerDark : styles.floatingComposerLight
                        }`}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <Paperclip className="w-3.5 h-3.5 text-[#008069] dark:text-emerald-400 shrink-0" />
                          <span className="font-semibold text-slate-800 dark:text-zinc-100 capitalize shrink-0">
                            {pendingMediaAttachment.type}
                          </span>
                          <span className="text-slate-500 dark:text-zinc-400 truncate">
                            {pendingMediaAttachment.title
                              ? `${pendingMediaAttachment.title} · ${pendingMediaAttachment.url}`
                              : pendingMediaAttachment.url}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => setPendingMediaAttachment(null)}
                          aria-label="Remove attachment"
                          className="p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer shrink-0"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                    <form
                      onSubmit={handleSendMessage}
                      className={`${
                        compactDrawerMode
                          ? 'px-2 py-1.5 rounded-[20px] space-y-1'
                          : isSalonInbox
                          ? 'px-2 py-1.5 sm:px-2.5 sm:py-2 rounded-[20px] sm:rounded-[22px] space-y-1 sm:space-y-1.5'
                          : 'px-2.5 py-2 rounded-[22px] space-y-1.5'
                      } ${
                        isDark ? styles.floatingComposerDark : styles.floatingComposerLight
                      }`}
                    >
                      <input
                        ref={mediaFileInputRef}
                        type="file"
                        accept="image/*,video/*,audio/*,.pdf,.doc,.docx,.xls,.xlsx,.csv"
                        className="hidden"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (file) void handleUploadMediaFile(file);
                          e.target.value = '';
                        }}
                      />
                      <div className={`flex items-end ${compactDrawerMode ? 'gap-1.5' : 'gap-1.5 sm:gap-2'}`}>
                        <button
                          type="button"
                          onClick={() => setShowQuickActions(!showQuickActions)}
                          className={`${compactDrawerMode ? 'w-8 h-8' : 'w-8 h-8 sm:w-9 sm:h-9'} rounded-full flex items-center justify-center shrink-0 transition cursor-pointer ${
                            showQuickActions
                              ? 'bg-[#008069]/15 text-[#008069] dark:text-emerald-400 rotate-45'
                              : `${isDark ? styles.specularPillDark : styles.specularPillLight} text-slate-600 dark:text-slate-300 hover:text-[#008069] dark:hover:text-emerald-400`
                          }`}
                          aria-label="Toggle Quick Actions"
                          title={showQuickActions ? 'Close Quick Actions' : 'Expand Quick Actions'}
                        >
                          <Plus className="w-4 h-4 transition-transform duration-200" />
                        </button>

                        <button
                          type="button"
                          onClick={() => setIsInternalNote(true)}
                          className={`hidden @[540px]:flex w-8 h-8 sm:w-9 sm:h-9 rounded-full items-center justify-center shrink-0 text-slate-600 dark:text-slate-300 hover:text-amber-600 dark:hover:text-amber-400 transition cursor-pointer ${
                            isDark ? styles.specularPillDark : styles.specularPillLight
                          }`}
                          title="Add private internal team note"
                          aria-label="Add private internal team note"
                        >
                          <Lock className="w-4 h-4" />
                        </button>

                        <button
                          ref={setMagicReplyBtnEl}
                          type="button"
                          onClick={handleOpenMagicReplies}
                          data-tahoe-tooltip="Quick Reply Drafts"
                          className={`hidden @[540px]:flex w-8 h-8 sm:w-9 sm:h-9 rounded-full items-center justify-center shrink-0 transition cursor-pointer ${
                            isMagicReplyOpen
                              ? 'bg-[#008069]/15 text-[#008069] dark:text-emerald-400'
                              : `${isDark ? styles.specularPillDark : styles.specularPillLight} text-slate-600 dark:text-slate-300 hover:text-[#008069] dark:hover:text-emerald-400`
                          }`}
                          aria-label="Quick Reply Drafts"
                        >
                          <Sparkles className="w-4 h-4" />
                        </button>

                        <button
                          ref={setLocationBtnEl}
                          type="button"
                          onClick={() => {
                            setShowQuickActions(false);
                            setIsMagicReplyOpen(false);
                            setIsScheduleSendOpen(false);
                            setIsEmojiPickerOpen(false);
                            setLocationError(null);
                            setIsLocationPopoverOpen((prev) => !prev);
                          }}
                          data-tahoe-tooltip="Send Location Pin"
                          aria-label="Send Location Pin"
                          className={`hidden @[540px]:flex w-8 h-8 sm:w-9 sm:h-9 rounded-full items-center justify-center shrink-0 transition cursor-pointer ${
                            isLocationPopoverOpen
                              ? 'bg-[#008069]/15 text-[#008069] dark:text-emerald-400'
                              : `${isDark ? styles.specularPillDark : styles.specularPillLight} text-slate-600 dark:text-slate-300 hover:text-[#008069] dark:hover:text-emerald-400`
                          }`}
                        >
                          <MapPin className="w-4 h-4" />
                        </button>

                        <button
                          ref={setScheduleSendBtnEl}
                          type="button"
                          onClick={handleOpenSchedulePopover}
                          data-tahoe-tooltip="Schedule 1:1 send"
                          className={`hidden @[540px]:flex w-8 h-8 sm:w-9 sm:h-9 rounded-full items-center justify-center shrink-0 transition cursor-pointer ${
                            isScheduleSendOpen
                              ? 'bg-[#008069]/15 text-[#008069] dark:text-emerald-400'
                              : `${isDark ? styles.specularPillDark : styles.specularPillLight} text-slate-600 dark:text-slate-300 hover:text-[#008069] dark:hover:text-emerald-400`
                          }`}
                          aria-label="Schedule 1:1 message"
                        >
                          <Clock className="w-4 h-4" />
                        </button>

                        <div className="relative flex-1 min-w-0">
                          {slashTriggerState && (
                            <div
                              role="listbox"
                              aria-label="Insert canned snippet"
                              className={`absolute bottom-full left-0 mb-2 ${
                                compactDrawerMode ? 'w-full max-w-[320px]' : 'w-80 sm:w-96 max-w-[calc(100vw-2rem)]'
                              } rounded-2xl salon-liquid-glass p-1.5 z-40 space-y-0.5 max-h-64 overflow-y-auto shadow-xl`}
                            >
                              <div className="px-2.5 py-1 flex items-center justify-between gap-2 text-[10.5px] font-semibold text-slate-500 dark:text-zinc-400">
                                <span>Snippets & Quick Replies</span>
                                <button
                                  type="button"
                                  onMouseDown={(e) => {
                                    e.preventDefault();
                                    setSlashTriggerState(null);
                                    setIsSnippetsOpen(true);
                                  }}
                                  className="text-[#008069] dark:text-emerald-400 hover:underline cursor-pointer"
                                >
                                  Manage
                                </button>
                              </div>
                              {slashSuggestions.length === 0 ? (
                                <div className="px-2.5 py-2 text-xs text-slate-500 dark:text-zinc-400">
                                  No snippet matching /{slashTriggerState.query}
                                </div>
                              ) : (
                                slashSuggestions.map((snip, idx) => {
                                  const isActive = idx === slashActiveIdx;
                                  const displayCode = snip.code.startsWith('/') ? snip.code : `/${snip.code}`;
                                  return (
                                    <button
                                      key={snip._id}
                                      type="button"
                                      role="option"
                                      aria-selected={isActive}
                                      onMouseDown={(e) => {
                                        e.preventDefault();
                                        applySlashSnippet(snip);
                                      }}
                                      className={`w-full px-2.5 py-1.5 rounded-xl flex flex-col gap-0.5 text-left transition cursor-pointer ${
                                        isActive
                                          ? 'bg-[#008069]/12 text-[#0f766e] dark:bg-emerald-500/20 dark:text-emerald-300'
                                          : 'text-slate-800 dark:text-zinc-100 hover:bg-slate-900/5 dark:hover:bg-white/10'
                                      }`}
                                    >
                                      <div className="flex items-center justify-between gap-2 w-full">
                                        <div className="flex items-center gap-1.5 min-w-0">
                                          <span className="px-1.5 py-0.5 rounded-md text-[10.5px] font-semibold bg-[#008069]/12 text-[#008069] dark:text-emerald-300 shrink-0">
                                            {displayCode}
                                          </span>
                                          <span className="text-xs font-semibold truncate">
                                            {snip.title}
                                          </span>
                                        </div>
                                        <div className="flex items-center gap-1 shrink-0">
                                          {snip.scope && snip.scope !== 'everyone' && (
                                            <span className="px-1.5 py-0.5 rounded-md bg-slate-200/70 dark:bg-white/10 text-[10px] font-medium text-slate-600 dark:text-zinc-300">
                                              {snip.scope === 'me' ? 'Me' : 'Agent'}
                                            </span>
                                          )}
                                          {snip.mediaUrl && (
                                            <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md bg-[#008069]/10 text-[#008069] dark:text-emerald-300 text-[10px] font-medium">
                                              <Paperclip className="w-2.5 h-2.5" />
                                              <span>{snip.mediaType || 'media'}</span>
                                            </span>
                                          )}
                                        </div>
                                      </div>
                                      <div className="text-[11px] text-slate-500 dark:text-zinc-400 line-clamp-2 whitespace-normal break-words">
                                        {snip.content}
                                      </div>
                                    </button>
                                  );
                                })
                              )}
                            </div>
                          )}
                          <textarea
                            ref={composerTextareaRef}
                            rows={1}
                            value={inputText}
                            onChange={(e) => handleInputChange(e.target.value, e.target.selectionStart ?? undefined)}
                            onKeyDown={handleKeyDown}
                            onPaste={(e) => {
                              const items = e.clipboardData?.items;
                              if (!items) return;
                              for (let i = 0; i < items.length; i += 1) {
                                const item = items[i];
                                if (item.kind === 'file' && item.type.startsWith('image/')) {
                                  const pastedFile = item.getAsFile();
                                  if (pastedFile) {
                                    e.preventDefault();
                                    void handleUploadMediaFile(pastedFile);
                                    break;
                                  }
                                }
                              }
                            }}
                            onFocus={scheduleKeyboardPinScroll}
                            onBlur={clearFocusScrollTimers}
                            placeholder={compactDrawerMode ? 'Message or /snippet' : 'Type a message or / for snippets'}
                            maxLength={1024}
                            className={`w-full ${
                              compactDrawerMode
                                ? 'min-h-[32px] text-[13px] px-1.5 py-1.5'
                                : isSalonInbox
                                ? 'min-h-[34px] sm:min-h-[36px] text-base md:text-sm px-2.5 py-1.5'
                                : 'min-h-[36px] text-sm px-2.5 py-1.5'
                            } max-h-[124px] bg-transparent text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none resize-none leading-snug overflow-y-auto`}
                          />
                          {inputText.length > 800 && (
                            <span
                              className={`absolute bottom-1 right-2 text-[10px] tabular-nums select-none pointer-events-none ${
                                inputText.length > 950 ? 'text-rose-500' : 'text-amber-600'
                              }`}
                            >
                              {inputText.length}/1024
                            </span>
                          )}
                        </div>

                        <button
                          ref={setEmojiTriggerEl}
                          type="button"
                          onClick={() => {
                            setShowQuickActions(false);
                            setIsMagicReplyOpen(false);
                            setIsScheduleSendOpen(false);
                            setIsLocationPopoverOpen(false);
                            setIsEmojiPickerOpen((prev) => !prev);
                          }}
                          className={`${compactDrawerMode ? 'w-8 h-8' : 'w-8 h-8 sm:w-9 sm:h-9'} rounded-full flex items-center justify-center shrink-0 transition cursor-pointer ${
                            isEmojiPickerOpen
                              ? 'bg-[#008069]/15 text-[#008069] dark:text-emerald-400'
                              : `${isDark ? styles.specularPillDark : styles.specularPillLight} text-slate-600 dark:text-slate-300 hover:text-[#008069] dark:hover:text-emerald-400`
                          }`}
                          title="Open emoji keyboard"
                          aria-label="Open emoji keyboard"
                        >
                          <Smile className="w-4 h-4" />
                        </button>

                        {inputText.trim() || pendingMediaAttachment ? (
                          <button
                            type="submit"
                            disabled={isSending}
                            className={`${compactDrawerMode ? 'w-8 h-8' : 'w-9 h-9'} rounded-full flex items-center justify-center text-white shrink-0 shadow-xs transition bg-[#008069] hover:bg-[#00725c] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer`}
                            title="Send WhatsApp message"
                            aria-label="Send WhatsApp message"
                          >
                            <Send className="w-4 h-4" />
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={startVoiceRecording}
                            disabled={isSending}
                            className={`${compactDrawerMode ? 'w-8 h-8' : 'w-9 h-9'} rounded-full flex items-center justify-center text-white shrink-0 shadow-xs transition bg-[#008069] hover:bg-[#00725c] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer`}
                            title="Record voice message"
                            aria-label="Record voice message"
                          >
                            <Mic className="w-4 h-4" />
                          </button>
                        )}
                      </div>

                      {/* Compact Single-Strip Mobile / Compact Drawer Composer Tools */}
                      {(isSalonInbox || compactDrawerMode) && (
                        <div
                          data-no-ptr="true"
                          className={`${
                            compactDrawerMode ? 'flex' : 'flex md:hidden'
                          } flex-nowrap items-center justify-between gap-1.5 h-8 pt-1 border-t border-slate-200/60 dark:border-white/[0.08] px-0.5 overflow-x-auto scrollbar-none`}
                        >
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={handlePolishDraft}
                              disabled={!inputText.trim() || isPolishingDraft || isSending}
                              className="h-7 px-2.5 rounded-xl bg-[#008069]/12 hover:bg-[#008069]/20 dark:bg-emerald-500/18 text-[#008069] dark:text-emerald-300 text-[11px] font-semibold inline-flex items-center gap-1 disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer whitespace-nowrap shrink-0"
                            >
                              {isPolishingDraft ? (
                                <Loader2 className="w-3 h-3 animate-spin" />
                              ) : (
                                <Wand2 className="w-3 h-3" />
                              )}
                              <span>{isPolishingDraft ? 'Polishing' : 'Polish'}</span>
                            </button>

                            <button
                              ref={setMobileToolsBtnEl}
                              type="button"
                              onClick={() => setIsMobileToolsOpen((prev) => !prev)}
                              aria-expanded={isMobileToolsOpen}
                              className="h-7 px-2 rounded-xl bg-white/85 dark:bg-white/[0.07] border border-slate-200/80 dark:border-white/10 text-slate-700 dark:text-zinc-200 text-[11px] font-semibold inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
                            >
                              <Sparkles className="w-3 h-3 text-[#008069] dark:text-emerald-400" />
                              <span>Tools</span>
                              <ChevronDown className="w-3 h-3 opacity-70" />
                            </button>
                          </div>

                          {multiNumberEnabled && visibleTenantChannels.length > 1 && (
                            <div className="flex items-center gap-1 shrink-0 min-w-0">
                              <div className="w-[126px] max-w-[40vw] shrink-0">
                                <SalonSelect
                                  aria-label="Reply from WhatsApp line"
                                  value={replyChannelId}
                                  onValueChange={(val) => setReplyChannelId(val)}
                                  className="w-full [@media(pointer:coarse)]:!min-h-[28px] !min-h-[28px] !h-7 !py-0 px-2 rounded-xl text-[11px] font-semibold bg-white/88 dark:bg-[#14151a]/88 border border-slate-200/80 dark:border-white/10 text-slate-700 dark:text-zinc-200 [&>span:first-child]:!truncate [&>span:first-child]:!whitespace-nowrap"
                                >
                                  <option value="auto">
                                    Auto ({activeCustomer.channelLabel || activeBranchChannel?.label || 'Line'})
                                  </option>
                                  {visibleTenantChannels.map((ch) => (
                                    <option key={ch.channelId} value={ch.channelId}>
                                      {ch.label} ({ch.displayPhoneNumber})
                                    </option>
                                  ))}
                                </SalonSelect>
                              </div>
                            </div>
                          )}
                        </div>
                      )}

                      {/* Secondary Composer Tool Row (Desktop/Tablet or non-Salon untouched) */}
                      <div className={`${
                        compactDrawerMode
                          ? 'hidden'
                          : isSalonInbox
                          ? 'hidden md:flex'
                          : 'flex'
                      } flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-slate-200/60 dark:border-white/[0.08] px-0.5`}>
                        <div className="flex items-center gap-1.5 flex-wrap min-w-0">
                          <div className="flex @[540px]:hidden items-center gap-1 shrink-0 mr-0.5">
                            <button
                              type="button"
                              onClick={() => setIsInternalNote(true)}
                              className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 text-slate-600 dark:text-slate-300 hover:text-amber-600 dark:hover:text-amber-400 transition cursor-pointer ${
                                isDark ? styles.specularPillDark : styles.specularPillLight
                              }`}
                              title="Add private internal team note"
                              aria-label="Add private internal team note"
                            >
                              <Lock className="w-3.5 h-3.5" />
                            </button>
                            <button
                              ref={setMagicReplyBtnEl}
                              type="button"
                              onClick={handleOpenMagicReplies}
                              data-tahoe-tooltip="Quick Reply Drafts"
                              aria-label="Quick Reply Drafts"
                              className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 transition cursor-pointer ${
                                isMagicReplyOpen
                                  ? 'bg-[#008069]/15 text-[#008069] dark:text-emerald-400'
                                  : `${isDark ? styles.specularPillDark : styles.specularPillLight} text-slate-600 dark:text-slate-300 hover:text-[#008069] dark:hover:text-emerald-400`
                              }`}
                            >
                              <Sparkles className="w-3.5 h-3.5" />
                            </button>
                            <button
                              ref={setLocationBtnEl}
                              type="button"
                              onClick={() => {
                                setShowQuickActions(false);
                                setIsMagicReplyOpen(false);
                                setIsScheduleSendOpen(false);
                                setIsEmojiPickerOpen(false);
                                setLocationError(null);
                                setIsLocationPopoverOpen((prev) => !prev);
                              }}
                              data-tahoe-tooltip="Send Location Pin"
                              aria-label="Send Location Pin"
                              className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 transition cursor-pointer ${
                                isLocationPopoverOpen
                                  ? 'bg-[#008069]/15 text-[#008069] dark:text-emerald-400'
                                  : `${isDark ? styles.specularPillDark : styles.specularPillLight} text-slate-600 dark:text-slate-300 hover:text-[#008069] dark:hover:text-emerald-400`
                              }`}
                            >
                              <MapPin className="w-3.5 h-3.5" />
                            </button>
                            <button
                              ref={setScheduleSendBtnEl}
                              type="button"
                              onClick={handleOpenSchedulePopover}
                              data-tahoe-tooltip="Schedule 1:1 send"
                              aria-label="Schedule 1:1 message"
                              className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 transition cursor-pointer ${
                                isScheduleSendOpen
                                  ? 'bg-[#008069]/15 text-[#008069] dark:text-emerald-400'
                                  : `${isDark ? styles.specularPillDark : styles.specularPillLight} text-slate-600 dark:text-slate-300 hover:text-[#008069] dark:hover:text-emerald-400`
                              }`}
                            >
                              <Clock className="w-3.5 h-3.5" />
                            </button>
                          </div>
                          <div className="w-[116px] shrink-0">
                            <SalonSelect
                              aria-label="Draft polish tone"
                              value={polishTone}
                              onValueChange={(val) => setPolishTone(val as PolishTone)}
                              className="w-full min-h-[28px] h-7 px-2 rounded-xl text-[11px] font-semibold bg-white/80 dark:bg-white/[0.06] border border-slate-200/80 dark:border-white/10 text-slate-700 dark:text-zinc-200"
                            >
                              <option value="professional">Professional</option>
                              <option value="friendly">Friendly</option>
                              <option value="concise">Concise</option>
                              <option value="fix_grammar">Fix Grammar</option>
                            </SalonSelect>
                          </div>
                          <button
                            type="button"
                            onClick={handlePolishDraft}
                            disabled={!inputText.trim() || isPolishingDraft || isSending}
                            data-tahoe-tooltip="Polish typed draft with Pipo AI (1 credit)"
                            className="h-7 px-2.5 rounded-xl bg-[#008069]/12 hover:bg-[#008069]/20 dark:bg-emerald-500/18 dark:hover:bg-emerald-500/28 text-[#008069] dark:text-emerald-300 text-[11px] font-semibold inline-flex items-center gap-1.5 disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer transition shrink-0"
                          >
                            {isPolishingDraft ? (
                              <Loader2 className="w-3 h-3 animate-spin" />
                            ) : (
                              <Wand2 className="w-3 h-3" />
                            )}
                            <span>{isPolishingDraft ? 'Polishing' : 'Polish Draft'}</span>
                          </button>
                          {polishError && (
                            <span className="text-[11px] font-medium text-amber-700 dark:text-amber-300 whitespace-normal break-words">
                              {polishError}
                            </span>
                          )}
                        </div>

                        {multiNumberEnabled && visibleTenantChannels.length > 1 && (
                          <div className="flex items-center gap-1.5 shrink-0">
                            <span className="text-[10.5px] font-semibold text-slate-500 dark:text-zinc-400">
                              Send via
                            </span>
                            <div className="w-44 sm:w-52">
                              <SalonSelect
                                aria-label="Reply from WhatsApp line"
                                value={replyChannelId}
                                onValueChange={(val) => setReplyChannelId(val)}
                                className="w-full min-h-[28px] h-7 px-2.5 rounded-xl text-[11px] font-semibold bg-white/88 dark:bg-[#14151a]/88 border border-slate-200/80 dark:border-white/10 text-slate-700 dark:text-zinc-200"
                              >
                                <option value="auto">
                                  Auto ({activeCustomer.channelLabel || activeBranchChannel?.label || 'Default Line'})
                                </option>
                                {visibleTenantChannels.map((ch) => (
                                  <option key={ch.channelId} value={ch.channelId}>
                                    {ch.label} ({ch.displayPhoneNumber})
                                  </option>
                                ))}
                              </SalonSelect>
                            </div>
                          </div>
                        )}
                      </div>
                    </form>

                    <WhatsAppEmojiPicker
                      open={isEmojiPickerOpen}
                      anchorEl={emojiTriggerEl}
                      onClose={() => setIsEmojiPickerOpen(false)}
                      onSelectEmoji={handleInsertEmoji}
                    />

                    {(isSalonInbox || compactDrawerMode) && (
                      <TahoeAnchoredPopover
                        open={isMobileToolsOpen}
                        anchorEl={mobileToolsBtnEl}
                        onClose={() => setIsMobileToolsOpen(false)}
                        preferredPlacement="top-start"
                        width={272}
                        showArrow={false}
                        role="dialog"
                        ariaLabel="Composer tools"
                      >
                        <div className="p-2.5 space-y-2 text-xs">
                          <div className="grid grid-cols-2 gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                setIsMobileToolsOpen(false);
                                setIsInternalNote(true);
                              }}
                              className="h-9 px-2.5 rounded-xl bg-amber-500/10 text-amber-800 dark:text-amber-300 font-semibold flex items-center gap-1.5 cursor-pointer"
                            >
                              <Lock className="w-3.5 h-3.5 shrink-0" />
                              <span>Private Note</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setIsMobileToolsOpen(false);
                                setMobileToolsBtnEl((prev) => prev);
                                handleOpenMagicReplies();
                              }}
                              className="h-9 px-2.5 rounded-xl bg-slate-100 dark:bg-white/[0.08] text-slate-800 dark:text-zinc-100 font-semibold flex items-center gap-1.5 cursor-pointer"
                            >
                              <Sparkles className="w-3.5 h-3.5 text-[#008069] dark:text-emerald-400 shrink-0" />
                              <span>Quick Replies</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setIsMobileToolsOpen(false);
                                setShowQuickActions(false);
                                setIsMagicReplyOpen(false);
                                setIsScheduleSendOpen(false);
                                setIsEmojiPickerOpen(false);
                                setLocationError(null);
                                setIsLocationPopoverOpen(true);
                              }}
                              className="h-9 px-2.5 rounded-xl bg-slate-100 dark:bg-white/[0.08] text-slate-800 dark:text-zinc-100 font-semibold flex items-center gap-1.5 cursor-pointer"
                            >
                              <MapPin className="w-3.5 h-3.5 text-[#008069] dark:text-emerald-400 shrink-0" />
                              <span>Location Pin</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setIsMobileToolsOpen(false);
                                handleOpenSchedulePopover();
                              }}
                              className="h-9 px-2.5 rounded-xl bg-slate-100 dark:bg-white/[0.08] text-slate-800 dark:text-zinc-100 font-semibold flex items-center gap-1.5 cursor-pointer"
                            >
                              <Clock className="w-3.5 h-3.5 text-[#008069] dark:text-emerald-400 shrink-0" />
                              <span>Schedule</span>
                            </button>
                          </div>
                          <div className="pt-1.5 border-t border-slate-200/70 dark:border-white/10 space-y-1">
                            <span className="text-[11px] font-medium text-slate-500 dark:text-zinc-400">
                              Polish Tone
                            </span>
                            <div className="grid grid-cols-2 gap-1">
                              {(
                                [
                                  { id: 'professional', label: 'Professional' },
                                  { id: 'friendly', label: 'Friendly' },
                                  { id: 'concise', label: 'Concise' },
                                  { id: 'fix_grammar', label: 'Fix Grammar' },
                                ] as const
                              ).map((t) => (
                                <button
                                  key={t.id}
                                  type="button"
                                  onClick={() => setPolishTone(t.id)}
                                  className={`h-8 px-2 rounded-lg text-[11px] font-semibold cursor-pointer ${
                                    polishTone === t.id
                                      ? 'bg-[#008069] text-white dark:bg-emerald-500 dark:text-slate-950'
                                      : 'bg-slate-100 dark:bg-white/[0.06] text-slate-700 dark:text-zinc-300'
                                  }`}
                                >
                                  {t.label}
                                </button>
                              ))}
                            </div>
                          </div>
                        </div>
                      </TahoeAnchoredPopover>
                    )}

                    <TahoeAnchoredPopover
                      open={isLocationPopoverOpen}
                      anchorEl={locationBtnEl}
                      onClose={() => setIsLocationPopoverOpen(false)}
                      preferredPlacement="top-start"
                      width={312}
                      mobileMode="sheet"
                      showArrow={false}
                      role="dialog"
                      ariaLabel="Send location pin"
                    >
                      <form onSubmit={handleSendLocationPin} className="p-3 space-y-2.5 text-xs">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5 font-bold text-slate-900 dark:text-white">
                            <MapPin className="w-3.5 h-3.5 text-[#008069] dark:text-emerald-400" />
                            <span>Send Location Pin</span>
                          </div>
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={handleUseMyGps}
                              disabled={isLocatingGps}
                              className="h-7 px-2 rounded-lg bg-[#008069]/12 hover:bg-[#008069]/20 dark:bg-emerald-500/18 text-[#008069] dark:text-emerald-300 text-[11px] font-semibold inline-flex items-center gap-1 disabled:opacity-50 cursor-pointer"
                            >
                              {isLocatingGps ? (
                                <Loader2 className="w-3 h-3 animate-spin" />
                              ) : (
                                <LocateFixed className="w-3 h-3" />
                              )}
                              <span>{isLocatingGps ? 'Locating' : 'Use My GPS'}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setIsLocationPopoverOpen(false)}
                              aria-label="Close location popover"
                              className="w-6 h-6 rounded-full inline-flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>

                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <label className="block text-[10.5px] font-medium text-slate-600 dark:text-zinc-400 mb-1">
                              Latitude
                            </label>
                            <input
                              type="number"
                              step="any"
                              required
                              value={locLatitude}
                              onChange={(e) => setLocLatitude(e.target.value)}
                              placeholder="19.0760"
                              className="w-full h-8 px-2.5 rounded-xl text-xs tabular-nums bg-white/85 dark:bg-white/[0.06] border border-slate-200/80 dark:border-white/[0.10] text-slate-900 dark:text-zinc-100 focus:outline-none focus:ring-1 focus:ring-slate-400"
                            />
                          </div>
                          <div>
                            <label className="block text-[10.5px] font-medium text-slate-600 dark:text-zinc-400 mb-1">
                              Longitude
                            </label>
                            <input
                              type="number"
                              step="any"
                              required
                              value={locLongitude}
                              onChange={(e) => setLocLongitude(e.target.value)}
                              placeholder="72.8777"
                              className="w-full h-8 px-2.5 rounded-xl text-xs tabular-nums bg-white/85 dark:bg-white/[0.06] border border-slate-200/80 dark:border-white/[0.10] text-slate-900 dark:text-zinc-100 focus:outline-none focus:ring-1 focus:ring-slate-400"
                            />
                          </div>
                        </div>

                        <div>
                          <label className="block text-[10.5px] font-medium text-slate-600 dark:text-zinc-400 mb-1">
                            Place Name (Optional)
                          </label>
                          <input
                            type="text"
                            value={locName}
                            onChange={(e) => setLocName(e.target.value)}
                            placeholder="e.g. Bandra Flagship Studio"
                            maxLength={120}
                            className="w-full h-8 px-2.5 rounded-xl text-xs bg-white/85 dark:bg-white/[0.06] border border-slate-200/80 dark:border-white/[0.10] text-slate-900 dark:text-zinc-100 focus:outline-none focus:ring-1 focus:ring-slate-400"
                          />
                        </div>

                        <div>
                          <label className="block text-[10.5px] font-medium text-slate-600 dark:text-zinc-400 mb-1">
                            Address (Optional)
                          </label>
                          <input
                            type="text"
                            value={locAddress}
                            onChange={(e) => setLocAddress(e.target.value)}
                            placeholder="Street, Landmark, City"
                            maxLength={240}
                            className="w-full h-8 px-2.5 rounded-xl text-xs bg-white/85 dark:bg-white/[0.06] border border-slate-200/80 dark:border-white/[0.10] text-slate-900 dark:text-zinc-100 focus:outline-none focus:ring-1 focus:ring-slate-400"
                          />
                        </div>

                        {locationError && (
                          <div className="p-2 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 text-[11px] text-rose-700 dark:text-rose-300">
                            {locationError}
                          </div>
                        )}

                        <div className="flex items-center justify-end gap-1.5 pt-0.5">
                          <button
                            type="button"
                            onClick={() => setIsLocationPopoverOpen(false)}
                            className="h-8 px-3 rounded-xl border border-slate-200 dark:border-white/15 text-slate-600 dark:text-zinc-300 text-xs font-medium hover:bg-slate-50 dark:hover:bg-white/5 cursor-pointer"
                          >
                            Cancel
                          </button>
                          <button
                            type="submit"
                            disabled={isSendingLocation || !locLatitude.trim() || !locLongitude.trim()}
                            className="h-8 px-3 rounded-xl bg-[#008069] hover:bg-[#00725c] text-white text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
                          >
                            {isSendingLocation ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <MapPin className="w-3.5 h-3.5" />
                            )}
                            <span>{isSendingLocation ? 'Sending' : 'Send Pin'}</span>
                          </button>
                        </div>
                      </form>
                    </TahoeAnchoredPopover>

                    <TahoeAnchoredPopover
                      open={isMagicReplyOpen}
                      anchorEl={magicReplyBtnEl}
                      onClose={() => setIsMagicReplyOpen(false)}
                      preferredPlacement="top-start"
                      width={350}
                      mobileMode="sheet"
                      showArrow={false}
                      role="dialog"
                      ariaLabel="Quick Reply Drafts"
                    >
                      <div className="p-3 space-y-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5 text-xs font-bold text-slate-900 dark:text-white">
                            <Sparkles className="w-3.5 h-3.5 text-[#008069] dark:text-emerald-400" />
                            <span>{isManagingQuickReplies ? 'Configure Quick Replies' : 'Quick Reply Drafts'}</span>
                          </div>
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => setIsManagingQuickReplies((prev) => !prev)}
                              className="h-7 px-2 rounded-lg inline-flex items-center gap-1 text-[11px] font-semibold text-[#008069] dark:text-emerald-400 hover:bg-[#008069]/10 cursor-pointer"
                            >
                              {isManagingQuickReplies ? (
                                <span>Back</span>
                              ) : (
                                <>
                                  <Plus className="w-3.5 h-3.5" />
                                  <span>Add</span>
                                </>
                              )}
                            </button>
                            {!isManagingQuickReplies && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => fetchMagicRepliesForCurrent('pipo')}
                                  disabled={isLoadingMagicReplies || isLoadingPipoReplies}
                                  data-tahoe-tooltip="Generate AI reply drafts with Pipo"
                                  className="h-7 px-2 rounded-lg inline-flex items-center gap-1 text-[11px] font-semibold bg-[#008069]/10 text-[#008069] dark:bg-emerald-500/15 dark:text-emerald-300 hover:bg-[#008069]/18 disabled:opacity-50 cursor-pointer transition"
                                >
                                  {isLoadingPipoReplies ? (
                                    <Loader2 className="w-3 h-3 animate-spin" />
                                  ) : (
                                    <Sparkles className="w-3 h-3" />
                                  )}
                                  <span>Ask Pipo AI</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => fetchMagicRepliesForCurrent('deterministic')}
                                  disabled={isLoadingMagicReplies || isLoadingPipoReplies}
                                  data-tahoe-tooltip="Refresh drafts"
                                  className="h-7 w-7 rounded-lg inline-flex items-center justify-center text-slate-500 hover:text-[#008069] dark:text-zinc-400 dark:hover:text-emerald-400 disabled:opacity-40 cursor-pointer"
                                  aria-label="Refresh quick replies"
                                >
                                  <RotateCcw className={`w-3.5 h-3.5 ${isLoadingMagicReplies ? 'animate-spin' : ''}`} />
                                </button>
                              </>
                            )}
                            <button
                              type="button"
                              onClick={() => setIsMagicReplyOpen(false)}
                              className="h-7 w-7 rounded-lg inline-flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
                              aria-label="Close quick replies"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>

                        {isManagingQuickReplies ? (
                          <div className="space-y-2.5">
                            <form onSubmit={handleAddQuickReplyPreset} className="space-y-2">
                              <div className="grid grid-cols-2 gap-1.5">
                                <input
                                  type="text"
                                  value={newQuickReplyTitle}
                                  onChange={(e) => setNewQuickReplyTitle(e.target.value)}
                                  placeholder="Title (e.g. Location)"
                                  maxLength={40}
                                  className="h-8 px-2.5 rounded-xl text-xs bg-white/85 dark:bg-white/[0.06] border border-slate-200/80 dark:border-white/[0.10] text-slate-900 dark:text-zinc-100 placeholder:text-slate-400 focus:outline-none"
                                  required
                                />
                                <input
                                  type="text"
                                  value={newQuickReplyTone}
                                  onChange={(e) => setNewQuickReplyTone(e.target.value)}
                                  placeholder="Tag (e.g. Helpful)"
                                  maxLength={28}
                                  className="h-8 px-2.5 rounded-xl text-xs bg-white/85 dark:bg-white/[0.06] border border-slate-200/80 dark:border-white/[0.10] text-slate-900 dark:text-zinc-100 placeholder:text-slate-400 focus:outline-none"
                                />
                              </div>
                              <textarea
                                rows={2}
                                value={newQuickReplyText}
                                onChange={(e) => setNewQuickReplyText(e.target.value)}
                                placeholder="Message text (use {firstName} for contact name)"
                                maxLength={1024}
                                className="w-full px-2.5 py-2 rounded-xl text-xs bg-white/85 dark:bg-white/[0.06] border border-slate-200/80 dark:border-white/[0.10] text-slate-900 dark:text-zinc-100 placeholder:text-slate-400 focus:outline-none resize-none"
                                required
                              />
                              <button
                                type="submit"
                                disabled={isSavingQuickReplies || !newQuickReplyTitle.trim() || !newQuickReplyText.trim()}
                                className="w-full min-h-[44px] sm:min-h-0 sm:h-8 rounded-xl bg-[#008069] hover:bg-[#00725c] text-white text-xs font-semibold disabled:opacity-50 cursor-pointer"
                              >
                                {isSavingQuickReplies ? 'Saving' : 'Save Quick Reply'}
                              </button>
                            </form>

                            {customQuickReplies.length > 0 && (
                              <div className="pt-2 border-t border-slate-200/60 dark:border-white/[0.06] space-y-1.5 max-h-36 overflow-y-auto">
                                <div className="text-[10.5px] font-semibold text-slate-500 dark:text-zinc-400 tabular-nums">
                                  Saved Team Quick Replies ({customQuickReplies.length})
                                </div>
                                {customQuickReplies.map((qr) => (
                                  <div
                                    key={qr.id}
                                    className="flex items-start justify-between gap-2 p-2 rounded-xl bg-white/75 dark:bg-white/[0.04] border border-slate-200/60 dark:border-white/[0.06] text-[11px]"
                                  >
                                    <div className="min-w-0">
                                      <div className="font-semibold text-slate-800 dark:text-zinc-100">
                                        {qr.title}
                                      </div>
                                      <div className="text-slate-500 dark:text-zinc-400 whitespace-normal break-words">
                                        {qr.text}
                                      </div>
                                    </div>
                                    <button
                                      type="button"
                                      disabled={isSavingQuickReplies}
                                      onClick={() => handleDeleteQuickReplyPreset(qr.id)}
                                      aria-label={`Remove ${qr.title}`}
                                      className="min-h-[28px] w-7 rounded-lg inline-flex items-center justify-center text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 shrink-0 cursor-pointer"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        ) : isLoadingMagicReplies ? (
                          <div className="py-5 text-center text-xs text-slate-500 dark:text-zinc-400">
                            Loading quick replies
                          </div>
                        ) : (
                          <>
                            <div className="space-y-2 max-h-64 overflow-y-auto pr-0.5">
                              {magicReplyOptions.map((opt, idx) => (
                                <button
                                  key={`${opt.title}-${idx}`}
                                  type="button"
                                  onClick={() => {
                                    setInputText(opt.text);
                                    setIsMagicReplyOpen(false);
                                    setTimeout(() => composerTextareaRef.current?.focus(), 40);
                                  }}
                                  className="w-full text-left p-2.5 rounded-xl bg-white/85 dark:bg-white/[0.06] hover:bg-[#008069]/10 dark:hover:bg-emerald-500/15 border border-slate-200/80 dark:border-white/[0.08] transition cursor-pointer space-y-1"
                                >
                                  <div className="flex items-center justify-between gap-2 text-[11px] font-semibold">
                                    <span className="text-[#008069] dark:text-emerald-400">{opt.title}</span>
                                    <span className="text-slate-400 dark:text-zinc-500">{opt.tone}</span>
                                  </div>
                                  <div className="text-xs text-slate-800 dark:text-zinc-100 leading-relaxed whitespace-normal break-words">
                                    {opt.text}
                                  </div>
                                </button>
                              ))}
                            </div>
                            <div className="pt-1 border-t border-slate-200/60 dark:border-white/[0.06] text-[10.5px] text-slate-400 dark:text-zinc-500">
                              {magicReplyProvider !== 'deterministic'
                                ? 'Pipo AI drafts — review and edit before sending'
                                : 'Zero-token templates — click Ask Pipo AI for smart drafts'}
                            </div>
                          </>
                        )}
                      </div>
                    </TahoeAnchoredPopover>

                    <TahoeAnchoredPopover
                      open={isScheduleSendOpen}
                      anchorEl={scheduleSendBtnEl}
                      onClose={() => setIsScheduleSendOpen(false)}
                      preferredPlacement="top-end"
                      width={320}
                      mobileMode="sheet"
                      showArrow={false}
                      role="dialog"
                      ariaLabel="Schedule 1:1 message"
                    >
                      <form onSubmit={handleConfirmScheduleSend} className="p-3 space-y-2.5">
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-1.5 text-xs font-bold text-slate-900 dark:text-white">
                            <Clock className="w-3.5 h-3.5 text-[#008069] dark:text-emerald-400" />
                            <span>Schedule 1:1 Send</span>
                          </div>
                          <button
                            type="button"
                            onClick={() => setIsScheduleSendOpen(false)}
                            className="p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
                            aria-label="Close schedule popover"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        <textarea
                          rows={2}
                          value={scheduleDraftText}
                          onChange={(e) => setScheduleDraftText(e.target.value)}
                          placeholder="Message to schedule (e.g. cost sheet follow-up)"
                          className="w-full px-2.5 py-2 rounded-xl text-xs bg-white/85 dark:bg-white/[0.06] border border-slate-200/80 dark:border-white/[0.10] text-slate-900 dark:text-zinc-100 placeholder:text-slate-400 focus:outline-none resize-none"
                        />

                        <div className="grid grid-cols-2 gap-2">
                          <SalonDatePicker
                            value={scheduleDate}
                            onValueChange={(val) => setScheduleDate(val)}
                            aria-label="Schedule date"
                            className="w-full h-8 px-2.5 rounded-xl text-xs bg-white/85 dark:bg-white/[0.06] border border-slate-200/80 dark:border-white/[0.10]"
                          />
                          <SalonTimePicker
                            value={scheduleTime}
                            onValueChange={(val) => setScheduleTime(val)}
                            aria-label="Schedule time"
                            className="w-full h-8 px-2.5 rounded-xl text-xs bg-white/85 dark:bg-white/[0.06] border border-slate-200/80 dark:border-white/[0.10]"
                          />
                        </div>
                        <div className="text-[10.5px] text-slate-500 dark:text-zinc-400 tabular-nums">
                          Scheduled in {tenantTimezone}
                        </div>

                        <button
                          type="submit"
                          disabled={isSchedulingSend || !(scheduleDraftText || inputText).trim()}
                          className="w-full min-h-[44px] sm:min-h-0 sm:h-8 rounded-xl bg-[#008069] hover:bg-[#00725c] text-white text-xs font-semibold disabled:opacity-50 cursor-pointer"
                        >
                          {isSchedulingSend ? 'Scheduling' : 'Schedule Message'}
                        </button>

                        {pendingScheduledMsgs.length > 0 && (
                          <div className="pt-2 border-t border-slate-200/70 dark:border-white/[0.08] space-y-1.5 max-h-36 overflow-y-auto">
                            <div className="text-[10.5px] font-semibold text-slate-500 dark:text-zinc-400 tabular-nums">
                              Upcoming Queue ({pendingScheduledMsgs.length})
                            </div>
                            {pendingScheduledMsgs.map((job) => (
                              <div
                                key={job._id}
                                className="flex items-start justify-between gap-2 p-2 rounded-lg bg-white/75 dark:bg-white/[0.04] border border-slate-200/60 dark:border-white/[0.06] text-[11px]"
                              >
                                <div className="min-w-0">
                                  <div className="font-semibold text-slate-700 dark:text-zinc-200 tabular-nums">
                                    {new Date(job.scheduledAt).toLocaleString('en-IN', {
                                      day: '2-digit',
                                      month: 'short',
                                      hour: '2-digit',
                                      minute: '2-digit',
                                    })}
                                  </div>
                                  <div className="text-slate-500 dark:text-zinc-400 whitespace-normal break-words">
                                    {job.payload?.customText || job.payload?.reminderText || job.jobType}
                                  </div>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => handleCancelScheduledSend(job._id)}
                                  className="min-h-[28px] px-1.5 text-rose-600 dark:text-rose-400 hover:underline shrink-0 text-[10.5px] font-semibold cursor-pointer"
                                >
                                  Cancel
                                </button>
                              </div>
                            ))}
                          </div>
                        )}
                      </form>
                    </TahoeAnchoredPopover>
                  </>
                )}
              </>
            )}

            {/* Native Mobile Bottom Safe Area */}
            <div className="h-4 md:hidden w-full shrink-0 select-none pointer-events-none pb-[env(safe-area-inset-bottom,0px)]" />
            </div>
          </div>
        </div>
      ) : activeGroup ? (
        <div
          className={`@container flex-1 flex flex-col h-full relative min-w-0 z-10 overflow-hidden overscroll-x-none ${
            isSalonChatWallpaper
              ? isDark
                ? styles.chatCanvasSalonDark
                : styles.chatCanvasSalonLight
              : isDark
              ? styles.chatCanvasDark
              : styles.chatCanvasLight
          }`}
        >
          {/* Floating Liquid Glass Group Header */}
          <div
            className={`absolute top-0 inset-x-0 z-20 h-[56px] px-3 md:px-4 flex items-center justify-between shrink-0 select-none ${
              isDark ? styles.floatingHeaderDark : styles.floatingHeaderLight
            }`}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <button
                type="button"
                onClick={() => setActiveGroup(null)}
                className={`md:hidden p-1.5 -ml-1 rounded-full transition shrink-0 cursor-pointer ${
                  isDark ? styles.specularPillDark : styles.specularPillLight
                } text-slate-600 dark:text-slate-300`}
                aria-label="Back to groups"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>

              <div
                onClick={() => setIsGroupDrawerOpen((prev) => !prev)}
                className="flex items-center gap-2.5 min-w-0 cursor-pointer hover:opacity-90 transition"
              >
                <div className="w-9 h-9 rounded-full bg-[#008069] text-white flex items-center justify-center shrink-0 shadow-xs">
                  <Users className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs md:text-sm font-semibold text-slate-950 dark:text-white truncate">
                    {activeGroup.subject}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 font-medium truncate tabular-nums">
                    {(activeGroup.participants || []).filter((p) => p.status !== 'left').length}/
                    {activeGroup.maxParticipants || 8} members · Cloud API Group
                  </div>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
              <button
                ref={setGroupSummaryBtnEl}
                type="button"
                onClick={() => {
                  const next = !isGroupSummaryOpen;
                  setIsGroupSummaryOpen(next);
                  if (next) {
                    fetchGroupAiSummary(activeGroup._id, groupSummaryDays);
                  }
                }}
                className={`flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-full text-xs font-semibold transition cursor-pointer ${
                  isGroupSummaryOpen
                    ? 'bg-[#008069] text-white shadow-xs'
                    : `${isDark ? styles.specularPillDark : styles.specularPillLight} text-[#008069] dark:text-emerald-400`
                }`}
                title="AI summary of recent group discussions"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">AI Summary</span>
              </button>

              {activeGroup.inviteLink && (
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard.writeText(activeGroup.inviteLink!);
                    showToast('Group invite link copied.');
                  }}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold text-[#008069] dark:text-emerald-400 transition cursor-pointer ${
                    isDark ? styles.specularPillDark : styles.specularPillLight
                  }`}
                  title="Copy group invite link"
                >
                  <Link2 className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Invite Link</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => setIsGroupDrawerOpen((prev) => !prev)}
                className={`w-8 h-8 rounded-full flex items-center justify-center transition cursor-pointer ${
                  isGroupDrawerOpen
                    ? 'bg-[#008069] text-white shadow-xs'
                    : `${isDark ? styles.specularPillDark : styles.specularPillLight} text-slate-600 dark:text-slate-300`
                }`}
                title="Group info"
                aria-label="Group info"
              >
                <Info className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={() => handleDeleteGroup(activeGroup)}
                className={`w-8 h-8 rounded-full flex items-center justify-center transition cursor-pointer text-rose-600 dark:text-rose-400 ${
                  isDark ? styles.specularPillDark : styles.specularPillLight
                }`}
                title="Remove group"
                aria-label="Remove group"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>

            <TahoeAnchoredPopover
              open={isGroupSummaryOpen}
              anchorEl={groupSummaryBtnEl}
              onClose={() => setIsGroupSummaryOpen(false)}
              preferredPlacement="bottom-end"
              width={360}
              maxHeight={460}
              mobileMode="sheet"
              ariaLabel="Group AI summary"
              className="p-4 space-y-3"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-[#008069] dark:text-emerald-400" />
                  <h3 className="text-xs font-semibold text-slate-900 dark:text-white">
                    Group AI Summary
                  </h3>
                </div>
                <SalonSegmentedControl
                  layoutId="group-ai-summary-days"
                  ariaLabel="Summary timeframe"
                  value={groupSummaryDays}
                  onChange={(val) => {
                    const nextDays = val as '1' | '3' | '7';
                    setGroupSummaryDays(nextDays);
                    if (activeGroup) fetchGroupAiSummary(activeGroup._id, nextDays);
                  }}
                  options={[
                    { value: '1', label: '24h' },
                    { value: '3', label: '3d' },
                    { value: '7', label: '7d' },
                  ]}
                />
              </div>

              {isLoadingGroupSummary ? (
                <div className="py-8 text-center text-xs text-slate-500 dark:text-slate-400">
                  Synthesizing group highlights
                </div>
              ) : groupSummaryData ? (
                <div className="space-y-3 text-xs">
                  <div className="p-2.5 rounded-xl bg-slate-100/80 dark:bg-white/[0.06] text-slate-800 dark:text-slate-200 leading-relaxed">
                    {groupSummaryData.overview}
                  </div>

                  {Array.isArray(groupSummaryData.topics) && groupSummaryData.topics.length > 0 && (
                    <div className="space-y-1.5">
                      <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                        Key Topics
                      </div>
                      {groupSummaryData.topics.map((t, i) => (
                        <div
                          key={i}
                          className="p-2 rounded-xl border border-slate-200/70 dark:border-white/10 bg-white/60 dark:bg-white/[0.03]"
                        >
                          <div className="font-semibold text-slate-900 dark:text-white text-[11.5px]">
                            {t.title}
                          </div>
                          <div className="text-[11px] text-slate-600 dark:text-slate-300 mt-0.5 leading-snug">
                            {t.summary}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {Array.isArray(groupSummaryData.actionItems) && groupSummaryData.actionItems.length > 0 && (
                    <div className="space-y-1">
                      <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                        Action Items
                      </div>
                      <ul className="space-y-1 pl-4 list-disc text-[11px] text-slate-700 dark:text-slate-300">
                        {groupSummaryData.actionItems.map((item, i) => (
                          <li key={i}>{item}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {Array.isArray(groupSummaryData.activeParticipants) && groupSummaryData.activeParticipants.length > 0 && (
                    <div className="space-y-1">
                      <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                        Active Members ({groupSummaryData.messageCount || 0} msgs)
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {groupSummaryData.activeParticipants.map((p, i) => (
                          <span
                            key={i}
                            className="px-2 py-0.5 rounded-lg bg-slate-100 dark:bg-white/10 text-[10.5px] font-medium text-slate-700 dark:text-slate-200 tabular-nums"
                          >
                            {p.name} · {p.messageCount}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="pt-1 flex justify-end">
                    <button
                      type="button"
                      onClick={() => {
                        const text = [
                          `Group Summary: ${activeGroup.subject} (Last ${groupSummaryDays}d)`,
                          groupSummaryData.overview || '',
                          ...(groupSummaryData.topics || []).map((t) => `- ${t.title}: ${t.summary}`),
                          ...(groupSummaryData.actionItems || []).map((a) => `* ${a}`),
                        ]
                          .filter(Boolean)
                          .join('\n');
                        navigator.clipboard.writeText(text);
                        showToast('Group summary copied');
                      }}
                      className="flex items-center gap-1 text-[11px] font-semibold text-[#008069] dark:text-emerald-400 hover:underline cursor-pointer"
                    >
                      <Copy className="w-3 h-3" />
                      <span>Copy Summary</span>
                    </button>
                  </div>
                </div>
              ) : null}
            </TahoeAnchoredPopover>
          </div>

          {/* Group Message Stream */}
          <div className={`relative z-10 flex-1 px-4 sm:px-6 pt-[72px] pb-[92px] space-y-2.5 ${styles.scrollViewport}`}>
            {isLoadingGroupMessages ? (
              <div className="text-center text-xs text-slate-500 dark:text-slate-400 py-8">
                Loading group messages...
              </div>
            ) : groupMessages.length === 0 ? (
              <div className="text-center text-xs text-slate-500 dark:text-slate-400 py-14 max-w-xs mx-auto">
                No messages yet in this group. Share the invite link or send a welcome message below.
              </div>
            ) : (
              groupMessages.map((gm) => {
                if (gm.senderType === 'system') {
                  return (
                    <div key={gm._id} className="flex justify-center my-2">
                      <span className="px-3 py-1 rounded-full text-[11px] font-medium text-slate-700 dark:text-zinc-200 salon-liquid-glass text-center max-w-md">
                        {gm.content}
                      </span>
                    </div>
                  );
                }
                const isOutbound = gm.direction === 'outbound';
                return (
                  <div
                    key={gm._id}
                    className={`flex ${isOutbound ? 'justify-end' : 'justify-start'}`}
                  >
                    <div
                      className={`max-w-[82%] sm:max-w-[70%] px-3 py-2.5 rounded-[18px] text-[12.5px] leading-relaxed ${
                        isOutbound
                          ? `rounded-tr-[4px] ${isDark ? styles.bubbleOutboundDark : styles.bubbleOutboundLight}`
                          : `rounded-tl-[4px] ${isDark ? styles.bubbleInboundDark : styles.bubbleInboundLight}`
                      }`}
                    >
                      {!isOutbound && (
                        <div className="text-[10.5px] font-semibold text-[#008069] dark:text-emerald-400 mb-0.5">
                          {gm.senderName || gm.senderPhone || 'Member'}
                        </div>
                      )}
                      <p className="whitespace-pre-wrap break-words">{gm.content}</p>
                      <div className="flex items-center justify-end gap-1 mt-1 text-[10px] text-[#54656f] dark:text-slate-300/75 tabular-nums select-none">
                        <span>
                          {new Date(gm.createdAt).toLocaleTimeString([], {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                        {isOutbound && <CheckCheck className="w-3.5 h-3.5 text-[#53bdeb]" />}
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Floating Liquid Glass Group Composer */}
          <div className="px-3 sm:px-4 pt-1 pb-3 absolute bottom-0 inset-x-0 z-20 pointer-events-none">
            <div className="pointer-events-auto">
              <form
                onSubmit={handleSendGroupMessage}
                className={`px-3 py-2 rounded-[22px] flex items-end gap-2 ${
                  isDark ? styles.floatingComposerDark : styles.floatingComposerLight
                }`}
              >
                <textarea
                  rows={1}
                  value={groupInputText}
                  onChange={(e) => setGroupInputText(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      handleSendGroupMessage();
                    }
                  }}
                  placeholder={`Message "${activeGroup.subject}"...`}
                  maxLength={1024}
                  className="flex-1 px-2 py-1.5 text-sm bg-transparent text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none resize-none leading-snug"
                />
                <button
                  type="submit"
                  disabled={!groupInputText.trim() || isSendingGroupMsg}
                  className="w-9 h-9 rounded-full flex items-center justify-center text-white shrink-0 shadow-xs transition bg-[#008069] hover:bg-[#00725c] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                  aria-label="Send group message"
                >
                  <Send className="w-4 h-4" />
                </button>
              </form>
            </div>
          </div>
        </div>
      ) : (
        <div
          className={`${compactDrawerMode ? 'hidden' : 'hidden md:flex'} flex-1 flex-col items-center justify-center p-8 text-center relative z-10 overflow-hidden ${
            isSalonChatWallpaper
              ? isDark
                ? styles.chatCanvasSalonDark
                : styles.chatCanvasSalonLight
              : isDark
              ? styles.chatCanvasDark
              : styles.chatCanvasLight
          }`}
        >
          <div
            className={`relative z-10 max-w-sm p-6 rounded-[24px] flex flex-col items-center ${
              isDark ? styles.floatingComposerDark : styles.floatingComposerLight
            }`}
          >
            <div className="w-12 h-12 rounded-2xl bg-[#008069] text-white flex items-center justify-center shadow-sm mb-3">
              <User className="w-6 h-6" />
            </div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white mb-1">
              {verticalProfile.emptyChatHeading}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              {verticalProfile.emptyChatDescription}
            </p>
          </div>
        </div>
      )}

      {/* ── COLUMN 4: CUSTOMER CRM PROFILE DRAWER OR GROUP INFO DRAWER ── */}
      {activeCustomer && isDrawerOpen && (
        <CustomerDrawer
          customer={activeCustomer}
          tenant={tenant}
          leadAssignmentEnabled={leadAssignmentEnabled}
          teamAgents={teamAgents}
          onAssignAgent={handleAssignAgent}
          onUpdateCollaborators={handleSaveCollaborators}
          compactOverlay={compactDrawerMode}
          onClose={() => setIsDrawerOpen(false)}
          onCustomerUpdated={(updated) => {
            onSelectCustomer(updated);
            setCustomers((prev) => prev.map((c) => (c._id === updated._id ? updated : c)));
            fetchCustomers();
          }}
        />
      )}

      {activeGroup && isGroupDrawerOpen && (
        <>
          {!compactDrawerMode && (
            <div
              className="fixed inset-0 bg-black/[0.08] dark:bg-black/[0.2] z-40 lg:hidden transition-opacity"
              onClick={() => setIsGroupDrawerOpen(false)}
            />
          )}
          <div
            className={`${
              compactDrawerMode
                ? 'absolute inset-0 z-30 w-full flex flex-col h-full'
                : 'fixed lg:static inset-y-0 right-0 z-50 lg:z-20 w-full sm:w-[320px] lg:w-[320px] shrink-0 h-full flex flex-col border-l border-slate-200/70 dark:border-white/10'
            } ${
              isDark ? styles.inspectorGlassDark : styles.inspectorGlassLight
            }`}
          >
          <div className="px-4 py-3.5 border-b border-slate-200/70 dark:border-white/10 flex items-center justify-between">
            <span className="text-sm font-semibold text-slate-900 dark:text-white">Group Info</span>
            <button
              type="button"
              onClick={() => setIsGroupDrawerOpen(false)}
              className="w-7 h-7 rounded-xl inline-flex items-center justify-center text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="flex-1 overflow-y-auto p-4 space-y-4 text-xs">
            <div className="p-3.5 rounded-2xl bg-black/[0.03] dark:bg-white/[0.05] border border-slate-200/60 dark:border-white/10 text-center space-y-1.5">
              <div className="w-12 h-12 rounded-2xl bg-[#008069] text-white flex items-center justify-center mx-auto shadow-xs">
                <Users className="w-6 h-6" />
              </div>
              <div className="text-sm font-semibold text-slate-900 dark:text-white">
                {activeGroup.subject}
              </div>
              {activeGroup.description && (
                <p className="text-[11.5px] text-slate-500 dark:text-zinc-400">
                  {activeGroup.description}
                </p>
              )}
              {activeGroup.segmentTag && (
                <span className="inline-block px-2 py-0.5 rounded-md bg-[#008069]/12 text-[#008069] dark:text-emerald-300 text-[10.5px] font-semibold">
                  Segment: {activeGroup.segmentTag}
                </span>
              )}
            </div>

            {activeGroup.inviteLink && (
              <div className="p-3 rounded-2xl bg-white/70 dark:bg-white/[0.04] border border-slate-200/60 dark:border-white/10 space-y-2">
                <div className="font-semibold text-slate-800 dark:text-zinc-200">
                  Invite Link
                </div>
                <div className="text-[11px] text-slate-500 dark:text-zinc-400 break-all select-all">
                  {activeGroup.inviteLink}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard.writeText(activeGroup.inviteLink!);
                    showToast('Group invite link copied.');
                  }}
                  className="w-full h-8 rounded-xl bg-[#008069] hover:bg-[#00725c] text-white font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer transition"
                >
                  <Copy className="w-3.5 h-3.5" />
                  <span>Copy Invite Link</span>
                </button>
              </div>
            )}

            <div className="space-y-2">
              <div className="font-semibold text-slate-700 dark:text-zinc-300 tabular-nums">
                Invite Members
              </div>
              {(() => {
                const maxMembers = activeGroup.maxParticipants || 8;
                const activeCount = (activeGroup.participants || []).filter(
                  (p) => p.status !== 'left'
                ).length;
                const remainingSlots = Math.max(0, maxMembers - activeCount);
                const existingPhones = new Set(
                  (activeGroup.participants || []).map((p) => p.phone)
                );
                const q = inviteMemberQuery.trim().toLowerCase();
                const invitableContacts = customers
                  .filter(
                    (c) =>
                      !c.optOut &&
                      Boolean(c.phone) &&
                      !existingPhones.has(c.phone!) &&
                      (!q ||
                        (c.name || '').toLowerCase().includes(q) ||
                        (c.phone || '').toLowerCase().includes(q))
                  )
                  .slice(0, 12);

                if (remainingSlots === 0) {
                  return (
                    <div className="p-2.5 rounded-xl bg-white/65 dark:bg-white/[0.04] border border-slate-200/60 dark:border-white/10 text-[11px] text-slate-500 dark:text-zinc-400">
                      Group has reached the {maxMembers}-member Meta Cloud API cap.
                    </div>
                  );
                }

                return (
                  <div className="p-2.5 rounded-2xl bg-white/65 dark:bg-white/[0.04] border border-slate-200/60 dark:border-white/10 space-y-2">
                    <div className="salon-tahoe-search-well h-8 rounded-xl px-2.5 flex items-center gap-2">
                      <Search className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <input
                        type="text"
                        value={inviteMemberQuery}
                        onChange={(e) => setInviteMemberQuery(e.target.value)}
                        placeholder={`Search contacts (${remainingSlots} slot${remainingSlots === 1 ? '' : 's'} left)`}
                        className="w-full bg-transparent text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none"
                      />
                      {inviteMemberQuery && (
                        <button
                          type="button"
                          onClick={() => setInviteMemberQuery('')}
                          aria-label="Clear invite search"
                          className="w-4 h-4 rounded-full bg-slate-300/75 dark:bg-white/15 inline-flex items-center justify-center text-slate-600 dark:text-zinc-200 cursor-pointer"
                        >
                          <X className="w-2.5 h-2.5" />
                        </button>
                      )}
                    </div>

                    {invitableContacts.length === 0 ? (
                      <div className="py-2 text-center text-[11px] text-slate-400 dark:text-zinc-500">
                        No eligible contacts found
                      </div>
                    ) : (
                      <div className="max-h-36 overflow-y-auto space-y-1 pr-0.5">
                        {invitableContacts.map((c) => {
                          const checked = selectedInviteIds.includes(c._id);
                          const disabled = !checked && selectedInviteIds.length >= remainingSlots;
                          return (
                            <button
                              key={c._id}
                              type="button"
                              disabled={disabled}
                              onClick={() => {
                                setSelectedInviteIds((prev) =>
                                  prev.includes(c._id)
                                    ? prev.filter((id) => id !== c._id)
                                    : prev.length < remainingSlots
                                    ? [...prev, c._id]
                                    : prev
                                );
                              }}
                              className={`w-full px-2.5 py-1.5 rounded-xl flex items-center justify-between gap-2 text-left transition cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                                checked
                                  ? 'bg-[#008069]/12 dark:bg-emerald-500/18 text-slate-950 dark:text-white'
                                  : 'hover:bg-black/[0.04] dark:hover:bg-white/[0.06] text-slate-700 dark:text-zinc-200'
                              }`}
                            >
                              <div className="min-w-0">
                                <div className="text-[11.5px] font-semibold truncate">
                                  {c.name || c.phone || (c.whatsappUsername ? `@${c.whatsappUsername}` : c.bsuid)}
                                </div>
                                <div className="text-[10px] text-slate-500 dark:text-zinc-400 tabular-nums truncate">
                                  {c.phone}
                                </div>
                              </div>
                              <div
                                className={`w-4 h-4 rounded-md border flex items-center justify-center shrink-0 ${
                                  checked
                                    ? 'bg-[#008069] border-[#008069] text-white'
                                    : 'border-slate-300 dark:border-zinc-600 bg-white/80 dark:bg-transparent'
                                }`}
                              >
                                {checked && <Check className="w-2.5 h-2.5 stroke-[3]" />}
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    )}

                    <button
                      type="button"
                      disabled={selectedInviteIds.length === 0 || isInvitingGroupMembers}
                      onClick={handleInviteGroupMembers}
                      className="w-full h-8 rounded-xl bg-[#008069] hover:bg-[#00725c] disabled:opacity-50 text-white font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer transition tabular-nums"
                    >
                      {isInvitingGroupMembers ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <UserPlus className="w-3.5 h-3.5" />
                      )}
                      <span>
                        {isInvitingGroupMembers
                          ? 'Sending Invites'
                          : selectedInviteIds.length > 0
                          ? `Invite Members (${selectedInviteIds.length})`
                          : 'Invite Members'}
                      </span>
                    </button>
                  </div>
                );
              })()}
            </div>

            <div className="space-y-2">
              <div className="font-semibold text-slate-700 dark:text-zinc-300 tabular-nums">
                Participants ({(activeGroup.participants || []).length}/{activeGroup.maxParticipants || 8})
              </div>
              <div className="space-y-1.5">
                {(activeGroup.participants || []).map((p, idx) => (
                  <div
                    key={`${p.phone}-${idx}`}
                    className="px-3 py-2 rounded-xl bg-white/65 dark:bg-white/[0.04] border border-slate-200/60 dark:border-white/10 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="font-semibold text-slate-900 dark:text-white truncate">
                        {p.name}
                      </div>
                      <div className="text-[10.5px] text-slate-500 dark:text-zinc-400 tabular-nums truncate">
                        {p.phone}
                      </div>
                    </div>
                    <span
                      className={`text-[10.5px] font-semibold capitalize shrink-0 ${
                        p.status === 'joined'
                          ? 'text-[#008069] dark:text-emerald-400'
                          : p.status === 'left'
                          ? 'text-rose-500'
                          : 'text-slate-500 dark:text-zinc-400'
                      }`}
                    >
                      {p.status}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
          </div>
        </>
      )}
        </div>
      </div>

      {/* Create WhatsApp Group Modal */}
      {isCreateGroupOpen && (
        <CreateGroupModal
          isOpen={isCreateGroupOpen}
          tenant={tenant}
          customers={customers}
          availableLabels={availableLabels}
          preselectedCustomerIds={selectedCustomerIds}
          onClose={() => setIsCreateGroupOpen(false)}
          onCreated={(newGroup, invitedCount) => {
            setSelectedQueue('groups');
            setIsContactSelectionMode(false);
            setSelectedCustomerIds([]);
            onSelectCustomer(null);
            setActiveGroup(newGroup);
            fetchGroups();
            showToast(
              `Group "${newGroup.subject}" created${invitedCount > 0 ? ` · ${invitedCount} invite(s) sent` : ''}.`
            );
          }}
        />
      )}

      {/* Canned Snippets Modal */}
      {isSnippetsOpen && (
        <SnippetsModal
          tenant={tenant}
          teamAgents={teamAgents}
          currentAgent={currentAgent}
          onSelectSnippet={(text) => setInputText((prev) => (prev ? `${prev} ${text}` : text))}
          onSelectSnippetItem={applyModalSnippetItem}
          onSnippetsChanged={(nextList) => setComposerSnippets(nextList)}
          onClose={() => setIsSnippetsOpen(false)}
        />
      )}

      {/* Interactive Quick Buttons Modal */}
      {isButtonsOpen && (
        <QuickButtonsModal
          tenant={tenant}
          customer={activeCustomer}
          onClose={() => setIsButtonsOpen(false)}
          onSuccess={() => {
            if (activeCustomer) fetchMessages(activeCustomer._id);
            onRefreshWallet();
          }}
        />
      )}

      {/* Rich Interactive Composer Modal (CTA URL, List, Carousel, Catalog, Location Req, Contact Card) */}
      <InteractiveComposerModal
        isOpen={isInteractiveComposerOpen}
        onClose={() => setIsInteractiveComposerOpen(false)}
        onSend={handleDispatchInteractive}
        businessName={tenant?.name || 'Tharo Business'}
        isDarkMode={isDark}
        activeVertical={activeVertical}
        tenantSlug={tenant?.slug}
        customer={activeCustomer}
      />

      {/* Media Lightbox */}
      {lightboxMediaUrl && (() => {
        const mediaImages = messages
          .filter((msg) => msg.messageType === 'image' && Boolean(msg.mediaUrl))
          .map((msg) => msg.mediaUrl as string);
        const currentIndex = mediaImages.indexOf(lightboxMediaUrl);
        return (
          <div
            className="fixed inset-0 z-[290] bg-black/80 flex flex-col items-center justify-center p-4"
            onClick={() => setLightboxMediaUrl(null)}
          >
            <div
              className="w-full max-w-4xl flex items-center justify-between mb-3 px-2"
              onClick={(e) => e.stopPropagation()}
            >
              <span className="text-xs font-medium text-white/80 tabular-nums">
                {mediaImages.length > 0 && currentIndex >= 0
                  ? `Image ${currentIndex + 1} of ${mediaImages.length}`
                  : 'Image Preview'}
              </span>
              <div className="flex items-center gap-2">
                <a
                  href={lightboxMediaUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  download
                  className="px-3 py-1.5 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-semibold flex items-center gap-1.5 transition"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download</span>
                </a>
                <button
                  type="button"
                  onClick={() => setLightboxMediaUrl(null)}
                  className="w-8 h-8 rounded-xl bg-white/15 hover:bg-white/25 text-white flex items-center justify-center transition cursor-pointer"
                  aria-label="Close image preview"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <div
              className="relative flex items-center justify-center w-full max-w-4xl max-h-[80vh]"
              onClick={(e) => e.stopPropagation()}
            >
              {currentIndex > 0 && (
                <button
                  type="button"
                  onClick={() => setLightboxMediaUrl(mediaImages[currentIndex - 1])}
                  className="absolute left-2 w-9 h-9 rounded-full bg-black/60 hover:bg-black/80 text-white flex items-center justify-center cursor-pointer transition"
                  aria-label="Previous image"
                >
                  <ChevronLeft className="w-5 h-5" />
                </button>
              )}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={lightboxMediaUrl}
                alt="Media preview"
                className="max-w-full max-h-[78vh] rounded-2xl object-contain shadow-2xl"
              />
              {currentIndex >= 0 && currentIndex < mediaImages.length - 1 && (
                <button
                  type="button"
                  onClick={() => setLightboxMediaUrl(mediaImages[currentIndex + 1])}
                  className="absolute right-2 w-9 h-9 rounded-full bg-black/60 hover:bg-black/80 text-white flex items-center justify-center cursor-pointer transition"
                  aria-label="Next image"
                >
                  <ChevronRight className="w-5 h-5" />
                </button>
              )}
            </div>
          </div>
        );
      })()}

      {/* WhatsApp Flows Modal */}
      {isFlowsOpen && (
        <WhatsAppFlowsModal
          tenant={tenant}
          customer={activeCustomer}
          onClose={() => setIsFlowsOpen(false)}
          onSuccess={() => {
            if (activeCustomer) fetchMessages(activeCustomer._id);
            onRefreshWallet();
          }}
        />
      )}

      {/* PDF Receipt Modal */}
      {isPdfOpen && (
        <PdfModal
          tenant={tenant}
          customer={activeCustomer}
          onClose={() => setIsPdfOpen(false)}
          onSuccess={() => {
            if (activeCustomer) fetchMessages(activeCustomer._id);
            onRefreshWallet();
          }}
        />
      )}

      {/* Template Dispatch Modal */}
      {isTemplateModalOpen && (
        <DispatchTemplateModal
          key={preselectedTemplate?._id || 'default-template'}
          tenant={tenant}
          templates={approvedTemplates}
          defaultTemplate={preselectedTemplate || approvedTemplates[0] || null}
          activeCustomer={activeCustomer}
          onClose={() => {
            setIsTemplateModalOpen(false);
            setPreselectedTemplate(null);
          }}
          onSuccess={() => {
            if (activeCustomer) fetchMessages(activeCustomer._id);
            onRefreshWallet();
          }}
        />
      )}

      {/* Call Customer Modal (Twilio Voice & WhatsApp Calling) */}
      {selectedCallCustomer && (
        <CallCustomerModal
          tenant={tenant}
          customer={selectedCallCustomer}
          onClose={() => setSelectedCallCustomer(null)}
          onSuccess={() => {
            if (activeCustomer) fetchMessages(activeCustomer._id);
            onRefreshWallet();
          }}
        />
      )}

      {/* ── Edit Profile Modal ── */}
      {activeCustomer && isEditProfileOpen && (
        <EditProfileModal
          customer={activeCustomer}
          tenant={tenant}
          onClose={() => setIsEditProfileOpen(false)}
          onSuccess={(updated) => {
            onSelectCustomer(updated);
            setCustomers(prev => prev.map(c => c._id === updated._id ? { ...c, ...updated } : c));
            showToast('Contact profile updated successfully.');
          }}
        />
      )}

      {/* ── Delete Contact Modal ── */}
      {activeCustomer && (
        <ConfirmActionModal
          isOpen={isDeleteContactOpen}
          title="Delete Contact"
          confirmLabel="Delete Contact"
          confirmVariant="danger"
          icon={<UserX className="w-5 h-5" />}
          isLoading={isActionLoading}
          anchorEl={moreActionsBtnEl}
          onClose={() => setIsDeleteContactOpen(false)}
          onConfirm={handleDeleteContact}
          description={
            <div className="space-y-1.5">
              <p>
                Are you sure you want to permanently delete <strong className="text-slate-900 dark:text-white">{activeCustomer.name || activeCustomer.phone}</strong>?
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                This will remove the contact from your address book, and soft-delete all conversation messages and notes. This action cannot be undone.
              </p>
            </div>
          }
        />
      )}

      {/* ── Delete Chat Modal ── */}
      {activeCustomer && (
        <ConfirmActionModal
          isOpen={isDeleteChatOpen}
          title="Delete Chat History"
          confirmLabel="Delete Chat"
          confirmVariant="warning"
          icon={<Trash2 className="w-5 h-5" />}
          isLoading={isActionLoading}
          anchorEl={moreActionsBtnEl}
          onClose={() => setIsDeleteChatOpen(false)}
          onConfirm={handleDeleteChat}
          description={
            <div className="space-y-1.5">
              <p>
                Are you sure you want to delete all messages with <strong className="text-slate-900 dark:text-white">{activeCustomer.name || activeCustomer.phone}</strong>?
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                All messages in this conversation thread will be cleared. The contact details, tags, and profile will be kept.
              </p>
            </div>
          }
        />
      )}

      {/* ── Block / Unblock Modal ── */}
      {activeCustomer && (
        <ConfirmActionModal
          isOpen={isBlockModalOpen}
          title={activeCustomer.optOut ? "Unblock Contact" : "Block Contact"}
          confirmLabel={activeCustomer.optOut ? "Unblock Contact" : "Block Contact"}
          confirmVariant={activeCustomer.optOut ? "success" : "danger"}
          icon={activeCustomer.optOut ? <ShieldCheck className="w-5 h-5" /> : <Ban className="w-5 h-5" />}
          isLoading={isActionLoading}
          anchorEl={moreActionsBtnEl}
          onClose={() => setIsBlockModalOpen(false)}
          onConfirm={handleToggleBlock}
          description={
            activeCustomer.optOut ? (
              <div className="space-y-1.5">
                <p>
                  Unblock <strong className="text-slate-900 dark:text-white">{activeCustomer.name || activeCustomer.phone}</strong>?
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  This will restore WhatsApp communication and allow sending messages and templates to this customer.
                </p>
              </div>
            ) : (
              <div className="space-y-1.5">
                <p>
                  Block <strong className="text-slate-900 dark:text-white">{activeCustomer.name || activeCustomer.phone}</strong>?
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  When blocked, incoming messages will be stopped and you will not be able to dispatch WhatsApp messages or automated campaigns to this contact.
                </p>
              </div>
            )
          }
        />
      )}

      {/* ── Conversation Row Anchored Dropdown Menu (WhatsApp Mac Style + Stage-2 Template Submenu) ── */}
      <TahoeAnchoredPopover
        open={Boolean(rowMenuState)}
        anchorEl={rowMenuState?.anchorEl || null}
        onClose={closeRowMenuAndSubmenu}
        preferredPlacement="bottom-start"
        width={216}
        maxHeight={380}
        mobileMode="sheet"
        showArrow={false}
        role="menu"
        ariaLabel="Chat actions"
        className="p-1.5 select-none"
      >
        {rowMenuState && (
            <div className="space-y-0.5">
              <button
                type="button"
                role="menuitem"
                onMouseEnter={() => scheduleCloseTemplateSubmenu()}
                onClick={() => {
                  const target = rowMenuState.customer;
                  const isTargetActive = activeCustomer?._id === target._id;
                  if (isTargetActive) {
                    didUserCloseChatRef.current = true;
                    setIsDrawerOpen(false);
                    onSelectCustomer(null);
                  } else {
                    didUserCloseChatRef.current = false;
                    onSelectCustomer(target);
                  }
                  setTemplateSubmenuRect(null);
                  setRowMenuState(null);
                }}
                className="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg text-[12.5px] font-medium text-slate-800 dark:text-zinc-100 hover:bg-[#00a884] hover:text-white dark:hover:bg-[#00a884] dark:hover:text-white transition-colors text-left cursor-pointer"
              >
                {activeCustomer?._id === rowMenuState.customer._id ? (
                  <X className="w-3.5 h-3.5 shrink-0 opacity-80" />
                ) : (
                  <MessageSquare className="w-3.5 h-3.5 shrink-0 opacity-80" />
                )}
                <span>{activeCustomer?._id === rowMenuState.customer._id ? 'Close Chat' : 'Open Chat'}</span>
              </button>

              <button
                type="button"
                role="menuitem"
                onMouseEnter={() => scheduleCloseTemplateSubmenu()}
                onClick={() => {
                  const target = rowMenuState.customer;
                  if (isCustomerUnread(target)) {
                    markCustomerAsRead(target, true);
                  } else {
                    markCustomerAsUnread(target);
                  }
                  closeRowMenuAndSubmenu();
                }}
                className="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg text-[12.5px] font-medium text-slate-800 dark:text-zinc-100 hover:bg-[#00a884] hover:text-white dark:hover:bg-[#00a884] dark:hover:text-white transition-colors text-left cursor-pointer"
              >
                {isCustomerUnread(rowMenuState.customer) ? (
                  <>
                    <MailOpen className="w-3.5 h-3.5 shrink-0 opacity-80" />
                    <span>Mark as read</span>
                  </>
                ) : (
                  <>
                    <Mail className="w-3.5 h-3.5 shrink-0 opacity-80" />
                    <span>Mark as unread</span>
                  </>
                )}
              </button>

              <button
                type="button"
                role="menuitem"
                onMouseEnter={() => scheduleCloseTemplateSubmenu()}
                onClick={() => {
                  handleToggleResolveChat(rowMenuState.customer);
                  closeRowMenuAndSubmenu();
                }}
                className="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg text-[12.5px] font-medium text-slate-800 dark:text-zinc-100 hover:bg-[#00a884] hover:text-white dark:hover:bg-[#00a884] dark:hover:text-white transition-colors text-left cursor-pointer"
              >
                {rowMenuState.customer.chatStatus === 'resolved' ? (
                  <>
                    <RotateCcw className="w-3.5 h-3.5 shrink-0 opacity-80" />
                    <span>Reopen Chat</span>
                  </>
                ) : (
                  <>
                    <Archive className="w-3.5 h-3.5 shrink-0 opacity-80" />
                    <span>Resolve Chat</span>
                  </>
                )}
              </button>

              <button
                type="button"
                role="menuitem"
                onMouseEnter={() => scheduleCloseTemplateSubmenu()}
                onClick={() => {
                  togglePinCustomer(rowMenuState.customer._id);
                  closeRowMenuAndSubmenu();
                }}
                className="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg text-[12.5px] font-medium text-slate-800 dark:text-zinc-100 hover:bg-[#00a884] hover:text-white dark:hover:bg-[#00a884] dark:hover:text-white transition-colors text-left cursor-pointer"
              >
                <Pin className="w-3.5 h-3.5 shrink-0 rotate-45 opacity-80" />
                <span>{isCustomerPinned(rowMenuState.customer) ? 'Unpin' : 'Pin'}</span>
              </button>

              <button
                type="button"
                role="menuitem"
                aria-haspopup="dialog"
                aria-expanded={Boolean(templateSubmenuRect)}
                onMouseEnter={(e) => openTemplateSubmenu(e.currentTarget)}
                onMouseLeave={() => scheduleCloseTemplateSubmenu()}
                onClick={(e) => {
                  isTemplatePopoverPinnedRef.current = true;
                  openTemplateSubmenu(e.currentTarget);
                }}
                className={`w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg text-[12.5px] font-medium text-slate-800 dark:text-zinc-100 hover:bg-[#00a884] hover:text-white dark:hover:bg-[#00a884] dark:hover:text-white transition-colors text-left cursor-pointer ${
                  templateSubmenuRect
                    ? '!bg-[#00a884] !text-white'
                    : ''
                }`}
              >
                <Sparkles className="w-3.5 h-3.5 shrink-0 opacity-85" />
                <span className="flex-1 truncate">Send Template</span>
                <ChevronRight className="w-3.5 h-3.5 shrink-0 opacity-80" />
              </button>

              <div className="my-1 border-t border-slate-200/75 dark:border-white/10" />

              <button
                type="button"
                role="menuitem"
                onMouseEnter={() => scheduleCloseTemplateSubmenu()}
                onClick={() => {
                  didUserCloseChatRef.current = false;
                  onSelectCustomer(rowMenuState.customer);
                  closeRowMenuAndSubmenu();
                  setIsDrawerOpen(true);
                }}
                className="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg text-[12.5px] font-medium text-slate-800 dark:text-zinc-100 hover:bg-[#00a884] hover:text-white dark:hover:bg-[#00a884] dark:hover:text-white transition-colors text-left cursor-pointer"
              >
                <Info className="w-3.5 h-3.5 shrink-0 opacity-80" />
                <span>Contact info</span>
              </button>

              <button
                type="button"
                role="menuitem"
                onMouseEnter={() => scheduleCloseTemplateSubmenu()}
                onClick={() => {
                  handleExportSingleChat(rowMenuState.customer);
                  closeRowMenuAndSubmenu();
                }}
                className="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg text-[12.5px] font-medium text-slate-800 dark:text-zinc-100 hover:bg-[#00a884] hover:text-white dark:hover:bg-[#00a884] dark:hover:text-white transition-colors text-left cursor-pointer"
              >
                <Download className="w-3.5 h-3.5 shrink-0 opacity-80" />
                <span>Export chat</span>
              </button>

              <button
                type="button"
                role="menuitem"
                onMouseEnter={() => scheduleCloseTemplateSubmenu()}
                onClick={() => {
                  const target = rowMenuState.customer;
                  setIsContactSelectionMode(true);
                  setSelectedCustomerIds((prev) =>
                    prev.includes(target._id) ? prev : [...prev, target._id]
                  );
                  closeRowMenuAndSubmenu();
                }}
                className="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg text-[12.5px] font-medium text-slate-800 dark:text-zinc-100 hover:bg-[#00a884] hover:text-white dark:hover:bg-[#00a884] dark:hover:text-white transition-colors text-left cursor-pointer"
              >
                <CheckSquare className="w-3.5 h-3.5 shrink-0 opacity-80" />
                <span>Select contacts</span>
              </button>

              <button
                type="button"
                role="menuitem"
                onMouseEnter={() => scheduleCloseTemplateSubmenu()}
                onClick={() => {
                  didUserCloseChatRef.current = false;
                  onSelectCustomer(rowMenuState.customer);
                  closeRowMenuAndSubmenu();
                  setIsDeleteChatOpen(true);
                }}
                className="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg text-[12.5px] font-medium text-slate-800 dark:text-zinc-100 hover:bg-[#00a884] hover:text-white dark:hover:bg-[#00a884] dark:hover:text-white transition-colors text-left cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5 shrink-0 opacity-80" />
                <span>Clear chat</span>
              </button>

              <button
                type="button"
                role="menuitem"
                onMouseEnter={() => scheduleCloseTemplateSubmenu()}
                onClick={() => {
                  didUserCloseChatRef.current = false;
                  onSelectCustomer(rowMenuState.customer);
                  closeRowMenuAndSubmenu();
                  setIsBlockModalOpen(true);
                }}
                className="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg text-[12.5px] font-medium text-slate-800 dark:text-zinc-100 hover:bg-[#00a884] hover:text-white dark:hover:bg-[#00a884] dark:hover:text-white transition-colors text-left cursor-pointer"
              >
                {rowMenuState.customer.optOut ? (
                  <>
                    <ShieldCheck className="w-3.5 h-3.5 shrink-0 opacity-80" />
                    <span>Unblock</span>
                  </>
                ) : (
                  <>
                    <Ban className="w-3.5 h-3.5 shrink-0 opacity-80" />
                    <span>Block</span>
                  </>
                )}
              </button>

              <button
                type="button"
                role="menuitem"
                onMouseEnter={() => scheduleCloseTemplateSubmenu()}
                onClick={() => {
                  didUserCloseChatRef.current = false;
                  onSelectCustomer(rowMenuState.customer);
                  closeRowMenuAndSubmenu();
                  setIsDeleteContactOpen(true);
                }}
                className="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg text-[12.5px] font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-600 hover:text-white dark:hover:bg-rose-600 dark:hover:text-white transition-colors text-left cursor-pointer"
              >
                <UserX className="w-3.5 h-3.5 shrink-0" />
                <span>Delete contact</span>
              </button>
            </div>
        )}
      </TahoeAnchoredPopover>

      {/* ── Connected Stage-2 Compact Liquid Glass "Dispatch Template" Popup ── */}
      {rowMenuState &&
        templateSubmenuRect &&
        typeof document !== 'undefined' &&
        createPortal(
          <div className={isDark ? 'dark' : ''}>
            {(() => {
              const targetCust = rowMenuState.customer;
              const { menuRect, rowRect } = templateSubmenuRect;
              const submenuWidth = Math.min(368, window.innerWidth - 24);
              const gap = 8;
              const fitsRight =
                menuRect.right + gap + submenuWidth <= window.innerWidth - 12;
              const left = fitsRight
                ? menuRect.right + gap
                : Math.max(12, menuRect.left - submenuWidth - gap);
              const maxH = Math.min(480, window.innerHeight - 24);
              const top = Math.max(
                12,
                Math.min(rowRect.top - 16, window.innerHeight - maxH - 12)
              );
              const bridgeLeft = fitsRight
                ? menuRect.right - 2
                : left + submenuWidth - 2;
              const bridgeTop = Math.min(rowRect.top, top);
              const bridgeBottom = Math.max(rowRect.bottom, Math.min(top + 220, window.innerHeight - 12));

              return (
                <>
                  {/* Invisible hover-bridge corridor keeping Stage-2 open while cursor glides diagonally */}
                  <div
                    aria-hidden="true"
                    onMouseEnter={keepTemplateSubmenuOpen}
                    onMouseLeave={() => scheduleCloseTemplateSubmenu()}
                    style={{
                      position: 'fixed',
                      left: bridgeLeft,
                      top: bridgeTop,
                      width: gap + 6,
                      height: Math.max(rowRect.height, bridgeBottom - bridgeTop),
                      zIndex: 279,
                    }}
                  />
                  <motion.div
                    role="dialog"
                    aria-label="Dispatch Template"
                    data-tahoe-popover-child="true"
                    initial={{ opacity: 0, x: fitsRight ? -8 : 8, scale: 0.98 }}
                    animate={{ opacity: 1, x: 0, scale: 1 }}
                    transition={{ duration: 0.14, ease: [0.22, 1, 0.36, 1] }}
                    onMouseEnter={keepTemplateSubmenuOpen}
                    onMouseLeave={() => scheduleCloseTemplateSubmenu()}
                    onPointerDown={() => {
                      isTemplatePopoverPinnedRef.current = true;
                    }}
                    onFocusCapture={() => {
                      isTemplatePopoverPinnedRef.current = true;
                    }}
                    style={{
                      position: 'fixed',
                      left,
                      top,
                      width: submenuWidth,
                      maxHeight: maxH,
                      zIndex: 280,
                    }}
                    className="salon-liquid-glass rounded-[22px] flex flex-col overflow-hidden select-none shadow-2xl"
                  >
                    <DispatchTemplateForm
                      key={targetCust._id}
                      variant="popover"
                      tenant={tenant}
                      templates={approvedTemplates}
                      defaultTemplate={approvedTemplates[0] || null}
                      activeCustomer={targetCust}
                      onSelectOpenChange={(open) => {
                        isTemplateSelectOpenRef.current = open;
                      }}
                      onClose={closeRowMenuAndSubmenu}
                      onSuccess={() => {
                        didUserCloseChatRef.current = false;
                        onSelectCustomer(targetCust);
                        onRefreshWallet();
                        fetchCustomers();
                        fetchMessages(targetCust._id);
                      }}
                    />
                  </motion.div>
                </>
              );
            })()}
          </div>,
          document.body
        )}

      {activeCustomer && (
        <ConfirmActionModal
          isOpen={isBulkDeleteMsgsOpen}
          title={`Delete Selected Messages (${selectedMessageIds.length})`}
          confirmLabel="Delete Messages"
          confirmVariant="danger"
          icon={<Trash2 className="w-5 h-5" />}
          isLoading={isActionLoading}
          anchorEl={bulkDeleteBtnEl}
          onClose={() => setIsBulkDeleteMsgsOpen(false)}
          onConfirm={handleDeleteSelectedMessages}
          description={`Permanently delete ${selectedMessageIds.length} selected message(s) from this conversation?`}
        />
      )}

      {/* ── Audited PII Unmask Reveal Popover ── */}
      <TahoeAnchoredPopover
        open={Boolean(unmaskTarget)}
        anchorEl={unmaskTarget?.anchorEl || null}
        onClose={() => {
          setUnmaskTarget(null);
          setUnmaskReason('');
          setUnmaskError(null);
        }}
        preferredPlacement="bottom-start"
        width={296}
        mobileMode="sheet"
        ariaLabel="Reveal masked PII"
      >
        <form onSubmit={handleConfirmUnmask} className="p-3.5 space-y-2.5 text-xs">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 font-semibold text-slate-900 dark:text-white">
              <Eye className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
              <span>Reveal PII (Logged)</span>
            </div>
            <button
              type="button"
              onClick={() => {
                setUnmaskTarget(null);
                setUnmaskReason('');
                setUnmaskError(null);
              }}
              aria-label="Close reveal dialog"
              className="w-6 h-6 rounded-full inline-flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          <p className="text-[11px] text-slate-600 dark:text-zinc-300 leading-relaxed">
            Revealing masked data is recorded in the compliance audit log for your session.
          </p>
          <div>
            <label className="block text-[10.5px] font-medium text-slate-600 dark:text-zinc-400 mb-1">
              Audit Reason (Optional)
            </label>
            <input
              type="text"
              value={unmaskReason}
              onChange={(e) => setUnmaskReason(e.target.value)}
              placeholder="e.g. Verify booking details"
              maxLength={500}
              className="w-full h-8 px-2.5 rounded-xl text-xs bg-white/85 dark:bg-white/[0.06] border border-slate-200/80 dark:border-white/[0.10] text-slate-900 dark:text-zinc-100 focus:outline-none focus:ring-1 focus:ring-slate-400"
            />
          </div>
          {unmaskError && (
            <div className="p-2 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 text-[11px] text-rose-700 dark:text-rose-300">
              {unmaskError}
            </div>
          )}
          <div className="flex items-center justify-end gap-1.5 pt-0.5">
            <button
              type="button"
              onClick={() => {
                setUnmaskTarget(null);
                setUnmaskReason('');
                setUnmaskError(null);
              }}
              className="h-8 px-3 rounded-xl border border-slate-200 dark:border-white/15 text-slate-600 dark:text-zinc-300 text-xs font-medium hover:bg-slate-50 dark:hover:bg-white/5 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isUnmasking}
              className="h-8 px-3 rounded-xl bg-[#008069] hover:bg-[#00725c] text-white text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
            >
              {isUnmasking && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>{isUnmasking ? 'Revealing' : 'Reveal Now'}</span>
            </button>
          </div>
        </form>
      </TahoeAnchoredPopover>

      {/* ── Forward Message Modal ── */}
      <ForwardMessageModal
        isOpen={forwardingMessages !== null}
        messages={forwardingMessages || []}
        customers={customers}
        onClose={() => setForwardingMessages(null)}
        onForward={handleForwardToCustomer}
        isLoading={isForwardingLoading}
      />

      {/* ── Toast Floating Notice ── */}
      {toastNotice && (
        <div
          className={`fixed bottom-6 right-6 z-50 flex items-center gap-2 px-4 py-2.5 rounded-2xl text-xs font-semibold text-slate-900 dark:text-white ${
            isDark ? styles.modalGlassDark : styles.modalGlassLight
          }`}
        >
          {toastNotice.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 text-[#008069] dark:text-emerald-400 shrink-0" />
          ) : (
            <AlertTriangle className="w-4 h-4 text-rose-500 shrink-0" />
          )}
          <span>{toastNotice.message}</span>
        </div>
      )}
    </div>
  );
};
