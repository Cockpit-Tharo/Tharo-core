'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { weddingApiFetch } from '@/weds/lib/apiClient';
import { buildWeddingAbsoluteUrl } from '@/weds/lib/routing';
import { useActiveWeddingBundle } from '../planner/weddingTopBarShared';

export type WeddingChatQueueTab = 'all' | 'unread' | 'unlinked' | 'resolved';

export interface WeddingChatMessageItem {
  id: string;
  rawId?: string;
  wamid?: string;
  direction: 'inbound' | 'outbound' | 'internal';
  replyType?: 'text' | 'audio' | 'reaction' | 'other';
  text: string;
  authorName?: string;
  createdAt: string;
  deliveryStatus?: string;
  templateName?: string;
  isScheduled?: boolean;
  scheduledFor?: string;
  whatsappOpenLink?: string;
  replyId?: string;
  reviewStatus?: string;
  needsWeddingTag?: boolean;
  plannerReaction?: string;
  quotedText?: string;
  quotedSender?: string;
}

export interface WeddingChatThread {
  key: string;
  isUnlinked: boolean;
  householdId: string | null;
  title: string;
  phone: string;
  side: string;
  origin: string;
  rsvpStatus: string;
  needsRoom: boolean;
  needsPickup: boolean;
  memberCount: number;
  inviteCode: string;
  portalUrl: string;
  deskTag: string;
  resolved: boolean;
  notes: string;
  unreadCount: number;
  hasVoiceReply: boolean;
  hasUnreviewedInboundReply: boolean;
  latestUnreviewedReplyId: string | null;
  needsWeddingTag: boolean;
  is24hOpen: boolean;
  hasPastInbound: boolean;
  hoursLeft24h: number;
  lastActivityAt: string;
  lastSnippet: string;
  household?: any;
  room?: any;
  pickupBatch?: any;
}

export function formatChatClock(iso?: string): string {
  if (!iso) return '';
  try {
    return new Date(iso).toLocaleTimeString('en-IN', {
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    });
  } catch {
    return '';
  }
}

export function formatChatDayChip(iso?: string): string {
  if (!iso) return 'Recent';
  try {
    const d = new Date(iso);
    const now = new Date();
    const sameDay =
      d.getFullYear() === now.getFullYear() &&
      d.getMonth() === now.getMonth() &&
      d.getDate() === now.getDate();
    if (sameDay) return 'Today';
    const yest = new Date(now);
    yest.setDate(now.getDate() - 1);
    if (
      d.getFullYear() === yest.getFullYear() &&
      d.getMonth() === yest.getMonth() &&
      d.getDate() === yest.getDate()
    ) {
      return 'Yesterday';
    }
    return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
  } catch {
    return 'Recent';
  }
}

