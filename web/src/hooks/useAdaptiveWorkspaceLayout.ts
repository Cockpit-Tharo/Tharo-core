'use client';

import { useEffect, useMemo, useState } from 'react';

export type WorkspaceId =
  | 'dental-os-workspace'
  | 'salon-os-workspace'
  | 'broker-os-workspace'
  | 'developer-os-workspace'
  | 'wedding-os-workspace'
  | 'contacts-os-workspace'
  | 'contacts-workspace'
  | 'templates-workspace'
  | 'broadcast-workspace'
  | 'automation-workspace'
  | 'connectors-workspace';
export type RightInspectorMode = 'docked' | 'floating' | 'sheet';
export type LeftFilterMode = 'docked' | 'overlay' | 'mobile';

export const RIGHT_DOCK_MIN_WORKSPACE_PX = 1060;
export const LEFT_DOCK_MIN_WORKSPACE_PX = 1020;
export const COEXIST_OVERLAY_MIN_PX = 700;

export const PIPO_STATE_EVENT = 'tharo-pipo-state-change';
export const FLOATING_INSPECTOR_OPENED_EVENT = 'tharo-workspace-inspector-opened';
export const WORKSPACE_DRAWER_SYNC_EVENT = 'tharo-workspace-drawer-sync';

interface WorkspaceDrawerSyncEntry {
  leftDockedIntent?: boolean;
  rightOpen?: boolean;
}

const workspaceDrawerSyncMap = new Map<WorkspaceId, WorkspaceDrawerSyncEntry>();

/**
 * Broadcasts drawer intent/open state between Left Filter rails, Right Inspectors,
 * and Upper Toolbars so dual-drawer Compact Mode and docking decisions stay 100% synced.
 */
export function publishWorkspaceDrawerState(
  workspaceId: WorkspaceId,
  patch: WorkspaceDrawerSyncEntry
): void {
  if (typeof window === 'undefined') return;
  const prev = workspaceDrawerSyncMap.get(workspaceId) || {};
  const next: WorkspaceDrawerSyncEntry = {
    leftDockedIntent:
      patch.leftDockedIntent !== undefined ? patch.leftDockedIntent : prev.leftDockedIntent,
    rightOpen: patch.rightOpen !== undefined ? patch.rightOpen : prev.rightOpen,
  };
  if (
    prev.leftDockedIntent === next.leftDockedIntent &&
    prev.rightOpen === next.rightOpen
  ) {
    return;
  }
  workspaceDrawerSyncMap.set(workspaceId, next);
  window.dispatchEvent(
    new CustomEvent(WORKSPACE_DRAWER_SYNC_EVENT, {
      detail: { workspaceId, ...next },
    })
  );
}

export interface AdaptiveWorkspaceInput {
  workspaceWidth: number;
  isDesktopViewport: boolean;
  isPipoOpen: boolean;
  isRightInspectorOpen: boolean;
  isLeftFilterDockedOpen: boolean;
  hasTableOverflow?: boolean;
  rightDockMinPx?: number;
  leftDockMinPx?: number;
  isSalonWorkspace?: boolean;
}

export interface AdaptiveWorkspaceComputedState {
  rightInspectorMode: RightInspectorMode;
  isRightDocked: boolean;
  leftFilterMode: LeftFilterMode;
  isLeftDocked: boolean;
  effectiveContentWidth: number;
  isToolbarCompact: boolean;
  canOverlaysCoexist: boolean;
}

/**
 * Pure deterministic layout solver shared across Dental OS (Clinic OS) and Salon OS.
 * - Full-screen desktop (>= 1060px) with Pipo AI closed: allows Left Filter + Right Add
 *   Drawers to dock side-by-side simultaneously while switching the center upper toolbar
 *   into Compact Mode (`Layers` sub-page switcher + `...` menu + `+` CTA).
 * - Whenever Pipo AI is open or workspace width shrinks below 1060px: switches active
 *   drawers to floating Layer-0 Tahoe glass overlays and keeps toolbars in Compact Mode.
 */
