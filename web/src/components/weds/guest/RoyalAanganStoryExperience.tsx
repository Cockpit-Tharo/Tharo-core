'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  motion,
  MotionConfig,
  type MotionValue,
  useMotionValue,
  useSpring,
  useTransform,
} from 'framer-motion';
import type { PublicInviteCoverData } from '../themes/types';
import {
  buildWeddingThemeCssVars,
  isDarkHexColor,
  resolveThemeTokens,
} from '@/weds/lib/themeEngine';
import { mergeDesignerTokens } from '../themes/sharedPrimitives';
import { useWeddingLocale } from '../WeddingLocaleProvider';

const STORY_EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];

interface RitualFolio {
  numeral: string;
  titleEn: string;
  titleHi: string;
  descEn: string;
  descHi: string;
}

const RITUAL_FOLIOS: RitualFolio[] = [
  {
    numeral: 'I',
    titleEn: 'Baraat',
    titleHi: 'बारात',
    descEn:
      'Music, dhol, and joyful dancing as the groom’s family arrives at the courtyard gates to be greeted with marigold garlands.',
    descHi:
      'ढोल, संगीत और नृत्य के साथ दूल्हे और परिवार का आंगन के द्वार पर भव्य स्वागत।',
  },
  {
    numeral: 'II',
    titleEn: 'Jaimala',
    titleHi: 'जयमाला',
    descEn:
      'Amidst warm cheers and showering rose petals, the couple exchanges hand-strung marigold and mogra garlands.',
    descHi:
      'फूलों की वर्षा के बीच वर और वधू एक-दूसरे को मोगरे व गेंदे की वरमाला पहनाते हैं।',
  },
  {
    numeral: 'III',
    titleEn: 'Kanyadaan',
    titleHi: 'कन्यादान',
    descEn:
      'An intimate blessing where both families unite hands in lifelong trust, grace, and deep kinship.',
    descHi:
      'दो परिवारों के स्नेह, विश्वास और आशीर्वाद का पावन मिलन।',
  },
  {
    numeral: 'IV',
    titleEn: 'Saat Phere',
    titleHi: 'सात फेरे',
    descEn:
      'Walking seven circles around the sacred fire — pledging nourishment, strength, joy, family harmony, and lifelong friendship.',
    descHi:
      'अग्नि को साक्षी मानकर सात वचनों के साथ आजीवन साथ निभाने का संकल्प।',
  },
  {
    numeral: 'V',
    titleEn: 'Sindoor & Mangalsutra',
    titleHi: 'सिंदूर व मंगलसूत्र',
    descEn:
      'Gold and vermilion seal their vows as elders shower unbroken rice grains and heartfelt blessings.',
    descHi:
      'बड़ों के आशीर्वाद और पुष्पवर्षा के बीच वैवाहिक बंधन का पावन प्रतीक।',
  },
  {
    numeral: 'VI',
    titleEn: 'Aashirwad & Vidaai',
    titleHi: 'आशीर्वाद व विदाई',
    descEn:
      'Happy tears, warm embraces, and celebratory farewells as the newlyweds step into their shared life home.',
    descHi:
      'स्नेह, मुस्कान और शुभकामनाओं के साथ नवदंपति की नई यात्रा की शुरुआत।',
  },
];

function clamp01(n: number): number {
  return Math.min(1, Math.max(0, n));
}

function measureStickyProgress(
  el: HTMLElement | null,
  viewportTop: number,
  viewportHeight: number
): number {
  if (!el || viewportHeight <= 0) return 0;
  const rect = el.getBoundingClientRect();
  const totalTravel = Math.max(1, rect.height - viewportHeight);
  return clamp01((viewportTop - rect.top) / totalTravel);
}

function measurePassProgress(
  el: HTMLElement | null,
  viewportTop: number,
  viewportHeight: number
): number {
  if (!el || viewportHeight <= 0) return 0;
  const rect = el.getBoundingClientRect();
  const span = Math.max(1, rect.height + viewportHeight);
  return clamp01((viewportTop + viewportHeight - rect.top) / span);
}

function computeLiveCountdown(targetIso: string) {
  const targetMs = new Date(targetIso).getTime();
  if (!Number.isFinite(targetMs)) {
    return { mode: 'upcoming' as const, days: 0, hours: 0, minutes: 0, seconds: 0 };
  }
  const diff = targetMs - Date.now();
  if (diff <= -86_400_000) {
    return { mode: 'past' as const, days: 0, hours: 0, minutes: 0, seconds: 0 };
  }
  if (diff <= 0) {
    return { mode: 'today' as const, days: 0, hours: 0, minutes: 0, seconds: 0 };
  }
  const totalSec = Math.floor(diff / 1000);
  return {
    mode: 'upcoming' as const,
    days: Math.floor(totalSec / 86400),
    hours: Math.floor((totalSec % 86400) / 3600),
    minutes: Math.floor((totalSec % 3600) / 60),
    seconds: totalSec % 60,
  };
}

function IlluminatedWord({
  word,
  index,
  total,
  progress,
}: {
  word: string;
  index: number;
  total: number;
  progress: MotionValue<number>;
}) {
  const start = 0.16 + (index / Math.max(1, total)) * 0.42;
  const end = Math.min(0.76, start + 0.14);
  const opacity = useTransform(progress, [start, end], [0.24, 1]);
  return (
    <motion.span style={{ opacity }} className="inline-block mr-[0.27em] will-change-[opacity]">
      {word}
    </motion.span>
  );
}

export interface RoyalAanganDeclineControl {
  declineSaved: boolean;
  showDeclineBox: boolean;
  setShowDeclineBox: React.Dispatch<React.SetStateAction<boolean>>;
  blessingNote: string;
  setBlessingNote: React.Dispatch<React.SetStateAction<string>>;
  declining: boolean;
  declineError: string | null;
  onSubmitDecline: (e: React.FormEvent) => Promise<void>;
}

