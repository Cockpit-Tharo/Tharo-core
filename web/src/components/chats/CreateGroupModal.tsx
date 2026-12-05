'use client';

import React, { useMemo, useState } from 'react';
import { Check, Search, Users, X, Sparkles, AlertCircle } from 'lucide-react';
import { Customer, Tenant, WhatsAppGroup } from '@/types';
import { apiClient } from '@/lib/api';
import { SalonSegmentedControl } from '@/components/salon/shared/SalonSegmentedControl';

interface CreateGroupModalProps {
  isOpen: boolean;
  tenant: Tenant | null;
  customers: Customer[];
  availableLabels: { name: string; count?: number }[];
  preselectedCustomerIds?: string[];
  onClose: () => void;
  onCreated: (group: WhatsAppGroup, invitedCount: number) => void;
}

const MAX_PARTICIPANTS = 8;

/**
 * Modal for creating a Meta WhatsApp Cloud API group (up to 8 participants)
 * from manually picked contacts or a small segment label.
 */
export function CreateGroupModal({
  isOpen,
  tenant,
  customers,
  availableLabels,
  preselectedCustomerIds = [],
  onClose,
  onCreated,
}: CreateGroupModalProps) {
  const [subject, setSubject] = useState('');
  const [description, setDescription] = useState('');
  const [mode, setMode] = useState<'contacts' | 'segment'>('contacts');
  const [selectedIds, setSelectedIds] = useState<string[]>(
    preselectedCustomerIds.slice(0, MAX_PARTICIPANTS)
  );
  const [selectedSegment, setSelectedSegment] = useState<string>(
    availableLabels[0]?.name || ''
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [sendInvitesNow, setSendInvitesNow] = useState(true);
  const [joinApprovalMode, setJoinApprovalMode] = useState<'auto_approve' | 'approval_required'>('auto_approve');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const eligibleCustomers = useMemo(
    () => customers.filter((c) => !c.optOut),
    [customers]
  );

  const filteredCustomers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return eligibleCustomers;
    return eligibleCustomers.filter(
      (c) =>
        (c.name || '').toLowerCase().includes(q) ||
        (c.phone || '').toLowerCase().includes(q)
    );
  }, [eligibleCustomers, searchQuery]);

  const segmentMatches = useMemo(() => {
    if (!selectedSegment) return [];
    return eligibleCustomers.filter(
      (c) => Array.isArray(c.tags) && c.tags.includes(selectedSegment)
    );
  }, [eligibleCustomers, selectedSegment]);

  if (!isOpen) return null;

  const toggleContact = (id: string) => {
    setErrorMsg(null);
    setSelectedIds((prev) => {
      if (prev.includes(id)) return prev.filter((item) => item !== id);
      if (prev.length >= MAX_PARTICIPANTS) {
        setErrorMsg(`Meta Cloud API allows up to ${MAX_PARTICIPANTS} participants per group.`);
        return prev;
      }
      return [...prev, id];
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tenant) return;
    if (!subject.trim()) {
      setErrorMsg('Please enter a group name.');
      return;
    }

    if (mode === 'segment' && segmentMatches.length > MAX_PARTICIPANTS) {
      setErrorMsg(
        `Segment "${selectedSegment}" has ${segmentMatches.length} contacts (Meta cap is ${MAX_PARTICIPANTS}). Switch to Pick Contacts or use Broadcasts.`
      );
      return;
    }

    setIsSubmitting(true);
    setErrorMsg(null);
    try {
      const payload =
        mode === 'contacts'
          ? {
              tenantId: tenant.id,
              subject: subject.trim(),
              description: description.trim() || undefined,
              customerIds: selectedIds,
              sendInvitesNow,
              joinApprovalMode,
            }
          : {
              tenantId: tenant.id,
              subject: subject.trim(),
              description: description.trim() || undefined,
              segmentTag: selectedSegment,
              sendInvitesNow,
              joinApprovalMode,
            };

      const res = await apiClient<{
        group: WhatsAppGroup;
        invitedCount?: number;
      }>('/api/groups', {
        method: 'POST',
        body: JSON.stringify(payload),
      });

      onCreated(res.group, res.invitedCount || 0);
      onClose();
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error && err.message ? err.message : 'Failed to create WhatsApp group.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const activeCount =
    mode === 'contacts' ? selectedIds.length : segmentMatches.length;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-black/[0.08] dark:bg-black/[0.24] select-none"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="relative w-full max-w-[500px] max-h-[calc(100dvh-2rem)] flex flex-col rounded-[24px] salon-liquid-glass overflow-hidden shadow-2xl">
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-slate-200/70 dark:border-white/10 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-[#008069] text-white flex items-center justify-center shadow-2xs shrink-0">
              <Users className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                New WhatsApp Group
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-zinc-400 truncate">
                Cloud API invite-only group (max {MAX_PARTICIPANTS} members)
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            data-tahoe-tooltip="Close"
            className="w-7 h-7 rounded-xl inline-flex items-center justify-center text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/10 transition cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <form
          id="create-wa-group-form"
          onSubmit={handleSubmit}
          className="flex-1 min-h-0 overflow-y-auto px-5 py-4 space-y-3.5 text-xs"
        >
          {errorMsg && (
            <div className="px-3 py-2 rounded-xl bg-white/85 dark:bg-white/[0.07] border border-amber-300/80 dark:border-amber-500/35 text-amber-900 dark:text-amber-200 text-[11.5px] font-medium flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 text-amber-600 dark:text-amber-400 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          <div>
            <label className="block text-[11.5px] font-medium text-slate-700 dark:text-zinc-300 mb-1">
              Group Name
            </label>
            <input
              type="text"
              maxLength={128}
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="e.g. Bridal VIP Lounge — Dec Batch"
              required
              className="w-full h-9 px-3 rounded-xl bg-white/80 dark:bg-white/[0.07] border border-slate-200/85 dark:border-white/12 text-slate-900 dark:text-white focus:border-[#008069] outline-none text-xs transition"
            />
          </div>

          <div>
            <label className="block text-[11.5px] font-medium text-slate-700 dark:text-zinc-300 mb-1">
              Description (optional)
            </label>
            <input
              type="text"
              maxLength={512}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Short welcome note shown to invited members"
              className="w-full h-9 px-3 rounded-xl bg-white/80 dark:bg-white/[0.07] border border-slate-200/85 dark:border-white/12 text-slate-900 dark:text-white focus:border-[#008069] outline-none text-xs transition"
            />
          </div>

          {/* Mode Toggle */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="inline-flex p-0.5 rounded-xl bg-black/[0.05] dark:bg-white/[0.07] border border-slate-200/70 dark:border-white/10">
                <button
                  type="button"
                  onClick={() => {
                    setErrorMsg(null);
                    setMode('contacts');
                  }}
                  className={`px-3 py-1 rounded-lg text-[11.5px] font-semibold transition cursor-pointer ${
                    mode === 'contacts'
                      ? 'bg-white dark:bg-white/15 text-slate-900 dark:text-white shadow-2xs'
                      : 'text-slate-500 dark:text-zinc-400 hover:text-slate-800 dark:hover:text-zinc-200'
                  }`}
                >
                  Pick Contacts
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setErrorMsg(null);
                    setMode('segment');
                  }}
                  className={`px-3 py-1 rounded-lg text-[11.5px] font-semibold transition cursor-pointer ${
                    mode === 'segment'
                      ? 'bg-white dark:bg-white/15 text-slate-900 dark:text-white shadow-2xs'
                      : 'text-slate-500 dark:text-zinc-400 hover:text-slate-800 dark:hover:text-zinc-200'
                  }`}
                >
                  By Segment / Label
                </button>
              </div>

              <span
                className={`text-[11px] font-semibold tabular-nums ${
                  activeCount > MAX_PARTICIPANTS
                    ? 'text-rose-600 dark:text-rose-400'
                    : 'text-[#008069] dark:text-emerald-400'
                }`}
              >
                {activeCount}/{MAX_PARTICIPANTS} selected
              </span>
            </div>

            {mode === 'contacts' ? (
              <div className="rounded-2xl border border-slate-200/80 dark:border-white/12 bg-white/60 dark:bg-white/[0.04] p-2.5 space-y-2">
                <div className="relative salon-tahoe-search-well h-8 rounded-xl px-2.5 flex items-center gap-2">
                  <Search className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search contacts"
                    className={`w-full bg-transparent text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none ${searchQuery ? 'pr-5' : ''}`}
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery('')}
                      aria-label="Clear search"
                      data-tahoe-tooltip="Clear search"
                      className="w-4 h-4 rounded-full bg-slate-300/75 hover:bg-slate-400/90 dark:bg-white/16 dark:hover:bg-white/28 text-slate-700 dark:text-zinc-200 inline-flex items-center justify-center shrink-0 cursor-pointer transition-colors"
                    >
                      <X className="w-2.5 h-2.5 stroke-[2.5]" />
                    </button>
                  )}
                </div>
                <div className="max-h-[168px] overflow-y-auto space-y-1 pr-0.5">
                  {filteredCustomers.map((c) => {
                    const checked = selectedIds.includes(c._id);
                    return (
                      <button
                        key={c._id}
                        type="button"
                        onClick={() => toggleContact(c._id)}
                        className={`w-full px-2.5 py-2 rounded-xl flex items-center justify-between gap-2 text-left transition cursor-pointer ${
                          checked
                            ? 'bg-[#008069]/12 dark:bg-emerald-500/16 text-slate-950 dark:text-white'
                            : 'hover:bg-black/[0.04] dark:hover:bg-white/[0.06] text-slate-700 dark:text-zinc-200'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-semibold truncate">{c.name || c.phone}</div>
                          <div className="text-[10.5px] text-slate-500 dark:text-zinc-400 tabular-nums truncate">
                            {c.phone}
                          </div>
                        </div>
                        <div
                          className={`w-4.5 h-4.5 rounded-md border flex items-center justify-center shrink-0 ${
                            checked
                              ? 'bg-[#008069] border-[#008069] text-white'
                              : 'border-slate-300 dark:border-zinc-600 bg-white/80 dark:bg-transparent'
                          }`}
                        >
                          {checked && <Check className="w-3 h-3 stroke-[3]" />}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : (
              <div className="rounded-2xl border border-slate-200/80 dark:border-white/12 bg-white/60 dark:bg-white/[0.04] p-3 space-y-2">
                {availableLabels.length === 0 ? (
                  <p className="text-xs text-slate-500 dark:text-zinc-400">
                    No segment labels found yet.
                  </p>
                ) : (
                  <div className="flex flex-wrap gap-1.5">
                    {availableLabels.map((lbl) => {
                      const active = selectedSegment === lbl.name;
                      return (
                        <button
                          key={lbl.name}
                          type="button"
                          onClick={() => {
                            setErrorMsg(null);
                            setSelectedSegment(lbl.name);
                          }}
                          className={`px-2.5 py-1 rounded-lg text-[11.5px] font-medium border transition cursor-pointer ${
                            active
                              ? 'bg-[#008069] border-[#008069] text-white'
                              : 'bg-white/75 dark:bg-white/[0.06] border-slate-200/80 dark:border-white/12 text-slate-700 dark:text-zinc-200'
                          }`}
                        >
                          {lbl.name}
                        </button>
                      );
                    })}
                  </div>
                )}
                {selectedSegment && (
                  <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                    Matches <strong className="text-slate-800 dark:text-zinc-200">{segmentMatches.length}</strong> contact(s) in <strong className="text-slate-800 dark:text-zinc-200">{selectedSegment}</strong>.
                    {segmentMatches.length > MAX_PARTICIPANTS &&
                      ' Exceeds 8-person Cloud API group cap — use Broadcasts or pick up to 8 contacts.'}
                  </p>
                )}
              </div>
            )}
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <label className="block text-[11.5px] font-medium text-slate-700 dark:text-zinc-300">
                Member Join Approval
              </label>
              <span className="text-[10.5px] text-slate-500 dark:text-zinc-400">
                {joinApprovalMode === 'approval_required'
                  ? 'Admin approves link requests'
                  : 'Invitees join immediately'}
              </span>
            </div>
            <SalonSegmentedControl
              layoutId="create-group-join-approval"
              ariaLabel="Join approval mode"
              compact={false}
              equalWidth={true}
              className="w-full"
              value={joinApprovalMode}
              onChange={(val) => setJoinApprovalMode(val)}
              options={[
                { value: 'auto_approve', label: 'Auto Approve' },
                { value: 'approval_required', label: 'Approval Required' },
              ]}
            />
          </div>

          <label className="flex items-center gap-2 text-[11.5px] text-slate-700 dark:text-zinc-300 cursor-pointer pt-0.5">
            <input
              type="checkbox"
              checked={sendInvitesNow}
              onChange={(e) => setSendInvitesNow(e.target.checked)}
              className="rounded accent-[#008069]"
            />
            <span>Send invite link to selected contacts via WhatsApp immediately</span>
          </label>
        </form>

        {/* Footer */}
        <div className="px-5 py-3 border-t border-slate-200/70 dark:border-white/10 flex items-center justify-end gap-2 shrink-0">
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            className="h-8 px-3 rounded-xl border border-slate-200/85 dark:border-white/12 bg-white/80 dark:bg-white/[0.06] text-xs font-medium text-slate-700 dark:text-zinc-200 hover:bg-white dark:hover:bg-white/[0.1] transition cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            form="create-wa-group-form"
            disabled={isSubmitting || !subject.trim()}
            className="h-8 px-3.5 rounded-xl bg-[#008069] hover:bg-[#00725c] text-white text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer shadow-2xs transition"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>{isSubmitting ? 'Creating...' : 'Create Group'}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
