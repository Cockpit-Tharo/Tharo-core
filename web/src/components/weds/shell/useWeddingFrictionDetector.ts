'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import type { TabType } from '@/types';
import type { SuggestionsEngineResult } from '@/components/suggestions/useSuggestionsEngine';
import type { PageFrictionSignal, FrictionCooldownState } from '@/components/suggestions/usePageFrictionDetector';
import {
  AUTO_GUIDE_GLOBAL_COOLDOWN_MS,
  AUTO_GUIDE_PER_PAGE_COOLDOWN_MS,
  ERROR_CLUSTER_WINDOW_MS,
  ERROR_CLUSTER_THRESHOLD,
  TAB_BOUNCE_WINDOW_MS,
  TAB_BOUNCE_MIN_HOPS,
  TAB_BOUNCE_MAX_UNIQUE_PAGES,
  EMPTY_PREREQUISITE_DELAY_MS,
  IDLE_TASK_PAGE_DELAY_MS,
} from '@/components/suggestions/usePageFrictionDetector';

const WEDDING_FRICTION_STORAGE_PREFIX = 'tharo_wedding_friction_cd_v1_';
const WEDDING_TASK_CORE_TABS = new Set<string>(['automation', 'templates', 'broadcast', 'connectors', 'contacts']);
const WEDDING_TASK_SUBTABS = new Set<string>([
  'ceremonies',
  'households',
  'rooms',
  'pickups',
  'theme_design',
  'wedding_setup',
  'team_hosts',
]);

