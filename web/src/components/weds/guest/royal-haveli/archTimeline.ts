'use client';

import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

let stConfigured = false;
export function ensureMobileSmoothScrollTrigger() {
  if (stConfigured || typeof window === 'undefined') return;
  stConfigured = true;
  gsap.registerPlugin(ScrollTrigger);
  ScrollTrigger.config({
    ignoreMobileResize: true,
    autoRefreshEvents: 'visibilitychange,DOMContentLoaded,load',
  });
}

function getResponsiveScrub(): number | boolean {
  if (typeof window === 'undefined') return 0.3;
  return window.matchMedia?.('(pointer: coarse)').matches ? true : 0.3;
}

export interface ArchSpec {
  previewHold: number;
  zoom: number;
  readHold: number;
}

export interface VideoArchSpec {
  previewHold: number;
  zoom: number;
  sceneryHold: number;
  cardFadeIn: number;
  readHold: number;
}

export const ARCH_DEFAULT: ArchSpec = { previewHold: 15, zoom: 30, readHold: 100 };
export const ARCH_LONG: ArchSpec = { previewHold: 15, zoom: 30, readHold: 120 };

export const VIDEO_ARCH_SPEC: VideoArchSpec = {
  previewHold: 15,
  zoom: 30,
  sceneryHold: 35,
  cardFadeIn: 12,
  readHold: 100,
};

export const VIDEO_SANGEET_SPEC: VideoArchSpec = {
  previewHold: 0,
  zoom: 0,
  sceneryHold: 35,
  cardFadeIn: 12,
  readHold: 100,
};

export const archTravel = (s: ArchSpec): number => s.previewHold + s.zoom + s.readHold;

export const videoArchTravel = (s: VideoArchSpec): number =>
  s.previewHold + s.zoom + s.sceneryHold + s.cardFadeIn + s.readHold;

// Match `sticky top-0 h-[100lvh]` backdrop height + immutable `svh` travel so mobile URL/bottom bars
// never resize stages or shift document scrollHeight while scrolling.
export const sectionHeightDvh = (travelDvh: number): string =>
  `calc(100lvh + ${travelDvh}svh)`;

/**
 * Shared Stage A -> Portal Zoom -> Zero-Ghosting -> Steady Stage C Pinned Hold timeline.
 * Timeline units map 1:1 to dvh of scroll (`tl.set({}, {}, totalTravel)` locks totalDuration).
 */
