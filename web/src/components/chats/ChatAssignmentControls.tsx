'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, Info, Plus, Search, UserCheck, Users, X } from 'lucide-react';
import type { Customer } from '@/types';
import { TahoeAnchoredPopover } from '@/components/shared/TahoeAnchoredPopover';

export interface TeamAgentOption {
  id: string;
  _id?: string;
  name: string;
  email?: string;
  role: 'SUPER_ADMIN' | 'TENANT_ADMIN' | 'AGENT' | 'VIEWER';
  membershipRole?: string | null;
  assignedChannelId?: string | null;
  assignedChannelIds?: string[];
  chatVisibilityOverride?:
    | 'inherit'
    | 'all_team'
    | 'assigned_and_collaborating'
    | 'assigned_and_unassigned'
    | 'channel_only';
  isOnline?: boolean;
  presenceStatus?: string;
  avatarBadge?: string;
}

export function getAgentInitials(name?: string | null, fallbackBadge?: string): string {
  if (fallbackBadge && fallbackBadge.trim()) {
    return fallbackBadge.trim().slice(0, 2).toUpperCase();
  }
  const parts = String(name || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return 'UN';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] || ''}${parts[parts.length - 1][0] || ''}`.toUpperCase();
}

export function resolveAssigneeObject(
  assignedTo: Customer['assignedTo'],
  agents: TeamAgentOption[]
): { id: string; name: string; initials: string; isOnline?: boolean } | null {
  if (!assignedTo) return null;
  if (typeof assignedTo === 'string') {
    const found = agents.find((a) => a.id === assignedTo || a._id === assignedTo);
    return {
      id: assignedTo,
      name: found?.name || 'Agent',
      initials: getAgentInitials(found?.name, found?.avatarBadge),
      isOnline: found?.isOnline,
    };
  }
  const id = String(assignedTo._id || assignedTo.id || '');
  const found = agents.find((a) => a.id === id || a._id === id);
  const name = assignedTo.name || found?.name || 'Agent';
  return {
    id,
    name,
    initials: getAgentInitials(name, assignedTo.avatarBadge || found?.avatarBadge),
    isOnline: assignedTo.isOnline ?? found?.isOnline,
  };
}

export function resolveCollaboratorIds(customer: Customer): string[] {
  if (!Array.isArray(customer.collaborators)) return [];
  return customer.collaborators
    .map((c) => (typeof c === 'string' ? c : String(c._id || c.id || '')))
    .filter(Boolean);
}

interface ChatHeaderAssignmentControlsProps {
  customer: Customer;
  agents: TeamAgentOption[];
  isDark: boolean;
  pillClassLight: string;
  pillClassDark: string;
  onAssign: (agentId: string | null, chatQueue?: string) => Promise<void>;
  onSaveCollaborators: (collaboratorIds: string[]) => Promise<void>;
}

export function ChatHeaderAssignmentControls({
  customer,
  agents,
  isDark,
  pillClassLight,
  pillClassDark,
  onAssign,
  onSaveCollaborators,
}: ChatHeaderAssignmentControlsProps) {
  const assigneeBtnRef = useRef<HTMLButtonElement | null>(null);
  const collabBtnRef = useRef<HTMLButtonElement | null>(null);

  const [assigneeOpen, setAssigneeOpen] = useState(false);
  const [assigneeSearch, setAssigneeSearch] = useState('');
  const [queueDraft, setQueueDraft] = useState(customer.chatQueue || 'General');
  const [savingAssignee, setSavingAssignee] = useState(false);

  const [collabOpen, setCollabOpen] = useState(false);
  const [collabSearch, setCollabSearch] = useState('');
  const [collabDraftIds, setCollabDraftIds] = useState<string[]>([]);
  const [savingCollab, setSavingCollab] = useState(false);

  const currentAssignee = useMemo(
    () => resolveAssigneeObject(customer.assignedTo, agents),
    [customer.assignedTo, agents]
  );

  const currentCollabIds = useMemo(() => resolveCollaboratorIds(customer), [customer]);

  useEffect(() => {
    setQueueDraft(customer.chatQueue || 'General');
  }, [customer._id, customer.chatQueue]);

  useEffect(() => {
    if (collabOpen) {
      setCollabDraftIds(currentCollabIds);
      setCollabSearch('');
    }
  }, [collabOpen, currentCollabIds]);

  const filteredAgentsForAssign = useMemo(() => {
    const q = assigneeSearch.trim().toLowerCase();
    if (!q) return agents;
    return agents.filter(
      (a) => a.name.toLowerCase().includes(q) || (a.email || '').toLowerCase().includes(q)
    );
  }, [agents, assigneeSearch]);

  const filteredAgentsForCollab = useMemo(() => {
    const q = collabSearch.trim().toLowerCase();
    if (!q) return agents;
    return agents.filter(
      (a) => a.name.toLowerCase().includes(q) || (a.email || '').toLowerCase().includes(q)
    );
  }, [agents, collabSearch]);

  const handleSelectAssignee = async (agentId: string | null) => {
    setSavingAssignee(true);
    try {
      await onAssign(agentId, queueDraft.trim() || undefined);
      setAssigneeOpen(false);
    } finally {
      setSavingAssignee(false);
    }
  };

  const toggleDraftCollab = (id: string) => {
    setCollabDraftIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleConfirmCollabs = async () => {
    setSavingCollab(true);
    try {
      await onSaveCollaborators(collabDraftIds);
      setCollabOpen(false);
    } finally {
      setSavingCollab(false);
    }
  };

  const pillSurface = isDark ? pillClassDark : pillClassLight;

  return (
    <div className="flex items-center gap-1.5 shrink-0">
      {/* Assignee Header Pill (`PR v` / `Unassigned v`) */}
      <button
        ref={assigneeBtnRef}
        type="button"
        onClick={() => {
          setCollabOpen(false);
          setAssigneeSearch('');
          setAssigneeOpen((prev) => !prev);
        }}
        data-tahoe-tooltip={
          currentAssignee ? `Assigned to ${currentAssignee.name}` : 'Assign chat owner'
        }
        aria-label={currentAssignee ? `Assigned to ${currentAssignee.name}` : 'Assign chat owner'}
        className={`h-8 px-2.5 rounded-full inline-flex items-center gap-1.5 text-xs font-semibold transition cursor-pointer ${pillSurface} ${
          currentAssignee
            ? 'text-slate-800 dark:text-zinc-100'
            : 'text-slate-500 dark:text-zinc-400'
        }`}
      >
        <UserCheck className="w-3.5 h-3.5 text-[#008069] dark:text-emerald-400 shrink-0" />
        <span className="tabular-nums tracking-tight">
          {currentAssignee ? currentAssignee.initials : 'Unassigned'}
        </span>
        <ChevronDown className="w-3 h-3 opacity-70 shrink-0" />
      </button>

      <TahoeAnchoredPopover
        open={assigneeOpen}
        onClose={() => setAssigneeOpen(false)}
        anchorEl={assigneeBtnRef.current}
        preferredPlacement="bottom-end"
        width={288}
        mobileMode="sheet"
        showArrow={true}
        ariaLabel="Assign lead owner"
        className="p-2.5 space-y-2"
      >
        <div className="flex items-center justify-between px-1">
          <span className="text-xs font-semibold text-slate-800 dark:text-zinc-100">
            Assign Lead Owner
          </span>
          {currentAssignee && (
            <button
              type="button"
              disabled={savingAssignee}
              onClick={() => handleSelectAssignee(null)}
              className="text-[11px] font-semibold text-rose-600 dark:text-rose-400 hover:underline cursor-pointer"
            >
              Unassign
            </button>
          )}
        </div>

        <div className="relative">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={assigneeSearch}
            onChange={(e) => setAssigneeSearch(e.target.value)}
            placeholder="Search advisor name"
            className="w-full h-8 pl-8 pr-7 rounded-lg bg-slate-100/85 dark:bg-white/[0.07] border border-slate-200/80 dark:border-white/10 text-xs text-slate-900 dark:text-zinc-100 placeholder:text-slate-400 focus:outline-none"
          />
          {assigneeSearch && (
            <button
              type="button"
              onClick={() => setAssigneeSearch('')}
              aria-label="Clear advisor search"
              className="w-4 h-4 rounded-full bg-slate-200/85 dark:bg-white/15 text-slate-600 dark:text-zinc-300 flex items-center justify-center absolute right-2 top-1/2 -translate-y-1/2 cursor-pointer"
            >
              <X className="w-2.5 h-2.5" />
            </button>
          )}
        </div>

        <div className="px-0.5">
          <label className="block text-[10.5px] font-semibold text-slate-500 dark:text-zinc-400 mb-1">
            Department / Queue
          </label>
          <input
            type="text"
            value={queueDraft}
            onChange={(e) => setQueueDraft(e.target.value)}
            placeholder="General"
            className="w-full h-7 px-2.5 rounded-lg bg-white/80 dark:bg-white/[0.06] border border-slate-200/80 dark:border-white/10 text-[11.5px] text-slate-800 dark:text-zinc-100 focus:outline-none"
          />
        </div>

        <div className="max-h-52 overflow-y-auto space-y-1 pr-0.5">
          {filteredAgentsForAssign.map((agent) => {
            const isSelected = currentAssignee?.id === agent.id;
            const initials = getAgentInitials(agent.name, agent.avatarBadge);
            return (
              <button
                key={agent.id}
                type="button"
                disabled={savingAssignee}
                onClick={() => handleSelectAssignee(agent.id)}
                className={`w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded-xl text-left transition cursor-pointer ${
                  isSelected
                    ? 'bg-[#008069]/10 dark:bg-emerald-500/15 ring-1 ring-[#008069]/40'
                    : 'hover:bg-black/5 dark:hover:bg-white/10'
                }`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span className="w-7 h-7 rounded-lg bg-slate-200/80 dark:bg-white/10 text-slate-700 dark:text-zinc-200 text-[11px] font-bold flex items-center justify-center shrink-0">
                    {initials}
                  </span>
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-slate-900 dark:text-zinc-100 whitespace-normal break-words leading-snug">
                      {agent.name}
                    </div>
                    <div className="text-[10.5px] text-slate-500 dark:text-zinc-400 flex items-center gap-1.5">
                      <span
                        className={`w-1.5 h-1.5 rounded-full ${
                          agent.isOnline ? 'bg-emerald-500' : 'bg-slate-300 dark:bg-zinc-600'
                        }`}
                      />
                      <span>{agent.isOnline ? 'Online' : 'Offline'}</span>
                    </div>
                  </div>
                </div>
                {isSelected && <Check className="w-3.5 h-3.5 text-[#008069] dark:text-emerald-400 shrink-0" />}
              </button>
            );
          })}
          {filteredAgentsForAssign.length === 0 && (
            <div className="py-4 text-center text-xs text-slate-400 dark:text-zinc-500">
              No matching advisors
            </div>
          )}
        </div>
      </TahoeAnchoredPopover>

      {/* Collaborators Trigger & Checklist Popover */}
      <button
        ref={collabBtnRef}
        type="button"
        onClick={() => {
          setAssigneeOpen(false);
          setCollabOpen((prev) => !prev);
        }}
        data-tahoe-tooltip={
          currentCollabIds.length > 0
            ? `${currentCollabIds.length} Collaborator${currentCollabIds.length === 1 ? '' : 's'}`
            : 'Add collaborators'
        }
        aria-label="Manage chat collaborators"
        className={`h-8 px-2.5 rounded-full inline-flex items-center gap-1 text-xs font-semibold transition cursor-pointer ${pillSurface} ${
          currentCollabIds.length > 0
            ? 'text-[#008069] dark:text-emerald-400'
            : 'text-slate-600 dark:text-zinc-300'
        }`}
      >
        <Users className="w-3.5 h-3.5 shrink-0" />
        {currentCollabIds.length > 0 ? (
          <span className="tabular-nums text-[11px]">+{currentCollabIds.length}</span>
        ) : (
          <Plus className="w-3 h-3 shrink-0" />
        )}
      </button>

      <TahoeAnchoredPopover
        open={collabOpen}
        onClose={() => setCollabOpen(false)}
        anchorEl={collabBtnRef.current}
        preferredPlacement="bottom-end"
        width={308}
        mobileMode="sheet"
        showArrow={true}
        ariaLabel="Collaborators"
        className="p-3 space-y-2.5"
      >
        <div className="flex items-center justify-between gap-2 px-0.5">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-800 dark:text-zinc-100">
            <Users className="w-3.5 h-3.5 text-slate-500 dark:text-zinc-400" />
            <span>Collaborators</span>
            <span data-tahoe-tooltip="Specialists collaborating in this thread" className="inline-flex">
              <Info className="w-3 h-3 text-slate-400" />
            </span>
          </div>
          <span className="text-[11px] font-semibold text-slate-500 dark:text-zinc-400 tabular-nums">
            {collabDraftIds.length} selected
          </span>
        </div>

        <div className="relative">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={collabSearch}
            onChange={(e) => setCollabSearch(e.target.value)}
            placeholder="Search by team member name"
            className="w-full h-8 pl-8 pr-7 rounded-xl bg-slate-100/85 dark:bg-white/[0.07] border border-slate-200/80 dark:border-white/10 text-xs text-slate-900 dark:text-zinc-100 placeholder:text-slate-400 focus:outline-none"
          />
          {collabSearch && (
            <button
              type="button"
              onClick={() => setCollabSearch('')}
              aria-label="Clear team member search"
              className="w-4 h-4 rounded-full bg-slate-200/85 dark:bg-white/15 text-slate-600 dark:text-zinc-300 flex items-center justify-center absolute right-2 top-1/2 -translate-y-1/2 cursor-pointer"
            >
              <X className="w-2.5 h-2.5" />
            </button>
          )}
        </div>

        <div className="max-h-56 overflow-y-auto space-y-1 pr-0.5">
          {filteredAgentsForCollab.map((agent) => {
            const checked = collabDraftIds.includes(agent.id);
            const initials = getAgentInitials(agent.name, agent.avatarBadge);
            return (
              <button
                key={agent.id}
                type="button"
                onClick={() => toggleDraftCollab(agent.id)}
                className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-left transition cursor-pointer ${
                  checked
                    ? 'bg-emerald-50/75 dark:bg-emerald-500/15 ring-1 ring-[#008069]/60'
                    : 'hover:bg-black/5 dark:hover:bg-white/10'
                }`}
              >
                <span
                  className={`w-4 h-4 rounded-[5px] border flex items-center justify-center shrink-0 transition-colors ${
                    checked
                      ? 'bg-[#008069] border-[#008069] text-white'
                      : 'border-slate-300 dark:border-zinc-600 bg-white dark:bg-zinc-800'
                  }`}
                >
                  {checked && <Check className="w-3 h-3 stroke-[3]" />}
                </span>
                <span className="w-7 h-7 rounded-full bg-slate-200/85 dark:bg-white/12 text-slate-700 dark:text-zinc-200 text-[11px] font-bold flex items-center justify-center shrink-0">
                  {initials}
                </span>
                <span className="text-xs font-medium text-slate-900 dark:text-zinc-100 whitespace-normal break-words leading-snug">
                  {agent.name}
                </span>
              </button>
            );
          })}
          {filteredAgentsForCollab.length === 0 && (
            <div className="py-5 text-center text-xs text-slate-400 dark:text-zinc-500">
              No matching team members
            </div>
          )}
        </div>

        <div className="pt-2 border-t border-slate-200/75 dark:border-white/10 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setCollabOpen(false)}
            className="flex-1 min-h-[44px] sm:min-h-0 sm:h-8 rounded-xl border border-slate-200/90 dark:border-white/12 bg-white/80 dark:bg-white/[0.06] hover:bg-slate-100 dark:hover:bg-white/10 text-xs font-semibold text-slate-700 dark:text-zinc-200 transition cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={savingCollab}
            onClick={handleConfirmCollabs}
            className="flex-1 min-h-[44px] sm:min-h-0 sm:h-8 rounded-xl bg-[#008069] hover:bg-[#00725c] text-white text-xs font-semibold transition cursor-pointer disabled:opacity-50"
          >
            {savingCollab ? 'Saving' : 'Confirm'}
          </button>
        </div>
      </TahoeAnchoredPopover>
    </div>
  );
}
