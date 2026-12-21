'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import type { TabType } from '@/types';
import type { SalonVerticalTelemetry, SuggestionsEngineResult } from './useSuggestionsEngine';

export type FrictionReason =
  | 'error_friction'
  | 'tab_bouncing'
  | 'empty_prerequisite'
  | 'idle_on_task_page';

export interface PageFrictionSignal {
  id: string;
  pageKey: string;
  reason: FrictionReason;
  headline: string;
  detail: string;
  triggeredAt: number;
}

export interface FrictionCooldownState {
  lastGlobalAutoGuideAt: number;
  lastNudgeByPageKey: Record<string, number>;
}

export const AUTO_GUIDE_GLOBAL_COOLDOWN_MS = 15 * 60 * 1000; // 15 minutes globally between auto-stuck guides
export const AUTO_GUIDE_PER_PAGE_COOLDOWN_MS = 2 * 60 * 60 * 1000; // 2 hours per exact page
export const ERROR_CLUSTER_WINDOW_MS = 60_000;
export const ERROR_CLUSTER_THRESHOLD = 2;
export const TAB_BOUNCE_WINDOW_MS = 25_000;
export const TAB_BOUNCE_MIN_HOPS = 4;
export const TAB_BOUNCE_MAX_UNIQUE_PAGES = 3;
export const EMPTY_PREREQUISITE_DELAY_MS = 12_000;
export const IDLE_TASK_PAGE_DELAY_MS = 60_000;

const TASK_CORE_TABS = new Set<string>(['automation', 'templates', 'broadcast', 'connectors']);
const TASK_VERTICAL_SUBTABS = new Set<string>([
  'schedule',
  'waitlist',
  'pos',
  'invoices',
  'inventory',
  'payroll',
  'forms',
  'services',
  'clients',
  'staff',
  'loyalty',
  'expenses',
  'appointments',
  'billing',
  'lab_orders',
  'site_visits',
  'leads',
  'units',
  'milestones',
]);

export function resolveFrictionPageKey(params: {
  activeTab: TabType | string;
  activeVertical?: string;
  currentSubTab?: string;
}): string {
  const { activeTab, activeVertical, currentSubTab = 'dashboard' } = params;
  const verticalTabs = new Set(['salon', 'dental', 'developer_os', 'broker_os', 'real_estate', 'wedding_os', 'verticals']);
  if (verticalTabs.has(String(activeTab))) {
    const vert = activeTab === 'verticals' ? activeVertical || 'salon' : String(activeTab);
    return `${vert}:${currentSubTab || 'dashboard'}`;
  }
  return `core:${activeTab}`;
}

export function isTaskPageEligible(activeTab: string, currentSubTab = 'dashboard'): boolean {
  if (activeTab === 'suggestions' || activeTab === 'profile' || activeTab === 'chats') return false;
  if (TASK_CORE_TABS.has(activeTab)) return true;
  if (
    ['salon', 'dental', 'developer_os', 'broker_os', 'real_estate', 'wedding_os', 'verticals'].includes(activeTab)
  ) {
    return TASK_VERTICAL_SUBTABS.has(currentSubTab);
  }
  return false;
}

export function canFireAutoGuide(params: {
  now: number;
  pageKey: string;
  autoGuideWhenStuck: boolean;
  mutedPageKeys: string[];
  cooldownState: FrictionCooldownState;
}): boolean {
  const { now, pageKey, autoGuideWhenStuck, mutedPageKeys, cooldownState } = params;
  if (!autoGuideWhenStuck) return false;
  if (mutedPageKeys.includes(pageKey)) return false;
  if (
    cooldownState.lastGlobalAutoGuideAt > 0 &&
    now - cooldownState.lastGlobalAutoGuideAt < AUTO_GUIDE_GLOBAL_COOLDOWN_MS
  ) {
    return false;
  }
  const pageLast = cooldownState.lastNudgeByPageKey[pageKey] || 0;
  if (pageLast > 0 && now - pageLast < AUTO_GUIDE_PER_PAGE_COOLDOWN_MS) {
    return false;
  }
  return true;
}

export function shouldTriggerTabBounce(
  history: Array<{ pageKey: string; ts: number }>,
  now: number
): boolean {
  const recent = history.filter((item) => now - item.ts <= TAB_BOUNCE_WINDOW_MS);
  if (recent.length < TAB_BOUNCE_MIN_HOPS) return false;
  const distinctPages = new Set(recent.map((item) => item.pageKey));
  return distinctPages.size >= 2 && distinctPages.size <= TAB_BOUNCE_MAX_UNIQUE_PAGES;
}

