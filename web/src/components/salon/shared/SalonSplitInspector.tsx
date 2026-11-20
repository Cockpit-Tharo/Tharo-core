'use client';

import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion, MotionConfig, useDragControls } from 'framer-motion';

export const SALON_INSPECTOR_SPRING = {
  type: 'spring',
  stiffness: 420,
  damping: 36,
  mass: 0.85,
} as const;

export type SalonInspectorSize = 'compact' | 'standard' | 'wide';

const SALON_INSPECTOR_SIZE_MAP: Record<SalonInspectorSize, string> = {
  compact: 'w-[288px] xl:w-[316px] max-w-[38vw]',
  standard: 'w-[320px] xl:w-[356px] max-w-[42vw]',
  wide: 'w-[348px] xl:w-[392px] max-w-[44vw]',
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

export const SalonSplitInspector: React.FC<SalonSplitInspectorProps> = ({
  isOpen,
  panelKey,
  onClose,
  ariaLabel = 'Inspector Panel',
  size = 'standard',
  widthClassName,
  heightClassName = 'h-full max-h-full',
  children,
}) => {
  const resolvedWidthClass = widthClassName || SALON_INSPECTOR_SIZE_MAP[size];
  const [isMounted, setIsMounted] = useState(false);
  const [isDesktopLg, setIsDesktopLg] = useState(true);
  const dragControls = useDragControls();

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia('(min-width: 1024px)');
    const syncBreakpoint = () => setIsDesktopLg(mq.matches);
    const frameId = window.requestAnimationFrame(() => {
      setIsMounted(true);
      syncBreakpoint();
    });
    mq.addEventListener('change', syncBreakpoint);
    return () => {
      window.cancelAnimationFrame(frameId);
      mq.removeEventListener('change', syncBreakpoint);
    };
  }, []);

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

  if (isDesktopLg) {
    return (
      <MotionConfig reducedMotion="user">
        <AnimatePresence initial={false}>
          {isOpen && (
            <motion.aside
              key="salon-shared-right-inspector"
              aria-label={ariaLabel}
              initial={{ width: 0, opacity: 0, marginLeft: 0 }}
              animate={{ width: 'auto', opacity: 1, marginLeft: 12 }}
              exit={{ width: 0, opacity: 0, marginLeft: 0 }}
              transition={SALON_INSPECTOR_SPRING}
              className="hidden lg:flex lg:flex-col h-full min-h-0 shrink-0 overflow-hidden z-30"
            >
              <motion.div
                initial={{ x: 28, opacity: 0 }}
                animate={{ x: 0, opacity: 1 }}
                exit={{ x: 28, opacity: 0 }}
                transition={SALON_INSPECTOR_SPRING}
                className={`${resolvedWidthClass} ${heightClassName} flex flex-col rounded-2xl bg-white/92 dark:bg-[#14151a]/92 backdrop-blur-xl border border-slate-200/90 dark:border-white/15 shadow-[0_12px_36px_rgba(15,23,42,0.08)] dark:shadow-[0_14px_40px_rgba(0,0,0,0.42)] overflow-hidden`}
              >
                <AnimatePresence mode="wait" initial={false}>
                  <motion.div
                    key={panelKey || 'empty'}
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -4 }}
                    transition={{ duration: 0.14 }}
                    className={`flex flex-col flex-1 min-h-0 ${heightClassName} overflow-hidden`}
                  >
                    {children}
                  </motion.div>
                </AnimatePresence>
              </motion.div>
            </motion.aside>
          )}
        </AnimatePresence>
      </MotionConfig>
    );
  }

  if (!isMounted || typeof document === 'undefined') return null;
  const portalTarget = document.getElementById('tharo-bento-viewport') || document.body;

  return createPortal(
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
            className="fixed inset-0 z-[100] lg:hidden bg-black/25 backdrop-blur-[2px] flex items-end justify-center p-0"
          >
            <motion.div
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
              className="w-full max-h-[86dvh] flex flex-col rounded-t-[24px] rounded-b-none bg-white/96 dark:bg-[#14151a]/96 backdrop-blur-xl border-t border-x border-slate-200/90 dark:border-white/15 shadow-2xl overflow-hidden pb-[env(safe-area-inset-bottom)]"
            >
              {/* Apple HIG Sheet Grabber */}
              <div
                onPointerDown={(e) => dragControls.start(e)}
                className="pt-2.5 pb-1 flex justify-center shrink-0 cursor-grab active:cursor-grabbing touch-none"
                aria-hidden="true"
              >
                <div className="w-9 h-1 rounded-full bg-slate-300 dark:bg-white/25" />
              </div>
              <div className="flex flex-col flex-1 min-h-0 max-h-[calc(86dvh-1.75rem)] overflow-hidden">
                {children}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </MotionConfig>,
    portalTarget
  );
};
