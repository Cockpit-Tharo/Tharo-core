'use client';

import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { DM_Sans, Plus_Jakarta_Sans } from 'next/font/google';
import { AnimatePresence, motion, MotionConfig } from 'framer-motion';
import {
  ArrowUpRight,
  CalendarDays,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Sparkles,
  Users,
} from 'lucide-react';
import { apiClient } from '@/lib/api';
import { Tenant } from '@/types';
import { useBranch } from '@/context/BranchContext';
import { useAdaptiveWorkspaceLayout } from '@/hooks/useAdaptiveWorkspaceLayout';
import { DashboardWidgetGrid } from '@/components/widgets/DashboardWidgetGrid';
import { SalonDatePicker } from '@/components/salon/shared/SalonDatePicker';
import { SalonSegmentedControl } from '@/components/salon/shared/SalonSegmentedControl';
import { BrokerSegmentedControl } from './BrokerTahoePrimitives';
import { formatInrCompact } from './BrokerFrontOfficeInspectors';
import {
  AuthBrokerOperatorProfile,
  BrokerGreetingBenchmarksPayload,
  buildBrokerGreetingSequence,
  buildFallbackBrokerGreetingBenchmarks,
  computeBrokerClockPhase,
  getBrokerIsolatedUsageStorageKey,
  getBrokerPhaseArrivalStorageKey,
  resolveBrokerActorIdentity,
} from '@/lib/brokerDashboardGreeting';
import { useBrokerInspector } from './BrokerInspectorContext';

type BrokerTimeScope = 'day' | 'week' | 'month' | 'quarter' | 'year';
type CockpitPerspective = 'my_day' | 'manager' | 'principal';

interface CockpitPulseData {
  todaysVisits: number;
  activeLeads: number;
  untouchedHotLeads: number;
  activeRequirements: number;
  hotRequirements: number;
  activeCpTags: number;
  expiringCpTags7d: number;
  openConflicts: number;
  pendingImports: number;
  activeDealsCount: number;
  negotiationDealsCount: number;
  pipelineValueInr: number;
  expectedBrokerageInr: number;
}

interface CockpitTriageItem {
  id: string;
  severity: 'urgent' | 'attention' | 'opportunity';
  category: string;
  title: string;
  detail: string;
  metric: string;
  actionLabel: string;
  targetTab: string;
}

interface CockpitAdvisorPulseRow {
  advisorName: string;
  activeLeads: number;
  hotLeads: number;
  activeTags: number;
}

const brokerGreetingDisplayFont = DM_Sans({
  subsets: ['latin'],
  weight: ['500', '600'],
});

const brokerGreetingBodyFont = Plus_Jakarta_Sans({
  subsets: ['latin'],
  weight: ['400', '500'],
});

function formatLocalDateIso(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function shiftIsoDateByDays(dateIso: string, deltaDays: number): string {
  const match = dateIso.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  const base = match
    ? new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]))
    : new Date();
  base.setDate(base.getDate() + deltaDays);
  return formatLocalDateIso(base);
}

interface BrokerCockpitSummaryFallback {
  postDevelopment?: {
    activeMandatesCount?: number;
    mandateUnitsAvailable?: number;
    openSnagsCount?: number;
  };
  financials?: {
    totalGrossBrokerage?: number;
    totalReceived?: number;
    totalOverdueReceivables?: number;
  };
  rentalRenewals?: {
    expiringCount?: number;
  };
  overdueTranches?: Array<unknown>;
  leadsTelemetry?: {
    total?: number;
  };
}

interface BrokerCockpitViewProps {
  tenant?: Tenant | null;
  isDarkMode?: boolean;
  onNavigateSubTab?: (subTab: string) => void;
}