export function shouldTriggerErrorFriction(
  errors: Array<{ pageKey: string; ts: number; message?: string }>,
  pageKey: string,
  now: number
): { triggered: boolean; latestMessage?: string } {
  const recent = errors.filter(
    (err) => err.pageKey === pageKey && now - err.ts <= ERROR_CLUSTER_WINDOW_MS
  );
  if (recent.length < ERROR_CLUSTER_THRESHOLD) {
    return { triggered: false };
  }
  return {
    triggered: true,
    latestMessage: recent[recent.length - 1]?.message,
  };
}

export function detectEmptyPrerequisite(params: {
  activeTab: string;
  activeVertical?: string;
  currentSubTab?: string;
  engine: Pick<SuggestionsEngineResult, 'isReady' | 'metrics'>;
}): { headline: string; detail: string } | null {
  const { activeTab, activeVertical, currentSubTab = 'dashboard', engine } = params;
  if (!engine.isReady) return null;

  const { metrics } = engine;
  const effVert = activeVertical || 'salon';

  if (effVert === 'wedding_os') {
    const wm = metrics.weddingMetrics;
    if (!wm) return null;
    if (activeTab === 'chats' && !wm.wabaBrand) {
      return {
        headline: 'Select a WhatsApp sender first',
        detail: 'Choose Wedding Invite or connect your studio WhatsApp number in Connectors.',
      };
    }
    if (activeTab === 'broadcast' && wm.householdsCount === 0) {
      return {
        headline: 'Import guest households first',
        detail: 'Add or upload your wedding families in Households & CSV before queueing broadcasts.',
      };
    }
    return null;
  }

  if (activeTab === 'chats' && metrics.channelsCount === 0) {
    return {
      headline: 'No WhatsApp number linked yet',
      detail: 'Link a Cloud API or WhatsApp Business App (CoEx QR) number before sending or receiving messages here.',
    };
  }
  if (activeTab === 'broadcast' && metrics.approvedTemplatesCount === 0) {
    return {
      headline: 'No approved Meta templates yet',
      detail: 'Broadcast campaigns require at least one APPROVED template. Create or sync templates first.',
    };
  }
  if (
    effVert === 'salon' &&
    (activeTab === 'salon' || activeTab === 'verticals') &&
    metrics.verticalMetrics?.vertical === 'salon'
  ) {
    const sv = metrics.verticalMetrics as SalonVerticalTelemetry;
    if ((currentSubTab === 'schedule' || currentSubTab === 'pos') && sv.servicesCount === 0) {
      return {
        headline: 'Add at least one Salon service first',
        detail: 'Schedule slots and POS billing populate automatically once your Service Menu has treatments.',
      };
    }
    if (currentSubTab === 'schedule' && sv.staffCount === 0) {
      return {
        headline: 'Add stylists to Staff & Shifts first',
        detail: 'Assigning appointments to chairs requires at least one active stylist profile.',
      };
    }
  }
  return null;
}

function getCooldownStorageKey(tenantId: string): string {
  return `tharo_friction_cooldown_v1_${tenantId}`;
}

function readCooldownState(tenantId: string | undefined): FrictionCooldownState {
  if (!tenantId || typeof window === 'undefined') {
    return { lastGlobalAutoGuideAt: 0, lastNudgeByPageKey: {} };
  }
  try {
    const raw = window.localStorage.getItem(getCooldownStorageKey(tenantId));
    if (!raw) return { lastGlobalAutoGuideAt: 0, lastNudgeByPageKey: {} };
    const parsed = JSON.parse(raw) as Partial<FrictionCooldownState>;
    return {
      lastGlobalAutoGuideAt:
        typeof parsed.lastGlobalAutoGuideAt === 'number' ? parsed.lastGlobalAutoGuideAt : 0,
      lastNudgeByPageKey:
        parsed.lastNudgeByPageKey && typeof parsed.lastNudgeByPageKey === 'object'
          ? parsed.lastNudgeByPageKey
          : {},
    };
  } catch {
    return { lastGlobalAutoGuideAt: 0, lastNudgeByPageKey: {} };
  }
}

