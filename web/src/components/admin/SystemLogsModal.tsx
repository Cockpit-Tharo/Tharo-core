'use client';

import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  X,
  ShieldAlert,
  AlertTriangle,
  Info,
  CheckCircle2,
  RefreshCw,
  Search,
  Filter,
  Eye,
  EyeOff,
  Code2,
  HelpCircle,
  ExternalLink,
  Layers,
  Terminal,
  Copy,
  Check,
  Lock,
  Save
} from 'lucide-react';
import { apiClient } from '@/lib/api';
import { sanitizeHref } from '@/lib/sanitizeUrl';
import SupportAccessAuditPanel from '../profile/SupportAccessAuditPanel';

type CanonicalAuditVertical = 'dental' | 'salon' | 'developer_os' | 'broker_os';
type ResolutionStatus = 'open' | 'investigating' | 'resolved' | 'archived';

const OS_AUDIT_META: Record<
  CanonicalAuditVertical,
  { label: string; subtitle: string; categories: string[] }
> = {
  dental: {
    label: 'Clinic OS (Dental)',
    subtitle: 'Isolated Clinical & Clinic Audit Trail',
    categories: ['ALL', 'CLINICAL', 'AUTH', 'TENANT', 'BILLING', 'CHANNELS', 'WEBHOOK', 'BROADCAST', 'RESILIENCE', 'SYSTEM']
  },
  salon: {
    label: 'Salon & Spa OS',
    subtitle: 'Isolated Salon Floor, POS & CRM Audit Trail',
    categories: ['ALL', 'SALON', 'AUTH', 'TENANT', 'BILLING', 'CHANNELS', 'WEBHOOK', 'BROADCAST', 'RESILIENCE', 'SYSTEM']
  },
  developer_os: {
    label: 'Developer OS',
    subtitle: 'Isolated RERA Inventory, Milestones & Partner Audit Trail',
    categories: ['ALL', 'REAL_ESTATE', 'AUTH', 'TENANT', 'BILLING', 'CHANNELS', 'WEBHOOK', 'BROADCAST', 'RESILIENCE', 'SYSTEM']
  },
  broker_os: {
    label: 'Channel Partner OS',
    subtitle: 'Isolated Client Pipeline, Developer Registrations & Commission Audit Trail',
    categories: ['ALL', 'REAL_ESTATE', 'AUTH', 'TENANT', 'BILLING', 'CHANNELS', 'WEBHOOK', 'BROADCAST', 'RESILIENCE', 'SYSTEM']
  }
};

interface ClientResolution {
  friendlyTitle: string;
  plainExplanation: string;
  operationalImpact: string;
  incidentReferenceCode: string;
  actionSteps: string[];
  actionCta?: {
    label: string;
    url?: string;
    actionType?: string;
    route?: string;
  };
}

interface TechnicalDiagnostics {
  message: string;
  code?: string | number;
  stack?: string;
  upstreamProvider?: string;
  rawResponse?: unknown;
  httpStatus?: number;
}

export interface SystemEventLogItem {
  _id: string;
  timestamp: string;
  level: 'INFO' | 'WARN' | 'ERROR' | 'SECURITY';
  category: string;
  vertical?: 'dental' | 'salon' | 'developer_os' | 'broker_os' | 'real_estate' | 'core';
  action: string;
  summary: string;
  tenantSlug?: string;
  actor?: {
    name?: string;
    email?: string;
    role?: string;
    ipAddress?: string;
  };
  target?: {
    type?: string;
    id?: string;
    name?: string;
  };
  details?: Record<string, unknown>;
  errorDetails?: TechnicalDiagnostics;
  clientResolution?: ClientResolution;
  resolutionStatus?: ResolutionStatus;
  resolutionNote?: string;
  resolvedBy?: {
    userId?: string;
    name?: string;
    email?: string;
    role?: string;
  };
  resolvedAt?: string;
  editHistory?: Array<{
    editedAt: string;
    editedBy: string;
    action: string;
    note?: string;
  }>;
  source?: string;
  durationMs?: number;
}

interface LogStats {
  totalEvents: number;
  errorCount: number;
  securityAlerts: number;
  clinicalAuditCount?: number;
  scope?: string;
  capabilities?: {
    canView: boolean;
    canEdit: boolean;
    canViewTechnicalStack: boolean;
  };
  categoryBreakdown: Record<string, number>;
  topTenants: Array<{ tenantSlug: string; eventCount: number }>;
}

export type SystemLogActionCta = NonNullable<ClientResolution['actionCta']>;

interface SystemLogsModalProps {
  isOpen: boolean;
  onClose: () => void;
  isDarkMode?: boolean;
  activeVertical?: string;
  initialVertical?: string;
  isSuperAdmin?: boolean;
  isPlatformDeveloper?: boolean;
  canEditLogs?: boolean;
  onResolveAction?: (cta: SystemLogActionCta) => void;
}

function normalizeSystemLogVertical(raw?: string): CanonicalAuditVertical {
  const val = (raw || '').trim().toLowerCase();
  if (val === 'salon_os' || val === 'salon') return 'salon';
  if (val === 'developer_os' || val === 'developer') return 'developer_os';
  if (val === 'broker_os' || val === 'broker' || val === 'real_estate') return 'broker_os';
  return 'dental';
}

