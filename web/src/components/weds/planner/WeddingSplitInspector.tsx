'use client';

import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion, MotionConfig, useDragControls } from 'framer-motion';
import {
  notifyFloatingInspectorOpened,
  publishWorkspaceDrawerState,
  RIGHT_DOCK_MIN_WORKSPACE_PX,
  type WorkspaceId,
} from '@/hooks/useAdaptiveWorkspaceLayout';
import type { SalonInspectorSize, SalonInspectorSurface } from '@/components/salon/shared/SalonSplitInspector';
import { useMobileSheetLock } from '@/hooks/useMobileSheetLock';

export const WEDDING_DRAWER_TRANSITION = {
  duration: 0.22,
  ease: [0.22, 1, 0.36, 1],
} as const;

export const WEDDING_COMPANION_INNER_WIDTH_CLASS =
  'w-full lg:w-[348px] xl:w-[368px] 2xl:w-[392px]';

export function useWeddingDesktopViewport(): boolean {
  const [isDesktop, setIsDesktop] = useState<boolean>(true);
  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(min-width: 1024px)');
    const sync = () => setIsDesktop(mq.matches);
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);
  return isDesktop;
}

export function getWeddingCompanionDrawerMotion(isDesktop: boolean) {
  return isDesktop
    ? {
        initial: { width: 0, opacity: 0, x: 20 },
        animate: { width: 'auto', opacity: 1, x: 0 },
        exit: { width: 0, opacity: 0, x: 20 },
        transition: WEDDING_DRAWER_TRANSITION,
        asideClass: 'hidden lg:flex flex-col shrink-0 h-full select-none z-20 overflow-hidden',
      }
    : {
        initial: { x: '100%', opacity: 0.94 },
        animate: { x: 0, opacity: 1 },
        exit: { x: '100%', opacity: 0.94 },
        transition: WEDDING_DRAWER_TRANSITION,
        asideClass:
          'fixed lg:hidden top-[calc(54px+env(safe-area-inset-top))] bottom-[var(--keyboard-inset,0px)] right-0 w-full sm:w-[368px] h-[calc(100dvh-54px-env(safe-area-inset-top)-var(--keyboard-inset,0px))] flex flex-col select-none z-[114] pb-[env(safe-area-inset-bottom)] overflow-hidden',
      };
}

const WEDDING_SHEET_SPRING = {
  type: 'spring',
  stiffness: 420,
  damping: 36,
  mass: 0.85,
} as const;

const WEDDING_INSPECTOR_SIZE_MAP: Record<SalonInspectorSize, string> = {
  compact: 'w-[288px] xl:w-[310px] max-w-[32vw]',
  standard: 'w-[312px] xl:w-[344px] max-w-[34vw]',
  wide: 'w-[336px] xl:w-[372px] max-w-[36vw]',
};

interface WeddingSplitInspectorProps {
  isOpen: boolean;
  panelKey: string | null;
  onClose: () => void;
  ariaLabel?: string;
  size?: SalonInspectorSize;
  surface?: SalonInspectorSurface;
  workspaceId?: WorkspaceId;
  widthClassName?: string;
  heightClassName?: string;
  children: React.ReactNode;
}

type InspectorMode = 'docked' | 'floating' | 'sheet';

function isElementVisible(el: HTMLElement | null): el is HTMLElement {
  if (!el) return false;
  const rect = el.getBoundingClientRect();
  return rect.width > 0 && rect.height > 0;
}

function readWeddingLayoutSnapshot(workspaceId: WorkspaceId): {
  mode: InspectorMode;
  floatingTarget: HTMLElement | null;
} {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return { mode: 'docked', floatingTarget: null };
  }

  const isDesktop = window.matchMedia?.('(min-width: 1024px)')?.matches ?? true;
  const bentoEl = document.getElementById('tharo-bento-viewport');
  const workspaceEl = document.getElementById(workspaceId);
  const weddingWsEl = document.getElementById('wedding-os-workspace');
  const subviewEl = document.getElementById('wedding-subview-surface');

  const centerEl =
    (isElementVisible(subviewEl) && subviewEl) ||
    (isElementVisible(workspaceEl) && workspaceEl) ||
    (isElementVisible(weddingWsEl) && weddingWsEl) ||
    bentoEl;

  const measuredWidth = centerEl ? Math.round(centerEl.getBoundingClientRect().width) : window.innerWidth;
  const centerWidth = measuredWidth > 0 ? measuredWidth : window.innerWidth;

  const pipoAttr = bentoEl?.getAttribute('data-pipo-open') === 'true';
  const companionAttr = bentoEl?.getAttribute('data-right-companion') || 'none';
  const hasRightCompanion = pipoAttr || (companionAttr !== '' && companionAttr !== 'none');

  const mode: InspectorMode = !isDesktop
    ? 'sheet'
    : hasRightCompanion || centerWidth < RIGHT_DOCK_MIN_WORKSPACE_PX
      ? 'floating'
      : 'docked';

  const floatingTarget =
    (isElementVisible(subviewEl) && subviewEl) ||
    (isElementVisible(weddingWsEl) && weddingWsEl) ||
    bentoEl ||
    document.body;

  return { mode, floatingTarget };
}

