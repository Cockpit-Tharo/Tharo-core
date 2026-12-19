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
import { WEDDING_SLATE_INPUT_CLASS } from '../planner/WeddingFormControls';
import type { WeddingChatThread } from './useWeddingChats';

interface WeddingFamilyDrawerProps {
  thread: WeddingChatThread;
  households: any[];
  onClose: () => void;
  onApplyRsvp: (mode: 'attending' | 'maybe' | 'declined') => Promise<void>;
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
    if (!value || typeof navigator === 'undefined') return;
    void navigator.clipboard?.writeText(value);
    onToast(`${label} copied`);
  };

  const handleRsvp = async (mode: 'attending' | 'maybe' | 'declined') => {
    setBusy(true);
    try {
      await onApplyRsvp(mode);
      onToast(
        mode === 'attending'
          ? 'Marked as Attending'
          : mode === 'maybe'
          ? 'Marked as Maybe / Deciding'
          : 'Marked as Declined'
      );
    } catch (err: any) {
      onToast(err?.message || 'Could not update RSVP');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveNotes = async () => {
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
    <aside className="w-[320px] max-w-[92vw] h-full shrink-0 bg-[#eef1f6]/95 dark:bg-[#14161c]/95 border-l border-slate-200/80 dark:border-white/[0.08] flex flex-col overflow-hidden">
      <div className="px-4 py-3 flex items-center justify-between gap-2 shrink-0">
        <div className="min-w-0">
          <h3 className="text-xs font-semibold text-slate-900 dark:text-white truncate">
            {thread.isUnlinked ? 'Unlisted WhatsApp Number' : 'Family Details'}
          </h3>
          <p className="text-[11px] text-slate-500 dark:text-zinc-400 truncate tabular-nums">
            {thread.phone}
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close family drawer"
          className="w-7 h-7 rounded-lg hover:bg-black/[0.06] dark:hover:bg-white/[0.08] text-slate-600 dark:text-zinc-300 inline-flex items-center justify-center cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto px-3.5 pb-4 space-y-3 scrollbar-none">
        {thread.needsWeddingTag && (
          <div className="rounded-xl bg-amber-50/90 dark:bg-amber-950/40 border border-amber-300/70 dark:border-amber-500/30 p-2.5 text-[11px] text-amber-950 dark:text-amber-200 leading-snug">
            This guest number appears in multiple active agency weddings. Verify the family details below before applying RSVP.
          </div>
        )}

        {thread.isUnlinked ? (
          <form onSubmit={handleResolveUnlinked} className="space-y-3">
            <div className="rounded-xl bg-white/85 dark:bg-white/[0.05] border border-slate-200/80 dark:border-white/10 p-3 space-y-2.5">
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
                        className="w-full h-8 rounded-xl bg-white/90 dark:bg-white/[0.06] border border-slate-200/80 dark:border-white/10 px-2.5 text-xs"
                      >
                        <option value="bride">Bride Side</option>
                        <option value="groom">Groom Side</option>
                        <option value="both">Common</option>
                        <option value="vip">VIP</option>
                      </SalonSelect>
                    </label>
                    <label className="block space-y-1">
                      <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">Origin</span>
                      <SalonSelect
                        value={newOrigin}
                        onChange={(e) => setNewOrigin(e.target.value)}
                        className="w-full h-8 rounded-xl bg-white/90 dark:bg-white/[0.06] border border-slate-200/80 dark:border-white/10 px-2.5 text-xs"
                      >
                        <option value="outstation">Outstation</option>
                        <option value="local">Local</option>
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
                    className="w-full h-9 rounded-xl bg-white/90 dark:bg-white/[0.06] border border-slate-200/80 dark:border-white/10 px-2.5 text-xs"
                  >
                    <option value="">Select household...</option>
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
                disabled={busy}
                className="w-full h-8 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                {unlinkedMode === 'create' ? <UserPlus className="w-3.5 h-3.5" /> : <Link2 className="w-3.5 h-3.5" />}
                <span>
                  {busy
                    ? 'Saving...'
                    : unlinkedMode === 'create'
                    ? 'Create Household & Link'
                    : 'Link to Family'}
                </span>
              </button>
            </div>
          </form>
        ) : (
          <>
            {/* 1. Family Overview & Manual RSVP Override (for elderly / voice-note guests) */}
            <div className="rounded-xl bg-white/85 dark:bg-white/[0.05] border border-slate-200/80 dark:border-white/10 p-3 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold text-slate-500 dark:text-zinc-400">
                  RSVP Status
                </span>
                <span className="text-[11px] font-semibold capitalize text-teal-700 dark:text-teal-300">
                  {thread.rsvpStatus === 'confirmed'
                    ? 'Attending'
                    : thread.rsvpStatus === 'maybe'
                    ? 'Maybe'
                    : thread.rsvpStatus}
                </span>
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleRsvp('attending')}
                  className={`h-8 rounded-lg text-[11px] font-semibold inline-flex items-center justify-center gap-1 cursor-pointer transition ${
                    thread.rsvpStatus === 'confirmed'
                      ? 'bg-teal-700 text-white'
                      : 'bg-slate-100 dark:bg-white/[0.07] text-slate-700 dark:text-zinc-200 hover:bg-teal-50 dark:hover:bg-teal-500/15'
                  }`}
                >
                  <CheckCircle2 className="w-3 h-3" />
                  <span>Going</span>
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleRsvp('maybe')}
                  className={`h-8 rounded-lg text-[11px] font-semibold inline-flex items-center justify-center gap-1 cursor-pointer transition ${
                    thread.rsvpStatus === 'maybe'
                      ? 'bg-amber-600 text-white'
                      : 'bg-slate-100 dark:bg-white/[0.07] text-slate-700 dark:text-zinc-200 hover:bg-amber-50 dark:hover:bg-amber-500/15'
                  }`}
                >
                  <HelpCircle className="w-3 h-3" />
                  <span>Maybe</span>
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleRsvp('declined')}
                  className={`h-8 rounded-lg text-[11px] font-semibold inline-flex items-center justify-center gap-1 cursor-pointer transition ${
                    thread.rsvpStatus === 'declined'
                      ? 'bg-rose-600 text-white'
                      : 'bg-slate-100 dark:bg-white/[0.07] text-slate-700 dark:text-zinc-200 hover:bg-rose-50 dark:hover:bg-rose-500/15'
                  }`}
                >
                  <XCircle className="w-3 h-3" />
                  <span>Declined</span>
                </button>
              </div>
              <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-zinc-400 pt-0.5">
                <span className="capitalize">{thread.side} side · {thread.origin}</span>
                <span className="inline-flex items-center gap-1 tabular-nums">
                  <Clock className="w-3 h-3" />
                  {thread.is24hOpen ? `24h open (${thread.hoursLeft24h}h left)` : 'Template required'}
                </span>
              </div>
            </div>

            {/* 2. Invite Link & Code */}
            <div className="rounded-xl bg-white/85 dark:bg-white/[0.05] border border-slate-200/80 dark:border-white/10 p-3 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">
                  Family Invite Code
                </span>
                <span className="font-mono text-xs font-semibold text-slate-900 dark:text-white">
                  {thread.inviteCode || '—'}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => copyText(thread.portalUrl, 'Invite link')}
                  className="h-8 rounded-lg border border-slate-200/80 dark:border-white/10 bg-white dark:bg-white/[0.04] text-[11px] font-semibold text-slate-700 dark:text-zinc-200 inline-flex items-center justify-center gap-1 cursor-pointer"
                >
                  <Copy className="w-3 h-3" />
                  <span>Copy Link</span>
                </button>
                <button
                  type="button"
                  onClick={() => copyText(thread.inviteCode, 'Family code')}
                  className="h-8 rounded-lg border border-slate-200/80 dark:border-white/10 bg-white dark:bg-white/[0.04] text-[11px] font-semibold text-slate-700 dark:text-zinc-200 inline-flex items-center justify-center gap-1 cursor-pointer"
                >
                  <Check className="w-3 h-3" />
                  <span>Copy Code</span>
                </button>
              </div>
            </div>

            {/* 3. Full Family Members & Dietary Breakdown */}
            <div className="rounded-xl bg-white/85 dark:bg-white/[0.05] border border-slate-200/80 dark:border-white/10 p-3 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold text-slate-700 dark:text-zinc-200 inline-flex items-center gap-1.5">
                  <Users className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                  Family Members ({members.length})
                </span>
                <button
                  type="button"
                  onClick={() => onNavigateWeddingSubTab('households')}
                  className="text-[11px] font-semibold text-teal-700 dark:text-teal-300 hover:underline cursor-pointer"
                >
                  Open Households
                </button>
              </div>
              {Array.isArray(thread.household?.customTags) && thread.household.customTags.length > 0 && (
                <div className="flex flex-wrap gap-1">
                  {thread.household.customTags.map((tag: string) => (
                    <span
                      key={tag}
                      className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-white/[0.08] text-[10px] font-semibold text-slate-700 dark:text-zinc-200"
                    >
                      {tag}
                    </span>
                  ))}
                </div>
              )}
              <div className="space-y-1.5">
                {members.map((m: any, idx: number) => {
                  const rsvpList = Array.isArray(m.ceremonyRsvps) ? m.ceremonyRsvps : [];
                  const memberState = rsvpList.some((r: any) => r.status === 'attending')
                    ? 'Going'
                    : rsvpList.some((r: any) => r.status === 'maybe')
                    ? 'Maybe'
                    : rsvpList.length > 0 && rsvpList.every((r: any) => r.status === 'declined')
                    ? 'Declined'
                    : 'Pending';
                  const isHead = m.isPrimary === true || idx === 0;
                  const getsWa = Boolean(
                    thread.household?.notifyAllMemberPhones
                      ? m.phoneE164 || isHead
                      : m.whatsappRecipient ?? isHead
                  );
                  return (
                    <div
                      key={String(m._id || idx)}
                      className="rounded-lg bg-slate-50/80 dark:bg-white/[0.03] border border-slate-200/60 dark:border-white/[0.06] px-2.5 py-1.5 space-y-0.5"
                    >
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-semibold text-slate-800 dark:text-zinc-100 whitespace-normal break-words">
                          {m.fullName}
                          {isHead ? ' · Head' : ''}
                        </span>
                        <span
                          className={`text-[10px] font-semibold shrink-0 ${
                            memberState === 'Going'
                              ? 'text-teal-700 dark:text-teal-300'
                              : memberState === 'Maybe'
                              ? 'text-amber-700 dark:text-amber-300'
                              : memberState === 'Declined'
                              ? 'text-rose-700 dark:text-rose-300'
                              : 'text-slate-500 dark:text-zinc-400'
                          }`}
                        >
                          {memberState}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-1 text-[10.5px] text-slate-500 dark:text-zinc-400">
                        <span>
                          {m.age !== undefined ? `Age ${m.age}` : m.ageGroup || 'adult'}
                          {' · '}
                          {(m.dietaryTags || []).join(', ') || 'Standard'}
                        </span>
                        <span>
                          {getsWa ? 'WhatsApp ✓' : ''}
                          {m.idDocKey || m.hasIdDoc ? `${getsWa ? ' · ' : ''}ID Saved` : ''}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
              {Array.isArray(thread.household?.ticketAttachments) &&
                thread.household.ticketAttachments.length > 0 && (
                  <p className="text-[10.5px] font-medium text-teal-700 dark:text-teal-300 pt-1 border-t border-slate-200/60 dark:border-white/[0.06] tabular-nums">
                    {thread.household.ticketAttachments.length} travel ticket file
                    {thread.household.ticketAttachments.length === 1 ? '' : 's'} attached
                  </p>
                )}
            </div>

            {/* 4. Room & Pickup Glance */}
            <div className="rounded-xl bg-white/85 dark:bg-white/[0.05] border border-slate-200/80 dark:border-white/10 p-3 space-y-2">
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

            {/* 5. Desk Assignment & Coordinator Notes */}
            <div className="rounded-xl bg-white/85 dark:bg-white/[0.05] border border-slate-200/80 dark:border-white/10 p-3 space-y-2">
              <label className="block space-y-1">
                <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">Assigned Desk</span>
                <SalonSelect
                  value={deskTag}
                  onChange={(e) => setDeskTag(e.target.value)}
                  className="w-full h-8 rounded-lg bg-white dark:bg-white/[0.06] border border-slate-200/80 dark:border-white/10 px-2.5 text-xs"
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
                  placeholder="VIP hamper, elder wheelchair, early check-in note..."
                  className="w-full rounded-xl bg-white/90 dark:bg-white/[0.06] border border-slate-200/80 dark:border-white/10 px-2.5 py-2 text-xs text-slate-900 dark:text-white resize-none focus:outline-none focus:border-slate-400"
                />
              </label>
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleSaveNotes()}
                className="w-full h-8 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-950 text-xs font-semibold cursor-pointer disabled:opacity-50"
              >
                {busy ? 'Saving...' : 'Save Desk Notes'}
              </button>
            </div>
          </>
        )}
      </div>
    </aside>
  );
}