export interface RoyalAanganStoryExperienceProps {
  cover: PublicInviteCoverData;
  host?: string;
  personalized?: {
    accessToken: string;
    householdName: string;
    salutation: string;
    rsvpStatus: string;
    inviteScope?: 'individual' | 'couple' | 'sahparivar' | 'named_only';
    customGreetingSuffix?: string;
    invitedSeatCap?: number;
    momentsViewerCode?: string | null;
    isVerifiedSession: boolean;
  } | null;
  personalizedScopeLabel?: string;
  authenticatedDefaultSubpath?: string | null;
  isPlannerPreview?: boolean;
  resolvedGreeting: string;
  resolvedBlessing: string;
  resolvedWelcome: string;
  dateRangeLabel: string;
  daysToGo: number | null;
  envelopeOpened?: boolean;
  onOpenEnvelope?: () => void;
  onReplaySeal?: () => void;
  onOpenRsvpSheet: () => void;
  onOpenShareModal?: () => void;
  onOpenMomentsSheet?: () => void;
  declineControl?: RoyalAanganDeclineControl;
}

export function RoyalAanganStoryExperience({
  cover,
  personalized,
  personalizedScopeLabel,
  resolvedGreeting,
  resolvedBlessing,
  resolvedWelcome,
  dateRangeLabel,
  onOpenRsvpSheet,
  declineControl,
}: RoyalAanganStoryExperienceProps) {
  const { activeLocale, enabledPills, setActiveLocale, t } = useWeddingLocale();
  const isHindi = activeLocale.startsWith('hi');

  const rootRef = useRef<HTMLDivElement | null>(null);
  const scene1Ref = useRef<HTMLElement | null>(null);
  const scene2Ref = useRef<HTMLElement | null>(null);
  const scene3ARef = useRef<HTMLDivElement | null>(null);
  const scene3BRef = useRef<HTMLDivElement | null>(null);
  const scene4Ref = useRef<HTMLElement | null>(null);
  const scene5Ref = useRef<HTMLElement | null>(null);
  const scene7Ref = useRef<HTMLElement | null>(null);
  const ritualsTrackRef = useRef<HTMLDivElement | null>(null);

  const [activeRitualIdx, setActiveRitualIdx] = useState(0);
  const [countdown, setCountdown] = useState<ReturnType<typeof computeLiveCountdown> | null>(null);

  useEffect(() => {
    const sync = () => setCountdown(computeLiveCountdown(cover.startDate));
    const initId = window.setTimeout(sync, 0);
    const id = window.setInterval(sync, 1000);
    return () => {
      window.clearTimeout(initId);
      window.clearInterval(id);
    };
  }, [cover.startDate]);

  // Continuous spring-damped scroll signals bound to .weds-viewport-shell (or window fallback)
  const docMV = useMotionValue(0);
  const s1MV = useMotionValue(0);
  const s2MV = useMotionValue(0);
  const s3AMV = useMotionValue(0);
  const s3BMV = useMotionValue(0);
  const s4MV = useMotionValue(0);
  const s5MV = useMotionValue(0);
  const s7MV = useMotionValue(0);

  const smoothDoc = useSpring(docMV, { stiffness: 200, damping: 32, mass: 0.35 });
  const smoothS1 = useSpring(s1MV, { stiffness: 150, damping: 24, mass: 0.45 });
  const smoothS2 = useSpring(s2MV, { stiffness: 160, damping: 26, mass: 0.4 });
  const smoothS3A = useSpring(s3AMV, { stiffness: 150, damping: 25, mass: 0.4 });
  const smoothS3B = useSpring(s3BMV, { stiffness: 150, damping: 25, mass: 0.4 });
  const smoothS4 = useSpring(s4MV, { stiffness: 150, damping: 25, mass: 0.4 });
  const smoothS5 = useSpring(s5MV, { stiffness: 135, damping: 24, mass: 0.45 });
  const smoothS7 = useSpring(s7MV, { stiffness: 150, damping: 26, mass: 0.4 });

  useEffect(() => {
    const candidate = rootRef.current?.closest('.weds-viewport-shell') as HTMLElement | null;
    const scroller =
      candidate &&
      ['auto', 'scroll'].includes(window.getComputedStyle(candidate).overflowY) &&
      candidate.scrollHeight > candidate.clientHeight + 2
        ? candidate
        : null;
    let rafId = 0;

    const measureAll = () => {
      rafId = 0;
      const vTop = scroller ? scroller.getBoundingClientRect().top : 0;
      const vHeight = scroller ? scroller.clientHeight : window.innerHeight;
      const maxScroll = scroller
        ? Math.max(1, scroller.scrollHeight - scroller.clientHeight)
        : Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
      const scrollY = scroller ? scroller.scrollTop : window.scrollY;

      docMV.set(clamp01(scrollY / maxScroll));
      s1MV.set(measureStickyProgress(scene1Ref.current, vTop, vHeight));
      s2MV.set(measurePassProgress(scene2Ref.current, vTop, vHeight));
      s3AMV.set(measurePassProgress(scene3ARef.current, vTop, vHeight));
      s3BMV.set(measurePassProgress(scene3BRef.current, vTop, vHeight));
      s4MV.set(measurePassProgress(scene4Ref.current, vTop, vHeight));
      s5MV.set(measureStickyProgress(scene5Ref.current, vTop, vHeight));
      s7MV.set(measurePassProgress(scene7Ref.current, vTop, vHeight));
    };

    const scheduleSync = () => {
      if (rafId) return;
      rafId = window.requestAnimationFrame(measureAll);
    };

    measureAll();
    const target: HTMLElement | Window = scroller || window;
    target.addEventListener('scroll', scheduleSync, { passive: true });
    window.addEventListener('resize', scheduleSync, { passive: true });

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      target.removeEventListener('scroll', scheduleSync);
      window.removeEventListener('resize', scheduleSync);
    };
  }, [docMV, s1MV, s2MV, s3AMV, s3BMV, s4MV, s5MV, s7MV]);

  // ── Scene 1 (Sticky 215dvh Opening Courtyard Archway Portal) ──
  const archForegroundScale = useTransform(smoothS1, [0, 0.72, 1], [1.0, 1.34, 1.6]);
  const archForegroundOpacity = useTransform(smoothS1, [0, 0.74, 0.96], [1, 0.92, 0]);
  const courtyardScale = useTransform(smoothS1, [0, 1], [1.02, 1.24]);
  const courtyardY = useTransform(smoothS1, [0, 1], [18, -32]);
  const chandelierY = useTransform(smoothS1, [0, 0.75], [0, -130]);
  const chandelierOpacity = useTransform(smoothS1, [0, 0.65], [1, 0]);
  const coupleStageY = useTransform(smoothS1, [0, 0.5, 0.95], [0, -18, -90]);
  const coupleStageOpacity = useTransform(smoothS1, [0, 0.58, 0.85], [1, 0.95, 0]);
  const partner1ShiftX = useTransform(smoothS1, [0, 0.8], [0, -28]);
  const partner2ShiftX = useTransform(smoothS1, [0, 0.8], [0, 28]);
  const scrollHintOpacity = useTransform(smoothS1, [0, 0.18], [1, 0]);

  // ── Scene 2 (Mandala & Branch Overlap) ──
  const mandalaY = useTransform(smoothS2, [0, 1], [48, -56]);
  const mandalaRotate = useTransform(smoothS2, [0, 1], [-18, 16]);
  const mandalaScale = useTransform(smoothS2, [0, 0.5, 1], [0.9, 1.06, 0.96]);
  const greetingY = useTransform(smoothS2, [0, 0.6], [36, 0]);

  // ── Scene 3A & 3B (Interlocking Kalire Hands & Henna Feet Collage) ──
  const kalireY = useTransform(smoothS3A, [0, 1], [40, -44]);
  const kalireScale = useTransform(smoothS3A, [0, 0.6, 1], [1.07, 1.0, 0.98]);
  const kalireTextY = useTransform(smoothS3A, [0.08, 0.65], [34, -14]);

  const feetY = useTransform(smoothS3B, [0, 1], [62, -46]);
  const feetRotate = useTransform(smoothS3B, [0, 1], [2.4, -2.0]);
  const feetTextY = useTransform(smoothS3B, [0.08, 0.7], [32, -16]);

  // ── Scene 4 (Carved Temple Pillar & Sunlit Morning Wash) ──
  const pillarY = useTransform(smoothS4, [0, 1], [70, -60]);
  const haldiTextY = useTransform(smoothS4, [0.1, 0.7], [28, -12]);

  // ── Scene 5 (Sticky 150dvh Royal Baraat Horizontal Procession Panorama) ──
  const baraatX = useTransform(smoothS5, [0, 1], ['2%', '-28%']);
  const baraatScale = useTransform(smoothS5, [0, 0.5, 1], [1.08, 1.02, 1.08]);
  const baraatCaptionY = useTransform(smoothS5, [0, 0.35, 0.95], [18, 0, -14]);
  const baraatCaptionOpacity = useTransform(smoothS5, [0, 0.12, 0.88, 1], [0.85, 1, 1, 0.78]);

  // ── Scene 7 (Closing Twilight Courtyard Horizon) ──
  const finaleCourtyardScale = useTransform(smoothS7, [0, 1], [1.14, 1.0]);
  const finaleTextY = useTransform(smoothS7, [0.1, 0.7], [28, 0]);

  const mergedTokens = useMemo(() => {
    const base = resolveThemeTokens(cover.baseThemeTokens, cover.themePresetKey);
    return mergeDesignerTokens(base, cover.customPaletteOverrides);
  }, [cover.baseThemeTokens, cover.themePresetKey, cover.customPaletteOverrides]);

  const themeVars = useMemo(() => buildWeddingThemeCssVars(mergedTokens), [mergedTokens]);
  const isDarkTheme = isDarkHexColor(mergedTokens.background);

  const partner1 = cover.coupleNames.partner1 || 'Bride';
  const partner2 = cover.coupleNames.partner2 || 'Groom';
  const monogram = `${partner1.charAt(0).toUpperCase()} & ${partner2.charAt(0).toUpperCase()}`;
  const crestText = cover.sacredCrest || resolvedBlessing || '|| Shree Ganeshay Namah ||';

  const haldiSunlightWash = isDarkTheme
    ? 'radial-gradient(ellipse 95% 65% at 15% 48%, rgba(217, 167, 74, 0.16), transparent 72%)'
    : 'radial-gradient(ellipse 95% 65% at 15% 48%, color-mix(in srgb, #FEF08A 26%, transparent), transparent 74%)';

  const handleCycleLocale = () => {
    if (enabledPills.length <= 1) return;
    const idx = enabledPills.findIndex((p) => p.code === activeLocale);
    const next = enabledPills[(idx + 1) % enabledPills.length];
    if (next) setActiveLocale(next.code);
  };

  const nextLocaleLabel = useMemo(() => {
    if (enabledPills.length <= 1) return null;
    const idx = enabledPills.findIndex((p) => p.code === activeLocale);
    return enabledPills[(idx + 1) % enabledPills.length]?.label || null;
  }, [enabledPills, activeLocale]);

  const handleRitualsScroll = () => {
    const track = ritualsTrackRef.current;
    if (!track || !track.clientWidth) return;
    const step = track.firstElementChild
      ? (track.firstElementChild as HTMLElement).offsetWidth + 24
      : track.clientWidth * 0.8;
    const idx = Math.round(track.scrollLeft / Math.max(1, step));
    setActiveRitualIdx(Math.min(RITUAL_FOLIOS.length - 1, Math.max(0, idx)));
  };

  const scrollToRitual = (index: number) => {
    const track = ritualsTrackRef.current;
    if (!track) return;
    const clamped = Math.min(RITUAL_FOLIOS.length - 1, Math.max(0, index));
    const el = track.children[clamped] as HTMLElement | undefined;
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
    setActiveRitualIdx(clamped);
  };

  const scrollToTop = () => {
    const candidate = rootRef.current?.closest('.weds-viewport-shell') as HTMLElement | null;
    if (candidate && candidate.scrollTop > 0) {
      candidate.scrollTo({ top: 0, behavior: 'smooth' });
    } else {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const welcomeWords = (
    resolvedWelcome ||
    `Together with their families, ${partner1} and ${partner2} invite you to gather in ${cover.venueCity} for three sunlit days of rituals, music, and a lifetime promise.`
  )
    .trim()
    .split(/\s+/);

  return (
    <MotionConfig reducedMotion="user">
      <div
        ref={rootRef}
        style={{
          ...themeVars,
          backgroundColor: 'var(--wed-bg)',
          color: 'var(--inv-ink, var(--wed-ink))',
        }}
        className="relative min-h-[100dvh] w-full overflow-x-clip selection:bg-[color:var(--wed-accent)]/25"
      >
        {/* Fine cotton-paper texture across full screen */}
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 z-0 opacity-[0.38]"
          style={{
            backgroundImage:
              'radial-gradient(color-mix(in srgb, var(--wed-ink) 7%, transparent) 0.65px, transparent 0.65px), radial-gradient(color-mix(in srgb, var(--wed-accent) 11%, transparent) 0.65px, transparent 0.65px)',
            backgroundSize: '22px 22px',
            backgroundPosition: '0 0, 11px 11px',
          }}
        />

        {/* ── FULL EDGE-TO-EDGE STORYBOOK INVITATION (Opens Directly into the Story Flow) ── */}
        <main
          className="relative z-10 w-full max-w-[440px] mx-auto pb-28 shadow-[0_0_95px_-30px_rgba(0,0,0,0.22)]"
          style={{ backgroundColor: 'var(--wed-bg)' }}
        >
          {/* Bare Reading Progress Hairline */}
          <div className="sticky top-0 inset-x-0 z-50 h-[2px] w-full bg-black/5 dark:bg-white/10">
            <motion.div
              style={{ scaleX: smoothDoc, backgroundColor: 'var(--wed-accent)' }}
              className="h-full w-full origin-left"
            />
          </div>

          {/* Ultra-Minimal Top Navigation Bar (Monogram + Language Toggle only — Zero Pass/Share/Seal) */}
          <nav
            aria-label="Invitation controls"
            className="sticky top-0 z-40 px-5 pt-2.5 pb-3 flex items-center justify-between text-xs backdrop-blur-md"
            style={{
              background:
                'linear-gradient(180deg, color-mix(in srgb, var(--wed-bg) 94%, transparent) 0%, color-mix(in srgb, var(--wed-bg) 82%, transparent) 72%, transparent 100%)',
            }}
          >
            <button
              type="button"
              onClick={scrollToTop}
              className="min-h-[40px] px-1 weds-editorial-heading text-sm font-semibold text-[color:var(--wed-ink)] cursor-pointer"
            >
              {monogram}
            </button>

            {nextLocaleLabel && (
              <button
                type="button"
                onClick={handleCycleLocale}
                className="min-h-[40px] px-1 inline-flex items-center font-medium text-[color:var(--wed-primary)] underline underline-offset-4 cursor-pointer"
              >
                {nextLocaleLabel}
              </button>
            )}
          </nav>

          {/* ════════════════════════════════════════════════════════════════
              SCENE 1 (Sticky 215dvh Opening Courtyard Archway Portal):
              Transparent Scalloped Arch (`arch-frame.webp`) zooming past `peacock-chandelier.webp`
              into the sunlit Aangan (`aangan-courtyard.webp`) right from frame 1
             ════════════════════════════════════════════════════════════════ */}
          <section ref={scene1Ref} className="relative h-[215dvh] -mt-12">
            <div className="sticky top-0 h-[100dvh] w-full overflow-hidden">
              {/* Layer 0: Deep Palace Courtyard zooming & descending smoothly */}
              <motion.div
                style={{ scale: courtyardScale, y: courtyardY }}
                initial={{ opacity: 0, scale: 1.08 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ duration: 1.05, ease: STORY_EASE }}
                className="absolute inset-0 will-change-transform origin-center"
              >
                <img
                  src={cover.customCoverBannerUrl || '/weds/story-royal-aangan/aangan-courtyard.webp'}
                  alt={`${partner1} and ${partner2} sunlit celebration courtyard`}
                  className="w-full h-full object-cover object-center"
                />
                <div
                  aria-hidden="true"
                  className="absolute inset-0"
                  style={{
                    background: isDarkTheme
                      ? 'linear-gradient(180deg, rgba(16,14,16,0.52) 0%, rgba(16,14,16,0.28) 46%, var(--wed-bg) 100%)'
                      : 'linear-gradient(180deg, rgba(255,250,240,0.62) 0%, rgba(255,250,240,0.18) 44%, var(--wed-bg) 98%)',
                  }}
                />
              </motion.div>

              {/* Layer 1: Couple Display Typography Centered Inside the Courtyard Vista */}
              <motion.div
                style={{ y: coupleStageY, opacity: coupleStageOpacity }}
                initial={{ opacity: 0, y: 18 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.9, delay: 0.12, ease: STORY_EASE }}
                className="relative z-10 h-full flex flex-col items-center justify-center text-center px-8 pt-10 pb-24 will-change-transform"
              >
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-10 top-1/2 -translate-y-1/2 h-56 rounded-full blur-2xl opacity-75"
                  style={{
                    background: isDarkTheme
                      ? 'radial-gradient(circle, rgba(20,16,18,0.82), transparent 72%)'
                      : 'radial-gradient(circle, color-mix(in srgb, var(--wed-bg) 88%, transparent), transparent 74%)',
                  }}
                />

                <div className="relative space-y-2.5">
                  {crestText && (
                    <p className="weds-editorial-heading text-xs italic text-[color:var(--wed-primary)]">
                      {crestText}
                    </p>
                  )}

                  <div className="space-y-0.5 pt-1">
                    <motion.h1
                      style={{ x: partner1ShiftX }}
                      className="weds-editorial-heading capitalize text-[3rem] sm:text-[3.3rem] leading-[0.95] font-semibold text-[color:var(--wed-ink)] will-change-transform"
                    >
                      {partner1}
                    </motion.h1>
                    <p className="weds-editorial-heading text-2xl italic text-[color:var(--wed-accent)]">
                      {isHindi ? 'एवं' : 'and'}
                    </p>
                    <motion.h1
                      style={{ x: partner2ShiftX }}
                      className="weds-editorial-heading capitalize text-[3rem] sm:text-[3.3rem] leading-[0.95] font-semibold text-[color:var(--wed-ink)] will-change-transform"
                    >
                      {partner2}
                    </motion.h1>
                  </div>

                  <p className="text-xs font-medium text-[color:var(--wed-ink)]/85 weds-tabular pt-2">
                    {dateRangeLabel} · {cover.venueCity}
                  </p>
                </div>
              </motion.div>

              {/* Layer 2: Transparent Scalloped Floral Mughal Archway (`arch-frame.webp`) zooming past camera */}
              <motion.div
                style={{ scale: archForegroundScale, opacity: archForegroundOpacity }}
                initial={{ opacity: 0, scale: 1.06 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ duration: 0.95, ease: STORY_EASE }}
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 z-20 origin-center will-change-transform"
              >
                <img
                  src="/weds/story-royal-aangan/arch-frame.webp"
                  alt=""
                  className="w-full h-full object-cover object-top"
                />
              </motion.div>

              {/* Layer 3: Swaying Peacock Chandelier hanging overlapping the Arch Crown below Nav */}
              <motion.div
                style={{ y: chandelierY, opacity: chandelierOpacity }}
                initial={{ opacity: 0, y: -14 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.9, delay: 0.18, ease: STORY_EASE }}
                aria-hidden="true"
                className="pointer-events-none absolute top-11 left-1/2 -translate-x-1/2 z-30 w-24 h-24 origin-top will-change-transform"
              >
                <motion.img
                  animate={{ rotate: [-1.5, 1.5, -1.5] }}
                  transition={{ duration: 6.5, repeat: Infinity, ease: 'easeInOut' }}
                  src="/weds/story-royal-aangan/peacock-chandelier.webp"
                  alt=""
                  className="w-full h-full object-contain drop-shadow-md origin-top"
                />
              </motion.div>

              {/* Minimal Vertical Hairline Scroll Cue */}
              <motion.div
                style={{ opacity: scrollHintOpacity }}
                aria-hidden="true"
                className="pointer-events-none absolute bottom-16 inset-x-0 z-30 flex flex-col items-center gap-2"
              >
                <span className="weds-editorial-heading text-xs italic text-[color:var(--wed-ink)]/80">
                  {isHindi ? 'नीचे स्क्रॉल करें' : 'Scroll to walk inside'}
                </span>
                <motion.span
                  animate={{ scaleY: [0.6, 1.15, 0.6], opacity: [0.45, 0.9, 0.45] }}
                  transition={{ duration: 2.2, repeat: Infinity, ease: 'easeInOut' }}
                  className="w-[1px] h-7 origin-top"
                  style={{ backgroundColor: 'var(--wed-accent)' }}
                />
              </motion.div>
            </div>
          </section>

          {/* ════════════════════════════════════════════════════════════════
              SCENE 2: Sanctuary & Family Blessing (`mandala-branch.webp` overlapping bare parchment)
             ════════════════════════════════════════════════════════════════ */}
          <section
            ref={scene2Ref}
            className="relative z-20 -mt-12 pt-14 pb-16 px-7 overflow-hidden"
            style={{ backgroundColor: 'var(--wed-bg)' }}
          >
            {/* Overlapping Cobalt Mandala & Flowering Branch bleeding dramatically from right edge */}
            <motion.img
              style={{ y: mandalaY, rotate: mandalaRotate, scale: mandalaScale }}
              src="/weds/story-royal-aangan/mandala-branch.webp"
              alt=""
              aria-hidden="true"
              className="pointer-events-none absolute -right-14 top-6 w-[240px] h-auto opacity-95 will-change-transform"
            />

            <motion.div style={{ y: greetingY }} className="relative z-10 max-w-[235px] pt-24 space-y-5 will-change-transform">
              <p className="weds-editorial-heading text-sm italic text-[color:var(--wed-primary)]">
                {isHindi ? 'परिवारों के आशीर्वाद सहित' : 'With the blessings of our families'}
              </p>

              <h2 className="weds-editorial-heading text-[2rem] leading-[1.15] font-semibold text-[color:var(--wed-ink)]">
                {resolvedGreeting}
              </h2>

              <div className="weds-ornamental-divider w-20" />

              <p className="weds-editorial-heading text-[1.15rem] leading-[1.6] text-[color:var(--wed-ink)]">
                {welcomeWords.map((word, idx) => (
                  <IlluminatedWord
                    key={`${word}-${idx}`}
                    word={word}
                    index={idx}
                    total={welcomeWords.length}
                    progress={smoothS2}
                  />
                ))}
              </p>
            </motion.div>
          </section>

          {/* ════════════════════════════════════════════════════════════════
              SCENE 3: Interlocking Collage (`kalire-hands.webp` + `henna-feet.webp`)
              Direct canvas cutouts + Editorial Mid-Scroll CTA ("Confirm your slot")
             ════════════════════════════════════════════════════════════════ */}
          <section className="relative z-20 pt-2 pb-16 overflow-x-clip">
            {/* Beat 3A: Kalire Hands bleeding seamlessly on the left */}
            <div ref={scene3ARef} className="relative min-h-[430px]">
              <motion.div
                style={{ y: kalireY, scale: kalireScale }}
                className="w-[82%] -ml-4 will-change-transform"
              >
                <img
                  src="/weds/story-royal-aangan/kalire-hands.webp"
                  alt="Bride and groom holding hands adorned with red chooda bangles and golden kalire"
                  loading="lazy"
                  className="w-full aspect-[5/7] object-cover"
                  style={{
                    WebkitMaskImage:
                      'linear-gradient(180deg, transparent 0%, #000 18%, #000 78%, transparent 100%), linear-gradient(90deg, #000 58%, transparent 98%)',
                    maskImage:
                      'linear-gradient(180deg, transparent 0%, #000 18%, #000 78%, transparent 100%), linear-gradient(90deg, #000 58%, transparent 98%)',
                    WebkitMaskComposite: 'source-in',
                    maskComposite: 'intersect',
                  }}
                />
              </motion.div>

              <motion.div
                style={{ y: kalireTextY }}
                className="relative z-10 -mt-20 ml-auto w-[82%] pr-7 pl-4 text-right space-y-2 will-change-transform"
              >
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute -inset-4 -z-10 blur-xl opacity-85"
                  style={{
                    background:
                      'radial-gradient(ellipse at 65% 50%, var(--wed-bg) 42%, transparent 80%)',
                  }}
                />
                <h3 className="weds-editorial-heading text-[1.75rem] leading-tight font-semibold text-[color:var(--wed-ink)]">
                  {isHindi ? 'दो हाथ, एक अनकहा वादा' : 'Two hands, one quiet certainty'}
                </h3>
                <p className="text-sm leading-relaxed text-[color:var(--wed-muted-ink)]">
                  {isHindi
                    ? 'हँसी, लम्बी बातें और अनगिनत छोटी यादें जो जीवन भर के साथ में बदल गईं।'
                    : 'What began in effortless conversations gently became shared mornings, late-night tea, and choosing one another every day.'}
                </p>
              </motion.div>
            </div>

            {/* Beat 3B: Transparent Cutout Henna Feet overlapping upward + Organic Mid-Story Slot CTA */}
            <div ref={scene3BRef} className="relative -mt-4 pt-2 min-h-[390px]">
              <motion.div
                style={{ y: feetY, rotate: feetRotate }}
                className="w-[82%] ml-auto -mr-4 relative z-10 will-change-transform"
              >
                <img
                  src="/weds/story-royal-aangan/henna-feet.webp"
                  alt="Mehendi adorned bridal feet with silver anklets stepping beside the groom"
                  loading="lazy"
                  className="w-full h-auto object-contain drop-shadow-[0_18px_28px_rgba(24,16,14,0.12)]"
                  style={{
                    WebkitMaskImage:
                      'linear-gradient(180deg, transparent 0%, #000 22%, #000 94%, transparent 100%)',
                    maskImage:
                      'linear-gradient(180deg, transparent 0%, #000 22%, #000 94%, transparent 100%)',
                  }}
                />
              </motion.div>

              <motion.div
                style={{ y: feetTextY }}
                className="relative z-20 -mt-14 w-[78%] pl-7 pr-4 space-y-3 will-change-transform"
              >
                <h3 className="weds-editorial-heading text-[1.75rem] leading-tight font-semibold text-[color:var(--wed-ink)]">
                  {isHindi ? 'सात कदम आगे की ओर' : 'Seven steps forward'}
                </h3>
                <p className="text-sm leading-relaxed text-[color:var(--wed-muted-ink)]">
                  {isHindi
                    ? 'मेहंदी की खुशबू, पायल की झंकार और अपनों के बीच जश्न का हर पल।'
                    : 'Fragrant henna, silver anklets, courtyard songs drifting till dusk, and loved ones gathering from near and far.'}
                </p>
                <div className="pt-1">
                  <button
                    type="button"
                    onClick={onOpenRsvpSheet}
                    className="min-h-[42px] px-5 rounded-full border border-[color:var(--wed-primary)]/45 bg-[color:var(--wed-bg)]/85 text-xs font-medium tracking-wide text-[color:var(--wed-primary)] hover:bg-[color:var(--wed-primary)] hover:text-[color:var(--wed-primary-ink)] transition-colors cursor-pointer"
                  >
                    {isHindi ? 'अपना स्लॉट कन्फर्म करें' : 'Confirm your slot'}
                  </button>
                </div>
              </motion.div>
            </div>
          </section>

          {/* ════════════════════════════════════════════════════════════════
              SCENE 4: Sunlit Morning Aangan (`temple-pillar.webp` tall architectural anchor)
             ════════════════════════════════════════════════════════════════ */}
          <section
            ref={scene4Ref}
            className="relative z-20 pt-12 pb-10 px-7 overflow-hidden"
            style={{ backgroundImage: haldiSunlightWash }}
          >
            {/* Tall Carved Wood Pillar & Jasmines drifting on right margin */}
            <motion.img
              style={{ y: pillarY }}
              src="/weds/story-royal-aangan/temple-pillar.webp"
              alt="Carved temple pillar adorned with mogra garlands, banana leaves, and standing brass diya"
              loading="lazy"
              className="pointer-events-none absolute -right-5 top-4 w-[56%] max-w-[245px] h-auto object-contain will-change-transform"
            />

            <motion.div
              style={{ y: haldiTextY }}
              className="relative z-10 w-[64%] space-y-4 py-8 will-change-transform"
            >
              <p className="weds-editorial-heading text-xs italic text-[color:var(--wed-primary)]">
                {isHindi ? 'सुबह की धूप और मोगरा' : 'Morning Courtyard'}
              </p>

              <h2 className="weds-editorial-heading text-[1.95rem] leading-[1.12] font-semibold text-[color:var(--wed-ink)]">
                {isHindi ? 'हल्दी की रौनक व मेहंदी की गूँज' : 'Haldi warmth & jasmine garlands'}
              </h2>

              <p className="text-sm leading-relaxed text-[color:var(--wed-muted-ink)]">
                Turmeric bowls, brass urlis brimming with marigolds, folk songs under dappled courtyard leaves.
              </p>

              <p className="weds-editorial-heading text-sm italic text-[color:var(--wed-ink)] pt-1">
                {isHindi ? 'पहनावा — गेंदा, हाथीदांत और सेज' : 'Dressed in marigold, ivory & sage'}
              </p>
            </motion.div>
          </section>

          {/* ════════════════════════════════════════════════════════════════
              SCENE 5 (Sticky 150dvh Panorama):
              Royal Baraat Miniature Procession (`baraat-fresco.webp`) + Mid-Story "Book RSVP"
             ════════════════════════════════════════════════════════════════ */}
          <section ref={scene5Ref} className="relative z-20 h-[150dvh]">
            <div className="sticky top-0 h-[100dvh] flex flex-col justify-center pt-6 overflow-hidden">
              <motion.div
                style={{ y: baraatCaptionY, opacity: baraatCaptionOpacity }}
                className="px-7 pb-5 text-center space-y-1.5 will-change-transform"
              >
                <p className="weds-editorial-heading text-xs italic text-[color:var(--wed-primary)]">
                  {isHindi ? 'संध्या से भोर तक' : 'Evening into Starlight'}
                </p>
                <h2 className="weds-editorial-heading text-[2rem] leading-[1.1] font-semibold text-[color:var(--wed-ink)]">
                  {isHindi ? 'शाही बारात, संगीत व पावन फेरे' : 'The Baraat, Sangeet & Pheras'}
                </h2>
              </motion.div>

              {/* Full-Bleed Horizontally March-Synced Miniature Fresco */}
              <div
                className="relative w-full h-[46dvh] overflow-hidden"
                style={{
                  WebkitMaskImage:
                    'linear-gradient(180deg, transparent 0%, #000 12%, #000 88%, transparent 100%)',
                  maskImage:
                    'linear-gradient(180deg, transparent 0%, #000 12%, #000 88%, transparent 100%)',
                }}
              >
                <motion.img
                  style={{ x: baraatX, scale: baraatScale }}
                  src="/weds/story-royal-aangan/baraat-fresco.webp"
                  alt="Hand-painted Indian wedding baraat procession with caparisoned elephant, horses, and musicians"
                  loading="lazy"
                  className="h-full w-[148%] max-w-none object-cover object-bottom will-change-transform"
                />
              </div>

              <motion.div
                style={{ y: baraatCaptionY, opacity: baraatCaptionOpacity }}
                className="px-8 pt-5 text-center space-y-3 will-change-transform"
              >
                <p className="text-sm leading-relaxed text-[color:var(--wed-muted-ink)] max-w-[300px] mx-auto">
                  {cover.publicCeremonyCount && cover.publicCeremonyCount > 0
                    ? `${cover.publicCeremonyCount} intimate gatherings in ${cover.venueCity} — from midnight melodies to sacred vows.`
                    : `Torchlit processions, family dances, and seven promises beneath open ${cover.venueCity} skies.`}
                </p>
                <div>
                  <button
                    type="button"
                    onClick={onOpenRsvpSheet}
                    className="min-h-[42px] px-6 rounded-full border border-[color:var(--wed-primary)]/45 bg-[color:var(--wed-bg)]/85 text-xs font-medium tracking-wide text-[color:var(--wed-primary)] hover:bg-[color:var(--wed-primary)] hover:text-[color:var(--wed-primary-ink)] transition-colors cursor-pointer"
                  >
                    {isHindi ? 'RSVP बुक करें' : 'Book RSVP'}
                  </button>
                </div>
              </motion.div>
            </div>
          </section>

          {/* ════════════════════════════════════════════════════════════════
              SCENE 6: Nocturnal Manuscript Folios — Rituals Gently Explained
             ════════════════════════════════════════════════════════════════ */}
          <section
            className="relative z-20 -mt-10 pt-24 pb-20 text-[#FAF4EB] overflow-hidden"
            style={{
              background:
                'linear-gradient(180deg, var(--wed-bg) 0%, #141113 10%, #141113 90%, var(--wed-bg) 100%)',
            }}
          >
            <div className="px-7 mb-9 space-y-2">
              <p
                className="weds-editorial-heading text-xs italic"
                style={{ color: '#D9A74A' }}
              >
                {isHindi ? 'सात फेरों का भाव' : 'For every guest'}
              </p>
              <h2
                className="weds-editorial-heading text-[2rem] leading-tight font-semibold"
                style={{ color: '#FAF4EB' }}
              >
                {isHindi ? 'विवाह की परंपराएं' : 'The Rituals, Gently Told'}
              </h2>
              <p className="text-xs" style={{ color: '#C8BCB0' }}>
                {isHindi ? 'पढ़ने के लिए बाएँ स्वाइप करें' : 'Swipe calmly through each sacred moment'}
              </p>
            </div>

            {/* Horizontal Snap Folios — Separated cleanly by hairline gold rule, zero boxed cards */}
            <div
              ref={ritualsTrackRef}
              onScroll={handleRitualsScroll}
              className="flex gap-8 overflow-x-auto snap-x snap-mandatory px-7 pb-4 [&::-webkit-scrollbar]:hidden"
              style={{ scrollbarWidth: 'none' }}
            >
              {RITUAL_FOLIOS.map((folio) => (
                <article
                  key={folio.numeral}
                  className="snap-center shrink-0 w-[84%] pt-5 pb-6 border-t flex flex-col justify-between min-h-[205px]"
                  style={{ borderColor: 'rgba(217, 167, 74, 0.4)' }}
                >
                  <div className="space-y-3">
                    <span
                      className="weds-editorial-heading text-3xl font-light italic block"
                      style={{ color: '#D9A74A' }}
                    >
                      {folio.numeral}
                    </span>
                    <h3
                      className="weds-editorial-heading text-2xl font-semibold"
                      style={{ color: '#FAF4EB' }}
                    >
                      {isHindi ? folio.titleHi : folio.titleEn}
                    </h3>
                    <p className="text-sm leading-relaxed" style={{ color: '#DED5CA' }}>
                      {isHindi ? folio.descHi : folio.descEn}
                    </p>
                  </div>
                </article>
              ))}
            </div>

            {/* Ultra-minimal Hairline Indicators */}
            <div className="px-7 pt-5 flex items-center gap-2">
              {RITUAL_FOLIOS.map((folio, i) => (
                <button
                  key={folio.numeral}
                  type="button"
                  onClick={() => scrollToRitual(i)}
                  aria-label={`Read ritual ${folio.titleEn}`}
                  className={`h-[2px] transition-all cursor-pointer ${
                    activeRitualIdx === i ? 'w-7 bg-[#D9A74A]' : 'w-3 bg-white/25'
                  }`}
                />
              ))}
            </div>
          </section>

          {/* ════════════════════════════════════════════════════════════════
              SCENE 7: Twilight Courtyard Horizon, Hairline Countdown & Story RSVP Close
             ════════════════════════════════════════════════════════════════ */}
          <section ref={scene7Ref} className="relative z-20 pt-10 pb-8 overflow-hidden">
            {/* Feathered Courtyard Encore */}
            <div
              className="relative h-64 w-full overflow-hidden"
              style={{
                WebkitMaskImage:
                  'linear-gradient(180deg, transparent 0%, #000 18%, #000 72%, transparent 100%)',
                maskImage:
                  'linear-gradient(180deg, transparent 0%, #000 18%, #000 72%, transparent 100%)',
              }}
            >
              <motion.img
                style={{ scale: finaleCourtyardScale }}
                src="/weds/story-royal-aangan/aangan-courtyard.webp"
                alt="Evening palace courtyard lit for wedding celebration"
                loading="lazy"
                className="w-full h-full object-cover will-change-transform"
              />
            </div>

            <motion.div
              style={{ y: finaleTextY }}
              className="px-7 -mt-6 text-center space-y-8 will-change-transform"
            >
              {/* Bare Serif Countdown with Vertical Gold Hairlines */}
              {!countdown || countdown.mode === 'upcoming' ? (
                <div className="space-y-3">
                  <p className="weds-editorial-heading text-xs italic text-[color:var(--wed-primary)]">
                    {isHindi ? 'शुभ घड़ी की प्रतीक्षा में' : 'Counting the days until we gather'}
                  </p>
                  <div className="grid grid-cols-4 items-center divide-x divide-[color:var(--wed-accent)]/30 py-2">
                    {[
                      { val: countdown ? String(countdown.days).padStart(2, '0') : '--', label: isHindi ? 'दिन' : 'Days' },
                      { val: countdown ? String(countdown.hours).padStart(2, '0') : '--', label: isHindi ? 'घंटे' : 'Hours' },
                      { val: countdown ? String(countdown.minutes).padStart(2, '0') : '--', label: isHindi ? 'मिनट' : 'Mins' },
                      { val: countdown ? String(countdown.seconds).padStart(2, '0') : '--', label: isHindi ? 'सेकंड' : 'Secs' },
                    ].map((u) => (
                      <div key={u.label} className="px-1">
                        <div className="weds-editorial-heading text-[2rem] leading-none font-semibold weds-tabular text-[color:var(--wed-ink)]">
                          {u.val}
                        </div>
                        <div className="text-[11px] text-[color:var(--wed-muted-ink)] mt-1.5">
                          {u.label}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                <p className="weds-editorial-heading text-2xl font-semibold text-[color:var(--wed-primary)]">
                  {countdown.mode === 'today'
                    ? isHindi
                      ? 'उत्सव की शुरुआत आज'
                      : 'The celebrations begin today'
                    : isHindi
                      ? 'शुभ विवाह संपन्न'
                      : 'A lifetime begun together'}
                </p>
              )}

              <div className="weds-ornamental-divider w-20 mx-auto" />

              {/* Pure Invitation Closing RSVP Actions (No Pass / OTP / QR jargon) */}
              <div className="space-y-5">
                {personalized && (
                  <p className="weds-editorial-heading text-lg italic text-[color:var(--wed-ink)]">
                    {isHindi
                      ? `${personalizedScopeLabel} के लिए सादर निमंत्रण`
                      : `Warmly awaiting ${personalizedScopeLabel}`}
                  </p>
                )}

                {declineControl?.declineSaved ? (
                  <p className="text-sm text-[color:var(--wed-ink)]">
                    {t('msg_decline_thanks')}
                  </p>
                ) : (
                  <div className="space-y-4">
                    <p className="text-sm leading-relaxed text-[color:var(--wed-muted-ink)] max-w-[290px] mx-auto">
                      {isHindi
                        ? `${cover.venueCity} में हमारे साथ उत्सव मनाने के लिए अपनी उपस्थिति कन्फर्म करें।`
                        : `Reserve your presence and confirm your family’s celebrations in ${cover.venueCity}.`}
                    </p>

                    <div className="flex flex-col items-center gap-3">
                      <button
                        type="button"
                        onClick={onOpenRsvpSheet}
                        className="min-h-[48px] px-9 rounded-full bg-[color:var(--wed-primary)] text-[color:var(--wed-primary-ink)] font-medium text-sm tracking-wide inline-flex items-center justify-center shadow-sm cursor-pointer hover:scale-[1.02] transition-transform"
                      >
                        {isHindi ? 'अपना स्लॉट कन्फर्म करें' : 'Confirm your slot'}
                      </button>

                      {personalized && declineControl && (
                        <button
                          type="button"
                          onClick={() => declineControl.setShowDeclineBox((v) => !v)}
                          className="min-h-[40px] px-3 text-xs text-[color:var(--wed-muted-ink)] underline underline-offset-4 cursor-pointer"
                        >
                          {t('cta_no_unable')}
                        </button>
                      )}
                    </div>
                  </div>
                )}

                {declineControl?.showDeclineBox && !declineControl.declineSaved && (
                  <form onSubmit={declineControl.onSubmitDecline} className="pt-2 space-y-3 text-left">
                    <label className="block space-y-1.5">
                      <span className="text-xs text-[color:var(--wed-muted-ink)]">
                        {t('label_blessing_note')}
                      </span>
                      <textarea
                        rows={2}
                        value={declineControl.blessingNote}
                        onChange={(e) => declineControl.setBlessingNote(e.target.value)}
                        placeholder="Write warm blessings for the couple..."
                        className="w-full rounded-xl p-3 text-base bg-[color:var(--wed-surface)] border border-[color:var(--wed-accent)]/35 text-[color:var(--wed-ink)] focus:outline-none"
                      />
                    </label>
                    {declineControl.declineError && (
                      <p className="text-xs text-red-700">{declineControl.declineError}</p>
                    )}
                    <button
                      type="submit"
                      disabled={declineControl.declining}
                      className="w-full min-h-[44px] rounded-full bg-[color:var(--wed-ink)] text-[color:var(--wed-bg)] text-sm font-medium cursor-pointer"
                    >
                      {declineControl.declining ? 'Saving…' : t('cta_confirm_decline')}
                    </button>
                  </form>
                )}
              </div>

              {/* Quiet Editorial Signature */}
              <footer className="pt-6 pb-4 space-y-1.5 text-center">
                <p className="weds-editorial-heading capitalize text-lg font-medium text-[color:var(--wed-ink)]">
                  {partner1} &amp; {partner2}
                </p>
                <p className="text-xs text-[color:var(--wed-muted-ink)] weds-tabular">
                  {dateRangeLabel} · {cover.venueCity}
                </p>
              </footer>
            </motion.div>
          </section>

          {/* ── SINGLE FLOATING E-COMMERCE-STYLE `Book RSVP` ACTION ── */}
          <motion.div
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.35, duration: 0.45, ease: STORY_EASE }}
            className="fixed bottom-[max(1rem,env(safe-area-inset-bottom))] left-1/2 -translate-x-1/2 z-40 pointer-events-none"
          >
            <button
              type="button"
              onClick={onOpenRsvpSheet}
              className="pointer-events-auto min-h-[46px] px-9 rounded-full bg-[color:var(--wed-primary)] text-[color:var(--wed-primary-ink)] font-medium text-sm tracking-wider inline-flex items-center justify-center shadow-[0_14px_34px_-10px_rgba(0,0,0,0.48)] border border-white/20 hover:scale-[1.02] active:scale-[0.98] transition-transform cursor-pointer whitespace-nowrap"
            >
              {isHindi ? 'RSVP बुक करें' : 'Book RSVP'}
            </button>
          </motion.div>
        </main>
      </div>
    </MotionConfig>
  );
}
