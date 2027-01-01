'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, MotionConfig } from 'framer-motion';
import {
  Ban,
  CalendarClock,
  ChevronDown,
  Clock,
  FileText,
  Lock,
  Plus,
  Send,
  Slash,
  Smile,
  Sparkles,
  X,
} from 'lucide-react';
import styles from '@/components/chats/ChatsView.module.css';
import { WhatsAppEmojiPicker } from '@/components/chats/WhatsAppEmojiPicker';
import { WeddingAnchoredPopover } from '../shell/WeddingAnchoredPopover';
import { SalonDatePicker } from '@/components/salon/shared/SalonDatePicker';
import { normalizeCeremonyState } from '../shared/weddingStatusCanonical';
import { SalonTimePicker } from '@/components/salon/shared/SalonTimePicker';
import { localDateTimeInZoneToIso } from '../planner/weddingTopBarShared';
import type { WeddingChatMessageItem, WeddingChatThread } from './useWeddingChats';

interface WeddingComposerQuickBarProps {
  thread: WeddingChatThread;
  weddingId?: string;
  weddingTitle?: string;
  ceremonies?: any[];
  venueTimezone?: string;
  templates: any[];
  customSnippets?: Array<{ _id: string; title: string; shortcut: string; body: string }>;
  scheduledCount?: number;
  sending: boolean;
  isReadOnly?: boolean;
  isDarkMode?: boolean;
  compactDrawerMode?: boolean;
  consumeEscapeRef?: React.MutableRefObject<(() => boolean) | null>;
  focusComposerRef?: React.MutableRefObject<(() => void) | null>;
  replyingTo?: WeddingChatMessageItem | null;
  onClearReply?: () => void;
  onDraftChange?: (threadKey: string, draftText: string) => void;
  onAiDraft?: (mode: 'polish' | 'warm' | 'concise' | 'hindi_hinglish' | 'magic_reply', draftText: string) => Promise<string>;
  onOpenSnippetsModal?: () => void;
  onOpenScheduledQueue?: () => void;
  onSend: (payload: {
    text: string;
    isInternalNote?: boolean;
    templateName?: string;
    scheduledFor?: string;
    replyToWamid?: string;
    quotedText?: string;
    quotedSender?: string;
  }) => Promise<void>;
}

interface WeddingSnippetOption {
  code: string;
  label: string;
  content: string;
  disabled?: boolean;
  disabledReason?: string;
}

interface SlashTriggerState {
  start: number;
  end: number;
  query: string;
}

function getActiveCeremony(ceremonies: any[]): any | null {
  return (
    ceremonies.find((c) => normalizeCeremonyState(c?.state) === 'live') ||
    ceremonies.find((c) => normalizeCeremonyState(c?.state) === 'scheduled') ||
    ceremonies[0] ||
    null
  );
}

function formatCeremonyClock(startTime: any, venueTimezone: string): string {
  if (!startTime) return '';
  try {
    return new Date(startTime).toLocaleTimeString('en-IN', {
      timeZone: venueTimezone,
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    });
  } catch {
    return '';
  }
}

