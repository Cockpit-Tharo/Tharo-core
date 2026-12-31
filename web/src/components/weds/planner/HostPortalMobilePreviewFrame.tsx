'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { EyeOff, Loader2, RefreshCw, ShieldAlert } from 'lucide-react';
import { weddingApiFetch } from '@/weds/lib/apiClient';
import { buildWeddingHref } from '@/weds/lib/routing';
import { SalonSelect } from '@/components/salon/shared/SalonSelect';
import { IPhone18ProFrame } from '../themes/IPhone18ProFrame';

export interface HostPortalPreviewPermissions {
  showDashboardRsvpKpis: boolean;
  showDashboardRoomsKpi: boolean;
  showDashboardArrivalsKpi: boolean;
  showDashboardLiveCeremony: boolean;
  showDashboardRecentUpdates: boolean;
  showGuestsTab: boolean;
  allowHostCallPrimaryContact: boolean;
  showGuestDietary: boolean;
  showGuestTierAndTags: boolean;
  showGuestArrivalRoomBadges: boolean;
  showSojournArrivals: boolean;
  showSojournDriverCall: boolean;
  showSojournRooms: boolean;
  showSojournCheckInKey: boolean;
  showSojournHamper: boolean;
  showEventsTab: boolean;
  showEventsHeadcount: boolean;
  showEventsDressCodeWayfinding: boolean;
  showSupportTab: boolean;
  showSupportGuestIssues: boolean;
  allowHostLogIssue: boolean;
}

interface HostPortalMobilePreviewFrameProps {
  weddingId: string;
  slug: string;
  host: string;
  hostPortalEnabled: boolean;
  hostSideIsolation: boolean;
  hidePendingGuestNames: boolean;
  visibilityPerms: HostPortalPreviewPermissions;
  directoryEntries: Array<{
    id: string;
    name: string;
    responsibilityTag: string;
    propertyScope: string;
    phoneE164: string;
  }>;
  syncVersion?: number;
  /** Scales the iPhone chassis proportionally so bezels fit top-to-bottom in the split panel */
  fitToContainer?: boolean;
  maxScale?: number;
  inlineHeaderTitle?: React.ReactNode;
}

/**
 * Live interactive iPhone 18 Pro Host Portal preview matching `Design & Preview`:
 * - Embeds the authentic Host Portal mobile experience inside `IPhone18ProFrame`
 * - Streams live unsaved visibility toggles, portal switches, side isolation & directory edits via same-origin postMessage
 */
