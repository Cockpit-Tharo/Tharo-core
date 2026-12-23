'use client';

import React, { useEffect, useRef, useState } from 'react';
import {
  motion,
  type MotionValue,
  useMotionValue,
  useMotionValueEvent,
  useReducedMotion,
  useScroll,
  useSpring,
  useTransform,
} from 'framer-motion';
import { Sparkles } from 'lucide-react';
import { ROYAL_HAVELI_ASSETS } from './assets';
import type { RoyalHaveliMediaItem } from './RoyalHaveliAdapter';
import { SafeHeritageImage } from './SafeHeritageImage';

interface CollageSlotDef {
  name: string;
  left: number;
  top: number;
  width: number;
  ratio: number;
  dir: number;
}

const DESKTOP_SLOTS: CollageSlotDef[] = [
  { name: 'Centre', left: 37, top: 15.34, width: 26, ratio: 2 / 3, dir: 0 },
  { name: 'Upper Left', left: 19.1, top: 30.68, width: 26.3, ratio: 1.78, dir: -0.5 },
  { name: 'Upper Right', left: 58.3, top: 19.98, width: 12.1, ratio: 0.704, dir: 0.5 },
  { name: 'Lower Left', left: 19.1, top: 59.38, width: 26.3, ratio: 1.49, dir: -1 },
  { name: 'Lower Right', left: 54.6, top: 59.38, width: 26.3, ratio: 1, dir: 1 },
];

const PHONE_PRESET = [
  { x: 24, y: 14, size: 52 },
  { x: 11.5, y: 21, size: 35 },
  { x: 65, y: 8, size: 24 },
  { x: 8.5, y: 80, size: 34.5 },
  { x: 55, y: 84, size: 34 },
];

const DESKTOP_ASPECT = 100 / 90.6;
const PHONE_ASPECT = 0.72;
const PHONE_SPREAD = 10;
const PHONE_SPRING = { stiffness: 140, damping: 30, mass: 0.5 };

interface CollageTileProps {
  slot: CollageSlotDef;
  item: RoyalHaveliMediaItem;
  mediaIndex: number;
  offset: MotionValue<number>;
  spreadLeft: MotionValue<number>;
  spreadRight: MotionValue<number>;
  reducedMotion: boolean;
  onSelect: (index: number) => void;
}

function CollageTile({
  slot,
  item,
  mediaIndex,
  offset,
  spreadLeft,
  spreadRight,
  reducedMotion,
  onSelect,
}: CollageTileProps) {
  const x = useTransform(
    [spreadLeft, spreadRight] as const,
    ([leftPx, rightPx]: number[]) => {
      if (reducedMotion || slot.dir === 0) return 0;
      return slot.dir < 0 ? leftPx * slot.dir : rightPx * slot.dir;
    }
  );
  const y = useTransform(offset, (v) => (reducedMotion ? 0 : v));

  return (
    <motion.button
      type="button"
      onClick={() => onSelect(mediaIndex)}
      aria-label={item.caption ? `View photo: ${item.caption}` : 'Open photo in lightbox'}
      style={{
        position: 'absolute',
        left: `${slot.left}%`,
        top: `${slot.top}%`,
        width: `${slot.width}%`,
        aspectRatio: `${slot.ratio}`,
        x,
        y,
        zIndex: slot.name === 'Centre' ? 2 : 1,
      }}
      className="group rounded-2xl overflow-hidden border border-[#C69749]/60 bg-[#F5EFE2] shadow-[0_14px_34px_-12px_rgba(46,20,2,0.36)] cursor-pointer text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8B1E24]"
    >
      {item.mediaType === 'reel' ? (
        <video
          src={item.url}
          muted
          loop
          autoPlay
          playsInline
          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
        />
      ) : (
        <SafeHeritageImage
          src={item.url}
          fallbackSrc={item.fallbackUrl || ROYAL_HAVELI_ASSETS.posters.aanganDesktop}
          alt={item.caption || 'Wedding memory'}
          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
        />
      )}
      {slot.name === 'Centre' && item.caption && (
        <span className="pointer-events-none absolute inset-x-0 bottom-0 px-3 py-2 bg-gradient-to-t from-[#2E1402]/80 to-transparent text-[#FFFDF7] text-[11px] sm:text-xs font-medium truncate">
          {item.caption}
        </span>
      )}
    </motion.button>
  );
}

interface RoyalCollageSpreadProps {
  items: RoyalHaveliMediaItem[];
  partner1: string;
  partner2: string;
  onOpenLightbox: (index: number) => void;
}

/**
 * Scroll-reactive 5-frame heritage editorial collage (inspired by RF Studio CollageSpread):
 * Frames begin nestled close together and spread outward toward the edges on vertical scroll.
 */
