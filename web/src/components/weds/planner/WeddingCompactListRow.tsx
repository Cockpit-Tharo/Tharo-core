'use client';

import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';

const useIsoLayoutEffect = typeof window !== 'undefined' ? useLayoutEffect : useEffect;

/**
 * Renders metadata segments separated by crisp vertical pipes (`|`).
 * Automatically drops null, undefined, false, and blank strings so
 * dangling leading, trailing, or doubled separators can never appear.
 *
 * - Block usage (`div`/`p`): zero-JS `overflow-x-clip` + negative left gutter
 *   hides any leading `|` on wrapped lines while eliminating trailing `|` forever.
 * - Inline usage (`span`) or centered rows: attaches `|` to the left of each
 *   subsequent item and uses a `ResizeObserver` check to hide pipes on wrapped lines.
 */
export function WeddingMetaPipeRow({
  segments,
  className = '',
  pipeClassName = '',
  as: Tag = 'div',
}: {
  segments: Array<React.ReactNode | null | undefined | false>;
  className?: string;
  pipeClassName?: string;
  as?: 'div' | 'p' | 'span';
}) {
  const rootRef = useRef<HTMLElement | null>(null);
  const inlineRef = useRef<HTMLSpanElement | null>(null);
  const [detectedAlign, setDetectedAlign] = useState<'left' | 'center' | 'right'>(() => {
    if (className.includes('text-center') || className.includes('justify-center')) return 'center';
    if (className.includes('text-right') || className.includes('justify-end')) return 'right';
    return 'left';
  });

  const valid = segments.filter((seg) => {
    if (seg === null || seg === undefined || seg === false || seg === '') return false;
    if (typeof seg === 'string' && seg.trim() === '') return false;
    return true;
  });

  const isInline = Tag === 'span';
  const explicitCenter = className.includes('text-center') || className.includes('justify-center');
  const explicitRight = className.includes('text-right') || className.includes('justify-end');
  const resolvedAlign = explicitCenter ? 'center' : explicitRight ? 'right' : detectedAlign;
  const isCentered = resolvedAlign === 'center';
  const isRight = resolvedAlign === 'right';
  const needsJsPipeSync = (isInline || isCentered || isRight) && valid.length > 1;

  useIsoLayoutEffect(() => {
    const root = rootRef.current;
    if (!root || typeof getComputedStyle === 'undefined') return;
    const textAlign = getComputedStyle(root).textAlign;
    const nextAlign: 'left' | 'center' | 'right' =
      textAlign === 'center' ? 'center' : textAlign === 'right' || textAlign === 'end' ? 'right' : 'left';
    setDetectedAlign((prev) => (prev === nextAlign ? prev : nextAlign));
  }, [className]);

  useIsoLayoutEffect(() => {
    if (!needsJsPipeSync) return;
    const el = inlineRef.current;
    if (!el) return;

    const updatePipes = () => {
      const segs = Array.from(el.querySelectorAll<HTMLElement>(':scope > [data-pipe-seg="true"]'));
      if (segs.length <= 1) return;

      // Batch reset so layout wraps using real pipe widths first
      for (let i = 1; i < segs.length; i++) {
        const sep = segs[i].querySelector<HTMLElement>(':scope > [data-pipe-sep="true"]');
        if (sep) {
          sep.style.display = 'inline';
          sep.style.visibility = 'visible';
        }
      }

      const tops = segs.map((s) => s.getBoundingClientRect().top);
      const containerRight = el.getBoundingClientRect().right;

      for (let i = 1; i < segs.length; i++) {
        const sep = segs[i].querySelector<HTMLElement>(':scope > [data-pipe-sep="true"]');
        if (!sep) continue;
        const wrapped = tops[i] > tops[i - 1] + 4;
        if (!wrapped) continue;

        const prevRight = segs[i - 1].getBoundingClientRect().right;
        const textEl = segs[i].querySelector<HTMLElement>(':scope > [data-pipe-text="true"]');
        const textW = textEl ? textEl.getBoundingClientRect().width : 0;
        if (prevRight + textW + 2 > containerRight) {
          sep.style.display = 'none';
        } else {
          // Exact-boundary case: hide visually without pulling item onto previous line
          sep.style.visibility = 'hidden';
        }
      }
    };

    updatePipes();
    const obs = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(updatePipes) : null;
    obs?.observe(el);
    window.addEventListener('resize', updatePipes);
    return () => {
      obs?.disconnect();
      window.removeEventListener('resize', updatePipes);
    };
  }, [needsJsPipeSync, segments, resolvedAlign]);

  if (valid.length === 0) return null;

  // Zero-JS pure-CSS negative-gutter clip for left-aligned block rows
  if (!isInline && !isCentered && !isRight) {
    return (
      <Tag
        ref={rootRef as unknown as React.RefObject<never>}
        className={`min-w-0 overflow-x-clip leading-snug ${className}`}
      >
        <span className="flex flex-wrap items-baseline gap-y-0.5 -ml-[13px] min-w-0">
          {valid.map((seg, idx) => (
            <span
              key={idx}
              className="relative inline-flex items-baseline max-w-full min-w-0 pl-[13px]"
            >
              {idx > 0 && (
                <span
                  aria-hidden="true"
                  className={`absolute left-[5px] top-0 text-slate-300 dark:text-zinc-600 select-none font-normal pointer-events-none ${pipeClassName}`}
                >
                  |
                </span>
              )}
              <span className="min-w-0 whitespace-nowrap max-w-full truncate sm:whitespace-normal sm:break-words">
                {seg}
              </span>
            </span>
          ))}
        </span>
      </Tag>
    );
  }

  return (
    <Tag ref={rootRef as unknown as React.RefObject<never>} className={`min-w-0 leading-snug ${className}`}>
      <span
        ref={inlineRef}
        className={`inline-flex flex-wrap items-baseline gap-y-0.5 max-w-full min-w-0 ${
          isCentered ? 'justify-center' : isRight ? 'justify-end' : ''
        }`}
      >
        {valid.map((seg, idx) => (
          <span
            key={idx}
            data-pipe-seg="true"
            className="inline-flex items-baseline max-w-full min-w-0"
          >
            {idx > 0 && (
              <span
                data-pipe-sep="true"
                aria-hidden="true"
                className={`text-slate-300 dark:text-zinc-600 mx-1.5 select-none font-normal shrink-0 ${pipeClassName}`}
              >
                |
              </span>
            )}
            <span data-pipe-text="true" className="min-w-0 break-words">
              {seg}
            </span>
          </span>
        ))}
      </span>
    </Tag>
  );
}