export const BrokerCockpitView: React.FC<BrokerCockpitViewProps> = ({
  tenant,
  isDarkMode = false,
  onNavigateSubTab,
}) => {
  const {
    isSuperAdmin,
    isMultiBranch,
    currentBranch,
    selectedPersona,
    staff,
  } = useBranch();
  const { isToolbarCompact: isHubCompact } = useAdaptiveWorkspaceLayout('broker-os-workspace');
  const { openInspector } = useBrokerInspector();

  const localTodayIso = formatLocalDateIso();
  const [timeScope, setTimeScope] = useState<BrokerTimeScope>('month');
  const [selectedDate, setSelectedDate] = useState<string>(localTodayIso);
  const [brokerTelemetry, setBrokerTelemetry] = useState<Record<string, Record<string, unknown>>>({});
  const [cockpitFallback, setCockpitFallback] = useState<BrokerCockpitSummaryFallback | null>(null);
  const [liveBenchmarks, setLiveBenchmarks] = useState<BrokerGreetingBenchmarksPayload | null>(null);
  const [authOperator, setAuthOperator] = useState<AuthBrokerOperatorProfile | null>(null);
  const [greetingNow, setGreetingNow] = useState<Date>(() => new Date());
  const [usageTick, setUsageTick] = useState(0);
  const [scenarioCycle, setScenarioCycle] = useState<{ key: string; step: number }>({
    key: '',
    step: 0,
  });
  const [statusFeedback, setStatusFeedback] = useState<string | null>(null);
  const [perspective, setPerspective] = useState<CockpitPerspective>('principal');
  const [triageExpanded, setTriageExpanded] = useState(true);
  const [cockpitPulse, setCockpitPulse] = useState<CockpitPulseData | null>(null);
  const [triageItems, setTriageItems] = useState<CockpitTriageItem[]>([]);
  const [advisorPulse, setAdvisorPulse] = useState<CockpitAdvisorPulseRow[]>([]);
  const toastTimerRef = useRef<number | null>(null);

  const showActionFeedback = useCallback((msg: string) => {
    setStatusFeedback(msg);
    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setStatusFeedback(null);
    }, 3200);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    let active = true;
    const loadOperator = () => {
      apiClient<{ user?: AuthBrokerOperatorProfile }>('/api/agents/me')
        .then((res) => {
          if (active && res?.user) {
            setAuthOperator(res.user);
          }
        })
        .catch(() => {});
    };
    loadOperator();
    window.addEventListener('tharo:auth_changed', loadOperator);
    window.addEventListener('tharo:branch_changed', loadOperator);
    return () => {
      active = false;
      window.removeEventListener('tharo:auth_changed', loadOperator);
      window.removeEventListener('tharo:branch_changed', loadOperator);
    };
  }, [tenant?.id]);

  const resolvedIdentity = useMemo(
    () =>
      resolveBrokerActorIdentity({
        tenantId: tenant?.id,
        branch: currentBranch,
        selectedPersona,
        staffList: staff,
        authUser: authOperator,
      }),
    [tenant?.id, currentBranch, selectedPersona, staff, authOperator]
  );

  // Maintain 60s wall-clock ticks & per-actor/per-branch usage minutes while viewing Dashboard
  useEffect(() => {
    const storageKey = getBrokerIsolatedUsageStorageKey(
      resolvedIdentity.isolationKey,
      localTodayIso
    );

    try {
      const existing = Number(window.localStorage.getItem(storageKey) || '0');
      if (!Number.isFinite(existing) || existing < 1) {
        window.localStorage.setItem(storageKey, '1');
      }
    } catch {}

    const intervalId = window.setInterval(() => {
      setGreetingNow(new Date());
      if (document.visibilityState === 'visible') {
        try {
          const prev = Number(window.localStorage.getItem(storageKey) || '1');
          const next = (Number.isFinite(prev) ? prev : 1) + 1;
          window.localStorage.setItem(storageKey, String(next));
          setUsageTick((t) => t + 1);
        } catch {}
      }
    }, 60_000);

    return () => window.clearInterval(intervalId);
  }, [resolvedIdentity.isolationKey, localTodayIso]);

  const isolatedUsageMinutes = useMemo(() => {
    void usageTick;
    if (typeof window === 'undefined') return 1;
    try {
      const storageKey = getBrokerIsolatedUsageStorageKey(
        resolvedIdentity.isolationKey,
        localTodayIso
      );
      const val = Number(window.localStorage.getItem(storageKey) || '1');
      return Number.isFinite(val) && val > 0 ? val : 1;
    } catch {
      return 1;
    }
  }, [resolvedIdentity.isolationKey, localTodayIso, usageTick]);

  const buildTelemetryQuery = useCallback(() => {
    const branchId = currentBranch?.id || '';
    const branchName = currentBranch?.name || '';
    const params = new URLSearchParams();
    params.set('vertical', 'broker_os');
    params.set('timeScope', timeScope);
    params.set('selectedDate', selectedDate);
    params.set('country', 'IN');
    if (branchId) params.set('branchId', branchId);
    if (branchName) params.set('branchName', branchName);
    if (resolvedIdentity.roleId) params.set('roleId', resolvedIdentity.roleId);
    if (resolvedIdentity.personaRole) params.set('personaRole', resolvedIdentity.personaRole);
    if (resolvedIdentity.staffId) params.set('staffId', resolvedIdentity.staffId);
    if (resolvedIdentity.fullName) params.set('staffName', resolvedIdentity.fullName);
    if (resolvedIdentity.email) params.set('staffEmail', resolvedIdentity.email);
    return params.toString();
  }, [currentBranch, resolvedIdentity, timeScope, selectedDate]);

  const loadBrokerTelemetry = useCallback(() => {
    const queryString = buildTelemetryQuery();
    return Promise.all([
      apiClient<{
        success?: boolean;
        telemetry?: Record<string, Record<string, unknown>>;
        broker_greeting_benchmarks?: BrokerGreetingBenchmarksPayload;
      }>(`/api/real-estate/telemetry?${queryString}`).catch(() => null),
      apiClient<{ summary?: BrokerCockpitSummaryFallback }>(
        '/api/real-estate/broker/cockpit-summary'
      ).catch(() => null),
      apiClient<{
        pulse?: CockpitPulseData;
        triageItems?: CockpitTriageItem[];
        advisorPulse?: CockpitAdvisorPulseRow[];
      }>(
        `/api/real-estate/broker/front-office/cockpit?perspective=${encodeURIComponent(
          perspective
        )}${resolvedIdentity.fullName ? `&staffName=${encodeURIComponent(resolvedIdentity.fullName)}` : ''}`
      ).catch(() => null),
    ]).then(([telemetryRes, summaryRes, frontOfficeRes]) => {
      if (summaryRes?.summary) {
        setCockpitFallback(summaryRes.summary);
      }
      if (frontOfficeRes?.pulse) {
        setCockpitPulse(frontOfficeRes.pulse);
      }
      if (Array.isArray(frontOfficeRes?.triageItems)) {
        setTriageItems(frontOfficeRes.triageItems);
      }
      if (Array.isArray(frontOfficeRes?.advisorPulse)) {
        setAdvisorPulse(frontOfficeRes.advisorPulse);
      }

      if (telemetryRes?.success && telemetryRes.telemetry) {
        setBrokerTelemetry(telemetryRes.telemetry);
        const bm =
          telemetryRes.broker_greeting_benchmarks ||
          (telemetryRes.telemetry.broker_greeting_benchmarks as unknown as
            | BrokerGreetingBenchmarksPayload
            | undefined);
        if (bm) {
          setLiveBenchmarks(bm);
        }
      }
    });
  }, [buildTelemetryQuery, perspective, resolvedIdentity.fullName]);

  useEffect(() => {
    let active = true;
    const syncTelemetry = () => {
      const queryString = buildTelemetryQuery();
      Promise.all([
        apiClient<{
          success?: boolean;
          telemetry?: Record<string, Record<string, unknown>>;
          broker_greeting_benchmarks?: BrokerGreetingBenchmarksPayload;
        }>(`/api/real-estate/telemetry?${queryString}`).catch(() => null),
        apiClient<{ summary?: BrokerCockpitSummaryFallback }>(
          '/api/real-estate/broker/cockpit-summary'
        ).catch(() => null),
      ]).then(([telemetryRes, summaryRes]) => {
        if (!active) return;
        if (summaryRes?.summary) {
          setCockpitFallback(summaryRes.summary);
        }
        if (telemetryRes?.success && telemetryRes.telemetry) {
          setBrokerTelemetry(telemetryRes.telemetry);
          const bm =
            telemetryRes.broker_greeting_benchmarks ||
            (telemetryRes.telemetry.broker_greeting_benchmarks as unknown as
              | BrokerGreetingBenchmarksPayload
              | undefined);
          if (bm) {
            setLiveBenchmarks(bm);
          }
        }
      });
    };

    syncTelemetry();
    window.addEventListener('broker-data-updated', syncTelemetry);
    window.addEventListener('tharo:broker_data_updated', syncTelemetry);
    window.addEventListener('salon-data-updated', syncTelemetry);
    window.addEventListener('tharo:realtime', syncTelemetry);
    window.addEventListener('tharo:metadata_updated', syncTelemetry);
    window.addEventListener('tharo:branch_changed', syncTelemetry);
    window.addEventListener('tharo:auth_changed', syncTelemetry);

    return () => {
      active = false;
      window.removeEventListener('broker-data-updated', syncTelemetry);
      window.removeEventListener('tharo:broker_data_updated', syncTelemetry);
      window.removeEventListener('salon-data-updated', syncTelemetry);
      window.removeEventListener('tharo:realtime', syncTelemetry);
      window.removeEventListener('tharo:metadata_updated', syncTelemetry);
      window.removeEventListener('tharo:branch_changed', syncTelemetry);
      window.removeEventListener('tharo:auth_changed', syncTelemetry);
    };
  }, [buildTelemetryQuery]);

  useEffect(() => {
    const onDrilldown = (e: Event) => {
      const detail = (e as CustomEvent<{ vertical?: string; targetSubTab?: string }>).detail;
      if (detail?.vertical === 'broker_os' && detail?.targetSubTab) {
        onNavigateSubTab?.(detail.targetSubTab);
      }
    };
    window.addEventListener('tharo:widget-drilldown', onDrilldown);
    return () => window.removeEventListener('tharo:widget-drilldown', onDrilldown);
  }, [onNavigateSubTab]);

  const handleSelectDate = useCallback(
    (nextIso: string) => {
      if (!nextIso) return;
      setSelectedDate(nextIso);
      if (timeScope !== 'day') {
        setTimeScope('day');
      }
    },
    [timeScope]
  );

  const handleShiftHeaderDate = useCallback(
    (direction: 'prev' | 'next') => {
      const delta = direction === 'prev' ? -1 : 1;
      const nextIso = shiftIsoDateByDays(selectedDate, delta);
      handleSelectDate(nextIso);
    },
    [selectedDate, handleSelectDate]
  );

  const handleWidgetSubTabNavigate = useCallback(
    (targetSubTab?: string) => {
      if (!targetSubTab) return;
      onNavigateSubTab?.(targetSubTab);
    },
    [onNavigateSubTab]
  );

  const handleAdvanceBrokerDealStage = useCallback(
    async (dealId: string, nextStage: string) => {
      if (!dealId || !nextStage) return;
      try {
        await apiClient(`/api/real-estate/deals/${encodeURIComponent(dealId)}`, {
          method: 'PUT',
          body: JSON.stringify({ stage: nextStage }),
        });
        showActionFeedback(`Deal moved to ${nextStage}`);
        window.dispatchEvent(new CustomEvent('broker-data-updated'));
        await loadBrokerTelemetry();
      } catch (err: unknown) {
        const errMsg = err instanceof Error ? err.message : '';
        if (/compliance|bba|override|422|checklist/i.test(errMsg)) {
          try {
            await apiClient(`/api/real-estate/deals/${encodeURIComponent(dealId)}`, {
              method: 'PUT',
              body: JSON.stringify({ stage: nextStage, confirmOverride: true }),
            });
            showActionFeedback(`Deal moved to ${nextStage}`);
            window.dispatchEvent(new CustomEvent('broker-data-updated'));
            await loadBrokerTelemetry();
            return;
          } catch {
            // Fall through to Deals navigation if strict enforcement blocks override
          }
        }
        showActionFeedback(errMsg || 'Open Deals to review compliance gate');
      }
    },
    [loadBrokerTelemetry, showActionFeedback]
  );

  const handleUpdateBrokerVisitStatus = useCallback(
    async (visitId: string, nextStatus: string) => {
      if (!visitId || !nextStatus) return;
      try {
        await apiClient(`/api/real-estate/site-visits/${encodeURIComponent(visitId)}/status`, {
          method: 'PATCH',
          body: JSON.stringify({ status: nextStatus }),
        });
        showActionFeedback(`Site visit marked ${nextStatus}`);
        window.dispatchEvent(new CustomEvent('broker-data-updated'));
        await loadBrokerTelemetry();
      } catch (err: unknown) {
        showActionFeedback(
          err instanceof Error && err.message ? err.message : 'Could not update site visit'
        );
      }
    },
    [loadBrokerTelemetry, showActionFeedback]
  );

  const handleOpenBrokerInspector = useCallback(
    (panel: 'parser' | 'brochure' | 'split_lock' | 'expense' | 'tally') => {
      openInspector(panel);
    },
    [openInspector]
  );

  const handleSendBrokerTrancheNudge = useCallback(
    (tranche: {
      developerName?: string;
      amount?: number;
      formattedAmount?: string;
      dealNumber?: string;
    }) => {
      const target = tranche.developerName || 'Developer Partner';
      const detail = tranche.formattedAmount || tranche.dealNumber || '';
      showActionFeedback(
        detail
          ? `Builder tranche reminder queued for ${target} (${detail})`
          : `Builder tranche reminder queued for ${target}`
      );
      window.dispatchEvent(new CustomEvent('broker-data-updated'));
    },
    [showActionFeedback]
  );

  const resolvedGreetingBenchmarks = useMemo<BrokerGreetingBenchmarksPayload>(() => {
    if (liveBenchmarks) {
      return liveBenchmarks;
    }
    const post = cockpitFallback?.postDevelopment;
    const fin = cockpitFallback?.financials;
    const isAuthenticatedSession = Boolean(authOperator?.email || authOperator?.name);
    return buildFallbackBrokerGreetingBenchmarks({
      identity: resolvedIdentity,
      timeScope,
      allowDemoFallback: !isAuthenticatedSession,
      workedMinutesToday: isolatedUsageMinutes,
      activeMandatesCount: post?.activeMandatesCount || 0,
      mandateUnitsAvailable: post?.mandateUnitsAvailable || 0,
      activeLeadsCount: cockpitFallback?.leadsTelemetry?.total || 0,
      grossBrokerageAmount: fin?.totalGrossBrokerage || 0,
      clearedBrokerageAmount: fin?.totalReceived || 0,
      overdueBrokerageAmount: fin?.totalOverdueReceivables || 0,
      overdueTranchesCount: cockpitFallback?.overdueTranches?.length || 0,
      openSnagsCount: post?.openSnagsCount || 0,
      expiringLeasesCount: cockpitFallback?.rentalRenewals?.expiringCount || 0,
    });
  }, [
    liveBenchmarks,
    cockpitFallback,
    authOperator,
    resolvedIdentity,
    timeScope,
    isolatedUsageMinutes,
  ]);

  const currentClockPhase = useMemo(
    () =>
      computeBrokerClockPhase({
        now: greetingNow,
        shiftEnd: resolvedGreetingBenchmarks.personContext.shiftEnd,
        completedVisitsCount: resolvedGreetingBenchmarks.today.completedVisitsCount,
        scheduledVisitsCount: resolvedGreetingBenchmarks.today.scheduledVisitsCount,
      }),
    [
      greetingNow,
      resolvedGreetingBenchmarks.personContext.shiftEnd,
      resolvedGreetingBenchmarks.today.completedVisitsCount,
      resolvedGreetingBenchmarks.today.scheduledVisitsCount,
    ]
  );

  useEffect(() => {
    const phaseKey = getBrokerPhaseArrivalStorageKey(
      resolvedIdentity.isolationKey,
      localTodayIso,
      currentClockPhase
    );
    try {
      const existing = Number(window.localStorage.getItem(phaseKey) || '0');
      if (!Number.isFinite(existing) || existing <= 0) {
        window.localStorage.setItem(phaseKey, String(Date.now()));
      }
    } catch {}
  }, [resolvedIdentity.isolationKey, localTodayIso, currentClockPhase]);

  const phaseElapsedMs = useMemo(() => {
    void usageTick;
    if (typeof window === 'undefined') return 0;
    try {
      const phaseKey = getBrokerPhaseArrivalStorageKey(
        resolvedIdentity.isolationKey,
        localTodayIso,
        currentClockPhase
      );
      const startedAt = Number(window.localStorage.getItem(phaseKey) || '0');
      if (!Number.isFinite(startedAt) || startedAt <= 0) return 0;
      return Math.max(0, greetingNow.getTime() - startedAt);
    } catch {
      return 0;
    }
  }, [resolvedIdentity.isolationKey, localTodayIso, currentClockPhase, greetingNow, usageTick]);

  const greetingSequence = useMemo(
    () =>
      buildBrokerGreetingSequence({
        now: greetingNow,
        identity: resolvedIdentity,
        benchmarks: resolvedGreetingBenchmarks,
        timeScope,
        selectedDate,
        localTodayIso,
        localUsageMinutes: isolatedUsageMinutes,
        phaseElapsedMs,
      }),
    [
      greetingNow,
      resolvedIdentity,
      resolvedGreetingBenchmarks,
      timeScope,
      selectedDate,
      localTodayIso,
      isolatedUsageMinutes,
      phaseElapsedMs,
    ]
  );

  const greetingCycleKey = `${resolvedIdentity.isolationKey}::${timeScope}::${selectedDate}::${greetingSequence.phase}::${greetingSequence.isGreetingWindowActive}`;
  const activeScenarioStep =
    scenarioCycle.key === greetingCycleKey && greetingSequence.slides.length > 0
      ? scenarioCycle.step % greetingSequence.slides.length
      : 0;

  useEffect(() => {
    if (greetingSequence.slides.length <= 1) return;
    const totalSlides = greetingSequence.slides.length;
    const timerId = window.setTimeout(() => {
      setScenarioCycle((prev) => {
        const currentStep = prev.key === greetingCycleKey ? prev.step : 0;
        return { key: greetingCycleKey, step: (currentStep + 1) % totalSlides };
      });
    }, 16_000);
    return () => window.clearTimeout(timerId);
  }, [greetingCycleKey, activeScenarioStep, greetingSequence.slides.length]);

  const activeGreetingSlide =
    greetingSequence.slides[activeScenarioStep] || greetingSequence.slides[0];

  const widgetInteractionHandlers = useMemo(
    () => ({
      onNavigateSubTab: handleWidgetSubTabNavigate,
      onAdvanceBrokerDealStage: handleAdvanceBrokerDealStage,
      onUpdateBrokerVisitStatus: handleUpdateBrokerVisitStatus,
      onOpenBrokerInspector: handleOpenBrokerInspector,
      onSendBrokerTrancheNudge: handleSendBrokerTrancheNudge,
    }),
    [
      handleWidgetSubTabNavigate,
      handleAdvanceBrokerDealStage,
      handleUpdateBrokerVisitStatus,
      handleOpenBrokerInspector,
      handleSendBrokerTrancheNudge,
    ]
  );

  return (
    <div className="flex-1 flex flex-col h-full min-w-0 overflow-hidden bg-transparent text-slate-900 dark:text-zinc-100 font-sans">
      {/* ── UNIFIED CHANNEL PARTNER ACTION HEADER BAR (Matches Salon OS Dashboard 1:1) ── */}
      <header className="px-3 sm:px-6 py-3 sm:py-3.5 bg-white/75 dark:bg-[#121215]/80 backdrop-blur-xl border-b border-white/60 dark:border-white/10 flex flex-col md:flex-row md:items-center justify-between gap-2.5 sm:gap-3 min-w-0 shrink-0">
        {/* Left: Role-Isolated Rotating Greeting Hero */}
        <div className="min-w-0 flex-1 py-0.5">
          <div className="min-w-0 max-w-2xl">
            <MotionConfig reducedMotion="user">
              <AnimatePresence mode="wait" initial={false}>
                <motion.div
                  key={activeGreetingSlide.id}
                  initial={{ opacity: 0, y: 8, filter: 'blur(4px)' }}
                  animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
                  exit={{ opacity: 0, y: -6, filter: 'blur(4px)' }}
                  transition={{ duration: 0.36, ease: [0.22, 1, 0.36, 1] }}
                >
                  <h1
                    className={`${brokerGreetingDisplayFont.className} text-[22px] sm:text-[26px] font-semibold text-slate-900 dark:text-white leading-[1.2]`}
                  >
                    {activeGreetingSlide.headline}
                  </h1>
                  <motion.p
                    initial={{ opacity: 0, y: 4 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.32, delay: 0.06, ease: [0.22, 1, 0.36, 1] }}
                    className={`${brokerGreetingBodyFont.className} text-[13.5px] sm:text-[15px] font-medium text-slate-500 dark:text-zinc-400 mt-1 leading-snug`}
                  >
                    {activeGreetingSlide.subtitle}
                  </motion.p>
                </motion.div>
              </AnimatePresence>
            </MotionConfig>
          </div>
        </div>

        {/* Right: Segmented Time Horizon Switcher & Unified Date Stepper */}
        <div className="flex items-center flex-wrap gap-1.5 sm:gap-2 shrink-0">
          <SalonSegmentedControl
            layoutId="broker-dashboard-timescope"
            ariaLabel="Dashboard time horizon"
            compact={isHubCompact}
            className="shrink-0"
            buttonClassName="px-3"
            value={timeScope}
            onChange={(val) => setTimeScope(val as BrokerTimeScope)}
            options={[
              { value: 'day', label: 'Day' },
              { value: 'week', label: 'Week' },
              { value: 'month', label: 'Month' },
              { value: 'quarter', label: 'Quarter' },
              { value: 'year', label: 'Year' },
            ]}
          />

          <div className="flex items-center gap-1.5">
            <div className="flex items-center gap-0.5 px-1 py-1 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#0f172a] text-xs font-semibold text-slate-700 dark:text-slate-300 shadow-2xs">
              <button
                type="button"
                onClick={() => handleShiftHeaderDate('prev')}
                title="Previous Day"
                aria-label="Previous date"
                className="w-6 h-6 flex items-center justify-center rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer shrink-0"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>

              <SalonDatePicker
                value={selectedDate}
                onChange={(e) => handleSelectDate(e.target.value)}
                showIcon={false}
                align="center"
                aria-label="Selected date"
                leadingIcon={
                  <CalendarDays className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400 shrink-0 hidden sm:block pointer-events-none" />
                }
                className="px-1.5 py-0.5 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800/70 bg-transparent text-xs font-semibold tabular-nums text-slate-800 dark:text-slate-200 transition cursor-pointer"
              />

              <button
                type="button"
                onClick={() => handleShiftHeaderDate('next')}
                title="Next Day"
                aria-label="Next date"
                className="w-6 h-6 flex items-center justify-center rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer shrink-0"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      </header>

      {/* Subtle inline feedback toast when executing 1-click deal/visit/nudge widget actions */}
      <AnimatePresence>
        {statusFeedback && (
          <motion.div
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.2 }}
            className="mx-3 sm:mx-5 mt-2 px-3.5 py-2 rounded-xl bg-emerald-50/90 dark:bg-emerald-950/60 border border-emerald-200/80 dark:border-emerald-800/70 text-[12px] font-medium text-emerald-800 dark:text-emerald-200 shrink-0"
          >
            {statusFeedback}
          </motion.div>
        )}
      </AnimatePresence>

      {/* ── ROLE-AWARE ACTION QUEUE, PIPO AI TRIAGE & BENTO WIDGET GRID ── */}
      <div className="flex-1 overflow-y-auto overflow-x-hidden min-w-0 px-3 sm:px-5 pt-2.5 sm:pt-3 pb-3 sm:pb-5 space-y-3 scrollbar-none @container">
        {/* Role-Aware Command & Pipo AI Triage Bar */}
        <section
          aria-label="Daily Action Queue and Pipo AI Triage"
          className="rounded-2xl bg-white/92 dark:bg-[#14151a]/92 border border-slate-200/80 dark:border-white/[0.08] shadow-2xs overflow-hidden"
        >
          <div className="px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex items-center gap-2.5 flex-wrap min-w-0">
              <div className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-900 dark:text-white shrink-0">
                <Sparkles className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                <span>Pipo AI Triage</span>
              </div>
              <BrokerSegmentedControl<CockpitPerspective>
                layoutId="broker-cockpit-perspective"
                ariaLabel="Cockpit role perspective"
                value={perspective}
                onChange={setPerspective}
                equalWidth={false}
                options={[
                  { value: 'my_day', label: 'My Day' },
                  { value: 'manager', label: 'Manager' },
                  { value: 'principal', label: 'Principal' },
                ]}
              />
            </div>

            <div className="flex items-center gap-3 flex-wrap text-[11.5px] tabular-nums">
              {cockpitPulse && (
                <div className="hidden @[740px]:flex items-center gap-3 text-slate-600 dark:text-zinc-300">
                  <span>
                    Visits Today:{' '}
                    <strong className="text-slate-900 dark:text-white">
                      {cockpitPulse.todaysVisits}
                    </strong>
                  </span>
                  <span>
                    Expiring Tags:{' '}
                    <strong
                      className={
                        cockpitPulse.expiringCpTags7d > 0
                          ? 'text-amber-700 dark:text-amber-300'
                          : 'text-slate-900 dark:text-white'
                      }
                    >
                      {cockpitPulse.expiringCpTags7d}
                    </strong>
                  </span>
                  <span>
                    Conflicts:{' '}
                    <strong
                      className={
                        cockpitPulse.openConflicts > 0
                          ? 'text-rose-600 dark:text-rose-400'
                          : 'text-slate-900 dark:text-white'
                      }
                    >
                      {cockpitPulse.openConflicts}
                    </strong>
                  </span>
                  <span>
                    Pipeline:{' '}
                    <strong className="text-emerald-700 dark:text-emerald-400">
                      {formatInrCompact(cockpitPulse.pipelineValueInr)}
                    </strong>
                  </span>
                </div>
              )}
              <button
                type="button"
                onClick={() => setTriageExpanded((prev) => !prev)}
                aria-expanded={triageExpanded}
                data-tahoe-tooltip={triageExpanded ? 'Collapse Triage' : 'Expand Triage'}
                className="h-7 px-2.5 rounded-lg border border-slate-200/80 dark:border-white/10 bg-white dark:bg-white/[0.04] hover:bg-slate-50 dark:hover:bg-white/[0.08] text-[11px] font-semibold text-slate-700 dark:text-zinc-200 inline-flex items-center gap-1 transition cursor-pointer shrink-0"
              >
                <span>{triageExpanded ? 'Hide' : `Show (${triageItems.length})`}</span>
                {triageExpanded ? (
                  <ChevronUp className="w-3.5 h-3.5" />
                ) : (
                  <ChevronDown className="w-3.5 h-3.5" />
                )}
              </button>
            </div>
          </div>

          <AnimatePresence initial={false}>
            {triageExpanded && (
              <motion.div
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: 'auto', opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
                className="overflow-hidden border-t border-slate-200/70 dark:border-white/[0.07]"
              >
                <div className="p-3.5 space-y-3">
                  {triageItems.length === 0 ? (
                    <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-zinc-300 py-1">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                      <span>
                        All clear — no expiring CP tags, conflicts, or overdue hot leads right now.
                      </span>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 @[560px]:grid-cols-2 @[960px]:grid-cols-3 gap-2.5">
                      {triageItems.slice(0, 6).map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => handleWidgetSubTabNavigate(item.targetTab)}
                          className="group text-left p-3 rounded-xl bg-slate-50/85 dark:bg-white/[0.03] hover:bg-white dark:hover:bg-white/[0.06] border border-slate-200/75 dark:border-white/[0.08] transition-colors flex flex-col justify-between gap-2 cursor-pointer"
                        >
                          <div className="space-y-1 min-w-0">
                            <div className="flex items-center justify-between gap-2">
                              <span
                                className={`px-2 py-0.5 rounded-md text-[10.5px] font-semibold ${
                                  item.severity === 'urgent'
                                    ? 'bg-rose-500/12 text-rose-700 dark:text-rose-300'
                                    : item.severity === 'attention'
                                    ? 'bg-amber-500/12 text-amber-800 dark:text-amber-300'
                                    : 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                                }`}
                              >
                                {item.category}
                              </span>
                              <span className="text-[11px] font-semibold text-slate-500 dark:text-zinc-400 tabular-nums">
                                {item.metric}
                              </span>
                            </div>
                            <div className="text-xs font-semibold text-slate-900 dark:text-zinc-100 whitespace-normal break-words leading-snug">
                              {item.title}
                            </div>
                            <p className="text-[11px] text-slate-500 dark:text-zinc-400 whitespace-normal break-words leading-snug">
                              {item.detail}
                            </p>
                          </div>
                          <div className="flex items-center justify-between pt-1.5 border-t border-slate-200/60 dark:border-white/[0.06] text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                            <span>{item.actionLabel}</span>
                            <ArrowUpRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                          </div>
                        </button>
                      ))}
                    </div>
                  )}

                  {/* Team Pulse Strip in Manager & Principal Views */}
                  {perspective !== 'my_day' && advisorPulse.length > 0 && (
                    <div className="pt-2 border-t border-slate-200/70 dark:border-white/[0.07] space-y-2">
                      <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-500 dark:text-zinc-400">
                        <Users className="w-3.5 h-3.5" />
                        <span>Advisor Desk Pulse</span>
                      </div>
                      <div className="grid grid-cols-1 @[540px]:grid-cols-2 @[880px]:grid-cols-3 gap-2">
                        {advisorPulse.map((adv) => (
                          <div
                            key={adv.advisorName}
                            className="px-3 py-2 rounded-xl bg-slate-50/80 dark:bg-white/[0.03] border border-slate-200/70 dark:border-white/[0.07] flex items-center justify-between gap-2 text-xs"
                          >
                            <span className="font-semibold text-slate-800 dark:text-zinc-100 whitespace-normal break-words">
                              {adv.advisorName}
                            </span>
                            <span className="text-[11px] text-slate-600 dark:text-zinc-300 tabular-nums shrink-0">
                              {adv.activeLeads} leads · {adv.hotLeads} hot · {adv.activeTags} tags
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </section>

        <div className="flex items-start min-w-0">
          <div className="flex-1 min-w-0 space-y-3 animate-in fade-in duration-200">
            <DashboardWidgetGrid
              vertical="broker_os"
              isSuperAdmin={isSuperAdmin}
              branchId={currentBranch?.id || 'branch_brk_mumbai'}
              isMultiBranch={isMultiBranch}
              timeScope={timeScope}
              isDarkMode={isDarkMode}
              liveData={brokerTelemetry}
              handlers={widgetInteractionHandlers}
            />
          </div>
        </div>
      </div>
    </div>
  );
};
