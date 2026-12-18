'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Headphones,
  Loader2,
  Mail,
  MessageSquare,
  Phone,
  Send,
  ShieldCheck,
  AlertCircle,
} from 'lucide-react';
import { apiClient } from '@/lib/api';
import { useBranch } from '@/context/BranchContext';
import { SalonSelect } from '@/components/salon/shared/SalonSelect';
import SupportAccessAuditPanel from './SupportAccessAuditPanel';

export interface SupportTicketMessage {
  _id?: string;
  senderType: 'customer' | 'hq_team' | 'system';
  senderName: string;
  senderEmail?: string;
  body: string;
  createdAt: string;
}

export interface SupportTicketItem {
  _id: string;
  ticketNumber: string;
  subject: string;
  category: string;
  priority: 'normal' | 'high' | 'urgent';
  status: 'open' | 'in_progress' | 'waiting_for_customer' | 'resolved' | 'closed';
  branchName?: string;
  affectedPage?: string;
  affectedPageLabel?: string;
  messages: SupportTicketMessage[];
  lastMessageAt: string;
  unreadByCustomer?: boolean;
  createdAt: string;
}

export interface SupportContactInfo {
  email: string;
  phone: string;
  whatsapp: string;
  hours: string;
}

const CATEGORY_OPTIONS = [
  { value: 'general', label: 'General Question / Message Tharo Team' },
  { value: 'payments_banking', label: 'Payments, Cashfree, Razorpay or Bank Setup' },
  { value: 'whatsapp_templates', label: 'WhatsApp Number, CoEx Sync or Meta Templates' },
  { value: 'pos_billing', label: 'POS Checkout, Split Pay, Discounts or GST Invoices' },
  { value: 'inventory_payroll', label: 'Inventory FEFO, Transfers or Staff Payroll' },
  { value: 'appointments_forms', label: 'Appointments, Packages, Loyalty or Consent Forms' },
  { value: 'branches_access', label: 'Multi-Branch Setup, Staff Roles, Invites or 2FA' },
  { value: 'billing_plan', label: 'Tharo Plan Subscription, Pipo Credits or Wallet' },
  { value: 'bug_report', label: 'Report an Error or Page Issue' },
  { value: 'feature_request', label: 'Request Onboarding Call or New Feature' },
];

const AFFECTED_PAGE_OPTIONS = [
  { value: '', label: 'General / Not Specific to One Page' },
  { value: 'dashboard', label: 'Dashboard & Reports' },
  { value: 'schedule', label: 'Schedule & Appointments' },
  { value: 'pos', label: 'POS & Checkout' },
  { value: 'clients', label: 'Clients & CRM' },
  { value: 'services', label: 'Services Menu' },
  { value: 'staff', label: 'Staff, Attendance & Payroll' },
  { value: 'invoices', label: 'Invoices & GST Ledger' },
  { value: 'inventory', label: 'Inventory & Stock Transfers' },
  { value: 'expenses', label: 'Expenses' },
  { value: 'waitlist', label: 'Walk-In Waitlist' },
  { value: 'loyalty', label: 'Loyalty, Packages & Gift Cards' },
  { value: 'forms', label: 'Digital Consent Forms' },
  { value: 'whatsapp_chats', label: 'WhatsApp Chats, Broadcast & Templates' },
  { value: 'settings_payments', label: 'Settings: Cashfree, Razorpay & Banking' },
  { value: 'settings_branches', label: 'Settings: Branches, Roles & 2FA' },
];

const PRIORITY_OPTIONS = [
  { value: 'normal', label: 'Normal' },
  { value: 'high', label: 'High' },
  { value: 'urgent', label: 'Urgent (Blocking Floor)' },
];

const STATUS_BADGE: Record<
  SupportTicketItem['status'],
  { label: string; cls: string }
> = {
  open: {
    label: 'Open',
    cls: 'bg-sky-500/12 text-sky-700 dark:text-sky-300 border-sky-500/25',
  },
  in_progress: {
    label: 'Team Reviewing',
    cls: 'bg-amber-500/12 text-amber-800 dark:text-amber-300 border-amber-500/25',
  },
  waiting_for_customer: {
    label: 'Awaiting Reply',
    cls: 'bg-emerald-500/12 text-[#0f766e] dark:text-teal-300 border-emerald-500/25',
  },
  resolved: {
    label: 'Resolved',
    cls: 'bg-slate-100 dark:bg-white/[0.08] text-slate-700 dark:text-zinc-300 border-slate-200/80 dark:border-white/[0.12]',
  },
  closed: {
    label: 'Closed',
    cls: 'bg-slate-100 dark:bg-white/[0.06] text-slate-500 dark:text-zinc-400 border-slate-200/70 dark:border-white/[0.08]',
  },
};

