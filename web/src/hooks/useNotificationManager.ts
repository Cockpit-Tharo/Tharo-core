'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import type { IndustryVerticalId } from '@/config/verticals/types';

export interface AppNotification {
  id: string;
  type: 'message' | 'call' | 'sla_breach' | 'system' | 'wallet';
  title: string;
  body: string;
  timestamp: Date;
  read: boolean;
  customerId?: string;
  customerName?: string;
  phone?: string;
  actionUrl?: string;
  actionTab?: string;
  actionSubTab?: string;
  actionCustomer?: {
    _id?: string;
    name?: string;
    phone?: string;
  };
  studioCommand?: unknown;
  suggestionId?: string;
  persist?: boolean;
  priority?: 'normal' | 'high' | 'urgent';
  threadId?: string;
  conversationId?: string;
  groupKey?: string;
  sourceApp?: string;
  category?: string;
}

const CUSTOM_NOTIFICATIONS_KEY = 'tharo_custom_notifications_v1';
const WEDDING_CUSTOM_NOTIFICATIONS_KEY = 'tharo_custom_notifications_wedding_os_v1';

function getStorageKeyForVertical(vertical?: IndustryVerticalId): string {
  return vertical === 'wedding_os' ? WEDDING_CUSTOM_NOTIFICATIONS_KEY : CUSTOM_NOTIFICATIONS_KEY;
}

function readPersistedNotifications(vertical?: IndustryVerticalId): AppNotification[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(getStorageKeyForVertical(vertical));
    if (!raw) return [];
    const parsed = JSON.parse(raw) as Array<Omit<AppNotification, 'timestamp'> & { timestamp: string }>;
    if (!Array.isArray(parsed)) return [];
    return parsed.map((item) => ({
      ...item,
      timestamp: new Date(item.timestamp),
      persist: true,
    }));
  } catch {
    return [];
  }
}

function writePersistedNotifications(list: AppNotification[], vertical?: IndustryVerticalId): void {
  if (typeof window === 'undefined') return;
  try {
    const persistable = list.filter((item) => item.persist);
    localStorage.setItem(getStorageKeyForVertical(vertical), JSON.stringify(persistable));
  } catch {
    // Ignore storage quota errors
  }
}

let sharedNotificationAudioCtx: AudioContext | null = null;

/**
 * Plays a pleasant, dual-harmonic notification chime using Web Audio API.
 * Eliminates need for external sound files or asset loading latency.
 */
function playSyntheticChime() {
  if (typeof window === 'undefined') return;
  try {
    const AudioContextClass =
      window.AudioContext ||
      (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioContextClass) return;

    if (!sharedNotificationAudioCtx || sharedNotificationAudioCtx.state === 'closed') {
      sharedNotificationAudioCtx = new AudioContextClass();
    }
    const ctx = sharedNotificationAudioCtx;
    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => {});
    }
    const now = ctx.currentTime;

    // Harmonic Tone 1 (Warm Root: 880 Hz / A5)
    const osc1 = ctx.createOscillator();
    const gain1 = ctx.createGain();
    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(880, now);

    gain1.gain.setValueAtTime(0.001, now);
    gain1.gain.exponentialRampToValueAtTime(0.18, now + 0.02);
    gain1.gain.exponentialRampToValueAtTime(0.001, now + 0.22);

    osc1.connect(gain1);
    gain1.connect(ctx.destination);
    osc1.start(now);
    osc1.stop(now + 0.25);

    // Harmonic Tone 2 (Crisp Chime: 1320 Hz / E6 - Fifth)
    const osc2 = ctx.createOscillator();
    const gain2 = ctx.createGain();
    osc2.type = 'sine';
    osc2.frequency.setValueAtTime(1320, now + 0.07);

    gain2.gain.setValueAtTime(0.001, now + 0.07);
    gain2.gain.exponentialRampToValueAtTime(0.22, now + 0.09);
    gain2.gain.exponentialRampToValueAtTime(0.001, now + 0.35);

    osc2.connect(gain2);
    gain2.connect(ctx.destination);
    osc2.start(now + 0.07);
    osc2.stop(now + 0.38);
  } catch (err) {
    console.warn('[Notification Audio] Web Audio playback prevented by browser policy:', err);
  }
}

const DEFAULT_NOTIFICATIONS: AppNotification[] = [];

const WEDDING_READ_IDS_STORAGE_KEY = 'tharo_wedding_read_notif_ids_v1';

