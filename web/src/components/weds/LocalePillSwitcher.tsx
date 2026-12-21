'use client';

import React from 'react';
import { Globe } from 'lucide-react';
import { useWeddingLocale } from './WeddingLocaleProvider';

function getCompactMobileBadge(code: string, label: string): string {
  const normalized = code.toLowerCase();
  if (normalized === 'hi') return 'हिं';
  if (normalized === 'en') return 'EN';
  if (normalized === 'marwari_en') return 'MAR';
  if (normalized === 'jain_en') return 'JAI';
  if (normalized === 'gujarati_en') return 'GUJ';
  if (normalized === 'punjabi_en') return 'PUN';
  if (normalized.endsWith('_en')) return label.slice(0, 3).toUpperCase();
  if (normalized === 'gu') return 'ગુ';
  if (normalized === 'mr') return 'म';
  if (normalized === 'bn') return 'বা';
  if (normalized === 'ta') return 'த';
  if (normalized === 'te') return 'తె';
  if (normalized === 'kn') return 'ಕ';
  if (normalized === 'ml') return 'മ';
  return label.slice(0, 3);
}

/**
 * Compact 2–3 pill language/tone switcher strictly scoped to `wedding.enabledLocales`.
 * Mobile (`< sm`) uses a single >= 44px tap-to-cycle pill showing the target language
 * so consumer headers never wrap; Tablet/Desktop (`sm+`) renders the segmented control.
 */
export function LocalePillSwitcher({ className = '' }: { className?: string }) {
  const { activeLocale, enabledPills, setActiveLocale } = useWeddingLocale();

  if (enabledPills.length <= 1) return null;

  const activeIndex = Math.max(
    0,
    enabledPills.findIndex((p) => p.code === activeLocale)
  );
  const nextPill = enabledPills[(activeIndex + 1) % enabledPills.length];
  const compactBadge = getCompactMobileBadge(nextPill.code, nextPill.label);

  return (
    <div className={`inline-flex items-center ${className}`}>
      {/* Mobile (< sm): Single-tap >= 44px compact switcher */}
      <button
        type="button"
        onClick={() => setActiveLocale(nextPill.code)}
        aria-label={`Switch language to ${nextPill.label}`}
        title={nextPill.label}
        className="sm:hidden min-h-[44px] min-w-[44px] px-3 rounded-full border border-[color:var(--wed-accent)]/35 bg-[color:var(--wed-surface)]/95 text-[color:var(--wed-ink)] text-xs font-semibold inline-flex items-center justify-center gap-1.5 shadow-xs cursor-pointer transition-colors hover:bg-[color:var(--wed-accent)]/15"
      >
        <Globe className="w-3.5 h-3.5 text-[color:var(--wed-accent)] shrink-0" aria-hidden="true" />
        <span>{compactBadge}</span>
      </button>

      {/* Tablet & Desktop (sm+): Segmented pill switcher */}
      <div
        role="group"
        aria-label="Language and tone"
        className="hidden sm:inline-flex items-center gap-1 rounded-full p-1 border border-[color:var(--wed-accent)]/30 bg-[color:var(--wed-surface)]/90"
      >
        {enabledPills.map((pill) => {
          const isActive = pill.code === activeLocale;
          return (
            <button
              key={pill.code}
              type="button"
              onClick={() => setActiveLocale(pill.code)}
              aria-pressed={isActive}
              className={`min-h-[44px] px-3.5 py-1.5 rounded-full text-xs sm:text-sm font-medium transition-colors cursor-pointer ${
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
    </div>
  );
}