export interface WeddingFoldedColumnEntry {
  key?: string;
  /** Exact column header label shown before the folded content (e.g. "Needs & Notes"). */
  columnLabel: string;
  /** Full, lossless content matching the hidden table column. */
  content: React.ReactNode;
  /** Must match the inverse of the column's `<th>`/`<td>` visibility class (e.g. `@[820px]:hidden`). */
  visibleWhenClass: string;
  className?: string;
  stopPropagation?: boolean;
}

/**
 * Renders hidden table columns inside an adjacent host column strictly when the
 * matching `@container` breakpoint hides the original column.
 * Every entry is dynamically prefixed with `{columnLabel}:` with zero data loss.
 */
export function WeddingFoldedColumnBlock({
  entries,
  className = '',
}: {
  entries: WeddingFoldedColumnEntry[];
  className?: string;
}) {
  const validEntries = entries.filter(
    (entry) =>
      entry.content !== null &&
      entry.content !== undefined &&
      entry.content !== false &&
      entry.content !== ''
  );

  if (validEntries.length === 0) return null;

  return (
    <div className={`space-y-0.5 ${className}`}>
      {validEntries.map((entry, idx) => (
        <div
          key={entry.key || `${entry.columnLabel}-${idx}`}
          onClick={entry.stopPropagation ? (e) => e.stopPropagation() : undefined}
          className={`${entry.visibleWhenClass} text-[11px] text-slate-600 dark:text-zinc-300 min-w-0 whitespace-normal break-words leading-snug ${
            entry.className || ''
          }`}
        >
          <span className="font-medium text-slate-700 dark:text-zinc-200 mr-1">
            {entry.columnLabel}:
          </span>
          <span className="inline align-baseline min-w-0 break-words">{entry.content}</span>
        </div>
      ))}
    </div>
  );
}

/**
 * Per-row expand state and automatic `> 3 lines` overflow map.
 */
export function useWeddingRowExpandState() {
  const [expandedRowKeys, setExpandedRowKeys] = useState<Set<string>>(() => new Set());
  const [canExpandMap, setCanExpandMap] = useState<Record<string, boolean>>({});

  const toggleRowExpand = useCallback((rowKey: string) => {
    setExpandedRowKeys((prev) => {
      const next = new Set(prev);
      if (next.has(rowKey)) next.delete(rowKey);
      else next.add(rowKey);
      return next;
    });
  }, []);

  const reportCanExpand = useCallback((rowKey: string, canExpand: boolean) => {
    setCanExpandMap((prev) => {
      if (Boolean(prev[rowKey]) === canExpand) return prev;
      return { ...prev, [rowKey]: canExpand };
    });
  }, []);

  const isRowExpanded = useCallback(
    (rowKey: string) => expandedRowKeys.has(rowKey),
    [expandedRowKeys]
  );

  const canRowExpand = useCallback(
    (rowKey: string) => Boolean(canExpandMap[rowKey]),
    [canExpandMap]
  );

  return {
    expandedRowKeys,
    canExpandMap,
    isRowExpanded,
    canRowExpand,
    toggleRowExpand,
    reportCanExpand,
  };
}

