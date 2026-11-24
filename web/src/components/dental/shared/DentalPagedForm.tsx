'use client';

import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, MotionConfig, motion } from 'framer-motion';
import { ChevronLeft, ChevronRight, RefreshCw } from 'lucide-react';
import {
  BLOCK_STACK_GAP_PX,
  computeInspectorBodyBudget,
  packPagedFormBlocks,
  resolveInspectorBoundingElements,
} from '@/lib/pagedFormLayout';
import {
  DentalValidationError,
  DentalValidationPopover,
  validateDentalFormContainer,
} from './DentalValidationPopover';

export interface DentalPagedFormBlock {
  id: string;
  content: React.ReactNode;
}

interface DentalPagedFormProps {
  blocks: DentalPagedFormBlock[];
  onSubmit: (e: React.FormEvent<HTMLFormElement>) => void;
  onCancel: () => void;
  resetKey?: string | number;
  cancelLabel?: string;
  submitLabel: string;
  submittingLabel?: string;
  isSubmitting?: boolean;
  submitDisabled?: boolean;
  submitIcon?: React.ReactNode;
  submitButtonClassName?: string;
  topBanner?: React.ReactNode;
  bodyClassName?: string;
  footerClassName?: string;
  onPageChange?: (pageIndex: number, totalPages: number) => void;
}

const DEFAULT_MAX_BODY_BUDGET = 420;

/**
 * Dynamically splits Dental inspector forms into crisp non-scrolling pages matching
 * Salon OS (Image 3): `Page X of Y`, `Cancel`/`< Back`, `Next >`, and final Submit CTA
 * with anchored macOS Tahoe validation popovers.
 */
