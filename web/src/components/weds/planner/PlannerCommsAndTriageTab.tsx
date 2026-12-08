'use client';

import React, { useEffect, useState } from 'react';
import {
  MicOff,
  ExternalLink,
  CheckCircle2,
  X,
} from 'lucide-react';
import { weddingApiFetch } from '@/weds/lib/apiClient';
import { SalonKpiCard, SalonKpiStrip } from '@/components/salon/shared/SalonKpiStrip';
import {
  paginateSalonItems,
  SalonListPagination,
  SalonToolbarBar,
  SalonToolbarSearch,
  useSalonDynamicPageSize,
} from '@/components/salon/shared/SalonToolbarPrimitives';
import { SalonSegmentedControl } from '@/components/salon/shared/SalonSegmentedControl';
import { SalonSelect } from '@/components/salon/shared/SalonSelect';
import { WeddingBroadcastView } from './WeddingBroadcastView';

interface PlannerCommsAndTriageTabProps {
  mode: 'triage' | 'composer';
  wedding: any;
  triage: any;
  households: any[];
  groups: any[];
  showKpiWidgets?: boolean;
  onRefresh: () => Promise<void> | void;
}

export function PlannerCommsAndTriageTab({
  mode,
  wedding,
  triage,
  households,
  groups,
  showKpiWidgets = true,
  onRefresh,
}: PlannerCommsAndTriageTabProps) {
  const [triageBucket, setTriageBucket] = useState<
    'audioReplies' | 'textReplies' | 'changedFollowUp' | 'unlinkedNumbers' | 'noReplyYet'
  >('audioReplies');
  const [triageSearch, setTriageSearch] = useState('');
  const [triagePage, setTriagePage] = useState(1);
  const [linkedHouseholdByReply, setLinkedHouseholdByReply] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    setTriagePage(1);
  }, [triageBucket, triageSearch]);

  const triagePageSize = useSalonDynamicPageSize({
    viewMode: 'grid',
    isFilterRailDocked: false,
    isRightInspectorOpen: false,
    hasKpiRow: showKpiWidgets,
    gridCardHeight: 210,
    maxGridCols: 2,
  });

  const handleApplyReply = async (reply: any, rsvpMode: 'attending' | 'declined') => {
    const replyKey = String(reply._id || reply.replyId || '');
    const explicitLinkedId = linkedHouseholdByReply[replyKey];
    const targetHhId = reply.householdId || explicitLinkedId || null;
    if (!targetHhId) {
      setNotice('Please select which household this unlinked phone number belongs to before applying RSVP.');
      return;
    }
    const targetReplyId = reply.replyId || reply._id;
    setBusyId(String(reply._id));
    setNotice(null);
    try {
      await weddingApiFetch(
        `/planner/weddings/${encodeURIComponent(wedding._id)}/replies/${encodeURIComponent(targetReplyId)}/apply`,
        {
          method: 'POST',
          body: JSON.stringify({
            householdId: String(targetHhId),
            mode: rsvpMode,
            notes: `Applied from ${reply.replyType} triage`,
          }),
        }
      );
      setNotice(`Official RSVP updated (${rsvpMode}) and reply marked reviewed`);
      await onRefresh();
    } catch (err: any) {
      setNotice(err?.message || 'Could not apply reply');
    } finally {
      setBusyId(null);
    }
  };

  if (mode === 'composer') {
    return (
      <WeddingBroadcastView
        embedded
        externalWedding={wedding}
        externalHouseholds={households}
        externalGroups={groups}
        externalShowKpiWidgets={showKpiWidgets}
        onRefresh={onRefresh}
      />
    );
  }

  const counts = triage?.counts || {};
    const audioCount = counts.audio_replies || (triage?.audioReplies || []).length;
    const textCount = counts.text_replies || (triage?.textReplies || []).length;
    const followUpCount = (triage?.changedFollowUp || []).length;
    const unlinkedCount = counts.unlinked_numbers || (triage?.unlinkedNumbers || []).length;
    const noReplyCount = (triage?.noReplyYet || []).length;

    const rawItems: any[] = triage?.[triageBucket] || [];
    const q = triageSearch.trim().toLowerCase();
    const activeItems = !q
      ? rawItems
      : rawItems.filter((item: any) =>
          [item.senderProfileName, item.householdName, item.fromPhoneE164, item.primaryPhoneE164, item.textBody]
            .filter(Boolean)
            .some((v) => String(v).toLowerCase().includes(q))
        );
    const { pagedItems: pagedTriage, safePage: safeTriagePage } = paginateSalonItems(
      activeItems,
      triagePage,
      triagePageSize
    );

    return (
      <div className="flex-1 min-h-0 flex flex-col gap-3 overflow-hidden">
        <SalonKpiStrip visible={showKpiWidgets} columns={4}>
          <SalonKpiCard
            label="Voice Replies"
            value={audioCount}
            subtext="Open guest voice notes in WhatsApp"
            tone={audioCount > 0 ? 'amber' : 'teal'}
          />
          <SalonKpiCard
            label="Text Replies"
            value={textCount}
            subtext="Ready for 1-click RSVP apply"
            tone="blue"
          />
          <SalonKpiCard
            label="Changed / Unlinked"
            value={followUpCount + unlinkedCount}
            subtext={`${followUpCount} changed · ${unlinkedCount} unlinked`}
            tone="purple"
          />
          <SalonKpiCard
            label="No Reply Yet"
            value={noReplyCount}
            subtext="Eligible for WhatsApp reminder"
            tone="neutral"
          />
        </SalonKpiStrip>

        <SalonToolbarBar workspaceId="wedding-os-workspace">
          <div className="flex items-center gap-2 min-w-0">
            <SalonSegmentedControl
              layoutId="wedding-triage-buckets"
              ariaLabel="Reply triage buckets"
              equalWidth={false}
              value={triageBucket}
              onChange={(v) => setTriageBucket(v as any)}
              options={[
                { value: 'audioReplies', label: `Audio (${audioCount})` },
                { value: 'textReplies', label: `Text (${textCount})` },
                { value: 'changedFollowUp', label: `Follow-Up (${followUpCount})` },
                { value: 'unlinkedNumbers', label: `Unlinked (${unlinkedCount})` },
                { value: 'noReplyYet', label: `No Reply (${noReplyCount})` },
              ]}
            />
          </div>
          <div className="flex items-center gap-1.5 min-w-0 shrink-0">
            <SalonToolbarSearch
              value={triageSearch}
              onChange={setTriageSearch}
              placeholder="Search guest or phone"
            />
            <SalonListPagination
              totalItems={activeItems.length}
              currentPage={safeTriagePage}
              pageSize={triagePageSize}
              onPageChange={setTriagePage}
            />
            <div className="hidden @[960px]:flex items-center gap-1.5 text-[11px] font-medium text-slate-600 dark:text-zinc-300 shrink-0 pl-1">
              <MicOff className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
              <span>Voice notes stay in WhatsApp</span>
            </div>
          </div>
        </SalonToolbarBar>

        {notice && (
          <div className="shrink-0 rounded-xl bg-amber-50/90 dark:bg-amber-950/35 border border-amber-200/80 dark:border-amber-500/25 px-3.5 py-2 text-xs font-medium text-amber-950 dark:text-amber-200 flex items-center justify-between gap-2">
            <span>{notice}</span>
            <button
              type="button"
              aria-label="Dismiss notice"
              onClick={() => setNotice(null)}
              className="cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        <div className="flex-1 min-h-0 overflow-y-auto scrollbar-none pb-2">
          <div className="grid grid-cols-1 @[680px]:grid-cols-2 gap-3">
            {pagedTriage.map((item: any) => {
              if (triageBucket === 'noReplyYet') {
                return (
                  <div
                    key={String(item._id)}
                    className="h-full rounded-2xl salon-tahoe-grid-card p-4 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900 dark:text-white whitespace-normal break-words">
                        {item.householdName}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-zinc-400 tabular-nums mt-0.5">
                        {item.primaryPhoneE164} · Invite {item.inviteStatus}
                      </p>
                    </div>
                    <a
                      href={`https://wa.me/${String(item.primaryPhoneE164 || '').replace(/[^\d]/g, '')}`}
                      target="_blank"
                      rel="noreferrer"
                      className="h-8 px-3 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 shrink-0"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      WhatsApp
                    </a>
                  </div>
                );
              }

              return (
                <div
                  key={String(item._id)}
                  className="h-full rounded-2xl salon-tahoe-grid-card p-4 flex flex-col justify-between gap-3"
                >
                  <div className="space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-slate-900 dark:text-white whitespace-normal break-words">
                          {item.senderProfileName || item.fromPhoneE164}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-zinc-400 tabular-nums mt-0.5">
                          {item.fromPhoneE164} · {item.replyType === 'audio' ? 'Voice Note Metadata Only' : 'Text Reply'}
                        </p>
                      </div>
                      <span className="text-[11px] font-semibold text-amber-700 dark:text-amber-300 capitalize shrink-0">
                        {item.reviewStatus || 'unreviewed'}
                      </span>
                    </div>

                    {item.replyType === 'audio' ? (
                      <div className="rounded-xl bg-slate-50 dark:bg-white/[0.04] border border-slate-200/80 dark:border-white/[0.08] p-3 text-xs text-slate-700 dark:text-zinc-300">
                        Voice note received ({item.voiceMeta?.mimeType || 'audio/ogg'}) — Not stored on server
                      </div>
                    ) : (
                      <p className="rounded-xl bg-slate-50 dark:bg-white/[0.04] border border-slate-200/80 dark:border-white/[0.08] p-3 text-xs text-slate-800 dark:text-zinc-200 leading-relaxed max-h-20 overflow-y-auto scrollbar-none">
                        {item.textBody || 'Inbound message'}
                      </p>
                    )}
                  </div>

                  <div className="mt-auto pt-2.5 border-t border-slate-200/70 dark:border-white/[0.07] space-y-2">
                    {!item.householdId && (
                      <div className="flex items-center gap-2">
                        <SalonSelect
                          aria-label={`Assign ${item.fromPhoneE164 || 'reply'} to household`}
                          value={linkedHouseholdByReply[String(item._id)] || ''}
                          onChange={(e) =>
                            setLinkedHouseholdByReply((prev) => ({
                              ...prev,
                              [String(item._id)]: e.target.value,
                            }))
                          }
                          className="h-8 flex-1 rounded-xl bg-white dark:bg-white/[0.06] border border-slate-200/85 dark:border-white/10 px-2.5 text-xs"
                        >
                          <option value="">Select household to link...</option>
                          {households.map((hh: any) => (
                            <option key={String(hh._id)} value={String(hh._id)}>
                              {hh.householdName} ({hh.primaryPhoneE164})
                            </option>
                          ))}
                        </SalonSelect>
                      </div>
                    )}
                    <div className="flex flex-wrap items-center gap-2">
                    {item.whatsappOpenLink && (
                      <a
                        href={item.whatsappOpenLink}
                        target="_blank"
                        rel="noreferrer"
                        className="h-8 px-3 rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 text-white text-xs font-semibold inline-flex items-center gap-1.5"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        Open in WhatsApp
                      </a>
                    )}
                    <button
                      type="button"
                      disabled={busyId === String(item._id) || (!item.householdId && !linkedHouseholdByReply[String(item._id)])}
                      onClick={() => handleApplyReply(item, 'attending')}
                      className="h-8 px-3 rounded-xl salon-tahoe-control-pill text-slate-800 dark:text-zinc-100 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                      Apply Attending
                    </button>
                    <button
                      type="button"
                      disabled={busyId === String(item._id) || (!item.householdId && !linkedHouseholdByReply[String(item._id)])}
                      onClick={() => handleApplyReply(item, 'declined')}
                      className="h-8 px-3 rounded-xl border border-slate-200/85 dark:border-white/10 bg-white dark:bg-white/[0.06] text-slate-700 dark:text-zinc-200 text-xs font-semibold cursor-pointer disabled:opacity-50"
                    >
                      Mark Declined
                    </button>
                    </div>
                  </div>
                </div>
              );
            })}
            {pagedTriage.length === 0 && (
              <div className="col-span-full rounded-2xl bg-white dark:bg-[#14151a] border border-slate-200/80 dark:border-white/[0.08] p-10 text-center text-xs text-slate-500 dark:text-zinc-400">
                All clear in this triage bucket
              </div>
            )}
          </div>
        </div>
      </div>
    );
}
