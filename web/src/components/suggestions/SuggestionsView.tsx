'use client';

import React, { useState } from 'react';
import { MotionConfig, motion } from 'framer-motion';
import { TahoeSwitch } from '@/components/shared/TahoeSwitch';
import {
  ArrowRight,
  Check,
  CheckCircle2,
  Clock,
  Compass,
  CreditCard,
  Eye,
  EyeOff,
  FileText,
  HelpCircle,
  Layers,
  Megaphone,
  MessageSquare,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Users,
  Workflow,
  X,
} from 'lucide-react';
import { Customer, TabType, Tenant } from '@/types';
import { IndustryVerticalId } from '@/config/verticals/types';
import {
  dispatchStudioCommand,
  SalonVerticalTelemetry,
  SuggestionCategory,
  SuggestionItem,
  SuggestionsEngineResult,
  useSuggestionsEngine,
} from './useSuggestionsEngine';
import type { SuggestionNavigationTarget } from './NextStepPopup';
import type { PageGuideEntry } from './pageGuidanceCatalog';

export interface SuggestionsViewProps {
  tenant: Tenant | null;
  onTabChange: (tab: TabType) => void;
  activeCustomer?: Customer | null;
  onSelectCustomer?: (customer: Customer | null) => void;
  activeVertical?: IndustryVerticalId | string;
  isPopupDismissed?: boolean;
  onSetPopupDismissed?: (dismissed: boolean) => void;
  isDarkMode?: boolean;
  engine?: SuggestionsEngineResult;
  originPageGuide?: PageGuideEntry;
  onExecuteTarget?: (target: SuggestionNavigationTarget) => void;
}

type QueueFilter = 'recommended' | 'done' | 'dismissed';

const TAB_SPRING = {
  type: 'spring',
  stiffness: 500,
  damping: 36,
} as const;

function getCategoryVisuals(category: SuggestionCategory): {
  squircleClass: string;
  Icon: React.ComponentType<{ className?: string }>;
} {
  switch (category) {
    case 'Chats':
      return {
        squircleClass: 'bg-[#25D366] text-white shadow-[0_2px_6px_rgba(37,211,102,0.22)]',
        Icon: MessageSquare,
      };
    case 'Automate':
      return {
        squircleClass: 'bg-[#008069] text-white shadow-[0_2px_6px_rgba(0,128,105,0.22)]',
        Icon: Workflow,
      };
    case 'Templates':
      return {
        squircleClass: 'bg-sky-600 text-white shadow-[0_2px_6px_rgba(2,132,199,0.22)]',
        Icon: FileText,
      };
    case 'Contacts':
      return {
        squircleClass: 'bg-amber-600 text-white shadow-[0_2px_6px_rgba(217,119,6,0.22)]',
        Icon: Users,
      };
    case 'Campaigns':
      return {
        squircleClass: 'bg-rose-600 text-white shadow-[0_2px_6px_rgba(225,29,72,0.22)]',
        Icon: Megaphone,
      };
    case 'Account':
    default:
      return {
        squircleClass: 'bg-zinc-700 text-white shadow-[0_2px_6px_rgba(63,63,70,0.22)]',
        Icon: ShieldCheck,
      };
  }
}

