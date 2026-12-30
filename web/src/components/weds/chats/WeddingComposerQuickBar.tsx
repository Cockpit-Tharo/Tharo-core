'use client';

import React, { useEffect, useRef, useState } from 'react';
import {
  CalendarClock,
  FileText,
  Lock,
  Plus,
  Send,
  Smile,
  X,
} from 'lucide-react';
import { WhatsAppEmojiPicker } from '@/components/chats/WhatsAppEmojiPicker';
import { WeddingAnchoredPopover } from '../shell/WeddingAnchoredPopover';
import { SalonDatePicker } from '@/components/salon/shared/SalonDatePicker';
import { normalizeCeremonyState } from '../shared/weddingStatusCanonical';
import { SalonTimePicker } from '@/components/salon/shared/SalonTimePicker';
import { localDateTimeInZoneToIso } from '../planner/weddingTopBarShared';
import type { WeddingChatMessageItem, WeddingChatThread } from './useWeddingChats';

interface WeddingComposerQuickBarProps {
  thread: WeddingChatThread;
  weddingTitle?: string;
  ceremonies?: any[];
  venueTimezone?: string;
  templates: any[];
  sending: boolean;
  isReadOnly?: boolean;
  replyingTo?: WeddingChatMessageItem | null;
  onClearReply?: () => void;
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

const QUICK_SNIPPETS = [
  {
    id: 'portal_link',
    label: 'Share Personal Invite Link',
    build: (t: WeddingChatThread) =>
      `Namaste ${t.title}! View your wedding schedule, venue maps & RSVP here: ${t.portalUrl || '{{portal_link}}'}`,
  },
  {
    id: 'flight',
    label: 'Ask for Flight / Train Timing',
    build: (t: WeddingChatThread) =>
      `Warm greetings ${t.title}! Could you share your arrival timing on ${t.portalUrl || '{{portal_link}}'} so we can arrange your pickup vehicle?`,
  },
  {
    id: 'dietary',
    label: 'Confirm Veg / Jain Meal Plates',
    build: (t: WeddingChatThread) =>
      `Namaste ${t.title} — kindly confirm Veg, Jain, or Non-Veg preferences for your family members so our catering desk can prepare accordingly.`,
  },
];

export function WeddingComposerQuickBar({
  thread,
  weddingTitle = 'Wedding Celebration',
  ceremonies = [],
  venueTimezone = 'Asia/Kolkata',
  templates,
  sending,
  isReadOnly = false,
  replyingTo,
  onClearReply,
  onSend,
}: WeddingComposerQuickBarProps) {
  const [text, setText] = useState('');
  const [isPrivateNote, setIsPrivateNote] = useState(false);
  const [selectedTemplate, setSelectedTemplate] = useState<any | null>(null);
  const [quickOpen, setQuickOpen] = useState(false);
  const [emojiOpen, setEmojiOpen] = useState(false);
  const [scheduleOpen, setScheduleOpen] = useState(false);
  const [scheduleDate, setScheduleDate] = useState('');
  const [scheduleTime, setScheduleTime] = useState('10:00');

  useEffect(() => {
    setText('');
    setSelectedTemplate(null);
    setIsPrivateNote(false);
    setScheduleDate('');
    setQuickOpen(false);
    setEmojiOpen(false);
    setScheduleOpen(false);
  }, [thread.key]);

  const plusBtnRef = useRef<HTMLButtonElement | null>(null);
  const emojiBtnRef = useRef<HTMLButtonElement | null>(null);
  const scheduleBtnRef = useRef<HTMLButtonElement | null>(null);
  const templateGateBtnRef = useRef<HTMLButtonElement | null>(null);

  const windowClosed = !thread.is24hOpen && !isPrivateNote;
  const approvedTemplates = (templates || []).filter(
    (t: any) => !t.status || t.status === 'APPROVED' || t.isCustom === false
  );

  const buildScheduledIso = (): string | undefined => {
    if (!scheduleDate) return undefined;
    return localDateTimeInZoneToIso(scheduleDate, scheduleTime || '10:00', venueTimezone);
  };

  const handleSubmit = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (isReadOnly) return;
    const trimmed = text.trim();
    if (!trimmed || sending) return;
    if (windowClosed && !selectedTemplate) {
      setQuickOpen(true);
      return;
    }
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
    setText('');
    setSelectedTemplate(null);
    setScheduleDate('');
    onClearReply?.();
  };

