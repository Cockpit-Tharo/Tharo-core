'use client';

import React from 'react';
import { X } from 'lucide-react';

interface SalonDrilldownFilterPillProps {
  label?: string | null;
  onClear: () => void;
}

export const SalonDrilldownFilterPill: React.FC<SalonDrilldownFilterPillProps> = ({
  label,
  onClear,
}) => {
  if (!label) return null;
  return (
    <div className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-xl bg-teal-50/90 dark:bg-teal-950/50 border border-teal-200/80 dark:border-teal-500/30 text-[11.5px] font-medium text-teal-900 dark:text-teal-200 shrink-0">
      <span className="whitespace-nowrap">Showing: {label}</span>
      <button
        type="button"
        onClick={onClear}
        aria-label={`Clear ${label} filter`}
        className="inline-flex items-center gap-0.5 pl-1 pr-0.5 py-0.5 rounded-lg text-teal-700 hover:text-teal-950 dark:text-teal-300 dark:hover:text-white hover:bg-teal-200/50 dark:hover:bg-teal-800/40 transition cursor-pointer font-semibold"
      >
        <span>Clear</span>
        <X className="w-3 h-3" />
      </button>
    </div>
  );
};
