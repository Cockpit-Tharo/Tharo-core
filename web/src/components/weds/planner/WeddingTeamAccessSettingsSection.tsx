'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Crown,
  PauseCircle,
  Pencil,
  PlayCircle,
  Plus,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react';
import { weddingApiFetch } from '@/weds/lib/apiClient';
import { SalonSelect } from '@/components/salon/shared/SalonSelect';
import { SalonSegmentedControl } from '@/components/salon/shared/SalonSegmentedControl';
import { WEDDING_SLATE_INPUT_CLASS, WeddingTahoeToggle } from './WeddingFormControls';

type PerWeddingRole =
  | 'lead_planner'
  | 'co_planner'
  | 'hospitality_desk'
  | 'transport_head'
  | 'view_only'
  | 'coordinator';

interface WeddingModuleSet {
  idVault: boolean;
  roomVisibility: boolean;
  liveBroadcasts: boolean;
  csvExport: boolean;
  canDelete: boolean;
}

interface EditablePermRow {
  access: 'none' | 'view' | 'edit';
  weddingRole: PerWeddingRole;
  modules: WeddingModuleSet;
}

const DEFAULT_MODULES_BY_ROLE: Record<PerWeddingRole, WeddingModuleSet> = {
  lead_planner: { idVault: true, roomVisibility: true, liveBroadcasts: true, csvExport: true, canDelete: true },
  co_planner: { idVault: false, roomVisibility: true, liveBroadcasts: true, csvExport: false, canDelete: false },
  hospitality_desk: { idVault: true, roomVisibility: true, liveBroadcasts: true, csvExport: false, canDelete: false },
  transport_head: { idVault: false, roomVisibility: false, liveBroadcasts: true, csvExport: false, canDelete: false },
  view_only: { idVault: false, roomVisibility: true, liveBroadcasts: false, csvExport: false, canDelete: false },
  coordinator: { idVault: false, roomVisibility: true, liveBroadcasts: true, csvExport: false, canDelete: false },
};

const ROLE_OPTIONS: Array<{ value: PerWeddingRole; label: string }> = [
  { value: 'lead_planner', label: 'Lead Planner' },
  { value: 'co_planner', label: 'Co-Planner' },
  { value: 'hospitality_desk', label: 'Hospitality Desk' },
  { value: 'transport_head', label: 'Transport Head' },
  { value: 'view_only', label: 'View Only' },
];

interface TeamAdminUser {
  userId: string;
  agencyId: string;
  agencyRole: 'super_admin' | 'admin';
  name: string;
  phoneE164?: string;
  email?: string;
  isActive: boolean;
  lastLoginAt?: string | null;
  weddingPermissions: Array<{
    weddingId: string;
    access: 'view' | 'edit';
    weddingRole?: PerWeddingRole;
    modules?: Partial<WeddingModuleSet>;
  }>;
}

interface TeamWeddingOption {
  _id: string;
  title: string;
  subdomainSlug: string;
  isDemo?: boolean;
  status: string;
}

interface TeamEditRequest {
  _id: string;
  weddingId: string;
  weddingTitle: string;
  requesterUserId: string;
  requesterName: string;
  requesterContact: string;
  note?: string;
  status: 'pending' | 'approved' | 'declined';
  createdAt: string;
}