export function RoyalCollageSpread({
  items,
  partner1,
  partner2,
  onOpenLightbox,
}: RoyalCollageSpreadProps) {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const reducedMotion = Boolean(useReducedMotion());
  const [narrow, setNarrow] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia('(max-width: 767px)');
    const sync = () => setNarrow(mq.matches);
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);

  const slots: CollageSlotDef[] = DESKTOP_SLOTS.map((s, i) => {
    if (!narrow) return s;
    const p = PHONE_PRESET[i];
    return { ...s, left: p.x, top: p.y, width: p.size };
  });

  const stageRatio = narrow ? PHONE_ASPECT : DESKTOP_ASPECT;

  const gapOf = (dir: number) => {
    const side = slots.filter((s) => Math.sign(s.dir) === dir);
    if (!side.length) return 0;
    return Math.max(
      0,
      Math.min(...side.map((s) => (dir < 0 ? s.left : 100 - (s.left + s.width))))
    );
  };

  const leftGap = narrow ? Math.min(gapOf(-1), PHONE_SPREAD) : Math.min(gapOf(-1), 16);
  const rightGap = narrow ? Math.min(gapOf(1), PHONE_SPREAD) : Math.min(gapOf(1), 16);
  const bottomEdge = Math.max(...slots.map((s) => s.top + (s.width / s.ratio) * stageRatio));

  const layoutRef = useRef({ leftGap, rightGap, bottomEdge });
  useEffect(() => {
    layoutRef.current = { leftGap, rightGap, bottomEdge };
  }, [leftGap, rightGap, bottomEdge]);

  const offset = useMotionValue(0);
  const spreadLeft = useMotionValue(0);
  const spreadRight = useMotionValue(0);

  const smoothOffset = useSpring(offset, PHONE_SPRING);
  const smoothLeft = useSpring(spreadLeft, PHONE_SPRING);
  const smoothRight = useSpring(spreadRight, PHONE_SPRING);

  const { scrollYProgress } = useScroll({
    target: stageRef,
    offset: ['start end', 'end start'],
  });

  const startTopRef = useRef<number | null>(null);

  const updateSpread = () => {
    const el = stageRef.current;
    if (!el || reducedMotion || typeof window === 'undefined') return;
    const vh = window.innerHeight;
    const h = el.offsetHeight;
    const top = el.getBoundingClientRect().top;
    if (startTopRef.current === null) {
      startTopRef.current = Math.min(vh, top);
    }
    const start = startTopRef.current;
    const { leftGap: lg, rightGap: rg, bottomEdge: be } = layoutRef.current;
    const maxLeft = el.offsetWidth * (lg / 100);
    const maxRight = el.offsetWidth * (rg / 100);
    const maxOffset = Math.max(maxLeft, maxRight);
    const end = -(h * (be / 100) + maxOffset);
    const t = Math.min(1, Math.max(0, (start - top) / Math.max(1, start - end)));

    offset.set(maxOffset * t);
    spreadLeft.set(maxLeft * t);
    spreadRight.set(maxRight * t);
  };

  useMotionValueEvent(scrollYProgress, 'change', updateSpread);

  useEffect(() => {
    if (reducedMotion) return;
    const raf = window.requestAnimationFrame(updateSpread);
    return () => window.cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [narrow, reducedMotion]);

  if (items.length === 0) return null;

  const featuredItems = slots.map((_, i) => items[i % items.length]);

  return (
    <div className="relative w-full overflow-x-clip flex flex-col items-center">
      <div
        ref={stageRef}
        className="relative w-full"
        style={{
          aspectRatio: `${stageRatio}`,
          marginBottom: narrow ? '210px' : '125px',
        }}
      >
        {slots.map((slot, i) => (
          <CollageTile
            key={slot.name}
            slot={slot}
            item={featuredItems[i]}
            mediaIndex={i % items.length}
            offset={narrow ? smoothOffset : offset}
            spreadLeft={narrow ? smoothLeft : spreadLeft}
            spreadRight={narrow ? smoothRight : spreadRight}
            reducedMotion={reducedMotion}
            onSelect={onOpenLightbox}
          />
        ))}
      </div>

      {/* Editorial Footnote + Full Album Action comfortably clear of spread photos */}
      <div className="relative z-10 mt-2 text-center space-y-3 max-w-md px-2">
        <p className="rh-font-serif text-base sm:text-lg italic text-[#5E4229]">
          Snapshots from {partner1} &amp; {partner2}&apos;s celebrations
        </p>
        <button
          type="button"
          onClick={() => onOpenLightbox(0)}
          className="min-h-[42px] px-5 rounded-full bg-[#F5EFE2] border border-[#C69749]/55 text-[#2E1402] text-xs font-semibold inline-flex items-center gap-1.5 shadow-xs hover:bg-[#EFE5D1] transition-colors cursor-pointer"
        >
          <Sparkles strokeWidth={1.5} className="w-3.5 h-3.5 text-[#8B1E24]" />
          <span>View Full Album ({items.length})</span>
        </button>
      </div>
    </div>
  );
}