/**
 * Isolated Wedding OS Split / Floating / Sheet Inspector (`zones.wedding` only).
 * - When Pipo AI, WhatsApp Split View, and Issues are ALL closed and workspace >= 1060px:
 *   docks smoothly inline on the right with unified 220ms slide animation.
 * - Whenever Pipo AI, WhatsApp Split View, or Docked Issues is open (or width < 1060px):
 *   floats strictly inside the center canvas (`#wedding-subview-surface` / `#tharo-bento-viewport`)
 *   flush left of the right companion drawer — never covering Pipo, WhatsApp, or Issues.
 * - Mobile (< 1024px): swipe-to-dismiss Apple HIG bottom sheet.
 */
export const WeddingSplitInspector: React.FC<WeddingSplitInspectorProps> = ({
  isOpen,
  panelKey,
  onClose,
  ariaLabel = 'Inspector Panel',
  size = 'standard',
  surface = 'glass',
  workspaceId = 'wedding-os-workspace',
  widthClassName,
  heightClassName = 'max-h-full',
  children,
}) => {
  void surface;
  const resolvedWidthClass = widthClassName || WEDDING_INSPECTOR_SIZE_MAP[size];
  const anchorRef = useRef<HTMLSpanElement>(null);
  const [isDark, setIsDark] = useState(false);
  const [isMounted, setIsMounted] = useState(false);
  const [layoutSnap, setLayoutSnap] = useState<{
    mode: InspectorMode;
    floatingTarget: HTMLElement | null;
  }>(() => readWeddingLayoutSnapshot(workspaceId));
  const dragControls = useDragControls();

  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    setIsMounted(true);
    const sync = () => {
      setLayoutSnap(readWeddingLayoutSnapshot(workspaceId));
    };
    const raf = window.requestAnimationFrame(sync);

    const mq = window.matchMedia?.('(min-width: 1024px)');
    mq?.addEventListener?.('change', sync);
    window.addEventListener('resize', sync);
    window.addEventListener('tharo-pipo-state-change', sync);
    window.addEventListener('tharo:wedding-companion-change', sync);

    const bentoEl = document.getElementById('tharo-bento-viewport');
    let resizeObs: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined' && bentoEl) {
      resizeObs = new ResizeObserver(sync);
      resizeObs.observe(bentoEl);
      const wsEl = document.getElementById('wedding-os-workspace');
      if (wsEl && wsEl !== bentoEl) resizeObs.observe(wsEl);
    }

    let mutObs: MutationObserver | null = null;
    if (typeof MutationObserver !== 'undefined' && bentoEl) {
      mutObs = new MutationObserver(sync);
      mutObs.observe(bentoEl, {
        attributes: true,
        attributeFilter: ['data-pipo-open', 'data-right-companion'],
      });
    }

    return () => {
      window.cancelAnimationFrame(raf);
      mq?.removeEventListener?.('change', sync);
      window.removeEventListener('resize', sync);
      window.removeEventListener('tharo-pipo-state-change', sync);
      window.removeEventListener('tharo:wedding-companion-change', sync);
      resizeObs?.disconnect();
      mutObs?.disconnect();
    };
  }, [workspaceId, isOpen]);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const syncDark = () => {
      setIsDark(
        Boolean(
          anchorRef.current?.closest('.dark') ||
          document.getElementById('wedding-shell-root')?.classList.contains('dark') ||
          document.documentElement.classList.contains('dark')
        )
      );
    };
    const raf = window.requestAnimationFrame(syncDark);
    const obs = new MutationObserver(syncDark);
    obs.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    const shellRoot = document.getElementById('wedding-shell-root');
    if (shellRoot) {
      obs.observe(shellRoot, { attributes: true, attributeFilter: ['class'] });
    }
    return () => {
      window.cancelAnimationFrame(raf);
      obs.disconnect();
    };
  }, [isOpen]);

  useEffect(() => {
    publishWorkspaceDrawerState(workspaceId, { rightOpen: isOpen });
    return () => {
      publishWorkspaceDrawerState(workspaceId, { rightOpen: false });
    };
  }, [workspaceId, isOpen]);

  // Dismiss on Escape
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCloseRef.current();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen]);

  // Auto-close planner inspector on < 1440px laptops when Side WhatsApp Drawer opens
  useEffect(() => {
    if (!isOpen) return;
    const onSideWhatsAppOpen = () => {
      if (typeof window !== 'undefined' && window.innerWidth < 1440) {
        onCloseRef.current();
      }
    };
    window.addEventListener('tharo-wedding-side-whatsapp-open', onSideWhatsAppOpen);
    return () => window.removeEventListener('tharo-wedding-side-whatsapp-open', onSideWhatsAppOpen);
  }, [isOpen]);

  // Auto-yield if floating Issues opens at the exact same overlay slot beside Pipo/WhatsApp
  useEffect(() => {
    if (!isOpen || layoutSnap.mode !== 'floating') return;
    notifyFloatingInspectorOpened(workspaceId);
    window.dispatchEvent(new CustomEvent('tharo:wedding-floating-inspector-opened'));

    const onCloseFloating = () => {
      onCloseRef.current();
    };
    window.addEventListener('tharo:wedding-close-floating-inspectors', onCloseFloating);
    return () => {
      window.removeEventListener('tharo:wedding-close-floating-inspectors', onCloseFloating);
    };
  }, [isOpen, layoutSnap.mode, workspaceId]);

  useMobileSheetLock(isOpen && layoutSnap.mode === 'sheet');

  // MODE 1: Docked inline right pane (all 3 companions closed + wide desktop)
  if (layoutSnap.mode === 'docked') {
    return (
      <>
        <span ref={anchorRef} className="hidden" aria-hidden="true" />
        <MotionConfig reducedMotion="user">
          <AnimatePresence initial={false}>
            {isOpen && (
              <motion.aside
                key="wedding-docked-right-inspector"
                data-paged-form-root="true"
                aria-label={ariaLabel}
                initial={{ width: 0, marginLeft: 0, opacity: 0, x: 20 }}
                animate={{ width: 'auto', marginLeft: 12, opacity: 1, x: 0 }}
                exit={{ width: 0, marginLeft: 0, opacity: 0, x: 20 }}
                transition={WEDDING_DRAWER_TRANSITION}
                className="hidden lg:flex lg:flex-col self-stretch lg:h-full max-h-full min-h-0 shrink-0 overflow-hidden z-30"
              >
                <div
                  className={`${resolvedWidthClass} shrink-0 h-fit min-w-0 min-h-0 ${heightClassName} flex flex-col flex-initial rounded-2xl salon-tahoe-drawer-glass overflow-hidden`}
                >
                  <AnimatePresence mode="wait" initial={false}>
                    <motion.div
                      key={panelKey || 'empty'}
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0 }}
                      transition={{ duration: 0.12 }}
                      className={`flex flex-col flex-auto w-full min-w-0 min-h-0 ${heightClassName} overflow-hidden`}
                    >
                      {children}
                    </motion.div>
                  </AnimatePresence>
                </div>
              </motion.aside>
            )}
          </AnimatePresence>
        </MotionConfig>
      </>
    );
  }

  // MODE 2: Floating card anchored strictly inside center canvas (left of Pipo / WhatsApp / Docked Issues)
  if (layoutSnap.mode === 'floating') {
    if (!isMounted || typeof document === 'undefined') {
      return <span ref={anchorRef} className="hidden" aria-hidden="true" />;
    }
    const overlayTarget = layoutSnap.floatingTarget || document.getElementById('tharo-bento-viewport') || document.body;

    return (
      <>
        <span ref={anchorRef} className="hidden" aria-hidden="true" />
        {createPortal(
          <MotionConfig reducedMotion="user">
            <AnimatePresence>
              {isOpen && (
                <motion.aside
                  key="wedding-floating-right-inspector"
                  data-adaptive-right-inspector="true"
                  data-paged-form-root="true"
                  aria-label={ariaLabel}
                  initial={{ opacity: 0, x: 20, scale: 0.99 }}
                  animate={{ opacity: 1, x: 0, scale: 1 }}
                  exit={{ opacity: 0, x: 16, scale: 0.99 }}
                  transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
                  className={`${isDark ? 'dark' : ''} hidden lg:flex flex-col justify-start absolute top-3 bottom-3 right-3 pointer-events-none min-h-0 z-[45] w-[360px] max-w-[calc(100%-1.5rem)]`}
                >
                  <div className="pointer-events-auto w-full h-fit max-h-full min-h-0 flex flex-col rounded-2xl overflow-hidden salon-tahoe-drawer-glass-floating">
                    <AnimatePresence mode="wait" initial={false}>
                      <motion.div
                        key={panelKey || 'empty'}
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        transition={{ duration: 0.12 }}
                        className="flex flex-col flex-auto w-full min-w-0 min-h-0 max-h-full overflow-hidden"
                      >
                        {children}
                      </motion.div>
                    </AnimatePresence>
                  </div>
                </motion.aside>
              )}
            </AnimatePresence>
          </MotionConfig>,
          overlayTarget
        )}
      </>
    );
  }

  // MODE 3: Mobile / < 1024px Apple HIG swipe-to-dismiss bottom sheet
  if (!isMounted || typeof document === 'undefined') {
    return <span ref={anchorRef} className="hidden" aria-hidden="true" />;
  }

  return (
    <>
      <span ref={anchorRef} className="hidden" aria-hidden="true" />
      {createPortal(
        <MotionConfig reducedMotion="user">
          <AnimatePresence>
            {isOpen && (
              <motion.div
                key="wedding-mobile-sheet"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.16 }}
                onClick={onClose}
                style={{ paddingBottom: 'var(--keyboard-inset, 0px)' }}
                className={`${isDark ? 'dark' : ''} fixed inset-0 z-[120] lg:hidden bg-black/[0.20] dark:bg-black/[0.38] touch-none flex items-end sm:items-center justify-center p-0 sm:p-4`}
              >
                <motion.div
                  role="dialog"
                  aria-modal="true"
                  aria-label={ariaLabel}
                  data-adaptive-right-inspector="true"
                  data-inspector-mode="sheet"
                  data-paged-form-root="true"
                  initial={{ y: '100%', opacity: 0.96 }}
                  animate={{ y: 0, opacity: 1 }}
                  exit={{ y: '100%', opacity: 0.96 }}
                  transition={WEDDING_SHEET_SPRING}
                  drag="y"
                  dragControls={dragControls}
                  dragListener={false}
                  dragConstraints={{ top: 0, bottom: 0 }}
                  dragElastic={{ top: 0, bottom: 0.45 }}
                  onDragEnd={(_, info) => {
                    if (info.offset.y > 90 || info.velocity.y > 500) {
                      onClose();
                    }
                  }}
                  onClick={(e) => e.stopPropagation()}
                  className="w-full sm:max-w-[560px] sm:mx-auto h-fit max-h-[calc(100dvh-env(safe-area-inset-top)-var(--keyboard-inset,0px)-0.75rem)] sm:max-h-[calc(100dvh-env(safe-area-inset-top)-var(--keyboard-inset,0px)-2rem)] min-h-0 flex flex-col rounded-t-[24px] rounded-b-none sm:rounded-[24px] salon-tahoe-drawer-glass-floating overflow-hidden pl-[env(safe-area-inset-left)] pr-[env(safe-area-inset-right)] pb-[max(1.25rem,calc(env(safe-area-inset-bottom)+0.75rem))] sm:pb-0 text-slate-900 dark:text-zinc-100 transform-gpu"
                >
                  <div
                    onPointerDown={(e) => {
                      const target = e.target as HTMLElement | null;
                      if (target?.closest('input, textarea, select, [contenteditable="true"]')) return;
                      dragControls.start(e);
                    }}
                    className="sm:hidden pt-3 pb-2 min-h-[36px] flex justify-center items-center shrink-0 cursor-grab active:cursor-grabbing touch-none"
                    aria-hidden="true"
                  >
                    <div className="w-10 h-1 rounded-full bg-slate-300 dark:bg-white/25" />
                  </div>
                  <div
                    data-salon-sheet-content="true"
                    className="flex flex-col flex-1 min-h-0 overflow-hidden overscroll-contain"
                  >
                    <AnimatePresence mode="wait" initial={false}>
                      <motion.div
                        key={panelKey || 'empty'}
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        transition={{ duration: 0.12 }}
                        className="flex flex-col flex-1 w-full min-w-0 min-h-0 overflow-hidden"
                      >
                        {children}
                      </motion.div>
                    </AnimatePresence>
                  </div>
                </motion.div>
              </motion.div>
            )}
          </AnimatePresence>
        </MotionConfig>,
        document.body
      )}
    </>
  );
};
