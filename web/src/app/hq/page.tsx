'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  Building2,
  ExternalLink,
  Fingerprint,
  ListChecks,
  Loader2,
  LogOut,
  MessageSquare,
  Plus,
  RefreshCw,
  Search,
  Send,
  ShieldCheck,
  Trash2,
  TrendingUp,
  Wallet,
  X,
} from 'lucide-react';
import { hqFetch, setHqSessionToken } from '@/lib/hqApi';
import { storeAuthSession } from '@/lib/api';
import { JIT_SUPPORT_STORAGE_KEY } from '@/components/layout/SupportImpersonationBanner';
import HqDowntimeAndPagesPanel from '@/components/hq/HqDowntimeAndPagesPanel';
import HqWorkspacesPanel from '@/components/hq/HqWorkspacesPanel';
import HqOpsAndDlqPanel from '@/components/hq/HqOpsAndDlqPanel';
import HqLeadsPanel from '@/components/hq/HqLeadsPanel';
import HqUsersPanel from '@/components/hq/HqUsersPanel';
import HqDataDeletionPanel from '@/components/hq/HqDataDeletionPanel';
import HqBillingAndWalletsPanel from '@/components/hq/HqBillingAndWalletsPanel';
import HqPasskeysModal from '@/components/hq/HqPasskeysModal';
import type {
  HqWorkspaceRow,
  PlatformRuntimeConfigData,
  VerticalPageCatalogEntry,
} from '@/components/hq/hqTypes';

interface HqOwnerInfo {
  userId: string;
  email: string;
  name: string;
  role: 'PLATFORM_OWNER';
  totpVerified: boolean;
}

interface HqOverview {
  totalTenants: number;
  activeTenants: number;
  activeHqSessions: number;
  registeredUsersCount?: number;
  unconvertedUsersCount?: number;
  websiteLeadsTotal?: number;
  websiteLeadsNew?: number;
  uptimeSeconds: number;
  timestamp: string;
}

interface VendorRecord {
  _id: string;
  vendorName: string;
  category: string;
  planLabel: string;
  billingCycle: 'monthly' | 'yearly' | 'one_time';
  amountOriginal: number;
  currency: 'USD' | 'INR';
  monthlyEquivalentInr: number;
  renewalDate?: string | null;
  status: 'active' | 'paused' | 'cancelled';
  notes?: string;
}

interface VendorSummary {
  totalCount: number;
  activeCount: number;
  totalMonthlyFixedInr: number;
  totalMonthlyFixedUsd: number;
  upcomingRenewals: number;
  fxRateSnapshot: number;
}

interface TenantMarginRow {
  tenantId: string;
  name: string;
  slug: string;
  vertical: string;
  planTier: string;
  billingStatus: string;
  totalRevenueInr: number;
  totalVariableCogsInr: number;
  aiLlmCostInr: number;
  sttCostInr: number;
  telephonyCostInr: number;
  r2CostInr: number;
  aiTotalTokens: number;
  sttMinutes: number;
  telephonyMinutes: number;
  r2StorageMb: number;
  grossMarginInr: number;
  grossMarginPct: number;
  isUnprofitable: boolean;
}

interface MarginPayload {
  days: number;
  sinceKey: string;
  summary: {
    totalRevenueInr: number;
    totalVariableCogsInr: number;
    grossMarginInr: number;
    monthlyFixedVendorInr: number;
    periodFixedVendorInr: number;
    netPlatformMarginInr: number;
    grossMarginPct: number;
    unprofitableTenantCount: number;
  };
  byVertical: Array<{
    vertical: string;
    totalRevenueInr: number;
    totalVariableCogsInr: number;
    grossMarginInr: number;
    grossMarginPct: number;
  }>;
  byTenant: TenantMarginRow[];
}

interface TenantHealthRow {
  tenantId: string;
  name: string;
  slug: string;
  vertical: string;
  planTier: string;
  billingStatus: string;
  active: boolean;
  supportAccessAllowed: boolean;
  healthStatus: 'healthy' | 'degraded' | 'critical';
  healthReasons: string[];
  errors24h: number;
  securityEvents24h: number;
  pendingDlqCount: number;
  unresolvableDlqCount: number;
  pendingQueueCount: number;
  failedJobs24h: number;
  circuitBreakerTrips: number;
  channelCount: number;
  worstQualityRating: 'GREEN' | 'YELLOW' | 'RED' | 'UNKNOWN';
  maxTierUtilizationPct: number;
  metaBillingStatus: 'active' | 'payment_issue' | 'unknown';
  walletBalanceInr: number;
  pipoCreditsRemaining: number;
  callingCreditsRemaining: number;
  lowCreditWarning: boolean;
  totalSeats: number;
  wauCount: number;
  lastActiveLoginAt: string | null;
  messages7d: number;
  recentConfigMutations7d: number;
  r2StorageMb: number;
}

interface PlatformHealthReport {
  generatedAt: string;
  infrastructure: {
    bullmqActive: boolean;
    sentryIssuesUrl: string | null;
  };
  summary: {
    totalTenants: number;
    healthyCount: number;
    degradedCount: number;
    criticalCount: number;
    totalErrors24h: number;
    totalPendingDlq: number;
    totalCircuitBreakerTrips: number;
  };
  tenants: TenantHealthRow[];
}

interface HqAuditLogItem {
  _id: string;
  timestamp: string;
  level: 'INFO' | 'WARN' | 'ERROR' | 'SECURITY';
  category: string;
  vertical?: string;
  action: string;
  summary: string;
  tenantId?: string | null;
  tenantSlug?: string | null;
  actor?: {
    name?: string;
    email?: string;
    role?: string;
    ipAddress?: string;
  };
  details?: Record<string, unknown>;
  errorDetails?: {
    message?: string;
    code?: string | number;
    upstreamProvider?: string;
    httpStatus?: number;
    stack?: string;
  };
  resolutionStatus?: 'open' | 'investigating' | 'resolved' | 'archived';
  resolutionNote?: string;
  redacted?: boolean;
}

const LOG_LEVELS = ['ALL', 'ERROR', 'SECURITY', 'WARN', 'INFO'] as const;
const LOG_CATEGORIES = ['ALL', 'AUTH', 'TENANT', 'BILLING', 'CHANNELS', 'WEBHOOK', 'RESILIENCE', 'SALON', 'CLINICAL', 'REAL_ESTATE', 'SYSTEM'] as const;

interface HqSupportRequest {
  _id: string;
  targetTenantId: string;
  targetTenantSlug?: string;
  targetTenantName?: string;
  requestedByEmail: string;
  mode: 'READ_ONLY' | 'WRITE_APPROVED';
  reason: string;
  durationHours: number;
  status: 'pending' | 'approved' | 'denied' | 'revoked' | 'expired';
  approvedByEmail?: string | null;
  expiresAt?: string | null;
  routesAccessedCount?: number;
  createdAt: string;
}

interface HqSupportTicketMessage {
  _id?: string;
  senderType: 'customer' | 'hq_team' | 'system';
  senderName: string;
  senderEmail?: string;
  body: string;
  createdAt: string;
}

interface HqSupportTicket {
  _id: string;
  ticketNumber: string;
  tenantId: string;
  tenantName: string;
  tenantSlug: string;
  vertical: string;
  branchId?: string;
  branchName?: string;
  createdByName: string;
  createdByEmail: string;
  category: string;
  priority: 'normal' | 'high' | 'urgent';
  affectedPage?: string;
  affectedPageLabel?: string;
  subject: string;
  status: 'open' | 'in_progress' | 'waiting_for_customer' | 'resolved' | 'closed';
  messages: HqSupportTicketMessage[];
  lastMessageAt: string;
  unreadByHq?: boolean;
  createdAt: string;
}

const VENDOR_CATEGORIES = [
  'hosting',
  'database',
  'redis',
  'storage',
  'ai_llm',
  'telephony',
  'messaging',
  'observability',
  'domain',
  'saas',
  'other',
] as const;

