'use client';

import { useEffect, useState } from 'react';
import { getAuthToken } from '@/lib/api';

export interface PlatformStatusState {
  mode: 'operational' | 'banner' | 'read_only' | 'maintenance';
  bypassed?: boolean;
  downtime: {
    active: boolean;
    mode: 'operational' | 'banner' | 'read_only' | 'maintenance';
    scope?: string;
    title?: string;
    message?: string;
    etaText?: string;
    endsAt?: string | null;
  };
  announcement: {
    enabled: boolean;
    severity?: 'info' | 'warn' | 'critical';
    text?: string;
    linkLabel?: string;
    linkUrl?: string;
    dismissible?: boolean;
  };
  disabledPages: string[];
  readOnlyPages: string[];
}

export function usePlatformStatus(vertical?: string | null): PlatformStatusState | null {
  const [status, setStatus] = useState<PlatformStatusState | null>(null);

  useEffect(() => {
    let active = true;

    const fetchStatus = async () => {
      try {
        const token = await getAuthToken(false, { allowDevDemoToken: false }).catch(() => null);
        const headers = new Headers();
        if (token) headers.set('Authorization', `Bearer ${token}`);
        const qs = vertical ? `?vertical=${encodeURIComponent(vertical)}` : '';
        const res = await fetch(`/api/platform/status${qs}`, {
          credentials: 'include',
          headers,
        });
        if (!res.ok) return;
        const data = (await res.json()) as PlatformStatusState;
        if (active) setStatus(data);
      } catch {
        // Non-fatal fallback: keep platform operational if status check fails transiently
      }
    };

    void fetchStatus();
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void fetchStatus();
      }
    }, 60_000);
    const onVisible = () => {
      if (document.visibilityState === 'visible') {
        void fetchStatus();
      }
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      active = false;
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [vertical]);

  return status;
}