function readFrictionCooldowns(scopeKey: string): FrictionCooldownState {
  if (!scopeKey || typeof window === 'undefined') {
    return { lastGlobalAutoGuideAt: 0, lastNudgeByPageKey: {} };
  }
  try {
    const raw = window.localStorage.getItem(`${WEDDING_FRICTION_STORAGE_PREFIX}${scopeKey}`);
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

function writeFrictionCooldowns(scopeKey: string, state: FrictionCooldownState): void {
  if (!scopeKey || typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(`${WEDDING_FRICTION_STORAGE_PREFIX}${scopeKey}`, JSON.stringify(state));
  } catch {}
}

export function resolveWeddingFrictionPageKey(
  activeTab: TabType | string,
  currentSubTab = 'dashboard'
): string {
  if (String(activeTab) === 'wedding_os') {
    return `wedding_os:${currentSubTab || 'dashboard'}`;
  }
  return `wedding_core:${activeTab}`;
}

export function isWeddingTaskPageEligible(activeTab: string, currentSubTab = 'dashboard'): boolean {
  if (activeTab === 'suggestions' || activeTab === 'profile' || activeTab === 'chats') return false;
  if (WEDDING_TASK_CORE_TABS.has(activeTab)) return true;
  if (activeTab === 'wedding_os') return WEDDING_TASK_SUBTABS.has(currentSubTab);
  return false;
}

export function useWeddingFrictionDetector({
  scopeKey,
  activeTab,
  currentSubTab = 'dashboard',
  isBlocked = false,
  engine,
}: {
  scopeKey: string;
  activeTab: TabType | string;
  currentSubTab?: string;
  isBlocked?: boolean;
  engine: SuggestionsEngineResult;
}): {
  frictionSignal: PageFrictionSignal | null;
  clearFrictionSignal: () => void;
} {
  const [frictionSignal, setFrictionSignal] = useState<PageFrictionSignal | null>(null);
  const pageKey = resolveWeddingFrictionPageKey(activeTab, currentSubTab);
  const errorTimestampsRef = useRef<number[]>([]);
  const navTrailRef = useRef<Array<{ pageKey: string; at: number }>>([]);
  const lastInteractionAtRef = useRef<number>(0);

  useEffect(() => {
    lastInteractionAtRef.current = Date.now();
  }, []);

  const canAutoTrigger = useCallback(
    (targetPageKey: string): boolean => {
      if (isBlocked || !engine.autoGuideWhenStuck) return false;
      if (engine.mutedGuidePages.includes(targetPageKey)) return false;
      const now = Date.now();
      const cd = readFrictionCooldowns(scopeKey);
      if (now - cd.lastGlobalAutoGuideAt < AUTO_GUIDE_GLOBAL_COOLDOWN_MS) return false;
      const lastPageNudge = cd.lastNudgeByPageKey[targetPageKey] || 0;
      if (now - lastPageNudge < AUTO_GUIDE_PER_PAGE_COOLDOWN_MS) return false;
      return true;
    },
    [engine.autoGuideWhenStuck, engine.mutedGuidePages, isBlocked, scopeKey]
  );

  const fireSignal = useCallback(
    (signal: PageFrictionSignal) => {
      if (!canAutoTrigger(signal.pageKey)) return;
      const now = Date.now();
      const cd = readFrictionCooldowns(scopeKey);
      writeFrictionCooldowns(scopeKey, {
        lastGlobalAutoGuideAt: now,
        lastNudgeByPageKey: {
          ...cd.lastNudgeByPageKey,
          [signal.pageKey]: now,
        },
      });
      setFrictionSignal(signal);
    },
    [canAutoTrigger, scopeKey]
  );

  const clearFrictionSignal = useCallback(() => setFrictionSignal(null), []);

  useEffect(() => {
    if (isBlocked) setFrictionSignal(null);
  }, [isBlocked]);

  useEffect(() => {
    setFrictionSignal(null);
    errorTimestampsRef.current = [];
  }, [pageKey]);

  // 1) Error cluster detection on current page
  useEffect(() => {
    if (typeof window === 'undefined' || !isWeddingTaskPageEligible(String(activeTab), currentSubTab)) {
      return;
    }
    const onApiError = () => {
      const now = Date.now();
      errorTimestampsRef.current = errorTimestampsRef.current.filter(
        (ts) => now - ts <= ERROR_CLUSTER_WINDOW_MS
      );
      errorTimestampsRef.current.push(now);
      if (errorTimestampsRef.current.length >= ERROR_CLUSTER_THRESHOLD) {
        errorTimestampsRef.current = [];
        fireSignal({
          id: `wed_err_${pageKey}_${now}`,
          pageKey,
          reason: 'error_friction',
          headline: `Running into trouble on ${engine.currentPageGuide.pageLabel}?`,
          detail: engine.currentPageGuide.whenStuckHint,
          triggeredAt: now,
        });
      }
    };
    window.addEventListener('tharo:api_error', onApiError);
    return () => window.removeEventListener('tharo:api_error', onApiError);
  }, [activeTab, currentSubTab, engine.currentPageGuide, fireSignal, pageKey]);

  // 2) Rapid tab-bouncing between <= 3 pages without committing an action
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const now = Date.now();
    navTrailRef.current = [
      ...navTrailRef.current.filter((entry) => now - entry.at <= TAB_BOUNCE_WINDOW_MS),
      { pageKey, at: now },
    ];

    const distinctPages = new Set(navTrailRef.current.map((e) => e.pageKey));
    const recentlyCommitted =
      engine.recentAction && now - engine.recentAction.timestamp <= TAB_BOUNCE_WINDOW_MS;

    if (
      navTrailRef.current.length >= TAB_BOUNCE_MIN_HOPS &&
      distinctPages.size <= TAB_BOUNCE_MAX_UNIQUE_PAGES &&
      !recentlyCommitted &&
      isWeddingTaskPageEligible(String(activeTab), currentSubTab)
    ) {
      navTrailRef.current = [];
      fireSignal({
        id: `wed_bounce_${pageKey}_${now}`,
        pageKey,
        reason: 'tab_bouncing',
        headline: `Quick checklist for ${engine.currentPageGuide.pageLabel}`,
        detail: engine.currentPageGuide.whenStuckHint,
        triggeredAt: now,
      });
    }
  }, [activeTab, currentSubTab, engine.currentPageGuide, engine.recentAction, fireSignal, pageKey]);

  // 3) Wedding-only missing prerequisite detection (strictly Wedding hospitality metrics)
  useEffect(() => {
    if (!engine.isReady || isBlocked || !isWeddingTaskPageEligible(String(activeTab), currentSubTab)) {
      return;
    }
    const wm = engine.metrics.weddingMetrics as any;
    if (!wm) return;

    let missingSignal: Omit<PageFrictionSignal, 'id' | 'triggeredAt'> | null = null;
    if ((activeTab === 'templates' || activeTab === 'broadcast') && (wm.approvedTemplatesCount ?? 0) === 0) {
      missingSignal = {
        pageKey,
        reason: 'empty_prerequisite',
        headline: 'Approve a WhatsApp template before launching broadcasts',
        detail: 'Create or sync an approved Utility or Marketing template in Templates first.',
      };
    } else if (activeTab === 'wedding_os' && currentSubTab === 'rooms' && Number(wm.unassignedOutstationRooms || 0) > 0) {
      missingSignal = {
        pageKey,
        reason: 'empty_prerequisite',
        headline: `${wm.unassignedOutstationRooms} stay-needing families still await rooms`,
        detail: 'Assign suites quietly as Assigned (Hidden), then mark rooms Shared when ready.',
      };
    } else if (activeTab === 'wedding_os' && currentSubTab === 'pickups' && Number(wm.pendingPickupDetails || 0) > 0) {
      missingSignal = {
        pageKey,
        reason: 'empty_prerequisite',
        headline: `${wm.pendingPickupDetails} arriving families still need transport details`,
        detail: 'Review travel legs or nudge confirmed Domestic / NRI families for arrival times.',
      };
    } else if (activeTab === 'wedding_os' && currentSubTab === 'theme_design' && wm.inviteHeroConfigured === false) {
      missingSignal = {
        pageKey,
        reason: 'empty_prerequisite',
        headline: 'Finish setting your Invite Card & cover visual',
        detail: 'Choose Video, Image Deck, or Web Theme cover so your guest portal and templates pull consistent art.',
      };
    }

    if (!missingSignal) return;
    const timer = window.setTimeout(() => {
      fireSignal({
        ...missingSignal!,
        id: `wed_prereq_${pageKey}_${Date.now()}`,
        triggeredAt: Date.now(),
      });
    }, EMPTY_PREREQUISITE_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [activeTab, currentSubTab, engine.isReady, engine.metrics.weddingMetrics, fireSignal, isBlocked, pageKey]);

  // 4) Idle on a wedding task page without recent interaction
  useEffect(() => {
    if (typeof window === 'undefined' || !isWeddingTaskPageEligible(String(activeTab), currentSubTab)) {
      return;
    }
    const markActive = () => {
      lastInteractionAtRef.current = Date.now();
    };
    window.addEventListener('pointerdown', markActive, { passive: true });
    window.addEventListener('keydown', markActive, { passive: true });

    const interval = window.setInterval(() => {
      const now = Date.now();
      const idleMs = now - lastInteractionAtRef.current;
      const recentlyCommitted =
        engine.recentAction && now - engine.recentAction.timestamp <= IDLE_TASK_PAGE_DELAY_MS;
      if (idleMs >= IDLE_TASK_PAGE_DELAY_MS && !recentlyCommitted) {
        fireSignal({
          id: `wed_idle_${pageKey}_${now}`,
          pageKey,
          reason: 'idle_on_task_page',
          headline: `Need a quick guide for ${engine.currentPageGuide.pageLabel}?`,
          detail: engine.currentPageGuide.whenStuckHint,
          triggeredAt: now,
        });
      }
    }, 10_000);

    return () => {
      window.removeEventListener('pointerdown', markActive);
      window.removeEventListener('keydown', markActive);
      window.clearInterval(interval);
    };
  }, [activeTab, currentSubTab, engine.currentPageGuide, engine.recentAction, fireSignal, pageKey]);

  return { frictionSignal, clearFrictionSignal };
}
