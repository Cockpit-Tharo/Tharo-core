'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  Crown,
  Loader2,
  MessageCircle,
  Pencil,
  Phone,
  ShieldCheck,
  Sparkles,
  Trash2,
  UserCheck,
  UserPlus,
  Users,
} from 'lucide-react';
import { weddingApiFetch } from '@/weds/lib/apiClient';
import { buildWeddingAbsoluteUrl, copyTextSafe } from '@/weds/lib/routing';
import { SalonSelect } from '@/components/salon/shared/SalonSelect';
import { TahoeConfirmPopover } from '@/components/shared/TahoeConfirmPopover';
import { SalonNoticeToast } from '@/components/salon/shared/SalonConfirmPopover';
import {
  WEDDING_SLATE_INPUT_CLASS,
  WeddingTahoeToggle,
} from './WeddingFormControls';

interface HostPermissionSet {
  canOverrideCeremonies: boolean;
  canSendBroadcasts: boolean;
  canApproveThemes: boolean;
  canModerateMoments: boolean;
  canManageGuestRequests: boolean;
}

const DEFAULT_HOST_PERMS: HostPermissionSet = {
  canOverrideCeremonies: false,
  canSendBroadcasts: false,
  canApproveThemes: true,
  canModerateMoments: true,
  canManageGuestRequests: true,
};

export interface WeddingTeamHostsPanelProps {
  wedding: any;
  plannerUser: any;
  isAgencySuperAdmin: boolean;
  isLeadPlanner: boolean;
  isSetupReadOnly: boolean;
  onRequestLeadControl?: () => Promise<void> | void;
  onRefresh: () => Promise<void> | void;
}

