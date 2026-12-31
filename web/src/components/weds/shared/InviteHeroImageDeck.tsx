'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';

export interface InviteHeroDeckSlide {
  id: string;
  url: string;
  altText?: string;
  scope?: 'all' | 'cover' | 'ceremony' | 'closing';
}

export interface InviteHeroImageDeckProps {
  slides: InviteHeroDeckSlide[];
  className?: string;
}

export const InviteHeroImageDeck: React.FC<InviteHeroImageDeckProps> = ({
  slides,
  className = '',
}) => {
  const scrollerRef = useRef<HTMLDivElement | null>(null);
  const [activeIndex, setActiveIndex] = useState(0);

  useEffect(() => {
    setActiveIndex(0);
    if (scrollerRef.current) {
      scrollerRef.current.scrollTo({ left: 0, behavior: 'auto' });
    }
  }, [slides.length]);

  const scrollToIndex = useCallback(
    (idx: number) => {
      const container = scrollerRef.current;
      if (!container || slides.length === 0) return;
      const clamped = Math.max(0, Math.min(slides.length - 1, idx));
      setActiveIndex(clamped);
      container.scrollTo({
        left: clamped * container.clientWidth,
        behavior: 'smooth',
      });
    },
    [slides.length]
  );

  const handleScroll = useCallback(() => {
    const container = scrollerRef.current;
    if (!container || container.clientWidth <= 0) return;
    const next = Math.round(container.scrollLeft / container.clientWidth);
    setActiveIndex(Math.max(0, Math.min(slides.length - 1, next)));
  }, [slides.length]);

  if (slides.length === 0) {
    return (
      <div
        className={`w-full aspect-[9/16] rounded-2xl bg-[#17181b] border border-white/10 flex items-center justify-center p-4 text-center text-xs text-zinc-400 ${className}`}
      >
        Upload a Canva PDF or portrait slides to preview your invitation deck.
      </div>
    );
  }

  return (
    <div className={`relative w-full overflow-hidden rounded-2xl bg-[#0d0e12] ${className}`}>
      <div className="absolute top-3 right-3 z-20 px-2.5 py-1 rounded-full bg-black/65 text-white text-[11px] font-semibold tabular-nums backdrop-blur-md border border-white/15">
        {activeIndex + 1} / {slides.length}
      </div>

      <div
        ref={scrollerRef}
        onScroll={handleScroll}
        className="w-full flex overflow-x-auto snap-x snap-mandatory scrollbar-none overscroll-x-contain"
        style={{ scrollSnapType: 'x mandatory', touchAction: 'pan-x pan-y' }}
      >
        {slides.map((slide, idx) => (
          <div
            key={slide.id}
            className="w-full shrink-0 snap-center aspect-[9/16] bg-[#131316] flex items-center justify-center overflow-hidden"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={slide.url}
              alt={slide.altText || `Invitation slide ${idx + 1}`}
              loading={idx === 0 ? 'eager' : 'lazy'}
              className="w-full h-full object-cover"
            />
          </div>
        ))}
      </div>

      {slides.length > 1 && (
        <>
          <button
            type="button"
            onClick={() => scrollToIndex(activeIndex - 1)}
            disabled={activeIndex <= 0}
            aria-label="Previous slide"
            className="absolute left-2 top-1/2 -translate-y-1/2 z-20 min-w-[44px] min-h-[44px] rounded-full bg-black/55 hover:bg-black/75 text-white flex items-center justify-center disabled:opacity-25 cursor-pointer backdrop-blur-md transition-opacity"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>
          <button
            type="button"
            onClick={() => scrollToIndex(activeIndex + 1)}
            disabled={activeIndex >= slides.length - 1}
            aria-label="Next slide"
            className="absolute right-2 top-1/2 -translate-y-1/2 z-20 min-w-[44px] min-h-[44px] rounded-full bg-black/55 hover:bg-black/75 text-white flex items-center justify-center disabled:opacity-25 cursor-pointer backdrop-blur-md transition-opacity"
          >
            <ChevronRight className="w-5 h-5" />
          </button>

          <div className="absolute bottom-3 left-1/2 -translate-x-1/2 z-20 flex items-center gap-1.5 px-2.5 py-1.5 rounded-full bg-black/50 backdrop-blur-md">
            {slides.map((s, idx) => (
              <button
                key={s.id}
                type="button"
                aria-label={`Go to slide ${idx + 1}`}
                onClick={() => scrollToIndex(idx)}
                className={`h-1.5 rounded-full transition-all cursor-pointer ${
                  idx === activeIndex ? 'w-5 bg-white' : 'w-1.5 bg-white/45 hover:bg-white/75'
                }`}
              />
            ))}
          </div>
        </>
      )}
    </div>
  );
};