export function WeddingComposerQuickBar({
  thread,
  weddingId,
  weddingTitle = 'Wedding Celebration',
  ceremonies = [],
  venueTimezone = 'Asia/Kolkata',
  templates,
  customSnippets = [],
  scheduledCount = 0,
  sending,
  isReadOnly = false,
  isDarkMode = false,
  compactDrawerMode = false,
  consumeEscapeRef,
  focusComposerRef,
  replyingTo,
  onClearReply,
  onDraftChange,
  onAiDraft,
  onOpenSnippetsModal,
  onOpenScheduledQueue,
  onSend,
}: WeddingComposerQuickBarProps) {
  const draftStorageKey = `tharo_wed_chat_draft_${weddingId || 'default'}_${thread.key}`;
  const [text, setText] = useState('');
  const [isPrivateNote, setIsPrivateNote] = useState(false);
  const [selectedTemplate, setSelectedTemplate] = useState<any | null>(null);
  const [quickOpen, setQuickOpen] = useState(false);
  const [toolsOpen, setToolsOpen] = useState(false);
  const [emojiOpen, setEmojiOpen] = useState(false);
  const [scheduleOpen, setScheduleOpen] = useState(false);
  const [aiOpen, setAiOpen] = useState(false);
  const [aiBusy, setAiBusy] = useState(false);
  const [scheduleDate, setScheduleDate] = useState('');
  const [scheduleTime, setScheduleTime] = useState('10:00');
  const [scheduleError, setScheduleError] = useState<string | null>(null);
  const [slashState, setSlashState] = useState<SlashTriggerState | null>(null);
  const [slashActiveIdx, setSlashActiveIdx] = useState(0);

  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const plusBtnRef = useRef<HTMLButtonElement | null>(null);
  const toolsBtnRef = useRef<HTMLButtonElement | null>(null);
  const emojiBtnRef = useRef<HTMLButtonElement | null>(null);
  const scheduleBtnRef = useRef<HTMLButtonElement | null>(null);
  const aiBtnRef = useRef<HTMLButtonElement | null>(null);
  const templateGateBtnRef = useRef<HTMLButtonElement | null>(null);

  const updateDraft = useCallback(
    (nextVal: string) => {
      setText(nextVal);
      if (typeof window !== 'undefined') {
        try {
          if (nextVal.trim()) window.localStorage.setItem(draftStorageKey, nextVal);
          else window.localStorage.removeItem(draftStorageKey);
        } catch {
          // Ignore storage quota errors
        }
      }
      onDraftChange?.(thread.key, nextVal);
    },
    [draftStorageKey, onDraftChange, thread.key]
  );

  // Restore saved draft for the switched thread cleanly
  useEffect(() => {
    let saved = '';
    if (typeof window !== 'undefined') {
      try {
        saved = window.localStorage.getItem(draftStorageKey) || '';
      } catch {
        saved = '';
      }
    }
    setText(saved);
    setSelectedTemplate(null);
    setIsPrivateNote(false);
    setScheduleDate('');
    setScheduleError(null);
    setQuickOpen(false);
    setToolsOpen(false);
    setEmojiOpen(false);
    setScheduleOpen(false);
    setSlashState(null);
    setSlashActiveIdx(0);
  }, [draftStorageKey]);

  // Auto-grow multi-line textarea cleanly up to 120px
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 120)}px`;
  }, [text]);

  const windowClosed = !thread.is24hOpen && !isPrivateNote;
  const approvedTemplates = (templates || []).filter(
    (t: any) => !t.status || t.status === 'APPROVED' || t.isCustom === false
  );

  // Build real, grounded Wedding snippets (disable unavailable ones instead of inserting broken links)
  const snippets: WeddingSnippetOption[] = useMemo(() => {
    const activeCeremony = getActiveCeremony(ceremonies);
    const cerTime = formatCeremonyClock(activeCeremony?.startTime, venueTimezone);
    const hasPortal = Boolean(!thread.isUnlinked && thread.portalUrl);
    const hasVenue = Boolean(activeCeremony && (activeCeremony.venueName || activeCeremony.title));
    const hasDress = Boolean(activeCeremony?.dressCode);

    return [
      {
        code: '/invite',
        label: 'Share Personal Invite Link',
        disabled: !hasPortal,
        disabledReason: thread.isUnlinked ? 'Link family first' : 'No invite link',
        content: hasPortal
          ? `Namaste ${thread.title}! View your ${weddingTitle} schedule, venue maps & RSVP here: ${thread.portalUrl}`
          : '',
      },
      {
        code: '/flight',
        label: 'Ask for Flight / Train Timing',
        content: hasPortal
          ? `Warm greetings ${thread.title}! Could you share your arrival flight/train timing on ${thread.portalUrl} so we can arrange your pickup vehicle?`
          : `Warm greetings ${thread.title}! Could you share your arrival flight/train timing and guest count so we can arrange your pickup vehicle?`,
      },
      {
        code: '/dietary',
        label: 'Confirm Veg / Jain Meal Plates',
        content: `Namaste ${thread.title} — kindly confirm Veg, Jain, or Non-Veg meal preferences for your family members so our catering desk can prepare accordingly.`,
      },
      {
        code: '/venue',
        label: 'Share Active Ceremony Venue',
        disabled: !hasVenue,
        disabledReason: 'No ceremony set',
        content: hasVenue
          ? `Reminder for ${activeCeremony.title || weddingTitle}: ${activeCeremony.venueName || 'Wedding Venue'}${cerTime ? ` at ${cerTime}` : ''}. Looking forward to welcoming your family!`
          : '',
      },
      {
        code: '/dress',
        label: 'Share Ceremony Dress Code',
        disabled: !hasDress,
        disabledReason: 'No dress code',
        content: hasDress
          ? `Dress code note for ${activeCeremony.title || weddingTitle}: ${activeCeremony.dressCode}.`
          : '',
      },
      {
        code: '/pickup',
        label: 'Confirm Airport / Station Pickup',
        content: thread.pickupBatch
          ? `Namaste ${thread.title}! Your pickup coordination (${thread.pickupBatch.vehicleLabel || thread.pickupBatch.batchLabel || 'assigned vehicle'}) is scheduled with our transport desk. Please message us once you land.`
          : `Namaste ${thread.title}! Our transport desk is coordinating arrivals for ${weddingTitle}. Reply with your arrival time & terminal so we can assign a car for you.`,
      },
      ...(customSnippets || []).map((cs) => ({
        code: `/${cs.shortcut}`,
        label: cs.title,
        content: cs.body
          .replaceAll('{{household_name}}', thread.title)
          .replaceAll('{{portal_link}}', thread.portalUrl || ''),
      })),
    ];
  }, [thread, ceremonies, venueTimezone, weddingTitle, customSnippets]);

  const slashSuggestions = useMemo(() => {
    if (!slashState) return [];
    const q = slashState.query.toLowerCase();
    return snippets.filter(
      (s) =>
        s.code.slice(1).toLowerCase().includes(q) || s.label.toLowerCase().includes(q)
    );
  }, [slashState, snippets]);

  // Priority Escape dismissal for composer overlays before side drawer closes
  const consumeEscape = useCallback((): boolean => {
    if (slashState) {
      setSlashState(null);
      return true;
    }
    if (aiOpen) {
      setAiOpen(false);
      return true;
    }
    if (emojiOpen) {
      setEmojiOpen(false);
      return true;
    }
    if (scheduleOpen) {
      setScheduleOpen(false);
      return true;
    }
    if (toolsOpen) {
      setToolsOpen(false);
      return true;
    }
    if (quickOpen) {
      setQuickOpen(false);
      return true;
    }
    return false;
  }, [slashState, emojiOpen, scheduleOpen, toolsOpen, quickOpen]);

  useEffect(() => {
    if (!consumeEscapeRef) return;
    consumeEscapeRef.current = consumeEscape;
    return () => {
      consumeEscapeRef.current = null;
    };
  }, [consumeEscapeRef, consumeEscape]);

  useEffect(() => {
    if (!focusComposerRef) return;
    focusComposerRef.current = () => {
      textareaRef.current?.focus();
    };
    return () => {
      focusComposerRef.current = null;
    };
  }, [focusComposerRef]);

  const updateSlashTrigger = (nextText: string, caretPos?: number) => {
    if (isPrivateNote || !thread.is24hOpen) {
      setSlashState(null);
      return;
    }
    const cursor = typeof caretPos === 'number' ? caretPos : nextText.length;
    const beforeCursor = nextText.slice(0, cursor);
    // Safe trigger: only at start-of-input or preceded by whitespace (never matches 12/02 or https://...)
    const match = beforeCursor.match(/(?:^|\s)\/([a-zA-Z]*)$/);
    if (!match) {
      setSlashState(null);
      return;
    }
    const slashStart = beforeCursor.lastIndexOf('/');
    setSlashState({
      start: slashStart,
      end: cursor,
      query: match[1] || '',
    });
    setSlashActiveIdx(0);
  };

  const applySlashSnippet = (snip: WeddingSnippetOption) => {
    if (snip.disabled || !snip.content) return;
    const before = slashState ? text.slice(0, slashState.start) : text;
    const after = slashState ? text.slice(slashState.end) : '';
    const separator = before.length > 0 && !/\s$/.test(before) ? ' ' : '';
    const next = `${before}${separator}${snip.content}${after}`;
    updateDraft(next);
    setSelectedTemplate(null);
    setIsPrivateNote(false);
    setSlashState(null);
    window.requestAnimationFrame(() => {
      textareaRef.current?.focus();
    });
  };

  const buildScheduledIso = (): string | undefined => {
    if (!scheduleDate) return undefined;
    return localDateTimeInZoneToIso(scheduleDate, scheduleTime || '10:00', venueTimezone);
  };

  const todayInZone = useMemo(() => {
    try {
      return new Intl.DateTimeFormat('en-CA', {
        timeZone: venueTimezone,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
      }).format(new Date());
    } catch {
      return undefined;
    }
  }, [venueTimezone]);

  const handleSubmit = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (isReadOnly) return;
    const trimmed = text.trim();
    if (!trimmed || sending) return;
    if (windowClosed && !selectedTemplate) {
      setQuickOpen(true);
      return;
    }
    try {
      await onSend({
        text: trimmed,
        isInternalNote: isPrivateNote,
        templateName: !isPrivateNote && selectedTemplate ? selectedTemplate.name : undefined,
        scheduledFor: !isPrivateNote ? buildScheduledIso() : undefined,
        replyToWamid: !isPrivateNote && replyingTo?.wamid ? replyingTo.wamid : undefined,
        quotedText: !isPrivateNote && replyingTo ? replyingTo.text.slice(0, 180) : undefined,
        quotedSender:
          !isPrivateNote && replyingTo
            ? replyingTo.direction === 'outbound'
              ? 'You'
              : replyingTo.authorName || thread.title
            : undefined,
      });
      // Only clear text & stored draft once onSend succeeds
      updateDraft('');
      setSelectedTemplate(null);
      setScheduleDate('');
      setScheduleError(null);
      setSlashState(null);
      onClearReply?.();
    } catch {
      // Preserve typed draft on failure so planner can edit or retry
    }
  };

  const handleTextareaKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    // Guard IME composition (Hindi / Japanese / etc.)
    if (e.nativeEvent.isComposing || e.keyCode === 229) return;

    if (slashState && slashSuggestions.length > 0) {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setSlashActiveIdx((prev) => (prev + 1) % slashSuggestions.length);
        return;
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        setSlashActiveIdx((prev) => (prev - 1 + slashSuggestions.length) % slashSuggestions.length);
        return;
      }
      if (e.key === 'Enter' || e.key === 'Tab') {
        const picked =
          slashSuggestions[slashActiveIdx] && !slashSuggestions[slashActiveIdx].disabled
            ? slashSuggestions[slashActiveIdx]
            : slashSuggestions.find((s) => !s.disabled);
        if (picked) {
          e.preventDefault();
          applySlashSnippet(picked);
          return;
        }
      }
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        setSlashState(null);
        return;
      }
    }

    if (e.key === 'Enter' && !e.shiftKey) {
      // On touch/coarse mobile devices, keep Return as newline
      const isCoarsePointer =
        typeof window !== 'undefined' &&
        window.matchMedia?.('(pointer: coarse)')?.matches;
      if (isCoarsePointer) return;
      e.preventDefault();
      void handleSubmit();
    }
  };

  const renderTemplateBodyPreview = (rawBody: string): string => {
    const primaryMember = thread.household?.members?.[0]?.fullName || thread.title;
    const salutation = thread.household?.salutation || 'Dear';
    const hhName = thread.household?.householdName || thread.title;
    const activeCeremony = getActiveCeremony(ceremonies);
    const formattedCeremonyTime = formatCeremonyClock(activeCeremony?.startTime, venueTimezone) || 'Evening';
    const cerTitle = activeCeremony?.title || 'Wedding Ceremony';
    const venueLabel = activeCeremony?.venueName || 'Wedding Venue';
    const dressLabel = activeCeremony?.dressCode || 'Festive Indian';
    const portalUrl = thread.portalUrl || '';

    return String(rawBody || '')
      .replaceAll('{{salutation}}', salutation)
      .replaceAll('{{household_name}}', hhName)
      .replaceAll('{{member_name}}', primaryMember)
      .replaceAll('{{wedding_title}}', weddingTitle)
      .replaceAll('{{ceremony_title}}', cerTitle)
      .replaceAll('{{venue}}', venueLabel)
      .replaceAll('{{start_time}}', formattedCeremonyTime)
      .replaceAll('{{dress_code}}', dressLabel)
      .replaceAll('{{portal_link}}', portalUrl)
      .replaceAll('{{1}}', `${salutation} ${hhName}`.trim())
      .replaceAll('{{2}}', `${weddingTitle} · ${cerTitle}`.trim())
      .replaceAll('{{3}}', `${venueLabel} (${formattedCeremonyTime})`.trim())
      .replaceAll('{{4}}', dressLabel)
      .replaceAll('{{5}}', portalUrl);
  };

  const applyTemplate = (tpl: any) => {
    const rendered = renderTemplateBodyPreview(String(tpl.body || ''));
    setSelectedTemplate(tpl);
    setIsPrivateNote(false);
    setText(rendered);
    setQuickOpen(false);
    setToolsOpen(false);
    setSlashState(null);
    window.requestAnimationFrame(() => {
      textareaRef.current?.focus();
    });
  };

  const isOptedOut = Boolean(thread.household?.whatsappOptOut);

  // Opted-Out / DND Family Gate (Frosted Tahoe Glass Card — allow only Private Notes)
  if (isOptedOut && !isPrivateNote) {
    return (
      <div
        className={`shrink-0 px-2.5 sm:px-4 pt-1 ${
          compactDrawerMode ? 'pb-2.5' : 'pb-[max(0.625rem,env(safe-area-inset-bottom))] sm:pb-3'
        }`}
      >
        <div
          className={`p-3.5 sm:p-4 rounded-[20px] text-center space-y-2 ${
            isDarkMode ? styles.floatingComposerDark : styles.floatingComposerLight
          }`}
        >
          <div className="flex items-center justify-center gap-1.5 text-xs font-semibold text-rose-600 dark:text-rose-400">
            <Ban className="w-4 h-4 shrink-0" />
            <span>Guest Opted Out of WhatsApp Updates</span>
          </div>
          <p className="text-[11px] text-slate-500 dark:text-zinc-400 max-w-sm mx-auto leading-relaxed">
            Outbound WhatsApp messages are paused for this household to respect opt-out preferences.
          </p>
          {!thread.isUnlinked && (
            <div className="pt-0.5">
              <button
                type="button"
                disabled={isReadOnly}
                data-wedding-mutating="true"
                onClick={() => setIsPrivateNote(true)}
                className={`px-3.5 py-1.5 rounded-xl text-slate-700 dark:text-zinc-200 text-xs font-semibold transition cursor-pointer inline-flex items-center gap-1.5 disabled:opacity-45 ${
                  isDarkMode ? styles.specularPillDark : styles.specularPillLight
                }`}
              >
                <Lock className="w-3 h-3 text-amber-600 dark:text-amber-400" />
                <span>Log Private Note</span>
              </button>
            </div>
          )}
        </div>
      </div>
    );
  }

  // Strict 24h Closed-Window / First-Message Gate (Salon OS Frosted Liquid Glass Parity)
  if (windowClosed && !selectedTemplate) {
    return (
      <div
        className={`shrink-0 px-2.5 sm:px-4 pt-1 ${
          compactDrawerMode ? 'pb-2.5' : 'pb-[max(0.625rem,env(safe-area-inset-bottom))] sm:pb-3'
        }`}
      >
        <div
          className={`p-3.5 sm:p-4 rounded-[20px] text-center space-y-2.5 ${
            isDarkMode ? styles.floatingComposerDark : styles.floatingComposerLight
          }`}
        >
          <div className="flex items-center justify-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-white">
            <Clock className="w-3.5 h-3.5 text-amber-500 shrink-0" />
            <span>
              {thread.hasPastInbound
                ? '24-Hour Customer Care Window is Closed'
                : 'Start Conversation with an Approved Template'}
            </span>
          </div>
          <p className="text-[11px] text-slate-500 dark:text-zinc-400 max-w-sm mx-auto leading-relaxed">
            Meta WhatsApp policy requires an approved template message to initiate or resume messaging this family.
          </p>
          <div className="flex items-center justify-center gap-2 pt-0.5">
            <button
              ref={templateGateBtnRef}
              type="button"
              disabled={isReadOnly}
              data-wedding-mutating="true"
              onClick={() => setQuickOpen((v) => !v)}
              className="px-4 py-2 rounded-xl bg-[#008069] hover:bg-[#00725c] text-white text-xs font-semibold transition shadow-xs inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-45"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Dispatch Template</span>
            </button>
            <button
              type="button"
              disabled={thread.isUnlinked || isReadOnly}
              data-wedding-mutating="true"
              onClick={() => setIsPrivateNote(true)}
              className={`px-3.5 py-2 rounded-xl text-slate-700 dark:text-zinc-200 text-xs font-semibold transition cursor-pointer inline-flex items-center gap-1.5 disabled:opacity-45 ${
                isDarkMode ? styles.specularPillDark : styles.specularPillLight
              }`}
            >
              <Lock className="w-3 h-3 text-amber-600 dark:text-amber-400" />
              <span>Private Note</span>
            </button>
          </div>
        </div>

        <WeddingAnchoredPopover
          open={quickOpen}
          onClose={() => setQuickOpen(false)}
          anchorEl={templateGateBtnRef.current}
          preferredPlacement="top-end"
          width={310}
          ariaLabel="Choose approved WhatsApp template"
        >
          <div className="p-2 space-y-1 max-h-[300px] overflow-y-auto scrollbar-none">
            <p className="px-2 py-1 text-[11px] font-semibold text-slate-500 dark:text-zinc-400">
              Approved Wedding Templates
            </p>
            {approvedTemplates.length === 0 ? (
              <p className="px-2 py-2 text-xs text-slate-500">No approved templates found yet.</p>
            ) : (
              approvedTemplates.map((tpl: any) => (
                <button
                  key={tpl.id || tpl.name}
                  type="button"
                  disabled={isReadOnly}
                  onClick={() => applyTemplate(tpl)}
                  className="w-full text-left px-2.5 py-2 rounded-xl hover:bg-slate-900/[0.05] dark:hover:bg-white/[0.08] transition cursor-pointer disabled:opacity-45 space-y-1"
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                      {tpl.title || tpl.name}
                    </p>
                    {tpl.category && (
                      <span className="px-1.5 py-0.5 rounded-md bg-teal-500/12 text-[#008069] dark:text-emerald-300 text-[9.5px] font-semibold uppercase shrink-0">
                        {tpl.category}
                      </span>
                    )}
                  </div>
                  {tpl.headerText && (
                    <p className="text-[10.5px] font-semibold text-slate-700 dark:text-zinc-200 truncate">
                      {tpl.headerText}
                    </p>
                  )}
                  <p className="text-[11px] text-slate-500 dark:text-zinc-400 line-clamp-2">
                    {renderTemplateBodyPreview(String(tpl.body || ''))}
                  </p>
                  {tpl.footerText && (
                    <p className="text-[10px] text-slate-400 dark:text-zinc-500 truncate">
                      {tpl.footerText}
                    </p>
                  )}
                </button>
              ))
            )}
          </div>
        </WeddingAnchoredPopover>
      </div>
    );
  }

  return (
    <MotionConfig reducedMotion="user">
    <div
      className={`shrink-0 px-2.5 sm:px-4 pt-1 ${
        compactDrawerMode ? 'pb-2.5' : 'pb-[max(0.625rem,env(safe-area-inset-bottom))] sm:pb-3'
      } bg-transparent`}
    >
      <AnimatePresence>
        {replyingTo && !isPrivateNote && (
          <motion.div
            initial={{ opacity: 0, y: 8, scale: 0.985 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 6, scale: 0.985 }}
            transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
            className={`mb-1.5 rounded-2xl border-l-4 border-l-[#008069] px-3 py-2 flex items-center justify-between gap-2 ${
              isDarkMode ? styles.floatingComposerDark : styles.floatingComposerLight
            }`}
          >
            <div className="min-w-0">
              <p className="text-[10.5px] font-semibold text-[#008069] dark:text-emerald-400 truncate">
                Replying to {replyingTo.direction === 'outbound' ? 'You' : replyingTo.authorName || thread.title}
              </p>
              <p className="text-[11px] text-slate-600 dark:text-zinc-300 truncate">{replyingTo.text}</p>
            </div>
            <button
              type="button"
              onClick={() => onClearReply?.()}
              aria-label="Cancel quote reply"
              className="tahoe-touch-target relative w-6 h-6 rounded-full hover:bg-slate-900/[0.06] dark:hover:bg-white/10 inline-flex items-center justify-center text-slate-500 cursor-pointer shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {(selectedTemplate || isPrivateNote || scheduleDate) && (
        <div className="mb-1.5 flex flex-wrap items-center gap-1.5 px-1">
          {selectedTemplate && !isPrivateNote && (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-white/90 dark:bg-[#17181b]/95 border border-teal-500/30 text-teal-800 dark:text-teal-200 text-[11px] font-semibold shadow-2xs">
              <FileText className="w-3 h-3" />
              <span className="truncate max-w-[200px]">
                Template: {selectedTemplate.title || selectedTemplate.name}
              </span>
              <button
                type="button"
                onClick={() => {
                  setSelectedTemplate(null);
                  setText('');
                }}
                aria-label="Clear template"
                className="cursor-pointer hover:opacity-70"
              >
                <X className="w-3 h-3" />
              </button>
            </span>
          )}
          {isPrivateNote && (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-amber-100/95 dark:bg-amber-950/85 border border-amber-400/50 text-amber-900 dark:text-amber-200 text-[11px] font-semibold shadow-2xs">
              <Lock className="w-3 h-3" />
              <span>Private Planner Note (not sent to guest)</span>
              <button
                type="button"
                onClick={() => setIsPrivateNote(false)}
                aria-label="Exit private note mode"
                className="cursor-pointer hover:opacity-70"
              >
                <X className="w-3 h-3" />
              </button>
            </span>
          )}
          {scheduleDate && !isPrivateNote && (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-white/90 dark:bg-[#17181b]/95 border border-slate-200/80 dark:border-white/15 text-slate-700 dark:text-zinc-200 text-[11px] font-semibold tabular-nums shadow-2xs">
              <CalendarClock className="w-3 h-3" />
              <span>
                Scheduled {scheduleDate} · {scheduleTime}
              </span>
              <button
                type="button"
                onClick={() => setScheduleDate('')}
                aria-label="Clear schedule"
                className="cursor-pointer hover:opacity-70"
              >
                <X className="w-3 h-3" />
              </button>
            </span>
          )}
        </div>
      )}

      <form
        onSubmit={handleSubmit}
        className={`${
          compactDrawerMode ? 'px-2 py-1.5 rounded-[20px] space-y-1' : 'px-2.5 py-1.5 rounded-[22px] space-y-1'
        } ${
          isPrivateNote
            ? 'bg-amber-50/95 dark:bg-amber-950/60 backdrop-blur-xl border border-amber-300/80 dark:border-amber-500/35 shadow-lg'
            : isDarkMode
            ? styles.floatingComposerDark
            : styles.floatingComposerLight
        }`}
      >
        <div className="flex items-end gap-1.5">
          <button
            ref={plusBtnRef}
            type="button"
            onClick={() => {
              setToolsOpen(false);
              setEmojiOpen(false);
              setScheduleOpen(false);
              setQuickOpen((v) => !v);
            }}
            data-tahoe-tooltip="Templates & quick replies"
            aria-label="Templates and quick replies"
            className={`w-8 h-8 rounded-full inline-flex items-center justify-center shrink-0 cursor-pointer transition ${
              quickOpen
                ? 'bg-[#008069]/15 text-[#008069] dark:text-emerald-400 rotate-45'
                : `${isDarkMode ? styles.specularPillDark : styles.specularPillLight} text-slate-600 dark:text-zinc-300 hover:text-[#008069] dark:hover:text-emerald-400`
            }`}
          >
            <Plus className="w-4 h-4 transition-transform duration-200" />
          </button>

          {!compactDrawerMode && !thread.isUnlinked && (
            <button
              type="button"
              onClick={() => setIsPrivateNote((v) => !v)}
              data-tahoe-tooltip={isPrivateNote ? 'Switch back to WhatsApp reply' : 'Write private planner note'}
              aria-label="Toggle private planner note"
              className={`hidden @[540px]:inline-flex w-8 h-8 rounded-full items-center justify-center shrink-0 cursor-pointer transition ${
                isPrivateNote
                  ? 'bg-amber-500/20 text-amber-800 dark:text-amber-200 border border-amber-400/40'
                  : `${isDarkMode ? styles.specularPillDark : styles.specularPillLight} text-slate-600 dark:text-zinc-300 hover:text-amber-600 dark:hover:text-amber-400`
              }`}
            >
              <Lock className="w-3.5 h-3.5" />
            </button>
          )}

          {!compactDrawerMode && !isPrivateNote && (
            <button
              ref={scheduleBtnRef}
              type="button"
              onClick={() => {
                setQuickOpen(false);
                setToolsOpen(false);
                setEmojiOpen(false);
                setAiOpen(false);
                setScheduleOpen((v) => !v);
              }}
              data-tahoe-tooltip="Schedule message"
              aria-label="Schedule message"
              className={`hidden @[540px]:inline-flex w-8 h-8 rounded-full items-center justify-center shrink-0 cursor-pointer transition ${
                scheduleOpen || scheduleDate
                  ? 'bg-[#008069]/15 text-[#008069] dark:text-emerald-400'
                  : `${isDarkMode ? styles.specularPillDark : styles.specularPillLight} text-slate-600 dark:text-zinc-300 hover:text-[#008069] dark:hover:text-emerald-400`
              }`}
            >
              <CalendarClock className="w-3.5 h-3.5" />
            </button>
          )}

          {!compactDrawerMode && !isPrivateNote && onAiDraft && (
            <button
              ref={aiBtnRef}
              type="button"
              disabled={isReadOnly || aiBusy}
              data-wedding-mutating="true"
              onClick={() => {
                setQuickOpen(false);
                setToolsOpen(false);
                setEmojiOpen(false);
                setScheduleOpen(false);
                setAiOpen((v) => !v);
              }}
              data-tahoe-tooltip="AI Polish & Magic Reply"
              aria-label="AI Polish and Magic Reply"
              className={`hidden @[540px]:inline-flex w-8 h-8 rounded-full items-center justify-center shrink-0 cursor-pointer transition disabled:opacity-45 ${
                aiOpen || aiBusy
                  ? 'bg-[#008069]/15 text-[#008069] dark:text-emerald-400'
                  : `${isDarkMode ? styles.specularPillDark : styles.specularPillLight} text-slate-600 dark:text-zinc-300 hover:text-[#008069] dark:hover:text-emerald-400`
              }`}
            >
              <Sparkles className={`w-3.5 h-3.5 ${aiBusy ? 'animate-pulse' : ''}`} />
            </button>
          )}

          <div className="relative flex-1 min-w-0">
            <AnimatePresence>
            {slashState && (
              <motion.div
                initial={{ opacity: 0, y: 6, scale: 0.97 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 4, scale: 0.97 }}
                transition={{ duration: 0.14, ease: [0.22, 1, 0.36, 1] }}
                role="listbox"
                aria-label="Insert wedding snippet"
                className={`absolute bottom-full left-0 mb-2 ${
                  compactDrawerMode ? 'w-full max-w-[320px]' : 'w-80 sm:w-96 max-w-[calc(100vw-2rem)]'
                } rounded-2xl p-1.5 z-40 space-y-0.5 max-h-60 overflow-y-auto scrollbar-none ${
                  isDarkMode ? styles.modalGlassDark : styles.modalGlassLight
                }`}
              >
                <div className="px-2.5 py-1 flex items-center justify-between gap-2 text-[10.5px] font-semibold text-slate-500 dark:text-zinc-400">
                  <span>Wedding Quick Snippets</span>
                  <span className="text-[10px] font-normal">↑↓ Navigate · Enter</span>
                </div>
                {slashSuggestions.length === 0 ? (
                  <div className="px-2.5 py-2 text-xs text-slate-500 dark:text-zinc-400">
                    No snippet matching /{slashState.query}
                  </div>
                ) : (
                  slashSuggestions.map((snip, idx) => {
                    const isActive = idx === slashActiveIdx && !snip.disabled;
                    return (
                      <button
                        key={snip.code}
                        type="button"
                        role="option"
                        aria-selected={isActive}
                        disabled={snip.disabled}
                        onMouseDown={(e) => {
                          e.preventDefault();
                          applySlashSnippet(snip);
                        }}
                        className={`w-full px-2.5 py-1.5 rounded-xl flex flex-col gap-0.5 text-left transition ${
                          snip.disabled
                            ? 'opacity-45 cursor-not-allowed text-slate-500 dark:text-zinc-400'
                            : isActive
                            ? 'bg-[#008069]/12 text-[#0f766e] dark:bg-emerald-500/20 dark:text-emerald-300 cursor-pointer'
                            : 'text-slate-800 dark:text-zinc-100 hover:bg-slate-900/5 dark:hover:bg-white/10 cursor-pointer'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 w-full">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span className="px-1.5 py-0.5 rounded-md text-[10.5px] font-semibold bg-[#008069]/12 text-[#008069] dark:text-emerald-300 shrink-0">
                              {snip.code}
                            </span>
                            <span className="text-xs font-semibold truncate">{snip.label}</span>
                          </div>
                          {snip.disabled && snip.disabledReason && (
                            <span className="text-[10px] text-amber-700 dark:text-amber-300 shrink-0">
                              {snip.disabledReason}
                            </span>
                          )}
                        </div>
                        {snip.content && (
                          <div className="text-[11px] text-slate-500 dark:text-zinc-400 line-clamp-1 whitespace-normal break-words">
                            {snip.content}
                          </div>
                        )}
                      </button>
                    );
                  })
                )}
              </motion.div>
            )}
            </AnimatePresence>

            <textarea
              ref={textareaRef}
              rows={1}
              value={text}
              disabled={isReadOnly}
              onChange={(e) => {
                const nextVal = e.target.value;
                updateDraft(nextVal);
                updateSlashTrigger(nextVal, e.target.selectionStart ?? undefined);
              }}
              onKeyDown={handleTextareaKeyDown}
              maxLength={4096}
              placeholder={
                isReadOnly
                  ? 'View-only access'
                  : isPrivateNote
                  ? `Private desk note for ${thread.title}`
                  : compactDrawerMode
                  ? 'Message or /snippet'
                  : 'Type a message or / for snippets'
              }
              className={`w-full min-h-[32px] max-h-[120px] px-1.5 py-1.5 bg-transparent text-[16px] md:text-[13.5px] text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-zinc-500 outline-none focus:outline-none focus-visible:outline-none resize-none leading-snug overflow-y-auto disabled:opacity-60`}
            />
            {text.length > 800 && (
              <span
                className={`block text-right pr-1.5 pb-0.5 text-[10px] tabular-nums select-none ${
                  text.length > 3800
                    ? 'text-rose-500 font-semibold'
                    : text.length > 3000
                    ? 'text-amber-600 dark:text-amber-400'
                    : 'text-slate-400 dark:text-zinc-500'
                }`}
              >
                {text.length}/4096
              </span>
            )}
          </div>

          <button
            ref={emojiBtnRef}
            type="button"
            onClick={() => {
              setQuickOpen(false);
              setToolsOpen(false);
              setScheduleOpen(false);
              setEmojiOpen((v) => !v);
            }}
            aria-label="Insert emoji"
            className={`w-8 h-8 rounded-full inline-flex items-center justify-center shrink-0 cursor-pointer transition ${
              emojiOpen
                ? 'bg-[#008069]/15 text-[#008069] dark:text-emerald-400'
                : `${isDarkMode ? styles.specularPillDark : styles.specularPillLight} text-slate-600 dark:text-zinc-300 hover:text-[#008069] dark:hover:text-emerald-400`
            }`}
          >
            <Smile className="w-4 h-4" />
          </button>

          <button
            type="submit"
            disabled={!text.trim() || sending || isReadOnly}
            aria-label={isPrivateNote ? 'Save private note' : scheduleDate ? 'Schedule message' : 'Send WhatsApp message'}
            title={isPrivateNote ? 'Save Note' : scheduleDate ? 'Schedule Send' : 'Send'}
            className={`w-8 h-8 rounded-full inline-flex items-center justify-center shrink-0 shadow-xs text-white transition cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
              isPrivateNote
                ? 'bg-amber-600 hover:bg-amber-700'
                : 'bg-[#008069] hover:bg-[#00725c]'
            }`}
          >
            <Send className="w-4 h-4" />
          </button>
        </div>

        {/* Compact Single-Strip Bottom Tools Bar (Compact Drawer + < 540px Narrow / Mobile) */}
        <div
          className={`${
            compactDrawerMode ? 'flex' : 'flex @[540px]:hidden'
          } flex-nowrap items-center justify-between gap-1.5 h-8 pt-1 border-t border-slate-200/60 dark:border-white/[0.08] px-0.5`}
        >
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              ref={toolsBtnRef}
              type="button"
              disabled={isReadOnly}
              onClick={() => {
                setQuickOpen(false);
                setEmojiOpen(false);
                setScheduleOpen(false);
                setToolsOpen((v) => !v);
              }}
              aria-expanded={toolsOpen}
              className="h-7 px-2.5 rounded-xl bg-white/85 dark:bg-white/[0.07] border border-slate-200/80 dark:border-white/10 text-slate-700 dark:text-zinc-200 text-[11px] font-semibold inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer hover:bg-white dark:hover:bg-white/[0.12] transition disabled:opacity-45"
            >
              <Sparkles className="w-3 h-3 text-[#008069] dark:text-emerald-400" />
              <span>Tools</span>
              <ChevronDown className="w-3 h-3 opacity-70" />
            </button>

            {!thread.isUnlinked && (
              <button
                type="button"
                onClick={() => setIsPrivateNote((v) => !v)}
                className={`h-7 px-2 rounded-xl text-[11px] font-semibold inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer transition ${
                  isPrivateNote
                    ? 'bg-amber-500/20 text-amber-900 dark:text-amber-200 border border-amber-400/40'
                    : 'bg-white/75 dark:bg-white/[0.06] border border-slate-200/75 dark:border-white/10 text-slate-600 dark:text-zinc-300'
                }`}
              >
                <Lock className="w-3 h-3" />
                <span>Note</span>
              </button>
            )}
          </div>

          <span className="text-[10.5px] font-medium text-slate-500 dark:text-zinc-400 truncate tabular-nums">
            {isPrivateNote
              ? 'Private note'
              : scheduleDate
              ? `${scheduleDate} · ${scheduleTime}`
              : thread.is24hOpen
              ? '24h window open'
              : 'Template required'}
          </span>
        </div>
      </form>

      {/* Compact Tools Popover */}
      <WeddingAnchoredPopover
        open={toolsOpen}
        onClose={() => setToolsOpen(false)}
        anchorEl={toolsBtnRef.current}
        preferredPlacement="top-start"
        width={230}
        ariaLabel="Composer tools"
      >
        <div className="p-1.5 space-y-0.5">
          {!thread.isUnlinked && (
            <button
              type="button"
              onClick={() => {
                setToolsOpen(false);
                setIsPrivateNote((v) => !v);
              }}
              className="w-full px-2.5 py-2 rounded-xl hover:bg-slate-900/[0.05] dark:hover:bg-white/[0.08] text-left text-xs font-medium text-slate-800 dark:text-zinc-100 flex items-center justify-between gap-2 cursor-pointer"
            >
              <span>{isPrivateNote ? 'Switch to WhatsApp Reply' : 'Private Planner Note'}</span>
              <Lock className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
            </button>
          )}
          {!isPrivateNote && (
            <button
              type="button"
              onClick={() => {
                setToolsOpen(false);
                setScheduleOpen(true);
              }}
              className="w-full px-2.5 py-2 rounded-xl hover:bg-slate-900/[0.05] dark:hover:bg-white/[0.08] text-left text-xs font-medium text-slate-800 dark:text-zinc-100 flex items-center justify-between gap-2 cursor-pointer"
            >
              <span>Schedule Send</span>
              <CalendarClock className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
            </button>
          )}
          {!isPrivateNote && onAiDraft && (
            <button
              type="button"
              disabled={isReadOnly || aiBusy}
              onClick={() => {
                setToolsOpen(false);
                setAiOpen(true);
              }}
              className="w-full px-2.5 py-2 rounded-xl hover:bg-slate-900/[0.05] dark:hover:bg-white/[0.08] text-left text-xs font-medium text-slate-800 dark:text-zinc-100 flex items-center justify-between gap-2 cursor-pointer disabled:opacity-45"
            >
              <span>AI Polish / Magic Reply</span>
              <Sparkles className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
            </button>
          )}
          {scheduledCount > 0 && onOpenScheduledQueue && (
            <button
              type="button"
              onClick={() => {
                setToolsOpen(false);
                onOpenScheduledQueue();
              }}
              className="w-full px-2.5 py-2 rounded-xl hover:bg-slate-900/[0.05] dark:hover:bg-white/[0.08] text-left text-xs font-medium text-slate-800 dark:text-zinc-100 flex items-center justify-between gap-2 cursor-pointer"
            >
              <span>Scheduled Queue ({scheduledCount})</span>
              <CalendarClock className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
            </button>
          )}
          {onOpenSnippetsModal && (
            <button
              type="button"
              onClick={() => {
                setToolsOpen(false);
                onOpenSnippetsModal();
              }}
              className="w-full px-2.5 py-2 rounded-xl hover:bg-slate-900/[0.05] dark:hover:bg-white/[0.08] text-left text-xs font-medium text-slate-800 dark:text-zinc-100 flex items-center justify-between gap-2 cursor-pointer"
            >
              <span>Manage / Snippets</span>
              <Slash className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setToolsOpen(false);
              setQuickOpen(true);
            }}
            className="w-full px-2.5 py-2 rounded-xl hover:bg-slate-900/[0.05] dark:hover:bg-white/[0.08] text-left text-xs font-medium text-slate-800 dark:text-zinc-100 flex items-center justify-between gap-2 cursor-pointer"
          >
            <span>Approved Templates</span>
            <FileText className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
          </button>
          {thread.is24hOpen && (
            <button
              type="button"
              onClick={() => {
                setToolsOpen(false);
                setIsPrivateNote(false);
                const needsSpace = text.length > 0 && !/\s$/.test(text);
                const next = `${text}${needsSpace ? ' ' : ''}/`;
                setText(next);
                updateSlashTrigger(next, next.length);
                window.requestAnimationFrame(() => textareaRef.current?.focus());
              }}
              className="w-full px-2.5 py-2 rounded-xl hover:bg-slate-900/[0.05] dark:hover:bg-white/[0.08] text-left text-xs font-medium text-slate-800 dark:text-zinc-100 flex items-center justify-between gap-2 cursor-pointer"
            >
              <span>Insert / Snippet</span>
              <Slash className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
            </button>
          )}
        </div>
      </WeddingAnchoredPopover>

      {/* Quick Templates & Snippets Popover */}
      <WeddingAnchoredPopover
        open={quickOpen}
        onClose={() => setQuickOpen(false)}
        anchorEl={plusBtnRef.current || toolsBtnRef.current}
        preferredPlacement="top-start"
        width={310}
        ariaLabel="Wedding templates and quick replies"
      >
        <div className="p-2 space-y-2 max-h-[320px] overflow-y-auto scrollbar-none">
          <div className="space-y-0.5">
            <p className="px-2 py-0.5 text-[10.5px] font-semibold text-slate-500 dark:text-zinc-400">
              Approved Templates
            </p>
            {approvedTemplates.length === 0 ? (
              <p className="px-2 py-1.5 text-xs text-slate-500 dark:text-zinc-400">
                No approved templates found yet.
              </p>
            ) : (
              approvedTemplates.map((tpl: any) => (
                <button
                  key={tpl.id || tpl.name}
                  type="button"
                  onClick={() => applyTemplate(tpl)}
                  className="w-full text-left px-2.5 py-1.5 rounded-xl hover:bg-slate-900/[0.05] dark:hover:bg-white/[0.08] cursor-pointer"
                >
                  <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                    {tpl.title || tpl.name}
                  </p>
                  <p className="text-[10.5px] text-slate-500 dark:text-zinc-400 line-clamp-1">
                    {renderTemplateBodyPreview(String(tpl.body || ''))}
                  </p>
                </button>
              ))
            )}
          </div>
          {thread.is24hOpen && (
            <div className="border-t border-slate-200/75 dark:border-white/[0.08] pt-1.5 space-y-0.5">
              <p className="px-2 py-0.5 text-[10.5px] font-semibold text-slate-500 dark:text-zinc-400">
                Quick Snippets
              </p>
              {snippets.map((s) => (
                <button
                  key={s.code}
                  type="button"
                  disabled={s.disabled}
                  onClick={() => {
                    if (s.disabled || !s.content) return;
                    setText(s.content);
                    setSelectedTemplate(null);
                    setIsPrivateNote(false);
                    setQuickOpen(false);
                    window.requestAnimationFrame(() => textareaRef.current?.focus());
                  }}
                  className="w-full text-left px-2.5 py-1.5 rounded-xl hover:bg-slate-900/[0.05] dark:hover:bg-white/[0.08] text-xs font-medium text-slate-800 dark:text-zinc-100 flex items-center justify-between gap-2 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                >
                  <span className="truncate">{s.label}</span>
                  <span className="text-[10px] font-semibold text-[#008069] dark:text-emerald-400 shrink-0">
                    {s.disabled ? s.disabledReason : s.code}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      </WeddingAnchoredPopover>

      {/* Emoji Popover */}
      <WhatsAppEmojiPicker
        open={emojiOpen}
        anchorEl={emojiBtnRef.current}
        onClose={() => setEmojiOpen(false)}
        onSelectEmoji={(emoji: string) => {
          updateDraft(`${text}${emoji}`);
          setEmojiOpen(false);
          window.requestAnimationFrame(() => textareaRef.current?.focus());
        }}
      />

      {/* Schedule Popover */}
      <WeddingAnchoredPopover
        open={scheduleOpen}
        onClose={() => setScheduleOpen(false)}
        anchorEl={scheduleBtnRef.current || toolsBtnRef.current}
        preferredPlacement="top-start"
        width={260}
        ariaLabel="Schedule WhatsApp message"
      >
        <div className="p-3 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-semibold text-slate-900 dark:text-white">Schedule Send Time</p>
            <span className="text-[10px] font-medium text-slate-500 dark:text-zinc-400 truncate max-w-[110px]">
              {venueTimezone}
            </span>
          </div>
          <div className="space-y-2">
            <SalonDatePicker
              value={scheduleDate}
              min={todayInZone}
              onChange={(e) => {
                setScheduleDate(e.target.value);
                setScheduleError(null);
              }}
              className="w-full h-8 rounded-xl bg-white dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 px-2.5 text-base md:text-xs"
            />
            <SalonTimePicker
              value={scheduleTime}
              onChange={(e) => {
                setScheduleTime(e.target.value);
                setScheduleError(null);
              }}
              className="w-full h-8 rounded-xl bg-white dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 px-2.5 text-base md:text-xs"
            />
          </div>
          {scheduleError && (
            <p className="text-[11px] font-medium text-rose-600 dark:text-rose-400">
              {scheduleError}
            </p>
          )}
          <div className="flex justify-end gap-1.5">
            <button
              type="button"
              onClick={() => {
                setScheduleDate('');
                setScheduleError(null);
                setScheduleOpen(false);
              }}
              className="tahoe-touch-target relative h-7 px-2.5 rounded-lg text-xs font-semibold text-slate-600 dark:text-zinc-300 cursor-pointer"
            >
              Clear
            </button>
            <button
              type="button"
              disabled={isReadOnly}
              onClick={() => {
                if (!scheduleDate) {
                  setScheduleError('Pick a schedule date first.');
                  return;
                }
                const iso = buildScheduledIso();
                if (!iso || new Date(iso).getTime() <= Date.now() + 60_000) {
                  setScheduleError('Choose a time at least 1 minute in the future.');
                  return;
                }
                setScheduleError(null);
                setScheduleOpen(false);
              }}
              className="tahoe-touch-target relative h-7 px-3 rounded-lg bg-teal-700 text-white text-xs font-semibold cursor-pointer disabled:opacity-45"
            >
              Apply
            </button>
          </div>
        </div>
      </WeddingAnchoredPopover>

      {/* AI Polish & Magic Reply Popover */}
      {onAiDraft && (
        <WeddingAnchoredPopover
          open={aiOpen}
          onClose={() => setAiOpen(false)}
          anchorEl={aiBtnRef.current || toolsBtnRef.current}
          preferredPlacement="top-start"
          width={236}
          ariaLabel="AI draft assistance"
        >
          <div className="p-1.5 space-y-0.5">
            <p className="px-2.5 py-1 text-[10.5px] font-semibold text-slate-500 dark:text-zinc-400">
              AI Draft Assistant
            </p>
            {(
              [
                { mode: 'magic_reply', label: 'Magic Reply from Context' },
                { mode: 'polish', label: 'Polish Grammar & Tone' },
                { mode: 'warm', label: 'Make Warm & Hospitable' },
                { mode: 'concise', label: 'Make Crisp & Short' },
                { mode: 'hindi_hinglish', label: 'Translate to Hinglish' },
              ] as const
            ).map((opt) => {
              const needsDraft = opt.mode !== 'magic_reply' && !text.trim();
              return (
                <button
                  key={opt.mode}
                  type="button"
                  disabled={isReadOnly || aiBusy || needsDraft}
                  data-wedding-mutating="true"
                  onClick={async () => {
                    if (isReadOnly || aiBusy || needsDraft) return;
                    setAiBusy(true);
                    setAiOpen(false);
                    try {
                      const suggested = await onAiDraft(opt.mode, text);
                      if (suggested) updateDraft(suggested);
                      window.requestAnimationFrame(() => textareaRef.current?.focus());
                    } finally {
                      setAiBusy(false);
                    }
                  }}
                  className="w-full px-2.5 py-1.5 rounded-xl hover:bg-slate-900/[0.05] dark:hover:bg-white/[0.08] text-left text-xs font-medium text-slate-800 dark:text-zinc-100 flex items-center justify-between gap-2 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  <span>{opt.label}</span>
                  <Sparkles className="w-3 h-3 text-teal-600 dark:text-teal-400 shrink-0" />
                </button>
              );
            })}
          </div>
        </WeddingAnchoredPopover>
      )}
    </div>
    </MotionConfig>
  );
}
