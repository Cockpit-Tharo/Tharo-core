'use client';

import React from 'react';
import type { WeddingVenueSetting } from '@/weds/lib/themeEngine';

interface DestinationHorizonAccentProps {
  venueCity: string;
  venueSetting?: WeddingVenueSetting;
  compact?: boolean;
}

const SETTING_LABELS: Record<WeddingVenueSetting, string> = {
  palace_fort: 'Palace & Fort Celebration',
  beach_resort: 'Coastal Destination',
  hills_garden: 'Hills & Garden Retreat',
  temple_heritage: 'Heritage Celebration',
  city_banquet: 'City Grand Celebration',
};

/**
 * Refined typographic destination divider & venue setting stamp driven by `venueCity` + `venueSetting`.
 */
export function DestinationHorizonAccent({
  venueCity,
  venueSetting = 'city_banquet',
  compact = false,
}: DestinationHorizonAccentProps) {
  return (
    <div className={`flex flex-col items-center ${compact ? 'gap-1' : 'gap-1.5'} text-[color:var(--wed-accent)]`}>
      <div
        aria-hidden="true"
        className={`flex items-center justify-center gap-2 ${compact ? 'w-32' : 'w-48 sm:w-56'} opacity-75`}
      >
        <span className="h-px flex-1 bg-gradient-to-r from-transparent via-current to-current" />
        <span className="w-1.5 h-1.5 rotate-45 bg-current shrink-0" />
        <span className="h-px flex-1 bg-gradient-to-l from-transparent via-current to-current" />
      </div>
      <p className="text-[11px] font-semibold tracking-[0.16em] uppercase text-[color:var(--wed-muted-ink)]">
        {venueCity} · {SETTING_LABELS[venueSetting] || SETTING_LABELS.city_banquet}
      </p>
    </div>
  );
}
