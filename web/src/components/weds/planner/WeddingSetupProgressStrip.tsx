'use client';

import React, { useState } from 'react';
import {
  CheckCircle2,
  ChevronRight,
  Circle,
  Palette,
  ShieldCheck,
  Sparkles,
  UserCheck,
  X,
} from 'lucide-react';
import { weddingApiFetch } from '@/weds/lib/apiClient';

export interface WeddingSetupProgressStripProps {
  wedding: any;
  ceremoniesCount: number;
  onNavigateSubTab: (subTab: string) => void;
  onDismissed?: () => Promise<void> | void;
}

export function WeddingSetupProgressStrip({
  wedding,
  ceremoniesCount,
  onNavigateSubTab,
  onDismissed,
}: WeddingSetupProgressStripProps) {
  const [dismissing, setDismissing] = useState(false);
  const [localDismissed, setLocalDismissed] = useState(false);

  if (!wedding || wedding.isDemo || wedding.setupChecklistDismissed || localDismissed) {
    return null;
  }

  const step1Done =
    Boolean(wedding.parentsNames?.brideParents || wedding.parentsNames?.groomParents) &&
    Boolean(wedding.venueCity) &&
    ceremoniesCount > 0;
  const step2Done = Boolean(wedding.leadPartnerName || wedding.leadPartnerUserId);
  const step3Done = Boolean(
    wedding.themeConfirmedByHost ||
      wedding.customCoverBannerUrl ||
      wedding.customInviteMedia?.status === 'published'
  );
  const step4Done = Boolean(
    wedding.hospitalityDirectory?.hotelDeskPhone ||
      wedding.hospitalityDirectory?.plannerConciergePhone ||
      wedding.privacyContactEmail ||
      wedding.privacyContactPhoneE164
  );

  const steps = [
    {
      id: 'family',
      num: 1,
      title: 'Family & Dates',
      hint: step1Done ? 'Parents, venue & ceremonies ready' : 'Add parents names, venue & ceremonies',
      done: step1Done,
      targetTab: 'wedding_setup',
      Icon: Sparkles,
    },
    {
      id: 'team',
      num: 2,
      title: 'Team & Hosts',
      hint: step2Done ? `Lead: ${wedding.leadPartnerName || 'Assigned'}` : 'Assign Lead Planner & invite parents',
      done: step2Done,
      targetTab: 'team_hosts',
      Icon: UserCheck,
    },
    {
      id: 'theme',
      num: 3,
      title: 'Theme & Invite',
      hint: step3Done ? 'Stationery theme confirmed' : 'Pick invitation card & request Host sign-off',
      done: step3Done,
      targetTab: 'theme_design',
      Icon: Palette,
    },
    {
      id: 'privacy',
      num: 4,
      title: 'Helpdesk & Privacy',
      hint: step4Done ? 'Helpdesk & Guest ID Proof privacy ready' : 'Set helpdesk phones & Guest ID Proof privacy',
      done: step4Done,
      targetTab: 'wedding_setup',
      Icon: ShieldCheck,
    },
  ];

  const completedCount = steps.filter((s) => s.done).length;
  // Auto-hide once all 4 milestones are complete (unless still Draft)
  if (completedCount === steps.length && wedding.status !== 'draft') {
    return null;
  }

  const pct = Math.round((completedCount / steps.length) * 100);

  const handleDismiss = async () => {
    setLocalDismissed(true);
    setDismissing(true);
    try {
      await weddingApiFetch(`/planner/weddings/${encodeURIComponent(String(wedding._id))}`, {
        method: 'PATCH',
        body: JSON.stringify({ setupChecklistDismissed: true }),
      });
      await onDismissed?.();
    } catch {
      // Keep locally hidden for this session
    } finally {
      setDismissing(false);
    }
  };

  return (
    <section
      aria-label="Guided Wedding Setup Progress"
      className="rounded-2xl bg-white/95 dark:bg-[#14151a] border border-slate-200/85 dark:border-white/12 p-4 space-y-3 shadow-2xs"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <h2 className="text-xs sm:text-[13px] font-semibold text-slate-900 dark:text-white">
              Guided Setup Progress
            </h2>
            <span className="px-2 py-0.5 rounded-md bg-teal-500/14 text-teal-700 dark:text-teal-300 text-[10.5px] font-semibold tabular-nums">
              {completedCount} of {steps.length} done ({pct}%)
            </span>
          </div>
          <p className="text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5">
            Finish these 4 milestones in order before sending invitations to guests.
          </p>
        </div>

        <button
          type="button"
          disabled={dismissing}
          onClick={() => void handleDismiss()}
          aria-label="Dismiss setup progress strip"
          data-tahoe-tooltip="Dismiss checklist"
          className="tahoe-touch-target relative h-7 px-2 rounded-lg text-[11px] font-medium text-slate-500 dark:text-zinc-400 hover:text-slate-800 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-[#202227] inline-flex items-center gap-1 cursor-pointer"
        >
          <span>Hide</span>
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Progress Track */}
      <div className="h-1.5 w-full rounded-full bg-slate-200/80 dark:bg-white/[0.1] overflow-hidden">
        <div
          className="h-full rounded-full bg-teal-600 dark:bg-teal-500 transition-all duration-300"
          style={{ width: `${pct}%` }}
        />
      </div>

      {/* 4 Interactive Step Pills */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-2">
        {steps.map((step) => (
          <button
            key={step.id}
            type="button"
            onClick={() => onNavigateSubTab(step.targetTab)}
            className={`min-h-[54px] text-left rounded-xl p-2.5 border transition flex items-start justify-between gap-2 cursor-pointer ${
              step.done
                ? 'bg-emerald-50/75 dark:bg-emerald-950/35 border-emerald-200/80 dark:border-emerald-500/25'
                : 'bg-slate-50/90 dark:bg-[#17181b] border-slate-200/80 dark:border-white/10 hover:border-teal-500/45 dark:hover:border-teal-400/40'
            }`}
          >
            <div className="flex items-start gap-2 min-w-0">
              {step.done ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
              ) : (
                <Circle className="w-4 h-4 text-slate-400 dark:text-zinc-500 shrink-0 mt-0.5" />
              )}
              <div className="min-w-0">
                <div className="text-xs font-semibold text-slate-900 dark:text-white leading-tight">
                  {step.num}. {step.title}
                </div>
                <div className="text-[10.5px] text-slate-500 dark:text-zinc-400 mt-0.5 leading-snug whitespace-normal break-words">
                  {step.hint}
                </div>
              </div>
            </div>
            <ChevronRight className="w-3.5 h-3.5 text-slate-400 dark:text-zinc-500 shrink-0 mt-0.5" />
          </button>
        ))}
      </div>
    </section>
  );
}
