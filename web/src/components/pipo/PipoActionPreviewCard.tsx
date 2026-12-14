'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Check,
  CheckCircle2,
  Clock,
  ExternalLink,
  Loader2,
  Lock,
  Pause,
  Pencil,
  Play,
  RotateCcw,
  ShieldAlert,
  X,
  XCircle
} from 'lucide-react';

export interface PipoStagedField {
  key: string;
  label: string;
  value: string;
  previousValue?: string;
  editable?: boolean;
  inputType?: 'text' | 'number' | 'date' | 'time' | 'select';
  options?: string[];
}

export interface PipoStagedStep {
  stepId: string;
  order: number;
  toolName: string;
  domain: string;
  title: string;
  subtitle?: string;
  riskTier: 'T0' | 'T1' | 'T2' | 'T3';
  enabledByDefault: boolean;
  dependsOnStepIds: string[];
  validatedArgs: Record<string, unknown>;
  previewFields: PipoStagedField[];
  preFlightWarnings: string[];
  deepLinkTab?: string;
  undoSupported: boolean;
  reversibleNote?: string;
}

export interface PipoStagedActionData {
  stagedActionId: string;
  planTitle: string;
  planSummary: string;
  riskTier: 'T1' | 'T2' | 'T3';
  timerMode: 'AUTO_COUNTDOWN' | 'MANUAL_ONLY';
  countdownSeconds: number;
  expiresAt: string;
  steps: PipoStagedStep[];
}

export interface PipoExecutedStepResult {
  stepId: string;
  toolName: string;
  title: string;
  status: 'EXECUTED' | 'SKIPPED' | 'FAILED' | 'UNDONE';
  summary: string;
  affectedModel?: string;
  affectedId?: string;
  undoToken?: string;
  undoSupported: boolean;
  deepLinkTab?: string;
  error?: string;
}

export interface PipoDisambiguationData {
  stepId: string;
  fieldKey: string;
  entityType: string;
  prompt: string;
  candidates: Array<{ id: string; label: string; subtitle?: string }>;
}

export interface PipoFactualCard {
  title: string;
  subtitle?: string;
  badge?: string;
  metrics?: Array<{ label: string; value: string }>;
  deepLinkTab?: string;
  entityId?: string;
}

interface PipoActionPreviewCardProps {
  stagedAction: PipoStagedActionData;
  status: 'PENDING' | 'EXECUTED' | 'CANCELLED';
  executionResults?: PipoExecutedStepResult[];
  isExecuting?: boolean;
  errorMessage?: string | null;
  undoingStepToken?: string | null;
  vertical?: string;
  onConfirm: (enabledStepIds: string[], inlineOverrides: Record<string, Record<string, string>>) => void;
  onCancel: () => void;
  onUndoStep: (undoToken: string, stepId: string) => void;
  onNavigateSubTab?: (subTab: string) => void;
}

const BROKER_TAB_LABELS: Record<string, string> = {
  dashboard: 'Cockpit',
  leads: 'Clients',
  clients: 'Clients',
  properties: 'Properties',
  site_visits: 'Site Visits',
  deals: 'Deals',
  rental_mgmt: 'Assets & Leases',
  assets: 'Assets & Leases',
  commissions: 'Finance',
  finance: 'Finance',
  marketing: 'Growth & Portals',
  growth: 'Growth & Portals'
};

const SALON_TAB_LABELS: Record<string, string> = {
  dashboard: 'Dashboard',
  schedule: 'Schedule',
  waitlist: 'Waitlist',
  clients: 'Clients',
  loyalty: 'Loyalty & Packages',
  forms: 'Digital Forms',
  services: 'Service Menu',
  pos: 'Point of Sale',
  invoices: 'Invoices',
  expenses: 'Expenses',
  staff: 'Staff & Shifts',
  payroll: 'Payroll',
  inventory: 'Inventory'
};

