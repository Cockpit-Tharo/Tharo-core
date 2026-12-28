'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Clock,
  Copy,
  ExternalLink,
  Loader2,
  Plus,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import { hqFetch } from '@/lib/hqApi';

interface HqDeletionRequestRow {
  _id: string;
  confirmationCode: string;
  source: 'meta_callback' | 'manual_hq' | 'website_request';
  maskedSubject: string;
  maskedHash: string;
  appId: string | null;
  status: 'pending' | 'completed' | 'failed';
  customerRecordsRedacted: number;
  note: string;
  processedBy: string | null;
  requestedAt: string;
  completedAt: string | null;
  statusPortalUrl: string;
}

interface HqDeletionSummary {
  total: number;
  completed: number;
  pending: number;
  failed: number;
  totalRecordsRedacted: number;
}

interface HqDataDeletionPanelProps {
  onNotice?: (msg: string) => void;
}

export default function HqDataDeletionPanel({ onNotice }: HqDataDeletionPanelProps) {
  const [requests, setRequests] = useState<HqDeletionRequestRow[]>([]);
  const [summary, setSummary] = useState<HqDeletionSummary>({
    total: 0,
    completed: 0,
    pending: 0,
    failed: 0,
    totalRecordsRedacted: 0,
  });
  const [metaCallbackConfigured, setMetaCallbackConfigured] = useState<boolean>(false);
  const [loading, setLoading] = useState<boolean>(true);
  const [statusFilter, setStatusFilter] = useState<'all' | 'completed' | 'pending' | 'failed'>('all');
  const [search, setSearch] = useState<string>('');
  const [debouncedSearch, setDebouncedSearch] = useState<string>('');
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  // Manual HQ Deletion Form state
  const [showCreateForm, setShowCreateForm] = useState<boolean>(false);
  const [identifierType, setIdentifierType] = useState<'email' | 'phone' | 'meta_user_id' | 'tenant_slug'>('email');
  const [identifier, setIdentifier] = useState<string>('');
  const [note, setNote] = useState<string>('');
  const [executeNow, setExecuteNow] = useState<boolean>(true);
  const [deactivateUserAccount, setDeactivateUserAccount] = useState<boolean>(false);
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  useEffect(() => {
    const t = window.setTimeout(() => setDebouncedSearch(search.trim()), 250);
    return () => window.clearTimeout(t);
  }, [search]);

  const loadRequests = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (statusFilter !== 'all') qs.set('status', statusFilter);
      if (debouncedSearch) qs.set('search', debouncedSearch);
      const res = await hqFetch<{
        requests?: HqDeletionRequestRow[];
        summary?: HqDeletionSummary;
        metaCallbackConfigured?: boolean;
        error?: string;
      }>(`/api/hq/data-deletion-requests${qs.toString() ? `?${qs.toString()}` : ''}`);
      if (!res.ok) {
        throw new Error(res.data?.error || 'Failed to load data deletion requests.');
      }
      const data = res.data;
      setRequests(Array.isArray(data?.requests) ? data.requests : []);
      if (data?.summary) setSummary(data.summary);
      setMetaCallbackConfigured(Boolean(data?.metaCallbackConfigured));
    } catch (err: unknown) {
      onNotice?.(err instanceof Error ? err.message : 'Failed to load data deletion requests.');
    } finally {
      setLoading(false);
    }
  }, [statusFilter, debouncedSearch, onNotice]);

  useEffect(() => {
    void loadRequests();
  }, [loadRequests]);

  const handleCopyLink = async (code: string, url: string) => {
    try {
      await navigator.clipboard.writeText(url);
      setCopiedCode(code);
      window.setTimeout(() => setCopiedCode((prev) => (prev === code ? null : prev)), 2000);
    } catch {
      onNotice?.('Could not copy link to clipboard.');
    }
  };

  const handleProcessDeletion = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!identifier.trim() || identifier.trim().length < 3) {
      onNotice?.('Enter a valid email, phone, Meta User ID, or workspace slug.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await hqFetch<{ request?: HqDeletionRequestRow; error?: string }>(
        '/api/hq/data-deletion-requests',
        {
          method: 'POST',
          body: JSON.stringify({
            identifierType,
            identifier: identifier.trim(),
            note: note.trim() || undefined,
            executeNow,
            deactivateUserAccount: identifierType === 'email' ? deactivateUserAccount : false,
          }),
        }
      );
      if (!res.ok) {
        throw new Error(res.data?.error || 'Failed to execute deletion request.');
      }
      const created = res.data?.request;
      setIdentifier('');
      setNote('');
      setDeactivateUserAccount(false);
      setShowCreateForm(false);
      onNotice?.(
        created
          ? `Deletion ${created.status === 'completed' ? 'executed' : 'logged'} (${created.confirmationCode} · ${created.customerRecordsRedacted} redacted).`
          : 'Deletion request recorded.'
      );
      await loadRequests();
    } catch (err: unknown) {
      onNotice?.(err instanceof Error ? err.message : 'Failed to execute deletion request.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleUpdateStatus = async (id: string, nextStatus: 'pending' | 'completed' | 'failed') => {
    setUpdatingId(id);
    try {
      const res = await hqFetch<{ error?: string }>(
        `/api/hq/data-deletion-requests/${encodeURIComponent(id)}`,
        {
          method: 'PATCH',
          body: JSON.stringify({ status: nextStatus }),
        }
      );
      if (!res.ok) {
        throw new Error(res.data?.error || 'Could not update request status.');
      }
      await loadRequests();
      onNotice?.(`Marked request as ${nextStatus}.`);
    } catch (err: unknown) {
      onNotice?.(err instanceof Error ? err.message : 'Could not update request status.');
    } finally {
      setUpdatingId(null);
    }
  };

  return (
    <div className="space-y-4">
      {/* Meta Callback Live Health Banner */}
      <div className="rounded-2xl border border-black/[0.08] dark:border-white/[0.08] bg-white/85 dark:bg-[#14161b] p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-start gap-3 min-w-0">
          <div
            className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
              metaCallbackConfigured
                ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                : 'bg-amber-500/12 text-amber-700 dark:text-amber-300'
            }`}
          >
            {metaCallbackConfigured ? (
              <ShieldCheck className="w-4.5 h-4.5" />
            ) : (
              <ShieldAlert className="w-4.5 h-4.5" />
            )}
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-[14px] font-semibold text-[#111827] dark:text-white">
                Meta &amp; DPDP Data Deletion Compliance Ledger
              </h2>
              <span
                className={`px-2 py-0.5 rounded-md text-[10.5px] font-semibold ${
                  metaCallbackConfigured
                    ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                    : 'bg-amber-500/12 text-amber-700 dark:text-amber-300'
                }`}
              >
                {metaCallbackConfigured
                  ? 'Meta Callback Active (HMAC Verified)'
                  : 'Waiting on Render META_APP_SECRET'}
              </span>
            </div>
            <p className="text-[12px] text-[#5c6670] dark:text-[#9ca3af] mt-0.5">
              All records are strictly masked/hashed (zero raw customer PII). Callback:{' '}
              <code className="font-mono text-[11px] text-[#111827] dark:text-zinc-200">
                POST https://api.tharo.tech/api/meta/data-deletion
              </code>{' '}
              · Public tracker:{' '}
              <a
                href="https://tharo.tech/data-deletion"
                target="_blank"
                rel="noopener noreferrer"
                className="underline text-[#008069] dark:text-teal-400"
              >
                tharo.tech/data-deletion
              </a>
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setShowCreateForm((p) => !p)}
          className="h-8 px-3 rounded-xl bg-[#111827] dark:bg-white text-white dark:text-[#111827] text-[12px] font-semibold inline-flex items-center gap-1.5 cursor-pointer shrink-0"
        >
          {showCreateForm ? <X className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
          <span>{showCreateForm ? 'Close Form' : 'Process Deletion Request'}</span>
        </button>
      </div>

      {/* Summary KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          { label: 'Total Requests', value: summary.total, tone: 'text-[#111827] dark:text-white' },
          { label: 'Completed', value: summary.completed, tone: 'text-emerald-700 dark:text-emerald-400' },
          { label: 'Pending Review', value: summary.pending, tone: 'text-amber-700 dark:text-amber-400' },
          {
            label: 'Records Redacted',
            value: summary.totalRecordsRedacted,
            tone: 'text-[#008069] dark:text-teal-400',
          },
        ].map((kpi) => (
          <div
            key={kpi.label}
            className="rounded-2xl border border-black/[0.08] dark:border-white/[0.08] bg-white/85 dark:bg-[#14161b] p-3.5"
          >
            <div className="text-[11px] font-medium text-[#5c6670] dark:text-[#9ca3af]">{kpi.label}</div>
            <div className={`text-[22px] font-bold tabular-nums mt-1 ${kpi.tone}`}>{kpi.value}</div>
          </div>
        ))}
      </div>

      {/* Manual HQ Deletion Execution Form */}
      {showCreateForm && (
        <form
          onSubmit={handleProcessDeletion}
          className="rounded-2xl border border-black/[0.1] dark:border-white/[0.12] bg-white dark:bg-[#14161b] p-4 space-y-3"
        >
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-[13.5px] font-semibold text-[#111827] dark:text-white">
                Execute / Log Manual Data Deletion Request
              </h3>
              <p className="text-[11.5px] text-[#5c6670] dark:text-[#9ca3af]">
                Redacts matching customer PII and generates a public confirmation code verifiable on{' '}
                <code>tharo.tech/data-deletion</code>. Raw input is hashed/masked immediately.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div>
              <label className="block text-[11px] font-semibold text-[#5c6670] dark:text-[#9ca3af] mb-1">
                Identifier Type
              </label>
              <select
                value={identifierType}
                onChange={(e) => setIdentifierType(e.target.value as typeof identifierType)}
                className="w-full h-9 px-3 rounded-xl border border-black/[0.1] dark:border-white/[0.12] bg-white dark:bg-[#1b1e25] text-[12.5px] text-[#111827] dark:text-white outline-none"
              >
                <option value="email">User / Customer Email</option>
                <option value="phone">WhatsApp Phone Number</option>
                <option value="meta_user_id">Meta User ID / BSUID</option>
                <option value="tenant_slug">Workspace Slug (All Contacts)</option>
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-[#5c6670] dark:text-[#9ca3af] mb-1">
                Target Identifier
              </label>
              <input
                type="text"
                required
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                placeholder={
                  identifierType === 'email'
                    ? 'user@example.com'
                    : identifierType === 'phone'
                    ? '+919820001002'
                    : identifierType === 'tenant_slug'
                    ? 'workspace-slug'
                    : 'meta_user_id_or_bsuid'
                }
                className="w-full h-9 px-3 rounded-xl border border-black/[0.1] dark:border-white/[0.12] bg-white dark:bg-[#1b1e25] text-[12.5px] text-[#111827] dark:text-white outline-none"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-[#5c6670] dark:text-[#9ca3af] mb-1">
                Compliance Note (optional)
              </label>
              <input
                type="text"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="e.g. Email request to cockpit@tharo.tech"
                className="w-full h-9 px-3 rounded-xl border border-black/[0.1] dark:border-white/[0.12] bg-white dark:bg-[#1b1e25] text-[12.5px] text-[#111827] dark:text-white outline-none"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <div className="flex flex-wrap items-center gap-4 text-[12px] text-[#374151] dark:text-zinc-300">
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={executeNow}
                  onChange={(e) => setExecuteNow(e.target.checked)}
                />
                <span>Execute PII redaction immediately</span>
              </label>
              {identifierType === 'email' && executeNow && (
                <label className="inline-flex items-center gap-2 cursor-pointer text-rose-700 dark:text-rose-300">
                  <input
                    type="checkbox"
                    checked={deactivateUserAccount}
                    onChange={(e) => setDeactivateUserAccount(e.target.checked)}
                  />
                  <span>Also deactivate matching non-SUPER_ADMIN login &amp; revoke sessions</span>
                </label>
              )}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setShowCreateForm(false)}
                className="h-8 px-3 rounded-xl border border-black/[0.1] dark:border-white/[0.12] text-[12px] font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="h-8 px-3.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-[12px] font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                {submitting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Trash2 className="w-3.5 h-3.5" />}
                <span>{executeNow ? 'Execute & Issue Proof Code' : 'Log Pending Request'}</span>
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Filter & Search Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="inline-flex items-center h-8 p-[3px] rounded-xl bg-black/[0.04] dark:bg-white/[0.06]">
          {(['all', 'completed', 'pending', 'failed'] as const).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`h-[26px] px-2.5 rounded-[9px] text-[12px] font-semibold capitalize transition-colors cursor-pointer ${
                statusFilter === st
                  ? 'bg-white dark:bg-[#23262f] text-[#111827] dark:text-white shadow-sm'
                  : 'text-[#5c6670] dark:text-[#9ca3af]'
              }`}
            >
              {st}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1.5 h-8 px-2.5 rounded-xl border border-black/[0.08] dark:border-white/[0.1] bg-white dark:bg-[#14161b]">
            <Search className="w-3.5 h-3.5 text-[#7a828c]" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search code, masked ID, note"
              className="w-44 sm:w-56 bg-transparent text-[12px] outline-none placeholder:text-[#7a828c]"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                className="w-4 h-4 rounded-full inline-flex items-center justify-center bg-black/[0.08] dark:bg-white/[0.12] cursor-pointer"
              >
                <X className="w-2.5 h-2.5" />
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => void loadRequests()}
            disabled={loading}
            className="h-8 px-2.5 rounded-xl border border-black/[0.08] dark:border-white/[0.1] bg-white dark:bg-[#14161b] text-[12px] font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* Masked Audit Table */}
      <div className="rounded-2xl border border-black/[0.08] dark:border-white/[0.08] bg-white/85 dark:bg-[#14161b] overflow-hidden">
        {loading && requests.length === 0 ? (
          <div className="py-12 flex items-center justify-center gap-2 text-[12.5px] text-[#5c6670] dark:text-[#9ca3af]">
            <Loader2 className="w-4 h-4 animate-spin" />
            <span>Loading compliance deletion requests…</span>
          </div>
        ) : requests.length === 0 ? (
          <div className="py-12 px-4 text-center space-y-1.5">
            <ShieldCheck className="w-7 h-7 mx-auto text-emerald-600 dark:text-emerald-400" />
            <div className="text-[13.5px] font-semibold text-[#111827] dark:text-white">
              No Data Deletion Requests Yet
            </div>
            <p className="text-[12px] text-[#5c6670] dark:text-[#9ca3af] max-w-md mx-auto">
              Incoming Meta signed deletion callbacks (<code>/api/meta/data-deletion</code>) and manual
              DPDP requests processed from HQ appear here automatically with masked audit hashes.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-[12px]">
              <thead>
                <tr className="border-b border-black/[0.06] dark:border-white/[0.08] text-[11px] font-semibold text-[#5c6670] dark:text-[#9ca3af]">
                  <th className="py-2.5 px-3.5">Confirmation Code</th>
                  <th className="py-2.5 px-3.5">Source</th>
                  <th className="py-2.5 px-3.5">Masked Subject</th>
                  <th className="py-2.5 px-3.5">Redacted</th>
                  <th className="py-2.5 px-3.5">Status</th>
                  <th className="py-2.5 px-3.5">Requested</th>
                  <th className="py-2.5 px-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-black/[0.05] dark:divide-white/[0.06]">
                {requests.map((r) => (
                  <tr key={r._id} className="hover:bg-black/[0.015] dark:hover:bg-white/[0.02]">
                    <td className="py-2.5 px-3.5 font-mono text-[11.5px] text-[#111827] dark:text-zinc-100 whitespace-nowrap">
                      {r.confirmationCode}
                    </td>
                    <td className="py-2.5 px-3.5 whitespace-nowrap">
                      <span
                        className={`px-2 py-0.5 rounded-md text-[10.5px] font-semibold ${
                          r.source === 'meta_callback'
                            ? 'bg-sky-500/12 text-sky-700 dark:text-sky-300'
                            : 'bg-zinc-500/12 text-zinc-700 dark:text-zinc-300'
                        }`}
                      >
                        {r.source === 'meta_callback' ? 'Meta Callback' : 'HQ Manual'}
                      </span>
                    </td>
                    <td className="py-2.5 px-3.5">
                      <div className="font-medium text-[#111827] dark:text-zinc-100">{r.maskedSubject}</div>
                      {r.note && (
                        <div className="text-[11px] text-[#5c6670] dark:text-[#9ca3af] truncate max-w-[260px]">
                          {r.note}
                        </div>
                      )}
                    </td>
                    <td className="py-2.5 px-3.5 tabular-nums font-semibold text-[#111827] dark:text-zinc-100">
                      {r.customerRecordsRedacted}
                    </td>
                    <td className="py-2.5 px-3.5 whitespace-nowrap">
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10.5px] font-semibold ${
                          r.status === 'completed'
                            ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                            : r.status === 'pending'
                            ? 'bg-amber-500/12 text-amber-700 dark:text-amber-300'
                            : 'bg-rose-500/12 text-rose-700 dark:text-rose-300'
                        }`}
                      >
                        {r.status === 'completed' ? (
                          <CheckCircle2 className="w-3 h-3" />
                        ) : (
                          <Clock className="w-3 h-3" />
                        )}
                        <span className="capitalize">{r.status}</span>
                      </span>
                    </td>
                    <td className="py-2.5 px-3.5 text-[#5c6670] dark:text-[#9ca3af] whitespace-nowrap tabular-nums">
                      {new Date(r.requestedAt).toLocaleString()}
                    </td>
                    <td className="py-2.5 px-3.5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => void handleCopyLink(r.confirmationCode, r.statusPortalUrl)}
                          className="h-7 px-2 rounded-lg border border-black/[0.08] dark:border-white/[0.12] text-[11px] font-medium inline-flex items-center gap-1 hover:bg-black/[0.03] dark:hover:bg-white/[0.06] cursor-pointer"
                          title="Copy public verification link"
                        >
                          {copiedCode === r.confirmationCode ? (
                            <Check className="w-3 h-3 text-emerald-600" />
                          ) : (
                            <Copy className="w-3 h-3" />
                          )}
                          <span>{copiedCode === r.confirmationCode ? 'Copied' : 'Proof URL'}</span>
                        </button>
                        <a
                          href={r.statusPortalUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="h-7 w-7 rounded-lg border border-black/[0.08] dark:border-white/[0.12] inline-flex items-center justify-center hover:bg-black/[0.03] dark:hover:bg-white/[0.06]"
                          title="Open public status portal"
                        >
                          <ExternalLink className="w-3 h-3" />
                        </a>
                        {r.status !== 'completed' && (
                          <button
                            type="button"
                            disabled={updatingId === r._id}
                            onClick={() => void handleUpdateStatus(r._id, 'completed')}
                            className="h-7 px-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-semibold cursor-pointer disabled:opacity-50"
                          >
                            Mark Done
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
