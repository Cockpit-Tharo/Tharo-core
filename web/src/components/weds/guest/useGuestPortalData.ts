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
          setThemeTokens(
            cached.payload.ceremonyView.activeThemeTokens,
            cached.payload?.wedding?.themePresetKey
          );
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

  // Live SSE sync for Planner +45m delays & Room Publish Reveal Lock
  useEffect(() => {
    const accessToken = data?.household?.accessToken;
    if (!accessToken || isOffline || typeof EventSource === 'undefined') return;

    const sseBase = (process.env.NEXT_PUBLIC_API_URL || '').trim().replace(/\/+$/, '');
    const es = new EventSource(
      `${sseBase}/api/wedding/guest/portal/${encodeURIComponent(slug)}/g/${encodeURIComponent(accessToken)}/events/stream`,
      { withCredentials: true }
    );
    const refreshHandler = () => {
      loadPortal();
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

    return () => {
      es.close();
    };
  }, [slug, data?.household?.accessToken, isOffline, loadPortal]);

  return {
    data,
    loading,
    error,
    isOffline: isOffline || usingOfflineCache,
    reload: loadPortal,
  };
}