/**
 * Deterministic height-based 3-line clamp using a two-element wrapper.
 * Avoids CSS `line-clamp-3` (`display: -webkit-box`) which breaks on multi-`<div>`
 * and flex-col cell stacks.
 *
 * - Outer clip div applies `maxHeight: ${collapsedMaxPx}px` ONLY when collapsed and overflowing.
 * - Inner content div renders at true natural height so `scrollHeight` is always exact.
 */
export function WeddingExpandableCell({
  rowKey,
  expanded,
  onCanExpandChange,
  children,
  className = '',
  maxLines = 3,
}: {
  rowKey: string;
  expanded: boolean;
  onCanExpandChange: (rowKey: string, canExpand: boolean) => void;
  children: React.ReactNode;
  className?: string;
  maxLines?: 3 | 4;
}) {
  const outerRef = useRef<HTMLDivElement | null>(null);
  const contentRef = useRef<HTMLDivElement | null>(null);
  const [collapsedMaxPx, setCollapsedMaxPx] = useState<number>(maxLines === 4 ? 74 : 58);
  const [localCanExpand, setLocalCanExpand] = useState(false);

  useIsoLayoutEffect(() => {
    const outer = outerRef.current;
    const content = contentRef.current;
    if (!outer || !content) return;

    const evaluate = () => {
      const cs = typeof getComputedStyle !== 'undefined' ? getComputedStyle(content) : null;
      const fontSize = cs ? parseFloat(cs.fontSize) || 12 : 12;
      const rawLineHeight = cs ? parseFloat(cs.lineHeight) : NaN;
      const baseLineHeight = Number.isFinite(rawLineHeight) && rawLineHeight > 0
        ? rawLineHeight
        : fontSize * 1.375;
      const nextMaxPx = Math.ceil(baseLineHeight * maxLines + 6);

      setCollapsedMaxPx((prev) => (prev === nextMaxPx ? prev : nextMaxPx));

      if (expanded) {
        setLocalCanExpand(true);
        onCanExpandChange(rowKey, true);
        return;
      }

      const overflows = content.scrollHeight > nextMaxPx + 2;
      setLocalCanExpand((prev) => (prev === overflows ? prev : overflows));
      onCanExpandChange(rowKey, overflows);
    };

    evaluate();
    const rafId =
      typeof requestAnimationFrame !== 'undefined' ? requestAnimationFrame(evaluate) : 0;

    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', evaluate);
      return () => {
        if (rafId) cancelAnimationFrame(rafId);
        window.removeEventListener('resize', evaluate);
      };
    }

    const observer = new ResizeObserver(evaluate);
    observer.observe(outer);
    observer.observe(content);
    window.addEventListener('resize', evaluate);

    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      observer.disconnect();
      window.removeEventListener('resize', evaluate);
    };
  }, [rowKey, expanded, maxLines, onCanExpandChange, children]);

  const isClipped = !expanded && localCanExpand;

  return (
    <div
      ref={outerRef}
      style={{ maxHeight: isClipped ? `${collapsedMaxPx}px` : 'none' }}
      className={`min-w-0 overflow-hidden transition-[max-height] duration-150 ${className}`}
    >
      <div ref={contentRef} className="min-w-0">
        {children}
      </div>
    </div>
  );
}

/**
 * Subtle expand/collapse chevron button shown strictly when a row exceeds 3 lines
 * (or is currently expanded). Uses a pseudo-element hit area (`>= 32px`) without
 * inflating table row height.
 */
export function WeddingRowExpandButton({
  expanded,
  canExpand,
  onToggle,
  rowLabel,
  className = '',
}: {
  expanded: boolean;
  canExpand: boolean;
  onToggle: () => void;
  rowLabel?: string;
  className?: string;
}) {
  if (!canExpand && !expanded) return null;

  return (
    <button
      type="button"
      aria-expanded={expanded}
      aria-label={
        expanded
          ? `Collapse details${rowLabel ? ` for ${rowLabel}` : ''}`
          : `Expand details${rowLabel ? ` for ${rowLabel}` : ''}`
      }
      data-tahoe-tooltip={expanded ? 'Collapse row' : 'Expand full row'}
      onClick={(e) => {
        e.stopPropagation();
        onToggle();
      }}
      className={`tahoe-touch-target relative inline-flex items-center justify-center w-7 h-7 min-w-[28px] min-h-[28px] rounded-lg border border-slate-200/80 dark:border-white/12 bg-white/90 dark:bg-[#17181b] hover:bg-slate-100 dark:hover:bg-[#23252b] text-slate-500 hover:text-slate-900 dark:text-zinc-400 dark:hover:text-white transition-colors shrink-0 cursor-pointer before:content-[''] before:absolute before:-inset-1 ${className}`}
    >
      {expanded ? (
        <ChevronUp className="w-3.5 h-3.5" />
      ) : (
        <ChevronDown className="w-3.5 h-3.5" />
      )}
    </button>
  );
}
