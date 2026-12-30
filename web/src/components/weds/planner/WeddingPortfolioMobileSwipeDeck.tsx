'use client';

import React, { useEffect, useState } from 'react';
import {
  AnimatePresence,
  motion,
  MotionConfig,
  useMotionValue,
  useTransform,
  type PanInfo,
} from 'framer-motion';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { WeddingPortfolioCard } from './WeddingPortfolioCard';

interface WeddingPortfolioMobileSwipeDeckProps {
  weddings: any[];
  host: string;
  activeWeddingId: string | null;
  highlightedWeddingId: string | null;
  isAgencySuperAdmin: boolean;
  onSelectWedding: (weddingId: string) => void;
  onEditWedding: (wedding: any) => void;
  onRequestDeleteWedding: (wedding: any, anchorRect: DOMRect | null) => void;
  focusWeddingId?: string | null;
}

const SWIPE_OFFSET_PX = 64;
const SWIPE_VELOCITY_PX = 320;

/**
 * Phone-first (< 768px) Hinge / Bumble-style stacked horizontal swipe deck for `All Weddings`.
 * Renders the active full-dossier card on top with the next card peeking underneath, paired with
 * accessible Prev / Next chevron controls and dot indicators per Apple HIG.
 */
export const WeddingPortfolioMobileSwipeDeck: React.FC<WeddingPortfolioMobileSwipeDeckProps> = ({
  weddings,
  host,
  activeWeddingId,
  highlightedWeddingId,
  isAgencySuperAdmin,
  onSelectWedding,
  onEditWedding,
  onRequestDeleteWedding,
  focusWeddingId,
}) => {
  const [index, setIndex] = useState(0);
  const [direction, setDirection] = useState<1 | -1>(1);
  const dragX = useMotionValue(0);
  const rotate = useTransform(dragX, [-220, 0, 220], [-4.5, 0, 4.5]);

  const total = weddings.length;
  const safeIndex = total > 0 ? Math.min(index, total - 1) : 0;

  useEffect(() => {
    if (!focusWeddingId || total === 0) return;
    const hitIdx = weddings.findIndex((w) => String(w._id) === String(focusWeddingId));
    if (hitIdx >= 0 && hitIdx !== safeIndex) {
      setDirection(hitIdx > safeIndex ? 1 : -1);
      setIndex(hitIdx);
    }
  }, [focusWeddingId, weddings, total, safeIndex]);

  useEffect(() => {
    dragX.set(0);
  }, [safeIndex, dragX]);

  if (total === 0) return null;

  const currentWedding = weddings[safeIndex];
  const peekWedding = total > 1 ? weddings[(safeIndex + 1) % total] : null;

  const goNext = () => {
    if (total <= 1) return;
    setDirection(1);
    setIndex((prev) => (prev + 1) % total);
  };

  const goPrev = () => {
    if (total <= 1) return;
    setDirection(-1);
    setIndex((prev) => (prev - 1 + total) % total);
  };

  const handleDragEnd = (_event: MouseEvent | TouchEvent | PointerEvent, info: PanInfo) => {
    if (total <= 1) return;
    if (info.offset.x < -SWIPE_OFFSET_PX || info.velocity.x < -SWIPE_VELOCITY_PX) {
      goNext();
    } else if (info.offset.x > SWIPE_OFFSET_PX || info.velocity.x > SWIPE_VELOCITY_PX) {
      goPrev();
    }
  };

  const dotCount = Math.min(total, 7);
  const activeDotWindowStart =
    total <= 7 ? 0 : Math.min(Math.max(0, safeIndex - 3), Math.max(0, total - 7));

  return (
    <MotionConfig reducedMotion="user">
      <div
        className="w-full space-y-3 select-none"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === 'ArrowRight') {
            e.preventDefault();
            goNext();
          } else if (e.key === 'ArrowLeft') {
            e.preventDefault();
            goPrev();
          }
        }}
        aria-label={`Wedding cards swipe deck, card ${safeIndex + 1} of ${total}`}
      >
        <div className="relative w-full pt-1 pb-2">
          {/* Subtle peeking card underneath for Hinge/Bumble tactile stack cue */}
          {peekWedding && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-3 top-3 bottom-0 rounded-2xl border border-slate-200/75 dark:border-white/[0.08] bg-white/70 dark:bg-[#17181b]/85 scale-[0.96] translate-y-1.5 opacity-80"
            />
          )}

          <AnimatePresence mode="wait" initial={false} custom={direction}>
            <motion.div
              key={String(currentWedding._id)}
              custom={direction}
              style={{ x: dragX, rotate, touchAction: 'pan-y' }}
              drag={total > 1 ? 'x' : false}
              dragConstraints={{ left: 0, right: 0 }}
              dragElastic={0.42}
              onDragEnd={handleDragEnd}
              initial={{ opacity: 0, x: direction * 48, scale: 0.98 }}
              animate={{ opacity: 1, x: 0, scale: 1 }}
              exit={{ opacity: 0, x: -direction * 72, scale: 0.96 }}
              transition={{ type: 'spring', stiffness: 380, damping: 32, mass: 0.8 }}
              className="relative z-10 w-full cursor-grab active:cursor-grabbing will-change-transform"
            >
              <WeddingPortfolioCard
                wedding={currentWedding}
                host={host}
                compactMobileSwipe
                isSelected={String(currentWedding._id) === activeWeddingId}
                isHighlighted={highlightedWeddingId === String(currentWedding._id)}
                isAgencySuperAdmin={isAgencySuperAdmin}
                canEdit={
                  (isAgencySuperAdmin || currentWedding.myAccess === 'edit') &&
                  currentWedding.myAccess !== 'view'
                }
                onSelectWedding={onSelectWedding}
                onEditWedding={onEditWedding}
                onRequestDeleteWedding={onRequestDeleteWedding}
              />
            </motion.div>
          </AnimatePresence>
        </div>

        {/* Accessible Non-Gesture Swipe Controls + Card Counter (Apple HIG Mobility) */}
        <div className="flex items-center justify-between gap-2 px-1">
          <button
            type="button"
            disabled={total <= 1}
            onClick={goPrev}
            aria-label="Previous wedding"
            className="tahoe-touch-target relative min-h-[44px] px-3 rounded-xl salon-tahoe-control-pill text-xs font-semibold text-slate-800 dark:text-zinc-100 inline-flex items-center gap-1 disabled:opacity-40 cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
            <span>Prev</span>
          </button>

          <div className="flex flex-col items-center gap-1">
            <div className="flex items-center gap-1.5" aria-hidden="true">
              {Array.from({ length: dotCount }).map((_, i) => {
                const targetIdx = activeDotWindowStart + i;
                const isDotActive = targetIdx === safeIndex;
                return (
                  <button
                    key={targetIdx}
                    type="button"
                    onClick={() => {
                      setDirection(targetIdx > safeIndex ? 1 : -1);
                      setIndex(targetIdx);
                    }}
                    className={`h-1.5 rounded-full transition-all cursor-pointer ${
                      isDotActive
                        ? 'w-4 bg-teal-700 dark:bg-teal-400'
                        : 'w-1.5 bg-slate-300 dark:bg-white/25'
                    }`}
                  />
                );
              })}
            </div>
            <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300 tabular-nums">
              {safeIndex + 1} of {total} · Swipe left or right
            </span>
          </div>

          <button
            type="button"
            disabled={total <= 1}
            onClick={goNext}
            aria-label="Next wedding"
            className="tahoe-touch-target relative min-h-[44px] px-3 rounded-xl salon-tahoe-control-pill text-xs font-semibold text-slate-800 dark:text-zinc-100 inline-flex items-center gap-1 disabled:opacity-40 cursor-pointer"
          >
            <span>Next</span>
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    </MotionConfig>
  );
};
