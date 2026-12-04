'use client';

import React, { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { Customer, Message, Tenant, MetaTemplate, WhatsAppGroup } from '@/types';
import { apiClient } from '@/lib/api';
import { useBranch } from '@/context/BranchContext';
import { useTenantRealtimeEvents } from '@/hooks/useTenantRealtimeEvents';
import { TahoeDelegatedTooltips } from '@/components/shared/TahoeHoverPill';
import { TahoeAnchoredPopover } from '@/components/shared/TahoeAnchoredPopover';
import { SalonSegmentedControl } from '@/components/salon/shared/SalonSegmentedControl';
import { SalonSelect } from '@/components/salon/shared/SalonSelect';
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
  User,
  Phone,
  PhoneCall,
  Volume2,
  Info,
  CheckCircle2,
  ChevronDown,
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
  ClipboardList
} from 'lucide-react';
import { SnippetsModal } from './SnippetsModal';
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
import { RoleGuard } from '../auth/RoleGuard';
import {
  ChatHeaderAssignmentControls,
  getAgentInitials,
  resolveAssigneeObject,
  TeamAgentOption,
} from './ChatAssignmentControls';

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
}

export const ChatsView: React.FC<ChatsViewProps> = ({
  tenant,
  activeCustomer,
  onSelectCustomer,
  onRefreshWallet,
  onOpenTemplates,
  onOpenCalendar,
  isDarkMode,
}) => {
  const { activeVertical } = useBranch();
  const verticalProfile = getVerticalWhatsAppProfile(activeVertical || tenant?.vertical);
  const isSalonChatWallpaper = verticalProfile.vertical === 'salon';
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
  const [selectedLabel, setSelectedLabel] = useState<string>('all');
  const [availableLabels, setAvailableLabels] = useState<{ name: string; count?: number }[]>([]);
  const [ownershipFilter, setOwnershipFilter] = useState<'all' | 'me' | 'unassigned'>('all');
  const [selectedChannelPhoneId, setSelectedChannelPhoneId] = useState<string>('all');
  const [replyChannelId, setReplyChannelId] = useState<string>('auto');
  const [teamAgents, setTeamAgents] = useState<TeamAgentOption[]>([]);
  const [currentAgent, setCurrentAgent] = useState<TeamAgentOption | null>(null);

  const leadAssignmentEnabled = Boolean(tenant?.settings?.leadAssignmentEnabled);
  const multiNumberEnabled =
    Boolean(tenant?.settings?.multiNumberEnabled) || (tenant?.channels?.length || 0) > 1;
  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [inputText, setInputText] = useState('');
  const [isInternalNote, setIsInternalNote] = useState(false);
  const [isLoadingCustomers, setIsLoadingCustomers] = useState(false);
  const [isLoadingMessages, setIsLoadingMessages] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [showQuickActions, setShowQuickActions] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const [hasMoreCustomers, setHasMoreCustomers] = useState(false);
  const [isLoadingMore, setIsLoadingMore] = useState(false);

  // Modals
  const [isSnippetsOpen, setIsSnippetsOpen] = useState(false);
  const [isButtonsOpen, setIsButtonsOpen] = useState(false);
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
  const moreActionsBtnRef = useRef<HTMLButtonElement>(null);
  const bulkDeleteBtnRef = useRef<HTMLButtonElement>(null);
  const composerTextareaRef = useRef<HTMLTextAreaElement>(null);
  const emojiTriggerRef = useRef<HTMLButtonElement>(null);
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

  const markCustomerAsRead = (cust: Customer) => {
    const eventMs = cust.lastInteraction ? new Date(cust.lastInteraction).getTime() : 0;
    updateChatReadEntry(cust._id, {
      status: 'read',
      seenAt: Math.max(Date.now(), eventMs),
    });
  };

  const markCustomerAsUnread = (cust: Customer) => {
    updateChatReadEntry(cust._id, { status: 'unread' });
  };

  const isCustomerUnread = (cust: Customer): boolean => {
    const key = `${tenant?.id || 'default'}:${cust._id}`;
    const entry = chatReadState[key];
    const lastEventMs = cust.lastInteraction ? new Date(cust.lastInteraction).getTime() : 0;
    if (entry?.status === 'unread') return true;
    if (entry?.status === 'read') {
      return (
        cust.lastMessagePreview?.direction === 'inbound' &&
        lastEventMs > (entry.seenAt || 0)
      );
    }
    return cust.lastMessagePreview?.direction === 'inbound';
  };

  const togglePinCustomer = (custId: string) => {
    setPinnedCustomerIds((prev) => {
      const exists = prev.includes(custId);
      const next = exists ? prev.filter((id) => id !== custId) : [custId, ...prev];
      try {
        window.localStorage.setItem('tharo_pinned_chats', JSON.stringify(next));
      } catch {
        // Ignore storage restrictions
      }
      return next;
    });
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
        customer?: any;
        analytics?: any;
        calls?: any[];
        messages?: Message[];
      }>(`/api/customers/${cust._id}/export${qs}`);

      const thread: Message[] = Array.isArray(dossier?.messages) ? dossier.messages : [];
      const calls: any[] = Array.isArray(dossier?.calls) ? dossier.calls : [];
      const profile = dossier?.customer || cust;
      const cf = (profile?.customFields || {}) as Record<string, any>;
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
                (a: any) =>
                  `[${a.date ? new Date(a.date).toLocaleString('en-IN') : 'N/A'}] ${a.serviceName} · ${a.status}${a.staffName ? ` · Staff: ${a.staffName}` : ''}${a.price ? ` · ₹${a.price}` : ''}`
              ),
              '',
            ]
          : []),
        ...(op?.billing?.recent?.length
          ? [
              `--- RECENT INVOICES & PAYMENTS (${op.billing.recent.length}) ---`,
              ...op.billing.recent.map(
                (inv: any) =>
                  `[${inv.date ? new Date(inv.date).toLocaleString('en-IN') : 'N/A'}] ${inv.invoiceId} · ₹${Number(inv.amount || 0).toLocaleString('en-IN')} · ${inv.status}${inv.paymentMethod ? ` (${inv.paymentMethod})` : ''}${inv.itemsSummary ? ` — ${inv.itemsSummary}` : ''}`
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
      a.download = `${(cust.name || cust.phone || 'chat').replace(/[^a-z0-9_-]+/gi, '_')}_chat_${Date.now()}.txt`;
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
    } catch (err: any) {
      showToast(err.message || 'Failed to delete contact.', 'error');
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
    } catch (err: any) {
      showToast(err.message || 'Failed to clear chat.', 'error');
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
    } catch (err: any) {
      showToast(err.message || 'Failed to update contact block status.', 'error');
    } finally {
      setIsActionLoading(false);
    }
  };

  // Message Interactive Features (Reactions, Reply, Multi-Select, Forward, Touch Swipe)
  const [bubbleMenuMessageId, setBubbleMenuMessageId] = useState<string | null>(null);
  const [reactionPickerMessageId, setReactionPickerMessageId] = useState<string | null>(null);
  const [replyingToMessage, setReplyingToMessage] = useState<Message | null>(null);
  const [isSelectionMode, setIsSelectionMode] = useState<boolean>(false);
  const [selectedMessageIds, setSelectedMessageIds] = useState<string[]>([]);
  const [isContactSelectionMode, setIsContactSelectionMode] = useState<boolean>(false);
  const [selectedCustomerIds, setSelectedCustomerIds] = useState<string[]>([]);
  const [isExportingSelectedContacts, setIsExportingSelectedContacts] = useState<boolean>(false);
  const [isExportMenuOpen, setIsExportMenuOpen] = useState<boolean>(false);
  const exportMenuBtnRef = useRef<HTMLButtonElement>(null);
  const [groups, setGroups] = useState<WhatsAppGroup[]>([]);
  const [activeGroup, setActiveGroup] = useState<WhatsAppGroup | null>(null);
  const [groupMessages, setGroupMessages] = useState<Message[]>([]);
  const [isLoadingGroups, setIsLoadingGroups] = useState<boolean>(false);
  const [isLoadingGroupMessages, setIsLoadingGroupMessages] = useState<boolean>(false);
  const [isCreateGroupOpen, setIsCreateGroupOpen] = useState<boolean>(false);
  const [isGroupDrawerOpen, setIsGroupDrawerOpen] = useState<boolean>(false);
  const [isGroupSummaryOpen, setIsGroupSummaryOpen] = useState<boolean>(false);
  const [groupSummaryDays, setGroupSummaryDays] = useState<'1' | '7' | '30'>('7');
  const [isLoadingGroupSummary, setIsLoadingGroupSummary] = useState<boolean>(false);
  const [groupSummaryData, setGroupSummaryData] = useState<{
    overview?: string;
    topics?: Array<{ title: string; summary: string }>;
    actionItems?: string[];
    activeParticipants?: Array<{ name: string; phone?: string; messageCount: number }>;
    messageCount?: number;
    timeframeDays?: number;
  } | null>(null);
  const groupSummaryBtnRef = useRef<HTMLButtonElement>(null);
  const [groupInputText, setGroupInputText] = useState<string>('');
  const [isSendingGroupMsg, setIsSendingGroupMsg] = useState<boolean>(false);
  const activeGroupIdRef = useRef<string | null>(null);
  const [forwardingMessages, setForwardingMessages] = useState<Message[] | null>(null);
  const [isForwardingLoading, setIsForwardingLoading] = useState<boolean>(false);
  const [highlightedMessageId, setHighlightedMessageId] = useState<string | null>(null);
  const [expandedCallTranscriptIds, setExpandedCallTranscriptIds] = useState<Record<string, boolean>>({});

  // Touch Swipe & Long-Press State (Mobile phone browser swipe-to-reply & touch-and-hold reaction)
  const [swipingMessageId, setSwipingMessageId] = useState<string | null>(null);
  const [swipeDistance, setSwipeDistance] = useState<number>(0);
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);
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
  useEffect(() => {
    setReplyingToMessage(null);
    setIsSelectionMode(false);
    setSelectedMessageIds([]);
    setBubbleMenuMessageId(null);
    setReactionPickerMessageId(null);
    if (activeCustomer) {
      markCustomerAsRead(activeCustomer);
    }
  }, [activeCustomer?._id]);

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
        isBulkDeleteMsgsOpen ||
        forwardingMessages !== null ||
        isSnippetsOpen ||
        isButtonsOpen ||
        isFlowsOpen ||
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
    forwardingMessages,
    isSnippetsOpen,
    isButtonsOpen,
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

  const handleSetReply = (m: Message) => {
    setReplyingToMessage(m);
    setTimeout(() => {
      const textarea = document.querySelector('textarea') as HTMLTextAreaElement;
      if (textarea) textarea.focus();
    }, 100);
  };

  const scrollToQuotedMessage = (messageId?: string) => {
    if (!messageId) return;
    const el = document.getElementById(`msg-${messageId}`);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      setHighlightedMessageId(messageId);
      setTimeout(() => {
        setHighlightedMessageId(null);
      }, 1800);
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
    } catch (err: any) {
      // Revert optimistic update
      setMessages(prev => prev.map(item => item._id === messageId ? { ...item, agentReaction: currentReaction } : item));
      showToast(err.message || 'Failed to send reaction.', 'error');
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
    } catch (err: any) {
      showToast(err.message || 'Failed to delete message.', 'error');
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
    a.download = `${safeName}_selected_messages_${Date.now()}.csv`;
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
              customer?: any;
              analytics?: any;
              calls?: any[];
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
        const cf = (profile?.customFields || {}) as Record<string, any>;
        const callSummaryText = calls
          .map((call: any) => {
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
          profile?.createdAt ? new Date(profile.createdAt).toISOString() : '',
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
      a.download = `selected_contacts_export_${Date.now()}.csv`;
      a.click();
      window.URL.revokeObjectURL(url);

      showToast(`Exported ${dossiers.length} selected contact(s) with full summaries & chats.`);
      setIsContactSelectionMode(false);
      setSelectedCustomerIds([]);
    } catch (err: any) {
      showToast(err?.message || 'Failed to export selected contacts.', 'error');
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
    } catch (err: any) {
      showToast(err.message || 'Failed to delete messages.', 'error');
    } finally {
      setIsActionLoading(false);
    }
  };

  const handleForwardToCustomer = async (targetCustomer: Customer) => {
    if (!forwardingMessages || forwardingMessages.length === 0 || !tenant) return;
    setIsForwardingLoading(true);
    try {
      for (const msg of forwardingMessages) {
        await apiClient('/api/messages/send', {
          method: 'POST',
          body: JSON.stringify({
            tenantId: tenant.id,
            customerId: targetCustomer._id,
            to: targetCustomer.phone,
            customText: msg.content
          })
        });
      }
      showToast(`Forwarded to ${targetCustomer.name || targetCustomer.phone}.`);
      setForwardingMessages(null);
      setIsSelectionMode(false);
      setSelectedMessageIds([]);
    } catch (err: any) {
      showToast(err.message || 'Failed to forward message.', 'error');
    } finally {
      setIsForwardingLoading(false);
    }
  };

  const handleTouchStart = (e: React.TouchEvent, msgId: string) => {
    if (isSelectionMode) return;
    const touch = e.touches[0];
    touchStartRef.current = {
      x: touch.clientX,
      y: touch.clientY
    };
    setSwipingMessageId(msgId);
    setSwipeDistance(0);

    // Long-press timer (420ms): native mobile WhatsApp gesture to react
    if (longPressTimeoutRef.current) clearTimeout(longPressTimeoutRef.current);
    longPressTimeoutRef.current = setTimeout(() => {
      if (typeof navigator !== 'undefined' && navigator.vibrate) {
        try { navigator.vibrate(20); } catch { }
      }
      setReactionPickerMessageId(msgId);
      setBubbleMenuMessageId(null);
      setSwipingMessageId(null);
      setSwipeDistance(0);
    }, 420);
  };

  const handleTouchMove = (e: React.TouchEvent, msgId: string, isOutbound: boolean) => {
    if (!touchStartRef.current || swipingMessageId !== msgId || isSelectionMode) return;
    const touch = e.touches[0];
    const deltaX = touch.clientX - touchStartRef.current.x;
    const deltaY = touch.clientY - touchStartRef.current.y;

    // Movement beyond small deadzone cancels long-press
    if (Math.abs(deltaX) > 8 || Math.abs(deltaY) > 8) {
      if (longPressTimeoutRef.current) {
        clearTimeout(longPressTimeoutRef.current);
        longPressTimeoutRef.current = null;
      }
    }

    // Horizontal swipe-to-reply detection
    if (Math.abs(deltaX) > Math.abs(deltaY)) {
      // For inbound: swipe right (deltaX > 0). For outbound: swipe left (-deltaX > 0)
      const effectiveDelta = isOutbound ? -deltaX : deltaX;
      if (effectiveDelta > 0) {
        const distance = Math.min(effectiveDelta * 0.75, 70);
        setSwipeDistance(distance);
      }
    }
  };

  const handleTouchEnd = (m: Message) => {
    if (longPressTimeoutRef.current) {
      clearTimeout(longPressTimeoutRef.current);
      longPressTimeoutRef.current = null;
    }
    // 35px threshold for reliable swipe-to-reply on mobile touchscreens
    if (swipeDistance > 35 && !isSelectionMode) {
      if (typeof navigator !== 'undefined' && navigator.vibrate) {
        try { navigator.vibrate(15); } catch { }
      }
      handleSetReply(m);
    }
    setSwipingMessageId(null);
    setSwipeDistance(0);
    touchStartRef.current = null;
  };

  const handleTouchCancel = () => {
    if (longPressTimeoutRef.current) {
      clearTimeout(longPressTimeoutRef.current);
      longPressTimeoutRef.current = null;
    }
    setSwipingMessageId(null);
    setSwipeDistance(0);
    touchStartRef.current = null;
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
    setIsEmojiPickerOpen(false);
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      shouldSendOnStopRef.current = false;
      try {
        mediaRecorderRef.current.stop();
      } catch {
        // Ignore
      }
    }
    releaseVoiceRecorderResources();
    setIsRecordingVoice(false);
    setRecordingSeconds(0);

    const custId = activeCustomer?._id;
    if (!custId) {
      setInputText('');
      return;
    }
    try {
      const saved = sessionStorage.getItem(`draft_${custId}`);
      setInputText(saved || '');
    } catch {
      // Safe fallback
    }
  }, [activeCustomer?._id]);

  const handleInputChange = (val: string) => {
    setInputText(val);
    const custId = activeCustomer?._id;
    if (custId) {
      try {
        if (val.trim()) {
          sessionStorage.setItem(`draft_${custId}`, val);
        } else {
          sessionStorage.removeItem(`draft_${custId}`);
        }
      } catch {
        // Safe fallback
      }
    }
  };

  // Debounce search input
  const handleSearchChange = (val: string) => {
    setSearchQuery(val);
    if (searchDebounceRef.current) clearTimeout(searchDebounceRef.current);
    searchDebounceRef.current = setTimeout(() => setDebouncedSearch(val), 300);
  };

  const handleExportCsv = async () => {
    try {
      const res = await apiClient<string>('/api/customers/export/csv');
      const csvContent = typeof res === 'string' ? res : (res as any)?.csvContent || '';
      const blob = new Blob([csvContent], { type: 'text/csv' });
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `customers_${Date.now()}.csv`;
      a.click();
      window.URL.revokeObjectURL(url);
    } catch (err: any) {
      console.error('Failed to export CSV:', err);
    }
  };

  // Fetch customers list with cursor/page pagination
  const fetchCustomers = async (pageToFetch = 1) => {
    if (!tenant) return;
    if (pageToFetch === 1) {
      setIsLoadingCustomers(true);
    } else {
      setIsLoadingMore(true);
    }

    try {
      let url = `/api/customers?tenantId=${tenant.id}&page=${pageToFetch}&limit=100`;
      if (selectedQueue === 'urgent') {
        url += `&queue=urgent`;
      } else if (selectedQueue === 'sla') {
        url += `&slaBreached=true`;
      } else if (selectedQueue === 'resolved') {
        url += `&status=resolved`;
      } else {
        url += `&status=open`;
      }
      if (debouncedSearch.trim()) {
        url += `&search=${encodeURIComponent(debouncedSearch.trim())}`;
      }
      if (selectedLabel && selectedLabel !== 'all') {
        url += `&tag=${encodeURIComponent(selectedLabel)}`;
      }
      if (leadAssignmentEnabled && ownershipFilter !== 'all') {
        url += `&assignedTo=${encodeURIComponent(ownershipFilter)}`;
      }
      if (multiNumberEnabled && selectedChannelPhoneId !== 'all') {
        url += `&channelPhoneNumberId=${encodeURIComponent(selectedChannelPhoneId)}`;
      }

      const res = await apiClient(url);
      const newItems: Customer[] = res.customers || [];
      const total = res.total || 0;

      if (pageToFetch === 1) {
        setCustomers(newItems);
        setCurrentPage(1);
        // Only auto-select the first conversation on initial desktop load — never override an explicit Close Chat
        if (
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

      setHasMoreCustomers(pageToFetch * 50 < total);
    } catch (err: any) {
      showToast(err?.message || 'Unable to load conversations', 'error');
    } finally {
      setIsLoadingCustomers(false);
      setIsLoadingMore(false);
    }
  };

  // Fetch active conversation messages
  const fetchMessages = async (custId: string) => {
    setIsLoadingMessages(true);
    try {
      const url = tenant ? `/api/customers/${custId}/messages?tenantId=${tenant.id}` : `/api/customers/${custId}/messages`;
      const res = await apiClient(url);
      setMessages(res.messages || []);
    } catch (err: any) {
      const msg = err?.message || 'Unable to load messages';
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
      const res = await apiClient(`/api/customers/tags?tenantId=${tenant.id}`);
      const raw = res.tags || [];
      setAvailableLabels(raw.map((t: any) => typeof t === 'string' ? { name: t } : { name: t.name || String(t), count: t.count }));
    } catch {
      setAvailableLabels([]);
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
    }
  };

  const handleAssignAgent = async (agentId: string | null, chatQueue?: string) => {
    if (!activeCustomer || !tenant) return;
    try {
      const res = await apiClient<{
        assignedTo?: any;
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
        collaborators?: any[];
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

  useTenantRealtimeEvents(tenant?.id);

  useEffect(() => {
    fetchCustomers();
    fetchTemplates();
    fetchLabels();
    fetchAgentsDirectory();

    const handleSync = () => {
      fetchCustomers();
      fetchTemplates();
      fetchLabels();
      fetchAgentsDirectory();
      if (activeCustomerIdRef.current) {
        fetchMessages(activeCustomerIdRef.current);
      }
    };
    window.addEventListener('tharo:metadata_updated', handleSync);
    window.addEventListener('tharo:vertical_changed', handleSync);
    return () => {
      window.removeEventListener('tharo:metadata_updated', handleSync);
      window.removeEventListener('tharo:vertical_changed', handleSync);
    };
  }, [tenant, selectedQueue, selectedLabel, debouncedSearch, ownershipFilter, selectedChannelPhoneId]);

  // Live SSE synchronization with role-based visibility scoping
  useEffect(() => {
    const canSeeRealtimeCustomer = (payloadCustomer: any): boolean => {
      if (!currentAgent) return true;
      if (currentAgent.role === 'SUPER_ADMIN' || currentAgent.role === 'TENANT_ADMIN') return true;
      const mode =
        currentAgent.chatVisibilityOverride && currentAgent.chatVisibilityOverride !== 'inherit'
          ? currentAgent.chatVisibilityOverride
          : tenant?.settings?.chatVisibilityMode || 'all_team';
      if (mode === 'all_team') return true;

      const meId = String(currentAgent.id || currentAgent._id || '');
      const assignedId =
        typeof payloadCustomer?.assignedTo === 'object'
          ? String(payloadCustomer?.assignedTo?._id || payloadCustomer?.assignedTo?.id || '')
          : String(payloadCustomer?.assignedTo || '');
      const isCollab = Array.isArray(payloadCustomer?.collaborators)
        ? payloadCustomer.collaborators.some((c: any) => String(c?._id || c?.id || c) === meId)
        : false;

      if (mode === 'assigned_and_collaborating') {
        return assignedId === meId || isCollab;
      }
      if (mode === 'assigned_and_unassigned') {
        return !assignedId || assignedId === meId || isCollab;
      }
      if (mode === 'channel_only') {
        const boundChannel = (tenant?.channels || []).find(
          (ch) =>
            ch.channelId === currentAgent.assignedChannelId ||
            ch.phoneNumberId === currentAgent.assignedChannelId ||
            ch.assignedAgentId === meId
        );
        if (boundChannel?.phoneNumberId && payloadCustomer?.lastChannelPhoneNumberId === boundChannel.phoneNumberId) {
          return true;
        }
        return assignedId === meId || isCollab;
      }
      return true;
    };

    const onRealtime = (ev: Event) => {
      const detail = (ev as CustomEvent<{ eventName?: string; data?: any }>).detail;
      if (!detail?.eventName) return;
      const { eventName, data } = detail;

      if (eventName === 'customer:assigned') {
        const targetId = String(data?.customerId || '');
        if (!targetId) return;
        setCustomers((prev) =>
          prev.map((c) =>
            c._id === targetId
              ? { ...c, assignedTo: data.assignedTo ?? null, chatQueue: data.chatQueue || c.chatQueue }
              : c
          )
        );
        if (activeCustomerIdRef.current === targetId && activeCustomer) {
          onSelectCustomer({
            ...activeCustomer,
            assignedTo: data.assignedTo ?? null,
            chatQueue: data.chatQueue || activeCustomer.chatQueue,
          });
        }
        return;
      }

      if (eventName === 'message:new') {
        const incomingMsg = data?.message;
        const payloadCust = data?.customer;
        const custId = String(payloadCust?.id || payloadCust?._id || incomingMsg?.customerId || '');
        if (!custId || !canSeeRealtimeCustomer(payloadCust)) return;

        if (activeCustomerIdRef.current === custId && incomingMsg?._id) {
          setMessages((prev) =>
            prev.some((m) => m._id === incomingMsg._id) ? prev : [...prev, incomingMsg]
          );
        }
        fetchCustomers();
      }
    };

    window.addEventListener('tharo:realtime', onRealtime);
    return () => window.removeEventListener('tharo:realtime', onRealtime);
  }, [currentAgent, tenant, activeCustomer]);

  const fetchGroups = async () => {
    if (!tenant) return;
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
    } catch (err: any) {
      setGroupInputText(text);
      showToast(err?.message || 'Failed to send group message.', 'error');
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
    } catch (err: any) {
      showToast(err?.message || 'Could not remove group.', 'error');
    }
  };

  useEffect(() => {
    fetchGroups();
  }, [tenant?.id, debouncedSearch]);

  useEffect(() => {
    activeGroupIdRef.current = activeGroup?._id || null;
    if (activeGroup) {
      fetchGroupMessages(activeGroup._id);
      setIsGroupSummaryOpen(false);
      setGroupSummaryData(null);
    } else {
      setGroupMessages([]);
      setIsGroupDrawerOpen(false);
      setIsGroupSummaryOpen(false);
      setGroupSummaryData(null);
    }
  }, [activeGroup?._id]);

  const fetchGroupAiSummary = async (groupId: string, days: string = groupSummaryDays) => {
    if (!tenant) return;
    setIsLoadingGroupSummary(true);
    try {
      const res = await apiClient<any>(
        `/api/groups/${groupId}/ai-summary?tenantId=${tenant.id}&days=${encodeURIComponent(days)}`
      );
      setGroupSummaryData(res || null);
    } catch (err: any) {
      showToast(err?.message || 'Could not generate group AI summary.', 'error');
    } finally {
      setIsLoadingGroupSummary(false);
    }
  };

  useEffect(() => {
    activeCustomerIdRef.current = activeCustomer?._id || null;
    if (activeCustomer) {
      setActiveGroup(null);
      didUserCloseChatRef.current = false;
      fetchMessages(activeCustomer._id);
      setIsInternalNote(false); // Reset note mode when switching customers
      setReplyChannelId('auto');
      setSendError(null);
    } else {
      setMessages([]);
    }
  }, [activeCustomer?._id]);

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
  }, [activeCustomer?._id]);

  const messagesContainerRef = useRef<HTMLDivElement>(null);

  const scrollToBottom = (behavior: ScrollBehavior = 'smooth') => {
    if (messagesContainerRef.current) {
      messagesContainerRef.current.scrollTo({
        top: messagesContainerRef.current.scrollHeight,
        behavior
      });
    }
    if (messagesEndRef.current) {
      messagesEndRef.current.scrollIntoView({ behavior, block: 'end' });
    }
  };

  useEffect(() => {
    // Scroll only the message container, never the window
    scrollToBottom('auto');
  }, [messages]);

  // Keep chat pinned to bottom when mobile keyboard opens or visualViewport changes
  useEffect(() => {
    if (typeof window === 'undefined') return;

    const handleViewportChange = () => {
      scrollToBottom('auto');
      setTimeout(() => scrollToBottom('smooth'), 120);
      setTimeout(() => scrollToBottom('smooth'), 300);
    };

    window.visualViewport?.addEventListener('resize', handleViewportChange);
    window.visualViewport?.addEventListener('scroll', handleViewportChange);
    window.addEventListener('resize', handleViewportChange);

    return () => {
      window.visualViewport?.removeEventListener('resize', handleViewportChange);
      window.visualViewport?.removeEventListener('scroll', handleViewportChange);
      window.removeEventListener('resize', handleViewportChange);
    };
  }, []);

  // Compute 24-hour window status
  const get24HourStatus = () => {
    if (!activeCustomer || !activeCustomer.lastMessageReceivedAt) {
      return { isOpen: false, text: '24h Window Closed: Template Required', hoursLeft: 0 };
    }
    const lastReceived = new Date(activeCustomer.lastMessageReceivedAt).getTime();
    const now = Date.now();
    const diffHours = (now - lastReceived) / (1000 * 60 * 60);

    if (diffHours < 24) {
      const remaining = Math.max(0, Math.floor(24 - diffHours));
      return {
        isOpen: true,
        text: `24h Window Active (${remaining}h remaining)`,
        hoursLeft: remaining,
      };
    } else {
      return { isOpen: false, text: '24h Window Expired: Template Required', hoursLeft: 0 };
    }
  };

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

  const handleSendMessage = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!tenant || !activeCustomer || !inputText.trim() || isSending) return;

    setIsSending(true);
    setSendError(null);
    const content = inputText.trim();
    const currentReply = replyingToMessage;
    setInputText('');
    setReplyingToMessage(null);

    const replyPayload = currentReply ? {
      messageId: currentReply._id,
      content: currentReply.content,
      senderName: currentReply.direction === 'outbound' ? 'You' : (activeCustomer.name || activeCustomer.phone),
      direction: currentReply.direction
    } : undefined;

    try {
      if (isInternalNote) {
        // Post internal note
        await apiClient(`/api/customers/${activeCustomer._id}/notes?tenantId=${tenant.id}`, {
          method: 'POST',
          body: JSON.stringify({
            content,
            note: content,
            tenantId: tenant.id,
            replyTo: replyPayload
          }),
        });
      } else {
        // Send WhatsApp outbound message
        await apiClient('/api/messages/send', {
          method: 'POST',
          body: JSON.stringify({
            tenantId: tenant.id,
            customerId: activeCustomer._id,
            to: activeCustomer.phone,
            ...(multiNumberEnabled && replyChannelId !== 'auto'
              ? { channelId: replyChannelId }
              : {}),
            customText: content,
            replyTo: replyPayload,
            replyToMessageId: currentReply?._id
          }),
        });
        onRefreshWallet();
        emitWorkspaceAction('message_sent', {
          targetName: activeCustomer.name || activeCustomer.phone,
        });
      }

      const custId = activeCustomer._id;
      if (custId) {
        try {
          sessionStorage.removeItem(`draft_${custId}`);
        } catch {
          // Safe fallback
        }
      }

      await fetchMessages(activeCustomer._id);
      await fetchCustomers();
    } catch (err: any) {
      setSendError(err.message || 'Failed to send message.');
      setInputText(content); // Restore so user doesn't lose their message
      const custId = activeCustomer._id;
      if (custId) {
        try {
          sessionStorage.setItem(`draft_${custId}`, content);
        } catch {
          // Safe fallback
        }
      }
    } finally {
      setIsSending(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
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
      recordingStartedAtRef.current = Date.now();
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
        if (multiNumberEnabled && replyChannelId !== 'auto') {
          formData.append('channelId', replyChannelId);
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
        } catch (err: any) {
          setSendError(err.message || 'Failed to send voice message.');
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
    } catch (err: any) {
      releaseVoiceRecorderResources();
      setIsRecordingVoice(false);
      setRecordingSeconds(0);
      setSendError(
        err?.name === 'NotAllowedError'
          ? 'Microphone permission was denied. Enable mic access to record voice notes.'
          : err?.message || 'Unable to start voice recording.'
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
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute -top-2.5 -right-2.5 -bottom-3 -left-3.5 rounded-[34px] z-0 ${
          isDark ? styles.trayGlassDark : styles.trayGlassLight
        }`}
      />

      {/* ── COLUMN 1: LIQUID GLASS QUEUES & CONVERSATION SIDEBAR ── */}
      <div
        className={`relative z-10 w-full md:w-[320px] lg:w-[364px] flex flex-col h-full shrink-0 ${
          isDark ? styles.sidebarGlassDark : styles.sidebarGlassLight
        } ${activeCustomer || activeGroup ? 'hidden md:flex' : 'flex'}`}
      >
        {/* Streamlined Search, Labels & Full-Width Concentric Queue Segmented Control */}
        <div className="p-3 border-b border-slate-200/60 dark:border-white/10 space-y-2.5 shrink-0">
          {/* Row 1: Optical Search + Portaled Labels Picker + CSV Export */}
          <div className="flex items-center gap-1.5 min-w-0">
            <div className="group/search relative flex-1 min-w-0 h-8 rounded-xl salon-tahoe-search-well flex items-center transition-all">
              <Search className="w-3.5 h-3.5 text-slate-400 group-hover/search:text-slate-600 group-focus-within/search:text-slate-700 dark:text-zinc-400 dark:group-focus-within/search:text-zinc-200 absolute left-2.5 pointer-events-none transition-colors" />
              <input
                type="text"
                placeholder={`Search ${verticalProfile.contactNoun.toLowerCase()}s`}
                value={searchQuery}
                onChange={(e) => handleSearchChange(e.target.value)}
                className={`w-full h-full pl-8 ${
                  searchQuery ? 'pr-7' : 'pr-2.5'
                } rounded-xl bg-transparent border-0 text-xs font-medium text-slate-800 dark:text-zinc-100 placeholder:font-normal placeholder:text-slate-400/95 dark:placeholder:text-zinc-400/80 focus:outline-none`}
              />
              {searchQuery && (
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => handleSearchChange('')}
                  aria-label="Clear search"
                  className="w-4 h-4 rounded-full bg-slate-300/75 hover:bg-slate-400/90 dark:bg-white/16 dark:hover:bg-white/28 text-slate-700 dark:text-zinc-200 inline-flex items-center justify-center absolute right-2 cursor-pointer transition-colors"
                >
                  <X className="w-2.5 h-2.5 stroke-[2.5]" />
                </button>
              )}
            </div>

            {availableLabels.length > 0 && (
              <div className="shrink-0 max-w-[118px] sm:max-w-[128px]">
                <SalonSelect
                  value={selectedLabel}
                  onValueChange={(next) => setSelectedLabel(next)}
                  aria-label="Filter chats by label"
                  className="h-8 px-2.5 rounded-xl bg-slate-100/85 hover:bg-slate-100 dark:bg-white/[0.08] dark:hover:bg-white/[0.12] border border-slate-200/80 dark:border-white/[0.12] text-[11.5px] font-medium text-slate-700 dark:text-zinc-200"
                >
                  <option value="all">All Labels</option>
                  {availableLabels.map((lbl) => (
                    <option key={lbl.name} value={lbl.name}>
                      {lbl.name}
                    </option>
                  ))}
                </SalonSelect>
              </div>
            )}

            {!isContactSelectionMode && (
              <>
                <button
                  type="button"
                  onClick={() => setIsCreateGroupOpen(true)}
                  data-tahoe-tooltip="New WhatsApp Group"
                  aria-label="New WhatsApp Group"
                  className="w-8 h-8 rounded-xl inline-flex items-center justify-center border bg-slate-100/85 hover:bg-slate-200/80 dark:bg-white/[0.08] dark:hover:bg-white/[0.13] border-slate-200/80 dark:border-white/[0.12] text-slate-600 dark:text-zinc-300 hover:text-[#008069] dark:hover:text-emerald-400 cursor-pointer shrink-0 transition-colors"
                >
                  <Users className="w-4 h-4" />
                </button>

                <button
                  ref={exportMenuBtnRef}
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
                  anchorEl={exportMenuBtnRef.current}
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

              <div className="flex items-center gap-1.5 shrink-0">
                {selectedCustomerIds.length >= 1 && selectedCustomerIds.length <= 8 && (
                  <button
                    type="button"
                    onClick={() => setIsCreateGroupOpen(true)}
                    data-tahoe-tooltip="Create WhatsApp group from selected"
                    className="h-7 px-2 rounded-lg bg-white/85 hover:bg-white dark:bg-white/10 dark:hover:bg-white/20 text-slate-800 dark:text-zinc-100 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer shrink-0 transition"
                  >
                    <Users className="w-3 h-3 text-[#008069] dark:text-emerald-400" />
                    <span>Group</span>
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
            </div>
          ) : (
            <div className="space-y-1.5">
              <SalonSegmentedControl
                layoutId="chats-queue-segment"
                ariaLabel="Chat queues"
                compact={false}
                equalWidth={true}
                className="w-full"
                buttonClassName="px-1 text-[10.5px] sm:text-[11px]"
                value={selectedQueue}
                onChange={(val) => setSelectedQueue(val)}
                options={[
                  { value: 'all', label: `All (${customers.length})` },
                  { value: 'groups', label: `Groups (${groups.length})` },
                  { value: 'urgent', label: 'Urgent' },
                  { value: 'sla', label: 'SLA' },
                  { value: 'resolved', label: 'Resolved' },
                ]}
              />

              {selectedQueue !== 'groups' && (leadAssignmentEnabled || multiNumberEnabled) && (
                <div className="flex items-center gap-1.5 flex-wrap pt-0.5">
                  {leadAssignmentEnabled && (
                    <SalonSegmentedControl
                      layoutId="chats-ownership-segment"
                      ariaLabel="Lead ownership filter"
                      compact={false}
                      equalWidth={false}
                      buttonClassName="px-2 text-[11px]"
                      value={ownershipFilter}
                      onChange={(val) => setOwnershipFilter(val as 'all' | 'me' | 'unassigned')}
                      options={[
                        { value: 'all', label: 'All Owners' },
                        { value: 'me', label: 'Mine' },
                        { value: 'unassigned', label: 'Unassigned' },
                      ]}
                    />
                  )}

                  {multiNumberEnabled && (
                    <div className="flex-1 min-w-[120px]">
                      <SalonSelect
                        aria-label="Filter chats by WhatsApp number"
                        value={selectedChannelPhoneId}
                        onValueChange={(val) => setSelectedChannelPhoneId(val)}
                        className="w-full min-h-[32px] h-8 px-2.5 rounded-xl text-[11px] font-semibold bg-white/80 dark:bg-white/[0.06] border border-slate-200/75 dark:border-white/10 text-slate-700 dark:text-zinc-200"
                      >
                        <option value="all">All Lines</option>
                        {(tenant?.channels || []).map((ch) => (
                          <option key={ch.channelId} value={ch.phoneNumberId || ch.channelId}>
                            {ch.label} ({ch.connectionMode === 'coex' ? 'CoEx' : 'Cloud'})
                          </option>
                        ))}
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
          className={`flex-1 px-2 py-2 space-y-0.5 ${styles.scrollViewport}`}
        >
          {selectedQueue === 'groups' ? (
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
            <div className="p-8 text-center text-xs text-slate-400 dark:text-zinc-500">
              No conversations in this queue
            </div>
          ) : (
            [...customers]
              .sort((a, b) => {
                const aPin = pinnedCustomerIds.includes(a._id) ? 0 : 1;
                const bPin = pinnedCustomerIds.includes(b._id) ? 0 : 1;
                return aPin - bPin;
              })
              .map((c) => {
                const isSelected = activeCustomer?._id === c._id;
                const isContactChecked = selectedCustomerIds.includes(c._id);
                const isMenuOpen = rowMenuState?.customer._id === c._id;
                const isPinned = pinnedCustomerIds.includes(c._id);
                const initial = (c.name || c.phone || 'C').charAt(0).toUpperCase();
                const hasUnread = isCustomerUnread(c);
                const isOutboundPreview =
                  Boolean(c.lastMessagePreview?.content) &&
                  c.lastMessagePreview?.direction === 'outbound';
                const preview = c.lastMessagePreview?.content
                  ? c.lastMessagePreview.content.replace(/\n/g, ' ').slice(0, 56) +
                    (c.lastMessagePreview.content.length > 56 ? '…' : '')
                  : null;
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
                          {c.name || c.phone}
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
                              aria-label={`Chat options for ${c.name || c.phone}`}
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
                                  : 'w-5 opacity-85 sm:w-0 sm:opacity-0 sm:border-0 sm:overflow-hidden sm:group-hover:w-5 sm:group-hover:opacity-100 sm:group-hover:border'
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
                            {preview ?? c.phone}
                          </span>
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
                          {multiNumberEnabled && c.channelLabel && (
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
          className={`flex-1 flex flex-col h-full relative min-w-0 z-10 overflow-hidden ${
            isSalonChatWallpaper
              ? isDark
                ? styles.chatCanvasSalonDark
                : styles.chatCanvasSalonLight
              : isDark
              ? styles.chatCanvasDark
              : styles.chatCanvasLight
          } ${activeCustomer ? 'flex w-full' : 'hidden md:flex'}`}
        >
          {/* Floating Specular Liquid Glass Thread Header (Overlaying scroll viewport) */}
          <div
            className={`absolute top-0 inset-x-0 z-20 h-[56px] px-3 md:px-4 flex items-center justify-between shrink-0 select-none ${
              isDark ? styles.floatingHeaderDark : styles.floatingHeaderLight
            }`}
          >
            {/* Customer Info & Mobile Back Button */}
            <div className="flex items-center gap-2.5 min-w-0">
              <button
                type="button"
                onClick={() => onSelectCustomer(null)}
                className={`md:hidden p-1.5 -ml-1 rounded-full transition shrink-0 cursor-pointer ${
                  isDark ? styles.specularPillDark : styles.specularPillLight
                } text-slate-600 dark:text-slate-300`}
                aria-label="Back to contacts"
                title="Back to contacts"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>

              <div
                onClick={() => setIsDrawerOpen(true)}
                className="flex items-center gap-2.5 min-w-0 cursor-pointer hover:opacity-90 transition"
                title={`View ${verticalProfile.contactNoun.toLowerCase()} details`}
              >
                <div className="w-9 h-9 rounded-full bg-[#008069] text-white flex items-center justify-center font-semibold text-xs shrink-0 shadow-xs">
                  {(activeCustomer.name || activeCustomer.phone || 'C').charAt(0).toUpperCase()}
                </div>
                <div className="min-w-0">
                  <div className="text-xs md:text-sm font-semibold text-slate-950 dark:text-white flex items-center gap-2 truncate">
                    <span className="truncate">{activeCustomer.name || activeCustomer.phone}</span>
                    <span className="text-[11px] font-normal text-slate-500 dark:text-slate-400 tabular-nums hidden sm:inline">
                      {activeCustomer.phone}
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 font-medium truncate flex items-center gap-2">
                    <span>{windowStatus.text}</span>
                    {multiNumberEnabled && activeCustomer.channelLabel && (
                      <span className="px-1.5 py-0.5 rounded-md bg-teal-500/10 text-teal-700 dark:text-teal-300 text-[10.5px] font-semibold">
                        Line: {activeCustomer.channelLabel}
                      </span>
                    )}
                    {activeCustomer.optOut && (
                      <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-rose-600 dark:text-rose-400">
                        <Ban className="w-3 h-3" />
                        <span>Blocked</span>
                      </span>
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* Action Bar (Specular Glass Pills & Lenses) */}
            <div className="flex items-center gap-1.5 shrink-0">
              {leadAssignmentEnabled && (
                <ChatHeaderAssignmentControls
                  customer={activeCustomer}
                  agents={teamAgents}
                  isDark={isDark}
                  pillClassLight={styles.specularPillLight}
                  pillClassDark={styles.specularPillDark}
                  onAssign={handleAssignAgent}
                  onSaveCollaborators={handleSaveCollaborators}
                />
              )}
              <button
                type="button"
                onClick={() => setSelectedCallCustomer(activeCustomer)}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold text-[#008069] dark:text-emerald-400 transition cursor-pointer ${
                  isDark ? styles.specularPillDark : styles.specularPillLight
                }`}
                title="Call Customer (Twilio Voice or WhatsApp)"
              >
                <Phone className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Call</span>
              </button>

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

              {/* 3-Dot Options Dropdown */}
              <div className="relative">
                <button
                  ref={moreActionsBtnRef}
                  type="button"
                  onClick={() => setIsActionMenuOpen(!isActionMenuOpen)}
                  className={`w-8 h-8 rounded-full flex items-center justify-center transition cursor-pointer ${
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
                  anchorEl={moreActionsBtnRef.current}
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

          {/* Message Stream with Dynamic Scroll Edge Fade */}
          <div
            ref={messagesContainerRef}
            onClick={(e) => {
              if (!isSelectionMode) return;
              if (!(e.target as HTMLElement)?.closest('.msg-selection-keep')) {
                setIsSelectionMode(false);
                setSelectedMessageIds([]);
              }
            }}
            onScroll={(e) => {
              const el = e.currentTarget;
              setMsgScrollTop(el.scrollTop > 8);
              setMsgScrollBottom(el.scrollHeight - el.scrollTop - el.clientHeight > 8);
            }}
            data-scroll-top={msgScrollTop}
            data-scroll-bottom={msgScrollBottom}
            className={`relative z-10 flex-1 px-4 sm:px-6 pt-[72px] pb-[92px] space-y-2.5 ${styles.scrollViewport}`}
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
                            <p className="text-slate-800 dark:text-slate-200 whitespace-pre-wrap">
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
                              {m.interactiveData.recordingUrl && (
                                <a
                                  href={m.interactiveData.recordingUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 font-medium text-slate-600 dark:text-slate-300 hover:underline"
                                >
                                  <Volume2 className="w-3 h-3" />
                                  <span>Recording</span>
                                </a>
                              )}
                            </div>
                          )}

                          {expandedCallTranscriptIds[m._id] &&
                            (m.interactiveData.transcript || m.transcription) && (
                              <pre className="whitespace-pre-wrap font-sans text-[11px] leading-relaxed p-2.5 rounded-lg bg-slate-50 dark:bg-black/30 border border-slate-200/70 dark:border-white/10 text-slate-700 dark:text-slate-300">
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
                          <p className="text-amber-950 dark:text-amber-100 whitespace-pre-wrap">{m.content}</p>
                        </div>
                      )
                    ) : (
                      <div
                        id={`msg-${m._id}`}
                        className={`flex items-center gap-1.5 group relative transition-colors duration-150 ${
                          isOutbound ? 'justify-end' : 'justify-start'
                        } ${
                          selectedMessageIds.includes(m._id)
                            ? 'bg-[#008069]/10 dark:bg-emerald-500/15 -mx-4 px-4 py-1.5 rounded-xl'
                            : ''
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

                        {/* Stationary Reaction Picker Trigger */}
                        {!isSelectionMode && (
                          <div className={`relative flex items-center shrink-0 ${isOutbound ? 'order-first' : 'order-last'}`}>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setBubbleMenuMessageId(null);
                                setReactionPickerMessageId(reactionPickerMessageId === m._id ? null : m._id);
                              }}
                              className={`message-reaction-trigger w-7 h-7 rounded-full flex items-center justify-center text-slate-500 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white cursor-pointer ${
                                styles.stationaryAction
                              } ${isDark ? styles.specularPillDark : styles.specularPillLight} ${
                                reactionPickerMessageId === m._id
                                  ? 'opacity-100 ring-2 ring-[#008069]'
                                  : 'opacity-55 md:opacity-0 md:group-hover:opacity-100'
                              }`}
                              title="React to message"
                              aria-label="React to message"
                            >
                              <Smile className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}

                        {/* Swipe Reply Gesture Visual Indicator */}
                        {swipingMessageId === m._id && swipeDistance > 0 && (
                          <div
                            className={`absolute top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-[#008069] text-white flex items-center justify-center shadow-lg transition-transform pointer-events-none z-30 ${
                              isOutbound ? 'right-1' : 'left-1'
                            }`}
                            style={{
                              opacity: Math.min(swipeDistance / 30, 1),
                              transform: `translateY(-50%) scale(${Math.min(0.6 + swipeDistance / 60, 1)})`,
                            }}
                          >
                            <CornerUpLeft className="w-4 h-4" />
                          </div>
                        )}

                        {/* Authentic WhatsApp for Mac Bubble */}
                        <div
                          onClick={(e) => {
                            if (isSelectionMode) {
                              e.stopPropagation();
                              toggleSelectMessage(m._id);
                            }
                          }}
                          onTouchStart={(e) => handleTouchStart(e, m._id)}
                          onTouchMove={(e) => handleTouchMove(e, m._id, isOutbound)}
                          onTouchEnd={() => handleTouchEnd(m)}
                          onTouchCancel={handleTouchCancel}
                          style={
                            swipingMessageId === m._id && swipeDistance > 0
                              ? { transform: `translateX(${isOutbound ? -swipeDistance : swipeDistance}px)` }
                              : undefined
                          }
                          className={`msg-selection-keep touch-pan-y max-w-[82%] sm:max-w-[70%] px-3 py-2.5 rounded-[18px] text-[12.5px] leading-relaxed relative group/bubble ${
                            isSelectionMode ? 'cursor-pointer select-none' : 'select-text'
                          } ${
                            isOutbound
                              ? `rounded-tr-[4px] ${isDark ? styles.bubbleOutboundDark : styles.bubbleOutboundLight}`
                              : `rounded-tl-[4px] ${isDark ? styles.bubbleInboundDark : styles.bubbleInboundLight}`
                          } ${highlightedMessageId === m._id ? 'ring-2 ring-[#008069] ring-offset-2' : ''}`}
                        >
                          {/* Floating Specular Reaction Picker */}
                          <AnimatePresence>
                            {reactionPickerMessageId === m._id && (
                              <motion.div
                                initial={{ opacity: 0, scale: 0.94, y: 4 }}
                                animate={{ opacity: 1, scale: 1, y: 0 }}
                                exit={{ opacity: 0, scale: 0.94, y: 4 }}
                                transition={{ duration: 0.14 }}
                                className={`message-reaction-picker absolute z-50 rounded-full px-2 py-1 flex items-center gap-1 -top-11 select-none ${
                                  isDark ? styles.modalGlassDark : styles.modalGlassLight
                                } ${isOutbound ? 'right-0' : 'left-0'}`}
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
                              className={`message-menu-trigger absolute top-1.5 right-1.5 w-5 h-5 rounded-full flex items-center justify-center cursor-pointer z-20 ${
                                styles.stationaryAction
                              } ${
                                bubbleMenuMessageId === m._id
                                  ? 'opacity-100 bg-black/15 dark:bg-white/20 text-slate-900 dark:text-white'
                                  : 'opacity-70 md:opacity-0 md:group-hover/bubble:opacity-100 hover:opacity-100 bg-black/5 dark:bg-white/10 hover:bg-black/15 text-slate-600 dark:text-slate-300'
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

                          {m.senderType === 'ai' ? (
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
                              {m.mediaUrl ? (
                                <div className="flex items-center gap-2 min-w-[220px] sm:min-w-[250px]">
                                  <div className="w-8 h-8 rounded-full bg-[#008069]/15 dark:bg-emerald-500/20 text-[#008069] dark:text-emerald-300 flex items-center justify-center shrink-0">
                                    <Mic className="w-4 h-4" />
                                  </div>
                                  <audio
                                    controls
                                    preload="metadata"
                                    src={m.mediaUrl}
                                    className="h-8 w-full max-w-[220px] sm:max-w-[250px] accent-[#008069]"
                                  />
                                </div>
                              ) : (
                                <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
                                  <Volume2 className="w-4 h-4 text-[#008069] dark:text-emerald-400 shrink-0" />
                                  <span>{m.content || 'Voice message'}</span>
                                </div>
                              )}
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
                                {Object.entries(m.interactiveData.flowResponse as Record<string, any>)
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
                          ) : (
                            <p className="whitespace-pre-wrap break-words pr-4">{m.content}</p>
                          )}

                          <div className="flex items-center justify-end gap-1 mt-1 text-[10px] text-[#54656f] dark:text-slate-300/75 tabular-nums select-none">
                            <span>
                              {new Date(m.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                            </span>
                            {isOutbound && (
                              <span>
                                {m.status === 'read' ? (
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
                    )}
                  </React.Fragment>
                );
              })
            )}
            <div ref={messagesEndRef} className="h-4 shrink-0" />
          </div>

          {/* Floating Tahoe Liquid Glass Composer Area (Overlaying scroll viewport) */}
          <div className="px-3 sm:px-4 pt-1 pb-3 absolute bottom-0 inset-x-0 z-20 pointer-events-none">
            <div className="pointer-events-auto">
            {sendError && (
              <div className="mb-2 px-3 py-1.5 bg-rose-50/95 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800/60 rounded-xl text-[11px] text-rose-700 dark:text-rose-200 flex items-center justify-between gap-2">
                <span>{sendError}</span>
                <button type="button" onClick={() => setSendError(null)} className="shrink-0 text-rose-500 hover:text-rose-700 transition cursor-pointer">
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {/* Expandable Quick Actions Tray */}
            <AnimatePresence>
              {showQuickActions && (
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
                    ref={bulkDeleteBtnRef}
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
            ) : !windowStatus.isOpen && !isInternalNote ? (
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
                        <textarea
                          rows={2}
                          value={inputText}
                          onChange={(e) => handleInputChange(e.target.value)}
                          onKeyDown={handleKeyDown}
                          onFocus={() => {
                            scrollToBottom('auto');
                            setTimeout(() => scrollToBottom('smooth'), 120);
                            setTimeout(() => scrollToBottom('smooth'), 300);
                            setTimeout(() => scrollToBottom('smooth'), 500);
                          }}
                          placeholder="Write a private note for team members..."
                          maxLength={1024}
                          className="w-full px-3.5 py-2 text-sm rounded-2xl bg-amber-50/80 dark:bg-amber-950/40 border border-amber-300/80 dark:border-amber-700/60 focus:border-amber-500 text-amber-950 dark:text-amber-100 placeholder-amber-700/60 focus:outline-none resize-none leading-snug transition"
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
                    {multiNumberEnabled && (tenant?.channels?.length || 0) > 1 && (
                      <div className="mb-1.5 flex items-center justify-end gap-2 px-1">
                        <span className="text-[10.5px] font-semibold text-slate-500 dark:text-zinc-400">
                          Send via
                        </span>
                        <div className="w-52">
                          <SalonSelect
                            aria-label="Reply from WhatsApp line"
                            value={replyChannelId}
                            onValueChange={(val) => setReplyChannelId(val)}
                            className="w-full min-h-[28px] h-7 px-2.5 rounded-xl text-[11px] font-semibold bg-white/88 dark:bg-[#14151a]/88 border border-slate-200/80 dark:border-white/10 text-slate-700 dark:text-zinc-200"
                          >
                            <option value="auto">
                              Auto ({activeCustomer.channelLabel || 'Default Line'})
                            </option>
                            {(tenant?.channels || []).map((ch) => (
                              <option key={ch.channelId} value={ch.channelId}>
                                {ch.label} ({ch.displayPhoneNumber})
                              </option>
                            ))}
                          </SalonSelect>
                        </div>
                      </div>
                    )}
                    <form
                      onSubmit={handleSendMessage}
                      className={`px-2.5 py-2 rounded-[22px] flex items-end gap-2 ${
                        isDark ? styles.floatingComposerDark : styles.floatingComposerLight
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => setShowQuickActions(!showQuickActions)}
                        className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 transition cursor-pointer ${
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
                        className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 text-slate-600 dark:text-slate-300 hover:text-amber-600 dark:hover:text-amber-400 transition cursor-pointer ${
                          isDark ? styles.specularPillDark : styles.specularPillLight
                        }`}
                        title="Add private internal team note"
                        aria-label="Add private internal team note"
                      >
                        <Lock className="w-4 h-4" />
                      </button>

                      <button
                        ref={emojiTriggerRef}
                        type="button"
                        onClick={() => {
                          setShowQuickActions(false);
                          setIsEmojiPickerOpen((prev) => !prev);
                        }}
                        className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 transition cursor-pointer ${
                          isEmojiPickerOpen
                            ? 'bg-[#008069]/15 text-[#008069] dark:text-emerald-400'
                            : `${isDark ? styles.specularPillDark : styles.specularPillLight} text-slate-600 dark:text-slate-300 hover:text-[#008069] dark:hover:text-emerald-400`
                        }`}
                        title="Open emoji keyboard"
                        aria-label="Open emoji keyboard"
                      >
                        <Smile className="w-4 h-4" />
                      </button>

                      <div className="relative flex-1">
                        <textarea
                          ref={composerTextareaRef}
                          rows={1}
                          value={inputText}
                          onChange={(e) => handleInputChange(e.target.value)}
                          onKeyDown={handleKeyDown}
                          onFocus={() => {
                            scrollToBottom('auto');
                            setTimeout(() => scrollToBottom('smooth'), 120);
                            setTimeout(() => scrollToBottom('smooth'), 300);
                            setTimeout(() => scrollToBottom('smooth'), 500);
                          }}
                          placeholder="Type a message..."
                          maxLength={1024}
                          className="w-full px-3 py-1.5 text-sm bg-transparent text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none resize-none leading-snug"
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

                      {inputText.trim() ? (
                        <button
                          type="submit"
                          disabled={isSending}
                          className="w-9 h-9 rounded-full flex items-center justify-center text-white shrink-0 shadow-xs transition bg-[#008069] hover:bg-[#00725c] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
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
                          className="w-9 h-9 rounded-full flex items-center justify-center text-white shrink-0 shadow-xs transition bg-[#008069] hover:bg-[#00725c] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                          title="Record voice message"
                          aria-label="Record voice message"
                        >
                          <Mic className="w-4 h-4" />
                        </button>
                      )}
                    </form>

                    <WhatsAppEmojiPicker
                      open={isEmojiPickerOpen}
                      anchorEl={emojiTriggerRef.current}
                      onClose={() => setIsEmojiPickerOpen(false)}
                      onSelectEmoji={handleInsertEmoji}
                    />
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
          className={`flex-1 flex flex-col h-full relative min-w-0 z-10 overflow-hidden ${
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

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                ref={groupSummaryBtnRef}
                type="button"
                onClick={() => {
                  const next = !isGroupSummaryOpen;
                  setIsGroupSummaryOpen(next);
                  if (next) {
                    fetchGroupAiSummary(activeGroup._id, groupSummaryDays);
                  }
                }}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold transition cursor-pointer ${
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
              anchorEl={groupSummaryBtnRef.current}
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
                    const nextDays = val as '1' | '7' | '30';
                    setGroupSummaryDays(nextDays);
                    if (activeGroup) fetchGroupAiSummary(activeGroup._id, nextDays);
                  }}
                  options={[
                    { value: '1', label: '24h' },
                    { value: '7', label: '7d' },
                    { value: '30', label: '30d' },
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
          className={`hidden md:flex flex-1 flex-col items-center justify-center p-8 text-center relative z-10 overflow-hidden ${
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
          onClose={() => setIsDrawerOpen(false)}
          onCustomerUpdated={(updated) => {
            onSelectCustomer(updated);
            fetchCustomers();
          }}
        />
      )}

      {activeGroup && isGroupDrawerOpen && (
        <div
          className={`w-full md:w-[320px] shrink-0 h-full flex flex-col border-l border-slate-200/70 dark:border-white/10 z-20 ${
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
      )}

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
          onSelectSnippet={(text) => setInputText((prev) => (prev ? `${prev} ${text}` : text))}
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
          anchorEl={moreActionsBtnRef.current}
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
          anchorEl={moreActionsBtnRef.current}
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
          anchorEl={moreActionsBtnRef.current}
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
        {rowMenuState && (() => {
          const target = rowMenuState.customer;
          const isTargetActive = activeCustomer?._id === target._id;
          const isPinned = pinnedCustomerIds.includes(target._id);
          const isResolved = target.chatStatus === 'resolved';
          const menuItemClass =
            'w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg text-[12.5px] font-medium text-slate-800 dark:text-zinc-100 hover:bg-[#00a884] hover:text-white dark:hover:bg-[#00a884] dark:hover:text-white transition-colors text-left cursor-pointer';

          return (
            <div className="space-y-0.5">
              <button
                type="button"
                role="menuitem"
                onMouseEnter={scheduleCloseTemplateSubmenu}
                onClick={() => {
                  if (isTargetActive) {
                    didUserCloseChatRef.current = true;
                    setIsDrawerOpen(false);
                    onSelectCustomer(null);
                  } else {
                    didUserCloseChatRef.current = false;
                    onSelectCustomer(target);
                  }
                  closeRowMenuAndSubmenu();
                }}
                className={menuItemClass}
              >
                {isTargetActive ? (
                  <X className="w-3.5 h-3.5 shrink-0 opacity-80" />
                ) : (
                  <MessageSquare className="w-3.5 h-3.5 shrink-0 opacity-80" />
                )}
                <span>{isTargetActive ? 'Close Chat' : 'Open Chat'}</span>
              </button>

              <button
                type="button"
                role="menuitem"
                onMouseEnter={scheduleCloseTemplateSubmenu}
                onClick={() => {
                  if (isCustomerUnread(target)) {
                    markCustomerAsRead(target);
                  } else {
                    markCustomerAsUnread(target);
                  }
                  closeRowMenuAndSubmenu();
                }}
                className={menuItemClass}
              >
                {isCustomerUnread(target) ? (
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
                onMouseEnter={scheduleCloseTemplateSubmenu}
                onClick={() => {
                  handleToggleResolveChat(target);
                  closeRowMenuAndSubmenu();
                }}
                className={menuItemClass}
              >
                {isResolved ? (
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
                onMouseEnter={scheduleCloseTemplateSubmenu}
                onClick={() => {
                  togglePinCustomer(target._id);
                  closeRowMenuAndSubmenu();
                }}
                className={menuItemClass}
              >
                <Pin className="w-3.5 h-3.5 shrink-0 rotate-45 opacity-80" />
                <span>{isPinned ? 'Unpin' : 'Pin'}</span>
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
                className={`${menuItemClass} ${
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
                  onSelectCustomer(target);
                  closeRowMenuAndSubmenu();
                  setIsDrawerOpen(true);
                }}
                className={menuItemClass}
              >
                <Info className="w-3.5 h-3.5 shrink-0 opacity-80" />
                <span>Contact info</span>
              </button>

              <button
                type="button"
                role="menuitem"
                onMouseEnter={() => scheduleCloseTemplateSubmenu()}
                onClick={() => {
                  handleExportSingleChat(target);
                  closeRowMenuAndSubmenu();
                }}
                className={menuItemClass}
              >
                <Download className="w-3.5 h-3.5 shrink-0 opacity-80" />
                <span>Export chat</span>
              </button>

              <button
                type="button"
                role="menuitem"
                onMouseEnter={() => scheduleCloseTemplateSubmenu()}
                onClick={() => {
                  setIsContactSelectionMode(true);
                  setSelectedCustomerIds((prev) =>
                    prev.includes(target._id) ? prev : [...prev, target._id]
                  );
                  closeRowMenuAndSubmenu();
                }}
                className={menuItemClass}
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
                  onSelectCustomer(target);
                  closeRowMenuAndSubmenu();
                  setIsDeleteChatOpen(true);
                }}
                className={menuItemClass}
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
                  onSelectCustomer(target);
                  closeRowMenuAndSubmenu();
                  setIsBlockModalOpen(true);
                }}
                className={menuItemClass}
              >
                {target.optOut ? (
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
                  onSelectCustomer(target);
                  closeRowMenuAndSubmenu();
                  setIsDeleteContactOpen(true);
                }}
                className="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg text-[12.5px] font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-600 hover:text-white dark:hover:bg-rose-600 dark:hover:text-white transition-colors text-left cursor-pointer"
              >
                <UserX className="w-3.5 h-3.5 shrink-0" />
                <span>Delete contact</span>
              </button>
            </div>
          );
        })()}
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
          anchorEl={bulkDeleteBtnRef.current}
          onClose={() => setIsBulkDeleteMsgsOpen(false)}
          onConfirm={handleDeleteSelectedMessages}
          description={`Permanently delete ${selectedMessageIds.length} selected message(s) from this conversation?`}
        />
      )}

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
