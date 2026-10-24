'use client';

import React, { useState, useEffect, useRef } from 'react';
import { Customer, Message, Tenant, MetaTemplate } from '@/types';
import { apiClient } from '@/lib/api';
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
  Calendar
} from 'lucide-react';
import { SnippetsModal } from './SnippetsModal';
import { QuickButtonsModal } from './QuickButtonsModal';
import { PdfModal } from './PdfModal';
import { CustomerDrawer } from './CustomerDrawer';
import { DispatchTemplateModal } from '../templates/DispatchTemplateModal';

interface ChatsViewProps {
  tenant: Tenant | null;
  activeCustomer: Customer | null;
  onSelectCustomer: (customer: Customer | null) => void;
  onRefreshWallet: () => void;
  onOpenTemplates: () => void;
  onOpenCalendar?: () => void;
}

export const ChatsView: React.FC<ChatsViewProps> = ({
  tenant,
  activeCustomer,
  onSelectCustomer,
  onRefreshWallet,
  onOpenTemplates,
  onOpenCalendar,
}) => {
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [messages, setMessages] = useState<Message[]>([]);
  const [selectedQueue, setSelectedQueue] = useState<string>('all');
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

  // Modals
  const [isSnippetsOpen, setIsSnippetsOpen] = useState(false);
  const [isButtonsOpen, setIsButtonsOpen] = useState(false);
  const [isPdfOpen, setIsPdfOpen] = useState(false);
  const [isTemplateModalOpen, setIsTemplateModalOpen] = useState(false);
  const [approvedTemplates, setApprovedTemplates] = useState<MetaTemplate[]>([]);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const searchDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Debounce search input
  const handleSearchChange = (val: string) => {
    setSearchQuery(val);
    if (searchDebounceRef.current) clearTimeout(searchDebounceRef.current);
    searchDebounceRef.current = setTimeout(() => setDebouncedSearch(val), 300);
  };

  // Fetch customers list
  const fetchCustomers = async () => {
    if (!tenant) return;
    setIsLoadingCustomers(true);
    try {
      let url = `/api/customers?tenantId=${tenant.id}&limit=100`;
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

      const res = await apiClient(url);
      setCustomers(res.customers || []);

      // If active customer not set or no longer exists, select first only on desktop
      if (!activeCustomer && res.customers && res.customers.length > 0) {
        if (typeof window !== 'undefined' && window.innerWidth >= 768) {
          onSelectCustomer(res.customers[0]);
        }
      }
    } catch (err) {
      console.error('Failed to fetch customers:', err);
    } finally {
      setIsLoadingCustomers(false);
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

  useEffect(() => {
    fetchCustomers();
    fetchTemplates();
  }, [tenant, selectedQueue, debouncedSearch]);

  useEffect(() => {
    if (activeCustomer) {
      fetchMessages(activeCustomer._id);
      setIsInternalNote(false); // Reset note mode when switching customers
      setSendError(null);
    } else {
      setMessages([]);
    }
  }, [activeCustomer?._id]);

  const messagesContainerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    // Scroll only the message container, never the window
    if (messagesContainerRef.current) {
      messagesContainerRef.current.scrollTop = messagesContainerRef.current.scrollHeight;
    }
  }, [messages]);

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
    setInputText('');

    try {
      if (isInternalNote) {
        // Post internal note
        await apiClient(`/api/customers/${activeCustomer._id}/notes?tenantId=${tenant.id}`, {
          method: 'POST',
          body: JSON.stringify({ content, note: content, tenantId: tenant.id }),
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
          }),
        });
        onRefreshWallet();
      }

      await fetchMessages(activeCustomer._id);
      await fetchCustomers();
    } catch (err: any) {
      setSendError(err.message || 'Failed to send message.');
      setInputText(content); // Restore so user doesn't lose their message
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
    <div className="flex-1 flex overflow-hidden bg-white select-none relative">
      {/* ── COLUMN 1 & 2: QUEUES & CONVERSATION LIST ── */}
      <div
        className={`w-full md:w-80 lg:w-96 border-r border-[#e9edef] flex flex-col h-full bg-[#f0f2f5]/40 shrink-0 ${
          activeCustomer ? 'hidden md:flex' : 'flex'
        }`}
      >
        {/* Streamlined Search & Queue Control (Reclaimed vertical space) */}
        <div className="p-2.5 bg-white border-b border-[#e9edef] space-y-2">
          {/* Search Box */}
          <div className="relative">
            <span className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-[#8696a0]">
              <Search className="w-3.5 h-3.5" />
            </span>
            <input
              type="text"
              placeholder="Search contacts by name or phone..."
              value={searchQuery}
              onChange={(e) => handleSearchChange(e.target.value)}
              className="w-full pl-9 pr-3 py-1.5 text-base md:text-xs bg-[#f0f2f5] border border-[#e9edef] rounded-lg focus:outline-none focus:bg-white focus:border-[#008069] transition"
            />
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
                className={`px-3 py-1 rounded-full text-xs font-medium whitespace-nowrap transition flex items-center gap-1.5 ${
                  selectedQueue === q.id
                    ? 'bg-[#008069] text-white shadow-xs'
                    : 'bg-[#f0f2f5] text-[#54656f] hover:bg-[#e9edef]'
                }`}
              >
                <span>{q.label}</span>
                {q.id === 'all' && (
                  <span
                    className={`text-[10px] px-1.5 py-0.2 rounded-full font-bold ${
                      selectedQueue === q.id ? 'bg-white/25 text-white' : 'bg-[#e2e8f0] text-[#54656f]'
                    }`}
                  >
                    {customers.length}
                  </span>
                )}
              </button>
            ))}
          </div>
        </div>

        {/* Customer Feed */}
        <div className="flex-1 overflow-y-auto divide-y divide-[#e9edef]/60">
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
                  className={`p-3.5 flex items-start gap-3 cursor-pointer transition ${
                    isSelected ? 'bg-[#ebebeb]' : 'hover:bg-[#f5f6f6] bg-white'
                  }`}
                >
                  <div className="relative shrink-0">
                    <div className="w-11 h-11 rounded-full bg-[#008069]/10 text-[#008069] border border-[#008069]/20 flex items-center justify-center font-bold text-sm">
                      {initial}
                    </div>
                    {hasUnread && !isSelected && (
                      <span className="absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full bg-[#008069] border-2 border-white" />
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between mb-0.5">
                      <span className={`text-sm md:text-xs truncate ${hasUnread && !isSelected ? 'font-bold text-[#111b21]' : 'font-semibold text-[#111b21]'}`}>
                        {c.name || c.phone}
                      </span>
                      {c.lastInteraction && (
                        <span className="text-[10px] text-[#8696a0] shrink-0 font-mono">
                          {new Date(c.lastInteraction).toLocaleTimeString([], {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center justify-between gap-1">
                      <span className={`text-[11px] truncate flex-1 ${hasUnread && !isSelected ? 'text-[#111b21] font-medium' : 'text-[#8696a0]'}`}>
                        {preview ?? c.phone}
                      </span>
                      <div className="flex items-center gap-1 shrink-0">
                        {c.slaBreached && (
                          <span className="px-1.5 py-0.2 rounded text-[9px] font-bold bg-red-100 text-red-700">
                            SLA
                          </span>
                        )}
                        {c.tags && c.tags.length > 0 && (
                          <span className="hidden sm:inline-block px-1.5 py-0.2 rounded text-[9px] bg-[#008069]/10 text-[#008069] font-medium truncate max-w-[60px]">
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
        </div>
      </div>

      {/* ── COLUMN 3: ACTIVE CONVERSATION THREAD ── */}
      {activeCustomer ? (
        <div
          className={`flex-1 flex flex-col h-full bg-[#efeae2] relative min-w-0 ${
            activeCustomer ? 'flex w-full' : 'hidden md:flex'
          }`}
        >
          {/* Thread Header */}
          <div className="h-[54px] px-3 md:px-4 border-b border-[#d1d7db] bg-[#f0f2f5] flex items-center justify-between shrink-0 select-none shadow-xs">
            {/* Customer Info & Mobile Back Button */}
            <div className="flex items-center gap-2 min-w-0">
              {/* Back to chat list on mobile */}
              <button
                onClick={() => onSelectCustomer(null)}
                className="md:hidden p-1.5 -ml-1 rounded-full hover:bg-black/5 text-[#54656f] transition shrink-0"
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
                  <div className="text-xs md:text-sm font-bold text-[#111b21] flex items-center gap-2 truncate">
                    <span className="truncate">{activeCustomer.name}</span>
                    <span className="text-[11px] font-normal text-[#54656f] font-mono hidden sm:inline">
                      {activeCustomer.phone}
                    </span>
                  </div>
                  <div className="text-[11px] text-[#54656f] font-medium truncate">
                    {windowStatus.text}
                  </div>
                </div>
              </div>
            </div>

            {/* Action Bar */}
            <div className="flex items-center gap-1.5 shrink-0">
              {/* Desktop Quick Modals */}
              <div className="hidden md:flex items-center gap-1.5">
                <button
                  onClick={() => setIsSnippetsOpen(true)}
                  className="flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-[#54656f] hover:text-[#111b21] hover:bg-white rounded-md border border-[#d1d7db] transition"
                  title="Canned Shortcuts"
                >
                  <FileText className="w-3.5 h-3.5 text-[#008069]" />
                  <span className="hidden sm:inline">Snippets</span>
                </button>

                <button
                  onClick={() => setIsButtonsOpen(true)}
                  className="flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-[#54656f] hover:text-[#111b21] hover:bg-white rounded-md border border-[#d1d7db] transition"
                  title="Interactive Buttons"
                >
                  <MousePointerClick className="w-3.5 h-3.5 text-[#008069]" />
                  <span className="hidden sm:inline">Buttons</span>
                </button>

                <button
                  onClick={() => setIsPdfOpen(true)}
                  className="flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-[#54656f] hover:text-[#111b21] hover:bg-white rounded-md border border-[#d1d7db] transition"
                  title="Send PDF Document"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5 text-[#008069]" />
                  <span className="hidden sm:inline">PDF Receipt</span>
                </button>

                {onOpenCalendar && (
                  <button
                    onClick={onOpenCalendar}
                    className="flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-[#54656f] hover:text-[#111b21] hover:bg-white rounded-md border border-[#d1d7db] transition"
                    title="Book Appointment Slot for this Customer"
                  >
                    <Calendar className="w-3.5 h-3.5 text-[#008069]" />
                    <span className="hidden sm:inline">Book Slot</span>
                  </button>
                )}

                <button
                  onClick={() => setIsTemplateModalOpen(true)}
                  className="flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-white bg-[#008069] hover:bg-[#00725c] rounded-md shadow-xs transition"
                  title="Send Approved Template"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Template</span>
                </button>
              </div>

              {/* CRM Info Toggle Button (both mobile and desktop) */}
              <button
                onClick={() => setIsDrawerOpen(!isDrawerOpen)}
                className={`p-1.5 rounded-md border border-[#d1d7db] transition ${
                  isDrawerOpen ? 'bg-white text-[#008069]' : 'text-[#54656f] hover:bg-white'
                }`}
                title="Toggle Contact Profile"
              >
                <Info className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Message Stream */}
          <div ref={messagesContainerRef} className="flex-1 overflow-y-auto p-4 space-y-3">
            {isLoadingMessages ? (
              <div className="text-center text-xs text-[#54656f] py-8">Loading messages...</div>
            ) : messages.length === 0 ? (
              <div className="text-center text-xs text-[#54656f] py-12">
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
                        <div className="flex-1 h-px bg-[#d1d7db]/60" />
                        <span className="text-[10px] font-semibold text-[#8696a0] bg-[#efeae2] px-2.5 py-0.5 rounded-full select-none">
                          {getDateLabel(m.createdAt)}
                        </span>
                        <div className="flex-1 h-px bg-[#d1d7db]/60" />
                      </div>
                    )}

                    {isInternal ? (
                      <div className="max-w-md mx-auto p-3 bg-amber-50 border border-amber-200 rounded-xl shadow-xs text-xs">
                        <div className="flex items-center gap-1.5 text-[11px] font-semibold text-amber-900 mb-1">
                          <Lock className="w-3 h-3 text-amber-700" />
                          <span>Internal Note (Team only)</span>
                          <span className="text-[10px] text-amber-700 font-mono ml-auto">
                            {new Date(m.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                          </span>
                        </div>
                        <p className="text-amber-950 whitespace-pre-wrap">{m.content}</p>
                      </div>
                    ) : (
                      <div className={`flex flex-col ${isOutbound ? 'items-end' : 'items-start'}`}>
                        <div
                          className={`max-w-[70%] p-2.5 rounded-lg shadow-xs text-xs leading-relaxed relative ${
                            isOutbound
                              ? 'bg-[#d9fdd3] text-[#111b21] rounded-tr-none'
                              : 'bg-white text-[#111b21] rounded-tl-none border border-[#e9edef]'
                          }`}
                        >
                          {!isOutbound && m.senderType && m.senderType !== 'customer' && (
                            <div className="text-[10px] font-semibold text-[#008069] mb-1">
                              {m.senderType.toUpperCase()}
                            </div>
                          )}
                          <p className="whitespace-pre-wrap break-words">{m.content}</p>
                          <div className="flex items-center justify-end gap-1 mt-1 text-[10px] text-[#667781] font-mono select-none">
                            <span>
                              {new Date(m.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                            </span>
                            {isOutbound && (
                              <span>
                                {m.status === 'read' ? (
                                  <CheckCheck className="w-3.5 h-3.5 text-[#53bdeb]" />
                                ) : m.status === 'delivered' ? (
                                  <CheckCheck className="w-3.5 h-3.5 text-[#667781]" />
                                ) : (
                                  <Check className="w-3.5 h-3.5 text-[#667781]" />
                                )}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                    )}
                  </React.Fragment>
                );
              })
            )}
            <div ref={messagesEndRef} />
          </div>

          {/* Composer Footer */}
          <div className="p-2.5 md:p-3 bg-[#f0f2f5] border-t border-[#d1d7db] shrink-0">
            {/* Inline send error */}
            {sendError && (
              <div className="mb-2 px-3 py-1.5 bg-red-50 border border-red-200 rounded-lg text-[11px] text-red-700 flex items-center justify-between gap-2">
                <span>{sendError}</span>
                <button onClick={() => setSendError(null)} className="shrink-0 text-red-400 hover:text-red-600 transition"><X className="w-3 h-3" /></button>
              </div>
            )}
            {/* Mobile Collapsible Quick Actions Bar (Smooth height & opacity animation) */}
            <div className={`md:hidden overflow-hidden transition-all duration-200 ease-in-out ${
              showQuickActions ? 'max-h-16 opacity-100 pb-2.5' : 'max-h-0 opacity-0 pb-0'
            }`}>
              <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-none">
                {onOpenCalendar && (
                  <button
                    type="button"
                    onClick={() => {
                      onOpenCalendar();
                      setShowQuickActions(false);
                    }}
                    className="flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-[#111b21] bg-white rounded-md border border-[#d1d7db] shrink-0 shadow-xs"
                  >
                    <Calendar className="w-3.5 h-3.5 text-[#008069]" />
                    <span>Book Slot</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setIsSnippetsOpen(true);
                    setShowQuickActions(false);
                  }}
                  className="flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-[#111b21] bg-white rounded-md border border-[#d1d7db] shrink-0 shadow-xs"
                >
                  <FileText className="w-3.5 h-3.5 text-[#008069]" />
                  <span>Snippets</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setIsButtonsOpen(true);
                    setShowQuickActions(false);
                  }}
                  className="flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-[#111b21] bg-white rounded-md border border-[#d1d7db] shrink-0 shadow-xs"
                >
                  <MousePointerClick className="w-3.5 h-3.5 text-[#008069]" />
                  <span>Buttons</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setIsPdfOpen(true);
                    setShowQuickActions(false);
                  }}
                  className="flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-[#111b21] bg-white rounded-md border border-[#d1d7db] shrink-0 shadow-xs"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5 text-[#008069]" />
                  <span>PDF Receipt</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setIsTemplateModalOpen(true);
                    setShowQuickActions(false);
                  }}
                  className="flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-white bg-[#008069] rounded-md shrink-0 shadow-xs"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Template</span>
                </button>
              </div>
            </div>

            {/* Mode Switch: Internal Note vs Customer Message (Compact & sleek) */}
            <div className="flex items-center justify-between mb-1.5 px-0.5">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setIsInternalNote(!isInternalNote)}
                  className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-medium transition border ${
                    isInternalNote
                      ? 'bg-amber-500 text-white border-amber-600 shadow-xs'
                      : 'bg-white text-[#54656f] border-[#d1d7db] hover:text-[#111b21] hover:bg-slate-50'
                  }`}
                  title={isInternalNote ? 'Switch back to WhatsApp reply' : 'Add private internal team note'}
                >
                  <Lock className="w-3 h-3" />
                  <span>{isInternalNote ? 'Private Team Note' : 'Internal Note'}</span>
                </button>

                {isInternalNote && (
                  <span className="text-[10px] text-amber-700 font-medium hidden sm:inline">
                    (Visible to clinic staff only)
                  </span>
                )}
              </div>

              {!windowStatus.isOpen && !isInternalNote && (
                <div className="text-[10px] text-amber-800 font-medium flex items-center gap-1 bg-amber-50 px-2 py-0.5 rounded border border-amber-200">
                  <AlertTriangle className="w-3 h-3 text-amber-600" />
                  <span className="hidden sm:inline">24h closed: dispatch template to reply</span>
                  <span className="sm:hidden">Template required</span>
                </div>
              )}
            </div>

            {/* Input Box & Action */}
            <form onSubmit={handleSendMessage} className="flex items-end gap-2">
              {/* Mobile Quick Action Toggle (+) */}
              <button
                type="button"
                onClick={() => setShowQuickActions(!showQuickActions)}
                className={`md:hidden w-10 h-10 rounded-full flex items-center justify-center shrink-0 border transition ${
                  showQuickActions
                    ? 'bg-black/10 text-[#111b21] border-[#d1d7db]'
                    : 'bg-white text-[#54656f] border-[#d1d7db] hover:bg-slate-50'
                }`}
                aria-label="Toggle Quick Actions"
              >
                {showQuickActions ? <X className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
              </button>

              <div className="relative flex-1">
                <textarea
                  rows={2}
                  value={inputText}
                  onChange={(e) => setInputText(e.target.value)}
                  onKeyDown={handleKeyDown}
                  placeholder={
                    isInternalNote
                      ? 'Write a private note for team members...'
                      : windowStatus.isOpen
                      ? 'Type a WhatsApp message (Enter to send, Shift+Enter for newline)...'
                      : 'Customer window closed. Click Template button above to re-engage...'
                  }
                  disabled={!windowStatus.isOpen && !isInternalNote}
                  maxLength={1024}
                  className={`w-full px-3 py-2 text-base md:text-xs border rounded-lg focus:outline-none resize-none disabled:bg-[#f0f2f5] disabled:cursor-not-allowed leading-snug transition ${
                    inputText.length > 800 ? 'pb-5' : ''
                  } ${
                    isInternalNote
                      ? 'bg-amber-50/70 border-amber-300 focus:border-amber-500 text-amber-950 placeholder-amber-700/60'
                      : 'bg-white border-[#d1d7db] focus:border-[#008069]'
                  }`}
                />
                {/* Character count */}
                {inputText.length > 800 && (
                  <span className={`absolute bottom-1.5 right-2 text-[10px] font-mono select-none pointer-events-none ${
                    inputText.length > 950 ? 'text-red-500' : 'text-amber-600'
                  }`}>
                    {inputText.length}/1024
                  </span>
                )}
              </div>

              <button
                type="submit"
                disabled={
                  (!windowStatus.isOpen && !isInternalNote) ||
                  !inputText.trim() ||
                  isSending
                }
                className={`w-10 h-10 rounded-full flex items-center justify-center text-white shrink-0 shadow-xs transition disabled:opacity-50 disabled:cursor-not-allowed ${
                  isInternalNote ? 'bg-amber-600 hover:bg-amber-700' : 'bg-[#008069] hover:bg-[#00725c]'
                }`}
                title={isInternalNote ? 'Save internal note' : 'Send WhatsApp message'}
              >
                {isInternalNote ? <Lock className="w-4 h-4" /> : <Send className="w-4 h-4" />}
              </button>
            </form>
          </div>
        </div>
      ) : (
        <div className="hidden md:flex flex-1 flex-col items-center justify-center bg-[#f0f2f5] text-[#54656f] p-8 text-center">
          <div className="w-16 h-16 rounded-full bg-white flex items-center justify-center shadow-xs border border-[#e9edef] mb-3">
            <User className="w-8 h-8 text-[#008069]" />
          </div>
          <h3 className="text-base font-semibold text-[#111b21] mb-1">Pick a Patient Conversation</h3>
          <p className="text-xs text-[#54656f] max-w-sm">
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
    </div>
  );
};
