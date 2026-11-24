'use client';

import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion, MotionConfig, useDragControls } from 'framer-motion';
import {
  notifyFloatingInspectorOpened,
  useAdaptiveWorkspaceLayout
} from '@/hooks/useAdaptiveWorkspaceLayout';

export const SALON_INSPECTOR_SPRING = {
  type: 'spring',
  stiffness: 420,
  damping: 36,
  mass: 0.85,
} as const;

export type SalonInspectorSize = 'compact' | 'standard' | 'wide';

const SALON_INSPECTOR_SIZE_MAP: Record<SalonInspectorSize, string> = {
  compact: 'w-[288px] xl:w-[310px] max-w-[33vw]',
  standard: 'w-[312px] xl:w-[344px] max-w-[35vw]',
  wide: 'w-[336px] xl:w-[372px] max-w-[37vw]',
};

interface SalonSplitInspectorProps {
  isOpen: boolean;
  panelKey: string | null;
  onClose: () => void;
  ariaLabel?: string;
  size?: SalonInspectorSize;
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
  widthClassName,
  heightClassName = 'max-h-full',
  children,
}) => {
  const resolvedWidthClass = widthClassName || SALON_INSPECTOR_SIZE_MAP[size];
  const anchorRef = useRef<HTMLSpanElement>(null);
  const [isDark, setIsDark] = useState(false);
  const dragControls = useDragControls();

  const {
    workspaceEl,
    isMounted,
    rightInspectorMode,
  } = useAdaptiveWorkspaceLayout('salon-os-workspace', {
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
    if (isOpen && rightInspectorMode === 'floating') {
      notifyFloatingInspectorOpened('salon-os-workspace');
    }
  }, [isOpen, rightInspectorMode]);

  // MODE 1: Spacious desktop docked split
  if (rightInspectorMode === 'docked') {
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
                initial={{ opacity: 0, x: 16 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: 12 }}
                transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
                className={`hidden lg:flex lg:flex-col self-start sticky top-0 h-fit max-h-full min-h-0 ml-3 shrink-0 overflow-hidden z-30 ${resolvedWidthClass}`}
              >
                <div
                  className={`w-full min-w-0 h-fit ${heightClassName} flex flex-col flex-initial rounded-2xl bg-white/92 dark:bg-[#14151a]/92 backdrop-blur-xl border border-slate-200/90 dark:border-white/15 shadow-[0_12px_36px_rgba(15,23,42,0.08)] dark:shadow-[0_14px_40px_rgba(0,0,0,0.42)] overflow-hidden`}
                >
                  <AnimatePresence mode="wait" initial={false}>
                    <motion.div
                      key={panelKey || 'empty'}
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0 }}
                      transition={{ duration: 0.12 }}
                      className={`flex flex-col flex-initial w-full min-w-0 ${heightClassName} overflow-hidden`}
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

  // MODE 2: Adaptive Tahoe Layer-0 Floating Overlay (Pipo AI open or < 1220px workspace)
  if (rightInspectorMode === 'floating') {
    if (!isMounted || typeof document === 'undefined') {
      return <span ref={anchorRef} className="hidden" aria-hidden="true" />;
    }
    const overlayTarget =
      workspaceEl ||
      document.getElementById('salon-os-workspace') ||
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
                  className={`${
                    isDark ? 'dark' : ''
                  } hidden lg:flex flex-col absolute top-3 right-3 h-fit max-h-[calc(100%-1.5rem)] z-[45] w-[360px] max-w-[calc(100%-1.5rem)] rounded-2xl bg-white/96 dark:bg-[#14151a]/96 backdrop-blur-2xl border border-slate-200/95 dark:border-white/15 shadow-[inset_0_1px_0_rgba(255,255,255,0.96),-12px_16px_42px_rgba(15,23,42,0.16)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.16),-16px_20px_48px_rgba(0,0,0,0.62)] overflow-hidden`}
                >
                  <AnimatePresence mode="wait" initial={false}>
                    <motion.div
                      key={panelKey || 'empty'}
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0 }}
                      transition={{ duration: 0.12 }}
                      className="flex flex-col flex-initial w-full min-w-0 max-h-full overflow-hidden"
                    >
                      {children}
                    </motion.div>
                  </AnimatePresence>
                </motion.aside>
              )}
            </AnimatePresence>
          </MotionConfig>,
          overlayTarget
        )}
      </>
    );
  }

  // MODE 3: Mobile / < 1024px swipe-to-dismiss Apple HIG bottom sheet
  if (!isMounted || typeof document === 'undefined') {
    return <span ref={anchorRef} className="hidden" aria-hidden="true" />;
  }
  const portalTarget = document.getElementById('tharo-bento-viewport') || document.body;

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
                transition={{ duration: 0.16 }}
                onClick={onClose}
                className={`${
                  isDark ? 'dark' : ''
                } fixed inset-0 z-[100] lg:hidden bg-black/25 backdrop-blur-[2px] flex items-end justify-center p-0`}
              >
                <motion.div
                  data-paged-form-root="true"
                  initial={{ y: '100%' }}
                  animate={{ y: 0 }}
                  exit={{ y: '100%' }}
                  transition={SALON_INSPECTOR_SPRING}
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
                  className="w-full h-fit max-h-[86dvh] flex flex-col rounded-t-[24px] rounded-b-none bg-white/96 dark:bg-[#14151a]/96 backdrop-blur-xl border-t border-x border-slate-200/90 dark:border-white/15 shadow-2xl overflow-hidden pb-[env(safe-area-inset-bottom)]"
                >
                  {/* Apple HIG Sheet Grabber */}
                  <div
                    onPointerDown={(e) => dragControls.start(e)}
                    className="pt-2.5 pb-1 flex justify-center shrink-0 cursor-grab active:cursor-grabbing touch-none"
                    aria-hidden="true"
                  >
                    <div className="w-9 h-1 rounded-full bg-slate-300 dark:bg-white/25" />
                  </div>
                  <div className="flex flex-col flex-initial min-h-0 max-h-[calc(86dvh-1.75rem)] overflow-hidden">
                    {children}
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
