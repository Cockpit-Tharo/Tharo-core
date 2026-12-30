'use client';

import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion, MotionConfig, useDragControls } from 'framer-motion';
import {
  notifyFloatingInspectorOpened,
  useAdaptiveWorkspaceLayout,
  type WorkspaceId,
} from '@/hooks/useAdaptiveWorkspaceLayout';
import { useMobileSheetLock } from '@/hooks/useMobileSheetLock';

export const SALON_INSPECTOR_SPRING = {
  type: 'spring',
  stiffness: 420,
  damping: 36,
  mass: 0.85,
} as const;

export type SalonInspectorSize = 'compact' | 'standard' | 'wide';

const SALON_INSPECTOR_SIZE_MAP: Record<SalonInspectorSize, string> = {
  compact: 'w-[288px] xl:w-[310px] max-w-[32vw]',
  standard: 'w-[312px] xl:w-[344px] max-w-[34vw]',
  wide: 'w-[336px] xl:w-[372px] max-w-[36vw]',
};

export type SalonInspectorSurface = 'default' | 'slate' | 'glass';

interface SalonSplitInspectorProps {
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

/**
 * Adaptive macOS 26 Tahoe Inspector for Salon OS (mirrors DentalSplitInspector 1:1):
 * - Spacious desktop workspace (>= 860px, Pipo AI closed): Inline push split.
 * - Constrained desktop workspace (Pipo AI open at any width or < 860px workspace):
 *   Layer-0 non-dimming floating right overlay anchored to `#salon-os-workspace`
 *   so toolbars stay on one line and tables never scroll horizontally.
 * - Mobile / < 1024px: Swipe-to-dismiss Apple HIG bottom sheet.
 */
export const SalonSplitInspector: React.FC<SalonSplitInspectorProps> = ({
  isOpen,
  panelKey,
  onClose,
  ariaLabel = 'Inspector Panel',
  size = 'standard',
  surface = 'glass',
  workspaceId = 'salon-os-workspace',
  widthClassName,
  heightClassName = 'max-h-full',
  children,
}) => {
  const resolvedWidthClass = widthClassName || SALON_INSPECTOR_SIZE_MAP[size];
  const anchorRef = useRef<HTMLSpanElement>(null);
  const [isDark, setIsDark] = useState(false);
  const [isPhoneWidth, setIsPhoneWidth] = useState(false);
  const dragControls = useDragControls();

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(max-width: 767px)');
    const syncPhone = () => setIsPhoneWidth(mq.matches);
    syncPhone();
    mq.addEventListener('change', syncPhone);
    return () => mq.removeEventListener('change', syncPhone);
  }, []);

  const {
    workspaceEl,
    isMounted,
    rightInspectorMode,
  } = useAdaptiveWorkspaceLayout(workspaceId, {
    isRightInspectorOpen: isOpen,
  });

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const syncDark = () => {
      setIsDark(
        Boolean(
          anchorRef.current?.closest('.dark') ||
          document.documentElement.classList.contains('dark')
        )
      );
    };
    const rafId = window.requestAnimationFrame(syncDark);
    const obs = new MutationObserver(syncDark);
    obs.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    const bentoViewport = document.getElementById('tharo-bento-viewport');
    if (bentoViewport && bentoViewport !== document.documentElement) {
      obs.observe(bentoViewport, { attributes: true, attributeFilter: ['class'] });
    }
    return () => {
      window.cancelAnimationFrame(rafId);
      obs.disconnect();
    };
  }, [isOpen]);

  // Dismiss active inspector/sheet cleanly on Escape key
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  useEffect(() => {
    if (!isOpen) return;
    const handleSideWhatsAppOpen = () => {
      if (typeof window !== 'undefined' && window.innerWidth < 1440) {
        onClose();
      }
    };
    window.addEventListener('tharo-side-whatsapp-open', handleSideWhatsAppOpen);
    return () => window.removeEventListener('tharo-side-whatsapp-open', handleSideWhatsAppOpen);
  }, [isOpen, onClose]);

  useEffect(() => {
    if (isOpen && rightInspectorMode === 'floating') {
      notifyFloatingInspectorOpened(workspaceId);
    }
  }, [isOpen, rightInspectorMode, workspaceId]);

  useMobileSheetLock(isOpen && rightInspectorMode === 'sheet');

  // MODE 1: Spacious desktop docked split (Unified Adaptive Regular Liquid Glass)
  if (rightInspectorMode === 'docked') {
    void surface;
    return (
      <>
        <span ref={anchorRef} className="hidden" aria-hidden="true" />
        <MotionConfig reducedMotion="user">
          <AnimatePresence initial={false}>
            {isOpen && (
              <motion.aside
                key="salon-shared-right-inspector"
                data-paged-form-root="true"
                aria-label={ariaLabel}
                initial={{ width: 0, marginLeft: 0, opacity: 0, x: 12 }}
                animate={{ width: 'auto', marginLeft: 12, opacity: 1, x: 0 }}
                exit={{ width: 0, marginLeft: 0, opacity: 0, x: 12 }}
                transition={{
                  duration: 0.2,
                  ease: [0.22, 1, 0.36, 1],
                }}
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

  // MODE 2: Adaptive Tahoe Layer-0 Floating Overlay (Regular 40px-blur Liquid Glass over tables/grids)
  if (rightInspectorMode === 'floating') {
    if (!isMounted || typeof document === 'undefined') {
      return <span ref={anchorRef} className="hidden" aria-hidden="true" />;
    }
    const overlayTarget =
      workspaceEl ||
      document.getElementById(workspaceId) ||
      document.getElementById('tharo-bento-viewport') ||
      document.body;

    return (
      <>
        <span ref={anchorRef} className="hidden" aria-hidden="true" />
        {createPortal(
          <MotionConfig reducedMotion="user">
            <AnimatePresence>
              {isOpen && (
                <motion.aside
                  key="salon-floating-right-inspector"
                  data-adaptive-right-inspector="true"
                  data-paged-form-root="true"
                  aria-label={ariaLabel}
                  initial={{ opacity: 0, x: 20, scale: 0.99 }}
                  animate={{ opacity: 1, x: 0, scale: 1 }}
                  exit={{ opacity: 0, x: 16, scale: 0.99 }}
                  transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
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

  // MODE 3: Mobile / < 1024px swipe-to-dismiss Apple HIG bottom sheet / iPadOS form sheet
  if (!isMounted || typeof document === 'undefined') {
    return <span ref={anchorRef} className="hidden" aria-hidden="true" />;
  }
  const portalTarget = document.body;
  const isSalonPhoneSheet = workspaceId === 'salon-os-workspace' && isPhoneWidth;

  return (
    <>
      <span ref={anchorRef} className="hidden" aria-hidden="true" />
      {createPortal(
        <MotionConfig reducedMotion="user">
          <AnimatePresence>
            {isOpen && (
              <motion.div
                key="salon-shared-mobile-sheet"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: isSalonPhoneSheet ? 0.14 : 0.16 }}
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
                  data-salon-mobile-modal="true"
                  data-salon-os-sheet={workspaceId === 'salon-os-workspace' ? 'true' : undefined}
                  data-paged-form-root="true"
                  initial={isSalonPhoneSheet ? { y: '100%' } : { y: '100%', opacity: 0.96 }}
                  animate={isSalonPhoneSheet ? { y: 0 } : { y: 0, opacity: 1 }}
                  exit={isSalonPhoneSheet ? { y: '100%' } : { y: '100%', opacity: 0.96 }}
                  transition={
                    isSalonPhoneSheet
                      ? { duration: 0.18, ease: [0.22, 1, 0.36, 1] }
                      : SALON_INSPECTOR_SPRING
                  }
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
                  {/* Apple HIG Sheet Grabber (phones only; centered sheet uses X + Esc/backdrop) */}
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
                    {isSalonPhoneSheet ? (
                      <div className="flex flex-col flex-1 w-full min-w-0 min-h-0 overflow-hidden">
                        {children}
                      </div>
                    ) : (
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
                    )}
                  </div>
                </motion.div>
              </motion.div>
            )}
          </AnimatePresence>
        </MotionConfig>,
        portalTarget
      )}
    </>
  );
};
