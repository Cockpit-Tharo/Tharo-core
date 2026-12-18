'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  BedDouble,
  CalendarClock,
  Car,
  Check,
  CheckCheck,
  CheckCircle2,
  Clock,
  Copy,
  CornerUpLeft,
  Download,
  ExternalLink,
  FileText,
  KeyRound,
  Lock,
  MessageSquare,
  MicOff,
  PanelRight,
  Phone,
  Plus,
  RefreshCw,
  Search,
  Send,
  Smile,
  Sparkles,
  Tag,
  Unlock,
  UserPlus,
  Users,
  Utensils,
  Workflow,
  X,
  XCircle,
} from 'lucide-react';
import styles from '@/components/chats/ChatsView.module.css';
import { WhatsAppEmojiPicker } from '@/components/chats/WhatsAppEmojiPicker';
import { TahoeDelegatedTooltips } from '@/components/shared/TahoeHoverPill';
import { SalonNoticeToast } from '@/components/salon/shared/SalonConfirmPopover';
import { SalonDatePicker } from '@/components/salon/shared/SalonDatePicker';
import { SalonTimePicker } from '@/components/salon/shared/SalonTimePicker';
import { SalonSelect } from '@/components/salon/shared/SalonSelect';
import { SalonSegmentedControl } from '@/components/salon/shared/SalonSegmentedControl';
import {
  paginateSalonItems,
  SalonListPagination,
} from '@/components/salon/shared/SalonToolbarPrimitives';
import { weddingApiFetch } from '@/weds/lib/apiClient';
import { buildWeddingAbsoluteUrl } from '@/weds/lib/routing';
import {
  useActiveWeddingBundle,
} from './weddingTopBarShared';

interface WeddingWhatsAppChatsViewProps {
  isDarkMode: boolean;
  controlledWeddingSlug?: string | null;
  onWeddingSlugChange?: (slug: string | null) => void;
  onNavigateWeddingSubTab: (subTab: string) => void;
  onNavigateTab: (tab: string) => void;
  onMobileThreadOpenChange?: (isOpen: boolean) => void;
}

interface WeddingLocalChatEntry {
  id: string;
  direction: 'outbound' | 'internal';
  text: string;
  channelLabel?: string;
  createdAt: string;
}

interface WeddingThreadMeta {
  deskTag?: string;
  resolved?: boolean;
  notes?: string;
}

const CHAT_LOG_STORAGE_PREFIX = 'tharo_wedding_chat_entries_v1_';
const CHAT_META_STORAGE_PREFIX = 'tharo_wedding_chat_meta_v1_';

const QUICK_WEDDING_SNIPPETS = [
  {
    id: 'portal_link',
    label: 'Send Personal Guest Portal Link',
    build: (ctx: { salutation: string; householdName: string; portalUrl: string; inviteCode: string }) =>
      `Namaste ${ctx.salutation} ${ctx.householdName}! Access your personalized itinerary, dress palette & travel sync here: ${ctx.portalUrl} (Family Code: ${ctx.inviteCode || 'On invite'})`,
  },
  {
    id: 'arrival_flight',
    label: 'Request Flight / Train Arrival Details',
    build: (ctx: { salutation: string; householdName: string; portalUrl: string }) =>
      `Warm greetings ${ctx.salutation} ${ctx.householdName}! Please update your flight or train landing timing on ${ctx.portalUrl} so our hospitality desk can allocate your chauffeur pickup.`,
  },
  {
    id: 'dietary_plates',
    label: 'Confirm Veg / Jain / Non-Veg Plates',
    build: (ctx: { salutation: string; householdName: string }) =>
      `Namaste ${ctx.salutation} ${ctx.householdName} — could you please share final Vegetarian, Jain (no onion/garlic), or Non-Veg plate preferences for each attending family member?`,
  },
  {
    id: 'dress_code',
    label: 'Share Ceremony Dress Code Cues',
    build: (ctx: { salutation: string; householdName: string; portalUrl: string }) =>
      `Quick style note for ${ctx.householdName}: Marigold & Lemon Festive for Pithi, Emerald & Festive Florals for Mehendi, and Jewel Cocktail glamour for Sangeet! Full lookbook: ${ctx.portalUrl}`,
  },
  {
    id: 'room_ready',
    label: 'Hospitality Room & Check-In Info',
    build: (ctx: { salutation: string; householdName: string; portalUrl: string }) =>
      `Padharo sa ${ctx.householdName}! Your hospitality check-in details are synced on your Guest Portal (${ctx.portalUrl}). Reach out anytime for bell-desk assistance.`,
  },
];

const QUICK_WEDDING_FLOWS = [
  {
    id: 'flow_rsvp',
    label: 'Multi-Ceremony RSVP Flow',
    message: (portalUrl: string) =>
      `Please confirm per-ceremony attendance (Haldi, Mehendi, Sangeet, Pheras & Reception) in 30 seconds using your private Family Flow: ${portalUrl}`,
  },
  {
    id: 'flow_pickup',
    label: 'Airport & Rail Transfer Flow',
    message: (portalUrl: string) =>
      `Tap below to submit your UDR airport or railway arrival number so we auto-assign your dedicated greeter: ${portalUrl}`,
  },
  {
    id: 'flow_concierge',
    label: 'Special Assistance / Wheelchairs Flow',
    message: (portalUrl: string) =>
      `Let us know if any elder family members need priority golf-cart transfers, ground-floor suites, or special meals: ${portalUrl}`,
  },
];

