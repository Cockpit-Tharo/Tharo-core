'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  Building2,
  CheckCircle2,
  KeyRound,
  Loader2,
  Mail,
  Phone,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  Trash2,
  UserCheck,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { hqFetch } from '@/lib/hqApi';
import type { HqWorkspaceRow } from './hqTypes';

export interface HqUserWorkspaceLink {
  membershipId: string;
  tenantId: string;
  tenantName: string;
  tenantSlug: string;
  vertical: string;
  planTier: string;
  membershipRole: string;
}

export interface HqPersonRecord {
  _id: string;
  name: string;
  email: string;
  primaryMobile?: string;
  displayName?: string;
  alternateEmail?: string;
  alternateMobile?: string;
  role: 'SUPER_ADMIN' | 'TENANT_ADMIN' | 'MANAGER' | 'AGENT' | 'VIEWER';
  isActive: boolean;
  twoFactorEnabled: boolean;
  lastLogin?: string | null;
  createdAt: string;
  workspaces: HqUserWorkspaceLink[];
}

interface HqUsersPanelProps {
  workspaces: HqWorkspaceRow[];
  onNotice: (msg: string) => void;
  onRefreshOverview?: () => Promise<void>;
}

const EDITABLE_ROLES = ['TENANT_ADMIN', 'MANAGER', 'AGENT', 'VIEWER'] as const;
const MEMBERSHIP_ROLES = [
  'owner',
  'super_admin',
  'manager',
  'sales_rep',
  'event_host',
  'agent',
  'viewer',
] as const;

