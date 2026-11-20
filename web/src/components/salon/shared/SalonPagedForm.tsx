'use client';

import React, {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { AnimatePresence, motion, MotionConfig } from 'framer-motion';
import { ChevronLeft, ChevronRight, RefreshCw } from 'lucide-react';
import {
  SalonValidationError,
  SalonValidationPopover,
  validateSalonFormContainer,
} from './SalonValidationPopover';

export interface SalonPagedFormBlock {
  id: string;
  content: React.ReactNode;
}

interface SalonPagedFormProps {
  blocks: SalonPagedFormBlock[];
  resetKey?: string | null;
  onSubmit: (e: React.FormEvent<HTMLFormElement>) => void;
  onCancel: () => void;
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

const DEFAULT_MAX_BODY_BUDGET = 440;
const BLOCK_STACK_GAP_PX = 10;

/**
 * Automatically packs ordered form field blocks into zero-scroll pages sized to
 * the right drawer's available viewport height. Shows plain single-page submit
 * actions when everything fits cleanly, or `[Cancel]/[Back] + [Next]` -> `[Save]`
 * when height requires splitting across pages. Replaces browser native tooltips
 * with a floating macOS Tahoe Liquid Glass validation callout.
 */
export const SalonPagedForm: React.FC<SalonPagedFormProps> = ({
  blocks,
  resetKey,
  onSubmit,
  onCancel,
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

  const [measureWidth, setMeasureWidth] = useState<number>(420);
  const [pages, setPages] = useState<number[][]>(() =>
    blocks.length > 0 ? [blocks.map((_, idx) => idx)] : [[]]
  );
  const [pageIndex, setPageIndex] = useState<number>(0);
  const [validationError, setValidationError] = useState<SalonValidationError | null>(null);
  const [prevResetKey, setPrevResetKey] = useState(resetKey);

  if (resetKey !== prevResetKey) {
    setPrevResetKey(resetKey);
    setPageIndex(0);
    setValidationError(null);
  }

  const structureKey = useMemo(() => blocks.map((b) => b.id).join('|'), [blocks]);

  const recomputePages = useCallback(() => {
    const viewport = bodyViewportRef.current;
    const host = measureHostRef.current;
    if (!viewport || !host || blocks.length === 0) {
      setPages(blocks.length > 0 ? [blocks.map((_, i) => i)] : [[]]);
      return;
    }

    const viewportRect = viewport.getBoundingClientRect();
    // Ignore transient spring-collapsed widths/heights while drawer animates open
    if (viewportRect.width < 220) return;

    const rawViewportHeight =
      viewportRect.height > 200 ? viewportRect.height : DEFAULT_MAX_BODY_BUDGET;
    const bannerEl = host.querySelector('[data-salon-paged-banner="true"]') as HTMLElement | null;
    const bannerHeight = bannerEl ? bannerEl.offsetHeight + BLOCK_STACK_GAP_PX : 0;

    // Account for p-4 top/bottom padding (32px) + subpixel slack (+6px) so tight single-page forms never false-split
    const availableBudget = Math.max(150, rawViewportHeight - 32 - bannerHeight + 6);

    const measuredEls = Array.from(
      host.querySelectorAll<HTMLElement>('[data-salon-paged-block]')
    );
    if (measuredEls.length !== blocks.length) {
      setPages([blocks.map((_, i) => i)]);
      return;
    }

    const computed: number[][] = [];
    let currentIndices: number[] = [];
    let currentHeight = 0;

    for (let i = 0; i < measuredEls.length; i++) {
      const h = measuredEls[i].offsetHeight || 54;
      const gap = currentIndices.length > 0 ? BLOCK_STACK_GAP_PX : 0;
      if (currentIndices.length > 0 && currentHeight + gap + h > availableBudget) {
        computed.push(currentIndices);
        currentIndices = [i];
        currentHeight = h;
      } else {
        currentIndices.push(i);
        currentHeight += gap + h;
      }
    }

    if (currentIndices.length > 0) {
      computed.push(currentIndices);
    }

    const nextPages = computed.length > 0 ? computed : [blocks.map((_, i) => i)];
    setPages((prev) => {
      if (
        prev.length === nextPages.length &&
        prev.every((p, idx) => p.length === nextPages[idx].length && p.every((v, j) => v === nextPages[idx][j]))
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
      if (bodyViewportRef.current) ro.observe(bodyViewportRef.current);
      if (measureHostRef.current) ro.observe(measureHostRef.current);
    }

    return () => {
      cancelAnimationFrame(rafId);
      cancelAnimationFrame(rafNested);
      ro?.disconnect();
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
    const err = validateSalonFormContainer(active);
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

      // Also check any earlier page blocks inside measureHostRef just in case state shifted
      if (totalPages > 1 && measureHostRef.current) {
        const hiddenErr = validateSalonFormContainer(measureHostRef.current, { checkHiddenMeasured: true });
        if (hiddenErr?.anchorEl) {
          const blockEl = hiddenErr.anchorEl.closest('[data-salon-paged-block]') as HTMLElement | null;
          const badBlockId = blockEl?.getAttribute('data-salon-paged-block');
          if (badBlockId) {
            const badBlockIdx = blocks.findIndex((b) => b.id === badBlockId);
            const targetPageIdx = pages.findIndex((p) => p.includes(badBlockIdx));
            if (targetPageIdx >= 0 && targetPageIdx !== safePage) {
              setPageIndex(targetPageIdx);
              window.setTimeout(() => {
                if (activePageRef.current) {
                  const visibleErr = validateSalonFormContainer(activePageRef.current);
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
      className="flex flex-col flex-1 min-h-0 relative"
    >
      {/* Hidden offscreen measuring host using settled drawer width */}
      <div
        ref={measureHostRef}
        aria-hidden="true"
        tabIndex={-1}
        style={{ width: measureWidth }}
        className="fixed -left-[9999px] top-0 pointer-events-none opacity-0 select-none flex flex-col gap-2.5"
      >
        {topBanner && <div data-salon-paged-banner="true">{topBanner}</div>}
        {blocks.map((block) => (
          <div key={`measure_${block.id}`} data-salon-paged-block={block.id}>
            {block.content}
          </div>
        ))}
      </div>

      {/* Active Page Viewport */}
      <div
        ref={bodyViewportRef}
        className={`flex-1 min-h-0 overflow-y-auto overscroll-contain scrollbar-none p-4 ${bodyClassName}`}
      >
        <MotionConfig reducedMotion="user">
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={`${resetKey || 'form'}-page-${safePage}`}
              ref={activePageRef}
              initial={{ opacity: 0, x: 8 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -8 }}
              transition={{ duration: 0.14 }}
              className="space-y-2.5"
            >
              {topBanner}
              {activeIndices.map((blockIdx) => {
                const blk = blocks[blockIdx];
                if (!blk) return null;
                return (
                  <div key={blk.id} data-salon-paged-block={blk.id}>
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
        className={`px-4 py-3 border-t border-slate-200/80 dark:border-white/10 bg-slate-50/90 dark:bg-slate-900/80 flex items-center justify-between gap-2 shrink-0 ${footerClassName}`}
      >
        <div className="min-w-0">
          {totalPages > 1 && (
            <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 tabular-nums select-none">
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
              className="h-9 px-3.5 rounded-xl text-xs font-semibold border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 transition cursor-pointer"
            >
              {cancelLabel}
            </button>
          ) : (
            <button
              key="pager-back"
              type="button"
              onClick={handlePrevPage}
              className="h-9 px-3.5 rounded-xl text-xs font-semibold border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 transition cursor-pointer inline-flex items-center gap-1"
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

      <SalonValidationPopover
        error={validationError}
        onDismiss={() => setValidationError(null)}
      />
    </form>
  );
};
