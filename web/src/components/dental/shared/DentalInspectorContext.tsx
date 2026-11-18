'use client';

import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence, useDragControls } from 'framer-motion';
import { X } from 'lucide-react';
import { INSPECTOR_SPRING, useEscapeKey } from './DentalMotionAndUI';

interface DentalInspectorShellProps {
  title: string;
  subtitle?: string;
  headerActions?: React.ReactNode;
  footer?: React.ReactNode;
  onClose: () => void;
  children: React.ReactNode;
}

/**
 * Reusable Apple HIG inspector frame shared across desktop split pane and mobile sheet.
 */
export const DentalInspectorShell: React.FC<DentalInspectorShellProps> = ({
  title,
  subtitle,
  headerActions,
  footer,
  onClose,
  children
}) => {
  return (
    <div className="flex flex-col h-full overflow-hidden">
      <div className="flex items-start justify-between gap-3 px-5 pt-4 pb-3 shrink-0">
        <div className="min-w-0 flex-1">
          <h3 className="text-[15px] font-semibold text-slate-900 dark:text-zinc-100 truncate">
            {title}
          </h3>
          {subtitle && (
            <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5 truncate">
              {subtitle}
            </p>
          )}
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          {headerActions}
          <button
            type="button"
            onClick={onClose}
            aria-label="Close panel"
            className="w-7 h-7 rounded-full flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-zinc-200 hover:bg-slate-900/5 dark:hover:bg-white/10 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto px-5 pb-5 space-y-4">
        {children}
      </div>

      {footer && (
        <div className="px-5 py-3.5 shrink-0 border-t border-slate-200/70 dark:border-white/10 bg-slate-50/70 dark:bg-[#141418]/70">
          {footer}
        </div>
      )}
    </div>
  );
};

interface DentalSplitInspectorProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  headerActions?: React.ReactNode;
  footer?: React.ReactNode;
  panelKey?: string;
  children: React.ReactNode;
}

/**
 * Desktop lg+ non-blocking right split inspector + < lg swipe-to-dismiss Apple HIG bottom sheet.
 */
export const DentalSplitInspector: React.FC<DentalSplitInspectorProps> = ({
  isOpen,
  onClose,
  title,
  subtitle,
  headerActions,
  footer,
  panelKey = 'inspector',
  children
}) => {
  const dragControls = useDragControls();
  const [isMounted, setIsMounted] = useState(false);
  const [isDesktopLg, setIsDesktopLg] = useState(true);

  useEscapeKey(onClose, isOpen);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia('(min-width: 1024px)');
    const syncBreakpoint = () => setIsDesktopLg(mq.matches);
    const id = window.requestAnimationFrame(() => {
      setIsMounted(true);
      syncBreakpoint();
    });
    mq.addEventListener('change', syncBreakpoint);
    return () => {
      window.cancelAnimationFrame(id);
      mq.removeEventListener('change', syncBreakpoint);
    };
  }, []);

  if (isDesktopLg) {
    return (
      <AnimatePresence initial={false}>
        {isOpen && (
          <motion.aside
            key="dental-right-inspector"
            aria-label={title}
            initial={{ width: 0, opacity: 0, marginLeft: 0 }}
            animate={{ width: 'auto', opacity: 1, marginLeft: 16 }}
            exit={{ width: 0, opacity: 0, marginLeft: 0 }}
            transition={INSPECTOR_SPRING}
            className="hidden lg:block shrink-0 overflow-hidden sticky top-0 z-30"
          >
            <motion.div
              initial={{ x: 24, opacity: 0 }}
              animate={{ x: 0, opacity: 1 }}
              exit={{ x: 24, opacity: 0 }}
              transition={INSPECTOR_SPRING}
              className="w-[400px] xl:w-[440px] max-h-[calc(100dvh-9.5rem)] flex flex-col rounded-2xl bg-white/95 dark:bg-[#16161B]/95 backdrop-blur-2xl border border-slate-200/90 dark:border-white/12 shadow-[0_12px_36px_rgba(15,23,42,0.08)] dark:shadow-[0_16px_42px_rgba(0,0,0,0.45)] overflow-hidden"
            >
              <AnimatePresence mode="wait" initial={false}>
                <motion.div
                  key={panelKey}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={{ duration: 0.14 }}
                  className="flex flex-col flex-1 min-h-0 max-h-[calc(100dvh-9.5rem)] overflow-hidden"
                >
                  <DentalInspectorShell
                    title={title}
                    subtitle={subtitle}
                    headerActions={headerActions}
                    footer={footer}
                    onClose={onClose}
                  >
                    {children}
                  </DentalInspectorShell>
                </motion.div>
              </AnimatePresence>
            </motion.div>
          </motion.aside>
        )}
      </AnimatePresence>
    );
  }

  if (!isMounted || typeof document === 'undefined') return null;
  const portalTarget = document.getElementById('tharo-bento-viewport') || document.body;

  return createPortal(
    <AnimatePresence>
      {isOpen && (
        <motion.div
          key="dental-mobile-sheet"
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
            transition={INSPECTOR_SPRING}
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
            className="w-full max-h-[88dvh] flex flex-col rounded-t-[24px] bg-white/98 dark:bg-[#16161B]/98 backdrop-blur-2xl border-t border-x border-slate-200/90 dark:border-white/12 shadow-2xl overflow-hidden pb-[env(safe-area-inset-bottom)]"
          >
            <div
              onPointerDown={(e) => dragControls.start(e)}
              className="pt-2.5 pb-1 flex justify-center shrink-0 cursor-grab active:cursor-grabbing touch-none"
              aria-hidden="true"
            >
              <div className="w-9 h-1 rounded-full bg-slate-300 dark:bg-white/25" />
            </div>
            <div className="flex flex-col flex-1 min-h-0 max-h-[calc(88dvh-1.75rem)] overflow-hidden">
              <DentalInspectorShell
                title={title}
                subtitle={subtitle}
                headerActions={headerActions}
                footer={footer}
                onClose={onClose}
              >
                {children}
              </DentalInspectorShell>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    portalTarget
  );
};
