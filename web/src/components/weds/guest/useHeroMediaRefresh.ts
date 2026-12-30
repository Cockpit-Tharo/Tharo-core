'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { weddingApiFetch } from '@/weds/lib/apiClient';
import type { ResolvedInviteHeroPayload } from './guestHeroTypes';

interface UseHeroMediaRefreshOptions {
  slug: string;
  accessToken?: string | null;
  initialHero?: ResolvedInviteHeroPayload | null;
}

const MAX_ERROR_RETRIES = 2;

/**
 * Keeps presigned video & Canva slide URLs fresh (30m R2 TTL -> refreshes ~3 minutes before expiry).
 * Falls back cleanly and caps consecutive error retries at <= 2 so broken media never spins.
 */
export function useHeroMediaRefresh({
  slug,
  accessToken,
  initialHero = null,
}: UseHeroMediaRefreshOptions) {
  const [hero, setHero] = useState<ResolvedInviteHeroPayload | null>(initialHero);
  const [mediaFailed, setMediaFailed] = useState(false);
  const errorRetriesRef = useRef(0);
  const refreshingRef = useRef(false);

  useEffect(() => {
    setHero(initialHero);
    setMediaFailed(false);
    errorRetriesRef.current = 0;
  }, [initialHero]);

  const performRefresh = useCallback(
    async (isErrorRecovery = false): Promise<boolean> => {
      if (!slug || refreshingRef.current) return false;
      if (isErrorRecovery && errorRetriesRef.current >= MAX_ERROR_RETRIES) {
        setMediaFailed(true);
        return false;
      }
      refreshingRef.current = true;
      if (isErrorRecovery) {
        errorRetriesRef.current += 1;
      }
      try {
        const endpoint = accessToken
          ? `/guest/portal/${encodeURIComponent(slug)}/g/${encodeURIComponent(accessToken)}/hero-media-refresh`
          : `/${encodeURIComponent(slug)}/public-invite`;
        const res = await weddingApiFetch<{ hero?: ResolvedInviteHeroPayload | null }>(endpoint, {
          noRetry: isErrorRecovery,
        });
        if (res?.hero) {
          setHero(res.hero);
          setMediaFailed(false);
          if (!isErrorRecovery) errorRetriesRef.current = 0;
          return true;
        }
        return false;
      } catch {
        if (isErrorRecovery && errorRetriesRef.current >= MAX_ERROR_RETRIES) {
          setMediaFailed(true);
        }
        return false;
      } finally {
        refreshingRef.current = false;
      }
    },
    [slug, accessToken]
  );

  // Scheduled background refresh before signed URL TTL expires (default: 1800s - 180s = 27m)
  useEffect(() => {
    if (!hero || hero.heroMode === 'web_theme') return;
    const ttlSeconds = Number(hero.expiresInSeconds || 1800);
    const delayMs = Math.max(60, ttlSeconds - 180) * 1000;
    const timer = window.setTimeout(() => {
      void performRefresh(false);
    }, delayMs);
    return () => window.clearTimeout(timer);
  }, [hero, performRefresh]);

  const handleMediaLoadError = useCallback(() => {
    void performRefresh(true);
  }, [performRefresh]);

  return {
    hero,
    mediaFailed,
    refreshHero: () => performRefresh(false),
    handleMediaLoadError,
  };
}
