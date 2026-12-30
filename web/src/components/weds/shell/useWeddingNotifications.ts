'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import type { WeddingAppNotification } from './weddingNotificationGrouping';

const WEDDING_CUSTOM_NOTIFICATIONS_KEY = 'tharo_custom_notifications_wedding_os_v1';
const WEDDING_READ_IDS_STORAGE_KEY = 'tharo_wedding_read_notif_ids_v1';
const WEDDING_DISMISSED_IDS_STORAGE_KEY = 'tharo_wedding_dismissed_notif_ids_v1';

function readPersistedWeddingNotifications(): WeddingAppNotification[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(WEDDING_CUSTOM_NOTIFICATIONS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as Array<Omit<WeddingAppNotification, 'timestamp'> & { timestamp: string }>;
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

function writePersistedWeddingNotifications(list: WeddingAppNotification[]): void {
  if (typeof window === 'undefined') return;
  try {
    const persistable = list.filter((item) => item.persist);
    localStorage.setItem(WEDDING_CUSTOM_NOTIFICATIONS_KEY, JSON.stringify(persistable));
  } catch {
    // Ignore storage quota errors
  }
}

let sharedWeddingAudioCtx: AudioContext | null = null;

function playSyntheticChime() {
  if (typeof window === 'undefined') return;
  try {
    const AudioContextClass =
      window.AudioContext ||
      (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioContextClass) return;

    if (!sharedWeddingAudioCtx || sharedWeddingAudioCtx.state === 'closed') {
      sharedWeddingAudioCtx = new AudioContextClass();
    }
    const ctx = sharedWeddingAudioCtx;
    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => {});
    }
    const now = ctx.currentTime;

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
  } catch {
    // Web Audio blocked before user interaction
  }
}

function readWeddingIdSet(storageKey: string): Set<string> {
  if (typeof window === 'undefined') return new Set();
  try {
    const raw = window.localStorage.getItem(storageKey);
    const parsed = raw ? JSON.parse(raw) : [];
    return new Set(Array.isArray(parsed) ? parsed.map(String) : []);
  } catch {
    return new Set();
  }
}

function addWeddingIdsToStorage(storageKey: string, ids: string[]): void {
  if (typeof window === 'undefined' || ids.length === 0) return;
  try {
    const set = readWeddingIdSet(storageKey);
    for (const id of ids) {
      if (id) set.add(id);
    }
    window.localStorage.setItem(storageKey, JSON.stringify(Array.from(set).slice(-200)));
  } catch {}
}

function mapWeddingActionToSubTab(action: string, entityType?: string): string {
  if (action.startsWith('reply.')) return 'chats';
  if (action.startsWith('ceremony.')) return 'ceremonies';
  if (action.startsWith('room.')) return 'rooms';
  if (action.startsWith('pickup.')) return 'pickups';
  if (action.startsWith('host.design') || action.startsWith('wedding.theme')) return 'theme_design';
  if (action.startsWith('wedding.esign') || action.startsWith('host.invite_draft')) return 'theme_design';
  if (action.startsWith('rsvp.') || action.startsWith('host.guest') || action.startsWith('family_')) {
    return 'households';
  }
  if (action.startsWith('issue.')) return 'issues';
  if (entityType === 'issue') return 'issues';
  if (entityType === 'ceremony') return 'ceremonies';
  return 'dashboard';
}

