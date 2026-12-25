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
  SALON_FORM_MOBILE_STACK_GAP_PX,
  SALON_FORM_STACK_GAP_PX,
  computeInspectorBodyBudget,
  packPagedFormBlocks,
  resolveInspectorBoundingElements,
  resolveInspectorCeilingHeight,
  resolveInspectorInnerContentWidth,
} from '@/lib/pagedFormLayout';
import {
  SalonValidationError,
  SalonValidationPopover,
  validateSalonFormContainer,
} from './SalonValidationPopover';

export interface SalonPagedFormBlock {
  id: string;
  content: React.ReactNode;
  /** Optional semantic group metadata (flows continuously unless strictPageBreak is set). */
  pageGroup?: number;
  /** Optional hard page break before this block when a step must start a fresh page. */
  strictPageBreak?: boolean;
  /** Optional short section title shown beside "Page X of Y" in the footer. */
  pageTitle?: string;
}

function buildStrictSections(blocks: SalonPagedFormBlock[]): number[][] {
  if (blocks.length === 0) return [[]];
  const sections: number[][] = [[]];
  blocks.forEach((blk, idx) => {
    if (blk.strictPageBreak && sections[sections.length - 1].length > 0) {
      sections.push([idx]);
    } else {
      sections[sections.length - 1].push(idx);
    }
  });
  return sections;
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
  cancelButtonClassName?: string;
  topBanner?: React.ReactNode;
  bodyClassName?: string;
  footerClassName?: string;
  onPageChange?: (pageIndex: number, totalPages: number) => void;
  focusLastPageToken?: number;
}

