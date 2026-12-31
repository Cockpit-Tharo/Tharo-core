'use client';

import React, { useState } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Circle,
  MailOpen,
  SlidersHorizontal,
  UserCheck,
  X,
} from 'lucide-react';
import { weddingApiFetch } from '@/weds/lib/apiClient';
import { getWeddingParentSides } from '../shared/consumerHelpers';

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
  const [collapsed, setCollapsed] = useState(false);

  if (!wedding || wedding.isDemo || wedding.setupChecklistDismissed || localDismissed) {
    return null;
  }

  const parentSides = getWeddingParentSides(wedding);
  const rsvpRulesDone = Boolean(
    (parentSides.brideDisplay || parentSides.groomDisplay) &&
      wedding.venueCity &&
      ceremoniesCount > 0 &&
      (wedding.hospitalityDirectory?.hotelDeskPhone ||
        wedding.hospitalityDirectory?.plannerConciergePhone ||
        wedding.privacyContactEmail ||
        wedding.privacyContactPhoneE164)
  );
  const designPreviewDone = Boolean(
    wedding.themeConfirmedByHost ||
      wedding.customCoverBannerUrl ||
      wedding.customInviteMedia?.status === 'published' ||
      wedding.inviteHeroVideo?.storageKey ||
      (Array.isArray(wedding.inviteHeroSlides) && wedding.inviteHeroSlides.length > 0)
  );
  const hostPortalDone = Boolean(
    wedding.leadPartnerName ||
      wedding.leadPartnerUserId ||
      (Array.isArray(wedding.hostSupportDirectory) && wedding.hostSupportDirectory.length > 0)
  );

  const steps = [
    {
      id: 'configure',
      num: 1,
      title: 'RSVP & Rules',
      hint: rsvpRulesDone ? 'Function groups, meals & ID purge set' : 'Add function groups, helpdesk & dietary rules',
      done: rsvpRulesDone,
      targetTab: 'wedding_setup',
      Icon: SlidersHorizontal,
    },
    {
      id: 'theme',
      num: 2,
      title: 'Design & Preview',
      hint: designPreviewDone ? 'Invite card & theme ready' : 'Choose invite theme, video or image deck',
      done: designPreviewDone,
      targetTab: 'theme_design',
      Icon: MailOpen,
    },
    {
      id: 'host_portal',
      num: 3,
      title: 'Host Portal',
      hint: hostPortalDone ? 'Lead planner & host access ready' : 'Assign lead planner & configure host access',
      done: hostPortalDone,
      targetTab: 'team_hosts',
      Icon: UserCheck,
    },
  ];

  const completedCount = steps.filter((s) => s.done).length;
  // Auto-hide once all 3 steps complete (unless still Draft)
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
      aria-label="Draft Wedding Setup Checklist"
      className="rounded-2xl bg-white/95 dark:bg-[#14151a] border border-slate-200/85 dark:border-white/12 p-3 sm:p-3.5 space-y-2.5 shadow-2xs"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0 flex items-center gap-2 flex-wrap">
          <h2 className="text-xs sm:text-[13px] font-semibold text-slate-900 dark:text-white">
            Draft Setup Checklist
          </h2>
          <span className="px-2 py-0.5 rounded-md bg-teal-500/14 text-teal-700 dark:text-teal-300 text-[10.5px] font-semibold tabular-nums">
            {completedCount}/{steps.length} complete ({pct}%)
          </span>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => setCollapsed((v) => !v)}
            aria-expanded={!collapsed}
            className="tahoe-touch-target relative h-7 px-2 rounded-lg text-[11px] font-medium text-slate-500 dark:text-zinc-400 hover:text-slate-800 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-[#202227] inline-flex items-center gap-1 cursor-pointer"
          >
            <span>{collapsed ? 'Expand' : 'Collapse'}</span>
            {collapsed ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronUp className="w-3.5 h-3.5" />}
          </button>
          <button
            type="button"
            disabled={dismissing}
            onClick={() => void handleDismiss()}
            aria-label="Dismiss draft setup checklist"
            data-tahoe-tooltip="Dismiss checklist"
            className="tahoe-touch-target relative h-7 w-7 rounded-lg text-slate-500 dark:text-zinc-400 hover:text-slate-800 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-[#202227] inline-flex items-center justify-center cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {!collapsed && (
        <>
          <div className="h-1 w-full rounded-full bg-slate-200/80 dark:bg-white/[0.1] overflow-hidden">
            <div
              className="h-full rounded-full bg-teal-600 dark:bg-teal-500 transition-all duration-300"
              style={{ width: `${Math.max(0, Math.min(100, pct))}%` }}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            {steps.map((step) => (
              <button
                key={step.id}
                type="button"
                onClick={() => onNavigateSubTab(step.targetTab)}
                className={`min-h-[48px] text-left rounded-xl p-2.5 border transition flex items-start justify-between gap-2 cursor-pointer ${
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
        </>
      )}
    </section>
  );
}
