'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Info,
  Phone,
  Plus,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Trash2,
  Users,
} from 'lucide-react';
import { apiClient } from '@/lib/api';
import type { Tenant } from '@/types';
import { SalonSelect } from '@/components/salon/shared/SalonSelect';
import { SalonSegmentedControl } from '@/components/salon/shared/SalonSegmentedControl';
import { TahoeSwitch } from '@/components/shared/TahoeSwitch';

export interface ChannelItem {
  channelId: string;
  label: string;
  displayPhoneNumber: string;
  phoneNumberId: string;
  wabaId?: string;
  connectionMode?: 'cloud_api' | 'coex';
  assignedAgentId?: string | null;
  throughputMps?: number;
  coexStatus?: 'active' | 'pending_qr' | 'disconnected';
  qualityRating?: 'GREEN' | 'YELLOW' | 'RED';
  isDefault?: boolean;
}

export interface AgentDirectoryItem {
  id: string;
  _id?: string;
  name: string;
  email: string;
  role: 'SUPER_ADMIN' | 'TENANT_ADMIN' | 'AGENT' | 'VIEWER';
  assignedChannelId?: string | null;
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

export interface RoutingVisibilitySettingsSlice {
  multiNumberEnabled?: boolean;
  leadAssignmentEnabled?: boolean;
  chatVisibilityMode?: 'all_team' | 'assigned_and_collaborating' | 'assigned_and_unassigned' | 'channel_only';
  autoAssignPolicy: 'round_robin' | 'manual' | 'skill_based';
  roundRobinOnlineOnly?: boolean;
}

export interface TeamRoutingChannelsCardProps {
  tenant: Tenant | null;
  settings: RoutingVisibilitySettingsSlice;
  onUpdateSettings: (patch: Partial<RoutingVisibilitySettingsSlice>) => void;
  onSaveSettings: (patch: Record<string, unknown>, successMessage: string) => Promise<boolean>;
  saving: boolean;
}

const FIELD_CLASS =
  'w-full px-3 py-2 rounded-xl border border-slate-200/80 dark:border-white/[0.10] bg-white/82 dark:bg-white/[0.06] text-xs text-slate-900 dark:text-zinc-100 placeholder:text-slate-400 dark:placeholder:text-zinc-500 focus:outline-none focus:border-slate-400/70 dark:focus:border-white/25 focus:ring-1 focus:ring-slate-400/40';

export function TeamRoutingChannelsCard({
  tenant,
  settings,
  onUpdateSettings,
  onSaveSettings,
  saving,
}: TeamRoutingChannelsCardProps) {
  const [channels, setChannels] = useState<ChannelItem[]>([]);
  const [agents, setAgents] = useState<AgentDirectoryItem[]>([]);
  const [currentUserRole, setCurrentUserRole] = useState<string>('TENANT_ADMIN');
  const [maxWhatsAppNumbers, setMaxWhatsAppNumbers] = useState<number>(1);
  const [metaAppId, setMetaAppId] = useState<string | null>(null);
  const [metaConfigId, setMetaConfigId] = useState<string | null>(null);
  const [loadingHub, setLoadingHub] = useState(false);
  const [channelNotice, setChannelNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Inline Add Number panel
  const [showAddForm, setShowAddForm] = useState(false);
  const [addMode, setAddMode] = useState<'cloud_api' | 'coex'>('cloud_api');
  const [newLabel, setNewLabel] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [newPhoneNumberId, setNewPhoneNumberId] = useState('');
  const [newWabaId, setNewWabaId] = useState('');
  const [newAccessToken, setNewAccessToken] = useState('');
  const [newAssignedAgentId, setNewAssignedAgentId] = useState('');
  const [submittingChannel, setSubmittingChannel] = useState(false);
  const [launchingEmbeddedSignup, setLaunchingEmbeddedSignup] = useState(false);

  const isWorkspaceAdmin = currentUserRole === 'SUPER_ADMIN' || currentUserRole === 'TENANT_ADMIN';
  const multiNumberOn = Boolean(settings.multiNumberEnabled) || channels.length > 1;
  const leadAssignmentOn = Boolean(settings.leadAssignmentEnabled);

  const loadChannelsAndAgents = useCallback(async () => {
    if (!tenant?.id) return;
    setLoadingHub(true);
    try {
      const [chRes, agRes, meRes] = await Promise.all([
        apiClient<{
          channels?: ChannelItem[];
          maxWhatsAppNumbers?: number;
          metaAppId?: string | null;
          metaConfigId?: string | null;
        }>('/api/channels').catch((): {
          channels?: ChannelItem[];
          maxWhatsAppNumbers?: number;
          metaAppId?: string | null;
          metaConfigId?: string | null;
        } => ({ channels: [] })),
        apiClient<{ agents?: AgentDirectoryItem[] }>('/api/agents').catch(() => ({ agents: [] })),
        apiClient<{ user?: { role?: string } }>('/api/agents/me').catch(() => ({ user: null })),
      ]);
      setChannels(chRes.channels || []);
      if (typeof chRes.maxWhatsAppNumbers === 'number') {
        setMaxWhatsAppNumbers(Math.max(1, chRes.maxWhatsAppNumbers));
      }
      setMetaAppId(chRes.metaAppId || null);
      setMetaConfigId(chRes.metaConfigId || null);
      setAgents(agRes.agents || []);
      if (meRes?.user?.role) {
        setCurrentUserRole(meRes.user.role);
      }
    } finally {
      setLoadingHub(false);
    }
  }, [tenant?.id]);

  useEffect(() => {
    loadChannelsAndAgents();
  }, [loadChannelsAndAgents]);

  const notifyMetadataUpdated = () => {
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new Event('tharo:metadata_updated'));
    }
  };