export function buildPlainArchTimeline(
  sectionEl: HTMLElement,
  spec: ArchSpec,
  callbacks?: {
    onEnter?: () => void;
    onEnterBack?: () => void;
    onLeave?: () => void;
    onLeaveBack?: () => void;
  }
) {
  ensureMobileSmoothScrollTrigger();
  const isTouch = typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches;

  // On touch phones, use discrete GPU CSS stage transitions (0 -> 1) with hysteresis (no half-zoom or flicker)
  if (isTouch) {
    sectionEl.dataset.rhArchKind = 'plain';
    sectionEl.dataset.rhArchStage = '0';
    return ScrollTrigger.create({
      trigger: sectionEl,
      start: 'top top',
      end: 'bottom bottom',
      onEnter: callbacks?.onEnter,
      onEnterBack: callbacks?.onEnterBack,
      onLeave: callbacks?.onLeave,
      onLeaveBack: callbacks?.onLeaveBack,
      onUpdate: (self) => {
        const cur = sectionEl.dataset.rhArchStage || '0';
        const p = self.progress;
        let next = cur;
        if (cur === '0' && p >= 0.1) next = '1';
        else if (cur === '1' && p < 0.04) next = '0';
        if (cur !== next) sectionEl.dataset.rhArchStage = next;
      },
    });
  }

  const totalTravel = archTravel(spec);
  const stageA = sectionEl.querySelector('[data-rh-arch-stage-a]');
  const archFrame = sectionEl.querySelector('[data-rh-arch-frame]');
  const archVoid = sectionEl.querySelector('[data-rh-arch-void]');
  const stageCBg = sectionEl.querySelector('[data-rh-stage-c-bg]');
  const stageCCard = sectionEl.querySelector('[data-rh-stage-c-card]');

  const tl = gsap.timeline({
    scrollTrigger: {
      trigger: sectionEl,
      start: 'top top',
      end: 'bottom bottom',
      scrub: getResponsiveScrub(),
      onEnter: callbacks?.onEnter,
      onEnterBack: callbacks?.onEnterBack,
      onLeave: callbacks?.onLeave,
      onLeaveBack: callbacks?.onLeaveBack,
    },
  });

  // Initial states guaranteed clean at progress = 0 (zero Stage C overlap on entry)
  if (stageA) gsap.set(stageA, { autoAlpha: 1, scale: 1 });
  if (archFrame) gsap.set(archFrame, { scale: 1, autoAlpha: 1 });
  if (archVoid) gsap.set(archVoid, { scale: 1, autoAlpha: 1 });
  if (stageCBg) gsap.set(stageCBg, { autoAlpha: 0 });
  if (stageCCard) gsap.set(stageCCard, { autoAlpha: 0, scale: 0.96, y: 18 });

  const zoomStart = spec.previewHold; // 15
  const stageAEnd = zoomStart + 12; // 27 — Stage A is completely gone BEFORE Stage C starts at 30!
  const zoomEnd = zoomStart + spec.zoom; // 45

  // Stage A -> smooth dissolve before Stage C glides in
  if (stageA) {
    tl.to(stageA, { autoAlpha: 0, scale: 1.04, duration: 12, ease: 'power2.out' }, zoomStart);
  }

  // Jarokha zooms smoothly past viewport edges while Stage C backdrop fades in
  if (archFrame) {
    tl.to(archFrame, { scale: 2.9, duration: spec.zoom, ease: 'power2.inOut' }, zoomStart).to(
      archFrame,
      { autoAlpha: 0, duration: 12, ease: 'power1.out' },
      zoomStart + 16
    );
  }
  if (archVoid) {
    tl.to(archVoid, { scale: 2.9, duration: spec.zoom, ease: 'power2.inOut' }, zoomStart).to(
      archVoid,
      { autoAlpha: 0, duration: 10, ease: 'power1.out' },
      zoomStart + 14
    );
  }
  if (stageCBg) {
    tl.to(stageCBg, { autoAlpha: 1, duration: 14, ease: 'power1.inOut' }, zoomStart + 6);
  }

  // Stage C silk-scroll glides up gently and locks at y=0 for steady reading hold
  if (stageCCard) {
    tl.fromTo(
      stageCCard,
      { autoAlpha: 0, scale: 0.96, y: 18 },
      { autoAlpha: 1, scale: 1, y: 0, duration: 14, ease: 'power3.out' },
      stageAEnd + 2
    );
  }

  // Pin timeline total duration to totalTravel so `zoomEnd .. totalTravel` is a 100% still reading hold!
  tl.set({}, {}, totalTravel);
  void zoomEnd;
  return tl;
}

/**
 * Shared Video Portal Timeline:
 * Optional Arch -> Zoom -> Full-bleed Living Scenery Hold (`35dvh`) -> Frosted Scrim + Warm White Card (`100dvh` hold).
 */
