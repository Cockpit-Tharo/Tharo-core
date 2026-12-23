'use client';

import React, {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import {
  CalendarPlus,
  Check,
  ChevronDown,
  ExternalLink,
  Heart,
  KeyRound,
  MapPin,
  Music2,
  Phone,
  RotateCcw,
  Send,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import type { PublicInviteCoverData } from '../../themes/types';
import { weddingApiFetch } from '@/weds/lib/apiClient';
import { buildWeddingHref } from '@/weds/lib/routing';
import { useWeddingLocale } from '../../WeddingLocaleProvider';
import { EnterCelebrationLoginCard } from '../EnterCelebrationLoginCard';
import { GuestBottomNavShell } from '../GuestBottomNavShell';
import { JAROKHA_BOX_HEIGHT_DVH, JAROKHA_OPENING_BOX, ROYAL_HAVELI_ASSETS } from './assets';
import {
  ARCH_DEFAULT,
  ARCH_LONG,
  VIDEO_ARCH_SPEC,
  VIDEO_SANGEET_SPEC,
  buildPlainArchTimeline,
  buildVideoArchTimeline,
  ensureMobileSmoothScrollTrigger,
  sectionHeightDvh,
  videoArchTravel,
} from './archTimeline';
import { ArchFrame } from './ArchFrame';
import { GalleryHeritageChapter } from './GalleryHeritageChapter';
import { SHEHNAI_PRELUDE } from './royalHaveliCopy';
import {
  buildRoyalHaveliModel,
  downloadCeremonyIcs,
  submitRoyalHaveliRsvpMutation,
  type PendingRsvpReceipt,
  type RawHouseholdRecord,
  type RawPendingMemberRecord,
  type RoyalHaveliCeremonyItem,
  type RoyalHaveliPortalPayload,
  type RoyalHaveliTimelineChapter,
} from './RoyalHaveliAdapter';
import { AmbientStage } from './AmbientStage';
import { DoorCover } from './DoorCover';
import { FloatingHud, type HudChapterDot } from './FloatingHud';
import { HeritageSprite } from './HeritageSprite';
import { LivingFloraOverlay } from './LivingFloraOverlay';
import { PetalCanvas, type PetalCanvasHandle } from './PetalCanvas';
import { PlainHeritageCeremonySection } from './PlainHeritageCeremonySection';
import { RoyalCollageSpread } from './RoyalCollageSpread';
import { RoyalHaveliRsvpWizard } from './RoyalHaveliRsvpWizard';
import {
  RoyalHaveliClosingHierarchyBlock,
  RoyalHaveliCountdownBanner,
  RoyalHaveliCoupleTriviaCard,
  RoyalHaveliLineageCard,
  RoyalHaveliSplitContactsCard,
} from './RoyalHaveliFinaleExtras';
import {
  QuickCeremonyRsvpModal,
  RoyalHaveliMomentsLightbox,
  SangeetSongRequestModal,
} from './QuickRsvpAndSongModal';
import { SafeHeritageImage } from './SafeHeritageImage';
import { useAmbientWeddingAudio } from './useAmbientWeddingAudio';

gsap.registerPlugin(ScrollTrigger);

function subscribeReducedMotion(callback: () => void) {
  if (typeof window === 'undefined') return () => {};
  const mql = window.matchMedia('(prefers-reduced-motion: reduce)');
  mql.addEventListener('change', callback);
  return () => mql.removeEventListener('change', callback);
}

function getReducedMotionSnapshot(): boolean {
  if (typeof window === 'undefined') return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function getReducedMotionServerSnapshot(): boolean {
  return false;
}

function subscribeUrlSearch(callback: () => void) {
  if (typeof window === 'undefined') return () => {};
  window.addEventListener('popstate', callback);
  return () => window.removeEventListener('popstate', callback);
}

function getGalleryDemoSnapshot(): boolean {
  if (typeof window === 'undefined') return false;
  return new URLSearchParams(window.location.search).get('galleryDemo') === '1';
}

function getGalleryDemoServerSnapshot(): boolean {
  return false;
}

export interface RoyalHaveliStoryExperienceProps {
  cover: PublicInviteCoverData;
  host: string;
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
    accessMode?: 'public' | 'pending_open' | 'verified_session' | 'post_rsvp_auto_general';
    pendingRsvpAllowed?: boolean;
    isPostRsvpAutoGeneral?: boolean;
    recipientMember?: { memberId: string; fullName: string; salutation?: string } | null;
    pendingMembers?: RawPendingMemberRecord[];
    hasPrivateCeremoniesCount?: number;
    memberIdParam?: string | null;
    rsvpSubmittedByName?: string;
    householdVersion?: number;
  } | null;
  isPostRsvpAutoGeneral?: boolean;
  authenticatedDefaultSubpath?: string | null;
  isPlannerPreview?: boolean;
  resolvedGreeting: string;
  resolvedBlessing: string;
  resolvedWelcome: string;
  dateRangeLabel: string;
  onOpenAuthSheet: () => void;
}

const FINALE_SECTION_ID = 'rh-beat-finale';

function toShortChapterLabel(raw: string): string {
  const lower = raw.toLowerCase();
  if (/mehndi|mehendi|henna/.test(lower)) return 'MEHNDI';
  if (/haldi/.test(lower)) return 'HALDI';
  if (/myra|bhaat/.test(lower)) return 'MYRA';
  if (/sangeet|cocktail/.test(lower)) return 'SANGEET';
  if (/vivah|mandap|phera/.test(lower)) return 'MANDAP';
  if (/reception|banquet/.test(lower)) return 'RECEPTION';
  const head = raw.split(/[·&\-–—]/)[0]?.trim() || raw.trim();
  return head.length > 14 ? `${head.slice(0, 12)}…` : head.toUpperCase();
}

export function RoyalHaveliStoryExperience({
  cover,
  host,
  personalized,
  isPostRsvpAutoGeneral = false,
  authenticatedDefaultSubpath,
  isPlannerPreview = false,
  resolvedGreeting,
  resolvedBlessing,
  resolvedWelcome,
  dateRangeLabel,
  onOpenAuthSheet,
}: RoyalHaveliStoryExperienceProps) {
  const { activeLocale } = useWeddingLocale();
  const isHindi = activeLocale.startsWith('hi');

  const rootRef = useRef<HTMLDivElement | null>(null);
  const petalCanvasRef = useRef<PetalCanvasHandle | null>(null);
  const versionRef = useRef<number | undefined>(undefined);
  const convergenceBurstFiredRef = useRef(false);

  const reducedMotion = useSyncExternalStore(
    subscribeReducedMotion,
    getReducedMotionSnapshot,
    getReducedMotionServerSnapshot
  );

  // Task 2: ALWAYS show Beat 0 entrance doors on every open/reload (no auto-skip persistence)
  const [doorOpened, setDoorOpened] = useState(false);
  const [doorCycleKey, setDoorCycleKey] = useState(0);
  const [blessingCount, setBlessingCount] = useState(0);
  const galleryDemo = useSyncExternalStore(
    subscribeUrlSearch,
    getGalleryDemoSnapshot,
    getGalleryDemoServerSnapshot
  );
  const [portalData, setPortalData] = useState<RoyalHaveliPortalPayload | null>(null);
  const [identityConfirmed, setIdentityConfirmed] = useState(false);
  const [identityRejected, setIdentityRejected] = useState(false);
  const [justSubmittedReceipt, setJustSubmittedReceipt] = useState<PendingRsvpReceipt | null>(null);
  const [alreadySubmittedConflict, setAlreadySubmittedConflict] = useState(false);
  const [nightFloraActive, setNightFloraActive] = useState(false);
  const [activeSectionId, setActiveSectionId] = useState('rh-beat-1');
  const [beat1ChevronDismissed, setBeat1ChevronDismissed] = useState(false);
  const chevronDismissedRef = useRef(false);

  // One-shot dismiss for Beat 1 chevron past 3% scroll with zero React re-renders on every frame
  useEffect(() => {
    if (!doorOpened || chevronDismissedRef.current || typeof window === 'undefined') return;
    const onFirstScroll = () => {
      const maxScroll = Math.max(
        1,
        document.documentElement.scrollHeight - window.innerHeight
      );
      if (window.scrollY / maxScroll >= 0.03 && !chevronDismissedRef.current) {
        chevronDismissedRef.current = true;
        setBeat1ChevronDismissed(true);
        window.removeEventListener('scroll', onFirstScroll);
      }
    };
    window.addEventListener('scroll', onFirstScroll, { passive: true });
    return () => window.removeEventListener('scroll', onFirstScroll);
  }, [doorOpened]);

  useLayoutEffect(() => {
    if (typeof window === 'undefined') return;
    if ('scrollRestoration' in window.history) {
      window.history.scrollRestoration = 'manual';
    }
    window.scrollTo(0, 0);
    return () => {
      if ('scrollRestoration' in window.history) {
        window.history.scrollRestoration = 'auto';
      }
    };
  }, []);

  // Interactive modals
  const [quickRsvpCeremony, setQuickRsvpCeremony] = useState<RoyalHaveliCeremonyItem | null>(null);
  const [songModalOpen, setSongModalOpen] = useState(false);
  const [lightboxIdx, setLightboxIdx] = useState<number | null>(null);

  const fetchPortalData = useCallback(async (): Promise<RoyalHaveliPortalPayload | null> => {
    try {
      if (authenticatedDefaultSubpath || personalized?.isVerifiedSession) {
        return await weddingApiFetch<RoyalHaveliPortalPayload>(
          `/guest/portal/${encodeURIComponent(cover.slug)}/me`
        );
      }
    } catch {
      // Fall through cleanly to token endpoint or public cover
    }

    if (personalized?.accessToken && !identityRejected) {
      try {
        const qs = personalized.memberIdParam
          ? `?m=${encodeURIComponent(personalized.memberIdParam)}`
          : '';
        return await weddingApiFetch<RoyalHaveliPortalPayload>(
          `/guest/portal/${encodeURIComponent(cover.slug)}/g/${encodeURIComponent(personalized.accessToken)}${qs}`
        );
      } catch {
        return null;
      }
    }
    return null;
  }, [cover.slug, authenticatedDefaultSubpath, personalized, identityRejected]);

  useEffect(() => {
    let active = true;
    fetchPortalData().then((res) => {
      if (!active || !res) return;
      setPortalData(res);
      const v = res.household?.__v ?? res.household?.version;
      if (typeof v === 'number') versionRef.current = v;
    });
    return () => {
      active = false;
    };
  }, [fetchPortalData]);

  const reloadPortalPayload = useCallback(async () => {
    const res = await fetchPortalData();
    if (!res) return;
    setPortalData(res);
    const v = res.household?.__v ?? res.household?.version;
    if (typeof v === 'number') versionRef.current = v;
  }, [fetchPortalData]);

  const model = useMemo(
    () =>
      buildRoyalHaveliModel({
        cover,
        host,
        personalized,
        portalData,
        resolvedGreeting,
        resolvedBlessing,
        resolvedWelcome,
        dateRangeLabel,
        isPlannerPreview,
        isHindi,
        galleryDemo,
        identityRejected,
        isPostRsvpAutoGeneral,
      }),
    [
      cover,
      host,
      personalized,
      portalData,
      resolvedGreeting,
      resolvedBlessing,
      resolvedWelcome,
      dateRangeLabel,
      isPlannerPreview,
      isHindi,
      galleryDemo,
      identityRejected,
      isPostRsvpAutoGeneral,
    ]
  );

  const isAuthenticatedGuest = Boolean(
    authenticatedDefaultSubpath || portalData?.isVerifiedSession || personalized?.isVerifiedSession
  );

  // Ambient Wedding Audio (auto-starts on DoorCover Open tap, supports wedding.audioUrl + seamless Raag Bhupali fallback)
  const audio = useAmbientWeddingAudio({ audioUrl: model.audioUrl });

  const activeChapters: HudChapterDot[] = useMemo(() => {
    const dots: HudChapterDot[] = [
      { id: 'rh-beat-1', label: 'Welcome Courtyard', shortLabel: isHindi ? 'स्वागत' : 'WELCOME' },
      { id: 'rh-beat-2', label: 'Baraat & Story', shortLabel: isHindi ? 'बारात' : 'BARAAT' },
    ];
    for (const ch of model.timelineChapters) {
      if (ch.kind === 'prelude') {
        dots.push({ id: ch.id, label: ch.label, shortLabel: 'SHEHNAI' });
      } else if (ch.kind === 'convergence') {
        dots.push({ id: ch.id, label: ch.label, shortLabel: 'VARMALA' });
      } else if (ch.kind === 'gallery') {
        dots.push({
          id: ch.id,
          label: ch.title,
          shortLabel: toShortChapterLabel(ch.title),
        });
      } else {
        dots.push({
          id: ch.id,
          label: ch.ceremony.title,
          shortLabel: toShortChapterLabel(ch.ceremony.title),
        });
      }
    }
    dots.push({ id: FINALE_SECTION_ID, label: 'RSVP & Album', shortLabel: 'RSVP' });
    return dots;
  }, [model.timelineChapters, isHindi]);

  const chapterSignature = useMemo(
    () =>
      model.timelineChapters
        .map((c) => `${c.id}:${c.kind === 'ceremony' ? c.renderKind : c.kind}`)
        .join('|'),
    [model.timelineChapters]
  );

  // Addition 3: Prevent premature lock from QuickRsvpAndSongModal in pending_open mode;
  // scroll directly to Beat 10 Identity Guard & Royal Folio Wizard instead.
  const handleCeremonyRsvpAction = useCallback(
    (ceremony: RoyalHaveliCeremonyItem) => {
      if (model.isVerified && model.members.length > 0) {
        setQuickRsvpCeremony(ceremony);
        return;
      }
      if (model.pendingRsvpAllowed && !identityRejected) {
        const el = document.getElementById(FINALE_SECTION_ID);
        if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
        return;
      }
      onOpenAuthSheet();
    },
    [model.isVerified, model.members.length, model.pendingRsvpAllowed, identityRejected, onOpenAuthSheet]
  );

  // Addition 1: Strip `/g/<token>?m=...` cleanly from URL bar when stranger clicks "No"
  const handleRejectIdentity = useCallback(() => {
    setIdentityRejected(true);
    setIdentityConfirmed(false);
    if (typeof window !== 'undefined') {
      const currentParams = new URLSearchParams(window.location.search);
      const themeParam = currentParams.get('theme');
      const cleanBase = buildWeddingHref(host, cover.slug, '');
      const cleanUrl = themeParam
        ? `${cleanBase}${cleanBase.includes('?') ? '&' : '?'}theme=${encodeURIComponent(themeParam)}`
        : cleanBase;
      window.history.replaceState(null, '', cleanUrl);
    }
  }, [host, cover.slug]);

  const syncMutatedHousehold = useCallback(
    async (updatedHousehold: RawHouseholdRecord, newVersion?: number) => {
      if (typeof newVersion === 'number') {
        versionRef.current = newVersion;
      }
      setPortalData((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          household: {
            ...prev.household,
            rsvpStatus: updatedHousehold?.rsvpStatus || prev.household?.rsvpStatus,
            songRequest: updatedHousehold?.songRequest ?? prev.household?.songRequest,
            sangeetPerformanceOptIn:
              updatedHousehold?.sangeetPerformanceOptIn ?? prev.household?.sangeetPerformanceOptIn,
            sangeetPerformanceNote:
              updatedHousehold?.sangeetPerformanceNote ?? prev.household?.sangeetPerformanceNote,
            __v: newVersion ?? prev.household?.__v,
          },
          unlockedDetails: {
            ...prev.unlockedDetails,
            members: Array.isArray(updatedHousehold?.members)
              ? updatedHousehold.members
              : prev.unlockedDetails?.members,
          },
        };
      });
      petalCanvasRef.current?.triggerPushpaVarsha();
      await reloadPortalPayload();
    },
    [reloadPortalPayload]
  );

  const handleQuickCeremonyRsvp = async (params: {
    ceremonyId: string;
    memberDecisions: Record<string, 'attending' | 'declined'>;
    dietaryByMember: Record<string, string>;
    beverageByMember?: Record<string, string>;
    rsvpAnswers?: Record<string, string | boolean | string[]>;
  }) => {
    const memberUpdates = model.members.map((m, idx) => {
      const nextRsvps: Array<{ ceremonyId: string; status: 'attending' | 'maybe' | 'declined' }> = [];
      const targetIds = Array.from(
        new Set([...m.invitedCeremonyIds, ...model.allVisibleCeremonies.map((c) => c.id)])
      );
      for (const cid of targetIds) {
        const st =
          cid === params.ceremonyId
            ? params.memberDecisions[m.memberId] || 'attending'
            : m.ceremonyRsvps[cid] || 'pending';
        if (st === 'attending' || st === 'maybe' || st === 'declined') {
          nextRsvps.push({ ceremonyId: cid, status: st });
        }
      }
      return {
        memberId: m.memberId,
        ceremonyRsvps: nextRsvps,
        dietaryTags: params.dietaryByMember[m.memberId]
          ? [params.dietaryByMember[m.memberId]]
          : m.dietaryTags,
        ...(params.beverageByMember?.[m.memberId]
          ? { beverageChoice: params.beverageByMember[m.memberId] }
          : {}),
        ...(idx === 0 && params.rsvpAnswers ? { rsvpAnswers: params.rsvpAnswers } : {}),
      };
    });

    const anyAttending = Object.values(params.memberDecisions).some((s) => s === 'attending');
    const res = await submitRoyalHaveliRsvpMutation({
      slug: model.slug,
      accessToken: model.accessToken,
      mode: anyAttending ? 'attending' : 'preserve',
      expectedVersion: versionRef.current ?? model.householdVersion,
      memberUpdates,
    });
    await syncMutatedHousehold(res.household, res.newVersion);
  };

  const handleSongRequestSubmit = async (params: {
    songRequest: string;
    sangeetPerformanceOptIn: boolean;
    sangeetPerformanceNote: string;
  }) => {
    const res = await submitRoyalHaveliRsvpMutation({
      slug: model.slug,
      accessToken: model.accessToken,
      mode: 'preserve',
      expectedVersion: versionRef.current ?? model.householdVersion,
      songRequest: params.songRequest,
      sangeetPerformanceOptIn: params.sangeetPerformanceOptIn,
      sangeetPerformanceNote: params.sangeetPerformanceNote,
    });
    await syncMutatedHousehold(res.household, res.newVersion);
  };

  // Trackpad deltaX -> Vertical Storybook Scroll (touch devices scroll natively at 60/120fps)
  useEffect(() => {
    if (!doorOpened || typeof window === 'undefined') return;

    const onWheel = (e: WheelEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target?.closest('[data-rh-horizontal-bridge]')) return;
      if (Math.abs(e.deltaX) > Math.abs(e.deltaY) && Math.abs(e.deltaX) > 2) {
        e.preventDefault();
        window.scrollBy({ top: e.deltaX, behavior: 'auto' });
      }
    };

    window.addEventListener('wheel', onWheel, { passive: false });
    return () => {
      window.removeEventListener('wheel', onWheel);
    };
  }, [doorOpened]);

  // GSAP + ScrollTrigger Dynamic Chronological Timeline (CSS Sticky + ignoreMobileResize)
  useEffect(() => {
    if (!doorOpened || !rootRef.current) return;
    ensureMobileSmoothScrollTrigger();
    const isTouch = window.matchMedia?.('(pointer: coarse)').matches;
    const scrubVal: number | boolean = isTouch ? true : 0.3;

    const ctx = gsap.context(() => {
      const mm = gsap.matchMedia();

      mm.add('(prefers-reduced-motion: no-preference)', () => {
        // BEAT 1: Welcome Aangan (`180dvh`, `80dvh` travel -> 50dvh dome hold + 30dvh calm exit lift)
        const beat1El = document.getElementById('rh-beat-1');
        if (beat1El) {
          const domeHeader = beat1El.querySelector('[data-rh-dome-header]');

          const tl1 = gsap.timeline({
            scrollTrigger: {
              trigger: beat1El,
              start: 'top top',
              end: 'bottom bottom',
              scrub: scrubVal,
              onEnter: () => {
                setActiveSectionId('rh-beat-1');
                setNightFloraActive(false);
              },
              onEnterBack: () => {
                setActiveSectionId('rh-beat-1');
                setNightFloraActive(false);
              },
            },
          });

          if (domeHeader) {
            gsap.set(domeHeader, { autoAlpha: 1, y: 0 });
            tl1.to(domeHeader, { autoAlpha: 0.15, y: -22, duration: 28, ease: 'power1.inOut' }, 50);
          }
          tl1.set({}, {}, 80);
        }

        // BEAT 2: Baraat Horizontal Pan + Our Story Arch + Gliding 3-Photo Strip
        const beat2El = document.getElementById('rh-beat-2');
        if (beat2El) {
          if (isTouch) {
            // Exact top-to-bottom sticky bounds + hysteresis so stages never flicker 1->0->1
            beat2El.dataset.rhBeat2Stage = '0';
            ScrollTrigger.create({
              trigger: beat2El,
              start: 'top top',
              end: 'bottom bottom',
              onEnter: () => {
                setActiveSectionId('rh-beat-2');
                setNightFloraActive(false);
                if (beat2El.dataset.rhBeat2Stage === '0') {
                  beat2El.dataset.rhBeat2Stage = '1';
                }
              },
              onEnterBack: () => {
                setActiveSectionId('rh-beat-2');
                setNightFloraActive(false);
              },
              onLeaveBack: () => {
                beat2El.dataset.rhBeat2Stage = '0';
              },
              onUpdate: (self) => {
                const cur = beat2El.dataset.rhBeat2Stage || '0';
                const p = self.progress;
                let next = cur;
                if (cur === '0' && p >= 0.03) next = '1';
                else if (cur === '1' && p >= 0.48) next = '2';
                else if (cur === '2' && p < 0.4) next = '1';
                if (cur !== next) beat2El.dataset.rhBeat2Stage = next;
              },
            });
          } else {
            const wall2 = beat2El.querySelector('[data-rh-baraat-wall]');
            const dhol2 = beat2El.querySelector('[data-rh-dhol-group]');
            const storyCard = beat2El.querySelector('[data-rh-story-window]');
            const photoStrip = beat2El.querySelector('[data-rh-floating-strip]');

            const tl2 = gsap.timeline({
              scrollTrigger: {
                trigger: beat2El,
                start: 'top top',
                end: 'bottom bottom',
                scrub: scrubVal,
                onEnter: () => {
                  setActiveSectionId('rh-beat-2');
                  setNightFloraActive(false);
                },
                onEnterBack: () => {
                  setActiveSectionId('rh-beat-2');
                  setNightFloraActive(false);
                },
              },
            });

            if (wall2) {
              tl2.fromTo(
                wall2,
                { xPercent: 0, force3D: true },
                { xPercent: -28, duration: 100, ease: 'none', force3D: true },
                0
              );
            }
            if (dhol2) {
              tl2.fromTo(
                dhol2,
                { xPercent: -16, force3D: true },
                { xPercent: 26, duration: 100, ease: 'none', force3D: true },
                0
              );
            }
            if (storyCard) {
              tl2
                .fromTo(
                  storyCard,
                  { autoAlpha: 0, y: 24, scale: 0.95 },
                  { autoAlpha: 1, y: 0, scale: 1, duration: 20, ease: 'power2.out' },
                  8
                )
                .to(storyCard, { autoAlpha: 0, y: -26, scale: 0.96, duration: 16 }, 46);
            }
            if (photoStrip) {
              tl2
                .fromTo(
                  photoStrip,
                  { xPercent: 26, autoAlpha: 0 },
                  { xPercent: 0, autoAlpha: 1, duration: 24, ease: 'power2.out' },
                  56
                )
                .to(photoStrip, { xPercent: -18, autoAlpha: 0.95, duration: 18 }, 82);
            }
            tl2.set({}, {}, 100);
          }
        }

        // DYNAMIC SPINE-AWARE CHRONOLOGICAL CHAPTERS
        for (const chap of model.timelineChapters) {
          const el = document.getElementById(chap.id);
          if (!el) continue;

          if (chap.kind === 'prelude') {
            if (isTouch) {
              el.dataset.rhPreludeStage = '0';
              ScrollTrigger.create({
                trigger: el,
                start: 'top top',
                end: 'bottom bottom',
                onEnter: () => {
                  setActiveSectionId(chap.id);
                  setNightFloraActive(false);
                },
                onEnterBack: () => {
                  setActiveSectionId(chap.id);
                },
                onUpdate: (self) => {
                  const cur = el.dataset.rhPreludeStage || '0';
                  const p = self.progress;
                  let next = cur;
                  if (cur === '0' && p >= 0.46) next = '1';
                  else if (cur === '1' && p < 0.36) next = '0';
                  if (cur !== next) el.dataset.rhPreludeStage = next;
                  setNightFloraActive(p >= 0.58);
                },
                onLeaveBack: () => {
                  el.dataset.rhPreludeStage = '0';
                  setNightFloraActive(false);
                },
              });
              continue;
            }

            const ribbon = el.querySelector('[data-rh-prelude-ribbon]');
            const archFrame = el.querySelector('[data-rh-arch-frame]');
            const sangeetPoster = el.querySelector('[data-rh-shehnai-crossfade]');
            const streetLayer = el.querySelector('[data-rh-prelude-street]');

            if (ribbon) gsap.set(ribbon, { autoAlpha: 1, y: 0 });
            if (archFrame) gsap.set(archFrame, { scale: 1, autoAlpha: 1 });
            if (sangeetPoster) gsap.set(sangeetPoster, { autoAlpha: 0 });
            if (streetLayer) gsap.set(streetLayer, { autoAlpha: 1 });

            const tlPrelude = gsap.timeline({
              scrollTrigger: {
                trigger: el,
                start: 'top top',
                end: 'bottom bottom',
                scrub: scrubVal,
                onEnter: () => {
                  setActiveSectionId(chap.id);
                  setNightFloraActive(false);
                },
                onEnterBack: () => {
                  setActiveSectionId(chap.id);
                },
                onUpdate: (self) => {
                  setNightFloraActive(self.progress >= 0.62);
                },
                onLeaveBack: () => setNightFloraActive(false),
              },
            });

            // 0..55 calm hold on Shehnai Arch + Invitation Prelude note -> 55..88 deliberate zoom into Sangeet indigo sky
            if (ribbon) {
              tlPrelude.to(ribbon, { autoAlpha: 0, y: -12, duration: 16, ease: 'power1.in' }, 52);
            }
            if (archFrame) {
              tlPrelude
                .to(archFrame, { scale: 3.0, duration: 30, ease: 'power2.inOut' }, 56)
                .to(archFrame, { autoAlpha: 0, duration: 14, ease: 'power1.out' }, 70);
            }
            if (sangeetPoster) {
              tlPrelude.to(sangeetPoster, { autoAlpha: 1, duration: 24, ease: 'none' }, 60);
            }
            if (streetLayer) {
              tlPrelude.to(streetLayer, { autoAlpha: 0, duration: 22, ease: 'none' }, 62);
            }
            tlPrelude.set({}, {}, 90);
            continue;
          }

          if (chap.kind === 'convergence') {
            if (isTouch) {
              el.dataset.rhConvStage = '0';
              ScrollTrigger.create({
                trigger: el,
                start: 'top top',
                end: 'bottom bottom',
                onEnter: () => {
                  setActiveSectionId(chap.id);
                  setNightFloraActive(false);
                  if (el.dataset.rhConvStage === '0') {
                    el.dataset.rhConvStage = '1';
                  }
                },
                onEnterBack: () => {
                  setActiveSectionId(chap.id);
                  setNightFloraActive(false);
                },
                onLeaveBack: () => {
                  el.dataset.rhConvStage = '0';
                  convergenceBurstFiredRef.current = false;
                },
                onUpdate: (self) => {
                  const cur = el.dataset.rhConvStage || '0';
                  const p = self.progress;
                  let next = cur;
                  if (cur === '0' && p >= 0.03) next = '1';
                  else if (cur === '1' && p >= 0.44) next = '2';
                  else if (cur === '2' && p < 0.34) next = '1';
                  if (cur !== next) {
                    el.dataset.rhConvStage = next;
                    if (next === '2' && !convergenceBurstFiredRef.current) {
                      convergenceBurstFiredRef.current = true;
                      petalCanvasRef.current?.triggerPushpaVarsha();
                    }
                  }
                },
              });
              continue;
            }

            const groomTeam = el.querySelector('[data-rh-conv-groom]');
            const brideTeam = el.querySelector('[data-rh-conv-bride]');
            const varmalaHero = el.querySelector('[data-rh-varmala-reveal]');
            const streetBg = el.querySelector('[data-rh-conv-street]');

            const tlConv = gsap.timeline({
              scrollTrigger: {
                trigger: el,
                start: 'top top',
                end: 'bottom bottom',
                scrub: scrubVal,
                onEnter: () => {
                  setActiveSectionId(chap.id);
                  setNightFloraActive(false);
                },
                onEnterBack: () => {
                  setActiveSectionId(chap.id);
                  setNightFloraActive(false);
                },
                onUpdate: (self) => {
                  if (self.progress >= 0.45 && !convergenceBurstFiredRef.current) {
                    convergenceBurstFiredRef.current = true;
                    petalCanvasRef.current?.triggerPushpaVarsha();
                  } else if (self.progress < 0.22) {
                    convergenceBurstFiredRef.current = false;
                  }
                },
              },
            });

            if (streetBg) gsap.set(streetBg, { scale: 1 });
            // Groom side max right <= 44%, Bride side min left >= 56% -> strictly non-crossing
            if (groomTeam) {
              tlConv
                .fromTo(groomTeam, { xPercent: -72, autoAlpha: 0.9 }, { xPercent: 0, autoAlpha: 1, duration: 35 }, 0)
                .to(groomTeam, { autoAlpha: 0, xPercent: -18, duration: 14 }, 40);
            }
            if (brideTeam) {
              tlConv
                .fromTo(brideTeam, { xPercent: 72, autoAlpha: 0.9 }, { xPercent: 0, autoAlpha: 1, duration: 35 }, 0)
                .to(brideTeam, { autoAlpha: 0, xPercent: 18, duration: 14 }, 40);
            }
            if (varmalaHero) {
              tlConv.fromTo(
                varmalaHero,
                { autoAlpha: 0, scale: 0.9, y: 18 },
                { autoAlpha: 1, scale: 1, y: 0, duration: 22, ease: 'power2.out' },
                42
              );
            }
            tlConv.set({}, {}, 85);
            continue;
          }

          if (chap.kind === 'gallery') {
            buildPlainArchTimeline(el, ARCH_DEFAULT, {
              onEnter: () => {
                setActiveSectionId(chap.id);
                setNightFloraActive(chap.slotKey === 'reception');
              },
              onEnterBack: () => {
                setActiveSectionId(chap.id);
                setNightFloraActive(chap.slotKey === 'reception');
              },
              onLeave: () => setNightFloraActive(false),
              onLeaveBack: () => setNightFloraActive(false),
            });
            continue;
          }

          if (chap.renderKind === 'plain_heritage') {
            const spec =
              chap.vibe === 'mehndi' || chap.vibe === 'reception' ? ARCH_LONG : ARCH_DEFAULT;
            buildPlainArchTimeline(el, spec, {
              onEnter: () => {
                setActiveSectionId(chap.id);
                setNightFloraActive(chap.vibe === 'reception');
              },
              onEnterBack: () => {
                setActiveSectionId(chap.id);
                setNightFloraActive(chap.vibe === 'reception');
              },
              onLeave: () => setNightFloraActive(false),
              onLeaveBack: () => setNightFloraActive(false),
            });
            continue;
          }

          if (chap.renderKind === 'video_haldi') {
            buildVideoArchTimeline(el, VIDEO_ARCH_SPEC, {
              onEnter: () => {
                setActiveSectionId(chap.id);
                setNightFloraActive(false);
              },
              onEnterBack: () => {
                setActiveSectionId(chap.id);
                setNightFloraActive(false);
              },
            });
            continue;
          }

          if (chap.renderKind === 'video_sangeet') {
            const spec = chap.skipStageA ? VIDEO_SANGEET_SPEC : VIDEO_ARCH_SPEC;
            const chandelier = el.querySelector('[data-rh-chandelier]');
            buildVideoArchTimeline(el, spec, {
              onEnter: () => {
                setActiveSectionId(chap.id);
                setNightFloraActive(true);
              },
              onEnterBack: () => {
                setActiveSectionId(chap.id);
                setNightFloraActive(true);
              },
              onUpdate: (progress) => {
                setNightFloraActive(progress < 0.94);
              },
              onLeave: () => setNightFloraActive(false),
              onLeaveBack: () => {
                if (!chap.skipStageA) setNightFloraActive(false);
              },
              populateSceneryTweens: (tl, sceneryStart, sceneryEnd) => {
                if (!chandelier) return;
                gsap.set(chandelier, { y: chap.skipStageA ? 0 : -46, autoAlpha: chap.skipStageA ? 1 : 0 });
                if (!chap.skipStageA) {
                  tl.to(chandelier, { y: 0, autoAlpha: 1, duration: 14, ease: 'power2.out' }, sceneryStart);
                }
                tl.to(
                  chandelier,
                  { y: -48, autoAlpha: 0, duration: 9, ease: 'power1.in' },
                  Math.max(0, sceneryEnd - 9)
                );
              },
            });
            continue;
          }

          if (chap.renderKind === 'video_mandap') {
            const agniWrap = el.querySelector('[data-rh-mandap-agni]');
            buildVideoArchTimeline(el, VIDEO_ARCH_SPEC, {
              onEnter: () => {
                setActiveSectionId(chap.id);
                setNightFloraActive(false);
              },
              onEnterBack: () => {
                setActiveSectionId(chap.id);
                setNightFloraActive(false);
              },
              populateSceneryTweens: (tl, sceneryStart, sceneryEnd) => {
                if (!agniWrap) return;
                gsap.set(agniWrap, { autoAlpha: 0.45, scale: 0.92 });
                tl.to(agniWrap, { autoAlpha: 1, scale: 1, duration: 12, ease: 'power2.out' }, sceneryStart).to(
                  agniWrap,
                  { autoAlpha: 0.35, scale: 0.92, duration: 12, ease: 'power1.in' },
                  sceneryEnd
                );
              },
            });
          }
        }

        // BEAT 10: Finale HUD & Subtle Petal Layer Tracking
        const finaleEl = document.getElementById(FINALE_SECTION_ID);
        if (finaleEl) {
          ScrollTrigger.create({
            trigger: finaleEl,
            start: 'top 65%',
            end: 'bottom bottom',
            onEnter: () => {
              setActiveSectionId(FINALE_SECTION_ID);
              setNightFloraActive(false);
            },
            onEnterBack: () => {
              setActiveSectionId(FINALE_SECTION_ID);
              setNightFloraActive(false);
            },
          });
        }
      });

      mm.add('(prefers-reduced-motion: reduce)', () => {
        setNightFloraActive(false);
        // Make all Stage C details, gallery cards & Varmala immediately readable with zero scroll trap
        gsap.set(
          '[data-rh-stage-c-card], [data-rh-stage-c-bg], [data-rh-stage-c-scrim], [data-rh-varmala-reveal]',
          { autoAlpha: 1, scale: 1, y: 0 }
        );
        gsap.set('[data-rh-arch-frame], [data-rh-arch-void], [data-rh-arch-stage-a]', { autoAlpha: 0 });
        activeChapters.forEach((ch) => {
          const el = document.getElementById(ch.id);
          if (!el) return;
          ScrollTrigger.create({
            trigger: el,
            start: 'top center',
            onEnter: () => setActiveSectionId(ch.id),
            onEnterBack: () => setActiveSectionId(ch.id),
          });
        });
      });
    }, rootRef);

    const refreshRaf = window.requestAnimationFrame(() => {
      ScrollTrigger.refresh();
    });

    return () => {
      window.cancelAnimationFrame(refreshRaf);
      ctx.revert();
    };
  }, [doorOpened, chapterSignature, activeChapters, model.timelineChapters]);

  const jumpToChapter = (sectionId: string) => {
    const el = document.getElementById(sectionId);
    if (!el) return;
    setActiveSectionId(sectionId);
    setNightFloraActive(
      sectionId === 'rh-beat-shehnai-prelude' || sectionId.includes('sangeet')
    );
    const targetTop = Math.max(0, el.getBoundingClientRect().top + window.scrollY + 16);
    window.scrollTo({ top: targetTop, behavior: 'smooth' });
  };

  const scrollToFinaleRsvp = () => {
    const el = document.getElementById(FINALE_SECTION_ID);
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const isAttendingRsvp = (cer: RoyalHaveliCeremonyItem) =>
    model.isVerified && cer.householdStatus === 'attending';

  const rsvpButtonText = (cer: RoyalHaveliCeremonyItem, authedFallback: string) => {
    if (!model.isVerified) return 'RSVP';
    if (cer.householdStatus === 'attending') {
      return `Attending (${Math.max(1, cer.attendingCount)} ${cer.attendingCount === 1 ? 'Guest' : 'Guests'})`;
    }
    if (cer.householdStatus === 'declined') {
      return 'Unable to Attend · Update';
    }
    return authedFallback;
  };

  const inFinale = activeSectionId === FINALE_SECTION_ID;

  // Render helper for Chronological Beats 3..9 (Events, Galleries, Shehnai Prelude, Convergence, Video Portals)
  const renderTimelineChapter = (chap: RoyalHaveliTimelineChapter) => {
    if (chap.kind === 'prelude') {
      return (
        <section
          key={chap.id}
          id={chap.id}
          data-rh-horizontal-bridge
          className="relative w-full h-[190svh] overflow-x-clip bg-[#131D35]"
        >
          <div className="rh-sticky-stage sticky top-0 w-full h-[100lvh] overflow-hidden flex items-center justify-center bg-[#131D35]">
            {/* Desktop Blurred Wing Backdrop */}
            <div aria-hidden="true" className="hidden md:block absolute inset-0 overflow-hidden">
              <img
                src={ROYAL_HAVELI_ASSETS.posters.sangeetDesktop}
                alt=""
                className="w-full h-full object-cover scale-110 blur-xl opacity-55"
              />
            </div>

            {/* Centered 9:16 Theater Stage */}
            <div className="relative z-10 w-full h-[100lvh] md:max-w-[540px] md:border-x md:border-[#C69749]/45 overflow-hidden bg-[#131D35]">
              {/* Twilight Street & Seated Shehnai Musician */}
              <div
                data-rh-prelude-street
                className="pointer-events-none absolute inset-0 z-10 overflow-hidden"
              >
                <img
                  src={ROYAL_HAVELI_ASSETS.backdrops.baraat}
                  alt="Twilight haveli courtyard street"
                  className="h-full w-[220vw] max-w-none -ml-[62vw] object-cover object-bottom brightness-[0.62] hue-rotate-[-14deg]"
                />
                {/* Wrapper owns centering -> animated/scaled nodes never inherit -translate-x-1/2 */}
                <div className="pointer-events-none absolute bottom-[10%] inset-x-0 flex justify-center z-20">
                  <HeritageSprite
                    animatedSrc={ROYAL_HAVELI_ASSETS.animated.shehnai}
                    staticSrc={ROYAL_HAVELI_ASSETS.staticChars.shehnai}
                    reducedMotion={reducedMotion}
                    alt="Seated elder playing Shehnai"
                    className="h-[26svh] sm:h-[28svh] w-auto object-contain md:drop-shadow-xl"
                  />
                </div>
              </div>

              {/* Seamless Sangeet Portal Backdrop Target (first frame of `loop-sangeet.mp4`) */}
              <img
                data-rh-shehnai-crossfade
                src={ROYAL_HAVELI_ASSETS.posters.sangeetMobile}
                alt=""
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 w-full h-full object-cover z-10 opacity-0"
              />

              {/* Subtle Atmospheric Invitation Prelude Overlay strictly inside wider pillar opening (`top: 38svh`, clear of scallops!) */}
              <div
                className="pointer-events-none absolute inset-x-0 z-20 flex justify-center"
                style={{ top: '38svh' }}
              >
                <div
                  data-rh-prelude-ribbon
                  data-rh-petal-safe
                  className="w-[50%] max-w-[235px] rounded-2xl bg-[#F9F7F2]/96 md:backdrop-blur-sm border border-[#C69749]/60 px-3 py-2 text-center shadow-[0_14px_34px_rgba(12,16,32,0.45)]"
                >
                  <p className="rh-font-display text-[9px] sm:text-[10px] tracking-[0.2em] uppercase text-[#8B1E24] font-bold">
                    {model.etiquette.shehnaiPreludeTag?.trim() ||
                      (isHindi ? SHEHNAI_PRELUDE.tagHi : SHEHNAI_PRELUDE.tag)}
                  </p>
                  <p className="mt-1 rh-font-serif text-[12px] sm:text-[13.5px] italic text-[#2E1402] leading-snug">
                    {model.etiquette.shehnaiPreludeBody?.trim()
                      ? model.etiquette.shehnaiPreludeBody
                          .replace(/\{partner1\}/g, model.partner1)
                          .replace(/\{partner2\}/g, model.partner2)
                      : isHindi
                        ? SHEHNAI_PRELUDE.bodyHi(model.partner1, model.partner2)
                        : SHEHNAI_PRELUDE.body(model.partner1, model.partner2)}
                  </p>
                </div>
              </div>

              {model.sangeetStreetPhotos.length > 0 && (
                <div className="pointer-events-auto absolute top-[21svh] inset-x-4 z-20 flex items-center justify-center gap-2.5">
                  {model.sangeetStreetPhotos.slice(0, 2).map((ph, idx) => (
                    <button
                      key={ph.id}
                      type="button"
                      onClick={() => setLightboxIdx((idx + 2) % Math.max(1, model.momentsGallery.length))}
                      className={`w-[76px] sm:w-[92px] rounded-lg bg-[#FFFDF9]/94 p-1 border border-[#C69749]/60 shadow-md cursor-pointer ${
                        idx === 0 ? '-rotate-3' : 'rotate-3'
                      }`}
                    >
                      <div className="aspect-[4/3] rounded overflow-hidden">
                        <SafeHeritageImage
                          src={ph.url}
                          fallbackSrc={ph.fallbackUrl || ROYAL_HAVELI_ASSETS.posters.sangeetDesktop}
                          alt={ph.caption || 'Twilight moment'}
                        />
                      </div>
                    </button>
                  ))}
                </div>
              )}

              {/* Full-Height `107.5lvh` Carved Jarokha Portal Arch */}
              <div
                className="pointer-events-none absolute inset-x-0 top-0 z-30"
                style={{ height: `${JAROKHA_BOX_HEIGHT_DVH}lvh` }}
              >
                <img
                  data-rh-arch-frame
                  src={ROYAL_HAVELI_ASSETS.doors.jarokha}
                  alt=""
                  aria-hidden="true"
                  style={{
                    transformOrigin: `${JAROKHA_OPENING_BOX.originX}% ${JAROKHA_OPENING_BOX.originY}%`,
                  }}
                  className="absolute inset-0 w-full h-full object-fill will-change-transform select-none"
                />
              </div>
            </div>
          </div>
        </section>
      );
    }

    if (chap.kind === 'gallery') {
      return (
        <GalleryHeritageChapter
          key={chap.id}
          id={chap.id}
          tag={chap.tag}
          title={chap.title}
          subtitle={chap.subtitle}
          frames={chap.frames}
          onOpenLightbox={(idx) => setLightboxIdx(idx)}
        />
      );
    }

    if (chap.kind === 'convergence') {
      return (
        <section
          key={chap.id}
          id={chap.id}
          data-rh-horizontal-bridge
          className="relative w-full h-[185svh] overflow-x-clip"
        >
          <div className="rh-sticky-stage sticky top-0 w-full h-[100lvh] overflow-hidden bg-[#F5EFE2] flex items-center justify-center">
            <div aria-hidden="true" className="hidden md:block absolute inset-0 overflow-hidden">
              <img
                src={ROYAL_HAVELI_ASSETS.backdrops.baraat}
                alt=""
                className="w-full h-full object-cover scale-110 blur-xl opacity-55"
              />
            </div>

            <div className="relative z-10 w-full h-[100lvh] md:max-w-[540px] md:border-x md:border-[#C69749]/45 overflow-hidden bg-[#EFE6D4]">
              {/* Wrapper owns centering -> symmetrical haveli archway stays centered behind Varmala */}
              <div className="pointer-events-none absolute inset-0 flex justify-center">
                <img
                  data-rh-conv-street
                  src={ROYAL_HAVELI_ASSETS.backdrops.baraat}
                  alt="Royal Haveli grand convergence courtyard"
                  className="h-full w-[220vw] md:w-[175vw] max-w-none shrink-0 object-cover object-bottom"
                />
              </div>

              {/* Translucent Parchment Ribbon Header (`data-rh-petal-safe` so petals feather smoothly!) */}
              <div className="relative z-20 pt-16 sm:pt-20 px-5 text-center flex flex-col items-center">
                <div
                  data-rh-petal-safe
                  className="inline-flex flex-col items-center px-5 py-2.5 rounded-2xl bg-[#F9F7F2]/96 md:backdrop-blur-xs border border-[#C69749]/55 shadow-md"
                >
                  <p className="rh-font-display text-[10px] uppercase tracking-[0.22em] text-[#8B1E24] font-bold">
                    {isHindi ? 'शुभ मिलन एवं वरमाला' : 'The Royal Varmala'}
                  </p>
                  <h2 className="rh-font-serif text-2xl sm:text-3xl font-semibold text-[#2E1402] leading-tight">
                    {isHindi ? 'दो आत्माएं, एक अमर बंधन' : 'Two Souls, One Forever'}
                  </h2>
                </div>
              </div>

              {/* LEFT LANE (`left-[3%] w-[41%]`, strictly <= 44% right edge -> zero crossing!) */}
              <div
                data-rh-conv-groom
                className="pointer-events-none absolute bottom-[10%] left-[3%] w-[41%] z-20 flex items-end justify-start gap-1 will-change-transform"
              >
                <HeritageSprite
                  animatedSrc={ROYAL_HAVELI_ASSETS.animated.dhol}
                  staticSrc={ROYAL_HAVELI_ASSETS.staticChars.dhol}
                  reducedMotion={reducedMotion}
                  alt=""
                  ariaHidden
                  className="h-[15svh] sm:h-[18svh] w-auto object-contain"
                />
                <HeritageSprite
                  animatedSrc={ROYAL_HAVELI_ASSETS.animated.groomOnGhodi}
                  staticSrc={ROYAL_HAVELI_ASSETS.staticChars.groomOnGhodi}
                  reducedMotion={reducedMotion}
                  alt="Groom baraat arriving from left"
                  className="h-[20svh] sm:h-[24svh] w-auto object-contain"
                />
              </div>

              {/* RIGHT LANE (`right-[3%] w-[41%]`, strictly >= 56% left edge -> guaranteed >=12% gap!) */}
              <div
                data-rh-conv-bride
                className="pointer-events-none absolute bottom-[10%] right-[3%] w-[41%] z-20 flex items-end justify-end will-change-transform"
              >
                <HeritageSprite
                  animatedSrc={ROYAL_HAVELI_ASSETS.animated.brideDoli}
                  staticSrc={ROYAL_HAVELI_ASSETS.staticChars.brideDoli}
                  reducedMotion={reducedMotion}
                  alt="Bride palki arriving from right"
                  className="h-[20svh] sm:h-[24svh] w-auto object-contain"
                />
              </div>

              {/* DEAD-CENTER VARMALA COUPLE: outer flex wrapper owns horizontal center (never GSAP-baked!) */}
              <div className="pointer-events-none absolute inset-x-0 bottom-[12%] z-[22] flex justify-center">
                <div data-rh-varmala-reveal className="will-change-transform opacity-0">
                  <HeritageSprite
                    animatedSrc={ROYAL_HAVELI_ASSETS.animated.varmala}
                    staticSrc={ROYAL_HAVELI_ASSETS.staticChars.varmala}
                    reducedMotion={reducedMotion}
                    alt={`${model.partner1} and ${model.partner2} holding wedding garlands`}
                    className="h-[34svh] sm:h-[38svh] w-auto object-contain md:drop-shadow-[0_18px_36px_rgba(46,20,2,0.4)]"
                  />
                </div>
              </div>
            </div>
          </div>
        </section>
      );
    }

    if (chap.renderKind === 'plain_heritage') {
      return (
        <PlainHeritageCeremonySection
          key={chap.id}
          id={chap.id}
          vibe={chap.vibe}
          chapterTag={chap.chapterTag}
          ceremony={chap.ceremony}
          isVerified={model.isVerified}
          isPreviewTemplate={chap.isPreviewTemplate}
          photoSlots={chap.photoSlots}
          onRsvpClick={() => handleCeremonyRsvpAction(chap.ceremony)}
          onPhotoClick={(idx) => setLightboxIdx(idx)}
          onCalendarClick={
            chap.vibe === 'reception' && !chap.isPreviewTemplate
              ? () => {
                  if (model.icsDownloadUrl) {
                    window.open(model.icsDownloadUrl, '_blank', 'noopener,noreferrer');
                  } else {
                    downloadCeremonyIcs(chap.ceremony, model.partner1, model.partner2);
                  }
                }
              : undefined
          }
        />
      );
    }

    if (chap.renderKind === 'video_haldi') {
      return (
        <section
          key={chap.id}
          id={chap.id}
          className="relative w-full overflow-x-clip"
          style={{ height: sectionHeightDvh(videoArchTravel(VIDEO_ARCH_SPEC)) }}
        >
          <div className="rh-sticky-stage sticky top-0 w-full h-[100lvh] overflow-hidden">
            <AmbientStage
              videoSrc={ROYAL_HAVELI_ASSETS.videos.haldi}
              mobilePosterSrc={ROYAL_HAVELI_ASSETS.posters.haldiMobile}
              desktopBackdropSrc={ROYAL_HAVELI_ASSETS.posters.haldiDesktop}
              alt="Sunlit Haldi courtyard"
            >
              {/* Full-bleed Jarokha Arch (`107.5dvh`, zero bottom beige strip) */}
              <ArchFrame
                useIvoryVoid={false}
                stageAContent={
                  <div className="px-2 space-y-1">
                    <p className="rh-font-display text-[9px] tracking-[0.18em] uppercase text-[#8B1E24] font-bold">
                      {chap.chapterTag}
                    </p>
                    <h2 className="rh-font-serif text-xl sm:text-2xl font-semibold text-[#2E1402] drop-shadow-[0_1px_8px_rgba(255,253,247,0.9)]">
                      {chap.ceremony.title}
                    </h2>
                  </div>
                }
              />

              {/* Scenery Hold Floating Title (`35dvh` full-bleed sunlit courtyard hold) */}
              <div
                data-rh-pass1-title
                className="pointer-events-none relative z-20 px-6 pt-16 sm:pt-20 text-center space-y-1 opacity-0"
              >
                <p className="rh-font-display text-[10px] tracking-[0.24em] uppercase text-[#8B1E24] font-bold">
                  {chap.chapterTag}
                </p>
                <h2 className="rh-font-script text-4xl sm:text-5xl font-normal text-[#2E1402] drop-shadow-[0_1px_12px_rgba(255,253,247,0.92)]">
                  {chap.ceremony.title}
                </h2>
              </div>

              {/* Frosted Scrim over living video (no fullscreen blur pass for 60fps mobile) */}
              <div
                data-rh-stage-c-scrim
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 z-[22] bg-[#FAF6EE]/86 opacity-0"
              />

              {/* Stage C Warm-White Venue Details Card (Rock-Steady Reading Hold) */}
              <div className="absolute inset-x-0 top-0 h-[100svh] z-[25] flex items-center justify-center px-4 sm:px-6 pt-16 pb-20 pointer-events-none">
                <div
                  data-rh-stage-c-card
                  data-rh-petal-safe
                  className="pointer-events-auto relative w-full max-w-[390px] max-h-[calc(100svh-9rem)] overflow-y-auto rounded-[24px] bg-[#FCF8F0]/97 border border-[#C69749]/60 ring-1 ring-inset ring-[#C69749]/25 shadow-[0_24px_60px_-16px_rgba(46,20,2,0.42)] px-5 py-5 text-center space-y-2.5 opacity-0"
                >
                  <span aria-hidden="true" className="pointer-events-none absolute top-2.5 left-2.5 w-3.5 h-3.5 border-t border-l border-[#C69749]/75 rounded-tl-md" />
                  <span aria-hidden="true" className="pointer-events-none absolute top-2.5 right-2.5 w-3.5 h-3.5 border-t border-r border-[#C69749]/75 rounded-tr-md" />
                  <span aria-hidden="true" className="pointer-events-none absolute bottom-2.5 left-2.5 w-3.5 h-3.5 border-b border-l border-[#C69749]/75 rounded-bl-md" />
                  <span aria-hidden="true" className="pointer-events-none absolute bottom-2.5 right-2.5 w-3.5 h-3.5 border-b border-r border-[#C69749]/75 rounded-br-md" />
                  <div className="w-12 h-[1px] bg-gradient-to-r from-transparent via-[#C69749] to-transparent mx-auto" />
                  <p className="rh-font-display text-[10px] tracking-[0.2em] uppercase text-[#8B1E24] font-bold">
                    {chap.subEvents.length > 1
                      ? chap.subEvents.map((s) => s.title).join(' · ')
                      : chap.chapterTag}
                  </p>
                  <h3 className="rh-font-script text-[2.1rem] sm:text-[2.45rem] font-normal text-[#2E1402] leading-[1.08]">
                    {chap.ceremony.title}
                  </h3>
                  {chap.ceremony.poeticSubtitle && (
                    <p className="rh-font-serif italic text-xs text-[#6B4E4F]">
                      {chap.ceremony.poeticSubtitle}
                    </p>
                  )}
                  <p className="text-xs sm:text-sm font-semibold text-[#3C2F2F] weds-tabular">
                    {chap.ceremony.dateLabel} · {chap.ceremony.timeLabel}
                  </p>
                  {Array.isArray(chap.ceremony.subRituals) && chap.ceremony.subRituals.length > 0 && (
                    <div className="flex flex-wrap items-center justify-center gap-1">
                      {chap.ceremony.subRituals.slice(0, 4).map((sr, i) => (
                        <span
                          key={`${sr.label}-${i}`}
                          className="px-2 py-0.5 rounded-full bg-[#F9F7F2] border border-[#C69749]/40 text-[10px] font-medium text-[#5E4229] weds-tabular"
                        >
                          {sr.label} · {sr.time}
                        </span>
                      ))}
                    </div>
                  )}
                  <p className="text-xs text-[#5E4229] font-medium inline-flex items-center justify-center gap-1">
                    <MapPin className="w-3.5 h-3.5 text-[#8B1E24] shrink-0" />
                    <span className="line-clamp-1">{chap.ceremony.venueName}</span>
                  </p>
                  {chap.ceremony.fullAddress && (
                    <p className="text-[10px] text-[#6B4E4F] line-clamp-1">
                      {chap.ceremony.fullAddress}
                    </p>
                  )}

                  <div className="inline-flex flex-wrap items-center justify-center gap-1.5 px-3 py-1 rounded-full bg-[#FEF7E6] border border-[#C69749]/45 text-[11px] font-medium text-[#2E1402]">
                    <span>{chap.ceremony.dressCode}</span>
                    {chap.ceremony.dressSwatches.slice(0, 3).map((sw) => (
                      <span
                        key={sw.label}
                        title={sw.label}
                        className="w-3 h-3 rounded-full border border-black/15 shrink-0"
                        style={{ backgroundColor: sw.hex }}
                      />
                    ))}
                  </div>

                  {chap.photoSlots[0] && (
                    <button
                      type="button"
                      onClick={() => setLightboxIdx(chap.photoSlots[0].mediaIdx)}
                      className="block mx-auto w-full max-w-[230px] aspect-[16/9] rounded-xl overflow-hidden border border-[#C69749]/40 cursor-pointer shadow-xs"
                    >
                      <SafeHeritageImage
                        src={chap.photoSlots[0].src}
                        fallbackSrc={chap.photoSlots[0].fallbackSrc}
                        alt={chap.photoSlots[0].caption}
                        captionBadge={chap.photoSlots[0].caption}
                      />
                    </button>
                  )}

                  {chap.ceremony.programNotes && (
                    <p className="text-[11px] text-[#6B4E4F] leading-snug line-clamp-2">
                      {chap.ceremony.programNotes}
                    </p>
                  )}

                  <div className="pt-1 flex flex-wrap items-center justify-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleCeremonyRsvpAction(chap.ceremony)}
                      className="min-h-[42px] px-5 rounded-full bg-[#8B1E24] text-[#FFFDF7] text-xs font-semibold shadow-sm hover:bg-[#70161B] transition-colors cursor-pointer inline-flex items-center justify-center gap-1.5"
                    >
                      {isAttendingRsvp(chap.ceremony) && (
                        <Check strokeWidth={1.5} className="w-3.5 h-3.5 shrink-0" />
                      )}
                      <span>{rsvpButtonText(chap.ceremony, 'Confirm Haldi RSVP')}</span>
                    </button>
                    {!chap.isPreviewTemplate && (
                      <a
                        href={chap.ceremony.venueMapUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="min-h-[42px] px-3.5 rounded-full bg-[#F9F7F2] border border-[#C69749]/50 text-[#2E1402] text-xs font-semibold inline-flex items-center gap-1"
                      >
                        <ExternalLink strokeWidth={1.5} className="w-3.5 h-3.5 text-[#8B1E24]" />
                        <span>Directions</span>
                      </a>
                    )}
                  </div>
                </div>
              </div>
            </AmbientStage>
          </div>
        </section>
      );
    }

    if (chap.renderKind === 'video_sangeet') {
      const sangeetSpec = chap.skipStageA ? VIDEO_SANGEET_SPEC : VIDEO_ARCH_SPEC;
      return (
        <section
          key={chap.id}
          id={chap.id}
          data-rh-horizontal-bridge
          className="relative w-full overflow-x-clip"
          style={{ height: sectionHeightDvh(videoArchTravel(sangeetSpec)) }}
        >
          <div className="rh-sticky-stage sticky top-0 w-full h-[100lvh] overflow-hidden">
            <AmbientStage
              videoSrc={ROYAL_HAVELI_ASSETS.videos.sangeet}
              mobilePosterSrc={ROYAL_HAVELI_ASSETS.posters.sangeetMobile}
              desktopBackdropSrc={ROYAL_HAVELI_ASSETS.posters.sangeetDesktop}
              alt="Starry Sangeet twilight courtyard"
              darkMood
            >
              {!chap.skipStageA && (
                <ArchFrame
                  useIvoryVoid={false}
                  stageAContent={
                    <div className="px-2 space-y-1">
                      <p className="rh-font-display text-[9px] tracking-[0.18em] uppercase text-[#F3D999] font-bold">
                        {chap.chapterTag}
                      </p>
                      <h2 className="rh-font-serif text-xl sm:text-2xl font-semibold text-[#FFFDF7]">
                        {chap.ceremony.title}
                      </h2>
                    </div>
                  }
                />
              )}

              {/* Outer wrapper owns centering -> chandelier never suffers baked GSAP transform offset */}
              <div className="pointer-events-none absolute top-14 sm:top-16 inset-x-0 z-[24] flex justify-center">
                <div data-rh-chandelier className="will-change-transform">
                  <img
                    src={ROYAL_HAVELI_ASSETS.props.peacockChandelier}
                    alt=""
                    aria-hidden="true"
                    className="rh-chandelier-rock w-20 sm:w-24 h-auto object-contain md:drop-shadow-[0_12px_24px_rgba(0,0,0,0.65)]"
                  />
                </div>
              </div>

              {/* Scenery Hold Starlit Sangeet Title (`35dvh` living starry hold) */}
              <div
                data-rh-pass1-title
                className="pointer-events-none relative z-20 px-6 pt-44 sm:pt-48 text-center space-y-1"
              >
                <p className="rh-font-display text-[10px] tracking-[0.24em] uppercase text-[#F3D999] font-bold">
                  {chap.chapterTag}
                </p>
                <h2 className="rh-font-serif text-3xl sm:text-4xl font-semibold text-[#FFFDF7] drop-shadow-sm">
                  {chap.ceremony.title}
                </h2>
              </div>

              {/* Frosted Scrim over twilight video */}
              <div
                data-rh-stage-c-scrim
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 z-[22] bg-[#0F172A]/76 opacity-0"
              />

              {/* Stage C Luminous Warm-White Sangeet & Song Request Card (Rock-Steady Reading Hold) */}
              <div className="absolute inset-x-0 top-0 h-[100svh] z-[25] flex items-center justify-center px-4 sm:px-6 pt-16 pb-20 pointer-events-none">
                <div
                  data-rh-stage-c-card
                  data-rh-petal-safe
                  className="pointer-events-auto relative w-full max-w-[395px] max-h-[calc(100svh-9rem)] overflow-y-auto rounded-[24px] bg-[#FCF8F0]/97 border border-[#C69749]/60 ring-1 ring-inset ring-[#C69749]/25 shadow-[0_24px_65px_-16px_rgba(12,16,32,0.55)] px-5 py-5 text-center space-y-2.5 text-[#2E1402] opacity-0"
                >
                  <span aria-hidden="true" className="pointer-events-none absolute top-2.5 left-2.5 w-3.5 h-3.5 border-t border-l border-[#C69749]/75 rounded-tl-md" />
                  <span aria-hidden="true" className="pointer-events-none absolute top-2.5 right-2.5 w-3.5 h-3.5 border-t border-r border-[#C69749]/75 rounded-tr-md" />
                  <span aria-hidden="true" className="pointer-events-none absolute bottom-2.5 left-2.5 w-3.5 h-3.5 border-b border-l border-[#C69749]/75 rounded-bl-md" />
                  <span aria-hidden="true" className="pointer-events-none absolute bottom-2.5 right-2.5 w-3.5 h-3.5 border-b border-r border-[#C69749]/75 rounded-br-md" />
                  <div className="w-12 h-[1px] bg-gradient-to-r from-transparent via-[#C69749] to-transparent mx-auto" />
                  <p className="rh-font-display text-[10px] tracking-[0.2em] uppercase text-[#8B1E24] font-bold">
                    {chap.chapterTag}
                  </p>
                  <h3 className="rh-font-script text-[2.1rem] sm:text-[2.45rem] font-normal leading-[1.08]">
                    {chap.ceremony.title}
                  </h3>
                  {chap.ceremony.poeticSubtitle && (
                    <p className="rh-font-serif italic text-xs text-[#6B4E4F]">
                      {chap.ceremony.poeticSubtitle}
                    </p>
                  )}
                  <p className="text-xs sm:text-sm font-semibold text-[#3C2F2F] weds-tabular">
                    {chap.ceremony.dateLabel} · {chap.ceremony.timeLabel}
                  </p>
                  {Array.isArray(chap.ceremony.subRituals) && chap.ceremony.subRituals.length > 0 && (
                    <div className="flex flex-wrap items-center justify-center gap-1">
                      {chap.ceremony.subRituals.slice(0, 4).map((sr, i) => (
                        <span
                          key={`${sr.label}-${i}`}
                          className="px-2 py-0.5 rounded-full bg-[#F9F7F2] border border-[#C69749]/40 text-[10px] font-medium text-[#5E4229] weds-tabular"
                        >
                          {sr.label} · {sr.time}
                        </span>
                      ))}
                    </div>
                  )}
                  <p className="text-xs text-[#5E4229] font-medium inline-flex items-center justify-center gap-1">
                    <MapPin className="w-3.5 h-3.5 text-[#8B1E24] shrink-0" />
                    <span className="line-clamp-1">{chap.ceremony.venueName}</span>
                  </p>
                  {chap.ceremony.fullAddress && (
                    <p className="text-[10px] text-[#6B4E4F] line-clamp-1">
                      {chap.ceremony.fullAddress}
                    </p>
                  )}

                  <div className="inline-flex flex-wrap items-center justify-center gap-1.5 px-3 py-1 rounded-full bg-[#F5EFE2] border border-[#C69749]/45 text-[11px] font-medium text-[#2E1402]">
                    <span>{chap.ceremony.dressCode}</span>
                    {chap.ceremony.dressSwatches.slice(0, 3).map((sw) => (
                      <span
                        key={sw.label}
                        title={sw.label}
                        className="w-3 h-3 rounded-full border border-black/15 shrink-0"
                        style={{ backgroundColor: sw.hex }}
                      />
                    ))}
                  </div>

                  {chap.photoSlots[0] && (
                    <button
                      type="button"
                      onClick={() => setLightboxIdx(chap.photoSlots[0].mediaIdx)}
                      className="block mx-auto w-full max-w-[230px] aspect-[16/9] rounded-xl overflow-hidden border border-[#C69749]/40 cursor-pointer shadow-xs"
                    >
                      <SafeHeritageImage
                        src={chap.photoSlots[0].src}
                        fallbackSrc={chap.photoSlots[0].fallbackSrc}
                        alt={chap.photoSlots[0].caption}
                        captionBadge={chap.photoSlots[0].caption}
                      />
                    </button>
                  )}

                  {chap.ceremony.programNotes && (
                    <p className="text-[11px] text-[#6B4E4F] leading-snug line-clamp-2">
                      {chap.ceremony.programNotes}
                    </p>
                  )}

                  <div className="pt-1 flex flex-wrap items-center justify-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleCeremonyRsvpAction(chap.ceremony)}
                      className="min-h-[42px] px-5 rounded-full bg-[#8B1E24] text-[#FFFDF7] text-xs font-semibold shadow-sm hover:bg-[#70161B] transition-colors cursor-pointer inline-flex items-center justify-center gap-1.5"
                    >
                      {isAttendingRsvp(chap.ceremony) && (
                        <Check strokeWidth={1.5} className="w-3.5 h-3.5 shrink-0" />
                      )}
                      <span>{rsvpButtonText(chap.ceremony, 'Confirm Sangeet RSVP')}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (!model.isVerified) {
                          onOpenAuthSheet();
                        } else {
                          setSongModalOpen(true);
                        }
                      }}
                      className="min-h-[42px] px-4 rounded-full bg-[#131D35] border border-[#C69749]/55 text-[#FFFDF7] text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-[#1E2949] transition-colors cursor-pointer"
                    >
                      <Music2 strokeWidth={1.5} className="w-3.5 h-3.5 text-[#C69749]" />
                      <span>{model.songRequest ? 'Song Queued' : 'Request a Song'}</span>
                    </button>
                    {!chap.isPreviewTemplate && (
                      <a
                        href={chap.ceremony.venueMapUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="min-h-[42px] px-3.5 rounded-full bg-[#F9F7F2] border border-[#C69749]/50 text-[#2E1402] text-xs font-semibold inline-flex items-center gap-1"
                      >
                        <ExternalLink strokeWidth={1.5} className="w-3.5 h-3.5 text-[#8B1E24]" />
                        <span>Directions</span>
                      </a>
                    )}
                  </div>
                </div>
              </div>
            </AmbientStage>
          </div>
        </section>
      );
    }

    // `video_mandap` -> Shubh Vivah & Lakeside Mandap + Sacred Agni (`35dvh` scenery -> `100dvh` hold)
    return (
      <section
        key={chap.id}
        id={chap.id}
        className="relative w-full overflow-x-clip"
        style={{ height: sectionHeightDvh(videoArchTravel(VIDEO_ARCH_SPEC)) }}
      >
        <div className="rh-sticky-stage sticky top-0 w-full h-[100lvh] overflow-hidden">
          <AmbientStage
            videoSrc={ROYAL_HAVELI_ASSETS.videos.mandap}
            mobilePosterSrc={ROYAL_HAVELI_ASSETS.posters.mandapMobile}
            desktopBackdropSrc={ROYAL_HAVELI_ASSETS.posters.mandapDesktop}
            alt="Sunset lakeside mandap terrace"
          >
            <ArchFrame
              useIvoryVoid={false}
              stageAContent={
                <div className="px-2 space-y-1">
                  <p className="rh-font-display text-[9px] tracking-[0.18em] uppercase text-[#8B1E24] font-bold">
                    {chap.chapterTag}
                  </p>
                  <h2 className="rh-font-serif text-xl sm:text-2xl font-semibold text-[#2E1402] drop-shadow-[0_1px_8px_rgba(255,253,247,0.9)]">
                    {chap.ceremony.title}
                  </h2>
                </div>
              }
            />

            {/* Golden Hour Mandap Floating Title */}
            <div
              data-rh-pass1-title
              className="pointer-events-none relative z-20 px-6 pt-16 sm:pt-20 text-center space-y-1 opacity-0"
            >
              <p className="rh-font-display text-[10px] tracking-[0.24em] uppercase text-[#8B1E24] font-bold">
                {chap.chapterTag}
              </p>
              <h2 className="rh-font-serif text-3xl sm:text-4xl font-semibold text-[#2E1402] drop-shadow-[0_1px_12px_rgba(255,253,247,0.92)]">
                {chap.ceremony.title}
              </h2>
            </div>

            {/* Sacred Agni Havan Kund centered via outer flex wrapper (zero GSAP translate bake bug) */}
            <div className="pointer-events-none absolute inset-x-0 bottom-[6%] z-[18] flex justify-center">
              <div data-rh-mandap-agni className="relative flex items-center justify-center">
                <div
                  aria-hidden="true"
                  className="rh-agni-aura absolute w-36 h-36 rounded-full blur-xl"
                  style={{
                    background:
                      'radial-gradient(circle, rgba(245, 158, 11, 0.72) 0%, rgba(198, 151, 73, 0.35) 55%, transparent 75%)',
                  }}
                />
                <img
                  src={ROYAL_HAVELI_ASSETS.props.agni}
                  alt="Sacred Havan Agni"
                  className="relative w-24 sm:w-28 h-auto object-contain md:drop-shadow-md"
                />
              </div>
            </div>

            {/* Frosted Scrim over sunset mandap */}
            <div
              data-rh-stage-c-scrim
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 z-[22] bg-[#FAF6EE]/86 opacity-0"
            />

            {/* Stage C Luminous Warm-White Shubh Vivah Schedule Card (Rock-Steady Reading Hold) */}
            <div className="absolute inset-x-0 top-0 h-[100svh] z-[25] flex items-center justify-center px-4 sm:px-6 pt-16 pb-20 pointer-events-none">
              <div
                data-rh-stage-c-card
                data-rh-petal-safe
                className="pointer-events-auto relative w-full max-w-[395px] max-h-[calc(100svh-9rem)] overflow-y-auto rounded-[24px] bg-[#FCF8F0]/97 border border-[#C69749]/60 ring-1 ring-inset ring-[#C69749]/25 shadow-[0_24px_65px_-16px_rgba(46,20,2,0.42)] px-5 py-5 text-center space-y-2.5 text-[#2E1402] opacity-0"
              >
                <span aria-hidden="true" className="pointer-events-none absolute top-2.5 left-2.5 w-3.5 h-3.5 border-t border-l border-[#C69749]/75 rounded-tl-md" />
                <span aria-hidden="true" className="pointer-events-none absolute top-2.5 right-2.5 w-3.5 h-3.5 border-t border-r border-[#C69749]/75 rounded-tr-md" />
                <span aria-hidden="true" className="pointer-events-none absolute bottom-2.5 left-2.5 w-3.5 h-3.5 border-b border-l border-[#C69749]/75 rounded-bl-md" />
                <span aria-hidden="true" className="pointer-events-none absolute bottom-2.5 right-2.5 w-3.5 h-3.5 border-b border-r border-[#C69749]/75 rounded-br-md" />
                <div className="w-12 h-[1px] bg-gradient-to-r from-transparent via-[#C69749] to-transparent mx-auto" />
                <p className="rh-font-display text-[10px] tracking-[0.2em] uppercase text-[#8B1E24] font-bold">
                  {chap.chapterTag}
                </p>
                <h3 className="rh-font-script text-[2.1rem] sm:text-[2.45rem] font-normal leading-[1.08]">
                  {chap.ceremony.title}
                </h3>
                {chap.ceremony.poeticSubtitle && (
                  <p className="rh-font-serif italic text-xs text-[#6B4E4F]">
                    {chap.ceremony.poeticSubtitle}
                  </p>
                )}
                <p className="text-xs sm:text-sm font-semibold text-[#3C2F2F] weds-tabular">
                  {chap.ceremony.dateLabel} · {chap.ceremony.timeLabel}
                </p>

                <div className="flex flex-wrap items-center justify-center gap-1.5">
                  {(Array.isArray(chap.ceremony.subRituals) && chap.ceremony.subRituals.length > 0
                    ? chap.ceremony.subRituals.map((sr) => `${sr.label} · ${sr.time}`)
                    : chap.subEvents.length > 1
                      ? chap.subEvents.map((e) => `${e.title} · ${e.timeLabel}`)
                      : ['Baraat Welcome', 'Varmala', 'Saat Phere', 'Ashirwad']
                  ).map((pill) => (
                    <span
                      key={pill}
                      className="px-2.5 py-0.5 rounded-full bg-[#F5EFE2] border border-[#C69749]/45 text-[10px] font-semibold text-[#3C2F2F]"
                    >
                      {pill}
                    </span>
                  ))}
                </div>

                <p className="text-xs text-[#5E4229] font-medium inline-flex items-center justify-center gap-1">
                  <MapPin className="w-3.5 h-3.5 text-[#8B1E24] shrink-0" />
                  <span className="line-clamp-1">{chap.ceremony.venueName}</span>
                </p>
                {chap.ceremony.fullAddress && (
                  <p className="text-[10px] text-[#6B4E4F] line-clamp-1">
                    {chap.ceremony.fullAddress}
                  </p>
                )}

                <div className="inline-flex flex-wrap items-center justify-center gap-1.5 px-3 py-1 rounded-full bg-[#F5EFE2] border border-[#C69749]/45 text-[11px] font-medium text-[#2E1402]">
                  <span>{chap.ceremony.dressCode}</span>
                  {chap.ceremony.dressSwatches.slice(0, 3).map((sw) => (
                    <span
                      key={sw.label}
                      title={sw.label}
                      className="w-3 h-3 rounded-full border border-black/15 shrink-0"
                      style={{ backgroundColor: sw.hex }}
                    />
                  ))}
                </div>

                {chap.photoSlots[0] && (
                  <button
                    type="button"
                    onClick={() => setLightboxIdx(chap.photoSlots[0].mediaIdx)}
                    className="block mx-auto w-full max-w-[230px] aspect-[16/9] rounded-xl overflow-hidden border border-[#C69749]/40 cursor-pointer shadow-xs"
                  >
                    <SafeHeritageImage
                      src={chap.photoSlots[0].src}
                      fallbackSrc={chap.photoSlots[0].fallbackSrc}
                      alt={chap.photoSlots[0].caption}
                      captionBadge={chap.photoSlots[0].caption}
                    />
                  </button>
                )}

                <div className="pt-1 flex flex-wrap items-center justify-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleCeremonyRsvpAction(chap.ceremony)}
                    className="min-h-[42px] px-5 rounded-full bg-[#8B1E24] text-[#FFFDF7] text-xs font-semibold shadow-sm hover:bg-[#70161B] transition-colors cursor-pointer inline-flex items-center justify-center gap-1.5"
                  >
                    {isAttendingRsvp(chap.ceremony) && (
                      <Check strokeWidth={1.5} className="w-3.5 h-3.5 shrink-0" />
                    )}
                    <span>{rsvpButtonText(chap.ceremony, 'Confirm Wedding RSVP')}</span>
                  </button>
                  {!chap.isPreviewTemplate && (
                    <a
                      href={chap.ceremony.venueMapUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="min-h-[42px] px-3.5 rounded-full bg-[#F9F7F2] border border-[#C69749]/50 text-[#2E1402] text-xs font-semibold inline-flex items-center gap-1"
                    >
                      <ExternalLink strokeWidth={1.5} className="w-3.5 h-3.5 text-[#8B1E24]" />
                      <span>Directions</span>
                    </a>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      if (model.icsDownloadUrl) {
                        window.open(model.icsDownloadUrl, '_blank', 'noopener,noreferrer');
                      } else {
                        downloadCeremonyIcs(chap.ceremony, model.partner1, model.partner2);
                      }
                    }}
                    className="min-h-[42px] px-3.5 rounded-full bg-[#F9F7F2] border border-[#C69749]/50 text-[#2E1402] text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <CalendarPlus strokeWidth={1.5} className="w-3.5 h-3.5 text-[#8B1E24]" />
                    <span>Calendar</span>
                  </button>
                </div>
              </div>
            </div>
          </AmbientStage>
        </div>
      </section>
    );
  };

  return (
    <div ref={rootRef} className="rh-storybook-root relative min-h-[100svh] w-full overflow-x-clip">
      {/* BEAT 0 — Grand Haveli Entrance Doors (unmounts itself after seamless walkthrough completes; Replay resets key) */}
      <DoorCover
        key={doorCycleKey}
        partner1={model.partner1}
        partner2={model.partner2}
        dateRangeLabel={model.dateRangeLabel}
        venueCity={model.venueCity}
        sacredCrest={model.sacredCrest}
        invocationLines={model.etiquette.invocationLines}
        showGaneshaEmblem={model.etiquette.showGaneshaEmblem}
        isHindi={isHindi}
        onTapStart={audio.startOnGesture}
        onOpen={() => setDoorOpened(true)}
      />

      {/* Persistent Living Layers */}
      <LivingFloraOverlay
        nightMode={nightFloraActive}
        visible={doorOpened && !inFinale}
      />
      <PetalCanvas ref={petalCanvasRef} active={doorOpened} subtleBehindFinale={inFinale} />

      <FloatingHud
        visible={doorOpened}
        inFinale={inFinale}
        isVerified={model.isVerified}
        isPersonalized={model.isPersonalized}
        householdRsvpStatus={model.householdRsvpStatus}
        musicPlaying={audio.isPlaying}
        isMuted={audio.isMuted}
        activeSectionId={activeSectionId}
        chapters={activeChapters}
        isHindi={isHindi}
        nightMode={nightFloraActive}
        onToggleMusic={audio.toggleMute}
        onRsvpClick={() => {
          if (
            model.isVerified ||
            (model.pendingRsvpAllowed && !identityRejected) ||
            justSubmittedReceipt !== null
          ) {
            scrollToFinaleRsvp();
          } else {
            onOpenAuthSheet();
          }
        }}
        onJumpToChapter={jumpToChapter}
      />

      {/* BEAT 1 — WELCOME COURTYARD (`loop-aangan.mp4` + `toran.webp` + Dome Welcome Header) */}
      <section id="rh-beat-1" className="relative w-full h-[180svh]">
        <div className="rh-sticky-stage sticky top-0 w-full h-[100lvh] overflow-hidden">
          <AmbientStage
            videoSrc={ROYAL_HAVELI_ASSETS.videos.aangan}
            mobilePosterSrc={ROYAL_HAVELI_ASSETS.posters.aanganMobile}
            desktopBackdropSrc={ROYAL_HAVELI_ASSETS.posters.aanganDesktop}
            alt={`${model.partner1} and ${model.partner2} Haveli Courtyard`}
          >
            <img
              src={ROYAL_HAVELI_ASSETS.props.toran}
              alt=""
              aria-hidden="true"
              className="rh-toran-sway pointer-events-none absolute -top-2 inset-x-0 w-full h-auto max-h-[104px] object-cover object-top z-20 select-none"
            />

            {/* Crystal-Clear Welcome Header positioned directly inside open scalloped sky dome (`scroll = 0`) */}
            <div
              data-rh-dome-header
              data-rh-petal-safe
              className="relative z-20 mx-auto pt-[14.5svh] sm:pt-[13.5svh] px-9 sm:px-12 flex flex-col items-center text-center space-y-1.5"
            >
              <div className="w-16 h-[1px] bg-gradient-to-r from-transparent via-[#C69749] to-transparent" />

              <div className="space-y-0.5">
                {(model.etiquette.invocationLines.length > 0
                  ? model.etiquette.invocationLines
                  : ['|| श्री गणेशाय नमः ||']
                ).map((line, i) => (
                  <p key={i} className="rh-font-serif text-[12px] sm:text-[13.5px] font-semibold text-[#8B1E24] tracking-wide">
                    {line}
                  </p>
                ))}
              </div>
              {model.etiquette.regionalGreeting && (
                <p className="rh-font-display text-[10px] tracking-[0.22em] uppercase text-[#5E4229] font-semibold">
                  {model.etiquette.regionalGreeting}
                </p>
              )}

              <h1 className="rh-font-serif capitalize text-[2.25rem] sm:text-[2.85rem] leading-[1.05] font-semibold text-[#2E1402] drop-shadow-[0_1px_12px_rgba(255,253,247,0.85)]">
                {model.partner1}{' '}
                <span className="italic font-normal text-[#C69749] px-0.5">&amp;</span>{' '}
                {model.partner2}
              </h1>

              <div className="w-14 h-[1px] bg-gradient-to-r from-transparent via-[#C69749] to-transparent" />

              {model.etiquette.destinationTagline && (
                <p className="text-[11px] font-medium text-[#6B4E4F]">
                  {model.etiquette.destinationTagline}
                </p>
              )}

              {model.recipientDisplayName || model.householdGreetingName ? (
                <p className="rh-font-serif text-xs sm:text-sm italic font-semibold text-[#3C2F2F] max-w-[260px] leading-snug">
                  {isHindi
                    ? `सस्नेह निमंत्रण: ${model.recipientDisplayName || model.householdGreetingName}`
                    : `Warmly inviting ${model.recipientDisplayName || model.householdGreetingName}`}
                </p>
              ) : (
                <p className="rh-font-serif text-xs sm:text-[13.5px] italic font-medium text-[#3C2F2F] max-w-[255px] leading-snug">
                  {isHindi
                    ? 'परिवार सहित हमारे विवाह समारोह में पधारने का स्नेहभरा आमंत्रण'
                    : 'Together with their families, invite you to celebrate their wedding'}
                </p>
              )}

              <p className="text-[11px] sm:text-xs font-semibold uppercase tracking-[0.16em] text-[#5E4229] weds-tabular pt-0.5">
                {model.dateRangeLabel} · {model.venueCity}
              </p>
            </div>

            {/* Subtle single downward chevron micro-cue (fades permanently past 3% scroll) */}
            <div className="pointer-events-none absolute inset-x-0 top-0 h-[100svh] z-30">
              <div
                data-rh-scroll-cue
                aria-hidden="true"
                className={`absolute bottom-5 inset-x-0 flex justify-center transition-opacity duration-300 ${
                  beat1ChevronDismissed ? 'opacity-0' : 'opacity-100'
                }`}
              >
                <span className="w-7 h-7 rounded-full bg-[#FAF6EE]/92 border border-[#C69749]/45 shadow-xs flex items-center justify-center">
                  <ChevronDown
                    strokeWidth={1.5}
                    className="w-4 h-4 text-[#9E7227] rh-micro-chevron"
                  />
                </span>
              </div>
            </div>
          </AmbientStage>
        </div>
      </section>

      {/* BEAT 2 — BARAAT STREET PAN + OUR STORY + FLOATING 3-PHOTO GALLERY STRIP */}
      <section
        id="rh-beat-2"
        data-rh-horizontal-bridge
        className="relative w-full h-[185svh]"
      >
        <div className="rh-sticky-stage sticky top-0 w-full h-[100lvh] overflow-hidden bg-[#F5EFE2] flex items-center justify-center">
          <div aria-hidden="true" className="hidden md:block absolute inset-0 overflow-hidden">
            <img
              src={ROYAL_HAVELI_ASSETS.backdrops.baraat}
              alt=""
              className="w-full h-full object-cover scale-110 blur-xl opacity-55"
            />
          </div>

          <div className="relative z-10 w-full h-[100lvh] md:max-w-[540px] md:border-x md:border-[#C69749]/45 overflow-hidden bg-[#EFE6D4]">
            <div
              data-rh-baraat-wall
              className="absolute inset-y-0 left-0 h-full w-[240vw] md:w-[180vw] max-w-none will-change-transform [backface-visibility:hidden]"
            >
              <img
                src={ROYAL_HAVELI_ASSETS.backdrops.baraat}
                alt="Painted Udaipur haveli street wall"
                className="h-full w-full object-cover object-bottom"
              />
            </div>

            {/* Animated Dhol & Groom Trotting Along Sandy Street Lane (no mobile drop-shadow filter on animated WebPs!) */}
            <div
              data-rh-dhol-group
              className="pointer-events-none absolute bottom-[10%] left-[4%] z-20 flex items-end gap-2 sm:gap-4 will-change-transform [backface-visibility:hidden]"
            >
              <HeritageSprite
                animatedSrc={ROYAL_HAVELI_ASSETS.animated.dhol}
                staticSrc={ROYAL_HAVELI_ASSETS.staticChars.dhol}
                reducedMotion={reducedMotion}
                alt="Dhol drummer"
                className="h-[19svh] sm:h-[22svh] w-auto object-contain md:drop-shadow-[0_12px_18px_rgba(30,15,5,0.28)]"
              />
              <HeritageSprite
                animatedSrc={ROYAL_HAVELI_ASSETS.animated.groomOnGhodi}
                staticSrc={ROYAL_HAVELI_ASSETS.staticChars.groomOnGhodi}
                reducedMotion={reducedMotion}
                alt="Groom arriving on ghodi"
                className="h-[25svh] sm:h-[29svh] w-auto object-contain md:drop-shadow-[0_14px_22px_rgba(30,15,5,0.32)]"
              />
            </div>

            {/* Interlude #1: Our Story Card (`mt-16` HUD clearance + Zero clipped copy!) */}
            <div
              data-rh-story-window
              className="relative z-30 mx-auto mt-16 sm:mt-20 w-[88%] max-w-[365px] rounded-[26px] border border-[#C69749]/55 bg-[#F9F7F2]/96 px-4 py-4 sm:p-5 text-center shadow-[0_24px_60px_-14px_rgba(46,20,2,0.42)] will-change-transform"
            >
              <div className="relative mx-auto w-36 h-40 flex items-center justify-center">
                <svg
                  aria-hidden="true"
                  viewBox="0 0 180 220"
                  className="pointer-events-none absolute inset-0 w-full h-full z-20"
                >
                  <path
                    d="M12,212 L12,86 C12,68 24,62 34,54 C42,46 42,32 58,26 C72,22 82,10 90,6 C98,10 108,22 122,26 C138,32 138,46 146,54 C156,62 168,68 168,86 L168,212 Z"
                    fill="none"
                    stroke="#C69749"
                    strokeWidth="2.5"
                  />
                  <path
                    d="M18,206 L18,88 C18,74 28,68 38,60 C46,52 46,39 60,33 C73,29 83,18 90,14 C97,18 107,29 120,33 C134,39 134,52 142,60 C152,68 162,74 162,88 L162,206 Z"
                    fill="none"
                    stroke="#8B1E24"
                    strokeWidth="1"
                    strokeOpacity="0.45"
                  />
                </svg>
                <div
                  className="w-[116px] h-[146px] overflow-hidden bg-[#F5EFE2] mt-2"
                  style={{
                    clipPath:
                      'polygon(50% 4%, 72% 14%, 88% 28%, 94% 44%, 94% 96%, 6% 96%, 6% 44%, 12% 28%, 28% 14%)',
                  }}
                >
                  <SafeHeritageImage
                    src={model.coupleHighlightImage}
                    fallbackSrc={ROYAL_HAVELI_ASSETS.posters.aanganDesktop}
                    alt={`${model.partner1} and ${model.partner2}`}
                    captionBadge="Couple Portrait"
                  />
                </div>

                <img
                  src={ROYAL_HAVELI_ASSETS.props.handHold}
                  alt="Couple hands together"
                  className="rh-feathered-watercolor pointer-events-none absolute -bottom-2 -right-6 w-20 h-20 object-cover z-30"
                />
              </div>

              <p className="rh-font-display text-[10px] tracking-[0.22em] uppercase text-[#8B1E24] font-semibold mt-1.5">
                {model.etiquette.storyEyebrow?.trim() || (isHindi ? 'हमारी कहानी' : 'Our Story')}
              </p>
              <h3 className="rh-font-serif text-xl sm:text-2xl font-semibold text-[#2E1402] leading-snug">
                {model.partner1} &amp; {model.partner2}
              </h3>
              <p className="text-xs text-[#5E4229] leading-relaxed mt-1">
                {model.ourStoryParagraph}
              </p>

              <button
                type="button"
                onClick={() => setLightboxIdx(0)}
                className="mt-2.5 min-h-[38px] px-4 rounded-full border border-[#C69749]/60 bg-[#F5EFE2] text-[#2E1402] text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-[#EFE5D1] transition-colors cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5 text-[#8B1E24]" />
                <span>{isHindi ? 'यादें देखें' : 'View Moments'}</span>
              </button>
            </div>

            {/* Interlude #2: Floating 3-Photo Couple Gallery Strip Across Upper Street Sky */}
            <div
              data-rh-floating-strip
              className="pointer-events-auto absolute top-20 inset-x-3 z-[32] flex items-center justify-center gap-2.5 sm:gap-3 opacity-0"
            >
              {model.storyFloatingPhotos.slice(0, 3).map((ph, idx) => (
                <button
                  key={ph.id}
                  type="button"
                  onClick={() => setLightboxIdx(idx)}
                  className={`w-[104px] sm:w-[132px] rounded-xl bg-[#FFFDF9]/96 p-1.5 pb-2 border border-[#C69749]/60 shadow-[0_14px_30px_-10px_rgba(46,20,2,0.45)] cursor-pointer hover:scale-105 transition-transform ${
                    idx === 0 ? '-rotate-3' : idx === 1 ? 'rotate-1 -translate-y-2' : 'rotate-3'
                  }`}
                >
                  <div className="aspect-[4/3] rounded-lg overflow-hidden">
                    <SafeHeritageImage
                      src={ph.url}
                      fallbackSrc={ph.fallbackUrl || ROYAL_HAVELI_ASSETS.posters.aanganDesktop}
                      alt={ph.caption || 'Story glimpse'}
                    />
                  </div>
                  <p className="mt-1 rh-font-serif text-[10px] sm:text-[11px] font-semibold text-[#2E1402] line-clamp-1">
                    {ph.caption}
                  </p>
                </button>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* DYNAMIC CHRONOLOGICAL CHAPTERS (BEATS 3..9: Mehndi, Haldi, Myra/Custom, Sangeet, Convergence+Varmala, Mandap+Agni, Reception) */}
      {model.timelineChapters.map(renderTimelineChapter)}

      {/* BEAT 10 — GRAND FINALE: STATIC PARCHMENT RSVP, 6-SLOT COUPLE ALBUM & LOGISTICS HUB */}
      <section
        id={FINALE_SECTION_ID}
        className="relative z-20 w-full bg-[#F9F7F2] border-t border-[#C69749]/35 px-4 sm:px-6 pt-20 pb-24 text-[#3C2F2F]"
      >
        <div className="max-w-4xl mx-auto space-y-12">
          {!model.hasAuthenticatedCeremonies && (
            <div className="text-center space-y-2 max-w-xl mx-auto">
              <p className="rh-font-display text-[11px] tracking-[0.22em] uppercase text-[#8B1E24] font-semibold">
                Save The Date · {model.venueCity}
              </p>
              <h2 className="rh-font-serif text-3xl sm:text-4xl font-semibold text-[#2E1402]">
                Unlock Your Family Celebration Pass
              </h2>
              <p className="text-sm text-[#6B4E4F]">
                Enter your phone number or invite code to unlock your personalized ceremony itinerary, private venues, stay details &amp; RSVP.
              </p>
            </div>
          )}

          <RoyalHaveliLineageCard model={model} />

          {model.etiquette.showCountdown !== false && (
            <RoyalHaveliCountdownBanner
              startDate={model.startDate}
              partner1={model.partner1}
              partner2={model.partner2}
            />
          )}

          {/* 1. Page-by-Page Royal Folio RSVP Section (6 Clean States) */}
          <div data-rh-petal-safe>
            {justSubmittedReceipt ? (
              <div className="relative rounded-[28px] bg-[#FFFDF9] border border-[#C69749]/55 ring-1 ring-inset ring-[#C69749]/25 p-6 sm:p-8 shadow-[0_24px_60px_-24px_rgba(46,20,2,0.3)] space-y-5 text-center">
                <div className="inline-flex items-center justify-center w-12 h-12 rounded-full bg-[#8B1E24] text-[#FFFDF7] shadow-md mx-auto">
                  <Check className="w-6 h-6" />
                </div>
                <div className="space-y-1.5">
                  <p className="rh-font-display text-[11px] tracking-[0.22em] uppercase text-[#8B1E24] font-semibold">
                    Royal Folio Sealed
                  </p>
                  <h3 className="rh-font-serif text-3xl font-semibold text-[#2E1402]">
                    {justSubmittedReceipt.householdName || 'Your Family RSVP is Confirmed'}
                  </h3>
                  <p className="text-sm text-[#6B4E4F]">
                    {justSubmittedReceipt.rsvpStatus === 'declined'
                      ? 'Your warm blessings and response have been recorded.'
                      : justSubmittedReceipt.rsvpStatus === 'maybe'
                        ? 'Your tentative response has been noted by the hosts.'
                        : justSubmittedReceipt.attendingCeremonyTitles.length > 0
                          ? `Joyfully celebrating ${justSubmittedReceipt.attendingCeremonyTitles.join(', ')} (${justSubmittedReceipt.attendingMemberCount} family member${justSubmittedReceipt.attendingMemberCount === 1 ? '' : 's'}).`
                          : 'Thank you — your family response is now sealed.'}
                  </p>
                </div>

                <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
                  <a
                    href={model.whatsappShareSummaryUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="min-h-[44px] px-5 rounded-full bg-[#065F46] text-white text-xs font-semibold inline-flex items-center gap-2 shadow-sm"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>Share on WhatsApp</span>
                  </a>
                  {model.icsDownloadUrl && (
                    <a
                      href={model.icsDownloadUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="min-h-[44px] px-5 rounded-full bg-[#FAF5EB] border border-[#C69749]/50 text-[#2E1402] text-xs font-semibold inline-flex items-center gap-2"
                    >
                      <CalendarPlus className="w-4 h-4 text-[#8B1E24]" />
                      <span>Save Itinerary (.ics)</span>
                    </a>
                  )}
                </div>

                <div className="pt-2 border-t border-[#C69749]/25">
                  <button
                    type="button"
                    onClick={onOpenAuthSheet}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#8B1E24] hover:underline underline-offset-4 cursor-pointer"
                  >
                    <KeyRound className="w-3.5 h-3.5" />
                    <span>Need to update responses later? Log in with Mobile Number</span>
                  </button>
                </div>
              </div>
            ) : alreadySubmittedConflict ? (
              <div className="rounded-[28px] bg-[#F5EFE2] border border-[#C69749]/50 p-5 sm:p-8 shadow-[0_18px_50px_-24px_rgba(46,20,2,0.28)]">
                <div className="max-w-lg mx-auto space-y-4">
                  <div className="text-center space-y-1.5">
                    <p className="rh-font-display text-[11px] tracking-[0.22em] uppercase text-[#8B1E24] font-semibold">
                      Family Response Already Recorded
                    </p>
                    <h3 className="rh-font-serif text-2xl sm:text-3xl font-semibold text-[#2E1402]">
                      Your Family&apos;s RSVP Is Already Filled
                    </h3>
                    <p className="text-xs sm:text-sm text-[#6B4E4F]">
                      Someone in your family already completed the RSVP. Please verify with your mobile number below to view or edit it.
                    </p>
                  </div>
                  <EnterCelebrationLoginCard
                    slug={model.slug}
                    host={model.host}
                    accessToken={model.accessToken}
                  />
                </div>
              </div>
            ) : model.isVerified && model.members.length > 0 ? (
              <RoyalHaveliRsvpWizard
                key={`verified-${model.householdId || 'hh'}-${model.members.length}`}
                model={model}
                mode="verified"
                onSubmitRsvp={async (payload) => {
                  const res = await submitRoyalHaveliRsvpMutation({
                    slug: model.slug,
                    accessToken: model.accessToken,
                    expectedVersion: versionRef.current ?? model.householdVersion,
                    ...payload,
                  });
                  await syncMutatedHousehold(res.household, res.newVersion);
                }}
              />
            ) : model.pendingRsvpAllowed && !identityRejected && model.members.length > 0 ? (
              !identityConfirmed ? (
                <div className="relative rounded-[28px] bg-[#FFFDF9] border border-[#C69749]/55 ring-1 ring-inset ring-[#C69749]/25 p-6 sm:p-8 shadow-[0_24px_60px_-24px_rgba(46,20,2,0.3)] max-w-xl mx-auto text-center space-y-5">
                  <span aria-hidden="true" className="pointer-events-none absolute top-3 left-3 w-4 h-4 border-t border-l border-[#C69749]/70 rounded-tl-md" />
                  <span aria-hidden="true" className="pointer-events-none absolute top-3 right-3 w-4 h-4 border-t border-r border-[#C69749]/70 rounded-tr-md" />
                  <span aria-hidden="true" className="pointer-events-none absolute bottom-3 left-3 w-4 h-4 border-b border-l border-[#C69749]/70 rounded-bl-md" />
                  <span aria-hidden="true" className="pointer-events-none absolute bottom-3 right-3 w-4 h-4 border-b border-r border-[#C69749]/70 rounded-br-md" />

                  <div className="inline-flex items-center justify-center w-11 h-11 rounded-full bg-[#FAF5EB] border border-[#C69749]/50 text-[#8B1E24] mx-auto">
                    <ShieldCheck className="w-5 h-5" />
                  </div>

                  <div className="space-y-1.5">
                    <p className="rh-font-display text-[11px] tracking-[0.22em] uppercase text-[#8B1E24] font-semibold">
                      Personal Family Invitation
                    </p>
                    <h3 className="rh-font-serif text-2xl sm:text-3xl font-semibold text-[#2E1402]">
                      Are you {model.recipientDisplayName || model.householdName}?
                    </h3>
                    <p className="text-xs sm:text-sm text-[#6B4E4F] leading-relaxed">
                      This invitation RSVP is requested for{' '}
                      <strong className="text-[#2E1402]">
                        {model.recipientDisplayName || model.householdName}
                      </strong>
                      {model.otherFamilyMemberNames.length > 0
                        ? ` & family (${model.otherFamilyMemberNames.join(', ')})`
                        : "'s family"}
                      . Please confirm so we can open your family&apos;s response folio.
                    </p>
                  </div>

                  <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-1">
                    <button
                      type="button"
                      onClick={() => setIdentityConfirmed(true)}
                      className="w-full sm:w-auto min-h-[46px] px-7 rounded-full bg-[#8B1E24] text-[#FFFDF7] text-xs font-semibold tracking-wider uppercase shadow-md hover:bg-[#70161B] transition-colors cursor-pointer"
                    >
                      Yes, I&apos;m {model.recipientFirstName || 'Here'} (Continue)
                    </button>
                    <button
                      type="button"
                      onClick={handleRejectIdentity}
                      className="w-full sm:w-auto min-h-[44px] px-5 rounded-full bg-[#FAF5EB] border border-[#C69749]/55 text-[#3C2F2F] text-xs font-semibold hover:bg-[#F2E9D6] transition-colors cursor-pointer"
                    >
                      No, this link was forwarded to me
                    </button>
                  </div>
                </div>
              ) : (
                <RoyalHaveliRsvpWizard
                  key={`pending-${model.householdId || 'hh'}-${model.recipientMemberId || 'p'}`}
                  model={model}
                  mode="pending_zero_otp"
                  onAlreadySubmittedConflict={() => setAlreadySubmittedConflict(true)}
                  onSubmitRsvp={async (payload) => {
                    const res = await submitRoyalHaveliRsvpMutation({
                      slug: model.slug,
                      accessToken: model.accessToken,
                      usePendingTokenRoute: true,
                      expectedVersion: versionRef.current ?? model.householdVersion,
                      ...payload,
                    });
                    if (typeof res.newVersion === 'number') {
                      versionRef.current = res.newVersion;
                    }
                    petalCanvasRef.current?.triggerPushpaVarsha();
                    setJustSubmittedReceipt(
                      res.receipt || {
                        householdName: model.householdName,
                        submittedByMemberName: model.recipientDisplayName,
                        rsvpStatus: payload.mode === 'attending' ? 'confirmed' : payload.mode,
                        attendingMemberCount:
                          payload.mode === 'attending' ? model.members.length : 0,
                        attendingCeremonyTitles: [],
                        songRequest: payload.songRequest || '',
                        declineBlessingNote: payload.declineBlessingNote || '',
                      }
                    );
                  }}
                />
              )
            ) : (
              <div className="rounded-[28px] bg-[#F5EFE2] border border-[#C69749]/45 p-5 sm:p-8 shadow-[0_18px_50px_-24px_rgba(46,20,2,0.28)]">
                <div className="max-w-lg mx-auto space-y-4">
                  <div className="text-center space-y-1.5">
                    <button
                      type="button"
                      onClick={onOpenAuthSheet}
                      className="min-h-[44px] px-6 rounded-full bg-[#8B1E24] text-[#FFFDF7] text-xs font-bold tracking-[0.14em] uppercase shadow-sm hover:bg-[#70161B] transition-colors cursor-pointer"
                    >
                      Log In with Mobile Number
                    </button>
                    <p className="text-xs text-[#6B4E4F]">
                      Verify your invited mobile number or family invite code to view or update your RSVP.
                    </p>
                  </div>
                  <EnterCelebrationLoginCard
                    slug={model.slug}
                    host={model.host}
                    accessToken={undefined}
                    householdNameHint={undefined}
                  />
                </div>
              </div>
            )}
          </div>

          {/* 2. Scroll-Spreading 5-Frame Couple Collage + Lightbox Album */}
          <div className="space-y-4">
            <div className="text-center space-y-1">
              <p className="rh-font-display text-[11px] tracking-[0.2em] uppercase text-[#8B1E24] font-semibold">
                Glimpses Along the Journey · The Couple Album
              </p>
              <h3 className="rh-font-serif text-3xl font-semibold text-[#2E1402]">
                Cherished Frames &amp; Celebrations
              </h3>
            </div>

            <RoyalCollageSpread
              items={model.momentsGallery}
              partner1={model.partner1}
              partner2={model.partner2}
              onOpenLightbox={(idx) => setLightboxIdx(idx)}
            />
          </div>

          {/* 2b. Place Your Bets Interactive Couple Trivia */}
          <RoyalHaveliCoupleTriviaCard model={model} />

          {/* 2c. Split Family Contacts ("We're a Call Away") */}
          <RoyalHaveliSplitContactsCard model={model} />

          {/* 3. Full Venue Directory, Dress Code Palette & Hospitality Concierge */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {model.allVisibleCeremonies.length > 0 && (
              <div className="rounded-[24px] bg-[#F5EFE2] border border-[#C69749]/40 p-5 space-y-4">
                <h3 className="rh-font-serif text-2xl font-semibold text-[#2E1402]">
                  Your Celebrations &amp; Dress Palette
                </h3>
                <div className="space-y-3">
                  {model.allVisibleCeremonies.map((cer) => (
                    <div
                      key={cer.id}
                      className="rounded-2xl p-3.5 bg-[#F9F7F2] border border-[#C69749]/25 space-y-1.5"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <h4 className="font-semibold text-sm text-[#2E1402]">{cer.title}</h4>
                          <p className="text-xs text-[#6B4E4F] weds-tabular">
                            {cer.dateLabel} · {cer.timeLabel}
                          </p>
                        </div>
                        <a
                          href={cer.venueMapUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="text-xs font-semibold text-[#8B1E24] underline underline-offset-4 shrink-0"
                        >
                          Map
                        </a>
                      </div>
                      <p className="text-xs text-[#5E4229]">{cer.venueName}</p>
                      <div className="flex flex-wrap items-center gap-1.5 pt-1">
                        <span className="text-[11px] font-medium text-[#3C2F2F]">{cer.dressCode}</span>
                        {cer.dressSwatches.slice(0, 4).map((sw) => (
                          <span
                            key={sw.label}
                            title={sw.label}
                            className="w-3 h-3 rounded-full border border-black/15"
                            style={{ backgroundColor: sw.hex }}
                          />
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div
              className={`rounded-[24px] bg-[#F5EFE2] border border-[#C69749]/40 p-5 space-y-4 ${
                model.allVisibleCeremonies.length === 0 ? 'md:col-span-2' : ''
              }`}
            >
              <h3 className="rh-font-serif text-2xl font-semibold text-[#2E1402]">
                Stay, Transfers &amp; Hospitality
              </h3>

              {model.hospitality.rooms.length > 0 && (
                <div className="space-y-1.5">
                  <p className="text-xs font-semibold uppercase tracking-wider text-[#8B1E24]">
                    Suite Allocation
                  </p>
                  {model.hospitality.rooms.map((rm, i) => (
                    <div key={i} className="rounded-xl p-3 bg-[#F9F7F2] border border-[#C69749]/25 text-xs">
                      <p className="font-semibold text-[#2E1402]">
                        {rm.hotelName} · Room {rm.roomNumber}
                      </p>
                      <p className="text-[#6B4E4F]">
                        {[rm.wing && `Wing ${rm.wing}`, rm.roomType].filter(Boolean).join(' · ')}
                      </p>
                    </div>
                  ))}
                </div>
              )}

              {model.hospitality.pickups.length > 0 && (
                <div className="space-y-1.5">
                  <p className="text-xs font-semibold uppercase tracking-wider text-[#8B1E24]">
                    Chauffeur &amp; Pickups
                  </p>
                  {model.hospitality.pickups.map((pk, i) => (
                    <div key={i} className="rounded-xl p-3 bg-[#F9F7F2] border border-[#C69749]/25 text-xs">
                      <p className="font-semibold text-[#2E1402]">
                        {pk.batchLabel} {pk.vehicleLabel ? `· ${pk.vehicleLabel}` : ''}
                      </p>
                      <p className="text-[#6B4E4F]">
                        {[pk.driverName, pk.pickupGate].filter(Boolean).join(' · ')}
                      </p>
                    </div>
                  ))}
                </div>
              )}

              {model.hospitality.contacts.length > 0 ? (
                <div className="space-y-2">
                  <p className="text-xs font-semibold uppercase tracking-wider text-[#8B1E24]">
                    Concierge &amp; Family Desk
                  </p>
                  {model.hospitality.contacts.map((ct, i) => (
                    <div
                      key={i}
                      className="rounded-xl p-3 bg-[#F9F7F2] border border-[#C69749]/25 flex items-center justify-between gap-2 text-xs"
                    >
                      <div>
                        <p className="font-semibold text-[#2E1402]">{ct.name || ct.role}</p>
                        <p className="text-[#6B4E4F] weds-tabular">{ct.phoneE164}</p>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <a
                          href={`tel:${ct.phoneE164}`}
                          className="min-h-[38px] px-3 rounded-full border border-[#C69749]/45 text-[#2E1402] font-semibold inline-flex items-center gap-1"
                        >
                          <Phone className="w-3.5 h-3.5 text-[#8B1E24]" />
                          <span>Call</span>
                        </a>
                        <a
                          href={`https://wa.me/${ct.phoneE164.replace(/\D/g, '')}`}
                          target="_blank"
                          rel="noreferrer"
                          className="min-h-[38px] px-3 rounded-full bg-[#8B1E24] text-[#FFFDF7] font-semibold inline-flex items-center"
                        >
                          WhatsApp
                        </a>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="rounded-xl p-4 bg-[#F9F7F2] border border-[#C69749]/25 text-xs text-[#6B4E4F] space-y-2">
                  <p>
                    Primary Celebration City: <strong className="text-[#2E1402]">{model.venueName}</strong>
                  </p>
                  <a
                    href={model.venueMapUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 font-semibold text-[#8B1E24] underline underline-offset-4"
                  >
                    <MapPin className="w-3.5 h-3.5" />
                    <span>Open {model.venueCity} Directions</span>
                  </a>
                </div>
              )}
            </div>
          </div>

          {/* 4. Heirloom Closing Card, Shower Blessings & Replay (`feet.webp` feathered over cream parchment) */}
          <footer className={`pt-6 text-center space-y-5 ${isAuthenticatedGuest ? 'pb-28' : ''}`}>
            <RoyalHaveliClosingHierarchyBlock model={model} />

            <div className="relative mx-auto w-56 h-48 flex items-center justify-center">
              <img
                src={ROYAL_HAVELI_ASSETS.props.feet}
                alt="Mehendi bridal feet and silver anklets"
                loading="lazy"
                className="rh-feathered-watercolor w-full h-full object-contain"
              />
            </div>

            <div className="flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => {
                  setBlessingCount((c) => c + 1);
                  petalCanvasRef.current?.triggerPushpaVarsha();
                }}
                className="min-h-[44px] px-5 rounded-full bg-[#8B1E24] text-[#FFFDF7] text-xs font-semibold shadow-sm hover:bg-[#70161B] transition-colors inline-flex items-center gap-2 cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>
                  Shower Blessings{blessingCount > 0 ? ` (${blessingCount})` : ''}
                </span>
              </button>
              <button
                type="button"
                onClick={() => {
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                  window.setTimeout(() => {
                    setDoorOpened(false);
                    setDoorCycleKey((k) => k + 1);
                    setActiveSectionId('rh-beat-1');
                  }, 350);
                }}
                className="min-h-[44px] px-5 rounded-full bg-[#FAF5EB] border border-[#C69749]/55 text-[#2E1402] text-xs font-semibold inline-flex items-center gap-2 cursor-pointer hover:bg-[#F2E9D6]"
              >
                <RotateCcw className="w-3.5 h-3.5 text-[#8B1E24]" />
                <span>Replay Invitation</span>
              </button>
            </div>

            <div className="space-y-1.5">
              <p className="rh-font-script text-3xl sm:text-4xl font-normal text-[#2E1402]">
                {model.partner1} &amp; {model.partner2}
              </p>
              <p className="text-xs text-[#6B4E4F] max-w-md mx-auto leading-relaxed">
                {model.parentsText}
              </p>
              <p className="text-xs text-[#8B1E24] font-medium inline-flex items-center justify-center gap-1.5 pt-1">
                <Heart className="w-3.5 h-3.5 fill-current" />
                <span>With heartfelt gratitude from both families · {model.venueCity}</span>
              </p>
            </div>
          </footer>
        </div>
      </section>

      <QuickCeremonyRsvpModal
        open={Boolean(quickRsvpCeremony)}
        ceremony={quickRsvpCeremony}
        model={model}
        onClose={() => setQuickRsvpCeremony(null)}
        onRequestAuth={onOpenAuthSheet}
        onSubmitCeremonyRsvp={handleQuickCeremonyRsvp}
      />

      <SangeetSongRequestModal
        open={songModalOpen}
        initialSong={model.songRequest}
        initialOptIn={model.sangeetPerformanceOptIn}
        initialPerfNote={model.sangeetPerformanceNote}
        isVerified={model.isVerified}
        onClose={() => setSongModalOpen(false)}
        onRequestAuth={onOpenAuthSheet}
        onSubmitSong={handleSongRequestSubmit}
      />

      <RoyalHaveliMomentsLightbox
        items={model.momentsGallery}
        activeIdx={lightboxIdx}
        onClose={() => setLightboxIdx(null)}
        onChangeIdx={(next) => setLightboxIdx(next)}
      />

      {/* Logged-In Guest Dock: Invitation | Schedule | Venue | Memories | Helpdesk (Hidden when logged out) */}
      {isAuthenticatedGuest && (
        <GuestBottomNavShell
          dockOnly
          dockVisible={doorOpened}
          slug={cover.slug}
          host={host}
          activeTab="invitation"
          coupleLabel={`${model.partner1} & ${model.partner2}`}
          householdName={model.householdGreetingName || undefined}
          isOffline={false}
          role={(portalData as { role?: string } | null)?.role}
          weddingId={cover.weddingId}
          data={portalData || undefined}
          reload={reloadPortalPayload}
        />
      )}
    </div>
  );
}
