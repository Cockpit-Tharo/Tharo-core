'use client';

import React, { useState, useEffect, useRef } from 'react';
import { Customer, Message, Tenant, MetaTemplate } from '@/types';
import { apiClient } from '@/lib/api';
import { emitWorkspaceAction } from '@/components/suggestions/useSuggestionsEngine';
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
  Info,
  CheckCircle2,
  ChevronDown,
  Layers,
  Filter,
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
  const [isActionLoading, setIsActionLoading] = useState(false);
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
    if (!confirm(`Delete ${selectedMessageIds.length} selected message(s)?`)) return;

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
    } catch (err: any) {
      showToast(err.message || 'Failed to delete messages.', 'error');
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

  useEffect(() => {
    fetchCustomers();
    fetchTemplates();
    fetchLabels();

    const handleSync = () => {
      fetchCustomers();
      fetchTemplates();
      fetchLabels();
    };
    window.addEventListener('tharo:metadata_updated', handleSync);
    window.addEventListener('tharo:vertical_changed', handleSync);
    return () => {
      window.removeEventListener('tharo:metadata_updated', handleSync);
      window.removeEventListener('tharo:vertical_changed', handleSync);
    };
  }, [tenant, selectedQueue, selectedLabel, debouncedSearch]);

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
    <div className="flex-1 flex overflow-hidden bg-white dark:bg-[#0b141a] select-none relative">
      {/* ── COLUMN 1 & 2: QUEUES & CONVERSATION LIST ── */}
      <div
        className={`w-full md:w-80 lg:w-96 border-r border-[#e9edef] dark:border-[#202c33] flex flex-col h-full bg-[#f0f2f5]/40 dark:bg-[#111b21] shrink-0 ${activeCustomer ? 'hidden md:flex' : 'flex'
          }`}
      >
        {/* Streamlined Search & Queue Control (Reclaimed vertical space) */}
        <div className="p-2.5 bg-white dark:bg-[#111b21] border-b border-[#e9edef] dark:border-[#202c33] space-y-2">
          {/* Search Box & Export Trigger */}
          <div className="flex items-center gap-1.5">
            <div className="relative flex-1">
              <span className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-[#8696a0]">
                <Search className="w-3.5 h-3.5" />
              </span>
              <input
                type="text"
                placeholder="Search..."
                value={searchQuery}
                onChange={(e) => handleSearchChange(e.target.value)}
                className="w-full pl-9 pr-3 py-1.5 text-base md:text-xs bg-[#f0f2f5] dark:bg-[#202c33] border border-[#e9edef] dark:border-[#222d34] rounded-lg focus:outline-none focus:bg-white dark:focus:bg-[#202c33] focus:border-[#008069] text-[#111b21] dark:text-[#e9edef] placeholder:text-[#8696a0] transition"
              />
            </div>
            <RoleGuard allowed={['TENANT_ADMIN', 'SUPER_ADMIN']}>
              <button
                type="button"
                onClick={handleExportCsv}
                className="p-1.5 text-slate-500 hover:text-[#008069] dark:text-slate-400 dark:hover:text-emerald-400 hover:bg-[#f0f2f5] dark:hover:bg-[#202c33] rounded-lg transition cursor-pointer"
                title="Export CSV"
              >
                <FileSpreadsheet className="w-4 h-4" />
              </button>
            </RoleGuard>
          </div>

          {/* Apple Segmented Queue Pills */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 scrollbar-none">
            {[
              { id: 'all', label: 'All', count: customers.length },
              { id: 'urgent', label: 'Urgent' },
              { id: 'sla', label: 'SLA' },
              { id: 'resolved', label: 'Resolved' },
            ].map((q) => (
              <button
                key={q.id}
                onClick={() => setSelectedQueue(q.id)}
                className={`px-3 py-1 rounded-full text-xs font-medium whitespace-nowrap transition flex items-center gap-1.5 cursor-pointer ${selectedQueue === q.id
                  ? 'bg-[#008069] text-white shadow-xs'
                  : 'bg-[#f0f2f5] dark:bg-[#202c33] text-[#54656f] dark:text-[#8696a0] hover:bg-[#e9edef] dark:hover:bg-[#2a3942]'
                  }`}
              >
                <span>{q.label}</span>
                {q.id === 'all' && (
                  <span
                    className={`text-[10px] px-1.5 py-0.5 rounded-full font-semibold ${selectedQueue === q.id ? 'bg-white/25 text-white' : 'bg-[#e2e8f0] dark:bg-[#2a3942] text-[#54656f] dark:text-[#8696a0]'
                      }`}
                  >
                    {customers.length}
                  </span>
                )}
              </button>
            ))}
            {availableLabels.length > 0 && (
              <select
                value={selectedLabel}
                onChange={(e) => setSelectedLabel(e.target.value)}
                aria-label="Filter chats by label"
                className="px-2.5 py-1 rounded-lg bg-[#f0f2f5] dark:bg-[#202c33] text-[#54656f] dark:text-[#e9edef] text-xs font-medium outline-none cursor-pointer shrink-0"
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

        {/* Customer Feed */}
        <div className="flex-1 overflow-y-auto divide-y divide-[#e9edef]/60 dark:divide-[#202c33]">
          {isLoadingCustomers ? (
            <div className="p-8 text-center text-xs text-[#8696a0]">Loading contacts...</div>
          ) : customers.length === 0 ? (
            <div className="p-8 text-center text-xs text-[#8696a0]">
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
                  className={`p-3.5 flex items-start gap-3 cursor-pointer transition ${isSelected ? 'bg-[#ebebeb] dark:bg-[#2a3942]' : 'hover:bg-[#f5f6f6] dark:hover:bg-[#202c33]/70 bg-white dark:bg-[#111b21]'
                    }`}
                >
                  <div className="relative shrink-0">
                    <div className="w-10 h-10 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 flex items-center justify-center font-semibold text-sm">
                      {initial}
                    </div>
                    {hasUnread && !isSelected && (
                      <span className="absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full bg-[#008069] border-2 border-white dark:border-[#111b21]" />
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between mb-0.5">
                      <span className={`text-sm md:text-xs truncate ${hasUnread && !isSelected ? 'font-bold text-[#111b21] dark:text-[#e9edef]' : 'font-semibold text-[#111b21] dark:text-[#e9edef]'}`}>
                        {c.name || c.phone}
                      </span>
                      {c.lastInteraction && (
                        <span className="text-[10px] text-[#8696a0] shrink-0">
                          {new Date(c.lastInteraction).toLocaleTimeString([], {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center justify-between gap-1">
                      <span className={`text-[11px] truncate flex-1 ${hasUnread && !isSelected ? 'text-[#111b21] dark:text-[#e9edef] font-medium' : 'text-[#8696a0]'}`}>
                        {preview ?? c.phone}
                      </span>
                      <div className="flex items-center gap-1 shrink-0">
                        {c.slaBreached && (
                          <span className="px-1.5 py-0.2 rounded text-[9px] font-bold bg-red-100 dark:bg-red-950/60 text-red-700 dark:text-red-300">
                            SLA
                          </span>
                        )}
                        {c.tags && c.tags.length > 0 && (
                          <span className="hidden sm:inline-block px-1.5 py-0.2 rounded text-[9px] bg-[#008069]/10 dark:bg-[#008069]/20 text-[#008069] dark:text-emerald-400 font-medium truncate max-w-[60px]">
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
            <div className="p-3 text-center border-t border-[#e9edef]/60 dark:border-[#202c33]">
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

      {/* ── COLUMN 3: ACTIVE CONVERSATION THREAD ── */}
      {activeCustomer ? (
        <div
          className={`flex-1 flex flex-col h-full bg-[#efeae2] dark:bg-[#0b141a] relative min-w-0 ${activeCustomer ? 'flex w-full' : 'hidden md:flex'
            }`}
        >
          {/* Thread Header */}
          <div className="h-[54px] px-3 md:px-4 border-b border-[#d1d7db] dark:border-[#202c33] bg-[#f0f2f5] dark:bg-[#202c33] flex items-center justify-between shrink-0 select-none shadow-xs">
            {/* Customer Info & Mobile Back Button */}
            <div className="flex items-center gap-2 min-w-0">
              {/* Back to chat list on mobile */}
              <button
                onClick={() => onSelectCustomer(null)}
                className="md:hidden p-1.5 -ml-1 rounded-full hover:bg-black/5 dark:hover:bg-white/5 text-[#54656f] dark:text-[#aebac1] transition shrink-0"
                aria-label="Back to contacts"
              >
                <ArrowLeft className="w-5 h-5" />
              </button>

              <div
                onClick={() => setIsDrawerOpen(true)}
                className="flex items-center gap-2.5 min-w-0 cursor-pointer hover:opacity-90 transition"
                title="View customer profile"
              >
                <div className="w-9 h-9 rounded-full bg-[#008069] text-white flex items-center justify-center font-bold text-xs shrink-0">
                  {(activeCustomer.name || activeCustomer.phone || 'C').charAt(0).toUpperCase()}
                </div>
                <div className="min-w-0">
                  <div className="text-xs md:text-sm font-bold text-[#111b21] dark:text-[#e9edef] flex items-center gap-2 truncate">
                    <span className="truncate">{activeCustomer.name}</span>
                    <span className="text-[11px] font-normal text-[#54656f] dark:text-[#8696a0] font-mono hidden sm:inline">
                      {activeCustomer.phone}
                    </span>
                  </div>
                  <div className="text-[11px] text-[#54656f] dark:text-[#8696a0] font-medium truncate flex items-center gap-1.5">
                    <span>{windowStatus.text}</span>
                    {activeCustomer.optOut && (
                      <span className="inline-flex items-center gap-1 text-[9.5px] font-bold px-1.5 py-0.2 rounded-full bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800">
                        <Ban className="w-2.5 h-2.5" />
                        <span>Blocked</span>
                      </span>
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* Action Bar (Clean Desktop & Mobile) */}
            <div className="flex items-center gap-1.5 shrink-0">
              {/* Direct Call Button (Twilio PSTN or WhatsApp Calling) */}
              <button
                onClick={() => setSelectedCallCustomer(activeCustomer)}
                className="flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/40 hover:bg-emerald-100 dark:hover:bg-emerald-900/40 rounded-lg border border-emerald-200 dark:border-emerald-800 transition cursor-pointer shadow-2xs"
                title="Call Customer (Twilio Voice or WhatsApp)"
              >
                <Phone className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                <span className="hidden sm:inline">Call</span>
              </button>

              {/* 3-Dot Options Dropdown (WhatsApp-Inspired Clean Geometry) */}
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setIsActionMenuOpen(!isActionMenuOpen)}
                  className={`p-1.5 rounded-lg border transition cursor-pointer shadow-2xs ${isActionMenuOpen
                    ? 'bg-slate-100 dark:bg-[#2a3942] text-[#111b21] dark:text-white border-[#d1d7db] dark:border-[#374248]'
                    : 'text-[#54656f] dark:text-[#aebac1] hover:bg-white dark:hover:bg-[#2a3942] border-[#d1d7db] dark:border-[#374248]'
                    }`}
                  title="More options"
                >
                  <MoreVertical className="w-4 h-4" />
                </button>

                {isActionMenuOpen && (
                  <>
                    <div
                      className="fixed inset-0 z-40"
                      onClick={() => setIsActionMenuOpen(false)}
                    />
                    <div className="absolute right-0 top-full mt-2 w-52 bg-white dark:bg-[#202c33] border border-slate-200/80 dark:border-[#374248] rounded-2xl shadow-2xl py-1.5 z-50 animate-in fade-in zoom-in-95 duration-100 overflow-hidden">
                      {/* 1. Contact info (Toggle Profile Drawer) */}
                      <button
                        type="button"
                        onClick={() => {
                          setIsActionMenuOpen(false);
                          setIsDrawerOpen(prev => !prev);
                        }}
                        className="w-full flex items-center gap-3.5 px-4 py-2.5 text-[13px] text-slate-800 dark:text-[#e9edef] hover:bg-slate-100 dark:hover:bg-[#182229] transition-colors text-left cursor-pointer select-none"
                      >
                        <Info className="w-4 h-4 text-slate-500 dark:text-[#8696a0] shrink-0" />
                        <span>Contact info</span>
                      </button>

                      {/* 2. Edit profile */}
                      <button
                        type="button"
                        onClick={() => {
                          setIsActionMenuOpen(false);
                          setIsEditProfileOpen(true);
                        }}
                        className="w-full flex items-center gap-3.5 px-4 py-2.5 text-[13px] text-slate-800 dark:text-[#e9edef] hover:bg-slate-100 dark:hover:bg-[#182229] transition-colors text-left cursor-pointer select-none"
                      >
                        <Pencil className="w-4 h-4 text-slate-500 dark:text-[#8696a0] shrink-0" />
                        <span>Edit profile</span>
                      </button>

                      {/* 3. Delete chat */}
                      <button
                        type="button"
                        onClick={() => {
                          setIsActionMenuOpen(false);
                          setIsDeleteChatOpen(true);
                        }}
                        className="w-full flex items-center gap-3.5 px-4 py-2.5 text-[13px] text-slate-800 dark:text-[#e9edef] hover:bg-slate-100 dark:hover:bg-[#182229] transition-colors text-left cursor-pointer select-none"
                      >
                        <Trash2 className="w-4 h-4 text-slate-500 dark:text-[#8696a0] shrink-0" />
                        <span>Delete chat</span>
                      </button>

                      {/* 4. Block / Unblock Contact */}
                      <button
                        type="button"
                        onClick={() => {
                          setIsActionMenuOpen(false);
                          setIsBlockModalOpen(true);
                        }}
                        className="w-full flex items-center gap-3.5 px-4 py-2.5 text-[13px] text-slate-800 dark:text-[#e9edef] hover:bg-slate-100 dark:hover:bg-[#182229] transition-colors text-left cursor-pointer select-none"
                      >
                        {activeCustomer.optOut ? (
                          <>
                            <ShieldCheck className="w-4 h-4 text-slate-500 dark:text-[#8696a0] shrink-0" />
                            <span>Unblock</span>
                          </>
                        ) : (
                          <>
                            <Ban className="w-4 h-4 text-slate-500 dark:text-[#8696a0] shrink-0" />
                            <span>Block</span>
                          </>
                        )}
                      </button>

                      {/* 5. Delete Contact */}
                      <button
                        type="button"
                        onClick={() => {
                          setIsActionMenuOpen(false);
                          setIsDeleteContactOpen(true);
                        }}
                        className="w-full flex items-center gap-3.5 px-4 py-2.5 text-[13px] text-slate-800 dark:text-[#e9edef] hover:bg-slate-100 dark:hover:bg-[#182229] transition-colors text-left cursor-pointer select-none"
                      >
                        <UserX className="w-4 h-4 text-slate-500 dark:text-[#8696a0] shrink-0" />
                        <span>Delete contact</span>
                      </button>
                    </div>
                  </>
                )}
              </div>
            </div>
          </div>

          {/* Message Stream */}
          <div ref={messagesContainerRef} className="flex-1 overflow-y-auto p-4 pt-14 space-y-3">
            {isLoadingMessages ? (
              <div className="text-center text-xs text-[#54656f] dark:text-[#8696a0] py-8">Loading messages...</div>
            ) : messages.length === 0 ? (
              <div className="text-center text-xs text-[#54656f] dark:text-[#8696a0] py-12">
                No messages yet. Send a message or dispatch an approved template below.
              </div>
            ) : (
              messages.map((m, idx) => {
                const isOutbound = m.direction === 'outbound';
                const isInternal = m.isInternalNote;
                const showSep = shouldShowDateSeparator(messages, idx);

                return (
                  <React.Fragment key={m._id}>
                    {/* Date Separator */}
                    {showSep && (
                      <div className="flex items-center gap-2 my-2">
                        <div className="flex-1 h-px bg-[#d1d7db]/60 dark:bg-[#202c33]" />
                        <span className="text-[10px] font-semibold text-[#8696a0] bg-[#efeae2] dark:bg-[#182229] border border-transparent dark:border-[#222d34] px-2.5 py-0.5 rounded-full select-none shadow-2xs">
                          {getDateLabel(m.createdAt)}
                        </span>
                        <div className="flex-1 h-px bg-[#d1d7db]/60 dark:bg-[#202c33]" />
                      </div>
                    )}

                    {isInternal ? (
                      <div className="max-w-md mx-auto p-3 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-700/60 rounded-xl shadow-xs text-xs">
                        {m.replyTo && (
                          <div
                            onClick={(e) => {
                              e.stopPropagation();
                              scrollToQuotedMessage(m.replyTo!.messageId);
                            }}
                            className="mb-1.5 p-1.5 rounded-lg border-l-4 border-amber-600 bg-amber-100/70 dark:bg-amber-900/40 text-[11px] leading-tight cursor-pointer"
                          >
                            <div className="font-bold text-amber-800 dark:text-amber-200">
                              {m.replyTo.senderName || 'Staff Agent'}
                            </div>
                            <div className="truncate text-amber-900/80 dark:text-amber-300">
                              {m.replyTo.content}
                            </div>
                          </div>
                        )}
                        <div className="flex items-center gap-1.5 text-[11px] font-semibold text-amber-900 dark:text-amber-200 mb-1">
                          <Lock className="w-3 h-3 text-amber-700 dark:text-amber-400" />
                          <span>Internal Note (Team only)</span>
                          <span className="text-[10px] text-amber-700 dark:text-amber-400 font-mono ml-auto">
                            {new Date(m.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                          </span>
                        </div>
                        <p className="text-amber-950 dark:text-amber-100 whitespace-pre-wrap">{m.content}</p>
                      </div>
                    ) : (
                      <div
                        id={`msg-${m._id}`}
                        className={`flex items-center gap-1.5 group relative transition-all duration-150 ${isOutbound ? 'justify-end' : 'justify-start'
                          } ${selectedMessageIds.includes(m._id)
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
                              className={`w-5 h-5 rounded-lg border flex items-center justify-center transition-all ${selectedMessageIds.includes(m._id)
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

                        {/* Reaction Picker Button (Smile Icon on Hover, WhatsApp Web Style) */}
                        {!isSelectionMode && (
                          <div className={`relative flex items-center shrink-0 ${isOutbound ? 'order-first' : 'order-last'}`}>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setBubbleMenuMessageId(null);
                                setReactionPickerMessageId(reactionPickerMessageId === m._id ? null : m._id);
                              }}
                              className={`message-reaction-trigger w-7 h-7 rounded-full flex items-center justify-center text-[#54656f] dark:text-[#8696a0] hover:text-[#111b21] dark:hover:text-[#e9edef] bg-white/95 dark:bg-[#202c33]/95 hover:bg-white dark:hover:bg-[#202c33] border border-slate-200/70 dark:border-[#374248]/70 shadow-2xs transition-all cursor-pointer ${reactionPickerMessageId === m._id
                                ? 'opacity-100 ring-2 ring-[#008069]'
                                : 'opacity-55 md:opacity-0 md:group-hover:opacity-100'
                                }`}
                              title="React to message"
                            >
                              <Smile className="w-4 h-4" />
                            </button>
                          </div>
                        )}

                        {/* Swipe Reply Gesture Visual Curve Icon (Mobile touch) */}
                        {swipingMessageId === m._id && swipeDistance > 0 && (
                          <div
                            className={`absolute top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-[#008069] text-white flex items-center justify-center shadow-lg transition-transform pointer-events-none z-30 ${isOutbound ? 'right-1' : 'left-1'
                              }`}
                            style={{
                              opacity: Math.min(swipeDistance / 30, 1),
                              transform: `translateY(-50%) scale(${Math.min(0.6 + (swipeDistance / 60), 1)})`
                            }}
                          >
                            <CornerUpLeft className="w-4 h-4" />
                          </div>
                        )}

                        {/* Message Bubble */}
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
                          className={`touch-pan-y max-w-[82%] sm:max-w-[70%] p-2.5 rounded-xl shadow-xs text-xs leading-relaxed relative group/bubble transition-all duration-75 select-text ${isOutbound
                            ? 'bg-[#d9fdd3] dark:bg-[#005c4b] text-[#111b21] dark:text-[#e9edef] rounded-tr-none'
                            : 'bg-white dark:bg-[#202c33] text-[#111b21] dark:text-[#e9edef] rounded-tl-none border border-[#e9edef] dark:border-transparent'
                            } ${highlightedMessageId === m._id
                              ? 'ring-2 ring-[#008069] ring-offset-2 animate-pulse'
                              : ''
                            }`}
                        >
                          {/* Floating Reaction Bar (Quick 6 WhatsApp Reactions) */}
                          {reactionPickerMessageId === m._id && (
                            <div
                              className={`message-reaction-picker absolute z-50 bg-white dark:bg-[#202c33] rounded-full px-2 py-1 shadow-2xl border border-slate-200/90 dark:border-[#374248] flex items-center gap-1 -top-11 animate-in fade-in zoom-in-95 select-none ${isOutbound ? 'right-0' : 'left-0'
                                }`}
                              onClick={(e) => e.stopPropagation()}
                            >
                              {REACTION_OPTIONS.map(({ id, label, Icon, color }) => (
                                <button
                                  key={id}
                                  type="button"
                                  onClick={() => handleSendReaction(m._id, id)}
                                  className={`w-7 h-7 sm:w-8 sm:h-8 rounded-full flex items-center justify-center hover:bg-slate-100 dark:hover:bg-[#182229] active:scale-95 transition-all cursor-pointer ${m.agentReaction === id ? 'bg-slate-100 dark:bg-[#182229] ring-2 ring-[#008069]' : ''
                                    }`}
                                  title={label}
                                >
                                  <Icon className={`w-4 h-4 sm:w-4.5 sm:h-4.5 ${color}`} />
                                </button>
                              ))}
                              <button
                                type="button"
                                onClick={() => setReactionPickerMessageId(null)}
                                className="w-5 h-5 rounded-full flex items-center justify-center text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 ml-0.5 cursor-pointer"
                                title="Close"
                              >
                                <X className="w-3 h-3" />
                              </button>
                            </div>
                          )}
                          {/* Quoted Message (if this message is a reply) */}
                          {m.replyTo && (
                            <div
                              onClick={(e) => {
                                e.stopPropagation();
                                scrollToQuotedMessage(m.replyTo!.messageId);
                              }}
                              className={`mb-2 p-1.5 rounded-lg border-l-4 text-[11px] leading-snug cursor-pointer select-none transition ${isOutbound
                                ? 'bg-black/5 dark:bg-black/25 border-[#008069] dark:border-emerald-400 text-slate-800 dark:text-slate-200 hover:bg-black/10'
                                : 'bg-slate-100 dark:bg-[#182229] border-teal-600 dark:border-teal-400 text-slate-800 dark:text-slate-200 hover:bg-slate-200/70'
                                }`}
                            >
                              <div className="font-bold text-[10.5px] text-[#008069] dark:text-emerald-400 truncate mb-0.5">
                                {m.replyTo.senderName || (m.replyTo.direction === 'outbound' ? 'You' : activeCustomer.name || activeCustomer.phone)}
                              </div>
                              <div className="truncate text-slate-600 dark:text-slate-300 text-[10.5px]">
                                {m.replyTo.content}
                              </div>
                            </div>
                          )}

                          {/* Top-Right Dropdown Arrow Button (WhatsApp Web Style) */}
                          {!isSelectionMode && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setReactionPickerMessageId(null);
                                setBubbleMenuMessageId(bubbleMenuMessageId === m._id ? null : m._id);
                              }}
                              className={`message-menu-trigger absolute top-1 right-1 w-5 h-5 rounded-full flex items-center justify-center transition-all cursor-pointer z-20 ${bubbleMenuMessageId === m._id
                                ? 'opacity-100 bg-black/15 dark:bg-white/20 text-slate-900 dark:text-white'
                                : 'opacity-70 md:opacity-0 md:group-hover/bubble:opacity-100 hover:opacity-100 bg-black/5 dark:bg-white/10 hover:bg-black/15 text-slate-600 dark:text-slate-300'
                                }`}
                              title="Message options"
                            >
                              <ChevronDown className="w-3.5 h-3.5" />
                            </button>
                          )}

                          {/* Top-Right Dropdown Menu */}
                          {bubbleMenuMessageId === m._id && (
                            <div
                              className="message-bubble-menu absolute right-1 top-6 w-44 bg-white dark:bg-[#202c33] border border-slate-200 dark:border-[#374248] rounded-xl shadow-2xl py-1 z-40 text-xs animate-in fade-in zoom-in-95 overflow-hidden"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <button
                                type="button"
                                onClick={() => {
                                  setBubbleMenuMessageId(null);
                                  handleSetReply(m);
                                }}
                                className="w-full flex items-center gap-2.5 px-3 py-2 text-slate-700 dark:text-[#e9edef] hover:bg-slate-100 dark:hover:bg-[#182229] transition cursor-pointer text-left"
                              >
                                <CornerUpLeft className="w-3.5 h-3.5 text-slate-500 dark:text-[#8696a0]" />
                                <span>Reply</span>
                              </button>

                              <button
                                type="button"
                                onClick={() => {
                                  setBubbleMenuMessageId(null);
                                  setReactionPickerMessageId(m._id);
                                }}
                                className="w-full flex items-center gap-2.5 px-3 py-2 text-slate-700 dark:text-[#e9edef] hover:bg-slate-100 dark:hover:bg-[#182229] transition cursor-pointer text-left"
                              >
                                <Smile className="w-3.5 h-3.5 text-slate-500 dark:text-[#8696a0]" />
                                <span>React to message</span>
                              </button>

                              <button
                                type="button"
                                onClick={() => {
                                  setBubbleMenuMessageId(null);
                                  setForwardingMessages([m]);
                                }}
                                className="w-full flex items-center gap-2.5 px-3 py-2 text-slate-700 dark:text-[#e9edef] hover:bg-slate-100 dark:hover:bg-[#182229] transition cursor-pointer text-left"
                              >
                                <Forward className="w-3.5 h-3.5 text-slate-500 dark:text-[#8696a0]" />
                                <span>Forward</span>
                              </button>

                              <button
                                type="button"
                                onClick={() => {
                                  setBubbleMenuMessageId(null);
                                  handleCopyMessage(m.content);
                                }}
                                className="w-full flex items-center gap-2.5 px-3 py-2 text-slate-700 dark:text-[#e9edef] hover:bg-slate-100 dark:hover:bg-[#182229] transition cursor-pointer text-left"
                              >
                                <Copy className="w-3.5 h-3.5 text-slate-500 dark:text-[#8696a0]" />
                                <span>Copy</span>
                              </button>

                              <button
                                type="button"
                                onClick={() => {
                                  setBubbleMenuMessageId(null);
                                  setIsSelectionMode(true);
                                  setSelectedMessageIds([m._id]);
                                }}
                                className="w-full flex items-center gap-2.5 px-3 py-2 text-slate-700 dark:text-[#e9edef] hover:bg-slate-100 dark:hover:bg-[#182229] transition cursor-pointer text-left"
                              >
                                <CheckSquare className="w-3.5 h-3.5 text-slate-500 dark:text-[#8696a0]" />
                                <span>Select message</span>
                              </button>

                              <button
                                type="button"
                                onClick={() => {
                                  setBubbleMenuMessageId(null);
                                  handleDeleteSingleMessage(m._id);
                                }}
                                className="w-full flex items-center gap-2.5 px-3 py-2 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition cursor-pointer text-left border-t border-slate-100 dark:border-[#374248]"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                                <span>Delete</span>
                              </button>
                            </div>
                          )}

                          {!isOutbound && m.senderType && m.senderType !== 'customer' && (
                            <div className="text-[10px] font-semibold text-[#008069] dark:text-emerald-400 mb-1">
                              {m.senderType.toUpperCase()}
                            </div>
                          )}

                          {m.messageType === 'template' && (
                            <div className="flex items-center gap-1.5 text-[10px] font-medium text-[#008069] dark:text-emerald-400 mb-1 pb-1 border-b border-black/5 dark:border-white/10">
                              <Sparkles className="w-3 h-3 shrink-0" />
                              <span>Meta Template Message</span>
                            </div>
                          )}
                          <p className="whitespace-pre-wrap break-words pr-4">{m.content}</p>

                          <div className="flex items-center justify-end gap-1 mt-1 text-[10px] text-[#667781] dark:text-[#8696a0] font-mono select-none">
                            <span>
                              {new Date(m.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                            </span>
                            {isOutbound && (
                              <span>
                                {m.status === 'read' ? (
                                  <CheckCheck className="w-3.5 h-3.5 text-[#53bdeb]" />
                                ) : m.status === 'delivered' ? (
                                  <CheckCheck className="w-3.5 h-3.5 text-[#667781] dark:text-[#8696a0]" />
                                ) : (
                                  <Check className="w-3.5 h-3.5 text-[#667781] dark:text-[#8696a0]" />
                                )}
                              </span>
                            )}
                          </div>

                          {/* Reaction Badge on Bottom Corner (WhatsApp Style) */}
                          {(m.agentReaction || m.customerReaction) && (
                            <div
                              onClick={(e) => {
                                e.stopPropagation();
                                if (m.agentReaction) handleSendReaction(m._id, m.agentReaction);
                              }}
                              className="absolute -bottom-2.5 right-2 bg-white dark:bg-[#202c33] border border-slate-200 dark:border-[#374248] rounded-full px-1.5 py-0.5 shadow-2xs flex items-center gap-1 cursor-pointer select-none hover:scale-105 transition"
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
            <div ref={messagesEndRef} className="h-6 md:h-3 shrink-0" />
          </div>

          {/* Composer Footer */}
          <div className="px-3 pt-2.5 pb-2 md:p-3 bg-[#f0f2f5] dark:bg-[#202c33] border-t border-[#d1d7db] dark:border-[#202c33] shrink-0">
            {/* Inline send error */}
            {sendError && (
              <div className="mb-2 px-3 py-1.5 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800/60 rounded-lg text-[11px] text-red-700 dark:text-red-300 flex items-center justify-between gap-2">
                <span>{sendError}</span>
                <button onClick={() => setSendError(null)} className="shrink-0 text-red-400 hover:text-red-600 transition"><X className="w-3 h-3" /></button>
              </div>
            )}
            {/* Expandable Quick Actions Bar (Desktops & Phones via + Button) */}
            <div className={`overflow-hidden transition-all duration-200 ease-in-out ${showQuickActions ? 'max-h-20 opacity-100 pb-2.5' : 'max-h-0 opacity-0 pb-0 pointer-events-none'
              }`}>
              <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-none py-0.5">
                <button
                  type="button"
                  onClick={() => {
                    setIsSnippetsOpen(true);
                    setShowQuickActions(false);
                  }}
                  className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#111b21] dark:text-[#e9edef] bg-white dark:bg-[#2a3942] hover:bg-slate-50 dark:hover:bg-[#32424b] rounded-lg border border-[#d1d7db] dark:border-[#374248] shrink-0 shadow-2xs transition-all cursor-pointer hover:scale-[1.02]"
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
                  className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#111b21] dark:text-[#e9edef] bg-white dark:bg-[#2a3942] hover:bg-slate-50 dark:hover:bg-[#32424b] rounded-lg border border-[#d1d7db] dark:border-[#374248] shrink-0 shadow-2xs transition-all cursor-pointer hover:scale-[1.02]"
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
                  className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#111b21] dark:text-[#e9edef] bg-white dark:bg-[#2a3942] hover:bg-slate-50 dark:hover:bg-[#32424b] rounded-lg border border-[#d1d7db] dark:border-[#374248] shrink-0 shadow-2xs transition-all cursor-pointer hover:scale-[1.02]"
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
                    className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#111b21] dark:text-[#e9edef] bg-white dark:bg-[#2a3942] hover:bg-slate-50 dark:hover:bg-[#32424b] rounded-lg border border-[#d1d7db] dark:border-[#374248] shrink-0 shadow-2xs transition-all cursor-pointer hover:scale-[1.02]"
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
                  className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-white bg-[#008069] hover:bg-[#00725c] rounded-lg shrink-0 shadow-xs transition-all cursor-pointer hover:scale-[1.02]"
                  title="Dispatch Meta-Approved Template"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Template</span>
                </button>
              </div>
            </div>

            {/* ── Case 0: Contact is Blocked / Opted Out ── */}
            {activeCustomer.optOut ? (
              <div className="bg-rose-50/90 dark:bg-rose-950/60 backdrop-blur-xs p-3.5 sm:p-4 rounded-2xl border border-rose-200 dark:border-rose-800 text-center space-y-2 shadow-2xs animate-in fade-in duration-200">
                <div className="flex items-center justify-center gap-1.5 text-xs font-bold text-rose-700 dark:text-rose-300">
                  <Ban className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />
                  <span>Contact is Blocked / Opted Out</span>
                </div>
                <p className="text-[11px] text-rose-600 dark:text-rose-400 max-w-sm mx-auto leading-relaxed">
                  WhatsApp messaging and notifications are suspended for this contact.
                </p>
                <div className="pt-0.5">
                  <button
                    type="button"
                    onClick={() => setIsBlockModalOpen(true)}
                    className="px-3.5 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-rose-300 dark:border-rose-700 text-rose-700 dark:text-rose-300 text-xs font-bold hover:bg-rose-100 dark:hover:bg-rose-900/40 transition cursor-pointer shadow-2xs"
                  >
                    Unblock Contact
                  </button>
                </div>
              </div>
            ) : !windowStatus.isOpen && !isInternalNote ? (
              /* ── Case 1: 24h Customer Window Closed (Native WhatsApp Business Re-engagement UX) ── */
              <div className="bg-white/90 dark:bg-[#111b21]/90 backdrop-blur-xs p-3.5 sm:p-4 rounded-2xl border border-slate-200/80 dark:border-slate-800 text-center space-y-2.5 shadow-2xs animate-in fade-in duration-200">
                <div className="flex items-center justify-center gap-1.5 text-xs font-semibold text-slate-800 dark:text-slate-200">
                  <Clock className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                  <span>24-Hour Customer Care Window is Closed</span>
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 max-w-sm mx-auto leading-relaxed">
                  Meta WhatsApp policy requires an approved template message to resume messaging this customer.
                </p>
                <div className="flex items-center justify-center gap-2 pt-0.5">
                  <button
                    type="button"
                    onClick={() => setIsTemplateModalOpen(true)}
                    className="px-4 py-2 rounded-xl bg-[#008069] hover:bg-[#00725c] active:scale-95 text-white text-xs font-bold transition shadow-xs flex items-center gap-1.5 cursor-pointer"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Dispatch Template</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsInternalNote(true)}
                    className="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-[#2a3942] dark:hover:bg-[#32424b] text-slate-700 dark:text-slate-200 text-xs font-semibold transition cursor-pointer flex items-center gap-1.5"
                  >
                    <Lock className="w-3 h-3 text-amber-600 dark:text-amber-400" />
                    <span>Private Note</span>
                  </button>
                </div>
              </div>
            ) : (
              <>
                {/* ── Docked WhatsApp Reply Preview Banner ── */}
                {replyingToMessage && (
                  <div className="flex items-center justify-between p-2.5 bg-white dark:bg-[#1f2c34] border-l-4 border-[#008069] rounded-t-xl border-t border-r border-[#d1d7db] dark:border-[#2a3942] shadow-xs mb-1 animate-in slide-in-from-bottom-2">
                    <div className="min-w-0 flex-1 pr-2">
                      <div className="flex items-center gap-1.5 text-xs font-bold text-[#008069] dark:text-emerald-400">
                        <CornerUpLeft className="w-3.5 h-3.5" />
                        <span>{replyingToMessage.direction === 'outbound' ? 'You' : (activeCustomer.name || activeCustomer.phone)}</span>
                      </div>
                      <p className="text-xs text-[#54656f] dark:text-[#aebac1] truncate mt-0.5">
                        {replyingToMessage.content}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setReplyingToMessage(null)}
                      className="p-1 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#2a3942] transition cursor-pointer"
                      title="Cancel reply"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                )}

                {isInternalNote ? (
                  /* ── Case 2: Private Internal Team Note Composer ── */
                  <div className="space-y-2 animate-in fade-in duration-200">
                    <div className="flex items-center justify-between px-1 text-xs">
                      <div className="flex items-center gap-1.5 text-amber-800 dark:text-amber-300 font-semibold">
                        <Lock className="w-3.5 h-3.5" />
                        <span>Private Staff Note (Visible to clinic staff only)</span>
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
                          className="w-full px-3.5 py-2.5 text-sm rounded-2xl bg-amber-50/70 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-700/60 focus:border-amber-500 text-amber-950 dark:text-amber-100 placeholder-amber-700/60 focus:outline-none resize-none leading-snug transition"
                        />
                      </div>
                      <button
                        type="submit"
                        disabled={!inputText.trim() || isSending}
                        className="w-10 h-10 rounded-full flex items-center justify-center text-white shrink-0 shadow-xs transition bg-amber-600 hover:bg-amber-700 disabled:opacity-50 cursor-pointer"
                        title="Save internal note"
                      >
                        <Lock className="w-4 h-4" />
                      </button>
                    </form>
                  </div>
                ) : (
                  /* ── Case 3: Active WhatsApp Customer Conversation (Authentic WhatsApp Input Bar) ── */
                  <div className="space-y-2">
                    <form onSubmit={handleSendMessage} className="flex items-end gap-2">
                      {/* Expandable Quick Action Toggle (+) */}
                      <button
                        type="button"
                        onClick={() => setShowQuickActions(!showQuickActions)}
                        className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 border transition-all cursor-pointer ${showQuickActions
                          ? 'bg-emerald-500/15 text-[#008069] dark:text-emerald-400 border-emerald-500/40 rotate-45 shadow-xs'
                          : 'bg-white dark:bg-[#2a3942] text-[#54656f] dark:text-[#aebac1] hover:text-[#008069] dark:hover:text-emerald-400 border-[#d1d7db] dark:border-[#374248] shadow-2xs hover:scale-105 active:scale-95'
                          }`}
                        aria-label="Toggle Quick Actions"
                        title={showQuickActions ? 'Close Quick Actions' : 'Expand Quick Actions'}
                      >
                        <Plus className="w-4.5 h-4.5 transition-transform duration-200" />
                      </button>

                      {/* Internal Note Trigger Icon */}
                      <button
                        type="button"
                        onClick={() => setIsInternalNote(true)}
                        className="w-10 h-10 rounded-full flex items-center justify-center shrink-0 bg-white dark:bg-[#2a3942] text-[#54656f] dark:text-[#aebac1] hover:text-amber-600 dark:hover:text-amber-400 border border-[#d1d7db] dark:border-[#374248] shadow-2xs hover:scale-105 active:scale-95 transition cursor-pointer"
                        title="Add private internal team note"
                      >
                        <Lock className="w-4 h-4" />
                      </button>

                      {/* WhatsApp Pill Input */}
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
                          className="w-full px-4 py-2.5 text-sm rounded-2xl border border-transparent bg-white dark:bg-[#2a3942] focus:border-[#008069] text-[#111b21] dark:text-[#e9edef] placeholder:text-[#8696a0] focus:outline-none resize-none leading-snug shadow-2xs transition"
                        />
                        {inputText.length > 800 && (
                          <span className={`absolute bottom-1.5 right-2 text-[10px] font-mono select-none pointer-events-none ${inputText.length > 950 ? 'text-red-500' : 'text-amber-600'
                            }`}>
                            {inputText.length}/1024
                          </span>
                        )}
                      </div>

                      {/* WhatsApp Primary Send Button */}
                      <button
                        type="submit"
                        disabled={!inputText.trim() || isSending}
                        className="w-10 h-10 rounded-full flex items-center justify-center text-white shrink-0 shadow-xs transition bg-[#008069] hover:bg-[#00725c] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                        title="Send WhatsApp message"
                      >
                        <Send className="w-4 h-4" />
                      </button>
                    </form>
                  </div>
                )}
              </>
            )}

            {/* Native WhatsApp Mobile Bottom Bezel Chin */}
            <div className="h-5 sm:h-6 md:hidden w-full shrink-0 select-none pointer-events-none pb-[env(safe-area-inset-bottom,0px)]" />
          </div>
        </div>
      ) : (
        <div className="hidden md:flex flex-1 flex-col items-center justify-center bg-[#f0f2f5] dark:bg-[#111b21] text-[#54656f] dark:text-[#8696a0] p-8 text-center">
          <div className="w-16 h-16 rounded-full bg-white dark:bg-[#202c33] flex items-center justify-center shadow-xs border border-[#e9edef] dark:border-[#2a3942] mb-3">
            <User className="w-8 h-8 text-[#008069] dark:text-emerald-400" />
          </div>
          <h3 className="text-base font-semibold text-[#111b21] dark:text-[#e9edef] mb-1">Pick a Patient Conversation</h3>
          <p className="text-xs text-[#54656f] dark:text-[#8696a0] max-w-sm">
            Select a conversation from the left queue to view chat history, add private team notes, or schedule an appointment.
          </p>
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

      {/* ── Selection Mode Action Bar (WhatsApp Web Style) ── */}
      {isSelectionMode && (
        <div className="fixed sm:absolute inset-x-0 bottom-0 bg-white/95 dark:bg-[#202c33]/95 backdrop-blur-md border-t border-slate-200 dark:border-[#374248] p-3 flex items-center justify-between z-40 shadow-2xl animate-in slide-in-from-bottom duration-150">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => {
                setIsSelectionMode(false);
                setSelectedMessageIds([]);
              }}
              className="p-1.5 rounded-full hover:bg-slate-100 dark:hover:bg-[#2a3942] text-slate-500 dark:text-slate-400 transition cursor-pointer"
              title="Cancel selection"
            >
              <X className="w-5 h-5" />
            </button>
            <span className="text-xs sm:text-sm font-semibold text-slate-800 dark:text-[#e9edef]">
              {selectedMessageIds.length} selected
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={selectedMessageIds.length === 0}
              onClick={handleCopySelectedMessages}
              className="px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-[#374248] hover:bg-slate-100 dark:hover:bg-[#2a3942] text-slate-700 dark:text-slate-300 disabled:opacity-40 transition cursor-pointer flex items-center gap-1.5 text-xs font-semibold"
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
              className="px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-[#374248] hover:bg-slate-100 dark:hover:bg-[#2a3942] text-slate-700 dark:text-slate-300 disabled:opacity-40 transition cursor-pointer flex items-center gap-1.5 text-xs font-semibold"
              title="Forward selected"
            >
              <Forward className="w-3.5 h-3.5" />
              <span>Forward</span>
            </button>

            <button
              type="button"
              disabled={selectedMessageIds.length === 0}
              onClick={handleDeleteSelectedMessages}
              className="px-2.5 py-1.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-600 dark:text-rose-400 hover:bg-rose-100 dark:hover:bg-rose-900/60 disabled:opacity-40 transition cursor-pointer flex items-center gap-1.5 text-xs font-semibold"
              title="Delete selected"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Delete</span>
            </button>
          </div>
        </div>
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
        <div className="fixed bottom-6 right-6 z-50 flex items-center gap-2 px-4 py-2.5 rounded-2xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 shadow-xl text-xs font-semibold animate-in fade-in slide-in-from-bottom-3 duration-200">
          {toastNotice.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-400 dark:text-emerald-600 shrink-0" />
          ) : (
            <AlertTriangle className="w-4 h-4 text-rose-400 dark:text-rose-600 shrink-0" />
          )}
          <span>{toastNotice.message}</span>
        </div>
      )}
    </div>
  );
};