export function WeddingTeamAccessSettingsSection() {
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ text: string; tone: 'success' | 'error' } | null>(null);
  const [currentUser, setCurrentUser] = useState<any>(null);
  const [superAdmin, setSuperAdmin] = useState<TeamAdminUser | null>(null);
  const [admins, setAdmins] = useState<TeamAdminUser[]>([]);
  const [weddings, setWeddings] = useState<TeamWeddingOption[]>([]);
  const [editRequests, setEditRequests] = useState<TeamEditRequest[]>([]);
  const [maxAdminSeats, setMaxAdminSeats] = useState(10);
  const [usedAdminSeats, setUsedAdminSeats] = useState(0);
  const [isDevMode, setIsDevMode] = useState(false);

  // Invite form state
  const [showInviteForm, setShowInviteForm] = useState(false);
  const [inviteName, setInviteName] = useState('');
  const [invitePhone, setInvitePhone] = useState('');
  const [inviteEmail, setInviteEmail] = useState('');
  const [invitePerms, setInvitePerms] = useState<Record<string, EditablePermRow>>({});
  const [confirmDeleteUserId, setConfirmDeleteUserId] = useState<string | null>(null);

  // Inline Edit Event Lead state
  const [editingUserId, setEditingUserId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editEmail, setEditEmail] = useState('');
  const [editIsActive, setEditIsActive] = useState(true);
  const [editPerms, setEditPerms] = useState<Record<string, EditablePermRow>>({});

  const loadTeam = useCallback(async () => {
    setLoading(true);
    try {
      const [agencyRes, teamRes] = await Promise.all([
        weddingApiFetch('/planner/agency'),
        weddingApiFetch('/planner/team'),
      ]);
      setCurrentUser(agencyRes?.user || null);
      setSuperAdmin(teamRes?.superAdmin || null);
      setAdmins(Array.isArray(teamRes?.admins) ? teamRes.admins : []);
      setWeddings(Array.isArray(teamRes?.weddings) ? teamRes.weddings : []);
      setEditRequests(Array.isArray(teamRes?.editRequests) ? teamRes.editRequests : []);
      setMaxAdminSeats(Number(teamRes?.maxAdminSeats || agencyRes?.maxAdminSeats || 10));
      setUsedAdminSeats(Number(teamRes?.usedAdminSeats || 0));
      setIsDevMode(Boolean(teamRes?.isDevMode || agencyRes?.isDevMode));
    } catch (err: any) {
      setNotice({ text: err?.message || 'Unable to load agency team', tone: 'error' });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadTeam();
  }, [loadTeam]);

  const isSuperAdmin = currentUser?.agencyRole === 'super_admin';
  const pendingRequests = editRequests.filter((r) => r.status === 'pending');

  const notify = (text: string, tone: 'success' | 'error' = 'success') => {
    setNotice({ text, tone });
    window.setTimeout(() => setNotice(null), 4500);
  };

  const broadcastSessionRefresh = () => {
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new Event('tharo:wedding-session-updated'));
    }
  };

  const handleResolveRequest = async (requestId: string, decision: 'approved' | 'declined') => {
    setBusyId(requestId);
    try {
      await weddingApiFetch(`/planner/team/edit-requests/${requestId}/resolve`, {
        method: 'POST',
        body: JSON.stringify({ decision }),
      });
      await loadTeam();
      broadcastSessionRefresh();
      notify(decision === 'approved' ? 'Edit access granted live' : 'Request declined', 'success');
    } catch (err: any) {
      notify(err?.message || 'Failed to resolve request', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleInviteAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusyId('invite');
    try {
      const perms = Object.entries(invitePerms)
        .filter(([, row]) => row.access === 'view' || row.access === 'edit')
        .map(([weddingId, row]) => ({
          weddingId,
          access: row.weddingRole === 'view_only' ? 'view' : row.access,
          weddingRole: row.weddingRole,
          modules: row.modules,
        }));

      await weddingApiFetch('/planner/team/admins', {
        method: 'POST',
        body: JSON.stringify({
          name: inviteName.trim(),
          phone: invitePhone.trim() || undefined,
          email: inviteEmail.trim() || undefined,
          weddingPermissions: perms,
        }),
      });
      setShowInviteForm(false);
      setInviteName('');
      setInvitePhone('');
      setInviteEmail('');
      setInvitePerms({});
      await loadTeam();
      notify('Event Lead invited cleanly', 'success');
    } catch (err: any) {
      notify(err?.message || 'Unable to invite Event Lead', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const openEditAdmin = (admin: TeamAdminUser) => {
    setEditingUserId(admin.userId);
    setEditName(admin.name || '');
    setEditPhone(admin.phoneE164 || '');
    setEditEmail(admin.email || '');
    setEditIsActive(admin.isActive !== false);
    const map: Record<string, EditablePermRow> = {};
    for (const w of weddings) {
      const match = (admin.weddingPermissions || []).find((p) => String(p.weddingId) === String(w._id));
      const role: PerWeddingRole = match?.weddingRole || 'co_planner';
      const defaults = DEFAULT_MODULES_BY_ROLE[role] || DEFAULT_MODULES_BY_ROLE.co_planner;
      map[w._id] = match
        ? {
            access: role === 'view_only' ? 'view' : match.access,
            weddingRole: role,
            modules: {
              idVault: match.modules?.idVault ?? defaults.idVault,
              roomVisibility: match.modules?.roomVisibility ?? defaults.roomVisibility,
              liveBroadcasts: match.modules?.liveBroadcasts ?? defaults.liveBroadcasts,
              csvExport: match.modules?.csvExport ?? defaults.csvExport,
              canDelete: match.modules?.canDelete ?? defaults.canDelete,
            },
          }
        : {
            access: 'none',
            weddingRole: 'co_planner',
            modules: { ...DEFAULT_MODULES_BY_ROLE.co_planner },
          };
    }
    setEditPerms(map);
  };

  const handleSaveEditAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingUserId) return;
    setBusyId(`save:${editingUserId}`);
    try {
      const perms = Object.entries(editPerms)
        .filter(([, row]) => row.access === 'view' || row.access === 'edit')
        .map(([weddingId, row]) => ({
          weddingId,
          access: row.weddingRole === 'view_only' ? 'view' : row.access,
          weddingRole: row.weddingRole,
          modules: row.modules,
        }));
      await weddingApiFetch(`/planner/team/admins/${encodeURIComponent(editingUserId)}`, {
        method: 'PATCH',
        body: JSON.stringify({
          name: editName.trim(),
          phone: editPhone.trim(),
          email: editEmail.trim(),
          isActive: editIsActive,
          weddingPermissions: perms,
        }),
      });
      setEditingUserId(null);
      await loadTeam();
      broadcastSessionRefresh();
      notify('Event Lead role & module permissions updated', 'success');
    } catch (err: any) {
      notify(err?.message || 'Unable to update Event Lead', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleToggleAdminActive = async (admin: TeamAdminUser) => {
    const nextActive = !(admin.isActive !== false);
    setBusyId(`toggle:${admin.userId}`);
    try {
      await weddingApiFetch(`/planner/team/admins/${encodeURIComponent(admin.userId)}`, {
        method: 'PATCH',
        body: JSON.stringify({ isActive: nextActive }),
      });
      await loadTeam();
      broadcastSessionRefresh();
      notify(nextActive ? `${admin.name} reactivated` : `${admin.name} seat suspended`, 'success');
    } catch (err: any) {
      notify(err?.message || 'Unable to update seat status', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteAdmin = async (userId: string) => {
    setBusyId(`del:${userId}`);
    try {
      await weddingApiFetch(`/planner/team/admins/${encodeURIComponent(userId)}`, { method: 'DELETE' });
      setConfirmDeleteUserId(null);
      await loadTeam();
      notify('Event Lead removed', 'success');
    } catch (err: any) {
      notify(err?.message || 'Unable to remove Event Lead', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleDevSwitchPersona = async (persona: 'super_admin' | 'admin_edit' | 'admin_view') => {
    setBusyId(`persona:${persona}`);
    try {
      await weddingApiFetch('/planner/dev/switch-persona', {
        method: 'POST',
        body: JSON.stringify({ persona }),
      });
      await loadTeam();
      broadcastSessionRefresh();
      notify(`Switched local session to ${persona.replace('_', ' ')}`, 'success');
    } catch (err: any) {
      notify(err?.message || 'Persona switch failed', 'error');
    } finally {
      setBusyId(null);
    }
  };

  if (loading) {
    return (
      <div className="p-6 flex items-center justify-center gap-2 text-xs text-slate-500 dark:text-zinc-400">
        <RefreshCw className="w-4 h-4 animate-spin text-teal-600" />
        <span>Loading Agency Team &amp; Wedding Access</span>
      </div>
    );
  }

  return (
    <div data-wedding-surface="true" className="space-y-4">
      {notice && (
        <div
          className={`rounded-xl px-3.5 py-2.5 text-xs font-medium flex items-center justify-between gap-2 border ${
            notice.tone === 'error'
              ? 'bg-rose-50/90 dark:bg-rose-950/35 border-rose-200 dark:border-rose-500/30 text-rose-900 dark:text-rose-200'
              : 'bg-emerald-50/90 dark:bg-emerald-950/35 border-emerald-200 dark:border-emerald-500/30 text-emerald-950 dark:text-emerald-200'
          }`}
        >
          <span>{notice.text}</span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="opacity-70 hover:opacity-100 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Active Role & Plan Seat Quota */}
      <div className="rounded-2xl border border-slate-200/85 dark:border-white/12 bg-white/95 dark:bg-[#14151a] p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-0.5 min-w-0">
          <div className="flex items-center gap-2">
            <span className="text-sm font-semibold text-slate-900 dark:text-white">
              {currentUser?.name || 'Agency Planner'}
            </span>
            <span
              className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                isSuperAdmin
                  ? 'bg-teal-600/12 text-teal-800 dark:bg-teal-500/20 dark:text-teal-300'
                  : 'bg-slate-200/80 text-slate-700 dark:bg-white/10 dark:text-zinc-300'
              }`}
            >
              {isSuperAdmin ? 'Super Admin' : 'Admin (Event Lead)'}
            </span>
          </div>
          <p className="text-xs text-slate-500 dark:text-zinc-400 tabular-nums">
            {usedAdminSeats} of {maxAdminSeats} Event Lead seats assigned (Super Admin seat always included)
          </p>
        </div>

        {isSuperAdmin && (
          <button
            type="button"
            disabled={usedAdminSeats >= maxAdminSeats}
            onClick={() => setShowInviteForm((prev) => !prev)}
            className={`h-8 px-3.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 transition cursor-pointer ${
              usedAdminSeats >= maxAdminSeats
                ? 'bg-slate-100 dark:bg-white/5 text-slate-400 cursor-not-allowed'
                : 'bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-700 text-white'
            }`}
          >
            <UserPlus className="w-3.5 h-3.5" />
            <span>Invite Event Lead</span>
          </button>
        )}
      </div>

      {/* Dev-Only Persona Switcher (strictly hidden in production) */}
      {isDevMode && process.env.NODE_ENV !== 'production' && (
        <div className="rounded-2xl border border-amber-200/80 dark:border-amber-500/25 bg-amber-50/75 dark:bg-amber-950/25 p-3.5 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <div>
              <p className="text-xs font-semibold text-amber-950 dark:text-amber-200">
                Local Dev Access Switcher
              </p>
              <p className="text-[11px] text-amber-800/85 dark:text-amber-300/80">
                Switch active session cookie across Super Admin, Edit Admin &amp; View-Only Coordinator
              </p>
            </div>
            <span className="text-[10.5px] font-semibold px-2 py-0.5 rounded-md bg-amber-200/60 dark:bg-amber-500/20 text-amber-900 dark:text-amber-200">
              Dev Only
            </span>
          </div>
          <div className="flex flex-wrap gap-2">
            {[
              { id: 'super_admin' as const, label: 'Super Admin' },
              { id: 'admin_edit' as const, label: 'Admin (Edit Access)' },
              { id: 'admin_view' as const, label: 'Admin (View Only)' },
            ].map((p) => (
              <button
                key={p.id}
                type="button"
                disabled={Boolean(busyId)}
                onClick={() => handleDevSwitchPersona(p.id)}
                className="h-8 px-3 rounded-xl border border-amber-300/70 dark:border-amber-500/30 bg-white/90 dark:bg-white/10 text-xs font-semibold text-slate-900 dark:text-white hover:bg-white transition cursor-pointer"
              >
                {busyId === `persona:${p.id}` ? 'Switching' : p.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Pending Edit Access Requests (Super Admin Queue) */}
      {isSuperAdmin && pendingRequests.length > 0 && (
        <div className="rounded-2xl border border-slate-200/85 dark:border-white/12 bg-white/95 dark:bg-[#14151a] p-4 space-y-2.5">
          <div className="flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 text-amber-600 dark:text-amber-400" />
            <h4 className="text-xs font-semibold text-slate-900 dark:text-white tabular-nums">
              Pending Edit Access Requests ({pendingRequests.length})
            </h4>
          </div>
          <div className="space-y-2">
            {pendingRequests.map((req) => (
              <div
                key={req._id}
                className="rounded-xl border border-slate-200/80 dark:border-white/10 bg-slate-50/90 dark:bg-[#17181b] p-3 flex flex-wrap items-center justify-between gap-3"
              >
                <div className="min-w-0 space-y-0.5">
                  <div className="text-xs font-semibold text-slate-900 dark:text-white">
                    {req.requesterName} · <span className="text-teal-700 dark:text-teal-400">{req.weddingTitle}</span>
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-zinc-400">
                    {req.requesterContact}
                    {req.note ? ` · "${req.note}"` : ''}
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    disabled={busyId === req._id}
                    onClick={() => handleResolveRequest(req._id, 'declined')}
                    className="tahoe-touch-target relative h-7.5 px-2.5 rounded-lg salon-tahoe-control-pill text-xs font-medium text-slate-600 dark:text-zinc-300 cursor-pointer"
                  >
                    Decline
                  </button>
                  <button
                    type="button"
                    disabled={busyId === req._id}
                    onClick={() => handleResolveRequest(req._id, 'approved')}
                    className="tahoe-touch-target relative h-7.5 px-3 rounded-lg bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-700 text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>Approve Edit</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Invite Event Lead Form */}
      {isSuperAdmin && showInviteForm && (
        <form
          onSubmit={handleInviteAdmin}
          className="rounded-2xl border border-slate-200/85 dark:border-white/12 bg-slate-50/95 dark:bg-[#14151a] p-4 space-y-3"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-900 dark:text-white">
              Invite New Event Lead (Admin)
            </span>
            <button
              type="button"
              onClick={() => setShowInviteForm(false)}
              className="text-xs text-slate-500 hover:text-slate-800 dark:hover:text-white cursor-pointer"
            >
              Cancel
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <label className="flex flex-col gap-1">
              <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">Full Name</span>
              <input
                required
                type="text"
                value={inviteName}
                onChange={(e) => setInviteName(e.target.value)}
                placeholder="e.g. Priya Nair"
                className={WEDDING_SLATE_INPUT_CLASS}
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">Mobile Number</span>
              <input
                type="tel"
                value={invitePhone}
                onChange={(e) => setInvitePhone(e.target.value)}
                placeholder="+91 98201 11222"
                className={`${WEDDING_SLATE_INPUT_CLASS} tabular-nums`}
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">Email (Optional)</span>
              <input
                type="email"
                value={inviteEmail}
                onChange={(e) => setInviteEmail(e.target.value)}
                placeholder="priya@agency.in"
                className={WEDDING_SLATE_INPUT_CLASS}
              />
            </label>
          </div>
          {weddings.length > 0 && (
            <div className="space-y-1.5">
              <div className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">
                Initial Wedding Roles &amp; Permissions
              </div>
              <div className="space-y-2">
                {weddings.map((w) => {
                  const row: EditablePermRow = invitePerms[w._id] || {
                    access: 'none',
                    weddingRole: 'co_planner',
                    modules: { ...DEFAULT_MODULES_BY_ROLE.co_planner },
                  };
                  return (
                    <div
                      key={w._id}
                      className="rounded-xl bg-white dark:bg-[#17181b] border border-slate-200/75 dark:border-white/10 p-2.5 space-y-2"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-medium text-slate-800 dark:text-zinc-200">
                          {w.title}
                        </span>
                        <div className="flex flex-wrap items-center gap-2">
                          <SalonSelect
                            aria-label={`Role for ${w.title}`}
                            value={row.weddingRole}
                            onChange={(e) => {
                              const nextRole = e.target.value as PerWeddingRole;
                              setInvitePerms((prev) => ({
                                ...prev,
                                [w._id]: {
                                  access:
                                    nextRole === 'view_only'
                                      ? 'view'
                                      : row.access === 'none'
                                      ? 'edit'
                                      : row.access,
                                  weddingRole: nextRole,
                                  modules: { ...DEFAULT_MODULES_BY_ROLE[nextRole] },
                                },
                              }));
                            }}
                            className="h-7 rounded-lg bg-slate-50 dark:bg-[#14151a] border border-slate-200/80 dark:border-white/10 px-2 text-base md:text-[11px]"
                          >
                            {ROLE_OPTIONS.map((opt) => (
                              <option key={opt.value} value={opt.value}>
                                {opt.label}
                              </option>
                            ))}
                          </SalonSelect>
                          <SalonSegmentedControl
                            ariaLabel={`Permission for ${w.title}`}
                            layoutId={`invite-perm-${w._id}`}
                            value={row.weddingRole === 'view_only' && row.access === 'edit' ? 'view' : row.access}
                            onChange={(nextVal) => {
                              if (row.weddingRole === 'view_only' && nextVal === 'edit') return;
                              setInvitePerms((prev) => ({
                                ...prev,
                                [w._id]: {
                                  ...row,
                                  access: nextVal as 'none' | 'view' | 'edit',
                                },
                              }));
                            }}
                            options={
                              row.weddingRole === 'view_only'
                                ? [
                                    { value: 'none', label: 'None' },
                                    { value: 'view', label: 'View' },
                                  ]
                                : [
                                    { value: 'none', label: 'None' },
                                    { value: 'view', label: 'View' },
                                    { value: 'edit', label: 'Edit' },
                                  ]
                            }
                          />
                        </div>
                      </div>
                      {row.access !== 'none' && (
                        <div className="flex flex-wrap gap-3 pt-1 border-t border-slate-200/60 dark:border-white/[0.06] text-[11px] text-slate-600 dark:text-zinc-300">
                          {(
                            [
                              ['idVault', 'ID Vault'],
                              ['roomVisibility', 'Rooms'],
                              ['liveBroadcasts', 'Broadcasts'],
                              ['csvExport', 'CSV Export'],
                              ['canDelete', 'Delete'],
                            ] as const
                          ).map(([modKey, label]) => (
                            <label key={modKey} className="inline-flex items-center gap-1.5 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={Boolean(row.modules[modKey])}
                                onChange={(e) =>
                                  setInvitePerms((prev) => ({
                                    ...prev,
                                    [w._id]: {
                                      ...row,
                                      modules: { ...row.modules, [modKey]: e.target.checked },
                                    },
                                  }))
                                }
                                className="rounded accent-teal-600"
                              />
                              <span>{label}</span>
                            </label>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
          <div className="flex justify-end">
            <button
              type="submit"
              disabled={busyId === 'invite'}
              className="h-8 px-4 rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{busyId === 'invite' ? 'Inviting' : 'Create Event Lead'}</span>
            </button>
          </div>
        </form>
      )}

      {/* Super Admin Card */}
      {superAdmin && (
        <div className="rounded-2xl border border-slate-200/85 dark:border-white/12 bg-white/95 dark:bg-[#14151a] p-3.5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-teal-600/12 text-teal-700 dark:text-teal-300 flex items-center justify-center shrink-0">
              <Crown className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="text-xs font-semibold text-slate-900 dark:text-white">
                {superAdmin.name}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-zinc-400">
                Agency Super Admin · Unrestricted Edit Access across all weddings &amp; team settings
              </div>
            </div>
          </div>
          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 shrink-0">
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>Owner</span>
          </span>
        </div>
      )}

      {/* Invited Event Leads (Admins) */}
      <div className="space-y-2.5">
        {admins.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-200 dark:border-white/10 p-5 text-center space-y-1">
            <p className="text-xs font-semibold text-slate-700 dark:text-zinc-300">
              No Event Leads invited yet
            </p>
            <p className="text-[11px] text-slate-500 dark:text-zinc-400">
              Invite coordinators and assign per-wedding View or Edit permissions
            </p>
          </div>
        ) : (
          admins.map((admin) => (
            <div
              key={admin.userId}
              className="rounded-2xl border border-slate-200/85 dark:border-white/12 bg-white/90 dark:bg-[#14151a] p-3.5 space-y-2.5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-8 h-8 rounded-xl bg-slate-100 dark:bg-white/10 text-slate-700 dark:text-zinc-200 flex items-center justify-center shrink-0">
                    <ShieldCheck className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-slate-900 dark:text-white inline-flex items-center gap-1.5 flex-wrap">
                      <span>{admin.name}</span>
                      <span
                        className={`px-1.5 py-0.5 rounded-full text-[10px] font-semibold ${
                          admin.isActive !== false
                            ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                            : 'bg-amber-500/15 text-amber-800 dark:text-amber-300'
                        }`}
                      >
                        {admin.isActive !== false ? 'Active' : 'Suspended'}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-zinc-400">
                      {admin.phoneE164 || admin.email || 'OTP Invite Ready'}
                    </div>
                  </div>
                </div>
                {isSuperAdmin && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    {confirmDeleteUserId === admin.userId ? (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteUserId(null)}
                          className="tahoe-touch-target relative h-7 px-2 rounded-lg border border-slate-200 dark:border-white/10 text-[11px] text-slate-600 dark:text-zinc-300 cursor-pointer"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteAdmin(admin.userId)}
                          className="tahoe-touch-target relative h-7 px-2.5 rounded-lg bg-rose-600 text-white text-[11px] font-semibold cursor-pointer"
                        >
                          Confirm Remove
                        </button>
                      </div>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={() =>
                            editingUserId === admin.userId ? setEditingUserId(null) : openEditAdmin(admin)
                          }
                          className="tahoe-touch-target relative h-7 px-2.5 rounded-lg salon-tahoe-control-pill text-slate-700 dark:text-zinc-200 transition cursor-pointer inline-flex items-center gap-1 text-[11px] font-semibold"
                        >
                          <Pencil className="w-3 h-3" />
                          <span>{editingUserId === admin.userId ? 'Close' : 'Edit Matrix'}</span>
                        </button>
                        <button
                          type="button"
                          disabled={busyId === `toggle:${admin.userId}`}
                          onClick={() => void handleToggleAdminActive(admin)}
                          className="tahoe-touch-target relative h-7 px-2 rounded-lg text-slate-600 dark:text-zinc-300 hover:bg-slate-100 dark:hover:bg-white/10 transition cursor-pointer inline-flex items-center gap-1 text-[11px] font-medium"
                        >
                          {admin.isActive !== false ? (
                            <>
                              <PauseCircle className="w-3.5 h-3.5 text-amber-600" />
                              <span>Suspend</span>
                            </>
                          ) : (
                            <>
                              <PlayCircle className="w-3.5 h-3.5 text-emerald-600" />
                              <span>Reactivate</span>
                            </>
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteUserId(admin.userId)}
                          aria-label={`Remove ${admin.name}`}
                          className="tahoe-touch-target relative h-7 px-2 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition cursor-pointer inline-flex items-center gap-1 text-[11px]"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Remove</span>
                        </button>
                      </>
                    )}
                  </div>
                )}
              </div>

              <div className="pt-2 border-t border-slate-200/70 dark:border-white/[0.08] flex flex-wrap items-center justify-between gap-2 text-[11px]">
                <span className="font-semibold text-slate-700 dark:text-zinc-200 tabular-nums">
                  Assigned to {(admin.weddingPermissions || []).length}{' '}
                  {(admin.weddingPermissions || []).length === 1 ? 'wedding' : 'weddings'}
                </span>
                <span className="text-slate-500 dark:text-zinc-400">
                  {(admin.weddingPermissions || [])
                    .map((p) => {
                      const w = weddings.find((wd) => String(wd._id) === String(p.weddingId));
                      const roleLabel =
                        ROLE_OPTIONS.find((r) => r.value === p.weddingRole)?.label ||
                        (p.access === 'edit' ? 'Edit' : 'View');
                      return w ? `${w.title} (${roleLabel})` : null;
                    })
                    .filter(Boolean)
                    .join(' · ') || 'No weddings assigned yet'}
                </span>
              </div>

              {isSuperAdmin && editingUserId === admin.userId && (
                <form
                  onSubmit={handleSaveEditAdmin}
                  className="mt-2 pt-3 border-t border-slate-200/80 dark:border-white/10 space-y-3"
                >
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <label className="flex flex-col gap-1">
                      <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">Name</span>
                      <input
                        type="text"
                        required
                        value={editName}
                        onChange={(e) => setEditName(e.target.value)}
                        className={WEDDING_SLATE_INPUT_CLASS}
                      />
                    </label>
                    <label className="flex flex-col gap-1">
                      <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">Mobile</span>
                      <input
                        type="tel"
                        value={editPhone}
                        onChange={(e) => setEditPhone(e.target.value)}
                        placeholder="+91 98201 11222"
                        className={`${WEDDING_SLATE_INPUT_CLASS} tabular-nums`}
                      />
                    </label>
                    <label className="flex flex-col gap-1">
                      <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">Email</span>
                      <input
                        type="email"
                        value={editEmail}
                        onChange={(e) => setEditEmail(e.target.value)}
                        placeholder="lead@agency.in"
                        className={WEDDING_SLATE_INPUT_CLASS}
                      />
                    </label>
                  </div>

                  <WeddingTahoeToggle
                    compact
                    checked={editIsActive}
                    onChange={setEditIsActive}
                    label="Seat Active (Can Sign In)"
                    description="Turn off to suspend login access without deleting historical audit attribution."
                  />

                  {weddings.length > 0 && (
                    <div className="space-y-2">
                      <div className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">
                        Per-Wedding Role &amp; Granular Module Matrix
                      </div>
                      {weddings.map((w) => {
                        const row: EditablePermRow = editPerms[w._id] || {
                          access: 'none',
                          weddingRole: 'co_planner',
                          modules: { ...DEFAULT_MODULES_BY_ROLE.co_planner },
                        };
                        return (
                          <div
                            key={w._id}
                            className="rounded-xl bg-slate-50/90 dark:bg-[#17181b] border border-slate-200/75 dark:border-white/10 p-2.5 space-y-2"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="text-xs font-medium text-slate-900 dark:text-white">
                                {w.title}
                              </span>
                              <div className="flex flex-wrap items-center gap-2">
                                <SalonSelect
                                  aria-label={`Edit role for ${w.title}`}
                                  value={row.weddingRole}
                                  onChange={(e) => {
                                    const nextRole = e.target.value as PerWeddingRole;
                                    setEditPerms((prev) => ({
                                      ...prev,
                                      [w._id]: {
                                        access:
                                          nextRole === 'view_only'
                                            ? 'view'
                                            : row.access === 'none'
                                            ? 'edit'
                                            : row.access,
                                        weddingRole: nextRole,
                                        modules: { ...DEFAULT_MODULES_BY_ROLE[nextRole] },
                                      },
                                    }));
                                  }}
                                  className="h-7 rounded-lg bg-white dark:bg-[#14151a] border border-slate-200/80 dark:border-white/10 px-2 text-base md:text-[11px]"
                                >
                                  {ROLE_OPTIONS.map((opt) => (
                                    <option key={opt.value} value={opt.value}>
                                      {opt.label}
                                    </option>
                                  ))}
                                </SalonSelect>
                                <SalonSegmentedControl
                                  ariaLabel={`Edit access for ${w.title}`}
                                  layoutId={`edit-perm-${admin.userId}-${w._id}`}
                                  value={row.weddingRole === 'view_only' && row.access === 'edit' ? 'view' : row.access}
                                  onChange={(nextVal) => {
                                    if (row.weddingRole === 'view_only' && nextVal === 'edit') return;
                                    setEditPerms((prev) => ({
                                      ...prev,
                                      [w._id]: {
                                        ...row,
                                        access: nextVal as 'none' | 'view' | 'edit',
                                      },
                                    }));
                                  }}
                                  options={
                                    row.weddingRole === 'view_only'
                                      ? [
                                          { value: 'none', label: 'None' },
                                          { value: 'view', label: 'View' },
                                        ]
                                      : [
                                          { value: 'none', label: 'None' },
                                          { value: 'view', label: 'View' },
                                          { value: 'edit', label: 'Edit' },
                                        ]
                                  }
                                />
                              </div>
                            </div>

                            {row.access !== 'none' && (
                              <div className="flex flex-wrap gap-3 pt-1 border-t border-slate-200/60 dark:border-white/[0.06] text-[11px] text-slate-600 dark:text-zinc-300">
                                {(
                                  [
                                    ['idVault', 'ID Vault Access'],
                                    ['roomVisibility', 'Room Visibility'],
                                    ['liveBroadcasts', 'Live Broadcasts'],
                                    ['csvExport', 'CSV Export'],
                                    ['canDelete', 'Delete Records'],
                                  ] as const
                                ).map(([modKey, label]) => (
                                  <label key={modKey} className="inline-flex items-center gap-1.5 cursor-pointer">
                                    <input
                                      type="checkbox"
                                      checked={Boolean(row.modules[modKey])}
                                      onChange={(e) =>
                                        setEditPerms((prev) => ({
                                          ...prev,
                                          [w._id]: {
                                            ...row,
                                            modules: { ...row.modules, [modKey]: e.target.checked },
                                          },
                                        }))
                                      }
                                      className="rounded accent-teal-600"
                                    />
                                    <span>{label}</span>
                                  </label>
                                ))}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}

                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setEditingUserId(null)}
                      className="h-8 px-3 rounded-xl salon-tahoe-control-pill text-xs font-semibold text-slate-700 dark:text-zinc-200 cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={busyId === `save:${admin.userId}`}
                      className="h-8 px-3.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                    >
                      {busyId === `save:${admin.userId}` ? 'Saving' : 'Save Permissions'}
                    </button>
                  </div>
                </form>
              )}
            </div>
          ))
        )}
      </div>
    </div>
  );
}