  const renderTemplateBodyPreview = (rawBody: string): string => {
    const primaryMember = thread.household?.members?.[0]?.fullName || thread.title;
    const salutation = thread.household?.salutation || 'Dear';
    const hhName = thread.household?.householdName || thread.title;
    const activeCeremony =
      ceremonies.find((c) => normalizeCeremonyState(c?.state) === 'live') ||
      ceremonies.find((c) => normalizeCeremonyState(c?.state) === 'scheduled') ||
      ceremonies[0] ||
      null;
    const formattedCeremonyTime = activeCeremony?.startTime
      ? (() => {
          try {
            return new Date(activeCeremony.startTime).toLocaleTimeString('en-IN', {
              timeZone: venueTimezone,
              hour: 'numeric',
              minute: '2-digit',
              hour12: true,
            });
          } catch {
            return 'Evening';
          }
        })()
      : 'Evening';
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
  };

  // Strict 24h Closed-Window / First-Message Gate (mirrors Salon OS WhatsApp policy)
  if (windowClosed && !selectedTemplate) {
    return (
      <div className="shrink-0 px-3 sm:px-4 py-2.5 pb-[max(0.625rem,env(safe-area-inset-bottom))] bg-white/95 dark:bg-[#14151a] border-t border-slate-200/80 dark:border-white/[0.08]">
        <div className="rounded-2xl bg-amber-50/90 dark:bg-amber-950/35 border border-amber-300/75 dark:border-amber-500/30 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2.5">
          <div className="min-w-0">
            <p className="text-xs font-semibold text-amber-950 dark:text-amber-100">
              {thread.hasPastInbound
                ? '24-hour WhatsApp reply window closed'
                : 'Start chat with an approved template'}
            </p>
            <p className="text-[11px] text-amber-900/85 dark:text-amber-200/80">
              {thread.hasPastInbound
                ? 'Send an approved wedding template to re-open the chat, or log a private note.'
                : 'WhatsApp requires an approved template for the first message, or log a private note.'}
            </p>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              ref={templateGateBtnRef}
              type="button"
              disabled={isReadOnly}
              data-wedding-mutating="true"
              onClick={() => setQuickOpen((v) => !v)}
              className="h-8 px-3 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-45"
            >
              <FileText className="w-3.5 h-3.5" />
              <span>Choose Template</span>
            </button>
            <button
              type="button"
              disabled={thread.isUnlinked || isReadOnly}
              data-wedding-mutating="true"
              onClick={() => setIsPrivateNote(true)}
              className="h-8 px-2.5 rounded-xl bg-white dark:bg-[#1c1c22] border border-amber-300/80 dark:border-white/15 text-xs font-semibold text-amber-950 dark:text-zinc-100 inline-flex items-center gap-1 cursor-pointer disabled:opacity-45"
            >
              <Lock className="w-3.5 h-3.5" />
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
                  onClick={() => applyTemplate(tpl)}
                  className="w-full text-left px-2.5 py-2 rounded-xl hover:bg-slate-900/[0.05] dark:hover:bg-white/[0.08] transition cursor-pointer space-y-0.5"
                >
                  <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                    {tpl.title || tpl.name}
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-zinc-400 line-clamp-2">
                    {renderTemplateBodyPreview(String(tpl.body || ''))}
                  </p>
                </button>
              ))
            )}
          </div>
        </WeddingAnchoredPopover>
      </div>
    );
  }

  return (
    <div className="shrink-0 px-3 sm:px-4 py-2.5 pb-[max(0.625rem,env(safe-area-inset-bottom))] bg-transparent">
      {replyingTo && !isPrivateNote && (
        <div className="mb-1.5 rounded-xl bg-white/92 dark:bg-[#17181b]/95 border border-slate-200/85 dark:border-white/10 border-l-4 border-l-teal-600 px-3 py-1.5 flex items-center justify-between gap-2 shadow-2xs">
          <div className="min-w-0">
            <p className="text-[10.5px] font-semibold text-teal-700 dark:text-teal-300 truncate">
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
        </div>
      )}

      {(selectedTemplate || isPrivateNote || scheduleDate) && (
        <div className="mb-1.5 flex flex-wrap items-center gap-1.5 px-1">
          {selectedTemplate && !isPrivateNote && (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-teal-500/15 text-teal-800 dark:text-teal-200 text-[11px] font-semibold">
              <FileText className="w-3 h-3" />
              <span>Template: {selectedTemplate.title || selectedTemplate.name}</span>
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
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-amber-500/15 text-amber-800 dark:text-amber-200 text-[11px] font-semibold">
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
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-slate-900/[0.06] dark:bg-white/[0.1] text-slate-700 dark:text-zinc-200 text-[11px] font-semibold tabular-nums">
              <CalendarClock className="w-3 h-3" />
              <span>Scheduled {scheduleDate} · {scheduleTime}</span>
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
        className={`flex items-center gap-1.5 rounded-full px-2 py-1.5 shadow-sm border transition ${
          isPrivateNote
            ? 'bg-amber-50/95 dark:bg-amber-950/45 border-amber-300/80 dark:border-amber-500/35'
            : 'bg-white/95 dark:bg-[#17181b]/95 border-slate-200/90 dark:border-white/[0.10]'
        }`}
      >
        <button
          ref={plusBtnRef}
          type="button"
          onClick={() => setQuickOpen((v) => !v)}
          data-tahoe-tooltip="Templates & quick replies"
          aria-label="Templates and quick replies"
          className="w-8 h-8 rounded-full hover:bg-slate-900/[0.06] dark:hover:bg-white/[0.08] text-slate-600 dark:text-zinc-300 inline-flex items-center justify-center shrink-0 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
        </button>

        {!thread.isUnlinked && (
          <button
            type="button"
            onClick={() => setIsPrivateNote((v) => !v)}
            data-tahoe-tooltip={isPrivateNote ? 'Switch back to WhatsApp reply' : 'Write private planner note'}
            aria-label="Toggle private planner note"
            className={`w-8 h-8 rounded-full inline-flex items-center justify-center shrink-0 cursor-pointer transition ${
              isPrivateNote
                ? 'bg-amber-500/20 text-amber-800 dark:text-amber-200'
                : 'hover:bg-slate-900/[0.06] dark:hover:bg-white/[0.08] text-slate-600 dark:text-zinc-300'
            }`}
          >
            <Lock className="w-3.5 h-3.5" />
          </button>
        )}

        {!isPrivateNote && (
          <button
            ref={scheduleBtnRef}
            type="button"
            onClick={() => setScheduleOpen((v) => !v)}
            data-tahoe-tooltip="Schedule message"
            aria-label="Schedule message"
            className="inline-flex w-8 h-8 [@media(pointer:coarse)]:w-10 [@media(pointer:coarse)]:h-10 rounded-full hover:bg-slate-900/[0.06] dark:hover:bg-white/[0.08] text-slate-600 dark:text-zinc-300 items-center justify-center shrink-0 cursor-pointer"
          >
            <CalendarClock className="w-3.5 h-3.5" />
          </button>
        )}

        <input
          type="text"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={
            isPrivateNote
              ? `Add private desk note for ${thread.title}`
              : `Message ${thread.title}`
          }
          className="flex-1 min-w-0 bg-transparent px-2 text-[16px] md:text-[13px] text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-zinc-500 focus:outline-none"
        />

        <button
          ref={emojiBtnRef}
          type="button"
          onClick={() => setEmojiOpen((v) => !v)}
          aria-label="Insert emoji"
          className="w-8 h-8 [@media(pointer:coarse)]:w-10 [@media(pointer:coarse)]:h-10 rounded-full hover:bg-slate-900/[0.06] dark:hover:bg-white/[0.08] text-slate-600 dark:text-zinc-300 inline-flex items-center justify-center shrink-0 cursor-pointer"
        >
          <Smile className="w-4 h-4" />
        </button>

        <button
          type="submit"
          disabled={!text.trim() || sending || isReadOnly}
          className={`h-8 [@media(pointer:coarse)]:h-10 px-3.5 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 cursor-pointer transition disabled:opacity-45 ${
            isPrivateNote
              ? 'bg-amber-600 hover:bg-amber-700 text-white'
              : 'bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-700 text-white'
          }`}
        >
          <Send className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">
            {sending ? 'Sending' : isPrivateNote ? 'Save Note' : scheduleDate ? 'Schedule' : 'Send'}
          </span>
        </button>
      </form>

      {/* Quick Templates & Snippets Popover */}
      <WeddingAnchoredPopover
        open={quickOpen}
        onClose={() => setQuickOpen(false)}
        anchorEl={plusBtnRef.current}
        preferredPlacement="top-start"
        width={310}
        ariaLabel="Wedding templates and quick replies"
      >
        <div className="p-2 space-y-2 max-h-[320px] overflow-y-auto scrollbar-none">
          <div className="space-y-0.5">
            <p className="px-2 py-0.5 text-[10.5px] font-semibold text-slate-500 dark:text-zinc-400">
              Approved Templates
            </p>
            {approvedTemplates.map((tpl: any) => (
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
            ))}
          </div>
          {thread.is24hOpen && (
            <div className="border-t border-slate-200/75 dark:border-white/[0.08] pt-1.5 space-y-0.5">
              <p className="px-2 py-0.5 text-[10.5px] font-semibold text-slate-500 dark:text-zinc-400">
                Quick Snippets
              </p>
              {QUICK_SNIPPETS.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => {
                    setText(s.build(thread));
                    setSelectedTemplate(null);
                    setIsPrivateNote(false);
                    setQuickOpen(false);
                  }}
                  className="w-full text-left px-2.5 py-1.5 rounded-xl hover:bg-slate-900/[0.05] dark:hover:bg-white/[0.08] text-xs font-medium text-slate-800 dark:text-zinc-100 cursor-pointer"
                >
                  {s.label}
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
          setText((prev) => `${prev}${emoji}`);
          setEmojiOpen(false);
        }}
      />

      {/* Schedule Popover */}
      <WeddingAnchoredPopover
        open={scheduleOpen}
        onClose={() => setScheduleOpen(false)}
        anchorEl={scheduleBtnRef.current}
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
              onChange={(e) => setScheduleDate(e.target.value)}
              className="w-full h-8 rounded-xl bg-white dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 px-2.5 text-base md:text-xs"
            />
            <SalonTimePicker
              value={scheduleTime}
              onChange={(e) => setScheduleTime(e.target.value)}
              className="w-full h-8 rounded-xl bg-white dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 px-2.5 text-base md:text-xs"
            />
          </div>
          <div className="flex justify-end gap-1.5">
            <button
              type="button"
              onClick={() => {
                setScheduleDate('');
                setScheduleOpen(false);
              }}
              className="tahoe-touch-target relative h-7 px-2.5 rounded-lg text-xs font-semibold text-slate-600 dark:text-zinc-300 cursor-pointer"
            >
              Clear
            </button>
            <button
              type="button"
              onClick={() => setScheduleOpen(false)}
              className="tahoe-touch-target relative h-7 px-3 rounded-lg bg-teal-700 text-white text-xs font-semibold cursor-pointer"
            >
              Apply
            </button>
          </div>
        </div>
      </WeddingAnchoredPopover>
    </div>
  );
}
