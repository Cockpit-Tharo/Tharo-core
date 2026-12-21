'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Car,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  ExternalLink,
  Hotel,
  Layers,
  Link2,
  MapPin,
  Plane,
  Radio,
  RefreshCw,
  Send,
  UserPlus,
  Users,
  UtensilsCrossed,
  X,
} from 'lucide-react';
import { weddingApiFetch } from '@/weds/lib/apiClient';
import { SalonKpiCard, SalonKpiStrip } from '@/components/salon/shared/SalonKpiStrip';
import { SalonToolbarBar, SalonToolbarPrimaryButton } from '@/components/salon/shared/SalonToolbarPrimitives';
import { SalonSegmentedControl } from '@/components/salon/shared/SalonSegmentedControl';
import { SalonSelect } from '@/components/salon/shared/SalonSelect';
import { SalonSplitInspector } from '@/components/salon/shared/SalonSplitInspector';
import { TahoeConfirmPopover } from '@/components/shared/TahoeConfirmPopover';
import {
  WEDDING_SLATE_INPUT_CLASS,
  WEDDING_SLATE_TEXTAREA_CLASS,
  WeddingTahoeToggle,
  pluralize,
} from './WeddingFormControls';

interface WeddingLiveControlViewProps {
  wedding: any;
  ceremonies: any[];
  households?: any[];
  rooms?: any[];
  batches?: any[];
  groups?: any[];
  catering?: any;
  showKpiWidgets: boolean;
  onRefresh: () => Promise<void> | void;
  onNavigateSubTab?: (tab: any) => void;
}

type DrawerMode = 'adjust' | 'walk_in' | 'caterer' | 'handoff' | null;

const DELAY_PRESETS = [15, 30, 45, 60];
const DIET_OPTIONS = ['Pure Veg', 'Jain', 'Chauvihar', 'Vegetarian', 'Non-Veg'];

