'use client';

import React, { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence, useDragControls } from 'framer-motion';
import { X } from 'lucide-react';
import { INSPECTOR_SPRING, useEscapeKey } from './DentalMotionAndUI';
import {
  notifyFloatingInspectorOpened,
  useAdaptiveWorkspaceLayout
} from '@/hooks/useAdaptiveWorkspaceLayout';

interface DentalInspectorShellProps {
  title: string;
  subtitle?: string;
  headerActions?: React.ReactNode;
  footer?: React.ReactNode;
  flushBody?: boolean;
  onClose: () => void;
  children: React.ReactNode;
}

/**
 * Reusable Apple HIG inspector frame shared across desktop split pane,
 * narrow-workspace Tahoe floating inspector, and mobile sheet.
 */
export const DentalInspectorShell: React.FC<DentalInspectorShellProps> = ({
  title,
  subtitle,
  headerActions,
  footer,
  flushBody = false,
  onClose,
  children
}) => {
  return (
    <div className="flex flex-col flex-initial w-full min-w-0 min-h-0 max-h-full overflow-hidden">
      <div className="flex items-start justify-between gap-3 px-4 py-3.5 border-b border-slate-200/80 dark:border-white/10 shrink-0">
        <div className="min-w-0 flex-1">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-zinc-100 truncate">
            {title}
          </h3>
          {subtitle && (
            <p className="text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5 truncate">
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

      {flushBody ? (
        <div className="flex-initial w-full min-w-0 min-h-0 max-h-full flex flex-col overflow-hidden">
          {children}
        </div>
      ) : (
        <div className="flex-initial w-full min-w-0 min-h-0 max-h-full overflow-y-auto overflow-x-hidden px-5 pt-4 pb-5 space-y-4">
          {children}
        </div>
      )}

      {footer && (
        <div className="px-4 py-3 shrink-0 border-t border-slate-200/80 dark:border-white/10 bg-slate-50/85 dark:bg-[#141418]/85">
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
  flushBody?: boolean;
  widthClassName?: string;
  heightClassName?: string;
  panelKey?: string;
  children: React.ReactNode;
}

/**
 * Adaptive macOS 26 Tahoe Inspector:
 * - Spacious desktop workspace (>= 860px, Pipo AI closed): Non-blocking inline split.
 * - Constrained desktop workspace (Pipo AI open at any width or < 860px workspace):
 *   Layer-0 non-dimming floating right overlay anchored to `#dental-os-workspace`
 *   so toolbars stay aligned and tables never squeeze or clip.
 * - Mobile / < lg viewports: Swipe-to-dismiss Apple HIG bottom sheet.
 */
export const DentalSplitInspector: React.FC<DentalSplitInspectorProps> = ({
  isOpen,
  onClose,
  title,
  subtitle,
  headerActions,
  footer,
  flushBody = false,
  widthClassName = 'w-[332px] xl:w-[364px] max-w-[35vw]',
  heightClassName = 'max-h-[calc(100dvh-9.5rem)]',
  panelKey = 'inspector',
  children
}) => {
  const dragControls = useDragControls();
  const anchorRef = useRef<HTMLSpanElement>(null);
  const [isDark, setIsDark] = useState(false);

  const {
    workspaceEl,
    isMounted,
    rightInspectorMode
  } = useAdaptiveWorkspaceLayout('dental-os-workspace', {
    isRightInspectorOpen: isOpen
  });

  useEscapeKey(onClose, isOpen);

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

  useEffect(() => {
    if (isOpen && rightInspectorMode === 'floating') {
      notifyFloatingInspectorOpened('dental-os-workspace');
    }
  }, [isOpen, rightInspectorMode]);

  // MODE 1: Spacious desktop docked split
  if (rightInspectorMode === 'docked') {
    return (
      <>
        <span ref={anchorRef} className="hidden" aria-hidden="true" />
        <AnimatePresence initial={false}>
          {isOpen && (
            <motion.aside
              key="dental-right-inspector"
              data-paged-form-root="true"
              aria-label={title}
              initial={{ opacity: 0, x: 16 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: 12 }}
              transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
              className={`hidden lg:flex lg:flex-col self-start h-fit ml-3 shrink-0 overflow-hidden sticky top-0 z-30 ${widthClassName} ${heightClassName}`}
            >
              <div
                className={`w-full min-w-0 h-fit ${heightClassName} flex flex-col flex-initial rounded-2xl bg-white/95 dark:bg-[#16161B]/95 backdrop-blur-2xl border border-slate-200/90 dark:border-white/12 shadow-[inset_0_1px_0_rgba(255,255,255,0.95),0_12px_36px_rgba(15,23,42,0.08)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.14),0_16px_42px_rgba(0,0,0,0.45)] overflow-hidden`}
              >
                <AnimatePresence mode="wait" initial={false}>
                  <motion.div
                    key={panelKey}
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.12 }}
                    className={`flex flex-col flex-initial w-full min-w-0 ${heightClassName} overflow-hidden`}
                  >
                    <DentalInspectorShell
                      title={title}
                      subtitle={subtitle}
                      headerActions={headerActions}
                      footer={footer}
                      flushBody={flushBody}
                      onClose={onClose}
                    >
                      {children}
                    </DentalInspectorShell>
                  </motion.div>
                </AnimatePresence>
              </div>
            </motion.aside>
          )}
        </AnimatePresence>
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
      document.getElementById('dental-os-workspace') ||
      document.getElementById('tharo-bento-viewport') ||
      document.body;
    return (
      <>
        <span ref={anchorRef} className="hidden" aria-hidden="true" />
        {createPortal(
          <AnimatePresence>
            {isOpen && (
              <motion.aside
                key="dental-floating-inspector"
                data-adaptive-right-inspector="true"
                data-paged-form-root="true"
                aria-label={title}
                initial={{ opacity: 0, x: 20, scale: 0.99 }}
                animate={{ opacity: 1, x: 0, scale: 1 }}
                exit={{ opacity: 0, x: 16, scale: 0.99 }}
                transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
                className={`${
                  isDark ? 'dark' : ''
                } dental-os-root hidden lg:flex flex-col absolute top-3 right-3 h-fit max-h-[calc(100%-1.5rem)] z-[45] w-[364px] max-w-[calc(100%-1.5rem)] rounded-2xl bg-white/96 dark:bg-[#16161B]/96 backdrop-blur-2xl border border-slate-200/95 dark:border-white/14 shadow-[inset_0_1px_0_rgba(255,255,255,0.96),-12px_16px_42px_rgba(15,23,42,0.16)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.16),-16px_20px_48px_rgba(0,0,0,0.62)] overflow-hidden`}
              >
                <AnimatePresence mode="wait" initial={false}>
                  <motion.div
                    key={panelKey}
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.12 }}
                    className="flex flex-col flex-initial w-full min-w-0 max-h-full overflow-hidden"
                  >
                    <DentalInspectorShell
                      title={title}
                      subtitle={subtitle}
                      headerActions={headerActions}
                      footer={footer}
                      flushBody={flushBody}
                      onClose={onClose}
                    >
                      {children}
                    </DentalInspectorShell>
                  </motion.div>
                </AnimatePresence>
              </motion.aside>
            )}
          </AnimatePresence>,
          overlayTarget
        )}
      </>
    );
  }

  // MODE 3: Mobile / < lg swipe-to-dismiss Apple HIG bottom sheet
  if (!isMounted || typeof document === 'undefined') {
    return <span ref={anchorRef} className="hidden" aria-hidden="true" />;
  }
  const portalTarget = document.getElementById('tharo-bento-viewport') || document.body;

  return (
    <>
      <span ref={anchorRef} className="hidden" aria-hidden="true" />
      {createPortal(
        <AnimatePresence>
          {isOpen && (
            <motion.div
              key="dental-mobile-sheet"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.16 }}
              onClick={onClose}
              className={`${isDark ? 'dark' : ''} dental-os-root fixed inset-0 z-[100] lg:hidden bg-black/25 backdrop-blur-[2px] flex items-end justify-center p-0`}
            >
              <motion.div
                data-paged-form-root="true"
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
                className="w-full h-fit max-h-[88dvh] flex flex-col rounded-t-[24px] bg-white/98 dark:bg-[#16161B]/98 backdrop-blur-2xl border-t border-x border-slate-200/90 dark:border-white/12 shadow-2xl overflow-hidden pb-[env(safe-area-inset-bottom)]"
              >
                <div
                  onPointerDown={(e) => dragControls.start(e)}
                  className="pt-2.5 pb-1 flex justify-center shrink-0 cursor-grab active:cursor-grabbing touch-none"
                  aria-hidden="true"
                >
                  <div className="w-9 h-1 rounded-full bg-slate-300 dark:bg-white/25" />
                </div>
                <div className="flex flex-col flex-initial min-h-0 max-h-[calc(88dvh-1.75rem)] overflow-hidden">
                  <DentalInspectorShell
                    title={title}
                    subtitle={subtitle}
                    headerActions={headerActions}
                    footer={footer}
                    flushBody={flushBody}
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
      )}
    </>
  );
};