export const HostPortalMobilePreviewFrame: React.FC<HostPortalMobilePreviewFrameProps> = ({
  weddingId,
  slug,
  host,
  hostPortalEnabled,
  hostSideIsolation,
  hidePendingGuestNames,
  visibilityPerms,
  directoryEntries,
  syncVersion = 0,
  fitToContainer = false,
  maxScale = 1.18,
  inlineHeaderTitle,
}) => {
  const [previewSide, setPreviewSide] = useState<'both' | 'bride' | 'groom'>('both');
  const [previewToken, setPreviewToken] = useState<string>('');
  const [resolvingLink, setResolvingLink] = useState<boolean>(false);
  const [iframeLoaded, setIframeLoaded] = useState<boolean>(false);
  const [manualSpinning, setManualSpinning] = useState<boolean>(false);

  const stageRef = useRef<HTMLDivElement | null>(null);
  const phoneMeasureRef = useRef<HTMLDivElement | null>(null);
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const [fitMetrics, setFitMetrics] = useState<{
    scale: number;
    width: number;
    height: number;
  }>({
    scale: 1,
    width: 294,
    height: 616,
  });

  useEffect(() => {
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
    const rafId = typeof window !== 'undefined' ? window.requestAnimationFrame(recompute) : 0;
    const obs = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(recompute) : null;
    obs?.observe(stageEl);
    obs?.observe(contentEl);
    return () => {
      if (rafId && typeof window !== 'undefined') window.cancelAnimationFrame(rafId);
      obs?.disconnect();
    };
  }, [fitToContainer, maxScale, slug, resolvingLink]);

  useEffect(() => {
    if (!weddingId || !slug) {
      setPreviewToken('');
      return;
    }
    let cancelled = false;
    setResolvingLink(true);
    setIframeLoaded(false);
    weddingApiFetch(`/planner/weddings/${encodeURIComponent(weddingId)}/preview-link`)
      .then((res) => {
        if (!cancelled) {
          setPreviewToken(typeof res?.previewToken === 'string' ? res.previewToken : '');
        }
      })
      .catch(() => {
        if (!cancelled) setPreviewToken('');
      })
      .finally(() => {
        if (!cancelled) setResolvingLink(false);
      });
    return () => {
      cancelled = true;
    };
  }, [weddingId, slug]);

  const effectiveSide = hostSideIsolation ? previewSide : 'both';

  const iframeSrc = useMemo(() => {
    if (!slug || resolvingLink) return '';
    const activeHost =
      host || (typeof window !== 'undefined' ? window.location.host : 'localhost');
    const baseHref = buildWeddingHref(activeHost, slug, 'host');
    const sep = baseHref.includes('?') ? '&' : '?';
    const parts = ['embed=1'];
    if (previewToken) parts.push(`preview=${encodeURIComponent(previewToken)}`);
    return `${baseHref}${sep}${parts.join('&')}`;
  }, [slug, host, previewToken, resolvingLink]);

  const postDraftToIframe = useCallback(() => {
    if (typeof window === 'undefined') return;
    const targetWin = iframeRef.current?.contentWindow;
    if (!targetWin) return;
    targetWin.postMessage(
      {
        type: 'tharo:host-preview-draft',
        weddingId,
        slug,
        draft: {
          hostPermissions: visibilityPerms,
          hostPortalEnabled,
          hostSideIsolation,
          hidePendingGuestNames,
          hostSupportDirectory: directoryEntries,
          previewSide: effectiveSide,
        },
      },
      window.location.origin
    );
  }, [
    weddingId,
    slug,
    visibilityPerms,
    hostPortalEnabled,
    hostSideIsolation,
    hidePendingGuestNames,
    directoryEntries,
    effectiveSide,
  ]);

  useEffect(() => {
    if (iframeLoaded) postDraftToIframe();
  }, [iframeLoaded, postDraftToIframe]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return;
      if (event.data?.type === 'tharo:host-preview-ready') {
        setIframeLoaded(true);
        postDraftToIframe();
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [postDraftToIframe]);

  const triggerIframeRefresh = useCallback(() => {
    if (typeof window === 'undefined') return;
    const targetWin = iframeRef.current?.contentWindow;
    if (targetWin && iframeLoaded) {
      targetWin.postMessage({ type: 'tharo:host-preview-refresh' }, window.location.origin);
    }
  }, [iframeLoaded]);

  useEffect(() => {
    if (syncVersion > 0) {
      triggerIframeRefresh();
    }
  }, [syncVersion, triggerIframeRefresh]);

  const handleManualRefresh = () => {
    setManualSpinning(true);
    if (iframeLoaded) {
      triggerIframeRefresh();
    } else if (iframeRef.current && iframeSrc) {
      iframeRef.current.src = iframeSrc;
    }
    window.setTimeout(() => setManualSpinning(false), 500);
  };

  return (
    <div className={fitToContainer ? 'flex-1 min-h-0 flex flex-col gap-2' : 'space-y-2.5'}>
      <div className="shrink-0 space-y-1.5">
        <div className="flex items-center justify-between gap-2 min-w-0">
          {inlineHeaderTitle && <div className="min-w-0 shrink-0">{inlineHeaderTitle}</div>}
          <div
            className={
              inlineHeaderTitle
                ? 'flex-1 min-w-[120px] max-w-[205px] ml-auto'
                : 'flex-1 min-w-0'
            }
          >
            <SalonSelect
              aria-label="Preview host side perspective"
              value={previewSide}
              disabled={!hostSideIsolation}
              onChange={(e) => setPreviewSide(e.target.value as 'both' | 'bride' | 'groom')}
              className="h-7 w-full rounded-xl bg-white dark:bg-[#17181b] border border-slate-200/85 dark:border-white/12 px-2.5 text-base md:text-[11.5px] font-medium disabled:opacity-65"
            >
              <option value="both">
                {hostSideIsolation ? 'Both Sides View' : 'All Families (Both Sides)'}
              </option>
              <option value="bride">Bride Side View</option>
              <option value="groom">Groom Side View</option>
            </SalonSelect>
          </div>
          <button
            type="button"
            aria-label="Refresh Host Portal preview"
            data-tahoe-tooltip="Refresh Preview"
            onClick={handleManualRefresh}
            className="tahoe-touch-target relative h-7 w-7 rounded-xl border border-slate-200/85 dark:border-white/12 bg-white dark:bg-[#17181b] flex items-center justify-center text-slate-600 dark:text-zinc-300 cursor-pointer shrink-0"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${manualSpinning ? 'animate-spin' : ''}`} />
          </button>
        </div>

        {(!hostPortalEnabled || (hostSideIsolation && effectiveSide !== 'both') || hidePendingGuestNames) && (
          <div className="flex flex-wrap items-center gap-1.5 px-2.5 py-1 rounded-lg bg-teal-500/10 border border-teal-500/25 text-[10.5px] font-semibold text-teal-800 dark:text-teal-200">
            {!hostPortalEnabled && (
              <span className="inline-flex items-center gap-1 text-amber-800 dark:text-amber-300">
                <ShieldAlert className="w-3 h-3 shrink-0" />
                <span>Portal Paused</span>
              </span>
            )}
            {hostSideIsolation && effectiveSide !== 'both' && (
              <span>
                Side Isolation: {effectiveSide === 'bride' ? 'Bride Side' : 'Groom Side'}
              </span>
            )}
            {hidePendingGuestNames && (
              <span className="inline-flex items-center gap-1">
                <EyeOff className="w-3 h-3 shrink-0" />
                <span>Pending Names Hidden</span>
              </span>
            )}
          </div>
        )}
      </div>

      <div
        ref={stageRef}
        data-testid="host-preview-phone-stage"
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
            <IPhone18ProFrame
              maxWidthClass="max-w-[294px]"
              statusTone="dark"
              statusBarClassName="bg-[#FFFFFF]/90"
              screenClassName="h-[600px] bg-[#FBF9F5] text-[#1C1917]"
            >
              <div className="relative flex-1 min-h-0 w-full overflow-hidden bg-[#FBF9F5]">
                {!slug ? (
                  <div className="h-full flex items-center justify-center px-5 text-center text-xs text-stone-500">
                    Assign a wedding URL slug to preview the live Host Portal.
                  </div>
                ) : resolvingLink || !iframeSrc ? (
                  <div className="h-full flex flex-col items-center justify-center gap-2 text-xs text-stone-500">
                    <Loader2 className="w-5 h-5 animate-spin text-[#8C5A2B]" />
                    <span>Loading Host Portal preview...</span>
                  </div>
                ) : (
                  <>
                    {!iframeLoaded && (
                      <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-2 bg-[#FBF9F5] text-xs text-stone-500">
                        <Loader2 className="w-5 h-5 animate-spin text-[#8C5A2B]" />
                        <span>Opening Host Portal...</span>
                      </div>
                    )}
                    <iframe
                      ref={iframeRef}
                      src={iframeSrc}
                      title="Live Host Portal iPhone Preview"
                      onLoad={() => {
                        setIframeLoaded(true);
                        postDraftToIframe();
                      }}
                      style={{
                        width: '134.4086%',
                        height: '134.4086%',
                        transform: 'scale(0.744)',
                        transformOrigin: 'top left',
                      }}
                      className="absolute top-0 left-0 border-0 bg-[#FBF9F5]"
                    />
                  </>
                )}
              </div>
            </IPhone18ProFrame>
          </div>
        </div>
      </div>
    </div>
  );
};
