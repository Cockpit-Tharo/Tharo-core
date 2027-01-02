'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  Building2,
  Check,
  CheckCircle2,
  Code2,
  Copy,
  Download,
  Info,
  KeyRound,
  Link2,
  Lock,
  MailPlus,
  Megaphone,
  Pencil,
  Phone,
  Plus,
  QrCode,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Trash2,
  UserMinus,
  Users,
  X,
} from 'lucide-react';
import { apiClient } from '@/lib/api';
import { launchMetaEmbeddedSignupV5 } from '@/lib/metaEmbeddedSignup';
import { MetaPreflightConfirmModal } from '@/components/profile/MetaPreflightConfirmModal';
import { generateQrMatrix } from '@/lib/qrCode';
import type { Tenant } from '@/types';
import { SalonSelect } from '@/components/salon/shared/SalonSelect';
import { SalonSegmentedControl } from '@/components/salon/shared/SalonSegmentedControl';
import { TahoeSwitch } from '@/components/shared/TahoeSwitch';
import { TahoeAnchoredPopover } from '@/components/shared/TahoeAnchoredPopover';
import { TahoeConfirmPopover } from '@/components/shared/TahoeConfirmPopover';

export interface ChannelBusinessProfile {
  about?: string;
  address?: string;
  description?: string;
  email?: string;
  vertical?: string;
  websites?: string[];
  profilePictureUrl?: string;
}

export function isCoexConnectionMode(mode?: string | null): boolean {
  const normalized = String(mode || '').trim().toLowerCase();
  return normalized === 'coex' || normalized === 'coexistence';
}

export interface ChannelItem {
  channelId: string;
  label: string;
  displayPhoneNumber: string;
  phoneNumberId: string;
  wabaId?: string;
  connectionMode?: 'cloud_api' | 'coex' | 'cloud_api_only' | 'coexistence';
  assignedAgentId?: string | null;
  throughputMps?: number;
  coexStatus?: 'active' | 'pending_qr' | 'disconnected';
  webhookSubscribed?: boolean;
  historySyncRequestedAt?: string | null;
  historySyncStatus?: 'not_requested' | 'pending' | 'in_progress' | 'completed' | 'declined' | 'failed';
  healthStatus?: 'active' | 'needs_reauth' | 'disconnected';
  lastAppActivityAt?: string | null;
  connectedAt?: string | null;
  status?: string;
  circuitBreakerReason?: string;
  qualityRating?: 'GREEN' | 'YELLOW' | 'RED';
  messagingLimitTier?: string;
  portfolioMessagingLimit?: string;
  portfolioMessagingLimitUpdatedAt?: string | null;
  verifiedName?: string | null;
  nameStatus?: string | null;
  pendingDisplayName?: string | null;
  newNameStatus?: string | null;
  displayNameApprovedAt?: string | null;
  marketingMessagesApiEnabled?: boolean;
  coexSyncMode?: 'all' | 'existing_customers_only';
  coexExcludedPhones?: string[];
  offboardedAt?: string | null;
  isDefault?: boolean;
  businessProfile?: ChannelBusinessProfile;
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
  managerId?: string | null;
  maskPhoneNumbers?: boolean;
  maskPiiFields?: boolean;
  canExportCsv?: boolean;
}

export interface RoutingVisibilitySettingsSlice {
  multiNumberEnabled?: boolean;
  leadAssignmentEnabled?: boolean;
  allowMemberSelfConnectWhatsapp?: boolean;
  chatVisibilityMode?: 'all_team' | 'assigned_and_collaborating' | 'assigned_and_unassigned' | 'channel_only';
  autoAssignPolicy: 'round_robin' | 'manual' | 'skill_based';
  roundRobinOnlineOnly?: boolean;
  slaAutoReassignEnabled?: boolean;
  slaReassignMinutes?: number;
  missedCallWhatsappFallbackEnabled?: boolean;
}

export interface TeamInviteItem {
  id: string;
  email: string;
  name?: string;
  role: string;
  inviteUrl?: string;
  createdAt?: string;
  expiresAt?: string;
}

export interface TeamMemberItem {
  membershipId: string;
  userId: string;
  name: string;
  email: string;
  role: string;
  legacyRole?: string;
  assignedChannelIds?: string[];
}

export interface WidgetConfigState {
  enabled: boolean;
  accentColor: string;
  welcomeText: string;
  position: 'bottom-right' | 'bottom-left';
}

export interface AgentScorecardItem {
  agentId: string;
  name: string;
  role: string;
  isOnline: boolean;
  assignedChats: number;
  openChats: number;
  closedChats: number;
  pendingReplyCount: number;
  slaBreachCount: number;
  avgFirstResponseMinutes: number;
  avgResolutionMinutes: number;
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
  const [currentUserId, setCurrentUserId] = useState<string | null>(null);
  const [currentUserRole, setCurrentUserRole] = useState<string>('TENANT_ADMIN');
  const [canSelfConnectChannel, setCanSelfConnectChannel] = useState<boolean>(false);
  const [maxWhatsAppNumbers, setMaxWhatsAppNumbers] = useState<number>(1);
  const [metaAppId, setMetaAppId] = useState<string | null>(null);
  const [metaConfigId, setMetaConfigId] = useState<string | null>(null);
  const [loadingHub, setLoadingHub] = useState(false);

