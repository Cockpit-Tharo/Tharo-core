'use client';

import React, { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import {
  ArrowLeft,
  CalendarDays,
  ChevronDown,
  ChevronUp,
  Clock,
  Copy,
  Download,
  Eye,
  LayoutGrid,
  List,
  ListChecks,
  Megaphone,
  PanelLeftClose,
  Phone,
  Plus,
  RefreshCw,
  RotateCcw,
  Send,
  ShieldAlert,
  Sparkles,
  Users,
  X,
} from 'lucide-react';
import { TahoeDelegatedTooltips } from '@/components/shared/TahoeHoverPill';
import { TahoeConfirmPopover } from '@/components/shared/TahoeConfirmPopover';
import { IPhone18ProFrame } from '@/components/weds/themes/IPhone18ProFrame';
import { SalonNoticeToast } from '@/components/salon/shared/SalonConfirmPopover';
import { SalonDatePicker } from '@/components/salon/shared/SalonDatePicker';
import { SalonTimePicker } from '@/components/salon/shared/SalonTimePicker';
import { SalonKpiCard, SalonKpiStrip } from '@/components/salon/shared/SalonKpiStrip';
import { MicroGradientRing, MicroProportionalTrack } from '@/components/widgets/SalonBentoCharts';
import { SalonSegmentedControl } from '@/components/salon/shared/SalonSegmentedControl';
import { SalonSelect } from '@/components/salon/shared/SalonSelect';
import { SalonSplitInspector } from '@/components/salon/shared/SalonSplitInspector';
import {
  paginateSalonItems,
  SalonAdaptiveFilterDrawer,
  SalonFilterDisclosureSection,
  SalonFiltersToggleButton,
  SalonListPagination,
  SalonToolbarBar,
  SalonToolbarOverflowMenu,
  SalonToolbarPrimaryButton,
  SalonToolbarSearch,
  useSalonDynamicPageSize,
  useSalonFilterController,
} from '@/components/salon/shared/SalonToolbarPrimitives';
import { weddingApiFetch } from '@/weds/lib/apiClient';
import { buildWeddingAbsoluteUrl, copyTextSafe } from '@/weds/lib/routing';
import {
  getWeddingMetaCategoryRate,
  useActiveWeddingBundle,
  WEDDING_META_GST_RATE,
  type WeddingCampaignLogItem,
} from './weddingTopBarShared';

interface WeddingBroadcastViewProps {
  isDarkMode?: boolean;
  initialTemplateBody?: string | null;
  onNavigateWeddingSubTab?: (subTab: string) => void;
  embedded?: boolean;
  externalWedding?: any;
  externalCeremonies?: any[];
  externalHouseholds?: any[];
  externalGroups?: any[];
  externalShowKpiWidgets?: boolean;
  onRefresh?: () => Promise<void> | void;
}

interface CampaignAuditDetail {
  campaignId: string;
  funnel: {
    targeted: number;
    queued: number;
    sent: number;
    delivered: number;
    read: number;
    failed: number;
  };
  jobs: Array<{
    id: string;
    householdId: string | null;
    recipientName: string;
    recipientPhoneE164?: string;
    autoStage?: string;
    status: string;
    deliveryStatus: string;
    lastError: string | null;
    scheduledFor?: string;
    sentAt: string | null;
    isDemoSimulated: boolean;
  }>;
}

const VARIABLE_CHIPS = [
  '{{salutation}}',
  '{{household_name}}',
  '{{member_name}}',
  '{{portal_link}}',
];

const BROADCAST_WIDGETS_KEY = 'tharo_wedding_broadcast_widgets_visible';
const BROADCAST_WIDGETS_EVENT = 'tharo-wedding-broadcast-widgets-change';

const subscribeBroadcastWidgets = (cb: () => void) => {
  if (typeof window === 'undefined') return () => {};
  window.addEventListener('storage', cb);
  window.addEventListener(BROADCAST_WIDGETS_EVENT, cb);
  return () => {
    window.removeEventListener('storage', cb);
    window.removeEventListener(BROADCAST_WIDGETS_EVENT, cb);
  };
};

export function WeddingBroadcastView({
  initialTemplateBody,
  onNavigateWeddingSubTab,
  embedded = false,
  externalWedding,
  externalCeremonies,
  externalHouseholds,
  externalGroups,
  externalShowKpiWidgets,
  onRefresh,
}: WeddingBroadcastViewProps) {
  const bundle = useActiveWeddingBundle({ skipCoreData: embedded });
  const wedding = externalWedding ?? bundle.wedding;
  const ceremonies = externalCeremonies ?? bundle.ceremonies ?? [];
  const households = externalHouseholds ?? bundle.households;
  const groups = externalGroups ?? bundle.groups;
  const loading = embedded ? false : bundle.loading;

  const showKpiStored = useSyncExternalStore(
    subscribeBroadcastWidgets,
    () => {
      try {
        return window.localStorage.getItem(BROADCAST_WIDGETS_KEY) !== 'false';
      } catch {
        return true;
      }
    },
    () => true
  );
  const showKpiWidgets = externalShowKpiWidgets ?? showKpiStored;

  const toggleKpiWidgets = () => {
    const next = !showKpiStored;
    try {
      window.localStorage.setItem(BROADCAST_WIDGETS_KEY, String(next));
      window.dispatchEvent(new Event(BROADCAST_WIDGETS_EVENT));
    } catch {}
  };

  const [viewMode, setViewMode] = useState<'pipeline' | 'composer'>(
    initialTemplateBody ? 'composer' : 'pipeline'
  );
  const [pipelineTab, setPipelineTab] = useState<'all' | 'groups' | 'sent'>('all');
  const [pipelineLayout, setPipelineLayout] = useState<'table' | 'grid'>(() =>
    typeof window !== 'undefined' && window.innerWidth < 768 ? 'grid' : 'table'
  );
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [selectedPipelineItem, setSelectedPipelineItem] = useState<any | null>(null);
  const campaignLogs: WeddingCampaignLogItem[] = bundle.campaigns || [];
  const templates = bundle.templates || [];
  const senderCfg = bundle.wabaConfig;

  // Filter Drawer disclosure
  const [typeSectionOpen, setTypeSectionOpen] = useState(true);
  const [senderSectionOpen, setSenderSectionOpen] = useState(false);

  // Studio Composer State
  const [campaignTitle, setCampaignTitle] = useState('Ceremony & Hospitality Update');
  const [audienceMode, setAudienceMode] = useState<'household' | 'individual_member'>('household');
  const [selectedGroupId, setSelectedGroupId] = useState<string>('');
  const [filterSide, setFilterSide] = useState<string>('');
  const [filterRsvp, setFilterRsvp] = useState<string>('');
  const [filterVip, setFilterVip] = useState<string>('');
  const [filterCeremonyId, setFilterCeremonyId] = useState<string>('');
  const [ceremonyGateMode, setCeremonyGateMode] = useState<
    'gate1_invited' | 'gate2_attending' | 'full_3_gate'
  >('full_3_gate');
  const [pricingCategory, setPricingCategory] = useState<'UTILITY' | 'MARKETING' | 'AUTHENTICATION'>(
    'MARKETING'
  );
  const [messageTemplate, setMessageTemplate] = useState<string>(
    initialTemplateBody ||
      'Warmest greetings {{salutation}} {{household_name}}! Your live wedding schedule and room updates are ready: {{portal_link}}'
  );

  // Schedule State (Now vs Date + Time)
  const [scheduleMode, setScheduleMode] = useState<'now' | 'later'>('now');
  const [scheduleDate, setScheduleDate] = useState<string>(() => {
    const tmr = new Date(Date.now() + 24 * 60 * 60 * 1000);
    return tmr.toISOString().slice(0, 10);
  });
  const [scheduleTime, setScheduleTime] = useState<string>('10:00');

  // Inline Group Authoring
  const [saveGroupOpen, setSaveGroupOpen] = useState(false);
  const [newGroupName, setNewGroupName] = useState('');
  const [savingGroup, setSavingGroup] = useState(false);

  // Retarget specific failed/unreached households
  const [retargetHouseholdIds, setRetargetHouseholdIds] = useState<string[] | null>(null);

  // Delivery Funnel Audit Detail
  const [campaignAudit, setCampaignAudit] = useState<CampaignAuditDetail | null>(null);
  const [loadingAudit, setLoadingAudit] = useState(false);

  const [dryRunPreview, setDryRunPreview] = useState<any | null>(null);
  const [sending, setSending] = useState(false);
  const [confirmDispatch, setConfirmDispatch] = useState<{
    mode: 'custom' | 'invites';
    anchorEl: HTMLElement | null;
  } | null>(null);
  const [notice, setNotice] = useState<{
    id?: string;
    message: string;
    tone?: 'info' | 'success' | 'error';
  } | null>(null);

  const notifyBroadcast = (message: string, tone: 'info' | 'success' | 'error' = 'success') => {
    setNotice({ id: String(Date.now()), message, tone });
  };

  useEffect(() => {
    if (initialTemplateBody) {
      setMessageTemplate(initialTemplateBody);
      setViewMode('composer');
    }
  }, [initialTemplateBody]);

  useEffect(() => {
    setPage(1);
  }, [pipelineTab, search]);

  const inspectorOpen = viewMode === 'pipeline' && Boolean(selectedPipelineItem);

  const filterController = useSalonFilterController(
    'tharo_wedding_broadcast_filters_open',
    true,
    inspectorOpen,
    'wedding-os-workspace'
  );

  const pipelineRows = useMemo(() => {
    const savedRows = (groups || []).map((g: any) => ({
      id: `grp-${g._id}`,
      kind: 'group' as const,
      title: g.name,
      subtitle: g.description || 'Saved dynamic household segment',
      audienceLabel: g.audienceMode === 'individual_member' ? 'Individual Members' : '1 / Household',
      count:
        typeof g.householdCount === 'number'
          ? g.householdCount
          : typeof g.estimatedCount === 'number'
          ? g.estimatedCount
          : households.length,
      status: 'Ready Segment',
      rawGroup: g,
    }));

    const sentRows = (campaignLogs || []).map((log) => ({
      id: log.id,
      kind: 'sent' as const,
      title: log.name,
      subtitle: log.messagePreview,
      audienceLabel: `${log.groupName || 'Wedding Broadcast'} · ${
        senderCfg.mode === 'platform_shared'
          ? 'Our Number · Wedding Invite'
          : `Own Number · ${senderCfg.brandName}`
      }`,
      count: log.recipientCount,
      status: wedding?.isDemo ? 'Demo Dispatched' : log.status === 'completed' ? 'Dispatched' : 'Queued',
      createdAt: log.createdAt,
      rawLog: log,
    }));

    const combined =
      pipelineTab === 'groups'
        ? savedRows
        : pipelineTab === 'sent'
        ? sentRows
        : [...sentRows, ...savedRows];

    const q = search.trim().toLowerCase();
    if (!q) return combined;
    return combined.filter(
      (r) =>
        r.title.toLowerCase().includes(q) ||
        r.subtitle.toLowerCase().includes(q) ||
        r.audienceLabel.toLowerCase().includes(q)
    );
  }, [
    groups,
    households.length,
    campaignLogs,
    pipelineTab,
    search,
    wedding?.isDemo,
    senderCfg.mode,
    senderCfg.brandName,
  ]);

  const pageSize = useSalonDynamicPageSize({
    viewMode: pipelineLayout,
    isFilterRailDocked: filterController.isInlineDocked,
    isRightInspectorOpen: inspectorOpen,
    hasKpiRow: showKpiWidgets,
    tableRowHeight: 58,
    gridCardHeight: 195,
    maxGridCols: 3,
  });

  const { pagedItems: pagedRows, safePage } = useMemo(
    () => paginateSalonItems(pipelineRows, page, pageSize),
    [pipelineRows, page, pageSize]
  );

  useEffect(() => {
    if (!wedding?._id || !selectedPipelineItem || selectedPipelineItem.kind !== 'sent') {
      setCampaignAudit(null);
      return;
    }
    const cid = selectedPipelineItem.rawLog?.id || selectedPipelineItem.id;
    let active = true;
    setLoadingAudit(true);
    weddingApiFetch(
      `/planner/weddings/${encodeURIComponent(wedding._id)}/campaigns/${encodeURIComponent(cid)}`
    )
      .then((res) => {
        if (active) setCampaignAudit(res);
      })
      .catch(() => {
        if (active) setCampaignAudit(null);
      })
      .finally(() => {
        if (active) setLoadingAudit(false);
      });
    return () => {
      active = false;
    };
  }, [wedding?._id, selectedPipelineItem]);

  const computeScheduledIso = (): string | undefined => {
    if (scheduleMode !== 'later' || !scheduleDate) return undefined;
    const dt = new Date(`${scheduleDate}T${scheduleTime || '10:00'}:00`);
    if (Number.isNaN(dt.getTime())) return undefined;
    return dt.toISOString();
  };

  const buildComposerPayload = () => {
    const adHocFilter: Record<string, string> = {};
    if (filterSide) adHocFilter.side = filterSide;
    if (filterRsvp) adHocFilter.rsvpStatus = filterRsvp;
    if (filterVip) adHocFilter.vipTier = filterVip;
    const scheduledFor = computeScheduledIso();
    return {
      audienceMode,
      messageTemplate,
      groupId: selectedGroupId || undefined,
      adHocFilter: Object.keys(adHocFilter).length > 0 ? adHocFilter : undefined,
      householdIds: retargetHouseholdIds && retargetHouseholdIds.length > 0 ? retargetHouseholdIds : undefined,
      ceremonyId: filterCeremonyId || undefined,
      ceremonyGateMode: filterCeremonyId ? ceremonyGateMode : undefined,
      ...(scheduledFor ? { scheduledFor } : {}),
    };
  };

  const estimatedRecipientCount = useMemo(() => {
    if (typeof dryRunPreview?.totalRecipients === 'number') {
      return dryRunPreview.totalRecipients;
    }
    if (retargetHouseholdIds && retargetHouseholdIds.length > 0) {
      return retargetHouseholdIds.length;
    }
    if (selectedGroupId) {
      const grp = (groups || []).find((g: any) => String(g._id) === String(selectedGroupId));
      if (grp) {
        if (audienceMode === 'individual_member' && typeof grp.memberPhoneCount === 'number') {
          return grp.memberPhoneCount;
        }
        if (typeof grp.householdCount === 'number') return grp.householdCount;
        if (typeof grp.estimatedCount === 'number') return grp.estimatedCount;
      }
    }
    const base = households.filter((hh: any) => {
      if (filterSide && hh.side !== filterSide) return false;
      if (filterRsvp && hh.rsvpStatus !== filterRsvp) return false;
      if (filterVip && hh.vipTier !== filterVip) return false;
      return true;
    });
    if (audienceMode === 'individual_member') {
      return base.reduce((sum: number, hh: any) => {
        const phones = new Set<string>();
        for (const m of hh.members || []) {
          if (m.phoneE164) phones.add(m.phoneE164);
        }
        if (phones.size === 0 && hh.primaryPhoneE164) phones.add(hh.primaryPhoneE164);
        return sum + phones.size;
      }, 0);
    }
    return base.length;
  }, [dryRunPreview, retargetHouseholdIds, selectedGroupId, groups, households, filterSide, filterRsvp, filterVip, audienceMode]);

  const costForecast = useMemo(() => {
    const rate = getWeddingMetaCategoryRate(pricingCategory);
    const exGstTotal = estimatedRecipientCount * rate.exGst;
    const gstTotal = exGstTotal * WEDDING_META_GST_RATE;
    const inclGstTotal = exGstTotal + gstTotal;
    return { rate, exGstTotal, gstTotal, inclGstTotal };
  }, [pricingCategory, estimatedRecipientCount]);

  const handleDryRun = async () => {
    if (!wedding?._id) return;
    setSending(true);
    try {
      const preview = await weddingApiFetch(
        `/planner/weddings/${encodeURIComponent(wedding._id)}/messages/custom/preview`,
        {
          method: 'POST',
          body: JSON.stringify(buildComposerPayload()),
        }
      );
      setDryRunPreview(preview);
      notifyBroadcast(
        `Dry-run ready: ${preview?.totalRecipients ?? preview?.targets?.length ?? 0} eligible recipient(s)`,
        'info'
      );
    } catch (err: any) {
      notifyBroadcast(err?.message || 'Dry-run preview failed', 'error');
    } finally {
      setSending(false);
    }
  };

  const handleCreateInlineGroup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!wedding?._id || !newGroupName.trim()) return;
    setSavingGroup(true);
    try {
      const filterCriteria: Record<string, string> = {};
      if (filterSide) filterCriteria.side = filterSide;
      if (filterRsvp) filterCriteria.rsvpStatus = filterRsvp;
      if (filterVip) filterCriteria.vipTier = filterVip;
      const res = await weddingApiFetch(
        `/planner/weddings/${encodeURIComponent(wedding._id)}/groups`,
        {
          method: 'POST',
          body: JSON.stringify({
            name: newGroupName.trim(),
            description: Object.values(filterCriteria).join(' · ') || 'Custom studio segment',
            kind: Object.keys(filterCriteria).length > 0 ? 'dynamic' : 'static',
            filterCriteria: Object.keys(filterCriteria).length > 0 ? filterCriteria : undefined,
            householdIds: retargetHouseholdIds && retargetHouseholdIds.length > 0 ? retargetHouseholdIds : undefined,
          }),
        }
      );
      if (res?.group?._id) {
        setSelectedGroupId(String(res.group._id));
      }
      setNewGroupName('');
      setSaveGroupOpen(false);
      await Promise.all([bundle.silentReload(), onRefresh?.()]);
      notifyBroadcast(`Saved group "${res?.group?.name || 'Segment'}" to database`, 'success');
    } catch (err: any) {
      notifyBroadcast(err?.message || 'Unable to save segment group', 'error');
    } finally {
      setSavingGroup(false);
    }
  };

  const handleSendCampaign = async () => {
    if (!wedding?._id) return;
    if (scheduleMode === 'later') {
      const schedIso = computeScheduledIso();
      if (!schedIso || new Date(schedIso).getTime() <= Date.now()) {
        notifyBroadcast('Pick a future date & time for scheduled broadcast dispatch', 'error');
        setConfirmDispatch(null);
        return;
      }
    }
    setSending(true);
    try {
      const out = await weddingApiFetch(
        `/planner/weddings/${encodeURIComponent(wedding._id)}/messages/custom/send`,
        {
          method: 'POST',
          body: JSON.stringify(buildComposerPayload()),
        }
      );
      const count = out.queuedCount ?? out.totalQueued ?? 0;
      const schedLabel = scheduleMode === 'later' ? ` for ${scheduleDate} ${scheduleTime}` : '';
      notifyBroadcast(
        `Queued ${count} WhatsApp message(s)${schedLabel}${
          wedding.isDemo ? ' (Demo sandbox simulated — zero live sends)' : ''
        }`,
        'success'
      );
      setDryRunPreview(null);
      setRetargetHouseholdIds(null);
      setConfirmDispatch(null);
      await Promise.all([bundle.silentReload(), onRefresh?.()]);
    } catch (err: any) {
      notifyBroadcast(err?.message || 'Failed to queue WhatsApp campaign', 'error');
    } finally {
      setSending(false);
    }
  };

  const handleSendInvites = async () => {
    if (!wedding?._id) return;
    setSending(true);
    try {
      const out = await weddingApiFetch(
        `/planner/weddings/${encodeURIComponent(wedding._id)}/messages/invites`,
        { method: 'POST', body: JSON.stringify({}) }
      );
      const count = out.queuedCount ?? households.length;
      setConfirmDispatch(null);
      notifyBroadcast(`Official invite campaign queued (${count} households)`, 'success');
      await Promise.all([bundle.silentReload(), onRefresh?.()]);
    } catch (err: any) {
      notifyBroadcast(err?.message || 'Invite campaign failed', 'error');
    } finally {
      setSending(false);
    }
  };

  const exportAuditCsv = () => {
    if (!campaignAudit || campaignAudit.jobs.length === 0) return;
    const headers = ['Recipient', 'Phone', 'Stage', 'Status', 'Delivery', 'Error', 'Timestamp'];
    const lines = campaignAudit.jobs.map((j) =>
      [
        `"${(j.recipientName || '').replace(/"/g, '""')}"`,
        `"${j.recipientPhoneE164 || ''}"`,
        `"${j.autoStage || ''}"`,
        `"${j.status}"`,
        `"${j.deliveryStatus}"`,
        `"${(j.lastError || '').replace(/"/g, '""')}"`,
        `"${j.sentAt || j.scheduledFor || ''}"`,
      ].join(',')
    );
    const csv = [headers.join(','), ...lines].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `wedding-campaign-${campaignAudit.campaignId}.csv`;
    link.click();
    URL.revokeObjectURL(url);
    notifyBroadcast(`Exported ${campaignAudit.jobs.length} recipient audit rows`, 'info');
  };

  const eSignApproved = Boolean(wedding?.hostESign?.approved || wedding?.eSignApproval?.approved);

  const launchGroupInStudio = (g: any) => {
    setSelectedGroupId(String(g._id));
    setCampaignTitle(g.name || 'Segment Broadcast');
    if (g.audienceMode) setAudienceMode(g.audienceMode);
    setSelectedPipelineItem(null);
    setViewMode('composer');
  };

  const sampleRendered = useMemo(() => {
    const first = households[0];
    const slug = wedding?.subdomainSlug || 'ananyakabir';
    const token = first?.accessToken || 'guest';
    return messageTemplate
      .replaceAll('{{salutation}}', first?.salutation || 'Shri')
      .replaceAll('{{household_name}}', first?.householdName || 'Sharma Parivar')
      .replaceAll('{{member_name}}', first?.members?.[0]?.fullName || 'Rajesh Sharma')
      .replaceAll('{{portal_link}}', buildWeddingAbsoluteUrl(slug, `g/${token}`));
  }, [messageTemplate, households, wedding?.subdomainSlug]);

  const workspaceBody = (
    <div className="flex-1 min-h-0 flex flex-col overflow-hidden gap-3">
      {viewMode === 'pipeline' ? (
        <>
          <SalonKpiStrip visible={showKpiWidgets} columns={4}>
            <SalonKpiCard
              label="Reachable Families"
              value={households.length}
              subtext="E.164 WhatsApp numbers"
              tone="teal"
              microVisual={
                <MicroGradientRing
                  pct={households.length > 0 ? 100 : 0}
                  tone="teal"
                  sizePx={36}
                />
              }
            />
            <SalonKpiCard
              label="Saved Segments"
              value={groups.length}
              subtext="Wedding guest cohorts"
              tone="blue"
            />
            <SalonKpiCard
              label="Dispatched Runs"
              value={campaignLogs.length}
              subtext={wedding?.isDemo ? 'Demo sandbox safe' : 'Live Cloud API'}
              tone="amber"
              bottomVisual={
                <MicroProportionalTrack
                  segments={[
                    { label: 'Delivered', pct: campaignLogs.length || 1, tone: 'teal' },
                    { label: 'Segments', pct: groups.length || 1, tone: 'blue' },
                  ]}
                />
              }
            />
            <SalonKpiCard
              label="Active Sender"
              value={senderCfg.mode === 'platform_shared' ? 'Wedding Invite' : senderCfg.brandName}
              subtext={eSignApproved ? 'Host E-Sign Approved' : 'E-Sign pending'}
              tone="purple"
            />
          </SalonKpiStrip>

          <div className="flex-1 min-h-0 flex items-stretch overflow-hidden">
            <SalonAdaptiveFilterDrawer
              mode={filterController.mode}
              isDockedOpen={filterController.isDockedOpen}
              isOverlayOpen={filterController.isOverlayOpen}
              onCloseOverlay={filterController.closeOverlay}
              width={252}
            >
              <div className="p-3.5 space-y-3">
                <div className="flex items-center justify-between gap-2 px-1">
                  <span className="text-xs font-semibold text-slate-800 dark:text-zinc-100">Filters</span>
                  <div className="flex items-center gap-1.5">
                    {pipelineTab !== 'all' && (
                      <button
                        type="button"
                        onClick={() => setPipelineTab('all')}
                        className="text-[11px] font-semibold text-teal-700 dark:text-teal-300 hover:underline cursor-pointer"
                      >
                        Reset
                      </button>
                    )}
                    {filterController.isInlineDocked && (
                      <button
                        type="button"
                        onClick={filterController.toggleFilters}
                        aria-label="Hide filters panel"
                        data-tahoe-tooltip="Hide Filters Panel"
                        className="w-6 h-6 rounded-lg hover:bg-slate-200/70 dark:hover:bg-white/10 inline-flex items-center justify-center text-slate-500 dark:text-zinc-400 cursor-pointer"
                      >
                        <PanelLeftClose className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                <SalonFilterDisclosureSection
                  title="Pipeline Scope"
                  isOpen={typeSectionOpen}
                  onToggle={() => setTypeSectionOpen((v) => !v)}
                  summary={pipelineTab === 'all' ? 'All Items' : pipelineTab}
                >
                  {[
                    { value: 'all', label: 'All Broadcasts & Groups' },
                    { value: 'groups', label: `Saved Groups (${groups.length})` },
                    { value: 'sent', label: `Dispatched (${campaignLogs.length})` },
                  ].map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setPipelineTab(opt.value as any)}
                      className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs transition cursor-pointer ${
                        pipelineTab === opt.value
                          ? 'bg-white/95 dark:bg-white/[0.1] font-semibold text-teal-700 dark:text-teal-300 shadow-2xs'
                          : 'text-slate-600 dark:text-zinc-300 hover:bg-white/60 dark:hover:bg-white/[0.05]'
                      }`}
                    >
                      <span>{opt.label}</span>
                    </button>
                  ))}
                </SalonFilterDisclosureSection>

                <SalonFilterDisclosureSection
                  title="Sender Profile"
                  isOpen={senderSectionOpen}
                  onToggle={() => setSenderSectionOpen((v) => !v)}
                  summary={senderCfg.mode === 'platform_shared' ? 'Wedding Invite' : senderCfg.brandName}
                >
                  <div className="px-2.5 py-1.5 text-[11px] text-slate-600 dark:text-zinc-300 space-y-1">
                    <p className="font-semibold text-slate-900 dark:text-white">
                      {senderCfg.mode === 'platform_shared' ? 'Our Number · Wedding Invite' : senderCfg.brandName}
                    </p>
                    <p className="tabular-nums opacity-80">{senderCfg.phoneNumber}</p>
                  </div>
                </SalonFilterDisclosureSection>
              </div>
            </SalonAdaptiveFilterDrawer>

            <div className="flex-1 min-w-0 min-h-0 flex flex-col gap-3 overflow-hidden">
              <SalonToolbarBar workspaceId="wedding-os-workspace">
                <div className="flex items-center gap-2 min-w-0">
                  {!filterController.isInlineDocked && (
                    <SalonFiltersToggleButton
                      isOpen={filterController.mode !== 'docked' && filterController.isOverlayOpen}
                      onClick={filterController.toggleFilters}
                      activeCount={pipelineTab !== 'all' ? 1 : 0}
                    />
                  )}
                  <SalonSegmentedControl
                    layoutId="wedding-broadcast-pipeline-tabs"
                    ariaLabel="Filter broadcast pipeline"
                    compact={filterController.isToolbarCompact}
                    equalWidth={false}
                    value={pipelineTab}
                    onChange={(v) => setPipelineTab(v as any)}
                    options={[
                      { value: 'all', label: 'All' },
                      { value: 'groups', label: 'Saved Groups' },
                      { value: 'sent', label: 'Dispatched' },
                    ]}
                  />
                </div>

                <div className="flex items-center gap-1.5 min-w-0 shrink-0">
                  <SalonToolbarSearch
                    value={search}
                    onChange={setSearch}
                    placeholder="Search campaigns, groups"
                    compact={filterController.isSearchCompact}
                  />
                  <SalonListPagination
                    totalItems={pipelineRows.length}
                    currentPage={safePage}
                    pageSize={pageSize}
                    onPageChange={setPage}
                    compact={filterController.isToolbarCompact}
                  />
                  <SalonToolbarOverflowMenu
                    viewToggle={{
                      layoutId: 'wedding-broadcast-layout',
                      ariaLabel: 'Broadcast pipeline view',
                      value: pipelineLayout,
                      onChange: (next) => setPipelineLayout(next as 'table' | 'grid'),
                      options: [
                        { value: 'table', label: 'Table View', icon: <List className="w-3.5 h-3.5 shrink-0" /> },
                        { value: 'grid', label: 'Card Grid', icon: <LayoutGrid className="w-3.5 h-3.5 shrink-0" /> },
                      ],
                    }}
                    items={[
                      {
                        id: 'queue-official-invites',
                        label: 'Queue Official Invites',
                        title: 'Queue official invite template to invited households',
                        icon: <Send className="w-3.5 h-3.5 shrink-0" />,
                        disabled: sending,
                        onClick: () => setConfirmDispatch({ mode: 'invites', anchorEl: null }),
                      },
                    ]}
                  />
                  <SalonToolbarPrimaryButton
                    label="New Broadcast"
                    mobileLabel="Studio"
                    icon={<Plus className="w-3.5 h-3.5" />}
                    onClick={() => setViewMode('composer')}
                  />
                </div>
              </SalonToolbarBar>

              {pipelineLayout === 'table' ? (
                <div className="flex-1 min-h-0 salon-tahoe-table-shell overflow-auto scrollbar-none">
                  <table data-tahoe-grid-table="true" className="w-full text-xs border-collapse">
                    <thead className="sticky top-0 z-10">
                      <tr>
                        <th className="py-2.5 px-3 text-center align-middle whitespace-nowrap text-[11px] font-semibold">
                          Campaign / Segment
                        </th>
                        <th className="hidden @[740px]:table-cell py-2.5 px-3 text-center align-middle whitespace-nowrap text-[11px] font-semibold">
                          Audience / Sender
                        </th>
                        <th className="hidden @[620px]:table-cell py-2.5 px-3 text-center align-middle whitespace-nowrap text-[11px] font-semibold">
                          Reach
                        </th>
                        <th className="py-2.5 px-3 text-center align-middle whitespace-nowrap text-[11px] font-semibold">
                          Status
                        </th>
                        <th className="py-2.5 px-3 text-center align-middle whitespace-nowrap text-[11px] font-semibold">
                          Action
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {pagedRows.map((row) => {
                        const isSelected = selectedPipelineItem?.id === row.id;
                        return (
                          <tr
                            key={row.id}
                            onClick={() => setSelectedPipelineItem(row)}
                            className={`cursor-pointer transition ${
                              isSelected
                                ? 'bg-teal-50/60 dark:bg-teal-500/10'
                                : 'hover:bg-slate-50/80 dark:hover:bg-white/[0.03]'
                            }`}
                          >
                            <td className="py-2.5 px-3 align-middle text-left">
                              <p className="font-semibold text-slate-900 dark:text-white whitespace-normal break-words">
                                {row.title}
                              </p>
                              <p className="text-[11px] text-slate-500 dark:text-zinc-400 max-h-14 overflow-y-auto scrollbar-none whitespace-normal break-words">
                                {row.subtitle}
                              </p>
                              <div className="@[740px]:hidden text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5">
                                Audience: {row.audienceLabel}
                              </div>
                              <div className="@[620px]:hidden text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5 tabular-nums">
                                Reach: {row.count} recipients
                              </div>
                            </td>
                            <td className="hidden @[740px]:table-cell py-2.5 px-3 align-middle text-center text-slate-700 dark:text-zinc-300">
                              {row.audienceLabel}
                            </td>
                            <td className="hidden @[620px]:table-cell py-2.5 px-3 align-middle text-center tabular-nums font-semibold text-slate-700 dark:text-zinc-200">
                              {row.count}
                            </td>
                            <td className="py-2.5 px-3 align-middle text-center">
                              <span className="text-xs font-semibold text-teal-700 dark:text-teal-300">
                                {row.status}
                              </span>
                            </td>
                            <td className="py-2.5 px-3 align-middle text-center">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setSelectedPipelineItem(row);
                                }}
                                aria-label={`Inspect ${row.title}`}
                                data-tahoe-tooltip="Inspect & Funnel Audit"
                                className="relative w-7 h-7 rounded-lg border border-slate-200/80 dark:border-white/10 bg-white dark:bg-white/[0.05] hover:bg-slate-50 dark:hover:bg-white/10 inline-flex items-center justify-center text-slate-600 dark:text-zinc-300 cursor-pointer"
                              >
                                <ListChecks className="w-3.5 h-3.5" />
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                      {pagedRows.length === 0 && (
                        <tr>
                          <td colSpan={5} className="py-10 text-center text-slate-500 dark:text-zinc-400">
                            No saved segments or broadcasts match
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="flex-1 min-h-0 overflow-y-auto scrollbar-none pb-2">
                  <div className="grid grid-cols-1 @[560px]:grid-cols-2 @[900px]:grid-cols-3 gap-3">
                    {pagedRows.map((row) => (
                      <div
                        key={row.id}
                        onClick={() => setSelectedPipelineItem(row)}
                        className="h-full rounded-2xl p-4 salon-tahoe-grid-card flex flex-col justify-between gap-2.5 cursor-pointer"
                      >
                        <div className="space-y-1.5">
                          <div className="flex items-start justify-between gap-2">
                            <h3 className="text-sm font-semibold text-slate-900 dark:text-white whitespace-normal break-words">
                              {row.title}
                            </h3>
                            <span className="text-[11px] font-semibold text-teal-700 dark:text-teal-300 shrink-0">
                              {row.status}
                            </span>
                          </div>
                          <p className="text-xs text-slate-500 dark:text-zinc-400 max-h-14 overflow-y-auto scrollbar-none whitespace-normal break-words">
                            {row.subtitle}
                          </p>
                        </div>
                        <div className="mt-auto pt-2.5 border-t border-slate-200/70 dark:border-white/[0.07] flex items-center justify-between gap-2">
                          <span className="text-[11px] text-slate-500 dark:text-zinc-400 tabular-nums">
                            {row.count} recipients
                          </span>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              if (row.kind === 'group') launchGroupInStudio(row.rawGroup);
                              else setSelectedPipelineItem(row);
                            }}
                            className="h-7 px-2.5 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <ListChecks className="w-3 h-3" />
                            <span>{row.kind === 'group' ? 'Use Segment' : 'Inspect'}</span>
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Right Split Inspector: Delivery Funnel + Audit Table + Smart Retargeting */}
            <SalonSplitInspector
              isOpen={inspectorOpen}
              panelKey={selectedPipelineItem?.id || null}
              onClose={() => setSelectedPipelineItem(null)}
              surface="slate"
              size="standard"
              workspaceId="wedding-os-workspace"
              ariaLabel="Broadcast delivery audit and details"
            >
              {selectedPipelineItem && (
                <div className="p-4 flex flex-col gap-3 h-full overflow-y-auto scrollbar-none">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="text-sm font-semibold text-slate-900 dark:text-white whitespace-normal break-words">
                        {selectedPipelineItem.title}
                      </h3>
                      <p className="text-[11px] text-slate-500 dark:text-zinc-400 tabular-nums">
                        {selectedPipelineItem.status} · {selectedPipelineItem.count} targeted
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setSelectedPipelineItem(null)}
                      aria-label="Close inspector"
                      className="w-7 h-7 rounded-lg hover:bg-slate-200/70 dark:hover:bg-white/10 flex items-center justify-center cursor-pointer"
                    >
                      <X className="w-4 h-4 text-slate-600 dark:text-zinc-300" />
                    </button>
                  </div>

                  <div className="rounded-xl bg-white/82 dark:bg-white/[0.05] border border-slate-200/80 dark:border-white/10 p-3 space-y-1.5 text-xs">
                    <p className="text-[11px] font-semibold text-slate-500 dark:text-zinc-400">
                      Audience / Message
                    </p>
                    <p className="text-slate-800 dark:text-zinc-200 leading-relaxed whitespace-normal break-words">
                      {selectedPipelineItem.subtitle}
                    </p>
                  </div>

                  {selectedPipelineItem.kind === 'sent' && (
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-semibold text-slate-700 dark:text-zinc-200">
                          Delivery Funnel Audit
                        </span>
                        {campaignAudit && campaignAudit.jobs.length > 0 && (
                          <button
                            type="button"
                            onClick={exportAuditCsv}
                            className="h-7 px-2 rounded-lg salon-tahoe-control-pill text-[11px] font-semibold text-slate-700 dark:text-zinc-200 inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Download className="w-3 h-3" />
                            <span>Export CSV</span>
                          </button>
                        )}
                      </div>

                      {loadingAudit ? (
                        <div className="rounded-xl bg-white/75 dark:bg-white/[0.04] p-4 text-center text-xs text-slate-500 dark:text-zinc-400">
                          Loading recipient delivery funnel...
                        </div>
                      ) : campaignAudit ? (
                        <>
                          <div className="grid grid-cols-5 gap-1 text-center text-[10.5px] tabular-nums">
                            {[
                              { label: 'Target', val: campaignAudit.funnel.targeted, cls: 'text-slate-900 dark:text-white' },
                              { label: 'Deliv.', val: campaignAudit.funnel.delivered, cls: 'text-teal-700 dark:text-teal-300' },
                              { label: 'Read', val: campaignAudit.funnel.read, cls: 'text-sky-700 dark:text-sky-300' },
                              { label: 'Queue', val: campaignAudit.funnel.queued, cls: 'text-indigo-700 dark:text-indigo-300' },
                              { label: 'Skip/Fail', val: campaignAudit.funnel.failed, cls: 'text-amber-700 dark:text-amber-300' },
                            ].map((m) => (
                              <div
                                key={m.label}
                                className="rounded-lg bg-white/82 dark:bg-white/[0.04] border border-slate-200/80 dark:border-white/10 p-1.5"
                              >
                                <div className="text-[10px] text-slate-500 dark:text-zinc-400">{m.label}</div>
                                <div className={`font-bold text-xs ${m.cls}`}>{m.val}</div>
                              </div>
                            ))}
                          </div>

                          <div className="max-h-56 overflow-y-auto scrollbar-none space-y-1.5">
                            {campaignAudit.jobs.map((job) => (
                              <div
                                key={job.id}
                                className="rounded-xl bg-white/82 dark:bg-white/[0.04] border border-slate-200/80 dark:border-white/10 px-2.5 py-2 text-[11px] flex items-center justify-between gap-2"
                              >
                                <div className="min-w-0">
                                  <p className="font-semibold text-slate-900 dark:text-white whitespace-normal break-words">
                                    {job.recipientName}
                                  </p>
                                  <p className="text-[10.5px] text-slate-500 dark:text-zinc-400 tabular-nums">
                                    {job.recipientPhoneE164 || 'No number'}
                                    {job.lastError ? ` · ${job.lastError}` : ''}
                                  </p>
                                </div>
                                <span
                                  className={`text-[10px] font-semibold uppercase shrink-0 ${
                                    job.status === 'failed' || job.status === 'cancelled'
                                      ? 'text-amber-700 dark:text-amber-300'
                                      : 'text-teal-700 dark:text-teal-300'
                                  }`}
                                >
                                  {job.deliveryStatus || job.status}
                                </span>
                              </div>
                            ))}
                          </div>

                          {(() => {
                            const retargetIds = Array.from(
                              new Set(
                                campaignAudit.jobs
                                  .filter((j) => (j.status === 'failed' || j.status === 'queued') && j.householdId)
                                  .map((j) => String(j.householdId))
                              )
                            );
                            if (retargetIds.length === 0) return null;
                            return (
                              <button
                                type="button"
                                onClick={() => {
                                  setRetargetHouseholdIds(retargetIds);
                                  setCampaignTitle(`Follow-Up: ${selectedPipelineItem.title}`);
                                  if (selectedPipelineItem.rawLog?.messagePreview) {
                                    setMessageTemplate(selectedPipelineItem.rawLog.messagePreview);
                                  }
                                  setSelectedPipelineItem(null);
                                  setViewMode('composer');
                                  notifyBroadcast(
                                    `Loaded ${retargetIds.length} failed/pending household(s) into Composer for smart retargeting`,
                                    'info'
                                  );
                                }}
                                className="w-full h-8 rounded-xl border border-amber-400/50 bg-amber-50/90 dark:bg-amber-500/10 text-amber-800 dark:text-amber-200 text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                              >
                                <RotateCcw className="w-3.5 h-3.5" />
                                <span>Smart Retarget {retargetIds.length} Pending/Failed</span>
                              </button>
                            );
                          })()}
                        </>
                      ) : null}
                    </div>
                  )}

                  <div className="mt-auto pt-3 flex items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        if (selectedPipelineItem.rawGroup) {
                          launchGroupInStudio(selectedPipelineItem.rawGroup);
                        } else if (selectedPipelineItem.rawLog) {
                          setMessageTemplate(selectedPipelineItem.rawLog.messagePreview);
                          setCampaignTitle(selectedPipelineItem.title);
                          setRetargetHouseholdIds(null);
                          setSelectedPipelineItem(null);
                          setViewMode('composer');
                        }
                      }}
                      className="w-full h-9 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>Open in Broadcast Studio</span>
                    </button>
                  </div>
                </div>
              )}
            </SalonSplitInspector>
          </div>
        </>
      ) : (
        /* ── STUDIO COMPOSER VIEW (Mobile + Tablet + Desktop Responsive Dual Pane) ── */
        <div className={`flex-1 min-h-0 flex flex-col overflow-y-auto scrollbar-none ${!embedded ? 'pb-24 lg:pb-4' : 'pb-2'}`}>
          <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_360px] gap-3 items-start">
            <section className="salon-tahoe-grid-card rounded-2xl p-4 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                    <Megaphone className="w-4 h-4 text-teal-600 dark:text-teal-400" />
                    Audience &amp; Message Composer
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
                    Target saved wedding segments or dynamic household filters
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="h-8 px-2.5 rounded-xl salon-tahoe-control-pill text-[11px] font-semibold text-slate-700 dark:text-zinc-200 inline-flex items-center gap-1.5">
                    <Phone className="w-3 h-3 text-teal-600 dark:text-teal-400" />
                    <span>
                      {senderCfg.mode === 'platform_shared'
                        ? 'Our Number · Wedding Invite'
                        : `Own Number · ${senderCfg.brandName}`}
                    </span>
                  </span>
                  <button
                    type="button"
                    disabled={sending}
                    onClick={(e) => setConfirmDispatch({ mode: 'invites', anchorEl: e.currentTarget })}
                    className="h-8 px-3 rounded-xl border border-teal-500/35 bg-teal-50/80 dark:bg-teal-500/15 text-teal-800 dark:text-teal-300 text-xs font-semibold hover:bg-teal-100/80 cursor-pointer"
                  >
                    Queue Official Invites
                  </button>
                </div>
              </div>

              {retargetHouseholdIds && retargetHouseholdIds.length > 0 && (
                <div className="rounded-xl border border-amber-300/80 dark:border-amber-500/30 bg-amber-50/90 dark:bg-amber-500/10 px-3 py-2 flex items-center justify-between gap-2 text-xs">
                  <span className="font-medium text-amber-900 dark:text-amber-200 tabular-nums">
                    Smart Retarget active: targeting {retargetHouseholdIds.length} failed/pending household(s)
                  </span>
                  <button
                    type="button"
                    onClick={() => setRetargetHouseholdIds(null)}
                    className="text-[11px] font-semibold text-amber-800 dark:text-amber-300 hover:underline cursor-pointer"
                  >
                    Clear Retarget
                  </button>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                <label className="block space-y-1">
                  <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">
                    Campaign Title
                  </span>
                  <input
                    type="text"
                    value={campaignTitle}
                    onChange={(e) => setCampaignTitle(e.target.value)}
                    className="w-full h-9 rounded-xl border border-slate-200/85 dark:border-white/10 bg-white/82 dark:bg-white/[0.06] px-2.5 text-xs font-medium text-slate-900 dark:text-white"
                  />
                </label>

                <label className="block space-y-1">
                  <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">
                    Granularity
                  </span>
                  <SalonSelect
                    value={audienceMode}
                    onChange={(e) => setAudienceMode(e.target.value as any)}
                    className="w-full h-9 rounded-xl border border-slate-200/85 dark:border-white/10 bg-white/82 dark:bg-white/[0.06] px-2.5 text-xs font-semibold text-slate-900 dark:text-white"
                  >
                    <option value="household">Household Primary (1/Family)</option>
                    <option value="individual_member">Individual Members</option>
                  </SalonSelect>
                </label>

                <div className="space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">
                      Saved Group
                    </span>
                    <button
                      type="button"
                      onClick={() => setSaveGroupOpen((v) => !v)}
                      className="text-[10.5px] font-semibold text-teal-700 dark:text-teal-300 hover:underline cursor-pointer"
                    >
                      {saveGroupOpen ? 'Cancel' : '+ Save Filter as Group'}
                    </button>
                  </div>
                  <SalonSelect
                    value={selectedGroupId}
                    onChange={(e) => setSelectedGroupId(e.target.value)}
                    className="w-full h-9 rounded-xl border border-slate-200/85 dark:border-white/10 bg-white/82 dark:bg-white/[0.06] px-2.5 text-xs text-slate-900 dark:text-white"
                  >
                    <option value="">Dynamic Filter (All Matching)</option>
                    {groups.map((g) => (
                      <option key={String(g._id)} value={String(g._id)}>
                        {g.name}
                      </option>
                    ))}
                  </SalonSelect>
                </div>

                <label className="block space-y-1">
                  <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">
                    Side / RSVP Filter
                  </span>
                  <SalonSelect
                    value={`${filterSide}:${filterRsvp}`}
                    onChange={(e) => {
                      const [s, r] = e.target.value.split(':');
                      setFilterSide(s || '');
                      setFilterRsvp(r || '');
                    }}
                    className="w-full h-9 rounded-xl border border-slate-200/85 dark:border-white/10 bg-white/82 dark:bg-white/[0.06] px-2.5 text-xs text-slate-900 dark:text-white"
                  >
                    <option value=":">Any Side · Any RSVP</option>
                    <option value="bride:">Bride Side</option>
                    <option value="groom:">Groom Side</option>
                    <option value=":pending">Pending RSVP Only</option>
                    <option value=":confirmed">Confirmed Guests Only</option>
                  </SalonSelect>
                </label>

                {ceremonies.length > 0 && (
                  <>
                    <label className="block space-y-1">
                      <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">
                        Ceremony Gate Filter
                      </span>
                      <SalonSelect
                        value={filterCeremonyId}
                        onChange={(e) => setFilterCeremonyId(e.target.value)}
                        className="w-full h-9 rounded-xl border border-slate-200/85 dark:border-white/10 bg-white/82 dark:bg-white/[0.06] px-2.5 text-xs text-slate-900 dark:text-white"
                      >
                        <option value="">All Ceremonies (No Gate Filter)</option>
                        {ceremonies.map((c: any) => (
                          <option key={String(c._id)} value={String(c._id)}>
                            {c.title}
                          </option>
                        ))}
                      </SalonSelect>
                    </label>
                    {filterCeremonyId && (
                      <label className="block space-y-1">
                        <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">
                          Gate Filtering Depth
                        </span>
                        <SalonSelect
                          value={ceremonyGateMode}
                          onChange={(e) => setCeremonyGateMode(e.target.value as any)}
                          className="w-full h-9 rounded-xl border border-slate-200/85 dark:border-white/10 bg-white/82 dark:bg-white/[0.06] px-2.5 text-xs text-slate-900 dark:text-white"
                        >
                          <option value="full_3_gate">Full 3-Gate (Invited + Attending + Arrival Ready)</option>
                          <option value="gate2_attending">Gate 2 (Invited + Attending Only)</option>
                          <option value="gate1_invited">Gate 1 (Invited Only)</option>
                        </SalonSelect>
                      </label>
                    )}
                  </>
                )}
              </div>

              {/* Inline Save Filter Segment as Persistent Group */}
              {saveGroupOpen && (
                <form
                  onSubmit={handleCreateInlineGroup}
                  className="rounded-xl bg-slate-50/90 dark:bg-white/[0.04] border border-slate-200/80 dark:border-white/10 p-3 flex flex-wrap items-center gap-2"
                >
                  <input
                    type="text"
                    required
                    value={newGroupName}
                    onChange={(e) => setNewGroupName(e.target.value)}
                    placeholder="e.g. Bride Side Confirmed VIP"
                    className="flex-1 min-w-[180px] h-8 rounded-lg bg-white/90 dark:bg-white/[0.06] border border-slate-200/85 dark:border-white/10 px-2.5 text-xs text-slate-900 dark:text-white"
                  />
                  <button
                    type="submit"
                    disabled={savingGroup}
                    className="h-8 px-3 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                  >
                    {savingGroup ? 'Saving...' : 'Save Segment'}
                  </button>
                </form>
              )}

              {/* Quick Template Picker */}
              <div className="space-y-1.5">
                <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">
                  Load Curated Wedding Template
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {templates.slice(0, 6).map((tpl) => (
                    <button
                      key={tpl.id}
                      type="button"
                      onClick={() => {
                        setCampaignTitle(tpl.title);
                        setMessageTemplate(tpl.body);
                        setPricingCategory(tpl.category);
                      }}
                      className="h-7 px-2.5 rounded-lg border border-slate-200/80 dark:border-white/10 bg-slate-50/90 dark:bg-white/[0.05] hover:bg-slate-100 dark:hover:bg-white/10 text-[11px] font-medium text-slate-700 dark:text-zinc-200 cursor-pointer"
                    >
                      {tpl.title}
                    </button>
                  ))}
                </div>
              </div>

              {/* Message Body & Dynamic Variable Tokens */}
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">
                    WhatsApp Message Body
                  </span>
                  <div className="flex flex-wrap gap-1">
                    {VARIABLE_CHIPS.map((chip) => (
                      <button
                        key={chip}
                        type="button"
                        onClick={() => setMessageTemplate((prev) => `${prev} ${chip}`)}
                        className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-white/[0.08] hover:bg-slate-200 dark:hover:bg-white/[0.14] text-[11px] font-mono text-slate-700 dark:text-zinc-200 cursor-pointer"
                      >
                        {chip}
                      </button>
                    ))}
                  </div>
                </div>
                <textarea
                  rows={4}
                  value={messageTemplate}
                  onChange={(e) => setMessageTemplate(e.target.value)}
                  className="w-full rounded-xl border border-slate-200/85 dark:border-white/10 bg-white/82 dark:bg-white/[0.06] p-3 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-slate-400"
                />
              </div>

              {/* Schedule Dispatch & Meta Oct 2026 India Pricing Forecast */}
              <div className="rounded-xl bg-slate-50/90 dark:bg-white/[0.04] border border-slate-200/80 dark:border-white/10 p-3 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <SalonSegmentedControl
                    layoutId="wedding-broadcast-sched-mode"
                    ariaLabel="Dispatch timing"
                    equalWidth={false}
                    value={scheduleMode}
                    onChange={(v) => setScheduleMode(v as 'now' | 'later')}
                    options={[
                      { value: 'now', label: 'Send Immediately' },
                      { value: 'later', label: 'Schedule Date & Time' },
                    ]}
                  />
                  <div className="inline-flex items-center gap-1.5 text-xs">
                    <span className="text-[11px] font-semibold text-slate-500 dark:text-zinc-400">Rate Tier</span>
                    <SalonSelect
                      value={pricingCategory}
                      onChange={(e) => setPricingCategory(e.target.value as any)}
                      className="h-8 rounded-lg border border-slate-200/85 dark:border-white/10 bg-white/90 dark:bg-white/[0.06] px-2 text-xs text-slate-900 dark:text-white"
                    >
                      <option value="MARKETING">Marketing (₹0.8631 ex-GST)</option>
                      <option value="UTILITY">Utility (₹0.1150 ex-GST)</option>
                      <option value="AUTHENTICATION">Auth OTP (₹0.1150 ex-GST)</option>
                    </SalonSelect>
                  </div>
                </div>

                {scheduleMode === 'later' && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <div className="space-y-1">
                      <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">
                        Scheduled Date
                      </span>
                      <SalonDatePicker
                        value={scheduleDate}
                        onValueChange={setScheduleDate}
                        className="w-full h-8 rounded-xl"
                      />
                    </div>
                    <div className="space-y-1">
                      <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">
                        Scheduled Time
                      </span>
                      <SalonTimePicker
                        value={scheduleTime}
                        onValueChange={setScheduleTime}
                        className="w-full h-8 rounded-xl"
                      />
                    </div>
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600 dark:text-zinc-300 tabular-nums pt-1 border-t border-slate-200/60 dark:border-white/[0.06]">
                  <span>
                    Est. {estimatedRecipientCount} recipient(s) · Ex-GST ₹{costForecast.exGstTotal.toFixed(2)} + 18% GST ₹
                    {costForecast.gstTotal.toFixed(2)}
                  </span>
                  <span className="font-semibold text-slate-900 dark:text-white">
                    Total Est. ₹{costForecast.inclGstTotal.toFixed(2)}
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <div className="inline-flex items-center gap-2 text-xs text-slate-600 dark:text-zinc-300">
                  <span>Tier</span>
                  <SalonSelect
                    value={filterVip}
                    onChange={(e) => setFilterVip(e.target.value)}
                    className="h-8 min-w-[100px] rounded-xl border border-slate-200/85 dark:border-white/10 bg-white/82 dark:bg-white/[0.06] px-2.5 text-xs text-slate-900 dark:text-white"
                  >
                    <option value="">All</option>
                    <option value="vvip">VVIP</option>
                    <option value="vip">VIP</option>
                    <option value="standard">Standard</option>
                  </SalonSelect>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={sending}
                    onClick={handleDryRun}
                    className="h-9 px-3.5 rounded-xl salon-tahoe-control-pill text-xs font-semibold text-slate-800 dark:text-zinc-100 inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    <span>Dry-Run Preview</span>
                  </button>
                  <button
                    type="button"
                    disabled={sending}
                    onClick={(e) => setConfirmDispatch({ mode: 'custom', anchorEl: e.currentTarget })}
                    className="h-9 px-4 rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    {scheduleMode === 'later' ? <Clock className="w-3.5 h-3.5" /> : <Send className="w-3.5 h-3.5" />}
                    <span>{scheduleMode === 'later' ? 'Schedule Broadcast' : 'Queue Broadcast'}</span>
                  </button>
                </div>
              </div>
            </section>

            {/* Right Pane: Live WhatsApp Mobile Frame Preview + Matched Dry-Run Recipients */}
            <aside className="rounded-2xl bg-[#eef1f6]/95 dark:bg-[#14161c]/95 border border-slate-200/80 dark:border-white/[0.08] p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h4 className="text-xs font-semibold text-slate-900 dark:text-white">
                  Live WhatsApp Preview
                </h4>
                <span className="text-[11px] font-medium text-teal-700 dark:text-teal-300">
                  {senderCfg.mode === 'platform_shared' ? 'Wedding Invite' : senderCfg.brandName}
                </span>
              </div>

              {!eSignApproved && (
                <div className="rounded-xl bg-amber-50/90 dark:bg-amber-950/35 border border-amber-200/80 dark:border-amber-500/25 p-2.5 text-[11px] text-amber-950 dark:text-amber-200 flex items-start gap-2">
                  <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5 text-amber-700 dark:text-amber-400" />
                  <span>Host Pre-Broadcast E-Sign approval is pending in Host View</span>
                </div>
              )}

              {/* Live iPhone 18 Pro WhatsApp Frame Preview */}
              <IPhone18ProFrame
                compact
                maxWidthClass="max-w-[288px]"
                statusTone="light"
                statusBarClassName="bg-[#075e54]"
                screenClassName="bg-[#efeae2] dark:bg-[#0b141a]"
              >
                <div className="px-3.5 py-2 bg-[#075e54] text-white flex items-center gap-2">
                  <div className="w-7 h-7 rounded-full bg-white/15 flex items-center justify-center text-[10px] font-bold">
                    {senderCfg.mode === 'platform_shared' ? 'WI' : senderCfg.brandName.slice(0, 2).toUpperCase()}
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-semibold whitespace-normal break-words">
                      {senderCfg.mode === 'platform_shared' ? 'Wedding Invite' : senderCfg.brandName}
                    </div>
                    <div className="text-[10px] text-white/75 tabular-nums whitespace-normal break-words">
                      {senderCfg.phoneNumber}
                    </div>
                  </div>
                </div>
                <div className="p-3 flex-1">
                  <div className="rounded-xl rounded-tl-sm bg-white dark:bg-[#202c33] text-slate-900 dark:text-zinc-100 p-3 text-xs leading-relaxed shadow-2xs break-words">
                    {sampleRendered}
                  </div>
                </div>
              </IPhone18ProFrame>

              {dryRunPreview && (
                <div className="space-y-2 pt-1">
                  <div className="flex items-center justify-between text-xs font-semibold text-slate-900 dark:text-white tabular-nums">
                    <span className="inline-flex items-center gap-1">
                      <Users className="w-3.5 h-3.5 text-teal-600" />
                      {dryRunPreview.totalRecipients || 0} recipient(s)
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        void copyTextSafe(sampleRendered);
                        notifyBroadcast('Copied sample WhatsApp copy', 'info');
                      }}
                      className="text-[11px] font-medium text-teal-700 dark:text-teal-300 inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Copy className="w-3 h-3" />
                      Copy sample
                    </button>
                  </div>
                  {dryRunPreview.skippedCounts && dryRunPreview.skippedCounts.total > 0 && (
                    <p className="text-[11px] text-amber-800 dark:text-amber-300 tabular-nums">
                      Filtered out: {dryRunPreview.skippedCounts.total} (G1 Not Invited:{' '}
                      {dryRunPreview.skippedCounts.gate1}, G2 Not Attending:{' '}
                      {dryRunPreview.skippedCounts.gate2}, G3 Late Arrival:{' '}
                      {dryRunPreview.skippedCounts.gate3})
                    </p>
                  )}
                  <div className="space-y-1.5 max-h-56 overflow-y-auto scrollbar-none">
                    {(dryRunPreview.samples || dryRunPreview.preview || []).slice(0, 4).map((s: any, i: number) => (
                      <div
                        key={i}
                        className="rounded-xl bg-white/85 dark:bg-white/[0.05] border border-slate-200/80 dark:border-white/10 p-2.5 text-[11px] space-y-0.5"
                      >
                        <p className="font-semibold text-slate-900 dark:text-white">
                          {s.recipientName || s.householdName}
                        </p>
                        <p className="text-slate-500 dark:text-zinc-400 tabular-nums">{s.phoneE164}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </aside>
          </div>
        </div>
      )}

      <TahoeConfirmPopover
        open={Boolean(confirmDispatch)}
        title={
          confirmDispatch?.mode === 'invites'
            ? 'Queue Official Wedding Invites?'
            : scheduleMode === 'later'
            ? `Schedule "${campaignTitle}"?`
            : `Dispatch "${campaignTitle}" Now?`
        }
        description={
          confirmDispatch?.mode === 'invites'
            ? `Queues official personalized invite templates for ${households.length} household(s) via ${
                senderCfg.mode === 'platform_shared' ? 'Wedding Invite' : senderCfg.brandName
              }.`
            : `Targets ${estimatedRecipientCount} recipient(s) via ${
                senderCfg.mode === 'platform_shared' ? 'Wedding Invite' : senderCfg.brandName
              } · Est. ₹${costForecast.exGstTotal.toFixed(2)} + 18% GST = ₹${costForecast.inclGstTotal.toFixed(2)}${
                scheduleMode === 'later' ? ` · Scheduled for ${scheduleDate} ${scheduleTime}` : ''
              }.`
        }
        confirmLabel={
          confirmDispatch?.mode === 'invites'
            ? 'Queue Official Invites'
            : scheduleMode === 'later'
            ? 'Confirm Schedule'
            : 'Queue Broadcast'
        }
        tone="primary"
        isBusy={sending}
        anchorEl={confirmDispatch?.anchorEl}
        onConfirm={() => {
          if (confirmDispatch?.mode === 'invites') void handleSendInvites();
          else void handleSendCampaign();
        }}
        onCancel={() => setConfirmDispatch(null)}
      />

      <SalonNoticeToast notice={notice} onDismiss={() => setNotice(null)} />
    </div>
  );

  if (embedded) {
    return (
      <div className="flex-1 min-h-0 flex flex-col overflow-hidden gap-3">
        <div className="flex items-center justify-between gap-2 shrink-0">
          <SalonSegmentedControl
            layoutId="wedding-broadcast-embedded-mode"
            ariaLabel="Broadcast workspace mode"
            equalWidth={false}
            value={viewMode}
            onChange={(v) => setViewMode(v as 'pipeline' | 'composer')}
            options={[
              { value: 'pipeline', label: 'Pipeline & Groups' },
              { value: 'composer', label: 'Studio Composer' },
            ]}
          />
          {viewMode === 'composer' && (
            <button
              type="button"
              onClick={() => setViewMode('pipeline')}
              className="h-8 px-3 rounded-xl salon-tahoe-control-pill text-xs font-semibold text-slate-700 dark:text-zinc-200 inline-flex items-center gap-1 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Pipeline</span>
            </button>
          )}
        </div>
        {workspaceBody}
      </div>
    );
  }

  return (
    <div
      data-tahoe-tooltip-scope="true"
      className="relative flex-1 flex flex-col h-full min-w-0 overflow-hidden salon-tahoe-canvas text-slate-900 dark:text-zinc-100 font-sans"
    >
      <TahoeDelegatedTooltips />
      <header className="px-3 sm:px-6 py-2.5 bg-white/75 dark:bg-[#121215]/80 backdrop-blur-xl border-b border-white/60 dark:border-white/10 flex flex-col md:flex-row md:items-center justify-between gap-2.5 shrink-0">
        <div className="min-w-0 flex items-center gap-2.5">
          {viewMode === 'composer' && (
            <button
              type="button"
              onClick={() => setViewMode('pipeline')}
              data-tahoe-tooltip="Back to Broadcast Pipeline"
              aria-label="Back to Broadcast Pipeline"
              className="w-8 h-8 rounded-xl salon-tahoe-control-pill inline-flex items-center justify-center text-slate-700 dark:text-zinc-200 cursor-pointer shrink-0"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
          )}
          <div className="min-w-0">
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-white leading-tight whitespace-normal break-words">
              {viewMode === 'composer' ? 'Broadcast Studio' : 'Wedding Broadcasts'}
            </h1>
            <p className="text-xs sm:text-[13px] font-medium text-slate-500 dark:text-zinc-400 mt-0.5 leading-snug whitespace-normal break-words">
              {viewMode === 'composer'
                ? 'Target saved wedding segments with personalized guest links and instant dry-run verification'
                : 'Schedule, preview, and audit WhatsApp invite & logistics campaigns for your wedding families'}
            </p>
          </div>
        </div>

        <div className="flex items-center flex-wrap gap-2 shrink-0">
          <SalonSegmentedControl
            layoutId="wedding-broadcast-header-mode"
            ariaLabel="Broadcast workspace mode"
            equalWidth={false}
            value={viewMode}
            onChange={(next) => setViewMode(next as 'pipeline' | 'composer')}
            options={[
              { value: 'pipeline', label: 'Pipeline' },
              { value: 'composer', label: 'Studio' },
            ]}
          />
          <button
            type="button"
            onClick={() => void bundle.reload()}
            aria-label="Refresh wedding broadcasts"
            data-tahoe-tooltip="Refresh wedding broadcasts"
            className="h-8 w-8 rounded-xl salon-tahoe-control-pill inline-flex items-center justify-center text-slate-600 dark:text-zinc-300 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>
          {viewMode === 'pipeline' && (
            <button
              type="button"
              onClick={toggleKpiWidgets}
              className="h-8 px-2.5 rounded-xl salon-tahoe-control-pill text-xs font-semibold text-slate-700 dark:text-zinc-200 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <LayoutGrid className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{showKpiWidgets ? 'Hide Widgets' : 'Show Widgets'}</span>
              {showKpiWidgets ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
            </button>
          )}
          {onNavigateWeddingSubTab && (
            <button
              type="button"
              onClick={() => onNavigateWeddingSubTab('triage')}
              className="h-8 px-3 rounded-xl salon-tahoe-control-pill text-xs font-semibold text-slate-700 dark:text-zinc-200 cursor-pointer"
            >
              Reply Triage
            </button>
          )}
        </div>
      </header>

      <div
        id="wedding-os-workspace"
        className={`@container flex-1 min-h-0 min-w-0 flex flex-col overflow-hidden px-3 sm:px-5 pt-2.5 sm:pt-3 ${
          !embedded ? 'pb-24 lg:pb-4' : 'pb-3 sm:pb-4'
        }`}
      >
        {workspaceBody}
      </div>
    </div>
  );
}