export const SuggestionsView: React.FC<SuggestionsViewProps> = ({
  tenant,
  onTabChange,
  activeCustomer,
  onSelectCustomer,
  activeVertical,
  isPopupDismissed = false,
  onSetPopupDismissed,
  engine,
  originPageGuide,
  onExecuteTarget,
}) => {
  const [queueFilter, setQueueFilter] = useState<QueueFilter>('recommended');
  const [selectedPlaybookId, setSelectedPlaybookId] = useState<string>('lead_flow');

  const fallbackEngine = useSuggestionsEngine({
    tenant: engine ? null : tenant,
    activeTab: 'suggestions',
    activeVertical: activeVertical || tenant?.vertical,
  });

  const {
    isLoading,
    isReady,
    hadPartialError,
    metrics,
    currentPageGuide,
    readinessItems,
    activeSuggestions,
    completedSuggestions,
    dismissedSuggestions,
    playbooks,
    domainCopy,
    autoSurfaceAfterActions,
    autoGuideWhenStuck,
    refreshTelemetry,
    dismissSuggestion,
    markSuggestionDone,
    restoreSuggestion,
    restoreAllDismissed,
    toggleAutoSurfaceAfterActions,
    toggleAutoGuideWhenStuck,
  } = engine ?? fallbackEngine;

  const effectiveVertical = activeVertical || tenant?.vertical || 'salon';
  const resolvedPageGuide = originPageGuide ?? currentPageGuide;
  const salonMetrics: SalonVerticalTelemetry | null =
    effectiveVertical === 'salon' && metrics.verticalMetrics?.vertical === 'salon'
      ? (metrics.verticalMetrics as SalonVerticalTelemetry)
      : null;

  const executeNavigationTarget = (target: SuggestionNavigationTarget) => {
    if (onExecuteTarget) {
      onExecuteTarget(target);
      return;
    }
    if (target.externalUrl) {
      window.open(target.externalUrl, '_blank', 'noopener,noreferrer');
      return;
    }
    if (target.customer && onSelectCustomer) {
      onSelectCustomer(target.customer);
    }
    if (target.studioCommand) {
      dispatchStudioCommand(target.studioCommand);
    }
    if (target.targetTab) {
      onTabChange(target.targetTab);
    }
  };

  const handleOpenSuggestionTarget = (item: SuggestionItem) => {
    executeNavigationTarget({
      targetTab: item.targetTab,
      verticalSubTab: item.verticalSubTab,
      weddingSubTab: item.weddingSubTab,
      openSettingsSection: item.openSettingsSection,
      externalUrl: item.externalUrl,
      customer: item.customer,
      studioCommand: item.studioCommand,
    });
  };

  const activePlaybook =
    playbooks.find((pb) => pb.id === selectedPlaybookId) ?? playbooks[0];

  const readyCount = readinessItems.filter((r) => r.isReady).length;

  const visibleList =
    queueFilter === 'recommended'
      ? activeSuggestions
      : queueFilter === 'done'
        ? completedSuggestions
        : dismissedSuggestions;

  return (
    <MotionConfig reducedMotion="user">
      <div className="flex-1 flex flex-col h-full bg-[#f8fafc] dark:bg-[#121216] overflow-y-auto px-4 sm:px-8 pt-6 pb-28 lg:pb-10 space-y-7 select-none font-sans">
        {/* 1. Hub Header & Floating Guide Controls */}
        <header className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-[10px] bg-[#008069] dark:bg-[#00a884] text-white flex items-center justify-center shrink-0">
              <Compass className="w-4.5 h-4.5" />
            </div>
            <div>
              <h1 className="text-xl font-semibold text-slate-900 dark:text-zinc-50 leading-tight">
                Suggested Next Steps
              </h1>
              <p className="text-[13px] text-slate-500 dark:text-zinc-400">
                Live recommendations and playbooks tailored for {domainCopy.workspaceLabel}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {onSetPopupDismissed && (
              <button
                type="button"
                onClick={() => onSetPopupDismissed(!isPopupDismissed)}
                className={`h-9 px-3.5 rounded-xl text-[12.5px] font-medium inline-flex items-center gap-2 transition-colors cursor-pointer border ${isPopupDismissed
                  ? 'bg-[#008069] hover:bg-[#00705b] dark:bg-[#00a884] dark:hover:bg-[#009474] text-white border-transparent'
                  : 'bg-white dark:bg-[#1c1c22] text-slate-700 dark:text-zinc-200 border-slate-200/90 dark:border-white/[0.08] hover:bg-slate-50 dark:hover:bg-[#24242b]'
                  }`}
              >
                {isPopupDismissed ? (
                  <>
                    <Eye className="w-3.5 h-3.5" />
                    <span>Show Floating Guide</span>
                  </>
                ) : (
                  <>
                    <EyeOff className="w-3.5 h-3.5" />
                    <span>Hide Floating Guide</span>
                  </>
                )}
              </button>
            )}

            <div
              onClick={toggleAutoSurfaceAfterActions}
              title="Automatically show the next-step guide after completing key workspace actions"
              className="h-9 px-3 rounded-xl text-[12.5px] font-medium inline-flex items-center gap-2.5 transition-colors cursor-pointer select-none bg-white dark:bg-[#1c1c22] text-slate-700 dark:text-zinc-200 border border-slate-200/90 dark:border-white/[0.08] hover:bg-slate-50 dark:hover:bg-[#24242b]"
            >
              <span>Auto-Surface After Actions</span>
              <TahoeSwitch
                checked={autoSurfaceAfterActions}
                onChange={toggleAutoSurfaceAfterActions}
                label="Auto-Surface After Actions"
                size="mini"
                accent="emerald"
              />
            </div>

            <div
              onClick={toggleAutoGuideWhenStuck}
              title="Calmly offer a page guide on repeated errors, tab bouncing, or setup blockers (max once per 2h per page)"
              className="h-9 px-3 rounded-xl text-[12.5px] font-medium inline-flex items-center gap-2.5 transition-colors cursor-pointer select-none bg-white dark:bg-[#1c1c22] text-slate-700 dark:text-zinc-200 border border-slate-200/90 dark:border-white/[0.08] hover:bg-slate-50 dark:hover:bg-[#24242b]"
            >
              <span>Auto-Guide When Stuck</span>
              <TahoeSwitch
                checked={autoGuideWhenStuck}
                onChange={toggleAutoGuideWhenStuck}
                label="Auto-Guide When Stuck"
                size="mini"
                accent="emerald"
              />
            </div>

            <button
              type="button"
              onClick={() => void refreshTelemetry()}
              disabled={isLoading}
              className="h-9 px-3.5 rounded-xl text-[12.5px] font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer bg-white dark:bg-[#1c1c22] text-slate-700 dark:text-zinc-200 border border-slate-200/90 dark:border-white/[0.08] hover:bg-slate-50 dark:hover:bg-[#24242b] disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>
          </div>
        </header>

        {/* Active Conversation Notice */}
        {activeCustomer && (
          <div className="bg-white dark:bg-[#1c1c22] rounded-2xl border border-slate-200/90 dark:border-white/[0.08] px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="text-[13px] text-slate-700 dark:text-zinc-200">
              Active conversation selected:{' '}
              <span className="font-semibold text-slate-900 dark:text-white">
                {activeCustomer.name || activeCustomer.phone}
              </span>
            </div>
            <button
              type="button"
              onClick={() => onTabChange('chats')}
              className="h-8 px-3 rounded-lg bg-slate-900 dark:bg-zinc-100 text-white dark:text-zinc-900 text-[12px] font-medium inline-flex items-center gap-1.5 self-start sm:self-auto cursor-pointer"
            >
              <span>Return to Chat</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Contextual Page Guide Banner ("Confused on this page?") */}
        {resolvedPageGuide && (
          <section
            aria-label="Contextual page guidance"
            className="rounded-3xl bg-white dark:bg-[#1c1c22] border border-slate-200/90 dark:border-white/[0.08] p-5 sm:p-6 space-y-4"
          >
            <div className="flex flex-col md:flex-row md:items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <div className="w-9 h-9 rounded-[10px] bg-slate-100 dark:bg-[#24242b] text-[#008069] dark:text-[#00a884] flex items-center justify-center shrink-0">
                  <HelpCircle className="w-4.5 h-4.5" />
                </div>
                <div className="space-y-1">
                  <div className="text-[12px] font-medium text-[#008069] dark:text-[#00a884]">
                    Right Now on {resolvedPageGuide.pageLabel}
                  </div>
                  <h2 className="text-[15.5px] font-semibold text-slate-900 dark:text-zinc-50 leading-snug">
                    {resolvedPageGuide.headline}
                  </h2>
                  <p className="text-[13px] leading-relaxed text-slate-600 dark:text-zinc-300">
                    {resolvedPageGuide.summary}
                  </p>
                </div>
              </div>
              <div className="rounded-xl bg-amber-50/80 dark:bg-amber-950/30 border border-amber-200/75 dark:border-amber-500/20 px-3 py-2 text-[12px] text-amber-900 dark:text-amber-200 md:max-w-[300px] shrink-0">
                <span className="font-semibold">Tip: </span>
                {resolvedPageGuide.whenStuckHint}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {resolvedPageGuide.steps.map((step, idx) => {
                const hasTarget = Boolean(
                  step.targetTab || step.verticalSubTab || step.weddingSubTab || step.openSettingsSection || step.studioCommand
                );
                return (
                  <div
                    key={step.id}
                    className="rounded-2xl bg-slate-50/90 dark:bg-[#24242b] border border-slate-200/75 dark:border-white/[0.06] p-3.5 flex flex-col justify-between gap-3"
                  >
                    <div className="space-y-1.5">
                      <span className="text-[11.5px] font-medium text-slate-500 dark:text-zinc-400 tabular-nums">
                        Step {idx + 1}
                      </span>
                      <h3 className="text-[13.5px] font-semibold text-slate-900 dark:text-zinc-50 leading-snug">
                        {step.title}
                      </h3>
                      <p className="text-[12.5px] leading-relaxed text-slate-600 dark:text-zinc-300">
                        {step.detail}
                      </p>
                    </div>
                    {hasTarget && step.actionLabel && (
                      <button
                        type="button"
                        onClick={() =>
                          executeNavigationTarget({
                            targetTab: step.targetTab,
                            verticalSubTab: step.verticalSubTab,
                            weddingSubTab: step.weddingSubTab,
                            openSettingsSection: step.openSettingsSection,
                            studioCommand: step.studioCommand,
                          })
                        }
                        className="h-8 px-3 rounded-lg bg-white dark:bg-[#1c1c22] hover:bg-slate-100 dark:hover:bg-[#2c2c34] border border-slate-200/90 dark:border-white/[0.08] text-slate-800 dark:text-zinc-100 text-[12px] font-medium inline-flex items-center justify-between transition-colors cursor-pointer"
                      >
                        <span>{step.actionLabel}</span>
                        <ArrowRight className="w-3.5 h-3.5 text-slate-400" />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* Calm Initial Loading Skeleton */}
        {isLoading && !isReady && (
          <section aria-label="Loading live telemetry" className="space-y-3">
            <div className="h-4 w-44 rounded-lg bg-slate-200/80 dark:bg-white/[0.08] animate-pulse" />
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
              {[0, 1, 2, 3, 4].map((idx) => (
                <div
                  key={idx}
                  className="h-20 rounded-2xl bg-white dark:bg-[#1c1c22] border border-slate-200/80 dark:border-white/[0.06] animate-pulse p-3.5"
                />
              ))}
            </div>
          </section>
        )}

        {/* Salon Live Floor & Operations Radar */}
        {salonMetrics && (
          <section aria-label="Salon live floor radar" className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-[#008069] dark:text-[#00a884]" />
                <h2 className="text-[14px] font-semibold text-slate-900 dark:text-zinc-100">
                  Salon Live Floor & Operations Radar
                </h2>
              </div>
              <span className="text-[12px] text-slate-500 dark:text-zinc-400">
                Click any counter to open that register
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {(
                [
                  {
                    id: 'unconfirmed',
                    label: 'Unconfirmed Today',
                    value: salonMetrics.todayUnconfirmedAppointments,
                    caption: `${salonMetrics.overdueAppointmentsCount} overdue · ${salonMetrics.todayInChairCount} in chair`,
                    highlight: salonMetrics.todayUnconfirmedAppointments > 0 || salonMetrics.overdueAppointmentsCount > 0,
                    target: { targetTab: 'verticals' as TabType, verticalSubTab: 'schedule' },
                  },
                  {
                    id: 'unbilled',
                    label: 'Completed Unbilled',
                    value: salonMetrics.completedUnbilledCount,
                    caption: 'Ready for POS billing',
                    highlight: salonMetrics.completedUnbilledCount > 0,
                    target: { targetTab: 'verticals' as TabType, verticalSubTab: 'pos' },
                  },
                  {
                    id: 'low_stock',
                    label: 'Low Stock SKUs',
                    value: salonMetrics.lowStockCount,
                    caption:
                      salonMetrics.lowStockTopNames.length > 0
                        ? `${salonMetrics.outOfStockCount} out · ${salonMetrics.lowStockTopNames.slice(0, 2).join(', ')}`
                        : `${salonMetrics.outOfStockCount} out of stock`,
                    highlight: salonMetrics.lowStockCount > 0 || salonMetrics.outOfStockCount > 0,
                    target: { targetTab: 'verticals' as TabType, verticalSubTab: 'inventory' },
                  },
                  {
                    id: 'open_pos',
                    label: 'Open Purchase Orders',
                    value: salonMetrics.openPurchaseOrdersCount,
                    caption: 'Draft or Sent vendor POs',
                    highlight: salonMetrics.openPurchaseOrdersCount > 0,
                    target: { targetTab: 'verticals' as TabType, verticalSubTab: 'inventory' },
                  },
                  {
                    id: 'waitlist',
                    label: 'Walk-In Waitlist',
                    value: salonMetrics.waitingWaitlistCount,
                    caption: 'Guests waiting for a chair',
                    highlight: salonMetrics.waitingWaitlistCount > 0,
                    target: { targetTab: 'verticals' as TabType, verticalSubTab: 'waitlist' },
                  },
                  {
                    id: 'forms',
                    label: 'Pending Forms',
                    value: salonMetrics.flaggedOrPendingFormsCount,
                    caption: 'Allergy & consent reviews',
                    highlight: salonMetrics.flaggedOrPendingFormsCount > 0,
                    target: { targetTab: 'verticals' as TabType, verticalSubTab: 'forms' },
                  },
                  {
                    id: 'payroll',
                    label: 'Draft Payrolls',
                    value: salonMetrics.draftPayrollsCount,
                    caption: 'Monthly payout drafts pending',
                    highlight: salonMetrics.draftPayrollsCount > 0,
                    target: { targetTab: 'verticals' as TabType, verticalSubTab: 'payroll' },
                  },
                  {
                    id: 'invoices',
                    label: 'Pending Invoices',
                    value: salonMetrics.pendingInvoicesCount,
                    caption: 'Unpaid GST or online bills',
                    highlight: salonMetrics.pendingInvoicesCount > 0,
                    target: { targetTab: 'verticals' as TabType, verticalSubTab: 'invoices' },
                  },
                ]
              ).map((card) => (
                <button
                  key={card.id}
                  type="button"
                  onClick={() => executeNavigationTarget(card.target)}
                  className="text-left p-3.5 rounded-2xl bg-white dark:bg-[#1c1c22] border border-slate-200/90 dark:border-white/[0.08] hover:border-[#008069]/50 dark:hover:border-[#00a884]/50 transition-colors cursor-pointer flex flex-col justify-between gap-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[12px] font-medium text-slate-500 dark:text-zinc-400">
                      {card.label}
                    </span>
                    <ArrowRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  </div>
                  <div>
                    <div
                      className={`text-[20px] font-semibold tabular-nums leading-tight ${
                        card.highlight
                          ? 'text-amber-600 dark:text-amber-400'
                          : 'text-slate-900 dark:text-zinc-50'
                      }`}
                    >
                      {card.value}
                    </div>
                    <p className="text-[11.5px] text-slate-500 dark:text-zinc-400 mt-0.5 leading-snug">
                      {card.caption}
                    </p>
                  </div>
                </button>
              ))}
            </div>
          </section>
        )}

        {/* 2. Live Workspace Readiness Overview */}
        <section aria-label="Workspace readiness" className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-[14px] font-semibold text-slate-900 dark:text-zinc-100">
              Workspace Readiness
            </h2>
            <span className="text-[12.5px] font-medium text-slate-500 dark:text-zinc-400 tabular-nums">
              {readyCount} of {readinessItems.length} checks ready
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            {readinessItems.map((check) => (
              <button
                key={check.id}
                type="button"
                onClick={() =>
                  executeNavigationTarget({
                    targetTab: check.targetTab,
                    verticalSubTab: check.verticalSubTab,
                    openSettingsSection: check.openSettingsSection,
                  })
                }
                className="text-left p-3.5 rounded-2xl bg-white dark:bg-[#1c1c22] border border-slate-200/90 dark:border-white/[0.08] hover:border-[#008069]/50 dark:hover:border-[#00a884]/50 transition-colors cursor-pointer flex flex-col justify-between gap-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[12px] font-medium text-slate-500 dark:text-zinc-400">
                    {check.label}
                  </span>
                  {check.isReady ? (
                    <CheckCircle2 className="w-4 h-4 text-[#008069] dark:text-[#00a884] shrink-0" />
                  ) : (
                    <Clock className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                  )}
                </div>
                <span className="text-[14px] font-semibold text-slate-900 dark:text-zinc-50">
                  {check.statusText}
                </span>
              </button>
            ))}
          </div>

          {hadPartialError && (
            <p className="text-[12px] text-slate-500 dark:text-zinc-400">
              Some workspace metrics could not be refreshed right now. Click Refresh to retry.
            </p>
          )}
        </section>

        {/* 3. Workflow Studio Health Snapshot (Direct Link to Studio) */}
        {metrics.workflowHealth.length > 0 && (
          <section aria-label="Workflow health summary" className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-[14px] font-semibold text-slate-900 dark:text-zinc-100">
                Automation Workflows
              </h2>
              <button
                type="button"
                onClick={() => onTabChange('automation')}
                className="text-[12.5px] font-medium text-[#008069] dark:text-[#00a884] hover:underline inline-flex items-center gap-1 cursor-pointer"
              >
                <span>Open Studio</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {metrics.workflowHealth.slice(0, 6).map((wf) => {
                const hasIssue = wf.failedLast24h > 0 || wf.validatorErrorCount > 0;
                const statusLine =
                  wf.validatorErrorCount > 0
                    ? `${wf.validatorErrorCount} config ${wf.validatorErrorCount === 1 ? 'error' : 'errors'}`
                    : wf.failedLast24h > 0
                      ? `${wf.failedLast24h} failed in 24h`
                      : wf.activeWaitingRuns > 0
                        ? `${wf.activeWaitingRuns} waiting execution${wf.activeWaitingRuns === 1 ? '' : 's'}`
                        : wf.enabled
                          ? 'Live and healthy'
                          : 'Paused draft';

                return (
                  <button
                    key={wf._id}
                    type="button"
                    onClick={() => {
                      dispatchStudioCommand(
                        wf.failedLast24h > 0
                          ? {
                            command: 'open_logs',
                            workflowId: wf._id,
                            runId: wf.lastFailedRunId || undefined,
                          }
                          : wf.validatorErrorCount > 0 && wf.validatorFirstErrorNodeId
                            ? {
                              command: 'open_node',
                              workflowId: wf._id,
                              nodeId: wf.validatorFirstErrorNodeId,
                            }
                            : { command: 'open_workflow', workflowId: wf._id }
                      );
                      onTabChange('automation');
                    }}
                    className="text-left p-3.5 rounded-2xl bg-white dark:bg-[#1c1c22] border border-slate-200/90 dark:border-white/[0.08] hover:border-[#008069]/50 dark:hover:border-[#00a884]/50 transition-colors cursor-pointer flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="text-[13.5px] font-semibold text-slate-900 dark:text-zinc-50 truncate">
                        {wf.name}
                      </div>
                      <div
                        className={`text-[12px] font-medium ${hasIssue
                          ? 'text-rose-600 dark:text-rose-400'
                          : wf.enabled
                            ? 'text-[#008069] dark:text-[#00a884]'
                            : 'text-slate-500 dark:text-zinc-400'
                          }`}
                      >
                        {statusLine}
                      </div>
                    </div>
                    <ArrowRight className="w-4 h-4 text-slate-400 dark:text-zinc-500 shrink-0" />
                  </button>
                );
              })}
            </div>
          </section>
        )}

        {/* 4. Prioritized Next Actions Queue */}
        <section aria-label="Recommended next actions" className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <h2 className="text-[14px] font-semibold text-slate-900 dark:text-zinc-100">
              Recommended Actions
            </h2>

            <div className="flex flex-wrap items-center gap-2.5">
              {dismissedSuggestions.length > 0 && queueFilter === 'dismissed' && (
                <button
                  type="button"
                  onClick={restoreAllDismissed}
                  className="h-8 px-3 rounded-lg text-[12px] font-medium text-slate-600 dark:text-zinc-300 bg-white dark:bg-[#1c1c22] border border-slate-200 dark:border-white/[0.08] hover:text-slate-900 dark:hover:text-white inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Restore All</span>
                </button>
              )}

              <div
                role="tablist"
                aria-label="Filter suggestions"
                className="inline-grid grid-cols-3 p-1 rounded-xl bg-slate-200/75 dark:bg-[#1c1c22] border border-slate-200/80 dark:border-white/[0.08]"
              >
                {(
                  [
                    { id: 'recommended', label: 'Recommended' },
                    { id: 'done', label: 'Done' },
                    { id: 'dismissed', label: 'Dismissed' },
                  ] as const
                ).map((seg) => {
                  const isActive = queueFilter === seg.id;
                  return (
                    <button
                      key={seg.id}
                      type="button"
                      role="tab"
                      aria-selected={isActive}
                      onClick={() => setQueueFilter(seg.id)}
                      className={`relative h-7 px-3 rounded-lg text-[12px] font-medium transition-colors cursor-pointer ${isActive
                        ? 'text-slate-900 dark:text-white'
                        : 'text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-200'
                        }`}
                    >
                      {isActive && (
                        <motion.span
                          layoutId="suggestions-queue-segment"
                          transition={TAB_SPRING}
                          className="absolute inset-0 rounded-lg bg-white dark:bg-[#2c2c34] shadow-xs"
                        />
                      )}
                      <span className="relative z-10">{seg.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {visibleList.length === 0 ? (
            <div className="rounded-2xl bg-white dark:bg-[#1c1c22] border border-slate-200/90 dark:border-white/[0.08] p-6 text-center space-y-2">
              <p className="text-[14px] font-semibold text-slate-900 dark:text-zinc-100">
                {queueFilter === 'recommended'
                  ? 'All active recommendations handled'
                  : queueFilter === 'done'
                    ? 'No completed steps recorded yet'
                    : 'No dismissed recommendations'}
              </p>
              <p className="text-[13px] text-slate-500 dark:text-zinc-400">
                {queueFilter === 'recommended'
                  ? 'Review your Before and After Playbooks below or refresh live telemetry anytime.'
                  : 'Items you complete or dismiss appear here so you can restore them anytime.'}
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {visibleList.map((item) => {
                const { squircleClass, Icon } = getCategoryVisuals(item.category);
                return (
                  <article
                    key={item.id}
                    className="rounded-2xl bg-white dark:bg-[#1c1c22] border border-slate-200/90 dark:border-white/[0.08] p-4 flex flex-col justify-between gap-4 transition-colors hover:border-slate-300 dark:hover:border-white/[0.14]"
                  >
                    <div className="space-y-2.5">
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <div
                            className={`w-9 h-9 rounded-[9px] shrink-0 flex items-center justify-center ${squircleClass}`}
                            aria-hidden="true"
                          >
                            <Icon className="w-4 h-4" />
                          </div>
                          <div className="min-w-0">
                            <span
                              className={`block text-[12px] font-medium truncate ${item.phase === 'urgent'
                                ? 'text-rose-600 dark:text-rose-400'
                                : item.phase === 'after'
                                  ? 'text-[#008069] dark:text-[#00a884]'
                                  : 'text-slate-500 dark:text-zinc-400'
                                }`}
                            >
                              {item.contextLabel}
                            </span>
                            <span className="block text-[11.5px] text-slate-600 dark:text-zinc-400">
                              {item.category}
                            </span>
                          </div>
                        </div>

                        {queueFilter === 'recommended' && (
                          <button
                            type="button"
                            onClick={() => dismissSuggestion(item.id)}
                            title="Dismiss suggestion"
                            aria-label={`Dismiss ${item.title}`}
                            className="relative after:content-[''] after:absolute after:-inset-1.5 w-7 h-7 rounded-full flex items-center justify-center text-slate-600 hover:text-slate-900 dark:text-zinc-400 dark:hover:text-zinc-100 hover:bg-slate-100 dark:hover:bg-white/[0.08] transition-colors cursor-pointer shrink-0"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>

                      <h3 className="text-[14.5px] font-semibold leading-snug text-slate-900 dark:text-zinc-50">
                        {item.title}
                      </h3>

                      <p className="text-[13px] leading-relaxed text-slate-600 dark:text-zinc-300">
                        {item.description}
                      </p>
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => handleOpenSuggestionTarget(item)}
                        className="h-8 px-3.5 rounded-full bg-[#008069] hover:bg-[#00705b] dark:bg-[#00a884] dark:hover:bg-[#009474] text-white text-[12.5px] font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer active:scale-[0.98]"
                      >
                        <span>{item.actionLabel}</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>

                      {queueFilter === 'recommended' ? (
                        <button
                          type="button"
                          onClick={() => markSuggestionDone(item.id)}
                          className="h-8 px-3 rounded-full text-[12px] font-medium text-slate-600 dark:text-zinc-300 hover:bg-slate-100 dark:hover:bg-white/[0.08] inline-flex items-center gap-1 transition-colors cursor-pointer"
                        >
                          <Check className="w-3.5 h-3.5" />
                          <span>Mark Done</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => restoreSuggestion(item.id)}
                          className="h-8 px-3 rounded-full text-[12px] font-medium text-slate-600 dark:text-zinc-300 hover:bg-slate-100 dark:hover:bg-white/[0.08] inline-flex items-center gap-1 transition-colors cursor-pointer"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          <span>Restore</span>
                        </button>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>

        {/* 5. Interactive Before -> During -> After Playbooks */}
        <section
          aria-label="Operational playbooks"
          className="rounded-3xl bg-white dark:bg-[#1c1c22] border border-slate-200/90 dark:border-white/[0.08] p-5 sm:p-6 space-y-5"
        >
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="flex items-center gap-2.5">
              <Layers className="w-4.5 h-4.5 text-[#008069] dark:text-[#00a884] shrink-0" />
              <div>
                <h2 className="text-[15px] font-semibold text-slate-900 dark:text-zinc-50">
                  Interactive Operational Playbooks
                </h2>
                <p className="text-[12.5px] text-slate-500 dark:text-zinc-400">
                  Follow clear Before, During, and After steps adapted to {domainCopy.workspaceLabel}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5 p-1 rounded-xl bg-slate-100 dark:bg-[#121216] border border-slate-200/80 dark:border-white/[0.08]">
              {playbooks.map((pb) => {
                const isSelected = pb.id === activePlaybook.id;
                return (
                  <button
                    key={pb.id}
                    type="button"
                    onClick={() => setSelectedPlaybookId(pb.id)}
                    className={`h-8 px-3 rounded-lg text-[12px] font-medium transition-colors cursor-pointer ${isSelected
                      ? 'bg-white dark:bg-[#24242b] text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-200'
                      }`}
                  >
                    {pb.title.replace(`${domainCopy.workspaceLabel} `, '')}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-1">
            <h3 className="text-[14px] font-semibold text-slate-900 dark:text-zinc-100">
              {activePlaybook.title}
            </h3>
            <p className="text-[13px] text-slate-500 dark:text-zinc-400">
              {activePlaybook.subtitle}
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3.5">
            {activePlaybook.steps.map((step, index) => (
              <div
                key={step.id}
                className="rounded-2xl bg-slate-50/90 dark:bg-[#24242b] border border-slate-200/75 dark:border-white/[0.06] p-4 flex flex-col justify-between gap-3.5"
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[12px] font-medium text-slate-500 dark:text-zinc-400">
                      Step {index + 1} · {step.stage}
                    </span>
                    {step.isSatisfied ? (
                      <span className="inline-flex items-center gap-1 text-[11.5px] font-medium text-[#008069] dark:text-[#00a884]">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Ready</span>
                      </span>
                    ) : (
                      <span className="text-[11.5px] font-medium text-slate-500 dark:text-zinc-400">
                        Action
                      </span>
                    )}
                  </div>

                  <h4 className="text-[13.5px] font-semibold leading-snug text-slate-900 dark:text-zinc-50">
                    {step.title}
                  </h4>

                  <p className="text-[12.5px] leading-relaxed text-slate-600 dark:text-zinc-300">
                    {step.detail}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() =>
                    executeNavigationTarget({
                      targetTab: step.targetTab,
                      verticalSubTab: step.verticalSubTab,
                      weddingSubTab: step.weddingSubTab,
                      openSettingsSection: step.openSettingsSection,
                      studioCommand: step.studioCommand,
                    })
                  }
                  className="h-8 px-3 rounded-lg bg-white dark:bg-[#1c1c22] hover:bg-slate-100 dark:hover:bg-[#2c2c34] border border-slate-200/90 dark:border-white/[0.08] text-slate-800 dark:text-zinc-100 text-[12px] font-medium inline-flex items-center justify-between transition-colors cursor-pointer"
                >
                  <span>{step.actionLabel}</span>
                  <ArrowRight className="w-3.5 h-3.5 text-slate-400" />
                </button>
              </div>
            ))}
          </div>
        </section>

        {/* 6. Core WhatsApp Operating Rules */}
        <section
          aria-label="WhatsApp operational rules"
          className="rounded-3xl bg-white dark:bg-[#1c1c22] border border-slate-200/90 dark:border-white/[0.08] p-5 sm:p-6 space-y-4"
        >
          <h2 className="text-[15px] font-semibold text-slate-900 dark:text-zinc-50">
            WhatsApp Operating Rules
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
            <div className="p-4 rounded-2xl bg-slate-50/90 dark:bg-[#24242b] border border-slate-200/75 dark:border-white/[0.06] space-y-1.5">
              <div className="flex items-center gap-2 text-[13px] font-semibold text-slate-900 dark:text-zinc-100">
                <Clock className="w-3.5 h-3.5 text-slate-500 dark:text-zinc-400" />
                <span>The 24h Free Window</span>
              </div>
              <p className="text-[12.5px] leading-relaxed text-slate-600 dark:text-zinc-300">
                When a customer messages first, replies and media inside 24 hours carry zero Meta template fee.
              </p>
            </div>

            <div className="p-4 rounded-2xl bg-slate-50/90 dark:bg-[#24242b] border border-slate-200/75 dark:border-white/[0.06] space-y-1.5">
              <div className="flex items-center gap-2 text-[13px] font-semibold text-slate-900 dark:text-zinc-100">
                <FileText className="w-3.5 h-3.5 text-slate-500 dark:text-zinc-400" />
                <span>Approved Templates Required</span>
              </div>
              <p className="text-[12.5px] leading-relaxed text-slate-600 dark:text-zinc-300">
                After 24 hours without an inbound reply, outbound messaging requires a Meta-approved template.
              </p>
            </div>

            <div className="p-4 rounded-2xl bg-slate-50/90 dark:bg-[#24242b] border border-slate-200/75 dark:border-white/[0.06] space-y-1.5">
              <div className="flex items-center gap-2 text-[13px] font-semibold text-slate-900 dark:text-zinc-100">
                <ShieldCheck className="w-3.5 h-3.5 text-slate-500 dark:text-zinc-400" />
                <span>Safe Dispatch Pacing</span>
              </div>
              <p className="text-[12.5px] leading-relaxed text-slate-600 dark:text-zinc-300">
                Avoid sudden volume spikes. Queue campaigns cleanly and segment out opted-out numbers first.
              </p>
            </div>

            <div className="p-4 rounded-2xl bg-slate-50/90 dark:bg-[#24242b] border border-slate-200/75 dark:border-white/[0.06] space-y-1.5">
              <div className="flex items-center gap-2 text-[13px] font-semibold text-slate-900 dark:text-zinc-100">
                <CreditCard className="w-3.5 h-3.5 text-slate-500 dark:text-zinc-400" />
                <span>Meta Direct Billing</span>
              </div>
              <p className="text-[12.5px] leading-relaxed text-slate-600 dark:text-zinc-300">
                Link a payment card in Meta Business Manager so approved templates never stall; Tharo charges zero markup.
              </p>
            </div>
          </div>
        </section>
      </div>
    </MotionConfig>
  );
};
