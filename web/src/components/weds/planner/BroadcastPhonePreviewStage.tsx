'use client';

import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  BadgeCheck,
  CalendarDays,
  CheckCheck,
  ExternalLink,
  RotateCcw,
  Send,
  ShieldAlert,
  Users,
} from 'lucide-react';
import { IPhone18ProFrame } from '@/components/weds/themes/IPhone18ProFrame';
import { SalonSelect } from '@/components/salon/shared/SalonSelect';
import chatStyles from '@/components/chats/ChatsView.module.css';
import previewGlassStyles from './WeddingPreviewCanvasGlass.module.css';
import { pluralize } from './WeddingFormControls';
import { formatGuestSide, getWeddingStatusClass, getRsvpStatusTone } from './WeddingStatusTheme';
import {
  getWeddingMetaCategoryRate,
  type WeddingSenderConfig,
  type WeddingTemplateItem,
} from './weddingTopBarShared';

const useIsoLayoutEffect = typeof window !== 'undefined' ? useLayoutEffect : useEffect;

interface SandboxThreadMessage {
  id: string;
  direction: 'inbound' | 'outbound';
  text: string;
  timeLabel: string;
}

export interface BroadcastPreviewHousehold {
  _id?: string;
  salutation?: string;
  householdName?: string;
  accessToken?: string;
  rsvpStatus?: string;
  side?: string;
  members?: Array<{ fullName?: string }>;
}

export interface BroadcastPreviewCeremony {
  _id?: string;
  title?: string;
  venueName?: string;
}

export interface BroadcastPreviewWedding {
  subdomainSlug?: string;
  venueCity?: string;
  title?: string;
  coupleNames?: { partner1?: string; partner2?: string };
}

export interface BroadcastPhonePreviewStageProps {
  wedding: BroadcastPreviewWedding | null | undefined;
  households: BroadcastPreviewHousehold[];
  ceremonies: BroadcastPreviewCeremony[];
  senderCfg: WeddingSenderConfig;
  selectedTemplate: WeddingTemplateItem | null;
  messageTemplate: string;
  estimatedRecipientCount: number;
  optOutExcludedCount: number;
  pricingCategory: 'UTILITY' | 'MARKETING' | 'AUTHENTICATION';
  eSignApproved: boolean;
  dryRunPreview: { skippedCounts?: { total?: number } } | null;
  /** Default false so desktop right slot stays pure 1:1 edge-to-edge glass like Design & Preview / Host Portal. */
  showCostForecast?: boolean;
}

function stripTrailingPortalUrl(raw: string, hasPortalCta: boolean): string {
  const cleaned = String(raw || '').trim();
  if (!cleaned || !hasPortalCta) return cleaned;
  // Replace raw URL with a crisp label when the interactive "Open Wedding Portal ↗" CTA is shown directly below
  return cleaned
    .replace(/:\s*https?:\/\/[^\s]+/gi, '.')
    .replace(/\s+https?:\/\/[^\s]+/gi, ' (via Wedding Portal link below)');
}

