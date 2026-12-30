'use client';

import React from 'react';
import { Sparkles } from 'lucide-react';
import { InviteHeroImageDeck } from '../shared/InviteHeroImageDeck';
import type { InviteHeroSlidePayload } from './guestHeroTypes';

interface GuestImageDeckHeroProps {
  slides: InviteHeroSlidePayload[];
  coupleLabel: string;
  dateRangeLabel: string;
  venueCity?: string;
  sacredCrest?: string;
  greetingLine?: string;
  topBarSlot?: React.ReactNode;
  children?: React.ReactNode;
  onMediaError?: () => void;
}

/**
 * Additive Canva / Portrait PDF Swipe Deck Hero (`Slice H4`):
 * Mounts strictly BEFORE frozen theme renderers when `heroMode === 'image_carousel'`.
 */
export const GuestImageDeckHero: React.FC<GuestImageDeckHeroProps> = ({
  slides,
  coupleLabel,
  dateRangeLabel,
  venueCity,
  sacredCrest,
  greetingLine,
  topBarSlot,
  children,
  onMediaError,
}) => {
  return (
    <div className="min-h-[100dvh] weds-paper-canvas text-[color:var(--wed-ink)] px-3.5 sm:px-6 pt-3 pb-10">
      <div className="max-w-3xl mx-auto space-y-5">
        {topBarSlot}

        <section className="weds-ornamental-card rounded-[28px] p-4 sm:p-6 space-y-5 overflow-hidden">
          <div className="text-center space-y-1.5">
            {sacredCrest && (
              <p className="text-[11px] font-medium tracking-[0.18em] uppercase text-[color:var(--wed-accent)] inline-flex items-center justify-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 shrink-0" />
                <span>{sacredCrest}</span>
              </p>
            )}
            <h1 className="weds-editorial-heading text-3xl sm:text-4xl font-semibold tracking-tight leading-tight text-[color:var(--wed-ink)]">
              {coupleLabel}
            </h1>
            <p className="text-xs sm:text-sm text-[color:var(--wed-muted-ink)]">
              {[dateRangeLabel, venueCity].filter(Boolean).join(' · ')}
            </p>
            {greetingLine && (
              <p className="text-xs sm:text-sm text-[color:var(--wed-ink)]/85 max-w-lg mx-auto pt-0.5">
                {greetingLine}
              </p>
            )}
          </div>

          <div
            onError={() => onMediaError?.()}
            className="mx-auto w-full max-w-sm rounded-[22px] overflow-hidden shadow-lg border border-[color:var(--wed-accent)]/25"
          >
            <InviteHeroImageDeck
              slides={slides.map((s) => ({
                id: s.id,
                url: s.url,
                altText: s.altText,
                scope: s.scope,
              }))}
            />
          </div>

          {children}
        </section>
      </div>
    </div>
  );
};