export const DentalPagedForm: React.FC<DentalPagedFormProps> = ({
  blocks,
  onSubmit,
  onCancel,
  resetKey,
  cancelLabel = 'Cancel',
  submitLabel,
  submittingLabel = 'Saving...',
  isSubmitting = false,
  submitDisabled = false,
  submitIcon,
  submitButtonClassName = 'bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-700 text-white',
  topBanner,
  bodyClassName = '',
  footerClassName = '',
  onPageChange,
}) => {
  const formRef = useRef<HTMLFormElement>(null);
  const bodyViewportRef = useRef<HTMLDivElement>(null);
  const measureHostRef = useRef<HTMLDivElement>(null);
  const activePageRef = useRef<HTMLDivElement>(null);

  const [measureWidth, setMeasureWidth] = useState<number>(340);
  const [pages, setPages] = useState<number[][]>(() =>
    blocks.length > 0 ? [blocks.map((_, idx) => idx)] : [[]]
  );
  const [pageIndex, setPageIndex] = useState<number>(0);
  const [validationError, setValidationError] = useState<DentalValidationError | null>(null);
  const [prevResetKey, setPrevResetKey] = useState(resetKey);

  if (resetKey !== prevResetKey) {
    setPrevResetKey(resetKey);
    setPageIndex(0);
    setValidationError(null);
  }

  const structureKey = useMemo(() => blocks.map((b) => b.id).join('|'), [blocks]);

  const recomputePages = useCallback(() => {
    const form = formRef.current;
    const viewport = bodyViewportRef.current;
    const host = measureHostRef.current;
    if (!form || !viewport || !host || blocks.length === 0) {
      setPages(blocks.length > 0 ? [blocks.map((_, i) => i)] : [[]]);
      return;
    }

    const viewportRect = viewport.getBoundingClientRect();
    if (viewportRect.width < 220) return;

    const availableBudget = computeInspectorBodyBudget({
      formEl: form,
      viewportEl: viewport,
      hostEl: host,
      bannerSelector: '[data-dental-paged-banner="true"]',
      fallbackBudget: DEFAULT_MAX_BODY_BUDGET,
      stackGapPx: BLOCK_STACK_GAP_PX,
    });

    const measuredEls = Array.from(
      host.querySelectorAll<HTMLElement>('[data-dental-paged-block]')
    );
    if (measuredEls.length !== blocks.length) {
      setPages([blocks.map((_, i) => i)]);
      return;
    }

    const nextPages = packPagedFormBlocks(
      measuredEls.map((el) => el.offsetHeight || 54),
      availableBudget,
      BLOCK_STACK_GAP_PX
    );

    setPages((prev) => {
      if (
        prev.length === nextPages.length &&
        prev.every(
          (p, idx) =>
            p.length === nextPages[idx].length && p.every((v, j) => v === nextPages[idx][j])
        )
      ) {
        return prev;
      }
      return nextPages;
    });
  }, [blocks]);

  useLayoutEffect(() => {
    let rafId = 0;
    let rafNested = 0;

    const scheduleRecompute = () => {
      cancelAnimationFrame(rafId);
      cancelAnimationFrame(rafNested);
      rafId = requestAnimationFrame(() => {
        rafNested = requestAnimationFrame(() => recomputePages());
      });
    };

    const viewport = bodyViewportRef.current;
    if (viewport) {
      const innerWidth = Math.floor(viewport.getBoundingClientRect().width - 32);
      if (innerWidth >= 240 && Math.abs(innerWidth - measureWidth) > 2) {
        setMeasureWidth(innerWidth);
      }
    }

    scheduleRecompute();

    const { inspectorRoot, workspaceRoot } = resolveInspectorBoundingElements(formRef.current);
    const observedSet = new Set<HTMLElement>();
    [
      bodyViewportRef.current,
      measureHostRef.current,
      inspectorRoot,
      inspectorRoot?.parentElement ?? null,
      workspaceRoot,
    ].forEach((el) => {
      if (el) observedSet.add(el);
    });

    const ro =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(() => {
            const vp = bodyViewportRef.current;
            if (vp) {
              const rect = vp.getBoundingClientRect();
              const nextInnerW = Math.floor(rect.width - 32);
              if (nextInnerW >= 240) {
                setMeasureWidth((prev) => (Math.abs(prev - nextInnerW) > 2 ? nextInnerW : prev));
              }
            }
            scheduleRecompute();
          })
        : null;

    if (ro) {
      observedSet.forEach((el) => ro.observe(el));
    }
    window.addEventListener('resize', scheduleRecompute);

    return () => {
      cancelAnimationFrame(rafId);
      cancelAnimationFrame(rafNested);
      ro?.disconnect();
      window.removeEventListener('resize', scheduleRecompute);
    };
  }, [recomputePages, structureKey, measureWidth, resetKey]);

  const totalPages = Math.max(1, pages.length);
  const safePage = Math.min(pageIndex, totalPages - 1);

  useEffect(() => {
    onPageChange?.(safePage, totalPages);
  }, [safePage, totalPages, onPageChange]);

  const validateVisiblePage = useCallback((): boolean => {
    const active = activePageRef.current;
    if (!active) return true;
    const err = validateDentalFormContainer(active);
    if (err) {
      err.anchorEl?.focus({ preventScroll: true });
      setValidationError(err);
      return false;
    }
    setValidationError(null);
    return true;
  }, []);

  const handleNextPage = useCallback(() => {
    if (!validateVisiblePage()) return;
    setValidationError(null);
    setPageIndex((prev) => Math.min(totalPages - 1, prev + 1));
  }, [totalPages, validateVisiblePage]);

  const handlePrevPage = useCallback(() => {
    setValidationError(null);
    setPageIndex((prev) => Math.max(0, prev - 1));
  }, []);

  const handleFormSubmit = useCallback(
    (e: React.FormEvent<HTMLFormElement>) => {
      e.preventDefault();
      if (safePage < totalPages - 1) {
        handleNextPage();
        return;
      }

      if (!validateVisiblePage()) return;

      if (totalPages > 1 && measureHostRef.current) {
        const hiddenErr = validateDentalFormContainer(measureHostRef.current, {
          checkHiddenMeasured: true,
        });
        if (hiddenErr?.anchorEl) {
          const blockEl = hiddenErr.anchorEl.closest(
            '[data-dental-paged-block]'
          ) as HTMLElement | null;
          const badBlockId = blockEl?.getAttribute('data-dental-paged-block');
          if (badBlockId) {
            const badBlockIdx = blocks.findIndex((b) => b.id === badBlockId);
            const targetPageIdx = pages.findIndex((p) => p.includes(badBlockIdx));
            if (targetPageIdx >= 0 && targetPageIdx !== safePage) {
              setPageIndex(targetPageIdx);
              window.setTimeout(() => {
                if (activePageRef.current) {
                  const visibleErr = validateDentalFormContainer(activePageRef.current);
                  if (visibleErr) {
                    visibleErr.anchorEl?.focus({ preventScroll: true });
                    setValidationError(visibleErr);
                  }
                }
              }, 190);
              return;
            }
          }
        }
      }

      setValidationError(null);
      onSubmit(e);
    },
    [blocks, handleNextPage, onSubmit, pages, safePage, totalPages, validateVisiblePage]
  );

  const activeIndices = pages[safePage] || blocks.map((_, i) => i);

  return (
    <form
      ref={formRef}
      noValidate
      onSubmit={handleFormSubmit}
      className="flex flex-col flex-initial w-full min-w-0 max-h-full relative"
    >
      {/* Hidden offscreen measuring host */}
      <div
        ref={measureHostRef}
        aria-hidden="true"
        tabIndex={-1}
        style={{ width: measureWidth }}
        className="fixed -left-[9999px] top-0 pointer-events-none opacity-0 select-none flex flex-col gap-2.5 [&_.grid>*]:min-w-0"
      >
        {topBanner && <div data-dental-paged-banner="true">{topBanner}</div>}
        {blocks.map((block) => (
          <div key={`measure_${block.id}`} data-dental-paged-block={block.id} className="w-full min-w-0">
            {block.content}
          </div>
        ))}
      </div>

      {/* Active Page Viewport */}
      <div
        ref={bodyViewportRef}
        className={`flex-initial w-full min-w-0 overflow-y-auto overflow-x-hidden overscroll-contain scrollbar-none p-4 ${bodyClassName}`}
      >
        <MotionConfig reducedMotion="user">
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={`${resetKey || 'form'}-page-${safePage}`}
              ref={activePageRef}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.12 }}
              className="w-full min-w-0 space-y-2.5 [&_.grid>*]:min-w-0"
            >
              {topBanner}
              {activeIndices.map((blockIdx) => {
                const blk = blocks[blockIdx];
                if (!blk) return null;
                return (
                  <div key={blk.id} data-dental-paged-block={blk.id} className="w-full min-w-0">
                    {blk.content}
                  </div>
                );
              })}
            </motion.div>
          </AnimatePresence>
        </MotionConfig>
      </div>

      {/* Pinned Footer */}
      <div
        data-paged-form-footer="true"
        className={`px-4 py-3 border-t border-slate-200/80 dark:border-white/10 bg-slate-50/90 dark:bg-[#121216]/90 flex items-center justify-between gap-2 shrink-0 ${footerClassName}`}
      >
        <div className="min-w-0">
          {totalPages > 1 && (
            <span className="text-[11px] font-medium text-slate-500 dark:text-zinc-400 tabular-nums select-none">
              Page {safePage + 1} of {totalPages}
            </span>
          )}
        </div>

        <div className="flex items-center justify-end gap-2 shrink-0">
          {safePage === 0 ? (
            <button
              key="pager-cancel"
              type="button"
              onClick={onCancel}
              className="h-9 px-3.5 rounded-xl text-xs font-semibold border border-slate-200 dark:border-white/12 bg-white dark:bg-[#24242B] text-slate-700 dark:text-zinc-200 hover:bg-slate-100 dark:hover:bg-white/10 transition cursor-pointer"
            >
              {cancelLabel}
            </button>
          ) : (
            <button
              key="pager-back"
              type="button"
              onClick={handlePrevPage}
              className="h-9 px-3.5 rounded-xl text-xs font-semibold border border-slate-200 dark:border-white/12 bg-white dark:bg-[#24242B] text-slate-700 dark:text-zinc-200 hover:bg-slate-100 dark:hover:bg-white/10 transition cursor-pointer inline-flex items-center gap-1"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
              <span>Back</span>
            </button>
          )}

          {safePage < totalPages - 1 ? (
            <button
              key="pager-next"
              type="button"
              onClick={handleNextPage}
              className={`h-9 px-4 rounded-xl text-xs font-bold shadow-2xs transition cursor-pointer inline-flex items-center gap-1 ${submitButtonClassName}`}
            >
              <span>Next</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          ) : (
            <button
              key="pager-submit"
              type="submit"
              disabled={isSubmitting || submitDisabled}
              className={`h-9 px-4 rounded-xl text-xs font-bold shadow-2xs transition cursor-pointer inline-flex items-center gap-1.5 disabled:opacity-50 ${submitButtonClassName}`}
            >
              {isSubmitting ? (
                <>
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                  <span>{submittingLabel}</span>
                </>
              ) : (
                <>
                  {submitIcon}
                  <span>{submitLabel}</span>
                </>
              )}
            </button>
          )}
        </div>
      </div>

      <DentalValidationPopover
        error={validationError}
        onDismiss={() => setValidationError(null)}
      />
    </form>
  );
};