const DEFAULT_MAX_BODY_BUDGET = 440;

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
  cancelButtonClassName = 'min-h-[44px] lg:min-h-0 h-auto lg:h-9',
  topBanner,
  bodyClassName = '',
  footerClassName = '',
  onPageChange,
  focusLastPageToken,
}) => {
  const formRef = useRef<HTMLFormElement>(null);
  const bodyViewportRef = useRef<HTMLDivElement>(null);
  const measureHostRef = useRef<HTMLDivElement>(null);
  const activePageRef = useRef<HTMLDivElement>(null);

  const [measureWidth, setMeasureWidth] = useState<number>(312);
  const measureWidthRef = useRef<number>(312);
  const lastPackedDimsRef = useRef<{ width: number; ceiling: number }>({ width: 0, ceiling: 0 });
  const [pages, setPages] = useState<number[][]>(() => buildStrictSections(blocks));
  const [isLayoutReady, setIsLayoutReady] = useState<boolean>(false);
  const isLayoutReadyRef = useRef<boolean>(false);
  const [pageIndex, setPageIndex] = useState<number>(0);
  const [validationError, setValidationError] = useState<SalonValidationError | null>(null);
  const [prevResetKey, setPrevResetKey] = useState(resetKey);

  const lastFocusTokenRef = useRef<number | undefined>(focusLastPageToken);

  if (resetKey !== prevResetKey) {
    setPrevResetKey(resetKey);
    setPageIndex(0);
    setValidationError(null);
    isLayoutReadyRef.current = false;
    setIsLayoutReady(false);
    setPages(buildStrictSections(blocks));
  }

  useEffect(() => {
    if (
      focusLastPageToken !== undefined &&
      focusLastPageToken > 0 &&
      focusLastPageToken !== lastFocusTokenRef.current
    ) {
      lastFocusTokenRef.current = focusLastPageToken;
      const timer = window.setTimeout(() => {
        setPages((curr) => {
          setPageIndex(Math.max(0, curr.length - 1));
          return curr;
        });
      }, 40);
      return () => window.clearTimeout(timer);
    }
    lastFocusTokenRef.current = focusLastPageToken;
    return undefined;
  }, [focusLastPageToken]);

  const structureKey = useMemo(
    () => blocks.map((b) => `${b.id}:${b.strictPageBreak ? 1 : 0}`).join('|'),
    [blocks]
  );

  const blocksRef = useRef(blocks);
  useLayoutEffect(() => {
    blocksRef.current = blocks;
  }, [blocks]);

  const isKeyboardOrEditableFocused = useCallback((): boolean => {
    if (typeof document === 'undefined') return false;
    if (document.documentElement.dataset.keyboardOpen === 'true') return true;
    const active = document.activeElement as HTMLElement | null;
    if (!active || !formRef.current?.contains(active)) return false;
    if (active.isContentEditable) return true;
    const tag = active.tagName;
    if (tag === 'TEXTAREA' || tag === 'SELECT') return true;
    if (tag === 'INPUT') {
      const type = (active as HTMLInputElement).type?.toLowerCase();
      return (
        type !== 'checkbox' &&
        type !== 'radio' &&
        type !== 'range' &&
        type !== 'button' &&
        type !== 'submit'
      );
    }
    return false;
  }, []);

  const recomputePages = useCallback((force = false) => {
    const currentBlocks = blocksRef.current;
    const form = formRef.current;
    const viewport = bodyViewportRef.current;
    const host = measureHostRef.current;
    if (!form || !viewport || !host || currentBlocks.length === 0) {
      setPages(buildStrictSections(currentBlocks));
      isLayoutReadyRef.current = true;
      setIsLayoutReady(true);
      return;
    }

    const settledWidth = resolveInspectorInnerContentWidth(form, viewport, measureWidthRef.current);
    const settledCeiling = resolveInspectorCeilingHeight(form, DEFAULT_MAX_BODY_BUDGET + 130);
    if (
      !force &&
      Math.abs(settledWidth - lastPackedDimsRef.current.width) <= 6 &&
      Math.abs(settledCeiling - lastPackedDimsRef.current.ceiling) <= 6
    ) {
      isLayoutReadyRef.current = true;
      setIsLayoutReady(true);
      return;
    }

    // Apply settled inner width directly before synchronous measurement to prevent frame-0 wrapping skew
    if (Math.abs(settledWidth - measureWidthRef.current) > 2) {
      measureWidthRef.current = settledWidth;
      host.style.width = `${settledWidth}px`;
      setMeasureWidth(settledWidth);
    }

    const isMobileSheet = Boolean(form.closest('[data-inspector-mode="sheet"]')) || (typeof window !== 'undefined' && window.innerWidth < 1024);
    const activeStackGap = isMobileSheet ? SALON_FORM_MOBILE_STACK_GAP_PX : SALON_FORM_STACK_GAP_PX;

    const availableBudget = computeInspectorBodyBudget({
      formEl: form,
      viewportEl: viewport,
      hostEl: host,
      bannerSelector: '[data-salon-paged-banner="true"]',
      fallbackBudget: DEFAULT_MAX_BODY_BUDGET,
      stackGapPx: activeStackGap,
      slackPx: 8,
    });

    const measuredEls = Array.from(
      host.querySelectorAll<HTMLElement>('[data-salon-paged-block]')
    );
    if (measuredEls.length !== currentBlocks.length) {
      setPages(buildStrictSections(currentBlocks));
      isLayoutReadyRef.current = true;
      setIsLayoutReady(true);
      return;
    }

    const heights = measuredEls.map((el) => el.offsetHeight || 52);
    const sections = buildStrictSections(currentBlocks);
    const nextPages: number[][] = sections.flatMap((sectionIndices) => {
      const sectionHeights = sectionIndices.map((idx) => heights[idx]);
      const packed = packPagedFormBlocks(sectionHeights, availableBudget, activeStackGap);
      return packed.map((localIdxs) => localIdxs.map((localIdx) => sectionIndices[localIdx]));
    });

    lastPackedDimsRef.current = { width: settledWidth, ceiling: settledCeiling };

    setPages((prev) => {
      if (
        prev.length === nextPages.length &&
        prev.every((p, idx) => p.length === nextPages[idx].length && p.every((v, j) => v === nextPages[idx][j]))
      ) {
        return prev;
      }
      return nextPages;
    });
    isLayoutReadyRef.current = true;
    setIsLayoutReady(true);
  }, []);

  useLayoutEffect(() => {
    let debounceTimer: number | null = null;
    let settleTimer: number | null = null;

    // Synchronous pre-pack before browser paint eliminates frame-0 overflow flashes
    recomputePages(true);

    // One verification pass after sibling KPI/drawer 200ms slide animations settle
    settleTimer = window.setTimeout(() => {
      if (isLayoutReadyRef.current && isKeyboardOrEditableFocused()) return;
      recomputePages(false);
    }, 260);

    const scheduleResizeRecompute = () => {
      if (isLayoutReadyRef.current && isKeyboardOrEditableFocused()) return;
      if (debounceTimer !== null) window.clearTimeout(debounceTimer);
      debounceTimer = window.setTimeout(() => {
        if (isLayoutReadyRef.current && isKeyboardOrEditableFocused()) return;
        recomputePages(false);
      }, 120);
    };

    const { inspectorRoot, workspaceRoot } = resolveInspectorBoundingElements(formRef.current);
    const sheetContentEl =
      inspectorRoot?.querySelector<HTMLElement>('[data-salon-sheet-content="true"]') ?? null;
    const observedSet = new Set<HTMLElement>();
    [
      inspectorRoot?.parentElement ?? null,
      workspaceRoot,
      sheetContentEl,
      inspectorRoot?.firstElementChild instanceof HTMLElement ? inspectorRoot.firstElementChild : null,
    ].forEach((el) => {
      if (el) observedSet.add(el);
    });

    const ro =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(scheduleResizeRecompute)
        : null;

    if (ro) {
      observedSet.forEach((el) => ro.observe(el));
    }
    window.addEventListener('resize', scheduleResizeRecompute);
    window.addEventListener('orientationchange', scheduleResizeRecompute);
    window.visualViewport?.addEventListener('resize', scheduleResizeRecompute);

    return () => {
      if (debounceTimer !== null) window.clearTimeout(debounceTimer);
      if (settleTimer !== null) window.clearTimeout(settleTimer);
      ro?.disconnect();
      window.removeEventListener('resize', scheduleResizeRecompute);
      window.removeEventListener('orientationchange', scheduleResizeRecompute);
      window.visualViewport?.removeEventListener('resize', scheduleResizeRecompute);
    };
  }, [recomputePages, isKeyboardOrEditableFocused, structureKey, resetKey]);

  const totalPages = Math.max(1, pages.length);
  const safePage = Math.min(pageIndex, totalPages - 1);

  useEffect(() => {
    onPageChange?.(safePage, totalPages);
  }, [safePage, totalPages, onPageChange]);

  const handleDismissValidation = useCallback(() => {
    setValidationError(null);
  }, []);

  const validateVisiblePage = useCallback((): boolean => {
    const active = activePageRef.current;
    if (!active) return true;
    const err = validateSalonFormContainer(active);
    if (err) {
      err.anchorEl?.focus({ preventScroll: true });
      setValidationError({ ...err });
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
  const submitHeightClass = /\b(?:min-h-|h-(?:\d+|\[))/.test(submitButtonClassName)
    ? ''
    : 'min-h-[44px] lg:min-h-0 h-auto lg:h-9';
  const activePageTitle = useMemo(() => {
    for (const idx of activeIndices) {
      if (blocks[idx]?.pageTitle) return blocks[idx].pageTitle;
    }
    return undefined;
  }, [activeIndices, blocks]);

  return (
    <form
      ref={formRef}
      noValidate
      onSubmit={handleFormSubmit}
      className="flex flex-col flex-initial w-full min-w-0 min-h-0 max-h-full relative"
    >
      {/* Hidden offscreen measuring host using settled drawer width */}
      <div
        ref={measureHostRef}
        aria-hidden="true"
        tabIndex={-1}
        style={{ width: measureWidth }}
        className="fixed -left-[9999px] top-0 pointer-events-none opacity-0 select-none flex flex-col gap-3 lg:gap-2 [&_.grid>*]:min-w-0"
      >
        {topBanner && <div data-salon-paged-banner="true">{topBanner}</div>}
        {blocks.map((block) => (
          <div key={`measure_${block.id}`} data-salon-paged-block={block.id} className="w-full min-w-0">
            {block.content}
          </div>
        ))}
      </div>

      {/* Active Page Viewport */}
      <div
        ref={bodyViewportRef}
        className={`flex-initial min-h-0 w-full min-w-0 overflow-y-auto overflow-x-hidden overscroll-contain scrollbar-none px-4 py-3.5 lg:px-3.5 lg:py-3 ${
          isLayoutReady ? 'opacity-100' : 'opacity-0'
        } ${bodyClassName}`}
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
              className="w-full min-w-0 space-y-3 lg:space-y-2 [&_.grid>*]:min-w-0"
            >
              {topBanner}
              {activeIndices.map((blockIdx) => {
                const blk = blocks[blockIdx];
                if (!blk) return null;
                return (
                  <div key={blk.id} data-salon-paged-block={blk.id} className="w-full min-w-0">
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
        className={`px-4 py-3 lg:py-2.5 sm:rounded-b-2xl border-t border-slate-200/80 dark:border-white/10 bg-white/60 dark:bg-transparent flex flex-wrap items-center justify-between gap-2 shrink-0 ${footerClassName}`}
      >
        <div className="min-w-0">
          {totalPages > 1 && (
            <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 tabular-nums select-none whitespace-normal break-words">
              Page {safePage + 1} of {totalPages}
              {activePageTitle ? ` · ${activePageTitle}` : ''}
            </span>
          )}
        </div>

        <div className="flex items-center justify-end gap-2 ml-auto shrink-0">
          {safePage === 0 ? (
            <button
              key="pager-cancel"
              type="button"
              onClick={onCancel}
              className={`${cancelButtonClassName} px-4 lg:px-3.5 rounded-xl text-xs font-semibold border border-slate-200 dark:border-white/[0.12] bg-white dark:bg-[#22242c] text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/[0.12] transition cursor-pointer`}
            >
              {cancelLabel}
            </button>
          ) : (
            <button
              key="pager-back"
              type="button"
              onClick={handlePrevPage}
              className="min-h-[44px] lg:min-h-0 h-auto lg:h-9 px-4 lg:px-3.5 rounded-xl text-xs font-semibold border border-slate-200 dark:border-white/[0.12] bg-white dark:bg-[#22242c] text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/[0.12] transition cursor-pointer inline-flex items-center gap-1"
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
              className={`${submitHeightClass} px-4 rounded-xl text-xs font-bold shadow-2xs transition cursor-pointer inline-flex items-center gap-1 ${submitButtonClassName}`.trim()}
            >
              <span>Next</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          ) : (
            <button
              key="pager-submit"
              type="submit"
              disabled={isSubmitting || submitDisabled}
              className={`${submitHeightClass} px-4 rounded-xl text-xs font-bold shadow-2xs transition cursor-pointer inline-flex items-center gap-1.5 disabled:opacity-50 ${submitButtonClassName}`.trim()}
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
        onDismiss={handleDismissValidation}
      />
    </form>
  );
};