export default function HqUsersPanel({
  workspaces,
  onNotice,
  onRefreshOverview,
}: HqUsersPanelProps) {
  const [users, setUsers] = useState<HqPersonRecord[]>([]);
  const [counts, setCounts] = useState<{
    total: number;
    active: number;
    unconverted: number;
    twoFactorEnabled: number;
  }>({ total: 0, active: 0, unconverted: 0, twoFactorEnabled: 0 });
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState('');
  const [filterMode, setFilterMode] = useState<'all' | 'active' | 'inactive' | 'unconverted'>('all');
  const [roleFilter, setRoleFilter] = useState('all');

  // Create drawer
  const [showCreate, setShowCreate] = useState(false);
  const [newName, setNewName] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newMobile, setNewMobile] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [newRole, setNewRole] = useState<(typeof EDITABLE_ROLES)[number]>('TENANT_ADMIN');
  const [newTenantId, setNewTenantId] = useState('');
  const [newMembershipRole, setNewMembershipRole] =
    useState<(typeof MEMBERSHIP_ROLES)[number]>('owner');
  const [creating, setCreating] = useState(false);

  // Edit inspector
  const [selectedUser, setSelectedUser] = useState<HqPersonRecord | null>(null);
  const [editName, setEditName] = useState('');
  const [editEmail, setEditEmail] = useState('');
  const [editMobile, setEditMobile] = useState('');
  const [editDisplayName, setEditDisplayName] = useState('');
  const [editRole, setEditRole] = useState<(typeof EDITABLE_ROLES)[number]>('AGENT');
  const [editActive, setEditActive] = useState(true);
  const [editNewPassword, setEditNewPassword] = useState('');
  const [assignTenantId, setAssignTenantId] = useState('');
  const [assignMembershipRole, setAssignMembershipRole] =
    useState<(typeof MEMBERSHIP_ROLES)[number]>('owner');
  const [savingEdit, setSavingEdit] = useState(false);

  // Two-step delete confirmation
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const fetchUsers = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (search.trim()) qs.set('search', search.trim());
      if (roleFilter !== 'all') qs.set('role', roleFilter);
      if (filterMode === 'active') qs.set('status', 'active');
      if (filterMode === 'inactive') qs.set('status', 'inactive');
      if (filterMode === 'unconverted') qs.set('unconvertedOnly', 'true');
      qs.set('limit', '80');

      const res = await hqFetch<{
        users: HqPersonRecord[];
        counts: { total: number; active: number; unconverted: number; twoFactorEnabled: number };
      }>(`/users?${qs.toString()}`);

      if (res.ok) {
        setUsers(res.data.users || []);
        if (res.data.counts) setCounts(res.data.counts);
      }
    } finally {
      setLoading(false);
    }
  }, [search, roleFilter, filterMode]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void fetchUsers();
    }, 200);
    return () => window.clearTimeout(timer);
  }, [fetchUsers]);

  const openInspector = (u: HqPersonRecord) => {
    setSelectedUser(u);
    setEditName(u.name);
    setEditEmail(u.email);
    setEditMobile(u.primaryMobile || '');
    setEditDisplayName(u.displayName || '');
    setEditRole(
      u.role === 'SUPER_ADMIN'
        ? 'TENANT_ADMIN'
        : (u.role as (typeof EDITABLE_ROLES)[number])
    );
    setEditActive(u.isActive);
    setEditNewPassword('');
    setAssignTenantId('');
    setAssignMembershipRole('owner');
    setConfirmDeleteId(null);
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim() || !newEmail.trim() || newPassword.length < 8 || creating) return;
    setCreating(true);
    try {
      const res = await hqFetch<{ user?: HqPersonRecord; error?: string }>('/users', {
        method: 'POST',
        body: JSON.stringify({
          name: newName.trim(),
          email: newEmail.trim(),
          primaryMobile: newMobile.trim() || undefined,
          password: newPassword,
          role: newRole,
          isActive: true,
          ...(newTenantId ? { tenantId: newTenantId, membershipRole: newMembershipRole } : {}),
        }),
      });
      if (res.ok && res.data.user) {
        onNotice(`Created person account "${res.data.user.email}"`);
        setNewName('');
        setNewEmail('');
        setNewMobile('');
        setNewPassword('');
        setNewTenantId('');
        setShowCreate(false);
        await fetchUsers();
        if (onRefreshOverview) await onRefreshOverview();
      } else {
        onNotice(
          typeof res.data?.error === 'string'
            ? res.data.error
            : 'Unable to create account. Check all fields.'
        );
      }
    } finally {
      setCreating(false);
    }
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedUser || savingEdit) return;
    setSavingEdit(true);
    try {
      const payload: Record<string, unknown> = {
        name: editName.trim(),
        email: editEmail.trim(),
        primaryMobile: editMobile.trim(),
        displayName: editDisplayName.trim(),
        isActive: editActive,
      };
      if (selectedUser.role !== 'SUPER_ADMIN') {
        payload.role = editRole;
      }
      if (editNewPassword.trim().length >= 8) {
        payload.newPassword = editNewPassword.trim();
      }

      const res = await hqFetch<{ user?: HqPersonRecord; error?: string }>(
        `/users/${selectedUser._id}`,
        {
          method: 'PATCH',
          body: JSON.stringify(payload),
        }
      );
      if (res.ok && res.data.user) {
        setSelectedUser(res.data.user);
        setUsers((prev) => prev.map((u) => (u._id === res.data.user!._id ? res.data.user! : u)));
        setEditNewPassword('');
        onNotice(`Updated "${res.data.user.name}"`);
        await fetchUsers();
        if (onRefreshOverview) await onRefreshOverview();
      } else {
        onNotice(typeof res.data?.error === 'string' ? res.data.error : 'Failed to update user');
      }
    } finally {
      setSavingEdit(false);
    }
  };

  const handleAssignWorkspace = async () => {
    if (!selectedUser || !assignTenantId || savingEdit) return;
    setSavingEdit(true);
    try {
      const res = await hqFetch<{ user?: HqPersonRecord; error?: string }>(
        `/users/${selectedUser._id}`,
        {
          method: 'PATCH',
          body: JSON.stringify({
            assignWorkspace: { tenantId: assignTenantId, role: assignMembershipRole },
          }),
        }
      );
      if (res.ok && res.data.user) {
        setSelectedUser(res.data.user);
        setUsers((prev) => prev.map((u) => (u._id === res.data.user!._id ? res.data.user! : u)));
        setAssignTenantId('');
        onNotice('Workspace membership added');
        await fetchUsers();
        if (onRefreshOverview) await onRefreshOverview();
      } else {
        onNotice(typeof res.data?.error === 'string' ? res.data.error : 'Could not link workspace');
      }
    } finally {
      setSavingEdit(false);
    }
  };

  const handleRemoveWorkspace = async (tenantId: string) => {
    if (!selectedUser || savingEdit) return;
    setSavingEdit(true);
    try {
      const res = await hqFetch<{ user?: HqPersonRecord; error?: string }>(
        `/users/${selectedUser._id}`,
        {
          method: 'PATCH',
          body: JSON.stringify({ removeTenantId: tenantId }),
        }
      );
      if (res.ok && res.data.user) {
        setSelectedUser(res.data.user);
        setUsers((prev) => prev.map((u) => (u._id === res.data.user!._id ? res.data.user! : u)));
        onNotice('Removed workspace access');
        await fetchUsers();
        if (onRefreshOverview) await onRefreshOverview();
      }
    } finally {
      setSavingEdit(false);
    }
  };

  const handleDeleteUser = async (userId: string) => {
    if (deletingId) return;
    setDeletingId(userId);
    try {
      const res = await hqFetch<{ error?: string }>(`/users/${userId}`, {
        method: 'DELETE',
      });
      if (res.ok) {
        onNotice('Person account deleted');
        if (selectedUser?._id === userId) setSelectedUser(null);
        setConfirmDeleteId(null);
        await fetchUsers();
        if (onRefreshOverview) await onRefreshOverview();
      } else {
        onNotice(res.data?.error || 'Could not delete account');
      }
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="space-y-3">
      {/* People KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-2xl border border-black/[0.08] dark:border-white/[0.1] bg-white/95 dark:bg-[#14161c]/95 p-3.5">
          <div className="flex items-center justify-between text-[12px] text-[#5c6670] dark:text-[#9ca3af]">
            <span>Total People</span>
            <Users className="h-4 w-4" />
          </div>
          <div className="mt-1.5 text-[20px] font-semibold tabular-nums">{counts.total}</div>
        </div>

        <div className="rounded-2xl border border-black/[0.08] dark:border-white/[0.1] bg-white/95 dark:bg-[#14161c]/95 p-3.5">
          <div className="flex items-center justify-between text-[12px] text-[#5c6670] dark:text-[#9ca3af]">
            <span>Active Accounts</span>
            <CheckCircle2 className="h-4 w-4" />
          </div>
          <div className="mt-1.5 text-[20px] font-semibold tabular-nums">{counts.active}</div>
        </div>

        <div className="rounded-2xl border border-black/[0.08] dark:border-white/[0.1] bg-white/95 dark:bg-[#14161c]/95 p-3.5">
          <div className="flex items-center justify-between text-[12px] text-[#5c6670] dark:text-[#9ca3af]">
            <span>Unconverted Signups</span>
            <UserCheck className="h-4 w-4" />
          </div>
          <div className="mt-1.5 text-[20px] font-semibold tabular-nums">{counts.unconverted}</div>
        </div>

        <div className="rounded-2xl border border-black/[0.08] dark:border-white/[0.1] bg-white/95 dark:bg-[#14161c]/95 p-3.5">
          <div className="flex items-center justify-between text-[12px] text-[#5c6670] dark:text-[#9ca3af]">
            <span>2FA Protected</span>
            <ShieldCheck className="h-4 w-4" />
          </div>
          <div className="mt-1.5 text-[20px] font-semibold tabular-nums">
            {counts.twoFactorEnabled}
          </div>
        </div>
      </div>

      {/* Filter + Create Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-black/[0.08] dark:border-white/[0.1] bg-white/95 dark:bg-[#14161c]/95 p-2.5">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { id: 'all', label: 'All People' },
              { id: 'active', label: 'Active' },
              { id: 'unconverted', label: 'Unconverted (No Workspace)' },
              { id: 'inactive', label: 'Suspended' },
            ] as const
          ).map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setFilterMode(f.id)}
              className={`h-7 px-2.5 rounded-lg text-[11px] font-semibold transition-colors ${
                filterMode === f.id
                  ? 'bg-[#111827] dark:bg-white text-white dark:text-[#111827]'
                  : 'bg-black/[0.04] dark:bg-white/[0.06] text-[#5c6670] dark:text-[#9ca3af]'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={roleFilter}
            onChange={(e) => setRoleFilter(e.target.value)}
            className="h-8 px-2.5 rounded-xl border border-black/[0.1] dark:border-white/[0.12] bg-white dark:bg-[#1b1e26] text-[12px]"
          >
            <option value="all">All Roles</option>
            <option value="SUPER_ADMIN">Super Admin</option>
            <option value="TENANT_ADMIN">Tenant Admin</option>
            <option value="MANAGER">Manager</option>
            <option value="AGENT">Agent</option>
            <option value="VIEWER">Viewer</option>
          </select>

          <div className="flex items-center gap-1.5 h-8 px-2.5 rounded-xl border border-black/[0.1] dark:border-white/[0.12] bg-black/[0.02] dark:bg-white/[0.04]">
            <Search className="h-3.5 w-3.5 text-[#5c6670] dark:text-[#9ca3af]" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, email, phone"
              className="w-40 sm:w-48 bg-transparent text-[12px] outline-none"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                aria-label="Clear search"
                className="p-0.5"
              >
                <X className="h-3 w-3" />
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => void fetchUsers()}
            className="h-8 px-2.5 rounded-xl border border-black/[0.1] dark:border-white/[0.12] text-[12px] font-semibold inline-flex items-center gap-1.5"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>

          <button
            type="button"
            onClick={() => setShowCreate((prev) => !prev)}
            className="h-8 px-3 rounded-xl bg-[#111827] dark:bg-white text-white dark:text-[#111827] text-[12px] font-semibold inline-flex items-center gap-1.5"
          >
            {showCreate ? <X className="h-3.5 w-3.5" /> : <UserPlus className="h-3.5 w-3.5" />}
            <span>{showCreate ? 'Close' : 'Add Person'}</span>
          </button>
        </div>
      </div>

      {/* Create Person Form */}
      {showCreate && (
        <form
          onSubmit={handleCreateUser}
          className="rounded-2xl border border-black/[0.1] dark:border-white/[0.12] bg-white/95 dark:bg-[#14161c]/95 p-4 space-y-3"
        >
          <div className="flex items-center justify-between">
            <h3 className="text-[14px] font-semibold">Create Person Account Manually</h3>
            <button
              type="button"
              onClick={() => setShowCreate(false)}
              className="p-1 text-[#5c6670] hover:text-[#111827] dark:hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            <div>
              <label className="block text-[11px] font-semibold text-[#5c6670] mb-1">
                Full Name *
              </label>
              <input
                type="text"
                required
                minLength={2}
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="e.g. Riya Patel"
                className="w-full h-8 px-2.5 rounded-xl border border-black/[0.1] dark:border-white/[0.12] bg-white dark:bg-[#1b1e26] text-[12px]"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-[#5c6670] mb-1">
                Work Email *
              </label>
              <input
                type="email"
                required
                value={newEmail}
                onChange={(e) => setNewEmail(e.target.value)}
                placeholder="riya@business.com"
                className="w-full h-8 px-2.5 rounded-xl border border-black/[0.1] dark:border-white/[0.12] bg-white dark:bg-[#1b1e26] text-[12px]"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-[#5c6670] mb-1">
                Phone Number
              </label>
              <input
                type="tel"
                value={newMobile}
                onChange={(e) => setNewMobile(e.target.value)}
                placeholder="+91 98200 12345"
                className="w-full h-8 px-2.5 rounded-xl border border-black/[0.1] dark:border-white/[0.12] bg-white dark:bg-[#1b1e26] text-[12px]"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-[#5c6670] mb-1">
                Temporary Password (min 8) *
              </label>
              <input
                type="text"
                required
                minLength={8}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="TharoClient@2026!"
                className="w-full h-8 px-2.5 rounded-xl border border-black/[0.1] dark:border-white/[0.12] bg-white dark:bg-[#1b1e26] text-[12px]"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-[#5c6670] mb-1">Role</label>
              <select
                value={newRole}
                onChange={(e) => setNewRole(e.target.value as (typeof EDITABLE_ROLES)[number])}
                className="w-full h-8 px-2.5 rounded-xl border border-black/[0.1] dark:border-white/[0.12] bg-white dark:bg-[#1b1e26] text-[12px]"
              >
                {EDITABLE_ROLES.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-[#5c6670] mb-1">
                Attach to Workspace (optional)
              </label>
              <div className="flex gap-1.5">
                <select
                  value={newTenantId}
                  onChange={(e) => setNewTenantId(e.target.value)}
                  className="flex-1 min-w-0 h-8 px-2 rounded-xl border border-black/[0.1] dark:border-white/[0.12] bg-white dark:bg-[#1b1e26] text-[12px]"
                >
                  <option value="">No workspace yet</option>
                  {workspaces.map((ws) => (
                    <option key={ws.tenantId} value={ws.tenantId}>
                      {ws.name} ({ws.vertical})
                    </option>
                  ))}
                </select>
                {newTenantId && (
                  <select
                    value={newMembershipRole}
                    onChange={(e) =>
                      setNewMembershipRole(e.target.value as (typeof MEMBERSHIP_ROLES)[number])
                    }
                    className="h-8 px-2 rounded-xl border border-black/[0.1] dark:border-white/[0.12] bg-white dark:bg-[#1b1e26] text-[12px]"
                  >
                    {MEMBERSHIP_ROLES.map((mr) => (
                      <option key={mr} value={mr}>
                        {mr}
                      </option>
                    ))}
                  </select>
                )}
              </div>
            </div>
          </div>
          <div className="flex justify-end">
            <button
              type="submit"
              disabled={creating}
              className="h-8 px-4 rounded-xl bg-[#111827] dark:bg-white text-white dark:text-[#111827] text-[12px] font-semibold inline-flex items-center gap-1.5 disabled:opacity-50"
            >
              {creating ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Plus className="h-3.5 w-3.5" />}
              <span>Create Person</span>
            </button>
          </div>
        </form>
      )}

      {/* People Table + Slide-Over Inspector */}
      <div className="flex flex-col lg:flex-row gap-3 items-start">
        <div className="flex-1 min-w-0 w-full rounded-2xl border border-black/[0.08] dark:border-white/[0.1] bg-white/95 dark:bg-[#14161c]/95 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-[12px]">
              <thead>
                <tr className="border-b border-black/[0.08] dark:border-white/[0.08] bg-black/[0.02] dark:bg-white/[0.02]">
                  <th className="py-2.5 px-3 text-left font-semibold border-r border-black/[0.06] dark:border-white/[0.06]">
                    Person
                  </th>
                  <th className="py-2.5 px-3 text-center font-semibold border-r border-black/[0.06] dark:border-white/[0.06]">
                    Role
                  </th>
                  <th className="py-2.5 px-3 text-left font-semibold border-r border-black/[0.06] dark:border-white/[0.06]">
                    Workspaces
                  </th>
                  <th className="py-2.5 px-3 text-center font-semibold border-r border-black/[0.06] dark:border-white/[0.06]">
                    Status
                  </th>
                  <th className="py-2.5 px-3 text-center font-semibold">Joined</th>
                </tr>
              </thead>
              <tbody>
                {loading && users.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-10 text-center text-[#5c6670] dark:text-[#9ca3af]">
                      <Loader2 className="h-4 w-4 animate-spin inline mr-2" />
                      Loading people accounts...
                    </td>
                  </tr>
                ) : users.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-10 text-center text-[#5c6670] dark:text-[#9ca3af]">
                      No matching people accounts found.
                    </td>
                  </tr>
                ) : (
                  users.map((u) => (
                    <tr
                      key={u._id}
                      onClick={() => openInspector(u)}
                      className={`border-b border-black/[0.06] dark:border-white/[0.06] last:border-b-0 cursor-pointer transition-colors ${
                        selectedUser?._id === u._id
                          ? 'bg-black/[0.04] dark:bg-white/[0.06]'
                          : 'hover:bg-black/[0.02] dark:hover:bg-white/[0.03]'
                      }`}
                    >
                      <td className="py-2.5 px-3 align-middle border-r border-black/[0.06] dark:border-white/[0.06]">
                        <div className="font-semibold text-[#111827] dark:text-white">{u.name}</div>
                        <div className="text-[11px] text-[#5c6670] dark:text-[#9ca3af] flex flex-wrap gap-2 mt-0.5">
                          <span className="inline-flex items-center gap-1">
                            <Mail className="h-3 w-3" />
                            {u.email}
                          </span>
                          {u.primaryMobile && (
                            <span className="inline-flex items-center gap-1 tabular-nums">
                              <Phone className="h-3 w-3" />
                              {u.primaryMobile}
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-2.5 px-3 align-middle text-center border-r border-black/[0.06] dark:border-white/[0.06]">
                        <span className="px-2 py-0.5 rounded-md bg-black/[0.05] dark:bg-white/[0.08] text-[11px] font-semibold">
                          {u.role}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 align-middle border-r border-black/[0.06] dark:border-white/[0.06]">
                        {u.workspaces.length === 0 ? (
                          <span className="text-[11px] text-[#7a828c]">No workspace yet</span>
                        ) : (
                          <div className="flex flex-wrap gap-1">
                            {u.workspaces.map((ws) => (
                              <span
                                key={ws.membershipId}
                                className="px-2 py-0.5 rounded-md border border-black/[0.08] dark:border-white/[0.1] text-[11px]"
                              >
                                {ws.tenantName} ({ws.membershipRole})
                              </span>
                            ))}
                          </div>
                        )}
                      </td>
                      <td className="py-2.5 px-3 align-middle text-center border-r border-black/[0.06] dark:border-white/[0.06]">
                        <span
                          className={`px-2 py-0.5 rounded-md text-[11px] font-semibold ${
                            u.isActive
                              ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                              : 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                          }`}
                        >
                          {u.isActive ? 'Active' : 'Suspended'}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 align-middle text-center text-[11px] text-[#5c6670] dark:text-[#9ca3af] tabular-nums">
                        {new Date(u.createdAt).toLocaleDateString('en-IN', {
                          day: '2-digit',
                          month: 'short',
                          year: '2-digit',
                        })}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Right CRUD Inspector */}
        {selectedUser && (
          <aside className="w-full lg:w-[360px] shrink-0 rounded-2xl border border-black/[0.08] dark:border-white/[0.1] bg-white/95 dark:bg-[#14161c]/95 p-4 space-y-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-[14px] font-semibold">{selectedUser.name}</h3>
                <p className="text-[11px] text-[#5c6670] dark:text-[#9ca3af]">
                  {selectedUser.email} · {selectedUser.role}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedUser(null)}
                aria-label="Close person inspector"
                className="p-1 rounded-lg hover:bg-black/[0.05] dark:hover:bg-white/[0.08]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveEdit} className="space-y-2.5 border-t border-black/[0.06] dark:border-white/[0.06] pt-3">
              <div>
                <label className="block text-[11px] font-semibold text-[#5c6670] mb-1">
                  Full Name
                </label>
                <input
                  type="text"
                  required
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="w-full h-8 px-2.5 rounded-xl border border-black/[0.1] dark:border-white/[0.12] bg-white dark:bg-[#1b1e26] text-[12px]"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-[#5c6670] mb-1">
                  Email Address
                </label>
                <input
                  type="email"
                  required
                  value={editEmail}
                  onChange={(e) => setEditEmail(e.target.value)}
                  className="w-full h-8 px-2.5 rounded-xl border border-black/[0.1] dark:border-white/[0.12] bg-white dark:bg-[#1b1e26] text-[12px]"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] font-semibold text-[#5c6670] mb-1">
                    Mobile
                  </label>
                  <input
                    type="tel"
                    value={editMobile}
                    onChange={(e) => setEditMobile(e.target.value)}
                    placeholder="+91..."
                    className="w-full h-8 px-2.5 rounded-xl border border-black/[0.1] dark:border-white/[0.12] bg-white dark:bg-[#1b1e26] text-[12px]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[#5c6670] mb-1">
                    Display Name
                  </label>
                  <input
                    type="text"
                    value={editDisplayName}
                    onChange={(e) => setEditDisplayName(e.target.value)}
                    className="w-full h-8 px-2.5 rounded-xl border border-black/[0.1] dark:border-white/[0.12] bg-white dark:bg-[#1b1e26] text-[12px]"
                  />
                </div>
              </div>

              {selectedUser.role !== 'SUPER_ADMIN' && (
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[11px] font-semibold text-[#5c6670] mb-1">
                      Account Role
                    </label>
                    <select
                      value={editRole}
                      onChange={(e) => setEditRole(e.target.value as (typeof EDITABLE_ROLES)[number])}
                      className="w-full h-8 px-2 rounded-xl border border-black/[0.1] dark:border-white/[0.12] bg-white dark:bg-[#1b1e26] text-[12px]"
                    >
                      {EDITABLE_ROLES.map((r) => (
                        <option key={r} value={r}>
                          {r}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-[#5c6670] mb-1">
                      Account Status
                    </label>
                    <select
                      value={editActive ? 'active' : 'suspended'}
                      onChange={(e) => setEditActive(e.target.value === 'active')}
                      className="w-full h-8 px-2 rounded-xl border border-black/[0.1] dark:border-white/[0.12] bg-white dark:bg-[#1b1e26] text-[12px]"
                    >
                      <option value="active">Active</option>
                      <option value="suspended">Suspended</option>
                    </select>
                  </div>
                </div>
              )}

              <div>
                <label className="block text-[11px] font-semibold text-[#5c6670] mb-1">
                  Reset Password (optional, min 8 chars)
                </label>
                <div className="relative">
                  <KeyRound className="h-3.5 w-3.5 text-[#7a828c] absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={editNewPassword}
                    onChange={(e) => setEditNewPassword(e.target.value)}
                    placeholder="Leave blank to keep current password"
                    className="w-full h-8 pl-8 pr-2.5 rounded-xl border border-black/[0.1] dark:border-white/[0.12] bg-white dark:bg-[#1b1e26] text-[12px]"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={savingEdit}
                className="w-full h-8 rounded-xl bg-[#111827] dark:bg-white text-white dark:text-[#111827] text-[12px] font-semibold disabled:opacity-50"
              >
                {savingEdit ? 'Saving...' : 'Save Changes'}
              </button>
            </form>

            {/* Workspace Memberships Section */}
            <div className="border-t border-black/[0.06] dark:border-white/[0.06] pt-3 space-y-2">
              <div className="text-[11px] font-semibold text-[#5c6670] flex items-center gap-1.5">
                <Building2 className="h-3.5 w-3.5" />
                <span>Workspace Memberships</span>
              </div>

              {selectedUser.workspaces.length > 0 ? (
                <div className="space-y-1.5">
                  {selectedUser.workspaces.map((ws) => (
                    <div
                      key={ws.membershipId}
                      className="flex items-center justify-between gap-2 rounded-xl border border-black/[0.06] dark:border-white/[0.08] px-2.5 py-1.5 text-[11px]"
                    >
                      <div>
                        <div className="font-semibold">{ws.tenantName}</div>
                        <div className="text-[#5c6670]">
                          {ws.vertical} · {ws.membershipRole}
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={savingEdit}
                        onClick={() => void handleRemoveWorkspace(ws.tenantId)}
                        className="text-rose-600 dark:text-rose-400 font-semibold hover:underline"
                      >
                        Remove
                      </button>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="text-[11px] text-[#7a828c]">Not linked to any workspace yet.</div>
              )}

              <div className="flex gap-1.5">
                <select
                  value={assignTenantId}
                  onChange={(e) => setAssignTenantId(e.target.value)}
                  className="flex-1 min-w-0 h-8 px-2 rounded-xl border border-black/[0.1] dark:border-white/[0.12] bg-white dark:bg-[#1b1e26] text-[11px]"
                >
                  <option value="">Assign workspace...</option>
                  {workspaces.map((ws) => (
                    <option key={ws.tenantId} value={ws.tenantId}>
                      {ws.name} ({ws.vertical})
                    </option>
                  ))}
                </select>
                <select
                  value={assignMembershipRole}
                  onChange={(e) =>
                    setAssignMembershipRole(e.target.value as (typeof MEMBERSHIP_ROLES)[number])
                  }
                  className="h-8 px-2 rounded-xl border border-black/[0.1] dark:border-white/[0.12] bg-white dark:bg-[#1b1e26] text-[11px]"
                >
                  {MEMBERSHIP_ROLES.map((mr) => (
                    <option key={mr} value={mr}>
                      {mr}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  disabled={!assignTenantId || savingEdit}
                  onClick={() => void handleAssignWorkspace()}
                  className="h-8 px-2.5 rounded-xl border border-black/[0.1] dark:border-white/[0.12] text-[11px] font-semibold disabled:opacity-40"
                >
                  Link
                </button>
              </div>
            </div>

            {/* Delete Account */}
            {selectedUser.role !== 'SUPER_ADMIN' && (
              <div className="border-t border-black/[0.06] dark:border-white/[0.06] pt-3">
                {confirmDeleteId === selectedUser._id ? (
                  <div className="flex items-center justify-between gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2">
                    <span className="text-[11px] font-semibold text-rose-700 dark:text-rose-300">
                      Permanently delete user?
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="h-7 px-2 rounded-lg text-[11px] font-semibold bg-white dark:bg-[#1b1e26]"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        disabled={deletingId === selectedUser._id}
                        onClick={() => void handleDeleteUser(selectedUser._id)}
                        className="h-7 px-2.5 rounded-lg bg-rose-600 text-white text-[11px] font-semibold disabled:opacity-50"
                      >
                        {deletingId === selectedUser._id ? 'Deleting...' : 'Confirm'}
                      </button>
                    </div>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteId(selectedUser._id)}
                    className="w-full h-8 rounded-xl border border-rose-500/30 text-rose-700 dark:text-rose-300 text-[12px] font-semibold inline-flex items-center justify-center gap-1.5 hover:bg-rose-500/10"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>Delete Person Account</span>
                  </button>
                )}
              </div>
            )}
          </aside>
        )}
      </div>
    </div>
  );
}
