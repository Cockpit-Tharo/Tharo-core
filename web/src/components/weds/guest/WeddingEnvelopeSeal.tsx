'use client';

import React, { useState } from 'react';
import { Sparkles } from 'lucide-react';
import { LocalePillSwitcher } from '../LocalePillSwitcher';

interface WeddingEnvelopeSealProps {
  partner1: string;
  partner2: string;
  venueCity: string;
  dateRangeLabel: string;
  recipientLine?: string;
  sacredCrest?: string;
  onOpen: () => void;
  showLocaleSwitch?: boolean;
  compact?: boolean;
}

/**
 * Interactive Tactile Wax-Seal Envelope Opener (inspired by luxury Indian stationery invites).
 * Uses active --wed-* CSS variables so it automatically harmonizes with all 9 Shaadi themes.
 */
export function WeddingEnvelopeSeal({
  partner1,
  partner2,
  venueCity,
  dateRangeLabel,
  recipientLine,
  sacredCrest,
  onOpen,
  showLocaleSwitch = true,
  compact = false,
}: WeddingEnvelopeSealProps) {
  const [opening, setOpening] = useState(false);

  const initials = `${(partner1 || 'A').trim()[0] || 'A'} · ${(partner2 || 'K').trim()[0] || 'K'}`.toUpperCase();

  const handleBreakSeal = () => {
    if (opening) return;
    setOpening(true);
    setTimeout(() => {
      onOpen();
    }, 360);
  };

  return (
    <div
      className={`w-full flex flex-col items-center justify-center transition-all duration-400 ${
        compact ? 'min-h-[430px] px-3 py-4' : 'min-h-[100dvh] px-4 py-8'
      } ${opening ? 'opacity-0 scale-[1.03]' : 'opacity-100 scale-100'}`}
      style={{
        backgroundColor: 'var(--wed-bg)',
        color: 'var(--wed-ink)',
        backgroundImage:
          'radial-gradient(circle at 25% 15%, color-mix(in srgb, var(--wed-accent) 18%, transparent), transparent 52%), radial-gradient(circle at 75% 85%, color-mix(in srgb, var(--wed-primary) 14%, transparent), transparent 52%)',
      }}
    >
      {showLocaleSwitch && !compact && (
        <div className="w-full max-w-md flex justify-end mb-4">
          <LocalePillSwitcher />
        </div>
      )}

      {/* Tactile Folded Stationery Envelope */}
      <button
        type="button"
        onClick={handleBreakSeal}
        aria-label={`Open wedding invitation for ${partner1} and ${partner2}`}
        className={`group relative w-full ${
          compact ? 'max-w-[260px] rounded-[24px] p-5' : 'max-w-md rounded-[30px] p-7 sm:p-9'
        } text-center border-2 shadow-2xl overflow-hidden cursor-pointer transition-transform duration-300 hover:-translate-y-0.5 active:scale-[0.99]`}
        style={{
          backgroundColor: 'var(--wed-surface)',
          borderColor: 'color-mix(in srgb, var(--wed-accent) 52%, transparent)',
          boxShadow:
            '0 28px 60px -18px rgba(15, 23, 42, 0.25), inset 0 1px 0 rgba(255, 255, 255, 0.65)',
        }}
      >
        {/* Envelope Diagonal Flap Geometry */}
        <svg
          aria-hidden="true"
          viewBox="0 0 400 130"
          className="pointer-events-none absolute top-0 inset-x-0 w-full h-auto opacity-30"
          preserveAspectRatio="none"
        >
          <path
            d="M0 0 L200 112 L400 0"
            fill="none"
            stroke="var(--wed-accent)"
            strokeWidth="1.6"
          />
        </svg>

        {/* Corner Heritage Filigree Flourishes */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute top-3 left-3 w-5 h-5 border-t-2 border-l-2 rounded-tl-md opacity-45"
          style={{ borderColor: 'var(--wed-accent)' }}
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute top-3 right-3 w-5 h-5 border-t-2 border-r-2 rounded-tr-md opacity-45"
          style={{ borderColor: 'var(--wed-accent)' }}
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute bottom-3 left-3 w-5 h-5 border-b-2 border-l-2 rounded-bl-md opacity-45"
          style={{ borderColor: 'var(--wed-accent)' }}
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute bottom-3 right-3 w-5 h-5 border-b-2 border-r-2 rounded-br-md opacity-45"
          style={{ borderColor: 'var(--wed-accent)' }}
        />

        <div className={`relative z-10 flex flex-col items-center ${compact ? 'gap-3' : 'gap-4'}`}>
          {sacredCrest && (
            <p
              className={`${
                compact ? 'text-[9px]' : 'text-[11px]'
              } font-semibold uppercase tracking-[0.2em]`}
              style={{ color: 'var(--wed-primary)' }}
            >
              {sacredCrest}
            </p>
          )}

          <p
            className={`${compact ? 'text-[10.5px]' : 'text-xs'} font-medium tracking-wide`}
            style={{ color: 'var(--wed-muted-ink)' }}
          >
            {recipientLine || 'A Private Family Invitation'}
          </p>

          <div>
            <h2
              className={`weds-editorial-heading font-semibold tracking-tight leading-tight ${
                compact ? 'text-xl' : 'text-3xl sm:text-4xl'
              }`}
            >
              {partner1} &amp; {partner2}
            </h2>
            <p
              className={`mt-1 font-medium weds-tabular ${compact ? 'text-[10.5px]' : 'text-xs'}`}
              style={{ color: 'var(--wed-muted-ink)' }}
            >
              {venueCity} · {dateRangeLabel}
            </p>
          </div>

          {/* Embossed Royal Wax Seal Medallion */}
          <div className="my-1 flex flex-col items-center gap-2">
            <div
              className={`relative flex items-center justify-center rounded-full transition-transform duration-300 group-hover:scale-105 ${
                compact ? 'w-16 h-16' : 'w-20 h-20'
              }`}
              style={{
                backgroundImage:
                  'radial-gradient(circle at 32% 28%, color-mix(in srgb, var(--wed-accent) 45%, var(--wed-primary)) 0%, var(--wed-primary) 64%, color-mix(in srgb, #000000 32%, var(--wed-primary)) 100%)',
                boxShadow:
                  '0 10px 24px -6px color-mix(in srgb, var(--wed-primary) 55%, transparent), inset 0 2px 4px rgba(255,255,255,0.45), inset 0 -4px 8px rgba(0,0,0,0.28)',
              }}
            >
              {/* Inner Stamped Seal Ring */}
              <div
                className={`rounded-full border border-white/40 flex items-center justify-center ${
                  compact ? 'w-12 h-12' : 'w-15 h-15'
                }`}
                style={{
                  boxShadow: 'inset 0 1px 3px rgba(0,0,0,0.28)',
                }}
              >
                <span
                  className={`weds-editorial-heading font-bold tracking-wider text-[color:var(--wed-bg)] ${
                    compact ? 'text-xs' : 'text-sm'
                  }`}
                >
                  {initials}
                </span>
              </div>
            </div>

            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 font-semibold shadow-xs ${
                compact ? 'text-[10.5px]' : 'text-xs'
              }`}
              style={{
                backgroundColor: 'var(--wed-bg)',
                color: 'var(--wed-primary)',
                border: '1px solid color-mix(in srgb, var(--wed-accent) 45%, transparent)',
              }}
            >
              <Sparkles className="w-3 h-3" />
              <span>Tap Seal to Open Invitation</span>
            </span>
          </div>
        </div>
      </button>
    </div>
  );
}
