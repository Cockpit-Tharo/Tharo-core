'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { weddingApiFetch } from '@/weds/lib/apiClient';
import { buildWeddingAbsoluteUrl } from '@/weds/lib/routing';
import {
  useActiveWeddingBundle,
  WEDDING_ACTIVE_CHANGED_EVENT,
} from '../planner/weddingTopBarShared';

export type WeddingChatQueueTab = 'all' | 'unread' | 'unlinked' | 'resolved';

export interface WeddingChatOcrSummary {
  status?: 'auto_applied' | 'needs_review' | 'ignored' | 'failed' | string;
  classification?: 'travel_ticket' | 'id_doc' | 'other' | string;
  confidence?: number;
  summaryText?: string;
  reviewItemId?: string;
}

export interface WeddingChatMessageItem {
  id: string;
  rawId?: string;
  wamid?: string;
  direction: 'inbound' | 'outbound' | 'internal';
  replyType?: 'text' | 'audio' | 'image' | 'document' | 'reaction' | 'other';
  ocrSummary?: WeddingChatOcrSummary;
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
  pipoChatMode: 'pipo' | 'human';
  pipoHandedOffReason?: string | null;
  pipoHandedOffAt?: string | null;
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

export function formatChatClock(iso?: string, venueTimezone = 'Asia/Kolkata'): string {
  if (!iso) return '';
  try {
    return new Date(iso).toLocaleTimeString('en-IN', {
      timeZone: venueTimezone,
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    });
  } catch {
    return '';
  }
}

export function formatChatDayChip(iso?: string, venueTimezone = 'Asia/Kolkata'): string {
  if (!iso) return 'Recent';
  try {
    const fmt = (d: Date) =>
      new Intl.DateTimeFormat('en-CA', {
        timeZone: venueTimezone,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
      }).format(d);
    const dKey = fmt(new Date(iso));
    const todayKey = fmt(new Date());
    if (dKey === todayKey) return 'Today';
    const yestKey = fmt(new Date(Date.now() - 86400000));
    if (dKey === yestKey) return 'Yesterday';
    return new Date(iso).toLocaleDateString('en-IN', {
      timeZone: venueTimezone,
      day: 'numeric',
      month: 'short',
    });
  } catch {
    return 'Recent';
  }
}

export function useWeddingChats(controlledWeddingSlug?: string | null) {
  const bundle = useActiveWeddingBundle();
  const {
    wedding,
    households,
    rooms,
    triage,
    ceremonies,
    batches,
    wabaConfig,
    templates,
    chatTimeline,
    loading,
    reload,
    silentReload,
  } = bundle;

  const [optimisticReactions, setOptimisticReactions] = useState<Record<string, string>>({});
  const [availableWeddings, setAvailableWeddings] = useState<any[]>([]);

  useEffect(() => {
    let active = true;
    void weddingApiFetch('/planner/weddings')
      .then((res) => {
        if (!active) return;
        const list = Array.isArray(res?.weddings) ? res.weddings : [];
        const demo = res?.demoWedding ? [res.demoWedding] : [];
        setAvailableWeddings([...list, ...demo]);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [wedding?._id]);

  useEffect(() => {
    if (!controlledWeddingSlug || typeof window === 'undefined') return;
    const match = availableWeddings.find(
      (w) => String(w?.subdomainSlug || '').toLowerCase() === controlledWeddingSlug.toLowerCase()
    );
    if (!match?._id) return;
    const targetId = String(match._id);
    if (String(wedding?._id || '') !== targetId) {
      window.localStorage.setItem('tharo_wedding_active_id', targetId);
      window.dispatchEvent(new Event(WEDDING_ACTIVE_CHANGED_EVENT));
    }
  }, [controlledWeddingSlug, availableWeddings, wedding?._id]);

  const timelineJobs = chatTimeline?.outboundMessages || [];
  const timelineReplies = chatTimeline?.inboundMessages || [];
  const threadMetaMap: Record<
    string,
    {
      deskTag?: string;
      resolved?: boolean;
      notes?: string;
      pipoChatMode?: 'pipo' | 'human';
      pipoHandedOffReason?: string;
      pipoHandedOffAt?: string;
      internalChatNotes?: Array<{ id: string; text: string; authorName?: string; createdAt: string }>;
    }
  > = chatTimeline?.threadMeta && typeof chatTimeline.threadMeta === 'object' ? chatTimeline.threadMeta : {};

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
            : latestReply.replyType === 'image' || latestReply.replyType === 'document'
            ? String(latestReply.ocrSummary?.summaryText || latestReply.textBody || 'Document received')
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
        pipoChatMode: ((meta.pipoChatMode || hh.pipoChatMode) === 'human' ? 'human' : 'pipo') as 'pipo' | 'human',
        pipoHandedOffReason: meta.pipoHandedOffReason || hh.pipoHandedOffReason || null,
        pipoHandedOffAt: meta.pipoHandedOffAt || hh.pipoHandedOffAt || null,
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
      const isUnlinkedResolved =
        sorted.length > 0 &&
        sorted.every((r) => r.reviewStatus === 'dismissed' && r.isUnlinkedNumber === false);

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
        resolved: isUnlinkedResolved,
        notes: '',
        pipoChatMode: 'human',
        pipoHandedOffReason: 'Unlisted sender number',
        pipoHandedOffAt: null,
        unreadCount: unreviewed.length,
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
            : latest.replyType === 'image' || latest.replyType === 'document'
            ? String(latest.ocrSummary?.summaryText || latest.textBody || 'Document from unlisted number')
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
          const rawId = String(j._id);
          const optKey = `outbound:${rawId}`;
          items.push({
            id: `job:${rawId}`,
            rawId,
            wamid: j.wamid || undefined,
            direction: 'outbound',
            text: String(j.resolvedBody || ''),
            createdAt: j.sentAt || j.createdAt || new Date().toISOString(),
            deliveryStatus: j.deliveryStatus || j.status,
            templateName: j.templateName,
            isScheduled: j.status === 'queued',
            scheduledFor: j.scheduledFor,
            plannerReaction: optimisticReactions[optKey] !== undefined ? optimisticReactions[optKey] : j.plannerReaction || '',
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

        const optKey = rid ? `inbound:${rid}` : '';
        items.push({
          id: `reply:${rid || wKey}`,
          rawId: rid || undefined,
          wamid: r.wamid || undefined,
          direction: 'inbound',
          replyType: r.replyType || 'text',
          ocrSummary: r.ocrSummary || undefined,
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
          plannerReaction:
            optKey && optimisticReactions[optKey] !== undefined ? optimisticReactions[optKey] : r.plannerReaction || '',
        });
      }

      return items.sort(
        (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
      );
    },
    [timelineJobs, timelineReplies, triage, threadMetaMap, optimisticReactions]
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
      await silentReload();
    },
    [wedding?._id, silentReload]
  );

  const reactToMessage = useCallback(
    async (targetType: 'inbound' | 'outbound', targetId: string, emoji: string) => {
      if (!wedding?._id || !targetId) return;
      setOptimisticReactions((prev) => ({ ...prev, [`${targetType}:${targetId}`]: emoji }));
      await weddingApiFetch(`/planner/weddings/${encodeURIComponent(wedding._id)}/chats/react`, {
        method: 'POST',
        body: JSON.stringify({ targetType, targetId, emoji }),
      });
      await silentReload();
    },
    [wedding?._id, silentReload]
  );

  const markThreadRead = useCallback(
    async (householdId: string) => {
      if (!wedding?._id || !householdId) return;
      await weddingApiFetch(
        `/planner/weddings/${encodeURIComponent(wedding._id)}/households/${encodeURIComponent(householdId)}/mark-read`,
        { method: 'POST', body: JSON.stringify({}) }
      );
      await silentReload();
    },
    [wedding?._id, silentReload]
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
      await silentReload();
    },
    [wedding?._id, silentReload]
  );

  const setHouseholdPipoMode = useCallback(
    async (householdId: string, mode: 'pipo' | 'human', reason?: string) => {
      if (!wedding?._id || !householdId) return;
      await weddingApiFetch(
        `/planner/weddings/${encodeURIComponent(wedding._id)}/households/${encodeURIComponent(householdId)}/pipo-mode`,
        {
          method: 'PATCH',
          body: JSON.stringify({ mode, ...(reason ? { reason } : {}) }),
        }
      );
      await silentReload();
    },
    [wedding?._id, silentReload]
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
      await silentReload();
    },
    [wedding?._id, silentReload]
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
      await silentReload();
      return res?.household || null;
    },
    [wedding?._id, silentReload]
  );