export function WeddingLiveControlView({
  wedding,
  ceremonies,
  households = [],
  rooms = [],
  batches = [],
  groups = [],
  catering,
  showKpiWidgets,
  onRefresh,
  onNavigateSubTab,
}: WeddingLiveControlViewProps) {
  const [selectedCeremonyId, setSelectedCeremonyId] = useState<string>(
    ceremonies[0]?._id ? String(ceremonies[0]._id) : ''
  );
  const [workspaceMode, setWorkspaceMode] = useState<'controls' | 'chained'>('controls');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ text: string; tone: 'info' | 'success' | 'error' } | null>(null);

  // Live Inspector Drawer Mode (`adjust` | `walk_in` | `caterer` | `handoff`)
  const [drawerMode, setDrawerMode] = useState<DrawerMode>(null);

  // Adjust / Delay / Switch Venue Form State
  const [adjustTab, setAdjustTab] = useState<'delay' | 'venue'>('delay');
  const [notifyWhatsApp, setNotifyWhatsApp] = useState(true);
  const [includePendingVenue, setIncludePendingVenue] = useState(false);
  const [shiftLaterCeremonies, setShiftLaterCeremonies] = useState(false); // Strictly OFF by default
  const [selectedPlanId, setSelectedPlanId] = useState('');
  const [customReason, setCustomReason] = useState('');
  const [customVenueName, setCustomVenueName] = useState('');
  const [customVenueMapUrl, setCustomVenueMapUrl] = useState('');
  const [customDelayInput, setCustomDelayInput] = useState('15');
  const customDelayMins = Math.min(360, Math.max(5, Number(customDelayInput) || 15));
  const [customWaMessage, setCustomWaMessage] = useState('');

  // Live Response Overview (SSE-backed via refresh)
  const [overview, setOverview] = useState<{
    totalHouseholds: number;
    totalMembers: number;
    confirmed: number;
    maybe: number;
    pending: number;
    noReply: number;
    declined: number;
    totalAttendingPax: number;
    totalMaybePax: number;
  } | null>(null);

  // 4-Step Chained Event Send State
  const [chainStep, setChainStep] = useState<1 | 2 | 3 | 4>(1);
  const [chainCeremonyIds, setChainCeremonyIds] = useState<string[]>([]);
  const [chainGroupIds, setChainGroupIds] = useState<string[]>([]);
  const [chainCustomTags, setChainCustomTags] = useState<string[]>([]);
  const [chainExcludeHhIds, setChainExcludeHhIds] = useState<string[]>([]);
  const [chainHhSearch, setChainHhSearch] = useState('');
  const [chainTemplates, setChainTemplates] = useState<any[]>([]);
  const [chainTemplateId, setChainTemplateId] = useState('');
  const [chainCustomMessage, setChainCustomMessage] = useState('');
  const [chainPreview, setChainPreview] = useState<any | null>(null);
  const [chainPreviewBusy, setChainPreviewBusy] = useState(false);
  const [chainSendResult, setChainSendResult] = useState<any | null>(null);

  // Quick Walk-In / +1 Drawer State
  const [walkInMode, setWalkInMode] = useState<'new_walk_in' | 'add_plus_one'>('new_walk_in');
  const [walkInName, setWalkInName] = useState('');
  const [walkInPhone, setWalkInPhone] = useState('');
  const [walkInSide, setWalkInSide] = useState<'bride' | 'groom' | 'both' | 'vip'>('both');
  const [walkInHouseholdId, setWalkInHouseholdId] = useState('');
  const [walkInDiets, setWalkInDiets] = useState<string[]>(['Pure Veg']);
  const [walkInCeremonyIds, setWalkInCeremonyIds] = useState<string[]>([]);

  // Caterer Link State
  const [catererLinkState, setCatererLinkState] = useState<{
    enabled: boolean;
    token: string;
    sharePath: string;
  } | null>(null);

  // Hand Off Lead Control State
  const [teamCandidates, setTeamCandidates] = useState<any[]>([]);
  const [selectedLeadUserId, setSelectedLeadUserId] = useState('');
  const [confirmState, setConfirmState] = useState<{
    anchorEl: HTMLElement | null;
    title: string;
    description: string;
    confirmLabel: string;
    tone: 'danger' | 'primary';
    onConfirm: () => Promise<void> | void;
  } | null>(null);

  const configuredDietOptions = useMemo(() => {
    const raw = wedding?.rsvpConfig?.dietaryOptions;
    if (Array.isArray(raw) && raw.length > 0) {
      const enabled = raw
        .filter((d: any) => d && d.enabled !== false && String(d.label || '').trim())
        .map((d: any) => String(d.label).trim());
      if (enabled.length > 0) return enabled;
    }
    return DIET_OPTIONS;
  }, [wedding?.rsvpConfig?.dietaryOptions]);

  const venueTz = wedding?.venueTimezone || 'Asia/Kolkata';

  const formatVenueTime = useCallback(
    (iso: string | Date, delayMinutes = 0) => {
      try {
        const dt = new Date(new Date(iso).getTime() + (delayMinutes || 0) * 60000);
        return new Intl.DateTimeFormat('en-IN', {
          timeZone: venueTz,
          weekday: 'short',
          day: 'numeric',
          month: 'short',
          hour: 'numeric',
          minute: '2-digit',
          hour12: true,
        }).format(dt);
      } catch {
        return new Date(iso).toLocaleString('en-IN');
      }
    },
    [venueTz]
  );

  const distinctSubTags = useMemo(() => {
    const s = new Set<string>();
    for (const hh of households) {
      for (const t of hh.customTags || []) {
        const clean = String(t || '').trim();
        if (clean) s.add(clean);
      }
    }
    return Array.from(s).sort((a, b) => a.localeCompare(b));
  }, [households]);

  const loadLiveOverview = useCallback(
    async (cIds?: string[]) => {
      if (!wedding?._id) return;
      try {
        const qs = cIds && cIds.length > 0 ? `?ceremonyIds=${encodeURIComponent(cIds.join(','))}` : '';
        const res = await weddingApiFetch(
          `/planner/weddings/${encodeURIComponent(wedding._id)}/live/live-response-overview${qs}`
        );
        setOverview(res);
      } catch {
        // non-blocking background fetch
      }
    },
    [wedding?._id]
  );

  useEffect(() => {
    void loadLiveOverview(chainCeremonyIds.length > 0 ? chainCeremonyIds : undefined);
  }, [loadLiveOverview, chainCeremonyIds, households.length]);

  useEffect(() => {
    if (!wedding?._id) return;
    weddingApiFetch('/planner/templates')
      .then((res) => setChainTemplates(Array.isArray(res?.templates) ? res.templates : Array.isArray(res) ? res : []))
      .catch(() => {});
  }, [wedding?._id]);

  useEffect(() => {
    const exists = ceremonies.some((c) => String(c._id) === selectedCeremonyId);
    if ((!selectedCeremonyId || !exists) && ceremonies[0]?._id) {
      setSelectedCeremonyId(String(ceremonies[0]._id));
    }
  }, [wedding?._id, ceremonies, selectedCeremonyId]);

  useEffect(() => {
    if (wedding?.catererLinkToken) {
      setCatererLinkState({
        enabled: Boolean(wedding.catererLinkEnabled),
        token: wedding.catererLinkToken,
        sharePath: `/weds/${wedding.subdomainSlug}/caterer?t=${encodeURIComponent(wedding.catererLinkToken)}`,
      });
    } else {
      setCatererLinkState(null);
    }
  }, [wedding?._id, wedding?.catererLinkEnabled, wedding?.catererLinkToken, wedding?.subdomainSlug]);

  useEffect(() => {
    setDrawerMode(null);
    setConfirmState(null);
    setNotice(null);
    setChainStep(1);
    setChainCeremonyIds([]);
    setChainGroupIds([]);
    setChainCustomTags([]);
    setChainExcludeHhIds([]);
    setChainPreview(null);
    setChainSendResult(null);
  }, [wedding?._id]);

  const activeCeremony = ceremonies.find((c) => String(c._id) === selectedCeremonyId) || ceremonies[0];

  const openAdjustDrawer = (ceremony: any, initialTab: 'delay' | 'venue' = 'delay') => {
    const target = ceremony || activeCeremony;
    if (!target) return;
    setSelectedCeremonyId(String(target._id));
    setAdjustTab(initialTab);
    setSelectedPlanId(target.activeContingencyId || '');
    setCustomReason(target.activeNoticeReason || '');
    // NEVER pre-fill customVenueName with backupVenueName unless backup venue is actively in use!
    setCustomVenueName(target.usingBackupVenue ? target.backupVenueName || '' : '');
    setCustomVenueMapUrl(target.usingBackupVenue ? target.backupVenueMapUrl || '' : '');
    setCustomDelayInput('15');
    setShiftLaterCeremonies(false);
    setCustomWaMessage('');
    setDrawerMode('adjust');
  };

  const openWalkInDrawer = () => {
    setWalkInName('');
    setWalkInPhone('');
    setWalkInSide('both');
    setWalkInDiets([configuredDietOptions[0] || 'Pure Veg']);
    setWalkInHouseholdId(households[0]?._id ? String(households[0]._id) : '');
    setWalkInCeremonyIds(activeCeremony?._id ? [String(activeCeremony._id)] : ceremonies.map((c) => String(c._id)));
    setDrawerMode('walk_in');
  };

  const openLeadHandoffDrawer = async () => {
    setDrawerMode('handoff');
    try {
      const res = await weddingApiFetch('/planner/team');
      const list = [res?.superAdmin, ...(Array.isArray(res?.admins) ? res.admins : [])].filter(Boolean);
      setTeamCandidates(list);
      if (list[0]?.userId || list[0]?._id) {
        setSelectedLeadUserId(String(list[0].userId || list[0]._id));
      }
    } catch (err: any) {
      setNotice({ text: err?.message || 'Unable to load agency team members.', tone: 'error' });
    }
  };

  const runOverride = async (
    action: 'delay' | 'live_now' | 'mark_ended' | 'contingency' | 'restore_primary',
    delayMinutes?: number,
    explicitCeremonyId?: string,
    extraPayload?: Record<string, any>
  ) => {
    setBusy(true);
    setNotice(null);
    try {
      const res = await weddingApiFetch(
        `/planner/weddings/${encodeURIComponent(wedding._id)}/ceremonies/override`,
        {
          method: 'POST',
          body: JSON.stringify({
            ceremonyId: explicitCeremonyId || selectedCeremonyId || undefined,
            action,
            delayMinutes,
            shiftLaterCeremonies: action === 'delay' ? shiftLaterCeremonies : false,
            cascade: action === 'delay' ? shiftLaterCeremonies : false,
            notifyAttendingGuests:
              action === 'live_now' || action === 'mark_ended' ? false : notifyWhatsApp,
            includePendingForVenueAlert:
              action === 'contingency' || action === 'restore_primary' ? includePendingVenue : false,
            ...extraPayload,
          }),
        }
      );
      const alertInfo =
        res?.queuedAlerts > 0
          ? ` · WhatsApp queued for ${res.queuedAlerts} recipient ${pluralize(res.queuedAlerts, 'phone')}`
          : '';
      setNotice({
        tone: 'success',
        text:
          action === 'delay'
            ? `Applied +${delayMinutes}m delay (${shiftLaterCeremonies ? 'shifted later ceremonies' : 'this event only'})${alertInfo}`
            : action === 'contingency'
            ? `Venue updated & synced live${alertInfo}`
            : action === 'restore_primary'
            ? `Restored primary venue${alertInfo}`
            : action === 'live_now'
            ? 'Ceremony marked Live Now (zero automatic venue blasts).'
            : 'Ceremony marked Ended — automatic chronological Up Next active.',
      });
      await Promise.all([onRefresh(), loadLiveOverview()]);
    } catch (err: any) {
      setNotice({ text: err?.message || 'Unable to apply ceremony update.', tone: 'error' });
    } finally {
      setBusy(false);
    }
  };

  const executeAdjustForm = async () => {
    if (!activeCeremony) return;
    if (adjustTab === 'delay') {
      await runOverride('delay', Math.max(5, Number(customDelayMins || 15)), String(activeCeremony._id), {
        customReason: customReason.trim() || undefined,
        customWhatsappMessage: customWaMessage.trim() || undefined,
      });
    } else {
      await runOverride('contingency', undefined, String(activeCeremony._id), {
        contingencyPlanId: selectedPlanId || undefined,
        customVenueName: customVenueName.trim() || undefined,
        customVenueMapUrl: customVenueMapUrl.trim() || undefined,
        customReason: customReason.trim() || undefined,
        customWhatsappMessage: customWaMessage.trim() || undefined,
      });
    }
    setDrawerMode(null);
  };

  const handleApplyAdjustForm = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!activeCeremony) return;
    if (notifyWhatsApp) {
      const submitBtn = e.currentTarget.querySelector('button[type="submit"]') as HTMLElement | null;
      const cid = String(activeCeremony._id);
      const attendingPhonesCount = households.filter((hh) =>
        (hh.members || []).some((m: any) =>
          (m.ceremonyRsvps || []).some(
            (r: any) => String(r.ceremonyId) === cid && (r.status === 'attending' || (adjustTab === 'venue' && includePendingVenue && r.status === 'pending'))
          )
        )
      ).length;
      setConfirmState({
        anchorEl: submitBtn,
        title:
          adjustTab === 'delay'
            ? `Apply +${customDelayMins}m delay & notify on WhatsApp?`
            : `Switch venue & notify on WhatsApp?`,
        description: `Updates "${activeCeremony.title}" and queues WhatsApp alerts for ~${attendingPhonesCount} matching ${pluralize(attendingPhonesCount, 'household')}.`,
        confirmLabel: adjustTab === 'delay' ? `Apply +${customDelayMins}m & Send` : 'Switch Venue & Send',
        tone: 'primary',
        onConfirm: executeAdjustForm,
      });
      return;
    }
    await executeAdjustForm();
  };

  const handleWalkInSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!walkInName.trim()) return;
    if (walkInMode === 'add_plus_one' && !walkInHouseholdId) {
      setNotice({ text: 'Please select an existing household first.', tone: 'error' });
      return;
    }
    setBusy(true);
    setNotice(null);
    try {
      const res = await weddingApiFetch(
        `/planner/weddings/${encodeURIComponent(wedding._id)}/live/walk-in`,
        {
          method: 'POST',
          body: JSON.stringify({
            mode: walkInMode,
            fullName: walkInName.trim(),
            householdName: walkInName.trim(),
            phoneE164: walkInPhone.trim() || undefined,
            side: walkInSide,
            householdId: walkInMode === 'add_plus_one' ? walkInHouseholdId : undefined,
            dietaryTags: walkInDiets,
            ceremonyIds: walkInCeremonyIds,
          }),
        }
      );
      setNotice({
        tone: 'success',
        text: `Added "${walkInName.trim()}" (${res?.household?.householdName || 'Walk-In'}) — catering & roster updated.`,
      });
      setDrawerMode(null);
      await Promise.all([onRefresh(), loadLiveOverview()]);
    } catch (err: any) {
      setNotice({ text: err?.message || 'Unable to add walk-in guest.', tone: 'error' });
    } finally {
      setBusy(false);
    }
  };

  const handleToggleCatererLink = async (enabled: boolean, rotateToken = false) => {
    setBusy(true);
    try {
      const res = await weddingApiFetch(
        `/planner/weddings/${encodeURIComponent(wedding._id)}/live/caterer-link`,
        {
          method: 'POST',
          body: JSON.stringify({ enabled, rotateToken }),
        }
      );
      setCatererLinkState(res);
      setNotice({
        tone: 'success',
        text: enabled ? 'Read-only live Caterer Link enabled (zero guest PII).' : 'Live Caterer Link paused.',
      });
      await onRefresh();
    } catch (err: any) {
      setNotice({ text: err?.message || 'Unable to update caterer link.', tone: 'error' });
    } finally {
      setBusy(false);
    }
  };

  const handleDelegateLead = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!selectedLeadUserId) return;
    const candidate = teamCandidates.find((u: any) => String(u.userId || u._id) === selectedLeadUserId);
    const submitBtn = e.currentTarget.querySelector('button[type="submit"]') as HTMLElement | null;
    setConfirmState({
      anchorEl: submitBtn,
      title: `Hand off Acting Lead to ${candidate?.name || 'selected planner'}?`,
      description: 'Live acting lead notifications and quick escalation ownership will transfer immediately.',
      confirmLabel: 'Hand Off Control',
      tone: 'primary',
      onConfirm: async () => {
        setBusy(true);
        try {
          await weddingApiFetch(`/planner/weddings/${encodeURIComponent(wedding._id)}/delegate-lead`, {
            method: 'POST',
            body: JSON.stringify({ targetUserId: selectedLeadUserId }),
          });
          setNotice({ tone: 'success', text: 'Acting Lead control handed off cleanly.' });
          setDrawerMode(null);
          await onRefresh();
        } catch (err: any) {
          setNotice({ text: err?.message || 'Unable to delegate lead control.', tone: 'error' });
        } finally {
          setBusy(false);
        }
      },
    });
  };

  // Chained Event Send Helpers
  const matchingHouseholdsForStep2 = useMemo(() => {
    const q = chainHhSearch.trim().toLowerCase();
    const selectedGroupHouseholdSet =
      chainGroupIds.length > 0
        ? new Set(
            groups
              .filter((g) => chainGroupIds.includes(String(g._id)))
              .flatMap((g) => (Array.isArray(g.householdIds) ? g.householdIds.map(String) : []))
          )
        : null;
    return households.filter((hh) => {
      if (selectedGroupHouseholdSet && selectedGroupHouseholdSet.size > 0 && !selectedGroupHouseholdSet.has(String(hh._id))) {
        return false;
      }
      if (chainCustomTags.length > 0) {
        const hhTags = Array.isArray(hh.customTags) ? hh.customTags : [];
        if (!chainCustomTags.some((t) => hhTags.includes(t))) return false;
      }
      if (q && !String(hh.householdName || '').toLowerCase().includes(q)) return false;
      return true;
    });
  }, [households, groups, chainGroupIds, chainCustomTags, chainHhSearch]);

  const runChainedPreview = useCallback(async () => {
    if (!wedding?._id || chainCeremonyIds.length === 0) return;
    setChainPreviewBusy(true);
    setChainSendResult(null);
    try {
      const res = await weddingApiFetch(
        `/planner/weddings/${encodeURIComponent(wedding._id)}/live/chained-send`,
        {
          method: 'POST',
          body: JSON.stringify({
            ceremonyIds: chainCeremonyIds,
            groupIds: chainGroupIds.length > 0 ? chainGroupIds : undefined,
            customTags: chainCustomTags.length > 0 ? chainCustomTags : undefined,
            excludeHouseholdIds: chainExcludeHhIds.length > 0 ? chainExcludeHhIds : undefined,
            templateId: chainTemplateId || undefined,
            customMessage: chainCustomMessage.trim() || undefined,
            dryRun: true,
          }),
        }
      );
      setChainPreview(res);
    } catch (err: any) {
      setNotice({ text: err?.message || 'Unable to preview consolidated send.', tone: 'error' });
    } finally {
      setChainPreviewBusy(false);
    }
  }, [wedding?._id, chainCeremonyIds, chainGroupIds, chainCustomTags, chainExcludeHhIds, chainTemplateId, chainCustomMessage]);

  useEffect(() => {
    if (workspaceMode === 'chained' && chainStep === 3) {
      void runChainedPreview();
    }
  }, [workspaceMode, chainStep, runChainedPreview]);

  const handleSendChainedConsolidated = async () => {
    if (!wedding?._id || chainCeremonyIds.length === 0) return;
    setBusy(true);
    setNotice(null);
    try {
      const res = await weddingApiFetch(
        `/planner/weddings/${encodeURIComponent(wedding._id)}/live/chained-send`,
        {
          method: 'POST',
          body: JSON.stringify({
            ceremonyIds: chainCeremonyIds,
            groupIds: chainGroupIds.length > 0 ? chainGroupIds : undefined,
            customTags: chainCustomTags.length > 0 ? chainCustomTags : undefined,
            excludeHouseholdIds: chainExcludeHhIds.length > 0 ? chainExcludeHhIds : undefined,
            templateId: chainTemplateId || undefined,
            customMessage: chainCustomMessage.trim() || undefined,
            dryRun: false,
          }),
        }
      );
      setChainSendResult(res);
      setChainStep(4);
      setNotice({
        tone: 'success',
        text: `Sent 1 consolidated WhatsApp update to ${res?.billablePhoneCount || 0} ${pluralize(res?.billablePhoneCount || 0, 'phone')} across ${chainCeremonyIds.length} ${pluralize(chainCeremonyIds.length, 'event')}.`,
      });
      await Promise.all([onRefresh(), loadLiveOverview(chainCeremonyIds)]);
    } catch (err: any) {
      setNotice({ text: err?.message || 'Unable to send chained update.', tone: 'error' });
    } finally {
      setBusy(false);
    }
  };

  const liveCount = ceremonies.filter((c) => c.state === 'live').length;
  const upcomingTodayCount = ceremonies.filter(
    (c) => c.state !== 'live' && c.state !== 'completed' && c.state !== 'ended'
  ).length;
  const delayedCount = ceremonies.filter((c) => (c.delayMinutes || 0) > 0).length;
  const backupVenueCount = ceremonies.filter((c) => c.usingBackupVenue).length;
  const fullCatererUrl =
    catererLinkState?.sharePath && typeof window !== 'undefined'
      ? `${window.location.origin}${catererLinkState.sharePath}`
      : catererLinkState?.sharePath || '';

  return (
    <div className="@container flex-1 min-h-0 flex flex-col gap-3 pb-24 lg:pb-0">
      {/* KPI Overview Strip */}
      <SalonKpiStrip visible={showKpiWidgets}>
        <SalonKpiCard
          tone="teal"
          label="Live Now"
          value={liveCount}
          subtext={liveCount === 0 ? 'Auto Up Next active' : 'Active ceremonies'}
          onClick={() => {
            setWorkspaceMode('controls');
            const firstLive = ceremonies.find((c) => c.state === 'live');
            if (firstLive?._id) setSelectedCeremonyId(String(firstLive._id));
          }}
        />
        <SalonKpiCard
          tone="blue"
          label="Up Next Today"
          value={upcomingTodayCount}
          subtext={upcomingTodayCount > 0 ? 'Scheduled ceremonies ahead' : 'All ceremonies concluded'}
          onClick={() => setWorkspaceMode('controls')}
        />
        <SalonKpiCard
          tone="amber"
          label="Delayed / Venue Switches"
          value={delayedCount + backupVenueCount}
          subtext={
            delayedCount > 0 || backupVenueCount > 0
              ? `${delayedCount} delayed · ${backupVenueCount} backup active`
              : 'All running on time & primary hall'
          }
        />
        <SalonKpiCard
          tone="mint"
          label="Confirmed Pax"
          value={catering?.totalAttendingPax ?? overview?.totalAttendingPax ?? 0}
          subtext={`Maybe: ${overview?.totalMaybePax ?? catering?.totalMaybePax ?? 0}`}
          onClick={() => setDrawerMode('caterer')}
        />
      </SalonKpiStrip>

      {/* Signature On-Ground "Outer Layer" 4-Module Command Strip */}
      <div className="rounded-2xl bg-white/95 dark:bg-[#14151a] border border-slate-200/80 dark:border-white/12 px-3 py-2 flex flex-wrap items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-none min-w-0">
          {[
            { id: 'live_control', label: 'Events', count: ceremonies.length, icon: Radio, active: true },
            { id: 'households', label: 'Guests', count: households.length, icon: Users, active: false },
            { id: 'rooms', label: 'Rooms', count: rooms.length, icon: Hotel, active: false },
            { id: 'pickups', label: 'Pickups', count: batches.length, icon: Car, active: false },
          ].map((mod) => {
            const Icon = mod.icon;
            return (
              <button
                key={mod.id}
                type="button"
                onClick={() => {
                  if (mod.active) setWorkspaceMode('controls');
                  else onNavigateSubTab?.(mod.id);
                }}
                className={`h-8 px-3 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 whitespace-nowrap transition cursor-pointer ${
                  mod.active
                    ? 'bg-teal-700 dark:bg-teal-600 text-white shadow-xs'
                    : 'bg-slate-100/90 dark:bg-[#17181b] hover:bg-slate-200/80 dark:hover:bg-[#202227] text-slate-700 dark:text-zinc-200'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span>{mod.label}</span>
                <span
                  className={`text-[10.5px] tabular-nums px-1.5 py-0.5 rounded-md ${
                    mod.active ? 'bg-white/20 text-white' : 'bg-white/80 dark:bg-white/10 text-slate-600 dark:text-zinc-300'
                  }`}
                >
                  {mod.count}
                </span>
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setDrawerMode('caterer')}
            className="h-8 px-2.5 rounded-xl salon-tahoe-control-pill text-xs font-semibold text-slate-700 dark:text-zinc-200 inline-flex items-center gap-1.5 cursor-pointer shrink-0"
          >
            <UtensilsCrossed className="w-3.5 h-3.5 text-teal-700 dark:text-teal-300" />
            <span>Caterer Link</span>
          </button>
          <button
            type="button"
            data-wedding-mutating="true"
            onClick={() => void openLeadHandoffDrawer()}
            className="h-8 px-2.5 rounded-xl salon-tahoe-control-pill text-xs font-semibold text-slate-700 dark:text-zinc-200 inline-flex items-center gap-1.5 cursor-pointer shrink-0"
          >
            <Link2 className="w-3.5 h-3.5 text-teal-700 dark:text-teal-300" />
            <span>Hand Off Lead</span>
          </button>
        </div>
      </div>

      {/* Mode Switch + Action Toolbar (Single Primary CTA discipline + 1-2 click Live Controls on every card) */}
      <SalonToolbarBar workspaceId="wedding-os-workspace" compactThreshold={840} className="shrink-0">
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <SalonSegmentedControl
            layoutId="wedding-live-workspace-mode"
            ariaLabel="Live Control Mode"
            equalWidth={false}
            value={workspaceMode}
            onChange={(v) => {
              const next = v as 'controls' | 'chained';
              setWorkspaceMode(next);
              if (next === 'chained' && chainCeremonyIds.length === 0 && activeCeremony?._id) {
                setChainCeremonyIds([String(activeCeremony._id)]);
                setChainStep(1);
              }
            }}
            options={[
              { value: 'controls', label: 'Live Events' },
              { value: 'chained', label: 'Chained Event Send' },
            ]}
          />
          {workspaceMode === 'controls' && ceremonies.length > 0 && (
            <SalonSelect
              aria-label="Select active ceremony"
              value={selectedCeremonyId}
              onChange={(e) => setSelectedCeremonyId(e.target.value)}
              className="h-8 rounded-xl salon-tahoe-control-pill px-3 text-xs font-semibold min-w-[170px]"
            >
              {ceremonies.map((c) => (
                <option key={String(c._id)} value={String(c._id)}>
                  {c.title}
                </option>
              ))}
            </SalonSelect>
          )}
        </div>

        <div className="flex items-center gap-1.5 shrink-0 ml-auto">
          {workspaceMode === 'controls' && activeCeremony && (
            <>
              <button
                type="button"
                disabled={busy}
                data-wedding-mutating="true"
                onClick={() => openAdjustDrawer(activeCeremony, 'delay')}
                className="h-8 px-2.5 rounded-xl salon-tahoe-control-pill text-xs font-semibold text-amber-800 dark:text-amber-300 inline-flex items-center gap-1.5 cursor-pointer shrink-0"
              >
                <Clock className="w-3.5 h-3.5" />
                <span>Delay</span>
              </button>
              <button
                type="button"
                disabled={busy}
                data-wedding-mutating="true"
                onClick={() => openAdjustDrawer(activeCeremony, 'venue')}
                className="h-8 px-2.5 rounded-xl salon-tahoe-control-pill text-xs font-semibold text-slate-800 dark:text-zinc-100 inline-flex items-center gap-1.5 cursor-pointer shrink-0"
              >
                <MapPin className="w-3.5 h-3.5 text-teal-700 dark:text-teal-300" />
                <span>Switch Venue</span>
              </button>
            </>
          )}
          <SalonToolbarPrimaryButton
            label="Walk-In / +1"
            icon={<UserPlus className="w-3.5 h-3.5" />}
            onClick={openWalkInDrawer}
            data-wedding-mutating="true"
          />
        </div>
      </SalonToolbarBar>

      {notice && (
        <div
          className={`rounded-xl px-3.5 py-2 text-xs font-medium flex items-center justify-between gap-2 shrink-0 border ${
            notice.tone === 'error'
              ? 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-500/30 text-rose-900 dark:text-rose-200'
              : 'bg-teal-50/90 dark:bg-teal-950/40 border-teal-200/80 dark:border-teal-500/30 text-teal-950 dark:text-teal-100'
          }`}
        >
          <span>{notice.text}</span>
          <button type="button" onClick={() => setNotice(null)} className="cursor-pointer p-1">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Main Split Workspace + Side-by-Side Live Response Overview + Action Drawer */}
      <div className="flex-1 min-h-0 flex items-stretch gap-3 overflow-hidden">
        <div className="flex-1 min-w-0 overflow-y-auto scrollbar-none pb-24 lg:pb-4 salon-grid-shadow-canvas">
          {workspaceMode === 'controls' ? (
            ceremonies.length === 0 ? (
              <div className="rounded-2xl bg-white dark:bg-[#14151a] border border-slate-200/80 dark:border-white/10 p-8 text-center space-y-2.5">
                <Radio className="w-6 h-6 text-teal-600 dark:text-teal-400 mx-auto" />
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">No ceremonies scheduled yet</h3>
                <p className="text-xs text-slate-500 dark:text-zinc-400 max-w-sm mx-auto">
                  Add ceremonies in Ceremonies &amp; Timetable to trigger Live Now, post timing delays, or activate rain backup venues.
                </p>
                {onNavigateSubTab && (
                  <button
                    type="button"
                    onClick={() => onNavigateSubTab('ceremonies')}
                    className="h-8 px-3.5 rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-700 text-white text-xs font-semibold cursor-pointer"
                  >
                    Open Ceremonies
                  </button>
                )}
              </div>
            ) : (
            <div className="grid grid-cols-1 @[560px]:grid-cols-2 @[920px]:grid-cols-3 gap-3">
              {ceremonies.map((c) => {
                const isSelected = String(c._id) === selectedCeremonyId;
                const isLive = c.state === 'live';
                const activeVenue =
                  c.usingBackupVenue && c.backupVenueName ? c.backupVenueName : c.venueName;
                return (
                  <article
                    key={String(c._id)}
                    data-salon-selected={isSelected ? 'true' : undefined}
                    onClick={() => setSelectedCeremonyId(String(c._id))}
                    className={`h-full flex flex-col justify-between rounded-2xl salon-tahoe-grid-card p-4 space-y-3 cursor-pointer transition ${
                      isSelected ? 'salon-card-selected' : ''
                    }`}
                  >
                    <div className="space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <h3 className="text-sm font-semibold text-slate-950 dark:text-white leading-snug break-words">
                            {c.title}
                          </h3>
                          <p className="text-xs text-slate-500 dark:text-zinc-400 tabular-nums mt-0.5">
                            {formatVenueTime(c.startTime, c.delayMinutes || 0)}
                            {c.delayMinutes > 0 ? ` · +${c.delayMinutes}m delay` : ''}
                          </p>
                        </div>
                        <span
                          className={`text-[11px] font-semibold capitalize px-2 py-0.5 rounded-full shrink-0 ${
                            isLive
                              ? 'bg-teal-100 dark:bg-teal-950 text-teal-800 dark:text-teal-300'
                              : c.state === 'completed'
                              ? 'bg-slate-100 dark:bg-white/10 text-slate-500 dark:text-zinc-400'
                              : 'bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300'
                          }`}
                        >
                          {c.state === 'completed' ? 'Ended' : isLive ? 'Live' : 'Up Next'}
                        </span>
                      </div>

                      <div className="text-xs text-slate-600 dark:text-zinc-300 space-y-1">
                        <p className="break-words">
                          <span className="text-slate-400 dark:text-zinc-500">Venue:</span>{' '}
                          <span className="font-medium text-slate-800 dark:text-zinc-100">{activeVenue}</span>
                          {c.usingBackupVenue ? ' (Backup Active)' : ''}
                        </p>
                        {c.backupVenueName && !c.usingBackupVenue && (
                          <p className="text-[11px] text-slate-400 dark:text-zinc-500">
                            Saved Backup: {c.backupVenueName}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="mt-auto pt-2.5 border-t border-slate-200/70 dark:border-white/[0.08] flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        disabled={busy}
                        data-wedding-mutating="true"
                        onClick={(e) => {
                          e.stopPropagation();
                          const el = e.currentTarget;
                          setConfirmState({
                            anchorEl: el,
                            title: isLive ? `Mark "${c.title}" Ended?` : `Start "${c.title}" Live Now?`,
                            description: isLive
                              ? 'Moves live spotlight automatically to the next upcoming ceremony.'
                              : 'Marks this ceremony Live Now across guest portals (no WhatsApp blast sent).',
                            confirmLabel: isLive ? 'Mark Ended' : 'Start Live',
                            tone: 'primary',
                            onConfirm: () => runOverride(isLive ? 'mark_ended' : 'live_now', undefined, String(c._id)),
                          });
                        }}
                        className={`min-h-[36px] px-3 rounded-lg text-[11px] font-semibold cursor-pointer transition ${
                          isLive
                            ? 'bg-slate-800 dark:bg-zinc-200 text-white dark:text-slate-950'
                            : 'bg-teal-50 hover:bg-teal-100 dark:bg-teal-500/18 dark:hover:bg-teal-500/28 text-teal-800 dark:text-teal-200 border border-teal-500/35'
                        }`}
                      >
                        {isLive ? 'Mark Ended' : 'Start Live'}
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        data-wedding-mutating="true"
                        onClick={(e) => {
                          e.stopPropagation();
                          openAdjustDrawer(c, 'delay');
                        }}
                        className="min-h-[36px] px-2.5 rounded-lg border border-slate-200 dark:border-white/12 bg-slate-50 dark:bg-[#17181b] text-[11px] font-semibold text-amber-800 dark:text-amber-300 inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Clock className="w-3 h-3" />
                        Delay
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        data-wedding-mutating="true"
                        onClick={(e) => {
                          e.stopPropagation();
                          openAdjustDrawer(c, 'venue');
                        }}
                        className="min-h-[36px] px-2.5 rounded-lg border border-slate-200 dark:border-white/12 bg-slate-50 dark:bg-[#17181b] text-[11px] font-semibold text-slate-700 dark:text-zinc-200 inline-flex items-center gap-1 cursor-pointer"
                      >
                        <MapPin className="w-3 h-3 text-teal-700 dark:text-teal-300" />
                        Switch Venue
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
            )
          ) : (
            /* 4-Step Chained Event Send Flow */
            <div className="rounded-2xl bg-white dark:bg-[#14151a] border border-slate-200/80 dark:border-white/10 p-4 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200/70 dark:border-white/10">
                <div>
                  <h2 className="text-sm font-semibold text-slate-950 dark:text-white flex items-center gap-1.5">
                    <Layers className="w-4 h-4 text-teal-600 dark:text-teal-400" />
                    4-Step Consolidated Chained Send
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
                    Combines 1–N selected ceremonies into exactly 1 consolidated WhatsApp message per billable phone.
                  </p>
                </div>
                <div className="flex items-center gap-1 text-[11px] font-semibold tabular-nums">
                  {[1, 2, 3, 4].map((s) => {
                    const locked = s > 1 && chainCeremonyIds.length === 0;
                    return (
                      <button
                        key={s}
                        type="button"
                        disabled={locked}
                        onClick={() => !locked && setChainStep(s as 1 | 2 | 3 | 4)}
                        className={`tahoe-touch-target relative h-7 px-2.5 rounded-lg cursor-pointer transition disabled:opacity-40 disabled:cursor-not-allowed ${
                          chainStep === s
                            ? 'bg-teal-700 dark:bg-teal-600 text-white'
                            : s < chainStep
                            ? 'bg-teal-100 dark:bg-teal-950/60 text-teal-800 dark:text-teal-300'
                            : 'bg-slate-100 dark:bg-[#17181b] text-slate-500 dark:text-zinc-400'
                        }`}
                      >
                        Step {s}
                      </button>
                    );
                  })}
                </div>
              </div>

              {chainStep === 1 && (
                <div className="space-y-3">
                  <p className="text-xs font-semibold text-slate-700 dark:text-zinc-200">
                    Step 1 — Select 1 or more events to combine into 1 message:
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {ceremonies.map((c) => {
                      const id = String(c._id);
                      const checked = chainCeremonyIds.includes(id);
                      return (
                        <WeddingTahoeToggle
                          key={id}
                          compact
                          checked={checked}
                          onChange={() =>
                            setChainCeremonyIds((prev) =>
                              prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
                            )
                          }
                          label={c.title}
                          description={`${formatVenueTime(c.startTime, c.delayMinutes || 0)} · ${c.usingBackupVenue && c.backupVenueName ? c.backupVenueName : c.venueName}`}
                          className={
                            checked
                              ? '!border-teal-600/60 !bg-teal-50/70 dark:!bg-teal-950/35 dark:!border-teal-500/60'
                              : ''
                          }
                        />
                      );
                    })}
                  </div>
                </div>
              )}

              {chainStep === 2 && (
                <div className="space-y-3">
                  <p className="text-xs font-semibold text-slate-700 dark:text-zinc-200">
                    Step 2 — Filter by Groups / Sub-Tags, or uncheck individual families:
                  </p>
                  {groups.length > 0 && (
                    <div className="space-y-1">
                      <span className="text-[11px] font-medium text-slate-500 dark:text-zinc-400">Saved Groups</span>
                      <div className="flex flex-wrap gap-1.5">
                        {groups.map((g) => {
                          const id = String(g._id);
                          const active = chainGroupIds.includes(id);
                          return (
                            <button
                              key={id}
                              type="button"
                              onClick={() =>
                                setChainGroupIds((prev) =>
                                  prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
                                )
                              }
                              className={`h-8 px-2.5 rounded-lg text-[11px] font-semibold border cursor-pointer ${
                                active
                                  ? 'bg-teal-700 text-white border-teal-700'
                                  : 'bg-slate-50 dark:bg-[#17181b] border-slate-200 dark:border-white/10 text-slate-700 dark:text-zinc-200'
                              }`}
                            >
                              {g.name}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {distinctSubTags.length > 0 && (
                    <div className="space-y-1">
                      <span className="text-[11px] font-medium text-slate-500 dark:text-zinc-400">Sub-Tags</span>
                      <div className="flex flex-wrap gap-1.5">
                        {distinctSubTags.map((tag) => {
                          const active = chainCustomTags.includes(tag);
                          return (
                            <button
                              key={tag}
                              type="button"
                              onClick={() =>
                                setChainCustomTags((prev) =>
                                  prev.includes(tag) ? prev.filter((x) => x !== tag) : [...prev, tag]
                                )
                              }
                              className={`h-8 px-2.5 rounded-lg text-[11px] font-semibold border cursor-pointer ${
                                active
                                  ? 'bg-teal-700 text-white border-teal-700'
                                  : 'bg-slate-50 dark:bg-[#17181b] border-slate-200 dark:border-white/10 text-slate-700 dark:text-zinc-200'
                              }`}
                            >
                              #{tag}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  <input
                    type="text"
                    value={chainHhSearch}
                    onChange={(e) => setChainHhSearch(e.target.value)}
                    placeholder="Search family to uncheck or exclude"
                    className={WEDDING_SLATE_INPUT_CLASS}
                  />

                  <div className="max-h-60 overflow-y-auto scrollbar-none grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                    {matchingHouseholdsForStep2.slice(0, 80).map((hh) => {
                      const id = String(hh._id);
                      const included = !chainExcludeHhIds.includes(id);
                      return (
                        <WeddingTahoeToggle
                          key={id}
                          compact
                          checked={included}
                          onChange={() =>
                            setChainExcludeHhIds((prev) =>
                              prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
                            )
                          }
                          label={hh.householdName}
                          description={String(hh.rsvpStatus || 'pending')}
                        />
                      );
                    })}
                  </div>
                  {matchingHouseholdsForStep2.length > 80 && (
                    <p className="text-[11px] text-slate-500 dark:text-zinc-400 tabular-nums">
                      Showing first 80 of {matchingHouseholdsForStep2.length} matching families — refine search to exclude specific households.
                    </p>
                  )}
                </div>
              )}

              {chainStep === 3 && (
                <div className="space-y-3">
                  <p className="text-xs font-semibold text-slate-700 dark:text-zinc-200">
                    Step 3 — Verify Template, Note &amp; Exact Billable Phone Count:
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <label className="block space-y-1">
                      <span className="text-[11px] font-medium text-slate-500 dark:text-zinc-400">
                        Paper Template (Optional)
                      </span>
                      <SalonSelect
                        value={chainTemplateId}
                        onChange={(e) => {
                          const id = e.target.value;
                          setChainTemplateId(id);
                          const tpl = chainTemplates.find((t) => String(t._id || t.id) === id);
                          if (tpl?.body && !chainCustomMessage) setChainCustomMessage(tpl.body);
                        }}
                        className="w-full h-9 rounded-xl border border-slate-200 dark:border-white/12 bg-white dark:bg-[#17181b] px-2.5 text-base md:text-xs"
                      >
                        <option value="">Default Consolidated Live Update</option>
                        {chainTemplates.map((t) => (
                          <option key={String(t._id || t.id)} value={String(t._id || t.id)}>
                            {t.title || t.name}
                          </option>
                        ))}
                      </SalonSelect>
                    </label>
                    <div className="rounded-xl bg-teal-50/90 dark:bg-teal-950/35 border border-teal-200 dark:border-teal-500/30 p-3 flex flex-col justify-center">
                      <span className="text-[11px] font-medium text-teal-800 dark:text-teal-300">
                        Exact Billable WhatsApp Count
                      </span>
                      <div className="text-lg font-bold text-teal-950 dark:text-white tabular-nums">
                        {chainPreviewBusy
                          ? 'Calculating'
                          : `${chainPreview?.billablePhoneCount ?? 0} ${pluralize(chainPreview?.billablePhoneCount ?? 0, 'phone')}`}
                      </div>
                      <span className="text-[11px] text-teal-800/80 dark:text-teal-200/80 tabular-nums">
                        {chainPreview?.householdCount ?? 0} {pluralize(chainPreview?.householdCount ?? 0, 'family', 'families')} · 1 consolidated msg per phone across {chainCeremonyIds.length} {pluralize(chainCeremonyIds.length, 'event')}
                      </span>
                    </div>
                  </div>

                  <label className="block space-y-1">
                    <span className="text-[11px] font-medium text-slate-500 dark:text-zinc-400">
                      Opening Note (Optional)
                    </span>
                    <textarea
                      rows={2}
                      value={chainCustomMessage}
                      onChange={(e) => setChainCustomMessage(e.target.value)}
                      placeholder="Namaste {{salutation}} {{household_name}}, quick update for tonight"
                      className={WEDDING_SLATE_TEXTAREA_CLASS}
                    />
                  </label>

                  {chainPreview?.sampleMessage && (
                    <div className="rounded-xl bg-[#efeae2] dark:bg-[#0b141a] border border-slate-200/80 dark:border-white/10 p-3">
                      <div className="text-[10.5px] font-semibold uppercase tracking-wider text-slate-500 dark:text-zinc-400 mb-1.5">
                        Sample Consolidated WhatsApp Message
                      </div>
                      <pre className="whitespace-pre-wrap break-words font-sans text-xs text-slate-900 dark:text-zinc-100 bg-white dark:bg-[#202c33] rounded-xl p-3 shadow-2xs">
                        {chainPreview.sampleMessage}
                      </pre>
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-end gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => void runChainedPreview()}
                      className="h-9 px-3 rounded-xl salon-tahoe-control-pill text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${chainPreviewBusy ? 'animate-spin' : ''}`} />
                      Refresh Count
                    </button>
                    <button
                      type="button"
                      disabled={busy || !chainPreview?.billablePhoneCount}
                      data-wedding-mutating="true"
                      onClick={(e) => {
                        const phoneCount = chainPreview?.billablePhoneCount ?? 0;
                        const famCount = chainPreview?.householdCount ?? 0;
                        setConfirmState({
                          anchorEl: e.currentTarget,
                          title: `Send consolidated WhatsApp to ${phoneCount} ${pluralize(phoneCount, 'phone')}?`,
                          description: `Sends 1 combined message across ${chainCeremonyIds.length} ${pluralize(chainCeremonyIds.length, 'event')} covering ${famCount} ${pluralize(famCount, 'family', 'families')}.`,
                          confirmLabel: `Send to ${phoneCount} ${pluralize(phoneCount, 'phone')}`,
                          tone: 'primary',
                          onConfirm: handleSendChainedConsolidated,
                        });
                      }}
                      className="h-9 px-4 rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      <Send className="w-3.5 h-3.5" />
                      {busy ? 'Sending' : `Send to ${chainPreview?.billablePhoneCount ?? 0} phones`}
                    </button>
                  </div>
                </div>
              )}

              {chainStep === 4 && (
                <div className="rounded-xl bg-teal-50 dark:bg-teal-950/35 border border-teal-200 dark:border-teal-500/30 p-5 text-center space-y-2">
                  <CheckCircle2 className="w-8 h-8 text-teal-700 dark:text-teal-300 mx-auto" />
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                    {chainSendResult
                      ? `Consolidated Update Queued (${chainSendResult.billablePhoneCount} phones)`
                      : 'Ready to review live responses'}
                  </h3>
                  <p className="text-xs text-slate-600 dark:text-zinc-300">
                    Each selected phone received exactly 1 combined message covering {chainCeremonyIds.length} event(s). Live replies appear in the Response Overview panel.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setChainStep(1);
                      setChainSendResult(null);
                    }}
                    className="h-9 px-4 rounded-xl salon-tahoe-control-pill text-xs font-semibold cursor-pointer"
                  >
                    Start Another Chained Send
                  </button>
                </div>
              )}

              {/* Sticky Floating Next / Done Action Pill inside Chained Flow (clears mobile dock) */}
              {chainStep < 4 && (
                <div className="sticky bottom-[max(5.5rem,calc(env(safe-area-inset-bottom)+4.5rem))] lg:bottom-3 z-20 flex items-center justify-between gap-2 pt-2">
                  <button
                    type="button"
                    disabled={chainStep === 1}
                    onClick={() => setChainStep((s) => Math.max(1, s - 1) as 1 | 2 | 3 | 4)}
                    className="h-10 px-3.5 rounded-full bg-white/95 dark:bg-[#17181b] border border-slate-200 dark:border-white/15 shadow-md text-xs font-semibold text-slate-800 dark:text-zinc-100 inline-flex items-center gap-1 cursor-pointer disabled:opacity-40"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" /> Back
                  </button>
                  {chainStep < 3 ? (
                    <button
                      type="button"
                      disabled={chainCeremonyIds.length === 0}
                      onClick={() => setChainStep((s) => Math.min(3, s + 1) as 1 | 2 | 3 | 4)}
                      className="h-10 px-5 rounded-full bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-700 text-white shadow-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      <span>
                        {chainStep === 1
                          ? `Next: Audience (${chainCeremonyIds.length} ${pluralize(chainCeremonyIds.length, 'event')})`
                          : 'Next: Verify Phones'}
                      </span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  ) : null}
                </div>
              )}
            </div>
          )}

          {/* Compact Live Response Overview below grid on mobile/narrow screens */}
          {overview && (
            <div className="@[1040px]:hidden mt-3 rounded-2xl bg-white dark:bg-[#14151a] border border-slate-200/80 dark:border-white/10 p-3.5 space-y-2.5">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold text-slate-900 dark:text-white">Live Response Overview</h3>
                <button
                  type="button"
                  onClick={() => void loadLiveOverview(chainCeremonyIds)}
                  className="text-[11px] font-semibold text-teal-700 dark:text-teal-300 cursor-pointer"
                >
                  Refresh
                </button>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs tabular-nums">
                <div className="rounded-xl bg-teal-50 dark:bg-teal-950/40 p-2.5">
                  <div className="text-[11px] text-teal-700 dark:text-teal-300">Confirmed</div>
                  <div className="text-base font-bold text-slate-950 dark:text-white">{overview.confirmed}</div>
                </div>
                <div className="rounded-xl bg-amber-50 dark:bg-amber-950/40 p-2.5">
                  <div className="text-[11px] text-amber-700 dark:text-amber-300">Maybe</div>
                  <div className="text-base font-bold text-slate-950 dark:text-white">{overview.maybe}</div>
                </div>
                <div className="rounded-xl bg-slate-100 dark:bg-[#17181b] p-2.5">
                  <div className="text-[11px] text-slate-600 dark:text-zinc-300">No Reply</div>
                  <div className="text-base font-bold text-slate-950 dark:text-white">{overview.noReply}</div>
                </div>
                <div className="rounded-xl bg-teal-500/10 border border-teal-500/20 p-2.5">
                  <div className="text-[11px] text-teal-800 dark:text-teal-300">Pending</div>
                  <div className="text-base font-bold text-slate-950 dark:text-white">{overview.pending}</div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Side-by-Side Live Response Overview Rail (Desktop / Wide Tablet) */}
        {overview && drawerMode === null && (
          <aside className="hidden @[1040px]:flex w-72 shrink-0 flex-col rounded-2xl bg-white dark:bg-[#14151a] border border-slate-200/80 dark:border-white/10 p-4 gap-3 overflow-y-auto scrollbar-none">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-semibold text-slate-900 dark:text-white">Live Response Overview</h3>
              <button
                type="button"
                onClick={() => void loadLiveOverview(chainCeremonyIds)}
                className="tahoe-touch-target relative w-7 h-7 rounded-lg hover:bg-slate-100 dark:hover:bg-white/10 inline-flex items-center justify-center cursor-pointer"
                aria-label="Refresh response overview"
              >
                <RefreshCw className="w-3.5 h-3.5 text-slate-500 dark:text-zinc-400" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2 text-xs tabular-nums">
              <div className="rounded-xl bg-teal-50 dark:bg-teal-950/40 border border-teal-200/70 dark:border-teal-500/20 p-2.5">
                <div className="text-[11px] text-teal-800 dark:text-teal-300 font-medium">Confirmed</div>
                <div className="text-lg font-bold text-slate-950 dark:text-white">{overview.confirmed}</div>
              </div>
              <div className="rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200/70 dark:border-amber-500/20 p-2.5">
                <div className="text-[11px] text-amber-800 dark:text-amber-300 font-medium">Maybe</div>
                <div className="text-lg font-bold text-slate-950 dark:text-white">{overview.maybe}</div>
              </div>
              <div className="rounded-xl bg-slate-100 dark:bg-[#17181b] border border-slate-200/70 dark:border-white/10 p-2.5">
                <div className="text-[11px] text-slate-600 dark:text-zinc-300 font-medium">No Reply</div>
                <div className="text-lg font-bold text-slate-950 dark:text-white">{overview.noReply}</div>
              </div>
              <div className="rounded-xl bg-teal-500/10 border border-teal-500/20 p-2.5">
                <div className="text-[11px] text-teal-800 dark:text-teal-300 font-medium">Pending</div>
                <div className="text-lg font-bold text-slate-950 dark:text-white">{overview.pending}</div>
              </div>
            </div>
            <div className="pt-2 border-t border-slate-200/70 dark:border-white/10 space-y-1.5 text-xs tabular-nums">
              <div className="flex justify-between">
                <span className="text-slate-500 dark:text-zinc-400">Total Households</span>
                <span className="font-semibold text-slate-900 dark:text-white">{overview.totalHouseholds}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500 dark:text-zinc-400">Attending Pax</span>
                <span className="font-semibold text-teal-700 dark:text-teal-300">{overview.totalAttendingPax}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500 dark:text-zinc-400">Maybe Pax</span>
                <span className="font-semibold text-amber-700 dark:text-amber-300">{overview.totalMaybePax}</span>
              </div>
            </div>
          </aside>
        )}

        {/* Adaptive Slide-Over Inspector Drawer for Adjust/Delay/Venue, Walk-In/+1, Caterer Link & Lead Handoff */}
        <SalonSplitInspector
          isOpen={drawerMode !== null}
          panelKey={drawerMode || 'live-drawer'}
          onClose={() => setDrawerMode(null)}
          size="standard"
          workspaceId="wedding-os-workspace"
          ariaLabel="Live Operations Drawer"
        >
          {drawerMode === 'adjust' && activeCeremony && (
            <form onSubmit={handleApplyAdjustForm} className="flex flex-col h-full min-h-0">
              <div className="px-4 py-3 border-b border-slate-200/70 dark:border-white/[0.08] flex items-start justify-between gap-2 shrink-0">
                <div className="min-w-0">
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                    {adjustTab === 'delay' ? 'Delay Ceremony' : 'Switch Venue'} · {activeCeremony.title}
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                    Syncs Guest Portal, Host Lounge, Ground Crew Schedule &amp; calendars
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setDrawerMode(null)}
                  aria-label="Close"
                  className="w-7 h-7 rounded-lg hover:bg-slate-200/70 dark:hover:bg-white/10 flex items-center justify-center cursor-pointer shrink-0"
                >
                  <X className="w-4 h-4 text-slate-600 dark:text-zinc-300" />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto p-4 space-y-3 scrollbar-none">
              <SalonSegmentedControl
                layoutId="wedding-live-adjust-tab"
                ariaLabel="Adjustment type"
                equalWidth
                value={adjustTab}
                onChange={(v) => setAdjustTab(v as 'delay' | 'venue')}
                options={[
                  { value: 'delay', label: 'Delay' },
                  { value: 'venue', label: 'Switch Venue' },
                ]}
              />

              {adjustTab === 'delay' ? (
                <div className="space-y-3">
                  <div className="flex flex-wrap gap-1.5">
                    {DELAY_PRESETS.map((mins) => (
                      <button
                        key={mins}
                        type="button"
                        onClick={() => setCustomDelayInput(String(mins))}
                        className={`h-9 px-3 rounded-xl text-xs font-semibold tabular-nums border cursor-pointer ${
                          customDelayMins === mins
                            ? 'bg-amber-600 text-white border-amber-600'
                            : 'bg-white dark:bg-[#17181b] border-slate-200 dark:border-white/12 text-slate-700 dark:text-zinc-200'
                        }`}
                      >
                        +{mins}m
                      </button>
                    ))}
                  </div>
                  <label className="block space-y-1">
                    <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">
                      Custom Delay (Minutes)
                    </span>
                    <input
                      type="number"
                      min={5}
                      max={360}
                      value={customDelayInput}
                      onChange={(e) => setCustomDelayInput(e.target.value)}
                      onBlur={() => setCustomDelayInput(String(customDelayMins))}
                      className={`${WEDDING_SLATE_INPUT_CLASS} tabular-nums`}
                    />
                  </label>
                  <WeddingTahoeToggle
                    compact
                    checked={shiftLaterCeremonies}
                    onChange={setShiftLaterCeremonies}
                    label="Shift Later Ceremonies?"
                    description="OFF by default — turn ON only if subsequent events should push forward too"
                  />
                </div>
              ) : (
                <div className="space-y-3">
                  {(activeCeremony.contingencies || []).length > 0 && (
                    <label className="block space-y-1">
                      <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">Saved Contingency</span>
                      <SalonSelect
                        value={selectedPlanId}
                        onChange={(e) => {
                          const pid = e.target.value;
                          setSelectedPlanId(pid);
                          const plan = (activeCeremony.contingencies || []).find((p: any) => p.planId === pid);
                          if (plan) {
                            setCustomReason(plan.label || '');
                            if (plan.venueName) setCustomVenueName(plan.venueName);
                            if (plan.venueMapUrl) setCustomVenueMapUrl(plan.venueMapUrl);
                          }
                        }}
                        className="w-full h-9 rounded-xl bg-white dark:bg-[#17181b] border border-slate-200 dark:border-white/12 px-2.5 text-xs"
                      >
                        <option value="">Select or Enter Custom Venue</option>
                        {(activeCeremony.contingencies || []).map((p: any) => (
                          <option key={p.planId} value={p.planId}>
                            {p.label} {p.venueName ? `(${p.venueName})` : ''}
                          </option>
                        ))}
                      </SalonSelect>
                    </label>
                  )}
                  <label className="block space-y-1">
                    <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">New Venue Name</span>
                    <input
                      type="text"
                      required={!selectedPlanId}
                      value={customVenueName}
                      onChange={(e) => setCustomVenueName(e.target.value)}
                      placeholder={activeCeremony.backupVenueName || 'e.g. Grand Ballroom Indoor Hall'}
                      className={WEDDING_SLATE_INPUT_CLASS}
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">Google Maps Link (Optional)</span>
                    <input
                      type="url"
                      value={customVenueMapUrl}
                      onChange={(e) => setCustomVenueMapUrl(e.target.value)}
                      placeholder="https://maps.google.com"
                      className={WEDDING_SLATE_INPUT_CLASS}
                    />
                  </label>
                  <WeddingTahoeToggle
                    compact
                    checked={includePendingVenue}
                    onChange={setIncludePendingVenue}
                    label="Include Pending RSVP Guests"
                    description="Also send venue switch alert to invited households who have not responded yet"
                  />
                </div>
              )}

              <label className="block space-y-1">
                <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">Reason / Badge Shown to Guests</span>
                <input
                  type="text"
                  value={customReason}
                  onChange={(e) => setCustomReason(e.target.value)}
                  placeholder={adjustTab === 'delay' ? 'e.g. Baraat running behind' : 'e.g. Sudden rain shower'}
                  className={WEDDING_SLATE_INPUT_CLASS}
                />
              </label>

              <WeddingTahoeToggle
                compact
                checked={notifyWhatsApp}
                onChange={setNotifyWhatsApp}
                label="Notify Attending Guests on WhatsApp?"
                description={wedding?.isDemo ? 'Demo mode simulated only' : 'Dispatches scoped live alert to billable phones'}
              />

              {notifyWhatsApp && (
                <label className="block space-y-1">
                  <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">
                    Custom WhatsApp Note (Optional)
                  </span>
                  <textarea
                    rows={2}
                    value={customWaMessage}
                    onChange={(e) => setCustomWaMessage(e.target.value)}
                    placeholder="Leave blank to use automatic ceremony update wording"
                    className={WEDDING_SLATE_TEXTAREA_CLASS}
                  />
                </label>
              )}
              </div>

              <div className="px-4 py-3 border-t border-slate-200/70 dark:border-white/[0.08] flex items-center justify-between gap-2 shrink-0">
                {activeCeremony.usingBackupVenue && adjustTab === 'venue' ? (
                  <button
                    type="button"
                    disabled={busy}
                    data-wedding-mutating="true"
                    onClick={async () => {
                      await runOverride('restore_primary', undefined, String(activeCeremony._id));
                      setDrawerMode(null);
                    }}
                    className="h-9 px-3 rounded-xl salon-tahoe-control-pill text-xs font-semibold cursor-pointer"
                  >
                    Restore Primary
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setDrawerMode(null)}
                    className="h-9 px-3 rounded-xl salon-tahoe-control-pill text-xs font-semibold cursor-pointer"
                  >
                    Cancel
                  </button>
                )}
                <button
                  type="submit"
                  disabled={busy}
                  className="h-9 px-4 rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-700 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                >
                  {busy ? 'Applying' : adjustTab === 'delay' ? `Apply +${customDelayMins}m Delay` : 'Switch Venue'}
                </button>
              </div>
            </form>
          )}

          {drawerMode === 'walk_in' && (
            <form onSubmit={handleWalkInSubmit} className="flex flex-col h-full min-h-0">
              <div className="px-4 py-3 border-b border-slate-200/70 dark:border-white/[0.08] flex items-start justify-between gap-2 shrink-0">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Quick Walk-In / +1</h3>
                  <p className="text-[11px] text-slate-500 dark:text-zinc-400">Updates roster, catering count &amp; Host Lounge live</p>
                </div>
                <button type="button" onClick={() => setDrawerMode(null)} aria-label="Close" className="tahoe-touch-target relative w-7 h-7 rounded-lg hover:bg-slate-200/70 dark:hover:bg-white/10 flex items-center justify-center cursor-pointer shrink-0">
                  <X className="w-4 h-4 text-slate-600 dark:text-zinc-300" />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto p-4 space-y-3 scrollbar-none">
              <SalonSegmentedControl
                layoutId="wedding-walkin-mode"
                ariaLabel="Walk-in mode"
                equalWidth
                value={walkInMode}
                onChange={(v) => setWalkInMode(v as 'new_walk_in' | 'add_plus_one')}
                options={[
                  { value: 'new_walk_in', label: 'New Walk-In' },
                  { value: 'add_plus_one', label: '+1 to Family' },
                ]}
              />

              {walkInMode === 'add_plus_one' && (
                <label className="block space-y-1">
                  <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">Existing Household</span>
                  {households.length === 0 ? (
                    <p className="text-[11px] text-amber-700 dark:text-amber-300">
                      No existing households added yet. Switch to New Walk-In to create one live.
                    </p>
                  ) : (
                    <SalonSelect
                      value={walkInHouseholdId}
                      onChange={(e) => setWalkInHouseholdId(e.target.value)}
                      className="w-full h-9 rounded-xl bg-white dark:bg-[#17181b] border border-slate-200 dark:border-white/12 px-2.5 text-base md:text-xs"
                    >
                      {households.map((hh) => (
                        <option key={String(hh._id)} value={String(hh._id)}>
                          {hh.householdName}
                        </option>
                      ))}
                    </SalonSelect>
                  )}
                </label>
              )}

              <label className="block space-y-1">
                <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">Guest Full Name</span>
                <input
                  type="text"
                  required
                  value={walkInName}
                  onChange={(e) => setWalkInName(e.target.value)}
                  placeholder="e.g. Rohan Sharma"
                  className={WEDDING_SLATE_INPUT_CLASS}
                />
              </label>

              <label className="block space-y-1">
                <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">WhatsApp Phone (Optional)</span>
                <input
                  type="tel"
                  value={walkInPhone}
                  onChange={(e) => setWalkInPhone(e.target.value)}
                  placeholder="+91 98200 11223"
                  className={`${WEDDING_SLATE_INPUT_CLASS} tabular-nums`}
                />
              </label>

              {walkInMode === 'new_walk_in' && (
                <label className="block space-y-1">
                  <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">Side</span>
                  <SalonSelect
                    value={walkInSide}
                    onChange={(e) => setWalkInSide(e.target.value as any)}
                    className="w-full h-9 rounded-xl bg-white dark:bg-[#17181b] border border-slate-200 dark:border-white/12 px-2.5 text-base md:text-xs"
                  >
                    <option value="bride">Bride Side</option>
                    <option value="groom">Groom Side</option>
                    <option value="both">Both / Common</option>
                    <option value="vip">VIP</option>
                  </SalonSelect>
                </label>
              )}

              <div className="space-y-1">
                <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">Meal Preference</span>
                <div className="flex flex-wrap gap-1.5">
                  {configuredDietOptions.map((diet) => {
                    const active = walkInDiets.includes(diet);
                    return (
                      <button
                        key={diet}
                        type="button"
                        onClick={() =>
                          setWalkInDiets((prev) =>
                            prev.includes(diet) ? prev.filter((x) => x !== diet) : [...prev, diet]
                          )
                        }
                        className={`h-8 px-2.5 rounded-lg text-[11px] font-semibold border cursor-pointer ${
                          active
                            ? 'bg-teal-700 dark:bg-teal-600 text-white border-teal-700 dark:border-teal-600'
                            : 'bg-white dark:bg-[#17181b] border-slate-200 dark:border-white/12 text-slate-700 dark:text-zinc-200'
                        }`}
                      >
                        {diet}
                      </button>
                    );
                  })}
                </div>
              </div>

              {ceremonies.length > 0 && (
                <div className="space-y-1">
                  <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">
                    Attending Ceremonies ({walkInCeremonyIds.length}/{ceremonies.length})
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {ceremonies.map((c) => {
                      const cid = String(c._id);
                      const checked = walkInCeremonyIds.includes(cid);
                      return (
                        <button
                          key={cid}
                          type="button"
                          onClick={() =>
                            setWalkInCeremonyIds((prev) =>
                              prev.includes(cid) ? prev.filter((x) => x !== cid) : [...prev, cid]
                            )
                          }
                          className={`h-8 px-2.5 rounded-lg text-[11px] font-semibold border cursor-pointer ${
                            checked
                              ? 'bg-teal-700 dark:bg-teal-600 text-white border-teal-700 dark:border-teal-600'
                              : 'bg-white dark:bg-[#17181b] border-slate-200 dark:border-white/12 text-slate-700 dark:text-zinc-200'
                          }`}
                        >
                          {c.title}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
              </div>

              <div className="px-4 py-3 border-t border-slate-200/70 dark:border-white/[0.08] flex justify-end gap-2 shrink-0">
                <button type="button" onClick={() => setDrawerMode(null)} className="h-9 px-3 rounded-xl salon-tahoe-control-pill text-xs font-semibold cursor-pointer">
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy || (walkInMode === 'add_plus_one' && !walkInHouseholdId)}
                  data-wedding-mutating="true"
                  className="h-9 px-4 rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-700 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                >
                  {busy ? 'Adding' : 'Add Guest Live'}
                </button>
              </div>
            </form>
          )}

          {drawerMode === 'caterer' && (
            <div className="flex flex-col h-full min-h-0">
              <div className="px-4 py-3 border-b border-slate-200/70 dark:border-white/[0.08] flex items-start justify-between gap-2 shrink-0">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Read-Only Live Caterer Link</h3>
                  <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                    Share live Confirmed / Maybe / Veg / Jain / Non-Veg / Kids / Bar counts — strictly zero guest phones or IDs.
                  </p>
                </div>
                <button type="button" onClick={() => setDrawerMode(null)} aria-label="Close" className="tahoe-touch-target relative w-7 h-7 rounded-lg hover:bg-slate-200/70 dark:hover:bg-white/10 flex items-center justify-center cursor-pointer shrink-0">
                  <X className="w-4 h-4 text-slate-600 dark:text-zinc-300" />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto p-4 space-y-3 scrollbar-none">
              <WeddingTahoeToggle
                compact
                checked={Boolean(catererLinkState?.enabled)}
                onChange={(val) => void handleToggleCatererLink(val)}
                label="Enable Public Caterer Sheet"
                description="Turn OFF anytime to revoke access immediately"
              />

              {catererLinkState?.enabled && fullCatererUrl && (
                <div className="rounded-xl bg-white dark:bg-[#17181b] border border-slate-200 dark:border-white/12 p-3 space-y-2.5">
                  <div className="text-[11px] font-mono break-all text-slate-700 dark:text-zinc-200">
                    {fullCatererUrl}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard?.writeText(fullCatererUrl).catch(() => {});
                        setNotice({ tone: 'success', text: 'Caterer Link copied to clipboard.' });
                      }}
                      className="h-9 px-3 rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Copy className="w-3.5 h-3.5" /> Copy Link
                    </button>
                    <a
                      href={fullCatererUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="h-9 px-3 rounded-xl salon-tahoe-control-pill text-xs font-semibold inline-flex items-center gap-1.5"
                    >
                      <ExternalLink className="w-3.5 h-3.5" /> Open Sheet
                    </a>
                    <button
                      type="button"
                      disabled={busy}
                      data-wedding-mutating="true"
                      onClick={(e) =>
                        setConfirmState({
                          anchorEl: e.currentTarget,
                          title: 'Rotate public Caterer Link?',
                          description: 'Immediately invalidates the previous caterer URL and generates a fresh secret token.',
                          confirmLabel: 'Rotate Link',
                          tone: 'danger',
                          onConfirm: () => handleToggleCatererLink(true, true),
                        })
                      }
                      className="h-9 px-3 rounded-xl salon-tahoe-control-pill text-xs font-semibold cursor-pointer"
                    >
                      Rotate Link
                    </button>
                  </div>
                </div>
              )}
              </div>
            </div>
          )}

          {drawerMode === 'handoff' && (
            <form onSubmit={handleDelegateLead} className="flex flex-col h-full min-h-0">
              <div className="px-4 py-3 border-b border-slate-200/70 dark:border-white/[0.08] flex items-start justify-between gap-2 shrink-0">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Hand Off Lead Control</h3>
                  <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                    Delegate Acting Lead control cleanly to another planner on your agency team.
                  </p>
                </div>
                <button type="button" onClick={() => setDrawerMode(null)} aria-label="Close" className="tahoe-touch-target relative w-7 h-7 rounded-lg hover:bg-slate-200/70 dark:hover:bg-white/10 flex items-center justify-center cursor-pointer shrink-0">
                  <X className="w-4 h-4 text-slate-600 dark:text-zinc-300" />
                </button>
              </div>
              <div className="flex-1 overflow-y-auto p-4 space-y-3 scrollbar-none">
              <label className="block space-y-1">
                <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">Select Next Acting Lead</span>
                <SalonSelect
                  value={selectedLeadUserId}
                  onChange={(e) => setSelectedLeadUserId(e.target.value)}
                  className="w-full h-9 rounded-xl bg-white dark:bg-[#17181b] border border-slate-200 dark:border-white/12 px-2.5 text-base md:text-xs"
                >
                  {teamCandidates.map((u: any) => (
                    <option key={String(u.userId || u._id)} value={String(u.userId || u._id)}>
                      {u.name} ({u.agencyRole || 'planner'})
                    </option>
                  ))}
                </SalonSelect>
              </label>
              </div>
              <div className="px-4 py-3 border-t border-slate-200/70 dark:border-white/[0.08] flex justify-end gap-2 shrink-0">
                <button type="button" onClick={() => setDrawerMode(null)} className="h-9 px-3 rounded-xl salon-tahoe-control-pill text-xs font-semibold cursor-pointer">
                  Cancel
                </button>
                <button type="submit" disabled={busy || !selectedLeadUserId} className="h-9 px-4 rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50">
                  <Check className="w-3.5 h-3.5" /> Hand Off Control
                </button>
              </div>
            </form>
          )}
        </SalonSplitInspector>
        <TahoeConfirmPopover
          open={Boolean(confirmState)}
          anchorEl={confirmState?.anchorEl}
          title={confirmState?.title || ''}
          description={confirmState?.description}
          confirmLabel={confirmState?.confirmLabel || 'Confirm'}
          tone={confirmState?.tone || 'primary'}
          isBusy={busy}
          onConfirm={async () => {
            if (!confirmState) return;
            const fn = confirmState.onConfirm;
            setConfirmState(null);
            await fn();
          }}
          onCancel={() => setConfirmState(null)}
        />
      </div>
    </div>
  );
}
