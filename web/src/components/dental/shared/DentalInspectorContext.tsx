'use client';

import React, { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence, useDragControls } from 'framer-motion';
import { X } from 'lucide-react';
import { INSPECTOR_SPRING, useEscapeKey } from './DentalMotionAndUI';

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
    <div className="flex flex-col h-full overflow-hidden">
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
        <div className="flex-1 min-h-0 flex flex-col overflow-hidden">{children}</div>
      ) : (
        <div className="flex-1 min-h-0 overflow-y-auto px-5 pt-4 pb-5 space-y-4">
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

const FLOATING_THRESHOLD_PX = 860;

/**
 * Adaptive macOS 26 Tahoe Inspector:
 * - Wide desktop workspace (>= 860px): Non-blocking side-by-side push split.
 * - Squeezed desktop workspace (< 860px, e.g. Pipo AI Drawer open on laptops):
 *   Layer-0 non-dimming floating right overlay anchored to `#dental-os-workspace`
 *   so lists stay legible and buttons never crush.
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
  widthClassName = 'w-[348px] xl:w-[392px] max-w-[44vw]',
  heightClassName = 'max-h-[calc(100dvh-9.5rem)]',
  panelKey = 'inspector',
  children
}) => {
  const dragControls = useDragControls();
  const anchorRef = useRef<HTMLSpanElement>(null);
  const [isMounted, setIsMounted] = useState(false);
  const [isDesktopLg, setIsDesktopLg] = useState(true);
  const [canvasWidth, setCanvasWidth] = useState<number>(1200);
  const [workspaceEl, setWorkspaceEl] = useState<HTMLElement | null>(null);
  const [isDark, setIsDark] = useState(false);

  useEscapeKey(onClose, isOpen);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia('(min-width: 1024px)');
    const syncBreakpoint = () => setIsDesktopLg(mq.matches);
    const id = window.requestAnimationFrame(() => {
      setIsMounted(true);
      syncBreakpoint();

      const el =
        (anchorRef.current?.closest('#dental-os-workspace') as HTMLElement | null) ||
        (anchorRef.current?.closest('.dental-os-root') as HTMLElement | null) ||
        document.getElementById('dental-os-workspace') ||
        document.getElementById('tharo-bento-viewport');
      setWorkspaceEl(el);
      if (el) {
        setCanvasWidth(el.clientWidth || window.innerWidth);
      }
      setIsDark(
        Boolean(
          anchorRef.current?.closest('.dark') ||
            document.documentElement.classList.contains('dark')
        )
      );
    });

    mq.addEventListener('change', syncBreakpoint);
    return () => {
      window.cancelAnimationFrame(id);
      mq.removeEventListener('change', syncBreakpoint);
    };
  }, []);

  useEffect(() => {
    if (!workspaceEl || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const nextWidth = Math.round(entry.contentRect.width);
        if (nextWidth > 0) setCanvasWidth(nextWidth);
      }
    });
    observer.observe(workspaceEl);
    return () => observer.disconnect();
  }, [workspaceEl]);

  useEffect(() => {
    if (!isOpen || !anchorRef.current) return;
    const darkDetected = Boolean(
      anchorRef.current.closest('.dark') ||
        (typeof document !== 'undefined' && document.documentElement.classList.contains('dark'))
    );
    setIsDark(darkDetected);
    if (workspaceEl) {
      setCanvasWidth(workspaceEl.clientWidth || window.innerWidth);
    }
  }, [isOpen, workspaceEl]);

  const useFloatingOverlay = isDesktopLg && canvasWidth < FLOATING_THRESHOLD_PX;

  // MODE 1: Wide desktop (>= 860px workspace) non-blocking push split
  if (isDesktopLg && !useFloatingOverlay) {
    return (
      <>
        <span ref={anchorRef} className="hidden" aria-hidden="true" />
        <AnimatePresence initial={false}>
          {isOpen && (
            <motion.aside
              key="dental-right-inspector"
              aria-label={title}
              initial={{ width: 0, opacity: 0, marginLeft: 0 }}
              animate={{ width: 'auto', opacity: 1, marginLeft: 12 }}
              exit={{ width: 0, opacity: 0, marginLeft: 0 }}
              transition={INSPECTOR_SPRING}
              className={`hidden lg:flex lg:flex-col shrink-0 overflow-hidden sticky top-0 z-30 ${heightClassName}`}
            >
              <motion.div
                initial={{ x: 24, opacity: 0 }}
                animate={{ x: 0, opacity: 1 }}
                exit={{ x: 24, opacity: 0 }}
                transition={INSPECTOR_SPRING}
                className={`${widthClassName} ${heightClassName} flex flex-col flex-1 min-h-0 rounded-2xl bg-white/95 dark:bg-[#16161B]/95 backdrop-blur-2xl border border-slate-200/90 dark:border-white/12 shadow-[inset_0_1px_0_rgba(255,255,255,0.95),0_12px_36px_rgba(15,23,42,0.08)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.14),0_16px_42px_rgba(0,0,0,0.45)] overflow-hidden`}
              >
                <AnimatePresence mode="wait" initial={false}>
                  <motion.div
                    key={panelKey}
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -4 }}
                    transition={{ duration: 0.14 }}
                    className={`flex flex-col flex-1 min-h-0 ${heightClassName} overflow-hidden`}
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
              </motion.div>
            </motion.aside>
          )}
        </AnimatePresence>
      </>
    );
  }

  // MODE 2: Narrow desktop (< 860px workspace, e.g. Pipo AI open) Tahoe Layer-0 Floating Overlay
  if (isDesktopLg && useFloatingOverlay) {
    if (!isMounted || typeof document === 'undefined') {
      return <span ref={anchorRef} className="hidden" aria-hidden="true" />;
    }
    const overlayTarget = workspaceEl || document.getElementById('tharo-bento-viewport') || document.body;
    return (
      <>
        <span ref={anchorRef} className="hidden" aria-hidden="true" />
        {createPortal(
          <AnimatePresence>
            {isOpen && (
              <motion.aside
                key="dental-floating-inspector"
                aria-label={title}
                initial={{ opacity: 0, x: 28, scale: 0.99 }}
                animate={{ opacity: 1, x: 0, scale: 1 }}
                exit={{ opacity: 0, x: 28, scale: 0.99 }}
                transition={INSPECTOR_SPRING}
                className={`${
                  isDark ? 'dark' : ''
                } dental-os-root hidden lg:flex flex-col absolute top-3 right-3 bottom-3 z-40 w-[364px] max-w-[calc(100%-1.5rem)] rounded-2xl bg-white/96 dark:bg-[#16161B]/96 backdrop-blur-2xl border border-slate-200/95 dark:border-white/14 shadow-[inset_0_1px_0_rgba(255,255,255,0.96),-12px_16px_42px_rgba(15,23,42,0.16)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.16),-16px_20px_48px_rgba(0,0,0,0.62)] overflow-hidden`}
              >
                <AnimatePresence mode="wait" initial={false}>
                  <motion.div
                    key={panelKey}
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -4 }}
                    transition={{ duration: 0.14 }}
                    className="flex flex-col flex-1 min-h-0 h-full overflow-hidden"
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
