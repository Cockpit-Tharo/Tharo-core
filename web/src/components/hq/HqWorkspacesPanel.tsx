'use client';

import React, { useMemo, useState } from 'react';
import {
  Building2,
  Check,
  Copy,
  ListChecks,
  Loader2,
  Plus,
  Search,
  ShieldAlert,
  UserPlus,
  Wallet,
  X,
} from 'lucide-react';
import { hqFetch } from '@/lib/hqApi';
import {
  formatInr,
  HqWorkspaceRow,
  VerticalPageCatalogEntry,
} from './hqTypes';

interface Props {
  workspaces: HqWorkspaceRow[];
  catalog: Record<string, VerticalPageCatalogEntry>;
  onRefresh: () => Promise<void>;
  onNotice: (msg: string) => void;
  onJumpToJit: (tenantId: string) => void;
}

export default function HqWorkspacesPanel({
  workspaces,
  catalog,
  onRefresh,
  onNotice,
  onJumpToJit,
}: Props) {
  const [search, setSearch] = useState('');
  const [verticalFilter, setVerticalFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'suspended'>('all');

  // Create form
  const [showCreate, setShowCreate] = useState(false);
  const [newName, setNewName] = useState('');
  const [newSlug, setNewSlug] = useState('');
  const [newVertical, setNewVertical] = useState('salon');
  const [newPlan, setNewPlan] = useState<'basic' | 'pro' | 'ultra' | 'custom' | 'standard_pro' | 'enterprise'>('pro');
  const [newOwnerEmail, setNewOwnerEmail] = useState('');
  const [newOwnerName, setNewOwnerName] = useState('');
  const [newOwnerPassword, setNewOwnerPassword] = useState('');
  const [newWalletInr, setNewWalletInr] = useState('500');
  const [creating, setCreating] = useState(false);
  const [createdInviteUrl, setCreatedInviteUrl] = useState('');

  // Slide-over Inspector
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [inspectorTab, setInspectorTab] = useState<'overview' | 'pages' | 'wallet' | 'invite'>('overview');

  const selected = useMemo(
    () => workspaces.find((w) => w.tenantId === selectedId) || null,
    [workspaces, selectedId]
  );

  const [editActive, setEditActive] = useState(true);
  const [editPlan, setEditPlan] = useState<'basic' | 'pro' | 'ultra' | 'custom' | 'standard_pro' | 'enterprise'>('pro');
  const [editBillingStatus, setEditBillingStatus] = useState('active');
  const [editMaxNumbers, setEditMaxNumbers] = useState('1');
  const [editMaxSeats, setEditMaxSeats] = useState('5');
  const [editMaxBranches, setEditMaxBranches] = useState('1');
  const [editMaxRosterStaff, setEditMaxRosterStaff] = useState('12');
  const [editSupportAllowed, setEditSupportAllowed] = useState(false);
  const [editMultiBranch, setEditMultiBranch] = useState(false);
  const [editDisabledPages, setEditDisabledPages] = useState<string[]>([]);
  const [editNotes, setEditNotes] = useState('');
  const [editSuspendReason, setEditSuspendReason] = useState('');
  const [savingInspector, setSavingInspector] = useState(false);

  // Wallet adjust form
  const [walletOpType, setWalletOpType] = useState<'credit' | 'debit'>('credit');
  const [walletAmount, setWalletAmount] = useState('500');
  const [walletReason, setWalletReason] = useState('HQ Founder Credit Top-up');
  const [savingWallet, setSavingWallet] = useState(false);

  // Invite form
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteName, setInviteName] = useState('');
  const [inviteRole, setInviteRole] = useState('owner');
  const [generatedInviteUrl, setGeneratedInviteUrl] = useState('');
  const [issuingInvite, setIssuingInvite] = useState(false);
  const [copiedInvite, setCopiedInvite] = useState(false);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return workspaces.filter((ws) => {
      if (verticalFilter !== 'all' && ws.vertical !== verticalFilter) return false;
      if (statusFilter === 'active' && !ws.active) return false;
      if (statusFilter === 'suspended' && ws.active) return false;
      if (
        q &&
        !ws.name.toLowerCase().includes(q) &&
        !ws.slug.toLowerCase().includes(q) &&
        !ws.vertical.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [workspaces, search, verticalFilter, statusFilter]);

  const openInspector = (ws: HqWorkspaceRow) => {
    setSelectedId(ws.tenantId);
    setInspectorTab('overview');
    setEditActive(ws.active);
    setEditPlan(ws.planTier);
    setEditBillingStatus(ws.billingStatus || 'active');
    setEditMaxNumbers(String(ws.entitlements.maxWhatsAppNumbers));
    setEditMaxSeats(String(ws.entitlements.maxAgentSeats));
    setEditMaxBranches(String(ws.entitlements.maxBranches ?? (ws.planTier === 'ultra' || ws.planTier === 'enterprise' ? 15 : ws.planTier === 'basic' ? 1 : 3)));
    setEditMaxRosterStaff(String(ws.entitlements.maxRosterStaff ?? (ws.planTier === 'basic' ? 12 : ws.planTier === 'pro' || ws.planTier === 'standard_pro' ? 45 : 9999)));
    setEditSupportAllowed(ws.supportAccessAllowed);
    setEditMultiBranch(ws.entitlements.hasMultiBranchRouting);
    setEditDisabledPages(ws.entitlements.disabledPages || []);
    setEditNotes(ws.hqNotes || '');
    setEditSuspendReason(ws.suspendedReason || '');
    setGeneratedInviteUrl('');
  };

  const handleCreateWorkspace = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim() || creating) return;
    setCreating(true);
    setCreatedInviteUrl('');
    try {
      const res = await hqFetch<{ inviteUrl?: string; error?: string }>('/workspaces', {
        method: 'POST',
        body: JSON.stringify({
          name: newName.trim(),
          slug: newSlug.trim() || undefined,
          vertical: newVertical,
          planTier: newPlan,
          initialWalletInr: Number(newWalletInr || 0),
          ownerEmail: newOwnerEmail.trim() || undefined,
          ownerName: newOwnerName.trim() || undefined,
          ownerPassword: newOwnerPassword || undefined,
        }),
      });
      if (res.ok) {
        onNotice(`Workspace "${newName.trim()}" created`);
        if (res.data?.inviteUrl) setCreatedInviteUrl(res.data.inviteUrl);
        setNewName('');
        setNewSlug('');
        setNewOwnerEmail('');
        setNewOwnerName('');
        setNewOwnerPassword('');
        setShowCreate(false);
        await onRefresh();
      } else {
        onNotice(res.data?.error || 'Failed to provision workspace');
      }
    } finally {
      setCreating(false);
    }
  };

  const handleSaveInspector = async () => {
    if (!selected || savingInspector) return;
    setSavingInspector(true);
    try {
      const res = await hqFetch<{ success?: boolean; error?: string }>(
        `/workspaces/${selected.tenantId}`,
        {
          method: 'PATCH',
          body: JSON.stringify({
            active: editActive,
            planTier: editPlan,
            billingStatus: editBillingStatus,
            supportAccessAllowed: editSupportAllowed,
            hqNotes: editNotes,
            suspendedReason: editSuspendReason,
            multiNumberEnabled: Number(editMaxNumbers) > 1,
            entitlements: {
              maxWhatsAppNumbers: Number(editMaxNumbers || 1),
              maxAgentSeats: Number(editMaxSeats || 5),
              maxBranches: Number(editMaxBranches || 1),
              maxRosterStaff: Number(editMaxRosterStaff || 0),
              hasMultiBranchRouting: editMultiBranch,
              disabledPages: editDisabledPages,
            },
          }),
        }
      );
      if (res.ok) {
        onNotice(`Saved settings for ${selected.name}`);
        await onRefresh();
      } else {
        onNotice(res.data?.error || 'Failed to save workspace changes');
      }
    } finally {
      setSavingInspector(false);
    }
  };

  const handleAdjustWallet = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected || savingWallet) return;
    setSavingWallet(true);
    try {
      const res = await hqFetch<{ balanceAfter?: number; error?: string }>(
        `/workspaces/${selected.tenantId}/wallet`,
        {
          method: 'POST',
          body: JSON.stringify({
            type: walletOpType,
            amountInr: Number(walletAmount || 0),
            reason: walletReason.trim() || 'HQ Manual Adjustment',
          }),
        }
      );
      if (res.ok) {
        onNotice(`Wallet updated · New balance ${formatInr(res.data?.balanceAfter || 0)}`);
        await onRefresh();
      } else {
        onNotice(res.data?.error || 'Wallet adjustment failed');
      }
    } finally {
      setSavingWallet(false);
    }
  };

  const handleIssueInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected || !inviteEmail.trim() || issuingInvite) return;
    setIssuingInvite(true);
    try {
      const res = await hqFetch<{ inviteUrl?: string; error?: string }>(
        `/workspaces/${selected.tenantId}/invite`,
        {
          method: 'POST',
          body: JSON.stringify({
            email: inviteEmail.trim(),
            name: inviteName.trim() || undefined,
            role: inviteRole,
          }),
        }
      );
      if (res.ok && res.data?.inviteUrl) {
        setGeneratedInviteUrl(res.data.inviteUrl);
        setInviteEmail('');
        setInviteName('');
        onNotice(`Invite issued for ${selected.name}`);
      } else {
        onNotice(res.data?.error || 'Unable to generate invite link');
      }
    } finally {
      setIssuingInvite(false);
    }
  };

  const copyLink = async (url: string) => {
    try {
      await navigator.clipboard.writeText(url);
      setCopiedInvite(true);
      window.setTimeout(() => setCopiedInvite(false), 1800);
    } catch {
      onNotice('Copy failed — copy link manually');
    }
  };

  const selectedVerticalPages =
    selected ? catalog[selected.vertical]?.pages || catalog.salon?.pages || [] : [];

  return (
    <div className="space-y-3">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-black/[0.08] dark:border-white/[0.1] bg-white/95 dark:bg-[#14161c]/95 p-2">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center h-8 p-[3px] rounded-xl bg-black/[0.04] dark:bg-white/[0.06]">
            {(['all', 'active', 'suspended'] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`h-[26px] px-2.5 rounded-[9px] text-[12px] font-semibold capitalize cursor-pointer ${
                  statusFilter === st
                    ? 'bg-white dark:bg-[#23262f] text-[#111827] dark:text-white shadow-sm'
                    : 'text-[#5c6670] dark:text-[#9ca3af]'
                }`}
              >
                {st}
              </button>
            ))}
          </div>

          <div className="inline-flex items-center h-8 p-[3px] rounded-xl bg-black/[0.04] dark:bg-white/[0.06]">
            {['all', 'salon', 'dental', 'broker_os', 'developer_os', 'wedding'].map((v) => (
              <button
                key={v}
                type="button"
                onClick={() => setVerticalFilter(v)}
                className={`h-[26px] px-2.5 rounded-[9px] text-[11.5px] font-semibold cursor-pointer ${
                  verticalFilter === v
                    ? 'bg-white dark:bg-[#23262f] text-[#111827] dark:text-white shadow-sm'
                    : 'text-[#5c6670] dark:text-[#9ca3af]'
                }`}
              >
                {v === 'all' ? 'All Verticals' : v.replace('_', ' ')}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1.5 h-8 px-2.5 rounded-xl border border-black/[0.1] dark:border-white/[0.12] bg-black/[0.02] dark:bg-white/[0.04]">
            <Search className="h-3.5 w-3.5 text-[#5c6670]" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name or slug"
              className="w-44 bg-transparent text-[12px] outline-none"
            />
            {search && (
              <button type="button" onClick={() => setSearch('')} className="cursor-pointer">
                <X className="h-3 w-3" />
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => setShowCreate((prev) => !prev)}
            className="h-8 px-3 rounded-xl bg-[#111827] dark:bg-white text-white dark:text-[#111827] text-[12px] font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>New Workspace</span>
          </button>
        </div>
      </div>

      {createdInviteUrl && (
        <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/[0.08] px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-[12px]">
          <span className="font-medium truncate">
            Owner Invite Ready: <span className="font-mono">{createdInviteUrl}</span>
          </span>
          <button
            type="button"
            onClick={() => void copyLink(createdInviteUrl)}
            className="h-7 px-2.5 rounded-lg bg-[#111827] dark:bg-white text-white dark:text-[#111827] text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
          >
            <Copy className="h-3 w-3" />
            <span>Copy Link</span>
          </button>
        </div>
      )}

      {showCreate && (
        <form
          onSubmit={handleCreateWorkspace}
          className="rounded-2xl border border-black/[0.08] dark:border-white/[0.1] bg-white/95 dark:bg-[#14161c]/95 p-4 space-y-3"
        >
          <div className="flex items-center justify-between">
            <h3 className="text-[13.5px] font-semibold">Provision New Tenant Workspace</h3>
            <button type="button" onClick={() => setShowCreate(false)} className="cursor-pointer">
              <X className="h-4 w-4 text-[#5c6670]" />
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div>
              <label className="block text-[11.5px] font-medium mb-1">Business Name *</label>
              <input
                type="text"
                required
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="e.g. Aura Luxury Salon"
                className="h-9 w-full rounded-xl border border-black/[0.1] dark:border-white/[0.12] bg-transparent px-3 text-[12.5px] outline-none"
              />
            </div>
            <div>
              <label className="block text-[11.5px] font-medium mb-1">Slug (Optional)</label>
              <input
                type="text"
                value={newSlug}
                onChange={(e) => setNewSlug(e.target.value)}
                placeholder="auto-from-name"
                className="h-9 w-full rounded-xl border border-black/[0.1] dark:border-white/[0.12] bg-transparent px-3 text-[12.5px] outline-none font-mono"
              />
            </div>
            <div>
              <label className="block text-[11.5px] font-medium mb-1">Vertical</label>
              <div className="inline-flex items-center h-9 p-[3px] rounded-xl bg-black/[0.04] dark:bg-white/[0.06] w-full overflow-x-auto">
                {(['salon', 'dental', 'broker_os', 'wedding'] as const).map((v) => (
                  <button
                    key={v}
                    type="button"
                    onClick={() => setNewVertical(v)}
                    className={`flex-1 h-[30px] px-2 rounded-[9px] text-[11px] font-semibold cursor-pointer ${
                      newVertical === v
                        ? 'bg-white dark:bg-[#23262f] text-[#111827] dark:text-white shadow-xs'
                        : 'text-[#5c6670] dark:text-[#9ca3af]'
                    }`}
                  >
                    {v.replace('_os', '')}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <label className="block text-[11.5px] font-medium mb-1">Plan & Initial Wallet (₹)</label>
              <div className="flex items-center gap-1.5">
                <select
                  value={newPlan}
                  onChange={(e) =>
                    setNewPlan(
                      e.target.value as 'basic' | 'pro' | 'ultra' | 'custom' | 'standard_pro' | 'enterprise'
                    )
                  }
                  className="h-9 px-2.5 rounded-xl border border-black/[0.1] dark:border-white/[0.12] bg-white dark:bg-[#1a1d24] text-[11.5px] font-semibold cursor-pointer shrink-0 outline-none"
                >
                  <option value="basic">Basic · 1 Branch (₹2,499)</option>
                  <option value="pro">Pro · 3 Branches (₹4,999)</option>
                  <option value="ultra">Ultra · 15 Branches (₹9,999)</option>
                  <option value="custom">Custom · 16+ (₹19,999)</option>
                </select>
                <input
                  type="number"
                  min={0}
                  value={newWalletInr}
                  onChange={(e) => setNewWalletInr(e.target.value)}
                  className="h-9 w-full rounded-xl border border-black/[0.1] dark:border-white/[0.12] bg-transparent px-2.5 text-[12.5px] outline-none tabular-nums"
                />
              </div>
            </div>
            <div>
              <label className="block text-[11.5px] font-medium mb-1">Owner Email (Optional)</label>
              <input
                type="email"
                value={newOwnerEmail}
                onChange={(e) => setNewOwnerEmail(e.target.value)}
                placeholder="owner@salon.com"
                className="h-9 w-full rounded-xl border border-black/[0.1] dark:border-white/[0.12] bg-transparent px-3 text-[12.5px] outline-none"
              />
            </div>
            <div>
              <label className="block text-[11.5px] font-medium mb-1">Owner Name</label>
              <input
                type="text"
                value={newOwnerName}
                onChange={(e) => setNewOwnerName(e.target.value)}
                placeholder="Full Name"
                className="h-9 w-full rounded-xl border border-black/[0.1] dark:border-white/[0.12] bg-transparent px-3 text-[12.5px] outline-none"
              />
            </div>
            <div className="sm:col-span-2 flex items-end gap-2">
              <div className="flex-1">
                <label className="block text-[11.5px] font-medium mb-1">
                  Temp Password (Optional — else Invite Link Only)
                </label>
                <input
                  type="password"
                  value={newOwnerPassword}
                  onChange={(e) => setNewOwnerPassword(e.target.value)}
                  placeholder="Min 8 chars"
                  className="h-9 w-full rounded-xl border border-black/[0.1] dark:border-white/[0.12] bg-transparent px-3 text-[12.5px] outline-none"
                />
              </div>
              <button
                type="submit"
                disabled={creating || !newName.trim()}
                className="h-9 px-4 rounded-xl bg-[#111827] dark:bg-white text-white dark:text-[#111827] text-[12px] font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                {creating && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                <span>Create Workspace</span>
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Main Split Area: Workspaces Table + Optional Right Inspector */}
      <div className="flex flex-col lg:flex-row items-stretch gap-3">
        <div className="flex-1 min-w-0 rounded-2xl border border-black/[0.08] dark:border-white/[0.1] bg-white/95 dark:bg-[#14161c]/95 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-[12px]">
              <thead>
                <tr className="border-b border-black/[0.08] dark:border-white/[0.1] text-[#5c6670] dark:text-[#9ca3af]">
                  <th className="py-2.5 px-3 text-center font-semibold border-r border-black/[0.06] dark:border-white/[0.08]">
                    Workspace
                  </th>
                  <th className="py-2.5 px-3 text-center font-semibold border-r border-black/[0.06] dark:border-white/[0.08]">
                    Plan & Status
                  </th>
                  <th className="py-2.5 px-3 text-center font-semibold border-r border-black/[0.06] dark:border-white/[0.08]">
                    Wallet & Credits
                  </th>
                  <th className="py-2.5 px-3 text-center font-semibold border-r border-black/[0.06] dark:border-white/[0.08]">
                    WhatsApp & Quotas
                  </th>
                  <th className="py-2.5 px-3 text-center font-semibold">Manage</th>
                </tr>
              </thead>
              <tbody>
                {filtered.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-10 text-center text-[#5c6670] dark:text-[#9ca3af]">
                      No workspaces match your filters
                    </td>
                  </tr>
                ) : (
                  filtered.map((ws) => {
                    const isSelected = ws.tenantId === selectedId;
                    return (
                      <tr
                        key={ws.tenantId}
                        className={`border-b last:border-b-0 border-black/[0.06] dark:border-white/[0.08] ${
                          isSelected ? 'bg-black/[0.03] dark:bg-white/[0.05]' : ''
                        }`}
                      >
                        <td className="py-2.5 px-3 align-middle text-left border-r border-black/[0.06] dark:border-white/[0.08]">
                          <div className="font-semibold flex items-center gap-1.5">
                            <Building2 className="h-3.5 w-3.5 text-[#5c6670] shrink-0" />
                            <span>{ws.name}</span>
                          </div>
                          <div className="text-[11px] text-[#5c6670] dark:text-[#9ca3af]">
                            {ws.slug} · {ws.vertical.replace('_', ' ')}
                          </div>
                        </td>
                        <td className="py-2.5 px-3 align-middle text-center border-r border-black/[0.06] dark:border-white/[0.08]">
                          <div className="font-semibold">
                            {ws.planTier === 'basic'
                              ? 'Basic (1 Branch)'
                              : ws.planTier === 'pro'
                              ? 'Pro (3 Branches)'
                              : ws.planTier === 'ultra' || ws.planTier === 'enterprise'
                              ? 'Ultra (15 Branches)'
                              : ws.planTier === 'custom'
                              ? 'Custom Scale'
                              : 'Standard Pro'}
                          </div>
                          <div
                            className={`text-[11px] font-medium ${
                              ws.active
                                ? 'text-emerald-700 dark:text-emerald-300'
                                : 'text-rose-600 dark:text-rose-400'
                            }`}
                          >
                            {ws.active ? `Active (${ws.billingStatus})` : 'Suspended'}
                          </div>
                        </td>
                        <td className="py-2.5 px-3 align-middle text-center tabular-nums border-r border-black/[0.06] dark:border-white/[0.08]">
                          <div className="font-semibold">{formatInr(ws.walletBalanceInr)}</div>
                          <div className="text-[11px] text-[#5c6670] dark:text-[#9ca3af]">
                            Pipo {ws.pipoCreditsRemaining} · Call {ws.callingCreditsRemaining}
                          </div>
                        </td>
                        <td className="py-2.5 px-3 align-middle text-center tabular-nums border-r border-black/[0.06] dark:border-white/[0.08]">
                          <div>
                            {ws.entitlements.maxBranches ?? 1} branches ·{' '}
                            {ws.channelsCount} / {ws.entitlements.maxWhatsAppNumbers} WA lines ·{' '}
                            {ws.seatsCount} / {ws.entitlements.maxAgentSeats} seats
                          </div>
                          <div className="text-[11px] text-[#5c6670] dark:text-[#9ca3af]">
                            {ws.entitlements.disabledPages.length} disabled pages
                          </div>
                        </td>
                        <td className="py-2.5 px-3 align-middle text-center">
                          <button
                            type="button"
                            onClick={() => openInspector(ws)}
                            className="h-7 px-2.5 rounded-lg border border-black/[0.1] dark:border-white/[0.12] hover:bg-black/[0.04] dark:hover:bg-white/[0.06] text-[11.5px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <ListChecks className="h-3.5 w-3.5" />
                            <span>Manage</span>
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Right Slide-Over Inspector */}
        {selected && (
          <aside className="w-full lg:w-[390px] shrink-0 rounded-2xl border border-slate-200/80 dark:border-white/[0.1] bg-[#eef1f6]/95 dark:bg-[#14161c]/95 p-4 space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <h3 className="text-[14px] font-semibold truncate">{selected.name}</h3>
                <p className="text-[11.5px] text-[#5c6670] dark:text-[#9ca3af]">
                  {selected.slug} · {selected.vertical}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedId(null)}
                aria-label="Close workspace inspector"
                className="h-7 w-7 rounded-lg inline-flex items-center justify-center hover:bg-black/[0.06] dark:hover:bg-white/[0.08] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="inline-flex items-center h-8 p-[3px] rounded-xl bg-black/[0.06] dark:bg-white/[0.07] w-full">
              {(
                [
                  { id: 'overview', label: 'Controls' },
                  { id: 'pages', label: 'Pages' },
                  { id: 'wallet', label: 'Wallet' },
                  { id: 'invite', label: 'Invite' },
                ] as const
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setInspectorTab(t.id)}
                  className={`flex-1 h-[26px] rounded-[9px] text-[11.5px] font-semibold cursor-pointer ${
                    inspectorTab === t.id
                      ? 'bg-white dark:bg-[#23262f] text-[#111827] dark:text-white shadow-sm'
                      : 'text-[#5c6670] dark:text-[#9ca3af]'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            {inspectorTab === 'overview' && (
              <div className="space-y-3 text-[12px]">
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[11px] font-medium mb-1">Workspace State</label>
                    <button
                      type="button"
                      onClick={() => setEditActive((v) => !v)}
                      className={`h-8 w-full rounded-xl text-[12px] font-semibold cursor-pointer ${
                        editActive
                          ? 'bg-emerald-600 text-white'
                          : 'bg-rose-600 text-white'
                      }`}
                    >
                      {editActive ? 'Active' : 'Suspended'}
                    </button>
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium mb-1">Plan Tier</label>
                    <select
                      value={editPlan}
                      onChange={(e) => {
                        const v = e.target.value as
                          | 'basic'
                          | 'pro'
                          | 'ultra'
                          | 'custom'
                          | 'standard_pro'
                          | 'enterprise';
                        setEditPlan(v);
                        if (v === 'basic') {
                          setEditMaxBranches('1');
                          setEditMaxNumbers('1');
                          setEditMaxSeats('5');
                          setEditMaxRosterStaff('12');
                          setEditMultiBranch(false);
                        } else if (v === 'pro' || v === 'standard_pro') {
                          setEditMaxBranches('3');
                          setEditMaxNumbers('3');
                          setEditMaxSeats('15');
                          setEditMaxRosterStaff('45');
                          setEditMultiBranch(true);
                        } else if (v === 'ultra' || v === 'enterprise') {
                          setEditMaxBranches('15');
                          setEditMaxNumbers('15');
                          setEditMaxSeats('50');
                          setEditMaxRosterStaff('9999');
                          setEditMultiBranch(true);
                        } else if (v === 'custom') {
                          setEditMaxBranches('100');
                          setEditMaxNumbers('50');
                          setEditMaxSeats('500');
                          setEditMaxRosterStaff('9999');
                          setEditMultiBranch(true);
                        }
                      }}
                      className="h-8 w-full rounded-xl border border-slate-200/85 dark:border-white/[0.12] bg-white/85 dark:bg-[#1a1d24] px-2 text-[12px] font-semibold cursor-pointer outline-none"
                    >
                      <option value="basic">Basic · 1 Branch (₹2,499)</option>
                      <option value="pro">Pro · Up to 3 Branches (₹4,999)</option>
                      <option value="ultra">Ultra · 4–15 Branches (₹9,999)</option>
                      <option value="custom">Custom Scale (₹19,999)</option>
                      <option value="standard_pro">Legacy Standard Pro</option>
                      <option value="enterprise">Legacy Enterprise</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium mb-1">Max Branches</label>
                    <input
                      type="number"
                      min={1}
                      max={500}
                      value={editMaxBranches}
                      onChange={(e) => setEditMaxBranches(e.target.value)}
                      className="h-8 w-full rounded-xl border border-slate-200/85 dark:border-white/[0.12] bg-white/85 dark:bg-white/[0.06] px-2.5 outline-none tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium mb-1">Max Staff Roster</label>
                    <input
                      type="number"
                      min={0}
                      max={9999}
                      value={editMaxRosterStaff}
                      onChange={(e) => setEditMaxRosterStaff(e.target.value)}
                      className="h-8 w-full rounded-xl border border-slate-200/85 dark:border-white/[0.12] bg-white/85 dark:bg-white/[0.06] px-2.5 outline-none tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium mb-1">Max WhatsApp Lines</label>
                    <input
                      type="number"
                      min={1}
                      max={100}
                      value={editMaxNumbers}
                      onChange={(e) => setEditMaxNumbers(e.target.value)}
                      className="h-8 w-full rounded-xl border border-slate-200/85 dark:border-white/[0.12] bg-white/85 dark:bg-white/[0.06] px-2.5 outline-none tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium mb-1">Max Agent Seats</label>
                    <input
                      type="number"
                      min={1}
                      max={500}
                      value={editMaxSeats}
                      onChange={(e) => setEditMaxSeats(e.target.value)}
                      className="h-8 w-full rounded-xl border border-slate-200/85 dark:border-white/[0.12] bg-white/85 dark:bg-white/[0.06] px-2.5 outline-none tabular-nums"
                    />
                  </div>
                </div>

                {!editActive && (
                  <div>
                    <label className="block text-[11px] font-medium mb-1">Suspension Reason</label>
                    <input
                      type="text"
                      value={editSuspendReason}
                      onChange={(e) => setEditSuspendReason(e.target.value)}
                      placeholder="e.g. Unpaid invoice / Compliance hold"
                      className="h-8 w-full rounded-xl border border-slate-200/85 dark:border-white/[0.12] bg-white/85 dark:bg-white/[0.06] px-2.5 outline-none"
                    />
                  </div>
                )}

                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={editMultiBranch}
                    onChange={(e) => setEditMultiBranch(e.target.checked)}
                  />
                  <span>Multi-Branch Routing Enabled</span>
                </label>

                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={editSupportAllowed}
                    onChange={(e) => setEditSupportAllowed(e.target.checked)}
                  />
                  <span>Support JIT Diagnostics Opted-In</span>
                </label>

                <div>
                  <label className="block text-[11px] font-medium mb-1">Founder Internal Notes</label>
                  <textarea
                    rows={2}
                    value={editNotes}
                    onChange={(e) => setEditNotes(e.target.value)}
                    placeholder="Private HQ notes (never visible to client)"
                    className="w-full rounded-xl border border-slate-200/85 dark:border-white/[0.12] bg-white/85 dark:bg-white/[0.06] px-2.5 py-1.5 outline-none"
                  />
                </div>

                <div className="flex items-center gap-2 pt-1">
                  <button
                    type="button"
                    disabled={savingInspector}
                    onClick={() => void handleSaveInspector()}
                    className="flex-1 h-9 rounded-xl bg-[#111827] dark:bg-white text-white dark:text-[#111827] font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    {savingInspector && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                    <span>Save Controls</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onJumpToJit(selected.tenantId)}
                    className="h-9 px-3 rounded-xl border border-slate-300 dark:border-white/[0.14] bg-white/75 dark:bg-white/[0.06] font-semibold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <ShieldAlert className="h-3.5 w-3.5" />
                    <span>JIT</span>
                  </button>
                </div>
              </div>
            )}

            {inspectorTab === 'pages' && (
              <div className="space-y-2.5 text-[12px]">
                <p className="text-[11.5px] text-[#5c6670] dark:text-[#9ca3af]">
                  Unchecked modules are disabled strictly for <strong>{selected.name}</strong>.
                </p>
                <div className="max-h-64 overflow-y-auto space-y-1.5 pr-1">
                  {selectedVerticalPages.map((pg) => {
                    const enabled = !editDisabledPages.includes(pg.id);
                    return (
                      <label
                        key={pg.id}
                        className="flex items-center justify-between gap-2 rounded-xl border border-slate-200/80 dark:border-white/[0.1] bg-white/82 dark:bg-white/[0.05] px-3 py-2 cursor-pointer"
                      >
                        <div>
                          <div className="font-medium">{pg.label}</div>
                          <div className="text-[10.5px] text-[#5c6670] dark:text-[#9ca3af]">
                            {pg.id}
                          </div>
                        </div>
                        <input
                          type="checkbox"
                          checked={enabled}
                          onChange={(e) => {
                            const allow = e.target.checked;
                            setEditDisabledPages((prev) =>
                              allow ? prev.filter((p) => p !== pg.id) : [...prev, pg.id]
                            );
                          }}
                        />
                      </label>
                    );
                  })}
                </div>
                <button
                  type="button"
                  disabled={savingInspector}
                  onClick={() => void handleSaveInspector()}
                  className="w-full h-9 rounded-xl bg-[#111827] dark:bg-white text-white dark:text-[#111827] font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  {savingInspector && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  <span>Save Workspace Pages</span>
                </button>
              </div>
            )}

            {inspectorTab === 'wallet' && (
              <form onSubmit={handleAdjustWallet} className="space-y-3 text-[12px]">
                <div className="rounded-xl bg-white/82 dark:bg-white/[0.06] border border-slate-200/80 dark:border-white/[0.1] p-3">
                  <div className="text-[11px] text-[#5c6670] dark:text-[#9ca3af]">Current Wallet</div>
                  <div className="text-[18px] font-semibold tabular-nums mt-0.5">
                    {formatInr(selected.walletBalanceInr)}
                  </div>
                </div>
                <div className="inline-flex items-center h-8 p-[3px] rounded-xl bg-black/[0.06] dark:bg-white/[0.07] w-full">
                  {(['credit', 'debit'] as const).map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => setWalletOpType(t)}
                      className={`flex-1 h-[26px] rounded-[9px] text-[11.5px] font-semibold capitalize cursor-pointer ${
                        walletOpType === t
                          ? 'bg-white dark:bg-[#23262f] text-[#111827] dark:text-white shadow-sm'
                          : 'text-[#5c6670] dark:text-[#9ca3af]'
                      }`}
                    >
                      {t} INR
                    </button>
                  ))}
                </div>
                <div>
                  <label className="block text-[11px] font-medium mb-1">Amount (₹)</label>
                  <input
                    type="number"
                    min={1}
                    required
                    value={walletAmount}
                    onChange={(e) => setWalletAmount(e.target.value)}
                    className="h-8 w-full rounded-xl border border-slate-200/85 dark:border-white/[0.12] bg-white/85 dark:bg-white/[0.06] px-2.5 outline-none tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium mb-1">Ledger Note</label>
                  <input
                    type="text"
                    required
                    value={walletReason}
                    onChange={(e) => setWalletReason(e.target.value)}
                    className="h-8 w-full rounded-xl border border-slate-200/85 dark:border-white/[0.12] bg-white/85 dark:bg-white/[0.06] px-2.5 outline-none"
                  />
                </div>
                <button
                  type="submit"
                  disabled={savingWallet}
                  className="w-full h-9 rounded-xl bg-[#111827] dark:bg-white text-white dark:text-[#111827] font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  {savingWallet ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Wallet className="h-3.5 w-3.5" />
                  )}
                  <span>{walletOpType === 'credit' ? 'Credit Wallet' : 'Debit Wallet'}</span>
                </button>
              </form>
            )}

            {inspectorTab === 'invite' && (
              <form onSubmit={handleIssueInvite} className="space-y-3 text-[12px]">
                <div>
                  <label className="block text-[11px] font-medium mb-1">Recipient Email *</label>
                  <input
                    type="email"
                    required
                    value={inviteEmail}
                    onChange={(e) => setInviteEmail(e.target.value)}
                    placeholder="owner@salon.com"
                    className="h-8 w-full rounded-xl border border-slate-200/85 dark:border-white/[0.12] bg-white/85 dark:bg-white/[0.06] px-2.5 outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium mb-1">Name (Optional)</label>
                  <input
                    type="text"
                    value={inviteName}
                    onChange={(e) => setInviteName(e.target.value)}
                    placeholder="Recipient full name"
                    className="h-8 w-full rounded-xl border border-slate-200/85 dark:border-white/[0.12] bg-white/85 dark:bg-white/[0.06] px-2.5 outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium mb-1">Role</label>
                  <div className="inline-flex items-center h-8 p-[3px] rounded-xl bg-black/[0.06] dark:bg-white/[0.07] w-full">
                    {(['owner', 'manager', 'agent'] as const).map((r) => (
                      <button
                        key={r}
                        type="button"
                        onClick={() => setInviteRole(r)}
                        className={`flex-1 h-[26px] rounded-[9px] text-[11.5px] font-semibold capitalize cursor-pointer ${
                          inviteRole === r
                            ? 'bg-white dark:bg-[#23262f] text-[#111827] dark:text-white shadow-sm'
                            : 'text-[#5c6670] dark:text-[#9ca3af]'
                        }`}
                      >
                        {r}
                      </button>
                    ))}
                  </div>
                </div>
                <button
                  type="submit"
                  disabled={issuingInvite || !inviteEmail.trim()}
                  className="w-full h-9 rounded-xl bg-[#111827] dark:bg-white text-white dark:text-[#111827] font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  {issuingInvite ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <UserPlus className="h-3.5 w-3.5" />
                  )}
                  <span>Generate 72h Invite Link</span>
                </button>

                {generatedInviteUrl && (
                  <div className="rounded-xl bg-white/85 dark:bg-white/[0.06] border border-slate-200/80 dark:border-white/[0.1] p-2.5 space-y-1.5">
                    <div className="text-[11px] font-mono break-all text-[#111827] dark:text-zinc-200">
                      {generatedInviteUrl}
                    </div>
                    <button
                      type="button"
                      onClick={() => void copyLink(generatedInviteUrl)}
                      className="h-7 px-2.5 rounded-lg bg-[#111827] dark:bg-white text-white dark:text-[#111827] text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                    >
                      {copiedInvite ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                      <span>{copiedInvite ? 'Copied' : 'Copy Link'}</span>
                    </button>
                  </div>
                )}
              </form>
            )}
          </aside>
        )}
      </div>
    </div>
  );
}