function getTabLabel(subTab: string, vertical?: string): string {
  const v = String(vertical || '').toLowerCase();
  if (v === 'salon') return SALON_TAB_LABELS[subTab] || subTab;
  return BROKER_TAB_LABELS[subTab] || SALON_TAB_LABELS[subTab] || subTab;
}

export const PipoActionPreviewCard: React.FC<PipoActionPreviewCardProps> = ({
  stagedAction,
  status,
  executionResults,
  isExecuting = false,
  errorMessage = null,
  undoingStepToken = null,
  vertical,
  onConfirm,
  onCancel,
  onUndoStep,
  onNavigateSubTab
}) => {
  const [enabledMap, setEnabledMap] = useState<Record<string, boolean>>(() => {
    const map: Record<string, boolean> = {};
    for (const step of stagedAction.steps) {
      map[step.stepId] = step.enabledByDefault !== false;
    }
    return map;
  });

  const [editingStepId, setEditingStepId] = useState<string | null>(null);
  const [overrides, setOverrides] = useState<Record<string, Record<string, string>>>({});

  const isAutoTimer = stagedAction.timerMode === 'AUTO_COUNTDOWN' && stagedAction.countdownSeconds > 0;
  const [secondsLeft, setSecondsLeft] = useState<number>(isAutoTimer ? stagedAction.countdownSeconds : 0);
  const [isPaused, setIsPaused] = useState<boolean>(!isAutoTimer);
  const autoFiredRef = useRef<boolean>(false);
  const wasExecutingRef = useRef<boolean>(false);

  // Reset countdown timer & auto-fire guard cleanly if confirm fails and card stays PENDING
  useEffect(() => {
    if (wasExecutingRef.current && !isExecuting && status === 'PENDING') {
      autoFiredRef.current = false;
      queueMicrotask(() => {
        setSecondsLeft(isAutoTimer ? stagedAction.countdownSeconds : 0);
        setIsPaused(true);
      });
    }
    wasExecutingRef.current = isExecuting;
  }, [isExecuting, status, isAutoTimer, stagedAction.countdownSeconds]);

  // Compute effective enabled steps (if an upstream step is unchecked, downstream dependent steps auto-disable)
  const effectiveEnabledMap = useMemo(() => {
    const out: Record<string, boolean> = {};
    for (const step of stagedAction.steps) {
      const selfOn = enabledMap[step.stepId] !== false;
      const depOff = (step.dependsOnStepIds || []).some((depId) => out[depId] === false);
      out[step.stepId] = selfOn && !depOff;
    }
    return out;
  }, [enabledMap, stagedAction.steps]);

  const enabledStepIds = useMemo(
    () => stagedAction.steps.filter((s) => effectiveEnabledMap[s.stepId]).map((s) => s.stepId),
    [stagedAction.steps, effectiveEnabledMap]
  );

  // Live 1s countdown timer for T1/T2 safe plans (strictly never active on T3 MANUAL_ONLY)
  useEffect(() => {
    if (status !== 'PENDING' || !isAutoTimer || isPaused || isExecuting) return;
    if (enabledStepIds.length === 0) return;

    if (secondsLeft <= 0) {
      if (!autoFiredRef.current) {
        autoFiredRef.current = true;
        onConfirm(enabledStepIds, overrides);
      }
      return;
    }

    const timer = window.setTimeout(() => {
      setSecondsLeft((prev) => Math.max(0, prev - 1));
    }, 1000);

    return () => window.clearTimeout(timer);
  }, [status, isAutoTimer, isPaused, isExecuting, secondsLeft, enabledStepIds, overrides, onConfirm]);

  const pauseTimer = () => {
    setIsPaused(true);
  };

  const toggleStep = (stepId: string) => {
    pauseTimer();
    setEnabledMap((prev) => ({ ...prev, [stepId]: !prev[stepId] }));
  };

  const updateFieldOverride = (stepId: string, fieldKey: string, value: string) => {
    pauseTimer();
    setOverrides((prev) => ({
      ...prev,
      [stepId]: {
        ...(prev[stepId] || {}),
        [fieldKey]: value
      }
    }));
  };

  // RENDER 1: Cancelled state
  if (status === 'CANCELLED') {
    return (
      <div className="rounded-2xl bg-slate-900/[0.04] dark:bg-white/[0.05] border border-slate-200/80 dark:border-white/10 p-3 text-[11.5px] text-slate-600 dark:text-zinc-400 flex items-center gap-2">
        <XCircle className="w-3.5 h-3.5 shrink-0 text-slate-400 dark:text-zinc-500" />
        <span className="whitespace-normal break-words">
          Preview cancelled for <strong className="text-slate-700 dark:text-zinc-200">{stagedAction.planTitle}</strong>. No changes made.
        </span>
      </div>
    );
  }

  // RENDER 2: Executed Receipt with Independent Per-Step Undo!
  if (status === 'EXECUTED' && executionResults) {
    const doneCount = executionResults.filter((r) => r.status === 'EXECUTED').length;
    const undoneCount = executionResults.filter((r) => r.status === 'UNDONE').length;
    const skippedCount = executionResults.filter((r) => r.status === 'SKIPPED').length;

    return (
      <div className="rounded-2xl bg-white/85 dark:bg-white/[0.06] border border-slate-200/85 dark:border-white/[0.11] p-3 space-y-2.5">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="text-[12px] font-semibold text-slate-900 dark:text-zinc-100 leading-snug whitespace-normal break-words">
              {stagedAction.planTitle}
            </div>
            <div className="text-[11px] text-slate-500 dark:text-zinc-400 tabular-nums mt-0.5">
              {doneCount} active
              {undoneCount > 0 ? ` · ${undoneCount} undone` : ''}
              {skippedCount > 0 ? ` · ${skippedCount} skipped` : ''}
            </div>
          </div>
          <span className="px-2 py-0.5 rounded-lg bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 text-[10.5px] font-semibold shrink-0">
            Executed
          </span>
        </div>

        <div className="divide-y divide-slate-200/70 dark:divide-white/[0.08]">
          {executionResults.map((step, idx) => {
            const isUndoing = Boolean(step.undoToken && undoingStepToken === step.undoToken);
            return (
              <div key={step.stepId} className="py-2 first:pt-0.5 last:pb-0 space-y-1">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-start gap-1.5 min-w-0">
                    <span className="text-[10.5px] font-semibold tabular-nums text-slate-400 dark:text-zinc-500 mt-0.5 shrink-0">
                      {idx + 1}.
                    </span>
                    <div className="min-w-0">
                      <div className="text-[11.5px] font-semibold text-slate-800 dark:text-zinc-100 leading-snug whitespace-normal break-words">
                        {step.title}
                      </div>
                      <p className="text-[11px] text-slate-600 dark:text-zinc-300 leading-snug whitespace-normal break-words mt-0.5">
                        {step.summary}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {step.status === 'EXECUTED' && step.undoSupported && step.undoToken && (
                      <button
                        type="button"
                        onClick={() => onUndoStep(step.undoToken!, step.stepId)}
                        disabled={isUndoing}
                        className="h-6 px-2 rounded-lg bg-slate-900/[0.06] dark:bg-white/[0.09] hover:bg-slate-900/[0.12] dark:hover:bg-white/[0.16] text-[10.5px] font-semibold text-slate-700 dark:text-zinc-200 flex items-center gap-1 transition-colors cursor-pointer disabled:opacity-50"
                      >
                        {isUndoing ? (
                          <Loader2 className="w-3 h-3 animate-spin" />
                        ) : (
                          <RotateCcw className="w-3 h-3" />
                        )}
                        <span>Undo</span>
                      </button>
                    )}
                    {step.status === 'UNDONE' && (
                      <span className="px-1.5 py-0.5 rounded-md bg-slate-200/80 dark:bg-white/10 text-slate-600 dark:text-zinc-400 text-[10px] font-medium">
                        Undone
                      </span>
                    )}
                    {step.status === 'SKIPPED' && (
                      <span className="px-1.5 py-0.5 rounded-md bg-slate-100 dark:bg-white/[0.07] text-slate-500 dark:text-zinc-400 text-[10px] font-medium">
                        Skipped
                      </span>
                    )}
                    {step.status === 'FAILED' && (
                      <span className="px-1.5 py-0.5 rounded-md bg-rose-500/12 text-rose-700 dark:text-rose-300 text-[10px] font-medium">
                        Failed
                      </span>
                    )}
                  </div>
                </div>

                {step.status === 'EXECUTED' && step.deepLinkTab && onNavigateSubTab && (
                  <button
                    type="button"
                    onClick={() => onNavigateSubTab(step.deepLinkTab!)}
                    className="ml-4 text-[10.5px] font-medium text-[#008069] dark:text-emerald-400 hover:underline inline-flex items-center gap-1 cursor-pointer"
                  >
                    <span>Open in {getTabLabel(step.deepLinkTab, vertical)}</span>
                    <ExternalLink className="w-2.5 h-2.5" />
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  // RENDER 3: Pending Staged Preview Card (With Countdown Timer + Per-Step Toggle + Inline Edit)
  const isMulti = stagedAction.steps.length > 1;
  const progressPct =
    isAutoTimer && stagedAction.countdownSeconds > 0
      ? Math.round((secondsLeft / stagedAction.countdownSeconds) * 100)
      : 0;

  return (
    <div className="rounded-2xl bg-white/88 dark:bg-white/[0.06] border border-slate-200/90 dark:border-white/[0.12] overflow-hidden">
      {/* Subtle Top Countdown Hairline (T1/T2 auto-countdown only) */}
      {isAutoTimer && (
        <div className="h-[2.5px] w-full bg-slate-200/70 dark:bg-white/[0.08]">
          <div
            className="h-full bg-[#008069] dark:bg-emerald-400 transition-[width] duration-1000 linear"
            style={{ width: `${progressPct}%` }}
          />
        </div>
      )}

      <div className="p-3 space-y-2.5">
        {/* Card Header */}
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="text-[12.5px] font-semibold text-slate-900 dark:text-zinc-100 leading-snug whitespace-normal break-words">
              {stagedAction.planTitle}
            </div>
            <p className="text-[11px] text-slate-500 dark:text-zinc-400 leading-snug whitespace-normal break-words mt-0.5">
              {stagedAction.planSummary}
            </p>
          </div>
          {stagedAction.timerMode === 'MANUAL_ONLY' ? (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-amber-500/12 text-amber-800 dark:text-amber-300 text-[10.5px] font-semibold shrink-0">
              <Lock className="w-3 h-3" />
              <span>Approval</span>
            </span>
          ) : (
            <button
              type="button"
              onClick={() => setIsPaused((p) => !p)}
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-slate-900/[0.06] dark:bg-white/[0.09] hover:bg-slate-900/[0.11] text-slate-700 dark:text-zinc-200 text-[10.5px] font-semibold tabular-nums shrink-0 cursor-pointer transition-colors"
              title={isPaused ? 'Resume auto-run timer' : 'Pause auto-run timer'}
            >
              {isPaused ? <Play className="w-2.5 h-2.5" /> : <Pause className="w-2.5 h-2.5" />}
              <span>{isPaused ? `Paused (${secondsLeft}s)` : `${secondsLeft}s`}</span>
            </button>
          )}
        </div>

        {/* Multi-step selection hint */}
        {isMulti && (
          <div className="flex items-center justify-between text-[10.5px] text-slate-500 dark:text-zinc-400 tabular-nums">
            <span>
              {enabledStepIds.length} of {stagedAction.steps.length} tasks selected
            </span>
            <span>Uncheck any task to skip it</span>
          </div>
        )}

        {/* Steps List */}
        <div className="space-y-2">
          {stagedAction.steps.map((step, idx) => {
            const isSelfEnabled = enabledMap[step.stepId] !== false;
            const isEffectiveEnabled = effectiveEnabledMap[step.stepId];
            const isBlockedByDep = isSelfEnabled && !isEffectiveEnabled;
            const isEditing = editingStepId === step.stepId;
            const hasEditable = step.previewFields.some((f) => f.editable);

            return (
              <div
                key={step.stepId}
                className={`rounded-xl border p-2.5 transition-opacity ${
                  isEffectiveEnabled
                    ? 'bg-[#eef1f6]/75 dark:bg-[#14161c]/80 border-slate-200/80 dark:border-white/[0.09]'
                    : 'bg-slate-100/60 dark:bg-white/[0.03] border-slate-200/50 dark:border-white/[0.05] opacity-60'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-start gap-2 min-w-0">
                    {isMulti && (
                      <button
                        type="button"
                        onClick={() => toggleStep(step.stepId)}
                        disabled={isExecuting}
                        aria-label={`Toggle task ${step.title}`}
                        className={`mt-0.5 w-4 h-4 rounded-[5px] border flex items-center justify-center shrink-0 cursor-pointer transition-colors ${
                          isEffectiveEnabled
                            ? 'bg-[#008069] border-[#008069] text-white'
                            : 'bg-white dark:bg-white/5 border-slate-300 dark:border-white/20 text-transparent'
                        }`}
                      >
                        <Check className="w-3 h-3 stroke-[2.5]" />
                      </button>
                    )}
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        {isMulti && (
                          <span className="text-[10px] font-semibold tabular-nums text-slate-400 dark:text-zinc-500">
                            Step {idx + 1}
                          </span>
                        )}
                        <span className="text-[11.5px] font-semibold text-slate-900 dark:text-zinc-100 leading-snug whitespace-normal break-words">
                          {step.title}
                        </span>
                      </div>
                      {isBlockedByDep && (
                        <p className="text-[10.5px] text-amber-700 dark:text-amber-300 mt-0.5">
                          Skipped automatically because an earlier required step is unchecked
                        </p>
                      )}
                    </div>
                  </div>

                  {hasEditable && isEffectiveEnabled && (
                    <button
                      type="button"
                      onClick={() => {
                        pauseTimer();
                        setEditingStepId(isEditing ? null : step.stepId);
                      }}
                      className="h-6 px-1.5 rounded-lg hover:bg-slate-900/[0.06] dark:hover:bg-white/[0.08] text-[10.5px] font-medium text-slate-600 dark:text-zinc-300 flex items-center gap-1 shrink-0 cursor-pointer"
                    >
                      <Pencil className="w-2.5 h-2.5" />
                      <span>{isEditing ? 'Done' : 'Edit'}</span>
                    </button>
                  )}
                </div>

                {/* Preview Fields Grid */}
                {step.previewFields.length > 0 && isEffectiveEnabled && (
                  <div className="mt-2 grid grid-cols-1 gap-1.5">
                    {step.previewFields.map((field) => {
                      const overrideVal = overrides[step.stepId]?.[field.key];
                      const displayVal = overrideVal !== undefined ? overrideVal : field.value;

                      if (isEditing && field.editable) {
                        return (
                          <label key={field.key} className="block space-y-0.5">
                            <span className="text-[10px] font-medium text-slate-500 dark:text-zinc-400">
                              {field.label}
                            </span>
                            <input
                              type={field.inputType === 'number' ? 'number' : 'text'}
                              value={displayVal}
                              onChange={(e) => updateFieldOverride(step.stepId, field.key, e.target.value)}
                              className="w-full h-7 px-2 rounded-lg bg-white/90 dark:bg-white/[0.08] border border-slate-300/80 dark:border-white/[0.14] text-[11.5px] text-slate-900 dark:text-zinc-100 focus:outline-none focus:border-slate-500 dark:focus:border-white/40"
                            />
                          </label>
                        );
                      }

                      return (
                        <div
                          key={field.key}
                          className="flex items-baseline justify-between gap-2 text-[11px] leading-snug"
                        >
                          <span className="text-slate-500 dark:text-zinc-400 shrink-0">{field.label}</span>
                          <span className="text-right font-medium text-slate-800 dark:text-zinc-100 tabular-nums whitespace-normal break-words">
                            {field.previousValue ? (
                              <>
                                <span className="line-through text-slate-400 dark:text-zinc-500 mr-1.5">
                                  {field.previousValue}
                                </span>
                                <ArrowRight className="w-2.5 h-2.5 inline mr-1 text-slate-400" />
                                <span>{displayVal}</span>
                              </>
                            ) : (
                              displayVal
                            )}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* Pre-Flight Warnings */}
                {step.preFlightWarnings.length > 0 && isEffectiveEnabled && (
                  <div className="mt-2 rounded-lg bg-amber-50/90 dark:bg-amber-500/10 border border-amber-200/80 dark:border-amber-500/25 px-2 py-1.5 space-y-1">
                    {step.preFlightWarnings.map((warn, wIdx) => (
                      <div key={wIdx} className="flex items-start gap-1.5 text-[10.5px] text-amber-900 dark:text-amber-200 leading-snug">
                        <AlertTriangle className="w-3 h-3 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
                        <span className="whitespace-normal break-words">{warn}</span>
                      </div>
                    ))}
                  </div>
                )}

                {/* Reversibility note */}
                {!step.undoSupported && isEffectiveEnabled && (
                  <div className="mt-1.5 flex items-center gap-1 text-[10px] text-slate-500 dark:text-zinc-400">
                    <ShieldAlert className="w-3 h-3 shrink-0 text-amber-600 dark:text-amber-400" />
                    <span>{step.reversibleNote || 'External action — cannot be undone once confirmed'}</span>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Failure Feedback */}
        {status === 'PENDING' && errorMessage && (
          <div className="rounded-xl bg-rose-50/90 dark:bg-rose-500/10 border border-rose-200/80 dark:border-rose-500/25 px-2.5 py-2 flex items-start gap-1.5 text-[11px] text-rose-800 dark:text-rose-200 leading-snug">
            <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5 text-rose-600 dark:text-rose-400" />
            <span className="whitespace-normal break-words">{errorMessage}</span>
          </div>
        )}

        {/* Footer Buttons */}
        <div className="pt-1 flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              pauseTimer();
              onConfirm(enabledStepIds, overrides);
            }}
            disabled={isExecuting || enabledStepIds.length === 0}
            className="flex-1 h-8 px-3 rounded-xl bg-[#008069] hover:bg-[#006d59] dark:bg-emerald-600 dark:hover:bg-emerald-500 text-white text-[11.5px] font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer disabled:opacity-45"
          >
            {isExecuting ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>Executing</span>
              </>
            ) : (
              <>
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>
                  {stagedAction.timerMode === 'MANUAL_ONLY'
                    ? isMulti
                      ? `Confirm ${enabledStepIds.length} Tasks`
                      : 'Confirm & Execute'
                    : isMulti
                    ? `Run ${enabledStepIds.length} Now`
                    : 'Run Now'}
                </span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => {
              pauseTimer();
              onCancel();
            }}
            disabled={isExecuting}
            className="h-8 px-3 rounded-xl bg-slate-900/[0.05] dark:bg-white/[0.08] hover:bg-slate-900/[0.1] dark:hover:bg-white/[0.14] text-slate-700 dark:text-zinc-200 text-[11.5px] font-medium flex items-center gap-1 transition-colors cursor-pointer disabled:opacity-50"
          >
            <X className="w-3.5 h-3.5" />
            <span>Cancel</span>
          </button>
        </div>

        {isAutoTimer && !isPaused && !isExecuting && (
          <div className="flex items-center gap-1 text-[10px] text-slate-500 dark:text-zinc-400 tabular-nums">
            <Clock className="w-3 h-3 shrink-0" />
            <span>Auto-executing in {secondsLeft}s unless paused, edited, or cancelled</span>
          </div>
        )}
      </div>
    </div>
  );
};

export const PipoDisambiguationCard: React.FC<{
  data: PipoDisambiguationData;
  disabled?: boolean;
  onSelect: (candidate: { id: string; label: string }) => void;
}> = ({ data, disabled = false, onSelect }) => (
  <div className="rounded-2xl bg-white/85 dark:bg-white/[0.06] border border-slate-200/85 dark:border-white/[0.11] p-2.5 space-y-2">
    <div className="text-[11px] font-semibold text-slate-700 dark:text-zinc-200">
      Select exact match (0 credits)
    </div>
    <div className="space-y-1.5">
      {data.candidates.map((cand) => (
        <button
          key={cand.id}
          type="button"
          disabled={disabled}
          onClick={() => onSelect({ id: cand.id, label: cand.label })}
          className="w-full text-left px-2.5 py-2 rounded-xl bg-[#eef1f6]/75 dark:bg-white/[0.06] hover:bg-slate-200/70 dark:hover:bg-white/[0.12] border border-slate-200/70 dark:border-white/[0.08] transition-colors cursor-pointer disabled:opacity-50"
        >
          <div className="text-[11.5px] font-semibold text-slate-900 dark:text-zinc-100 leading-snug whitespace-normal break-words">
            {cand.label}
          </div>
          {cand.subtitle && (
            <div className="text-[10.5px] text-slate-500 dark:text-zinc-400 leading-snug whitespace-normal break-words mt-0.5 tabular-nums">
              {cand.subtitle}
            </div>
          )}
        </button>
      ))}
    </div>
  </div>
);

export const PipoFactualCardsList: React.FC<{
  cards: PipoFactualCard[];
  vertical?: string;
  onNavigateSubTab?: (subTab: string) => void;
}> = ({ cards, vertical, onNavigateSubTab }) => (
  <div className="space-y-2 pt-1">
    {cards.map((card, idx) => (
      <div
        key={`${card.title}_${idx}`}
        className="rounded-xl bg-white/85 dark:bg-white/[0.06] border border-slate-200/80 dark:border-white/10 p-2.5 space-y-1.5"
      >
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="text-[12px] font-semibold text-slate-900 dark:text-zinc-100 leading-snug whitespace-normal break-words">
              {card.title}
            </div>
            {card.subtitle && (
              <div className="text-[11px] text-slate-500 dark:text-zinc-400 leading-snug whitespace-normal break-words mt-0.5">
                {card.subtitle}
              </div>
            )}
          </div>
          {card.badge && (
            <span className="px-1.5 py-0.5 rounded-md bg-slate-900/[0.06] dark:bg-white/[0.1] text-slate-700 dark:text-zinc-200 text-[10px] font-semibold shrink-0 tabular-nums">
              {card.badge}
            </span>
          )}
        </div>
        {card.metrics && card.metrics.length > 0 && (
          <div className="grid grid-cols-2 gap-1.5 pt-0.5">
            {card.metrics.map((m, mIdx) => (
              <div
                key={mIdx}
                className="rounded-lg bg-[#eef1f6]/70 dark:bg-white/[0.04] px-2 py-1"
              >
                <div className="text-[9.5px] text-slate-500 dark:text-zinc-400">{m.label}</div>
                <div className="text-[11px] font-semibold text-slate-800 dark:text-zinc-100 tabular-nums whitespace-normal break-words">
                  {m.value}
                </div>
              </div>
            ))}
          </div>
        )}
        {card.deepLinkTab && onNavigateSubTab && (
          <button
            type="button"
            onClick={() => onNavigateSubTab(card.deepLinkTab!)}
            className="text-[10.5px] font-medium text-[#008069] dark:text-emerald-400 hover:underline inline-flex items-center gap-1 cursor-pointer"
          >
            <span>Open {getTabLabel(card.deepLinkTab, vertical)}</span>
            <ExternalLink className="w-2.5 h-2.5" />
          </button>
        )}
      </div>
    ))}
  </div>
);
