'use client';

import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ChevronDown, ExternalLink, Film, Layers, Loader2 } from 'lucide-react';
import { weddingApiFetch } from '@/weds/lib/apiClient';
import { SalonSelect } from '@/components/salon/shared/SalonSelect';
import { InviteHeroVideoPlayer } from '@/components/weds/shared/InviteHeroVideoPlayer';
import { InviteHeroImageDeck } from '@/components/weds/shared/InviteHeroImageDeck';
import { IPhone18ProFrame } from '../themes/IPhone18ProFrame';
import {
  SmoothPreviewSwap,
  type SharedPhoneChrome,
  type SharedPhoneStageSlots,
} from './WeddingSharedPhoneStage';

const useIsomorphicLayoutEffect = typeof window !== 'undefined' ? useLayoutEffect : useEffect;
import {
  InviteRsvpScrollableSection,
  type PreviewRsvpCeremony,
} from './InviteRsvpScrollableSection';
import type { InviteHeroVideoDraft } from './InviteHeroVideoUploader';
import type { InviteHeroSlideDraft } from './InviteHeroDeckUploader';

interface InviteHeroMobilePreviewFrameProps {
  weddingId: string;
  draftHeroMode: 'video' | 'image_carousel' | 'web_theme';
  draftVideo: InviteHeroVideoDraft | null;
  draftSlides: InviteHeroSlideDraft[];
  guestGroups: Array<{ _id: string; name: string }>;
  functionGroups: Array<{ groupId: string; label: string }>;
  /** Scales the rendered iPhone chassis proportionally so top-to-bottom bezels always fit the available stage height */
  fitToContainer?: boolean;
  /** Optional upper scale limit in full-height split slots so the phone enlarges crisply without overflowing */
  maxScale?: number;
  /** Optional title rendered inline beside the Audience dropdown to maximize vertical preview height */
  inlineHeaderTitle?: React.ReactNode;
  /** Optional click handler to open full-screen public Guest preview from the mobile preview header */
  onPreviewAsGuest?: () => void;
  /** Incrementing sync counter from parent header Refresh button */
  syncVersion?: number;
  /** Full wedding object passed for live client-side RSVP & Info sandbox preview below Video / PDF heroes */
  wedding?: any;
  /** Live ceremony drafts merged with `isPrivate` for `hidePrivateVenuesUntilRsvp` preview */
  ceremonies?: PreviewRsvpCeremony[];
  coupleLabel?: string;
  dateRangeLabel?: string;
  venueCity?: string;
  sacredCrest?: string;
  greetingLine?: string;
  /** Optional persistent shared phone stage (prevents hardware remount/zoom on tab switch) */
  sharedStage?: SharedPhoneStageSlots | null;
  /** Chrome styling applied when `effectiveMode === 'web_theme'` inside `sharedStage` */
  webThemeChrome?: SharedPhoneChrome;
  renderWebThemePreview: () => React.ReactNode;
}

type ResolvedPreviewState = {
  heroMode: 'video' | 'image_carousel' | 'web_theme';
  source: string;
  functionGroupId?: string;
  video?: {
    url: string;
    posterUrl?: string;
    hasAudio?: boolean;
    aspectRatio?: '9:16' | '4:5' | '16:9';
  } | null;
  slides?: Array<{
    id: string;
    url: string;
    altText?: string;
    scope?: 'all' | 'cover' | 'ceremony' | 'closing';
  }>;
};

const SOURCE_LABELS: Record<string, string> = {
  guest_group: 'Guest Group Override',
  function_group: 'Function Group Override',
  invite_tier: 'Function Group Override',
  wedding_default: 'Saved Default',
  legacy_fallback: 'Saved Card',
  web_theme_fallback: 'Web Theme Fallback',
};

/**
 * Writable Phase 3 wrapper around the live Guest preview.
 * Renders Video Invitation, Swipeable PDF/Image Deck, and Interactive Web Theme inside the
 * exact same read-only `IPhone18ProFrame` chassis, with a continuous scrollable RSVP & Info
 * preview beneath Video & PDF Deck heroes (even with 0 media uploaded).
 * Keeps Zone 1B (`web/src/components/weds/themes/**`) 100% read-only.
 */
