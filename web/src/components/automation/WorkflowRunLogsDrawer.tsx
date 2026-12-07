'use client';

import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { apiClient } from '@/lib/api';
import { WorkflowFunnelStep, WorkflowRunRecord } from './AutomationTypes';
import { emitWorkspaceAction } from '@/components/suggestions/useSuggestionsEngine';
import { X, RefreshCw, ChevronDown, ChevronRight } from 'lucide-react';
import { SalonSegmentedControl } from '@/components/salon/shared/SalonSegmentedControl';
import { TahoeConfirmPopover } from '@/components/shared/TahoeConfirmPopover';
import styles from './AutomationStudio.module.css';

type RunStatusFilter =
  | 'all'
  | 'running'
  | 'completed'
  | 'waiting_reply'
  | 'scheduled_delay'
  | 'failed'
  | 'cancelled';

interface WorkflowRunLogsDrawerProps {
  workflowId: string;
  workflowName: string;
  initialRunId?: string | null;
  initialStatusFilter?: RunStatusFilter;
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
  const [viewTab, setViewTab] = useState<'runs' | 'funnel'>('runs');
  const [funnelTotalRuns, setFunnelTotalRuns] = useState(0);
  const [funnelSteps, setFunnelSteps] = useState<WorkflowFunnelStep[]>([]);
  const [funnelLoading, setFunnelLoading] = useState(false);
  const [funnelError, setFunnelError] = useState<string | null>(null);
  const [expandedRunId, setExpandedRunId] = useState<string | null>(initialRunId);
  const [showVarsRunId, setShowVarsRunId] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<RunStatusFilter>(initialStatusFilter);
  const [refreshNonce, setRefreshNonce] = useState(0);
  const [cancellingId, setCancellingId] = useState<string | null>(null);
  const [confirmCancelRun, setConfirmCancelRun] = useState<{
    runId: string;
    customerName: string;
    anchorEl: HTMLButtonElement | null;
  } | null>(null);
  const [retryingId, setRetryingId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    apiClient(`/api/workflows/${workflowId}/runs`)
      .then((res) => {
        if (!active) return;
        setRuns(Array.isArray(res.runs) ? res.runs : []);
        setActionError(null);
      })
      .catch((err: unknown) => {
        if (!active) return;
        setRuns([]);
        setActionError(err instanceof Error ? err.message : 'Could not load execution runs');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [workflowId, refreshNonce]);

  useEffect(() => {
    const onRealtime = (ev: Event) => {
      const detail = (ev as CustomEvent<{ event?: string; data?: { workflowId?: string } }>).detail;
      if (detail?.event === 'workflow:run_updated' && detail?.data?.workflowId === workflowId) {
        setRefreshNonce((n) => n + 1);
      }
    };
    window.addEventListener('tharo:realtime_event', onRealtime);
    return () => window.removeEventListener('tharo:realtime_event', onRealtime);
  }, [workflowId]);

  useEffect(() => {
    if (viewTab !== 'funnel') return;
    let active = true;
    apiClient<{ totalRuns?: number; funnel?: WorkflowFunnelStep[] }>(
      `/api/workflows/${workflowId}/funnel`
    )
      .then((res) => {
        if (!active) return;
        setFunnelTotalRuns(Number(res.totalRuns || 0));
        setFunnelSteps(Array.isArray(res.funnel) ? res.funnel : []);
        setFunnelError(null);
      })
      .catch((err: unknown) => {
        if (!active) return;
        setFunnelSteps([]);
        setFunnelError(err instanceof Error ? err.message : 'Could not load funnel analytics');
      })
      .finally(() => {
        if (active) setFunnelLoading(false);
      });
    return () => {
      active = false;
    };
  }, [workflowId, viewTab, refreshNonce]);

  const loadRuns = () => {
    if (viewTab === 'funnel') {
      setFunnelLoading(true);
    } else {
      setLoading(true);
    }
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
      className={`fixed md:absolute top-16 md:top-3 right-3 bottom-3 w-[380px] max-w-[calc(100vw-1.5rem)] z-40 rounded-3xl flex flex-col overflow-hidden bg-[#eef1f6]/95 dark:bg-[#14161c]/95 border border-slate-200/80 dark:border-white/10 shadow-xl`}
    >
      <div className="px-4 pt-4 pb-3 flex items-center justify-between gap-2">
        <div className="min-w-0">
          <h3 className="text-[15px] font-semibold text-slate-900 dark:text-white leading-snug whitespace-normal break-words">
            Execution History
          </h3>
          <p className="text-[11.5px] text-slate-500 dark:text-zinc-400 leading-snug whitespace-normal break-words">
            {workflowName}
          </p>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={loadRuns}
            data-tahoe-tooltip="Refresh execution logs"
            aria-label="Refresh execution logs"
            className="w-7 h-7 rounded-xl flex items-center justify-center text-slate-600 dark:text-zinc-300 hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading || funnelLoading ? 'animate-spin' : ''}`} />
          </button>
          <button
            type="button"
            onClick={onClose}
            data-tahoe-tooltip="Close execution history"
            aria-label="Close execution history"
            className="w-7 h-7 rounded-xl flex items-center justify-center text-slate-600 dark:text-zinc-300 hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      <div className="px-4 pb-2.5">
        <SalonSegmentedControl
          layoutId="automation-run-logs-mode"
          ariaLabel="Execution history view"
          compact={false}
          equalWidth
          className="w-full"
          value={viewTab}
          onChange={(tab) => {
            if (tab === 'funnel') setFunnelLoading(true);
            setViewTab(tab);
          }}
          options={[
            { value: 'runs', label: 'Runs' },
            { value: 'funnel', label: 'Funnel Drop-Off' }
          ]}
        />
      </div>

      {viewTab === 'runs' && (
        <div className="px-4 pb-3 overflow-x-auto scrollbar-none">
          <SalonSegmentedControl
            layoutId="automation-run-logs-filter"
            ariaLabel="Filter execution runs by status"
            compact={false}
            equalWidth={false}
            className="w-fit"
            buttonClassName="px-2.5"
            value={statusFilter}
            onChange={setStatusFilter}
            options={[
              { value: 'all', label: 'All' },
              { value: 'running', label: 'Running' },
              { value: 'completed', label: 'Done' },
              { value: 'waiting_reply', label: 'Waiting' },
              { value: 'scheduled_delay', label: 'Delayed' },
              { value: 'failed', label: 'Failed' },
              { value: 'cancelled', label: 'Cancelled' }
            ]}
          />
        </div>
      )}

      <div className={`flex-1 overflow-y-auto px-4 pb-5 space-y-2.5 ${styles.customScroll}`}>
        {viewTab === 'funnel' ? (
          <>
            {funnelError && (
              <div className="p-2.5 rounded-xl bg-white/85 dark:bg-white/[0.07] border border-amber-300/70 dark:border-amber-500/30 text-amber-900 dark:text-amber-200 text-[11.5px]">
                {funnelError}
              </div>
            )}
            {funnelLoading ? (
              <div className="py-12 text-center text-[12px] text-slate-500 dark:text-zinc-400">
                Loading funnel analytics
              </div>
            ) : (
              <>
                <div className="p-3 rounded-2xl bg-white/90 dark:bg-[#1c1c22]/90 border border-slate-200/70 dark:border-white/[0.08] flex items-center justify-between gap-3">
                  <div>
                    <div className="text-[11px] font-medium text-slate-500 dark:text-zinc-400">
                      Total Workflow Runs
                    </div>
                    <div className="text-[17px] font-bold text-slate-900 dark:text-white tabular-nums">
                      {funnelTotalRuns}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-[11px] font-medium text-slate-500 dark:text-zinc-400">
                      Steps Tracked
                    </div>
                    <div className="text-[17px] font-bold text-slate-900 dark:text-white tabular-nums">
                      {funnelSteps.length}
                    </div>
                  </div>
                </div>

                {funnelSteps.length === 0 ? (
                  <div className="py-10 text-center px-4 text-[12.5px] text-slate-500 dark:text-zinc-400 leading-relaxed">
                    No step telemetry recorded yet for this workflow
                  </div>
                ) : (
                  funnelSteps.map((step, idx) => {
                    const completionPct =
                      step.enteredCount > 0
                        ? Math.min(100, Math.round((step.completedCount / step.enteredCount) * 100))
                        : 0;
                    const dropTone =
                      step.dropOffRate >= 25
                        ? 'text-rose-600 dark:text-rose-400'
                        : step.dropOffRate > 0
                        ? 'text-amber-600 dark:text-amber-400'
                        : 'text-emerald-700 dark:text-emerald-400';

                    return (
                      <button
                        key={step.nodeId}
                        type="button"
                        onClick={() => onFocusNode?.(step.nodeId)}
                        className={`w-full text-left p-3.5 rounded-2xl bg-white/90 dark:bg-[#1c1c22]/90 border border-slate-200/70 dark:border-white/[0.08] space-y-2.5 ${
                          onFocusNode
                            ? 'cursor-pointer hover:border-[#008069]/50 transition-colors'
                            : 'cursor-default'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="text-[12.5px] font-semibold text-slate-900 dark:text-white leading-snug whitespace-normal break-words tabular-nums">
                              {idx + 1}. {step.nodeLabel}
                            </div>
                            <div className="text-[10.5px] font-mono text-slate-500 dark:text-zinc-400">
                              {step.nodeType}
                            </div>
                          </div>
                          <span className={`text-[11.5px] font-semibold shrink-0 tabular-nums ${dropTone}`}>
                            {step.dropOffRate}% drop-off
                          </span>
                        </div>

                        <div className="h-1.5 w-full rounded-full bg-slate-200/80 dark:bg-white/[0.08] overflow-hidden">
                          <div
                            className="h-full rounded-full bg-[#008069] dark:bg-emerald-500 transition-all"
                            style={{ width: `${completionPct}%` }}
                          />
                        </div>

                        <div className="grid grid-cols-4 gap-1.5 text-center pt-0.5">
                          <div className="p-1.5 rounded-xl bg-slate-50 dark:bg-white/[0.04]">
                            <div className="text-[10px] text-slate-500 dark:text-zinc-400">Entered</div>
                            <div className="text-[12px] font-semibold text-slate-900 dark:text-white tabular-nums">
                              {step.enteredCount}
                            </div>
                          </div>
                          <div className="p-1.5 rounded-xl bg-slate-50 dark:bg-white/[0.04]">
                            <div className="text-[10px] text-slate-500 dark:text-zinc-400">Done</div>
                            <div className="text-[12px] font-semibold text-emerald-700 dark:text-emerald-400 tabular-nums">
                              {step.completedCount}
                            </div>
                          </div>
                          <div className="p-1.5 rounded-xl bg-slate-50 dark:bg-white/[0.04]">
                            <div className="text-[10px] text-slate-500 dark:text-zinc-400">Failed</div>
                            <div className="text-[12px] font-semibold text-rose-600 dark:text-rose-400 tabular-nums">
                              {step.failedCount}
                            </div>
                          </div>
                          <div className="p-1.5 rounded-xl bg-slate-50 dark:bg-white/[0.04]">
                            <div className="text-[10px] text-slate-500 dark:text-zinc-400">Waiting</div>
                            <div className="text-[12px] font-semibold text-sky-700 dark:text-sky-400 tabular-nums">
                              {step.waitingCount}
                            </div>
                          </div>
                        </div>

                        <div className="text-[11px] text-slate-500 dark:text-zinc-400 flex items-center justify-between tabular-nums">
                          <span>Avg Step Latency</span>
                          <span className="font-semibold text-slate-700 dark:text-zinc-200">
                            {step.avgDurationMs} ms
                          </span>
                        </div>
                      </button>
                    );
                  })
                )}
              </>
            )}
          </>
        ) : (
          <>
        {actionError && (
          <div className="p-2.5 rounded-xl bg-white/85 dark:bg-white/[0.07] border border-amber-300/70 dark:border-amber-500/30 text-amber-900 dark:text-amber-200 text-[11.5px]">
            {actionError}
          </div>
        )}
        {loading ? (
          <div className="py-12 text-center text-[12px] text-slate-500 dark:text-zinc-400">
            Loading execution runs
          </div>
        ) : visibleRuns.length === 0 ? (
          <div className="py-12 text-center px-4 text-[12.5px] text-slate-500 dark:text-zinc-400 leading-relaxed">
            {runs.length === 0
              ? 'No live customer runs recorded yet. Activate this workflow or enroll contacts from Contacts and Chats'
              : 'No execution runs match the selected status filter'}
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
                : run.status === 'cancelled'
                ? 'text-slate-500 dark:text-zinc-400'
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
                    <div className="text-[13px] font-semibold text-slate-900 dark:text-white leading-snug whitespace-normal break-words">
                      {run.customerName}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5 tabular-nums">
                      {run.customerPhone} · {run.triggerEvent}
                    </div>
                    <div className="text-[11px] font-medium mt-1 flex items-center gap-2 tabular-nums">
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
                          onClick={(e) =>
                            setConfirmCancelRun({
                              runId: run._id,
                              customerName: run.customerName,
                              anchorEl: e.currentTarget
                            })
                          }
                          className="px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-rose-600/10 text-rose-600 dark:text-rose-400 hover:bg-rose-600/20 cursor-pointer disabled:opacity-50"
                        >
                          {cancellingId === run._id ? 'Cancelling' : 'Cancel Active Run'}
                        </button>
                      )}
                      {run.status === 'failed' && (
                        <button
                          type="button"
                          disabled={retryingId === run._id}
                          onClick={() => handleRetryRun(run._id)}
                          className="px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-[#008069] hover:bg-[#006a56] text-white cursor-pointer disabled:opacity-50"
                        >
                          {retryingId === run._id ? 'Retrying' : 'Retry Failed Step'}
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
                            <span className="text-slate-600 dark:text-zinc-400 text-right break-all tabular-nums">
                              {String(v)}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                    {run.steps.map((step, idx) => (
                      <button
                        key={`${step.nodeId}-${idx}`}
                        type="button"
                        onClick={() => onFocusNode?.(step.nodeId)}
                        className={`w-full text-left text-[11.5px] rounded-xl p-1.5 -mx-1.5 ${
                          onFocusNode
                            ? 'cursor-pointer hover:bg-black/[0.03] dark:hover:bg-white/[0.04]'
                            : 'cursor-default'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-slate-800 dark:text-zinc-200 tabular-nums">
                            {idx + 1}. {step.nodeLabel}
                          </span>
                          <span
                            className={`text-[10.5px] font-medium tabular-nums ${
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
                      </button>
                    ))}
                  </div>
                )}
              </div>
            );
          })
        )}
          </>
        )}
      </div>

      <TahoeConfirmPopover
        open={Boolean(confirmCancelRun)}
        title="Cancel Active Run"
        description={
          confirmCancelRun
            ? `Stop the in-progress workflow run for ${confirmCancelRun.customerName}? Pending delayed or reply steps will not execute.`
            : ''
        }
        confirmLabel="Cancel Run"
        tone="danger"
        accentTheme="teal"
        isBusy={Boolean(confirmCancelRun && cancellingId === confirmCancelRun.runId)}
        anchorEl={confirmCancelRun?.anchorEl ?? null}
        onCancel={() => setConfirmCancelRun(null)}
        onConfirm={async () => {
          if (!confirmCancelRun) return;
          const targetId = confirmCancelRun.runId;
          setConfirmCancelRun(null);
          await handleCancelRun(targetId);
        }}
      />
    </motion.aside>
  );
};