export function computeWorkspaceLayoutState({
  workspaceWidth,
  isDesktopViewport,
  isPipoOpen,
  isRightInspectorOpen,
  isLeftFilterDockedOpen,
  rightDockMinPx = RIGHT_DOCK_MIN_WORKSPACE_PX,
  leftDockMinPx = LEFT_DOCK_MIN_WORKSPACE_PX,
  isSalonWorkspace = false,
}: AdaptiveWorkspaceInput): AdaptiveWorkspaceComputedState {
  const safeWidth = workspaceWidth > 0 ? workspaceWidth : 1280;

  const rightInspectorMode: RightInspectorMode = !isDesktopViewport
    ? 'sheet'
    : isPipoOpen || safeWidth < rightDockMinPx
    ? 'floating'
    : 'docked';

  const isRightDocked = isRightInspectorOpen && rightInspectorMode === 'docked';

  const leftFilterMode: LeftFilterMode = !isDesktopViewport
    ? 'mobile'
    : isPipoOpen || safeWidth < leftDockMinPx
    ? 'overlay'
    : 'docked';

  const isLeftDocked = isLeftFilterDockedOpen && leftFilterMode === 'docked';
  const effectiveContentWidth = Math.max(
    320,
    safeWidth - (isLeftDocked ? 266 : 0) - (isRightDocked ? 344 : 0)
  );
  const isToolbarCompact = Boolean(
    isPipoOpen ||
      (isLeftDocked && isRightDocked) ||
      effectiveContentWidth < (isSalonWorkspace && !isDesktopViewport ? 680 : 880) ||
      ((!isSalonWorkspace || isDesktopViewport) && safeWidth < 1060)
  );
  const canOverlaysCoexist = safeWidth >= COEXIST_OVERLAY_MIN_PX;

  return {
    rightInspectorMode,
    isRightDocked,
    leftFilterMode,
    isLeftDocked,
    effectiveContentWidth,
    isToolbarCompact,
    canOverlaysCoexist,
  };
}

/**
 * Broadcasts when a floating inspector opens so Left Filter overlays can auto-dismiss
 * on narrow workspaces (< 700px) while remaining open side-by-side on wider canvases.
 */
export function notifyFloatingInspectorOpened(workspaceId: WorkspaceId): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(
    new CustomEvent(FLOATING_INSPECTOR_OPENED_EVENT, {
      detail: { workspaceId },
    })
  );
}

function readPipoOpenFromDom(): boolean {
  if (typeof document === 'undefined') return false;
  const bento = document.getElementById('tharo-bento-viewport');
  if (bento?.getAttribute('data-pipo-open') === 'true') return true;
  const pipo = document.querySelector('[data-testid="pipo-ai-drawer"]');
  return pipo?.getAttribute('data-open') === 'true';
}

function readInitialWorkspaceWidth(workspaceId: WorkspaceId): number {
  if (typeof window === 'undefined') return 1280;
  const target =
    document.getElementById(workspaceId) ||
    document.getElementById('tharo-bento-viewport');
  const nextWidth = target
    ? Math.round(target.getBoundingClientRect().width)
    : Math.round(window.innerWidth);
  return nextWidth > 0 ? nextWidth : 1280;
}

function readInitialDesktopViewport(): boolean {
  if (typeof window === 'undefined') return true;
  return window.matchMedia('(min-width: 1024px)').matches;
}

export interface UseAdaptiveWorkspaceLayoutOptions {
  isRightInspectorOpen?: boolean;
  isLeftFilterDockedOpen?: boolean;
  rightDockMinPx?: number;
  leftDockMinPx?: number;
  isSalonWorkspace?: boolean;
}

export interface UseAdaptiveWorkspaceLayoutResult extends AdaptiveWorkspaceComputedState {
  workspaceEl: HTMLElement | null;
  workspaceWidth: number;
  isDesktopViewport: boolean;
  isPipoOpen: boolean;
  hasTableOverflow: boolean;
  isMounted: boolean;
}

/**
 * Observes workspace container dimensions, drawer states, and global Pipo AI drawer visibility
 * across both Dental OS (Clinic OS) and Salon OS.
 */
interface WorkspaceObserverSnapshot {
  workspaceEl: HTMLElement | null;
  workspaceWidth: number;
  isDesktopViewport: boolean;
  isPipoOpen: boolean;
}

interface WorkspaceObserverStore {
  snapshot: WorkspaceObserverSnapshot;
  listeners: Set<(snap: WorkspaceObserverSnapshot) => void>;
  cleanup: () => void;
}

const workspaceObserverStores = new Map<WorkspaceId, WorkspaceObserverStore>();

