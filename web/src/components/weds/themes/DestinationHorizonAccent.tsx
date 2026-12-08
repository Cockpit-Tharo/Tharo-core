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
 * Lightweight (< 2 KB) inline SVG horizon & destination badge driven by `venueCity` + `venueSetting`.
 */
export function DestinationHorizonAccent({
  venueCity,
  venueSetting = 'city_banquet',
  compact = false,
}: DestinationHorizonAccentProps) {
  return (
    <div className={`flex flex-col items-center ${compact ? 'gap-1' : 'gap-1.5'} text-[color:var(--wed-accent)]`}>
      <svg
        aria-hidden="true"
        viewBox="0 0 260 36"
        className={compact ? 'w-40 h-5 opacity-75' : 'w-52 sm:w-64 h-7 opacity-80'}
        fill="none"
      >
        {venueSetting === 'palace_fort' && (
          <>
            <path
              d="M12 31 H248 M42 31 V20 L52 14 L62 20 V31 M98 31 V16 C106 8, 122 5, 130 3 C138 5, 154 8, 162 16 V31 M198 31 V20 L208 14 L218 20 V31"
              stroke="currentColor"
              strokeWidth="1.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <circle cx="130" cy="19" r="3" fill="currentColor" opacity="0.65" />
          </>
        )}
        {venueSetting === 'beach_resort' && (
          <>
            <circle cx="130" cy="18" r="8" stroke="currentColor" strokeWidth="1.2" />
            <path
              d="M18 28 Q52 22 86 28 T154 28 T242 28 M42 33 Q82 28 130 33 T218 33"
              stroke="currentColor"
              strokeWidth="1.2"
              strokeLinecap="round"
            />
            <path d="M130 5 V8 M116 10 L119 12 M144 10 L141 12" stroke="currentColor" strokeWidth="1.1" strokeLinecap="round" />
          </>
        )}
        {venueSetting === 'hills_garden' && (
          <>
            <path
              d="M14 31 L66 11 L108 24 L148 7 L196 25 L246 31"
              stroke="currentColor"
              strokeWidth="1.25"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path
              d="M36 31 C68 23, 102 23, 130 31 C160 23, 194 23, 224 31"
              stroke="currentColor"
              strokeWidth="0.9"
              opacity="0.6"
            />
          </>
        )}
        {venueSetting === 'temple_heritage' && (
          <>
            <path
              d="M18 31 H242 M92 31 L102 24 H158 L168 31 M106 24 L114 17 H146 L154 24 M118 17 L124 10 H136 L142 17 M130 4 V10"
              stroke="currentColor"
              strokeWidth="1.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <circle cx="72" cy="24" r="2.2" fill="currentColor" opacity="0.7" />
            <circle cx="188" cy="24" r="2.2" fill="currentColor" opacity="0.7" />
          </>
        )}
        {venueSetting === 'city_banquet' && (
          <>
            <path
              d="M20 31 H240 M76 31 V16 C76 10, 96 10, 96 16 V31 M114 31 V11 C114 5, 146 5, 146 11 V31 M164 31 V16 C164 10, 184 10, 184 16 V31"
              stroke="currentColor"
              strokeWidth="1.2"
              strokeLinecap="round"
            />
            <circle cx="130" cy="18" r="2.4" fill="currentColor" opacity="0.7" />
          </>
        )}
      </svg>
      <p className="text-[11px] font-semibold tracking-[0.16em] uppercase text-[color:var(--wed-muted-ink)]">
        {venueCity} · {SETTING_LABELS[venueSetting] || SETTING_LABELS.city_banquet}
      </p>
    </div>
  );
}