const CARD_CLASS =
  'p-4 sm:p-5 rounded-2xl bg-white dark:bg-[#14161c]/95 border border-slate-200/80 dark:border-white/[0.09] space-y-4 min-w-0';

const INPUT_CLASS =
  'w-full px-3 py-2 rounded-xl bg-white/95 dark:bg-white/[0.05] border border-slate-200/85 dark:border-white/[0.12] text-base sm:text-xs font-medium text-slate-900 dark:text-zinc-100 placeholder:text-slate-400 dark:placeholder:text-zinc-500 focus:outline-none focus:ring-2 focus:ring-slate-900/12 dark:focus:ring-white/15 focus:border-slate-400 dark:focus:border-white/25 transition';

export const SupportContactSection: React.FC = () => {
  const { currentBranch, selectedBranchId } = useBranch();
  const [contact, setContact] = useState<SupportContactInfo>({
    email: process.env.NEXT_PUBLIC_SUPPORT_EMAIL || 'support@tharo.tech',
    phone: process.env.NEXT_PUBLIC_SUPPORT_PHONE || '+91 98200 00000',
    whatsapp: process.env.NEXT_PUBLIC_SUPPORT_WHATSAPP || '+91 98200 00000',
    hours: 'Mon–Sat · 9:00 AM – 8:00 PM IST',
  });
  const [tickets, setTickets] = useState<SupportTicketItem[]>([]);
  const [selectedTicketId, setSelectedTicketId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Composer state
  const [category, setCategory] = useState('general');
  const [affectedPage, setAffectedPage] = useState('');
  const [priority, setPriority] = useState<'normal' | 'high' | 'urgent'>('normal');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Reply thread state
  const [replyText, setReplyText] = useState('');
  const [sendingReply, setSendingReply] = useState(false);

  const loadTickets = useCallback(async () => {
    try {
      const res = await apiClient<{
        contact?: SupportContactInfo;
        tickets?: SupportTicketItem[];
      }>('/api/support/tickets');
      if (res?.contact) setContact(res.contact);
      if (Array.isArray(res?.tickets)) {
        setTickets(res.tickets);
        setSelectedTicketId((prev) =>
          prev && res.tickets?.some((t) => t._id === prev)
            ? prev
            : res.tickets?.[0]?._id ?? null
        );
      }
    } catch {
      // Fallback to public contact-info endpoint if workspace isn't ready yet
      apiClient<{ contact?: SupportContactInfo }>('/api/support/contact-info')
        .then((res) => {
          if (res?.contact) setContact(res.contact);
        })
        .catch(() => {});
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await apiClient<{
          contact?: SupportContactInfo;
          tickets?: SupportTicketItem[];
        }>('/api/support/tickets');
        if (!active) return;
        if (res?.contact) setContact(res.contact);
        if (Array.isArray(res?.tickets)) {
          setTickets(res.tickets);
          setSelectedTicketId((prev) =>
            prev && res.tickets?.some((t) => t._id === prev)
              ? prev
              : res.tickets?.[0]?._id ?? null
          );
        }
      } catch {
        apiClient<{ contact?: SupportContactInfo }>('/api/support/contact-info')
          .then((res) => {
            if (active && res?.contact) setContact(res.contact);
          })
          .catch(() => {});
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const handleCopy = (value: string, key: string) => {
    if (!value) return;
    navigator.clipboard?.writeText(value).catch(() => {});
    setCopiedKey(key);
    window.setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 2000);
  };

  const handleSelectTicket = async (ticket: SupportTicketItem) => {
    setSelectedTicketId(ticket._id);
    if (ticket.unreadByCustomer) {
      setTickets((prev) =>
        prev.map((t) => (t._id === ticket._id ? { ...t, unreadByCustomer: false } : t))
      );
      apiClient(`/api/support/tickets/${encodeURIComponent(ticket._id)}/mark-read`, {
        method: 'POST',
      }).catch(() => {});
    }
  };

  const handleSubmitTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    const trimmedMsg = message.trim();
    if (trimmedMsg.length < 4) {
      setFeedback({ type: 'error', text: 'Please type a short message explaining how we can help.' });
      return;
    }

    setSubmitting(true);
    try {
      const selectedPageMeta = AFFECTED_PAGE_OPTIONS.find((p) => p.value === affectedPage);
      const res = await apiClient<{ ticket?: SupportTicketItem }>('/api/support/tickets', {
        method: 'POST',
        body: JSON.stringify({
          category,
          priority,
          affectedPage,
          affectedPageLabel: affectedPage ? selectedPageMeta?.label || affectedPage : '',
          subject: subject.trim(),
          message: trimmedMsg,
          branchId: selectedBranchId || 'main',
          branchName: currentBranch?.name || '',
        }),
      });
      setSubject('');
      setMessage('');
      setAffectedPage('');
      setPriority('normal');
      setFeedback({
        type: 'success',
        text: res?.ticket?.ticketNumber
          ? `Message sent (${res.ticket.ticketNumber}). Our team has received it and will reply here shortly.`
          : 'Message sent to Tharo Support. We will reply shortly.',
      });
      await loadTickets();
      if (res?.ticket?._id) {
        setSelectedTicketId(res.ticket._id);
      }
    } catch (err: unknown) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to send support message.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleSendReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTicketId || !replyText.trim() || sendingReply) return;
    setSendingReply(true);
    setFeedback(null);
    try {
      const res = await apiClient<{ ticket?: SupportTicketItem }>(
        `/api/support/tickets/${encodeURIComponent(selectedTicketId)}/reply`,
        {
          method: 'POST',
          body: JSON.stringify({ message: replyText.trim() }),
        }
      );
      setReplyText('');
      if (res?.ticket) {
        setTickets((prev) => prev.map((t) => (t._id === res.ticket!._id ? res.ticket! : t)));
      } else {
        await loadTickets();
      }
    } catch (err: unknown) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to send reply.',
      });
    } finally {
      setSendingReply(false);
    }
  };

  const activeTicket = tickets.find((t) => t._id === selectedTicketId) || null;
  const cleanPhoneHref = contact.phone.replace(/[^+\d]/g, '');
  const cleanWaDigits = contact.whatsapp.replace(/[^\d]/g, '');

  return (
    <div className="space-y-4 min-w-0">
      {/* 1. Direct Contact Channels */}
      <div data-settings-anchor="support-contact-channels" className={CARD_CLASS}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h4 className="font-semibold text-sm text-slate-900 dark:text-white flex items-center gap-1.5">
              <Headphones className="w-4 h-4 text-[#0f766e] dark:text-teal-400 shrink-0" />
              <span>Direct Tharo Support Channels</span>
            </h4>
            <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5 flex items-center gap-1.5 flex-wrap">
              <Clock className="w-3.5 h-3.5 shrink-0" />
              <span>{contact.hours}</span>
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          {/* Email Card */}
          <div className="p-3 rounded-xl bg-slate-50/90 dark:bg-white/[0.04] border border-slate-200/75 dark:border-white/[0.08] flex items-center justify-between gap-2 min-w-0">
            <div className="min-w-0">
              <div className="text-[11px] font-medium text-slate-500 dark:text-zinc-400 flex items-center gap-1">
                <Mail className="w-3 h-3 shrink-0" />
                <span>Support Email</span>
              </div>
              <a
                href={`mailto:${contact.email}`}
                className="font-semibold text-slate-900 dark:text-white hover:text-[#0f766e] dark:hover:text-teal-300 break-all mt-0.5 block"
              >
                {contact.email}
              </a>
            </div>
            <button
              type="button"
              onClick={() => handleCopy(contact.email, 'email')}
              aria-label="Copy support email"
              data-tahoe-tooltip={copiedKey === 'email' ? 'Copied' : 'Copy email'}
              className="w-8 h-8 rounded-lg bg-white dark:bg-white/[0.06] border border-slate-200/80 dark:border-white/[0.12] flex items-center justify-center text-slate-600 dark:text-zinc-300 hover:text-slate-900 shrink-0 cursor-pointer"
            >
              {copiedKey === 'email' ? (
                <Check className="w-3.5 h-3.5 text-[#0f766e] dark:text-teal-400" />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
            </button>
          </div>

          {/* Phone / WhatsApp Card */}
          <div className="p-3 rounded-xl bg-slate-50/90 dark:bg-white/[0.04] border border-slate-200/75 dark:border-white/[0.08] flex items-center justify-between gap-2 min-w-0">
            <div className="min-w-0">
              <div className="text-[11px] font-medium text-slate-500 dark:text-zinc-400 flex items-center gap-1">
                <Phone className="w-3 h-3 shrink-0" />
                <span>Phone &amp; WhatsApp Desk</span>
              </div>
              <div className="flex items-center gap-2 flex-wrap mt-0.5">
                <a
                  href={`tel:${cleanPhoneHref}`}
                  className="font-semibold text-slate-900 dark:text-white hover:text-[#0f766e] dark:hover:text-teal-300 tabular-nums"
                >
                  {contact.phone}
                </a>
                {cleanWaDigits && (
                  <a
                    href={`https://wa.me/${cleanWaDigits}`}
                    target="_blank"
                    rel="noreferrer"
                    className="px-2 py-0.5 rounded-lg bg-[#0f766e]/10 text-[#0f766e] dark:bg-teal-500/15 dark:text-teal-300 text-[11px] font-semibold hover:bg-[#0f766e]/15 transition"
                  >
                    WhatsApp
                  </a>
                )}
              </div>
            </div>
            <button
              type="button"
              onClick={() => handleCopy(contact.phone, 'phone')}
              aria-label="Copy support phone number"
              data-tahoe-tooltip={copiedKey === 'phone' ? 'Copied' : 'Copy number'}
              className="w-8 h-8 rounded-lg bg-white dark:bg-white/[0.06] border border-slate-200/80 dark:border-white/[0.12] flex items-center justify-center text-slate-600 dark:text-zinc-300 hover:text-slate-900 shrink-0 cursor-pointer"
            >
              {copiedKey === 'phone' ? (
                <Check className="w-3.5 h-3.5 text-[#0f766e] dark:text-teal-400" />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
            </button>
          </div>
        </div>
      </div>

      {/* 2. Raise a Ticket or Send Quick Message */}
      <form
        data-settings-anchor="support-ticket-form"
        onSubmit={handleSubmitTicket}
        className={CARD_CLASS}
      >
        <div>
          <h4 className="font-semibold text-sm text-slate-900 dark:text-white flex items-center gap-1.5">
            <MessageSquare className="w-4 h-4 text-[#0f766e] dark:text-teal-400 shrink-0" />
            <span>Raise a Support Ticket or Message Us</span>
          </h4>
          <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
            Sent directly to the Tharo Team Main Console — we will reply back right inside this thread as soon as possible
          </p>
        </div>

        {feedback && (
          <div
            role="status"
            className={`p-3 rounded-xl text-xs font-medium flex items-center gap-2 ${
              feedback.type === 'success'
                ? 'bg-emerald-500/12 text-emerald-800 dark:text-emerald-300 border border-emerald-500/20'
                : 'bg-white/85 dark:bg-white/[0.07] border border-amber-300/70 dark:border-amber-500/30 text-amber-900 dark:text-amber-200'
            }`}
          >
            {feedback.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0 text-amber-600 dark:text-amber-400" />
            )}
            <span>{feedback.text}</span>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <div>
            <label className="text-xs font-semibold text-slate-700 dark:text-zinc-300 block mb-1">
              What do you need help with?
            </label>
            <SalonSelect
              aria-label="Support Topic"
              value={category}
              onValueChange={setCategory}
              className={INPUT_CLASS}
            >
              {CATEGORY_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </SalonSelect>
          </div>

          <div>
            <label className="text-xs font-semibold text-slate-700 dark:text-zinc-300 block mb-1">
              Tag Page or Feature <span className="font-normal text-slate-400">(Optional)</span>
            </label>
            <SalonSelect
              aria-label="Tag Affected Page"
              value={affectedPage}
              onValueChange={setAffectedPage}
              className={INPUT_CLASS}
            >
              {AFFECTED_PAGE_OPTIONS.map((opt) => (
                <option key={opt.value || 'none'} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </SalonSelect>
          </div>

          <div>
            <label className="text-xs font-semibold text-slate-700 dark:text-zinc-300 block mb-1">
              Urgency
            </label>
            <SalonSelect
              aria-label="Ticket Urgency"
              value={priority}
              onValueChange={(val) =>
                setPriority(
                  val === 'urgent' ? 'urgent' : val === 'high' ? 'high' : 'normal'
                )
              }
              className={INPUT_CLASS}
            >
              {PRIORITY_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </SalonSelect>
          </div>

          <div>
            <label className="text-xs font-semibold text-slate-700 dark:text-zinc-300 block mb-1">
              Short Summary <span className="font-normal text-slate-400">(Optional)</span>
            </label>
            <input
              type="text"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="e.g. Connect Cashfree keys or review POS bill total"
              className={INPUT_CLASS}
            />
          </div>

          <div className="sm:col-span-2">
            <label className="text-xs font-semibold text-slate-700 dark:text-zinc-300 block mb-1">
              Your Message *
            </label>
            <textarea
              rows={3}
              required
              minLength={4}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Share what happened, any invoice/client/branch name, or type your question — we will reply back right here ASAP"
              className={INPUT_CLASS}
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-[11px] text-slate-500 dark:text-zinc-400">
            Branch context: <span className="font-medium text-slate-700 dark:text-zinc-300">{currentBranch?.name || 'Main Branch'}</span>
          </span>
          <button
            type="submit"
            disabled={submitting || message.trim().length < 4}
            className="h-8 px-4 rounded-xl bg-[#0f766e] hover:bg-[#0d655e] dark:bg-teal-600 dark:hover:bg-teal-500 text-white text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer disabled:opacity-50"
          >
            {submitting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
            <span>{submitting ? 'Sending' : 'Send to Tharo Support'}</span>
          </button>
        </div>
      </form>

      {/* 3. Ticket History & Two-Way Replies */}
      <div data-settings-anchor="support-ticket-history" className={CARD_CLASS}>
        <div className="flex items-center justify-between gap-2">
          <div>
            <h4 className="font-semibold text-sm text-slate-900 dark:text-white">
              Your Support Tickets &amp; Replies
            </h4>
            <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
              Track open requests and exchange messages with the Tharo team
            </p>
          </div>
          <span className="text-[11px] font-semibold text-slate-500 dark:text-zinc-400 tabular-nums shrink-0">
            {tickets.length} {tickets.length === 1 ? 'ticket' : 'tickets'}
          </span>
        </div>

        {loading ? (
          <div className="py-6 text-center text-xs text-slate-500 dark:text-zinc-400 flex items-center justify-center gap-2">
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
            <span>Loading tickets</span>
          </div>
        ) : tickets.length === 0 ? (
          <div className="p-5 rounded-xl border border-dashed border-slate-200 dark:border-white/[0.1] text-center text-xs text-slate-500 dark:text-zinc-400">
            No support tickets raised yet. Send a message above whenever you need our team.
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-5 gap-3">
            {/* Ticket List */}
            <div className="lg:col-span-2 space-y-1.5 max-h-72 overflow-y-auto pr-0.5 [scrollbar-width:thin]">
              {tickets.map((t) => {
                const isSelected = t._id === activeTicket?._id;
                const badge = STATUS_BADGE[t.status] || STATUS_BADGE.open;
                return (
                  <button
                    key={t._id}
                    type="button"
                    onClick={() => void handleSelectTicket(t)}
                    className={`w-full p-2.5 rounded-xl border text-left transition cursor-pointer space-y-1 ${
                      isSelected
                        ? 'bg-slate-900/[0.04] dark:bg-white/[0.09] border-[#0f766e]/40 dark:border-teal-500/40'
                        : 'bg-slate-50/75 dark:bg-white/[0.03] border-slate-200/70 dark:border-white/[0.08] hover:border-slate-300 dark:hover:border-white/20'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[10.5px] font-semibold text-slate-500 dark:text-zinc-400 tabular-nums">
                        {t.ticketNumber}
                      </span>
                      <span className={`px-2 py-0.5 rounded-lg border text-[10px] font-semibold ${badge.cls}`}>
                        {badge.label}
                      </span>
                    </div>
                    <div className="text-xs font-semibold text-slate-900 dark:text-white whitespace-normal break-words leading-snug">
                      {t.subject}
                    </div>
                    <div className="text-[10.5px] text-slate-500 dark:text-zinc-400 tabular-nums flex items-center justify-between gap-2">
                      <span>{new Date(t.lastMessageAt || t.createdAt).toLocaleDateString('en-IN')}</span>
                      {t.unreadByCustomer && (
                        <span className="text-[#0f766e] dark:text-teal-300 font-semibold">New reply</span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Active Ticket Conversation */}
            <div className="lg:col-span-3 rounded-xl border border-slate-200/80 dark:border-white/[0.08] bg-slate-50/60 dark:bg-white/[0.02] p-3 flex flex-col gap-3 min-h-[240px]">
              {activeTicket ? (
                <>
                  <div className="pb-2 border-b border-slate-200/70 dark:border-white/[0.08]">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <span className="text-xs font-semibold text-slate-900 dark:text-white whitespace-normal break-words">
                        {activeTicket.subject}
                      </span>
                      <span className="font-mono text-[10.5px] text-slate-500 dark:text-zinc-400 tabular-nums">
                        {activeTicket.ticketNumber}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                      <span>{CATEGORY_OPTIONS.find((c) => c.value === activeTicket.category)?.label || activeTicket.category}</span>
                      {activeTicket.affectedPageLabel && (
                        <span>· Page: {activeTicket.affectedPageLabel}</span>
                      )}
                      {activeTicket.branchName && <span>· {activeTicket.branchName}</span>}
                    </div>
                  </div>

                  <div className="flex-1 max-h-48 overflow-y-auto space-y-2 pr-1 [scrollbar-width:thin]">
                    {activeTicket.messages.map((m, idx) => {
                      const isHq = m.senderType === 'hq_team';
                      return (
                        <div
                          key={m._id || idx}
                          className={`p-2.5 rounded-xl text-xs space-y-1 ${
                            isHq
                              ? 'bg-[#0f766e]/10 dark:bg-teal-500/15 border border-[#0f766e]/20 dark:border-teal-500/25'
                              : 'bg-white dark:bg-[#14161c] border border-slate-200/80 dark:border-white/[0.08]'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2 text-[10.5px]">
                            <span
                              className={`font-semibold ${
                                isHq
                                  ? 'text-[#0f766e] dark:text-teal-300'
                                  : 'text-slate-800 dark:text-zinc-200'
                              }`}
                            >
                              {isHq ? `${m.senderName} (Tharo Team)` : m.senderName}
                            </span>
                            <span className="text-slate-400 dark:text-zinc-500 tabular-nums">
                              {new Date(m.createdAt).toLocaleString('en-IN', {
                                day: '2-digit',
                                month: 'short',
                                hour: '2-digit',
                                minute: '2-digit',
                              })}
                            </span>
                          </div>
                          <p className="text-slate-700 dark:text-zinc-200 whitespace-pre-wrap break-words leading-relaxed">
                            {m.body}
                          </p>
                        </div>
                      );
                    })}
                  </div>

                  <form onSubmit={handleSendReply} className="flex items-center gap-2 pt-1">
                    <input
                      type="text"
                      value={replyText}
                      onChange={(e) => setReplyText(e.target.value)}
                      placeholder="Write a follow-up reply"
                      className={INPUT_CLASS}
                    />
                    <button
                      type="submit"
                      disabled={sendingReply || !replyText.trim()}
                      className="h-9 px-3 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-semibold shrink-0 flex items-center gap-1 cursor-pointer disabled:opacity-45"
                    >
                      {sendingReply ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Send className="w-3.5 h-3.5" />
                      )}
                      <span>Reply</span>
                    </button>
                  </form>
                </>
              ) : null}
            </div>
          </div>
        )}
      </div>

      {/* 4. Diagnostic & Audit Access Requests (JIT Approval / Audit Trail) */}
      <div data-settings-anchor="support-diagnostic-access" className={CARD_CLASS}>
        <div>
          <h4 className="font-semibold text-sm text-slate-900 dark:text-white flex items-center gap-1.5">
            <ShieldCheck className="w-4 h-4 text-[#0f766e] dark:text-teal-400 shrink-0" />
            <span>Tharo Support Diagnostic &amp; Audit Access Requests</span>
          </h4>
          <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5 leading-relaxed">
            When troubleshooting an issue, a Tharo engineer may request temporary, time-limited diagnostic access to inspect logs or settings. Approve or revoke requests here or inside Audit &amp; Activity Logs.
          </p>
        </div>

        <SupportAccessAuditPanel />
      </div>
    </div>
  );
};