function subscribeWorkspaceObserver(
  workspaceId: WorkspaceId,
  listener: (snap: WorkspaceObserverSnapshot) => void
): () => void {
  if (typeof window === 'undefined') return () => {};

  let store = workspaceObserverStores.get(workspaceId);
  if (!store) {
    const mq = window.matchMedia('(min-width: 1024px)');
    const computeSnapshot = (): WorkspaceObserverSnapshot => {
      const target =
        document.getElementById(workspaceId) ||
        document.getElementById('tharo-bento-viewport');
      const measured = target
        ? Math.round(target.getBoundingClientRect().width)
        : Math.round(window.innerWidth);
      return {
        workspaceEl: target,
        workspaceWidth: measured > 0 ? measured : 1280,
        isDesktopViewport: mq.matches,
        isPipoOpen: readPipoOpenFromDom(),
      };
    };

    const currentStore: WorkspaceObserverStore = {
      snapshot: computeSnapshot(),
      listeners: new Set(),
      cleanup: () => {},
    };

    let rafId = 0;
    const emit = (forcedPipo?: boolean) => {
      const next = computeSnapshot();
      if (typeof forcedPipo === 'boolean') next.isPipoOpen = forcedPipo;
      const prev = currentStore.snapshot;
      if (
        prev.workspaceEl === next.workspaceEl &&
        prev.workspaceWidth === next.workspaceWidth &&
        prev.isDesktopViewport === next.isDesktopViewport &&
        prev.isPipoOpen === next.isPipoOpen
      ) {
        return;
      }
      currentStore.snapshot = next;
      currentStore.listeners.forEach((cb) => cb(next));
    };

    const scheduleEmit = () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      rafId = window.requestAnimationFrame(() => {
        rafId = 0;
        emit();
      });
    };

    const handlePipoEvent = (e: Event) => {
      const detail = (e as CustomEvent<{ isOpen?: boolean }>).detail;
      emit(typeof detail?.isOpen === 'boolean' ? detail.isOpen : readPipoOpenFromDom());
    };
    const handleBreakpoint = () => emit();

    const resolveTargetEl = () =>
      document.getElementById(workspaceId) ||
      document.getElementById('tharo-bento-viewport');
    let observedTargetEl: HTMLElement | null = resolveTargetEl();
    let resizeObserver: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      resizeObserver = new ResizeObserver(scheduleEmit);
      if (observedTargetEl) {
        resizeObserver.observe(observedTargetEl);
      }
    }

    const syncObservedTarget = () => {
      const nextTarget = resolveTargetEl();
      if (resizeObserver && nextTarget !== observedTargetEl) {
        resizeObserver.disconnect();
        observedTargetEl = nextTarget;
        if (nextTarget) {
          resizeObserver.observe(nextTarget);
        }
      }
      scheduleEmit();
    };

    const bentoEl = document.getElementById('tharo-bento-viewport');
    const pipoEl = document.querySelector('[data-testid="pipo-ai-drawer"]');
    let mutationObserver: MutationObserver | null = null;
    if (typeof MutationObserver !== 'undefined' && (bentoEl || pipoEl)) {
      mutationObserver = new MutationObserver(() => {
        syncObservedTarget();
      });
      if (bentoEl) {
        mutationObserver.observe(bentoEl, {
          childList: true,
          subtree: true,
          attributes: true,
          attributeFilter: ['data-pipo-open'],
        });
      }
      if (pipoEl) {
        mutationObserver.observe(pipoEl, {
          attributes: true,
          attributeFilter: ['data-open'],
        });
      }
    }

    window.addEventListener('resize', scheduleEmit);
    window.addEventListener(PIPO_STATE_EVENT, handlePipoEvent);
    mq.addEventListener('change', handleBreakpoint);

    currentStore.cleanup = () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      resizeObserver?.disconnect();
      mutationObserver?.disconnect();
      window.removeEventListener('resize', scheduleEmit);
      window.removeEventListener(PIPO_STATE_EVENT, handlePipoEvent);
      mq.removeEventListener('change', handleBreakpoint);
    };

    workspaceObserverStores.set(workspaceId, currentStore);
    store = currentStore;
  }

  store.listeners.add(listener);
  listener(store.snapshot);

  return () => {
    const active = workspaceObserverStores.get(workspaceId);
    if (!active) return;
    active.listeners.delete(listener);
    if (active.listeners.size === 0) {
      active.cleanup();
      workspaceObserverStores.delete(workspaceId);
    }
  };
}