function writeCooldownState(tenantId: string | undefined, state: FrictionCooldownState): void {
  if (!tenantId || typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(getCooldownStorageKey(tenantId), JSON.stringify(state));
  } catch {
    // Ignore storage quota issues
  }
}

function isUserActivelyTyping(): boolean {
  if (typeof document === 'undefined') return false;
  const el = document.activeElement as HTMLElement | null;
  if (!el) return false;
  const tag = el.tagName?.toUpperCase();
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
  return Boolean(el.isContentEditable);
}

export function usePageFrictionDetector({
  tenantId,
  activeTab,
  activeVertical,
  currentSubTab = 'dashboard',
  isBlocked,
  engine,
}: {
  tenantId?: string;
  activeTab: TabType;
  activeVertical?: string;
  currentSubTab?: string;
  isBlocked: boolean;
  engine: Pick<
    SuggestionsEngineResult,
    'isReady' | 'metrics' | 'currentPageGuide' | 'autoGuideWhenStuck' | 'mutedGuidePages' | 'actionRevision'
  >;
}) {
  const pageKey = resolveFrictionPageKey({ activeTab, activeVertical, currentSubTab });
  const [signalEnvelope, setSignalEnvelope] = useState<{
    pageKey: string;
    actionRevision: number;
    signal: PageFrictionSignal;
  } | null>(null);

  const navHistoryRef = useRef<Array<{ pageKey: string; ts: number }>>([]);
  const errorEventsRef = useRef<Array<{ pageKey: string; ts: number; message?: string }>>([]);
  const lastPointerActivityRef = useRef<number>(0);
  const actionRevisionRef = useRef<number>(engine.actionRevision);
  useEffect(() => {
    actionRevisionRef.current = engine.actionRevision;
  }, [engine.actionRevision]);
  const cooldownRef = useRef<FrictionCooldownState>({ lastGlobalAutoGuideAt: 0, lastNudgeByPageKey: {} });

  useEffect(() => {
    cooldownRef.current = readCooldownState(tenantId);
  }, [tenantId]);

  const tryRaiseSignal = useCallback(
    (reason: FrictionReason, headline: string, detail: string, allowWhileTyping = false) => {
      if (isBlocked) return;
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      if (!allowWhileTyping && isUserActivelyTyping()) return;

      const now = Date.now();
      if (
        !canFireAutoGuide({
          now,
          pageKey,
          autoGuideWhenStuck: engine.autoGuideWhenStuck,
          mutedPageKeys: engine.mutedGuidePages,
          cooldownState: cooldownRef.current,
        })
      ) {
        return;
      }

      const nextCooldown: FrictionCooldownState = {
        lastGlobalAutoGuideAt: now,
        lastNudgeByPageKey: {
          ...cooldownRef.current.lastNudgeByPageKey,
          [pageKey]: now,
        },
      };
      cooldownRef.current = nextCooldown;
      writeCooldownState(tenantId, nextCooldown);

      setSignalEnvelope({
        pageKey,
        actionRevision: actionRevisionRef.current,
        signal: {
          id: `${reason}_${pageKey}_${now}`,
          pageKey,
          reason,
          headline,
          detail,
          triggeredAt: now,
        },
      });
    },
    [isBlocked, pageKey, engine.autoGuideWhenStuck, engine.mutedGuidePages, tenantId]
  );

  // Track navigation hops and detect tab-bouncing smoothly after transition settles
  useEffect(() => {
    const now = Date.now();
    lastPointerActivityRef.current = now;
    let bounceTimer: ReturnType<typeof setTimeout> | null = null;

    const prevHistory = navHistoryRef.current;
    if (prevHistory.length === 0 || prevHistory[prevHistory.length - 1].pageKey !== pageKey) {
      const nextHistory = [...prevHistory.filter((item) => now - item.ts <= TAB_BOUNCE_WINDOW_MS), { pageKey, ts: now }];
      navHistoryRef.current = nextHistory;

      if (shouldTriggerTabBounce(nextHistory, now)) {
        const label = engine.currentPageGuide?.pageLabel || 'this screen';
        bounceTimer = setTimeout(() => {
          tryRaiseSignal(
            'tab_bouncing',
            `Exploring ${label}?`,
            'Here is a 3-step quick path for what you can complete on this screen.',
            false
          );
        }, 350);
      }
    }

    return () => {
      if (bounceTimer) clearTimeout(bounceTimer);
    };
  }, [pageKey, engine.currentPageGuide?.pageLabel, tryRaiseSignal]);

  // Track subtle active presence (so AFK browser tabs do not falsely trigger dwell help)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const bump = () => {
      lastPointerActivityRef.current = Date.now();
    };
    window.addEventListener('pointerdown', bump, { passive: true });
    window.addEventListener('keydown', bump, { passive: true });
    window.addEventListener('scroll', bump, { passive: true, capture: true });
    return () => {
      window.removeEventListener('pointerdown', bump);
      window.removeEventListener('keydown', bump);
      window.removeEventListener('scroll', bump, true);
    };
  }, []);

  // Listen to API 4xx errors + invalid form submits
  useEffect(() => {
    if (typeof window === 'undefined') return;
    let settleTimer: ReturnType<typeof setTimeout> | null = null;

    const recordError = (message?: string) => {
      const now = Date.now();
      const next = [
        ...errorEventsRef.current.filter((item) => now - item.ts <= ERROR_CLUSTER_WINDOW_MS),
        { pageKey, ts: now, message },
      ];
      errorEventsRef.current = next;

      const check = shouldTriggerErrorFriction(next, pageKey, now);
      if (check.triggered) {
        if (settleTimer) clearTimeout(settleTimer);
        settleTimer = setTimeout(() => {
          const label = engine.currentPageGuide?.pageLabel || 'this step';
          tryRaiseSignal(
            'error_friction',
            `Hit a snag on ${label}`,
            check.latestMessage || 'Review the highlighted quick steps before retrying.',
            true
          );
        }, 700);
      }
    };

    const onApiError = (evt: Event) => {
      const customEvt = evt as CustomEvent<{ message?: string }>;
      recordError(customEvt.detail?.message);
    };
    const onFormInvalid = () => {
      recordError('Check required fields highlighted on the form.');
    };

    window.addEventListener('tharo:mutation_error', onApiError);
    window.addEventListener('invalid', onFormInvalid, true);
    return () => {
      if (settleTimer) clearTimeout(settleTimer);
      window.removeEventListener('tharo:mutation_error', onApiError);
      window.removeEventListener('invalid', onFormInvalid, true);
    };
  }, [pageKey, engine.currentPageGuide?.pageLabel, tryRaiseSignal]);

  // Check empty prerequisite blockers (after 12s) and calm task-page dwell (after 60s)
  useEffect(() => {
    if (isBlocked || !engine.autoGuideWhenStuck) return;

    const entryActionRevision = actionRevisionRef.current;
    const timers: Array<ReturnType<typeof setTimeout>> = [];
    const prereq = detectEmptyPrerequisite({ activeTab, activeVertical, currentSubTab, engine });
    if (prereq) {
      timers.push(
        setTimeout(() => {
          if (actionRevisionRef.current === entryActionRevision) {
            tryRaiseSignal('empty_prerequisite', prereq.headline, prereq.detail, false);
          }
        }, EMPTY_PREREQUISITE_DELAY_MS)
      );
    } else if (isTaskPageEligible(activeTab, currentSubTab)) {
      timers.push(
        setTimeout(() => {
          const now = Date.now();
          const hadRecentInteraction = now - lastPointerActivityRef.current <= IDLE_TASK_PAGE_DELAY_MS;
          if (hadRecentInteraction && actionRevisionRef.current === entryActionRevision) {
            const label = engine.currentPageGuide?.pageLabel || 'this page';
            tryRaiseSignal(
              'idle_on_task_page',
              `Quick guide for ${label}`,
              engine.currentPageGuide?.whenStuckHint || 'Follow these 3 quick steps to get started.',
              false
            );
          }
        }, IDLE_TASK_PAGE_DELAY_MS)
      );
    }

    return () => {
      timers.forEach((t) => clearTimeout(t));
    };
  }, [
    pageKey,
    activeTab,
    activeVertical,
    currentSubTab,
    isBlocked,
    engine,
    tryRaiseSignal,
  ]);

  const clearSignal = useCallback(() => {
    setSignalEnvelope(null);
  }, []);

  const activeSignal =
    signalEnvelope &&
    signalEnvelope.pageKey === pageKey &&
    signalEnvelope.actionRevision === engine.actionRevision
      ? signalEnvelope.signal
      : null;

  return {
    pageKey,
    frictionSignal: activeSignal,
    clearFrictionSignal: clearSignal,
  };
}