export function WeddingWhatsAppChatsView({
  isDarkMode,
  controlledWeddingSlug,
  onWeddingSlugChange,
  onNavigateWeddingSubTab,
  onNavigateTab,
  onMobileThreadOpenChange,
}: WeddingWhatsAppChatsViewProps) {
  const {
    wedding,
    households,
    rooms,
    triage,
    batches,
    wabaConfig: senderCfg,
    templates: weddingTemplates,
    chatTimeline,
    loading,
    reload,
    silentReload,
  } = useActiveWeddingBundle();
  const [multiMode, setMultiMode] = useState<'all' | string>(() =>
    controlledWeddingSlug ? String(controlledWeddingSlug) : 'all'
  );
  const [overviewData, setOverviewData] = useState<{
    weddings: Array<{
      weddingId: string;
      title: string;
      subdomainSlug: string;
      wabaLabel: string;
      wabaPhone: string;
    }>;
    threads: Array<{
      threadId: string;
      weddingId: string;
      weddingTitle: string;
      weddingSlug: string;
      wabaLabel: string;
      wabaPhone: string;
      householdId: string;
      householdName: string;
      phoneE164: string;
      side: string;
      rsvpStatus: string;
      unread: boolean;
      resolved: boolean;
      deskTag: string | null;
      lastMessageText: string;
      lastMessageAt: string | null;
    }>;
    pagination: { page: number; limit: number; total: number; totalPages: number };
  } | null>(null);
  const [overviewPage, setOverviewPage] = useState(1);
  const [overviewLoading, setOverviewLoading] = useState(false);

  const loadMultiOverview = async (pageNum = overviewPage, filterWedId?: string) => {
    setOverviewLoading(true);
    try {
      const qs = new URLSearchParams({
        page: String(pageNum),
        limit: '20',
      });
      if (filterWedId) qs.set('weddingId', filterWedId);
      const res = await weddingApiFetch(`/planner/chats/overview?${qs.toString()}`);
      setOverviewData(res || null);
    } catch {
      // Safe fallback
    } finally {
      setOverviewLoading(false);
    }
  };

  useEffect(() => {
    if (controlledWeddingSlug === null) {
      setMultiMode('all');
    } else if (wedding?._id) {
      setMultiMode(String(wedding._id));
    }
  }, [controlledWeddingSlug, wedding?._id]);

  useEffect(() => {
    void loadMultiOverview(overviewPage);
  }, [wedding?._id, multiMode, overviewPage]);
  const [search, setSearch] = useState('');
  const [sideFilter, setSideFilter] = useState<'all' | 'bride' | 'groom' | 'both' | 'unlinked'>('all');
  const [queueFilter, setQueueFilter] = useState<'all' | 'replies' | 'pending' | 'unlinked'>('all');
  const [deskFilter, setDeskFilter] = useState<string>('ALL');
  const [page, setPage] = useState(1);
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [mobileOpenKey, setMobileOpenKey] = useState<string | null>(null);

  // Salon ChatsView parity states (Dossier closed by default so middle chat canvas always stays wide)
  const [isDossierOpen, setIsDossierOpen] = useState(false);
  const [isConvoSearchOpen, setIsConvoSearchOpen] = useState(false);
  const [convoSearch, setConvoSearch] = useState('');
  const [draftReply, setDraftReply] = useState('');
  const [isInternalNoteMode, setIsInternalNoteMode] = useState(false);
  const [showQuickActions, setShowQuickActions] = useState(false);
  const [quickPanelTab, setQuickPanelTab] = useState<'snippets' | 'templates' | 'flows'>('snippets');
  const [isEmojiPickerOpen, setIsEmojiPickerOpen] = useState(false);
  const [scheduleSendOpen, setScheduleSendOpen] = useState(false);
  const [scheduleSendDate, setScheduleSendDate] = useState<string>(() => {
    const tmr = new Date(Date.now() + 24 * 60 * 60 * 1000);
    return tmr.toISOString().slice(0, 10);
  });
  const [scheduleSendTime, setScheduleSendTime] = useState<string>('10:00');
  const [replyingToMessage, setReplyingToMessage] = useState<{
    id: string;
    senderName: string;
    text: string;
  } | null>(null);
  const [highlightedMessageId, setHighlightedMessageId] = useState<string | null>(null);
  const emojiTriggerRef = useRef<HTMLButtonElement | null>(null);
  const composerRef = useRef<HTMLTextAreaElement | null>(null);
  const convoSearchInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const el = composerRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(124, Math.max(36, el.scrollHeight))}px`;
  }, [draftReply, selectedKey, mobileOpenKey]);

  useEffect(() => {
    if (isConvoSearchOpen) {
      window.requestAnimationFrame(() => convoSearchInputRef.current?.focus());
    }
  }, [isConvoSearchOpen]);

  // Listen to Global Search -> select household thread cleanly across tabs
  useEffect(() => {
    const selectHousehold = (hhId?: string) => {
      if (!hhId) return;
      setSelectedKey(String(hhId));
      setMobileOpenKey(String(hhId));
    };
    const handler = (e: Event) => {
      const detail = (e as CustomEvent<{ type?: string; id?: string }>).detail;
      if (detail?.type === 'household' && detail.id) {
        selectHousehold(detail.id);
      }
    };
    try {
      const pendingRaw = window.sessionStorage.getItem('tharo_wedding_search_target');
      if (pendingRaw) {
        const parsed = JSON.parse(pendingRaw);
        if (parsed?.type === 'household' && parsed.id) {
          selectHousehold(parsed.id);
          window.sessionStorage.removeItem('tharo_wedding_search_target');
        }
      }
    } catch {}
    window.addEventListener('tharo:wedding-search-select', handler);
    return () => window.removeEventListener('tharo:wedding-search-select', handler);
  }, []);

  // Local chronological reply logs + per-household CRM metadata (desk tags, notes, resolved)
  const [localEntriesByThread, setLocalEntriesByThread] = useState<Record<string, WeddingLocalChatEntry[]>>({});
  const [threadMetaByKey, setThreadMetaByKey] = useState<Record<string, WeddingThreadMeta>>({});
  const [crmNoteDraft, setCrmNoteDraft] = useState('');

  // Quick unlinked-number -> Household conversion
  const [convertName, setConvertName] = useState('');
  const [convertSide, setConvertSide] = useState<'bride' | 'groom' | 'both'>('bride');

  const [busy, setBusy] = useState(false);
  const [noticeToast, setNoticeToast] = useState<{
    id?: string;
    message: string;
    tone?: 'info' | 'success' | 'error';
  } | null>(null);
  const setNotice = (
    msg: string | null,
    tone: 'info' | 'success' | 'error' = 'info'
  ) => {
    if (!msg) {
      setNoticeToast(null);
      return;
    }
    setNoticeToast({ id: String(Date.now()), message: msg, tone });
  };
  const [copiedToken, setCopiedToken] = useState<string | null>(null);

  const weddingKey = String(wedding?._id || 'default');

  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      const rawLogs = window.localStorage.getItem(`${CHAT_LOG_STORAGE_PREFIX}${weddingKey}`);
      const rawMeta = window.localStorage.getItem(`${CHAT_META_STORAGE_PREFIX}${weddingKey}`);
      if (rawLogs) setLocalEntriesByThread(JSON.parse(rawLogs) || {});
      if (rawMeta) setThreadMetaByKey(JSON.parse(rawMeta) || {});
    } catch {
      // Ignore storage errors
    }
  }, [weddingKey]);

  const persistLocalEntries = (next: Record<string, WeddingLocalChatEntry[]>) => {
    setLocalEntriesByThread(next);
    try {
      window.localStorage.setItem(`${CHAT_LOG_STORAGE_PREFIX}${weddingKey}`, JSON.stringify(next));
    } catch {
      // Ignore storage errors
    }
  };

  const persistThreadMeta = (next: Record<string, WeddingThreadMeta>) => {
    setThreadMetaByKey(next);
    try {
      window.localStorage.setItem(`${CHAT_META_STORAGE_PREFIX}${weddingKey}`, JSON.stringify(next));
    } catch {
      // Ignore storage errors
    }
  };

  useEffect(() => {
    onMobileThreadOpenChange?.(mobileOpenKey !== null);
  }, [mobileOpenKey, onMobileThreadOpenChange]);

  useEffect(() => {
    setPage(1);
  }, [search, sideFilter, queueFilter, deskFilter]);

  const replyMap = useMemo(() => {
    const m = new Map<string, any>();
    for (const r of [
      ...(triage?.audioReplies || []),
      ...(triage?.textReplies || []),
      ...(triage?.changedFollowUp || []),
    ]) {
      const k = String(r.householdId || r._id || '');
      if (k && !m.has(k)) m.set(k, r);
    }
    return m;
  }, [triage]);

  // Unified cross-device timeline indexed by thread key (`householdId` or `phone`)
  const timelineByKey = useMemo(() => {
    const map = new Map<
      string,
      Array<{
        id: string;
        direction: 'inbound' | 'outbound' | 'internal';
        text: string;
        stageLabel?: string;
        status?: string;
        deliveryStatus?: string;
        isAudio?: boolean;
        voiceMime?: string;
        createdAt: string;
      }>
    >();
    const pushItem = (key: string, item: any) => {
      if (!key) return;
      const arr = map.get(key) || [];
      arr.push(item);
      map.set(key, arr);
    };

    const stageLabels: Record<string, string> = {
      invite: 'Official Invite',
      rsvp_nudge: 'RSVP Nudge',
      prep_t2h: 'Ceremony Prep Reminder',
      delay_alert: 'Live Delay Alert',
      venue_swap: 'Venue / Contingency Alert',
      room_published: 'Room Reveal Alert',
      memories_ready: 'Memories Live Alert',
      custom_group: 'WhatsApp Message',
    };

    for (const job of chatTimeline?.outboundMessages || []) {
      const k = job.householdId ? String(job.householdId) : String(job.recipientPhoneE164 || '');
      pushItem(k, {
        id: `out-${job._id}`,
        direction: 'outbound',
        text: job.resolvedBody,
        stageLabel: stageLabels[job.autoStage] || 'WhatsApp Update',
        status: job.status,
        deliveryStatus: job.deliveryStatus || job.status,
        createdAt: job.sentAt || job.createdAt || job.scheduledFor,
      });
    }

    for (const rep of chatTimeline?.inboundMessages || []) {
      const k = rep.householdId ? String(rep.householdId) : `unlinked-${rep._id}`;
      pushItem(k, {
        id: `in-${rep._id}`,
        direction: 'inbound',
        text:
          rep.replyType === 'audio'
            ? `Voice note received (${rep.voiceMeta?.mimeType || 'audio/ogg'}) — audio stays strictly off Tharo servers; tap Open in WhatsApp to listen`
            : rep.textBody || 'Inbound WhatsApp message',
        isAudio: rep.replyType === 'audio',
        voiceMime: rep.voiceMeta?.mimeType,
        createdAt: rep.receivedAt || rep.createdAt,
      });
      if (!rep.householdId && rep.fromPhoneE164) {
        pushItem(String(rep.fromPhoneE164), {
          id: `in-${rep._id}-p`,
          direction: 'inbound',
          text:
            rep.replyType === 'audio'
              ? `Voice note received (${rep.voiceMeta?.mimeType || 'audio/ogg'}) — audio stays strictly off Tharo servers; tap Open in WhatsApp to listen`
              : rep.textBody || 'Inbound WhatsApp message',
          isAudio: rep.replyType === 'audio',
          voiceMime: rep.voiceMeta?.mimeType,
          createdAt: rep.receivedAt || rep.createdAt,
        });
      }
    }

    const metaObj = chatTimeline?.threadMeta || {};
    for (const [hhId, metaVal] of Object.entries(metaObj)) {
      for (const note of metaVal?.internalChatNotes || []) {
        pushItem(hhId, {
          id: `int-${note.id}`,
          direction: 'internal',
          text: note.text,
          stageLabel: note.authorName ? `Internal Note · ${note.authorName}` : 'Internal Team Note',
          createdAt: note.createdAt,
        });
      }
    }

    for (const [k, list] of map.entries()) {
      list.sort((a, b) => new Date(a.createdAt || 0).getTime() - new Date(b.createdAt || 0).getTime());
      map.set(k, list);
    }
    return map;
  }, [chatTimeline]);

  const threads = useMemo(() => {
    const q = search.trim().toLowerCase();
    const hhThreads = households.map((hh) => {
      const reply = replyMap.get(String(hh._id));
      const fullTitle = `${hh.salutation ? `${hh.salutation} ` : ''}${hh.householdName}`;
      const serverMsgs = timelineByKey.get(String(hh._id)) || [];
      const latestServerMsg = serverMsgs[serverMsgs.length - 1];
      const serverMeta = chatTimeline?.threadMeta?.[String(hh._id)];
      return {
        key: String(hh._id),
        isUnlinked: false,
        title: fullTitle,
        householdName: hh.householdName || fullTitle,
        salutation: hh.salutation || 'Shri',
        initials: fullTitle
          .split(/\s+/)
          .filter(Boolean)
          .slice(0, 2)
          .map((w) => w[0]?.toUpperCase() || '')
          .join(''),
        phone: hh.primaryPhoneE164 || '',
        side: hh.side || 'bride',
        vipTier: hh.vipTier || 'standard',
        rsvpStatus: hh.rsvpStatus || 'pending',
        hasUnreviewedReply: Boolean(
          (hh.hasUnreviewedReply || reply?.reviewStatus === 'unreviewed') && !serverMeta?.resolved
        ),
        replyType: reply?.replyType || hh.latestReplyType || null,
        snippet:
          latestServerMsg?.text ||
          (reply?.replyType === 'audio'
            ? 'Voice note metadata received — tap Open in WhatsApp'
            : reply?.textBody ||
              `Invite ${hh.inviteStatus || 'sent'} · Code ${hh.familyInviteCode || 'assigned'}`),
        replyText: reply?.textBody || null,
        lastInboundAt: hh.lastInboundAt || reply?.receivedAt || null,
        lastMessageAt: latestServerMsg?.createdAt || hh.lastInboundAt || hh.updatedAt || '',
        replyVoiceMime: reply?.voiceMeta?.mimeType || null,
        replyId: reply?.replyId || reply?._id,
        householdId: String(hh._id),
        inviteCode: hh.familyInviteCode || '',
        whatsappOpenLink:
          reply?.whatsappOpenLink ||
          (hh.primaryPhoneE164
            ? `https://wa.me/${String(hh.primaryPhoneE164).replace(/[^\d]/g, '')}`
            : ''),
        members: hh.members || [],
        rawHousehold: hh,
      };
    });

    const unlinkedThreads = (triage?.unlinkedNumbers || []).map((u: any) => {
      const title = u.senderProfileName || u.fromPhoneE164 || 'Unknown Wedding Contact';
      const unKey = `unlinked-${u._id}`;
      const serverMsgs = timelineByKey.get(unKey) || timelineByKey.get(String(u.fromPhoneE164 || '')) || [];
      return {
        key: unKey,
        isUnlinked: true,
        title,
        householdName: title,
        salutation: 'Dear',
        initials: 'UN',
        phone: u.fromPhoneE164 || '',
        side: 'unlinked',
        vipTier: 'unlinked',
        rsvpStatus: 'unlinked',
        hasUnreviewedReply: true,
        replyType: u.replyType || 'text',
        snippet:
          serverMsgs[serverMsgs.length - 1]?.text ||
          (u.replyType === 'audio'
            ? 'Voice note from unlisted family contact'
            : u.textBody || 'Inbound WhatsApp message'),
        replyText: u.textBody || null,
        lastInboundAt: u.receivedAt || null,
        lastMessageAt: u.receivedAt || '',
        replyVoiceMime: u.voiceMeta?.mimeType || null,
        replyId: String(u._id),
        householdId: '',
        inviteCode: '',
        whatsappOpenLink: u.whatsappOpenLink || '',
        members: [],
        rawHousehold: null,
      };
    });

    return [...unlinkedThreads, ...hhThreads]
      .sort(
        (a, b) =>
          new Date(b.lastMessageAt || 0).getTime() - new Date(a.lastMessageAt || 0).getTime()
      )
      .filter((t) => {
        if (sideFilter !== 'all' && t.side !== sideFilter) return false;
        if (queueFilter === 'replies' && !t.hasUnreviewedReply && !t.replyType) return false;
        if (queueFilter === 'pending' && t.rsvpStatus !== 'pending') return false;
        if (queueFilter === 'unlinked' && !t.isUnlinked) return false;
        if (deskFilter !== 'ALL') {
          const metaTag =
            (t.householdId ? chatTimeline?.threadMeta?.[t.householdId]?.deskTag : undefined) ||
            threadMetaByKey[t.key]?.deskTag ||
            '';
          if (deskFilter === 'UNASSIGNED') {
            if (metaTag) return false;
          } else if (metaTag !== deskFilter) {
            return false;
          }
        }
        if (!q) return true;
        const memberHit = (t.members || []).some((m: any) =>
          String(m.fullName || m.name || '').toLowerCase().includes(q)
        );
        const msgHit = (timelineByKey.get(t.key) || []).some((m) =>
          String(m.text || '').toLowerCase().includes(q)
        );
        return (
          t.title.toLowerCase().includes(q) ||
          t.phone.toLowerCase().includes(q) ||
          t.snippet.toLowerCase().includes(q) ||
          String(t.inviteCode || '').toLowerCase().includes(q) ||
          memberHit ||
          msgHit
        );
      });
  }, [
    households,
    replyMap,
    triage,
    timelineByKey,
    chatTimeline?.threadMeta,
    threadMetaByKey,
    search,
    sideFilter,
    queueFilter,
    deskFilter,
  ]);

  const pageSize = 18;
  const { pagedItems: pagedThreads, safePage } = useMemo(
    () => paginateSalonItems(threads, page, pageSize),
    [threads, page]
  );

  const activeThread = useMemo(() => {
    const activeTargetKey = mobileOpenKey || selectedKey;
    return (
      threads.find((t) => t.key === activeTargetKey) ||
      pagedThreads[0] ||
      threads[0] ||
      null
    );
  }, [threads, pagedThreads, selectedKey, mobileOpenKey]);

  const activeMeta = useMemo(() => {
    if (!activeThread) return {};
    const serverMeta = activeThread.householdId
      ? chatTimeline?.threadMeta?.[activeThread.householdId] || {}
      : {};
    const localMeta = threadMetaByKey[activeThread.key] || {};
    return {
      ...localMeta,
      ...serverMeta,
    };
  }, [activeThread, chatTimeline?.threadMeta, threadMetaByKey]);
  const activePortalUrl = buildWeddingAbsoluteUrl(
    wedding?.subdomainSlug || 'ananyakabir',
    activeThread?.inviteCode ? `?code=${encodeURIComponent(activeThread.inviteCode)}` : ''
  );

  const activeAssignedRooms = useMemo(() => {
    if (!activeThread?.householdId) return [];
    return rooms.filter((r) => String(r.assignedHouseholdId) === activeThread.householdId);
  }, [rooms, activeThread?.householdId]);

  const activePickupBatch = useMemo(() => {
    if (!activeThread?.householdId) return null;
    return (
      batches.find((b) =>
        (b.memberStops || []).some((s: any) => String(s.householdId) === activeThread.householdId)
      ) || null
    );
  }, [batches, activeThread?.householdId]);

  useEffect(() => {
    if (activeThread) {
      const serverNote = activeThread.householdId
        ? chatTimeline?.threadMeta?.[activeThread.householdId]?.notes
        : undefined;
      setCrmNoteDraft(serverNote ?? threadMetaByKey[activeThread.key]?.notes ?? '');
      if (activeThread.isUnlinked) setConvertName(activeThread.title || '');
    }
  }, [activeThread?.key, activeThread?.householdId, chatTimeline?.threadMeta]);

  const handleSelectThread = (key: string) => {
    setSelectedKey(key);
    setMobileOpenKey(key);
    setNotice(null);
    setShowQuickActions(false);
    setIsEmojiPickerOpen(false);
  };

  const appendLocalMessage = (threadKey: string, entry: Omit<WeddingLocalChatEntry, 'id' | 'createdAt'>) => {
    const prev = localEntriesByThread[threadKey] || [];
    const nextItem: WeddingLocalChatEntry = {
      ...entry,
      id: `loc_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      createdAt: new Date().toISOString(),
    };
    persistLocalEntries({
      ...localEntriesByThread,
      [threadKey]: [...prev, nextItem],
    });
  };

  const updateActiveMeta = async (patch: Partial<WeddingThreadMeta>) => {
    if (!activeThread) return;
    persistThreadMeta({
      ...threadMetaByKey,
      [activeThread.key]: {
        ...(threadMetaByKey[activeThread.key] || {}),
        ...patch,
      },
    });
    if (wedding?._id && activeThread.householdId) {
      try {
        await weddingApiFetch(
          `/planner/weddings/${encodeURIComponent(wedding._id)}/households/${encodeURIComponent(activeThread.householdId)}/chat-meta`,
          {
            method: 'PATCH',
            body: JSON.stringify(patch),
          }
        );
        await silentReload();
      } catch (err: any) {
        setNotice(err?.message || 'Could not sync chat metadata to server');
      }
    }
  };

  const handleCopyValue = (key: string, val: string, label: string) => {
    navigator.clipboard?.writeText(val);
    setCopiedToken(key);
    setNotice(`${label} copied`);
    setTimeout(() => setCopiedToken(null), 1600);
  };

  const handleApplyThreadRsvp = async (mode: 'attending' | 'declined') => {
    if (!wedding?._id || !activeThread?.householdId) return;
    setBusy(true);
    setNotice(null);
    try {
      const targetReplyId = activeThread.replyId || activeThread.householdId;
      await weddingApiFetch(
        `/planner/weddings/${encodeURIComponent(wedding._id)}/replies/${encodeURIComponent(targetReplyId)}/apply`,
        {
          method: 'POST',
          body: JSON.stringify({
            householdId: activeThread.householdId,
            mode,
            notes: 'Applied from Wedding WhatsApp Chats inbox',
          }),
        }
      );
      await weddingApiFetch(
        `/planner/weddings/${encodeURIComponent(wedding._id)}/chats/send`,
        {
          method: 'POST',
          body: JSON.stringify({
            householdId: activeThread.householdId,
            text: `RSVP status updated to "${mode.toUpperCase()}" via planner desk.`,
            isInternalNote: true,
          }),
        }
      ).catch(() => {});
      setNotice(`Official RSVP updated (${mode}) for ${activeThread.title}`);
      await reload();
    } catch (err: any) {
      setNotice(err?.message || 'Unable to update RSVP');
    } finally {
      setBusy(false);
    }
  };

  const handleResetFamilyCode = async () => {
    if (!wedding?._id || !activeThread?.householdId) return;
    setBusy(true);
    try {
      const res = await weddingApiFetch(
        `/planner/weddings/${encodeURIComponent(wedding._id)}/households/${encodeURIComponent(activeThread.householdId)}/invite-code/reset`,
        { method: 'POST' }
      );
      setNotice(`New family code generated: ${res.familyInviteCode}`);
      await reload();
    } catch (err: any) {
      setNotice(err?.message || 'Could not reset family invite code');
    } finally {
      setBusy(false);
    }
  };

  const handlePublishDraftRooms = async (roomIds: string[]) => {
    if (!wedding?._id || roomIds.length === 0) return;
    setBusy(true);
    try {
      await weddingApiFetch(
        `/planner/weddings/${encodeURIComponent(wedding._id)}/rooms/publish`,
        {
          method: 'POST',
          body: JSON.stringify({ roomIds }),
        }
      );
      setNotice(`Published ${roomIds.length} room assignment(s) to guest portal`);
      await reload();
    } catch (err: any) {
      setNotice(err?.message || 'Failed to publish rooms');
    } finally {
      setBusy(false);
    }
  };

  const handleConvertUnlinkedToHousehold = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!wedding?._id || !activeThread?.phone || !convertName.trim()) return;
    setBusy(true);
    try {
      await weddingApiFetch(
        `/planner/weddings/${encodeURIComponent(wedding._id)}/households/import/commit`,
        {
          method: 'POST',
          body: JSON.stringify({
            rows: [
              {
                householdName: convertName.trim(),
                salutation: 'Shri',
                memberName: convertName.trim(),
                phoneE164: activeThread.phone,
                side: convertSide,
                vipTier: 'standard',
              },
            ],
          }),
        }
      );
      setNotice(`Saved "${convertName.trim()}" as a linked Wedding Household!`);
      await reload();
    } catch (err: any) {
      setNotice(err?.message || 'Could not convert contact');
    } finally {
      setBusy(false);
    }
  };

  const handleInsertText = (snippet: string) => {
    setDraftReply((prev) => (prev ? `${prev} ${snippet}` : snippet));
    setShowQuickActions(false);
    setTimeout(() => composerRef.current?.focus(), 20);
  };

  const handlePipoSuggestReply = () => {
    if (!activeThread) return;
    let suggestion = '';
    if (activeThread.replyType === 'audio') {
      suggestion = `Namaste ${activeThread.salutation} ${activeThread.householdName}! Thank you for your voice message — our planner team noted your update and is updating your itinerary on ${activePortalUrl}`;
    } else if (activeThread.rsvpStatus === 'confirmed' && activeAssignedRooms.length > 0) {
      const rm = activeAssignedRooms[0];
      suggestion = `Padharo sa ${activeThread.householdName}! Your hospitality stay at ${rm.hotelName} is mapped. Please share flight/train landing times on ${activePortalUrl} for airport pickup.`;
    } else if (activeThread.rsvpStatus === 'pending') {
      suggestion = `Warmest greetings ${activeThread.salutation} ${activeThread.householdName}! Kindly share your ceremony attendance & Veg/Jain meal count for ${wedding?.title || 'our celebration'} via ${activePortalUrl}`;
    } else {
      suggestion = `Namaste ${activeThread.householdName}! Wishing you joyful celebrations in ${wedding?.venueCity || 'Udaipur'}. Reach us anytime for suite check-in or shuttle support: ${activePortalUrl}`;
    }
    setDraftReply(suggestion);
    setShowQuickActions(false);
    setNotice('Pipo drafted a context-aware wedding reply');
  };

  const handleSendComposer = async (mode: 'cloud_or_wa' | 'wa_direct') => {
    if (!activeThread || !draftReply.trim()) return;
    const rawContent = draftReply.trim();
    const quotedPrefix =
      replyingToMessage && !isInternalNoteMode
        ? `> ${replyingToMessage.senderName}: "${replyingToMessage.text.replace(/\s+/g, ' ').slice(0, 120)}"\n\n`
        : '';
    const content = `${quotedPrefix}${rawContent}`;

    let scheduledIso: string | undefined;
    if (scheduleSendOpen && !isInternalNoteMode && mode === 'cloud_or_wa') {
      const dt = new Date(`${scheduleSendDate}T${scheduleSendTime || '10:00'}:00`);
      if (Number.isNaN(dt.getTime()) || dt.getTime() <= Date.now()) {
        setNotice('Choose a future date and time to schedule this WhatsApp message', 'error');
        return;
      }
      scheduledIso = dt.toISOString();
    }

    if (mode === 'cloud_or_wa' && wedding?._id) {
      setBusy(true);
      setNotice(null);
      try {
        const res = await weddingApiFetch(
          `/planner/weddings/${encodeURIComponent(wedding._id)}/chats/send`,
          {
            method: 'POST',
            body: JSON.stringify({
              householdId: activeThread.householdId || undefined,
              toPhoneE164: activeThread.phone || undefined,
              text: content,
              isInternalNote: isInternalNoteMode,
              ...(scheduledIso ? { scheduledFor: scheduledIso } : {}),
            }),
          }
        );
        setDraftReply('');
        setReplyingToMessage(null);
        if (isInternalNoteMode) {
          setIsInternalNoteMode(false);
          setNotice('Saved internal note synced across all planner devices', 'success');
        } else if (scheduledIso) {
          setScheduleSendOpen(false);
          setNotice(
            `Scheduled WhatsApp message for ${scheduleSendDate} ${scheduleSendTime} to ${activeThread.title}`,
            'success'
          );
        } else if (res?.mode === 'simulated') {
          setNotice(
            `Simulated WhatsApp reply logged for ${activeThread.title} (Demo mode — synced across devices)`,
            'success'
          );
        } else if (res?.success) {
          setNotice(
            `Sent via WhatsApp Cloud API to ${activeThread.title} (synced across devices)`,
            'success'
          );
        } else {
          setNotice(res?.error || 'Dispatch logged with warning — check Cloud WABA config', 'info');
        }
        await silentReload();
        return;
      } catch (err: any) {
        setNotice(err?.message || 'Cloud send failed — try Open in WhatsApp', 'error');
        return;
      } finally {
        setBusy(false);
      }
    }

    if (isInternalNoteMode) {
      appendLocalMessage(activeThread.key, {
        direction: 'internal',
        text: rawContent,
      });
      setDraftReply('');
      setIsInternalNoteMode(false);
      setNotice('Saved private internal note');
      return;
    }

    // Open native WhatsApp deep-link fallback cleanly
    if (activeThread.phone) {
      const digits = String(activeThread.phone).replace(/[^\d]/g, '');
      window.open(`https://wa.me/${digits}?text=${encodeURIComponent(content)}`, '_blank', 'noreferrer');
      appendLocalMessage(activeThread.key, {
        direction: 'outbound',
        text: content,
        channelLabel: 'Opened in WhatsApp App',
      });
      setDraftReply('');
      setReplyingToMessage(null);
      setNotice(`Opened WhatsApp reply composer for ${activeThread.title}`);
    }
  };

  const activeServerTimeline = useMemo(() => {
    if (!activeThread) return [];
    const list =
      timelineByKey.get(activeThread.key) ||
      (activeThread.phone ? timelineByKey.get(activeThread.phone) : undefined) ||
      [];
    const q = convoSearch.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (e) =>
        String(e.text || '').toLowerCase().includes(q) ||
        String(e.stageLabel || '').toLowerCase().includes(q)
    );
  }, [activeThread, timelineByKey, convoSearch]);

  const activeLocalEntries = useMemo(() => {
    if (!activeThread) return [];
    const list = localEntriesByThread[activeThread.key] || [];
    const q = convoSearch.trim().toLowerCase();
    if (!q) return list;
    return list.filter((e) => e.text.toLowerCase().includes(q));
  }, [activeThread, localEntriesByThread, convoSearch]);

  const showInboundSignal = useMemo(() => {
    if (!activeThread) return false;
    if (activeServerTimeline.some((e) => e.direction === 'inbound')) return false;
    const q = convoSearch.trim().toLowerCase();
    if (!q) return true;
    return (activeThread.replyText || activeThread.snippet || '').toLowerCase().includes(q);
  }, [activeThread, activeServerTimeline, convoSearch]);

  const activeWindow24h = useMemo(() => {
    if (!activeThread?.lastInboundAt) {
      return { open: false, label: '24h Window Closed · Template Recommended' };
    }
    const expiresAt = new Date(activeThread.lastInboundAt).getTime() + 24 * 60 * 60 * 1000;
    const remMs = expiresAt - Date.now();
    if (remMs <= 0) {
      return { open: false, label: '24h Expired · Template Only' };
    }
    const hrs = Math.floor(remMs / 3600000);
    const mins = Math.floor((remMs % 3600000) / 60000);
    return { open: true, label: `24h Free Window · ${hrs}h ${mins}m left` };
  }, [activeThread?.lastInboundAt]);

  const slashQueryMatch = useMemo(() => {
    const m = draftReply.match(/(?:^|\s)\/([a-z0-9_]*)$/i);
    if (!m || !activeThread) return null;
    const kw = (m[1] || '').toLowerCase();
    const snippetItems = QUICK_WEDDING_SNIPPETS.map((sn) => ({
      id: `sn-${sn.id}`,
      cmd: `/${sn.id}`,
      label: sn.label,
      text: sn.build({
        salutation: activeThread.salutation,
        householdName: activeThread.householdName,
        portalUrl: activePortalUrl,
        inviteCode: activeThread.inviteCode,
      }),
    }));
    const tplItems = weddingTemplates.slice(0, 6).map((tpl) => ({
      id: `tpl-${tpl.id}`,
      cmd: `/${tpl.name}`,
      label: tpl.title,
      text: tpl.body
        .replaceAll('{{salutation}}', activeThread.salutation)
        .replaceAll('{{household_name}}', activeThread.householdName)
        .replaceAll('{{member_name}}', activeThread.householdName)
        .replaceAll('{{portal_link}}', activePortalUrl),
    }));
    const all = [...snippetItems, ...tplItems];
    const items = kw
      ? all.filter((x) => x.cmd.toLowerCase().includes(kw) || x.label.toLowerCase().includes(kw))
      : all;
    return { items: items.slice(0, 6), matchIndex: draftReply.lastIndexOf('/') };
  }, [draftReply, activeThread, activePortalUrl, weddingTemplates]);

  const applySlashCommand = (resolvedText: string) => {
    if (!slashQueryMatch || slashQueryMatch.matchIndex < 0) return;
    const prefix = draftReply.slice(0, slashQueryMatch.matchIndex);
    setDraftReply(`${prefix}${resolvedText}`);
    setTimeout(() => composerRef.current?.focus(), 15);
  };

  const handleExportThread = () => {
    if (!activeThread) return;
    const lines: string[] = [
      `Wedding Chat Export — ${activeThread.title} (${activeThread.phone || 'No phone'})`,
      `Wedding: ${wedding?.title || 'Wedding Studio'}`,
      `Exported: ${new Date().toLocaleString()}`,
      '==================================================',
      '',
    ];
    for (const item of activeServerTimeline) {
      const ts = item.createdAt ? new Date(item.createdAt).toLocaleString() : '';
      lines.push(`[${ts}] ${item.direction.toUpperCase()} (${item.stageLabel || 'WhatsApp'}): ${item.text}`);
    }
    for (const entry of activeLocalEntries) {
      const ts = entry.createdAt ? new Date(entry.createdAt).toLocaleString() : '';
      lines.push(`[${ts}] ${entry.direction.toUpperCase()}: ${entry.text}`);
    }
    const blob = new Blob([lines.join('\n')], { type: 'text/plain;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `wedding-chat-${(activeThread.householdName || activeThread.key).replace(/[^a-z0-9]+/gi, '-').toLowerCase()}.txt`;
    link.click();
    URL.revokeObjectURL(url);
    setNotice(`Exported conversation history for ${activeThread.title}`, 'info');
  };

  useEffect(() => {
    setReplyingToMessage(null);
    setHighlightedMessageId(null);
  }, [activeThread?.key]);

  const REPLY_SWIPE_THRESHOLD = 56;

  const focusReplyComposer = () => {
    window.requestAnimationFrame(() => {
      composerRef.current?.focus();
    });
  };

  const assistSnapBack = (el: HTMLDivElement) => {
    if (el.dataset.snapAssisting === '1') return;
    el.dataset.snapAssisting = '1';
    const step = () => {
      if (el.dataset.snapAssisting !== '1') return;
      const rest = Math.max(0, el.scrollWidth - el.clientWidth);
      const rem = rest - el.scrollLeft;
      if (rem <= 1.5) {
        el.scrollLeft = rest;
        delete el.dataset.snapAssisting;
        return;
      }
      el.scrollLeft += Math.max(rem * 0.48, 6);
      window.requestAnimationFrame(step);
    };
    window.requestAnimationFrame(step);
  };

  const handleTrackSwipeScroll = (
    e: React.UIEvent<HTMLDivElement>,
    payload: { id: string; senderName: string; text: string }
  ) => {
    const el = e.currentTarget;
    if (el.dataset.snapInit !== '1') return;
    const restScroll = Math.max(0, el.scrollWidth - el.clientWidth);
    if (restScroll <= 0) return;

    const pullX = Math.max(0, restScroll - el.scrollLeft);
    const prevPull = Number(el.dataset.prevPull || 0);
    el.dataset.prevPull = String(pullX);

    const badgeEl = el.parentElement?.querySelector('[data-swipe-reply-badge="true"]') as HTMLDivElement | null;
    if (badgeEl) {
      badgeEl.style.opacity = String(Math.min(pullX / 48, 1));
      if (pullX >= REPLY_SWIPE_THRESHOLD) {
        badgeEl.style.transform = 'scale(1.12)';
        badgeEl.dataset.armed = 'true';
      } else {
        const progress = Math.min(pullX / REPLY_SWIPE_THRESHOLD, 1);
        badgeEl.style.transform = `scale(${0.6 + 0.4 * progress})`;
        delete badgeEl.dataset.armed;
      }
    }

    if (pullX >= REPLY_SWIPE_THRESHOLD && el.dataset.swipeArmed !== '1') {
      el.dataset.swipeArmed = '1';
    }

    if (pullX <= 36 && el.dataset.swipeArmed === '1') {
      el.dataset.swipeArmed = '2';
      if (typeof navigator !== 'undefined' && navigator.vibrate) {
        try {
          navigator.vibrate(15);
        } catch {}
      }
      setReplyingToMessage(payload);
    }

    if (pullX <= 8 && el.dataset.swipeArmed === '2') {
      delete el.dataset.swipeArmed;
      delete el.dataset.snapAssisting;
      focusReplyComposer();
      return;
    }

    if (
      pullX > 4 &&
      pullX < prevPull - 1.5 &&
      el.dataset.touchActive !== '1' &&
      el.dataset.snapAssisting !== '1'
    ) {
      const sinceWheel = e.timeStamp - Number(el.dataset.lastWheelTs || 0);
      if (sinceWheel > 28 || prevPull - pullX >= 5) {
        assistSnapBack(el);
      }
    }
  };

  const scrollToQuotedMessage = (messageId?: string) => {
    if (!messageId) return;
    const el = document.getElementById(`wed-msg-${messageId}`);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      setHighlightedMessageId(messageId);
      setTimeout(() => {
        setHighlightedMessageId(null);
      }, 850);
    }
  };

  const renderSwipeTrack = (
    payload: { id: string; senderName: string; text: string },
    isOutbound: boolean,
    bubbleNode: React.ReactNode
  ) => {
    const isHighlighted = highlightedMessageId === payload.id;
    return (
      <div
        key={payload.id}
        id={`wed-msg-${payload.id}`}
        data-swipe-msg-id={payload.id}
        className={`relative flex items-center group overscroll-x-none transition-colors duration-150 ${
          isHighlighted ? 'ring-2 ring-teal-500/70 bg-teal-500/10 rounded-2xl p-1 -m-1' : ''
        }`}
      >
        <div
          aria-hidden="true"
          data-swipe-reply-badge="true"
          style={{ opacity: 0, transform: 'scale(0.6)' }}
          className="pointer-events-none absolute left-1 z-0 w-7 h-7 rounded-full flex items-center justify-center bg-white/95 dark:bg-[#24262c]/95 border border-slate-200/80 dark:border-white/15 shadow-[0_2px_8px_rgba(15,23,42,0.12)] text-slate-700 dark:text-zinc-200 data-[armed=true]:text-[#008069] dark:data-[armed=true]:text-emerald-400 transition-[color] duration-100 will-change-transform"
        >
          <CornerUpLeft className="w-3.5 h-3.5" />
        </div>

        <div
          ref={(el) => {
            if (el && el.dataset.snapInit !== '1') {
              el.dataset.snapInit = '1';
              window.requestAnimationFrame(() => {
                if (el.scrollWidth > el.clientWidth && el.scrollLeft < 10) {
                  el.scrollLeft = el.scrollWidth - el.clientWidth;
                }
              });
            }
          }}
          onScroll={(e) => handleTrackSwipeScroll(e, payload)}
          onWheelCapture={(e) => {
            e.currentTarget.dataset.lastWheelTs = String(e.timeStamp);
            if (e.deltaX < -2) {
              delete e.currentTarget.dataset.snapAssisting;
            }
          }}
          onTouchStartCapture={(e) => {
            e.currentTarget.dataset.touchActive = '1';
            delete e.currentTarget.dataset.snapAssisting;
          }}
          onTouchEndCapture={(e) => {
            const el = e.currentTarget;
            delete el.dataset.touchActive;
            const rest = Math.max(0, el.scrollWidth - el.clientWidth);
            if (rest - el.scrollLeft > 4) {
              assistSnapBack(el);
            }
          }}
          onTouchCancelCapture={(e) => {
            const el = e.currentTarget;
            delete el.dataset.touchActive;
            const rest = Math.max(0, el.scrollWidth - el.clientWidth);
            if (rest - el.scrollLeft > 4) {
              assistSnapBack(el);
            }
          }}
          className="relative z-10 w-full flex items-center overscroll-x-none scrollbar-none overflow-x-auto overflow-y-hidden snap-x snap-mandatory"
        >
          <div aria-hidden="true" className="shrink-0 w-[104px] h-1" />
          <div
            data-swipe-row="true"
            className={`shrink-0 w-full snap-end flex items-center gap-1.5 ${
              isOutbound ? 'justify-end' : 'justify-start'
            }`}
          >
            {bubbleNode}
            <button
              type="button"
              onClick={() => {
                setReplyingToMessage(payload);
                focusReplyComposer();
              }}
              aria-label="Reply to message"
              data-tahoe-tooltip="Quote Reply"
              className={`w-6 h-6 rounded-full opacity-0 group-hover:opacity-100 flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-white transition-opacity duration-[120ms] cursor-pointer shrink-0 ${
                isOutbound ? 'order-first' : 'order-last'
              }`}
            >
              <CornerUpLeft className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div
      id="wedding-os-chats"
      data-tahoe-tooltip-scope="true"
      className="flex-1 flex min-w-0 min-h-0 overflow-hidden bg-transparent select-none relative font-sans"
    >
      <TahoeDelegatedTooltips />

      {/* LAYER 1: Feathered Sibling Outer Tray Backdrop (Matches ChatsView.tsx 1:1) */}
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute -top-2.5 -right-2.5 -bottom-3 -left-3.5 rounded-[34px] z-0 ${
          isDarkMode ? styles.trayGlassDark : styles.trayGlassLight
        }`}
      />

      {/* ── COLUMN 1: LIQUID GLASS QUEUE & HOUSEHOLD SIDEBAR ── */}
      <div
        className={`relative z-10 w-full md:w-[272px] lg:w-[292px] xl:w-[308px] 2xl:w-[332px] flex flex-col h-full shrink-0 overflow-hidden ${
          isDarkMode ? styles.sidebarGlassDark : styles.sidebarGlassLight
        } ${mobileOpenKey !== null ? 'hidden md:flex' : 'flex'}`}
      >
        <div className="p-3 border-b border-slate-200/60 dark:border-white/10 space-y-2.5 shrink-0">
          {/* Multi-Wedding Segmented Inbox Strip */}
          {overviewData?.weddings && overviewData.weddings.length > 0 && (
            <div className="flex items-center gap-1 overflow-x-auto scrollbar-none pb-0.5">
              <button
                type="button"
                onClick={() => {
                  setMultiMode('all');
                  setOverviewPage(1);
                  onWeddingSlugChange?.(null);
                }}
                className={`h-6.5 px-2.5 rounded-lg text-[11px] font-semibold whitespace-nowrap transition cursor-pointer shrink-0 ${
                  !wedding || multiMode === 'all'
                    ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900'
                    : 'bg-white/75 dark:bg-white/[0.06] text-slate-600 dark:text-zinc-300 hover:bg-white dark:hover:bg-white/[0.12]'
                }`}
              >
                All Weddings
              </button>
              {overviewData.weddings.map((seg) => {
                const isCur = multiMode === seg.weddingId && Boolean(wedding);
                return (
                  <button
                    key={seg.weddingId}
                    type="button"
                    onClick={() => {
                      setMultiMode(seg.weddingId);
                      try {
                        window.localStorage.setItem('tharo_wedding_active_id', seg.weddingId);
                        window.dispatchEvent(new Event('tharo:wedding-active-changed'));
                      } catch {}
                      onWeddingSlugChange?.(seg.subdomainSlug);
                    }}
                    className={`h-6.5 px-2.5 rounded-lg text-[11px] font-semibold whitespace-nowrap transition cursor-pointer shrink-0 inline-flex items-center gap-1 ${
                      isCur
                        ? 'bg-teal-700 text-white'
                        : 'bg-white/75 dark:bg-white/[0.06] text-slate-600 dark:text-zinc-300 hover:bg-white dark:hover:bg-white/[0.12]'
                    }`}
                  >
                    <span>{seg.title}</span>
                    {seg.wabaPhone && (
                      <span className="opacity-75 text-[10px] tabular-nums">({seg.wabaPhone})</span>
                    )}
                  </button>
                );
              })}
            </div>
          )}

          <div className="flex items-center gap-1.5 min-w-0">
            <div className="group/search relative flex-1 min-w-0 h-8 rounded-xl salon-tahoe-search-well flex items-center transition-all">
              <Search className="w-3.5 h-3.5 text-slate-400 group-focus-within/search:text-slate-700 dark:text-zinc-400 dark:group-focus-within/search:text-zinc-200 absolute left-2.5 pointer-events-none transition-colors" />
              <input
                type="text"
                placeholder="Search wedding families"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className={`w-full h-full pl-8 ${
                  search ? 'pr-7' : 'pr-2.5'
                } rounded-xl bg-transparent border-0 text-xs font-medium text-slate-800 dark:text-zinc-100 placeholder:font-normal placeholder:text-slate-400/95 dark:placeholder:text-zinc-400/80 focus:outline-none`}
              />
              {search && (
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => setSearch('')}
                  aria-label="Clear search"
                  className="w-4 h-4 rounded-full bg-slate-300/75 hover:bg-slate-400/90 dark:bg-white/16 dark:hover:bg-white/28 text-slate-700 dark:text-zinc-200 inline-flex items-center justify-center absolute right-2 cursor-pointer"
                >
                  <X className="w-2.5 h-2.5 stroke-[2.5]" />
                </button>
              )}
            </div>

            <div className="shrink-0 max-w-[112px]">
              <SalonSelect
                value={sideFilter}
                onChange={(e) => setSideFilter(e.target.value as any)}
                aria-label="Filter by wedding side"
                className="h-8 px-2.5 rounded-xl bg-slate-100/85 hover:bg-slate-100 dark:bg-white/[0.08] dark:hover:bg-white/[0.12] border border-slate-200/80 dark:border-white/[0.12] text-[11.5px] font-medium text-slate-700 dark:text-zinc-200"
              >
                <option value="all">All Sides</option>
                <option value="bride">Bride</option>
                <option value="groom">Groom</option>
                <option value="both">Common</option>
                <option value="unlinked">Unlinked</option>
              </SalonSelect>
            </div>

            <button
              type="button"
              onClick={() => reload()}
              data-tahoe-tooltip="Refresh wedding chats"
              aria-label="Refresh wedding chats"
              className="w-8 h-8 rounded-xl inline-flex items-center justify-center border bg-slate-100/85 hover:bg-slate-200/80 dark:bg-white/[0.08] dark:hover:bg-white/[0.13] border-slate-200/80 dark:border-white/[0.12] text-slate-600 dark:text-zinc-300 cursor-pointer shrink-0 transition-colors"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            </button>
          </div>

          <SalonSegmentedControl
            layoutId="wedding-chats-queue-segment"
            ariaLabel="Filter wedding inbox queue"
            equalWidth={true}
            value={queueFilter}
            onChange={(next) => setQueueFilter(next as any)}
            options={[
              { value: 'all', label: `All (${households.length})` },
              { value: 'replies', label: 'Replies' },
              { value: 'pending', label: 'Pending' },
              { value: 'unlinked', label: 'Unlinked' },
            ]}
          />

          <div className="flex flex-wrap items-center gap-1 pb-0.5">
            {([
              ['ALL', 'All Desks'],
              ['Bride Desk', 'Bride'],
              ['Groom Desk', 'Groom'],
              ['Hospitality', 'Rooms'],
              ['Logistics', 'Pickups'],
              ['UNASSIGNED', 'Unassigned'],
            ] as const).map(([dk, label]) => (
              <button
                key={dk}
                type="button"
                onClick={() => setDeskFilter(dk)}
                className={`h-6 px-2 rounded-lg text-[10.5px] font-semibold whitespace-nowrap transition cursor-pointer shrink-0 ${
                  deskFilter === dk
                    ? 'bg-teal-700 text-white'
                    : 'bg-white/75 dark:bg-white/[0.06] text-slate-600 dark:text-zinc-300 hover:bg-white dark:hover:bg-white/[0.12]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="flex items-center justify-between gap-2 text-[11px]">
            <button
              type="button"
              onClick={() => onNavigateTab('connectors')}
              className="inline-flex items-center gap-1 font-semibold text-teal-700 dark:text-teal-300 hover:underline cursor-pointer truncate"
            >
              <Phone className="w-3 h-3 shrink-0" />
              <span className="truncate">
                {senderCfg.mode === 'platform_shared'
                  ? 'Sender: Wedding Invite'
                  : `Sender: ${senderCfg.brandName}`}
              </span>
            </button>
            <SalonListPagination
              totalItems={threads.length}
              currentPage={safePage}
              pageSize={pageSize}
              onPageChange={setPage}
              compact
            />
          </div>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain scrollbar-none p-2 pb-24 lg:pb-2 space-y-1">
          {(!wedding || multiMode === 'all') && overviewData ? (
            <>
              {(overviewData.threads || [])
                .filter((mt) => {
                  const q = search.trim().toLowerCase();
                  if (!q) return true;
                  return (
                    mt.householdName.toLowerCase().includes(q) ||
                    mt.weddingTitle.toLowerCase().includes(q) ||
                    mt.phoneE164.toLowerCase().includes(q) ||
                    mt.lastMessageText.toLowerCase().includes(q)
                  );
                })
                .map((mt) => (
                  <button
                    key={mt.threadId}
                    type="button"
                    onClick={() => {
                      setMultiMode(mt.weddingId);
                      setSelectedKey(mt.householdId);
                      setMobileOpenKey(mt.householdId);
                      try {
                        window.localStorage.setItem('tharo_wedding_active_id', mt.weddingId);
                        window.dispatchEvent(new Event('tharo:wedding-active-changed'));
                      } catch {}
                      onWeddingSlugChange?.(mt.weddingSlug);
                    }}
                    className={`w-full rounded-[14px] p-2.5 text-left flex items-start gap-2.5 cursor-pointer ${
                      isDarkMode ? styles.rowCardDark : styles.rowCardLight
                    }`}
                  >
                    <div className="w-10 h-10 rounded-full bg-teal-700/12 dark:bg-teal-400/15 text-teal-800 dark:text-teal-200 flex items-center justify-center text-xs font-bold shrink-0">
                      {mt.householdName.slice(0, 2).toUpperCase()}
                    </div>
                    <div className="flex-1 min-w-0 space-y-0.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[13px] font-semibold text-slate-900 dark:text-white truncate">
                          {mt.householdName}
                        </span>
                        <span className="px-1.5 py-0.5 rounded-md bg-teal-600/10 text-teal-800 dark:text-teal-300 text-[10px] font-semibold shrink-0">
                          {mt.weddingTitle}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500 dark:text-zinc-400 tabular-nums truncate">
                        {mt.phoneE164} · via {mt.wabaLabel}
                        {mt.wabaPhone ? ` (${mt.wabaPhone})` : ''}
                      </p>
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-[11.5px] text-slate-600 dark:text-zinc-300 line-clamp-1">
                          {mt.lastMessageText}
                        </p>
                        {mt.unread && (
                          <span className="w-4 h-4 rounded-full bg-[#25D366] text-white text-[10px] font-bold inline-flex items-center justify-center shrink-0">
                            1
                          </span>
                        )}
                      </div>
                    </div>
                  </button>
                ))}
              {overviewData.pagination && overviewData.pagination.totalPages > 1 && (
                <div className="pt-2 flex justify-center">
                  <SalonListPagination
                    totalItems={overviewData.pagination.total}
                    currentPage={overviewPage}
                    pageSize={overviewData.pagination.limit}
                    onPageChange={setOverviewPage}
                    compact
                  />
                </div>
              )}
              {!overviewLoading && overviewData.threads.length === 0 && (
                <div className="p-6 text-center text-xs text-slate-500 dark:text-zinc-400">
                  No WhatsApp conversations across accessible weddings yet.
                </div>
              )}
            </>
          ) : (
            <>
              {pagedThreads.map((t) => {
            const isSelected = activeThread?.key === t.key;
            const meta = {
              ...(threadMetaByKey[t.key] || {}),
              ...(t.householdId ? chatTimeline?.threadMeta?.[t.householdId] || {} : {}),
            };
            const rowClass = isSelected
              ? isDarkMode
                ? styles.rowCardSelectedDark
                : styles.rowCardSelectedLight
              : isDarkMode
              ? styles.rowCardDark
              : styles.rowCardLight;

            return (
              <button
                key={t.key}
                type="button"
                onClick={() => handleSelectThread(t.key)}
                className={`w-full rounded-[14px] p-2.5 text-left flex items-start gap-2.5 cursor-pointer ${rowClass}`}
              >
                <div className="w-10 h-10 rounded-full bg-teal-700/12 dark:bg-teal-400/15 text-teal-800 dark:text-teal-200 flex items-center justify-center text-xs font-bold shrink-0">
                  {t.initials || 'FM'}
                </div>

                <div className="flex-1 min-w-0 space-y-0.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[13px] font-semibold text-slate-900 dark:text-white whitespace-normal break-words leading-snug">
                      {t.title}
                    </span>
                    <span
                      className={`text-[10.5px] font-semibold capitalize shrink-0 ${
                        t.rsvpStatus === 'confirmed'
                          ? 'text-teal-700 dark:text-teal-300'
                          : t.rsvpStatus === 'declined'
                          ? 'text-rose-600 dark:text-rose-400'
                          : 'text-amber-700 dark:text-amber-300'
                      }`}
                    >
                      {t.rsvpStatus}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-zinc-400 tabular-nums">
                    {t.phone} · {t.side}
                    {meta?.deskTag ? ` · ${meta.deskTag}` : ''}
                  </p>
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-[11.5px] text-slate-600 dark:text-zinc-300 line-clamp-1">
                      {t.snippet}
                    </p>
                    <div className="flex items-center gap-1 shrink-0">
                      {meta?.resolved && (
                        <CheckCheck className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                      )}
                      {t.hasUnreviewedReply && !meta?.resolved && (
                        <span className="w-4 h-4 rounded-full bg-[#25D366] text-white text-[10px] font-bold inline-flex items-center justify-center">
                          1
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              </button>
            );
          })}

          {pagedThreads.length === 0 && (
            <div className="py-12 px-4 text-center text-xs text-slate-500 dark:text-zinc-400">
              No wedding families match this queue filter
            </div>
          )}
            </>
          )}
        </div>
      </div>

      {/* ── COLUMN 2: CONVERSATION CANVAS ── */}
      <div
        className={`@container relative z-10 flex-1 min-w-0 flex flex-col h-full overflow-hidden ${
          isDarkMode ? styles.chatCanvasDark : styles.chatCanvasSalonLight
        } ${mobileOpenKey === null ? 'hidden md:flex' : 'flex'}`}
      >
        {activeThread ? (
          <>
            {/* Frosted Liquid Glass Chat Header (Container-Query Aware & Overflow-Safe) */}
            <header className="relative z-20 px-3 sm:px-4 py-2.5 bg-white/85 dark:bg-[#16161b]/90 backdrop-blur-xl border-b border-slate-200/75 dark:border-white/[0.08] flex items-center justify-between gap-2 shrink-0 min-w-0 overflow-hidden">
              <div className="flex items-center gap-2 flex-1 min-w-0 overflow-hidden">
                <button
                  type="button"
                  onClick={() => setMobileOpenKey(null)}
                  aria-label="Back to wedding inbox"
                  className="md:hidden w-8 h-8 rounded-xl salon-tahoe-control-pill inline-flex items-center justify-center text-slate-700 dark:text-zinc-200 shrink-0 cursor-pointer"
                >
                  <ArrowLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setIsDossierOpen((v) => !v)}
                  className="flex items-center gap-2.5 flex-1 min-w-0 text-left cursor-pointer hover:opacity-90 transition overflow-hidden"
                >
                  <div className="w-9 h-9 rounded-full bg-teal-700/15 dark:bg-teal-400/20 text-teal-800 dark:text-teal-200 flex items-center justify-center text-xs font-bold shrink-0">
                    {activeThread.initials || 'FM'}
                  </div>
                  <div className="min-w-0 flex-1 overflow-hidden">
                    <h2
                      title={activeThread.title}
                      className="text-sm font-semibold text-slate-900 dark:text-white leading-snug truncate"
                    >
                      {activeThread.title}
                    </h2>
                    <p
                      title={`${activeThread.phone} · ${(activeThread.members || []).length} members${activeThread.inviteCode ? ` · Code ${activeThread.inviteCode}` : ''} · ${activeWindow24h.label}`}
                      className="text-[11px] text-slate-500 dark:text-zinc-400 tabular-nums truncate"
                    >
                      {activeThread.phone} · {(activeThread.members || []).length} members
                      {activeThread.inviteCode ? ` · ${activeThread.inviteCode}` : ''}
                      {' · '}
                      <span
                        className={
                          activeWindow24h.open
                            ? 'font-semibold text-teal-700 dark:text-teal-300'
                            : 'font-semibold text-amber-700 dark:text-amber-300'
                        }
                      >
                        {activeWindow24h.label}
                      </span>
                    </p>
                  </div>
                </button>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <div className="hidden @[640px]:block w-32">
                  <SalonSelect
                    aria-label="Assign coordinator desk"
                    value={activeMeta.deskTag || ''}
                    onChange={(e) => updateActiveMeta({ deskTag: e.target.value || undefined })}
                    className="h-8 px-2.5 rounded-xl salon-tahoe-control-pill text-[11px] font-medium text-slate-700 dark:text-zinc-200"
                  >
                    <option value="">Assign Desk</option>
                    <option value="Bride Desk">Bride Desk</option>
                    <option value="Groom Desk">Groom Desk</option>
                    <option value="Hospitality">Hospitality &amp; Rooms</option>
                    <option value="Logistics">Airport Pickups</option>
                  </SalonSelect>
                </div>

                <button
                  type="button"
                  onClick={handleExportThread}
                  data-tahoe-tooltip="Export Conversation Thread"
                  aria-label="Export conversation thread"
                  className="hidden @[440px]:inline-flex w-8 h-8 rounded-xl salon-tahoe-control-pill items-center justify-center text-slate-700 dark:text-zinc-200 cursor-pointer transition"
                >
                  <Download className="w-3.5 h-3.5" />
                </button>

                <button
                  type="button"
                  onClick={() => setIsConvoSearchOpen((v) => !v)}
                  data-tahoe-tooltip="Search inside chat"
                  aria-label="Search inside chat"
                  className={`w-8 h-8 rounded-xl inline-flex items-center justify-center cursor-pointer transition ${
                    isConvoSearchOpen
                      ? 'bg-teal-700 text-white'
                      : 'salon-tahoe-control-pill text-slate-700 dark:text-zinc-200'
                  }`}
                >
                  <Search className="w-3.5 h-3.5" />
                </button>

                {activeThread.phone && (
                  <a
                    href={`tel:${activeThread.phone}`}
                    data-tahoe-tooltip={`Call ${activeThread.phone}`}
                    aria-label={`Call ${activeThread.title}`}
                    className="hidden @[380px]:inline-flex w-8 h-8 rounded-xl salon-tahoe-control-pill items-center justify-center text-slate-700 dark:text-zinc-200"
                  >
                    <Phone className="w-3.5 h-3.5" />
                  </a>
                )}

                <button
                  type="button"
                  onClick={() => updateActiveMeta({ resolved: !activeMeta.resolved })}
                  data-tahoe-tooltip={activeMeta.resolved ? 'Reopen family chat' : 'Mark chat resolved'}
                  aria-label={activeMeta.resolved ? 'Reopen family chat' : 'Mark chat resolved'}
                  className={`h-8 px-2 @[520px]:px-2.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1 cursor-pointer transition ${
                    activeMeta.resolved
                      ? 'bg-teal-700 text-white'
                      : 'salon-tahoe-control-pill text-slate-700 dark:text-zinc-200'
                  }`}
                >
                  <CheckCheck className="w-3.5 h-3.5 shrink-0" />
                  <span className="hidden @[520px]:inline">{activeMeta.resolved ? 'Resolved' : 'Resolve'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setIsDossierOpen((v) => !v)}
                  data-tahoe-tooltip={isDossierOpen ? 'Hide Family Dossier' : 'Open Family Dossier'}
                  aria-label={isDossierOpen ? 'Hide Family Dossier' : 'Open Family Dossier'}
                  className={`w-8 h-8 rounded-xl inline-flex items-center justify-center cursor-pointer transition ${
                    isDossierOpen
                      ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                      : 'salon-tahoe-control-pill text-slate-700 dark:text-zinc-200'
                  }`}
                >
                  <PanelRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </header>

            {isConvoSearchOpen && (
              <div className="relative z-10 px-4 py-2 bg-white/88 dark:bg-[#181920]/90 border-b border-slate-200/75 dark:border-white/[0.08] flex items-center gap-2 shrink-0">
                <Search className="w-3.5 h-3.5 text-slate-400" />
                <input
                  ref={convoSearchInputRef}
                  type="text"
                  value={convoSearch}
                  onChange={(e) => setConvoSearch(e.target.value)}
                  placeholder="Filter messages & internal notes in this conversation..."
                  className="flex-1 bg-transparent text-xs text-slate-900 dark:text-white focus:outline-none"
                />
                {convoSearch && (
                  <button
                    type="button"
                    onClick={() => setConvoSearch('')}
                    className="text-[11px] font-semibold text-teal-700 dark:text-teal-300 cursor-pointer"
                  >
                    Clear
                  </button>
                )}
              </div>
            )}

            {/* Message Feed */}
            <div className="relative z-10 flex-1 min-h-0 overflow-y-auto overscroll-y-contain overscroll-x-none scrollbar-none p-3 sm:p-5 space-y-3">
              {/* Floating Glass Date Capsule */}
              <div className="flex justify-center">
                <span
                  className={`inline-flex items-center px-3 py-0.5 rounded-full text-[10.5px] font-medium text-slate-600 dark:text-zinc-300 ${
                    isDarkMode ? styles.specularPillDark : styles.specularPillLight
                  }`}
                >
                  {wedding?.title || 'Wedding Celebration'} · Live Guest Thread
                </span>
              </div>

              {/* Baseline Invitation Context Banner (shown only before server jobs exist) */}
              {activeServerTimeline.length === 0 && !convoSearch && (
                <div className="flex justify-end">
                  <div className="max-w-[85%] sm:max-w-[74%] rounded-2xl rounded-tr-sm bg-[#d9fdd3] dark:bg-[#005c4b] text-slate-900 dark:text-white px-3.5 py-2.5 shadow-2xs space-y-1">
                    <p className="text-[11px] font-semibold text-teal-800 dark:text-teal-200">
                      {senderCfg.mode === 'platform_shared'
                        ? 'Our Number · Wedding Invite'
                        : `Your Own Number · ${senderCfg.brandName}`}
                    </p>
                    <p className="text-xs leading-relaxed">
                      Warmest greetings {activeThread.title}! Your personalized ceremony timetable, dress palettes, and hospitality details are live on your Guest Portal: {activePortalUrl}
                    </p>
                    <p className="text-[10px] text-right text-slate-600/80 dark:text-zinc-300/80 tabular-nums">
                      Invite Link Ready
                    </p>
                  </div>
                </div>
              )}

              {/* Synced Cross-Device Server WhatsApp History (Invites, Nudges, Prep Reminders, Live Alerts, Webhooks, Notes) */}
              {activeServerTimeline.map((item) =>
                item.direction === 'internal' ? (
                  <div key={item.id} className="flex justify-center">
                    <div className="max-w-md w-full rounded-xl bg-amber-50/95 dark:bg-amber-950/40 border border-amber-200/80 dark:border-amber-500/25 px-3.5 py-2 text-xs text-amber-950 dark:text-amber-100 space-y-1">
                      <div className="flex items-center justify-between gap-2 text-[10px] font-semibold uppercase tracking-wide text-amber-700 dark:text-amber-300">
                        <span className="inline-flex items-center gap-1">
                          <Lock className="w-3 h-3" />
                          {item.stageLabel || 'Internal Team Note (Synced)'}
                        </span>
                        <span className="tabular-nums">
                          {item.createdAt
                            ? new Date(item.createdAt).toLocaleTimeString([], {
                                hour: '2-digit',
                                minute: '2-digit',
                              })
                            : ''}
                        </span>
                      </div>
                      <p className="leading-relaxed whitespace-pre-wrap break-words [overflow-wrap:anywhere]">
                        {item.text}
                      </p>
                    </div>
                  </div>
                ) : item.direction === 'inbound' ? (
                  renderSwipeTrack(
                    { id: item.id, senderName: activeThread.title, text: item.text },
                    false,
                    <div className="max-w-[85%] sm:max-w-[74%] rounded-2xl rounded-tl-sm bg-white dark:bg-[#202c33] text-slate-900 dark:text-zinc-100 px-3.5 py-2.5 shadow-2xs space-y-1.5 border border-slate-200/60 dark:border-white/[0.06]">
                      {item.isAudio ? (
                        <div className="flex items-center gap-2 text-xs">
                          <MicOff className="w-4 h-4 text-teal-700 dark:text-teal-400 shrink-0" />
                          <span className="break-words [overflow-wrap:anywhere]">{item.text}</span>
                        </div>
                      ) : (
                        <p className="text-xs leading-relaxed whitespace-pre-wrap break-words [overflow-wrap:anywhere]">
                          {item.text}
                        </p>
                      )}
                      <p className="text-[10px] text-slate-400 dark:text-zinc-400 tabular-nums">
                        {item.createdAt
                          ? new Date(item.createdAt).toLocaleTimeString([], {
                              hour: '2-digit',
                              minute: '2-digit',
                            })
                          : 'Synced'}
                      </p>
                    </div>
                  )
                ) : (
                  renderSwipeTrack(
                    {
                      id: item.id,
                      senderName:
                        senderCfg.mode === 'platform_shared' ? 'Wedding Invite' : senderCfg.brandName,
                      text: item.text,
                    },
                    true,
                    <div className="max-w-[85%] sm:max-w-[74%] rounded-2xl rounded-tr-sm bg-[#d9fdd3] dark:bg-[#005c4b] text-slate-900 dark:text-white px-3.5 py-2.5 shadow-2xs space-y-1">
                      {item.stageLabel && (
                        <p className="text-[10.5px] font-semibold text-teal-800 dark:text-teal-200">
                          {item.stageLabel}
                        </p>
                      )}
                      <p className="text-xs leading-relaxed whitespace-pre-wrap break-words [overflow-wrap:anywhere]">
                        {item.text}
                      </p>
                      <div className="flex items-center justify-end gap-1 text-[10px] text-slate-600/80 dark:text-zinc-300/80 tabular-nums">
                        <span>
                          {item.deliveryStatus || item.status}
                          {item.createdAt
                            ? ` · ${new Date(item.createdAt).toLocaleTimeString([], {
                                hour: '2-digit',
                                minute: '2-digit',
                              })}`
                            : ''}
                        </span>
                        {item.deliveryStatus === 'read' || item.deliveryStatus === 'delivered' ? (
                          <CheckCheck
                            className={`w-3.5 h-3.5 ${
                              item.deliveryStatus === 'read' ? 'text-sky-600 dark:text-sky-300' : ''
                            }`}
                          />
                        ) : item.status === 'queued' ? (
                          <Clock className="w-3 h-3" />
                        ) : (
                          <Check className="w-3 h-3" />
                        )}
                      </div>
                    </div>
                  )
                )
              )}

              {/* Inbound Household Signal Bubble */}
              {showInboundSignal &&
                renderSwipeTrack(
                  {
                    id: `signal-${activeThread.key}`,
                    senderName: activeThread.title,
                    text: activeThread.replyText || activeThread.snippet,
                  },
                  false,
                  <div className="max-w-[85%] sm:max-w-[74%] rounded-2xl rounded-tl-sm bg-white dark:bg-[#202c33] text-slate-900 dark:text-zinc-100 px-3.5 py-2.5 shadow-2xs space-y-1.5 border border-slate-200/60 dark:border-white/[0.06]">
                    {activeThread.replyType === 'audio' ? (
                      <div className="flex items-center gap-2 text-xs">
                        <MicOff className="w-4 h-4 text-teal-700 dark:text-teal-400 shrink-0" />
                        <span className="break-words [overflow-wrap:anywhere]">
                          Voice note received ({activeThread.replyVoiceMime || 'audio/ogg'}) — audio stays strictly off Tharo servers; tap Open in WhatsApp to listen
                        </span>
                      </div>
                    ) : (
                      <p className="text-xs leading-relaxed whitespace-pre-wrap break-words [overflow-wrap:anywhere]">
                        {activeThread.replyText || activeThread.snippet}
                      </p>
                    )}
                    <p className="text-[10px] text-slate-400 dark:text-zinc-400 tabular-nums">
                      {activeThread.hasUnreviewedReply ? 'Awaiting planner RSVP review' : 'Synced with Wedding CRM'}
                    </p>
                  </div>
                )}

              {/* Chronological Sent Messages & Private Internal Team Notes */}
              {activeLocalEntries.map((entry) =>
                entry.direction === 'internal' ? (
                  <div key={entry.id} className="flex justify-center">
                    <div className="max-w-md w-full rounded-xl bg-amber-50/95 dark:bg-amber-950/40 border border-amber-200/80 dark:border-amber-500/25 px-3.5 py-2 text-xs text-amber-950 dark:text-amber-100 space-y-1">
                      <div className="flex items-center justify-between gap-2 text-[10px] font-semibold uppercase tracking-wide text-amber-700 dark:text-amber-300">
                        <span className="inline-flex items-center gap-1">
                          <Lock className="w-3 h-3" />
                          Internal Team Note (Hidden from Guest)
                        </span>
                        <span className="tabular-nums">
                          {new Date(entry.createdAt).toLocaleTimeString([], {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                      </div>
                      <p className="leading-relaxed whitespace-pre-wrap break-words [overflow-wrap:anywhere]">
                        {entry.text}
                      </p>
                    </div>
                  </div>
                ) : (
                  renderSwipeTrack(
                    {
                      id: `loc-${entry.id}`,
                      senderName:
                        senderCfg.mode === 'platform_shared' ? 'Wedding Invite' : senderCfg.brandName,
                      text: entry.text,
                    },
                    true,
                    <div className="max-w-[85%] sm:max-w-[74%] rounded-2xl rounded-tr-sm bg-[#d9fdd3] dark:bg-[#005c4b] text-slate-900 dark:text-white px-3.5 py-2.5 shadow-2xs space-y-1">
                      {entry.channelLabel && (
                        <p className="text-[10.5px] font-semibold text-teal-800 dark:text-teal-200">
                          {entry.channelLabel}
                        </p>
                      )}
                      <p className="text-xs leading-relaxed whitespace-pre-wrap break-words [overflow-wrap:anywhere]">
                        {entry.text}
                      </p>
                      <p className="text-[10px] text-right text-slate-600/80 dark:text-zinc-300/80 tabular-nums">
                        {new Date(entry.createdAt).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </p>
                    </div>
                  )
                )
              )}

              {/* Planner Quick 1-Tap RSVP Triage Card */}
              {!activeThread.isUnlinked && (
                <div className="rounded-2xl bg-white/92 dark:bg-[#181920]/92 backdrop-blur-md border border-slate-200/80 dark:border-white/[0.08] p-3 flex flex-wrap items-center justify-between gap-2.5">
                  <div className="text-xs text-slate-700 dark:text-zinc-300">
                    Official RSVP Action for <strong className="text-slate-900 dark:text-white">{activeThread.title}</strong>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleApplyThreadRsvp('attending')}
                      className="h-8 px-3 rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Apply Attending</span>
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleApplyThreadRsvp('declined')}
                      className="h-8 px-3 rounded-xl salon-tahoe-control-pill text-slate-700 dark:text-zinc-200 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <XCircle className="w-3.5 h-3.5" />
                      <span>Declined</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onNavigateTab('broadcast')}
                      className="h-8 px-3 rounded-xl salon-tahoe-control-pill text-slate-700 dark:text-zinc-200 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>Broadcast</span>
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Bottom Floating Specular Glass Composer (Matches ChatsView.tsx Feature Set) */}
            <div className="relative z-20 px-3 sm:px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] lg:pb-3 pt-1.5 shrink-0">
              {/* Expandable Quick Actions Shelf (Snippets / Approved Templates / Interactive Flows) */}
              {showQuickActions && (
                <div className="mb-2 rounded-2xl bg-white/95 dark:bg-[#181922]/96 backdrop-blur-xl border border-slate-200/85 dark:border-white/12 shadow-xl p-3 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="inline-flex items-center gap-1">
                      {(
                        [
                          { id: 'snippets', label: 'Quick Snippets', icon: <FileText className="w-3 h-3" /> },
                          { id: 'templates', label: 'Wedding Templates', icon: <Sparkles className="w-3 h-3" /> },
                          { id: 'flows', label: 'Guest Flows', icon: <Workflow className="w-3 h-3" /> },
                        ] as const
                      ).map((tab) => (
                        <button
                          key={tab.id}
                          type="button"
                          onClick={() => setQuickPanelTab(tab.id)}
                          className={`h-7 px-2.5 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer transition ${
                            quickPanelTab === tab.id
                              ? 'bg-teal-700 text-white'
                              : 'bg-slate-100 dark:bg-white/[0.06] text-slate-600 dark:text-zinc-300'
                          }`}
                        >
                          {tab.icon}
                          <span>{tab.label}</span>
                        </button>
                      ))}
                    </div>

                    <button
                      type="button"
                      onClick={handlePipoSuggestReply}
                      className="h-7 px-2.5 rounded-lg bg-indigo-600/12 dark:bg-indigo-400/15 text-indigo-700 dark:text-indigo-300 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer hover:bg-indigo-600/20"
                    >
                      <Sparkles className="w-3 h-3" />
                      <span>Pipo Draft Reply</span>
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-40 overflow-y-auto scrollbar-none">
                    {quickPanelTab === 'snippets' &&
                      QUICK_WEDDING_SNIPPETS.map((sn) => (
                        <button
                          key={sn.id}
                          type="button"
                          onClick={() =>
                            handleInsertText(
                              sn.build({
                                salutation: activeThread.salutation,
                                householdName: activeThread.householdName,
                                portalUrl: activePortalUrl,
                                inviteCode: activeThread.inviteCode,
                              })
                            )
                          }
                          className="text-left rounded-xl p-2 bg-slate-50/90 dark:bg-white/[0.04] hover:bg-teal-50/70 dark:hover:bg-teal-500/10 border border-slate-200/70 dark:border-white/10 transition cursor-pointer"
                        >
                          <p className="text-[11px] font-semibold text-slate-900 dark:text-white">{sn.label}</p>
                        </button>
                      ))}

                    {quickPanelTab === 'templates' &&
                      weddingTemplates.map((tpl) => (
                        <button
                          key={tpl.id}
                          type="button"
                          onClick={() =>
                            handleInsertText(
                              tpl.body
                                .replaceAll('{{salutation}}', activeThread.salutation)
                                .replaceAll('{{household_name}}', activeThread.householdName)
                                .replaceAll('{{member_name}}', activeThread.householdName)
                                .replaceAll('{{portal_link}}', activePortalUrl)
                            )
                          }
                          className="text-left rounded-xl p-2 bg-slate-50/90 dark:bg-white/[0.04] hover:bg-teal-50/70 dark:hover:bg-teal-500/10 border border-slate-200/70 dark:border-white/10 transition cursor-pointer"
                        >
                          <p className="text-[11px] font-semibold text-slate-900 dark:text-white">{tpl.title}</p>
                          <p className="text-[10px] font-mono text-slate-500 dark:text-zinc-400 truncate">{tpl.name}</p>
                        </button>
                      ))}

                    {quickPanelTab === 'flows' &&
                      QUICK_WEDDING_FLOWS.map((fl) => (
                        <button
                          key={fl.id}
                          type="button"
                          onClick={() => handleInsertText(fl.message(activePortalUrl))}
                          className="text-left rounded-xl p-2 bg-slate-50/90 dark:bg-white/[0.04] hover:bg-teal-50/70 dark:hover:bg-teal-500/10 border border-slate-200/70 dark:border-white/10 transition cursor-pointer"
                        >
                          <p className="text-[11px] font-semibold text-slate-900 dark:text-white">{fl.label}</p>
                        </button>
                      ))}
                  </div>
                </div>
              )}

              {slashQueryMatch && slashQueryMatch.items.length > 0 && (
                <div className="mb-2 rounded-2xl bg-white/95 dark:bg-[#1b1c22]/96 backdrop-blur-xl border border-slate-200/85 dark:border-white/[0.1] shadow-lg p-2 space-y-1">
                  <div className="px-2 py-0.5 text-[10.5px] font-semibold text-slate-500 dark:text-zinc-400">
                    Slash Snippets &amp; Templates (Click or press Tab to insert)
                  </div>
                  {slashQueryMatch.items.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => applySlashCommand(item.text)}
                      className="w-full text-left px-2.5 py-1.5 rounded-xl hover:bg-teal-50/80 dark:hover:bg-teal-500/15 flex items-center justify-between gap-2 cursor-pointer transition"
                    >
                      <span className="text-xs font-semibold text-slate-900 dark:text-white">
                        {item.label}
                      </span>
                      <span className="text-[10.5px] font-mono text-teal-700 dark:text-teal-300 shrink-0">
                        {item.cmd}
                      </span>
                    </button>
                  ))}
                </div>
              )}

              {scheduleSendOpen && !isInternalNoteMode && activeThread.householdId && (
                <div className="mb-2 rounded-2xl bg-white/92 dark:bg-[#1a1b22]/95 border border-slate-200/80 dark:border-white/[0.1] p-2.5 flex flex-wrap items-center gap-2">
                  <span className="text-[11px] font-semibold text-slate-700 dark:text-zinc-200 inline-flex items-center gap-1">
                    <CalendarClock className="w-3.5 h-3.5 text-teal-700 dark:text-teal-400" />
                    Schedule 1:1 Send:
                  </span>
                  <div className="w-36">
                    <SalonDatePicker
                      value={scheduleSendDate}
                      onValueChange={setScheduleSendDate}
                      className="w-full h-8 rounded-xl"
                    />
                  </div>
                  <div className="w-28">
                    <SalonTimePicker
                      value={scheduleSendTime}
                      onValueChange={setScheduleSendTime}
                      className="w-full h-8 rounded-xl"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => setScheduleSendOpen(false)}
                    className="ml-auto text-[11px] font-semibold text-slate-500 hover:text-slate-800 dark:text-zinc-400 dark:hover:text-white cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              )}

              {isInternalNoteMode && (
                <div className="mb-1.5 px-3 py-1.5 rounded-xl bg-amber-100/90 dark:bg-amber-950/60 border border-amber-300/70 dark:border-amber-500/30 text-[11px] font-semibold text-amber-950 dark:text-amber-200 flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5">
                    <Lock className="w-3.5 h-3.5" />
                    Private Internal Team Note Mode — only visible to planners
                  </span>
                  <button
                    type="button"
                    onClick={() => setIsInternalNoteMode(false)}
                    className="underline cursor-pointer"
                  >
                    Switch to Guest Reply
                  </button>
                </div>
              )}

              {replyingToMessage && !isInternalNoteMode && (
                <div className="mb-2 rounded-2xl bg-white/92 dark:bg-[#1a1b22]/95 border border-slate-200/80 dark:border-white/[0.1] border-l-4 border-l-teal-600 px-3 py-2 flex items-start justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => scrollToQuotedMessage(replyingToMessage.id)}
                    className="min-w-0 flex-1 text-left cursor-pointer"
                  >
                    <p className="text-[11px] font-semibold text-teal-700 dark:text-teal-300">
                      Replying to {replyingToMessage.senderName}
                    </p>
                    <p className="text-[11.5px] text-slate-600 dark:text-zinc-300 max-h-10 overflow-y-auto scrollbar-none whitespace-normal break-words [overflow-wrap:anywhere]">
                      {replyingToMessage.text}
                    </p>
                  </button>
                  <button
                    type="button"
                    onClick={() => setReplyingToMessage(null)}
                    aria-label="Cancel quoted reply"
                    className="w-6 h-6 rounded-lg hover:bg-slate-200/70 dark:hover:bg-white/10 flex items-center justify-center text-slate-500 dark:text-zinc-400 shrink-0 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              <div
                className={`px-2.5 py-2 rounded-[22px] flex flex-col gap-1.5 ${
                  isInternalNoteMode
                    ? 'bg-amber-50/95 dark:bg-amber-950/45 border border-amber-300/75 dark:border-amber-500/35 shadow-sm'
                    : isDarkMode
                    ? styles.floatingComposerDark
                    : styles.floatingComposerLight
                }`}
              >
                <div className="flex items-end gap-1.5 min-w-0">
                  <button
                    type="button"
                    onClick={() => {
                      setIsEmojiPickerOpen(false);
                      setShowQuickActions((v) => !v);
                    }}
                    data-tahoe-tooltip="Templates, Snippets, Flows & Pipo"
                    aria-label="Toggle quick actions"
                    className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 transition cursor-pointer ${
                      showQuickActions
                        ? 'bg-teal-700/15 text-teal-700 dark:text-teal-300 rotate-45'
                        : `${isDarkMode ? styles.specularPillDark : styles.specularPillLight} text-slate-600 dark:text-zinc-300`
                    }`}
                  >
                    <Plus className="w-4 h-4 transition-transform duration-200" />
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setIsInternalNoteMode((v) => !v);
                      setScheduleSendOpen(false);
                    }}
                    data-tahoe-tooltip="Toggle private internal note"
                    aria-label="Toggle private internal note"
                    className={`hidden @[540px]:flex w-9 h-9 rounded-full items-center justify-center shrink-0 transition cursor-pointer ${
                      isInternalNoteMode
                        ? 'bg-amber-500 text-white'
                        : `${isDarkMode ? styles.specularPillDark : styles.specularPillLight} text-slate-600 dark:text-zinc-300`
                    }`}
                  >
                    <Lock className="w-4 h-4" />
                  </button>

                  {!isInternalNoteMode && activeThread.householdId && (
                    <button
                      type="button"
                      onClick={() => setScheduleSendOpen((v) => !v)}
                      data-tahoe-tooltip="Schedule 1:1 WhatsApp send"
                      aria-label="Schedule 1:1 WhatsApp send"
                      className={`hidden @[540px]:flex w-9 h-9 rounded-full items-center justify-center shrink-0 transition cursor-pointer ${
                        scheduleSendOpen
                          ? 'bg-teal-700 text-white'
                          : `${isDarkMode ? styles.specularPillDark : styles.specularPillLight} text-slate-600 dark:text-zinc-300`
                      }`}
                    >
                      <CalendarClock className="w-4 h-4" />
                    </button>
                  )}

                  <textarea
                    ref={composerRef}
                    rows={1}
                    value={draftReply}
                    onChange={(e) => setDraftReply(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Tab' && slashQueryMatch && slashQueryMatch.items.length > 0) {
                        e.preventDefault();
                        applySlashCommand(slashQueryMatch.items[0].text);
                        return;
                      }
                      if (e.key === 'Enter' && !e.shiftKey) {
                        e.preventDefault();
                        void handleSendComposer('cloud_or_wa');
                      }
                    }}
                    placeholder={
                      isInternalNoteMode
                        ? `Write internal coordinator note about ${activeThread.title}`
                        : `Message ${activeThread.title} or type / for snippets`
                    }
                    className="flex-1 min-w-0 min-h-[36px] max-h-[124px] px-2.5 py-2 bg-transparent text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none resize-none leading-snug overflow-y-auto"
                  />

                  <button
                    ref={emojiTriggerRef}
                    type="button"
                    onClick={() => {
                      setShowQuickActions(false);
                      setIsEmojiPickerOpen((v) => !v);
                    }}
                    data-tahoe-tooltip="Insert emoji"
                    aria-label="Open emoji picker"
                    className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 transition cursor-pointer ${
                      isEmojiPickerOpen
                        ? 'bg-teal-700/15 text-teal-700 dark:text-teal-300'
                        : `${isDarkMode ? styles.specularPillDark : styles.specularPillLight} text-slate-600 dark:text-zinc-300`
                    }`}
                  >
                    <Smile className="w-4 h-4" />
                  </button>

                  {!isInternalNoteMode && activeThread.phone && (
                    <button
                      type="button"
                      disabled={!draftReply.trim()}
                      onClick={() => void handleSendComposer('wa_direct')}
                      data-tahoe-tooltip="Send via WhatsApp Web/App"
                      className="hidden @[540px]:inline-flex h-9 px-2.5 rounded-xl salon-tahoe-control-pill text-[11px] font-semibold text-slate-700 dark:text-zinc-200 items-center gap-1 disabled:opacity-40 cursor-pointer shrink-0"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      <span className="hidden lg:inline">WA App</span>
                    </button>
                  )}

                  <button
                    type="button"
                    disabled={busy || !draftReply.trim()}
                    onClick={() =>
                      void handleSendComposer(
                        !isInternalNoteMode && !activeThread.householdId ? 'wa_direct' : 'cloud_or_wa'
                      )
                    }
                    className={`h-9 px-3.5 rounded-full text-white text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-45 cursor-pointer shrink-0 ${
                      isInternalNoteMode ? 'bg-amber-600 hover:bg-amber-700' : 'bg-[#008069] hover:bg-[#00725c]'
                    }`}
                  >
                    {scheduleSendOpen && !isInternalNoteMode ? (
                      <Clock className="w-3.5 h-3.5" />
                    ) : (
                      <Send className="w-3.5 h-3.5" />
                    )}
                    <span className="hidden sm:inline">
                      {isInternalNoteMode
                        ? 'Save Note'
                        : scheduleSendOpen
                        ? 'Schedule'
                        : activeThread.householdId
                        ? 'Send'
                        : 'Open in WhatsApp'}
                    </span>
                  </button>
                </div>

                {/* Adaptive Secondary Row when Column 2 < 540px (phones / open Dossier + Pipo split) */}
                <div className="flex @[540px]:hidden flex-wrap items-center justify-between gap-1.5 pt-1.5 border-t border-slate-200/60 dark:border-white/[0.08] px-0.5">
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setIsInternalNoteMode((v) => !v);
                        setScheduleSendOpen(false);
                      }}
                      data-tahoe-tooltip="Toggle private internal note"
                      aria-label="Toggle private internal note"
                      className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 transition cursor-pointer ${
                        isInternalNoteMode
                          ? 'bg-amber-500 text-white'
                          : `${isDarkMode ? styles.specularPillDark : styles.specularPillLight} text-slate-600 dark:text-zinc-300`
                      }`}
                    >
                      <Lock className="w-3.5 h-3.5" />
                    </button>
                    {!isInternalNoteMode && activeThread.householdId && (
                      <button
                        type="button"
                        onClick={() => setScheduleSendOpen((v) => !v)}
                        data-tahoe-tooltip="Schedule 1:1 WhatsApp send"
                        aria-label="Schedule 1:1 WhatsApp send"
                        className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 transition cursor-pointer ${
                          scheduleSendOpen
                            ? 'bg-teal-700 text-white'
                            : `${isDarkMode ? styles.specularPillDark : styles.specularPillLight} text-slate-600 dark:text-zinc-300`
                        }`}
                      >
                        <CalendarClock className="w-3.5 h-3.5" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={handlePipoSuggestReply}
                      data-tahoe-tooltip="Pipo Draft Reply"
                      aria-label="Pipo Draft Reply"
                      className={`h-7 px-2 rounded-full inline-flex items-center gap-1 text-[11px] font-semibold cursor-pointer ${
                        isDarkMode ? styles.specularPillDark : styles.specularPillLight
                      } text-indigo-700 dark:text-indigo-300`}
                    >
                      <Sparkles className="w-3 h-3" />
                      <span>Pipo</span>
                    </button>
                  </div>
                  {!isInternalNoteMode && activeThread.phone && (
                    <button
                      type="button"
                      disabled={!draftReply.trim()}
                      onClick={() => void handleSendComposer('wa_direct')}
                      className="h-7 px-2 rounded-lg salon-tahoe-control-pill text-[11px] font-semibold text-slate-700 dark:text-zinc-200 inline-flex items-center gap-1 disabled:opacity-40 cursor-pointer"
                    >
                      <ExternalLink className="w-3 h-3" />
                      <span>WA App</span>
                    </button>
                  )}
                </div>
              </div>

              <WhatsAppEmojiPicker
                open={isEmojiPickerOpen}
                anchorEl={emojiTriggerRef.current}
                onClose={() => setIsEmojiPickerOpen(false)}
                onSelectEmoji={(em) => setDraftReply((p) => `${p}${em}`)}
              />
            </div>
          </>
        ) : (
          <div className="relative z-10 m-auto text-center p-8 space-y-2">
            <MessageSquare className="w-8 h-8 mx-auto text-slate-400" />
            <p className="text-sm font-semibold text-slate-900 dark:text-white">
              Select a Wedding Household Thread
            </p>
            <p className="text-xs text-slate-500 dark:text-zinc-400 max-w-xs mx-auto">
              Only active Event Planner OS families appear here with zero Clinic or Salon contacts
            </p>
          </div>
        )}
      </div>

      {/* ── COLUMN 3: FAMILY CRM DOSSIER DRAWER (Inline at >= 2xl, Overlay below 2xl to prevent middle pane squish) ── */}
      {activeThread && isDossierOpen && (
        <>
          <div
            onClick={() => setIsDossierOpen(false)}
            aria-hidden="true"
            className="hidden max-2xl:block absolute inset-0 z-20 bg-black/[0.08]"
          />
          <aside
            className={`relative z-30 w-[min(324px,90vw)] h-full border-l border-slate-200/75 dark:border-white/[0.08] flex flex-col shrink-0 overflow-hidden ${
              isDarkMode ? styles.sidebarGlassDark : styles.sidebarGlassLight
            } max-2xl:absolute max-2xl:right-0 max-2xl:top-0 max-2xl:shadow-2xl`}
          >
          <div className="px-4 py-3 border-b border-slate-200/60 dark:border-white/10 flex items-center justify-between gap-2 shrink-0">
            <div className="min-w-0">
              <h3 className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                Family Hospitality Dossier
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-zinc-400 truncate">
                {activeThread.isUnlinked ? 'Unlisted WhatsApp Number' : 'Live Wedding CRM Profile'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setIsDossierOpen(false)}
              aria-label="Close family dossier"
              className="w-7 h-7 rounded-lg hover:bg-slate-200/70 dark:hover:bg-white/10 inline-flex items-center justify-center cursor-pointer"
            >
              <X className="w-4 h-4 text-slate-600 dark:text-zinc-300" />
            </button>
          </div>

          <div className="flex-1 min-h-0 overflow-y-auto scrollbar-none p-3.5 space-y-3">
            {/* Unlinked -> Save as New Household Quick Form */}
            {activeThread.isUnlinked ? (
              <form
                onSubmit={handleConvertUnlinkedToHousehold}
                className="salon-tahoe-inset-well rounded-2xl p-3 space-y-2.5"
              >
                <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-white">
                  <UserPlus className="w-3.5 h-3.5 text-teal-600" />
                  <span>Convert Number to Wedding Household</span>
                </div>
                <input
                  type="text"
                  required
                  value={convertName}
                  onChange={(e) => setConvertName(e.target.value)}
                  placeholder="Family / Guest Name"
                  className="w-full h-8 rounded-lg bg-white/85 dark:bg-white/[0.06] border border-slate-200/80 dark:border-white/10 px-2.5 text-xs"
                />
                <SalonSelect
                  value={convertSide}
                  onChange={(e) => setConvertSide(e.target.value as any)}
                  className="w-full h-8 rounded-lg bg-white/85 dark:bg-white/[0.06] border border-slate-200/80 dark:border-white/10 px-2.5 text-xs"
                >
                  <option value="bride">Bride Side</option>
                  <option value="groom">Groom Side</option>
                  <option value="both">Common / VIP</option>
                </SalonSelect>
                <button
                  type="submit"
                  disabled={busy}
                  className="w-full h-8 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold cursor-pointer"
                >
                  {busy ? 'Saving...' : 'Save into Wedding CRM'}
                </button>
              </form>
            ) : (
              <>
                {/* Pipo Hospitality Summary Brief */}
                <div className="salon-tahoe-inset-well rounded-2xl p-3 space-y-2">
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <span className="font-semibold text-slate-800 dark:text-zinc-100 inline-flex items-center gap-1">
                      <Sparkles className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                      Pipo Family Brief
                    </span>
                    <span className="font-semibold uppercase text-[10px] text-teal-700 dark:text-teal-300">
                      {activeThread.vipTier} · {activeThread.side}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-600 dark:text-zinc-300 leading-relaxed tabular-nums">
                    RSVP <strong className="text-slate-900 dark:text-white">{activeThread.rsvpStatus}</strong> ·{' '}
                    {activeThread.members.length} member(s) ·{' '}
                    {activeAssignedRooms.length > 0
                      ? `${activeAssignedRooms.length} suite(s) mapped`
                      : 'Suite pending'} ·{' '}
                    {activePickupBatch ? 'Pickup assigned' : 'Pickup pending'}
                  </p>
                  <button
                    type="button"
                    onClick={handlePipoSuggestReply}
                    className="w-full h-7 rounded-lg bg-teal-700/12 dark:bg-teal-400/15 hover:bg-teal-700/20 text-teal-800 dark:text-teal-200 text-[11px] font-semibold inline-flex items-center justify-center gap-1 cursor-pointer"
                  >
                    <Sparkles className="w-3 h-3" />
                    <span>Draft Pipo Hospitality Reply</span>
                  </button>
                </div>

                {/* Invite Code & Guest Portal Share */}
                <div className="salon-tahoe-inset-well rounded-2xl p-3 space-y-2">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="font-semibold text-slate-700 dark:text-zinc-200 inline-flex items-center gap-1">
                      <KeyRound className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                      Family Invite Code
                    </span>
                    <span className="font-mono font-bold text-slate-900 dark:text-white">
                      {activeThread.inviteCode || 'Pending'}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleCopyValue('portal', activePortalUrl, 'Guest portal link')}
                      className="h-7 rounded-lg bg-white/85 dark:bg-white/[0.06] border border-slate-200/80 dark:border-white/10 text-[11px] font-semibold text-slate-700 dark:text-zinc-200 inline-flex items-center justify-center gap-1 cursor-pointer"
                    >
                      {copiedToken === 'portal' ? <Check className="w-3 h-3 text-teal-600" /> : <Copy className="w-3 h-3" />}
                      <span>Copy Link</span>
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleResetFamilyCode()}
                      className="h-7 rounded-lg bg-white/85 dark:bg-white/[0.06] border border-slate-200/80 dark:border-white/10 text-[11px] font-semibold text-slate-700 dark:text-zinc-200 inline-flex items-center justify-center gap-1 cursor-pointer"
                    >
                      <RefreshCw className="w-3 h-3" />
                      <span>New Code</span>
                    </button>
                  </div>
                </div>

                {/* Members & Dietary Preferences */}
                <div className="salon-tahoe-inset-well rounded-2xl p-3 space-y-2">
                  <div className="flex items-center justify-between text-[11px] font-semibold text-slate-800 dark:text-zinc-100">
                    <span className="inline-flex items-center gap-1">
                      <Utensils className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                      Members &amp; Dietary ({activeThread.members.length})
                    </span>
                    <button
                      type="button"
                      onClick={() => onNavigateWeddingSubTab('households')}
                      className="text-teal-700 dark:text-teal-300 hover:underline cursor-pointer"
                    >
                      Edit All
                    </button>
                  </div>
                  <div className="space-y-1.5 max-h-40 overflow-y-auto scrollbar-none">
                    {activeThread.members.map((m: any, idx: number) => (
                      <div
                        key={`${m._id || m.fullName || m.name}-${idx}`}
                        className="rounded-lg bg-white/80 dark:bg-white/[0.04] px-2.5 py-1.5 flex items-center justify-between gap-2 text-[11px]"
                      >
                        <span className="font-medium text-slate-900 dark:text-white truncate">{m.fullName || m.name}</span>
                        <span className="text-[10px] font-semibold text-slate-500 dark:text-zinc-400 shrink-0">
                          {Array.isArray(m.dietaryTags) && m.dietaryTags.length > 0
                            ? m.dietaryTags.join(', ')
                            : m.dietary || 'Vegetarian'}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Assigned Hotel Suite & Reveal Lock */}
                <div className="salon-tahoe-inset-well rounded-2xl p-3 space-y-2">
                  <div className="flex items-center justify-between text-[11px] font-semibold text-slate-800 dark:text-zinc-100">
                    <span className="inline-flex items-center gap-1">
                      <BedDouble className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                      Room &amp; Reveal Lock
                    </span>
                    <button
                      type="button"
                      onClick={() => onNavigateWeddingSubTab('rooms')}
                      className="text-teal-700 dark:text-teal-300 hover:underline cursor-pointer"
                    >
                      Rooms
                    </button>
                  </div>
                  {activeAssignedRooms.length > 0 ? (
                    <div className="space-y-1.5">
                      {activeAssignedRooms.map((r: any) => {
                        const isDraft = r.visibility === 'draft_assigned';
                        return (
                          <div
                            key={String(r._id)}
                            className="rounded-lg bg-white/80 dark:bg-white/[0.04] p-2 flex items-center justify-between gap-2 text-[11px]"
                          >
                            <div className="min-w-0">
                              <p className="font-semibold text-slate-900 dark:text-white tabular-nums truncate">
                                Room {r.roomNumber} · {r.hotelName}
                              </p>
                              <p className="text-[10px] text-slate-500 dark:text-zinc-400">
                                {isDraft ? 'Hidden Draft (Reveal Locked)' : 'Published to Guest Portal'}
                              </p>
                            </div>
                            {isDraft ? (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => void handlePublishDraftRooms([String(r._id)])}
                                className="h-6 px-2 rounded-md bg-teal-700 hover:bg-teal-800 text-white text-[10px] font-semibold inline-flex items-center gap-1 cursor-pointer shrink-0"
                              >
                                <Unlock className="w-2.5 h-2.5" />
                                Publish
                              </button>
                            ) : (
                              <CheckCircle2 className="w-3.5 h-3.5 text-teal-600 shrink-0" />
                            )}
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                      No room allotted yet for this family
                    </p>
                  )}
                </div>

                {/* Arrival Pickup Dispatch */}
                <div className="salon-tahoe-inset-well rounded-2xl p-3 space-y-1.5">
                  <div className="flex items-center justify-between text-[11px] font-semibold text-slate-800 dark:text-zinc-100">
                    <span className="inline-flex items-center gap-1">
                      <Car className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                      Airport / Rail Pickup
                    </span>
                    <button
                      type="button"
                      onClick={() => onNavigateWeddingSubTab('pickups')}
                      className="text-teal-700 dark:text-teal-300 hover:underline cursor-pointer"
                    >
                      Pickups
                    </button>
                  </div>
                  {activePickupBatch ? (
                    <p className="text-[11px] text-slate-600 dark:text-zinc-300 tabular-nums">
                      {activePickupBatch.batchLabel} · Driver {activePickupBatch.driverName || 'TBA'} ({activePickupBatch.vehiclePlate || activePickupBatch.vehicleLabel})
                    </p>
                  ) : (
                    <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                      No pickup batch assigned yet
                    </p>
                  )}
                </div>
              </>
            )}

            {/* Coordinator Notes & Tag */}
            <div className="salon-tahoe-inset-well rounded-2xl p-3 space-y-2">
              <div className="flex items-center gap-1 text-[11px] font-semibold text-slate-800 dark:text-zinc-100">
                <Tag className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                <span>Coordinator Notes</span>
              </div>
              <textarea
                rows={3}
                value={crmNoteDraft}
                onChange={(e) => setCrmNoteDraft(e.target.value)}
                placeholder="Special requests, VIP hamper, elderly pickup note..."
                className="w-full rounded-xl bg-white/85 dark:bg-white/[0.06] border border-slate-200/80 dark:border-white/10 p-2 text-[11px] text-slate-900 dark:text-white focus:outline-none"
              />
              <button
                type="button"
                onClick={() => {
                  updateActiveMeta({ notes: crmNoteDraft });
                  setNotice('Saved coordinator CRM note');
                }}
                className="w-full h-7 rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-[11px] font-semibold cursor-pointer"
              >
                Save Family Note
              </button>
            </div>
          </div>
        </aside>
        </>
      )}

      <SalonNoticeToast notice={noticeToast} onDismiss={() => setNoticeToast(null)} />
    </div>
  );
}
