'use client';

import React from 'react';
import { Sparkles } from 'lucide-react';
import { ROYAL_HAVELI_ASSETS } from './assets';
import { ARCH_DEFAULT, archTravel, sectionHeightDvh } from './archTimeline';
import { ArchFrame } from './ArchFrame';
import { SafeHeritageImage } from './SafeHeritageImage';

export interface GalleryFrameSlot {
  mediaIdx: number;
  src: string;
  fallbackSrc: string;
  caption: string;
}

interface GalleryHeritageChapterProps {
  id: string;
  tag: string;
  title: string;
  subtitle: string;
  frames: GalleryFrameSlot[];
  onOpenLightbox: (mediaIdx: number) => void;
}

/**
 * Dual-purpose Spine Slot Fallback: whenever an extra slot (`Mehndi`, `Myra`, or `Reception`)
 * has no ceremony event in DB, it automatically renders this curated heirloom Photo Gallery chapter
 * using the exact same `ArchFrame` + `ARCH_DEFAULT` pipeline so nothing ever appears blank.
 */
export function GalleryHeritageChapter({
  id,
  tag,
  title,
  subtitle,
  frames,
  onOpenLightbox,
}: GalleryHeritageChapterProps) {
  const heroFrame = frames[0];
  const secondaryFrames = frames.slice(1, 4);

  const stageATeaser = (
    <div className="w-full flex flex-col items-center justify-center gap-2 px-1">
      <p className="rh-font-display text-[9px] sm:text-[10px] tracking-[0.16em] uppercase font-bold text-[#8B1E24]">
        {tag}
      </p>
      <h2 className="rh-font-serif text-[1.35rem] sm:text-[1.6rem] font-semibold text-[#2E1402] leading-tight">
        {title}
      </h2>
      {heroFrame && (
        <div className="w-[90px] h-[108px] sm:w-[106px] sm:h-[126px] rounded-t-full rounded-b-lg overflow-hidden border border-[#C69749]/60 shadow-sm mt-0.5">
          <SafeHeritageImage
            src={heroFrame.src}
            fallbackSrc={heroFrame.fallbackSrc}
            alt={heroFrame.caption}
          />
        </div>
      )}
      <p className="rh-font-serif italic text-[11px] text-[#6B4E4F] pt-0.5">
        {frames.length > 0 ? `${frames.length} Curated Frames` : 'Gallery Showcase'}
      </p>
    </div>
  );

  return (
    <section
      id={id}
      data-rh-gallery-chapter
      className="relative w-full overflow-x-clip bg-[#FAF6EE]"
      style={{ height: sectionHeightDvh(archTravel(ARCH_DEFAULT)) }}
    >
      <div className="rh-sticky-stage sticky top-0 w-full h-[100lvh] overflow-hidden flex items-center justify-center">
        {/* Desktop Blurred Wing Backdrop */}
        <div aria-hidden="true" className="hidden md:block absolute inset-0 overflow-hidden">
          <img
            src={heroFrame?.fallbackSrc || ROYAL_HAVELI_ASSETS.posters.aanganDesktop}
            alt=""
            className="w-full h-full object-cover scale-110 blur-xl opacity-45"
          />
          <div
            className="absolute inset-0"
            style={{
              background:
                'linear-gradient(180deg, rgba(250,246,238,0.88) 0%, rgba(242,232,213,0.95) 100%)',
            }}
          />
        </div>

        {/* Centered 9:16 Theater Stage */}
        <div className="relative z-10 w-full h-[100lvh] md:max-w-[540px] md:border-x md:border-[#C69749]/45 md:shadow-[0_0_90px_rgba(18,12,8,0.34)] overflow-hidden bg-[#FAF6EE]">
          <div
            data-rh-stage-c-bg
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 z-10 opacity-0 bg-[#FAF6EE]"
          >
            <img
              src={ROYAL_HAVELI_ASSETS.posters.aanganDesktop}
              alt=""
              className="w-full h-full object-cover opacity-15"
            />
          </div>

          <ArchFrame useIvoryVoid stageAContent={stageATeaser} />

          {/* Stage C: Pinned Editorial Silk-Scroll Photo Showcase (Arch Hero + Frames) */}
          <div className="absolute inset-x-0 top-0 h-[100svh] z-20 flex items-center justify-center px-4 sm:px-6 pt-16 pb-20 pointer-events-none">
            <div
              data-rh-stage-c-card
              data-rh-petal-safe
              className="pointer-events-auto relative aspect-[749/1200] h-full max-h-[calc(100svh-8.5rem)] w-auto max-w-[385px] mx-auto flex items-center justify-center opacity-0"
            >
              <img
                src={ROYAL_HAVELI_ASSETS.props.silkScroll}
                alt="Heirloom silk photo gallery scroll"
                decoding="async"
                className="w-full h-full object-contain md:drop-shadow-[0_22px_44px_rgba(46,20,2,0.34)] select-none"
              />
              <div className="absolute inset-x-[21%] top-[16.5%] bottom-[16.5%] flex flex-col items-center justify-center text-center gap-1.5 overflow-hidden">
                <p className="rh-font-display text-[8px] sm:text-[9px] tracking-[0.14em] uppercase text-[#8B1E24] font-bold">
                  {tag}
                </p>
                <h3 className="rh-font-serif text-[1.2rem] sm:text-[1.42rem] font-semibold text-[#2E1402] leading-tight">
                  {title}
                </h3>
                <p className="text-[10.5px] text-[#6B4E4F] max-w-[250px] mx-auto leading-snug line-clamp-2">
                  {subtitle}
                </p>

                {/* Arched Hero + Tilted Polaroid Cluster */}
                <div className="grid grid-cols-12 gap-2 items-center w-full pt-0.5">
                  {heroFrame && (
                    <button
                      type="button"
                      onClick={() => onOpenLightbox(heroFrame.mediaIdx)}
                      className="col-span-6 group relative aspect-[3/4] rounded-t-[64px] rounded-b-lg overflow-hidden border-2 border-[#C69749]/65 bg-[#F5EFE2] shadow-sm cursor-pointer text-left"
                    >
                      <SafeHeritageImage
                        src={heroFrame.src}
                        fallbackSrc={heroFrame.fallbackSrc}
                        alt={heroFrame.caption}
                        captionBadge={heroFrame.caption}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                      />
                    </button>
                  )}

                  <div className="col-span-6 flex flex-col gap-1.5">
                    {secondaryFrames.slice(0, 2).map((frame, i) => (
                      <button
                        key={`${frame.caption}-${i}`}
                        type="button"
                        onClick={() => onOpenLightbox(frame.mediaIdx)}
                        className={`group rounded-lg bg-[#F9F7F2] p-1 pb-1.5 border border-[#C69749]/50 shadow-xs cursor-pointer text-left ${
                          i === 0 ? '-rotate-2' : 'rotate-2'
                        }`}
                      >
                        <div className="aspect-[16/10] rounded overflow-hidden">
                          <SafeHeritageImage
                            src={frame.src}
                            fallbackSrc={frame.fallbackSrc}
                            alt={frame.caption}
                          />
                        </div>
                        <p className="mt-0.5 rh-font-serif text-[9.5px] font-semibold text-[#2E1402] line-clamp-1">
                          {frame.caption}
                        </p>
                      </button>
                    ))}
                  </div>
                </div>

                {secondaryFrames[2] && (
                  <button
                    type="button"
                    onClick={() => onOpenLightbox(secondaryFrames[2].mediaIdx)}
                    className="w-full flex items-center gap-2 rounded-lg bg-[#F5EFE2]/85 border border-[#C69749]/40 p-1 cursor-pointer hover:bg-[#F5EFE2] text-left"
                  >
                    <div className="w-12 h-8 rounded overflow-hidden shrink-0 border border-[#C69749]/40">
                      <SafeHeritageImage
                        src={secondaryFrames[2].src}
                        fallbackSrc={secondaryFrames[2].fallbackSrc}
                        alt={secondaryFrames[2].caption}
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="rh-font-serif text-[10.5px] font-semibold text-[#2E1402] truncate">
                        {secondaryFrames[2].caption}
                      </p>
                    </div>
                    <Sparkles strokeWidth={1.5} className="w-3 h-3 text-[#8B1E24] shrink-0 mr-1" />
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
