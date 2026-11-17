'use client';

import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { apiClient } from '@/lib/api';
import { WorkflowRunRecord } from './AutomationTypes';
import { emitWorkspaceAction } from '@/components/suggestions/useSuggestionsEngine';
import { X, RefreshCw, ChevronDown, ChevronRight } from 'lucide-react';
import styles from './AutomationStudio.module.css';

interface WorkflowRunLogsDrawerProps {
  workflowId: string;
  workflowName: string;
  initialRunId?: string | null;
  initialStatusFilter?: 'all' | 'completed' | 'waiting_reply' | 'scheduled_delay' | 'failed';
  onFocusNode?: (nodeId: string) => void;
  onRunsChanged?: () => void;
  onClose: () => void;
}

const DRAWER_SPRING = { type: 'spring' as const, stiffness: 440, damping: 38, mass: 0.85 };

const STATUS_LABELS: Record<WorkflowRunRecord['status'], string> = {
  running: 'Running',
  waiting_reply: 'Waiting for Reply',
  scheduled_delay: 'Scheduled Resume',
  completed: 'Completed',
  failed: 'Failed',
  cancelled: 'Cancelled'
};

export const WorkflowRunLogsDrawer: React.FC<WorkflowRunLogsDrawerProps> = ({
  workflowId,
  workflowName,
  initialRunId = null,
  initialStatusFilter = 'all',
  onFocusNode,
  onRunsChanged,
  onClose
}) => {
  const [runs, setRuns] = useState<WorkflowRunRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [expandedRunId, setExpandedRunId] = useState<string | null>(initialRunId);
  const [showVarsRunId, setShowVarsRunId] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<
    'all' | 'completed' | 'waiting_reply' | 'scheduled_delay' | 'failed'
  >(initialStatusFilter);
  const [refreshNonce, setRefreshNonce] = useState(0);
  const [cancellingId, setCancellingId] = useState<string | null>(null);
  const [retryingId, setRetryingId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    apiClient(`/api/workflows/${workflowId}/runs`)
      .then((res) => {
        if (!active) return;
        setRuns(Array.isArray(res.runs) ? res.runs : []);
      })
      .catch(() => {
        if (active) setRuns([]);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [workflowId, refreshNonce]);

  const loadRuns = () => {
    setLoading(true);
    setRefreshNonce((n) => n + 1);
  };

  const handleCancelRun = async (runId: string) => {
    setCancellingId(runId);
    setActionError(null);
    try {
      await apiClient(`/api/workflows/runs/${runId}/cancel`, { method: 'POST' });
      setRefreshNonce((n) => n + 1);
      onRunsChanged?.();
      emitWorkspaceAction('run_cancelled', { workflowId, runId, targetName: workflowName });
    } catch (err: unknown) {
      setActionError(err instanceof Error ? err.message : 'Cancel failed');
    } finally {
      setCancellingId(null);
    }
  };

  const handleRetryRun = async (runId: string) => {
    setRetryingId(runId);
    setActionError(null);
    try {
      await apiClient(`/api/workflows/runs/${runId}/retry`, { method: 'POST' });
      setRefreshNonce((n) => n + 1);
      onRunsChanged?.();
      emitWorkspaceAction('run_retried', { workflowId, runId, targetName: workflowName });
    } catch (err: unknown) {
      setActionError(err instanceof Error ? err.message : 'Retry failed');
    } finally {
      setRetryingId(null);
    }
  };

  const visibleRuns = runs.filter(
    (r) => statusFilter === 'all' || r.status === statusFilter
  );

  return (
    <motion.aside
      initial={{ x: 380, opacity: 0 }}
      animate={{ x: 0, opacity: 1 }}
      exit={{ x: 380, opacity: 0 }}
      transition={DRAWER_SPRING}
      onPointerDown={(e) => e.stopPropagation()}
      className={`fixed md:absolute top-16 md:top-3 right-3 bottom-3 w-[380px] max-w-[calc(100vw-1.5rem)] z-40 rounded-3xl flex flex-col overflow-hidden ${styles.glassPanel}`}
    >
      <div className="px-4 pt-4 pb-3 flex items-center justify-between gap-2">
        <div className="min-w-0">
          <h3 className="text-[15px] font-semibold text-slate-900 dark:text-white truncate">
            Execution History
          </h3>
          <p className="text-[11.5px] text-slate-500 dark:text-zinc-400 truncate">
            {workflowName}
          </p>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={loadRuns}
            title="Refresh execution logs"
            className="w-7 h-7 rounded-full flex items-center justify-center text-slate-600 dark:text-zinc-300 hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>
          <button
            type="button"
            onClick={onClose}
            title="Close history"
            className="w-7 h-7 rounded-full flex items-center justify-center text-slate-600 dark:text-zinc-300 hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      <div className="px-4 pb-3 overflow-x-auto">
        <div className={`inline-flex p-0.5 rounded-xl gap-0.5 ${styles.segmentedTrack}`}>
          {(
            [
              { id: 'all', label: 'All' },
              { id: 'completed', label: 'Completed' },
              { id: 'waiting_reply', label: 'Waiting' },
              { id: 'scheduled_delay', label: 'Scheduled' },
              { id: 'failed', label: 'Failed' }
            ] as const
          ).map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setStatusFilter(f.id)}
              className={`px-2.5 py-1 text-[11px] font-medium rounded-[9px] whitespace-nowrap cursor-pointer transition ${
                statusFilter === f.id
                  ? `${styles.segmentedActivePill} text-slate-900 dark:text-white`
                  : 'text-slate-600 dark:text-zinc-400'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      <div className={`flex-1 overflow-y-auto px-4 pb-5 space-y-2.5 ${styles.customScroll}`}>
        {actionError && (
          <div className="p-2.5 rounded-xl bg-rose-500/10 text-rose-600 dark:text-rose-400 text-[11.5px]">
            {actionError}
          </div>
        )}
        {loading ? (
          <div className="py-12 text-center text-[12px] text-slate-500 dark:text-zinc-400">
            Loading execution runs...
          </div>
        ) : visibleRuns.length === 0 ? (
          <div className="py-12 text-center px-4 text-[12.5px] text-slate-500 dark:text-zinc-400 leading-relaxed">
            {runs.length === 0
              ? 'No live customer runs recorded yet. Activate this workflow or enroll contacts from Contacts and Chats.'
              : 'No execution runs match the selected status filter.'}
          </div>
        ) : (
          visibleRuns.map((run) => {
            const expanded = expandedRunId === run._id;
            const statusText = STATUS_LABELS[run.status] || run.status;
            const statusTone =
              run.status === 'completed'
                ? 'text-emerald-700 dark:text-emerald-400'
                : run.status === 'failed'
                ? 'text-rose-600 dark:text-rose-400'
                : 'text-sky-700 dark:text-sky-400';

            return (
              <div
                key={run._id}
                className="rounded-2xl bg-white/90 dark:bg-[#1c1c22]/90 border border-slate-200/70 dark:border-white/[0.08] overflow-hidden"
              >
                <button
                  type="button"
                  onClick={() => setExpandedRunId(expanded ? null : run._id)}
                  className="w-full p-3.5 text-left flex items-start justify-between gap-2 cursor-pointer hover:bg-black/[0.02] dark:hover:bg-white/[0.03]"
                >
                  <div className="min-w-0">
                    <div className="text-[13px] font-semibold text-slate-900 dark:text-white truncate">
                      {run.customerName}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5">
                      {run.customerPhone} · {run.triggerEvent}
                    </div>
                    <div className="text-[11px] font-medium mt-1 flex items-center gap-2">
                      <span className={statusTone}>{statusText}</span>
                      <span className="text-slate-600 dark:text-zinc-400">
                        {new Date(run.startedAt).toLocaleString()}
                      </span>
                    </div>
                  </div>
                  {expanded ? (
                    <ChevronDown className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
                  ) : (
                    <ChevronRight className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
                  )}
                </button>

                {expanded && (
                  <div className="px-3.5 pb-3.5 pt-2 border-t border-slate-100 dark:border-white/[0.06] space-y-2">
                    {run.errorMessage && (
                      <div className="text-[11.5px] text-rose-600 dark:text-rose-400">
                        Error: {run.errorMessage}
                      </div>
                    )}
                    <div className="flex flex-wrap items-center gap-1.5">
                      {['running', 'waiting_reply', 'scheduled_delay'].includes(run.status) && (
                        <button
                          type="button"
                          disabled={cancellingId === run._id}
                          onClick={() => handleCancelRun(run._id)}
                          className="px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-rose-600/10 text-rose-600 dark:text-rose-400 hover:bg-rose-600/20 cursor-pointer disabled:opacity-50"
                        >
                          {cancellingId === run._id ? 'Cancelling...' : 'Cancel Active Run'}
                        </button>
                      )}
                      {run.status === 'failed' && (
                        <button
                          type="button"
                          disabled={retryingId === run._id}
                          onClick={() => handleRetryRun(run._id)}
                          className="px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-[#008069] hover:bg-[#006a56] text-white cursor-pointer disabled:opacity-50"
                        >
                          {retryingId === run._id ? 'Retrying...' : 'Retry Failed Step'}
                        </button>
                      )}
                      {run.variables && Object.keys(run.variables).length > 0 && (
                        <button
                          type="button"
                          onClick={() =>
                            setShowVarsRunId(showVarsRunId === run._id ? null : run._id)
                          }
                          className="px-2.5 py-1 rounded-lg text-[11px] font-medium bg-black/5 dark:bg-white/10 text-slate-700 dark:text-zinc-200 cursor-pointer"
                        >
                          {showVarsRunId === run._id ? 'Hide Variables' : 'Variables'}
                        </button>
                      )}
                    </div>
                    {showVarsRunId === run._id && run.variables && (
                      <div className="p-2.5 rounded-xl bg-black/[0.03] dark:bg-white/[0.04] space-y-1 text-[11px]">
                        {Object.entries(run.variables).map(([k, v]) => (
                          <div key={k} className="flex items-start justify-between gap-2">
                            <span className="font-semibold text-slate-700 dark:text-zinc-300">
                              {k}
                            </span>
                            <span className="text-slate-600 dark:text-zinc-400 text-right break-all">
                              {String(v)}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                    {run.steps.map((step, idx) => (
                      <div
                        key={`${step.nodeId}-${idx}`}
                        onClick={() => onFocusNode?.(step.nodeId)}
                        className={`text-[11.5px] rounded-xl p-1.5 -mx-1.5 ${
                          onFocusNode
                            ? 'cursor-pointer hover:bg-black/[0.03] dark:hover:bg-white/[0.04]'
                            : ''
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-slate-800 dark:text-zinc-200">
                            {idx + 1}. {step.nodeLabel}
                          </span>
                          <span
                            className={`text-[10.5px] font-medium ${
                              step.status === 'failed'
                                ? 'text-rose-600 dark:text-rose-400'
                                : 'text-slate-500 dark:text-zinc-400'
                            }`}
                          >
                            {step.status}
                            {typeof step.durationMs === 'number' ? ` · ${step.durationMs}ms` : ''}
                          </span>
                        </div>
                        {step.detail && (
                          <p className="text-slate-600 dark:text-zinc-400 mt-0.5">{step.detail}</p>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </motion.aside>
  );
};
