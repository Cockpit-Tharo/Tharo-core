'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { apiClient } from '@/lib/api';

interface ClientSupportRequest {
  _id: string;
  requestedByEmail: string;
  mode: 'READ_ONLY' | 'WRITE_APPROVED';
  reason: string;
  durationHours: number;
  status: 'pending' | 'approved' | 'denied' | 'revoked' | 'expired';
  expiresAt?: string | null;
  routesAccessedCount?: number;
  createdAt: string;
}

interface ClientUnmaskEntry {
  _id: string;
  userName: string;
  fieldType: string;
  reason?: string;
  createdAt: string;
}

export default function SupportAccessAuditPanel() {
  const [requests, setRequests] = useState<ClientSupportRequest[]>([]);
  const [unmaskHistory, setUnmaskHistory] = useState<ClientUnmaskEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState('');

  const loadHistory = useCallback(async () => {
    try {
      const res = await apiClient<{
        requests?: ClientSupportRequest[];
        unmaskHistory?: ClientUnmaskEntry[];
      }>('/api/admin/support/requests');
      setRequests(res?.requests || []);
      setUnmaskHistory(res?.unmaskHistory || []);
    } catch {
      // Non-admin roles do not have access; fail silently
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadHistory();
  }, [loadHistory]);

  const handleRespond = async (id: string, decision: 'approve' | 'deny') => {
    setBusyId(id);
    setFeedback('');
    try {
      await apiClient(`/api/admin/support/requests/${encodeURIComponent(id)}/respond`, {
        method: 'POST',
        body: JSON.stringify({ decision }),
      });
      setFeedback(decision === 'approve' ? 'Support access approved with time-bound window' : 'Support access request denied');
      await loadHistory();
    } catch (err: any) {
      setFeedback(err?.message || 'Unable to update support request');
    } finally {
      setBusyId(null);
    }
  };

  const handleRevoke = async (id: string) => {
    setBusyId(id);
    setFeedback('');
    try {
      await apiClient(`/api/admin/support/requests/${encodeURIComponent(id)}/revoke`, {
        method: 'POST',
      });
      setFeedback('Active support session revoked immediately');
      await loadHistory();
    } catch (err: any) {
      setFeedback(err?.message || 'Unable to revoke support session');
    } finally {
      setBusyId(null);
    }
  };

  if (loading) {
    return (
      <div className="pt-2 text-xs text-slate-500 dark:text-zinc-400">
        Loading support access & audit history
      </div>
    );
  }

  return (
    <div className="pt-3 border-t border-slate-200/70 dark:border-white/[0.08] space-y-3">
      <div className="flex items-center justify-between">
        <h5 className="text-xs font-semibold text-slate-800 dark:text-zinc-200">
          Support Access & Audit History
        </h5>
        <span className="text-[11px] text-slate-500 dark:text-zinc-400 tabular-nums">
          {requests.length} requests · {unmaskHistory.length} field reveals
        </span>
      </div>

      {feedback && (
        <div className="rounded-xl border border-slate-200 dark:border-white/[0.1] bg-slate-50 dark:bg-white/[0.04] px-3 py-2 text-xs text-slate-700 dark:text-zinc-200">
          {feedback}
        </div>
      )}

      {requests.length === 0 ? (
        <p className="text-xs text-slate-500 dark:text-zinc-400">
          No support access requests have been made for this workspace.
        </p>
      ) : (
        <div className="space-y-2">
          {requests.slice(0, 6).map((req) => (
            <div
              key={req._id}
              className="rounded-xl border border-slate-200/80 dark:border-white/[0.08] bg-slate-50/70 dark:bg-white/[0.03] px-3 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs"
            >
              <div className="min-w-0">
                <div className="font-semibold text-slate-900 dark:text-white break-words">
                  {req.requestedByEmail} · {req.mode === 'WRITE_APPROVED' ? 'Write Approved' : 'Read-Only'} ({req.durationHours}h)
                </div>
                <div className="text-[11px] text-slate-600 dark:text-zinc-400 break-words mt-0.5">
                  {req.reason}
                </div>
                <div className="text-[11px] text-slate-500 dark:text-zinc-500 tabular-nums mt-0.5">
                  Status: <span className="capitalize font-medium">{req.status}</span> ·{' '}
                  {new Date(req.createdAt).toLocaleString('en-IN')}
                  {typeof req.routesAccessedCount === 'number' && req.routesAccessedCount > 0
                    ? ` · ${req.routesAccessedCount} routes inspected`
                    : ''}
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                {req.status === 'pending' && (
                  <>
                    <button
                      type="button"
                      disabled={busyId === req._id}
                      onClick={() => handleRespond(req._id, 'approve')}
                      className="h-7 px-2.5 rounded-lg bg-[#111827] dark:bg-white text-white dark:text-[#111827] text-[11px] font-semibold disabled:opacity-50"
                    >
                      Approve
                    </button>
                    <button
                      type="button"
                      disabled={busyId === req._id}
                      onClick={() => handleRespond(req._id, 'deny')}
                      className="h-7 px-2.5 rounded-lg border border-slate-300 dark:border-white/[0.15] text-[11px] font-semibold disabled:opacity-50"
                    >
                      Deny
                    </button>
                  </>
                )}
                {req.status === 'approved' && (
                  <button
                    type="button"
                    disabled={busyId === req._id}
                    onClick={() => handleRevoke(req._id)}
                    className="h-7 px-2.5 rounded-lg border border-red-300 dark:border-red-500/40 text-red-700 dark:text-red-300 text-[11px] font-semibold disabled:opacity-50"
                  >
                    Revoke Now
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {unmaskHistory.length > 0 && (
        <div className="space-y-1.5 pt-1">
          <div className="text-[11px] font-semibold text-slate-600 dark:text-zinc-400">
            Recent Audited Field Reveals
          </div>
          {unmaskHistory.slice(0, 5).map((u) => (
            <div
              key={u._id}
              className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600 dark:text-zinc-400 py-1 border-b last:border-b-0 border-slate-200/60 dark:border-white/[0.06]"
            >
              <span className="font-medium text-slate-800 dark:text-zinc-200">
                {u.userName} revealed <code className="font-mono">{u.fieldType}</code>
              </span>
              <span className="tabular-nums">
                {u.reason ? `${u.reason} · ` : ''}
                {new Date(u.createdAt).toLocaleString('en-IN')}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
