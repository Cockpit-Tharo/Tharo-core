'use client';

import React from 'react';
import { CalendarPlus, Check, ExternalLink, MapPin } from 'lucide-react';
import { ROYAL_HAVELI_ASSETS } from './assets';
import { ARCH_DEFAULT, ARCH_LONG, archTravel, sectionHeightDvh } from './archTimeline';
import { ArchFrame } from './ArchFrame';
import type { PlainCeremonyVibe, RoyalHaveliCeremonyItem } from './RoyalHaveliAdapter';
import { SafeHeritageImage } from './SafeHeritageImage';

interface PlainHeritageCeremonySectionProps {
  id: string;
  vibe: PlainCeremonyVibe;
  chapterTag: string;
  ceremony: RoyalHaveliCeremonyItem;
  isVerified: boolean;
  isPreviewTemplate?: boolean;
  photoSlots: Array<{ mediaIdx: number; src: string; caption: string; fallbackSrc: string }>;
  onRsvpClick: () => void;
  onPhotoClick?: (mediaIdx: number) => void;
  onCalendarClick?: () => void;
}

const VIBE_STYLES: Record<
  PlainCeremonyVibe,
  {
    stageBg: string;
    backdropImg: string;
    scrimBg: string;
    tagColor: string;
    ctaClass: string;
    badgeBg: string;
  }
> = {
  mehndi: {
    stageBg: '#FAF6EE',
    backdropImg: ROYAL_HAVELI_ASSETS.posters.aanganDesktop,
    scrimBg: 'linear-gradient(180deg, rgba(246,251,247,0.88) 0%, rgba(232,243,235,0.94) 100%)',
    tagColor: '#1B5E43',
    ctaClass: 'bg-[#1B5E43] hover:bg-[#144732] text-[#FFFDF7]',
    badgeBg: 'bg-[#ECF5EF] border-[#1B5E43]/30 text-[#1B5E43]',
  },
  myra: {
    stageBg: '#FAF6EE',
    backdropImg: ROYAL_HAVELI_ASSETS.backdrops.baraat,
    scrimBg: 'linear-gradient(180deg, rgba(254,248,239,0.9) 0%, rgba(248,236,216,0.94) 100%)',
    tagColor: '#9A3412',
    ctaClass: 'bg-[#9A3412] hover:bg-[#7C2D12] text-[#FFFDF7]',
    badgeBg: 'bg-[#FEF5EA] border-[#C69749]/45 text-[#7C2D12]',
  },
  reception: {
    stageBg: '#FAF6EE',
    backdropImg: ROYAL_HAVELI_ASSETS.posters.sangeetDesktop,
    scrimBg: 'linear-gradient(180deg, rgba(248,242,232,0.86) 0%, rgba(239,230,214,0.94) 100%)',
    tagColor: '#8B1E24',
    ctaClass: 'bg-[#8B1E24] hover:bg-[#70161B] text-[#FFFDF7]',
    badgeBg: 'bg-[#FBF7EE] border-[#C69749]/50 text-[#3A2416]',
  },
  default: {
    stageBg: '#FAF6EE',
    backdropImg: ROYAL_HAVELI_ASSETS.posters.aanganDesktop,
    scrimBg: 'linear-gradient(180deg, rgba(255,253,249,0.88) 0%, rgba(247,240,226,0.94) 100%)',
    tagColor: '#8B1E24',
    ctaClass: 'bg-[#8B1E24] hover:bg-[#70161B] text-[#FFFDF7]',
    badgeBg: 'bg-[#F9F7F2] border-[#C69749]/45 text-[#3C2F2F]',
  },
};

/**
 * Reusable Plain Heritage Ceremony Section (`Mehndi`, `Myra / Bhaat`, `Reception`, or Custom Function).
 * Uses `ArchFrame` (`107.5dvh` + `jarokha-void.png`) and `buildPlainArchTimeline`:
 * - Zero bottom beige/navy strip, zero scallop bleed, zero double-text ghosting.
 * - Stage C stays rock-steady (`y: 0`) for 100dvh (`120dvh` on Mehndi/Reception) with a 3-photo strip.
 * - `myra` / `default` reuse the hanging `silk-scroll.webp` as Stage C's signature frame.
 */