  // Team Invites & Members offboarding state
  const [teamInvites, setTeamInvites] = useState<TeamInviteItem[]>([]);
  const [teamMembers, setTeamMembers] = useState<TeamMemberItem[]>([]);
  const [inviteName, setInviteName] = useState('');
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState<string>('sales_rep');
  const [sendingInvite, setSendingInvite] = useState(false);
  const [copiedInviteId, setCopiedInviteId] = useState<string | null>(null);
  const [teamNotice, setTeamNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [revokeMemberTarget, setRevokeMemberTarget] = useState<{
    userId: string;
    name: string;
    anchorEl: HTMLElement | null;
  } | null>(null);
  const [revokingMember, setRevokingMember] = useState(false);
  const [showManualSandboxForm, setShowManualSandboxForm] = useState(false);
  const [mountNowMs] = useState(() => Date.now());
  const [channelNotice, setChannelNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // WhatsApp Business Profile editor popover
  const [editingProfileChannel, setEditingProfileChannel] = useState<ChannelItem | null>(null);
  const [profileAnchorEl, setProfileAnchorEl] = useState<HTMLElement | null>(null);
  const [loadingProfile, setLoadingProfile] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileForm, setProfileForm] = useState({
    about: '',
    description: '',
    address: '',
    email: '',
    vertical: 'OTHER',
    website1: '',
    website2: '',
    profilePictureUrl: '',
  });

  // Channel controls popover (Portfolio Tier, Display Name + /register, MM API, CoEx Privacy)
  const [editingControlsChannel, setEditingControlsChannel] = useState<ChannelItem | null>(null);
  const [controlsAnchorEl, setControlsAnchorEl] = useState<HTMLElement | null>(null);
  const [savingControls, setSavingControls] = useState(false);
  const [displayNameInput, setDisplayNameInput] = useState('');
  const [activatePinInput, setActivatePinInput] = useState('');
  const [marketingMessagesApiInput, setMarketingMessagesApiInput] = useState(false);
  const [coexSyncModeInput, setCoexSyncModeInput] = useState<'all' | 'existing_customers_only'>('all');
  const [coexExcludedPhonesInput, setCoexExcludedPhonesInput] = useState('');
  const [refreshingPortfolioId, setRefreshingPortfolioId] = useState<string | null>(null);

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
  const [preflightOpen, setPreflightOpen] = useState(false);
  const [preflightOverrideLabel, setPreflightOverrideLabel] = useState<string | undefined>(undefined);

  // Lead Links, QR Code & Website Chat Widget state
  const [selectedLeadChannelId, setSelectedLeadChannelId] = useState<string>('');
  const [waGreeting, setWaGreeting] = useState<string>('Hi! I would like to know more.');
  const [copiedLeadKey, setCopiedLeadKey] = useState<'waLink' | 'embedScript' | null>(null);
  const qrSvgRef = useRef<SVGSVGElement | null>(null);
  const [widgetConfig, setWidgetConfig] = useState<WidgetConfigState>({
    enabled: false,
    accentColor: '#25D366',
    welcomeText: 'Hi! Chat with us on WhatsApp.',
    position: 'bottom-right',
  });
  const [savingWidget, setSavingWidget] = useState(false);
  const [widgetNotice, setWidgetNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Agent Performance Scorecards (FRT & ART) state
  const [scorecardDays, setScorecardDays] = useState<'7' | '30' | '90'>('30');
  const [scorecards, setScorecards] = useState<AgentScorecardItem[]>([]);
  const [loadingScorecards, setLoadingScorecards] = useState(false);
  const [scorecardsError, setScorecardsError] = useState<string | null>(null);
  const [renderNowMs, setRenderNowMs] = useState<number>(() => Date.now());

  const isWorkspaceAdmin = currentUserRole === 'SUPER_ADMIN' || currentUserRole === 'TENANT_ADMIN';
  const multiNumberOn = Boolean(settings.multiNumberEnabled) || channels.length > 1;
  const leadAssignmentOn = Boolean(settings.leadAssignmentEnabled);
  const allowMemberSelfConnectOn = settings.allowMemberSelfConnectWhatsapp !== false;

  const loadChannelsAndAgents = useCallback(async () => {
    if (!tenant?.id) return;
    setLoadingHub(true);
    try {
      const [chRes, agRes, meRes, invRes, memRes] = await Promise.all([
        apiClient<{
          channels?: ChannelItem[];
          maxWhatsAppNumbers?: number;
          canSelfConnectChannel?: boolean;
          metaAppId?: string | null;
          metaConfigId?: string | null;
        }>('/api/channels').catch((): {
          channels?: ChannelItem[];
          maxWhatsAppNumbers?: number;
          canSelfConnectChannel?: boolean;
          metaAppId?: string | null;
          metaConfigId?: string | null;
        } => ({ channels: [] })),
        apiClient<{ agents?: AgentDirectoryItem[] }>('/api/agents').catch(() => ({ agents: [] })),
        apiClient<{ user?: { id?: string; _id?: string; role?: string } }>('/api/agents/me').catch(() => ({ user: null })),
        apiClient<{ invites?: TeamInviteItem[] }>('/api/team/invites').catch(() => ({ invites: [] })),
        apiClient<{ members?: TeamMemberItem[] }>('/api/team/members').catch(() => ({ members: [] })),
      ]);
      setChannels(chRes.channels || []);
      setRenderNowMs(Date.now());
      if (typeof chRes.maxWhatsAppNumbers === 'number') {
        setMaxWhatsAppNumbers(Math.max(1, chRes.maxWhatsAppNumbers));
      }
      setCanSelfConnectChannel(Boolean(chRes.canSelfConnectChannel));
      setMetaAppId(chRes.metaAppId || null);
      setMetaConfigId(chRes.metaConfigId || null);
      setAgents(agRes.agents || []);
      if (meRes?.user?.role) {
        setCurrentUserRole(meRes.user.role);
      }
      setCurrentUserId(meRes?.user?.id || meRes?.user?._id || null);
      setTeamInvites(Array.isArray(invRes?.invites) ? invRes.invites : []);
      setTeamMembers(Array.isArray(memRes?.members) ? memRes.members : []);
    } finally {
      setLoadingHub(false);
    }
  }, [tenant?.id]);

  useEffect(() => {
    const timer = Promise.resolve().then(() => {
      void loadChannelsAndAgents();
    });
    return () => {
      void timer;
    };
  }, [loadChannelsAndAgents]);

  // Load widgetConfig from tenant settings
  useEffect(() => {
    const slug = tenant?.slug || tenant?.id;
    if (!slug) return;
    let active = true;
    apiClient<{ widgetConfig?: Partial<WidgetConfigState> }>(
      `/api/tenants/${encodeURIComponent(slug)}/settings`
    )
      .then((res) => {
        if (!active || !res?.widgetConfig) return;
        setWidgetConfig({
          enabled: Boolean(res.widgetConfig.enabled),
          accentColor: res.widgetConfig.accentColor || '#25D366',
          welcomeText: res.widgetConfig.welcomeText || 'Hi! Chat with us on WhatsApp.',
          position: res.widgetConfig.position === 'bottom-left' ? 'bottom-left' : 'bottom-right',
        });
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [tenant?.slug, tenant?.id]);

  // Load Agent FRT & ART Scorecards
  const loadAgentScorecards = useCallback(async () => {
    if (!tenant?.id) return;
    setLoadingScorecards(true);
    setScorecardsError(null);
    try {
      const res = await apiClient<{ agents?: AgentScorecardItem[] }>(
        `/api/analytics/agents?days=${scorecardDays}`
      );
      setScorecards(Array.isArray(res?.agents) ? res.agents : []);
    } catch (err: unknown) {
      setScorecards([]);
      setScorecardsError(err instanceof Error ? err.message : 'Could not load agent scorecards');
    } finally {
      setLoadingScorecards(false);
    }
  }, [tenant?.id, scorecardDays]);

  useEffect(() => {
    const timer = Promise.resolve().then(() => {
      void loadAgentScorecards();
    });
    return () => {
      void timer;
    };
  }, [loadAgentScorecards]);

  // Available channels for Lead Link / QR (prefer live channels, fallback to tenant.channels)
  const leadChannelOptions = useMemo(() => {
    if (channels.length > 0) return channels;
    return (tenant?.channels || []).map((ch) => ({
      channelId: ch.channelId,
      label: ch.label,
      displayPhoneNumber: ch.displayPhoneNumber,
      phoneNumberId: ch.phoneNumberId || '',
      isDefault: ch.isDefault,
    }));
  }, [channels, tenant?.channels]);

  const activeLeadChannel = useMemo(() => {
    if (leadChannelOptions.length === 0) return null;
    return (
      leadChannelOptions.find((c) => c.channelId === selectedLeadChannelId) ||
      leadChannelOptions.find((c) => c.isDefault) ||
      leadChannelOptions[0]
    );
  }, [leadChannelOptions, selectedLeadChannelId]);

  const waLeadDigits = useMemo(
    () => String(activeLeadChannel?.displayPhoneNumber || '').replace(/\D/g, ''),
    [activeLeadChannel]
  );

  const waLeadLink = useMemo(() => {
    if (!waLeadDigits) return '';
    const encoded = encodeURIComponent(waGreeting.trim());
    return `https://wa.me/${waLeadDigits}?text=${encoded}`;
  }, [waLeadDigits, waGreeting]);

  const qrMatrix = useMemo(
    () => (waLeadLink ? generateQrMatrix(waLeadLink) : []),
    [waLeadLink]
  );

  const backendOrigin = useMemo(() => {
    const envUrl = process.env.NEXT_PUBLIC_API_URL || '';
    const fallbackOrigin = typeof window !== 'undefined' ? window.location.origin : '';
    return (envUrl || fallbackOrigin).replace(/\/$/, '');
  }, []);

  const widgetEmbedScript = useMemo(
    () => `<script src="${backendOrigin}/api/widget/${tenant?.slug || 'tenant'}/embed.js" async></script>`,
    [backendOrigin, tenant?.slug]
  );

  const handleCopyText = (value: string, key: 'waLink' | 'embedScript') => {
    if (!value || typeof navigator === 'undefined' || !navigator.clipboard) return;
    void navigator.clipboard.writeText(value);
    setCopiedLeadKey(key);
    setTimeout(() => setCopiedLeadKey((prev) => (prev === key ? null : prev)), 2000);
  };

  const handleDownloadQrSvg = () => {
    if (!qrSvgRef.current || !waLeadLink) return;
    const serializer = new XMLSerializer();
    const rawSvg = serializer.serializeToString(qrSvgRef.current);
    const svgWithXmlns = rawSvg.includes('xmlns=')
      ? rawSvg
      : rawSvg.replace('<svg', '<svg xmlns="http://www.w3.org/2000/svg"');
    const blob = new Blob([svgWithXmlns], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `whatsapp-lead-qr-${tenant?.slug || 'tharo'}.svg`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleSaveWidgetConfig = async () => {
    const slug = tenant?.slug || tenant?.id;
    if (!slug) return;
    setSavingWidget(true);
    setWidgetNotice(null);
    try {
      await apiClient(`/api/tenants/${encodeURIComponent(slug)}/settings`, {
        method: 'PUT',
        body: JSON.stringify({ widgetConfig }),
      });
      notifyMetadataUpdated();
      setWidgetNotice({ type: 'success', text: 'Website chat widget settings saved' });
      setTimeout(() => setWidgetNotice(null), 3500);
    } catch (err: unknown) {
      setWidgetNotice({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to save widget settings',
      });
    } finally {
      setSavingWidget(false);
    }
  };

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

  const handleToggleAllowMemberSelfConnect = async (next: boolean) => {
    const prev = settings.allowMemberSelfConnectWhatsapp;
    onUpdateSettings({ allowMemberSelfConnectWhatsapp: next });
    const ok = await onSaveSettings(
      { settings: { allowMemberSelfConnectWhatsapp: next } },
      next
        ? 'Invited reps and hosts can connect their own WhatsApp Business number'
        : 'Member self-connect disabled (Admin only)'
    );
    if (!ok) {
      onUpdateSettings({ allowMemberSelfConnectWhatsapp: prev });
    } else {
      await loadChannelsAndAgents();
    }
  };

  const handleCreateTeamInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanEmail = inviteEmail.trim().toLowerCase();
    if (!cleanEmail) {
      setTeamNotice({ type: 'error', text: 'Enter the teammate email address before inviting' });
      return;
    }
    setSendingInvite(true);
    setTeamNotice(null);
    try {
      const res = await apiClient<{ invite?: TeamInviteItem; inviteUrl?: string }>('/api/team/invites', {
        method: 'POST',
        body: JSON.stringify({
          name: inviteName.trim() || undefined,
          email: cleanEmail,
          role: inviteRole,
        }),
      });
      setInviteName('');
      setInviteEmail('');
      await loadChannelsAndAgents();
      if (res?.inviteUrl && typeof navigator !== 'undefined' && navigator.clipboard) {
        await navigator.clipboard.writeText(res.inviteUrl).catch(() => {});
      }
      setTeamNotice({
        type: 'success',
        text: res?.inviteUrl
          ? `Invite created for ${cleanEmail} and link copied to clipboard`
          : `Invite sent to ${cleanEmail}`,
      });
    } catch (err: unknown) {
      setTeamNotice({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to create team invite',
      });
    } finally {
      setSendingInvite(false);
    }
  };

  const handleCopyInviteUrl = async (inv: TeamInviteItem) => {
    const fallbackUrl =
      typeof window !== 'undefined' ? `${window.location.origin}/login` : '';
    const link = inv.inviteUrl || fallbackUrl;
    if (!link || typeof navigator === 'undefined' || !navigator.clipboard) return;
    await navigator.clipboard.writeText(link).catch(() => {});
    setCopiedInviteId(inv.id);
    setTimeout(() => setCopiedInviteId((prev) => (prev === inv.id ? null : prev)), 2500);
  };

  const handleRevokePendingInvite = async (inviteId: string) => {
    setBusyId(inviteId);
    setTeamNotice(null);
    try {
      await apiClient(`/api/team/invites/${encodeURIComponent(inviteId)}`, { method: 'DELETE' });
      await loadChannelsAndAgents();
      setTeamNotice({ type: 'success', text: 'Pending invite revoked' });
    } catch (err: unknown) {
      setTeamNotice({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to revoke invite',
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleConfirmRevokeMember = async () => {
    if (!revokeMemberTarget) return;
    setRevokingMember(true);
    setTeamNotice(null);
    try {
      await apiClient(`/api/team/members/${encodeURIComponent(revokeMemberTarget.userId)}/revoke`, {
        method: 'POST',
      });
      const revokedName = revokeMemberTarget.name;
      setRevokeMemberTarget(null);
      await loadChannelsAndAgents();
      notifyMetadataUpdated();
      setTeamNotice({
        type: 'success',
        text: `Revoked ${revokedName}'s workspace login while preserving chat history`,
      });
    } catch (err: unknown) {
      setTeamNotice({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to revoke team member',
      });
    } finally {
      setRevokingMember(false);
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
    } catch (err: unknown) {
      setChannelNotice({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to update channel binding',
      });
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
    } catch (err: unknown) {
      setChannelNotice({
        type: 'error',
        text: err instanceof Error ? err.message : 'Could not change default channel',
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleRemoveChannel = async (channelId: string) => {
    setBusyId(channelId);
    setChannelNotice(null);
    try {
      const res = await apiClient<{
        channels?: ChannelItem[];
        multiNumberEnabled?: boolean;
        wasOnlyChannel?: boolean;
      }>(`/api/channels/${encodeURIComponent(channelId)}`, { method: 'DELETE' });
      setConfirmDeleteId(null);
      if (Array.isArray(res?.channels)) {
        setChannels(res.channels);
      }
      if (typeof res?.multiNumberEnabled === 'boolean' && isWorkspaceAdmin) {
        onUpdateSettings({ multiNumberEnabled: res.multiNumberEnabled });
      }
      await loadChannelsAndAgents();
      notifyMetadataUpdated();
      setChannelNotice({
        type: 'success',
        text: res?.wasOnlyChannel
          ? 'WhatsApp number disconnected. You can connect a new number anytime.'
          : 'WhatsApp number disconnected.',
      });
    } catch (err: unknown) {
      setChannelNotice({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to remove channel',
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleRetryHistorySync = async (channelId: string) => {
    setBusyId(channelId);
    setChannelNotice(null);
    try {
      const res = await apiClient<{ historySyncStatus?: string; message?: string }>(
        `/api/channels/${encodeURIComponent(channelId)}/retry-history-sync`,
        { method: 'POST' }
      );
      await loadChannelsAndAgents();
      notifyMetadataUpdated();
      setChannelNotice({
        type: 'success',
        text:
          res?.message ||
          (res?.historySyncStatus === 'completed'
            ? 'WhatsApp Business App chat history sync already completed'
            : 'Requested Coexistence contacts & chat history sync from Meta'),
      });
    } catch (err: unknown) {
      setChannelNotice({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to trigger history sync',
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleLaunchMetaEmbeddedSignup = async (overrideLabel?: string) => {
    const effectiveLabel = (overrideLabel ?? newLabel).trim() || 'Primary WhatsApp Line';
    if (!metaAppId || !metaConfigId) {
      setChannelNotice({
        type: 'error',
        text: 'Set META_APP_ID, META_APP_SECRET, and META_EMBEDDED_SIGNUP_CONFIG_ID in Kernel OS env to launch 1-click Meta QR signup, or enter your Phone Number ID below',
      });
      return;
    }
    setLaunchingEmbeddedSignup(true);
    setChannelNotice(null);

    try {
      const { code, sessionMeta } = await launchMetaEmbeddedSignupV5({
        metaAppId,
        metaConfigId,
      });

      const signupResult = await apiClient<{ detectedMode?: string; multiNumberEnabled?: boolean }>(
        '/api/channels/embedded-signup',
        {
          method: 'POST',
          body: JSON.stringify({
            code,
            label: effectiveLabel,
            assignedAgentId: isWorkspaceAdmin ? newAssignedAgentId || undefined : undefined,
            sessionMeta,
          }),
        }
      );
      setNewLabel('');
      setNewAssignedAgentId('');
      setShowAddForm(false);
      if (isWorkspaceAdmin && typeof signupResult?.multiNumberEnabled === 'boolean') {
        onUpdateSettings({ multiNumberEnabled: signupResult.multiNumberEnabled });
      }
      await loadChannelsAndAgents();
      notifyMetadataUpdated();
      const detectedCoex = isCoexConnectionMode(signupResult?.detectedMode);
      setChannelNotice({
        type: 'success',
        text: detectedCoex
          ? 'WhatsApp Business App (CoEx) number linked via Embedded Signup v5 (15/s cap, history sync queued)'
          : 'Dedicated Cloud API number linked via Meta Embedded Signup v5',
      });
    } catch (err: unknown) {
      setChannelNotice({
        type: 'error',
        text: err instanceof Error ? err.message : 'Meta Embedded Signup failed',
      });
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
    } catch (err: unknown) {
      setChannelNotice({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to add WhatsApp channel',
      });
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
    } catch (err: unknown) {
      setChannelNotice({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to update member visibility',
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleUpdateAgentGovernance = async (
    agentId: string,
    patch: {
      managerId?: string | null;
      maskPhoneNumbers?: boolean;
      maskPiiFields?: boolean;
      canExportCsv?: boolean;
    }
  ) => {
    setBusyId(agentId);
    try {
      await apiClient(`/api/agents/${encodeURIComponent(agentId)}/routing`, {
        method: 'PATCH',
        body: JSON.stringify(patch),
      });
      await loadChannelsAndAgents();
      notifyMetadataUpdated();
      setChannelNotice({ type: 'success', text: 'Staff privacy & pod permissions updated' });
    } catch (err: unknown) {
      setChannelNotice({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to update staff permissions',
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleOpenProfileEditor = async (ch: ChannelItem, anchor: HTMLElement) => {
    setEditingProfileChannel(ch);
    setProfileAnchorEl(anchor);
    const seed = ch.businessProfile || {};
    setProfileForm({
      about: seed.about || '',
      description: seed.description || '',
      address: seed.address || '',
      email: seed.email || '',
      vertical: seed.vertical || 'OTHER',
      website1: seed.websites?.[0] || '',
      website2: seed.websites?.[1] || '',
      profilePictureUrl: seed.profilePictureUrl || '',
    });
    setLoadingProfile(true);
    try {
      const res = await apiClient<{ profile?: ChannelBusinessProfile }>(
        `/api/channels/${encodeURIComponent(ch.channelId)}/profile`
      );
      if (res?.profile) {
        setProfileForm({
          about: res.profile.about || '',
          description: res.profile.description || '',
          address: res.profile.address || '',
          email: res.profile.email || '',
          vertical: res.profile.vertical || 'OTHER',
          website1: res.profile.websites?.[0] || '',
          website2: res.profile.websites?.[1] || '',
          profilePictureUrl: res.profile.profilePictureUrl || '',
        });
      }
    } catch {
      // Keep cached values
    } finally {
      setLoadingProfile(false);
    }
  };

  const handleSaveChannelProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingProfileChannel) return;
    if (isCoexConnectionMode(editingProfileChannel.connectionMode)) {
      setChannelNotice({
        type: 'error',
        text: 'Coexistence profile settings are managed directly in WhatsApp Business App on your phone.',
      });
      return;
    }
    setSavingProfile(true);
    setChannelNotice(null);
    try {
      const websites = [profileForm.website1.trim(), profileForm.website2.trim()].filter(Boolean);
      const res = await apiClient<{ syncedWithMeta?: boolean }>(
        `/api/channels/${encodeURIComponent(editingProfileChannel.channelId)}/profile`,
        {
          method: 'PATCH',
          body: JSON.stringify({
            about: profileForm.about.trim(),
            description: profileForm.description.trim(),
            address: profileForm.address.trim(),
            email: profileForm.email.trim(),
            vertical: profileForm.vertical,
            websites,
            ...(profileForm.profilePictureUrl.trim()
              ? { profilePictureUrl: profileForm.profilePictureUrl.trim() }
              : {}),
          }),
        }
      );
      setEditingProfileChannel(null);
      await loadChannelsAndAgents();
      setChannelNotice({
        type: 'success',
        text: res?.syncedWithMeta
          ? 'WhatsApp Business Profile synced with Meta'
          : 'WhatsApp Business Profile saved locally',
      });
    } catch (err: unknown) {
      setChannelNotice({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to update WhatsApp Business Profile',
      });
    } finally {
      setSavingProfile(false);
    }
  };

  const handleOpenChannelControls = (ch: ChannelItem, anchor: HTMLElement) => {
    setEditingControlsChannel(ch);
    setControlsAnchorEl(anchor);
    setDisplayNameInput(ch.pendingDisplayName || ch.verifiedName || ch.label || '');
    setActivatePinInput('');
    setMarketingMessagesApiInput(Boolean(ch.marketingMessagesApiEnabled));
    setCoexSyncModeInput(ch.coexSyncMode || 'all');
    setCoexExcludedPhonesInput(
      Array.isArray(ch.coexExcludedPhones) ? ch.coexExcludedPhones.join(', ') : ''
    );
  };

  const handleRefreshPortfolioLimit = async (ch: ChannelItem) => {
    const idParam = encodeURIComponent(ch.phoneNumberId || ch.channelId);
    setRefreshingPortfolioId(ch.channelId);
    setChannelNotice(null);
    try {
      const res = await apiClient<{
        portfolioMessagingLimit?: string;
        channel?: ChannelItem;
      }>(`/api/channels/${idParam}/portfolio-limit?force=1`);
      if (res?.channel) {
        setChannels((prev) => prev.map((item) => (item.channelId === ch.channelId ? res.channel! : item)));
        if (editingControlsChannel?.channelId === ch.channelId) {
          setEditingControlsChannel(res.channel);
        }
      }
      setChannelNotice({
        type: 'success',
        text: `Portfolio tier synced: ${res?.portfolioMessagingLimit || ch.messagingLimitTier || 'TIER_250'}`,
      });
    } catch (err: unknown) {
      setChannelNotice({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to refresh Meta portfolio limit',
      });
    } finally {
      setRefreshingPortfolioId(null);
    }
  };

  const handleSubmitDisplayName = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingControlsChannel || !displayNameInput.trim()) return;
    setSavingControls(true);
    setChannelNotice(null);
    try {
      const idParam = encodeURIComponent(editingControlsChannel.phoneNumberId || editingControlsChannel.channelId);
      const res = await apiClient<{ channel?: ChannelItem; channels?: ChannelItem[] }>(
        `/api/channels/${idParam}/display-name`,
        {
          method: 'PATCH',
          body: JSON.stringify({ displayName: displayNameInput.trim() }),
        }
      );
      if (Array.isArray(res?.channels)) setChannels(res.channels);
      if (res?.channel) setEditingControlsChannel(res.channel);
      setChannelNotice({
        type: 'success',
        text: `Display name "${displayNameInput.trim()}" submitted for Meta review.`,
      });
    } catch (err: unknown) {
      setChannelNotice({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to submit display name',
      });
    } finally {
      setSavingControls(false);
    }
  };

  const handleActivateDisplayName = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingControlsChannel) return;
    if (!/^\d{6}$/.test(activatePinInput.trim())) {
      setChannelNotice({ type: 'error', text: 'Enter your exact 6-digit WhatsApp two-step verification PIN.' });
      return;
    }
    setSavingControls(true);
    setChannelNotice(null);
    try {
      const idParam = encodeURIComponent(editingControlsChannel.phoneNumberId || editingControlsChannel.channelId);
      const res = await apiClient<{ channel?: ChannelItem; channels?: ChannelItem[] }>(
        `/api/channels/${idParam}/activate-display-name`,
        {
          method: 'POST',
          body: JSON.stringify({ pin: activatePinInput.trim() }),
        }
      );
      if (Array.isArray(res?.channels)) setChannels(res.channels);
      if (res?.channel) setEditingControlsChannel(res.channel);
      setActivatePinInput('');
      setChannelNotice({
        type: 'success',
        text: 'Approved display name activated via /register!',
      });
    } catch (err: unknown) {
      setChannelNotice({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to activate display name',
      });
    } finally {
      setSavingControls(false);
    }
  };

  const handleToggleMarketingMessagesApi = async (enabled: boolean) => {
    if (!editingControlsChannel) return;
    setMarketingMessagesApiInput(enabled);
    setSavingControls(true);
    setChannelNotice(null);
    try {
      const idParam = encodeURIComponent(editingControlsChannel.phoneNumberId || editingControlsChannel.channelId);
      const res = await apiClient<{ channel?: ChannelItem; channels?: ChannelItem[] }>(
        `/api/channels/${idParam}/marketing-messages`,
        {
          method: 'PATCH',
          body: JSON.stringify({ marketingMessagesApiEnabled: enabled }),
        }
      );
      if (Array.isArray(res?.channels)) setChannels(res.channels);
      if (res?.channel) setEditingControlsChannel(res.channel);
      setChannelNotice({
        type: 'success',
        text: enabled
          ? 'Marketing Messages API enabled for MARKETING templates on this line'
          : 'Reverted MARKETING templates to standard Cloud API /messages',
      });
    } catch (err: unknown) {
      setMarketingMessagesApiInput(!enabled);
      setChannelNotice({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to update Marketing Messages API toggle',
      });
    } finally {
      setSavingControls(false);
    }
  };

  const handleSaveCoexPrivacy = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingControlsChannel) return;
    setSavingControls(true);
    setChannelNotice(null);
    try {
      const idParam = encodeURIComponent(editingControlsChannel.phoneNumberId || editingControlsChannel.channelId);
      const phones = coexExcludedPhonesInput
        .split(/[\n,;]+/)
        .map((s) => s.trim())
        .filter(Boolean);
      const res = await apiClient<{ channel?: ChannelItem; channels?: ChannelItem[] }>(
        `/api/channels/${idParam}/coex-privacy`,
        {
          method: 'PATCH',
          body: JSON.stringify({
            coexSyncMode: coexSyncModeInput,
            coexExcludedPhones: phones,
          }),
        }
      );
      if (Array.isArray(res?.channels)) setChannels(res.channels);
      if (res?.channel) {
        setEditingControlsChannel(res.channel);
        setCoexExcludedPhonesInput((res.channel.coexExcludedPhones || []).join(', '));
      }
      setChannelNotice({
        type: 'success',
        text: 'CoEx personal chat privacy filter saved',
      });
    } catch (err: unknown) {
      setChannelNotice({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to save CoEx privacy settings',
      });
    } finally {
      setSavingControls(false);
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
          {canSelfConnectChannel
            ? 'You can connect or re-authenticate your own WhatsApp Business App number below; workspace routing switches require an Admin'
            : 'Workspace Admin permission required to modify routing switches, visibility rules, or connected numbers'}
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

        <div className="p-3.5 flex items-center justify-between gap-4">
          <div>
            <div className="text-xs font-semibold text-slate-900 dark:text-zinc-100">
              Allow Invited Reps &amp; Hosts to Connect Own WhatsApp
            </div>
            <p className="text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5">
              Let invited sales reps or wedding hosts connect 1 personal WhatsApp Business App (CoEx) number bound directly to their own inbox
            </p>
          </div>
          <TahoeSwitch
            checked={allowMemberSelfConnectOn}
            onChange={handleToggleAllowMemberSelfConnect}
            disabled={!isWorkspaceAdmin || saving}
            label="Allow Invited Reps & Hosts to Connect Own WhatsApp"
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

          <div className="pt-2 border-t border-slate-200/70 dark:border-white/[0.08] grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
            <div className="flex items-center justify-between gap-3">
              <div>
                <div className="text-xs font-semibold text-slate-800 dark:text-zinc-200">
                  SLA Auto-Reassignment
                </div>
                <div className="text-[11px] text-slate-500 dark:text-zinc-400">
                  Auto-reassign unanswered threads &amp; alert manager
                </div>
              </div>
              <TahoeSwitch
                checked={Boolean(settings.slaAutoReassignEnabled)}
                onChange={(next) => onUpdateSettings({ slaAutoReassignEnabled: next })}
                disabled={!isWorkspaceAdmin || saving}
                label="SLA Auto-Reassignment"
                size="regular"
              />
            </div>
            {settings.slaAutoReassignEnabled && (
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 dark:text-zinc-300 mb-1">
                  Reassign After (Minutes)
                </label>
                <input
                  type="number"
                  min={1}
                  max={1440}
                  value={settings.slaReassignMinutes ?? 5}
                  onChange={(e) =>
                    onUpdateSettings({
                      slaReassignMinutes: Math.max(1, Math.min(1440, Number(e.target.value) || 5)),
                    })
                  }
                  disabled={!isWorkspaceAdmin || saving}
                  className={`${FIELD_CLASS} tabular-nums`}
                />
              </div>
            )}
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
              Per-Staff Pod Hierarchy, Data Masking &amp; Export Controls ({nonAdminStaff.length})
            </div>
            <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
              {nonAdminStaff.map((member) => (
                <div
                  key={member.id}
                  className="p-2.5 rounded-lg bg-white dark:bg-[#14151a] border border-slate-200/70 dark:border-white/[0.08] space-y-2"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-slate-800 dark:text-zinc-100 whitespace-normal break-words leading-snug">
                        {member.name}
                      </div>
                      <div className="text-[10.5px] text-slate-500 dark:text-zinc-400 whitespace-normal break-words leading-snug">
                        {member.role} · {member.email}
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <div className="w-44">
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
                      <div className="w-40">
                        <SalonSelect
                          aria-label={`Reporting manager for ${member.name}`}
                          value={member.managerId || ''}
                          onValueChange={(val) =>
                            handleUpdateAgentGovernance(member.id, { managerId: val || null })
                          }
                          disabled={!isWorkspaceAdmin || busyId === member.id}
                          className={FIELD_CLASS}
                        >
                          <option value="">No Manager</option>
                          {agents
                            .filter((a) => a.id !== member.id)
                            .map((mgr) => (
                              <option key={mgr.id} value={mgr.id}>
                                Mgr: {mgr.name}
                              </option>
                            ))}
                        </SalonSelect>
                      </div>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-4 pt-1 border-t border-slate-100 dark:border-white/[0.06] text-[11px] font-medium text-slate-600 dark:text-zinc-300">
                    <label className="inline-flex items-center gap-1.5 cursor-pointer select-none min-h-[28px]">
                      <input
                        type="checkbox"
                        checked={Boolean(member.maskPhoneNumbers)}
                        onChange={(e) =>
                          handleUpdateAgentGovernance(member.id, { maskPhoneNumbers: e.target.checked })
                        }
                        disabled={!isWorkspaceAdmin || busyId === member.id}
                        className="rounded border-slate-300 dark:border-white/20 accent-[#008069]"
                      />
                      <span>Mask Phone</span>
                    </label>
                    <label className="inline-flex items-center gap-1.5 cursor-pointer select-none min-h-[28px]">
                      <input
                        type="checkbox"
                        checked={Boolean(member.maskPiiFields)}
                        onChange={(e) =>
                          handleUpdateAgentGovernance(member.id, { maskPiiFields: e.target.checked })
                        }
                        disabled={!isWorkspaceAdmin || busyId === member.id}
                        className="rounded border-slate-300 dark:border-white/20 accent-[#008069]"
                      />
                      <span>Mask PII/PHI</span>
                    </label>
                    <label className="inline-flex items-center gap-1.5 cursor-pointer select-none min-h-[28px]">
                      <input
                        type="checkbox"
                        checked={Boolean(member.canExportCsv)}
                        onChange={(e) =>
                          handleUpdateAgentGovernance(member.id, { canExportCsv: e.target.checked })
                        }
                        disabled={!isWorkspaceAdmin || busyId === member.id}
                        className="rounded border-slate-300 dark:border-white/20 accent-[#008069]"
                      />
                      <span>Allow CSV Export</span>
                    </label>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Missed-Call WhatsApp Fallback & Omnichannel Ingress */}
        <div className="pt-2 border-t border-slate-200/70 dark:border-white/[0.08] space-y-2.5">
          <div className="flex items-center justify-between gap-3">
            <div>
              <div className="text-xs font-semibold text-slate-800 dark:text-zinc-200">
                Unanswered Call → WhatsApp Fallback
              </div>
              <div className="text-[11px] text-slate-500 dark:text-zinc-400">
                Send an automatic WhatsApp follow-up 10s after a missed/no-answer outbound call
              </div>
            </div>
            <TahoeSwitch
              checked={settings.missedCallWhatsappFallbackEnabled !== false}
              onChange={(next) => onUpdateSettings({ missedCallWhatsappFallbackEnabled: next })}
              disabled={!isWorkspaceAdmin || saving}
              label="Unanswered Call WhatsApp Fallback"
              size="regular"
            />
          </div>
          <div className="p-2.5 rounded-lg bg-white/80 dark:bg-white/[0.04] border border-slate-200/70 dark:border-white/[0.08] text-[10.5px] font-mono text-slate-600 dark:text-zinc-400 space-y-1 break-all">
            <div>IG DM Webhook: POST /api/webhook/instagram?tenantSlug={tenant?.slug || 'tenant'}</div>
            <div>Portals (99acres / MagicBricks / Housing): POST /api/omnichannel/portal-lead</div>
          </div>
        </div>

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
                      slaAutoReassignEnabled: Boolean(settings.slaAutoReassignEnabled),
                      slaReassignMinutes: Number(settings.slaReassignMinutes ?? 5),
                      missedCallWhatsappFallbackEnabled: settings.missedCallWhatsappFallbackEnabled !== false,
                      allowMemberSelfConnectWhatsapp: allowMemberSelfConnectOn,
                    },
                  },
                  'Team routing, SLA & chat visibility saved'
                )
              }
              className="h-8 px-3.5 rounded-xl bg-[#008069] hover:bg-[#00725c] text-white text-xs font-semibold disabled:opacity-50 transition cursor-pointer"
            >
              {saving ? 'Saving' : 'Save Routing & Visibility'}
            </button>
          </div>
        )}
      </div>

      {/* Single-Number WhatsApp Business Profile Bar */}
      {!multiNumberOn && channels[0] && (
        <div className="p-3.5 rounded-xl bg-slate-50/75 dark:bg-white/[0.03] border border-slate-200/75 dark:border-white/[0.08] flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
              <Building2 className="w-3.5 h-3.5 text-[#008069] dark:text-teal-400 shrink-0" />
              <span className="whitespace-normal break-words">
                WhatsApp Business Profile · {channels[0].label}
              </span>
              <span className="text-[11px] font-mono font-medium text-slate-500 dark:text-zinc-400 tabular-nums">
                {channels[0].displayPhoneNumber}
              </span>
            </div>
            <p className="text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5 whitespace-normal break-words">
              {channels[0].businessProfile?.about
                ? channels[0].businessProfile.about
                : 'Update your public WhatsApp bio, address, description, email, and websites'}
            </p>
          </div>
          {isWorkspaceAdmin && (
            <button
              type="button"
              onClick={(e) => handleOpenProfileEditor(channels[0], e.currentTarget)}
              className="h-8 px-3 rounded-xl bg-white dark:bg-white/[0.06] border border-slate-200 dark:border-white/10 hover:bg-slate-100 dark:hover:bg-white/10 text-xs font-semibold text-slate-700 dark:text-zinc-200 inline-flex items-center gap-1.5 cursor-pointer shrink-0"
            >
              {isCoexConnectionMode(channels[0].connectionMode) ? (
                <>
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span>View WA Profile</span>
                </>
              ) : (
                <>
                  <Pencil className="w-3.5 h-3.5" />
                  <span>Edit WA Profile</span>
                </>
              )}
            </button>
          )}
        </div>
      )}

      {/* Connected WhatsApp Numbers & CoEx Hub */}
      {(multiNumberOn || isWorkspaceAdmin || canSelfConnectChannel || channels.length === 0) && (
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
              {(isWorkspaceAdmin || canSelfConnectChannel) && (
                <button
                  type="button"
                  onClick={() => setShowAddForm((prev) => !prev)}
                  className="h-8 px-2.5 rounded-xl bg-[#008069] hover:bg-[#00725c] text-white text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
                >
                  {showAddForm ? <X className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
                  {showAddForm ? 'Close Form' : isWorkspaceAdmin ? 'Add Number' : 'Connect My WhatsApp'}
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
                <div className="min-w-0">
                  <div className="text-xs font-bold text-slate-900 dark:text-white">
                    Meta Embedded Signup v5 (Auto-Detects Cloud API or App Coexistence)
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                    Meta automatically presents QR linking + 14-day history import for existing WhatsApp Business App numbers
                  </p>
                </div>
                <button
                  type="button"
                  disabled={launchingEmbeddedSignup || !metaAppId || !metaConfigId}
                  onClick={() => {
                    setPreflightOverrideLabel(undefined);
                    setPreflightOpen(true);
                  }}
                  data-tahoe-tooltip={
                    metaAppId && metaConfigId
                      ? 'Launch Meta Embedded Signup v5 (QR / OAuth)'
                      : 'Configure META_APP_ID, META_APP_SECRET & META_EMBEDDED_SIGNUP_CONFIG_ID to launch Meta signup'
                  }
                  className="h-8 px-3 rounded-xl border border-[#008069]/35 bg-[#008069]/10 hover:bg-[#008069]/15 text-[#008069] dark:text-teal-300 text-[11px] font-semibold disabled:opacity-45 cursor-pointer shrink-0"
                >
                  {launchingEmbeddedSignup ? 'Connecting Meta' : 'Connect via Meta v5'}
                </button>
              </div>

              <div className="p-2.5 rounded-lg bg-amber-50/80 dark:bg-amber-500/10 border border-amber-200/80 dark:border-amber-400/20 text-[11px] text-amber-900 dark:text-amber-200 space-y-1.5">
                <div className="font-semibold flex items-center gap-1.5">
                  <Info className="w-3.5 h-3.5 shrink-0" />
                  <span>Pre-Flight Checklist (Cloud API &amp; Coexistence)</span>
                </div>
                <div className="sm:hidden rounded-md bg-white/80 dark:bg-black/25 px-2 py-1 text-[10.5px] font-medium">
                  Best completed on desktop or laptop, or keep WhatsApp Business open on a second phone.
                </div>
                <ul className="list-disc pl-5 space-y-0.5 text-[10.5px]">
                  <li>
                    <strong>All numbers:</strong> Confirm you are signed into your Facebook Business admin account in this browser (with 2FA ready).
                  </li>
                  <li>
                    <strong>If keeping your existing WhatsApp Business App (Coexistence):</strong> Update the app, ensure <strong>Settings &gt; Account &gt; Business Platform</strong> is empty, and turn off Automatic Events and Automatic Labels before scanning the QR.
                  </li>
                  <li>
                    Chat history sync preference chosen during Coexistence setup is locked once connected.
                  </li>
                </ul>
              </div>

              <MetaPreflightConfirmModal
                isOpen={preflightOpen}
                onClose={() => setPreflightOpen(false)}
                launching={launchingEmbeddedSignup}
                onConfirmLaunch={() => {
                  setPreflightOpen(false);
                  void handleLaunchMetaEmbeddedSignup(preflightOverrideLabel);
                }}
              />

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 dark:text-zinc-300 mb-1">
                    Line Label
                  </label>
                  <input
                    type="text"
                    placeholder={isWorkspaceAdmin ? 'e.g. Reception Desk or Main Line' : 'e.g. Rohan Sharma - Personal Line'}
                    value={newLabel}
                    onChange={(e) => setNewLabel(e.target.value)}
                    className={FIELD_CLASS}
                    required
                  />
                </div>
                {isWorkspaceAdmin ? (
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
                ) : (
                  <div className="flex items-end">
                    <div className="w-full px-3 py-2 rounded-xl border border-slate-200/75 dark:border-white/[0.08] bg-slate-50/75 dark:bg-white/[0.04] text-[11px] text-slate-600 dark:text-zinc-300">
                      Automatically bound to your account (max 1 personal line)
                    </div>
                  </div>
                )}
              </div>

              {isWorkspaceAdmin && (
                <div className="pt-1 border-t border-slate-200/70 dark:border-white/[0.06] space-y-2.5">
                  <button
                    type="button"
                    onClick={() => setShowManualSandboxForm((prev) => !prev)}
                    className="text-[11px] font-semibold text-slate-500 dark:text-zinc-400 hover:text-slate-800 dark:hover:text-zinc-200 cursor-pointer"
                  >
                    {showManualSandboxForm ? 'Hide Manual Sandbox Entry' : 'Advanced: Manual Sandbox Entry'}
                  </button>

                  {showManualSandboxForm && (
                    <>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-700 dark:text-zinc-300 mb-1">
                            Manual Phone Number (Sandbox Fallback)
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
                            Manual Phone Number ID (Sandbox Fallback)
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
                            Manual Mode (Sandbox Only)
                          </label>
                          <SalonSelect
                            aria-label="Manual sandbox connection mode"
                            value={addMode}
                            onValueChange={(val) => setAddMode(val as 'cloud_api' | 'coex')}
                            className={FIELD_CLASS}
                          >
                            <option value="cloud_api">Cloud API (80/s)</option>
                            <option value="coex">App Coexistence (15/s)</option>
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
                        <div className="sm:col-span-2">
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
                    </>
                  )}
                </div>
              )}
            </form>
          )}

          {/* RED Quality Alert Banner */}
          {channels.some((c) => c.qualityRating === 'RED') && (
            <div className="p-3 rounded-xl bg-rose-50/90 dark:bg-rose-500/10 border border-rose-300/70 dark:border-rose-500/30 flex items-start gap-2.5 text-xs text-rose-800 dark:text-rose-200">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600 dark:text-rose-400" />
              <div className="space-y-0.5">
                <div className="font-bold">Channel Quality Rating Alert (RED)</div>
                <p className="text-[11px] leading-relaxed text-rose-700 dark:text-rose-300/90">
                  Meta marked one or more connected numbers RED. Outbound broadcast campaigns are automatically paused until quality recovers or template frequency is reduced.
                </p>
              </div>
            </div>
          )}

          {/* Channel Directory List */}
          <div className="space-y-2">
            {channels.map((ch) => {
              const isCoex = isCoexConnectionMode(ch.connectionMode);
              const isBusy = busyId === ch.channelId;
              const isChannelOwner = Boolean(currentUserId && ch.assignedAgentId && ch.assignedAgentId === currentUserId);
              const within24h =
                !ch.connectedAt || renderNowMs - new Date(ch.connectedAt).getTime() <= 24 * 60 * 60 * 1000;
              const canRetryHistorySync =
                isCoex &&
                within24h &&
                (ch.historySyncStatus === 'pending' ||
                  ch.historySyncStatus === 'in_progress' ||
                  ch.historySyncStatus === 'failed' ||
                  ch.historySyncStatus === 'not_requested');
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
                        className={`px-2 py-0.5 rounded-md border text-[10px] font-semibold tabular-nums ${
                          isCoex
                            ? 'bg-amber-50/90 border-amber-300/60 text-amber-800 dark:bg-amber-500/15 dark:border-amber-400/30 dark:text-amber-200'
                            : 'bg-teal-50/90 border-teal-300/60 text-teal-800 dark:bg-teal-500/15 dark:border-teal-400/30 dark:text-teal-200'
                        }`}
                      >
                        {isCoex
                          ? `CoEx · ${ch.throughputMps || 15}/s`
                          : `Cloud API · ${ch.throughputMps || 80}/s`}
                      </span>
                      {ch.healthStatus === 'needs_reauth' && (
                        <>
                          <span className="px-2 py-0.5 rounded-md border border-rose-300/60 bg-rose-50/90 text-rose-800 dark:bg-rose-500/15 dark:border-rose-400/30 dark:text-rose-200 text-[10px] font-semibold">
                            Needs Reauth (Meta 190)
                          </span>
                          {(isWorkspaceAdmin || isChannelOwner) && (
                            <button
                              type="button"
                              disabled={launchingEmbeddedSignup}
                              onClick={() => void handleLaunchMetaEmbeddedSignup(ch.label || ch.displayPhoneNumber)}
                              className="px-2 py-0.5 rounded-md bg-rose-600 hover:bg-rose-700 text-white text-[10px] font-semibold cursor-pointer transition disabled:opacity-60"
                            >
                              Re-authenticate
                            </button>
                          )}
                        </>
                      )}
                      {ch.healthStatus === 'disconnected' && (
                        <span className="px-2 py-0.5 rounded-md border border-rose-300/60 bg-rose-50/90 text-rose-800 dark:bg-rose-500/15 dark:border-rose-400/30 dark:text-rose-200 text-[10px] font-semibold">
                          Disconnected
                        </span>
                      )}
                      {(ch.status === 'offboarded_reconnecting' || ch.status === 'OFFBOARDED_RECONNECTING') && (
                        <span className="px-2 py-0.5 rounded-md border border-rose-300/70 bg-rose-50/95 text-rose-800 dark:bg-rose-500/15 dark:border-rose-400/30 dark:text-rose-200 text-[10px] font-semibold">
                          Offboarded · Reconnecting
                        </span>
                      )}
                      {ch.marketingMessagesApiEnabled && (
                        <span className="px-2 py-0.5 rounded-md border border-teal-300/60 bg-teal-50/90 text-teal-800 dark:bg-teal-500/15 dark:border-teal-400/30 dark:text-teal-200 text-[10px] font-semibold inline-flex items-center gap-1">
                          <Megaphone className="w-2.5 h-2.5" /> MM API
                        </span>
                      )}
                      {isCoex &&
                        (ch.coexSyncMode === 'existing_customers_only' ||
                          (ch.coexExcludedPhones?.length || 0) > 0) && (
                          <span className="px-2 py-0.5 rounded-md border border-slate-300/70 bg-slate-100/90 text-slate-700 dark:bg-white/10 dark:border-white/15 dark:text-zinc-200 text-[10px] font-semibold inline-flex items-center gap-1">
                            <Lock className="w-2.5 h-2.5" /> Private Filter
                          </span>
                        )}
                      {(ch.status === 'PAYMENT_ISSUE' || String(ch.circuitBreakerReason || '').includes('131042')) && (
                        <a
                          href="https://business.facebook.com/billing_hub/payment_settings"
                          target="_blank"
                          rel="noopener noreferrer"
                          className="px-2 py-0.5 rounded-md border border-rose-300/70 bg-rose-50/95 text-rose-800 dark:bg-rose-500/15 dark:border-rose-400/30 dark:text-rose-200 text-[10px] font-semibold hover:underline"
                        >
                          Meta Billing Needed (131042)
                        </a>
                      )}
                      {isCoex && ch.healthStatus !== 'disconnected' && (() => {
                        const ref = ch.lastAppActivityAt || ch.connectedAt;
                        if (!ref) return null;
                        const days = Math.floor((mountNowMs - new Date(ref).getTime()) / (24 * 60 * 60 * 1000));
                        if (days < 11) return null;
                        return (
                          <span
                            className={`px-2 py-0.5 rounded-md border text-[10px] font-semibold ${
                              days >= 14
                                ? 'border-rose-300/70 bg-rose-50/90 text-rose-800 dark:bg-rose-500/15 dark:border-rose-400/30 dark:text-rose-200'
                                : 'border-amber-300/70 bg-amber-50/90 text-amber-800 dark:bg-amber-500/15 dark:border-amber-400/30 dark:text-amber-200'
                            }`}
                          >
                            {days >= 14 ? `App Inactive ${days}d (Critical)` : `Open WA App (${days}/14d)`}
                          </span>
                        );
                      })()}
                      {isCoex && ch.historySyncStatus && ch.historySyncStatus !== 'not_requested' && (
                        <span className="px-2 py-0.5 rounded-md border border-slate-300/70 bg-slate-100/80 text-slate-700 dark:bg-white/10 dark:border-white/15 dark:text-zinc-200 text-[10px] font-semibold">
                          History: {ch.historySyncStatus.replace('_', ' ')}
                        </span>
                      )}
                      {ch.isDefault && (
                        <span className="px-2 py-0.5 rounded-full text-[10.5px] font-semibold bg-emerald-100/80 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300 inline-flex items-center gap-1">
                          <CheckCircle2 className="w-3 h-3" /> Default
                        </span>
                      )}
                      {ch.qualityRating && (
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10.5px] font-semibold inline-flex items-center gap-1 ${
                            ch.qualityRating === 'GREEN'
                              ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300'
                              : ch.qualityRating === 'YELLOW'
                              ? 'bg-amber-50 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300'
                              : 'bg-rose-50 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300'
                          }`}
                        >
                          Quality: {ch.qualityRating}
                        </span>
                      )}
                      {(ch.portfolioMessagingLimit || (ch as { messagingLimitTier?: string }).messagingLimitTier) && (
                        <span
                          className="px-2 py-0.5 rounded-full text-[10.5px] font-semibold bg-slate-100 text-slate-700 dark:bg-white/10 dark:text-zinc-200 tabular-nums"
                          data-tahoe-tooltip="WhatsApp Business Portfolio Messaging Limit"
                        >
                          Portfolio: {ch.portfolioMessagingLimit || (ch as { messagingLimitTier?: string }).messagingLimitTier}
                        </span>
                      )}
                      {ch.verifiedName && (
                        <span className="px-2 py-0.5 rounded-full text-[10.5px] font-medium bg-slate-100 text-slate-700 dark:bg-white/10 dark:text-zinc-200">
                          {ch.verifiedName}
                        </span>
                      )}
                      {ch.pendingDisplayName && (
                        <span className="px-2 py-0.5 rounded-full text-[10.5px] font-semibold bg-amber-50 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300">
                          Name {ch.newNameStatus || 'PENDING'}: {ch.pendingDisplayName}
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

                    {!isCoex && isWorkspaceAdmin && ch.pendingDisplayName && ch.newNameStatus === 'APPROVED' && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={(e) => handleOpenChannelControls(ch, e.currentTarget)}
                        className="h-8 px-2.5 rounded-xl bg-[#008069] hover:bg-[#00725c] text-white text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <KeyRound className="w-3 h-3" />
                        <span>Activate Approved Name</span>
                      </button>
                    )}

                    {(isWorkspaceAdmin || (isCoex && isChannelOwner)) && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={(e) => handleOpenChannelControls(ch, e.currentTarget)}
                        data-tahoe-tooltip="Portfolio Tier, Display Name, Marketing Messages API & CoEx Privacy Filter"
                        className="h-8 px-2.5 rounded-xl bg-slate-100 dark:bg-white/10 hover:bg-slate-200 dark:hover:bg-white/15 text-[11px] font-semibold text-slate-700 dark:text-zinc-200 inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Lock className="w-3 h-3" />
                        <span>Name &amp; Privacy</span>
                      </button>
                    )}

                    {isWorkspaceAdmin && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={(e) => handleOpenProfileEditor(ch, e.currentTarget)}
                        data-tahoe-tooltip={
                          isCoex
                            ? 'Coexistence profile is edited in WhatsApp Business App'
                            : 'Edit WhatsApp Business Profile'
                        }
                        className="h-8 px-2.5 rounded-xl bg-slate-100 dark:bg-white/10 hover:bg-slate-200 dark:hover:bg-white/15 text-[11px] font-semibold text-slate-700 dark:text-zinc-200 inline-flex items-center gap-1 cursor-pointer"
                      >
                        {isCoex ? <ShieldCheck className="w-3 h-3" /> : <Pencil className="w-3 h-3" />}
                        <span>{isCoex ? 'View Profile' : 'WA Profile'}</span>
                      </button>
                    )}

                    {(isWorkspaceAdmin || isChannelOwner) && canRetryHistorySync && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleRetryHistorySync(ch.channelId)}
                        className="h-8 px-2.5 rounded-xl bg-slate-100 dark:bg-white/10 hover:bg-slate-200 dark:hover:bg-white/15 text-[11px] font-semibold text-slate-700 dark:text-zinc-200 inline-flex items-center gap-1 cursor-pointer"
                      >
                        <RefreshCw className={`w-3 h-3 ${isBusy ? 'animate-spin' : ''}`} />
                        <span>Retry History Sync</span>
                      </button>
                    )}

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

                    {isWorkspaceAdmin && (
                      confirmDeleteId === ch.channelId ? (
                        <div className="inline-flex items-center gap-1.5 flex-wrap">
                          {channels.length <= 1 && (
                            <span className="text-[10.5px] font-medium text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-500/15 border border-amber-200/80 dark:border-amber-400/25 px-2 py-0.5 rounded-lg">
                              Stops WhatsApp messaging until you reconnect
                            </span>
                          )}
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleRemoveChannel(ch.channelId)}
                            className="h-8 px-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                          >
                            <Check className="w-3 h-3" /> Confirm
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => setConfirmDeleteId(null)}
                            className="h-8 px-2.5 rounded-xl bg-slate-100 dark:bg-white/10 hover:bg-slate-200 dark:hover:bg-white/15 text-slate-700 dark:text-zinc-200 text-[11px] font-semibold cursor-pointer disabled:opacity-50"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => setConfirmDeleteId(ch.channelId)}
                          aria-label={`Disconnect ${ch.label}`}
                          data-tahoe-tooltip={
                            channels.length <= 1
                              ? 'Disconnect WhatsApp number'
                              : ch.isDefault
                              ? 'Disconnect default number (next line becomes default)'
                              : 'Remove secondary number'
                          }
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

      {/* Team Invites & Member Onboarding (Workspace Admin) */}
      {isWorkspaceAdmin && (
        <div className="p-3.5 rounded-xl bg-slate-50/75 dark:bg-white/[0.03] border border-slate-200/75 dark:border-white/[0.08] space-y-3">
          <div>
            <div className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
              <MailPlus className="w-3.5 h-3.5 text-[#008069] dark:text-teal-400" />
              <span>Team Invites &amp; Member Number Onboarding</span>
            </div>
            <p className="text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5">
              Invited teammates join your active plan (paywall bypassed) and can connect their own WhatsApp Business App number directly from Settings
            </p>
          </div>

          {teamNotice && (
            <div
              className={`px-3 py-2 rounded-xl text-xs font-medium border ${
                teamNotice.type === 'success'
                  ? 'bg-emerald-50 dark:bg-emerald-500/10 border-emerald-200 dark:border-emerald-500/25 text-emerald-800 dark:text-emerald-200'
                  : 'bg-rose-50 dark:bg-rose-500/10 border-rose-200 dark:border-rose-500/25 text-rose-700 dark:text-rose-200'
              }`}
            >
              {teamNotice.text}
            </div>
          )}

          <form onSubmit={handleCreateTeamInvite} className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-end">
            <div className="sm:col-span-3">
              <label className="block text-[11px] font-semibold text-slate-700 dark:text-zinc-300 mb-1">
                Name
              </label>
              <input
                type="text"
                placeholder="e.g. Rohan Sharma"
                value={inviteName}
                onChange={(e) => setInviteName(e.target.value)}
                className={FIELD_CLASS}
              />
            </div>
            <div className="sm:col-span-4">
              <label className="block text-[11px] font-semibold text-slate-700 dark:text-zinc-300 mb-1">
                Email
              </label>
              <input
                type="email"
                placeholder="rep@company.com"
                value={inviteEmail}
                onChange={(e) => setInviteEmail(e.target.value)}
                className={FIELD_CLASS}
                required
              />
            </div>
            <div className="sm:col-span-3">
              <label className="block text-[11px] font-semibold text-slate-700 dark:text-zinc-300 mb-1">
                Role
              </label>
              <SalonSelect
                aria-label="Team invite role"
                value={inviteRole}
                onValueChange={setInviteRole}
                className={FIELD_CLASS}
              >
                <option value="sales_rep">Sales Rep (Own WhatsApp)</option>
                <option value="event_host">Event / Wedding Host</option>
                <option value="manager">Manager</option>
                <option value="agent">Team Agent</option>
                <option value="viewer">Viewer (Read-Only)</option>
                <option value="super_admin">Super Admin</option>
              </SalonSelect>
            </div>
            <div className="sm:col-span-2">
              <button
                type="submit"
                disabled={sendingInvite}
                className="w-full h-[34px] px-3 rounded-xl bg-[#008069] hover:bg-[#00725c] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-50 cursor-pointer"
              >
                <MailPlus className="w-3.5 h-3.5" />
                <span>{sendingInvite ? 'Sending' : 'Invite'}</span>
              </button>
            </div>
          </form>

          {teamInvites.length > 0 && (
            <div className="space-y-1.5 pt-1">
              <div className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300 tabular-nums">
                Pending Invites ({teamInvites.length})
              </div>
              <div className="space-y-1.5">
                {teamInvites.map((inv) => (
                  <div
                    key={inv.id}
                    className="px-3 py-2 rounded-xl bg-white dark:bg-[#14151a] border border-slate-200/75 dark:border-white/[0.08] flex flex-wrap items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-slate-900 dark:text-white whitespace-normal break-words">
                        {inv.name ? `${inv.name} · ` : ''}
                        <span className="font-mono text-[11px]">{inv.email}</span>
                      </div>
                      <div className="text-[10.5px] text-slate-500 dark:text-zinc-400">
                        Role: <span className="font-semibold">{inv.role}</span>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => void handleCopyInviteUrl(inv)}
                        className="h-7 px-2.5 rounded-lg bg-slate-100 dark:bg-white/10 hover:bg-slate-200 dark:hover:bg-white/15 text-[11px] font-semibold text-slate-700 dark:text-zinc-200 inline-flex items-center gap-1 cursor-pointer"
                      >
                        {copiedInviteId === inv.id ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
                        <span>{copiedInviteId === inv.id ? 'Copied' : 'Copy Link'}</span>
                      </button>
                      <button
                        type="button"
                        disabled={busyId === inv.id}
                        onClick={() => void handleRevokePendingInvite(inv.id)}
                        aria-label={`Revoke invite for ${inv.email}`}
                        data-tahoe-tooltip="Revoke invite"
                        className="h-7 w-7 rounded-lg bg-slate-100 dark:bg-white/10 hover:bg-rose-50 dark:hover:bg-rose-500/20 text-slate-500 hover:text-rose-600 flex items-center justify-center cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {teamMembers.length > 0 && (
            <div className="space-y-1.5 pt-1">
              <div className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300 tabular-nums">
                Active Members ({teamMembers.length})
              </div>
              <div className="space-y-1.5">
                {teamMembers.map((mem) => {
                  const isSelf = Boolean(currentUserId && mem.userId === currentUserId);
                  const boundCount = mem.assignedChannelIds?.length || 0;
                  return (
                    <div
                      key={mem.membershipId}
                      className="px-3 py-2 rounded-xl bg-white dark:bg-[#14151a] border border-slate-200/75 dark:border-white/[0.08] flex flex-wrap items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-slate-900 dark:text-white whitespace-normal break-words">
                          {mem.name || mem.email}{' '}
                          <span className="font-mono text-[11px] font-normal text-slate-500 dark:text-zinc-400">
                            ({mem.email})
                          </span>
                        </div>
                        <div className="text-[10.5px] text-slate-500 dark:text-zinc-400 tabular-nums">
                          {mem.role} · {boundCount > 0 ? `${boundCount} WhatsApp line${boundCount === 1 ? '' : 's'} bound` : 'No dedicated number yet'}
                        </div>
                      </div>
                      {!isSelf && mem.role !== 'owner' && (
                        <button
                          type="button"
                          onClick={(e) =>
                            setRevokeMemberTarget({
                              userId: mem.userId,
                              name: mem.name || mem.email,
                              anchorEl: e.currentTarget,
                            })
                          }
                          className="h-7 px-2.5 rounded-lg bg-slate-100 dark:bg-white/10 hover:bg-rose-50 dark:hover:bg-rose-500/20 text-[11px] font-semibold text-slate-700 hover:text-rose-700 dark:text-zinc-200 dark:hover:text-rose-300 inline-flex items-center gap-1 cursor-pointer shrink-0"
                        >
                          <UserMinus className="w-3 h-3" />
                          <span>Revoke Access</span>
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          <TahoeConfirmPopover
            open={Boolean(revokeMemberTarget)}
            title={`Revoke ${revokeMemberTarget?.name || 'member'}?`}
            description="Their workspace login will be blocked immediately while all historical chats remain preserved for your team. Any CoEx WhatsApp Business App number should be disconnected from their phone Settings > Account > Business Platform."
            confirmLabel="Revoke Access"
            tone="danger"
            isBusy={revokingMember}
            anchorEl={revokeMemberTarget?.anchorEl || null}
            onConfirm={handleConfirmRevokeMember}
            onCancel={() => setRevokeMemberTarget(null)}
          />
        </div>
      )}

      {/* WhatsApp Business Profile Editor Popover */}
      <TahoeAnchoredPopover
        open={Boolean(editingProfileChannel)}
        anchorEl={profileAnchorEl}
        onClose={() => setEditingProfileChannel(null)}
        preferredPlacement="bottom-end"
        width={400}
        maxHeight={560}
        mobileMode="sheet"
        showArrow={false}
        role="dialog"
        ariaLabel="Edit WhatsApp Business Profile"
      >
        <form onSubmit={handleSaveChannelProfile} className="p-3.5 space-y-2.5 text-xs">
          <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-slate-200/70 dark:border-white/[0.08]">
            <div className="min-w-0">
              <div className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                <Building2 className="w-3.5 h-3.5 text-[#008069] dark:text-teal-400 shrink-0" />
                <span>WhatsApp Business Profile</span>
              </div>
              {editingProfileChannel && (
                <div className="text-[10.5px] text-slate-500 dark:text-zinc-400 tabular-nums">
                  {editingProfileChannel.label} · {editingProfileChannel.displayPhoneNumber}
                </div>
              )}
            </div>
            <button
              type="button"
              onClick={() => setEditingProfileChannel(null)}
              aria-label="Close WhatsApp profile editor"
              data-tahoe-tooltip="Close"
              className="h-7 w-7 rounded-lg inline-flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          {loadingProfile ? (
            <div className="py-6 text-center text-xs text-slate-500 dark:text-zinc-400">
              Loading WhatsApp profile details
            </div>
          ) : (() => {
            const isEditingCoex = isCoexConnectionMode(editingProfileChannel?.connectionMode);
            return (
            <>
              {isEditingCoex && (
                <div className="p-2.5 rounded-lg bg-amber-50/90 dark:bg-amber-500/10 border border-amber-200/80 dark:border-amber-400/25 text-[11px] text-amber-900 dark:text-amber-200 flex items-start gap-2">
                  <ShieldCheck className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                  <span>
                    Read-only for Coexistence lines: Edit your Display Name, Photo, and About directly inside the WhatsApp Business App on your phone.
                  </span>
                </div>
              )}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-[11px] font-semibold text-slate-700 dark:text-zinc-300">
                    About / Bio
                  </label>
                  <span className="text-[10px] text-slate-400 tabular-nums">
                    {profileForm.about.length}/139
                  </span>
                </div>
                <input
                  type="text"
                  maxLength={139}
                  disabled={isEditingCoex}
                  value={profileForm.about}
                  onChange={(e) => setProfileForm((p) => ({ ...p, about: e.target.value }))}
                  placeholder="Short WhatsApp status bio"
                  className={`${FIELD_CLASS} disabled:opacity-65`}
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-[11px] font-semibold text-slate-700 dark:text-zinc-300">
                    Description
                  </label>
                  <span className="text-[10px] text-slate-400 tabular-nums">
                    {profileForm.description.length}/512
                  </span>
                </div>
                <textarea
                  rows={2}
                  maxLength={512}
                  disabled={isEditingCoex}
                  value={profileForm.description}
                  onChange={(e) => setProfileForm((p) => ({ ...p, description: e.target.value }))}
                  placeholder="Business overview, hours, or services"
                  className={`${FIELD_CLASS} resize-none disabled:opacity-65`}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 dark:text-zinc-300 mb-1">
                    Category Vertical
                  </label>
                  <SalonSelect
                    aria-label="WhatsApp Business category"
                    disabled={isEditingCoex}
                    value={profileForm.vertical}
                    onValueChange={(val) => setProfileForm((p) => ({ ...p, vertical: val }))}
                    className={FIELD_CLASS}
                  >
                    <option value="BEAUTY">Beauty, Spa &amp; Salon</option>
                    <option value="HEALTH">Medical &amp; Health</option>
                    <option value="REAL_ESTATE">Real Estate</option>
                    <option value="PROF_SERVICES">Professional Services</option>
                    <option value="RETAIL">Retail &amp; Shopping</option>
                    <option value="EVENT_PLAN">Event Planning</option>
                    <option value="OTHER">Other</option>
                  </SalonSelect>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 dark:text-zinc-300 mb-1">
                    Contact Email
                  </label>
                  <input
                    type="email"
                    maxLength={128}
                    disabled={isEditingCoex}
                    value={profileForm.email}
                    onChange={(e) => setProfileForm((p) => ({ ...p, email: e.target.value }))}
                    placeholder="desk@business.com"
                    className={`${FIELD_CLASS} disabled:opacity-65`}
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-700 dark:text-zinc-300 mb-1">
                  Business Address
                </label>
                <input
                  type="text"
                  maxLength={256}
                  disabled={isEditingCoex}
                  value={profileForm.address}
                  onChange={(e) => setProfileForm((p) => ({ ...p, address: e.target.value }))}
                  placeholder="Street, Locality, City"
                  className={`${FIELD_CLASS} disabled:opacity-65`}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 dark:text-zinc-300 mb-1">
                    Primary Website
                  </label>
                  <input
                    type="url"
                    maxLength={256}
                    disabled={isEditingCoex}
                    value={profileForm.website1}
                    onChange={(e) => setProfileForm((p) => ({ ...p, website1: e.target.value }))}
                    placeholder="https://example.com"
                    className={`${FIELD_CLASS} disabled:opacity-65`}
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 dark:text-zinc-300 mb-1">
                    Secondary Website
                  </label>
                  <input
                    type="url"
                    maxLength={256}
                    disabled={isEditingCoex}
                    value={profileForm.website2}
                    onChange={(e) => setProfileForm((p) => ({ ...p, website2: e.target.value }))}
                    placeholder="https://booking.example.com"
                    className={`${FIELD_CLASS} disabled:opacity-65`}
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-1.5 border-t border-slate-200/70 dark:border-white/[0.08]">
                <button
                  type="button"
                  onClick={() => setEditingProfileChannel(null)}
                  className="min-h-[44px] sm:min-h-0 sm:h-8 px-3 rounded-xl text-xs font-semibold text-slate-600 dark:text-zinc-300 hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer"
                >
                  {isEditingCoex ? 'Close' : 'Cancel'}
                </button>
                {!isEditingCoex && (
                  <button
                    type="submit"
                    disabled={savingProfile}
                    className="min-h-[44px] sm:min-h-0 sm:h-8 px-3.5 rounded-xl bg-[#008069] hover:bg-[#00725c] text-white text-xs font-semibold disabled:opacity-50 cursor-pointer"
                  >
                    {savingProfile ? 'Saving' : 'Save Profile'}
                  </button>
                )}
              </div>
            </>
            );
          })()}
        </form>
      </TahoeAnchoredPopover>

      {/* Channel Controls Popover: Portfolio Limit, Display Name, MM API & CoEx Privacy */}
      <TahoeAnchoredPopover
        open={Boolean(editingControlsChannel)}
        anchorEl={controlsAnchorEl}
        onClose={() => setEditingControlsChannel(null)}
        preferredPlacement="bottom-end"
        width={420}
        maxHeight={620}
        mobileMode="sheet"
        showArrow={false}
        role="dialog"
        ariaLabel="WhatsApp channel controls"
      >
        {editingControlsChannel && (() => {
          const isCtrlCoex = isCoexConnectionMode(editingControlsChannel.connectionMode);
          const portfolioTier =
            editingControlsChannel.portfolioMessagingLimit ||
            editingControlsChannel.messagingLimitTier ||
            'TIER_250';
          return (
            <div className="p-3.5 space-y-3 text-xs">
              <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-slate-200/70 dark:border-white/[0.08]">
                <div className="min-w-0">
                  <div className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                    <Lock className="w-3.5 h-3.5 text-[#008069] dark:text-teal-400 shrink-0" />
                    <span>Channel Name, Tier &amp; Privacy</span>
                  </div>
                  <div className="text-[10.5px] text-slate-500 dark:text-zinc-400 tabular-nums">
                    {editingControlsChannel.label} · {editingControlsChannel.displayPhoneNumber}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setEditingControlsChannel(null)}
                  aria-label="Close channel controls"
                  className="h-7 w-7 rounded-lg inline-flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer shrink-0"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>

              {/* 1. Portfolio Messaging Limit */}
              <div className="p-2.5 rounded-xl bg-slate-50/90 dark:bg-white/[0.04] border border-slate-200/70 dark:border-white/[0.08] flex items-center justify-between gap-2">
                <div>
                  <div className="text-[11px] font-semibold text-slate-900 dark:text-white">
                    Portfolio Messaging Limit
                  </div>
                  <div className="text-[10.5px] text-slate-500 dark:text-zinc-400 tabular-nums">
                    {portfolioTier}
                    {editingControlsChannel.verifiedName
                      ? ` · Verified: ${editingControlsChannel.verifiedName}`
                      : ''}
                  </div>
                </div>
                <button
                  type="button"
                  disabled={refreshingPortfolioId === editingControlsChannel.channelId}
                  onClick={() => void handleRefreshPortfolioLimit(editingControlsChannel)}
                  className="min-h-[36px] px-2.5 py-1 rounded-xl bg-white dark:bg-white/10 border border-slate-200/80 dark:border-white/15 text-[11px] font-semibold text-slate-700 dark:text-zinc-200 hover:bg-slate-100 dark:hover:bg-white/15 inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                >
                  <RefreshCw
                    className={`w-3 h-3 ${
                      refreshingPortfolioId === editingControlsChannel.channelId ? 'animate-spin' : ''
                    }`}
                  />
                  <span>Sync Tier</span>
                </button>
              </div>

              {/* 2. Cloud API Display Name & Guided /register Activation */}
              {isWorkspaceAdmin && (
                <div className="p-2.5 rounded-xl bg-slate-50/90 dark:bg-white/[0.04] border border-slate-200/70 dark:border-white/[0.08] space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold text-slate-900 dark:text-white">
                      WhatsApp Display Name
                    </span>
                    {editingControlsChannel.newNameStatus && (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-50 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300">
                        {editingControlsChannel.newNameStatus}
                      </span>
                    )}
                  </div>
                  {isCtrlCoex ? (
                    <p className="text-[10.5px] text-slate-500 dark:text-zinc-400">
                      CoEx numbers update their display name inside the WhatsApp Business App on mobile.
                    </p>
                  ) : (
                    <>
                      <form onSubmit={handleSubmitDisplayName} className="flex items-center gap-1.5">
                        <input
                          type="text"
                          value={displayNameInput}
                          onChange={(e) => setDisplayNameInput(e.target.value)}
                          placeholder="Verified Brand Display Name"
                          maxLength={120}
                          className={FIELD_CLASS}
                        />
                        <button
                          type="submit"
                          disabled={savingControls || !displayNameInput.trim()}
                          className="min-h-[36px] px-3 rounded-xl bg-[#008069] hover:bg-[#00725c] text-white text-[11px] font-semibold shrink-0 disabled:opacity-50 cursor-pointer"
                        >
                          Submit
                        </button>
                      </form>

                      {(editingControlsChannel.pendingDisplayName ||
                        editingControlsChannel.newNameStatus === 'APPROVED') && (
                        <form
                          onSubmit={handleActivateDisplayName}
                          className="pt-2 border-t border-slate-200/60 dark:border-white/[0.08] space-y-1.5"
                        >
                          <div className="text-[10.5px] font-medium text-slate-700 dark:text-zinc-300">
                            {editingControlsChannel.newNameStatus === 'APPROVED'
                              ? `Approved name "${editingControlsChannel.pendingDisplayName}" ready — enter 6-digit PIN to call /register:`
                              : `Pending "${editingControlsChannel.pendingDisplayName}" — once Meta approves, enter your 6-digit 2FA PIN to activate:`}
                          </div>
                          <div className="flex items-center gap-1.5">
                            <input
                              type="password"
                              inputMode="numeric"
                              maxLength={6}
                              value={activatePinInput}
                              onChange={(e) => setActivatePinInput(e.target.value.replace(/\D/g, '').slice(0, 6))}
                              placeholder="6-digit PIN"
                              className={FIELD_CLASS}
                            />
                            <button
                              type="submit"
                              disabled={savingControls || activatePinInput.length !== 6}
                              className="min-h-[36px] px-3 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-[11px] font-semibold inline-flex items-center gap-1 shrink-0 disabled:opacity-50 cursor-pointer"
                            >
                              <KeyRound className="w-3 h-3" />
                              <span>Activate Approved Name</span>
                            </button>
                          </div>
                        </form>
                      )}
                    </>
                  )}
                </div>
              )}

              {/* 3. Opt-In Marketing Messages API */}
              {isWorkspaceAdmin && (
                <div className="p-2.5 rounded-xl bg-slate-50/90 dark:bg-white/[0.04] border border-slate-200/70 dark:border-white/[0.08] flex items-center justify-between gap-3">
                  <div>
                    <div className="text-[11px] font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                      <Megaphone className="w-3 h-3 text-[#008069] dark:text-teal-400" />
                      <span>Marketing Messages API (Opt-In)</span>
                    </div>
                    <p className="text-[10.5px] text-slate-500 dark:text-zinc-400 mt-0.5">
                      Route MARKETING templates via /marketing_messages when WABA is opted in (off by default).
                    </p>
                  </div>
                  <TahoeSwitch
                    checked={marketingMessagesApiInput}
                    onChange={(checked) => void handleToggleMarketingMessagesApi(checked)}
                    disabled={savingControls}
                    label="Enable Marketing Messages API"
                  />
                </div>
              )}

              {/* 4. CoEx Personal Chat Privacy Filter */}
              <form
                onSubmit={handleSaveCoexPrivacy}
                className="p-2.5 rounded-xl bg-slate-50/90 dark:bg-white/[0.04] border border-slate-200/70 dark:border-white/[0.08] space-y-2"
              >
                <div>
                  <div className="text-[11px] font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                    <Lock className="w-3 h-3 text-[#008069] dark:text-teal-400" />
                    <span>CoEx Personal Chat Privacy</span>
                  </div>
                  <p className="text-[10.5px] text-slate-500 dark:text-zinc-400 mt-0.5">
                    Default All keeps full sync. Restrict to existing CRM contacts or block personal/family numbers from syncing.
                  </p>
                </div>
                <SalonSelect
                  aria-label="CoEx Personal Chat Sync Mode"
                  value={coexSyncModeInput}
                  onValueChange={(val) =>
                    setCoexSyncModeInput(val === 'existing_customers_only' ? 'existing_customers_only' : 'all')
                  }
                  className={FIELD_CLASS}
                >
                  <option value="all">Sync All Chats (Default)</option>
                  <option value="existing_customers_only">Sync Existing CRM Customers Only</option>
                </SalonSelect>
                <div>
                  <label className="block text-[10.5px] font-semibold text-slate-700 dark:text-zinc-300 mb-1">
                    Excluded Personal Phone Numbers (E.164, comma-separated)
                  </label>
                  <textarea
                    rows={2}
                    value={coexExcludedPhonesInput}
                    onChange={(e) => setCoexExcludedPhonesInput(e.target.value)}
                    placeholder="+919820012345, +919820099999"
                    className={`${FIELD_CLASS} resize-none`}
                  />
                </div>
                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={savingControls}
                    className="min-h-[36px] px-3 rounded-xl bg-[#008069] hover:bg-[#00725c] text-white text-[11px] font-semibold disabled:opacity-50 cursor-pointer"
                  >
                    {savingControls ? 'Saving' : 'Save Privacy Filter'}
                  </button>
                </div>
              </form>
            </div>
          );
        })()}
      </TahoeAnchoredPopover>

      {/* Lead Links, QR Code & Website Chat Widget */}
      <div className="p-3.5 rounded-xl bg-slate-50/75 dark:bg-white/[0.03] border border-slate-200/75 dark:border-white/[0.08] space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h5 className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
              <QrCode className="w-3.5 h-3.5 text-[#008069] dark:text-teal-400" />
              <span>Lead Links, QR Code &amp; Website Chat Widget</span>
            </h5>
            <p className="text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5">
              Generate scannable wa.me QR links per WhatsApp number and embed a floating lead capture widget on your website
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-[1fr_auto] gap-4 items-start">
          {/* Left: wa.me Link Builder & Widget Config */}
          <div className="space-y-3 min-w-0">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 dark:text-zinc-300 mb-1">
                  WhatsApp Channel Number
                </label>
                {leadChannelOptions.length > 0 ? (
                  <SalonSelect
                    aria-label="WhatsApp channel for lead link"
                    value={activeLeadChannel?.channelId || ''}
                    onValueChange={(val) => setSelectedLeadChannelId(val)}
                    className={FIELD_CLASS}
                  >
                    {leadChannelOptions.map((ch) => (
                      <option key={ch.channelId} value={ch.channelId}>
                        {ch.label} ({ch.displayPhoneNumber})
                      </option>
                    ))}
                  </SalonSelect>
                ) : (
                  <div className="px-3 py-2 rounded-xl border border-slate-200/80 dark:border-white/[0.10] bg-white/60 dark:bg-white/[0.04] text-xs text-slate-500 dark:text-zinc-400">
                    No WhatsApp number connected yet
                  </div>
                )}
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-700 dark:text-zinc-300 mb-1">
                  Prefilled WhatsApp Greeting
                </label>
                <input
                  type="text"
                  value={waGreeting}
                  onChange={(e) => setWaGreeting(e.target.value)}
                  placeholder="Hi! I would like to book an appointment."
                  className={FIELD_CLASS}
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-700 dark:text-zinc-300 mb-1">
                Direct Lead Link (wa.me)
              </label>
              <div className="flex items-center gap-2">
                <div className="flex-1 min-w-0 px-3 py-2 rounded-xl border border-slate-200/80 dark:border-white/[0.10] bg-white dark:bg-[#14151a] text-[11px] font-mono text-slate-700 dark:text-zinc-200 break-all">
                  {waLeadLink || 'Connect a WhatsApp number with digits to generate a wa.me link'}
                </div>
                <button
                  type="button"
                  disabled={!waLeadLink}
                  onClick={() => handleCopyText(waLeadLink, 'waLink')}
                  className="h-8 px-3 rounded-xl bg-white dark:bg-white/[0.08] border border-slate-200 dark:border-white/10 hover:bg-slate-100 dark:hover:bg-white/15 text-[11px] font-semibold text-slate-700 dark:text-zinc-200 inline-flex items-center gap-1.5 disabled:opacity-45 cursor-pointer shrink-0"
                >
                  {copiedLeadKey === 'waLink' ? (
                    <Check className="w-3.5 h-3.5 text-emerald-600" />
                  ) : (
                    <Link2 className="w-3.5 h-3.5" />
                  )}
                  <span>{copiedLeadKey === 'waLink' ? 'Copied' : 'Copy Link'}</span>
                </button>
              </div>
            </div>
          </div>

          {/* Right: Live SVG QR Preview & Download */}
          <div className="p-3 rounded-xl bg-white dark:bg-[#14151a] border border-slate-200/75 dark:border-white/[0.08] flex flex-col items-center gap-2.5 shrink-0">
            {qrMatrix.length > 0 ? (
              <svg
                ref={qrSvgRef}
                width={136}
                height={136}
                viewBox={`0 0 ${qrMatrix.length + 8} ${qrMatrix.length + 8}`}
                shapeRendering="crispEdges"
                role="img"
                aria-label="WhatsApp Lead QR Code"
                className="rounded-lg border border-slate-200/70 dark:border-white/10"
              >
                <rect x={0} y={0} width={qrMatrix.length + 8} height={qrMatrix.length + 8} fill="#ffffff" />
                {qrMatrix.map((row, r) =>
                  row.map((dark, c) =>
                    dark ? (
                      <rect
                        key={`${r}-${c}`}
                        x={c + 4}
                        y={r + 4}
                        width={1}
                        height={1}
                        fill="#0f172a"
                      />
                    ) : null
                  )
                )}
              </svg>
            ) : (
              <div className="w-[136px] h-[136px] rounded-lg border border-dashed border-slate-300 dark:border-white/15 flex items-center justify-center text-[11px] text-slate-400 text-center px-2">
                No phone digits for QR
              </div>
            )}
            <button
              type="button"
              disabled={qrMatrix.length === 0}
              onClick={handleDownloadQrSvg}
              className="w-full h-8 px-2.5 rounded-xl bg-slate-100 dark:bg-white/10 hover:bg-slate-200 dark:hover:bg-white/15 text-[11px] font-semibold text-slate-700 dark:text-zinc-200 inline-flex items-center justify-center gap-1.5 disabled:opacity-45 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Download SVG</span>
            </button>
          </div>
        </div>

        {/* Website Chat Widget Configuration */}
        <div className="pt-3 border-t border-slate-200/70 dark:border-white/[0.08] space-y-3">
          {widgetNotice && (
            <div
              className={`px-3 py-2 rounded-xl text-xs font-medium border ${
                widgetNotice.type === 'success'
                  ? 'bg-emerald-50 dark:bg-emerald-500/10 border-emerald-200 dark:border-emerald-500/25 text-emerald-800 dark:text-emerald-200'
                  : 'bg-rose-50 dark:bg-rose-500/10 border-rose-200 dark:border-rose-500/25 text-rose-700 dark:text-rose-200'
              }`}
            >
              {widgetNotice.text}
            </div>
          )}

          <div className="flex items-center justify-between gap-4">
            <div>
              <div className="text-xs font-semibold text-slate-900 dark:text-zinc-100">
                Enable Floating Website Chat Widget
              </div>
              <p className="text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5">
                Show a branded WhatsApp lead launcher on external websites using the embed script below
              </p>
            </div>
            <TahoeSwitch
              checked={widgetConfig.enabled}
              onChange={(next) => setWidgetConfig((prev) => ({ ...prev, enabled: next }))}
              disabled={!isWorkspaceAdmin || savingWidget}
              label="Enable Website Chat Widget"
              size="regular"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <div>
              <label className="block text-[11px] font-semibold text-slate-700 dark:text-zinc-300 mb-1">
                Accent Color
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  aria-label="Widget accent color picker"
                  value={widgetConfig.accentColor}
                  onChange={(e) =>
                    setWidgetConfig((prev) => ({ ...prev, accentColor: e.target.value }))
                  }
                  disabled={!isWorkspaceAdmin}
                  className="w-8 h-8 rounded-lg border border-slate-200 dark:border-white/15 bg-transparent cursor-pointer shrink-0"
                />
                <input
                  type="text"
                  value={widgetConfig.accentColor}
                  onChange={(e) =>
                    setWidgetConfig((prev) => ({ ...prev, accentColor: e.target.value }))
                  }
                  disabled={!isWorkspaceAdmin}
                  placeholder="#25D366"
                  className={`${FIELD_CLASS} font-mono`}
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-700 dark:text-zinc-300 mb-1">
                Launcher Position
              </label>
              <SalonSegmentedControl
                layoutId="profile-widget-position"
                ariaLabel="Widget screen position"
                compact={false}
                equalWidth
                className="w-full"
                value={widgetConfig.position}
                onChange={(val) => {
                  if (!isWorkspaceAdmin) return;
                  setWidgetConfig((prev) => ({
                    ...prev,
                    position: val as 'bottom-right' | 'bottom-left',
                  }));
                }}
                options={[
                  { value: 'bottom-left', label: 'Bottom Left' },
                  { value: 'bottom-right', label: 'Bottom Right' },
                ]}
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-700 dark:text-zinc-300 mb-1">
                Welcome Prompt
              </label>
              <input
                type="text"
                maxLength={300}
                value={widgetConfig.welcomeText}
                onChange={(e) =>
                  setWidgetConfig((prev) => ({ ...prev, welcomeText: e.target.value }))
                }
                disabled={!isWorkspaceAdmin}
                placeholder="Hi! Chat with us on WhatsApp."
                className={FIELD_CLASS}
              />
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-700 dark:text-zinc-300 mb-1">
              Website Embed Script Tag
            </label>
            <div className="flex flex-col sm:flex-row sm:items-center gap-2">
              <div className="flex-1 min-w-0 px-3 py-2 rounded-xl border border-slate-200/80 dark:border-white/[0.10] bg-white dark:bg-[#14151a] text-[11px] font-mono text-slate-700 dark:text-zinc-200 break-all">
                {widgetEmbedScript}
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => handleCopyText(widgetEmbedScript, 'embedScript')}
                  className="h-8 px-3 rounded-xl bg-white dark:bg-white/[0.08] border border-slate-200 dark:border-white/10 hover:bg-slate-100 dark:hover:bg-white/15 text-[11px] font-semibold text-slate-700 dark:text-zinc-200 inline-flex items-center gap-1.5 cursor-pointer"
                >
                  {copiedLeadKey === 'embedScript' ? (
                    <Check className="w-3.5 h-3.5 text-emerald-600" />
                  ) : (
                    <Code2 className="w-3.5 h-3.5" />
                  )}
                  <span>{copiedLeadKey === 'embedScript' ? 'Copied' : 'Copy Embed'}</span>
                </button>
                {isWorkspaceAdmin && (
                  <button
                    type="button"
                    disabled={savingWidget}
                    onClick={() => void handleSaveWidgetConfig()}
                    className="h-8 px-3.5 rounded-xl bg-[#008069] hover:bg-[#00725c] text-white text-xs font-semibold disabled:opacity-50 cursor-pointer"
                  >
                    {savingWidget ? 'Saving' : 'Save Widget'}
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Agent Performance Scorecards (FRT & ART) */}
      <div className="p-3.5 rounded-xl bg-slate-50/75 dark:bg-white/[0.03] border border-slate-200/75 dark:border-white/[0.08] space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h5 className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
              <BarChart3 className="w-3.5 h-3.5 text-[#008069] dark:text-teal-400" />
              <span>Agent Performance Scorecards (FRT &amp; ART)</span>
            </h5>
            <p className="text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5">
              First Response Time (FRT), Average Resolution Time (ART), active load, and SLA breaches per team member
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <SalonSegmentedControl
              layoutId="profile-agent-scorecards-days"
              ariaLabel="Scorecard time window"
              compact={false}
              equalWidth={false}
              className="w-fit"
              buttonClassName="px-2.5"
              value={scorecardDays}
              onChange={(val) => setScorecardDays(val as '7' | '30' | '90')}
              options={[
                { value: '7', label: '7d' },
                { value: '30', label: '30d' },
                { value: '90', label: '90d' },
              ]}
            />
            <button
              type="button"
              onClick={() => void loadAgentScorecards()}
              disabled={loadingScorecards}
              aria-label="Refresh agent scorecards"
              data-tahoe-tooltip="Refresh scorecards"
              className="h-8 px-2.5 rounded-xl bg-white dark:bg-white/[0.06] border border-slate-200 dark:border-white/10 text-[11px] font-semibold text-slate-700 dark:text-zinc-200 inline-flex items-center gap-1 cursor-pointer"
            >
              <RefreshCw className={`w-3 h-3 ${loadingScorecards ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>
          </div>
        </div>

        {scorecardsError && (
          <div className="px-3 py-2 rounded-xl text-xs font-medium bg-amber-50/80 dark:bg-amber-500/10 border border-amber-200/80 dark:border-amber-400/20 text-amber-900 dark:text-amber-200">
            {scorecardsError}
          </div>
        )}

        <div className="overflow-x-auto rounded-xl border border-slate-200/80 dark:border-white/[0.08] bg-white dark:bg-[#14151a]">
          <table className="w-full text-xs border-collapse">
            <thead>
              <tr className="bg-slate-50/90 dark:bg-white/[0.03] text-slate-600 dark:text-zinc-400 border-b border-slate-200/80 dark:border-white/[0.08]">
                <th className="px-3 py-2.5 text-center align-middle font-semibold text-[11px] whitespace-nowrap">
                  Agent
                </th>
                <th className="px-2.5 py-2.5 text-center align-middle font-semibold text-[11px] whitespace-nowrap">
                  Status
                </th>
                <th className="px-2.5 py-2.5 text-center align-middle font-semibold text-[11px] whitespace-nowrap">
                  Assigned
                </th>
                <th className="px-2.5 py-2.5 text-center align-middle font-semibold text-[11px] whitespace-nowrap">
                  Open
                </th>
                <th className="px-2.5 py-2.5 text-center align-middle font-semibold text-[11px] whitespace-nowrap">
                  Closed
                </th>
                <th className="px-2.5 py-2.5 text-center align-middle font-semibold text-[11px] whitespace-nowrap">
                  Pending Reply
                </th>
                <th className="px-2.5 py-2.5 text-center align-middle font-semibold text-[11px] whitespace-nowrap">
                  SLA Breaches
                </th>
                <th className="px-2.5 py-2.5 text-center align-middle font-semibold text-[11px] whitespace-nowrap">
                  Avg FRT
                </th>
                <th className="px-2.5 py-2.5 text-center align-middle font-semibold text-[11px] whitespace-nowrap">
                  Avg ART
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/70 dark:divide-white/[0.06]">
              {loadingScorecards ? (
                <tr>
                  <td
                    colSpan={9}
                    className="px-3 py-6 text-center text-xs text-slate-500 dark:text-zinc-400"
                  >
                    Loading agent performance metrics
                  </td>
                </tr>
              ) : scorecards.length === 0 ? (
                <tr>
                  <td
                    colSpan={9}
                    className="px-3 py-6 text-center text-xs text-slate-500 dark:text-zinc-400"
                  >
                    No agent metrics recorded for this {scorecardDays}-day window
                  </td>
                </tr>
              ) : (
                scorecards.map((row) => (
                  <tr
                    key={row.agentId}
                    className="hover:bg-slate-50/70 dark:hover:bg-white/[0.02] transition-colors"
                  >
                    <td className="px-3 py-2.5 text-left align-middle whitespace-normal break-words">
                      <div className="font-semibold text-slate-900 dark:text-white leading-snug">
                        {row.name}
                      </div>
                      <div className="text-[10.5px] text-slate-500 dark:text-zinc-400 leading-snug">
                        {row.role}
                      </div>
                    </td>
                    <td className="px-2.5 py-2.5 text-center align-middle tabular-nums">
                      <span
                        className={`inline-flex px-2 py-0.5 rounded-full text-[10.5px] font-semibold ${
                          row.isOnline
                            ? 'bg-emerald-100/80 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300'
                            : 'bg-slate-100 text-slate-600 dark:bg-white/10 dark:text-zinc-400'
                        }`}
                      >
                        {row.isOnline ? 'Online' : 'Offline'}
                      </span>
                    </td>
                    <td className="px-2.5 py-2.5 text-center align-middle font-semibold text-slate-900 dark:text-zinc-100 tabular-nums">
                      {row.assignedChats}
                    </td>
                    <td className="px-2.5 py-2.5 text-center align-middle text-slate-700 dark:text-zinc-300 tabular-nums">
                      {row.openChats}
                    </td>
                    <td className="px-2.5 py-2.5 text-center align-middle text-emerald-700 dark:text-emerald-400 font-medium tabular-nums">
                      {row.closedChats}
                    </td>
                    <td className="px-2.5 py-2.5 text-center align-middle text-amber-700 dark:text-amber-300 font-medium tabular-nums">
                      {row.pendingReplyCount}
                    </td>
                    <td className="px-2.5 py-2.5 text-center align-middle tabular-nums">
                      <span
                        className={
                          row.slaBreachCount > 0
                            ? 'font-semibold text-rose-600 dark:text-rose-400'
                            : 'text-slate-600 dark:text-zinc-400'
                        }
                      >
                        {row.slaBreachCount}
                      </span>
                    </td>
                    <td className="px-2.5 py-2.5 text-center align-middle font-semibold text-slate-900 dark:text-zinc-100 tabular-nums">
                      {row.avgFirstResponseMinutes.toFixed(1)}m
                    </td>
                    <td className="px-2.5 py-2.5 text-center align-middle font-semibold text-slate-900 dark:text-zinc-100 tabular-nums">
                      {row.avgResolutionMinutes.toFixed(1)}m
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
