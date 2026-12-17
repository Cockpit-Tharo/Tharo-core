'use client';

import React from 'react';
import { useWeddingLocale } from './WeddingLocaleProvider';

/**
 * Compact 2–3 pill language/tone switcher strictly scoped to `wedding.enabledLocales`.
 * Never dumps 9 languages onto an elder's phone screen.
 */
export function LocalePillSwitcher({ className = '' }: { className?: string }) {
  const { activeLocale, enabledPills, setActiveLocale } = useWeddingLocale();

  if (enabledPills.length <= 1) return null;

  return (
    <div
      role="group"
      aria-label="Language and tone"
      className={`inline-flex items-center gap-1 rounded-full p-1 border border-[color:var(--wed-accent)]/30 bg-[color:var(--wed-surface)]/90 ${className}`}
    >
      {enabledPills.map((pill) => {
        const isActive = pill.code === activeLocale;
        return (
          <button
            key={pill.code}
            type="button"
            onClick={() => setActiveLocale(pill.code)}
            className={`min-h-[32px] px-3 py-1 rounded-full text-xs sm:text-sm font-medium transition-colors cursor-pointer ${
              isActive
                ? 'bg-[color:var(--wed-primary)] text-[color:var(--wed-primary-ink)] shadow-xs'
                : 'text-[color:var(--wed-ink)]/80 hover:text-[color:var(--wed-ink)]'
            }`}
          >
            {pill.label}
          </button>
        );
      })}
    </div>
  );
}