export const InviteHeroMobilePreviewFrame: React.FC<InviteHeroMobilePreviewFrameProps> = ({
  weddingId,
  draftHeroMode,
  draftVideo,
  draftSlides,
  guestGroups,
  functionGroups,
  fitToContainer = false,
  maxScale = 1,
  inlineHeaderTitle,
  onPreviewAsGuest,
  syncVersion = 0,
  wedding,
  ceremonies = [],
  coupleLabel,
  dateRangeLabel,
  venueCity,
  sacredCrest,
  greetingLine,
  sharedStage = null,
  webThemeChrome,
  renderWebThemePreview,
}) => {
  const [audienceKey, setAudienceKey] = useState<string>('default');
  const [resolved, setResolved] = useState<ResolvedPreviewState | null>(null);
  const [loading, setLoading] = useState(false);
  const [selectedOrigin, setSelectedOrigin] = useState<'local' | 'outstation' | 'nri'>('outstation');
  const stageRef = useRef<HTMLDivElement | null>(null);
  const phoneMeasureRef = useRef<HTMLDivElement | null>(null);
  const heroScrollRef = useRef<HTMLDivElement | null>(null);
  const rsvpAnchorRef = useRef<HTMLDivElement | null>(null);
  const [fitMetrics, setFitMetrics] = useState<{
    scale: number;
    width: number;
    height: number;
  }>({
    scale: 1,
    width: 294,
    height: 628,
  });

  useIsomorphicLayoutEffect(() => {
    if (sharedStage) return;
    const stageEl = stageRef.current;
    const contentEl = phoneMeasureRef.current;
    if (!stageEl || !contentEl) return;

    const recompute = () => {
      // Reserve comfortable even breathing room on all 4 sides so the phone's 3D shadow never clips.
      const availW = Math.max(120, stageEl.clientWidth - 28);
      const availH = Math.max(120, stageEl.clientHeight - 28);
      const natW = contentEl.offsetWidth || 294;
      const natH = contentEl.offsetHeight || 628;
      if (natW <= 0 || natH <= 0) return;

      const scaleX = availW > 0 ? availW / natW : 1;
      const scaleY = fitToContainer && availH > 0 ? availH / natH : 1;
      const upperScale = fitToContainer ? Math.max(1, maxScale) : 1;
      const nextScale = Math.max(0.45, Math.min(upperScale, scaleX, scaleY));
      const nextWidth = Math.max(1, Math.floor(natW * nextScale));
      const nextHeight = Math.max(1, Math.floor(natH * nextScale));

      setFitMetrics((prev) =>
        Math.abs(prev.scale - nextScale) < 0.004 &&
        prev.width === nextWidth &&
        prev.height === nextHeight
          ? prev
          : { scale: nextScale, width: nextWidth, height: nextHeight }
      );
    };

    recompute();
    const obs =
      typeof ResizeObserver !== 'undefined' ? new ResizeObserver(recompute) : null;
    obs?.observe(stageEl);
    obs?.observe(contentEl);
    return () => {
      obs?.disconnect();
    };
  }, [sharedStage, fitToContainer, maxScale, draftHeroMode, resolved?.heroMode, loading]);

  const loadResolvedPreview = async (selected: string) => {
    if (!weddingId || selected === 'default') {
      setResolved(null);
      return;
    }
    setLoading(true);
    try {
      const body: Record<string, string> = {};
      if (selected.startsWith('fg:')) body.functionGroupId = selected.slice(3);
      if (selected.startsWith('group:')) body.guestGroupId = selected.slice(6);
      const res = await weddingApiFetch(
        `/planner/weddings/${encodeURIComponent(weddingId)}/invite-hero/preview-resolve`,
        {
          method: 'POST',
          body: JSON.stringify(body),
        }
      );
      if (res?.hero) setResolved(res.hero as ResolvedPreviewState);
    } catch {
      setResolved(null);
    } finally {
      setLoading(false);
    }
  };

  const prevWeddingIdRef = useRef(weddingId);
  useEffect(() => {
    if (prevWeddingIdRef.current !== weddingId) {
      prevWeddingIdRef.current = weddingId;
      setResolved(null);
      if (audienceKey !== 'default') {
        setAudienceKey('default');
        return;
      }
    }
    void loadResolvedPreview(audienceKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [audienceKey, weddingId, syncVersion]);

  useEffect(() => {
    if (heroScrollRef.current) {
      heroScrollRef.current.scrollTop = 0;
    }
  }, [draftHeroMode, resolved?.heroMode, weddingId, audienceKey]);

  const effectiveMode = resolved ? resolved.heroMode : draftHeroMode;
  const effectiveVideoUrl = resolved ? resolved.video?.url : undefined;
  const effectivePosterUrl = resolved ? resolved.video?.posterUrl : draftVideo?.posterPreviewUrl;
  const effectiveSlides = resolved
    ? resolved.slides || []
    : draftSlides
        .filter((s) => Boolean(s.previewUrl))
        .map((s) => ({
          id: s.id,
          url: s.previewUrl!,
          altText: s.altText,
          scope: s.scope,
        }));

  const activeFunctionGroupId = audienceKey.startsWith('fg:')
    ? audienceKey.slice(3)
    : resolved?.functionGroupId || null;

  const resolvedCouple =
    coupleLabel ||
    `${wedding?.coupleNames?.partner1 || 'Bride'} & ${wedding?.coupleNames?.partner2 || 'Groom'}`;
  const resolvedCity = venueCity || wedding?.venueCity || 'Udaipur';
  const resolvedDateRange = dateRangeLabel || 'Dates TBA';

  const scrollToRsvp = () => {
    const scroller = heroScrollRef.current;
    const target = rsvpAnchorRef.current;
    if (scroller && target) {
      scroller.scrollTo({ top: target.offsetTop, behavior: 'smooth' });
    }
  };

  const renderScrollCue = (label = 'Scroll down for RSVP & Info') => (
    <button
      type="button"
      onClick={scrollToRsvp}
      className="w-full min-h-[34px] rounded-xl bg-white/90 dark:bg-[#17181b] border border-slate-200/85 dark:border-white/10 text-[10.5px] font-semibold text-teal-700 dark:text-teal-300 hover:border-teal-500/50 hover:bg-teal-50/60 dark:hover:bg-teal-950/30 transition inline-flex items-center justify-center gap-1.5 cursor-pointer"
    >
      <span>{label}</span>
      <ChevronDown className="w-3.5 h-3.5 shrink-0" />
    </button>
  );

  // Sync chrome styling on the persistent shared phone stage without remounting hardware.
  useEffect(() => {
    if (!sharedStage) return;
    if (loading || effectiveMode === 'video' || effectiveMode === 'image_carousel') {
      sharedStage.setChrome({
        statusTone: 'auto',
        statusBarClassName: '',
        screenClassName: 'h-[600px] bg-[#FAF6EE] dark:bg-[#131316] text-[#2E1402] dark:text-zinc-100',
      });
    } else {
      sharedStage.setChrome(
        webThemeChrome || {
          statusTone: 'dark',
          statusBarClassName: '',
          screenClassName: 'h-[600px] bg-[#FAF6EE] text-[#2E1402]',
        }
      );
    }
  }, [sharedStage, loading, effectiveMode, webThemeChrome]);

  const headerControls = (
    <div className="flex items-center justify-end gap-1.5 min-w-0 flex-1">
      <div className={inlineHeaderTitle || sharedStage ? 'flex-1 min-w-[104px] max-w-[205px] ml-auto' : 'flex-1 min-w-0'}>
        <SalonSelect
          aria-label="Preview audience"
          value={audienceKey}
          onChange={(e) => setAudienceKey(e.target.value)}
          className="h-7 w-full rounded-xl bg-white dark:bg-[#17181b] border border-slate-200/85 dark:border-white/12 px-2.5 text-base md:text-[11.5px] font-medium"
        >
          <option value="default">Default (Live Draft)</option>
          {functionGroups.map((t) => (
            <option key={`fg:${t.groupId}`} value={`fg:${t.groupId}`}>
              Function Group: {t.label}
            </option>
          ))}
          {guestGroups.map((g) => (
            <option key={`group:${g._id}`} value={`group:${g._id}`}>
              Guest Group: {g.name}
            </option>
          ))}
        </SalonSelect>
      </div>
    </div>
  );

  const bannerContent = resolved ? (
    <div className="flex items-center justify-between gap-2 px-2.5 py-1 rounded-lg bg-teal-500/10 border border-teal-500/25 text-[11px] text-teal-800 dark:text-teal-200">
      <span className="font-semibold">{SOURCE_LABELS[resolved.source] || resolved.source}</span>
      <span className="capitalize">{resolved.heroMode.replace('_', ' ')}</span>
    </div>
  ) : null;

  const renderInnerHeroAndRsvp = (heroContent: React.ReactNode) => (
    <div
      ref={heroScrollRef}
      className="relative flex-1 min-h-0 overflow-y-auto overflow-x-hidden overscroll-contain scrollbar-none"
    >
      <div className="p-2.5 pb-1 space-y-2">
        {heroContent}
        {!loading && renderScrollCue()}
      </div>

      <div ref={rsvpAnchorRef} className="scroll-mt-1">
        <InviteRsvpScrollableSection
          wedding={wedding}
          ceremonies={ceremonies}
          activeFunctionGroupId={activeFunctionGroupId}
          coupleLabel={resolvedCouple}
          dateRangeLabel={resolvedDateRange}
          venueCity={resolvedCity}
          sacredCrest={sacredCrest}
          greetingLine={greetingLine}
          selectedOrigin={selectedOrigin}
          onChangeOrigin={setSelectedOrigin}
        />
      </div>
    </div>
  );

  const renderUnifiedPhoneHeroAndRsvp = (heroContent: React.ReactNode) => {
    const body = renderInnerHeroAndRsvp(heroContent);
    if (sharedStage) return body;
    return (
      <IPhone18ProFrame
        maxWidthClass="max-w-[294px]"
        statusTone="auto"
        screenClassName="h-[600px] bg-[#FAF6EE] dark:bg-[#131316] text-[#2E1402] dark:text-zinc-100"
      >
        {body}
      </IPhone18ProFrame>
    );
  };

  const screenContent = loading ? (
    sharedStage ? (
      <div className="flex-1 min-h-0 flex flex-col items-center justify-center gap-2 text-xs text-slate-500 dark:text-zinc-400">
        <Loader2 className="w-5 h-5 animate-spin text-teal-600 dark:text-teal-400" />
        <span>Resolving preview...</span>
      </div>
    ) : (
      <IPhone18ProFrame
        maxWidthClass="max-w-[294px]"
        statusTone="auto"
        screenClassName="h-[600px] bg-[#FAF6EE] dark:bg-[#131316] text-[#2E1402] dark:text-zinc-100"
      >
        <div className="flex-1 min-h-0 flex flex-col items-center justify-center gap-2 text-xs text-slate-500 dark:text-zinc-400">
          <Loader2 className="w-5 h-5 animate-spin text-teal-600 dark:text-teal-400" />
          <span>Resolving preview...</span>
        </div>
      </IPhone18ProFrame>
    )
  ) : effectiveMode === 'video' ? (
    renderUnifiedPhoneHeroAndRsvp(
      effectiveVideoUrl ? (
        <div className="rounded-2xl overflow-hidden border border-[#C69749]/25 dark:border-white/10 shadow-sm bg-[#0d0e12]">
          <InviteHeroVideoPlayer
            videoUrl={effectiveVideoUrl}
            posterUrl={effectivePosterUrl}
            hasAudio={resolved?.video?.hasAudio ?? draftVideo?.hasAudio ?? true}
            aspectRatio={resolved?.video?.aspectRatio ?? draftVideo?.aspectRatio ?? '9:16'}
            autoPlay={false}
          />
        </div>
      ) : effectivePosterUrl ? (
        <div className="relative h-[320px] rounded-2xl overflow-hidden border border-[#C69749]/25 dark:border-white/10 bg-[#0d0e12] shadow-sm">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={effectivePosterUrl}
            alt="Video invitation poster"
            className="w-full h-full object-cover"
          />
          <div className="absolute bottom-2.5 left-2.5 right-2.5 rounded-xl bg-black/70 backdrop-blur-md px-2.5 py-2 text-[10.5px] text-white text-center">
            Poster ready — save to sign live MP4 playback URL
          </div>
        </div>
      ) : (
        <div className="h-[272px] rounded-2xl bg-gradient-to-b from-white to-[#F4EDE0] dark:from-[#17181b] dark:to-[#131316] border border-dashed border-[#C69749]/45 dark:border-white/15 p-4 flex flex-col items-center justify-center text-center gap-2.5">
          <div className="w-11 h-11 rounded-2xl bg-teal-500/12 border border-teal-500/25 text-teal-700 dark:text-teal-300 flex items-center justify-center">
            <Film className="w-5 h-5" />
          </div>
          <div className="space-y-1 max-w-[205px]">
            <p className="text-xs font-semibold text-slate-900 dark:text-white">
              Video Invitation
            </p>
            <p className="text-[10.5px] text-slate-600 dark:text-zinc-400 leading-relaxed">
              Upload a 9:16 MP4 reel on the left to preview your video cover.
            </p>
          </div>
        </div>
      )
    )
  ) : effectiveMode === 'image_carousel' ? (
    renderUnifiedPhoneHeroAndRsvp(
      effectiveSlides.length > 0 ? (
        <div className="rounded-2xl overflow-hidden border border-[#C69749]/25 dark:border-white/10 shadow-sm bg-[#0d0e12]">
          <InviteHeroImageDeck slides={effectiveSlides} />
        </div>
      ) : (
        <div className="h-[272px] rounded-2xl bg-gradient-to-b from-white to-[#F4EDE0] dark:from-[#17181b] dark:to-[#131316] border border-dashed border-[#C69749]/45 dark:border-white/15 p-4 flex flex-col items-center justify-center text-center gap-2.5">
          <div className="w-11 h-11 rounded-2xl bg-teal-500/12 border border-teal-500/25 text-teal-700 dark:text-teal-300 flex items-center justify-center">
            <Layers className="w-5 h-5" />
          </div>
          <div className="space-y-1 max-w-[205px]">
            <p className="text-xs font-semibold text-slate-900 dark:text-white">
              Swipeable PDF / Image Deck
            </p>
            <p className="text-[10.5px] text-slate-600 dark:text-zinc-400 leading-relaxed">
              Upload a Canva PDF or portrait slides on the left to preview your swipeable deck.
            </p>
          </div>
        </div>
      )
    )
  ) : (
    renderWebThemePreview()
  );

  const previewAsGuestButton =
    onPreviewAsGuest && wedding?.subdomainSlug ? (
      <button
        type="button"
        data-testid="theme-preview-guest-btn"
        aria-label="Preview as Guest"
        data-tahoe-tooltip="Preview as Guest"
        onClick={onPreviewAsGuest}
        className="tahoe-touch-target relative h-7 w-7 rounded-[9px] border border-slate-200/85 dark:border-white/14 bg-white/90 hover:bg-white dark:bg-[#17181b] dark:hover:bg-[#22242c] flex items-center justify-center text-slate-700 hover:text-slate-950 dark:text-zinc-200 dark:hover:text-white cursor-pointer shrink-0 transition-colors"
      >
        <ExternalLink className="w-3.5 h-3.5" strokeWidth={1.75} />
      </button>
    ) : null;

  if (sharedStage) {
    return (
      <>
        {sharedStage.headerLeadingSlot && previewAsGuestButton
          ? createPortal(previewAsGuestButton, sharedStage.headerLeadingSlot)
          : null}
        {sharedStage.headerControlsSlot
          ? createPortal(
              <SmoothPreviewSwap fadeKey="invite-hdr" className="w-full flex items-center justify-end">
                {headerControls}
              </SmoothPreviewSwap>,
              sharedStage.headerControlsSlot
            )
          : null}
        {sharedStage.bannerSlot && bannerContent
          ? createPortal(bannerContent, sharedStage.bannerSlot)
          : null}
        {sharedStage.screenSlot
          ? createPortal(
              <SmoothPreviewSwap
                fadeKey={`invite-screen-${effectiveMode}`}
                className="flex-1 min-h-0 flex flex-col overflow-hidden"
              >
                {screenContent}
              </SmoothPreviewSwap>,
              sharedStage.screenSlot
            )
          : null}
      </>
    );
  }

  return (
    <div
      className={
        fitToContainer
          ? 'flex-1 min-h-0 flex flex-col gap-2'
          : 'space-y-2.5'
      }
    >
      <div className="shrink-0 space-y-1.5">
        <div className="h-8 flex items-center justify-between gap-2 min-w-0">
          {(inlineHeaderTitle || previewAsGuestButton) && (
            <div className="flex items-center gap-1.5 min-w-0 shrink-0">
              {inlineHeaderTitle}
              {previewAsGuestButton}
            </div>
          )}
          {headerControls}
        </div>
        {bannerContent}
      </div>

      <div
        ref={stageRef}
        data-testid="invite-preview-phone-stage"
        className={
          fitToContainer
            ? 'flex-1 min-h-0 w-full flex items-center justify-center overflow-visible py-3.5 px-3'
            : 'w-full flex items-start justify-center overflow-visible py-4 px-3'
        }
      >
        <div
          style={{
            width: `${fitMetrics.width}px`,
            height: `${fitMetrics.height}px`,
          }}
          className="relative shrink-0 overflow-visible"
        >
          <div
            ref={phoneMeasureRef}
            style={{
              width: '294px',
              transform: `scale(${fitMetrics.scale})`,
              transformOrigin: 'top left',
            }}
            className="w-[294px]"
          >
            {screenContent}
          </div>
        </div>
      </div>
    </div>
  );
};