  const handleToggleMultiNumber = async (next: boolean) => {
    const prev = settings.multiNumberEnabled;
    onUpdateSettings({ multiNumberEnabled: next });
    const ok = await onSaveSettings(
      { settings: { multiNumberEnabled: next } },
      next ? 'Multi-Number & CoEx mode enabled' : 'Multi-Number controls hidden'
    );
    if (!ok) {
      onUpdateSettings({ multiNumberEnabled: prev });
    }
  };

  const handleToggleLeadAssignment = async (next: boolean) => {
    const prev = settings.leadAssignmentEnabled;
    onUpdateSettings({ leadAssignmentEnabled: next });
    const ok = await onSaveSettings(
      { settings: { leadAssignmentEnabled: next } },
      next ? 'Lead Assignment & Collaborators enabled' : 'Shared inbox mode restored'
    );
    if (!ok) {
      onUpdateSettings({ leadAssignmentEnabled: prev });
    }
  };

  const handleBindAgentToChannel = async (channelId: string, agentId: string) => {
    setBusyId(channelId);
    setChannelNotice(null);
    try {
      await apiClient(`/api/channels/${encodeURIComponent(channelId)}`, {
        method: 'PATCH',
        body: JSON.stringify({ assignedAgentId: agentId || null }),
      });
      await loadChannelsAndAgents();
      notifyMetadataUpdated();
      setChannelNotice({ type: 'success', text: 'Channel advisor binding updated' });
    } catch (err: any) {
      setChannelNotice({ type: 'error', text: err?.message || 'Failed to update channel binding' });
    } finally {
      setBusyId(null);
    }
  };

  const handleSetDefaultChannel = async (channelId: string) => {
    setBusyId(channelId);
    setChannelNotice(null);
    try {
      await apiClient(`/api/channels/${encodeURIComponent(channelId)}`, {
        method: 'PATCH',
        body: JSON.stringify({ isDefault: true }),
      });
      await loadChannelsAndAgents();
      notifyMetadataUpdated();
      setChannelNotice({ type: 'success', text: 'Default business number updated' });
    } catch (err: any) {
      setChannelNotice({ type: 'error', text: err?.message || 'Could not change default channel' });
    } finally {
      setBusyId(null);
    }
  };

