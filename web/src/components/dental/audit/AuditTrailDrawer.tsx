'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { MotionConfig, motion, AnimatePresence } from 'framer-motion';
import { X, Shield, RefreshCw, AlertCircle } from 'lucide-react';
import { apiClient } from '@/lib/api';
import { DentalAuditLog } from '@/types/dental';

const SHEET_SPRING = { type: 'spring' as const, stiffness: 420, damping: 34, mass: 0.85 };

interface AuditTrailDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  branchId: string;
}

const ACTION_LABELS: Record<string, string> = {
  INVOICE_EDIT: 'Invoice Edited',
  DISCOUNT_OVERRIDE: 'Discount Override',
  REFUND_ISSUED: 'Refund or Invoice Voided',
  PATIENT_DELETED: 'Patient Deleted',
  STOCK_ADJUSTMENT: 'Stock Adjusted',
  PRICE_MODIFIED: 'Service Price Changed',
  CHAIR_MAINTENANCE: 'Chair Status Changed',
  HOLIDAY_ADDED: 'Holiday Marked',
  BULK_IMPORT: 'Bulk CSV Imported'
};

export const AuditTrailDrawer: React.FC<AuditTrailDrawerProps> = ({
  isOpen,
  onClose,
  branchId
}) => {
  const [logs, setLogs] = useState<DentalAuditLog[]>([]);
  const [loading, setLoading] = useState(false);
  const [actionFilter, setActionFilter] = useState('all');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const fetchLogs = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const qs = new URLSearchParams({
        branchId,
        action: actionFilter,
        limit: '100'
      });
      const res = await apiClient<{ logs: DentalAuditLog[] }>(`/api/dental/audit-logs?${qs.toString()}`);
      setLogs(res?.logs || []);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to fetch audit trail');
    } finally {
      setLoading(false);
    }
  }, [branchId, actionFilter]);

  useEffect(() => {
    if (isOpen) fetchLogs();
  }, [isOpen, fetchLogs]);

  return (
    <MotionConfig reducedMotion="user">
      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex justify-end backdrop-blur-md bg-slate-900/15 dark:bg-black/35"
            onClick={onClose}
          >
            <motion.div
              initial={{ x: '100%' }}
              animate={{ x: 0 }}
              exit={{ x: '100%' }}
              transition={SHEET_SPRING}
              onClick={e => e.stopPropagation()}
              className="w-full max-w-xl h-full bg-white/95 dark:bg-[#1C1C22]/95 border-l border-slate-200/80 dark:border-white/10 shadow-2xl flex flex-col"
            >
              <div className="p-5 border-b border-slate-200/80 dark:border-white/10 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <Shield className="w-5 h-5 text-teal-600" />
                  <div>
                    <h2 className="text-base font-bold text-slate-900 dark:text-white">
                      Immutable Clinic Audit Trail
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Financial overrides, deletions, price edits, and governance logs
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onClose}
                  className="p-1.5 rounded-xl border border-slate-200 dark:border-white/10 text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="px-5 py-3 border-b border-slate-100 dark:border-white/10 flex items-center justify-between gap-2">
                <select
                  value={actionFilter}
                  onChange={e => setActionFilter(e.target.value)}
                  className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#121216] text-xs text-slate-900 dark:text-white"
                >
                  <option value="all">All Audited Actions</option>
                  {Object.entries(ACTION_LABELS).map(([key, label]) => (
                    <option key={key} value={key}>
                      {label}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={fetchLogs}
                  className="p-2 rounded-xl border border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-300 cursor-pointer"
                  title="Refresh Audit Logs"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto p-5 space-y-3">
                {errorMsg && (
                  <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-500/30 text-xs text-rose-700 dark:text-rose-300 flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>{errorMsg}</span>
                  </div>
                )}

                {loading ? (
                  <div className="text-center py-12 text-xs text-slate-400">Loading audit logs...</div>
                ) : logs.length === 0 ? (
                  <div className="text-center py-12 text-xs text-slate-500 dark:text-slate-400">
                    No audit events recorded yet for this filter.
                  </div>
                ) : (
                  logs.map(log => (
                    <div
                      key={log._id}
                      className="p-3.5 rounded-xl bg-slate-50 dark:bg-[#121216] border border-slate-200/80 dark:border-white/10 space-y-1.5 text-xs"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-slate-900 dark:text-white">
                          {ACTION_LABELS[log.action] || log.action}
                        </span>
                        <span className="text-[11px] text-slate-400 tabular-nums">
                          {new Date(log.timestamp).toLocaleString('en-IN', {
                            day: '2-digit',
                            month: 'short',
                            hour: '2-digit',
                            minute: '2-digit'
                          })}
                        </span>
                      </div>
                      {log.entityLabel && (
                        <div className="font-medium text-teal-700 dark:text-teal-300">
                          {log.entityLabel}
                        </div>
                      )}
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        Actor: {log.actorName} ({log.actorRole}) · Branch: {log.branchId}
                      </div>
                      {log.diff && (log.diff.before !== undefined || log.diff.after !== undefined) && (
                        <div className="p-2 rounded-lg bg-white dark:bg-[#1C1C22] border border-slate-200/70 dark:border-white/10 text-[11px] text-slate-600 dark:text-slate-300">
                          {log.diff.before !== undefined && (
                            <div>Before: {JSON.stringify(log.diff.before)}</div>
                          )}
                          {log.diff.after !== undefined && (
                            <div>After: {JSON.stringify(log.diff.after)}</div>
                          )}
                        </div>
                      )}
                    </div>
                  ))
                )}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </MotionConfig>
  );
};
