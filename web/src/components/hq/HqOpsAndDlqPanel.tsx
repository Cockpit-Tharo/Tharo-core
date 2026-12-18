'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  Cpu,
  Database,
  Loader2,
  Play,
  RefreshCw,
  RotateCcw,
  Server,
  Trash2,
} from 'lucide-react';
import { hqFetch } from '@/lib/hqApi';
import {
  formatUptime,
  HqDeadLetterItem,
  HqOpsOverview,
  HqQueueJobItem,
} from './hqTypes';

interface Props {
  onNotice: (msg: string) => void;
}

export default function HqOpsAndDlqPanel({ onNotice }: Props) {
  const [opsOverview, setOpsOverview] = useState<HqOpsOverview | null>(null);
  const [deadletters, setDeadletters] = useState<HqDeadLetterItem[]>([]);
  const [queues, setQueues] = useState<HqQueueJobItem[]>([]);
  const [dlqFilter, setDlqFilter] = useState<string>('all');
  const [loading, setLoading] = useState(true);
  const [runningJob, setRunningJob] = useState<string | null>(null);
  const [busyRecordId, setBusyRecordId] = useState<string | null>(null);
  const [expandedPayloadId, setExpandedPayloadId] = useState<string | null>(null);

  const fetchOpsData = useCallback(async (filter: string) => {
    const dlqUrl =
      filter === 'all' ? '/ops/deadletters?limit=40' : `/ops/deadletters?status=${filter}&limit=40`;
    const [ovRes, dlqRes, qRes] = await Promise.all([
      hqFetch<HqOpsOverview>('/ops/overview'),
      hqFetch<{ records: HqDeadLetterItem[] }>(dlqUrl),
      hqFetch<{ jobs: HqQueueJobItem[] }>('/ops/queues'),
    ]);
    return { ovRes, dlqRes, qRes };
  }, []);

  const loadOps = useCallback(async () => {
    setLoading(true);
    try {
      const { ovRes, dlqRes, qRes } = await fetchOpsData(dlqFilter);
      if (ovRes.ok) setOpsOverview(ovRes.data);
      if (dlqRes.ok) setDeadletters(dlqRes.data.records || []);
      if (qRes.ok) setQueues(qRes.data.jobs || []);
    } finally {
      setLoading(false);
    }
  }, [dlqFilter, fetchOpsData]);

  useEffect(() => {
    let active = true;
    fetchOpsData(dlqFilter)
      .then(({ ovRes, dlqRes, qRes }) => {
        if (!active) return;
        if (ovRes.ok) setOpsOverview(ovRes.data);
        if (dlqRes.ok) setDeadletters(dlqRes.data.records || []);
        if (qRes.ok) setQueues(qRes.data.jobs || []);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [dlqFilter, fetchOpsData]);

  const runManualJob = async (
    job: 'dispatch_sweep' | 'sync_templates' | 'cogs_rollup' | 'flush_report_cache' | 'flush_platform_cache'
  ) => {
    if (runningJob) return;
    setRunningJob(job);
    try {
      const res = await hqFetch<{ success?: boolean; error?: string }>('/ops/run-job', {
        method: 'POST',
        body: JSON.stringify({ job }),
      });
      if (res.ok) {
        onNotice(`Executed ops job "${job.replace(/_/g, ' ')}"`);
        await loadOps();
      } else {
        onNotice(res.data?.error || `Failed to run ${job}`);
      }
    } finally {
      setRunningJob(null);
    }
  };

  const replayDeadLetter = async (id: string) => {
    setBusyRecordId(id);
    try {
      const res = await hqFetch<{ success?: boolean; error?: string }>(
        `/ops/deadletters/${id}/replay`,
        { method: 'POST' }
      );
      if (res.ok) {
        onNotice('Dead-letter payload replayed');
        await loadOps();
      } else {
        onNotice(res.data?.error || 'Replay failed');
      }
    } finally {
      setBusyRecordId(null);
    }
  };

  const replayAllPending = async () => {
    setRunningJob('replay_all');
    try {
      const res = await hqFetch<{ replayedCount?: number; failedCount?: number; error?: string }>(
        '/ops/deadletters/replay-all-pending',
        { method: 'POST' }
      );
      if (res.ok) {
        onNotice(
          `Replayed ${res.data?.replayedCount ?? 0} pending webhooks (${res.data?.failedCount ?? 0} failed)`
        );
        await loadOps();
      } else {
        onNotice(res.data?.error || 'Batch replay failed');
      }
    } finally {
      setRunningJob(null);
    }
  };

  const handleQueueAction = async (id: string, action: 'retry' | 'cancel') => {
    setBusyRecordId(id);
    try {
      const res = await hqFetch<{ success?: boolean; error?: string }>(
        `/ops/queues/${id}/action`,
        {
          method: 'POST',
          body: JSON.stringify({ action }),
        }
      );
      if (res.ok) {
        onNotice(`Queue job ${action === 'retry' ? 'retried' : 'cancelled'}`);
        await loadOps();
      } else {
        onNotice(res.data?.error || 'Queue action failed');
      }
    } finally {
      setBusyRecordId(null);
    }
  };

  return (
    <div className="space-y-3">
      {/* Live Runtime Telemetry */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-2xl border border-black/[0.08] dark:border-white/[0.1] bg-white/95 dark:bg-[#14161c]/95 p-4">
          <div className="flex items-center justify-between text-[12px] text-[#5c6670] dark:text-[#9ca3af]">
            <span>Kernel Runtime & RAM</span>
            <Cpu className="h-4 w-4" />
          </div>
          <div className="mt-2 text-[20px] font-semibold tabular-nums">
            {opsOverview ? `${opsOverview.runtime.rssMb} MB RSS` : '—'}
          </div>
          <div className="text-[11px] text-[#5c6670] dark:text-[#9ca3af] tabular-nums mt-0.5">
            {opsOverview
              ? `Heap ${opsOverview.runtime.heapUsedMb}/${opsOverview.runtime.heapTotalMb} MB · Up ${formatUptime(opsOverview.runtime.uptimeSeconds)}`
              : 'Loading'}
          </div>
        </div>

        <div className="rounded-2xl border border-black/[0.08] dark:border-white/[0.1] bg-white/95 dark:bg-[#14161c]/95 p-4">
          <div className="flex items-center justify-between text-[12px] text-[#5c6670] dark:text-[#9ca3af]">
            <span>MongoDB & Redis</span>
            <Database className="h-4 w-4" />
          </div>
          <div className="mt-2 text-[20px] font-semibold">
            {opsOverview
              ? opsOverview.runtime.mongoConnected
                ? 'Mongo Connected'
                : 'Mongo Disconnected'
              : '—'}
          </div>
          <div className="text-[11px] text-[#5c6670] dark:text-[#9ca3af] mt-0.5">
            Redis: {opsOverview?.runtime.redisAvailable ? 'Connected' : 'In-Memory Fallback'} ·{' '}
            {opsOverview?.runtime.bullmqEnabled ? 'BullMQ' : 'Mongo Ticker'}
          </div>
        </div>

        <div className="rounded-2xl border border-black/[0.08] dark:border-white/[0.1] bg-white/95 dark:bg-[#14161c]/95 p-4">
          <div className="flex items-center justify-between text-[12px] text-[#5c6670] dark:text-[#9ca3af]">
            <span>Webhook Dead Letters</span>
            <Server className="h-4 w-4" />
          </div>
          <div className="mt-2 text-[20px] font-semibold tabular-nums">
            {opsOverview ? `${opsOverview.deadletters.pending} Pending` : '—'}
          </div>
          <div className="text-[11px] text-[#5c6670] dark:text-[#9ca3af] tabular-nums mt-0.5">
            {opsOverview
              ? `${opsOverview.deadletters.unresolvable} unresolvable · ${opsOverview.deadletters.replayed} replayed`
              : '—'}
          </div>
        </div>

        <div className="rounded-2xl border border-black/[0.08] dark:border-white/[0.1] bg-white/95 dark:bg-[#14161c]/95 p-4">
          <div className="flex items-center justify-between text-[12px] text-[#5c6670] dark:text-[#9ca3af]">
            <span>Scheduled Queue</span>
            <Activity className="h-4 w-4" />
          </div>
          <div className="mt-2 text-[20px] font-semibold tabular-nums">
            {opsOverview ? `${opsOverview.queues.pending} Queued` : '—'}
          </div>
          <div className="text-[11px] text-[#5c6670] dark:text-[#9ca3af] tabular-nums mt-0.5">
            {opsOverview
              ? `${opsOverview.queues.processing} processing · ${opsOverview.queues.failed} failed`
              : '—'}
          </div>
        </div>
      </div>

      {/* Manual Operations Triggers */}
      <div className="rounded-2xl border border-black/[0.08] dark:border-white/[0.1] bg-white/95 dark:bg-[#14161c]/95 p-3.5 flex flex-wrap items-center justify-between gap-2">
        <div className="text-[12.5px] font-semibold">Manual Maintenance & Cron Actions</div>
        <div className="flex flex-wrap items-center gap-2">
          {(
            [
              { id: 'dispatch_sweep', label: 'Run Queue Sweep' },
              { id: 'sync_templates', label: 'Sync Meta Templates' },
              { id: 'cogs_rollup', label: 'Rollup COGS' },
              { id: 'flush_report_cache', label: 'Flush Report Cache' },
              { id: 'flush_platform_cache', label: 'Flush Config Cache' },
            ] as const
          ).map((btn) => (
            <button
              key={btn.id}
              type="button"
              disabled={Boolean(runningJob)}
              onClick={() => void runManualJob(btn.id)}
              className="h-8 px-3 rounded-xl border border-black/[0.1] dark:border-white/[0.12] hover:bg-black/[0.04] dark:hover:bg-white/[0.06] text-[12px] font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              {runningJob === btn.id ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Play className="h-3 w-3" />
              )}
              <span>{btn.label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Webhook Dead-Letter Table */}
      <div className="rounded-2xl border border-black/[0.08] dark:border-white/[0.1] bg-white/95 dark:bg-[#14161c]/95 overflow-hidden">
        <div className="px-4 py-3 border-b border-black/[0.06] dark:border-white/[0.08] flex flex-wrap items-center justify-between gap-2">
          <div className="text-[13.5px] font-semibold">Webhook Dead-Letter Queue (DLQ)</div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex items-center h-8 p-[3px] rounded-xl bg-black/[0.04] dark:bg-white/[0.06]">
              {['all', 'pending_replay', 'unresolvable', 'replayed'].map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setDlqFilter(st)}
                  className={`h-[26px] px-2.5 rounded-[9px] text-[11.5px] font-semibold capitalize cursor-pointer ${
                    dlqFilter === st
                      ? 'bg-white dark:bg-[#23262f] text-[#111827] dark:text-white shadow-sm'
                      : 'text-[#5c6670] dark:text-[#9ca3af]'
                  }`}
                >
                  {st.replace('_', ' ')}
                </button>
              ))}
            </div>
            <button
              type="button"
              disabled={Boolean(runningJob) || (opsOverview?.deadletters.pending || 0) === 0}
              onClick={() => void replayAllPending()}
              className="h-8 px-3 rounded-xl bg-[#111827] dark:bg-white text-white dark:text-[#111827] text-[12px] font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-45"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Replay Pending</span>
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-[12px]">
            <thead>
              <tr className="border-b border-black/[0.08] dark:border-white/[0.1] text-[#5c6670] dark:text-[#9ca3af]">
                <th className="py-2 px-3 text-center font-semibold border-r border-black/[0.06] dark:border-white/[0.08]">
                  Source / Phone ID
                </th>
                <th className="py-2 px-3 text-center font-semibold border-r border-black/[0.06] dark:border-white/[0.08]">
                  Error
                </th>
                <th className="py-2 px-3 text-center font-semibold border-r border-black/[0.06] dark:border-white/[0.08]">
                  Status & Retries
                </th>
                <th className="py-2 px-3 text-center font-semibold">Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading && deadletters.length === 0 ? (
                <tr>
                  <td colSpan={4} className="py-8 text-center text-[#5c6670]">
                    Loading dead letters
                  </td>
                </tr>
              ) : deadletters.length === 0 ? (
                <tr>
                  <td colSpan={4} className="py-8 text-center text-[#5c6670] dark:text-[#9ca3af]">
                    Zero webhook dead-letter failures
                  </td>
                </tr>
              ) : (
                deadletters.map((item) => (
                  <React.Fragment key={item._id}>
                    <tr className="border-b last:border-b-0 border-black/[0.06] dark:border-white/[0.08]">
                      <td className="py-2 px-3 align-middle text-left border-r border-black/[0.06] dark:border-white/[0.08]">
                        <div className="font-semibold">{item.source}</div>
                        <div className="text-[11px] font-mono text-[#5c6670] dark:text-[#9ca3af]">
                          {item.incomingPhoneNumberId || 'no phone id'}
                        </div>
                      </td>
                      <td className="py-2 px-3 align-middle text-left border-r border-black/[0.06] dark:border-white/[0.08]">
                        <div className="break-words">{item.errorMessage}</div>
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedPayloadId((p) => (p === item._id ? null : item._id))
                          }
                          className="text-[11px] underline text-[#5c6670] mt-0.5 cursor-pointer"
                        >
                          {expandedPayloadId === item._id ? 'Hide payload' : 'Inspect payload'}
                        </button>
                      </td>
                      <td className="py-2 px-3 align-middle text-center tabular-nums border-r border-black/[0.06] dark:border-white/[0.08]">
                        <div className="font-semibold capitalize">{item.status.replace('_', ' ')}</div>
                        <div className="text-[11px] text-[#5c6670]">
                          {item.retryCount} / {item.maxRetries} retries
                        </div>
                      </td>
                      <td className="py-2 px-3 align-middle text-center">
                        <button
                          type="button"
                          disabled={busyRecordId === item._id || item.status === 'replayed'}
                          onClick={() => void replayDeadLetter(item._id)}
                          className="h-7 px-2.5 rounded-lg border border-black/[0.1] dark:border-white/[0.12] text-[11.5px] font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-45"
                        >
                          <RefreshCw className="h-3 w-3" />
                          <span>Replay</span>
                        </button>
                      </td>
                    </tr>
                    {expandedPayloadId === item._id && (
                      <tr className="border-b border-black/[0.06] dark:border-white/[0.08] bg-black/[0.02] dark:bg-white/[0.03]">
                        <td colSpan={4} className="p-3 font-mono text-[11px] break-all">
                          {item.payloadPreview}
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Scheduled Queue Backlog */}
      <div className="rounded-2xl border border-black/[0.08] dark:border-white/[0.1] bg-white/95 dark:bg-[#14161c]/95 overflow-hidden">
        <div className="px-4 py-3 border-b border-black/[0.06] dark:border-white/[0.08] flex items-center justify-between">
          <div className="text-[13.5px] font-semibold">Pending & Failed Scheduled Jobs</div>
          <button
            type="button"
            onClick={() => void loadOps()}
            className="h-8 px-2.5 rounded-xl border border-black/[0.1] dark:border-white/[0.12] text-[11.5px] font-semibold inline-flex items-center gap-1 cursor-pointer"
          >
            <RefreshCw className="h-3 w-3" />
            <span>Refresh</span>
          </button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-[12px]">
            <thead>
              <tr className="border-b border-black/[0.08] dark:border-white/[0.1] text-[#5c6670] dark:text-[#9ca3af]">
                <th className="py-2 px-3 text-center font-semibold border-r border-black/[0.06] dark:border-white/[0.08]">
                  Job Type & Recipient
                </th>
                <th className="py-2 px-3 text-center font-semibold border-r border-black/[0.06] dark:border-white/[0.08]">
                  Status / Error
                </th>
                <th className="py-2 px-3 text-center font-semibold border-r border-black/[0.06] dark:border-white/[0.08]">
                  Scheduled At
                </th>
                <th className="py-2 px-3 text-center font-semibold">Actions</th>
              </tr>
            </thead>
            <tbody>
              {queues.length === 0 ? (
                <tr>
                  <td colSpan={4} className="py-8 text-center text-[#5c6670] dark:text-[#9ca3af]">
                    Queue backlog is clear
                  </td>
                </tr>
              ) : (
                queues.map((job) => (
                  <tr
                    key={job._id}
                    className="border-b last:border-b-0 border-black/[0.06] dark:border-white/[0.08]"
                  >
                    <td className="py-2 px-3 align-middle text-left border-r border-black/[0.06] dark:border-white/[0.08]">
                      <div className="font-semibold">{job.jobType.replace(/_/g, ' ')}</div>
                      <div className="text-[11px] text-[#5c6670] tabular-nums">
                        {job.recipientPhone || job.recipientBsuid || 'system'}
                      </div>
                    </td>
                    <td className="py-2 px-3 align-middle text-left border-r border-black/[0.06] dark:border-white/[0.08]">
                      <div className="font-semibold capitalize">
                        {job.status} ({job.attempts} attempts)
                      </div>
                      {job.lastError && (
                        <div className="text-[11px] text-rose-600 dark:text-rose-400 break-words">
                          {job.lastError}
                        </div>
                      )}
                    </td>
                    <td className="py-2 px-3 align-middle text-center tabular-nums border-r border-black/[0.06] dark:border-white/[0.08]">
                      {new Date(job.scheduledAt).toLocaleString('en-IN')}
                    </td>
                    <td className="py-2 px-3 align-middle text-center">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={busyRecordId === job._id}
                          onClick={() => void handleQueueAction(job._id, 'retry')}
                          className="h-7 px-2 rounded-lg border border-black/[0.1] dark:border-white/[0.12] text-[11px] font-semibold cursor-pointer"
                        >
                          Retry
                        </button>
                        <button
                          type="button"
                          disabled={busyRecordId === job._id}
                          onClick={() => void handleQueueAction(job._id, 'cancel')}
                          aria-label="Cancel queue job"
                          className="h-7 w-7 rounded-lg inline-flex items-center justify-center text-rose-600 hover:bg-rose-500/10 cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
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
  );
}