  const handleRemoveChannel = async (channelId: string) => {
    setBusyId(channelId);
    setChannelNotice(null);
    try {
      await apiClient(`/api/channels/${encodeURIComponent(channelId)}`, { method: 'DELETE' });
      setConfirmDeleteId(null);
      await loadChannelsAndAgents();
      notifyMetadataUpdated();
      setChannelNotice({ type: 'success', text: 'Secondary number disconnected' });
    } catch (err: any) {
      setChannelNotice({ type: 'error', text: err?.message || 'Unable to remove channel' });
    } finally {
      setBusyId(null);
    }
  };

  const handleLaunchMetaEmbeddedSignup = async () => {
    if (!newLabel.trim()) {
      setChannelNotice({ type: 'error', text: 'Enter a Line Label before launching Meta Embedded Signup' });
      return;
    }
    if (!metaAppId || !metaConfigId) {
      setChannelNotice({
        type: 'error',
        text: 'Set META_APP_ID, META_APP_SECRET, and META_EMBEDDED_SIGNUP_CONFIG_ID in Kernel OS env to launch 1-click Meta QR signup, or enter your Phone Number ID below',
      });
      return;
    }
    if (typeof window === 'undefined') return;
    setLaunchingEmbeddedSignup(true);
    setChannelNotice(null);
    try {
      if (!(window as any).FB) {
        await new Promise<void>((resolve, reject) => {
          const script = document.createElement('script');
          script.src = 'https://connect.facebook.net/en_US/sdk.js';
          script.async = true;
          script.defer = true;
          script.onload = () => resolve();
          script.onerror = () => reject(new Error('Failed to load Facebook SDK'));
          document.body.appendChild(script);
        });
      }
      const FB = (window as any).FB;
      FB.init({ appId: metaAppId, autoLogAppEvents: true, xfbml: true, version: 'v22.0' });

      const authCode = await new Promise<string>((resolve, reject) => {
        FB.login(
          (response: any) => {
            if (response?.authResponse?.code) {
              resolve(String(response.authResponse.code));
            } else {
              reject(new Error('Meta Embedded Signup was cancelled or no authorization code was returned'));
            }
          },
          {
            config_id: metaConfigId,
            response_type: 'code',
            override_default_response_type: true,
            extras: {
              setup: {},
              sessionInfoVersion: '3',
              ...(addMode === 'coex' ? { featureType: 'whatsapp_business_app_onboarding' } : {}),
            },
          }
        );
      });

      await apiClient('/api/channels/embedded-signup', {
        method: 'POST',
        body: JSON.stringify({
          code: authCode,
          label: newLabel.trim(),
          mode: addMode,
          assignedAgentId: newAssignedAgentId || undefined,
        }),
      });
      setNewLabel('');
      setNewAssignedAgentId('');
      setShowAddForm(false);
      onUpdateSettings({ multiNumberEnabled: true });
      await loadChannelsAndAgents();
      notifyMetadataUpdated();
      setChannelNotice({
        type: 'success',
        text:
          addMode === 'coex'
            ? 'WhatsApp Business App (CoEx) number linked via Meta Embedded Signup with 15/s cap'
            : 'Cloud API number linked via Meta Embedded Signup',
      });
    } catch (err: any) {
      setChannelNotice({ type: 'error', text: err?.message || 'Meta Embedded Signup failed' });
    } finally {
      setLaunchingEmbeddedSignup(false);
    }
  };