export function useWeddingChats(_controlledWeddingSlug?: string | null) {
  const bundle = useActiveWeddingBundle();
  const {
    wedding,
    households,
    rooms,
    triage,
    batches,
    wabaConfig,
    templates,
    loading,
    reload,
  } = bundle;

  const [timelineJobs, setTimelineJobs] = useState<any[]>([]);
  const [timelineReplies, setTimelineReplies] = useState<any[]>([]);
  const [threadMetaMap, setThreadMetaMap] = useState<
    Record<
      string,
      {
        deskTag?: string;
        resolved?: boolean;
        notes?: string;
        internalChatNotes?: Array<{ id: string; text: string; authorName?: string; createdAt: string }>;
      }
    >
  >({});
  const [timelineLoading, setTimelineLoading] = useState(false);

  const loadTimeline = useCallback(async () => {
    if (!wedding?._id) {
      setTimelineJobs([]);
      setTimelineReplies([]);
      setThreadMetaMap({});
      return;
    }
    setTimelineLoading(true);
    try {
      const res = await weddingApiFetch(
        `/planner/weddings/${encodeURIComponent(wedding._id)}/chats/timeline`
      );
      setTimelineJobs(
        Array.isArray(res?.outboundMessages)
          ? res.outboundMessages
          : Array.isArray(res?.jobs)
          ? res.jobs
          : []
      );
      setTimelineReplies(
        Array.isArray(res?.inboundMessages)
          ? res.inboundMessages
          : Array.isArray(res?.replies)
          ? res.replies
          : []
      );
      setThreadMetaMap(res?.threadMeta && typeof res.threadMeta === 'object' ? res.threadMeta : {});
    } catch {
      // Keep last synced state on transient error
    } finally {
      setTimelineLoading(false);
    }
  }, [wedding?._id]);

  useEffect(() => {
    void loadTimeline();
  }, [loadTimeline]);

  // Real-time SSE sync for inbound guest replies & delivery receipts
  useEffect(() => {
    if (!wedding?._id || typeof EventSource === 'undefined') return;
    const sseBase = (process.env.NEXT_PUBLIC_API_URL || '').trim().replace(/\/+$/, '');
    const streamUrl = `${sseBase}/api/wedding/planner/weddings/${encodeURIComponent(wedding._id)}/events/stream`;
    let es: EventSource | null = null;
    try {
      es = new EventSource(streamUrl, { withCredentials: true });
      const refresh = () => {
        void loadTimeline();
        void reload();
      };
      es.addEventListener('chat.message_updated', refresh);
      es.addEventListener('chat.status_updated', refresh);
      es.addEventListener('inbound.reply_received', refresh);
      es.addEventListener('rsvp.updated', refresh);
    } catch {
      // Ignore SSE errors
    }
    return () => {
      es?.close();
    };
  }, [wedding?._id, loadTimeline, reload]);

  const roomByHouseholdId = useMemo(() => {
    const map = new Map<string, any>();
    for (const r of rooms || []) {
      if (r.assignedHouseholdId) map.set(String(r.assignedHouseholdId), r);
    }
    return map;
  }, [rooms]);

  const batchByHouseholdId = useMemo(() => {
    const map = new Map<string, any>();
    for (const b of batches || []) {
      for (const stop of b.memberStops || []) {
        if (stop.householdId) map.set(String(stop.householdId), b);
      }
    }
    return map;
  }, [batches]);

  const host = typeof window !== 'undefined' ? window.location.host : 'localhost:3000';

  const threads = useMemo<WeddingChatThread[]>(() => {
    const nowMs = Date.now();
    const cutoff24h = nowMs - 24 * 60 * 60 * 1000;

    // Group real InboundReply docs ONLY (never mix Household triage summary rows which caused duplicate bubbles & doubled unread counts!)
    const repliesByHh = new Map<string, any[]>();
    const unlinkedRepliesByPhone = new Map<string, any[]>();
    const allReplies = [...timelineReplies, ...(triage?.unlinkedNumbers || [])];
    const seenReplyKeys = new Set<string>();
    for (const r of allReplies) {
      const rid = String(r._id || r.id || '');
      const wamidKey = r.wamid ? `w:${String(r.wamid)}` : '';
      if ((rid && seenReplyKeys.has(`id:${rid}`)) || (wamidKey && seenReplyKeys.has(wamidKey))) {
        continue;
      }
      if (rid) seenReplyKeys.add(`id:${rid}`);
      if (wamidKey) seenReplyKeys.add(wamidKey);
      if (r.householdId) {
        const key = String(r.householdId);
        const list = repliesByHh.get(key) || [];
        list.push(r);
        repliesByHh.set(key, list);
      } else if (r.fromPhoneE164) {
        const phoneKey = String(r.fromPhoneE164);
        const list = unlinkedRepliesByPhone.get(phoneKey) || [];
        list.push(r);
        unlinkedRepliesByPhone.set(phoneKey, list);
      }
    }

    const jobsByHh = new Map<string, any[]>();
    for (const j of timelineJobs) {
      if (j.householdId) {
        const key = String(j.householdId);
        const list = jobsByHh.get(key) || [];
        list.push(j);
        jobsByHh.set(key, list);
      }
    }

    const list: WeddingChatThread[] = [];

    for (const hh of households || []) {
      const hhId = String(hh._id);
      const hhReplies = (repliesByHh.get(hhId) || []).sort(
        (a, b) => new Date(b.receivedAt || b.createdAt || 0).getTime() - new Date(a.receivedAt || a.createdAt || 0).getTime()
      );
      const hhJobs = (jobsByHh.get(hhId) || []).sort(
        (a, b) => new Date(b.sentAt || b.createdAt || 0).getTime() - new Date(a.sentAt || a.createdAt || 0).getTime()
      );
      const meta = threadMetaMap[hhId] || {};

      const unreviewed = hhReplies.filter((r) => r.reviewStatus === 'unreviewed' || r.hasUnreviewedReply);
      const latestReply = hhReplies[0];
      const latestJob = hhJobs[0];
      const latestReplyTs = latestReply ? new Date(latestReply.receivedAt || latestReply.createdAt || 0).getTime() : 0;
      const latestJobTs = latestJob ? new Date(latestJob.sentAt || latestJob.createdAt || 0).getTime() : 0;
      const hhInboundTs = hh.lastInboundAt ? new Date(hh.lastInboundAt).getTime() : 0;
      const bestInboundTs = Math.max(latestReplyTs, hhInboundTs);
      const is24hOpen = bestInboundTs >= cutoff24h;
      const hoursLeft24h = is24hOpen
        ? Math.max(1, Math.ceil((bestInboundTs + 24 * 60 * 60 * 1000 - nowMs) / (60 * 60 * 1000)))
        : 0;

      const lastActivityTs = Math.max(
        latestReplyTs,
        latestJobTs,
        new Date(hh.updatedAt || hh.createdAt || 0).getTime()
      );

      let lastSnippet = 'No messages yet';
      if (latestReplyTs >= latestJobTs && latestReply) {
        lastSnippet =
          latestReply.replyType === 'audio'
            ? 'Voice note received — tap to listen on WhatsApp'
            : String(latestReply.textBody || 'Guest replied');
      } else if (latestJob) {
        lastSnippet = String(latestJob.resolvedBody || 'Message sent');
      }

      const salutation = hh.salutation ? `${hh.salutation} ` : '';
      const portalUrl =
        wedding?.subdomainSlug && hh.accessToken
          ? buildWeddingAbsoluteUrl(wedding.subdomainSlug, `g/${hh.accessToken}`, host)
          : '';

      const assignedRoom = roomByHouseholdId.get(hhId) || null;
      const assignedPickup = batchByHouseholdId.get(hhId) || null;
      const needsRoomFlag =
        !assignedRoom &&
        (hh.needsRoom === 'yes' ||
          (hh.needsRoom !== 'own_stay' && hh.needsRoom !== 'not_needed' && hh.guestOrigin !== 'local'));
      const needsPickupFlag = !assignedPickup && hh.needsPickup === 'yes';

      list.push({
        key: `hh:${hhId}`,
        isUnlinked: false,
        householdId: hhId,
        title: `${salutation}${hh.householdName || 'Family'}`.trim(),
        phone: hh.primaryPhoneE164 || '',
        side: hh.side || 'both',
        origin: hh.guestOrigin || 'outstation',
        rsvpStatus: hh.rsvpStatus || 'pending',
        needsRoom: needsRoomFlag,
        needsPickup: needsPickupFlag,
        memberCount: Array.isArray(hh.members) ? hh.members.length : 1,
        inviteCode: hh.familyInviteCode || '',
        portalUrl,
        deskTag: meta.deskTag || hh.chatDeskTag || '',
        resolved: Boolean(meta.resolved ?? hh.chatResolved),
        notes: meta.notes ?? hh.internalNotes ?? '',
        unreadCount: unreviewed.length,
        hasVoiceReply: unreviewed.some((r) => r.replyType === 'audio'),
        hasUnreviewedInboundReply: unreviewed.length > 0,
        latestUnreviewedReplyId: unreviewed[0] ? String(unreviewed[0]._id || unreviewed[0].id) : null,
        needsWeddingTag: hhReplies.some((r) => Boolean(r.needsWeddingTag)),
        is24hOpen,
        hasPastInbound: bestInboundTs > 0,
        hoursLeft24h,
        lastActivityAt: new Date(lastActivityTs || nowMs).toISOString(),
        lastSnippet,
        household: hh,
        room: assignedRoom,
        pickupBatch: assignedPickup,
      });
    }

    // Add unlinked / unlisted sender phone threads
    for (const [phone, uReplies] of unlinkedRepliesByPhone.entries()) {
      const sorted = [...uReplies].sort(
        (a, b) => new Date(b.receivedAt || b.createdAt || 0).getTime() - new Date(a.receivedAt || a.createdAt || 0).getTime()
      );
      const latest = sorted[0];
      const latestTs = new Date(latest.receivedAt || latest.createdAt || 0).getTime();
      const is24hOpen = latestTs >= cutoff24h;
      const unreviewed = sorted.filter((r) => r.reviewStatus === 'unreviewed' || r.hasUnreviewedReply);

      list.push({
        key: `unlinked:${phone}`,
        isUnlinked: true,
        householdId: null,
        title: latest.senderProfileName || phone,
        phone,
        side: 'unlinked',
        origin: 'unknown',
        rsvpStatus: 'unlinked',
        needsRoom: false,
        needsPickup: false,
        memberCount: 1,
        inviteCode: '',
        portalUrl: '',
        deskTag: '',
        resolved: false,
        notes: '',
        unreadCount: Math.max(1, unreviewed.length),
        hasVoiceReply: sorted.some((r) => r.replyType === 'audio'),
        hasUnreviewedInboundReply: unreviewed.length > 0,
        latestUnreviewedReplyId: unreviewed[0] ? String(unreviewed[0]._id || unreviewed[0].id) : null,
        needsWeddingTag: sorted.some((r) => Boolean(r.needsWeddingTag)),
        is24hOpen,
        hasPastInbound: true,
        hoursLeft24h: is24hOpen
          ? Math.max(1, Math.ceil((latestTs + 24 * 60 * 60 * 1000 - nowMs) / (60 * 60 * 1000)))
          : 0,
        lastActivityAt: new Date(latestTs || nowMs).toISOString(),
        lastSnippet:
          latest.replyType === 'audio'
            ? 'Voice note from unlisted number'
            : String(latest.textBody || 'Unlisted guest message'),
      });
    }

    return list.sort((a, b) => {
      if (a.unreadCount !== b.unreadCount) return b.unreadCount - a.unreadCount;
      return new Date(b.lastActivityAt).getTime() - new Date(a.lastActivityAt).getTime();
    });
  }, [households, timelineJobs, timelineReplies, triage, threadMetaMap, roomByHouseholdId, batchByHouseholdId, wedding, host]);

  const getThreadMessages = useCallback(
    (thread: WeddingChatThread | null): WeddingChatMessageItem[] => {
      if (!thread) return [];
      const items: WeddingChatMessageItem[] = [];

      if (thread.householdId) {
        const hhId = thread.householdId;
        for (const j of timelineJobs) {
          if (String(j.householdId || '') !== hhId) continue;
          items.push({
            id: `job:${String(j._id)}`,
            rawId: String(j._id),
            wamid: j.wamid || undefined,
            direction: 'outbound',
            text: String(j.resolvedBody || ''),
            createdAt: j.sentAt || j.createdAt || new Date().toISOString(),
            deliveryStatus: j.deliveryStatus || j.status,
            templateName: j.templateName,
            isScheduled: j.status === 'queued',
            scheduledFor: j.scheduledFor,
            plannerReaction: j.plannerReaction || '',
            quotedText: j.quotedText || undefined,
            quotedSender: j.quotedSender || undefined,
          });
        }
        const meta = threadMetaMap[hhId];
        for (const note of meta?.internalChatNotes || []) {
          items.push({
            id: `note:${note.id}`,
            direction: 'internal',
            text: note.text,
            authorName: note.authorName || 'Planner Desk',
            createdAt: note.createdAt,
          });
        }
      }

      const allReplies = [...timelineReplies, ...(triage?.unlinkedNumbers || [])];
      const seen = new Set<string>();
      for (const r of allReplies) {
        const rid = String(r._id || r.id || '');
        const wKey = r.wamid ? `w:${String(r.wamid)}` : '';
        if ((rid && seen.has(`id:${rid}`)) || (wKey && seen.has(wKey))) continue;
        if (rid) seen.add(`id:${rid}`);
        if (wKey) seen.add(wKey);

        const matchesThread = thread.householdId
          ? String(r.householdId || '') === thread.householdId
          : !r.householdId && String(r.fromPhoneE164 || '') === thread.phone;
        if (!matchesThread) continue;

        items.push({
          id: `reply:${rid || wKey}`,
          rawId: rid || undefined,
          wamid: r.wamid || undefined,
          direction: 'inbound',
          replyType: r.replyType || 'text',
          text:
            r.replyType === 'audio'
              ? `Voice note (${r.voiceMeta?.mimeType || 'WhatsApp audio'})`
              : String(r.textBody || 'Guest replied'),
          authorName: r.senderProfileName || thread.title,
          createdAt: r.receivedAt || r.createdAt || new Date().toISOString(),
          whatsappOpenLink: r.whatsappOpenLink || `https://wa.me/${thread.phone.replace(/\D/g, '')}`,
          replyId: rid,
          reviewStatus: r.reviewStatus,
          needsWeddingTag: Boolean(r.needsWeddingTag),
          plannerReaction: r.plannerReaction || '',
        });
      }

      return items.sort(
        (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
      );
    },
    [timelineJobs, timelineReplies, triage, threadMetaMap]
  );

  const sendMessage = useCallback(
    async (payload: {
      thread: WeddingChatThread;
      text: string;
      isInternalNote?: boolean;
      templateName?: string;
      scheduledFor?: string;
      replyToWamid?: string;
      quotedText?: string;
      quotedSender?: string;
    }) => {
      if (!wedding?._id) return;
      await weddingApiFetch(`/planner/weddings/${encodeURIComponent(wedding._id)}/chats/send`, {
        method: 'POST',
        body: JSON.stringify({
          householdId: payload.thread.householdId || undefined,
          toPhoneE164: payload.thread.phone,
          text: payload.text,
          isInternalNote: Boolean(payload.isInternalNote),
          templateName: payload.templateName || undefined,
          scheduledFor: payload.scheduledFor || undefined,
          replyToWamid: payload.replyToWamid || undefined,
          quotedText: payload.quotedText || undefined,
          quotedSender: payload.quotedSender || undefined,
        }),
      });
      await loadTimeline();
    },
    [wedding?._id, loadTimeline]
  );

  const reactToMessage = useCallback(
    async (targetType: 'inbound' | 'outbound', targetId: string, emoji: string) => {
      if (!wedding?._id || !targetId) return;
      // Optimistic local update for instant WhatsApp feel
      if (targetType === 'inbound') {
        setTimelineReplies((prev) =>
          prev.map((r) => (String(r._id || r.id) === targetId ? { ...r, plannerReaction: emoji } : r))
        );
      } else {
        setTimelineJobs((prev) =>
          prev.map((j) => (String(j._id) === targetId ? { ...j, plannerReaction: emoji } : j))
        );
      }
      await weddingApiFetch(`/planner/weddings/${encodeURIComponent(wedding._id)}/chats/react`, {
        method: 'POST',
        body: JSON.stringify({ targetType, targetId, emoji }),
      });
      await loadTimeline();
    },
    [wedding?._id, loadTimeline]
  );

  const markThreadRead = useCallback(
    async (householdId: string) => {
      if (!wedding?._id || !householdId) return;
      await weddingApiFetch(
        `/planner/weddings/${encodeURIComponent(wedding._id)}/households/${encodeURIComponent(householdId)}/mark-read`,
        { method: 'POST', body: JSON.stringify({}) }
      );
      await Promise.all([loadTimeline(), reload()]);
    },
    [wedding?._id, loadTimeline, reload]
  );

  const updateThreadMeta = useCallback(
    async (householdId: string, patch: { deskTag?: string; resolved?: boolean; notes?: string }) => {
      if (!wedding?._id) return;
      await weddingApiFetch(
        `/planner/weddings/${encodeURIComponent(wedding._id)}/households/${encodeURIComponent(householdId)}/chat-meta`,
        {
          method: 'PATCH',
          body: JSON.stringify(patch),
        }
      );
      await loadTimeline();
      await reload();
    },
    [wedding?._id, loadTimeline, reload]
  );

  const applyRsvpStatus = useCallback(
    async (thread: WeddingChatThread, mode: 'attending' | 'maybe' | 'declined', replyId?: string | null) => {
      if (!wedding?._id || !thread.householdId) return;
      if (replyId) {
        await weddingApiFetch(
          `/planner/weddings/${encodeURIComponent(wedding._id)}/replies/${encodeURIComponent(replyId)}/apply`,
          {
            method: 'POST',
            body: JSON.stringify({
              householdId: thread.householdId,
              mode: mode === 'maybe' ? 'attending' : mode,
            }),
          }
        );
      }
      if (!replyId || mode === 'maybe') {
        const rsvpStatus = mode === 'attending' ? 'confirmed' : mode === 'maybe' ? 'maybe' : 'declined';
        await weddingApiFetch(
          `/planner/weddings/${encodeURIComponent(wedding._id)}/households/${encodeURIComponent(thread.householdId)}`,
          {
            method: 'PATCH',
            body: JSON.stringify({ rsvpStatus }),
          }
        );
      }
      await Promise.all([loadTimeline(), reload()]);
    },
    [wedding?._id, loadTimeline, reload]
  );

  const linkOrCreateHousehold = useCallback(
    async (payload: {
      mode: 'link' | 'create';
      fromPhoneE164: string;
      householdId?: string;
      householdName?: string;
      memberName?: string;
      side?: string;
      guestOrigin?: string;
    }) => {
      if (!wedding?._id) return null;
      const res = await weddingApiFetch(
        `/planner/weddings/${encodeURIComponent(wedding._id)}/replies/link-household`,
        {
          method: 'POST',
          body: JSON.stringify(payload),
        }
      );
      await Promise.all([loadTimeline(), reload()]);
      return res?.household || null;
    },
    [wedding?._id, loadTimeline, reload]
  );

  return {
    wedding,
    households,
    templates,
    wabaConfig,
    loading: loading || timelineLoading,
    threads,
    getThreadMessages,
    sendMessage,
    reactToMessage,
    markThreadRead,
    updateThreadMeta,
    applyRsvpStatus,
    linkOrCreateHousehold,
    refresh: async () => {
      await Promise.all([reload(), loadTimeline()]);
    },
  };
}