export function WeddingTeamHostsPanel({
  wedding,
  plannerUser,
  isAgencySuperAdmin,
  isLeadPlanner,
  isSetupReadOnly,
  onRequestLeadControl,
  onRefresh,
}: WeddingTeamHostsPanelProps) {
  const weddingId = String(wedding?._id || '');

  const [hosts, setHosts] = useState<any[]>([]);
  const [hostPerms, setHostPerms] = useState<HostPermissionSet>({
    ...DEFAULT_HOST_PERMS,
    ...(wedding?.hostPermissions || {}),
  });
  const [teamAdmins, setTeamAdmins] = useState<any[]>([]);
  const [editRequests, setEditRequests] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [notice, setNotice] = useState<{
    id?: string;
    message: string;
    tone?: 'info' | 'success' | 'error';
  } | null>(null);

  // Lead partner edit fields
  const [leadName, setLeadName] = useState(String(wedding?.leadPartnerName || ''));
  const [leadPhone, setLeadPhone] = useState(
    String(wedding?.leadPartnerPhoneE164 || wedding?.leadPartnerPhone || '')
  );

  // Host invite inline fields
  const [hostName, setHostName] = useState('');
  const [hostPhone, setHostPhone] = useState('');
  const [hostEmail, setHostEmail] = useState('');
  const [hostSide, setHostSide] = useState<'bride' | 'groom' | 'both'>('both');
  const [editingHostId, setEditingHostId] = useState<string | null>(null);
  const [editHostName, setEditHostName] = useState('');
  const [editHostPhone, setEditHostPhone] = useState('');
  const [editHostEmail, setEditHostEmail] = useState('');
  const [editHostSide, setEditHostSide] = useState<'bride' | 'groom' | 'both'>('both');
  const [hostSideIsolation, setHostSideIsolation] = useState<boolean>(
    () => Boolean(wedding?.hostSideIsolation)
  );
  const [copiedHostId, setCopiedHostId] = useState<string | null>(null);
  const [revokeTarget, setRevokeTarget] = useState<{
    id: string;
    name: string;
    anchorEl: HTMLElement | null;
  } | null>(null);

  useEffect(() => {
    setLeadName(String(wedding?.leadPartnerName || ''));
    setLeadPhone(String(wedding?.leadPartnerPhoneE164 || wedding?.leadPartnerPhone || ''));
    setHostSideIsolation(Boolean(wedding?.hostSideIsolation));
    setHostPerms({
      ...DEFAULT_HOST_PERMS,
      ...(wedding?.hostPermissions || {}),
    });
  }, [
    wedding?._id,
    wedding?.leadPartnerName,
    wedding?.leadPartnerPhoneE164,
    wedding?.leadPartnerPhone,
    wedding?.hostPermissions,
    wedding?.hostSideIsolation,
  ]);

  const loadTeamAndHosts = useCallback(async () => {
    if (!weddingId) return;
    setLoading(true);
    try {
      const [hostsRes, teamRes] = await Promise.allSettled([
        weddingApiFetch(`/planner/weddings/${encodeURIComponent(weddingId)}/hosts`),
        weddingApiFetch('/planner/team'),
      ]);
      if (hostsRes.status === 'fulfilled') {
        setHosts(hostsRes.value.hosts || []);
        if (hostsRes.value.hostPermissions) {
          setHostPerms({ ...DEFAULT_HOST_PERMS, ...hostsRes.value.hostPermissions });
        }
      }
      if (teamRes.status === 'fulfilled') {
        setTeamAdmins(teamRes.value.admins || teamRes.value.members || []);
        setEditRequests(
          (teamRes.value.editRequests || []).filter(
            (r: any) => String(r.weddingId) === weddingId && r.status === 'pending'
          )
        );
      }
    } finally {
      setLoading(false);
    }
  }, [weddingId]);

  useEffect(() => {
    void loadTeamAndHosts();
  }, [loadTeamAndHosts]);

  const notify = (message: string, tone: 'info' | 'success' | 'error' = 'success') => {
    setNotice({ id: String(Date.now()), message, tone });
  };

  const handleSaveLeadPartner = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!weddingId) return;
    setBusyKey('lead');
    try {
      const cleanPhone = leadPhone.trim();
      await weddingApiFetch(`/planner/weddings/${encodeURIComponent(weddingId)}`, {
        method: 'PATCH',
        body: JSON.stringify({
          leadPartnerName: leadName.trim(),
          leadPartnerPhone: cleanPhone,
          leadPartnerPhoneE164: cleanPhone,
        }),
      });
      notify('Lead Planner assignment updated cleanly.');
      await Promise.all([loadTeamAndHosts(), onRefresh()]);
    } catch (err: any) {
      notify(err?.message || 'Unable to update Lead Planner', 'error');
    } finally {
      setBusyKey(null);
    }
  };

  const getAdminId = (adm: any) => String(adm?.userId || adm?._id || '');

  const handleAssignExistingPlanner = async (adminId: string) => {
    const matched = teamAdmins.find((a) => getAdminId(a) === adminId);
    if (!matched) return;
    const matchedPhone = String(matched.phoneE164 || '');
    setLeadName(String(matched.name || ''));
    setLeadPhone(matchedPhone);
    if (!weddingId) return;
    setBusyKey('lead-pick');
    try {
      await weddingApiFetch(`/planner/weddings/${encodeURIComponent(weddingId)}`, {
        method: 'PATCH',
        body: JSON.stringify({
          leadPartnerName: String(matched.name || ''),
          leadPartnerPhone: matchedPhone,
          leadPartnerPhoneE164: matchedPhone,
        }),
      });
      notify(`${matched.name} assigned as Lead Planner.`);
      await Promise.all([loadTeamAndHosts(), onRefresh()]);
    } catch (err: any) {
      notify(err?.message || 'Unable to assign Lead Planner', 'error');
    } finally {
      setBusyKey(null);
    }
  };

  const handleDelegateActingLead = async (targetUserId: string, targetName: string) => {
    if (!weddingId || !targetUserId) return;
    setBusyKey(`delegate-${targetUserId}`);
    try {
      await weddingApiFetch(`/planner/weddings/${encodeURIComponent(weddingId)}/delegate-lead`, {
        method: 'POST',
        body: JSON.stringify({ targetUserId }),
      });
      notify(`Acting Lead delegated to ${targetName}. Previous lead stays on as Co-Planner.`);
      await Promise.all([loadTeamAndHosts(), onRefresh()]);
    } catch (err: any) {
      notify(err?.message || 'Unable to delegate Acting Lead', 'error');
    } finally {
      setBusyKey(null);
    }
  };

  const handleResolveEditRequest = async (requestId: string, decision: 'approved' | 'declined') => {
    setBusyKey(`req-${requestId}`);
    try {
      await weddingApiFetch(`/planner/team/edit-requests/${encodeURIComponent(requestId)}/resolve`, {
        method: 'POST',
        body: JSON.stringify({ decision }),
      });
      notify(decision === 'approved' ? 'Lead control granted.' : 'Request declined.');
      await Promise.all([loadTeamAndHosts(), onRefresh()]);
    } catch (err: any) {
      notify(err?.message || 'Unable to resolve access request', 'error');
    } finally {
      setBusyKey(null);
    }
  };

  const handleToggleSideIsolation = async (nextVal: boolean) => {
    setHostSideIsolation(nextVal);
    if (!weddingId) return;
    setBusyKey('side-iso');
    try {
      await weddingApiFetch(`/planner/weddings/${encodeURIComponent(weddingId)}`, {
        method: 'PATCH',
        body: JSON.stringify({ hostSideIsolation: nextVal }),
      });
      notify(
        nextVal
          ? 'Side Isolation enabled: Bride & Groom parents now see only their side + Both.'
          : 'Shared Full View enabled: All hosts see the complete celebration.'
      );
      await onRefresh();
    } catch (err: any) {
      setHostSideIsolation(!nextVal);
      notify(err?.message || 'Failed to update Host side visibility', 'error');
    } finally {
      setBusyKey(null);
    }
  };

  const handleApplyHostIntake = async () => {
    if (!weddingId) return;
    setBusyKey('apply-intake');
    try {
      await weddingApiFetch(`/planner/weddings/${encodeURIComponent(weddingId)}/host-intake/apply`, {
        method: 'POST',
        body: JSON.stringify({}),
      });
      notify('Applied Family Kickoff Intake details to Wedding Setup.');
      await onRefresh();
    } catch (err: any) {
      notify(err?.message || 'Unable to apply Host Kickoff Intake', 'error');
    } finally {
      setBusyKey(null);
    }
  };

  const hostPortalUrl = wedding?.subdomainSlug
    ? buildWeddingAbsoluteUrl(String(wedding.subdomainSlug), 'host')
    : '';

  const handleToggleHostPerm = async (key: keyof HostPermissionSet, nextVal: boolean) => {
    const updated = { ...hostPerms, [key]: nextVal };
    setHostPerms(updated);
    if (!weddingId) return;
    setBusyKey(`perm-${key}`);
    try {
      await weddingApiFetch(`/planner/weddings/${encodeURIComponent(weddingId)}`, {
        method: 'PATCH',
        body: JSON.stringify({ hostPermissions: updated }),
      });
      notify('Family Host portal controls updated.');
      await onRefresh();
    } catch (err: any) {
      setHostPerms(hostPerms);
      notify(err?.message || 'Failed to update host controls', 'error');
    } finally {
      setBusyKey(null);
    }
  };

  const handleInviteHost = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!weddingId || !hostName.trim() || (!hostPhone.trim() && !hostEmail.trim())) {
      notify('Enter host name and WhatsApp phone or email.', 'error');
      return;
    }
    setBusyKey('invite-host');
    try {
      await weddingApiFetch(`/planner/weddings/${encodeURIComponent(weddingId)}/hosts/invite`, {
        method: 'POST',
        body: JSON.stringify({
          name: hostName.trim(),
          phone: hostPhone.trim() || undefined,
          email: hostEmail.trim() || undefined,
          hostSide,
        }),
      });
      setHostName('');
      setHostPhone('');
      setHostEmail('');
      setHostSide('both');
      notify('Family Host invited with OTP access.');
      await Promise.all([loadTeamAndHosts(), onRefresh()]);
    } catch (err: any) {
      notify(err?.message || 'Unable to invite host', 'error');
    } finally {
      setBusyKey(null);
    }
  };

  const handleSaveEditHost = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!weddingId || !editingHostId || !editHostName.trim()) return;
    setBusyKey(`edit-host-${editingHostId}`);
    try {
      await weddingApiFetch(
        `/planner/weddings/${encodeURIComponent(weddingId)}/hosts/${encodeURIComponent(editingHostId)}`,
        {
          method: 'PATCH',
          body: JSON.stringify({
            name: editHostName.trim(),
            phone: editHostPhone.trim(),
            email: editHostEmail.trim(),
            hostSide: editHostSide,
          }),
        }
      );
      setEditingHostId(null);
      notify('Authorized Host details updated.');
      await Promise.all([loadTeamAndHosts(), onRefresh()]);
    } catch (err: any) {
      notify(err?.message || 'Unable to update host', 'error');
    } finally {
      setBusyKey(null);
    }
  };

  const handleConfirmRevokeHost = async () => {
    if (!revokeTarget || !weddingId) return;
    setBusyKey(`revoke-${revokeTarget.id}`);
    try {
      await weddingApiFetch(
        `/planner/weddings/${encodeURIComponent(weddingId)}/hosts/${encodeURIComponent(revokeTarget.id)}`,
        { method: 'DELETE' }
      );
      setRevokeTarget(null);
      notify('Host access revoked immediately.');
      await Promise.all([loadTeamAndHosts(), onRefresh()]);
    } catch (err: any) {
      notify(err?.message || 'Unable to revoke host', 'error');
    } finally {
      setBusyKey(null);
    }
  };

  return (
    <div className="flex-1 min-h-0 overflow-y-auto scrollbar-none pb-28 lg:pb-6 space-y-4">
      {isSetupReadOnly && (
        <div className="rounded-2xl border border-amber-500/25 bg-amber-500/[0.08] dark:bg-amber-500/[0.11] px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs text-amber-900 dark:text-amber-200 leading-relaxed">
            <span className="font-semibold">Co-Planner View-Only Setup Mode.</span>{' '}
            Only the Agency Super Admin or delegated Lead Planner can modify team delegation, invite family hosts, or toggle Host controls.
          </div>
          {onRequestLeadControl && (
            <button
              type="button"
              onClick={() => void onRequestLeadControl()}
              className="h-8 px-3 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold cursor-pointer shrink-0"
            >
              Request Lead Control
            </button>
          )}
        </div>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        {/* Card 1: Lead Planner & Co-Planner Delegation */}
        <section className="rounded-2xl bg-white/95 dark:bg-[#14151a] border border-slate-200/80 dark:border-white/12 p-4 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-xl bg-teal-500/12 text-teal-700 dark:text-teal-300 flex items-center justify-center shrink-0">
                <Crown className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Lead Planner &amp; Delegation
                </h2>
                <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                  Assign who holds Lead Control on-ground and approve Co-Planner edit requests.
                </p>
              </div>
            </div>
            {isLeadPlanner && (
              <span className="px-2 py-0.5 rounded-lg bg-teal-500/12 text-teal-700 dark:text-teal-300 text-[10.5px] font-semibold shrink-0">
                {isAgencySuperAdmin ? 'Super Admin' : 'Lead Control'}
              </span>
            )}
          </div>

          {teamAdmins.length > 0 && (
            <div className="space-y-1.5">
              <label className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">
                Quick-Pick from Agency Planners
              </label>
              <SalonSelect
                disabled={isSetupReadOnly}
                value={String(wedding?.leadPartnerUserId || '')}
                onChange={(e) => {
                  if (!isSetupReadOnly && e.target.value) void handleAssignExistingPlanner(e.target.value);
                }}
                aria-label="Select agency planner as Lead Planner"
                className="w-full h-9 rounded-xl bg-white/82 dark:bg-[#17181b] border border-slate-200/85 dark:border-white/12 px-3 text-base md:text-xs text-slate-900 dark:text-white disabled:opacity-50"
              >
                <option value="">
                  {wedding?.leadPartnerName
                    ? `Current: ${wedding.leadPartnerName}`
                    : 'Choose an agency team member'}
                </option>
                {teamAdmins.map((adm) => {
                  const id = getAdminId(adm);
                  return (
                    <option key={id} value={id}>
                      {adm.name} · {adm.phoneE164 || adm.email || adm.agencyRole}
                    </option>
                  );
                })}
              </SalonSelect>
            </div>
          )}

          {teamAdmins.length > 0 && (
            <div className="space-y-1.5 pt-2 border-t border-slate-200/70 dark:border-white/[0.07]">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">
                  Agency Team &amp; Acting Lead Delegation ({teamAdmins.length})
                </span>
              </div>
              <div className="space-y-1.5">
                {teamAdmins.map((adm) => {
                  const admId = getAdminId(adm);
                  const perm = (adm.weddingPermissions || []).find(
                    (p: any) => String(p.weddingId) === weddingId
                  );
                  const isCurrentLead =
                    (wedding?.leadPartnerUserId && String(wedding.leadPartnerUserId) === admId) ||
                    perm?.weddingRole === 'lead_planner';
                  const roleLabel = isCurrentLead
                    ? 'Lead Planner'
                    : perm?.weddingRole === 'co_planner' || perm?.access === 'edit'
                    ? 'Co-Planner'
                    : perm?.weddingRole === 'coordinator' || perm?.access === 'view'
                    ? 'Coordinator'
                    : 'Unassigned';
                  const canDelegate = (isAgencySuperAdmin || isLeadPlanner) && !isCurrentLead && !isSetupReadOnly;
                  return (
                    <div
                      key={admId}
                      className="rounded-xl bg-slate-50/90 dark:bg-[#17181b] border border-slate-200/75 dark:border-white/10 px-3 py-2 flex flex-wrap items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-slate-900 dark:text-white flex items-center gap-1.5 flex-wrap">
                          <span>{adm.name}</span>
                          <span
                            className={`px-1.5 py-0.5 rounded-md text-[10px] font-semibold ${
                              isCurrentLead
                                ? 'bg-teal-500/15 text-teal-700 dark:text-teal-300'
                                : roleLabel === 'Co-Planner'
                                ? 'bg-teal-500/10 text-teal-800 dark:text-teal-200'
                                : 'bg-slate-200/80 dark:bg-white/10 text-slate-600 dark:text-zinc-300'
                            }`}
                          >
                            {roleLabel}
                          </span>
                        </div>
                        <div className="text-[11px] font-mono text-slate-500 dark:text-zinc-400">
                          {[adm.phoneE164, adm.email].filter(Boolean).join(' · ') || 'OTP Ready'}
                        </div>
                      </div>
                      {canDelegate && (
                        <button
                          type="button"
                          data-wedding-mutating="true"
                          disabled={busyKey === `delegate-${admId}`}
                          onClick={() => void handleDelegateActingLead(admId, String(adm.name || 'Planner'))}
                          className="tahoe-touch-target relative h-7 px-2.5 rounded-lg salon-tahoe-control-pill text-[11px] font-semibold text-teal-700 dark:text-teal-300 inline-flex items-center gap-1 cursor-pointer disabled:opacity-50 shrink-0"
                        >
                          {busyKey === `delegate-${admId}` ? (
                            <Loader2 className="w-3 h-3 animate-spin" />
                          ) : (
                            <Crown className="w-3 h-3" />
                          )}
                          <span>Delegate Acting Lead</span>
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          <form onSubmit={handleSaveLeadPartner} className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-zinc-300 mb-1">
                  Lead Planner Name
                </label>
                <input
                  type="text"
                  value={leadName}
                  onChange={(e) => setLeadName(e.target.value)}
                  placeholder="e.g. Riya Malhotra"
                  className={WEDDING_SLATE_INPUT_CLASS}
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-zinc-300 mb-1">
                  Lead WhatsApp Phone
                </label>
                <input
                  type="tel"
                  value={leadPhone}
                  onChange={(e) => setLeadPhone(e.target.value)}
                  placeholder="+919820011223"
                  className={`${WEDDING_SLATE_INPUT_CLASS} font-mono`}
                />
              </div>
            </div>
            <div className="flex items-center justify-between gap-2 pt-1">
              <span className="text-[11px] text-slate-500 dark:text-zinc-400">
                Current operator: <strong className="text-slate-700 dark:text-zinc-200">{plannerUser?.name || 'Planner'}</strong>
              </span>
              <button
                type="submit"
                disabled={busyKey === 'lead'}
                className="h-8 px-3.5 rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                {busyKey === 'lead' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <UserCheck className="w-3.5 h-3.5" />}
                <span>Save Lead Planner</span>
              </button>
            </div>
          </form>

          {editRequests.length > 0 && (
            <div className="pt-3 border-t border-slate-200/70 dark:border-white/[0.07] space-y-2">
              <p className="text-[11px] font-semibold text-amber-700 dark:text-amber-300 tabular-nums">
                Pending Lead Control Requests ({editRequests.length})
              </p>
              {editRequests.map((req) => (
                <div
                  key={String(req._id)}
                  className="rounded-xl bg-amber-50/75 dark:bg-amber-500/10 border border-amber-200/80 dark:border-amber-500/25 p-2.5 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                      {req.requesterName || 'Co-Planner'}
                    </div>
                    {(req.note || req.reason) && (
                      <div className="text-[11px] text-slate-600 dark:text-zinc-300 whitespace-normal break-words">
                        {req.note || req.reason}
                      </div>
                    )}
                  </div>
                  {isAgencySuperAdmin && (
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        data-wedding-mutating="true"
                        disabled={busyKey === `req-${req._id}`}
                        onClick={() => void handleResolveEditRequest(String(req._id), 'declined')}
                        className="tahoe-touch-target relative h-7 px-2.5 rounded-lg salon-tahoe-control-pill text-[11px] font-semibold text-slate-700 dark:text-zinc-200 cursor-pointer"
                      >
                        Decline
                      </button>
                      <button
                        type="button"
                        data-wedding-mutating="true"
                        disabled={busyKey === `req-${req._id}`}
                        onClick={() => void handleResolveEditRequest(String(req._id), 'approved')}
                        className="tahoe-touch-target relative h-7 px-2.5 rounded-lg bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-700 text-white text-[11px] font-semibold cursor-pointer"
                      >
                        Approve
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Card 2: Host Portal Boundaries & Family Host Invites */}
        <section className="rounded-2xl bg-white/95 dark:bg-[#14151a] border border-slate-200/80 dark:border-white/12 p-4 space-y-4">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-slate-900/6 dark:bg-white/10 text-slate-800 dark:text-zinc-200 flex items-center justify-center shrink-0">
              <ShieldCheck className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                Host Portal Permissions &amp; Family Hosts
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                Control what Bride &amp; Groom parents can approve directly without exposing planner admin sheets.
              </p>
            </div>
          </div>

          {wedding?.hostIntake?.status === 'submitted' && (
            <div className="rounded-xl bg-teal-50/90 dark:bg-teal-950/35 border border-teal-200/80 dark:border-teal-500/30 p-3 flex flex-wrap items-center justify-between gap-2.5">
              <div className="min-w-0 space-y-0.5">
                <div className="text-xs font-semibold text-teal-950 dark:text-teal-200 inline-flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Family Kickoff Intake Submitted</span>
                </div>
                <p className="text-[11px] text-teal-800 dark:text-teal-300">
                  {wedding.hostIntake.submittedByName || 'Family Host'} shared parent spellings, crest, or gift notes.
                </p>
              </div>
              <button
                type="button"
                data-wedding-mutating="true"
                disabled={busyKey === 'apply-intake'}
                onClick={() => void handleApplyHostIntake()}
                className="h-7.5 px-3 rounded-lg bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-700 text-white text-[11px] font-semibold cursor-pointer shrink-0 disabled:opacity-50"
              >
                {busyKey === 'apply-intake' ? 'Applying' : 'Apply to Setup'}
              </button>
            </div>
          )}

          <div className="space-y-2">
            <WeddingTahoeToggle
              compact
              checked={hostSideIsolation}
              onChange={(v) => void handleToggleSideIsolation(v)}
              label="Isolate Bride & Groom Side Visibility"
              description="Off by default (Shared Full View). Turn on so Bride parents see Bride+Both lists/rooms and Groom parents see Groom+Both."
            />
            <WeddingTahoeToggle
              compact
              checked={hostPerms.canApproveThemes}
              onChange={(v) => void handleToggleHostPerm('canApproveThemes', v)}
              label="Approve Invite Proof & E-Sign"
              description="Allow parents to confirm theme & stationery proof"
            />
            <WeddingTahoeToggle
              compact
              checked={hostPerms.canManageGuestRequests}
              onChange={(v) => void handleToggleHostPerm('canManageGuestRequests', v)}
              label="Suggest New Families (+1)"
              description="Submit family additions into Planner tier review"
            />
            <WeddingTahoeToggle
              compact
              checked={hostPerms.canModerateMoments}
              onChange={(v) => void handleToggleHostPerm('canModerateMoments', v)}
              label="Moderate Moments & Blessings"
              description="Hide inappropriate guest feed posts cleanly"
            />
            <WeddingTahoeToggle
              compact
              checked={hostPerms.canOverrideCeremonies}
              onChange={(v) => void handleToggleHostPerm('canOverrideCeremonies', v)}
              label="Emergency Delay / Rain Plan Notice"
              description="Trigger quick delay alerts with Planner sync"
            />
            <WeddingTahoeToggle
              compact
              checked={hostPerms.canSendBroadcasts}
              onChange={(v) => void handleToggleHostPerm('canSendBroadcasts', v)}
              label="Send WhatsApp Broadcasts & Reminders"
              description="Off by default. Turn on only if parents should be allowed to trigger WhatsApp broadcasts directly."
            />
          </div>

          <div className="pt-3 border-t border-slate-200/70 dark:border-white/[0.07] space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-800 dark:text-zinc-100 inline-flex items-center gap-1.5">
                <Users className="w-3.5 h-3.5 text-teal-600" />
                <span>Authorized Family Hosts ({hosts.length})</span>
              </span>
              {loading && <Loader2 className="w-3.5 h-3.5 animate-spin text-slate-400" />}
            </div>

            {hosts.length > 0 ? (
              <div className="space-y-1.5">
                {hosts.map((h) => (
                  <div
                    key={String(h._id)}
                    className="rounded-xl bg-slate-50/90 dark:bg-[#17181b] border border-slate-200/75 dark:border-white/10 px-3 py-2 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-slate-900 dark:text-white inline-flex items-center gap-1.5 flex-wrap">
                          <span>{h.name}</span>
                          {h.hostSide && (
                            <span className="px-1.5 py-0.5 rounded-md bg-slate-200/80 dark:bg-white/10 text-slate-700 dark:text-zinc-200 text-[10px] font-semibold">
                              {h.hostSide === 'bride'
                                ? 'Bride Side'
                                : h.hostSide === 'groom'
                                ? 'Groom Side'
                                : 'Both Sides'}
                            </span>
                          )}
                          {h.lastLoginAt && <CheckCircle2 className="w-3 h-3 text-teal-600 shrink-0" />}
                        </div>
                        <div className="text-[11px] font-mono text-slate-500 dark:text-zinc-400">
                          {[h.phoneE164, h.email].filter(Boolean).join(' · ')}
                        </div>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        {hostPortalUrl && (
                          <>
                            <button
                              type="button"
                              onClick={async () => {
                                await copyTextSafe(hostPortalUrl);
                                setCopiedHostId(String(h._id));
                                setTimeout(() => setCopiedHostId((p) => (p === String(h._id) ? null : p)), 1800);
                              }}
                              aria-label={`Copy Host Lounge link for ${h.name}`}
                              data-tahoe-tooltip="Copy Host Link"
                              className="tahoe-touch-target relative w-7 h-7 rounded-lg hover:bg-slate-200/70 dark:hover:bg-white/10 text-slate-500 hover:text-teal-700 dark:hover:text-teal-300 flex items-center justify-center cursor-pointer"
                            >
                              {copiedHostId === String(h._id) ? (
                                <Check className="w-3.5 h-3.5 text-emerald-600" />
                              ) : (
                                <Copy className="w-3.5 h-3.5" />
                              )}
                            </button>
                            {String(h.phoneE164 || '').replace(/\D/g, '').length > 0 && (
                              <a
                                href={`https://wa.me/${String(h.phoneE164 || '').replace(/\D/g, '')}?text=${encodeURIComponent(
                                  `Namaste ${h.name} ji! Here is your Family Host Lounge link for ${wedding?.title || 'the wedding'}: ${hostPortalUrl}`
                                )}`}
                                target="_blank"
                                rel="noreferrer"
                                aria-label={`WhatsApp Host link to ${h.name}`}
                                data-tahoe-tooltip="Send on WhatsApp"
                                className="tahoe-touch-target relative w-7 h-7 rounded-lg hover:bg-emerald-50 dark:hover:bg-emerald-500/15 text-emerald-600 flex items-center justify-center"
                              >
                                <MessageCircle className="w-3.5 h-3.5" />
                              </a>
                            )}
                          </>
                        )}
                        <button
                          type="button"
                          data-wedding-mutating="true"
                          onClick={() => {
                            if (editingHostId === String(h._id)) {
                              setEditingHostId(null);
                            } else {
                              setEditingHostId(String(h._id));
                              setEditHostName(String(h.name || ''));
                              setEditHostPhone(String(h.phoneE164 || ''));
                              setEditHostEmail(String(h.email || ''));
                              setEditHostSide(
                                h.hostSide === 'bride' || h.hostSide === 'groom' ? h.hostSide : 'both'
                              );
                            }
                          }}
                          aria-label={`Edit ${h.name}`}
                          data-tahoe-tooltip="Edit Host"
                          className="tahoe-touch-target relative w-7 h-7 rounded-lg hover:bg-slate-200/70 dark:hover:bg-white/10 text-slate-500 hover:text-teal-700 dark:hover:text-teal-300 flex items-center justify-center cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          data-wedding-mutating="true"
                          onClick={(e) =>
                            setRevokeTarget({
                              id: String(h._id),
                              name: String(h.name || 'Host'),
                              anchorEl: e.currentTarget,
                            })
                          }
                          aria-label={`Revoke ${h.name}`}
                          data-tahoe-tooltip="Revoke Host Access"
                          className="tahoe-touch-target relative w-7 h-7 rounded-lg hover:bg-rose-50 dark:hover:bg-rose-500/15 text-slate-500 hover:text-rose-600 flex items-center justify-center cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    {editingHostId === String(h._id) && (
                      <form
                        onSubmit={handleSaveEditHost}
                        className="pt-2 border-t border-slate-200/70 dark:border-white/10 grid grid-cols-1 sm:grid-cols-2 gap-2"
                      >
                        <input
                          type="text"
                          required
                          value={editHostName}
                          onChange={(e) => setEditHostName(e.target.value)}
                          placeholder="Host Name"
                          className={WEDDING_SLATE_INPUT_CLASS}
                        />
                        <input
                          type="tel"
                          value={editHostPhone}
                          onChange={(e) => setEditHostPhone(e.target.value)}
                          placeholder="WhatsApp Phone"
                          className={`${WEDDING_SLATE_INPUT_CLASS} font-mono tabular-nums`}
                        />
                        <input
                          type="email"
                          value={editHostEmail}
                          onChange={(e) => setEditHostEmail(e.target.value)}
                          placeholder="Email (optional)"
                          className={WEDDING_SLATE_INPUT_CLASS}
                        />
                        <SalonSelect
                          aria-label="Edit Host Side"
                          value={editHostSide}
                          onChange={(e) => setEditHostSide(e.target.value as 'bride' | 'groom' | 'both')}
                          className="h-9 rounded-xl bg-white/82 dark:bg-[#14151a] border border-slate-200/85 dark:border-white/12 px-2.5 text-base md:text-xs text-slate-900 dark:text-white"
                        >
                          <option value="both">Both Families</option>
                          <option value="bride">Bride Side</option>
                          <option value="groom">Groom Side</option>
                        </SalonSelect>
                        <div className="sm:col-span-2 flex justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => setEditingHostId(null)}
                            className="h-8 px-3 rounded-xl salon-tahoe-control-pill text-xs font-semibold text-slate-700 dark:text-zinc-200 cursor-pointer"
                          >
                            Cancel
                          </button>
                          <button
                            type="submit"
                            disabled={busyKey === `edit-host-${h._id}`}
                            className="h-8 px-3 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                          >
                            {busyKey === `edit-host-${h._id}` ? 'Saving' : 'Save Host'}
                          </button>
                        </div>
                      </form>
                    )}
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                No Family Hosts added yet. Invite parents below for instant Host Lounge OTP access.
              </p>
            )}

            <form onSubmit={handleInviteHost} className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
              <label className="flex flex-col gap-1">
                <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">Parent / Host Name</span>
                <input
                  type="text"
                  required
                  value={hostName}
                  onChange={(e) => setHostName(e.target.value)}
                  placeholder="e.g. Rajesh Sharma"
                  className={WEDDING_SLATE_INPUT_CLASS}
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">WhatsApp Phone</span>
                <div className="relative">
                  <Phone className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="tel"
                    value={hostPhone}
                    onChange={(e) => setHostPhone(e.target.value)}
                    placeholder="+91 98201 00001"
                    className={`${WEDDING_SLATE_INPUT_CLASS} pl-8 font-mono tabular-nums`}
                  />
                </div>
              </label>
              <label className="flex flex-col gap-1">
                <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">Email (Optional)</span>
                <input
                  type="email"
                  value={hostEmail}
                  onChange={(e) => setHostEmail(e.target.value)}
                  placeholder="host@family.in"
                  className={WEDDING_SLATE_INPUT_CLASS}
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">Family Side</span>
                <SalonSelect
                  aria-label="Family Side"
                  value={hostSide}
                  onChange={(e) => setHostSide(e.target.value as 'bride' | 'groom' | 'both')}
                  className="h-9 rounded-xl bg-white/82 dark:bg-[#17181b] border border-slate-200/85 dark:border-white/12 px-2.5 text-base md:text-xs text-slate-900 dark:text-white"
                >
                  <option value="both">Both Families</option>
                  <option value="bride">Bride Side</option>
                  <option value="groom">Groom Side</option>
                </SalonSelect>
              </label>
              <div className="sm:col-span-2 flex justify-end pt-0.5">
                <button
                  type="submit"
                  disabled={busyKey === 'invite-host'}
                  className="h-9 px-4 rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-700 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  {busyKey === 'invite-host' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <UserPlus className="w-3.5 h-3.5" />}
                  <span>Invite Host</span>
                </button>
              </div>
            </form>
          </div>
        </section>
      </div>

      <TahoeConfirmPopover
        open={Boolean(revokeTarget)}
        title={`Revoke access for ${revokeTarget?.name || 'Host'}?`}
        description="Active Host Lounge sessions will end immediately. You can re-invite them anytime."
        confirmLabel="Revoke Access"
        tone="danger"
        isBusy={Boolean(revokeTarget && busyKey === `revoke-${revokeTarget.id}`)}
        anchorEl={revokeTarget?.anchorEl}
        onConfirm={() => void handleConfirmRevokeHost()}
        onCancel={() => setRevokeTarget(null)}
      />

      <SalonNoticeToast notice={notice} onDismiss={() => setNotice(null)} />
    </div>
  );
}