  const actOnUnlinkedThread = useCallback(
    async (fromPhoneE164: string, action: 'mark_read' | 'resolve') => {
      if (!wedding?._id || !fromPhoneE164) return;
      await weddingApiFetch(
        `/planner/weddings/${encodeURIComponent(wedding._id)}/replies/unlinked-action`,
        {
          method: 'POST',
          body: JSON.stringify({ fromPhoneE164, action }),
        }
      );
      await silentReload();
    },
    [wedding?._id, silentReload]
  );

  const assignThreadToWedding = useCallback(
    async (fromPhoneE164: string, targetWeddingId: string) => {
      if (!wedding?._id || !fromPhoneE164 || !targetWeddingId) return;
      await weddingApiFetch(
        `/planner/weddings/${encodeURIComponent(wedding._id)}/replies/assign-wedding`,
        {
          method: 'POST',
          body: JSON.stringify({ fromPhoneE164, targetWeddingId }),
        }
      );
      await silentReload();
    },
    [wedding?._id, silentReload]
  );

  return {
    wedding,
    households,
    ceremonies: ceremonies || [],
    availableWeddings,
    templates,
    wabaConfig,
    loading,
    threads,
    getThreadMessages,
    sendMessage,
    reactToMessage,
    markThreadRead,
    updateThreadMeta,
    setHouseholdPipoMode,
    applyRsvpStatus,
    linkOrCreateHousehold,
    actOnUnlinkedThread,
    assignThreadToWedding,
    refresh: async () => {
      await reload();
    },
  };
}