export function useWeddingNotifications() {
  const [notifications, setNotifications] = useState<WeddingAppNotification[]>([]);
  const [permission, setPermission] = useState<NotificationPermission>('default');
  const [isSoundEnabled, setIsSoundEnabled] = useState<boolean>(true);
  const [isPushPaused, setIsPushPaused] = useState<boolean>(false);
  const originalTitleRef = useRef<string>('');
  const isSoundEnabledRef = useRef<boolean>(isSoundEnabled);
  const isPushPausedRef = useRef<boolean>(isPushPaused);
  isSoundEnabledRef.current = isSoundEnabled;
  isPushPausedRef.current = isPushPaused;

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
      setNotifications(readPersistedWeddingNotifications());
    });

    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw.js').catch(() => {});
    }

    return () => {
      isCancelled = true;
    };
  }, []);

  const pushNotification = useCallback(
    (
      item: Omit<WeddingAppNotification, 'id' | 'timestamp' | 'read'> & { id?: string },
      options?: { silent?: boolean }
    ) => {
      const silent = Boolean(options?.silent);
      const targetId = item.id || `wed_notif_${Date.now()}_${Math.floor(Math.random() * 1000)}`;
      if (
        targetId.startsWith('wed_') &&
        readWeddingIdSet(WEDDING_DISMISSED_IDS_STORAGE_KEY).has(targetId)
      ) {
        return;
      }

      const newNotif: WeddingAppNotification = {
        ...item,
        sourceApp: item.sourceApp || 'wedding_os',
        id: targetId,
        timestamp: new Date(),
        read: false,
      };

      setNotifications((prev) => {
        if (item.id && prev.some((existing) => existing.id === item.id)) {
          return prev;
        }
        const deduped = newNotif.suggestionId
          ? prev.filter((existing) => existing.suggestionId !== newNotif.suggestionId)
          : prev;
        const next = [newNotif, ...deduped].slice(0, 80);
        writePersistedWeddingNotifications(next);
        return next;
      });

      if (silent) return;

      if (isSoundEnabledRef.current) {
        playSyntheticChime();
      }

      if (
        typeof window !== 'undefined' &&
        'Notification' in window &&
        Notification.permission === 'granted' &&
        !isPushPausedRef.current
      ) {
        try {
          const banner = new Notification(newNotif.title, {
            body: newNotif.body,
            icon: '/favicon.ico',
            tag: newNotif.id,
          });
          banner.onclick = () => {
            window.focus();
            banner.close();
          };
        } catch {
          // Ignore desktop notification block
        }
      }
    },
    []
  );

  // Hydrate ActivityLog notifications & subscribe to live Wedding SSE events
  useEffect(() => {
    if (typeof window === 'undefined') return;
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
        const readIds = readWeddingIdSet(WEDDING_READ_IDS_STORAGE_KEY);
        const dismissedIds = readWeddingIdSet(WEDDING_DISMISSED_IDS_STORAGE_KEY);
        const mapped: WeddingAppNotification[] = rows
          .filter((row) => !dismissedIds.has(`wed_act_${row.id}`))
          .map((row) => {
            const actionStr = String(row.action || '');
            const isReply = actionStr.startsWith('reply.');
            const isIssue =
              actionStr.startsWith('issue.') ||
              row.entityType === 'issue' ||
              Boolean(row.metadata?.issueId);
            const issueId = row.metadata?.issueId
              ? String(row.metadata.issueId)
              : isIssue && row.entityId
              ? String(row.entityId)
              : undefined;
            const priorityLevel: 'urgent' | 'normal' =
              row.metadata?.priority === 'urgent' ? 'urgent' : 'normal';
            return {
              id: `wed_act_${row.id}`,
              type: isIssue ? 'issue' : isReply ? 'message' : 'system',
              sourceApp: isIssue ? 'wedding_issues' : 'wedding_os',
              category: isIssue
                ? 'Guest Issues'
                : `Event Planner OS · ${String(row.actorRole || 'system').toUpperCase()}`,
              title: isIssue
                ? priorityLevel === 'urgent'
                  ? 'Urgent Guest Issue'
                  : 'Guest Issue Logged'
                : row.actorName
                ? `${row.actorName}`
                : 'Wedding Update',
              body: String(row.summary || row.action || 'Activity recorded'),
              timestamp: row.createdAt ? new Date(row.createdAt) : new Date(),
              read: readIds.has(`wed_act_${row.id}`),
              actionTab: isReply ? 'chats' : 'wedding_os',
              actionSubTab: isIssue
                ? 'issues'
                : isReply
                ? undefined
                : mapWeddingActionToSubTab(actionStr, row.entityType),
              issueId,
              weddingId: row.weddingId ? String(row.weddingId) : undefined,
              familyName: row.metadata?.familyName ? String(row.metadata.familyName) : undefined,
              priorityLevel,
              priority: isIssue
                ? priorityLevel === 'urgent'
                  ? 'urgent'
                  : 'high'
                : actionStr.startsWith('reply.audio') ||
                  actionStr.startsWith('edit_access.') ||
                  actionStr.startsWith('host.guest')
                ? 'high'
                : 'normal',
              persist: false,
            };
          });
        if (!cancelled) {
          setNotifications((prev) => {
            const liveNonActivity = prev.filter(
              (n) => !n.id.startsWith('wed_act_') && !dismissedIds.has(n.id)
            );
            return [...mapped, ...liveNonActivity].slice(0, 60);
          });
        }
      } catch {
        // Non-blocking during initial session hydration
      }
    };

    void hydrateWeddingActivity();

    const onWeddingLiveNotif = (ev: Event) => {
      const detail = (ev as CustomEvent<any>)?.detail;
      if (!detail || !detail.title) return;
      const nextId = detail.id || `wed_sse_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      const isReplyTarget = detail.actionTab === 'chats' || detail.actionSubTab === 'triage';
      const isIssueTarget =
        detail.type === 'issue' || detail.actionSubTab === 'issues' || Boolean(detail.issueId);
      pushNotification({
        id: nextId,
        type: isIssueTarget ? 'issue' : detail.type === 'message' || isReplyTarget ? 'message' : 'system',
        sourceApp: isIssueTarget ? 'wedding_issues' : 'wedding_os',
        category: isIssueTarget ? 'Guest Issues' : detail.category || 'Event Planner OS · Live',
        title: detail.title,
        body: detail.body || '',
        actionTab: isReplyTarget ? 'chats' : 'wedding_os',
        actionSubTab: isIssueTarget
          ? 'issues'
          : isReplyTarget
          ? undefined
          : detail.actionSubTab || 'dashboard',
        issueId: detail.issueId ? String(detail.issueId) : undefined,
        weddingId: detail.weddingId ? String(detail.weddingId) : undefined,
        familyName: detail.familyName ? String(detail.familyName) : undefined,
        priorityLevel: detail.priority === 'urgent' ? 'urgent' : 'normal',
        priority:
          detail.priority === 'urgent'
            ? 'urgent'
            : detail.priority === 'high'
            ? 'high'
            : 'normal',
        persist: false,
      });
    };

    window.addEventListener('tharo:wedding-notification', onWeddingLiveNotif);
    return () => {
      cancelled = true;
      window.removeEventListener('tharo:wedding-notification', onWeddingLiveNotif);
    };
  }, [pushNotification]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const unread = notifications.filter((n) => !n.read).length;
    const baseTitle = originalTitleRef.current || 'Event Planner OS';
    document.title = unread > 0 ? `(${unread}) ${baseTitle}` : baseTitle;
    return () => {
      if (originalTitleRef.current) {
        document.title = originalTitleRef.current;
      }
    };
  }, [notifications]);

  const requestDesktopPermission = useCallback(async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) {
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
          body: 'You will receive alerts for incoming guest WhatsApp messages and RSVP updates.',
          icon: '/favicon.ico',
        });
      }
      return res;
    } catch {
      return 'denied';
    }
  }, []);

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

  const toggleSound = useCallback(() => {
    setIsSoundEnabled((prev) => {
      const next = !prev;
      localStorage.setItem('tharo_notification_sound', String(next));
      if (next) playSyntheticChime();
      return next;
    });
  }, []);

  const markAsRead = useCallback((id: string) => {
    if (id.startsWith('wed_')) {
      addWeddingIdsToStorage(WEDDING_READ_IDS_STORAGE_KEY, [id]);
    }
    setNotifications((prev) => {
      const next = prev.map((n) => (n.id === id ? { ...n, read: true } : n));
      writePersistedWeddingNotifications(next);
      return next;
    });
  }, []);

  const markAllAsRead = useCallback(() => {
    setNotifications((prev) => {
      addWeddingIdsToStorage(
        WEDDING_READ_IDS_STORAGE_KEY,
        prev.map((n) => n.id).filter((id) => id.startsWith('wed_'))
      );
      const next = prev.map((n) => ({ ...n, read: true }));
      writePersistedWeddingNotifications(next);
      return next;
    });
  }, []);

  const clearAll = useCallback(() => {
    setNotifications((prev) => {
      addWeddingIdsToStorage(
        WEDDING_DISMISSED_IDS_STORAGE_KEY,
        prev.map((n) => n.id).filter((id) => id.startsWith('wed_'))
      );
      return [];
    });
    writePersistedWeddingNotifications([]);
  }, []);

  const dismissNotification = useCallback((id: string) => {
    if (id.startsWith('wed_')) {
      addWeddingIdsToStorage(WEDDING_DISMISSED_IDS_STORAGE_KEY, [id]);
    }
    setNotifications((prev) => {
      const next = prev.filter((n) => n.id !== id);
      writePersistedWeddingNotifications(next);
      return next;
    });
  }, []);

  const dismissNotifications = useCallback((ids: string[]) => {
    const set = new Set(ids);
    addWeddingIdsToStorage(
      WEDDING_DISMISSED_IDS_STORAGE_KEY,
      ids.filter((id) => id.startsWith('wed_'))
    );
    setNotifications((prev) => {
      const next = prev.filter((n) => !set.has(n.id));
      writePersistedWeddingNotifications(next);
      return next;
    });
  }, []);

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
  };
}