function renderFormattedMessageText(raw: string): React.ReactNode {
  const parts = String(raw || '').split(/(https?:\/\/[^\s]+)/g);
  return parts.map((part, idx) => {
    if (/^https?:\/\//.test(part)) {
      const compactLabel = part
        .replace(/^https?:\/\//i, '')
        .replace(/\/+$/, '');
      return (
        <span
          key={idx}
          className="text-teal-700 dark:text-teal-300 underline decoration-teal-600/40 break-all font-medium"
        >
          {compactLabel.length > 36 ? `${compactLabel.slice(0, 33)}...` : compactLabel}
        </span>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

export const BroadcastPhonePreviewStage: React.FC<BroadcastPhonePreviewStageProps> = ({
  wedding,
  households,
  ceremonies,
  senderCfg,
  selectedTemplate,
  messageTemplate,
  estimatedRecipientCount,
  optOutExcludedCount,
  pricingCategory,
  eSignApproved,
  dryRunPreview,
  showCostForecast = false,
}) => {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const phoneMeasureRef = useRef<HTMLDivElement | null>(null);
  const threadEndRef = useRef<HTMLDivElement | null>(null);
  const sandboxSeqRef = useRef(0);

  const [sampleHouseholdId, setSampleHouseholdId] = useState<string>('');
  const [phoneScreenView, setPhoneScreenView] = useState<'chat' | 'portal'>('chat');
  const [sandboxMessages, setSandboxMessages] = useState<SandboxThreadMessage[]>([]);
  const [sandboxInput, setSandboxInput] = useState('');
  const [fitMetrics, setFitMetrics] = useState<{
    scale: number;
    width: number;
    height: number;
  }>({
    scale: 0.94,
    width: 276,
    height: 590,
  });

  // Resolve sample household safely from live wedding data
  const sampleHousehold = useMemo(() => {
    if (!households || households.length === 0) return null;
    if (sampleHouseholdId) {
      const match = households.find((hh) => String(hh._id) === sampleHouseholdId);
      if (match) return match;
    }
    return households[0];
  }, [households, sampleHouseholdId]);

  const sampleFamilyLabel = sampleHousehold
    ? `${sampleHousehold.salutation ? `${sampleHousehold.salutation} ` : ''}${sampleHousehold.householdName}`
    : 'Sharma Parivar';

  const senderDisplayName =
    senderCfg.mode === 'platform_shared'
      ? 'Wedding Invite'
      : senderCfg.brandName || 'Wedding Desk';

  const senderInitials =
    senderCfg.mode === 'platform_shared'
      ? 'WI'
      : (senderCfg.brandName || 'WI').slice(0, 2).toUpperCase();

  const sampleUrl = useMemo(() => {
    const slug = wedding?.subdomainSlug || 'your-wedding';
    const token = sampleHousehold?.accessToken || 'guest';
    return `https://${slug}.tharo.app/g/${token}`;
  }, [wedding?.subdomainSlug, sampleHousehold?.accessToken]);

  const substitutedBody = useMemo(() => {
    const sal = sampleHousehold?.salutation || 'Shri';
    const hhName = sampleHousehold?.householdName || 'Sharma Parivar';
    const memberName = sampleHousehold?.members?.[0]?.fullName || 'Rajesh Sharma';
    return String(messageTemplate || '')
      .replaceAll('{{salutation}}', sal)
      .replaceAll('{{household_name}}', hhName)
      .replaceAll('{{member_name}}', memberName)
      .replaceAll('{{portal_link}}', sampleUrl);
  }, [messageTemplate, sampleHousehold, sampleUrl]);

  const hasPortalTokenOrLink =
    Boolean(messageTemplate.includes('{{portal_link}}') || /https?:\/\//.test(substitutedBody)) &&
    selectedTemplate?.attachPortalLink !== false;

  const ctaButtons = useMemo(() => {
    if (selectedTemplate?.buttons && selectedTemplate.buttons.length > 0) {
      return selectedTemplate.buttons;
    }
    const list: Array<{ type: 'URL' | 'QUICK_REPLY'; text: string }> = [];
    if (hasPortalTokenOrLink) {
      list.push({ type: 'URL', text: 'Open Wedding Portal' });
    }
    list.push({ type: 'QUICK_REPLY', text: 'Confirm RSVP' });
    list.push({ type: 'QUICK_REPLY', text: 'View Schedule' });
    return list;
  }, [selectedTemplate?.buttons, hasPortalTokenOrLink]);

  const displayBubbleBody = useMemo(
    () => stripTrailingPortalUrl(substitutedBody, hasPortalTokenOrLink),
    [substitutedBody, hasPortalTokenOrLink]
  );

  // Match Design & Preview / Host Portal WeddingSharedPhoneStage ResizeObserver scaling 1:1
  useIsoLayoutEffect(() => {
    const stageEl = stageRef.current;
    const contentEl = phoneMeasureRef.current;
    if (!stageEl || !contentEl) return;

    const recompute = () => {
      const availW = Math.max(120, stageEl.clientWidth - 28);
      const availH = Math.max(120, stageEl.clientHeight - 28);
      const natW = contentEl.offsetWidth || 294;
      const natH = contentEl.offsetHeight || 628;
      if (natW <= 0 || natH <= 0) return;

      const scaleX = availW / natW;
      const scaleY = availH / natH;
      const nextScale = Math.max(0.45, Math.min(1.3, scaleX, scaleY));
      const nextWidth = Math.max(1, Math.floor(natW * nextScale));
      const nextHeight = Math.max(1, Math.floor(natH * nextScale));

      setFitMetrics((prev) =>
        Math.abs(prev.scale - nextScale) < 0.004 &&
        prev.width === nextWidth &&
        prev.height === nextHeight
          ? prev
          : { scale: nextScale, width: nextWidth, height: nextHeight }
      );
    };

    recompute();
    const obs = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(recompute) : null;
    obs?.observe(stageEl);
    obs?.observe(contentEl);
    return () => obs?.disconnect();
  }, [eSignApproved, dryRunPreview, showCostForecast]);

  useEffect(() => {
    if (sandboxMessages.length > 0 && phoneScreenView === 'chat') {
      threadEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
    }
  }, [sandboxMessages.length, phoneScreenView]);

  const rateMeta = getWeddingMetaCategoryRate(pricingCategory);
  const exGstTotal = estimatedRecipientCount * rateMeta.exGst;
  const inclGstTotal = exGstTotal * 1.18;

  const appendSandboxReply = (label: string) => {
    const nowLabel = new Date().toLocaleTimeString('en-IN', {
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    });
    sandboxSeqRef.current += 1;
    const guestId = `sbx-in-${sandboxSeqRef.current}`;
    const autoAckText =
      label === 'Confirm RSVP'
        ? `Thank you ${sampleHousehold?.householdName || 'for confirming'}! Your attendance & pass remain updated on your Wedding Portal.`
        : label === 'View Schedule'
        ? `Here is your personalized schedule: ${ceremonies.length} ${pluralize(ceremonies.length, 'ceremony')} ready in your Guest Portal.`
        : null;

    let outboundMsg: SandboxThreadMessage[] = [];
    if (autoAckText) {
      sandboxSeqRef.current += 1;
      outboundMsg = [
        {
          id: `sbx-out-${sandboxSeqRef.current}`,
          direction: 'outbound',
          text: autoAckText,
          timeLabel: nowLabel,
        },
      ];
    }

    setSandboxMessages((prev) => [
      ...prev,
      { id: guestId, direction: 'inbound', text: label, timeLabel: nowLabel },
      ...outboundMsg,
    ]);
  };

  const handleSandboxSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = sandboxInput.trim();
    if (!trimmed) return;
    appendSandboxReply(trimmed);
    setSandboxInput('');
  };

  const coupleTitle = wedding?.coupleNames
    ? `${wedding.coupleNames.partner1 || 'Bride'} & ${wedding.coupleNames.partner2 || 'Groom'}`
    : wedding?.title || 'Wedding Celebration';

  return (
    <div className={showCostForecast ? 'min-w-0 flex flex-col gap-2.5' : 'min-w-0 h-full min-h-0 flex flex-col'}>
      {/* Studio Glass Preview Stage — exact 1:1 Design & Preview / Host Portal WeddingSharedPhoneStage */}
      <aside
        data-testid="broadcast-live-preview-pane"
        className={`${previewGlassStyles.previewCanvasGlass} min-w-0 ${
          showCostForecast ? 'h-[660px]' : 'h-full min-h-0'
        } flex flex-col rounded-2xl p-2.5 sm:p-3 gap-1.5 overflow-hidden`}
      >
        {/* Compact Studio Preview Header */}
        <div className="shrink-0 space-y-1.5">
          <div className="h-8 flex items-center justify-between gap-2 min-w-0">
            <div className="flex items-center gap-1.5 min-w-0 shrink-0">
              <span className="text-xs font-semibold text-slate-900 dark:text-white tracking-tight whitespace-nowrap">
                Live Preview
              </span>
              {sandboxMessages.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setSandboxMessages([]);
                    setPhoneScreenView('chat');
                  }}
                  aria-label="Clear Preview Chat"
                  className="h-6 px-2 rounded-lg bg-white/85 dark:bg-[#17181b] border border-slate-200/85 dark:border-white/12 text-[10.5px] font-semibold text-slate-600 dark:text-zinc-300 hover:text-slate-950 dark:hover:text-white inline-flex items-center gap-1 cursor-pointer shrink-0"
                >
                  <RotateCcw className="w-2.5 h-2.5" />
                  <span>Clear</span>
                </button>
              )}
            </div>

            <div className="min-w-[130px] max-w-[210px] flex-1 flex justify-end">
              <SalonSelect
                aria-label="Sample family preview"
                value={sampleHousehold?._id ? String(sampleHousehold._id) : ''}
                onChange={(e) => setSampleHouseholdId(e.target.value)}
                className="h-7 w-full rounded-xl bg-white/95 dark:bg-[#17181b] border border-slate-200/85 dark:border-white/12 px-2.5 text-base md:text-[11px] font-medium text-slate-800 dark:text-zinc-100"
              >
                {households.length === 0 ? (
                  <option value="">Sample: Sharma Parivar</option>
                ) : (
                  households.slice(0, 100).map((hh) => (
                    <option key={String(hh._id)} value={String(hh._id)}>
                      Sample: {hh.householdName}
                    </option>
                  ))
                )}
              </SalonSelect>
            </div>
          </div>

          {!eSignApproved && (
            <div className="rounded-xl bg-amber-500/[0.10] dark:bg-amber-500/[0.14] border border-amber-500/25 px-2.5 py-1.5 text-[10.5px] font-medium text-amber-950 dark:text-amber-200 flex items-center gap-1.5 leading-snug">
              <ShieldAlert className="w-3.5 h-3.5 shrink-0 text-amber-700 dark:text-amber-400" />
              <span className="truncate">Host Pre-Broadcast E-Sign approval pending</span>
            </div>
          )}
        </div>

        {/* Persistent Phone Stage — exact 1:1 padding & scale math with WeddingSharedPhoneStage */}
        <div
          ref={stageRef}
          data-testid="broadcast-preview-phone-stage"
          className="flex-1 min-h-0 w-full flex items-center justify-center overflow-visible py-3.5 px-3"
        >
          <div
            style={{ width: `${fitMetrics.width}px`, height: `${fitMetrics.height}px` }}
            className="relative shrink-0 overflow-visible"
          >
            <div
              ref={phoneMeasureRef}
              style={{
                width: '294px',
                transform: `scale(${fitMetrics.scale})`,
                transformOrigin: 'top left',
              }}
              className="w-[294px]"
            >
              <IPhone18ProFrame
                maxWidthClass="max-w-[294px]"
                statusTone="auto"
                screenClassName="h-[600px] bg-[#F8FAFC] dark:bg-[#131316] text-slate-900 dark:text-zinc-100"
              >
                {phoneScreenView === 'portal' ? (
                  /* ── Simulated In-Phone Wedding Portal View ── */
                  <div className="flex-1 min-h-0 flex flex-col bg-[#F8FAFC] dark:bg-[#131316]">
                    <div
                      className={`px-3 py-2.5 flex items-center gap-2 shrink-0 ${chatStyles.floatingHeaderLight} dark:hidden`}
                    >
                      <button
                        type="button"
                        onClick={() => setPhoneScreenView('chat')}
                        className="h-7 px-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-[11px] font-semibold text-slate-800 inline-flex items-center gap-1 cursor-pointer shrink-0"
                      >
                        <ArrowLeft className="w-3 h-3" />
                        <span>Chat</span>
                      </button>
                      <div className="min-w-0 flex-1">
                        <p className="text-[11.5px] font-semibold text-slate-900 truncate">
                          {coupleTitle}
                        </p>
                        <p className="text-[9.5px] text-slate-500 truncate">
                          Guest Portal Preview
                        </p>
                      </div>
                    </div>
                    <div
                      className={`hidden dark:flex px-3 py-2.5 items-center gap-2 shrink-0 ${chatStyles.floatingHeaderDark}`}
                    >
                      <button
                        type="button"
                        onClick={() => setPhoneScreenView('chat')}
                        className="h-7 px-2 rounded-lg bg-white/10 hover:bg-white/15 text-[11px] font-semibold text-white inline-flex items-center gap-1 cursor-pointer shrink-0"
                      >
                        <ArrowLeft className="w-3 h-3" />
                        <span>Chat</span>
                      </button>
                      <div className="min-w-0 flex-1">
                        <p className="text-[11.5px] font-semibold text-white truncate">
                          {coupleTitle}
                        </p>
                        <p className="text-[9.5px] text-zinc-400 truncate">
                          Guest Portal Preview
                        </p>
                      </div>
                    </div>

                    <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain scrollbar-none p-3 space-y-2.5">
                      <div className="rounded-2xl bg-white dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 p-3.5 space-y-2 shadow-2xs">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[10px] font-semibold uppercase tracking-wider text-teal-700 dark:text-teal-300">
                            Personalized Guest Pass
                          </span>
                          <span className={getWeddingStatusClass(getRsvpStatusTone(sampleHousehold?.rsvpStatus || 'pending'))}>
                            {String(sampleHousehold?.rsvpStatus || 'pending').toUpperCase()}
                          </span>
                        </div>
                        <p className="text-sm font-semibold text-slate-900 dark:text-white leading-snug">
                          Welcome, {sampleFamilyLabel}
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-zinc-400 leading-relaxed">
                          {sampleHousehold?.members?.length || 1}{' '}
                          {pluralize(sampleHousehold?.members?.length || 1, 'guest')} ·{' '}
                          {formatGuestSide(sampleHousehold?.side)}
                        </p>
                      </div>

                      <div className="rounded-2xl bg-white dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 p-3 space-y-2">
                        <p className="text-[11px] font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                          <CalendarDays className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                          <span>Celebration Itinerary ({ceremonies.length})</span>
                        </p>
                        {ceremonies.slice(0, 3).map((cer) => (
                          <div
                            key={String(cer._id || cer.title)}
                            className="rounded-xl bg-slate-50 dark:bg-[#1d1f25] px-2.5 py-2 text-[11px] space-y-0.5"
                          >
                            <p className="font-semibold text-slate-900 dark:text-white truncate">
                              {cer.title}
                            </p>
                            <p className="text-[10px] text-slate-500 dark:text-zinc-400 truncate">
                              {cer.venueName || wedding?.venueCity || 'Venue TBD'}
                            </p>
                          </div>
                        ))}
                      </div>

                      <button
                        type="button"
                        onClick={() => setPhoneScreenView('chat')}
                        className="w-full h-8 rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 text-white text-xs font-semibold cursor-pointer"
                      >
                        ← Back to WhatsApp Thread
                      </button>
                    </div>
                  </div>
                ) : (
                  /* ── Event Planner OS Chats UI inside iPhone 18 Pro ── */
                  <div className="flex-1 min-h-0 flex flex-col bg-[#F8FAFC] dark:bg-[#131316]">
                    {/* Event Planner OS Floating Chat Header (Light & Dark parity, no dark-green bar) */}
                    <div className="shrink-0">
                      <div
                        className={`px-3 py-2 flex items-center gap-2 ${chatStyles.floatingHeaderLight} dark:hidden`}
                      >
                        <div className="w-7 h-7 rounded-full bg-[#008069] text-white flex items-center justify-center text-[10px] font-bold shrink-0 shadow-2xs">
                          {senderInitials}
                        </div>
                        <div className="min-w-0 flex-1 leading-tight">
                          <div className="flex items-center gap-1 min-w-0">
                            <span className="text-[11.5px] font-semibold text-slate-900 truncate">
                              {senderDisplayName}
                            </span>
                            <BadgeCheck className="w-3 h-3 text-[#008069] shrink-0" />
                          </div>
                          <p className="text-[9.5px] text-slate-500 truncate tabular-nums">
                            {senderCfg.phoneNumber || 'Official Wedding Channel'}
                          </p>
                        </div>
                      </div>
                      <div
                        className={`hidden dark:flex px-3 py-2 items-center gap-2 ${chatStyles.floatingHeaderDark}`}
                      >
                        <div className="w-7 h-7 rounded-full bg-[#008069] text-white flex items-center justify-center text-[10px] font-bold shrink-0 shadow-2xs">
                          {senderInitials}
                        </div>
                        <div className="min-w-0 flex-1 leading-tight">
                          <div className="flex items-center gap-1 min-w-0">
                            <span className="text-[11.5px] font-semibold text-white truncate">
                              {senderDisplayName}
                            </span>
                            <BadgeCheck className="w-3 h-3 text-emerald-400 shrink-0" />
                          </div>
                          <p className="text-[9.5px] text-zinc-400 truncate tabular-nums">
                            {senderCfg.phoneNumber || 'Official Wedding Channel'}
                          </p>
                        </div>
                      </div>
                    </div>

                    {/* Scrollable Chats Thread Area (overscroll-contain so outer page never scrolls) */}
                    <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain scrollbar-none px-2.5 py-3 space-y-2.5">
                      <div className="flex justify-center">
                        <span className="px-2.5 py-0.5 rounded-full text-[9.5px] font-semibold bg-white/90 dark:bg-[#1c1e24] border border-slate-200/80 dark:border-white/10 text-slate-600 dark:text-zinc-300 shadow-2xs">
                          Today
                        </span>
                      </div>

                      {/* Broadcast Message Card Bubble */}
                      <div className="flex flex-col items-end">
                        <div
                          className={`w-full max-w-[94%] rounded-[18px] rounded-tr-[4px] p-2.5 space-y-1.5 border border-black/[0.05] dark:border-white/[0.08] ${chatStyles.bubbleOutboundLight} dark:!bg-[#005c4b] dark:!text-[#f0f4f3]`}
                        >
                          {selectedTemplate?.headerType === 'IMAGE' && selectedTemplate.headerMediaUrl && (
                            <img
                              src={selectedTemplate.headerMediaUrl}
                              alt={selectedTemplate.title}
                              className="w-full max-h-28 object-cover rounded-xl"
                            />
                          )}
                          {selectedTemplate?.headerType === 'TEXT' && selectedTemplate.headerText && (
                            <p className="text-[11.5px] font-bold leading-snug">
                              {selectedTemplate.headerText}
                            </p>
                          )}

                          <p className="text-[11.5px] leading-[1.45] whitespace-pre-wrap break-words">
                            {renderFormattedMessageText(displayBubbleBody)}
                          </p>

                          {selectedTemplate?.footerText && (
                            <p className="text-[10px] opacity-75 pt-0.5">
                              {selectedTemplate.footerText}
                            </p>
                          )}

                          <div className="flex items-center justify-end gap-1 text-[9.5px] opacity-75 tabular-nums">
                            <span>9:41 AM</span>
                            <CheckCheck className="w-3.5 h-3.5 text-sky-600 dark:text-sky-300" />
                          </div>

                          {/* Interactive CTA / Quick-Reply Actions inside Message Card */}
                          {ctaButtons.length > 0 && (
                            <div className="pt-1.5 border-t border-black/[0.08] dark:border-white/[0.12] flex flex-col gap-1">
                              {ctaButtons.map((btn, idx) => (
                                <button
                                  key={`${btn.text}-${idx}`}
                                  type="button"
                                  onClick={() => {
                                    if (btn.type === 'URL' || btn.text.toLowerCase().includes('portal')) {
                                      setPhoneScreenView('portal');
                                    } else {
                                      appendSandboxReply(btn.text);
                                    }
                                  }}
                                  className="h-7 px-2 rounded-lg bg-white/80 hover:bg-white dark:bg-black/20 dark:hover:bg-black/30 text-[10.5px] font-semibold text-[#008069] dark:text-emerald-300 inline-flex items-center justify-center gap-1 cursor-pointer transition-colors"
                                >
                                  <span>{btn.text}</span>
                                  {(btn.type === 'URL' || btn.text.toLowerCase().includes('portal')) && (
                                    <ExternalLink className="w-2.5 h-2.5" />
                                  )}
                                </button>
                              ))}
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Simulated Client-Side Sandbox Replies */}
                      {sandboxMessages.map((msg) => (
                        <div
                          key={msg.id}
                          className={`flex ${msg.direction === 'outbound' ? 'justify-end' : 'justify-start'}`}
                        >
                          <div
                            className={`max-w-[88%] rounded-[16px] px-2.5 py-1.5 text-[11px] leading-snug space-y-1 border border-black/[0.05] dark:border-white/[0.08] ${
                              msg.direction === 'outbound'
                                ? `rounded-tr-[4px] ${chatStyles.bubbleOutboundLight} dark:!bg-[#005c4b] dark:!text-[#f0f4f3]`
                                : `rounded-tl-[4px] ${chatStyles.bubbleInboundLight} dark:!bg-[#1f2428] dark:!text-[#f1f5f9]`
                            }`}
                          >
                            <p className="whitespace-pre-wrap break-words">{msg.text}</p>
                            <div className="flex items-center justify-end gap-1 text-[9px] opacity-70 tabular-nums">
                              <span>{msg.timeLabel}</span>
                              {msg.direction === 'outbound' && (
                                <CheckCheck className="w-3 h-3 text-sky-600 dark:text-sky-300" />
                              )}
                            </div>
                          </div>
                        </div>
                      ))}

                      <div ref={threadEndRef} />
                    </div>

                    {/* Working Sandbox Reply Bar (Event Planner OS Composer Pill Parity) */}
                    <form
                      onSubmit={handleSandboxSubmit}
                      className="shrink-0 p-2 bg-[#F8FAFC] dark:bg-[#131316] border-t border-slate-200/75 dark:border-white/[0.08]"
                    >
                      <div className="h-8 rounded-full bg-white dark:bg-[#17181b] border border-slate-200/85 dark:border-white/12 pl-3 pr-1 flex items-center gap-1.5 shadow-2xs">
                        <input
                          type="text"
                          value={sandboxInput}
                          onChange={(e) => setSandboxInput(e.target.value)}
                          placeholder="Simulate guest reply..."
                          aria-label="Simulate guest reply"
                          className="flex-1 min-w-0 bg-transparent text-[11px] text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-zinc-500 outline-none"
                        />
                        <button
                          type="submit"
                          aria-label="Send test reply"
                          disabled={!sandboxInput.trim()}
                          className="w-6 h-6 rounded-full bg-[#008069] hover:bg-[#006b57] text-white inline-flex items-center justify-center shrink-0 cursor-pointer disabled:opacity-40 transition-opacity"
                        >
                          <Send className="w-3 h-3" />
                        </button>
                      </div>
                    </form>
                  </div>
                )}
              </IPhone18ProFrame>
            </div>
          </div>
        </div>
      </aside>

      {/* Optional Compact Audience & Cost Forecast Card (hidden in full-height right slot) */}
      {showCostForecast && (
      <div
        data-testid="broadcast-cost-forecast-card"
        className="shrink-0 salon-tahoe-grid-card rounded-2xl p-3 space-y-2 tabular-nums"
      >
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11.5px] font-semibold text-slate-900 dark:text-white inline-flex items-center gap-1.5 min-w-0">
            <Users className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400 shrink-0" />
            <span className="truncate">Audience &amp; Cost Forecast</span>
          </span>
          <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-[#1c1e24] border border-slate-200/80 dark:border-white/10 text-[10px] font-semibold text-slate-700 dark:text-zinc-200 shrink-0">
            {rateMeta.label} Rate
          </span>
        </div>

        <div className="rounded-xl bg-slate-50/90 dark:bg-[#17181b] border border-slate-200/75 dark:border-white/[0.08] divide-y divide-slate-200/65 dark:divide-white/[0.06] text-[11px]">
          <div className="px-2.5 py-1.5 flex items-center justify-between gap-2">
            <span className="text-slate-600 dark:text-zinc-400">Target Recipients</span>
            <span className="font-semibold text-slate-900 dark:text-white shrink-0">
              {estimatedRecipientCount} {pluralize(estimatedRecipientCount, 'phone')}
            </span>
          </div>

          <div className="px-2.5 py-1.5 flex items-center justify-between gap-2">
            <span className="text-slate-600 dark:text-zinc-400">Opt-Out / DND Excluded</span>
            <span className="font-semibold text-slate-900 dark:text-white shrink-0">
              {dryRunPreview?.skippedCounts?.total ?? optOutExcludedCount} excluded
            </span>
          </div>

          <div className="px-2.5 py-1.5 flex items-center justify-between gap-2">
            <span className="text-slate-600 dark:text-zinc-400">Estimated Cost (incl. 18% GST)</span>
            <span className="font-semibold text-teal-700 dark:text-teal-300 shrink-0">
              ₹{inclGstTotal.toFixed(2)}{' '}
              <span className="font-normal text-[10px] text-slate-500 dark:text-zinc-400">
                (₹{exGstTotal.toFixed(2)} + GST)
              </span>
            </span>
          </div>
        </div>
      </div>
      )}
    </div>
  );
};