export const SystemLogsModal: React.FC<SystemLogsModalProps> = ({
  isOpen,
  onClose,
  activeVertical,
  initialVertical,
  isSuperAdmin = true,
  isPlatformDeveloper = false,
  canEditLogs = true,
  onResolveAction
}) => {
  const lockedVertical = normalizeSystemLogVertical(activeVertical || initialVertical);
  const osMeta = OS_AUDIT_META[lockedVertical];

  const [logs, setLogs] = useState<SystemEventLogItem[]>([]);
  const [stats, setStats] = useState<LogStats | null>(null);
  const [logScope, setLogScope] = useState<string>(
    isPlatformDeveloper ? 'developer' : isSuperAdmin ? 'os_super_admin' : 'delegated_staff'
  );
  const [serverCapabilities, setServerCapabilities] = useState<{
    canView: boolean;
    canEdit: boolean;
    canViewTechnicalStack: boolean;
  } | null>(null);
  const [loading, setLoading] = useState(false);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [selectedLog, setSelectedLog] = useState<SystemEventLogItem | null>(null);
  const [inspectorView, setInspectorView] = useState<'client' | 'technical'>('client');
  const [unmaskPii, setUnmaskPii] = useState(false);
  const [copiedText, setCopiedText] = useState(false);
  const [editStatus, setEditStatus] = useState<ResolutionStatus>('open');
  const [editNote, setEditNote] = useState<string>('');
  const [isSavingResolution, setIsSavingResolution] = useState(false);
  const [saveFeedback, setSaveFeedback] = useState<string | null>(null);
  const [modalTab, setModalTab] = useState<'events' | 'support_access'>('events');
  const backdropMouseDownRef = useRef(false);

  // Filters
  const [selectedLevel, setSelectedLevel] = useState<string>('ALL');
  const [selectedCategory, setSelectedCategory] = useState<string>('ALL');
  const [selectedResolution, setSelectedResolution] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [debouncedSearchQuery, setDebouncedSearchQuery] = useState<string>('');

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearchQuery(searchQuery);
    }, 300);
    return () => window.clearTimeout(timer);
  }, [searchQuery]);

  const canShowTechnicalStack = Boolean(
    isPlatformDeveloper && serverCapabilities?.canViewTechnicalStack === true
  );
  const canEditEffective = Boolean(
    canEditLogs && serverCapabilities?.canEdit === true
  );

  useEffect(() => {
    if (!isOpen) return;
    queueMicrotask(() => {
      setSelectedCategory('ALL');
      setSelectedLog(null);
      setInspectorView('client');
      setErrorBanner(null);
      setSaveFeedback(null);
    });
  }, [isOpen, lockedVertical]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  const fetchLogs = useCallback(async () => {
    setLoading(true);
    setErrorBanner(null);
    try {
      const params = new URLSearchParams();
      params.set('vertical', lockedVertical);
      if (selectedLevel !== 'ALL') params.set('level', selectedLevel);
      if (selectedCategory !== 'ALL') params.set('category', selectedCategory);
      if (selectedResolution !== 'ALL') params.set('resolutionStatus', selectedResolution);
      if (debouncedSearchQuery.trim()) params.set('search', debouncedSearchQuery.trim());
      params.set('limit', '40');

      const statsParam = `?vertical=${encodeURIComponent(lockedVertical)}`;
      const [logsRes, statsRes] = await Promise.all([
        apiClient<{
          logs?: SystemEventLogItem[];
          scope?: string;
          capabilities?: { canView: boolean; canEdit: boolean; canViewTechnicalStack: boolean };
        }>(`/api/admin/logs?${params.toString()}`),
        apiClient<LogStats>(`/api/admin/logs/stats${statsParam}`).catch(() => null)
      ]);

      setLogs(logsRes?.logs || []);
      if (logsRes?.scope) setLogScope(logsRes.scope);
      if (logsRes?.capabilities) setServerCapabilities(logsRes.capabilities);
      if (statsRes) setStats(statsRes);
    } catch (err) {
      const typedErr = err as Error & { status?: number };
      const msg =
        typedErr?.status === 403
          ? 'Access restricted: Super Admin approval (View Audit & Logs permission) is required to inspect this OS audit trail.'
          : typedErr?.status === 401
          ? 'Session expired or unauthorized. Please re-authenticate and click Sync.'
          : typedErr?.message || 'Unable to connect to the audit logs backend.';
      setLogs([]);
      setErrorBanner(msg);
    } finally {
      setLoading(false);
    }
  }, [lockedVertical, selectedLevel, selectedCategory, selectedResolution, debouncedSearchQuery]);

  const handleSelectLog = (item: SystemEventLogItem) => {
    setSelectedLog(item);
    setEditStatus(item.resolutionStatus || 'open');
    setEditNote(item.resolutionNote || '');
    setSaveFeedback(null);
    if (!canShowTechnicalStack) {
      setInspectorView('client');
    }
  };

  const handleSaveResolution = async () => {
    if (!selectedLog || !canEditEffective) return;
    setIsSavingResolution(true);
    setSaveFeedback(null);
    try {
      const res = await apiClient<{ log?: SystemEventLogItem }>(`/api/admin/logs/${encodeURIComponent(selectedLog._id)}`, {
        method: 'PATCH',
        body: JSON.stringify({
          resolutionStatus: editStatus,
          resolutionNote: editNote,
          vertical: lockedVertical
        })
      });
      if (res?.log) {
        setSelectedLog(res.log);
        setLogs((prev) => prev.map((entry) => (entry._id === res.log!._id ? res.log! : entry)));
        setSaveFeedback('Resolution saved to audit trail.');
      }
    } catch (err) {
      const typedErr = err as Error;
      setSaveFeedback(typedErr?.message || 'Could not update audit entry.');
    } finally {
      setIsSavingResolution(false);
    }
  };

  useEffect(() => {
    if (isOpen) {
      queueMicrotask(() => {
        void fetchLogs();
      });
    }
  }, [isOpen, fetchLogs]);

  if (!isOpen) return null;

  const handleCopy = (text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedText(true);
    setTimeout(() => setCopiedText(false), 2000);
  };

  const categories = osMeta.categories;

  const roleBadgeLabel =
    isPlatformDeveloper || logScope === 'developer'
      ? 'Platform Developer · Root'
      : isSuperAdmin || logScope === 'os_super_admin'
      ? 'OS Super Admin'
      : canEditEffective
      ? 'Delegated Staff · Edit'
      : 'Delegated Staff · View';

  return (
    <div
      data-testid="system-logs-backdrop"
      onMouseDown={(e) => {
        backdropMouseDownRef.current = e.target === e.currentTarget;
      }}
      onClick={(e) => {
        if (backdropMouseDownRef.current && e.target === e.currentTarget) {
          onClose();
        }
        backdropMouseDownRef.current = false;
      }}
        className={`fixed inset-0 z-50 flex items-center justify-center ${
          lockedVertical === 'salon' ? 'p-2.5 sm:p-4 md:p-6' : 'p-3 sm:p-4 md:p-6'
        } bg-black/[0.16] dark:bg-black/[0.32] animate-in fade-in duration-200`}
      >
        <div
          role="dialog"
          aria-modal="true"
          aria-label="System Audit & Resolution Logs"
          className={`bg-white dark:bg-[#0f172a] border border-slate-200 dark:border-slate-800 ${
            lockedVertical === 'salon' ? 'rounded-2xl md:rounded-3xl h-[92dvh]' : 'rounded-3xl h-[92vh]'
          } w-full max-w-5xl max-h-[850px] shadow-2xl flex flex-col overflow-hidden font-sans`}
        >
        {/* ── HEADER ── */}
        <div
          className={`${
            lockedVertical === 'salon'
              ? 'px-3.5 py-3 md:px-7 md:py-4 flex-col md:flex-row md:items-center gap-2.5 md:gap-4'
              : 'px-5 sm:px-7 py-4 flex-row items-center'
          } border-b border-slate-200/80 dark:border-slate-800 flex justify-between shrink-0 bg-slate-50/70 dark:bg-slate-900/70 backdrop-blur-md`}
        >
          <div className="flex items-start md:items-center justify-between gap-2.5 w-full md:w-auto min-w-0">
            <div className="flex items-start md:items-center gap-2.5 min-w-0 flex-1">
              <div className="w-8 h-8 md:w-9 md:h-9 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-200/80 dark:border-indigo-800/80 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0 shadow-2xs mt-0.5 md:mt-0">
                <Terminal className="w-4 h-4 md:w-5 md:h-5" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap">
                  <h2 className="text-[15px] sm:text-lg font-bold text-slate-900 dark:text-white tracking-tight leading-tight">
                    {osMeta.label} · Audit &amp; System Logs
                  </h2>
                  <span className="px-2 py-0.5 text-[9.5px] sm:text-[10px] font-bold uppercase rounded-full bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200/80 dark:border-emerald-800/80 whitespace-nowrap">
                    {roleBadgeLabel}
                  </span>
                </div>
                <p className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 mt-0.5 leading-snug">
                  {osMeta.subtitle} — scoped strictly to this operating system.
                </p>
              </div>
            </div>

            {lockedVertical === 'salon' && (
              <div className="flex items-center gap-1.5 shrink-0 md:hidden">
                <button
                  onClick={fetchLogs}
                  disabled={loading}
                  className="p-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 transition shadow-2xs cursor-pointer flex items-center justify-center"
                  title="Refresh Logs"
                  aria-label="Refresh Logs"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
                </button>
                <button
                  onClick={onClose}
                  className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white transition cursor-pointer flex items-center justify-center"
                  title="Close"
                  aria-label="Close"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            )}
          </div>

          <div className={`flex items-center gap-2 ${lockedVertical === 'salon' ? 'w-full md:w-auto justify-between md:justify-end' : ''}`}>
            <div
              className={`${
                lockedVertical === 'salon' ? 'grid grid-cols-2 w-full md:w-auto md:inline-flex' : 'inline-flex'
              } items-center p-0.5 rounded-xl bg-slate-200/70 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs`}
            >
              <button
                type="button"
                onClick={() => setModalTab('events')}
                className={`px-2.5 py-1.5 md:py-1 rounded-[9px] font-semibold transition cursor-pointer whitespace-nowrap text-center ${
                  modalTab === 'events'
                    ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-2xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                System Events
              </button>
              <button
                type="button"
                onClick={() => setModalTab('support_access')}
                className={`px-2.5 py-1.5 md:py-1 rounded-[9px] font-semibold transition cursor-pointer whitespace-nowrap text-center ${
                  modalTab === 'support_access'
                    ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-2xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                Support &amp; Audit Access
              </button>
            </div>

            <button
              onClick={fetchLogs}
              disabled={loading}
              className={`${lockedVertical === 'salon' ? 'hidden md:flex' : 'flex'} p-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 transition shadow-2xs cursor-pointer items-center gap-1.5 text-xs font-semibold shrink-0`}
              title="Refresh Logs"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">Sync</span>
            </button>

            <button
              onClick={onClose}
              className={`${lockedVertical === 'salon' ? 'hidden md:flex' : 'flex'} p-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white transition cursor-pointer shrink-0`}
              title="Close"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {modalTab === 'support_access' ? (
          <div className="flex-1 overflow-y-auto p-5 sm:p-7 space-y-4">
            <div className="p-4 sm:p-5 rounded-2xl bg-slate-50/70 dark:bg-slate-900/50 border border-slate-200/80 dark:border-slate-800 space-y-2">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Tharo Support Diagnostic &amp; Audit Log Access (JIT)
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                When our team requests temporary inspection access to help troubleshoot an issue, you can approve, deny, or immediately revoke access below and review every PII field reveal. You can also manage this anytime from Settings &rarr; Help &amp; Contact Support.
              </p>
              <SupportAccessAuditPanel />
            </div>
          </div>
        ) : (
          <>
        {/* ── 24H KPI SUMMARY RIBBON ── */}
        {stats && (
          <div className="px-5 sm:px-7 py-2.5 bg-white dark:bg-[#0b141a] border-b border-slate-200/60 dark:border-slate-800/80 grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs shrink-0">
            <div className="p-2 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/60 dark:border-slate-800 flex items-center justify-between">
              <span className="text-slate-500 dark:text-slate-400 font-medium">Total Events (24h)</span>
              <span className="text-sm font-bold text-slate-900 dark:text-white">{stats.totalEvents}</span>
            </div>
            <div className="p-2 rounded-xl bg-rose-50/60 dark:bg-rose-950/30 border border-rose-200/60 dark:border-rose-900/40 flex items-center justify-between">
              <span className="text-rose-600 dark:text-rose-400 font-medium">Critical Errors</span>
              <span className="text-sm font-bold text-rose-700 dark:text-rose-300">{stats.errorCount}</span>
            </div>
            <div className="p-2 rounded-xl bg-purple-50/60 dark:bg-purple-950/30 border border-purple-200/60 dark:border-purple-900/40 flex items-center justify-between">
              <span className="text-purple-600 dark:text-purple-400 font-medium">Security Incidents</span>
              <span className="text-sm font-bold text-purple-700 dark:text-purple-300">{stats.securityAlerts}</span>
            </div>
            <div className="p-2 rounded-xl bg-emerald-50/60 dark:bg-emerald-950/30 border border-emerald-200/60 dark:border-emerald-900/40 flex items-center justify-between">
              <span className="text-emerald-600 dark:text-emerald-400 font-medium">Storage Safety</span>
              <span className="text-xs font-bold text-emerald-700 dark:text-emerald-300">90-Day Auto TTL</span>
            </div>
          </div>
        )}

        {/* ── FILTER TOOLBAR ── */}
        <div className="px-5 sm:px-7 py-3 border-b border-slate-200/70 dark:border-slate-800 flex flex-col md:flex-row items-stretch md:items-center justify-between gap-2.5 shrink-0 bg-slate-50/40 dark:bg-slate-900/40">
          {/* Level Filter Pills */}
          <div className="flex items-center gap-1 overflow-x-auto scrollbar-none">
            {['ALL', 'ERROR', 'SECURITY', 'WARN', 'INFO'].map((lvl) => {
              const isActive = selectedLevel === lvl;
              return (
                <button
                  key={lvl}
                  onClick={() => setSelectedLevel(lvl)}
                  className={`px-3 py-1 rounded-xl text-xs font-semibold transition cursor-pointer shrink-0 ${
                    isActive
                      ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 shadow-2xs'
                      : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-400 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700'
                  }`}
                >
                  {lvl}
                </button>
              );
            })}
          </div>

          {/* Search Box */}
          <div className="relative flex-1 max-w-sm">
            <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search action, tenant, email, reference code..."
              className="w-full pl-8 pr-3 py-1.5 text-base sm:text-sm rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white placeholder:text-slate-400 outline-none focus:border-indigo-500 transition shadow-2xs"
            />
          </div>
        </div>

        {/* Strict Active OS Isolation Bar + Resolution Status Filter */}
        <div
          className={`${
            lockedVertical === 'salon'
              ? 'px-3.5 py-2 md:px-7 flex-col items-stretch md:flex-row md:items-center md:justify-between gap-1.5 md:gap-2'
              : 'px-5 sm:px-7 py-2 flex-row items-center justify-between gap-2 overflow-x-auto scrollbar-none'
          } border-b border-slate-200/50 dark:border-slate-800/50 flex shrink-0 bg-slate-50/80 dark:bg-slate-900/60`}
        >
          <div className="flex items-center gap-2 shrink-0">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl text-[11px] font-bold bg-indigo-600 text-white shadow-2xs">
              <Lock className="w-3 h-3" />
              <span>{osMeta.label} Only</span>
            </span>
            <span className="text-[11px] text-slate-500 dark:text-slate-400 hidden sm:inline">
              Strict per-OS log isolation active
            </span>
          </div>
          <div
            className={`flex items-center gap-1 ${
              lockedVertical === 'salon' ? 'overflow-x-auto scrollbar-none pb-0.5 md:pb-0 md:shrink-0' : 'shrink-0'
            }`}
          >
            <span className="text-[10.5px] font-semibold text-slate-400 mr-1 shrink-0">Status:</span>
            {(['ALL', 'open', 'investigating', 'resolved', 'archived'] as const).map((statusKey) => {
              const active = selectedResolution === statusKey;
              return (
                <button
                  key={statusKey}
                  type="button"
                  onClick={() => setSelectedResolution(statusKey)}
                  className={`px-2 py-0.5 rounded-lg text-[10.5px] font-semibold capitalize transition cursor-pointer shrink-0 whitespace-nowrap ${
                    active
                      ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900'
                      : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                  }`}
                >
                  {statusKey === 'ALL' ? 'All' : statusKey}
                </button>
              );
            })}
          </div>
        </div>

        {/* Category Pills Strip */}
        <div className="px-5 sm:px-7 py-2 border-b border-slate-200/50 dark:border-slate-800/50 flex items-center gap-1.5 overflow-x-auto scrollbar-none shrink-0 bg-white dark:bg-[#0b141a]">
          <span className="text-[11px] font-semibold text-slate-400 shrink-0 mr-1 flex items-center gap-1">
            <Filter className="w-3 h-3" />
            <span>Category:</span>
          </span>
          {categories.map((cat) => {
            const isActive = selectedCategory === cat;
            return (
              <button
                key={cat}
                onClick={() => setSelectedCategory(cat)}
                className={`px-2.5 py-0.5 rounded-lg text-[11px] font-medium transition cursor-pointer shrink-0 ${
                  isActive
                    ? 'bg-indigo-100 dark:bg-indigo-950/70 text-indigo-700 dark:text-indigo-300 border border-indigo-300 dark:border-indigo-800 font-bold'
                    : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                }`}
              >
                {cat}
              </button>
            );
          })}
        </div>

        {/* ── LOGS LISTING & DUAL-PERSPECTIVE INSPECTOR ── */}
        <div className="flex-1 flex flex-col md:flex-row overflow-hidden min-h-0">
          {/* Left Column: Event List */}
          <div
            className={`${
              lockedVertical === 'salon' && selectedLog ? 'hidden md:block' : 'block'
            } flex-1 min-h-0 overflow-y-auto p-3 sm:p-5 space-y-2 border-b md:border-b-0 md:border-r border-slate-200/60 dark:border-slate-800/80`}
          >
            {errorBanner ? (
              <div className="p-4 rounded-2xl bg-rose-50/90 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900/50 text-rose-800 dark:text-rose-200 text-xs flex items-start justify-between gap-3">
                <div className="flex items-start gap-2.5">
                  <ShieldAlert className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
                  <div>
                    <div className="font-bold">Audit Logs Connection Issue</div>
                    <p className="mt-0.5 text-rose-700/90 dark:text-rose-300/90">{errorBanner}</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => void fetchLogs()}
                  className="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-800 border border-rose-200 dark:border-rose-800 font-semibold hover:bg-rose-50 transition cursor-pointer shrink-0"
                >
                  Retry
                </button>
              </div>
            ) : logs.length === 0 ? (
              <div className="h-48 flex flex-col items-center justify-center text-center p-6 text-slate-400">
                <Info className="w-8 h-8 text-slate-300 dark:text-slate-600 mb-2" />
                <p className="text-sm font-semibold text-slate-600 dark:text-slate-300">No events matched your filters</p>
                <p className="text-xs text-slate-400 mt-1">Try resetting the level or search query.</p>
              </div>
            ) : (
              logs.map((item) => {
                const isSelected = selectedLog?._id === item._id;
                const isError = item.level === 'ERROR';
                const isSecurity = item.level === 'SECURITY';
                const isWarn = item.level === 'WARN';

                return (
                  <div
                    key={item._id}
                    onClick={() => handleSelectLog(item)}
                    className={`p-3 rounded-2xl border transition cursor-pointer select-none ${
                      isSelected
                        ? 'bg-indigo-50/60 dark:bg-indigo-950/30 border-indigo-300 dark:border-indigo-700 shadow-xs'
                        : 'bg-white dark:bg-slate-800/60 border-slate-200/80 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 shadow-2xs'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2 mb-1.5">
                      <div className="flex items-center gap-2 flex-wrap">
                        {/* Severity Badge */}
                        <span
                          className={`px-2 py-0.5 text-[10px] font-bold uppercase rounded-md tracking-wider ${
                            isError
                              ? 'bg-rose-100 dark:bg-rose-950/70 text-rose-700 dark:text-rose-300 border border-rose-300 dark:border-rose-800'
                              : isSecurity
                              ? 'bg-purple-100 dark:bg-purple-950/70 text-purple-700 dark:text-purple-300 border border-purple-300 dark:border-purple-800'
                              : isWarn
                              ? 'bg-amber-100 dark:bg-amber-950/70 text-amber-700 dark:text-amber-300 border border-amber-300 dark:border-amber-800'
                              : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700'
                          }`}
                        >
                          {item.level}
                        </span>

                        {/* Category Badge */}
                        <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                          {item.category}
                        </span>

                        {/* Vertical Domain Tag */}
                        {item.vertical && item.vertical !== 'core' && (
                          <span className="text-[9.5px] font-bold px-1.5 py-0.2 rounded bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200/60 dark:border-indigo-800/60 uppercase">
                            {item.vertical}
                          </span>
                        )}

                        {/* Resolution Badge */}
                        {item.resolutionStatus && item.resolutionStatus !== 'open' && (
                          <span
                            className={`text-[9.5px] font-bold px-1.5 py-0.2 rounded uppercase ${
                              item.resolutionStatus === 'resolved'
                                ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200/70'
                                : item.resolutionStatus === 'investigating'
                                ? 'bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border border-amber-200/70'
                                : 'bg-slate-100 dark:bg-slate-700 text-slate-500 dark:text-slate-300'
                            }`}
                          >
                            {item.resolutionStatus}
                          </span>
                        )}

                        {/* Tenant Slug */}
                        {item.tenantSlug && (
                          <span className="px-1.5 py-0.2 rounded bg-slate-100 dark:bg-slate-700/60 text-[10.5px] font-mono text-slate-600 dark:text-slate-300">
                            @{item.tenantSlug}
                          </span>
                        )}
                      </div>

                      {/* Timestamp */}
                      <span className="text-[10.5px] text-slate-400 dark:text-slate-500 shrink-0 font-medium">
                        {new Date(item.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
                      </span>
                    </div>

                    {/* Summary / Friendly Title */}
                    <div className="font-semibold text-xs text-slate-900 dark:text-slate-100 line-clamp-2">
                      {item.clientResolution?.friendlyTitle || item.summary || item.action}
                    </div>

                    {/* Secondary Detail Line */}
                    <div className="mt-1 flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                      <span className="truncate max-w-[260px]">
                        {item.clientResolution?.plainExplanation || (item.target?.name ? `${item.action} • ${item.target.name}` : item.action)}
                      </span>
                      {item.clientResolution?.incidentReferenceCode && (
                        <span className="font-mono text-[10px] font-bold text-indigo-600 dark:text-indigo-400 shrink-0">
                          {item.clientResolution.incidentReferenceCode}
                        </span>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Right Column: Detailed Dual-Perspective Inspection Drawer */}
          <div
            className={`${
              lockedVertical === 'salon' && !selectedLog ? 'hidden md:flex' : 'flex'
            } w-full md:w-[480px] lg:w-[520px] ${
              lockedVertical === 'salon' ? 'flex-1 md:flex-none max-h-full' : 'max-h-[55%] md:max-h-full'
            } min-h-0 bg-slate-50/50 dark:bg-[#0c1322] flex-col overflow-hidden shrink-0`}
          >
            {selectedLog ? (
              <div className="flex-1 flex flex-col h-full overflow-hidden">
                {/* Drawer Header & Mode Tabs */}
                <div className="p-3 sm:p-4 border-b border-slate-200/80 dark:border-slate-800 bg-white/70 dark:bg-slate-900/70 backdrop-blur-md flex items-center justify-between gap-2 sm:gap-3 shrink-0">
                  {lockedVertical === 'salon' && (
                    <button
                      type="button"
                      onClick={() => setSelectedLog(null)}
                      className="md:hidden inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 shrink-0 cursor-pointer"
                    >
                      <span>Back</span>
                    </button>
                  )}
                  <div className="flex items-center gap-1.5 p-1 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200/70 dark:border-slate-700">
                    <button
                      onClick={() => setInspectorView('client')}
                      className={`px-3 py-1 text-xs font-semibold rounded-lg transition cursor-pointer flex items-center gap-1.5 ${
                        inspectorView === 'client'
                          ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-2xs font-bold'
                          : 'text-slate-500 hover:text-slate-900 dark:text-slate-400'
                      }`}
                    >
                      <HelpCircle className="w-3.5 h-3.5" />
                      <span>Resolution & Trail</span>
                    </button>
                    {canShowTechnicalStack && (
                      <button
                        onClick={() => setInspectorView('technical')}
                        className={`px-3 py-1 text-xs font-semibold rounded-lg transition cursor-pointer flex items-center gap-1.5 ${
                          inspectorView === 'technical'
                            ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-2xs font-bold'
                            : 'text-slate-500 hover:text-slate-900 dark:text-slate-400'
                        }`}
                      >
                        <Code2 className="w-3.5 h-3.5" />
                        <span>Technical Stack</span>
                      </button>
                    )}
                  </div>

                  <div className="flex items-center gap-2">
                    {inspectorView === 'technical' && (
                      <button
                        onClick={() => setUnmaskPii(!unmaskPii)}
                        className="px-2 py-1 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[11px] font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 transition cursor-pointer flex items-center gap-1"
                        title={unmaskPii ? "Mask PII" : "Unmask Super Admin View"}
                      >
                        {unmaskPii ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                        <span>{unmaskPii ? 'Unmasked' : 'Masked'}</span>
                      </button>
                    )}
                    <button
                      onClick={() => setSelectedLog(null)}
                      className="p-1 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-400 transition cursor-pointer md:hidden"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Drawer Body */}
                <div className="flex-1 overflow-y-auto p-5 space-y-4 font-sans text-xs">
                  {inspectorView === 'client' || !canShowTechnicalStack ? (
                    // ── CLIENT RESOLUTION VIEW ──
                    <div className="space-y-4">
                      {selectedLog.clientResolution?.friendlyTitle ? (
                        <>
                          {/* Incident Reference Card */}
                          <div className="p-4 rounded-2xl bg-white dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700 shadow-2xs space-y-2">
                            <div className="flex items-center justify-between">
                              <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                                Client Incident Reference
                              </span>
                              <span className="px-2 py-0.5 rounded-full font-mono text-xs font-bold bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200/70 dark:border-indigo-800/70">
                                {selectedLog.clientResolution.incidentReferenceCode}
                              </span>
                            </div>
                            <h3 className="text-base font-bold text-slate-900 dark:text-white leading-tight">
                              {selectedLog.clientResolution.friendlyTitle}
                            </h3>
                            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                              {selectedLog.clientResolution.plainExplanation}
                            </p>
                          </div>

                          {/* Operational Impact Banner */}
                          <div className="p-3.5 rounded-2xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200/80 dark:border-amber-800/60 flex items-start gap-2.5">
                            <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                            <div>
                              <div className="font-bold text-[11px] text-amber-900 dark:text-amber-200">
                                Operational Impact
                              </div>
                              <p className="text-xs text-amber-800 dark:text-amber-300/90 mt-0.5 leading-relaxed">
                                {selectedLog.clientResolution.operationalImpact}
                              </p>
                            </div>
                          </div>

                          {/* Ordered Action Steps */}
                          <div className="p-4 rounded-2xl bg-white dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700 shadow-2xs space-y-2.5">
                            <h4 className="font-bold text-xs text-slate-900 dark:text-white">
                              {lockedVertical === 'salon'
                                ? 'Resolution Checklist for Salon Team'
                                : lockedVertical === 'dental'
                                ? 'Resolution Checklist for Practice Staff'
                                : 'Resolution Checklist for Operations Team'}
                            </h4>
                            <div className="space-y-2">
                              {selectedLog.clientResolution.actionSteps.map((step, idx) => (
                                <div key={idx} className="flex items-start gap-2 text-slate-700 dark:text-slate-300">
                                  <span className="w-5 h-5 rounded-full bg-slate-100 dark:bg-slate-700 flex items-center justify-center font-bold text-[10px] shrink-0 text-slate-600 dark:text-slate-300">
                                    {idx + 1}
                                  </span>
                                  <span className="text-xs leading-tight pt-0.5">{step}</span>
                                </div>
                              ))}
                            </div>
                          </div>

                          {/* Action CTA Button */}
                          {selectedLog.clientResolution.actionCta && (() => {
                            const cta = selectedLog.clientResolution.actionCta;
                            const safeCtaUrl = cta.url ? sanitizeHref(cta.url) : undefined;
                            if (!cta.url || safeCtaUrl) {
                              return (
                                <div className="pt-1">
                                  {safeCtaUrl ? (
                                    <a
                                      href={safeCtaUrl}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="w-full py-2.5 px-4 rounded-xl bg-[#008069] hover:bg-[#00725c] text-white text-xs font-bold shadow-xs flex items-center justify-center gap-1.5 transition cursor-pointer"
                                    >
                                      <span>{cta.label}</span>
                                      <ExternalLink className="w-3.5 h-3.5" />
                                    </a>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        if (onResolveAction) {
                                          onResolveAction(cta);
                                        } else if (cta.actionType === 'RETRY_ACTION') {
                                          void fetchLogs();
                                        }
                                      }}
                                      className="w-full py-2.5 px-4 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-white dark:hover:bg-slate-100 text-white dark:text-slate-900 text-xs font-bold shadow-xs transition cursor-pointer"
                                    >
                                      {cta.label}
                                    </button>
                                  )}
                                </div>
                              );
                            }
                            return null;
                          })()}
                        </>
                      ) : (
                        /* Rich Milestone Event Detail Card for Clean & Standard Events */
                        <div className="p-5 rounded-2xl bg-white dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700 shadow-2xs space-y-4">
                          <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-700/60">
                            <div className="flex items-center gap-2">
                              <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                              <span className="font-bold text-xs uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                                Milestone Completed Cleanly
                              </span>
                            </div>
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300">
                              {selectedLog.action}
                            </span>
                          </div>

                          <div>
                            <div className="text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-1">
                              Event Summary
                            </div>
                            <h3 className="text-sm font-semibold text-slate-900 dark:text-white leading-relaxed">
                              {selectedLog.summary}
                            </h3>
                          </div>

                          {/* Structured Operation Details Grid */}
                          <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-100 dark:border-slate-800/80 space-y-2">
                            <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                              Operation Metadata
                            </div>
                            <div className="grid grid-cols-2 gap-2 text-xs">
                              <div>
                                <span className="text-slate-400 text-[11px]">Category:</span>
                                <div className="font-semibold text-slate-700 dark:text-slate-300">{selectedLog.category}</div>
                              </div>
                              <div>
                                <span className="text-slate-400 text-[11px]">Target:</span>
                                <div className="font-semibold text-slate-700 dark:text-slate-300 truncate">
                                  {selectedLog.target?.name || selectedLog.target?.type || 'Platform'}
                                </div>
                              </div>
                              {selectedLog.actor && (
                                <div>
                                  <span className="text-slate-400 text-[11px]">Initiated By:</span>
                                  <div className="font-semibold text-slate-700 dark:text-slate-300 truncate">
                                    {selectedLog.actor.name || selectedLog.actor.email || 'System Automated'}
                                  </div>
                                </div>
                              )}
                              <div>
                                <span className="text-slate-400 text-[11px]">Recorded At:</span>
                                <div className="font-semibold text-slate-700 dark:text-slate-300">
                                  {new Date(selectedLog.timestamp).toLocaleString([], {
                                    month: 'short',
                                    day: 'numeric',
                                    hour: '2-digit',
                                    minute: '2-digit',
                                    second: '2-digit'
                                  })}
                                </div>
                              </div>
                            </div>
                          </div>

                          {/* Specific Clinical or Milestone Parameters */}
                          {selectedLog.details && Object.keys(selectedLog.details).length > 0 && (
                            <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-100 dark:border-slate-800/80 space-y-2">
                              <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                                Operational Parameters
                              </div>
                              <div className="grid grid-cols-2 gap-2 text-xs">
                                {Object.entries(selectedLog.details).map(([key, val]) => {
                                  if (val === undefined || val === null || typeof val === 'object') return null;
                                  return (
                                    <div key={key}>
                                      <span className="text-slate-400 text-[11px] capitalize">
                                        {key.replace(/([A-Z])/g, ' $1').toLowerCase()}:
                                      </span>
                                      <div className="font-semibold text-slate-700 dark:text-slate-300 truncate">
                                        {String(val)}
                                      </div>
                                    </div>
                                  );
                                })}
                              </div>
                            </div>
                          )}

                          <div className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed bg-emerald-50/60 dark:bg-emerald-950/20 p-3 rounded-xl border border-emerald-100 dark:border-emerald-900/40">
                            This {osMeta.label} milestone executed with zero system errors. No automated incident detected.
                          </div>
                        </div>
                      )}

                      {/* Resolution Triage & Investigation Note (RBAC gated by canEditEffective) */}
                      <div className="p-3.5 rounded-2xl bg-white dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700 shadow-2xs space-y-3">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[10.5px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                            Resolution Status & Audit Notes
                          </span>
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-200">
                            {selectedLog.resolutionStatus || 'open'}
                          </span>
                        </div>

                        {canEditEffective ? (
                          <div className="space-y-2.5">
                            <div className="flex flex-wrap gap-1.5">
                              {(['open', 'investigating', 'resolved', 'archived'] as const).map((statusOpt) => (
                                <button
                                  key={statusOpt}
                                  type="button"
                                  onClick={() => setEditStatus(statusOpt)}
                                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold capitalize transition cursor-pointer border ${
                                    editStatus === statusOpt
                                      ? 'bg-indigo-600 text-white border-indigo-600'
                                      : 'bg-slate-50 dark:bg-slate-900/70 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700'
                                  }`}
                                >
                                  {statusOpt}
                                </button>
                              ))}
                            </div>

                            <textarea
                              rows={2}
                              value={editNote}
                              onChange={(e) => setEditNote(e.target.value)}
                              placeholder="Add investigation findings, root cause, or follow-up note..."
                              className="w-full px-3 py-2 text-base sm:text-sm rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white placeholder:text-slate-400 outline-none focus:border-indigo-500 resize-none"
                            />

                            <div className="flex items-center justify-between gap-2">
                              <span className="text-[10.5px] text-emerald-600 dark:text-emerald-400 font-semibold">
                                {saveFeedback || (selectedLog.resolvedBy?.email ? `Last updated by ${selectedLog.resolvedBy.email}` : '')}
                              </span>
                              <button
                                type="button"
                                disabled={isSavingResolution}
                                onClick={() => void handleSaveResolution()}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white text-xs font-bold transition cursor-pointer shadow-2xs"
                              >
                                <Save className="w-3.5 h-3.5" />
                                <span>{isSavingResolution ? 'Saving...' : 'Save Resolution'}</span>
                              </button>
                            </div>
                          </div>
                        ) : (
                          <div className="space-y-1.5 text-[11px] text-slate-600 dark:text-slate-300">
                            {selectedLog.resolutionNote ? (
                              <p className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200/70 dark:border-slate-700">
                                {selectedLog.resolutionNote}
                              </p>
                            ) : (
                              <p className="text-slate-400 italic">No resolution note recorded yet.</p>
                            )}
                            <p className="text-[10.5px] text-amber-600 dark:text-amber-400 font-medium">
                              Read-only delegated view — request Edit Audit & Logs permission from an OS Super Admin to update resolution status.
                            </p>
                          </div>
                        )}

                        {selectedLog.editHistory && selectedLog.editHistory.length > 0 && (
                          <div className="pt-2 border-t border-slate-100 dark:border-slate-700/70 space-y-1">
                            <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Edit Trail</div>
                            {selectedLog.editHistory.slice(-3).reverse().map((h, idx) => (
                              <div key={idx} className="text-[10.5px] text-slate-500 dark:text-slate-400 flex items-center justify-between gap-2">
                                <span className="truncate">
                                  <strong className="text-slate-700 dark:text-slate-300">{h.editedBy}</strong> · {h.action}
                                  {h.note ? ` — "${h.note}"` : ''}
                                </span>
                                <span className="shrink-0 text-[10px]">
                                  {new Date(h.editedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                                </span>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  ) : (
                    // ── TECHNICAL DIAGNOSTICS VIEW ──
                    <div className="space-y-4">
                      {/* Technical Summary Strip */}
                      <div className="p-3.5 rounded-2xl bg-white dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700 shadow-2xs space-y-2">
                        <div className="grid grid-cols-2 gap-2 text-[11px]">
                          <div>
                            <span className="text-slate-400">Action:</span>
                            <div className="font-mono font-bold text-slate-800 dark:text-slate-200">{selectedLog.action}</div>
                          </div>
                          <div>
                            <span className="text-slate-400">Provider:</span>
                            <div className="font-mono font-bold text-slate-800 dark:text-slate-200">
                              {selectedLog.errorDetails?.upstreamProvider || selectedLog.source || 'internal'}
                            </div>
                          </div>
                          <div>
                            <span className="text-slate-400">HTTP Status:</span>
                            <div className="font-mono font-bold text-slate-800 dark:text-slate-200">
                              {selectedLog.errorDetails?.httpStatus || 200}
                            </div>
                          </div>
                          <div>
                            <span className="text-slate-400">Error Code:</span>
                            <div className="font-mono font-bold text-rose-600 dark:text-rose-400">
                              {String(selectedLog.errorDetails?.code || 'None')}
                            </div>
                          </div>
                        </div>
                      </div>

                      {/* Actor & Network Attribution */}
                      {selectedLog.actor && (
                        <div className="p-3.5 rounded-2xl bg-white dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700 shadow-2xs space-y-1.5">
                          <span className="text-[10.5px] font-bold text-slate-400 uppercase tracking-wider">
                            Actor & Network Origin
                          </span>
                          <div className="text-[11px] text-slate-700 dark:text-slate-300 space-y-0.5">
                            <div><strong>User:</strong> {selectedLog.actor.name || 'System / Automated'} ({selectedLog.actor.email || 'N/A'})</div>
                            <div><strong>Role:</strong> {selectedLog.actor.role || 'Service Worker'}</div>
                            {selectedLog.actor.ipAddress && <div><strong>IP:</strong> <span className="font-mono">{selectedLog.actor.ipAddress}</span></div>}
                          </div>
                        </div>
                      )}

                      {/* Stack Trace / Raw Error */}
                      {selectedLog.errorDetails?.stack && (
                        <div className="space-y-1">
                          <div className="flex items-center justify-between">
                            <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                              Server Stack Trace
                            </span>
                            <button
                              onClick={() => handleCopy(selectedLog.errorDetails?.stack || '')}
                              className="text-[10.5px] text-slate-500 hover:text-slate-900 dark:hover:text-white flex items-center gap-1 transition cursor-pointer"
                            >
                              {copiedText ? <Check className="w-3 h-3 text-emerald-500" /> : <Copy className="w-3 h-3" />}
                              <span>{copiedText ? 'Copied' : 'Copy'}</span>
                            </button>
                          </div>
                          <pre className="p-3 rounded-xl bg-slate-900 text-rose-300 font-mono text-[10px] overflow-x-auto max-h-48 leading-relaxed">
                            {selectedLog.errorDetails.stack}
                          </pre>
                        </div>
                      )}

                      {/* Raw Details JSON */}
                      <div className="space-y-1">
                        <div className="flex items-center justify-between">
                          <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                            Structured Payload Metadata
                          </span>
                          <button
                            onClick={() => handleCopy(JSON.stringify(selectedLog.details, null, 2))}
                            className="text-[10.5px] text-slate-500 hover:text-slate-900 dark:hover:text-white flex items-center gap-1 transition cursor-pointer"
                          >
                            <Copy className="w-3 h-3" />
                            <span>Copy JSON</span>
                          </button>
                        </div>
                        <pre className="p-3 rounded-xl bg-slate-900 text-emerald-400 font-mono text-[10.5px] overflow-x-auto max-h-48 leading-relaxed">
                          {JSON.stringify(selectedLog.details || {}, null, 2)}
                        </pre>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <div className="h-full flex flex-col items-center justify-center text-center p-8 text-slate-400">
                <Layers className="w-10 h-10 text-slate-300 dark:text-slate-700 mb-3" />
                <h4 className="font-bold text-sm text-slate-700 dark:text-slate-300">Select an Event to Inspect</h4>
                <p className="text-xs text-slate-400 mt-1 max-w-[260px]">
                  Click any entry on the left to review its client resolution playbook and technical diagnostics.
                </p>
              </div>
            )}
          </div>
        </div>
          </>
        )}
      </div>
    </div>
  );
};

