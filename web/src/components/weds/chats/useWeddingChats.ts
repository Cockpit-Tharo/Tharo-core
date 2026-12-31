'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { weddingApiFetch } from '@/weds/lib/apiClient';
import { buildWeddingAbsoluteUrl } from '@/weds/lib/routing';
import { doesHouseholdNeedRoom } from '../shared/weddingStatusCanonical';
import {
  useActiveWeddingBundle,
  WEDDING_ACTIVE_CHANGED_EVENT,
} from '../planner/weddingTopBarShared';

export type WeddingChatQueueTab = 'all' | 'unread' | 'pending';

export interface WeddingChatOcrSummary {
  status?: 'auto_applied' | 'needs_review' | 'ignored' | 'failed' | string;
  classification?: 'travel_ticket' | 'id_doc' | 'other' | string;
  confidence?: number;
  summaryText?: string;
  reviewItemId?: string;
}

export interface WeddingChatMediaMeta {
  mediaId?: string;
  mimeType?: string;
  fileName?: string;
  expiresAt?: string;
}

export interface WeddingChatMessageItem {
  id: string;
  rawId?: string;
  clientMessageId?: string;
  wamid?: string;
  direction: 'inbound' | 'outbound' | 'internal';
  replyType?: 'text' | 'audio' | 'image' | 'video' | 'document' | 'reaction' | 'other';
  ocrSummary?: WeddingChatOcrSummary;
  mediaMeta?: WeddingChatMediaMeta;
  mediaProxyUrl?: string;
  mediaDownloadUrl?: string;
  mediaExpired?: boolean;
  text: string;
  authorName?: string;
  createdAt: string;
  deliveryStatus?: string;
  lastError?: string;
  isDemoSimulated?: boolean;
  pricingCategory?: string;
  templateCategory?: string;
  templateName?: string;
  isScheduled?: boolean;
  scheduledFor?: string;
  whatsappOpenLink?: string;
  replyId?: string;
  reviewStatus?: string;
  needsWeddingTag?: boolean;
  plannerReaction?: string;
  guestReaction?: string;
  replyToWamid?: string;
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
  chatPinned?: boolean;
  chatSnoozedUntil?: string | null;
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
  lastMessageDirection?: 'inbound' | 'outbound' | 'internal';
  lastMessageDeliveryStatus?: string;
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
    reloadChatTimeline,
  } = bundle;

  const [optimisticReactions, setOptimisticReactions] = useState<Record<string, string>>({});
  const [optimisticRsvpByHh, setOptimisticRsvpByHh] = useState<Record<string, 'confirmed' | 'pending' | 'declined'>>({});
  const [optimisticMessages, setOptimisticMessages] = useState<Record<string, WeddingChatMessageItem[]>>({});
  const [snippets, setSnippets] = useState<
    Array<{ _id: string; title: string; shortcut: string; body: string; category?: string }>
  >([]);
  const [localPinnedKeys, setLocalPinnedKeys] = useState<Record<string, boolean>>(() => {
    if (typeof window === 'undefined') return {};
    try {
      const raw = window.localStorage.getItem('tharo_wed_pinned_chats');
      return raw ? JSON.parse(raw) : {};
    } catch {
      return {};
    }
  });
  const [availableWeddings, setAvailableWeddings] = useState<any[]>([]);

  const toggleLocalPin = useCallback((threadKey: string) => {
    setLocalPinnedKeys((prev) => {
      const next = { ...prev, [threadKey]: !prev[threadKey] };
      if (!next[threadKey]) delete next[threadKey];
      try {
        window.localStorage.setItem('tharo_wed_pinned_chats', JSON.stringify(next));
      } catch {
        // Ignore storage quota errors
      }
      return next;
    });
  }, []);

  useEffect(() => {
    let active = true;
    if (!wedding?._id) {
      setSnippets([]);
      return;
    }
    void weddingApiFetch(`/planner/weddings/${encodeURIComponent(wedding._id)}/chats/snippets`)
      .then((res) => {
        if (!active) return;
        setSnippets(Array.isArray(res?.snippets) ? res.snippets : []);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [wedding?._id]);

  // Listen to SSE chat events for instant optimistic reconciliation via clientMessageId / wamid
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onChatSse = (evt: Event) => {
      const detail = (evt as CustomEvent)?.detail;
      const data = detail?.payload?.data || detail?.payload || {};
      const cid = data?.clientMessageId;
      const wamid = data?.wamid;
      if (!cid && !wamid) return;
      setOptimisticMessages((prev) => {
        let changed = false;
        const next: Record<string, WeddingChatMessageItem[]> = {};
        for (const [key, list] of Object.entries(prev)) {
          const filtered = list.filter((m) => {
            const matchCid = Boolean(cid && m.clientMessageId === cid);
            const matchWamid = Boolean(wamid && m.wamid === wamid);
            if (matchCid || matchWamid) {
              changed = true;
              return false;
            }
            return true;
          });
          if (filtered.length > 0) next[key] = filtered;
        }
        return changed ? next : prev;
      });
    };
    window.addEventListener('tharo:wedding-chat-sse', onChatSse);
    return () => window.removeEventListener('tharo:wedding-chat-sse', onChatSse);
  }, []);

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
      chatPinned?: boolean;
      chatSnoozedUntil?: string | null;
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

      const unreviewed = hhReplies.filter(
        (r) =>
          r.reviewStatus === 'unreviewed' ||
          r.reviewStatus === 'new' ||
          r.reviewStatus === 'needs_follow_up' ||
          r.hasUnreviewedReply
      );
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

      // Never fall back to nowMs so newly created empty households don't jump above active chats
      const lastActivityTs = Math.max(
        latestReplyTs,
        latestJobTs,
        new Date(hh.updatedAt || hh.createdAt || 0).getTime()
      );

      let lastSnippet = 'No messages yet';
      let lastMessageDirection: 'inbound' | 'outbound' | undefined = undefined;
      let lastMessageDeliveryStatus: string | undefined = undefined;
      if (latestReplyTs >= latestJobTs && latestReply) {
        lastMessageDirection = 'inbound';
        lastSnippet =
          latestReply.replyType === 'audio'
            ? 'Voice note received — tap to listen on WhatsApp'
            : latestReply.replyType === 'image' || latestReply.replyType === 'document'
            ? String(latestReply.ocrSummary?.summaryText || latestReply.textBody || 'Document received')
            : String(latestReply.textBody || 'Guest replied');
      } else if (latestJob) {
        lastMessageDirection = 'outbound';
        lastMessageDeliveryStatus = latestJob.deliveryStatus || latestJob.status;
        lastSnippet = String(latestJob.resolvedBody || 'Message sent');
      }

      const salutation = hh.salutation ? `${hh.salutation} ` : '';
      const portalUrl =
        wedding?.subdomainSlug && hh.accessToken
          ? buildWeddingAbsoluteUrl(wedding.subdomainSlug, `g/${hh.accessToken}`, host)
          : '';

      const assignedRoom = roomByHouseholdId.get(hhId) || null;
      const assignedPickup = batchByHouseholdId.get(hhId) || null;
      const needsRoomFlag = !assignedRoom && doesHouseholdNeedRoom(hh);
      const needsPickupFlag = !assignedPickup && hh.needsPickup === 'yes';
      const threadKey = `hh:${hhId}`;
      const isPinned = Boolean(meta.chatPinned ?? hh.chatPinned ?? localPinnedKeys[threadKey]);

      list.push({
        key: threadKey,
        isUnlinked: false,
        householdId: hhId,
        title: `${salutation}${hh.householdName || 'Family'}`.trim(),
        phone: hh.primaryPhoneE164 || '',
        side: hh.side || 'both',
        origin: hh.guestOrigin || 'outstation',
        rsvpStatus: optimisticRsvpByHh[hhId] || hh.rsvpStatus || 'pending',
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
        chatPinned: isPinned,
        chatSnoozedUntil: (meta as any).chatSnoozedUntil || hh.chatSnoozedUntil || null,
        unreadCount: unreviewed.length,
        hasVoiceReply: hhReplies.some((r) => r.replyType === 'audio'),
        hasUnreviewedInboundReply: unreviewed.length > 0,
        latestUnreviewedReplyId: unreviewed[0] ? String(unreviewed[0]._id || unreviewed[0].id) : null,
        needsWeddingTag: hhReplies.some((r) => Boolean(r.needsWeddingTag)),
        is24hOpen,
        hasPastInbound: bestInboundTs > 0,
        hoursLeft24h,
        lastActivityAt: lastActivityTs > 0 ? new Date(lastActivityTs).toISOString() : '',
        lastSnippet,
        lastMessageDirection,
        lastMessageDeliveryStatus,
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
      const unreviewed = sorted.filter(
        (r) =>
          r.reviewStatus === 'unreviewed' ||
          r.reviewStatus === 'new' ||
          r.reviewStatus === 'needs_follow_up' ||
          r.hasUnreviewedReply
      );
      const isUnlinkedResolved =
        sorted.length > 0 &&
        sorted.every((r) => r.reviewStatus === 'dismissed' && r.isUnlinkedNumber === false);
      const threadKey = `unlinked:${phone}`;

      list.push({
        key: threadKey,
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
        chatPinned: Boolean(localPinnedKeys[threadKey]),
        chatSnoozedUntil: null,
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
        lastActivityAt: latestTs > 0 ? new Date(latestTs).toISOString() : '',
        lastSnippet:
          latest.replyType === 'audio'
            ? 'Voice message from unlisted number'
            : latest.replyType === 'video'
            ? String(latest.textBody || 'Video attachment')
            : latest.replyType === 'image' || latest.replyType === 'document'
            ? String(latest.ocrSummary?.summaryText || latest.textBody || 'Document from unlisted number')
            : String(latest.textBody || 'Unlisted guest message'),
        lastMessageDirection: 'inbound',
      });
    }

    return list.sort((a, b) => {
      if (Boolean(a.chatPinned) !== Boolean(b.chatPinned)) return a.chatPinned ? -1 : 1;
      if (a.unreadCount !== b.unreadCount) return b.unreadCount - a.unreadCount;
      const aTs = a.lastActivityAt ? new Date(a.lastActivityAt).getTime() : 0;
      const bTs = b.lastActivityAt ? new Date(b.lastActivityAt).getTime() : 0;
      return bTs - aTs;
    });
  }, [households, timelineJobs, timelineReplies, triage, threadMetaMap, roomByHouseholdId, batchByHouseholdId, wedding, host, localPinnedKeys, optimisticRsvpByHh]);

  const getThreadMessages = useCallback(
    (thread: WeddingChatThread | null): WeddingChatMessageItem[] => {
      if (!thread) return [];
      const items: WeddingChatMessageItem[] = [];
      const wamidIndex = new Map<string, { text: string; sender: string }>();

      if (thread.householdId) {
        const hhId = thread.householdId;
        for (const j of timelineJobs) {
          if (String(j.householdId || '') !== hhId) continue;
          const rawId = String(j._id);
          const optKey = `outbound:${rawId}`;
          const textVal = String(j.resolvedBody || '');
          if (j.wamid) wamidIndex.set(String(j.wamid), { text: textVal, sender: 'You' });
          items.push({
            id: `job:${rawId}`,
            rawId,
            clientMessageId: j.clientMessageId || undefined,
            wamid: j.wamid || undefined,
            direction: 'outbound',
            text: textVal,
            createdAt: j.sentAt || j.createdAt || new Date().toISOString(),
            deliveryStatus: j.deliveryStatus || j.status,
            lastError: j.lastError || undefined,
            isDemoSimulated: Boolean(j.isDemoSimulated),
            pricingCategory: j.pricingCategory || undefined,
            templateCategory: j.templateCategory || undefined,
            templateName: j.templateName,
            isScheduled: j.status === 'queued',
            scheduledFor: j.scheduledFor,
            plannerReaction: optimisticReactions[optKey] !== undefined ? optimisticReactions[optKey] : j.plannerReaction || '',
            guestReaction: j.guestReaction || undefined,
            replyToWamid: j.replyToWamid || undefined,
            quotedText: j.quotedText || undefined,
            quotedSender: j.quotedSender || undefined,
          });
        }
        const meta = threadMetaMap[hhId];
        for (const note of meta?.internalChatNotes || []) {
          items.push({
            id: `note:${note.id}`,
            rawId: note.id,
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

        const textVal =
          r.replyType === 'audio'
            ? 'Voice message'
            : String(r.textBody || 'Guest replied');
        if (r.wamid) {
          wamidIndex.set(String(r.wamid), {
            text: textVal,
            sender: r.senderProfileName || thread.title,
          });
        }

        const optKey = rid ? `inbound:${rid}` : '';
        const quotedMatch = r.contextWamid ? wamidIndex.get(String(r.contextWamid)) : undefined;
        const apiBase = (process.env.NEXT_PUBLIC_API_URL || '').trim().replace(/\/+$/, '');
        const hasMediaId = Boolean(r.mediaMeta?.mediaId && wedding?._id && rid);
        const mediaProxyUrl = hasMediaId
          ? `${apiBase}/api/wedding/planner/weddings/${encodeURIComponent(String(wedding._id))}/replies/${encodeURIComponent(rid)}/media`
          : undefined;
        const mediaDownloadUrl = mediaProxyUrl ? `${mediaProxyUrl}?download=1` : undefined;
        const expiresAtIso = r.mediaMeta?.expiresAt ? String(r.mediaMeta.expiresAt) : undefined;
        const mediaExpired = Boolean(
          expiresAtIso && new Date(expiresAtIso).getTime() < Date.now()
        );
        items.push({
          id: `reply:${rid || wKey}`,
          rawId: rid || undefined,
          wamid: r.wamid || undefined,
          direction: 'inbound',
          replyType: r.replyType || 'text',
          ocrSummary: r.ocrSummary || undefined,
          mediaMeta: r.mediaMeta || undefined,
          mediaProxyUrl,
          mediaDownloadUrl,
          mediaExpired,
          text: textVal,
          authorName: r.senderProfileName || thread.title,
          createdAt: r.receivedAt || r.createdAt || new Date().toISOString(),
          replyId: rid,
          reviewStatus: r.reviewStatus,
          needsWeddingTag: Boolean(r.needsWeddingTag),
          plannerReaction:
            optKey && optimisticReactions[optKey] !== undefined ? optimisticReactions[optKey] : r.plannerReaction || '',
          guestReaction: r.guestReaction || undefined,
          replyToWamid: r.contextWamid || undefined,
          quotedText: quotedMatch?.text,
          quotedSender: quotedMatch?.sender,
        });
      }

      // Second pass in case an inbound reply arrived before its referenced outbound job in array order
      for (const item of items) {
        if (item.direction === 'inbound' && item.replyToWamid && !item.quotedText) {
          const match = wamidIndex.get(item.replyToWamid);
          if (match) {
            item.quotedText = match.text;
            item.quotedSender = match.sender;
          }
        }
      }

      // Merge optimistic messages, deduplicating against synced server jobs
      const optList = optimisticMessages[thread.key] || [];
      for (const opt of optList) {
        const alreadySynced = items.some(
          (real) =>
            (opt.clientMessageId && real.clientMessageId === opt.clientMessageId) ||
            (opt.wamid && real.wamid === opt.wamid) ||
            (real.direction === opt.direction &&
              real.text === opt.text &&
              Math.abs(new Date(real.createdAt).getTime() - new Date(opt.createdAt).getTime()) < 15000)
        );
        if (!alreadySynced) items.push(opt);
      }

      return items.sort(
        (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
      );
    },
    [wedding?._id, timelineJobs, timelineReplies, triage, threadMetaMap, optimisticReactions, optimisticMessages]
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
      if (!wedding?._id) throw new Error('Select a wedding workspace first.');
      const clientMessageId = `temp_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      const optimisticItem: WeddingChatMessageItem = {
        id: clientMessageId,
        clientMessageId,
        direction: payload.isInternalNote ? 'internal' : 'outbound',
        text: payload.text,
        authorName: payload.isInternalNote ? 'You' : undefined,
        createdAt: new Date().toISOString(),
        deliveryStatus: 'pending',
        templateName: payload.templateName,
        isScheduled: Boolean(payload.scheduledFor),
        scheduledFor: payload.scheduledFor,
        replyToWamid: payload.replyToWamid,
        quotedText: payload.quotedText,
        quotedSender: payload.quotedSender,
      };

      setOptimisticMessages((prev) => ({
        ...prev,
        [payload.thread.key]: [...(prev[payload.thread.key] || []), optimisticItem],
      }));

      try {
        const res = await weddingApiFetch(
          `/planner/weddings/${encodeURIComponent(wedding._id)}/chats/send`,
          {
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
              clientMessageId,
            }),
          }
        );

        if (res && res.success === false) {
          const errMsg = String(res.error || res.message || 'WhatsApp failed to deliver message.');
          setOptimisticMessages((prev) => ({
            ...prev,
            [payload.thread.key]: (prev[payload.thread.key] || []).map((m) =>
              m.id === clientMessageId
                ? { ...m, deliveryStatus: 'failed', lastError: errMsg }
                : m
            ),
          }));
          throw new Error(errMsg);
        }

        await reloadChatTimeline();
        setOptimisticMessages((prev) => ({
          ...prev,
          [payload.thread.key]: (prev[payload.thread.key] || []).filter(
            (m) => m.id !== clientMessageId
          ),
        }));
      } catch (err: any) {
        const errMsg = String(err?.message || 'Could not send message.');
        setOptimisticMessages((prev) => ({
          ...prev,
          [payload.thread.key]: (prev[payload.thread.key] || []).map((m) =>
            m.id === clientMessageId
              ? { ...m, deliveryStatus: 'failed', lastError: errMsg }
              : m
          ),
        }));
        throw err instanceof Error ? err : new Error(errMsg);
      }
    },
    [wedding?._id, reloadChatTimeline]
  );

  const retryMessage = useCallback(
    async (thread: WeddingChatThread, failedMsg: WeddingChatMessageItem) => {
      if (failedMsg.rawId) {
        // Delete server failed row cleanly if retrying a persisted failed job
        await weddingApiFetch(
          `/planner/weddings/${encodeURIComponent(wedding!._id)}/chats/remove-item`,
          {
            method: 'POST',
            body: JSON.stringify({ itemType: 'outbound', itemId: failedMsg.rawId }),
          }
        ).catch(() => null);
      }
      if (failedMsg.clientMessageId) {
        setOptimisticMessages((prev) => ({
          ...prev,
          [thread.key]: (prev[thread.key] || []).filter(
            (m) => m.clientMessageId !== failedMsg.clientMessageId && m.id !== failedMsg.id
          ),
        }));
      }
      await sendMessage({
        thread,
        text: failedMsg.text,
        isInternalNote: failedMsg.direction === 'internal',
        templateName: failedMsg.templateName,
        replyToWamid: failedMsg.replyToWamid,
        quotedText: failedMsg.quotedText,
        quotedSender: failedMsg.quotedSender,
      });
    },
    [sendMessage, wedding]
  );

  const reactToMessage = useCallback(
    async (targetType: 'inbound' | 'outbound', targetId: string, emoji: string) => {
      if (!wedding?._id || !targetId) return;
      const optKey = `${targetType}:${targetId}`;
      let prevEmoji: string | undefined;
      setOptimisticReactions((prev) => {
        prevEmoji = prev[optKey];
        return { ...prev, [optKey]: emoji };
      });
      try {
        await weddingApiFetch(`/planner/weddings/${encodeURIComponent(wedding._id)}/chats/react`, {
          method: 'POST',
          body: JSON.stringify({ targetType, targetId, emoji }),
        });
        await reloadChatTimeline();
      } catch (err) {
        // Rollback optimistic reaction cleanly on error
        setOptimisticReactions((prev) => {
          const next = { ...prev };
          if (prevEmoji === undefined) delete next[optKey];
          else next[optKey] = prevEmoji;
          return next;
        });
        throw err;
      }
    },
    [wedding?._id, reloadChatTimeline]
  );

  const markThreadRead = useCallback(
    async (householdId: string) => {
      if (!wedding?._id || !householdId) return;
      await weddingApiFetch(
        `/planner/weddings/${encodeURIComponent(wedding._id)}/households/${encodeURIComponent(householdId)}/mark-read`,
        { method: 'POST', body: JSON.stringify({}) }
      );
      await reloadChatTimeline();
    },
    [wedding?._id, reloadChatTimeline]
  );

  const markThreadUnread = useCallback(
    async (householdId: string) => {
      if (!wedding?._id || !householdId) return;
      await weddingApiFetch(
        `/planner/weddings/${encodeURIComponent(wedding._id)}/households/${encodeURIComponent(householdId)}/mark-unread`,
        { method: 'POST', body: JSON.stringify({}) }
      );
      await reloadChatTimeline();
    },
    [wedding?._id, reloadChatTimeline]
  );

  const updateThreadMeta = useCallback(
    async (
      householdId: string,
      patch: {
        deskTag?: string;
        resolved?: boolean;
        notes?: string;
        chatPinned?: boolean;
        chatSnoozedUntil?: string | null;
      }
    ) => {
      if (!wedding?._id) return;
      await weddingApiFetch(
        `/planner/weddings/${encodeURIComponent(wedding._id)}/households/${encodeURIComponent(householdId)}/chat-meta`,
        {
          method: 'PATCH',
          body: JSON.stringify(patch),
        }
      );
      await reloadChatTimeline();
    },
    [wedding?._id, reloadChatTimeline]
  );

  const pinThread = useCallback(
    async (thread: WeddingChatThread, nextPinned: boolean) => {
      if (thread.householdId && !thread.isUnlinked) {
        await updateThreadMeta(thread.householdId, { chatPinned: nextPinned });
      } else {
        toggleLocalPin(thread.key);
      }
    },
    [updateThreadMeta, toggleLocalPin]
  );

  const snoozeThread = useCallback(
    async (householdId: string, snoozedUntilIso: string | null) => {
      await updateThreadMeta(householdId, { chatSnoozedUntil: snoozedUntilIso });
    },
    [updateThreadMeta]
  );

  const requestAiDraft = useCallback(
    async (payload: {
      familyName: string;
      draftText?: string;
      recentMessages?: Array<{ direction: 'inbound' | 'outbound' | 'internal'; text: string }>;
      mode: 'polish' | 'warm' | 'concise' | 'hindi_hinglish' | 'magic_reply';
    }): Promise<string> => {
      if (!wedding?._id) throw new Error('Select a wedding workspace first.');
      const res = await weddingApiFetch(
        `/planner/weddings/${encodeURIComponent(wedding._id)}/chats/ai-draft`,
        {
          method: 'POST',
          body: JSON.stringify(payload),
        }
      );
      return String(res?.suggestion || '');
    },
    [wedding?._id]
  );

  const listScheduledMessages = useCallback(
    async (householdId?: string) => {
      if (!wedding?._id) return [];
      const q = householdId ? `?householdId=${encodeURIComponent(householdId)}` : '';
      const res = await weddingApiFetch(
        `/planner/weddings/${encodeURIComponent(wedding._id)}/chats/scheduled${q}`
      );
      return Array.isArray(res?.scheduledMessages) ? res.scheduledMessages : [];
    },
    [wedding?._id]
  );

  const cancelScheduledMessage = useCallback(
    async (jobId: string) => {
      if (!wedding?._id || !jobId) return;
      await weddingApiFetch(
        `/planner/weddings/${encodeURIComponent(wedding._id)}/chats/scheduled/${encodeURIComponent(jobId)}`,
        { method: 'DELETE' }
      );
      await reloadChatTimeline();
    },
    [wedding?._id, reloadChatTimeline]
  );

  const forwardMessage = useCallback(
    async (payload: { sourceText: string; targetHouseholdId?: string; targetPhoneE164?: string }) => {
      if (!wedding?._id) throw new Error('Select a wedding workspace first.');
      await weddingApiFetch(
        `/planner/weddings/${encodeURIComponent(wedding._id)}/chats/forward`,
        {
          method: 'POST',
          body: JSON.stringify(payload),
        }
      );
      await reloadChatTimeline();
    },
    [wedding?._id, reloadChatTimeline]
  );

  const removeChatItem = useCallback(
    async (payload: {
      itemType: 'internal_note' | 'outbound' | 'inbound';
      itemId: string;
      householdId?: string;
    }): Promise<{ mode: 'deleted' | 'hidden_in_crm' }> => {
      if (!wedding?._id) throw new Error('Select a wedding workspace first.');
      const res = await weddingApiFetch(
        `/planner/weddings/${encodeURIComponent(wedding._id)}/chats/remove-item`,
        {
          method: 'POST',
          body: JSON.stringify(payload),
        }
      );
      await reloadChatTimeline();
      return { mode: res?.mode === 'deleted' ? 'deleted' : 'hidden_in_crm' };
    },
    [wedding?._id, reloadChatTimeline]
  );

  const createSnippet = useCallback(
    async (payload: { title: string; shortcut: string; body: string }) => {
      if (!wedding?._id) return;
      const res = await weddingApiFetch(
        `/planner/weddings/${encodeURIComponent(wedding._id)}/chats/snippets`,
        {
          method: 'POST',
          body: JSON.stringify(payload),
        }
      );
      if (res?.snippet) {
        setSnippets((prev) => {
          const filtered = prev.filter((s) => s._id !== res.snippet._id && s.shortcut !== res.snippet.shortcut);
          return [...filtered, res.snippet].sort((a, b) => a.title.localeCompare(b.title));
        });
      }
    },
    [wedding?._id]
  );

  const deleteSnippet = useCallback(
    async (snippetId: string) => {
      if (!wedding?._id || !snippetId) return;
      await weddingApiFetch(
        `/planner/weddings/${encodeURIComponent(wedding._id)}/chats/snippets/${encodeURIComponent(snippetId)}`,
        { method: 'DELETE' }
      );
      setSnippets((prev) => prev.filter((s) => s._id !== snippetId));
    },
    [wedding?._id]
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
    async (thread: WeddingChatThread, mode: 'attending' | 'pending' | 'declined', replyId?: string | null) => {
      if (!wedding?._id || !thread.householdId) return;
      const hhId = thread.householdId;
      const nextCanonical: 'confirmed' | 'pending' | 'declined' =
        mode === 'attending' ? 'confirmed' : mode === 'pending' ? 'pending' : 'declined';
      setOptimisticRsvpByHh((prev) => ({ ...prev, [hhId]: nextCanonical }));
      try {
        if (replyId && mode !== 'pending') {
          await weddingApiFetch(
            `/planner/weddings/${encodeURIComponent(wedding._id)}/replies/${encodeURIComponent(replyId)}/apply`,
            {
              method: 'POST',
              body: JSON.stringify({
                householdId: hhId,
                mode,
              }),
            }
          );
        } else {
          await weddingApiFetch(
            `/planner/weddings/${encodeURIComponent(wedding._id)}/households/${encodeURIComponent(hhId)}`,
            {
              method: 'PATCH',
              body: JSON.stringify({ rsvpStatus: nextCanonical }),
            }
          );
        }
        await silentReload();
        setOptimisticRsvpByHh((prev) => {
          if (!(hhId in prev)) return prev;
          const next = { ...prev };
          delete next[hhId];
          return next;
        });
      } catch (err) {
        setOptimisticRsvpByHh((prev) => {
          if (!(hhId in prev)) return prev;
          const next = { ...prev };
          delete next[hhId];
          return next;
        });
        throw err;
      }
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
    async (fromPhoneE164: string, action: 'mark_read' | 'resolve' | 'reopen') => {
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
    snippets,
    loading,
    threads,
    getThreadMessages,
    sendMessage,
    retryMessage,
    reactToMessage,
    toggleLocalPin,
    pinThread,
    snoozeThread,
    localPinnedKeys,
    markThreadRead,
    markThreadUnread,
    updateThreadMeta,
    requestAiDraft,
    listScheduledMessages,
    cancelScheduledMessage,
    forwardMessage,
    removeChatItem,
    createSnippet,
    deleteSnippet,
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