export function buildVideoArchTimeline(
  sectionEl: HTMLElement,
  spec: VideoArchSpec,
  callbacks?: {
    onEnter?: () => void;
    onEnterBack?: () => void;
    onLeave?: () => void;
    onLeaveBack?: () => void;
    onUpdate?: (progress: number) => void;
    populateSceneryTweens?: (tl: gsap.core.Timeline, sceneryStart: number, sceneryEnd: number) => void;
  }
) {
  ensureMobileSmoothScrollTrigger();
  const isTouch = typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches;
  const hasArch = spec.zoom > 0;

  // On touch phones, use discrete GPU CSS stage transitions (0 -> 1 -> 2) with hysteresis
  if (isTouch) {
    sectionEl.dataset.rhArchKind = 'video';
    sectionEl.dataset.rhArchStage = hasArch ? '0' : '1';
    return ScrollTrigger.create({
      trigger: sectionEl,
      start: 'top top',
      end: 'bottom bottom',
      onEnter: callbacks?.onEnter,
      onEnterBack: callbacks?.onEnterBack,
      onLeave: callbacks?.onLeave,
      onLeaveBack: callbacks?.onLeaveBack,
      onUpdate: (self) => {
        callbacks?.onUpdate?.(self.progress);
        const cur = sectionEl.dataset.rhArchStage || (hasArch ? '0' : '1');
        const p = self.progress;
        let next = cur;
        if (hasArch) {
          if (cur === '0' && p >= 0.1) next = '1';
          else if (cur === '1' && p >= 0.4) next = '2';
          else if (cur === '2' && p < 0.32) next = '1';
          else if (cur === '1' && p < 0.04) next = '0';
        } else {
          if (cur === '1' && p >= 0.25) next = '2';
          else if (cur === '2' && p < 0.17) next = '1';
        }
        if (cur !== next) sectionEl.dataset.rhArchStage = next;
      },
    });
  }

  const totalTravel = videoArchTravel(spec);
  const stageA = sectionEl.querySelector('[data-rh-arch-stage-a]');
  const archFrame = sectionEl.querySelector('[data-rh-arch-frame]');
  const sceneryTitle = sectionEl.querySelector('[data-rh-pass1-title]');
  const stageCScrim = sectionEl.querySelector('[data-rh-stage-c-scrim]');
  const stageCCard = sectionEl.querySelector('[data-rh-stage-c-card]');

  const tl = gsap.timeline({
    scrollTrigger: {
      trigger: sectionEl,
      start: 'top top',
      end: 'bottom bottom',
      scrub: getResponsiveScrub(),
      onEnter: callbacks?.onEnter,
      onEnterBack: callbacks?.onEnterBack,
      onLeave: callbacks?.onLeave,
      onLeaveBack: callbacks?.onLeaveBack,
      onUpdate: callbacks?.onUpdate ? (self) => callbacks.onUpdate?.(self.progress) : undefined,
    },
  });

  const sceneryStart = spec.previewHold + spec.zoom; // 45 or 0
  const sceneryEnd = sceneryStart + spec.sceneryHold; // 80 or 35

  if (hasArch) {
    if (stageA) gsap.set(stageA, { autoAlpha: 1, scale: 1 });
    if (archFrame) gsap.set(archFrame, { scale: 1, autoAlpha: 1 });
    if (sceneryTitle) gsap.set(sceneryTitle, { autoAlpha: 0, y: 12 });
  } else {
    if (sceneryTitle) gsap.set(sceneryTitle, { autoAlpha: 1, y: 0 });
  }
  if (stageCScrim) gsap.set(stageCScrim, { autoAlpha: 0 });
  if (stageCCard) gsap.set(stageCCard, { autoAlpha: 0, scale: 0.72, y: 42 });

  if (hasArch) {
    const zoomStart = spec.previewHold;
    if (stageA) {
      tl.to(stageA, { autoAlpha: 0, scale: 1.05, duration: 12, ease: 'power1.in' }, zoomStart);
    }
    if (archFrame) {
      tl.to(archFrame, { scale: 3.0, duration: spec.zoom, ease: 'power2.inOut' }, zoomStart).to(
        archFrame,
        { autoAlpha: 0, duration: 12, ease: 'power1.out' },
        zoomStart + 16
      );
    }
    if (sceneryTitle) {
      tl.to(sceneryTitle, { autoAlpha: 1, y: 0, duration: 12, ease: 'power2.out' }, zoomStart + 18);
    }
  }

  // Optional Chandelier / Agni scenery choreography inside [sceneryStart, sceneryEnd]
  callbacks?.populateSceneryTweens?.(tl, sceneryStart, sceneryEnd);

  // Clean fade-out of scenery title before frosted card enters (zero ghost overlap)
  if (sceneryTitle) {
    tl.to(
      sceneryTitle,
      { autoAlpha: 0, y: -10, duration: 9, ease: 'power1.in' },
      Math.max(0, sceneryEnd - 9)
    );
  }

  // Stage C: Soft scrim + heirloom stationery card emerging gracefully from depth ("chote se bada / saamne se")
  if (stageCScrim) {
    tl.to(stageCScrim, { autoAlpha: 1, duration: 16, ease: 'power1.inOut' }, sceneryEnd);
  }
  if (stageCCard) {
    tl.fromTo(
      stageCCard,
      { autoAlpha: 0, scale: 0.72, y: 42 },
      { autoAlpha: 1, scale: 1, y: 0, duration: 20, ease: 'power3.out' },
      sceneryEnd + 2
    );
  }

  // Anchor timeline length so final `spec.readHold` dvh stays 100% steady & readable
  tl.set({}, {}, totalTravel);
  return tl;
}