export function PlainHeritageCeremonySection({
  id,
  vibe,
  chapterTag,
  ceremony,
  isVerified,
  isPreviewTemplate = false,
  photoSlots,
  onRsvpClick,
  onPhotoClick,
  onCalendarClick,
}: PlainHeritageCeremonySectionProps) {
  const palette = VIBE_STYLES[vibe];
  const isLongHold = vibe === 'mehndi' || vibe === 'reception';
  const spec = isLongHold ? ARCH_LONG : ARCH_DEFAULT;

  const isAttending = isVerified && ceremony.householdStatus === 'attending';

  const rsvpButtonText = !isVerified
    ? 'RSVP'
    : isAttending
      ? `Attending (${Math.max(1, ceremony.attendingCount)} ${ceremony.attendingCount === 1 ? 'Guest' : 'Guests'})`
      : ceremony.householdStatus === 'declined'
        ? 'Unable to Attend · Update'
        : `Confirm ${ceremony.title} RSVP`;

  const stageATeaser = (
    <div className="w-full flex flex-col items-center justify-center gap-2 px-1">
      <p
        className="rh-font-display text-[9px] sm:text-[10px] tracking-[0.16em] uppercase font-bold leading-snug"
        style={{ color: palette.tagColor }}
      >
        {chapterTag}
      </p>
      <h2 className="rh-font-serif text-[1.35rem] sm:text-[1.65rem] font-semibold text-[#2E1402] leading-tight">
        {ceremony.title}
      </h2>
      <p className="text-[10px] sm:text-xs font-semibold text-[#5E4229] weds-tabular">
        {ceremony.dateLabel}
      </p>
      {photoSlots[0] && (
        <div className="w-[82px] h-[94px] sm:w-[98px] sm:h-[112px] rounded-t-full rounded-b-lg overflow-hidden border border-[#C69749]/60 shadow-sm mt-0.5">
          <SafeHeritageImage
            src={photoSlots[0].src}
            fallbackSrc={photoSlots[0].fallbackSrc}
            alt={photoSlots[0].caption}
          />
        </div>
      )}
    </div>
  );

  return (
    <section
      id={id}
      data-rh-plain-chapter
      data-rh-hold-variant={isLongHold ? 'long' : 'default'}
      className="relative w-full overflow-x-clip"
      style={{ height: sectionHeightDvh(archTravel(spec)), backgroundColor: palette.stageBg }}
    >
      <div className="rh-sticky-stage sticky top-0 w-full h-[100lvh] overflow-hidden flex items-center justify-center">
        {/* Desktop Blurred Wing Backdrop */}
        <div aria-hidden="true" className="hidden md:block absolute inset-0 overflow-hidden">
          <img
            src={palette.backdropImg}
            alt=""
            className="w-full h-full object-cover scale-110 blur-xl opacity-50"
          />
          <div className="absolute inset-0" style={{ background: palette.scrimBg }} />
        </div>

        {/* Centered 9:16 Theater Stage */}
        <div
          className="relative z-10 w-full h-[100lvh] md:max-w-[540px] md:border-x md:border-[#C69749]/45 md:shadow-[0_0_90px_rgba(18,12,8,0.36)] overflow-hidden"
          style={{ backgroundColor: palette.stageBg }}
        >
          {/* Full-screen clean Stage C parchment backdrop (replaces jarokha-void smoothly on zoom) */}
          <div
            data-rh-stage-c-bg
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 z-10 opacity-0"
          >
            <img
              src={palette.backdropImg}
              alt=""
              className="w-full h-full object-cover opacity-22"
            />
            <div className="absolute inset-0" style={{ background: palette.scrimBg }} />
          </div>

          {/* Shared `107.5dvh` Arch Frame & Exact Scalloped Void (`z-30` pillars on top of Stage A) */}
          <ArchFrame useIvoryVoid stageAContent={stageATeaser} />

          {/* Stage C — Pinned Centered Heritage Frame (`silk_scroll` or carved warm cotton-paper `arch`) */}
          <div className="absolute inset-x-0 top-0 h-[100svh] z-20 flex items-center justify-center px-4 sm:px-6 pt-16 pb-20 pointer-events-none">
            <div
              data-rh-stage-c-card
              data-rh-petal-safe
              className={
                ceremony.layoutStyle === 'arch'
                  ? 'pointer-events-auto relative w-full max-w-[385px] max-h-[calc(100svh-8.5rem)] mx-auto flex flex-col items-center justify-center text-center gap-1.5 rounded-t-[190px] rounded-b-[26px] bg-[#FCF8F0]/97 border border-[#C69749]/65 ring-1 ring-inset ring-[#C69749]/25 shadow-[0_24px_60px_-16px_rgba(46,20,2,0.42)] px-6 pt-12 pb-6 overflow-y-auto opacity-0'
                  : 'pointer-events-auto relative aspect-[749/1200] h-full max-h-[calc(100svh-8.5rem)] w-auto max-w-[385px] mx-auto flex items-center justify-center opacity-0'
              }
            >
              {ceremony.layoutStyle !== 'arch' && (
                <img
                  src={ROYAL_HAVELI_ASSETS.props.silkScroll}
                  alt="Heirloom silk invitation scroll"
                  decoding="async"
                  className="w-full h-full object-contain md:drop-shadow-[0_22px_44px_rgba(46,20,2,0.34)] select-none"
                />
              )}
              <div
                className={
                  ceremony.layoutStyle === 'arch'
                    ? 'w-full flex flex-col items-center justify-center text-center gap-1.5'
                    : 'absolute inset-x-[21%] top-[16.5%] bottom-[16.5%] flex flex-col items-center justify-center text-center gap-1.5 overflow-hidden'
                }
              >
                <p
                  className="rh-font-display text-[8px] sm:text-[9px] tracking-[0.13em] uppercase font-bold leading-tight"
                  style={{ color: palette.tagColor }}
                >
                  {chapterTag}
                </p>
                <h3 className="rh-font-script text-[1.95rem] sm:text-[2.25rem] font-normal text-[#2E1402] leading-[1.08]">
                  {ceremony.title}
                </h3>
                {ceremony.poeticSubtitle && (
                  <p className="rh-font-serif italic text-[11px] text-[#6B4E4F] leading-snug max-w-[260px]">
                    {ceremony.poeticSubtitle}
                  </p>
                )}
                <p className="text-[10.5px] sm:text-xs font-semibold text-[#3C2F2F] weds-tabular">
                  {ceremony.dateLabel} · {ceremony.timeLabel}
                </p>
                {Array.isArray(ceremony.subRituals) && ceremony.subRituals.length > 0 && (
                  <div className="flex flex-wrap items-center justify-center gap-1">
                    {ceremony.subRituals.slice(0, 4).map((sr, i) => (
                      <span
                        key={`${sr.label}-${i}`}
                        className="px-2 py-0.5 rounded-full bg-[#F9F7F2]/90 border border-[#C69749]/40 text-[9.5px] font-medium text-[#5E4229] weds-tabular"
                      >
                        {sr.label} · {sr.time}
                      </span>
                    ))}
                  </div>
                )}
                <p className="text-[10.5px] text-[#5E4229] font-medium inline-flex items-center justify-center gap-1 max-w-full">
                  <MapPin strokeWidth={1.5} className="w-3 h-3 text-[#8B1E24] shrink-0" />
                  <span className="truncate">{ceremony.venueName}</span>
                </p>
                {ceremony.fullAddress && (
                  <p className="text-[9.5px] text-[#6B4E4F] line-clamp-1 max-w-[250px]">
                    {ceremony.fullAddress}
                  </p>
                )}

                <div
                  className={`inline-flex flex-wrap items-center justify-center gap-1 px-2.5 py-0.5 rounded-full border text-[10px] font-medium ${palette.badgeBg}`}
                >
                  <span className="line-clamp-1">{ceremony.dressCode}</span>
                  {ceremony.dressSwatches.slice(0, 3).map((sw) => (
                    <span
                      key={sw.label}
                      title={sw.label}
                      className="w-2.5 h-2.5 rounded-full border border-black/15 shrink-0"
                      style={{ backgroundColor: sw.hex }}
                    />
                  ))}
                </div>

                {photoSlots.length > 0 && (
                  <div className="grid grid-cols-3 gap-1.5 w-full pt-0.5">
                    {photoSlots.slice(0, 3).map((slot) => (
                      <button
                        key={slot.caption}
                        type="button"
                        onClick={() => onPhotoClick?.(slot.mediaIdx)}
                        className="group relative aspect-square rounded-lg overflow-hidden border border-[#C69749]/45 bg-[#F5EFE2] cursor-pointer shadow-xs"
                      >
                        <SafeHeritageImage
                          src={slot.src}
                          fallbackSrc={slot.fallbackSrc}
                          alt={slot.caption}
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                        />
                      </button>
                    ))}
                  </div>
                )}

                {ceremony.programNotes && (
                  <p className="text-[10px] text-[#6B4E4F] leading-snug line-clamp-2 max-w-[260px]">
                    {ceremony.programNotes}
                  </p>
                )}
                {ceremony.hostContact && (ceremony.hostContact.name || ceremony.hostContact.phone) && (
                  <p className="text-[9.5px] font-semibold tracking-wide text-[#8B1E24] weds-tabular">
                    RSVP: {[ceremony.hostContact.name, ceremony.hostContact.phone].filter(Boolean).join(' · ')}
                  </p>
                )}

                <div className="pt-0.5 flex flex-wrap items-center justify-center gap-1.5">
                  <button
                    type="button"
                    onClick={onRsvpClick}
                    className={`min-h-[38px] px-4 rounded-full text-[11px] font-semibold shadow-sm transition-colors cursor-pointer inline-flex items-center justify-center gap-1.5 ${palette.ctaClass}`}
                  >
                    {isAttending && <Check strokeWidth={1.5} className="w-3.5 h-3.5 shrink-0" />}
                    <span>{rsvpButtonText}</span>
                  </button>
                  {!isPreviewTemplate && (
                    <a
                      href={ceremony.venueMapUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="min-h-[38px] px-3 rounded-full bg-[#F9F7F2] border border-[#C69749]/50 text-[#2E1402] text-[11px] font-semibold inline-flex items-center gap-1"
                    >
                      <ExternalLink strokeWidth={1.5} className="w-3 h-3 text-[#8B1E24]" />
                      <span>Map</span>
                    </a>
                  )}
                  {onCalendarClick && (
                    <button
                      type="button"
                      onClick={onCalendarClick}
                      className="min-h-[38px] px-3 rounded-full bg-[#F9F7F2] border border-[#C69749]/50 text-[#2E1402] text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <CalendarPlus strokeWidth={1.5} className="w-3 h-3 text-[#8B1E24]" />
                      <span>Calendar</span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
