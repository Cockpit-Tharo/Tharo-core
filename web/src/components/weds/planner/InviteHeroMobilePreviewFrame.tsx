'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Loader2, RefreshCw } from 'lucide-react';
import { weddingApiFetch } from '@/weds/lib/apiClient';
import { SalonSelect } from '@/components/salon/shared/SalonSelect';
import { InviteHeroVideoPlayer } from '@/components/weds/shared/InviteHeroVideoPlayer';
import { InviteHeroImageDeck } from '@/components/weds/shared/InviteHeroImageDeck';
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
  renderWebThemePreview: () => React.ReactNode;
}

type ResolvedPreviewState = {
  heroMode: 'video' | 'image_carousel' | 'web_theme';
  source: string;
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
 * Supports `Default | Function Group X | Guest Group Y` switching backed by `POST /invite-hero/preview-resolve`
 * and keeps Zone 1B (`web/src/components/weds/themes/**`) 100% read-only.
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
  renderWebThemePreview,
}) => {
  const [audienceKey, setAudienceKey] = useState<string>('default');
  const [resolved, setResolved] = useState<ResolvedPreviewState | null>(null);
  const [loading, setLoading] = useState(false);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const phoneMeasureRef = useRef<HTMLDivElement | null>(null);
  const [fitMetrics, setFitMetrics] = useState<{
    scale: number;
    width: number;
    height: number;
  }>({
    scale: 1,
    width: 330,
    height: 620,
  });

  useEffect(() => {
    const stageEl = stageRef.current;
    const contentEl = phoneMeasureRef.current;
    if (!stageEl || !contentEl) return;

    const recompute = () => {
      const stageW = stageEl.clientWidth;
      const stageH = stageEl.clientHeight;
      const natW = contentEl.offsetWidth || 330;
      const natH = contentEl.offsetHeight || 620;
      if (natW <= 0 || natH <= 0) return;

      const scaleX = stageW > 0 ? stageW / natW : 1;
      const scaleY = fitToContainer && stageH > 0 ? stageH / natH : 1;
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
    const rafId = typeof window !== 'undefined' ? window.requestAnimationFrame(recompute) : 0;
    const obs =
      typeof ResizeObserver !== 'undefined' ? new ResizeObserver(recompute) : null;
    obs?.observe(stageEl);
    obs?.observe(contentEl);
    return () => {
      if (rafId && typeof window !== 'undefined') window.cancelAnimationFrame(rafId);
      obs?.disconnect();
    };
  }, [fitToContainer, maxScale, draftHeroMode, resolved?.heroMode, loading]);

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

  useEffect(() => {
    void loadResolvedPreview(audienceKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [audienceKey, weddingId]);

  const effectiveMode = resolved ? resolved.heroMode : draftHeroMode;
  const effectiveVideoUrl = resolved ? resolved.video?.url : undefined;
  const effectivePosterUrl = resolved ? resolved.video?.posterUrl : draftVideo?.posterPreviewUrl;

  return (
    <div
      className={
        fitToContainer
          ? 'flex-1 min-h-0 flex flex-col gap-2'
          : 'space-y-2.5'
      }
    >
      <div className="shrink-0 space-y-1.5">
        <div className="flex items-center justify-between gap-2 min-w-0">
          {inlineHeaderTitle && (
            <div className="min-w-0 shrink-0">{inlineHeaderTitle}</div>
          )}
          <div className={inlineHeaderTitle ? 'flex-1 min-w-[120px] max-w-[205px] ml-auto' : 'flex-1 min-w-0'}>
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
          {audienceKey !== 'default' && (
            <button
              type="button"
              aria-label="Refresh audience preview"
              onClick={() => void loadResolvedPreview(audienceKey)}
              className="tahoe-touch-target relative h-8 w-8 rounded-xl border border-slate-200/85 dark:border-white/12 bg-white dark:bg-[#17181b] flex items-center justify-center text-slate-600 dark:text-zinc-300 cursor-pointer shrink-0"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            </button>
          )}
        </div>

        {resolved && (
          <div className="flex items-center justify-between gap-2 px-2.5 py-1 rounded-lg bg-teal-500/10 border border-teal-500/25 text-[11px] text-teal-800 dark:text-teal-200">
            <span className="font-semibold">{SOURCE_LABELS[resolved.source] || resolved.source}</span>
            <span className="capitalize">{resolved.heroMode.replace('_', ' ')}</span>
          </div>
        )}
      </div>

      <div
        ref={stageRef}
        data-testid="invite-preview-phone-stage"
        className={
          fitToContainer
            ? 'flex-1 min-h-0 w-full flex items-center justify-center overflow-hidden'
            : 'w-full flex items-start justify-center overflow-hidden'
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
              width: '330px',
              transform: `scale(${fitMetrics.scale})`,
              transformOrigin: 'top left',
            }}
            className="w-[330px]"
          >
            {loading ? (
              <div className="w-full max-w-[300px] mx-auto aspect-[9/16] rounded-[28px] border border-slate-200/80 dark:border-white/10 bg-[#14151a] flex flex-col items-center justify-center gap-2 text-xs text-zinc-400">
                <Loader2 className="w-5 h-5 animate-spin text-teal-400" />
                <span>Resolving preview...</span>
              </div>
            ) : effectiveMode === 'video' ? (
              <div className="w-full max-w-[300px] mx-auto rounded-[28px] border-[6px] border-[#1d1e24] bg-[#0d0e12] p-1 shadow-xl">
                {effectiveVideoUrl ? (
                  <InviteHeroVideoPlayer
                    videoUrl={effectiveVideoUrl}
                    posterUrl={effectivePosterUrl}
                    hasAudio={resolved?.video?.hasAudio ?? draftVideo?.hasAudio ?? true}
                    aspectRatio={resolved?.video?.aspectRatio ?? draftVideo?.aspectRatio ?? '9:16'}
                    autoPlay={false}
                  />
                ) : effectivePosterUrl ? (
                  <div className="relative aspect-[9/16] rounded-2xl overflow-hidden bg-[#0d0e12]">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={effectivePosterUrl}
                      alt="Video invitation poster"
                      className="w-full h-full object-cover"
                    />
                    <div className="absolute bottom-3 left-3 right-3 rounded-xl bg-black/70 backdrop-blur-md px-3 py-2 text-[11px] text-white text-center">
                      Poster ready — save to sign live MP4 playback URL
                    </div>
                  </div>
                ) : (
                  <div className="aspect-[9/16] rounded-2xl bg-[#17181b] flex items-center justify-center p-5 text-center text-xs text-zinc-400">
                    Upload an MP4 video invitation to preview it inside the phone frame.
                  </div>
                )}
              </div>
            ) : effectiveMode === 'image_carousel' ? (
              <div className="w-full max-w-[300px] mx-auto rounded-[28px] border-[6px] border-[#1d1e24] bg-[#0d0e12] p-1 shadow-xl">
                <InviteHeroImageDeck
                  slides={
                    resolved
                      ? resolved.slides || []
                      : draftSlides
                          .filter((s) => Boolean(s.previewUrl))
                          .map((s) => ({
                            id: s.id,
                            url: s.previewUrl!,
                            altText: s.altText,
                            scope: s.scope,
                          }))
                  }
                />
              </div>
            ) : (
              renderWebThemePreview()
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
