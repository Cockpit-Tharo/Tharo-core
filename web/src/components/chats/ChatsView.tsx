'use client';

import React, { useState, useEffect, useRef } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Customer, Message, Tenant, MetaTemplate } from '@/types';
import { apiClient } from '@/lib/api';
import { useBranch } from '@/context/BranchContext';
import { useTenantRealtimeEvents } from '@/hooks/useTenantRealtimeEvents';
import { TahoeDelegatedTooltips } from '@/components/shared/TahoeHoverPill';
import { TahoeAnchoredPopover } from '@/components/shared/TahoeAnchoredPopover';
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
  Hand
} from 'lucide-react';
import { SnippetsModal } from './SnippetsModal';
import { QuickButtonsModal } from './QuickButtonsModal';
import { PdfModal } from './PdfModal';
import { CustomerDrawer } from './CustomerDrawer';
import { DispatchTemplateModal } from '../templates/DispatchTemplateModal';
import { CallCustomerModal } from './CallCustomerModal';
import { EditProfileModal } from './EditProfileModal';
import { ConfirmActionModal } from './ConfirmActionModal';
import { ForwardMessageModal } from './ForwardMessageModal';
import { RoleGuard } from '../auth/RoleGuard';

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
  const [isPdfOpen, setIsPdfOpen] = useState(false);
  const [isTemplateModalOpen, setIsTemplateModalOpen] = useState(false);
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
  const [toastNotice, setToastNotice] = useState<{ message: string; type: 'success' | 'error' } | null>(null);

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

  // Reset interactive states when active customer changes
  useEffect(() => {
    setReplyingToMessage(null);
    setIsSelectionMode(false);
    setSelectedMessageIds([]);
    setBubbleMenuMessageId(null);
    setReactionPickerMessageId(null);
  }, [activeCustomer?._id]);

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

  // Auto-restore customer draft from sessionStorage across tab navigation & unmounts
  useEffect(() => {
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

      const res = await apiClient(url);
      const newItems: Customer[] = res.customers || [];
      const total = res.total || 0;

      if (pageToFetch === 1) {
        setCustomers(newItems);
        setCurrentPage(1);
        // If active customer not set or no longer exists, select first only on desktop
        if (!activeCustomer && newItems.length > 0) {
          if (typeof window !== 'undefined' && window.innerWidth >= 768) {
            onSelectCustomer(newItems[0]);
          }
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
    } catch (err) {
      console.error('Failed to fetch customers:', err);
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
    } catch (err) {
      console.error('Failed to fetch messages:', err);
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

  useTenantRealtimeEvents(tenant?.id);

  useEffect(() => {
    fetchCustomers();
    fetchTemplates();
    fetchLabels();

    const handleSync = () => {
      fetchCustomers();
      fetchTemplates();
      fetchLabels();
      if (activeCustomer?._id) {
        fetchMessages(activeCustomer._id);
      }
    };
    window.addEventListener('tharo:metadata_updated', handleSync);
    window.addEventListener('tharo:vertical_changed', handleSync);
    return () => {
      window.removeEventListener('tharo:metadata_updated', handleSync);
      window.removeEventListener('tharo:vertical_changed', handleSync);
    };
  }, [tenant, selectedQueue, selectedLabel, debouncedSearch, activeCustomer?._id]);

  useEffect(() => {
    if (activeCustomer) {
      fetchMessages(activeCustomer._id);
      setIsInternalNote(false); // Reset note mode when switching customers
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
        } ${activeCustomer ? 'hidden md:flex' : 'flex'}`}
      >
        {/* Streamlined Search & Gliding Segmented Queue Control */}
        <div className="p-3 border-b border-slate-200/60 dark:border-white/10 space-y-2.5 shrink-0">
          {/* Search Box & Export Trigger */}
          <div className="flex items-center gap-1.5">
            <div className="relative flex-1">
              <span className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
                <Search className="w-3.5 h-3.5" />
              </span>
              <input
                type="text"
                placeholder={`Search ${verticalProfile.contactNoun.toLowerCase()}s...`}
                value={searchQuery}
                onChange={(e) => handleSearchChange(e.target.value)}
                className="w-full pl-9 pr-3 py-1.5 text-base md:text-xs bg-slate-900/[0.045] dark:bg-white/[0.07] border border-slate-200/70 dark:border-white/10 rounded-xl focus:outline-none focus:bg-white dark:focus:bg-white/10 focus:border-[#008069] dark:focus:border-emerald-500 text-slate-900 dark:text-white placeholder:text-slate-400 transition"
              />
            </div>
            <RoleGuard allowed={['TENANT_ADMIN', 'SUPER_ADMIN']}>
              <button
                type="button"
                onClick={handleExportCsv}
                className={`w-8 h-8 rounded-xl flex items-center justify-center text-slate-600 dark:text-slate-300 hover:text-[#008069] dark:hover:text-emerald-400 cursor-pointer shrink-0 ${
                  isDark ? styles.specularPillDark : styles.specularPillLight
                }`}
                title="Export CSV"
                aria-label="Export CSV"
              >
                <FileSpreadsheet className="w-4 h-4" />
              </button>
            </RoleGuard>
          </div>

          {/* Tahoe Gliding Segmented Queue Track */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 scrollbar-none">
            <div
              className={`flex items-center p-0.5 rounded-xl shrink-0 ${
                isDark ? styles.segmentedTrackDark : styles.segmentedTrackLight
              }`}
            >
              {[
                { id: 'all', label: `All (${customers.length})` },
                { id: 'urgent', label: 'Urgent' },
                { id: 'sla', label: 'SLA' },
                { id: 'resolved', label: 'Resolved' },
              ].map((q) => {
                const isQueueActive = selectedQueue === q.id;
                return (
                  <button
                    key={q.id}
                    type="button"
                    onClick={() => setSelectedQueue(q.id)}
                    className={`relative px-2.5 py-1 rounded-lg text-[11.5px] font-medium whitespace-nowrap transition-colors cursor-pointer ${
                      isQueueActive
                        ? 'text-slate-950 dark:text-white font-semibold'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    {isQueueActive && (
                      <motion.div
                        layoutId="chats-queue-segment"
                        transition={{ type: 'spring', stiffness: 500, damping: 36 }}
                        className={`absolute inset-0 rounded-lg ${
                          isDark ? styles.activeSegmentDark : styles.activeSegmentLight
                        }`}
                      />
                    )}
                    <span className="relative z-10 tabular-nums">{q.label}</span>
                  </button>
                );
              })}
            </div>
            {availableLabels.length > 0 && (
              <select
                value={selectedLabel}
                onChange={(e) => setSelectedLabel(e.target.value)}
                aria-label="Filter chats by label"
                className={`px-2.5 py-1.5 rounded-xl text-[11.5px] font-medium outline-none cursor-pointer shrink-0 text-slate-700 dark:text-slate-200 ${
                  isDark ? styles.specularPillDark : styles.specularPillLight
                }`}
              >
                <option value="all">All Labels</option>
                {availableLabels.map((lbl) => (
                  <option key={lbl.name} value={lbl.name}>
                    {lbl.name}
                  </option>
                ))}
              </select>
            )}
          </div>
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
          className={`flex-1 px-2 py-2 space-y-1 ${styles.scrollViewport}`}
        >
          {isLoadingCustomers ? (
            <div className="p-8 text-center text-xs text-slate-400">Loading contacts...</div>
          ) : customers.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-400">
              No conversations in this queue.
            </div>
          ) : (
            customers.map((c) => {
              const isSelected = activeCustomer?._id === c._id;
              const initial = (c.name || c.phone || 'C').charAt(0).toUpperCase();
              const hasUnread = c.lastMessagePreview?.direction === 'inbound';
              const preview = c.lastMessagePreview?.content
                ? c.lastMessagePreview.content.replace(/\n/g, ' ').slice(0, 55) + (c.lastMessagePreview.content.length > 55 ? '…' : '')
                : null;

              return (
                <div
                  key={c._id}
                  onClick={() => onSelectCustomer(c)}
                  className={`rounded-[14px] p-2.5 sm:px-3 flex items-start gap-3 cursor-pointer ${
                    isDark
                      ? isSelected
                        ? styles.rowCardSelectedDark
                        : styles.rowCardDark
                      : isSelected
                      ? styles.rowCardSelectedLight
                      : styles.rowCardLight
                  }`}
                >
                  <div className="relative shrink-0">
                    <div
                      className={`w-10 h-10 rounded-full flex items-center justify-center font-semibold text-sm transition-colors ${
                        isSelected
                          ? 'bg-[#008069] text-white shadow-xs'
                          : hasUnread
                          ? 'bg-[#008069]/15 dark:bg-emerald-500/20 text-[#008069] dark:text-emerald-300'
                          : 'bg-slate-200/75 dark:bg-white/10 text-slate-700 dark:text-slate-200'
                      }`}
                    >
                      {initial}
                    </div>
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2 mb-0.5">
                      <span
                        className={`text-sm md:text-[13px] truncate ${
                          hasUnread && !isSelected
                            ? 'font-semibold text-slate-950 dark:text-white'
                            : 'font-medium text-slate-900 dark:text-slate-100'
                        }`}
                      >
                        {c.name || c.phone}
                      </span>
                      {c.lastInteraction && (
                        <span
                          className={`text-[10.5px] shrink-0 tabular-nums ${
                            hasUnread && !isSelected
                              ? 'font-semibold text-[#008069] dark:text-emerald-400'
                              : 'text-slate-400 dark:text-slate-500'
                          }`}
                        >
                          {new Date(c.lastInteraction).toLocaleTimeString([], {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center justify-between gap-1.5">
                      <span
                        className={`text-[11.5px] truncate flex-1 tabular-nums ${
                          hasUnread && !isSelected
                            ? 'text-slate-800 dark:text-slate-200 font-medium'
                            : 'text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        {preview ?? c.phone}
                      </span>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {c.slaBreached && (
                          <span className="text-[10px] font-semibold text-rose-600 dark:text-rose-400">
                            SLA
                          </span>
                        )}
                        {c.tags && c.tags.length > 0 && (
                          <span className="hidden sm:inline-block text-[10px] text-[#008069] dark:text-emerald-400 font-medium truncate max-w-[76px]">
                            {typeof c.tags[0] === 'string' ? c.tags[0] : (c.tags[0] as any)?.name || String(c.tags[0])}
                          </span>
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
          className={`flex-1 flex flex-col h-full relative min-w-0 z-10 ${
            isDark ? styles.chatCanvasDark : styles.chatCanvasLight
          } ${activeCustomer ? 'flex w-full' : 'hidden md:flex'}`}
        >
          {/* Floating Specular Liquid Glass Thread Header */}
          <div
            className={`relative z-20 h-[56px] px-3 md:px-4 flex items-center justify-between shrink-0 select-none ${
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
            onScroll={(e) => {
              const el = e.currentTarget;
              setMsgScrollTop(el.scrollTop > 8);
              setMsgScrollBottom(el.scrollHeight - el.scrollTop - el.clientHeight > 8);
            }}
            data-scroll-top={msgScrollTop}
            data-scroll-bottom={msgScrollBottom}
            className={`flex-1 px-4 sm:px-6 pt-5 pb-3 space-y-2.5 ${styles.scrollViewport}`}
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

                    {isInternal ? (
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
                        onClick={() => {
                          if (isSelectionMode) {
                            toggleSelectMessage(m._id);
                          }
                        }}
                      >
                        {/* Selection Checkbox */}
                        {isSelectionMode && (
                          <div
                            className={`shrink-0 cursor-pointer ${isOutbound ? 'order-last pl-1' : 'order-first pr-1'}`}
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
                          onTouchStart={(e) => handleTouchStart(e, m._id)}
                          onTouchMove={(e) => handleTouchMove(e, m._id, isOutbound)}
                          onTouchEnd={() => handleTouchEnd(m)}
                          onTouchCancel={handleTouchCancel}
                          style={
                            swipingMessageId === m._id && swipeDistance > 0
                              ? { transform: `translateX(${isOutbound ? -swipeDistance : swipeDistance}px)` }
                              : undefined
                          }
                          className={`touch-pan-y max-w-[82%] sm:max-w-[70%] px-3 py-2.5 rounded-[18px] text-[12.5px] leading-relaxed relative group/bubble select-text ${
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

                          {!isOutbound && m.senderType && m.senderType !== 'customer' && (
                            <div className="text-[10.5px] font-semibold text-[#008069] dark:text-emerald-400 mb-1">
                              {m.senderType.charAt(0).toUpperCase() + m.senderType.slice(1)}
                            </div>
                          )}

                          {m.messageType === 'template' && (
                            <div className="flex items-center gap-1.5 text-[10.5px] font-medium text-[#008069] dark:text-emerald-400 mb-1 pb-1 border-b border-black/5 dark:border-white/10">
                              <Sparkles className="w-3 h-3 shrink-0" />
                              <span>Meta Template Message</span>
                            </div>
                          )}
                          <p className="whitespace-pre-wrap break-words pr-4">{m.content}</p>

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

          {/* Floating Tahoe Liquid Glass Composer Area */}
          <div className="px-3 sm:px-4 pt-1 pb-3 shrink-0 relative z-20">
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

            {/* Case 0: Contact is Blocked / Opted Out */}
            {activeCustomer.optOut ? (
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
                ) : (
                  /* Case 3: Active WhatsApp Floating Specular Glass Composer Pill */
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

                    <div className="relative flex-1">
                      <textarea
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

                    <button
                      type="submit"
                      disabled={!inputText.trim() || isSending}
                      className="w-9 h-9 rounded-full flex items-center justify-center text-white shrink-0 shadow-xs transition bg-[#008069] hover:bg-[#00725c] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                      title="Send WhatsApp message"
                      aria-label="Send WhatsApp message"
                    >
                      <Send className="w-4 h-4" />
                    </button>
                  </form>
                )}
              </>
            )}

            {/* Native Mobile Bottom Safe Area */}
            <div className="h-4 md:hidden w-full shrink-0 select-none pointer-events-none pb-[env(safe-area-inset-bottom,0px)]" />
          </div>
        </div>
      ) : (
        <div
          className={`hidden md:flex flex-1 flex-col items-center justify-center p-8 text-center relative z-10 ${
            isDark ? styles.chatCanvasDark : styles.chatCanvasLight
          }`}
        >
          <div
            className={`max-w-sm p-6 rounded-[24px] flex flex-col items-center ${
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

      {/* ── COLUMN 4: CUSTOMER CRM PROFILE DRAWER ── */}
      {activeCustomer && isDrawerOpen && (
        <CustomerDrawer
          customer={activeCustomer}
          tenant={tenant}
          onClose={() => setIsDrawerOpen(false)}
          onCustomerUpdated={(updated) => {
            onSelectCustomer(updated);
            fetchCustomers();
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
          tenant={tenant}
          templates={approvedTemplates}
          defaultTemplate={approvedTemplates[0] || null}
          activeCustomer={activeCustomer}
          onClose={() => setIsTemplateModalOpen(false)}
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

      {/* ── Selection Mode Action Bar (Tahoe Glass Floating Bar) ── */}
      {isSelectionMode && (
        <div
          className={`fixed sm:absolute inset-x-3 bottom-3 rounded-2xl p-3 flex items-center justify-between z-40 ${
            isDark ? styles.floatingComposerDark : styles.floatingComposerLight
          }`}
        >
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => {
                setIsSelectionMode(false);
                setSelectedMessageIds([]);
              }}
              className={`p-1.5 rounded-full text-slate-600 dark:text-slate-300 cursor-pointer ${
                isDark ? styles.specularPillDark : styles.specularPillLight
              }`}
              title="Cancel selection"
            >
              <X className="w-4 h-4" />
            </button>
            <span className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-white tabular-nums">
              {selectedMessageIds.length} selected
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={selectedMessageIds.length === 0}
              onClick={handleCopySelectedMessages}
              className={`px-3 py-1.5 rounded-xl text-slate-700 dark:text-slate-200 disabled:opacity-40 cursor-pointer flex items-center gap-1.5 text-xs font-semibold ${
                isDark ? styles.specularPillDark : styles.specularPillLight
              }`}
              title="Copy selected"
            >
              <Copy className="w-3.5 h-3.5" />
              <span>Copy</span>
            </button>

            <button
              type="button"
              disabled={selectedMessageIds.length === 0}
              onClick={() => {
                const selectedMsgs = messages.filter(item => selectedMessageIds.includes(item._id));
                setForwardingMessages(selectedMsgs);
              }}
              className={`px-3 py-1.5 rounded-xl text-slate-700 dark:text-slate-200 disabled:opacity-40 cursor-pointer flex items-center gap-1.5 text-xs font-semibold ${
                isDark ? styles.specularPillDark : styles.specularPillLight
              }`}
              title="Forward selected"
            >
              <Forward className="w-3.5 h-3.5" />
              <span>Forward</span>
            </button>

            <button
              ref={bulkDeleteBtnRef}
              type="button"
              disabled={selectedMessageIds.length === 0}
              onClick={() => setIsBulkDeleteMsgsOpen(true)}
              className="px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white disabled:opacity-40 transition cursor-pointer flex items-center gap-1.5 text-xs font-semibold"
              title="Delete selected"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Delete</span>
            </button>
          </div>
        </div>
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
