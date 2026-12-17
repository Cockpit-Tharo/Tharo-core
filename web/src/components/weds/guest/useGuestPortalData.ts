'use client';

import { useCallback, useEffect, useState } from 'react';
import { weddingApiFetch } from '@/weds/lib/apiClient';
import {
  readOfflineGuestPass,
  registerWeddingServiceWorker,
  saveOfflineGuestPass,
  useWeddingOnlineStatus,
} from '@/weds/lib/offlineVault';
import { useWeddingTheme } from '../WeddingThemeProvider';
import { mergeDesignerTokens } from '../themes/sharedPrimitives';

export function useGuestPortalData(slug: string, weddingId: string) {
  const { setThemeTokens } = useWeddingTheme();
  const isOffline = useWeddingOnlineStatus();

  const [data, setData] = useState<any | null>(null);
  const [loading, setLoading] = useState(true);
  const [usingOfflineCache, setUsingOfflineCache] = useState(false);
  const [sseConnected, setSseConnected] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadPortal = useCallback(async () => {
    try {
      const hhId =
        typeof window !== 'undefined'
          ? new URLSearchParams(window.location.search).get('householdId') || ''
          : '';
      const qs = hhId ? `?householdId=${encodeURIComponent(hhId)}` : '';
      const fresh = await weddingApiFetch(`/guest/portal/${encodeURIComponent(slug)}/me${qs}`);
      setData(fresh);
      setUsingOfflineCache(false);
      setError(null);
      if (fresh?.ceremonyView?.activeThemeTokens) {
        const merged = mergeDesignerTokens(
          fresh.ceremonyView.activeThemeTokens,
          fresh?.wedding?.customPaletteOverrides
        );
        setThemeTokens(merged, fresh?.wedding?.themePresetKey);
      }
      if (fresh?.wedding?.id) {
        await saveOfflineGuestPass(fresh.wedding.id, slug, fresh);
      }
    } catch (err: any) {
      const cached = await readOfflineGuestPass(weddingId);
      if (cached?.payload) {
        setData(cached.payload);
        setUsingOfflineCache(true);
        setError(null);
        if (cached.payload?.ceremonyView?.activeThemeTokens) {
          const mergedOffline = mergeDesignerTokens(
            cached.payload.ceremonyView.activeThemeTokens,
            cached.payload?.wedding?.customPaletteOverrides
          );
          setThemeTokens(mergedOffline, cached.payload?.wedding?.themePresetKey);
        }
      } else {
        setError(err?.message || 'Unable to load wedding pass.');
      }
    } finally {
      setLoading(false);
    }
  }, [slug, weddingId, setThemeTokens]);

  useEffect(() => {
    registerWeddingServiceWorker();
    loadPortal();
  }, [loadPortal]);

  // Auto-reload when device reconnects from offline mode
  useEffect(() => {
    if (!isOffline && usingOfflineCache) {
      void loadPortal();
    }
  }, [isOffline, usingOfflineCache, loadPortal]);

  // Live SSE sync for both /g/:accessToken and cookie-authenticated /me sessions with backoff reconnect
  useEffect(() => {
    if (!data?.wedding || isOffline || typeof EventSource === 'undefined') {
      setSseConnected(false);
      return;
    }

    const accessToken = data?.household?.accessToken;
    const sseBase = (process.env.NEXT_PUBLIC_API_URL || '').trim().replace(/\/+$/, '');
    const streamUrl = accessToken
      ? `${sseBase}/api/wedding/guest/portal/${encodeURIComponent(slug)}/g/${encodeURIComponent(accessToken)}/events/stream`
      : `${sseBase}/api/wedding/guest/portal/${encodeURIComponent(slug)}/me/events/stream`;

    let closed = false;
    let es: EventSource | null = null;
    let retryTimer: number | null = null;
    let retryDelayMs = 2000;

    const refreshHandler = () => {
      void loadPortal();
    };

    const connect = () => {
      if (closed) return;
      es = new EventSource(streamUrl, { withCredentials: true });
      es.onopen = () => {
        retryDelayMs = 2000;
        setSseConnected(true);
      };
      es.onerror = () => {
        setSseConnected(false);
        es?.close();
        es = null;
        if (!closed) {
          retryTimer = window.setTimeout(() => {
            retryDelayMs = Math.min(15000, retryDelayMs * 2);
            connect();
          }, retryDelayMs);
        }
      };
      es.addEventListener('ceremony.status_changed', refreshHandler);
      es.addEventListener('room.published', refreshHandler);
      es.addEventListener('room.updated', refreshHandler);
      es.addEventListener('pickup.updated', refreshHandler);
      es.addEventListener('rsvp.updated', refreshHandler);
      es.addEventListener('family_slot_claimed', refreshHandler);
      es.addEventListener('wedding.post_wedding_published', refreshHandler);
      es.addEventListener('wedding.theme_published', refreshHandler);
      es.addEventListener('guest.blessing_posted', refreshHandler);
      es.addEventListener('media.moderated', refreshHandler);
    };

    connect();

    return () => {
      closed = true;
      setSseConnected(false);
      if (retryTimer !== null) window.clearTimeout(retryTimer);
      es?.close();
    };
  }, [slug, data?.wedding?.id, data?.household?.accessToken, isOffline, loadPortal]);

  return {
    data,
    loading,
    error,
    sseConnected,
    isOffline: isOffline || usingOfflineCache,
    reload: loadPortal,
  };
}