export function useAdaptiveWorkspaceLayout(
  workspaceId: WorkspaceId,
  options: UseAdaptiveWorkspaceLayoutOptions = {}
): UseAdaptiveWorkspaceLayoutResult {
  const {
    isRightInspectorOpen: explicitRightOpen,
    isLeftFilterDockedOpen: explicitLeftDockedOpen,
    rightDockMinPx = RIGHT_DOCK_MIN_WORKSPACE_PX,
    leftDockMinPx = LEFT_DOCK_MIN_WORKSPACE_PX,
  } = options;

  const [isMounted, setIsMounted] = useState(false);
  const [workspaceEl, setWorkspaceEl] = useState<HTMLElement | null>(null);
  const [workspaceWidth, setWorkspaceWidth] = useState<number>(() =>
    readInitialWorkspaceWidth(workspaceId)
  );
  const [isDesktopViewport, setIsDesktopViewport] = useState<boolean>(() =>
    readInitialDesktopViewport()
  );
  const [isPipoOpen, setIsPipoOpen] = useState<boolean>(() => readPipoOpenFromDom());
  const [syncedDrawers, setSyncedDrawers] = useState<WorkspaceDrawerSyncEntry>(() =>
    typeof window !== 'undefined' ? workspaceDrawerSyncMap.get(workspaceId) || {} : {}
  );

  // Publish explicitly passed drawer flags so peer consumers (toolbars / inspectors / hubs) stay synced
  useEffect(() => {
    if (explicitLeftDockedOpen !== undefined) {
      publishWorkspaceDrawerState(workspaceId, { leftDockedIntent: explicitLeftDockedOpen });
    }
  }, [workspaceId, explicitLeftDockedOpen]);

  useEffect(() => {
    if (explicitRightOpen !== undefined) {
      publishWorkspaceDrawerState(workspaceId, { rightOpen: explicitRightOpen });
    }
  }, [workspaceId, explicitRightOpen]);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const rafId = window.requestAnimationFrame(() => {
      setIsMounted(true);
      setSyncedDrawers(workspaceDrawerSyncMap.get(workspaceId) || {});
    });

    const unsubObserver = subscribeWorkspaceObserver(workspaceId, (snap) => {
      setWorkspaceEl(snap.workspaceEl);
      setWorkspaceWidth(snap.workspaceWidth);
      setIsDesktopViewport(snap.isDesktopViewport);
      setIsPipoOpen(snap.isPipoOpen);
    });

    const handleDrawerSync = (e: Event) => {
      const detail = (
        e as CustomEvent<WorkspaceDrawerSyncEntry & { workspaceId?: WorkspaceId }>
      ).detail;
      if (detail?.workspaceId === workspaceId) {
        setSyncedDrawers({
          leftDockedIntent: detail.leftDockedIntent,
          rightOpen: detail.rightOpen,
        });
      }
    };

    window.addEventListener(WORKSPACE_DRAWER_SYNC_EVENT, handleDrawerSync);

    return () => {
      window.cancelAnimationFrame(rafId);
      unsubObserver();
      window.removeEventListener(WORKSPACE_DRAWER_SYNC_EVENT, handleDrawerSync);
    };
  }, [workspaceId]);

  const effectiveRightOpen = explicitRightOpen ?? Boolean(syncedDrawers.rightOpen);
  const effectiveLeftDockedOpen =
    explicitLeftDockedOpen ?? Boolean(syncedDrawers.leftDockedIntent);

  const isSalonWorkspace = workspaceId === 'salon-os-workspace';

  const computed = useMemo(
    () =>
      computeWorkspaceLayoutState({
        workspaceWidth,
        isDesktopViewport,
        isPipoOpen,
        isRightInspectorOpen: effectiveRightOpen,
        isLeftFilterDockedOpen: effectiveLeftDockedOpen,
        rightDockMinPx,
        leftDockMinPx,
        isSalonWorkspace,
      }),
    [
      workspaceWidth,
      isDesktopViewport,
      isPipoOpen,
      effectiveRightOpen,
      effectiveLeftDockedOpen,
      rightDockMinPx,
      leftDockMinPx,
      isSalonWorkspace,
    ]
  );

  return {
    workspaceEl,
    workspaceWidth,
    isDesktopViewport,
    isPipoOpen,
    hasTableOverflow: false,
    isMounted,
    ...computed,
  };
}
