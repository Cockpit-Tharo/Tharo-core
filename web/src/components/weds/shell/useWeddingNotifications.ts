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
        read: Boolean(item.isResolved),
      };

      setNotifications((prev) => {
        if (newNotif.issueId) {
          const existingIdx = prev.findIndex((existing) => existing.issueId === newNotif.issueId);
          if (existingIdx >= 0) {
            const existing = prev[existingIdx];
            const isResolved = Boolean(newNotif.isResolved);
            const updated: WeddingAppNotification = {
              ...existing,
              ...newNotif,
              id: existing.id,
              read: isResolved ? true : false,
            };
            const next = [updated, ...prev.filter((_, i) => i !== existingIdx)].slice(0, 120);
            writePersistedWeddingNotifications(next);
            return next;
          }
        }
        if (item.id && prev.some((existing) => existing.id === item.id)) {
          return prev;
        }
        const deduped = newNotif.suggestionId
          ? prev.filter((existing) => existing.suggestionId !== newNotif.suggestionId)
          : prev;
        const next = [newNotif, ...deduped].slice(0, 120);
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

  // Hydrate real ActivityLog + canonical WeddingGuestIssue records & subscribe to live Wedding SSE events
  useEffect(() => {
    if (typeof window === 'undefined') return;
    let cancelled = false;

    const apiBase = (process.env.NEXT_PUBLIC_API_URL || '').trim().replace(/\/+$/, '');
    const hydrateWeddingNotifications = async () => {
      try {
        const readIds = readWeddingIdSet(WEDDING_READ_IDS_STORAGE_KEY);
        const dismissedIds = readWeddingIdSet(WEDDING_DISMISSED_IDS_STORAGE_KEY);
        const [actRes, issRes] = await Promise.allSettled([
          fetch(`${apiBase}/api/wedding/planner/notifications?limit=30`, {
            credentials: 'include',
          }),
          fetch(`${apiBase}/api/wedding/planner/issues?limit=120`, {
            credentials: 'include',
          }),
        ]);

        const activityMapped: WeddingAppNotification[] = [];
        if (actRes.status === 'fulfilled' && actRes.value.ok && !cancelled) {
          const json = await actRes.value.json();
          const rows: any[] = Array.isArray(json?.notifications) ? json.notifications : [];
          for (const row of rows) {
            const actId = `wed_act_${row.id}`;
            if (dismissedIds.has(actId)) continue;
            const actionStr = String(row.action || '');
            // Issue records are hydrated authoritatively from GET /planner/issues (deduped by issueId)
            const isIssue =
              actionStr.startsWith('issue.') ||
              row.entityType === 'issue' ||
              Boolean(row.metadata?.issueId);
            if (isIssue) continue;
            const isReply = actionStr.startsWith('reply.');
            activityMapped.push({
              id: actId,
              type: isReply ? 'message' : 'system',
              sourceApp: 'wedding_os',
              category: `Event Planner OS · ${String(row.actorRole || 'system').toUpperCase()}`,
              title: row.actorName ? `${row.actorName}` : 'Wedding Update',
              body: String(row.summary || row.action || 'Activity recorded'),
              timestamp: row.createdAt ? new Date(row.createdAt) : new Date(),
              read: readIds.has(actId),
              actionTab: isReply ? 'chats' : 'wedding_os',
              actionSubTab: isReply ? undefined : mapWeddingActionToSubTab(actionStr, row.entityType),
              weddingId: row.weddingId ? String(row.weddingId) : undefined,
              priority:
                actionStr.startsWith('reply.audio') ||
                actionStr.startsWith('edit_access.') ||
                actionStr.startsWith('host.guest')
                  ? 'high'
                  : 'normal',
              persist: false,
            });
          }
        }

        const issueMapped: WeddingAppNotification[] = [];
        if (issRes.status === 'fulfilled' && issRes.value.ok && !cancelled) {
          const json = await issRes.value.json();
          const rows: any[] = Array.isArray(json?.issues) ? json.issues : [];
          // Active (`open`/`in_progress`/`urgent`) first, then muted `resolved` history
          const sortedIssues = [...rows].sort((a, b) => {
            const aRes = a.status === 'resolved' ? 1 : 0;
            const bRes = b.status === 'resolved' ? 1 : 0;
            if (aRes !== bRes) return aRes - bRes;
            const aUrg = a.priority === 'urgent' && aRes === 0 ? 0 : 1;
            const bUrg = b.priority === 'urgent' && bRes === 0 ? 0 : 1;
            if (aUrg !== bUrg) return aUrg - bUrg;
            return new Date(b.updatedAt || b.createdAt || 0).getTime() - new Date(a.updatedAt || a.createdAt || 0).getTime();
          });
          for (const iss of sortedIssues) {
            const issueId = String(iss._id);
            const notifId = `wed_iss_${issueId}`;
            if (dismissedIds.has(notifId)) continue;
            const isResolved = iss.status === 'resolved';
            const isUrgent = !isResolved && iss.priority === 'urgent';
            const statusText =
              iss.status === 'resolved'
                ? 'Resolved'
                : iss.status === 'in_progress'
                ? 'In Progress'
                : 'Open';
            const famPrefix = iss.familyName ? `${iss.familyName} · ` : '';
            issueMapped.push({
              id: notifId,
              type: 'issue',
              sourceApp: 'wedding_issues',
              category: 'Guest Issues',
              title: isResolved
                ? `Resolved · ${statusText}`
                : isUrgent
                ? `Urgent · ${statusText}`
                : statusText,
              body: `${famPrefix}${String(iss.title || 'Guest issue')}`,
              timestamp: new Date(
                (isResolved ? iss.resolvedAt : null) || iss.updatedAt || iss.createdAt || Date.now()
              ),
              // Resolved issues NEVER inflate the Bell unread badge
              read: isResolved ? true : readIds.has(notifId),
              actionTab: 'wedding_os',
              actionSubTab: 'issues',
              issueId,
              weddingId: iss.weddingId ? String(iss.weddingId) : undefined,
              familyName: iss.familyName ? String(iss.familyName) : undefined,
              priorityLevel: isUrgent ? 'urgent' : 'normal',
              isResolved,
              priority: isResolved ? 'normal' : isUrgent ? 'urgent' : 'high',
              persist: false,
            });
          }
        }

        if (!cancelled) {
          setNotifications((prev) => {
            const hydratedIssueIds = new Set(issueMapped.map((i) => i.issueId).filter(Boolean));
            const keepOther = prev.filter((n) => {
              if (n.id.startsWith('wed_act_') || n.id.startsWith('wed_iss_')) return false;
              if (dismissedIds.has(n.id)) return false;
              if (n.issueId && hydratedIssueIds.has(n.issueId)) return false;
              return true;
            });
            return [...issueMapped, ...activityMapped, ...keepOther].slice(0, 120);
          });
        }
      } catch {
        // Non-blocking during initial session hydration
      }
    };

    void hydrateWeddingNotifications();
    const onRefreshIssues = () => {
      void hydrateWeddingNotifications();
    };
    window.addEventListener('tharo:wedding-issues-updated', onRefreshIssues);
    window.addEventListener('tharo:wedding-active-changed', onRefreshIssues);

    const onWeddingLiveNotif = (ev: Event) => {
      const detail = (ev as CustomEvent<any>)?.detail;
      if (!detail || !detail.title) return;
      const isReplyTarget = detail.actionTab === 'chats' || detail.actionSubTab === 'triage';
      const isIssueTarget =
        detail.type === 'issue' || detail.actionSubTab === 'issues' || Boolean(detail.issueId);
      const issueId = detail.issueId ? String(detail.issueId) : undefined;
      const nextId =
        isIssueTarget && issueId
          ? `wed_iss_${issueId}`
          : detail.id || `wed_sse_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      const isResolved =
        Boolean(detail.isResolved) ||
        detail.status === 'resolved' ||
        detail.priority === 'low';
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
        issueId,
        weddingId: detail.weddingId ? String(detail.weddingId) : undefined,
        familyName: detail.familyName ? String(detail.familyName) : undefined,
        priorityLevel: !isResolved && detail.priority === 'urgent' ? 'urgent' : 'normal',
        isResolved,
        priority: isResolved
          ? 'normal'
          : detail.priority === 'urgent'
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
      window.removeEventListener('tharo:wedding-issues-updated', onRefreshIssues);
      window.removeEventListener('tharo:wedding-active-changed', onRefreshIssues);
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
