'use client';

import React, { useEffect, useState } from 'react';
import {
  BedDouble,
  Car,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  HelpCircle,
  Link2,
  UserPlus,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import { SalonSelect } from '@/components/salon/shared/SalonSelect';
import { SalonSegmentedControl } from '@/components/salon/shared/SalonSegmentedControl';
import {
  SalonInspectorKvRow,
  SalonInspectorOverviewCard,
} from '@/components/salon/shared/SalonInspectorPrimitives';
import {
  pluralize,
  WEDDING_SLATE_INPUT_CLASS,
  WEDDING_SLATE_TEXTAREA_CLASS,
} from '../planner/WeddingFormControls';
import { copyTextSafe } from '@/weds/lib/routing';
import styles from '@/components/chats/ChatsView.module.css';
import type { WeddingChatThread } from './useWeddingChats';
import { getWeddingStatusClass } from '../planner/WeddingStatusTheme';

interface WeddingFamilyDrawerProps {
  thread: WeddingChatThread;
  households: any[];
  onClose: () => void;
  onApplyRsvp: (mode: 'attending' | 'pending' | 'declined') => Promise<void>;
  onSaveMeta: (patch: { deskTag?: string; notes?: string }) => Promise<void>;
  onLinkOrCreate: (payload: {
    mode: 'link' | 'create';
    fromPhoneE164: string;
    householdId?: string;
    householdName?: string;
    memberName?: string;
    side?: string;
    guestOrigin?: string;
  }) => Promise<void>;
  onNavigateWeddingSubTab: (subTab: string) => void;
  onToast: (msg: string) => void;
  onTogglePipoMode?: (mode: 'pipo' | 'human') => Promise<void>;
  isDarkMode?: boolean;
  conciergeEnabled?: boolean;
  isReadOnly?: boolean;
  updatingPipoMode?: boolean;
}

const DESK_TAGS = [
  { value: '', label: 'Unassigned Desk' },
  { value: 'bride_desk', label: 'Bride Side Desk' },
  { value: 'groom_desk', label: 'Groom Side Desk' },
  { value: 'hospitality', label: 'Hospitality & Rooms' },
  { value: 'logistics', label: 'Airport & Pickups' },
];

export function WeddingFamilyDrawer({
  thread,
  households,
  onClose,
  onApplyRsvp,
  onSaveMeta,
  onLinkOrCreate,
  onNavigateWeddingSubTab,
  onToast,
  onTogglePipoMode,
  isDarkMode = false,
  conciergeEnabled = false,
  isReadOnly = false,
  updatingPipoMode = false,
}: WeddingFamilyDrawerProps) {
  const [deskTag, setDeskTag] = useState(thread.deskTag || '');
  const [notes, setNotes] = useState(thread.notes || '');
  const [busy, setBusy] = useState(false);

  // Unlinked number resolution state (Create New Household OR Link to Existing)
  const [unlinkedMode, setUnlinkedMode] = useState<'create' | 'link'>('create');
  const [newFamilyName, setNewFamilyName] = useState(thread.isUnlinked ? thread.title : '');
  const [newMemberName, setNewMemberName] = useState(thread.isUnlinked ? thread.title : '');
  const [newSide, setNewSide] = useState('both');
  const [newOrigin, setNewOrigin] = useState('outstation');
  const [linkTargetId, setLinkTargetId] = useState('');

  useEffect(() => {
    setDeskTag(thread.deskTag || '');
    setNotes(thread.notes || '');
    setNewFamilyName(thread.isUnlinked ? thread.title : '');
    setNewMemberName(thread.isUnlinked ? thread.title : '');
    setLinkTargetId('');
  }, [thread.key, thread.deskTag, thread.notes, thread.isUnlinked, thread.title]);

  const copyText = (value: string, label: string) => {
    if (!value) return;
    void copyTextSafe(value);
    onToast(`${label} copied`);
  };

  const handleRsvp = async (mode: 'attending' | 'pending' | 'declined') => {
    if (isReadOnly) return;
    setBusy(true);
    try {
      await onApplyRsvp(mode);
      onToast(
        mode === 'attending'
          ? 'Marked as Confirmed'
          : mode === 'pending'
          ? 'Marked as Pending'
          : 'Marked as Declined'
      );
    } catch (err: any) {
      onToast(err?.message || 'Could not update RSVP');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveNotes = async () => {
    if (isReadOnly) return;
    setBusy(true);
    try {
      await onSaveMeta({ deskTag, notes });
      onToast('Family desk notes saved');
    } catch (err: any) {
      onToast(err?.message || 'Could not save notes');
    } finally {
      setBusy(false);
    }
  };

  const handleResolveUnlinked = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isReadOnly) return;
    setBusy(true);
    try {
      if (unlinkedMode === 'create') {
        if (!newFamilyName.trim()) {
          onToast('Enter a family name first');
          return;
        }
        await onLinkOrCreate({
          mode: 'create',
          fromPhoneE164: thread.phone,
          householdName: newFamilyName.trim(),
          memberName: newMemberName.trim() || newFamilyName.trim(),
          side: newSide,
          guestOrigin: newOrigin,
        });
        onToast(`Created household "${newFamilyName.trim()}" and linked chat`);
      } else {
        if (!linkTargetId) {
          onToast('Select an existing family to link');
          return;
        }
        await onLinkOrCreate({
          mode: 'link',
          fromPhoneE164: thread.phone,
          householdId: linkTargetId,
          memberName: thread.title,
        });
        onToast('Linked phone number to existing family');
      }
    } catch (err: any) {
      onToast(err?.message || 'Could not link number');
    } finally {
      setBusy(false);
    }
  };

  const members: any[] = Array.isArray(thread.household?.members) ? thread.household.members : [];

  return (
    <div className="h-full flex flex-col overflow-hidden">
      <div
        className={`h-[56px] px-4 flex items-center justify-between gap-2 shrink-0 ${
          isDarkMode ? styles.floatingHeaderDark : styles.floatingHeaderLight
        }`}
      >
        <div className="min-w-0">
          <h3 className="text-[13.5px] font-semibold text-slate-900 dark:text-white truncate">
            {thread.isUnlinked ? 'Unlisted Contact' : 'Family Details'}
          </h3>
          <p className="text-[10.5px] text-slate-500 dark:text-zinc-400 truncate tabular-nums">
            {thread.isUnlinked ? thread.phone : `${thread.title} · ${thread.phone}`}
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close family drawer"
          data-tahoe-tooltip="Close details"
          className={`w-7 h-7 rounded-full inline-flex items-center justify-center text-slate-600 dark:text-slate-300 cursor-pointer shrink-0 ${
            isDarkMode ? styles.specularPillDark : styles.specularPillLight
          }`}
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto px-4 py-3 pb-6 space-y-3 scrollbar-none">
        {thread.needsWeddingTag && (
          <div className="rounded-xl bg-amber-50/90 dark:bg-amber-950/40 border border-amber-300/70 dark:border-amber-500/30 p-2.5 text-[11px] text-amber-950 dark:text-amber-200 leading-snug">
            This guest number appears in multiple active agency weddings. Verify the family details below before applying RSVP.
          </div>
        )}

        {thread.isUnlinked ? (
          <form onSubmit={handleResolveUnlinked} className="space-y-3">
            <div className="rounded-xl bg-white/90 dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 p-3 space-y-2.5">
              <p className="text-[11.5px] text-slate-600 dark:text-zinc-300 leading-snug">
                Create a new Household for this sender or attach their alternate WhatsApp number to an existing family.
              </p>
              <SalonSegmentedControl
                layoutId="wedding-unlinked-resolve-mode"
                ariaLabel="Resolve unlisted phone"
                value={unlinkedMode}
                onChange={(v) => setUnlinkedMode(v as 'create' | 'link')}
                options={[
                  { value: 'create', label: 'New Household' },
                  { value: 'link', label: 'Link Existing' },
                ]}
              />

              {unlinkedMode === 'create' ? (
                <div className="space-y-2 pt-1">
                  <label className="block space-y-1">
                    <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">Family Name</span>
                    <input
                      type="text"
                      required
                      value={newFamilyName}
                      onChange={(e) => setNewFamilyName(e.target.value)}
                      placeholder="e.g. Sharma Parivar"
                      className={WEDDING_SLATE_INPUT_CLASS}
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">Primary Guest Name</span>
                    <input
                      type="text"
                      value={newMemberName}
                      onChange={(e) => setNewMemberName(e.target.value)}
                      placeholder="e.g. Rajesh Sharma"
                      className={WEDDING_SLATE_INPUT_CLASS}
                    />
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <label className="block space-y-1">
                      <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">Side</span>
                      <SalonSelect
                        value={newSide}
                        onChange={(e) => setNewSide(e.target.value)}
                        className="w-full h-8 rounded-xl bg-white/90 dark:bg-[#14151a] border border-slate-200/80 dark:border-white/10 px-2.5 text-base md:text-xs"
                      >
                        <option value="bride">Bride Side</option>
                        <option value="groom">Groom Side</option>
                        <option value="both">Common</option>
                      </SalonSelect>
                    </label>
                    <label className="block space-y-1">
                      <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">Guest Geography</span>
                      <SalonSelect
                        value={newOrigin}
                        onChange={(e) => setNewOrigin(e.target.value)}
                        className="w-full h-8 rounded-xl bg-white/90 dark:bg-[#14151a] border border-slate-200/80 dark:border-white/10 px-2.5 text-base md:text-xs"
                      >
                        <option value="outstation">Domestic</option>
                        <option value="local">Native</option>
                        <option value="nri">NRI</option>
                      </SalonSelect>
                    </label>
                  </div>
                </div>
              ) : (
                <div className="space-y-1.5 pt-1">
                  <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">
                    Choose Existing Family
                  </span>
                  <SalonSelect
                    value={linkTargetId}
                    onChange={(e) => setLinkTargetId(e.target.value)}
                    className="w-full h-9 rounded-xl bg-white/90 dark:bg-[#14151a] border border-slate-200/80 dark:border-white/10 px-2.5 text-base md:text-xs"
                  >
                    <option value="">Select household</option>
                    {households.map((h) => (
                      <option key={String(h._id)} value={String(h._id)}>
                        {h.householdName} ({h.primaryPhoneE164})
                      </option>
                    ))}
                  </SalonSelect>
                </div>
              )}

              <button
                type="submit"
                disabled={busy || isReadOnly}
                data-wedding-mutating="true"
                className="w-full h-8 rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-700 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                {unlinkedMode === 'create' ? <UserPlus className="w-3.5 h-3.5" /> : <Link2 className="w-3.5 h-3.5" />}
                <span>
                  {busy
                    ? 'Saving'
                    : unlinkedMode === 'create'
                    ? 'Create Household & Link'
                    : 'Link to Family'}
                </span>
              </button>
            </div>
          </form>
        ) : (
          <>
            {/* 1. Overview & Quick RSVP Controls */}
            <SalonInspectorOverviewCard title="Family Overview" className="dark:!bg-[#17181b]">
              {thread.household?.whatsappOptOut && (
                <div className="mb-2 rounded-lg bg-rose-500/12 border border-rose-500/25 px-2.5 py-1.5 text-[11px] font-semibold text-rose-700 dark:text-rose-300">
                  Guest opted out of automated WhatsApp blasts.
                </div>
              )}
              <SalonInspectorKvRow
                label="RSVP Status"
                emphasis
                value={
                  <span
                    className={`${getWeddingStatusClass(
                      thread.rsvpStatus === 'confirmed' || thread.rsvpStatus === 'partial'
                        ? 'emerald'
                        : thread.rsvpStatus === 'declined'
                        ? 'rose'
                        : 'amber'
                    )} capitalize`}
                  >
                    {thread.rsvpStatus === 'confirmed' || thread.rsvpStatus === 'partial'
                      ? 'Confirmed'
                      : thread.rsvpStatus === 'declined'
                      ? 'Declined'
                      : 'Pending'}
                  </span>
                }
              />
              <SalonInspectorKvRow
                label="Side & Origin"
                value={<span className="capitalize">{thread.side} side · {thread.origin}</span>}
              />
              <SalonInspectorKvRow
                label="24h Service Window"
                tabular
                value={thread.is24hOpen ? `Open (${thread.hoursLeft24h}h left)` : 'Template required'}
              />
              <SalonInspectorKvRow label="Family Code" value={thread.inviteCode || '—'} />
              {thread.household?.hamperStatus && (
                <SalonInspectorKvRow
                  label="Welcome Hamper"
                  value={<span className="capitalize">{String(thread.household.hamperStatus).replace(/_/g, ' ')}</span>}
                />
              )}
            </SalonInspectorOverviewCard>
            {Array.isArray(thread.household?.customTags) && thread.household.customTags.length > 0 && (
              <div className="flex flex-wrap gap-1 px-0.5">
                {thread.household.customTags.map((tag: string) => (
                  <span
                    key={tag}
                    className={getWeddingStatusClass('teal')}
                  >
                    #{tag}
                  </span>
                ))}
              </div>
            )}

            <div className="rounded-xl bg-white/90 dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 p-3 space-y-2.5">
              <span className="text-[11px] font-semibold text-slate-500 dark:text-zinc-400 block">
                Quick RSVP Override
              </span>
              <div className="grid grid-cols-3 gap-1.5">
                <button
                  type="button"
                  disabled={busy || isReadOnly}
                  data-wedding-mutating="true"
                  onClick={() => void handleRsvp('attending')}
                  className={`h-8 rounded-lg text-[11px] font-semibold inline-flex items-center justify-center gap-1 cursor-pointer transition disabled:opacity-50 ${
                    thread.rsvpStatus === 'confirmed' || thread.rsvpStatus === 'partial'
                      ? 'bg-teal-700 dark:bg-teal-600 text-white'
                      : 'bg-slate-100 dark:bg-[#14151a] text-slate-700 dark:text-zinc-200 hover:bg-teal-50 dark:hover:bg-teal-500/15'
                  }`}
                >
                  <CheckCircle2 className="w-3 h-3" />
                  <span>Confirmed</span>
                </button>
                <button
                  type="button"
                  disabled={busy || isReadOnly}
                  data-wedding-mutating="true"
                  onClick={() => void handleRsvp('pending')}
                  className={`h-8 rounded-lg text-[11px] font-semibold inline-flex items-center justify-center gap-1 cursor-pointer transition disabled:opacity-50 ${
                    thread.rsvpStatus === 'pending' || thread.rsvpStatus === 'maybe'
                      ? 'bg-amber-600 text-white'
                      : 'bg-slate-100 dark:bg-[#14151a] text-slate-700 dark:text-zinc-200 hover:bg-amber-50 dark:hover:bg-amber-500/15'
                  }`}
                >
                  <HelpCircle className="w-3 h-3" />
                  <span>Pending</span>
                </button>
                <button
                  type="button"
                  disabled={busy || isReadOnly}
                  data-wedding-mutating="true"
                  onClick={() => void handleRsvp('declined')}
                  className={`h-8 rounded-lg text-[11px] font-semibold inline-flex items-center justify-center gap-1 cursor-pointer transition disabled:opacity-50 ${
                    thread.rsvpStatus === 'declined'
                      ? 'bg-rose-600 text-white'
                      : 'bg-slate-100 dark:bg-[#14151a] text-slate-700 dark:text-zinc-200 hover:bg-rose-50 dark:hover:bg-rose-500/15'
                  }`}
                >
                  <XCircle className="w-3 h-3" />
                  <span>Declined</span>
                </button>
              </div>
              <div className="grid grid-cols-2 gap-1.5 pt-1 border-t border-slate-200/60 dark:border-white/[0.08]">
                <button
                  type="button"
                  onClick={() => copyText(thread.portalUrl, 'Invite link')}
                  className="h-8 rounded-lg border border-slate-200/80 dark:border-white/10 bg-white dark:bg-[#14151a] text-[11px] font-semibold text-slate-700 dark:text-zinc-200 inline-flex items-center justify-center gap-1 cursor-pointer"
                >
                  <Copy className="w-3 h-3" />
                  <span>Copy Link</span>
                </button>
                <button
                  type="button"
                  onClick={() => copyText(thread.inviteCode, 'Family code')}
                  className="h-8 rounded-lg border border-slate-200/80 dark:border-white/10 bg-white dark:bg-[#14151a] text-[11px] font-semibold text-slate-700 dark:text-zinc-200 inline-flex items-center justify-center gap-1 cursor-pointer"
                >
                  <Check className="w-3 h-3" />
                  <span>Copy Code</span>
                </button>
              </div>
            </div>

            {onTogglePipoMode && (
              <div className="rounded-xl bg-white/90 dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 p-3 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold text-slate-500 dark:text-zinc-400">
                    Reply Handling Mode
                  </span>
                  <span
                    className={`${getWeddingStatusClass(
                      !conciergeEnabled
                        ? 'neutral'
                        : thread.pipoChatMode === 'human'
                        ? 'amber'
                        : 'emerald'
                    )} !text-[10px]`}
                  >
                    {!conciergeEnabled ? 'AI Off (Manual)' : thread.pipoChatMode === 'human' ? 'Human' : 'Pipo 24×7'}
                  </span>
                </div>
                {conciergeEnabled ? (
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      disabled={busy || updatingPipoMode || isReadOnly || thread.pipoChatMode !== 'human'}
                      data-wedding-mutating="true"
                      onClick={() => {
                        if (isReadOnly) return;
                        setBusy(true);
                        void onTogglePipoMode('pipo').finally(() => setBusy(false));
                      }}
                      className={`min-h-[44px] sm:min-h-[34px] rounded-lg text-[11px] font-semibold inline-flex items-center justify-center gap-1 cursor-pointer transition disabled:opacity-55 ${
                        thread.pipoChatMode !== 'human'
                          ? 'bg-[#008069] text-white dark:bg-[#80ef80] dark:text-slate-950'
                          : 'bg-slate-100 dark:bg-[#14151a] text-slate-700 dark:text-zinc-200 hover:bg-emerald-50 dark:hover:bg-[#1c1c22]'
                      }`}
                    >
                      <span>Pipo 24×7</span>
                    </button>
                    <button
                      type="button"
                      disabled={busy || updatingPipoMode || isReadOnly || thread.pipoChatMode === 'human'}
                      data-wedding-mutating="true"
                      onClick={() => {
                        if (isReadOnly) return;
                        setBusy(true);
                        void onTogglePipoMode('human').finally(() => setBusy(false));
                      }}
                      className={`min-h-[44px] sm:min-h-[34px] rounded-lg text-[11px] font-semibold inline-flex items-center justify-center gap-1 cursor-pointer transition disabled:opacity-55 ${
                        thread.pipoChatMode === 'human'
                          ? 'bg-amber-500/20 text-amber-900 dark:bg-amber-400/20 dark:text-amber-200 border border-amber-400/40'
                          : 'bg-slate-100 dark:bg-[#14151a] text-slate-700 dark:text-zinc-200 hover:bg-amber-50 dark:hover:bg-amber-500/15'
                      }`}
                    >
                      <span>Human</span>
                    </button>
                  </div>
                ) : null}
                <p className="text-[10.5px] leading-snug text-slate-500 dark:text-zinc-400">
                  {!conciergeEnabled
                    ? 'Pipo 24×7 Guest Concierge is OFF in Wedding Settings — AI never reads or auto-replies to chats.'
                    : thread.pipoChatMode === 'human'
                    ? thread.pipoHandedOffReason
                      ? `Human takeover (${thread.pipoHandedOffReason}). Zero auto-resume — switch back manually anytime.`
                      : 'Human handling manually. Zero auto-resume — switch back manually anytime.'
                    : 'Pipo replies within 24h windows when enabled; sending manually switches to Human permanently.'}
                </p>
              </div>
            )}

            {/* 2. Members & Dietary */}
            {(() => {
              const notifyAll = Boolean(thread.household?.notifyAllMemberPhones);
              const billablePhones = new Set<string>();
              if (thread.household?.primaryPhoneE164) billablePhones.add(String(thread.household.primaryPhoneE164));
              for (const m of members) {
                if ((notifyAll || m.whatsappRecipient) && m.phoneE164) {
                  billablePhones.add(String(m.phoneE164));
                }
              }
              const billableCount = Math.min(8, billablePhones.size);
              return (
                <div className="rounded-xl bg-white/90 dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 p-3 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold text-slate-700 dark:text-zinc-200 inline-flex items-center gap-1.5">
                      <Users className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                      {members.length} {pluralize(members.length, 'Member')} · {billableCount} {pluralize(billableCount, 'phone')}
                    </span>
                    <button
                      type="button"
                      onClick={() => onNavigateWeddingSubTab('households')}
                      className="text-[11px] font-semibold text-teal-700 dark:text-teal-300 hover:underline cursor-pointer"
                    >
                      Open Households
                    </button>
                  </div>
                  <div className="space-y-1.5">
                    {members.map((m: any, idx: number) => {
                      const rsvps: any[] = Array.isArray(m.ceremonyRsvps) ? m.ceremonyRsvps : [];
                      const hasGoing = rsvps.some((r) => r.status === 'attending' || r.status === 'confirmed');
                      const allDeclined = rsvps.length > 0 && rsvps.every((r) => r.status === 'declined');
                      const memberRsvp = hasGoing
                        ? 'Confirmed'
                        : allDeclined
                        ? 'Declined'
                        : 'Pending';
                      const waActive =
                        m.isPrimary || Boolean(m.phoneE164 && (notifyAll || m.whatsappRecipient));
                      return (
                        <div
                          key={String(m._id || idx)}
                          className="rounded-lg bg-slate-50/90 dark:bg-[#14151a] px-2.5 py-1.5 space-y-0.5 text-xs"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-medium text-slate-900 dark:text-zinc-100 whitespace-normal break-words">
                              {m.fullName}
                              {m.relationLabel ? (
                                <span className="text-[10.5px] font-normal text-slate-500 dark:text-zinc-400">
                                  {' '}
                                  ({m.relationLabel})
                                </span>
                              ) : null}
                            </span>
                            <span
                              className={`text-[10.5px] font-semibold shrink-0 ${
                                memberRsvp === 'Confirmed'
                                  ? 'text-teal-700 dark:text-teal-300'
                                  : memberRsvp === 'Declined'
                                  ? 'text-rose-600 dark:text-rose-400'
                                  : 'text-amber-700 dark:text-amber-300'
                              }`}
                            >
                              {memberRsvp}
                            </span>
                          </div>
                          <div className="flex flex-wrap items-center justify-between gap-1 text-[10.5px] text-slate-500 dark:text-zinc-400 tabular-nums">
                            <span>
                              {m.age !== undefined ? `${m.age} yrs · ` : `${m.ageGroup || 'adult'} · `}
                              {(m.dietaryTags || []).join(', ') || 'Standard'}
                            </span>
                            {m.phoneE164 && (
                              <span className={waActive ? 'text-teal-700 dark:text-teal-300 font-medium' : ''}>
                                {m.phoneE164}
                                {waActive ? ' (WA)' : ''}
                              </span>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })()}

            {/* 3. Room & Pickup Glance */}
            <div className="rounded-xl bg-white/90 dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 p-3 space-y-2">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="inline-flex items-center gap-1.5 text-slate-600 dark:text-zinc-300">
                  <BedDouble className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                  Room
                </span>
                <button
                  type="button"
                  onClick={() => onNavigateWeddingSubTab('rooms')}
                  className="font-semibold text-slate-900 dark:text-white hover:text-teal-700 dark:hover:text-teal-300 cursor-pointer"
                >
                  {thread.room ? `${thread.room.hotelName} · ${thread.room.roomNumber}` : 'Not assigned →'}
                </button>
              </div>
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="inline-flex items-center gap-1.5 text-slate-600 dark:text-zinc-300">
                  <Car className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                  Pickup
                </span>
                <button
                  type="button"
                  onClick={() => onNavigateWeddingSubTab('pickups')}
                  className="font-semibold text-slate-900 dark:text-white hover:text-teal-700 dark:hover:text-teal-300 cursor-pointer"
                >
                  {thread.pickupBatch
                    ? thread.pickupBatch.vehicleLabel || thread.pickupBatch.batchLabel || 'Assigned'
                    : 'Not scheduled →'}
                </button>
              </div>
            </div>

            {/* 4. Desk Assignment & Coordinator Notes */}
            <div className="rounded-xl bg-white/90 dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 p-3 space-y-2">
              <label className="block space-y-1">
                <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">Assigned Desk</span>
                <SalonSelect
                  value={deskTag}
                  onChange={(e) => setDeskTag(e.target.value)}
                  className="w-full h-8 rounded-lg bg-white dark:bg-[#14151a] border border-slate-200/80 dark:border-white/10 px-2.5 text-base md:text-xs"
                >
                  {DESK_TAGS.map((d) => (
                    <option key={d.value} value={d.value}>
                      {d.label}
                    </option>
                  ))}
                </SalonSelect>
              </label>
              <label className="block space-y-1">
                <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">Coordinator Notes</span>
                <textarea
                  rows={3}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Welcome hamper, elder wheelchair, early check-in note"
                  className={`${WEDDING_SLATE_TEXTAREA_CLASS} !min-h-[72px]`}
                />
              </label>
              <button
                type="button"
                disabled={busy || isReadOnly}
                data-wedding-mutating="true"
                onClick={() => void handleSaveNotes()}
                className="w-full h-8 rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-700 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                {(deskTag !== (thread.deskTag || '') || notes !== (thread.notes || '')) && !busy && (
                  <span aria-hidden="true" className="w-1.5 h-1.5 rounded-full bg-amber-300" />
                )}
                <span>
                  {busy
                    ? 'Saving'
                    : deskTag !== (thread.deskTag || '') || notes !== (thread.notes || '')
                    ? 'Save Unsaved Notes'
                    : 'Save Desk Notes'}
                </span>
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
