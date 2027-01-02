'use client';

import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';

const useIsoLayoutEffect = typeof window !== 'undefined' ? useLayoutEffect : useEffect;

/**
 * Renders metadata segments separated by crisp vertical pipes (`|`).
 * Automatically drops null, undefined, false, and blank strings so
 * dangling leading, trailing, or doubled separators can never appear.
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
  const valid = segments.filter((seg) => {
    if (seg === null || seg === undefined || seg === false || seg === '') return false;
    if (typeof seg === 'string' && seg.trim() === '') return false;
    return true;
  });

  if (valid.length === 0) return null;

  return (
    <Tag className={`min-w-0 whitespace-normal break-words leading-snug ${className}`}>
      {valid.map((seg, idx) => (
        <React.Fragment key={idx}>
          {idx > 0 && (
            <span
              aria-hidden="true"
              className={`inline-block text-slate-300 dark:text-zinc-600 mx-1.5 select-none font-normal ${pipeClassName}`}
            >
              |
            </span>
          )}
          <span className="inline">{seg}</span>
        </React.Fragment>
      ))}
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
 * Clamps cell content to 3 lines when collapsed and dynamically measures
 * `scrollHeight > clientHeight + 1` via `ResizeObserver` so rows exceeding 3 lines
 * automatically enable the row expand chevron.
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
  const containerRef = useRef<HTMLDivElement | null>(null);
  const measureRef = useRef<HTMLDivElement | null>(null);

  useIsoLayoutEffect(() => {
    const outer = containerRef.current;
    const inner = measureRef.current;
    if (!outer || !inner) return;

    const evaluate = () => {
      if (expanded) {
        onCanExpandChange(rowKey, true);
        return;
      }
      const overflows = inner.scrollHeight > inner.clientHeight + 1;
      onCanExpandChange(rowKey, overflows);
    };

    evaluate();
    const rafId =
      typeof requestAnimationFrame !== 'undefined' ? requestAnimationFrame(evaluate) : 0;

    if (typeof ResizeObserver === 'undefined') {
      return () => {
        if (rafId) cancelAnimationFrame(rafId);
      };
    }

    const observer = new ResizeObserver(evaluate);
    observer.observe(outer);
    observer.observe(inner);

    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      observer.disconnect();
    };
  }, [rowKey, expanded, onCanExpandChange, children]);

  const clampClass = expanded ? '' : maxLines === 4 ? 'line-clamp-4' : 'line-clamp-3';

  return (
    <div ref={containerRef} className={`min-w-0 overflow-hidden ${className}`}>
      <div
        ref={measureRef}
        className={`min-w-0 ${clampClass} ${expanded ? 'overflow-visible' : 'overflow-hidden'}`}
      >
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
