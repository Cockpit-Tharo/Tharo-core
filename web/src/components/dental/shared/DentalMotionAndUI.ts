'use client';

import { useEffect } from 'react';

export const INSPECTOR_SPRING = {
  type: 'spring' as const,
  stiffness: 440,
  damping: 38,
  mass: 0.85
};

export const SHEET_SPRING = {
  type: 'spring' as const,
  stiffness: 420,
  damping: 34,
  mass: 0.85
};

export const POPOVER_SPRING = {
  type: 'spring' as const,
  stiffness: 460,
  damping: 38,
  mass: 0.8
};

export const TAB_SPRING = {
  type: 'spring' as const,
  stiffness: 500,
  damping: 36
};

export const DENTAL_INPUT_CLASS =
  'w-full px-3 py-2 rounded-xl border border-slate-200/90 dark:border-white/12 bg-slate-50/90 dark:bg-[#24242B] text-xs text-slate-900 dark:text-zinc-100 placeholder:text-slate-400 dark:placeholder:text-zinc-500 focus:outline-none transition-[border-color,box-shadow]';

export const DENTAL_CHECKBOX_CLASS =
  'w-4 h-4 rounded border-slate-300 dark:border-white/20 accent-slate-900 dark:accent-zinc-100 cursor-pointer focus:outline-none';

export const DENTAL_ROW_CTA_CLASS =
  'px-2.5 py-1 rounded-lg border border-slate-200/90 dark:border-white/12 bg-slate-100/90 dark:bg-white/10 hover:bg-slate-200/80 dark:hover:bg-white/15 text-slate-800 dark:text-zinc-100 text-[11px] font-semibold whitespace-nowrap shrink-0 inline-flex items-center gap-1 transition-colors cursor-pointer';

/**
 * Escapes CSV cell values per RFC 4180 and triggers a browser file download.
 */
export function downloadCsvFile(
  filename: string,
  headers: string[],
  rows: Array<Array<string | number | boolean | null | undefined>>
): void {
  const escapeCell = (val: string | number | boolean | null | undefined): string => {
    if (val === null || val === undefined) return '';
    const str = String(val);
    if (str.includes('"') || str.includes(',') || str.includes('\n') || str.includes('\r')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const lines = [
    headers.map(escapeCell).join(','),
    ...rows.map((row) => row.map(escapeCell).join(','))
  ];
  const csvContent = `\uFEFF${lines.join('\r\n')}`;
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename.endsWith('.csv') ? filename : `${filename}.csv`;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}

/**
 * Closes the topmost active overlay when the user presses Escape.
 */
export function useEscapeKey(onEscape: () => void, isActive: boolean): void {
  useEffect(() => {
    if (!isActive) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onEscape();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onEscape, isActive]);
}

/**
 * Triggers isolated window printing for elements marked with `.dental-print-sheet`.
 */
export function printDentalDocument(): void {
  if (typeof document === 'undefined' || typeof window === 'undefined') return;
  document.body.classList.add('dental-printing');
  const cleanup = () => {
    document.body.classList.remove('dental-printing');
    window.removeEventListener('afterprint', cleanup);
  };
  window.addEventListener('afterprint', cleanup);
  window.print();
  window.setTimeout(cleanup, 1200);
}