function formatInr(amount: number): string {
  return `₹${Number(amount || 0).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export default function HqDashboardPage() {
  const router = useRouter();
  const [owner, setOwner] = useState<HqOwnerInfo | null>(null);
  const [ipAddress, setIpAddress] = useState('');
  const [overview, setOverview] = useState<HqOverview | null>(null);
  const [activeTab, setActiveTab] = useState<
    'downtime' | 'workspaces' | 'billing' | 'people' | 'leads' | 'ops' | 'margins' | 'vendors' | 'health' | 'logs' | 'compliance' | 'support'
  >('downtime');
  const [daysWindow, setDaysWindow] = useState<7 | 30 | 90>(30);

  const [platformConfig, setPlatformConfig] = useState<PlatformRuntimeConfigData | null>(null);
  const [pageCatalog, setPageCatalog] = useState<Record<string, VerticalPageCatalogEntry>>({});
  const [catalogVerticals, setCatalogVerticals] = useState<string[]>([]);
  const [workspacesList, setWorkspacesList] = useState<HqWorkspaceRow[]>([]);

  const [margins, setMargins] = useState<MarginPayload | null>(null);
  const [vendors, setVendors] = useState<VendorRecord[]>([]);
  const [vendorSummary, setVendorSummary] = useState<VendorSummary | null>(null);
  const [healthReport, setHealthReport] = useState<PlatformHealthReport | null>(null);

  // Centralized Audit Logs Explorer state
  const [auditLogs, setAuditLogs] = useState<HqAuditLogItem[]>([]);
  const [auditCounts24h, setAuditCounts24h] = useState<Record<string, number>>({});
  const [auditLoading, setAuditLoading] = useState(false);
  const [logLevelFilter, setLogLevelFilter] = useState<string>('ALL');
  const [logCategoryFilter, setLogCategoryFilter] = useState<string>('ALL');
  const [logSearch, setLogSearch] = useState('');
  const [debouncedLogSearch, setDebouncedLogSearch] = useState('');
  const [selectedLog, setSelectedLog] = useState<HqAuditLogItem | null>(null);
  const [editLogStatus, setEditLogStatus] = useState<'open' | 'investigating' | 'resolved' | 'archived'>('open');
  const [editLogNote, setEditLogNote] = useState('');
  const [savingLogResolution, setSavingLogResolution] = useState(false);

  // JIT Support Access & Customer Support Tickets state
  const [supportSubTab, setSupportSubTab] = useState<'tickets' | 'jit'>('tickets');
  const [supportRequests, setSupportRequests] = useState<HqSupportRequest[]>([]);
  const [supportTargetTenantId, setSupportTargetTenantId] = useState('');
  const [supportMode, setSupportMode] = useState<'READ_ONLY' | 'WRITE_APPROVED'>('READ_ONLY');
  const [supportDurationHours, setSupportDurationHours] = useState<1 | 2 | 4>(2);
  const [supportReason, setSupportReason] = useState('');
  const [submittingSupport, setSubmittingSupport] = useState(false);
  const [startingSessionId, setStartingSessionId] = useState<string | null>(null);
  const [tickets, setTickets] = useState<HqSupportTicket[]>([]);
  const [ticketUnreadCount, setTicketUnreadCount] = useState(0);
  const [ticketStatusFilter, setTicketStatusFilter] = useState<string>('all');
  const [ticketSearch, setTicketSearch] = useState('');
  const [selectedTicketId, setSelectedTicketId] = useState<string | null>(null);
  const [ticketReplyText, setTicketReplyText] = useState('');
  const [ticketNextStatus, setTicketNextStatus] = useState<HqSupportTicket['status']>('in_progress');
  const [sendingTicketReply, setSendingTicketReply] = useState(false);

  const [loading, setLoading] = useState(true);
  const [rollingUp, setRollingUp] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [showAddVendor, setShowAddVendor] = useState(false);
  const [showPasskeysModal, setShowPasskeysModal] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [notice, setNotice] = useState('');

  // New vendor form state
  const [vendorName, setVendorName] = useState('');
  const [planLabel, setPlanLabel] = useState('');
  const [category, setCategory] = useState<string>('hosting');
  const [billingCycle, setBillingCycle] = useState<'monthly' | 'yearly' | 'one_time'>('monthly');
  const [currency, setCurrency] = useState<'USD' | 'INR'>('USD');
  const [amountOriginal, setAmountOriginal] = useState('');
  const [notes, setNotes] = useState('');
  const [savingVendor, setSavingVendor] = useState(false);

  const loadData = useCallback(async (days: 7 | 30 | 90) => {
    const [ovRes, mRes, vRes, hRes, sRes, tRes, cfgRes, wsRes] = await Promise.all([
      hqFetch<HqOverview>('/overview'),
      hqFetch<MarginPayload>(`/cogs/margins?days=${days}`),
      hqFetch<{ vendors: VendorRecord[]; summary: VendorSummary }>('/vendors'),
      hqFetch<PlatformHealthReport>('/health'),
      hqFetch<{ requests: HqSupportRequest[] }>('/support/requests'),
      hqFetch<{ tickets: HqSupportTicket[]; unreadCount: number }>('/tickets'),
      hqFetch<{
        config: PlatformRuntimeConfigData;
        catalog: Record<string, VerticalPageCatalogEntry>;
        verticals: string[];
      }>('/platform/config'),
      hqFetch<{ workspaces: HqWorkspaceRow[] }>('/workspaces'),
    ]);
    if (ovRes.ok) setOverview(ovRes.data);
    if (mRes.ok) setMargins(mRes.data);
    if (vRes.ok) {
      setVendors(vRes.data.vendors || []);
      setVendorSummary(vRes.data.summary || null);
    }
    if (hRes.ok) {
      setHealthReport(hRes.data);
      if (!supportTargetTenantId && hRes.data.tenants?.length > 0) {
        setSupportTargetTenantId(hRes.data.tenants[0].tenantId);
      }
    }
    if (sRes.ok) setSupportRequests(sRes.data.requests || []);
    if (tRes.ok) {
      const list = tRes.data.tickets || [];
      setTickets(list);
      setTicketUnreadCount(Number(tRes.data.unreadCount || 0));
      setSelectedTicketId((prev) => (prev && list.some((x) => x._id === prev) ? prev : list[0]?._id ?? null));
    }
    if (cfgRes.ok) {
      setPlatformConfig(cfgRes.data.config || null);
      setPageCatalog(cfgRes.data.catalog || {});
      setCatalogVerticals(cfgRes.data.verticals || []);
    }
    if (wsRes.ok) {
      setWorkspacesList(wsRes.data.workspaces || []);
    }
  }, [supportTargetTenantId]);

  const handleSelectTicket = async (ticket: HqSupportTicket) => {
    setSelectedTicketId(ticket._id);
    setTicketNextStatus(ticket.status === 'open' ? 'in_progress' : ticket.status);
    if (ticket.unreadByHq) {
      setTickets((prev) => prev.map((t) => (t._id === ticket._id ? { ...t, unreadByHq: false } : t)));
      setTicketUnreadCount((c) => Math.max(0, c - 1));
      await hqFetch(`/tickets/${ticket._id}`, {
        method: 'PATCH',
        body: JSON.stringify({ unreadByHq: false }),
      });
    }
  };

  const handleReplyTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTicketId || !ticketReplyText.trim() || sendingTicketReply) return;
    setSendingTicketReply(true);
    try {
      const res = await hqFetch<{ ticket?: HqSupportTicket; error?: string }>(`/tickets/${selectedTicketId}/reply`, {
        method: 'POST',
        body: JSON.stringify({
          message: ticketReplyText.trim(),
          status: ticketNextStatus,
        }),
      });
      if (res.ok && res.data.ticket) {
        setTicketReplyText('');
        setTickets((prev) => prev.map((t) => (t._id === res.data.ticket!._id ? res.data.ticket! : t)));
        setNotice(`Replied to ticket ${res.data.ticket.ticketNumber}`);
      } else {
        setNotice(res.data.error || 'Failed to reply to ticket');
      }
    } finally {
      setSendingTicketReply(false);
    }
  };

  const handleUpdateTicketStatus = async (ticketId: string, status: HqSupportTicket['status']) => {
    const res = await hqFetch<{ ticket?: HqSupportTicket }>(`/tickets/${ticketId}`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
    if (res.ok && res.data.ticket) {
      setTickets((prev) => prev.map((t) => (t._id === res.data.ticket!._id ? res.data.ticket! : t)));
      setTicketNextStatus(status);
      setNotice(`Ticket ${res.data.ticket.ticketNumber} marked ${status.replace(/_/g, ' ')}`);
    }
  };

  const loadAuditLogs = useCallback(async () => {
    setAuditLoading(true);
    try {
      const params = new URLSearchParams();
      if (logLevelFilter !== 'ALL') params.set('level', logLevelFilter);
      if (logCategoryFilter !== 'ALL') params.set('category', logCategoryFilter);
      if (debouncedLogSearch.trim()) params.set('search', debouncedLogSearch.trim());
      params.set('limit', '50');
      const res = await hqFetch<{ logs: HqAuditLogItem[]; counts24h: Record<string, number> }>(
        `/logs?${params.toString()}`
      );
      if (res.ok) {
        setAuditLogs(res.data.logs || []);
        setAuditCounts24h(res.data.counts24h || {});
      }
    } finally {
      setAuditLoading(false);
    }
  }, [logLevelFilter, logCategoryFilter, debouncedLogSearch]);

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedLogSearch(logSearch), 300);
    return () => window.clearTimeout(timer);
  }, [logSearch]);

  useEffect(() => {
    if (!owner || activeTab !== 'logs') return;
    void loadAuditLogs();
  }, [owner, activeTab, loadAuditLogs]);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const meRes = await hqFetch<{ owner?: HqOwnerInfo; ipAddress?: string }>('/auth/me');
        if (!active) return;
        if (!meRes.ok || !meRes.data?.owner) {
          setHqSessionToken(null);
          router.replace('/hq/login');
          return;
        }
        setOwner(meRes.data.owner);
        setIpAddress(meRes.data.ipAddress || '');
        await loadData(daysWindow);
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [router, loadData, daysWindow]);

  const handleRunRollup = async () => {
    if (rollingUp) return;
    setRollingUp(true);
    setNotice('');
    try {
      const res = await hqFetch<{ dateKey?: string; tenantsProcessed?: number; error?: string }>('/cogs/rollup', {
        method: 'POST',
        body: JSON.stringify({}),
      });
      if (res.ok) {
        setNotice(`Rolled up ${res.data.tenantsProcessed ?? 0} workspaces for ${res.data.dateKey}`);
        await loadData(daysWindow);
      } else {
        setNotice(res.data.error || 'Unable to run COGS rollup');
      }
    } finally {
      setRollingUp(false);
    }
  };

  const handleCreateVendor = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!vendorName.trim() || !amountOriginal || savingVendor) return;
    setSavingVendor(true);
    setNotice('');
    try {
      const res = await hqFetch<{ vendor?: VendorRecord; error?: string }>('/vendors', {
        method: 'POST',
        body: JSON.stringify({
          vendorName: vendorName.trim(),
          planLabel: planLabel.trim(),
          category,
          billingCycle,
          currency,
          amountOriginal: Number(amountOriginal),
          notes: notes.trim(),
        }),
      });
      if (res.ok) {
        setVendorName('');
        setPlanLabel('');
        setAmountOriginal('');
        setNotes('');
        setShowAddVendor(false);
        await loadData(daysWindow);
      } else {
        setNotice(res.data.error || 'Unable to save vendor subscription');
      }
    } finally {
      setSavingVendor(false);
    }
  };

  const handleDeleteVendor = async (id: string) => {
    const res = await hqFetch(`/vendors/${id}`, { method: 'DELETE' });
    setConfirmDeleteId(null);
    if (res.ok) {
      await loadData(daysWindow);
    }
  };

  const handleSelectAuditLog = (item: HqAuditLogItem) => {
    setSelectedLog(item);
    setEditLogStatus(item.resolutionStatus || 'open');
    setEditLogNote(item.resolutionNote || '');
  };

  const handleSaveLogResolution = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedLog || savingLogResolution) return;
    setSavingLogResolution(true);
    setNotice('');
    try {
      const res = await hqFetch<{ log?: Partial<HqAuditLogItem>; error?: string }>(`/logs/${selectedLog._id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          resolutionStatus: editLogStatus,
          resolutionNote: editLogNote.trim(),
        }),
      });
      if (res.ok && res.data.log) {
        const updated = { ...selectedLog, ...res.data.log };
        setSelectedLog(updated);
        setAuditLogs((prev) => prev.map((l) => (l._id === selectedLog._id ? updated : l)));
        setNotice('Audit log resolution saved');
      } else {
        setNotice(res.data.error || 'Unable to update log resolution');
      }
    } finally {
      setSavingLogResolution(false);
    }
  };

  const handleRequestSupportAccess = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supportTargetTenantId || supportReason.trim().length < 8 || submittingSupport) return;
    setSubmittingSupport(true);
    setNotice('');
    try {
      const res = await hqFetch<{ request?: HqSupportRequest; error?: string }>('/support/requests', {
        method: 'POST',
        body: JSON.stringify({
          targetTenantId: supportTargetTenantId,
          mode: supportMode,
          durationHours: supportDurationHours,
          reason: supportReason.trim(),
        }),
      });
      if (res.ok) {
        setSupportReason('');
        setNotice('Support access request sent for client admin approval');
        await loadData(daysWindow);
      } else {
        setNotice(res.data.error || 'Unable to submit support access request');
      }
    } finally {
      setSubmittingSupport(false);
    }
  };

  const handleStartMaskedSession = async (requestId: string) => {
    if (startingSessionId) return;
    setStartingSessionId(requestId);
    setNotice('');
    try {
      const res = await hqFetch<{
        token?: string;
        supportSessionId?: string;
        mode?: 'READ_ONLY' | 'WRITE_APPROVED';
        tenantId?: string;
        tenantName?: string;
        tenantSlug?: string;
        expiresAt?: string;
        error?: string;
      }>(`/support/requests/${requestId}/mint`, { method: 'POST', body: JSON.stringify({ ttlMinutes: 20 }) });
      if (res.ok && res.data.token && res.data.supportSessionId) {
        storeAuthSession({
          accessToken: res.data.token,
          tenant: res.data.tenantId ? { id: res.data.tenantId } : null,
          user: owner ? { id: owner.userId, email: owner.email, name: owner.name, role: 'SUPER_ADMIN', tenantId: res.data.tenantId } : null,
        });
        if (typeof window !== 'undefined') {
          window.sessionStorage.setItem(
            JIT_SUPPORT_STORAGE_KEY,
            JSON.stringify({
              supportSessionId: res.data.supportSessionId,
              mode: res.data.mode || 'READ_ONLY',
              tenantId: res.data.tenantId || '',
              tenantName: res.data.tenantName || 'Workspace',
              tenantSlug: res.data.tenantSlug || '',
              expiresAt: res.data.expiresAt || '',
            })
          );
          window.location.href = '/';
        }
      } else {
        setNotice(res.data.error || 'Unable to start masked support session');
      }
    } finally {
      setStartingSessionId(null);
    }
  };

  const handleRevokeSupportRequest = async (requestId: string) => {
    const res = await hqFetch(`/support/requests/${requestId}/revoke`, { method: 'POST' });
    if (res.ok) {
      setNotice('Support access session revoked');
      await loadData(daysWindow);
    }
  };

  const handleLogout = async () => {
    if (signingOut) return;
    setSigningOut(true);
    try {
      await hqFetch('/auth/logout', { method: 'POST' });
    } finally {
      setHqSessionToken(null);
      router.replace('/hq/login');
    }
  };

  if (loading) {
    return (
      <main className="fixed inset-0 h-[100dvh] w-full overflow-y-auto flex items-center justify-center bg-[#f6f7f9] dark:bg-[#0b0c0e] text-[#5c6670] dark:text-[#9ca3af] text-[13px] gap-2">
        <Loader2 className="h-4 w-4 animate-spin" />
        <span>Loading Owner Control Plane</span>
      </main>
    );
  }

  return (
    <main className="fixed inset-0 h-[100dvh] w-full overflow-y-auto bg-[#f6f7f9] dark:bg-[#0b0c0e] text-[#111827] dark:text-[#f4f5f7] px-4 sm:px-6 py-5">
      <div className="mx-auto max-w-[1380px] space-y-3">
        {/* Top Action Header */}
        <header className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-black/[0.08] dark:border-white/[0.1] bg-white/95 dark:bg-[#14161c]/95 px-4 py-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#111827] dark:bg-white text-white dark:text-[#111827]">
              <ShieldCheck className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-[16px] font-semibold tracking-[-0.015em] leading-tight">
                  Tharo Owner Control Plane
                </h1>
                {platformConfig && (
                  <button
                    type="button"
                    onClick={() => setActiveTab('downtime')}
                    className={`px-2 py-0.5 rounded-lg text-[11px] font-semibold cursor-pointer ${
                      platformConfig.downtime.mode === 'operational'
                        ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                        : platformConfig.downtime.mode === 'maintenance'
                          ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                          : 'bg-amber-500/15 text-amber-800 dark:text-amber-300'
                    }`}
                  >
                    {platformConfig.downtime.mode.replace('_', ' ')}
                  </button>
                )}
              </div>
              <p className="text-[12px] text-[#5c6670] dark:text-[#9ca3af] tabular-nums">
                {owner?.name} ({owner?.email}) · 2FA verified{ipAddress ? ` · ${ipAddress}` : ''}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => router.push('/')}
              className="h-8 px-3 rounded-xl border border-black/[0.1] dark:border-white/[0.12] bg-white dark:bg-white/[0.04] text-[12px] font-semibold inline-flex items-center gap-1.5 hover:bg-black/[0.03] dark:hover:bg-white/[0.08]"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Workspace</span>
            </button>

            <button
              type="button"
              onClick={() => setShowPasskeysModal(true)}
              className="h-8 px-3 rounded-xl border border-black/[0.1] dark:border-white/[0.12] bg-white dark:bg-white/[0.04] text-[12px] font-semibold inline-flex items-center gap-1.5 hover:bg-black/[0.03] dark:hover:bg-white/[0.08]"
            >
              <Fingerprint className="h-3.5 w-3.5" />
              <span>Passkeys</span>
            </button>

            <button
              type="button"
              onClick={() => handleRunRollup()}
              disabled={rollingUp}
              className="h-8 px-3 rounded-xl border border-black/[0.1] dark:border-white/[0.12] bg-white dark:bg-white/[0.04] text-[12px] font-semibold inline-flex items-center gap-1.5 hover:bg-black/[0.03] dark:hover:bg-white/[0.08] disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${rollingUp ? 'animate-spin' : ''}`} />
              <span>{rollingUp ? 'Computing' : 'Run Rollup'}</span>
            </button>

            <button
              type="button"
              onClick={() => handleLogout()}
              disabled={signingOut}
              className="h-8 px-3 rounded-xl border border-black/[0.1] dark:border-white/[0.12] bg-white dark:bg-white/[0.04] text-[12px] font-semibold inline-flex items-center gap-1.5 hover:bg-black/[0.03] dark:hover:bg-white/[0.08] disabled:opacity-50"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>{signingOut ? 'Signing out' : 'Sign out'}</span>
            </button>
          </div>
        </header>

        {notice && (
          <div className="rounded-xl border border-black/[0.08] dark:border-white/[0.1] bg-white/95 dark:bg-[#14161c]/95 px-3.5 py-2 text-[12px] text-[#374151] dark:text-[#d1d5db] flex items-center justify-between">
            <span>{notice}</span>
            <button
              type="button"
              onClick={() => setNotice('')}
              aria-label="Dismiss notice"
              className="p-1 text-[#6b7280] hover:text-[#111827] dark:hover:text-white"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {/* KPI Strip */}
        <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="rounded-2xl border border-black/[0.08] dark:border-white/[0.1] bg-white/95 dark:bg-[#14161c]/95 p-4">
            <div className="flex items-center justify-between text-[12px] text-[#5c6670] dark:text-[#9ca3af]">
              <span>Workspaces ({daysWindow}d)</span>
              <Building2 className="h-4 w-4" />
            </div>
            <div className="mt-2 text-[22px] font-semibold tabular-nums">
              {overview ? `${overview.activeTenants} / ${overview.totalTenants}` : '—'}
            </div>
          </div>

          <div className="rounded-2xl border border-black/[0.08] dark:border-white/[0.1] bg-white/95 dark:bg-[#14161c]/95 p-4">
            <div className="flex items-center justify-between text-[12px] text-[#5c6670] dark:text-[#9ca3af]">
              <span>Platform Revenue ({daysWindow}d)</span>
              <TrendingUp className="h-4 w-4" />
            </div>
            <div className="mt-2 text-[22px] font-semibold tabular-nums">
              {margins ? formatInr(margins.summary.totalRevenueInr) : '—'}
            </div>
          </div>

          <div className="rounded-2xl border border-black/[0.08] dark:border-white/[0.1] bg-white/95 dark:bg-[#14161c]/95 p-4">
            <div className="flex items-center justify-between text-[12px] text-[#5c6670] dark:text-[#9ca3af]">
              <span>Variable COGS ({daysWindow}d)</span>
              <Activity className="h-4 w-4" />
            </div>
            <div className="mt-2 text-[22px] font-semibold tabular-nums">
              {margins ? formatInr(margins.summary.totalVariableCogsInr) : '—'}
            </div>
          </div>

          <div className="rounded-2xl border border-black/[0.08] dark:border-white/[0.1] bg-white/95 dark:bg-[#14161c]/95 p-4">
            <div className="flex items-center justify-between text-[12px] text-[#5c6670] dark:text-[#9ca3af]">
              <span>Fixed Vendor Spend / Mo</span>
              <Wallet className="h-4 w-4" />
            </div>
            <div className="mt-2 text-[22px] font-semibold tabular-nums">
              {vendorSummary ? formatInr(vendorSummary.totalMonthlyFixedInr) : '—'}
            </div>
          </div>
        </section>

        {/* Unified Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-black/[0.08] dark:border-white/[0.1] bg-white/95 dark:bg-[#14161c]/95 p-2">
          <div className="inline-flex flex-wrap items-center h-auto min-h-8 p-[3px] rounded-xl bg-black/[0.04] dark:bg-white/[0.06]">
            {(
              [
                { id: 'downtime', label: 'Downtime & Pages' },
                { id: 'workspaces', label: `Workspaces (${workspacesList.length})` },
                {
                  id: 'people',
                  label:
                    overview?.registeredUsersCount !== undefined
                      ? `People (${overview.registeredUsersCount})`
                      : 'People',
                },
                {
                  id: 'leads',
                  label:
                    overview?.websiteLeadsNew && overview.websiteLeadsNew > 0
                      ? `Leads (${overview.websiteLeadsNew})`
                      : 'Leads',
                },
                { id: 'ops', label: 'Ops & Queues' },
                { id: 'billing', label: 'Billing & Wallets' },
                { id: 'margins', label: 'Margins & COGS' },
                { id: 'vendors', label: 'Vendor Ledger' },
                { id: 'health', label: 'Client Health' },
                { id: 'logs', label: 'Audit Logs' },
                { id: 'compliance', label: 'Data Deletion' },
                { id: 'support', label: ticketUnreadCount > 0 ? `Support (${ticketUnreadCount})` : 'Support' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`h-[26px] px-3 rounded-[9px] text-[12px] font-semibold transition-colors ${
                  activeTab === tab.id
                    ? 'bg-white dark:bg-[#23262f] text-[#111827] dark:text-white shadow-sm'
                    : 'text-[#5c6670] dark:text-[#9ca3af]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            {activeTab === 'margins' && (
              <div className="inline-flex items-center h-8 p-[3px] rounded-xl bg-black/[0.04] dark:bg-white/[0.06]">
                {([7, 30, 90] as const).map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => setDaysWindow(d)}
                    className={`h-[26px] px-2.5 rounded-[9px] text-[12px] font-semibold tabular-nums transition-colors ${
                      daysWindow === d
                        ? 'bg-white dark:bg-[#23262f] text-[#111827] dark:text-white shadow-sm'
                        : 'text-[#5c6670] dark:text-[#9ca3af]'
                    }`}
                  >
                    {d}d
                  </button>
                ))}
              </div>
            )}

            {activeTab === 'vendors' && !showAddVendor && (
              <button
                type="button"
                onClick={() => setShowAddVendor(true)}
                className="h-8 px-3 rounded-xl bg-[#111827] dark:bg-white text-white dark:text-[#111827] text-[12px] font-semibold inline-flex items-center gap-1.5"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Add Vendor</span>
              </button>
            )}

            {activeTab === 'health' && healthReport?.infrastructure?.sentryIssuesUrl && (
              <a
                href={healthReport.infrastructure.sentryIssuesUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="h-8 px-3 rounded-xl border border-black/[0.1] dark:border-white/[0.12] text-[12px] font-semibold inline-flex items-center gap-1.5 hover:bg-black/[0.03] dark:hover:bg-white/[0.06]"
              >
                <span>Sentry Issues</span>
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            )}

            {activeTab === 'logs' && (
              <div className="flex items-center gap-1.5 h-8 px-2.5 rounded-xl border border-black/[0.1] dark:border-white/[0.12] bg-black/[0.02] dark:bg-white/[0.04]">
                <Search className="h-3.5 w-3.5 text-[#5c6670] dark:text-[#9ca3af]" />
                <input
                  type="text"
                  value={logSearch}
                  onChange={(e) => setLogSearch(e.target.value)}
                  placeholder="Search action, slug, incident"
                  className="w-44 sm:w-56 bg-transparent text-[12px] outline-none placeholder:text-[#7a828c]"
                />
                {logSearch && (
                  <button
                    type="button"
                    onClick={() => setLogSearch('')}
                    aria-label="Clear log search"
                    className="h-4 w-4 rounded-full inline-flex items-center justify-center bg-black/[0.08] dark:bg-white/[0.12]"
                  >
                    <X className="h-2.5 w-2.5" />
                  </button>
                )}
              </div>
            )}

            {activeTab === 'support' && (
              <div className="inline-flex items-center h-8 p-[3px] rounded-xl bg-black/[0.04] dark:bg-white/[0.06]">
                <button
                  type="button"
                  onClick={() => setSupportSubTab('tickets')}
                  className={`h-[26px] px-2.5 rounded-[9px] text-[12px] font-semibold transition-colors ${
                    supportSubTab === 'tickets'
                      ? 'bg-white dark:bg-[#23262f] text-[#111827] dark:text-white shadow-sm'
                      : 'text-[#5c6670] dark:text-[#9ca3af]'
                  }`}
                >
                  Support Tickets{tickets.length > 0 ? ` (${tickets.length})` : ''}
                </button>
                <button
                  type="button"
                  onClick={() => setSupportSubTab('jit')}
                  className={`h-[26px] px-2.5 rounded-[9px] text-[12px] font-semibold transition-colors ${
                    supportSubTab === 'jit'
                      ? 'bg-white dark:bg-[#23262f] text-[#111827] dark:text-white shadow-sm'
                      : 'text-[#5c6670] dark:text-[#9ca3af]'
                  }`}
                >
                  JIT Diagnostic Access
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Main Content Workspace */}
        {activeTab === 'downtime' && (
          <HqDowntimeAndPagesPanel
            key={platformConfig?.updatedAt || 'init'}
            config={platformConfig}
            catalog={pageCatalog}
            verticals={catalogVerticals}
            workspaces={workspacesList}
            onRefresh={() => loadData(daysWindow)}
            onNotice={setNotice}
          />
        )}

        {activeTab === 'compliance' && <HqDataDeletionPanel onNotice={setNotice} />}

        {activeTab === 'billing' && <HqBillingAndWalletsPanel onNotice={setNotice} />}

        {activeTab === 'workspaces' && (
          <HqWorkspacesPanel
            workspaces={workspacesList}
            catalog={pageCatalog}
            onRefresh={() => loadData(daysWindow)}
            onNotice={setNotice}
            onJumpToJit={(tenantId) => {
              setSupportTargetTenantId(tenantId);
              setActiveTab('support');
              setSupportSubTab('jit');
            }}
          />
        )}

        {activeTab === 'people' && (
          <HqUsersPanel
            workspaces={workspacesList}
            onNotice={setNotice}
            onRefreshOverview={() => loadData(daysWindow)}
          />
        )}

        {activeTab === 'leads' && (
          <HqLeadsPanel
            registeredUsersCount={overview?.registeredUsersCount}
            unconvertedUsersCount={overview?.unconvertedUsersCount}
            onNotice={setNotice}
            onRefreshOverview={() => loadData(daysWindow)}
          />
        )}

        {activeTab === 'ops' && <HqOpsAndDlqPanel onNotice={setNotice} />}

        {activeTab === 'margins' && (
          <div className="space-y-3">
            {margins && margins.byVertical.length > 0 && (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                {margins.byVertical.map((v) => (
                  <div
                    key={v.vertical}
                    className="rounded-2xl border border-black/[0.08] dark:border-white/[0.1] bg-white/95 dark:bg-[#14161c]/95 p-3.5"
                  >
                    <div className="text-[12px] font-semibold capitalize">{v.vertical.replace('_', ' ')}</div>
                    <div className="mt-1.5 text-[18px] font-semibold tabular-nums">
                      {formatInr(v.grossMarginInr)}
                    </div>
                    <div className="mt-1 text-[11px] text-[#5c6670] dark:text-[#9ca3af] tabular-nums">
                      Rev {formatInr(v.totalRevenueInr)} · COGS {formatInr(v.totalVariableCogsInr)} ({v.grossMarginPct}%)
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="rounded-2xl border border-black/[0.08] dark:border-white/[0.1] bg-white/95 dark:bg-[#14161c]/95 overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-[12px]">
                  <thead>
                    <tr className="border-b border-black/[0.08] dark:border-white/[0.08] bg-black/[0.02] dark:bg-white/[0.02]">
                      <th className="py-2.5 px-3 text-center font-semibold border-r border-black/[0.06] dark:border-white/[0.06]">Workspace</th>
                      <th className="py-2.5 px-3 text-center font-semibold border-r border-black/[0.06] dark:border-white/[0.06]">Vertical</th>
                      <th className="py-2.5 px-3 text-center font-semibold border-r border-black/[0.06] dark:border-white/[0.06]">Revenue</th>
                      <th className="py-2.5 px-3 text-center font-semibold border-r border-black/[0.06] dark:border-white/[0.06]">AI / STT</th>
                      <th className="py-2.5 px-3 text-center font-semibold border-r border-black/[0.06] dark:border-white/[0.06]">Telephony / R2</th>
                      <th className="py-2.5 px-3 text-center font-semibold border-r border-black/[0.06] dark:border-white/[0.06]">Total COGS</th>
                      <th className="py-2.5 px-3 text-center font-semibold">Gross Margin</th>
                    </tr>
                  </thead>
                  <tbody>
                    {!margins || margins.byTenant.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="py-10 text-center text-[#5c6670] dark:text-[#9ca3af]">
                          No daily COGS rollup rows yet — click Run Rollup to compute today’s tenant margins
                        </td>
                      </tr>
                    ) : (
                      margins.byTenant.map((row) => (
                        <tr
                          key={row.tenantId}
                          className="border-b border-black/[0.06] dark:border-white/[0.06] last:border-b-0"
                        >
                          <td className="py-2.5 px-3 align-middle border-r border-black/[0.06] dark:border-white/[0.06]">
                            <div className="font-medium text-[#111827] dark:text-white whitespace-normal break-words">
                              {row.name}
                            </div>
                            <div className="text-[11px] text-[#5c6670] dark:text-[#9ca3af]">
                              {row.slug} · {row.planTier}
                            </div>
                          </td>
                          <td className="py-2.5 px-3 align-middle text-center capitalize border-r border-black/[0.06] dark:border-white/[0.06]">
                            {row.vertical.replace('_', ' ')}
                          </td>
                          <td className="py-2.5 px-3 align-middle text-center tabular-nums border-r border-black/[0.06] dark:border-white/[0.06]">
                            {formatInr(row.totalRevenueInr)}
                          </td>
                          <td className="py-2.5 px-3 align-middle text-center tabular-nums border-r border-black/[0.06] dark:border-white/[0.06]">
                            {formatInr(row.aiLlmCostInr + row.sttCostInr)}
                          </td>
                          <td className="py-2.5 px-3 align-middle text-center tabular-nums border-r border-black/[0.06] dark:border-white/[0.06]">
                            {formatInr(row.telephonyCostInr + row.r2CostInr)}
                          </td>
                          <td className="py-2.5 px-3 align-middle text-center tabular-nums border-r border-black/[0.06] dark:border-white/[0.06]">
                            {formatInr(row.totalVariableCogsInr)}
                          </td>
                          <td
                            className={`py-2.5 px-3 align-middle text-center font-semibold tabular-nums ${
                              row.isUnprofitable
                                ? 'text-rose-600 dark:text-rose-400'
                                : 'text-emerald-700 dark:text-emerald-400'
                            }`}
                          >
                            {formatInr(row.grossMarginInr)} ({row.grossMarginPct}%)
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {activeTab === 'vendors' && (
          <div className="flex flex-col lg:flex-row gap-3 items-start">
            <div className="flex-1 min-w-0 w-full rounded-2xl border border-black/[0.08] dark:border-white/[0.1] bg-white/95 dark:bg-[#14161c]/95 overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-[12px]">
                  <thead>
                    <tr className="border-b border-black/[0.08] dark:border-white/[0.08] bg-black/[0.02] dark:bg-white/[0.02]">
                      <th className="py-2.5 px-3 text-center font-semibold border-r border-black/[0.06] dark:border-white/[0.06]">Vendor</th>
                      <th className="py-2.5 px-3 text-center font-semibold border-r border-black/[0.06] dark:border-white/[0.06]">Category</th>
                      <th className="py-2.5 px-3 text-center font-semibold border-r border-black/[0.06] dark:border-white/[0.06]">Cycle</th>
                      <th className="py-2.5 px-3 text-center font-semibold border-r border-black/[0.06] dark:border-white/[0.06]">Original</th>
                      <th className="py-2.5 px-3 text-center font-semibold border-r border-black/[0.06] dark:border-white/[0.06]">Monthly (INR)</th>
                      <th className="py-2.5 px-3 text-center font-semibold">Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {vendors.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="py-10 text-center text-[#5c6670] dark:text-[#9ca3af]">
                          No vendor subscriptions logged yet — click Add Vendor to track infra and SaaS tools
                        </td>
                      </tr>
                    ) : (
                      vendors.map((v) => (
                        <tr
                          key={v._id}
                          className="border-b border-black/[0.06] dark:border-white/[0.06] last:border-b-0"
                        >
                          <td className="py-2.5 px-3 align-middle border-r border-black/[0.06] dark:border-white/[0.06]">
                            <div className="font-medium text-[#111827] dark:text-white whitespace-normal break-words">
                              {v.vendorName}
                            </div>
                            {v.planLabel && (
                              <div className="text-[11px] text-[#5c6670] dark:text-[#9ca3af]">{v.planLabel}</div>
                            )}
                          </td>
                          <td className="py-2.5 px-3 align-middle text-center capitalize border-r border-black/[0.06] dark:border-white/[0.06]">
                            {v.category.replace('_', ' ')}
                          </td>
                          <td className="py-2.5 px-3 align-middle text-center capitalize border-r border-black/[0.06] dark:border-white/[0.06]">
                            {v.billingCycle.replace('_', ' ')}
                          </td>
                          <td className="py-2.5 px-3 align-middle text-center tabular-nums border-r border-black/[0.06] dark:border-white/[0.06]">
                            {v.currency === 'USD' ? `$${v.amountOriginal}` : formatInr(v.amountOriginal)}
                          </td>
                          <td className="py-2.5 px-3 align-middle text-center font-semibold tabular-nums border-r border-black/[0.06] dark:border-white/[0.06]">
                            {formatInr(v.monthlyEquivalentInr)}
                          </td>
                          <td className="py-2.5 px-3 align-middle text-center">
                            {confirmDeleteId === v._id ? (
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => handleDeleteVendor(v._id)}
                                  className="h-7 px-2 rounded-lg bg-rose-600 text-white text-[11px] font-semibold"
                                >
                                  Confirm
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(null)}
                                  className="h-7 px-2 rounded-lg border border-black/[0.1] dark:border-white/[0.12] text-[11px] font-semibold"
                                >
                                  Cancel
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(v._id)}
                                aria-label={`Delete ${v.vendorName}`}
                                className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-[#6b7280] hover:text-rose-600 dark:text-[#9ca3af] dark:hover:text-rose-400"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {showAddVendor && (
              <aside className="w-full lg:w-[340px] shrink-0 rounded-2xl border border-black/[0.08] dark:border-white/[0.1] bg-[#eef1f6]/95 dark:bg-[#14161c]/95 p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="text-[14px] font-semibold">Add Vendor Subscription</h2>
                  <button
                    type="button"
                    onClick={() => setShowAddVendor(false)}
                    aria-label="Close panel"
                    className="h-7 w-7 inline-flex items-center justify-center rounded-lg text-[#5c6670] hover:text-[#111827] dark:text-[#9ca3af] dark:hover:text-white"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                <form onSubmit={handleCreateVendor} className="space-y-3">
                  <div className="space-y-1">
                    <label className="block text-[12px] font-medium">Vendor Name</label>
                    <input
                      type="text"
                      required
                      value={vendorName}
                      onChange={(e) => setVendorName(e.target.value)}
                      placeholder="Render API Starter"
                      className="w-full h-9 rounded-xl border border-black/[0.1] dark:border-white/[0.12] bg-white/85 dark:bg-white/[0.04] px-3 text-[13px] outline-none"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="block text-[12px] font-medium">Plan Label</label>
                    <input
                      type="text"
                      value={planLabel}
                      onChange={(e) => setPlanLabel(e.target.value)}
                      placeholder="0.5c-512mb Web Service"
                      className="w-full h-9 rounded-xl border border-black/[0.1] dark:border-white/[0.12] bg-white/85 dark:bg-white/[0.04] px-3 text-[13px] outline-none"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="block text-[12px] font-medium">Category</label>
                    <div className="flex flex-wrap gap-1.5">
                      {VENDOR_CATEGORIES.map((cat) => (
                        <button
                          key={cat}
                          type="button"
                          onClick={() => setCategory(cat)}
                          className={`h-7 px-2.5 rounded-lg text-[11px] font-semibold capitalize border ${
                            category === cat
                              ? 'bg-[#111827] dark:bg-white text-white dark:text-[#111827] border-transparent'
                              : 'bg-white/85 dark:bg-white/[0.04] text-[#374151] dark:text-[#d1d5db] border-black/[0.08] dark:border-white/[0.1]'
                          }`}
                        >
                          {cat.replace('_', ' ')}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div className="space-y-1">
                      <label className="block text-[12px] font-medium">Currency</label>
                      <div className="inline-flex w-full h-9 p-[3px] rounded-xl bg-black/[0.05] dark:bg-white/[0.06]">
                        {(['USD', 'INR'] as const).map((cur) => (
                          <button
                            key={cur}
                            type="button"
                            onClick={() => setCurrency(cur)}
                            className={`flex-1 rounded-[9px] text-[12px] font-semibold ${
                              currency === cur
                                ? 'bg-white dark:bg-[#23262f] text-[#111827] dark:text-white'
                                : 'text-[#5c6670] dark:text-[#9ca3af]'
                            }`}
                          >
                            {cur}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="space-y-1">
                      <label className="block text-[12px] font-medium">Amount</label>
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        required
                        value={amountOriginal}
                        onChange={(e) => setAmountOriginal(e.target.value)}
                        placeholder="7.00"
                        className="w-full h-9 rounded-xl border border-black/[0.1] dark:border-white/[0.12] bg-white/85 dark:bg-white/[0.04] px-3 text-[13px] tabular-nums outline-none"
                      />
                    </div>
                  </div>

                  <div className="space-y-1">
                    <label className="block text-[12px] font-medium">Billing Cycle</label>
                    <div className="inline-flex w-full h-9 p-[3px] rounded-xl bg-black/[0.05] dark:bg-white/[0.06]">
                      {(['monthly', 'yearly', 'one_time'] as const).map((cyc) => (
                        <button
                          key={cyc}
                          type="button"
                          onClick={() => setBillingCycle(cyc)}
                          className={`flex-1 rounded-[9px] text-[11px] font-semibold capitalize ${
                            billingCycle === cyc
                              ? 'bg-white dark:bg-[#23262f] text-[#111827] dark:text-white'
                              : 'text-[#5c6670] dark:text-[#9ca3af]'
                          }`}
                        >
                          {cyc.replace('_', ' ')}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-1">
                    <label className="block text-[12px] font-medium">Notes</label>
                    <input
                      type="text"
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      placeholder="Optional account or card note"
                      className="w-full h-9 rounded-xl border border-black/[0.1] dark:border-white/[0.12] bg-white/85 dark:bg-white/[0.04] px-3 text-[13px] outline-none"
                    />
                  </div>

                  <div className="flex items-center justify-end gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setShowAddVendor(false)}
                      className="h-8 px-3 rounded-xl border border-black/[0.1] dark:border-white/[0.12] text-[12px] font-semibold"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={savingVendor}
                      className="h-8 px-3.5 rounded-xl bg-[#111827] dark:bg-white text-white dark:text-[#111827] text-[12px] font-semibold disabled:opacity-50"
                    >
                      {savingVendor ? 'Saving' : 'Save Vendor'}
                    </button>
                  </div>
                </form>
              </aside>
            )}
          </div>
        )}

        {activeTab === 'health' && (
          <div className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="rounded-2xl border border-black/[0.08] dark:border-white/[0.1] bg-white/95 dark:bg-[#14161c]/95 p-3.5">
                <div className="text-[12px] text-[#5c6670] dark:text-[#9ca3af]">Healthy Workspaces</div>
                <div className="mt-1.5 text-[20px] font-semibold tabular-nums">
                  {healthReport ? `${healthReport.summary.healthyCount} / ${healthReport.summary.totalTenants}` : '—'}
                </div>
              </div>
              <div className="rounded-2xl border border-black/[0.08] dark:border-white/[0.1] bg-white/95 dark:bg-[#14161c]/95 p-3.5">
                <div className="text-[12px] text-[#5c6670] dark:text-[#9ca3af]">Degraded / Critical</div>
                <div className="mt-1.5 text-[20px] font-semibold tabular-nums">
                  {healthReport
                    ? `${healthReport.summary.degradedCount} / ${healthReport.summary.criticalCount}`
                    : '—'}
                </div>
              </div>
              <div className="rounded-2xl border border-black/[0.08] dark:border-white/[0.1] bg-white/95 dark:bg-[#14161c]/95 p-3.5">
                <div className="text-[12px] text-[#5c6670] dark:text-[#9ca3af]">24h Errors & CB Trips</div>
                <div className="mt-1.5 text-[20px] font-semibold tabular-nums">
                  {healthReport
                    ? `${healthReport.summary.totalErrors24h} / ${healthReport.summary.totalCircuitBreakerTrips}`
                    : '—'}
                </div>
              </div>
              <div className="rounded-2xl border border-black/[0.08] dark:border-white/[0.1] bg-white/95 dark:bg-[#14161c]/95 p-3.5">
                <div className="text-[12px] text-[#5c6670] dark:text-[#9ca3af]">Pending DLQ · Queue Mode</div>
                <div className="mt-1.5 text-[20px] font-semibold tabular-nums">
                  {healthReport
                    ? `${healthReport.summary.totalPendingDlq} · ${healthReport.infrastructure.bullmqActive ? 'BullMQ' : 'Mongo'}`
                    : '—'}
                </div>
              </div>
            </div>

            <div className="rounded-2xl border border-black/[0.08] dark:border-white/[0.1] bg-white/95 dark:bg-[#14161c]/95 overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-[12px]">
                  <thead>
                    <tr className="border-b border-black/[0.08] dark:border-white/[0.1] text-[#5c6670] dark:text-[#9ca3af]">
                      <th className="py-2.5 px-3 text-center font-semibold border-r border-black/[0.06] dark:border-white/[0.08]">Workspace</th>
                      <th className="py-2.5 px-3 text-center font-semibold border-r border-black/[0.06] dark:border-white/[0.08]">Status</th>
                      <th className="py-2.5 px-3 text-center font-semibold border-r border-black/[0.06] dark:border-white/[0.08]">24h Err / DLQ</th>
                      <th className="py-2.5 px-3 text-center font-semibold border-r border-black/[0.06] dark:border-white/[0.08]">Meta Quality / Tier</th>
                      <th className="py-2.5 px-3 text-center font-semibold border-r border-black/[0.06] dark:border-white/[0.08]">Wallet / Credits</th>
                      <th className="py-2.5 px-3 text-center font-semibold border-r border-black/[0.06] dark:border-white/[0.08]">WAU / Seats</th>
                      <th className="py-2.5 px-3 text-center font-semibold">7d Msgs / R2</th>
                    </tr>
                  </thead>
                  <tbody>
                    {!healthReport || healthReport.tenants.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="py-8 text-center text-[#5c6670] dark:text-[#9ca3af]">
                          No tenant health records available
                        </td>
                      </tr>
                    ) : (
                      healthReport.tenants.map((t) => (
                        <tr
                          key={t.tenantId}
                          className="border-b last:border-b-0 border-black/[0.06] dark:border-white/[0.08]"
                        >
                          <td className="py-2.5 px-3 align-middle text-left border-r border-black/[0.06] dark:border-white/[0.08]">
                            <div className="font-semibold">{t.name}</div>
                            <div className="text-[11px] text-[#5c6670] dark:text-[#9ca3af] tabular-nums">
                              {t.slug} · {t.vertical.replace('_', ' ')}
                            </div>
                          </td>
                          <td className="py-2.5 px-3 align-middle text-center border-r border-black/[0.06] dark:border-white/[0.08]">
                            <div
                              className={`font-semibold capitalize ${
                                t.healthStatus === 'critical'
                                  ? 'text-[#b91c1c] dark:text-[#f87171]'
                                  : t.healthStatus === 'degraded'
                                    ? 'text-[#b45309] dark:text-[#fbbf24]'
                                    : 'text-[#047857] dark:text-[#34d399]'
                              }`}
                            >
                              {t.healthStatus}
                            </div>
                            {t.healthReasons.length > 0 && (
                              <div className="text-[11px] text-[#5c6670] dark:text-[#9ca3af]">
                                {t.healthReasons.slice(0, 2).join(', ')}
                              </div>
                            )}
                          </td>
                          <td className="py-2.5 px-3 align-middle text-center tabular-nums border-r border-black/[0.06] dark:border-white/[0.08]">
                            <div>{t.errors24h} err · {t.pendingDlqCount} dlq</div>
                            <div className="text-[11px] text-[#5c6670] dark:text-[#9ca3af]">
                              {t.pendingQueueCount} queued · {t.circuitBreakerTrips} CB
                            </div>
                          </td>
                          <td className="py-2.5 px-3 align-middle text-center tabular-nums border-r border-black/[0.06] dark:border-white/[0.08]">
                            <div className="font-medium">{t.worstQualityRating} · {t.maxTierUtilizationPct}%</div>
                            <div className="text-[11px] text-[#5c6670] dark:text-[#9ca3af]">
                              Billing: {t.metaBillingStatus.replace('_', ' ')}
                            </div>
                          </td>
                          <td className="py-2.5 px-3 align-middle text-center tabular-nums border-r border-black/[0.06] dark:border-white/[0.08]">
                            <div>{formatInr(t.walletBalanceInr)}</div>
                            <div className="text-[11px] text-[#5c6670] dark:text-[#9ca3af]">
                              Pipo {t.pipoCreditsRemaining} · Call {t.callingCreditsRemaining}
                            </div>
                          </td>
                          <td className="py-2.5 px-3 align-middle text-center tabular-nums border-r border-black/[0.06] dark:border-white/[0.08]">
                            <div>{t.wauCount} / {t.totalSeats}</div>
                            <div className="text-[11px] text-[#5c6670] dark:text-[#9ca3af]">
                              {t.lastActiveLoginAt ? new Date(t.lastActiveLoginAt).toLocaleDateString('en-IN') : 'No login'}
                            </div>
                          </td>
                          <td className="py-2.5 px-3 align-middle text-center tabular-nums">
                            <div>{t.messages7d.toLocaleString('en-IN')} msgs</div>
                            <div className="text-[11px] text-[#5c6670] dark:text-[#9ca3af]">
                              {t.r2StorageMb} MB · {t.recentConfigMutations7d} edits
                            </div>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {activeTab === 'logs' && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-black/[0.08] dark:border-white/[0.1] bg-white/95 dark:bg-[#14161c]/95 px-3 py-2">
              <div className="flex flex-wrap items-center gap-1.5">
                {LOG_LEVELS.map((lvl) => (
                  <button
                    key={lvl}
                    type="button"
                    onClick={() => setLogLevelFilter(lvl)}
                    className={`h-7 px-2.5 rounded-lg text-[11px] font-semibold tabular-nums border transition-colors ${
                      logLevelFilter === lvl
                        ? 'bg-[#111827] dark:bg-white text-white dark:text-[#111827] border-transparent'
                        : 'border-black/[0.08] dark:border-white/[0.1] text-[#5c6670] dark:text-[#9ca3af]'
                    }`}
                  >
                    {lvl}{lvl !== 'ALL' && auditCounts24h[lvl] !== undefined ? ` (${auditCounts24h[lvl]})` : ''}
                  </button>
                ))}
              </div>
              <div className="flex flex-wrap items-center gap-1">
                {LOG_CATEGORIES.slice(0, 7).map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setLogCategoryFilter(cat)}
                    className={`h-7 px-2 rounded-lg text-[11px] font-medium border transition-colors ${
                      logCategoryFilter === cat
                        ? 'bg-black/[0.08] dark:bg-white/[0.14] text-[#111827] dark:text-white border-transparent'
                        : 'border-transparent text-[#5c6670] dark:text-[#9ca3af] hover:bg-black/[0.04] dark:hover:bg-white/[0.06]'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-col lg:flex-row gap-3 items-start">
              <div className="flex-1 min-w-0 w-full rounded-2xl border border-black/[0.08] dark:border-white/[0.1] bg-white/95 dark:bg-[#14161c]/95 overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-[12px]">
                    <thead>
                      <tr className="border-b border-black/[0.08] dark:border-white/[0.1] text-[#5c6670] dark:text-[#9ca3af]">
                        <th className="py-2.5 px-3 text-center font-semibold border-r border-black/[0.06] dark:border-white/[0.08]">Event</th>
                        <th className="py-2.5 px-3 text-center font-semibold border-r border-black/[0.06] dark:border-white/[0.08]">Level</th>
                        <th className="py-2.5 px-3 text-center font-semibold border-r border-black/[0.06] dark:border-white/[0.08]">Workspace</th>
                        <th className="py-2.5 px-3 text-center font-semibold border-r border-black/[0.06] dark:border-white/[0.08]">Status</th>
                        <th className="py-2.5 px-3 text-center font-semibold">Inspect</th>
                      </tr>
                    </thead>
                    <tbody>
                      {auditLoading ? (
                        <tr>
                          <td colSpan={5} className="py-8 text-center text-[#5c6670] dark:text-[#9ca3af]">
                            Loading centralized audit logs
                          </td>
                        </tr>
                      ) : auditLogs.length === 0 ? (
                        <tr>
                          <td colSpan={5} className="py-8 text-center text-[#5c6670] dark:text-[#9ca3af]">
                            No audit log events match the active filters
                          </td>
                        </tr>
                      ) : (
                        auditLogs.map((log) => (
                          <tr
                            key={log._id}
                            className={`border-b last:border-b-0 border-black/[0.06] dark:border-white/[0.08] ${
                              selectedLog?._id === log._id ? 'bg-black/[0.03] dark:bg-white/[0.04]' : ''
                            }`}
                          >
                            <td className="py-2.5 px-3 align-middle text-left border-r border-black/[0.06] dark:border-white/[0.08]">
                              <div className="font-semibold break-words">{log.action}</div>
                              <div className="text-[11px] text-[#5c6670] dark:text-[#9ca3af] break-words">
                                {log.summary}
                              </div>
                              <div className="mt-0.5 text-[10px] text-[#7a828c] tabular-nums">
                                {new Date(log.timestamp).toLocaleString('en-IN')} · {log.category}
                              </div>
                            </td>
                            <td className="py-2.5 px-3 align-middle text-center font-semibold border-r border-black/[0.06] dark:border-white/[0.08]">
                              <span
                                className={
                                  log.level === 'ERROR' || log.level === 'SECURITY'
                                    ? 'text-[#b91c1c] dark:text-[#f87171]'
                                    : log.level === 'WARN'
                                      ? 'text-[#b45309] dark:text-[#fbbf24]'
                                      : 'text-[#5c6670] dark:text-[#9ca3af]'
                                }
                              >
                                {log.level}
                              </span>
                            </td>
                            <td className="py-2.5 px-3 align-middle text-center border-r border-black/[0.06] dark:border-white/[0.08]">
                              <div>{log.tenantSlug || 'global'}</div>
                              <div className="text-[11px] text-[#5c6670] dark:text-[#9ca3af]">
                                {log.vertical || 'core'}
                              </div>
                            </td>
                            <td className="py-2.5 px-3 align-middle text-center capitalize border-r border-black/[0.06] dark:border-white/[0.08]">
                              {log.resolutionStatus || 'open'}
                            </td>
                            <td className="py-2.5 px-3 align-middle text-center">
                              <button
                                type="button"
                                onClick={() => handleSelectAuditLog(log)}
                                aria-label={`Inspect ${log.action}`}
                                className="h-7 w-7 rounded-lg inline-flex items-center justify-center text-[#5c6670] hover:bg-black/[0.05] dark:hover:bg-white/[0.08]"
                              >
                                <ListChecks className="h-3.5 w-3.5" />
                              </button>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              {selectedLog && (
                <aside className="w-full lg:w-[380px] shrink-0 rounded-2xl border border-black/[0.08] dark:border-white/[0.1] bg-[#eef1f6]/95 dark:bg-[#14161c]/95 p-4 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h2 className="text-[14px] font-semibold break-words">{selectedLog.action}</h2>
                      <p className="text-[11px] text-[#5c6670] dark:text-[#9ca3af] tabular-nums">
                        {selectedLog.tenantSlug || 'global'} · {new Date(selectedLog.timestamp).toLocaleString('en-IN')} · PII Redacted
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setSelectedLog(null)}
                      aria-label="Close trace inspector"
                      className="h-7 w-7 shrink-0 rounded-lg inline-flex items-center justify-center hover:bg-black/[0.06] dark:hover:bg-white/[0.08]"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  <div className="rounded-xl bg-white/85 dark:bg-white/[0.04] border border-black/[0.08] dark:border-white/[0.1] p-3 text-[12px] space-y-1.5">
                    <div className="font-medium break-words">{selectedLog.summary}</div>
                    {selectedLog.actor?.email && (
                      <div className="text-[11px] text-[#5c6670] dark:text-[#9ca3af]">
                        Actor: {selectedLog.actor.email} ({selectedLog.actor.role || 'user'})
                      </div>
                    )}
                    {selectedLog.errorDetails?.message && (
                      <div className="pt-1 text-[11px] text-[#b91c1c] dark:text-[#f87171] break-words">
                        <AlertTriangle className="inline h-3 w-3 mr-1" />
                        {selectedLog.errorDetails.message}
                      </div>
                    )}
                  </div>

                  <div className="space-y-1">
                    <div className="text-[11px] font-semibold text-[#5c6670] dark:text-[#9ca3af]">
                      Redacted Trace Payload
                    </div>
                    <pre className="max-h-48 overflow-auto rounded-xl bg-white/85 dark:bg-black/30 border border-black/[0.08] dark:border-white/[0.1] p-2.5 text-[11px] leading-relaxed tabular-nums">
                      {JSON.stringify(
                        {
                          details: selectedLog.details || {},
                          errorDetails: selectedLog.errorDetails || undefined,
                        },
                        null,
                        2
                      )}
                    </pre>
                  </div>

                  <form onSubmit={handleSaveLogResolution} className="space-y-2.5 pt-1">
                    <div className="space-y-1">
                      <label className="block text-[12px] font-medium">Resolution Status</label>
                      <div className="grid grid-cols-4 gap-1 p-[3px] rounded-xl bg-black/[0.05] dark:bg-white/[0.06]">
                        {(['open', 'investigating', 'resolved', 'archived'] as const).map((st) => (
                          <button
                            key={st}
                            type="button"
                            onClick={() => setEditLogStatus(st)}
                            className={`h-7 rounded-[9px] text-[11px] font-semibold capitalize ${
                              editLogStatus === st
                                ? 'bg-white dark:bg-[#23262f] text-[#111827] dark:text-white'
                                : 'text-[#5c6670] dark:text-[#9ca3af]'
                            }`}
                          >
                            {st}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="space-y-1">
                      <label className="block text-[12px] font-medium">Resolution Note</label>
                      <input
                        type="text"
                        value={editLogNote}
                        onChange={(e) => setEditLogNote(e.target.value)}
                        placeholder="Root cause or mitigation note"
                        className="w-full h-9 rounded-xl border border-black/[0.1] dark:border-white/[0.12] bg-white/85 dark:bg-white/[0.04] px-3 text-[12px] outline-none"
                      />
                    </div>

                    <div className="flex justify-end">
                      <button
                        type="submit"
                        disabled={savingLogResolution}
                        className="h-8 px-3.5 rounded-xl bg-[#111827] dark:bg-white text-white dark:text-[#111827] text-[12px] font-semibold disabled:opacity-50"
                      >
                        {savingLogResolution ? 'Saving' : 'Save Resolution'}
                      </button>
                    </div>
                  </form>
                </aside>
              )}
            </div>
          </div>
        )}

        {activeTab === 'support' && supportSubTab === 'tickets' && (() => {
          const filteredTickets = tickets.filter((t) => {
            if (ticketStatusFilter !== 'all' && t.status !== ticketStatusFilter) return false;
            if (ticketSearch.trim()) {
              const q = ticketSearch.toLowerCase().trim();
              return (
                t.ticketNumber.toLowerCase().includes(q) ||
                t.subject.toLowerCase().includes(q) ||
                t.tenantName.toLowerCase().includes(q) ||
                t.createdByEmail.toLowerCase().includes(q)
              );
            }
            return true;
          });
          const activeTicket = filteredTickets.find((t) => t._id === selectedTicketId) || filteredTickets[0] || null;
          return (
            <div className="space-y-3">
              {/* Filter Bar */}
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-black/[0.08] dark:border-white/[0.1] bg-white/95 dark:bg-[#14161c]/95 px-3 py-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  {(['all', 'open', 'in_progress', 'waiting_for_customer', 'resolved'] as const).map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setTicketStatusFilter(st)}
                      className={`h-7 px-2.5 rounded-lg text-[11px] font-semibold transition-colors ${
                        ticketStatusFilter === st
                          ? 'bg-[#111827] dark:bg-white text-white dark:text-[#111827]'
                          : 'text-[#5c6670] dark:text-[#9ca3af] hover:bg-black/[0.04] dark:hover:bg-white/[0.06]'
                      }`}
                    >
                      {st === 'all' ? 'All Tickets' : st.replace(/_/g, ' ')}
                    </button>
                  ))}
                </div>
                <div className="flex items-center gap-1.5 h-8 px-2.5 rounded-xl border border-black/[0.1] dark:border-white/[0.12] bg-black/[0.02] dark:bg-white/[0.04]">
                  <Search className="h-3.5 w-3.5 text-[#5c6670] dark:text-[#9ca3af]" />
                  <input
                    type="text"
                    value={ticketSearch}
                    onChange={(e) => setTicketSearch(e.target.value)}
                    placeholder="Search ticket, salon, user"
                    className="w-44 bg-transparent text-[12px] outline-none placeholder:text-[#7a828c]"
                  />
                </div>
              </div>

              <div className="flex flex-col lg:flex-row gap-3 items-start">
                <div className="flex-1 min-w-0 w-full rounded-2xl border border-black/[0.08] dark:border-white/[0.1] bg-white/95 dark:bg-[#14161c]/95 overflow-hidden">
                  <div className="overflow-x-auto">
                    <table className="w-full border-collapse text-[12px]">
                      <thead>
                        <tr className="border-b border-black/[0.08] dark:border-white/[0.1] text-[#5c6670] dark:text-[#9ca3af]">
                          <th className="py-2.5 px-3 text-center font-semibold border-r border-black/[0.06] dark:border-white/[0.08]">Ticket &amp; Workspace</th>
                          <th className="py-2.5 px-3 text-center font-semibold border-r border-black/[0.06] dark:border-white/[0.08]">Urgency</th>
                          <th className="py-2.5 px-3 text-center font-semibold border-r border-black/[0.06] dark:border-white/[0.08]">Status</th>
                          <th className="py-2.5 px-3 text-center font-semibold">Updated</th>
                        </tr>
                      </thead>
                      <tbody>
                        {filteredTickets.length === 0 ? (
                          <tr>
                            <td colSpan={4} className="py-8 text-center text-[#5c6670] dark:text-[#9ca3af]">
                              No customer support tickets match the current filter
                            </td>
                          </tr>
                        ) : (
                          filteredTickets.map((t) => {
                            const isSelected = activeTicket?._id === t._id;
                            return (
                              <tr
                                key={t._id}
                                onClick={() => void handleSelectTicket(t)}
                                className={`cursor-pointer border-b last:border-b-0 border-black/[0.06] dark:border-white/[0.08] transition-colors ${
                                  isSelected ? 'bg-black/[0.04] dark:bg-white/[0.06]' : 'hover:bg-black/[0.02] dark:hover:bg-white/[0.03]'
                                }`}
                              >
                                <td className="py-2.5 px-3 align-middle text-left border-r border-black/[0.06] dark:border-white/[0.08]">
                                  <div className="flex items-center gap-1.5 flex-wrap">
                                    <span className="font-mono text-[10.5px] font-semibold text-[#5c6670] dark:text-[#9ca3af] tabular-nums">
                                      {t.ticketNumber}
                                    </span>
                                    {t.unreadByHq && (
                                      <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 text-[#047857] dark:text-[#34d399] text-[10px] font-semibold">
                                        Unread
                                      </span>
                                    )}
                                  </div>
                                  <div className="font-semibold text-[#111827] dark:text-white mt-0.5">
                                    {t.subject}
                                  </div>
                                  <div className="text-[11px] text-[#5c6670] dark:text-[#9ca3af]">
                                    {t.tenantName} ({t.createdByEmail})
                                    {t.affectedPageLabel ? ` · Page: ${t.affectedPageLabel}` : ''}
                                    {t.branchName ? ` · ${t.branchName}` : ''}
                                  </div>
                                </td>
                                <td className="py-2.5 px-3 align-middle text-center capitalize font-semibold border-r border-black/[0.06] dark:border-white/[0.08]">
                                  {t.priority}
                                </td>
                                <td className="py-2.5 px-3 align-middle text-center capitalize font-semibold border-r border-black/[0.06] dark:border-white/[0.08]">
                                  {t.status.replace(/_/g, ' ')}
                                </td>
                                <td className="py-2.5 px-3 align-middle text-center tabular-nums text-[11px] text-[#5c6670] dark:text-[#9ca3af]">
                                  {new Date(t.lastMessageAt || t.createdAt).toLocaleString('en-IN', {
                                    day: '2-digit',
                                    month: 'short',
                                    hour: '2-digit',
                                    minute: '2-digit',
                                  })}
                                </td>
                              </tr>
                            );
                          })
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* Right Ticket Thread & Reply Drawer */}
                <aside className="w-full lg:w-[400px] shrink-0 rounded-2xl border border-black/[0.08] dark:border-white/[0.1] bg-[#eef1f6]/95 dark:bg-[#14161c]/95 p-4 space-y-3">
                  {activeTicket ? (
                    <>
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="font-mono text-[11px] font-semibold text-[#5c6670] dark:text-[#9ca3af] tabular-nums">
                            {activeTicket.ticketNumber} · {activeTicket.tenantName}
                          </div>
                          <h2 className="text-[14px] font-semibold leading-snug mt-0.5 break-words">
                            {activeTicket.subject}
                          </h2>
                          <div className="text-[11px] text-[#5c6670] dark:text-[#9ca3af] mt-0.5">
                            From {activeTicket.createdByName} ({activeTicket.createdByEmail})
                            {activeTicket.affectedPageLabel ? ` · Tagged Page: ${activeTicket.affectedPageLabel}` : ''}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setSupportTargetTenantId(activeTicket.tenantId);
                            setSupportReason(`Support Ticket ${activeTicket.ticketNumber}: ${activeTicket.subject}`.slice(0, 120));
                            setSupportSubTab('jit');
                          }}
                          className="h-7 px-2.5 rounded-lg border border-black/[0.1] dark:border-white/[0.14] bg-white/80 dark:bg-white/[0.06] text-[11px] font-semibold shrink-0"
                        >
                          Request JIT
                        </button>
                      </div>

                      <div className="flex items-center gap-1.5 flex-wrap">
                        {(['open', 'in_progress', 'waiting_for_customer', 'resolved'] as const).map((st) => (
                          <button
                            key={st}
                            type="button"
                            onClick={() => void handleUpdateTicketStatus(activeTicket._id, st)}
                            className={`h-6 px-2 rounded-md text-[10.5px] font-semibold capitalize ${
                              activeTicket.status === st
                                ? 'bg-[#111827] dark:bg-white text-white dark:text-[#111827]'
                                : 'bg-white/75 dark:bg-white/[0.05] text-[#5c6670] dark:text-[#9ca3af]'
                            }`}
                          >
                            {st.replace(/_/g, ' ')}
                          </button>
                        ))}
                      </div>

                      <div className="max-h-72 overflow-y-auto space-y-2 pr-1">
                        {activeTicket.messages.map((m, i) => {
                          const isHq = m.senderType === 'hq_team';
                          return (
                            <div
                              key={m._id || i}
                              className={`p-2.5 rounded-xl border text-[12px] space-y-1 ${
                                isHq
                                  ? 'bg-emerald-500/10 border-emerald-500/25'
                                  : 'bg-white/90 dark:bg-white/[0.05] border-black/[0.08] dark:border-white/[0.1]'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-2 text-[10.5px]">
                                <span className="font-semibold">
                                  {isHq ? `${m.senderName} (HQ)` : m.senderName}
                                </span>
                                <span className="text-[#5c6670] dark:text-[#9ca3af] tabular-nums">
                                  {new Date(m.createdAt).toLocaleString('en-IN', {
                                    day: '2-digit',
                                    month: 'short',
                                    hour: '2-digit',
                                    minute: '2-digit',
                                  })}
                                </span>
                              </div>
                              <p className="whitespace-pre-wrap break-words leading-relaxed">{m.body}</p>
                            </div>
                          );
                        })}
                      </div>

                      <form onSubmit={handleReplyTicket} className="space-y-2 pt-1">
                        <textarea
                          rows={2}
                          value={ticketReplyText}
                          onChange={(e) => setTicketReplyText(e.target.value)}
                          placeholder="Type your reply to the workspace owner"
                          className="w-full rounded-xl border border-black/[0.1] dark:border-white/[0.12] bg-white/90 dark:bg-white/[0.05] p-2.5 text-[12px] outline-none"
                        />
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] text-[#5c6670] dark:text-[#9ca3af] flex items-center gap-1">
                            <MessageSquare className="h-3 w-3" />
                            <span>Visible in their Settings Support tab</span>
                          </span>
                          <button
                            type="submit"
                            disabled={sendingTicketReply || !ticketReplyText.trim()}
                            className="h-8 px-3.5 rounded-xl bg-[#111827] dark:bg-white text-white dark:text-[#111827] text-[12px] font-semibold inline-flex items-center gap-1.5 disabled:opacity-50"
                          >
                            <Send className="h-3.5 w-3.5" />
                            <span>{sendingTicketReply ? 'Sending' : 'Reply'}</span>
                          </button>
                        </div>
                      </form>
                    </>
                  ) : (
                    <div className="py-10 text-center text-[12px] text-[#5c6670] dark:text-[#9ca3af]">
                      Select a ticket from the inbox to view its conversation and reply.
                    </div>
                  )}
                </aside>
              </div>
            </div>
          );
        })()}

        {activeTab === 'support' && supportSubTab === 'jit' && (
          <div className="flex flex-col lg:flex-row gap-3 items-start">
            <div className="flex-1 min-w-0 w-full rounded-2xl border border-black/[0.08] dark:border-white/[0.1] bg-white/95 dark:bg-[#14161c]/95 overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-[12px]">
                  <thead>
                    <tr className="border-b border-black/[0.08] dark:border-white/[0.1] text-[#5c6670] dark:text-[#9ca3af]">
                      <th className="py-2.5 px-3 text-center font-semibold border-r border-black/[0.06] dark:border-white/[0.08]">Workspace & Reason</th>
                      <th className="py-2.5 px-3 text-center font-semibold border-r border-black/[0.06] dark:border-white/[0.08]">Mode</th>
                      <th className="py-2.5 px-3 text-center font-semibold border-r border-black/[0.06] dark:border-white/[0.08]">Status</th>
                      <th className="py-2.5 px-3 text-center font-semibold border-r border-black/[0.06] dark:border-white/[0.08]">Expires</th>
                      <th className="py-2.5 px-3 text-center font-semibold">Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {supportRequests.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="py-8 text-center text-[#5c6670] dark:text-[#9ca3af]">
                          No JIT support access requests yet
                        </td>
                      </tr>
                    ) : (
                      supportRequests.map((req) => (
                        <tr
                          key={req._id}
                          className="border-b last:border-b-0 border-black/[0.06] dark:border-white/[0.08]"
                        >
                          <td className="py-2.5 px-3 align-middle text-left border-r border-black/[0.06] dark:border-white/[0.08]">
                            <div className="font-semibold">
                              {req.targetTenantName || req.targetTenantSlug || req.targetTenantId}
                            </div>
                            <div className="text-[11px] text-[#5c6670] dark:text-[#9ca3af] break-words">
                              {req.reason}
                            </div>
                          </td>
                          <td className="py-2.5 px-3 align-middle text-center border-r border-black/[0.06] dark:border-white/[0.08]">
                            {req.mode === 'WRITE_APPROVED' ? 'Write Approved' : 'Read-Only'}
                          </td>
                          <td className="py-2.5 px-3 align-middle text-center capitalize font-semibold border-r border-black/[0.06] dark:border-white/[0.08]">
                            <span
                              className={
                                req.status === 'approved'
                                  ? 'text-[#047857] dark:text-[#34d399]'
                                  : req.status === 'pending'
                                    ? 'text-[#b45309] dark:text-[#fbbf24]'
                                    : 'text-[#5c6670] dark:text-[#9ca3af]'
                              }
                            >
                              {req.status}
                            </span>
                          </td>
                          <td className="py-2.5 px-3 align-middle text-center tabular-nums border-r border-black/[0.06] dark:border-white/[0.08]">
                            {req.expiresAt ? new Date(req.expiresAt).toLocaleString('en-IN') : `${req.durationHours}h window`}
                          </td>
                          <td className="py-2.5 px-3 align-middle text-center">
                            <div className="inline-flex items-center gap-1.5">
                              {req.status === 'approved' && (
                                <button
                                  type="button"
                                  disabled={startingSessionId === req._id}
                                  onClick={() => handleStartMaskedSession(req._id)}
                                  className="h-7 px-2.5 rounded-lg bg-[#111827] dark:bg-white text-white dark:text-[#111827] text-[11px] font-semibold disabled:opacity-50"
                                >
                                  {startingSessionId === req._id ? 'Starting' : 'Start Masked Session'}
                                </button>
                              )}
                              {(req.status === 'pending' || req.status === 'approved') && (
                                <button
                                  type="button"
                                  onClick={() => handleRevokeSupportRequest(req._id)}
                                  className="h-7 px-2 rounded-lg border border-black/[0.1] dark:border-white/[0.14] text-[11px] font-semibold"
                                >
                                  Revoke
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            <aside className="w-full lg:w-[360px] shrink-0 rounded-2xl border border-black/[0.08] dark:border-white/[0.1] bg-[#eef1f6]/95 dark:bg-[#14161c]/95 p-4 space-y-3">
              <div>
                <h2 className="text-[14px] font-semibold">Request JIT Support Access</h2>
                <p className="text-[11px] text-[#5c6670] dark:text-[#9ca3af] mt-0.5">
                  Requires explicit Client Admin approval. PII stays masked by default and all secrets remain stripped.
                </p>
              </div>

              <form onSubmit={handleRequestSupportAccess} className="space-y-3">
                <div className="space-y-1">
                  <label className="block text-[12px] font-medium">Target Workspace</label>
                  <div className="max-h-28 overflow-y-auto space-y-1 rounded-xl border border-black/[0.08] dark:border-white/[0.1] bg-white/85 dark:bg-white/[0.04] p-1.5">
                    {(healthReport?.tenants || []).map((t) => (
                      <button
                        key={t.tenantId}
                        type="button"
                        onClick={() => setSupportTargetTenantId(t.tenantId)}
                        className={`w-full text-left px-2.5 py-1.5 rounded-lg text-[12px] transition-colors ${
                          supportTargetTenantId === t.tenantId
                            ? 'bg-[#111827] dark:bg-white text-white dark:text-[#111827] font-semibold'
                            : 'hover:bg-black/[0.04] dark:hover:bg-white/[0.06]'
                        }`}
                      >
                        {t.name} ({t.slug})
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div className="space-y-1">
                    <label className="block text-[12px] font-medium">Access Mode</label>
                    <div className="inline-flex w-full h-9 p-[3px] rounded-xl bg-black/[0.05] dark:bg-white/[0.06]">
                      {(['READ_ONLY', 'WRITE_APPROVED'] as const).map((m) => (
                        <button
                          key={m}
                          type="button"
                          onClick={() => setSupportMode(m)}
                          className={`flex-1 rounded-[9px] text-[11px] font-semibold ${
                            supportMode === m
                              ? 'bg-white dark:bg-[#23262f] text-[#111827] dark:text-white'
                              : 'text-[#5c6670] dark:text-[#9ca3af]'
                          }`}
                        >
                          {m === 'READ_ONLY' ? 'Read' : 'Write'}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-1">
                    <label className="block text-[12px] font-medium">Approval Window</label>
                    <div className="inline-flex w-full h-9 p-[3px] rounded-xl bg-black/[0.05] dark:bg-white/[0.06]">
                      {([1, 2, 4] as const).map((h) => (
                        <button
                          key={h}
                          type="button"
                          onClick={() => setSupportDurationHours(h)}
                          className={`flex-1 rounded-[9px] text-[11px] font-semibold tabular-nums ${
                            supportDurationHours === h
                              ? 'bg-white dark:bg-[#23262f] text-[#111827] dark:text-white'
                              : 'text-[#5c6670] dark:text-[#9ca3af]'
                          }`}
                        >
                          {h}h
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="block text-[12px] font-medium">Diagnostic Justification</label>
                  <input
                    type="text"
                    required
                    minLength={8}
                    value={supportReason}
                    onChange={(e) => setSupportReason(e.target.value)}
                    placeholder="Investigate webhook retry failure on ticket #104"
                    className="w-full h-9 rounded-xl border border-black/[0.1] dark:border-white/[0.12] bg-white/85 dark:bg-white/[0.04] px-3 text-[12px] outline-none"
                  />
                </div>

                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={submittingSupport || !supportTargetTenantId || supportReason.trim().length < 8}
                    className="h-8 px-3.5 rounded-xl bg-[#111827] dark:bg-white text-white dark:text-[#111827] text-[12px] font-semibold disabled:opacity-50"
                  >
                    {submittingSupport ? 'Submitting' : 'Send Approval Request'}
                  </button>
                </div>
              </form>
            </aside>
          </div>
        )}
      </div>

      <HqPasskeysModal
        open={showPasskeysModal}
        onClose={() => setShowPasskeysModal(false)}
        onNotice={setNotice}
      />
    </main>
  );
}
