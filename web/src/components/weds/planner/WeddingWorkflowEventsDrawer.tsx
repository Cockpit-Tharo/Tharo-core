'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  RefreshCw,
  X,
} from 'lucide-react';
import { weddingApiFetch } from '@/weds/lib/apiClient';
import { SalonSegmentedControl } from '@/components/salon/shared/SalonSegmentedControl';
import styles from './WeddingAutomateCanvas.module.css';
import type { WeddingWorkflowRunRecord } from './weddingWorkflowTypes';
import { getWeddingStatusClass } from './WeddingStatusTheme';
import { WeddingMetaPipeRow } from './WeddingCompactListRow';

interface WeddingWorkflowEventsDrawerProps {
  weddingId: string;
  workflowId: string | null;
  workflowName?: string;
  latestRunOverride?: WeddingWorkflowRunRecord | null;
  onFocusNode?: (nodeId: string) => void;
  onClose: () => void;
}

const DRAWER_SPRING = { type: 'spring' as const, stiffness: 440, damping: 38, mass: 0.85 };

export const WeddingWorkflowEventsDrawer: React.FC<WeddingWorkflowEventsDrawerProps> = ({
  weddingId,
  workflowId,
  workflowName,
  latestRunOverride,
  onFocusNode,
  onClose,
}) => {
  const [scope, setScope] = useState<'workflow' | 'wedding'>(
    workflowId ? 'workflow' : 'wedding'
  );
  const [statusFilter, setStatusFilter] = useState<'all' | 'completed' | 'skipped' | 'failed'>('all');
  const [loading, setLoading] = useState(true);
  const [runs, setRuns] = useState<WeddingWorkflowRunRecord[]>([]);
  const [expandedRunId, setExpandedRunId] = useState<string | null>(
    latestRunOverride?._id || null
  );
  const [error, setError] = useState<string | null>(null);

  const effectiveScope = workflowId ? scope : 'wedding';

  const loadEvents = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = statusFilter !== 'all' ? `?status=${statusFilter}&limit=25` : '?limit=25';
      const path =
        effectiveScope === 'workflow' && workflowId
          ? `/planner/weddings/${weddingId}/workflows/${workflowId}/events${qs}`
          : `/planner/weddings/${weddingId}/workflows/events${qs}`;
      const res = await weddingApiFetch(path);
      const list: WeddingWorkflowRunRecord[] = Array.isArray(res?.runs) ? res.runs : [];
      setRuns(list);
      if (latestRunOverride?._id) {
        setExpandedRunId(latestRunOverride._id);
      } else if (list[0]?._id) {
        setExpandedRunId((prev) => prev || list[0]._id);
      }
    } catch (err: any) {
      setError(err?.message || 'Unable to load workflow execution history.');
    } finally {
      setLoading(false);
    }
  }, [weddingId, workflowId, effectiveScope, statusFilter, latestRunOverride?._id]);

  useEffect(() => {
    void loadEvents();
  }, [loadEvents]);

  return (
    <motion.aside
      initial={{ x: 400, opacity: 0 }}
      animate={{ x: 0, opacity: 1 }}
      exit={{ x: 400, opacity: 0 }}
      transition={DRAWER_SPRING}
      onPointerDown={(e) => e.stopPropagation()}
      className="fixed md:absolute top-16 md:top-3 right-3 bottom-20 md:bottom-3 w-[392px] max-w-[calc(100vw-1.5rem)] z-40 rounded-3xl flex flex-col overflow-hidden bg-white dark:bg-[#14151a] border border-slate-200/85 dark:border-white/12 shadow-xl"
    >
      <div className="px-4 pt-4 pb-3 flex items-center justify-between gap-2 shrink-0">
        <div className="min-w-0">
          <h3 className="text-[15px] font-semibold text-slate-900 dark:text-white">
            Events &amp; Execution Trace
          </h3>
          <p className="text-[11.5px] text-slate-500 dark:text-zinc-400 truncate">
            {effectiveScope === 'workflow' && workflowName
              ? workflowName
              : 'All visual workflows in this wedding'}
          </p>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => void loadEvents()}
            aria-label="Refresh workflow events"
            className="min-h-[44px] min-w-[44px] md:min-h-[32px] md:min-w-[32px] md:w-8 md:h-8 rounded-xl flex items-center justify-center text-slate-600 dark:text-zinc-300 hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close events drawer"
            className="min-h-[44px] min-w-[44px] md:min-h-[32px] md:min-w-[32px] md:w-8 md:h-8 rounded-xl flex items-center justify-center text-slate-600 dark:text-zinc-300 hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      <div className="px-4 pb-3 space-y-2 shrink-0">
        {workflowId && (
          <SalonSegmentedControl
            layoutId="wedding-events-scope"
            ariaLabel="Execution scope"
            compact
            equalWidth
            className="w-full"
            value={scope}
            onChange={setScope}
            options={[
              { value: 'workflow', label: 'Current Workflow' },
              { value: 'wedding', label: 'All Wedding Runs' },
            ]}
          />
        )}
        <SalonSegmentedControl
          layoutId="wedding-events-status"
          ariaLabel="Run status filter"
          compact
          equalWidth
          className="w-full"
          value={statusFilter}
          onChange={setStatusFilter}
          options={[
            { value: 'all', label: 'All' },
            { value: 'completed', label: 'Sent' },
            { value: 'skipped', label: 'Skipped' },
            { value: 'failed', label: 'Failed' },
          ]}
        />
      </div>

      <div className={`flex-1 min-h-0 overflow-y-auto px-4 pb-5 space-y-2.5 ${styles.customScroll}`}>
        {error && (
          <div className="rounded-xl bg-rose-500/10 border border-rose-500/25 px-3 py-2 text-xs text-rose-700 dark:text-rose-300">
            {error}
          </div>
        )}

        {loading && runs.length === 0 ? (
          <div className="py-10 text-center text-xs text-slate-500 dark:text-zinc-400">
            Loading execution ledger...
          </div>
        ) : runs.length === 0 ? (
          <div className="py-10 text-center text-xs text-slate-500 dark:text-zinc-400">
            No workflow runs recorded yet. Click <strong>Test Run</strong> to trace a flow live.
          </div>
        ) : (
          runs.map((run) => {
            const isOpen = expandedRunId === run._id;
            return (
              <div
                key={run._id}
                className="rounded-2xl bg-slate-50/90 dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 overflow-hidden"
              >
                <button
                  type="button"
                  onClick={() => setExpandedRunId(isOpen ? null : run._id)}
                  className="w-full p-3 text-left flex items-start justify-between gap-2 cursor-pointer"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                        {run.workflowName}
                      </span>
                      {run.mode === 'dry_run' && (
                        <span className={`${getWeddingStatusClass('sky')} !px-1.5 !text-[10px]`}>
                          Dry Run
                        </span>
                      )}
                    </div>
                    <WeddingMetaPipeRow
                      className="text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5 tabular-nums"
                      segments={[
                        new Date(run.startedAt).toLocaleString('en-IN'),
                        `${run.sentCount} sent`,
                        `${run.skippedCount} skipped`,
                      ]}
                    />
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span
                      className={`${getWeddingStatusClass(
                        run.status === 'completed'
                          ? 'emerald'
                          : run.status === 'failed'
                          ? 'rose'
                          : 'amber'
                      )} !text-[10px] !font-bold uppercase`}
                    >
                      {run.status}
                    </span>
                    {isOpen ? (
                      <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
                    ) : (
                      <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
                    )}
                  </div>
                </button>

                {isOpen && (
                  <div className="px-3 pb-3 pt-1 border-t border-slate-200/70 dark:border-white/[0.08] space-y-1.5">
                    {(run.nodeTraces || []).map((tr, idx) => (
                      <button
                        key={`${tr.nodeId}-${idx}`}
                        type="button"
                        onClick={() => onFocusNode?.(tr.nodeId)}
                        className="w-full text-left p-2 rounded-xl bg-white dark:bg-[#1c1c22] border border-slate-200/70 dark:border-white/[0.08] hover:border-teal-500/50 flex items-start gap-2 cursor-pointer"
                      >
                        {tr.status === 'passed' ? (
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                        ) : tr.status === 'failed' ? (
                          <AlertCircle className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
                        ) : (
                          <Clock className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                        )}
                        <div className="min-w-0 flex-1">
                          <div className="text-[11.5px] font-semibold text-slate-900 dark:text-white truncate">
                            {tr.nodeLabel || tr.nodeType}
                          </div>
                          <div className="text-[11px] text-slate-600 dark:text-zinc-400 break-words">
                            {tr.message}
                          </div>
                          {tr.skipReason && (
                            <span className="inline-block mt-1 px-1.5 py-0.5 rounded bg-amber-500/12 text-amber-800 dark:text-amber-300 text-[10px] font-mono">
                              {tr.skipReason}
                            </span>
                          )}
                        </div>
                      </button>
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