function readWeddingReadIdSet(): Set<string> {
  if (typeof window === 'undefined') return new Set();
  try {
    const raw = window.localStorage.getItem(WEDDING_READ_IDS_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return new Set(Array.isArray(parsed) ? parsed.map(String) : []);
  } catch {
    return new Set();
  }
}

function mapWeddingActionToSubTab(action: string, entityType?: string): string {
  if (action.startsWith('reply.')) return 'triage';
  if (action.startsWith('ceremony.')) return 'live_control';
  if (action.startsWith('room.')) return 'rooms';
  if (action.startsWith('pickup.') || action.startsWith('crew.')) return 'pickups';
  if (action.startsWith('host.design') || action.startsWith('wedding.theme')) return 'theme_design';
  if (action.startsWith('wedding.esign') || action.startsWith('host.invite_draft')) return 'theme_design';
  if (action.startsWith('rsvp.') || action.startsWith('host.guest') || action.startsWith('family_')) {
    return 'households';
  }
  if (entityType === 'ceremony') return 'ceremonies';
  return 'dashboard';
}

export function useNotificationManager(activeVertical?: IndustryVerticalId) {
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [permission, setPermission] = useState<NotificationPermission>('default');
  const [isSoundEnabled, setIsSoundEnabled] = useState<boolean>(true);
  const [isPushPaused, setIsPushPaused] = useState<boolean>(false);
  const originalTitleRef = useRef<string>('');
  const activeVerticalRef = useRef<IndustryVerticalId | undefined>(activeVertical);
  activeVerticalRef.current = activeVertical;

  // Initial load: Register Service Worker & hydrate vertical-scoped notifications
  useEffect(() => {
    if (typeof window === 'undefined') return;

    originalTitleRef.current = document.title;

    let isCancelled = false;
    queueMicrotask(() => {
      if (isCancelled) return;
      const storedSound = localStorage.getItem('tharo_notification_sound');
      if (storedSound !== null) {
        setIsSoundEnabled(storedSound === 'true');
      }

      const storedPushPaused = localStorage.getItem('tharo_notification_push_paused');
      if (storedPushPaused !== null) {
        setIsPushPaused(storedPushPaused === 'true');
      }

      if ('Notification' in window) {
        setPermission(Notification.permission);
      }

      const persisted = readPersistedNotifications(activeVertical);
      const defaults = activeVertical === 'wedding_os' ? [] : DEFAULT_NOTIFICATIONS;
      setNotifications([...persisted, ...defaults]);
    });

    if ('serviceWorker' in navigator) {
      navigator.serviceWorker
        .register('/sw.js')
        .then((reg) => {
          console.log('[Web Push SW] Service Worker registered with scope:', reg.scope);
        })
        .catch((err) => {
          console.warn('[Web Push SW] Service Worker registration failed:', err);
        });
    }

    return () => {
      isCancelled = true;
    };
  }, [activeVertical]);

  // Live Wedding OS ActivityLog hydration + SSE event listener (strictly gated to wedding_os)
  useEffect(() => {
    if (typeof window === 'undefined' || activeVertical !== 'wedding_os') return;
    let cancelled = false;

    const apiBase = (process.env.NEXT_PUBLIC_API_URL || '').trim().replace(/\/+$/, '');
    const hydrateWeddingActivity = async () => {
      try {
        const res = await fetch(`${apiBase}/api/wedding/planner/notifications?limit=30`, {
          credentials: 'include',
        });
        if (!res.ok || cancelled) return;
        const json = await res.json();
        const rows: any[] = Array.isArray(json?.notifications) ? json.notifications : [];
        const readIds = readWeddingReadIdSet();
        const mapped: AppNotification[] = rows.map((row) => ({
          id: `wed_act_${row.id}`,
          type: String(row.action || '').startsWith('reply.') ? 'message' : 'system',
          sourceApp: 'wedding_os',
          category: `Wedding OS · ${String(row.actorRole || 'system').toUpperCase()}`,
          title: row.actorName ? `${row.actorName}` : 'Wedding Update',
          body: String(row.summary || row.action || 'Activity recorded'),
          timestamp: row.createdAt ? new Date(row.createdAt) : new Date(),
          read: readIds.has(`wed_act_${row.id}`),
          actionTab: 'wedding_os',
          actionSubTab: mapWeddingActionToSubTab(String(row.action || ''), row.entityType),
          priority:
            String(row.action || '').startsWith('reply.audio') ||
            String(row.action || '').startsWith('edit_access.') ||
            String(row.action || '').startsWith('host.guest')
              ? 'high'
              : 'normal',
          persist: false,
        }));
        if (!cancelled) {
          setNotifications((prev) => {
            const liveNonActivity = prev.filter((n) => !n.id.startsWith('wed_act_'));
            return [...mapped, ...liveNonActivity].slice(0, 60);
          });
        }
      } catch {
        // Non-blocking fallback when unauthenticated during bootstrap
      }
    };

    void hydrateWeddingActivity();

    const onWeddingLiveNotif = (ev: Event) => {
      const detail = (ev as CustomEvent<any>)?.detail;
      if (!detail || !detail.title) return;
      setNotifications((prev) => {
        const nextId = detail.id || `wed_sse_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
        if (prev.some((n) => n.id === nextId)) return prev;
        const item: AppNotification = {
          id: nextId,
          type: detail.type === 'message' ? 'message' : 'system',
          sourceApp: 'wedding_os',
          category: detail.category || 'Wedding OS · Live',
          title: detail.title,
          body: detail.body || '',
          timestamp: new Date(),
          read: false,
          actionTab: 'wedding_os',
          actionSubTab: detail.actionSubTab || 'dashboard',
          priority: detail.priority === 'high' ? 'high' : 'normal',
          persist: false,
        };
        return [item, ...prev].slice(0, 60);
      });
    };

    window.addEventListener('tharo:wedding-notification', onWeddingLiveNotif);
    return () => {
      cancelled = true;
      window.removeEventListener('tharo:wedding-notification', onWeddingLiveNotif);
    };
  }, [activeVertical]);

  // Update browser document title with unread badge count
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const unread = notifications.filter((n) => !n.read).length;
    const baseTitle = originalTitleRef.current || 'Tharo WhatsApp Kernel OS';
    if (unread > 0) {
      document.title = `(${unread}) ${baseTitle}`;
    } else {
      document.title = baseTitle;
    }
  }, [notifications]);

  // Request native OS Notification permission
  const requestDesktopPermission = useCallback(async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      console.warn('[Notifications] Desktop notifications are not supported in this browser.');
      return 'denied';
    }

    try {
      const res = await Notification.requestPermission();
      setPermission(res);
      if (res === 'granted') {
        setIsPushPaused(false);
        localStorage.setItem('tharo_notification_push_paused', 'false');
        playSyntheticChime();
        new Notification('Notifications Enabled', {
          body: 'You will now receive desktop alerts for incoming WhatsApp messages and calls.',
          icon: '/favicon.ico'
        });
      }
      return res;
    } catch (err) {
      console.error('[Notification Permission Error]', err);
      return 'denied';
    }
  }, []);

  // Toggle app-level desktop push delivery when OS permission is already granted;
  // otherwise trigger the browser permission prompt.
  const togglePushEnabled = useCallback(async () => {
    if (permission !== 'granted') {
      await requestDesktopPermission();
      return;
    }

    setIsPushPaused((prev) => {
      const nextPaused = !prev;
      localStorage.setItem('tharo_notification_push_paused', String(nextPaused));
      if (!nextPaused && isSoundEnabled) {
        playSyntheticChime();
      }
      return nextPaused;
    });
  }, [permission, requestDesktopPermission, isSoundEnabled]);

  // Toggle audio chime
  const toggleSound = useCallback(() => {
    setIsSoundEnabled((prev) => {
      const next = !prev;
      localStorage.setItem('tharo_notification_sound', String(next));
      if (next) playSyntheticChime();
      return next;
    });
  }, []);

  // Push new notification into the stack (plays sound & triggers desktop banner unless silent)
  const pushNotification = useCallback(
    (
      item: Omit<AppNotification, 'id' | 'timestamp' | 'read'>,
      options?: { silent?: boolean }
    ) => {
      const silent = Boolean(options?.silent);
      const newNotif: AppNotification = {
        ...item,
        id: `notif_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
        timestamp: new Date(),
        read: false
      };

      setNotifications((prev) => {
        const deduped = newNotif.suggestionId
          ? prev.filter((existing) => existing.suggestionId !== newNotif.suggestionId)
          : prev;
        const next = [newNotif, ...deduped];
        writePersistedNotifications(next, activeVerticalRef.current);
        return next;
      });

      if (silent) return;

      // Play audio chime if enabled
      if (isSoundEnabled) {
        playSyntheticChime();
      }

      // Show native OS desktop notification if permitted and not paused
      if (
        typeof window !== 'undefined' &&
        'Notification' in window &&
        Notification.permission === 'granted' &&
        !isPushPaused
      ) {
        try {
          const banner = new Notification(newNotif.title, {
            body: newNotif.body,
            icon: '/favicon.ico',
            tag: newNotif.id
          });
          banner.onclick = () => {
            window.focus();
            banner.close();
          };
        } catch (e) {
          console.warn('[Desktop Notification Error]', e);
        }
      }
    },
    [isSoundEnabled, isPushPaused]
  );

  const markAsRead = useCallback((id: string) => {
    if (activeVerticalRef.current === 'wedding_os' && id.startsWith('wed_act_')) {
      try {
        const set = readWeddingReadIdSet();
        set.add(id);
        window.localStorage.setItem(
          WEDDING_READ_IDS_STORAGE_KEY,
          JSON.stringify(Array.from(set).slice(-150))
        );
      } catch {}
    }
    setNotifications((prev) => {
      const next = prev.map((n) => (n.id === id ? { ...n, read: true } : n));
      writePersistedNotifications(next, activeVerticalRef.current);
      return next;
    });
  }, []);

  const markAllAsRead = useCallback(() => {
    setNotifications((prev) => {
      if (activeVerticalRef.current === 'wedding_os') {
        try {
          const set = readWeddingReadIdSet();
          for (const n of prev) {
            if (n.id.startsWith('wed_act_')) set.add(n.id);
          }
          window.localStorage.setItem(
            WEDDING_READ_IDS_STORAGE_KEY,
            JSON.stringify(Array.from(set).slice(-150))
          );
        } catch {}
      }
      const next = prev.map((n) => ({ ...n, read: true }));
      writePersistedNotifications(next, activeVerticalRef.current);
      return next;
    });
  }, []);

  const clearAll = useCallback(() => {
    setNotifications([]);
    writePersistedNotifications([], activeVerticalRef.current);
  }, []);

  const dismissNotification = useCallback((id: string) => {
    setNotifications((prev) => {
      const next = prev.filter((n) => n.id !== id);
      writePersistedNotifications(next, activeVerticalRef.current);
      return next;
    });
  }, []);

  const dismissNotifications = useCallback((ids: string[]) => {
    const set = new Set(ids);
    setNotifications((prev) => {
      const next = prev.filter((n) => !set.has(n.id));
      writePersistedNotifications(next, activeVerticalRef.current);
      return next;
    });
  }, []);

  const syncSalonInventoryAlert = useCallback(
    (
      items: Array<{
        _id: string;
        name: string;
        sku: string;
        stockLevel: number;
        lowStockThreshold: number;
      }>
    ) => {
      setNotifications((prev) => {
        const nonSalonInv = prev.filter((n) => n.sourceApp !== 'salon_inventory');
        if (!items || items.length === 0) {
          return nonSalonInv.length === prev.length ? prev : nonSalonInv;
        }
        const existingMap = new Map(
          prev
            .filter((n) => n.sourceApp === 'salon_inventory')
            .map((n) => [n.id, n])
        );
        const baseNow = Date.now();
        const stackedAlerts: AppNotification[] = items.map((item, idx) => {
          const id = `notif_salon_inv_${item._id || item.sku}`;
          const prevItem = existingMap.get(id);
          const isOut = Number(item.stockLevel ?? 0) <= 0;
          const statusText = isOut
            ? 'Out of stock (0)'
            : `${item.stockLevel} left (Min ${item.lowStockThreshold})`;
          return {
            id,
            type: 'system',
            sourceApp: 'salon_inventory',
            groupKey: 'salon_inventory_alerts',
            category: 'Salon System · Inventory',
            title: item.name,
            body: `${item.sku} · ${statusText}`,
            timestamp: prevItem?.timestamp || new Date(baseNow - idx * 1000),
            read: prevItem?.read ?? false,
            actionTab: 'salon',
            actionSubTab: 'inventory',
            priority: 'high',
            persist: false,
          };
        });
        return [...stackedAlerts, ...nonSalonInv];
      });
    },
    []
  );

  const unreadCount = notifications.filter((n) => !n.read).length;

  return {
    notifications,
    unreadCount,
    permission,
    isSoundEnabled,
    isPushPaused,
    requestDesktopPermission,
    togglePushEnabled,
    toggleSound,
    pushNotification,
    markAsRead,
    markAllAsRead,
    clearAll,
    dismissNotification,
    dismissNotifications,
    syncSalonInventoryAlert,
    playChime: playSyntheticChime
  };
}