  const handleAddChannel = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newLabel.trim() || !newPhone.trim() || !newPhoneNumberId.trim()) {
      setChannelNotice({ type: 'error', text: 'Enter line label, phone number, and Meta Phone Number ID' });
      return;
    }
    if (newPhone.replace(/\D/g, '').length < 7) {
      setChannelNotice({ type: 'error', text: 'Enter a valid WhatsApp phone number with country code' });
      return;
    }
    setSubmittingChannel(true);
    setChannelNotice(null);
    try {
      await apiClient('/api/channels/manual', {
        method: 'POST',
        body: JSON.stringify({
          label: newLabel.trim(),
          displayPhoneNumber: newPhone.trim(),
          phoneNumberId: newPhoneNumberId.trim(),
          wabaId: newWabaId.trim() || undefined,
          accessToken: newAccessToken.trim() || undefined,
          connectionMode: addMode,
          assignedAgentId: newAssignedAgentId || undefined,
        }),
      });
      setNewLabel('');
      setNewPhone('');
      setNewPhoneNumberId('');
      setNewWabaId('');
      setNewAccessToken('');
      setNewAssignedAgentId('');
      setShowAddForm(false);
      onUpdateSettings({ multiNumberEnabled: true });
      await loadChannelsAndAgents();
      notifyMetadataUpdated();
      setChannelNotice({
        type: 'success',
        text:
          addMode === 'coex'
            ? 'WhatsApp Business App (CoEx) number linked with 15/s throughput protection'
            : 'Dedicated Cloud API number added',
      });
    } catch (err: any) {
      setChannelNotice({ type: 'error', text: err?.message || 'Failed to add WhatsApp channel' });
    } finally {
      setSubmittingChannel(false);
    }
  };

  const handleUpdateAgentVisibility = async (agentId: string, overrideVal: string) => {
    setBusyId(agentId);
    try {
      await apiClient(`/api/agents/${encodeURIComponent(agentId)}/routing`, {
        method: 'PATCH',
        body: JSON.stringify({ chatVisibilityOverride: overrideVal }),
      });
      await loadChannelsAndAgents();
      notifyMetadataUpdated();
    } catch (err: any) {
      setChannelNotice({ type: 'error', text: err?.message || 'Failed to update member visibility' });
    } finally {
      setBusyId(null);
    }
  };

  const nonAdminStaff = agents.filter((a) => a.role === 'AGENT' || a.role === 'VIEWER');

  return (
    <div className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-[#14151a] border border-slate-200/80 dark:border-white/[0.08] shadow-2xs space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h4 className="font-extrabold text-sm text-slate-900 dark:text-white flex items-center gap-2">
            <Users className="w-4 h-4 text-[#008069] dark:text-teal-400" />
            Team Routing, Chat Visibility &amp; Multi-Number CoEx
          </h4>
          <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
            Keep a calm single shared inbox for small teams, or turn on Multi-Number CoEx, Lead Assignment, and scoped staff visibility as you scale
          </p>
        </div>
      </div>

      {!isWorkspaceAdmin && (
        <div className="px-3 py-2 rounded-xl text-xs font-medium bg-amber-50/80 dark:bg-amber-500/10 border border-amber-200/80 dark:border-amber-400/20 text-amber-900 dark:text-amber-200">
          Workspace Admin permission required to modify routing switches, visibility rules, or connected numbers
        </div>
      )}

      {channelNotice && (
        <div
          className={`px-3 py-2 rounded-xl text-xs font-medium border ${
            channelNotice.type === 'success'
              ? 'bg-emerald-50 dark:bg-emerald-500/10 border-emerald-200 dark:border-emerald-500/25 text-emerald-800 dark:text-emerald-200'
              : 'bg-rose-50 dark:bg-rose-500/10 border-rose-200 dark:border-rose-500/25 text-rose-700 dark:text-rose-200'
          }`}
        >
          {channelNotice.text}
        </div>
      )}

      {/* Opt-In Modular Switches */}
      <div className="rounded-xl border border-slate-200/75 dark:border-white/[0.08] divide-y divide-slate-200/70 dark:divide-white/[0.08] bg-slate-50/60 dark:bg-white/[0.03]">
        <div className="p-3.5 flex items-center justify-between gap-4">
          <div>
            <div className="text-xs font-semibold text-slate-900 dark:text-zinc-100">
              Enable Multi-Number &amp; CoEx Channels
            </div>
            <p className="text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5">
              Connect multiple Cloud API lines or advisor WhatsApp Business App CoEx SIMs — leave OFF to hide sender pickers on single-number workspaces
            </p>
          </div>
          <TahoeSwitch
            checked={multiNumberOn}
            onChange={handleToggleMultiNumber}
            disabled={!isWorkspaceAdmin || saving}
            label="Enable Multi-Number & CoEx Channels"
            size="regular"
          />
        </div>

        <div className="p-3.5 flex items-center justify-between gap-4">
          <div>
            <div className="text-xs font-semibold text-slate-900 dark:text-zinc-100">
              Enable Lead Assignment &amp; Collaborators
            </div>
            <p className="text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5">
              Show owner assignment pill, collaborator checklists, and Mine / Unassigned filters in Chats and Contacts — leave OFF for a shared front-desk inbox
            </p>
          </div>
          <TahoeSwitch
            checked={leadAssignmentOn}
            onChange={handleToggleLeadAssignment}
            disabled={!isWorkspaceAdmin || saving}
            label="Enable Lead Assignment & Collaborators"
            size="regular"
          />
        </div>
      </div>

      {/* Auto-Assignment Policy (shown when Lead Assignment is ON) */}
      {leadAssignmentOn && (
        <div className="p-3.5 rounded-xl bg-slate-50/75 dark:bg-white/[0.03] border border-slate-200/75 dark:border-white/[0.08] space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
            <div>
              <label className="block text-[11px] font-semibold text-slate-700 dark:text-zinc-300 mb-1">
                Inbound Auto-Assign Policy
              </label>
              <SalonSelect
                aria-label="Inbound Auto-Assign Policy"
                value={settings.autoAssignPolicy || 'round_robin'}
                onValueChange={(val) =>
                  onUpdateSettings({ autoAssignPolicy: val as 'round_robin' | 'manual' | 'skill_based' })
                }
                disabled={!isWorkspaceAdmin || saving}
                className={FIELD_CLASS}
              >
                <option value="round_robin">Round-Robin Across Active Advisors</option>
                <option value="skill_based">Skill &amp; Queue Match (Lowest Active Load)</option>
                <option value="manual">Manual Assignment Only (Unassigned Pool)</option>
              </SalonSelect>
            </div>
            <div className="flex items-center justify-between gap-3 pt-2 sm:pt-4">
              <div>
                <div className="text-xs font-semibold text-slate-800 dark:text-zinc-200">
                  Online Agents Only
                </div>
                <div className="text-[11px] text-slate-500 dark:text-zinc-400">
                  Skip offline staff during round-robin routing
                </div>
              </div>
              <TahoeSwitch
                checked={Boolean(settings.roundRobinOnlineOnly)}
                onChange={(next) => onUpdateSettings({ roundRobinOnlineOnly: next })}
                disabled={!isWorkspaceAdmin || saving}
                label="Online Agents Only"
                size="regular"
              />
            </div>
          </div>
        </div>
      )}

      {/* Staff Chat Visibility Scope */}
      <div className="p-3.5 rounded-xl bg-slate-50/75 dark:bg-white/[0.03] border border-slate-200/75 dark:border-white/[0.08] space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex-1">
            <label className="block text-xs font-semibold text-slate-800 dark:text-zinc-100">
              Staff Chat Visibility Scope
            </label>
            <p className="text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5 flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
              <span>
                Super Admin &amp; Workspace Admin always see 100% of workspace chats regardless of this setting
              </span>
            </p>
          </div>
          <div className="sm:w-72">
            <SalonSelect
              aria-label="Staff Chat Visibility Scope"
              value={settings.chatVisibilityMode || 'all_team'}
              onValueChange={(val) =>
                onUpdateSettings({
                  chatVisibilityMode: val as RoutingVisibilitySettingsSlice['chatVisibilityMode'],
                })
              }
              disabled={!isWorkspaceAdmin || saving}
              className={FIELD_CLASS}
            >
              <option value="all_team">All Team Chats (Shared Workspace)</option>
              <option value="assigned_and_collaborating">Only Assigned &amp; Collaborating Chats</option>
              <option value="assigned_and_unassigned">My Chats + Collaborating + Unassigned Pool</option>
              <option value="channel_only">Bound WhatsApp Number / CoEx Only</option>
            </SalonSelect>
          </div>
        </div>

        {nonAdminStaff.length > 0 && (
          <div className="pt-2 border-t border-slate-200/70 dark:border-white/[0.08] space-y-2">
            <div className="text-[11px] font-semibold text-slate-600 dark:text-zinc-400 tabular-nums">
              Per-Staff Visibility Override ({nonAdminStaff.length})
            </div>
            <div className="space-y-1.5 max-h-44 overflow-y-auto pr-1">
              {nonAdminStaff.map((member) => (
                <div
                  key={member.id}
                  className="flex items-center justify-between gap-3 px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#14151a] border border-slate-200/70 dark:border-white/[0.08]"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-slate-800 dark:text-zinc-100 whitespace-normal break-words leading-snug">
                      {member.name}
                    </div>
                    <div className="text-[10.5px] text-slate-500 dark:text-zinc-400 whitespace-normal break-words leading-snug">
                      {member.role} · {member.email}
                    </div>
                  </div>
                  <div className="w-48 shrink-0">
                    <SalonSelect
                      aria-label={`Visibility override for ${member.name}`}
                      value={member.chatVisibilityOverride || 'inherit'}
                      onValueChange={(val) => handleUpdateAgentVisibility(member.id, val)}
                      disabled={!isWorkspaceAdmin || busyId === member.id}
                      className={FIELD_CLASS}
                    >
                      <option value="inherit">Inherit Workspace Scope</option>
                      <option value="all_team">All Team Chats</option>
                      <option value="assigned_and_collaborating">Assigned &amp; Collaborating</option>
                      <option value="assigned_and_unassigned">Assigned + Unassigned</option>
                      <option value="channel_only">Bound Number Only</option>
                    </SalonSelect>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {isWorkspaceAdmin && (
          <div className="flex justify-end pt-1">
            <button
              type="button"
              disabled={saving}
              onClick={() =>
                onSaveSettings(
                  {
                    settings: {
                      multiNumberEnabled: Boolean(settings.multiNumberEnabled),
                      leadAssignmentEnabled: Boolean(settings.leadAssignmentEnabled),
                      chatVisibilityMode: settings.chatVisibilityMode || 'all_team',
                      autoAssignPolicy: settings.autoAssignPolicy || 'round_robin',
                      roundRobinOnlineOnly: Boolean(settings.roundRobinOnlineOnly),
                    },
                  },
                  'Team routing & chat visibility saved'
                )
              }
              className="h-8 px-3.5 rounded-xl bg-[#008069] hover:bg-[#00725c] text-white text-xs font-semibold disabled:opacity-50 transition cursor-pointer"
            >
              {saving ? 'Saving' : 'Save Routing & Visibility'}
            </button>
          </div>
        )}
      </div>

      {/* Connected WhatsApp Numbers & CoEx Hub (shown when Multi-Number ON or >1 channel exists) */}
      {multiNumberOn && (
        <div className="p-3.5 rounded-xl bg-slate-50/75 dark:bg-white/[0.03] border border-slate-200/75 dark:border-white/[0.08] space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5 tabular-nums">
                <Smartphone className="w-3.5 h-3.5 text-[#008069] dark:text-teal-400" />
                Connected WhatsApp Numbers &amp; CoEx Hub ({channels.length}/{currentUserRole === 'SUPER_ADMIN' ? '∞' : maxWhatsAppNumbers})
              </div>
              <p className="text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5">
                Bind advisor lines for Channel Owner auto-routing and Multi-Number broadcasts — CoEx lines cap at 15/s
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={loadChannelsAndAgents}
                disabled={loadingHub}
                className="h-8 px-2.5 rounded-xl bg-white dark:bg-white/[0.06] border border-slate-200 dark:border-white/10 text-[11px] font-semibold text-slate-700 dark:text-zinc-200 flex items-center gap-1 cursor-pointer"
              >
                <RefreshCw className={`w-3 h-3 ${loadingHub ? 'animate-spin' : ''}`} />
                Refresh
              </button>
              {isWorkspaceAdmin && (
                <button
                  type="button"
                  onClick={() => setShowAddForm((prev) => !prev)}
                  className="h-8 px-2.5 rounded-xl bg-[#008069] hover:bg-[#00725c] text-white text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  {showAddForm ? 'Close Form' : 'Add Number'}
                </button>
              )}
            </div>
          </div>

          {showAddForm && (
            <form
              onSubmit={handleAddChannel}
              className="p-3 rounded-xl bg-white dark:bg-[#14151a] border border-slate-200/80 dark:border-white/10 space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <SalonSegmentedControl
                  value={addMode}
                  onChange={(val) => setAddMode(val as 'cloud_api' | 'coex')}
                  layoutId="profile-add-channel-mode"
                  ariaLabel="WhatsApp connection mode"
                  options={[
                    { value: 'cloud_api', label: 'Dedicated Cloud API (80/s)' },
                    { value: 'coex', label: 'Business App CoEx (15/s)' },
                  ]}
                />
                <button
                  type="button"
                  disabled={launchingEmbeddedSignup || !metaAppId || !metaConfigId}
                  onClick={handleLaunchMetaEmbeddedSignup}
                  title={
                    metaAppId && metaConfigId
                      ? 'Launch Meta Embedded Signup QR / OAuth'
                      : 'Configure META_APP_ID, META_APP_SECRET & META_EMBEDDED_SIGNUP_CONFIG_ID to use Meta QR'
                  }
                  className="h-8 px-3 rounded-xl border border-[#008069]/35 bg-[#008069]/10 hover:bg-[#008069]/15 text-[#008069] dark:text-teal-300 text-[11px] font-semibold disabled:opacity-45 cursor-pointer"
                >
                  {launchingEmbeddedSignup
                    ? 'Connecting Meta'
                    : addMode === 'coex'
                      ? 'Connect via Meta CoEx QR'
                      : 'Connect via Meta OAuth'}
                </button>
              </div>

              {addMode === 'coex' && (
                <div className="p-2.5 rounded-lg bg-amber-50/80 dark:bg-amber-500/10 border border-amber-200/80 dark:border-amber-400/20 text-[11px] text-amber-900 dark:text-amber-200 flex items-start gap-2">
                  <Info className="w-3.5 h-3.5 mt-0.5 shrink-0" />
                  <span>
                    Meta Co-Existence (CoEx) links an active WhatsApp Business App number (7+ days active in eligible Meta countries, v2.24.17+) via Embedded Signup QR while keeping your phone app live alongside the CRM at 15 msg/sec max
                  </span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 dark:text-zinc-300 mb-1">
                    Line Label
                  </label>
                  <input
                    type="text"
                    placeholder={addMode === 'coex' ? 'e.g. Priya Desk CoEx' : 'e.g. Sales North Cloud API'}
                    value={newLabel}
                    onChange={(e) => setNewLabel(e.target.value)}
                    className={FIELD_CLASS}
                    required
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 dark:text-zinc-300 mb-1">
                    WhatsApp Phone Number
                  </label>
                  <input
                    type="text"
                    placeholder="+91 98200 11223"
                    value={newPhone}
                    onChange={(e) => setNewPhone(e.target.value)}
                    className={FIELD_CLASS}
                    required
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 dark:text-zinc-300 mb-1">
                    Meta Phone Number ID
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. 483920192837465"
                    value={newPhoneNumberId}
                    onChange={(e) => setNewPhoneNumberId(e.target.value)}
                    className={`${FIELD_CLASS} font-mono`}
                    required
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 dark:text-zinc-300 mb-1">
                    Bind to Advisor (Optional)
                  </label>
                  <SalonSelect
                    aria-label="Bind new number to advisor"
                    value={newAssignedAgentId}
                    onValueChange={(val) => setNewAssignedAgentId(val)}
                    className={FIELD_CLASS}
                  >
                    <option value="">Shared Line (No Owner Binding)</option>
                    {agents.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.name} ({a.role})
                      </option>
                    ))}
                  </SalonSelect>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 dark:text-zinc-300 mb-1">
                    WABA ID (Optional)
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. 192837465001"
                    value={newWabaId}
                    onChange={(e) => setNewWabaId(e.target.value)}
                    className={`${FIELD_CLASS} font-mono`}
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 dark:text-zinc-300 mb-1">
                    System User Token (Optional in Sandbox)
                  </label>
                  <input
                    type="password"
                    placeholder="EAAG system token"
                    value={newAccessToken}
                    onChange={(e) => setNewAccessToken(e.target.value)}
                    className={`${FIELD_CLASS} font-mono`}
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowAddForm(false)}
                  className="h-8 px-3 rounded-xl text-xs font-semibold text-slate-600 dark:text-zinc-300 hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submittingChannel}
                  className="h-8 px-3.5 rounded-xl bg-[#008069] hover:bg-[#00725c] text-white text-xs font-semibold disabled:opacity-50 cursor-pointer"
                >
                  {submittingChannel
                    ? 'Connecting'
                    : addMode === 'coex'
                      ? 'Connect CoEx Number'
                      : 'Add Cloud API Number'}
                </button>
              </div>
            </form>
          )}

          {/* Channel Directory List */}
          <div className="space-y-2">
            {channels.map((ch) => {
              const isCoex = ch.connectionMode === 'coex';
              const isBusy = busyId === ch.channelId;
              return (
                <div
                  key={ch.channelId}
                  className="p-3 rounded-xl bg-white dark:bg-[#14151a] border border-slate-200/75 dark:border-white/[0.08] flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Phone className="w-3.5 h-3.5 text-[#008069] dark:text-teal-400 shrink-0" />
                      <span className="text-xs font-bold text-slate-900 dark:text-white whitespace-normal break-words">
                        {ch.label}
                      </span>
                      <span className="text-xs font-mono text-slate-600 dark:text-zinc-300 tabular-nums">
                        {ch.displayPhoneNumber}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10.5px] font-semibold tabular-nums ${
                          isCoex
                            ? 'bg-amber-100/80 text-amber-800 dark:bg-amber-500/15 dark:text-amber-200'
                            : 'bg-teal-100/80 text-teal-800 dark:bg-teal-500/15 dark:text-teal-200'
                        }`}
                      >
                        {isCoex
                          ? `CoEx · ${ch.throughputMps || 15}/s`
                          : `Cloud API · ${ch.throughputMps || 80}/s`}
                      </span>
                      {ch.isDefault && (
                        <span className="px-2 py-0.5 rounded-full text-[10.5px] font-semibold bg-emerald-100/80 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300 inline-flex items-center gap-1">
                          <CheckCircle2 className="w-3 h-3" /> Default
                        </span>
                      )}
                    </div>
                    <div className="text-[10.5px] font-mono text-slate-400 dark:text-zinc-500 tabular-nums">
                      Phone ID: {ch.phoneNumberId}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <div className="w-44">
                      <SalonSelect
                        aria-label={`Advisor owner for ${ch.label}`}
                        value={ch.assignedAgentId || ''}
                        onValueChange={(val) => handleBindAgentToChannel(ch.channelId, val)}
                        disabled={!isWorkspaceAdmin || isBusy}
                        className={FIELD_CLASS}
                      >
                        <option value="">Shared Line (Unbound)</option>
                        {agents.map((a) => (
                          <option key={a.id} value={a.id}>
                            {a.name}
                          </option>
                        ))}
                      </SalonSelect>
                    </div>

                    {isWorkspaceAdmin && !ch.isDefault && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleSetDefaultChannel(ch.channelId)}
                        className="h-8 px-2.5 rounded-xl bg-slate-100 dark:bg-white/10 hover:bg-slate-200 dark:hover:bg-white/15 text-[11px] font-semibold text-slate-700 dark:text-zinc-200 cursor-pointer"
                      >
                        Set Default
                      </button>
                    )}

                    {isWorkspaceAdmin && !ch.isDefault && channels.length > 1 && (
                      confirmDeleteId === ch.channelId ? (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleRemoveChannel(ch.channelId)}
                          className="h-8 px-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Check className="w-3 h-3" /> Confirm
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => setConfirmDeleteId(ch.channelId)}
                          aria-label={`Remove ${ch.label}`}
                          data-tahoe-tooltip="Remove secondary number"
                          className="relative h-8 w-8 rounded-xl bg-slate-100 dark:bg-white/10 hover:bg-rose-50 dark:hover:bg-rose-500/20 text-slate-500 hover:text-rose-600 flex items-center justify-center cursor-pointer after:content-[''] after:absolute after:-inset-1.5 md:after:hidden"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
