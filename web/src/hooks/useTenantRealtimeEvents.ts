'use client';

import { useEffect } from 'react';
import { getAuthToken, getDirectApiBaseUrl } from '@/lib/api';

export interface TenantRealtimeEventDetail {
  eventName: string;
  data: Record<string, unknown>;
  timestamp?: string;
}

const STREAM_EVENTS_TO_BROADCAST = new Set([
  'call:completed',
  'clients:updated',
  'campaign:progress',
  'template:status_updated',
  'template:category_updated',
  'workflow:run_updated',
  'channel:quality_updated',
  'channel:health_updated',
  'channel:coex_health_warning',
  'channel:circuit_breaker_tripped',
  'channel:circuit_breaker_reset',
  'appointment:created',
  'appointment:updated',
  'customer:sla_breached',
  'flow:submitted'
]);

/**
 * Connects to GET /api/events/stream using fetch streaming with Bearer auth
 * (so JWT stays in Authorization header rather than URLs), automatically
 * reconnects with bounded exponential backoff, and broadcasts window events
 * (`tharo:realtime` and `tharo:metadata_updated`) for zero-flicker live sync.
 */
export function useTenantRealtimeEvents(tenantId?: string | null) {
  useEffect(() => {
    if (typeof window === 'undefined' || !tenantId) return;

    let cancelled = false;
    let controller: AbortController | null = null;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let retryDelay = 2000;

    const connect = async () => {
      if (cancelled) return;
      const token = await getAuthToken();
      if (!token || cancelled) return;

      controller = new AbortController();
      try {
        const directBase = getDirectApiBaseUrl();
        const openStream = (bearer: string) =>
          fetch(`${directBase}/api/events/stream?tenantId=${encodeURIComponent(tenantId)}`, {
            method: 'GET',
            credentials: 'include',
            headers: {
              Authorization: `Bearer ${bearer}`,
              Accept: 'text/event-stream'
            },
            signal: controller!.signal
          });

        let res = await openStream(token);
        if (res.status === 401 && !cancelled) {
          const freshToken = await getAuthToken(true);
          if (freshToken && !cancelled) {
            res = await openStream(freshToken);
          }
        }

        if (!res.ok || !res.body) {
          throw new Error(`SSE stream status ${res.status}`);
        }

        retryDelay = 2000;
        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';

        while (!cancelled) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });

          const blocks = buffer.split('\n\n');
          buffer = blocks.pop() || '';

          for (const block of blocks) {
            const lines = block.split('\n');
            let eventName = 'message';
            let dataStr = '';
            for (const line of lines) {
              if (line.startsWith('event:')) {
                eventName = line.slice(6).trim();
              } else if (line.startsWith('data:')) {
                dataStr += line.slice(5).trim();
              }
            }
            if (!dataStr || eventName === 'connected') continue;
            try {
              const parsed = JSON.parse(dataStr) as TenantRealtimeEventDetail;
              const name = parsed.eventName || eventName;
              window.dispatchEvent(
                new CustomEvent<TenantRealtimeEventDetail>('tharo:realtime', {
                  detail: {
                    eventName: name,
                    data: parsed.data || {},
                    timestamp: parsed.timestamp
                  }
                })
              );
              if (STREAM_EVENTS_TO_BROADCAST.has(name)) {
                window.dispatchEvent(new Event('tharo:metadata_updated'));
              }
            } catch {
              // Ignore malformed heartbeat/data frames
            }
          }
        }
      } catch {
        // Reconnect quietly with bounded backoff
      }

      if (!cancelled) {
        reconnectTimer = setTimeout(() => {
          retryDelay = Math.min(20000, Math.round(retryDelay * 1.6));
          void connect();
        }, retryDelay);
      }
    };

    void connect();

    return () => {
      cancelled = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      controller?.abort();
    };
  }, [tenantId]);
}
