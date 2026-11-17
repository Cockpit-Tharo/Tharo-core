'use client';

import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { apiClient } from '@/lib/api';
import { WorkflowRunRecord } from './AutomationTypes';
import { X, RefreshCw, ChevronDown, ChevronRight } from 'lucide-react';
import styles from './AutomationStudio.module.css';

interface WorkflowRunLogsDrawerProps {
  workflowId: string;
  workflowName: string;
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
  onClose
}) => {
  const [runs, setRuns] = useState<WorkflowRunRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [expandedRunId, setExpandedRunId] = useState<string | null>(null);
  const [refreshNonce, setRefreshNonce] = useState(0);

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

      <div className={`flex-1 overflow-y-auto px-4 pb-5 space-y-2.5 ${styles.customScroll}`}>
        {loading ? (
          <div className="py-12 text-center text-[12px] text-slate-500 dark:text-zinc-400">
            Loading execution runs...
          </div>
        ) : runs.length === 0 ? (
          <div className="py-12 text-center px-4 text-[12.5px] text-slate-500 dark:text-zinc-400 leading-relaxed">
            No live customer runs recorded yet. Activate this workflow or enroll contacts from Contacts and Chats.
          </div>
        ) : (
          runs.map((run) => {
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
                      <span className="text-slate-400 dark:text-zinc-500">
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
                    {run.steps.map((step, idx) => (
                      <div key={`${step.nodeId}-${idx}`} className="text-[11.5px]">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-slate-800 dark:text-zinc-200">
                            {idx + 1}. {step.nodeLabel}
                          </span>
                          <span className="text-[10.5px] text-slate-500 dark:text-zinc-400">
                            {step.status}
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
