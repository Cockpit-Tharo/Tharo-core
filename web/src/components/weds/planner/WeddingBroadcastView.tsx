'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import './WeddingPlannerDarkSurfaces.css';
import {
  Clock,
  Download,
  Eye,
  LayoutGrid,
  List,
  Megaphone,
  PanelLeftClose,
  Phone,
  Plus,
  RefreshCw,
  RotateCcw,
  Send,
  Users,
  X,
} from 'lucide-react';
import { TahoeDelegatedTooltips } from '@/components/shared/TahoeHoverPill';
import { TahoeConfirmPopover } from '@/components/shared/TahoeConfirmPopover';
import { WeddingAnchoredPopover } from '../shell/WeddingAnchoredPopover';
import { BroadcastPhonePreviewStage } from './BroadcastPhonePreviewStage';
import {
  useWeddingRowExpandState,
  WeddingExpandableCell,
  WeddingFoldedColumnBlock,
  WeddingMetaPipeRow,
  WeddingRowExpandButton,
} from './WeddingCompactListRow';
import { normalizeCampaignStatusLabel } from '../shared/weddingStatusCanonical';
import { SalonNoticeToast } from '@/components/salon/shared/SalonConfirmPopover';
import { SalonDatePicker } from '@/components/salon/shared/SalonDatePicker';
import { SalonTimePicker } from '@/components/salon/shared/SalonTimePicker';
import { SalonSegmentedControl } from '@/components/salon/shared/SalonSegmentedControl';
import { SalonSelect } from '@/components/salon/shared/SalonSelect';
import { WeddingSplitInspector } from './WeddingSplitInspector';
import {
  WeddingToolbarSplitPrimaryButton,
  useWeddingFilterController,
  useWeddingToolbarLayout,
} from './WeddingToolbarPrimitives';
import {
  paginateSalonItems,
  SALON_MOBILE_CARD_GRID_CLASS,
  SALON_STANDARD_GRID_COLS_CLASS,
  SalonAdaptiveFilterDrawer,
  SalonEmptyState,
  SalonFilterDisclosureSection,
  SalonFiltersToggleButton,
  SalonListPagination,
  SalonToolbarBar,
  SalonToolbarIconButton,
  SalonToolbarOverflowMenu,
  SalonToolbarPrimaryButton,
  SalonToolbarSearch,
  useSalonDynamicPageSize,
} from '@/components/salon/shared/SalonToolbarPrimitives';
import {
  SalonAtlasFilterSection,
  SalonSemanticAtlas,
  SalonZoomCanvas,
  appendAtlasViewOption,
  useSalonAnchorPage,
  useSalonAtlasReturnPulse,
  useSalonGridZoomGesture,
  useSalonScrollSelectedIntoView,
} from '@/components/salon/shared/SalonSemanticAtlas';
import { getWeddingStatusClass, type WeddingStatusTone } from './WeddingStatusTheme';
import {
  SalonDrawerActionsMenu,
  SalonInspectorKvRow,
  SalonInspectorOverviewCard,
  SalonViewActionButton,
} from '@/components/salon/shared/SalonInspectorPrimitives';
import { weddingApiFetch } from '@/weds/lib/apiClient';
import {
  openFunctionGroupsManager,
  readHouseholdFunctionGroupIdClient,
  readWeddingFunctionGroupsClient,
} from '@/weds/lib/functionGroups';
import {
  pluralize,
  WEDDING_SLATE_INPUT_CLASS,
  WEDDING_SLATE_TEXTAREA_CLASS,
  WeddingReadOnlyGuard,
} from './WeddingFormControls';
import {
  getWeddingMetaCategoryRate,
  localDateTimeInZoneToIso,
  parseLocalHour,
  useActiveWeddingBundle,
  WEDDING_META_GST_RATE,
  type WeddingCampaignLogItem,
  type WeddingTemplateItem,
} from './weddingTopBarShared';

interface WeddingBroadcastViewProps {
  isDarkMode?: boolean;
  isReadOnly?: boolean;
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

const DEFAULT_BROADCAST_TITLE = 'Ceremony & Hospitality Update';
const DEFAULT_BROADCAST_BODY =
  'Warmest greetings {{salutation}} {{household_name}}! Your live wedding schedule and room updates are ready: {{portal_link}}';

export function WeddingBroadcastView({
  isReadOnly = false,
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
  const effectiveReadOnly = Boolean(
    isReadOnly || bundle.canEditActiveWedding === false || wedding?.myAccess === 'view'
  );
  const ceremonies = externalCeremonies ?? bundle.ceremonies ?? [];
  const households = externalHouseholds ?? bundle.households;
  const groups = externalGroups ?? bundle.groups;
  const loading = embedded ? false : bundle.loading;

  const [viewMode, setViewMode] = useState<'pipeline' | 'composer'>(
    initialTemplateBody ? 'composer' : 'pipeline'
  );
  const [composerContext, setComposerContext] = useState<{
    mode: 'new' | 'edit_campaign' | 'edit_group' | 'retarget';
    title?: string;
  }>({ mode: 'new' });
  const [pipelineTab, setPipelineTab] = useState<'all' | 'groups' | 'sent'>('all');
  const [audienceFilter, setAudienceFilter] = useState<'all' | 'household' | 'individual_member'>('all');
  const [sortBy, setSortBy] = useState<'recent' | 'az' | 'reach'>('recent');
  const [pipelineLayout, setPipelineLayout] = useState<'table' | 'grid' | 'atlas'>('table');
  const rowExpand = useWeddingRowExpandState();
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [selectedPipelineItem, setSelectedPipelineItem] = useState<any | null>(null);
  const listContainerRef = useRef<HTMLDivElement | null>(null);
  const broadcastSplitChevronRef = useRef<HTMLButtonElement | null>(null);
  const [broadcastMenuAnchorEl, setBroadcastMenuAnchorEl] = useState<HTMLButtonElement | null>(null);
  const [highlightedBroadcastId, triggerBroadcastPulse] = useSalonAtlasReturnPulse();
  const campaignLogs: WeddingCampaignLogItem[] = bundle.campaigns || [];
  const templates = bundle.templates || [];
  const senderCfg = bundle.wabaConfig;

  // Filter Drawer disclosure (Pipeline Scope & Sort By start OPEN; Audience Granularity starts COLLAPSED)
  const [typeSectionOpen, setTypeSectionOpen] = useState(true);
  const [audienceSectionOpen, setAudienceSectionOpen] = useState(false);
  const [sortSectionOpen, setSortSectionOpen] = useState(true);

  // Studio Composer State
  const [campaignTitle, setCampaignTitle] = useState(DEFAULT_BROADCAST_TITLE);
  const [audienceMode, setAudienceMode] = useState<'household' | 'individual_member'>('household');
  const [selectedGroupId, setSelectedGroupId] = useState<string>('');
  const [filterSide, setFilterSide] = useState<string>('');
  const [filterRsvp, setFilterRsvp] = useState<string>('');
  const [filterCustomTag, setFilterCustomTag] = useState<string>('');
  const [filterCeremonyId, setFilterCeremonyId] = useState<string>('');
  const [filterFunctionGroupId, setFilterFunctionGroupId] = useState<string>('');
  const weddingFunctionGroups = useMemo(() => readWeddingFunctionGroupsClient(wedding), [wedding]);
  const [ceremonyGateMode, setCeremonyGateMode] = useState<
    'gate1_invited' | 'gate2_attending' | 'full_3_gate'
  >('full_3_gate');
  const [selectedTemplateId, setSelectedTemplateId] = useState<string>('');
  const [pricingCategory, setPricingCategory] = useState<'UTILITY' | 'MARKETING' | 'AUTHENTICATION'>(
    'MARKETING'
  );
  const [messageTemplate, setMessageTemplate] = useState<string>(
    initialTemplateBody || DEFAULT_BROADCAST_BODY
  );
  const composerTextareaRef = useRef<HTMLTextAreaElement | null>(null);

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
      setComposerContext({ mode: 'new' });
      setViewMode('composer');
    }
  }, [initialTemplateBody]);

  // Honor Dashboard "Nudge X Pending Families" preset cleanly
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const applyPreset = () => {
      try {
        const preset = window.sessionStorage.getItem('tharo_wedding_broadcast_preset');
        if (preset === 'pending_non_opted_out') {
          window.sessionStorage.removeItem('tharo_wedding_broadcast_preset');
          setSelectedGroupId('');
          setFilterSide('');
          setFilterCustomTag('');
          setFilterCeremonyId('');
          setFilterFunctionGroupId('');
          setRetargetHouseholdIds(null);
          setFilterRsvp('pending');
          setAudienceMode('household');
          setComposerContext({ mode: 'new' });
          setViewMode('composer');
          setCampaignTitle('Gentle RSVP Reminder');
          const nudgeTpl = templates.find(
            (t) => t.name === 'tharo_wedding_rsvp_nudge_v1' || t.id === 'tpl_rsvp_gentle'
          );
          if (nudgeTpl?.body) {
            setMessageTemplate(nudgeTpl.body);
            setSelectedTemplateId(String(nudgeTpl.id));
            setPricingCategory(
              nudgeTpl.category === 'MARKETING'
                ? 'MARKETING'
                : nudgeTpl.category === 'AUTHENTICATION'
                ? 'AUTHENTICATION'
                : 'UTILITY'
            );
          }
        }
      } catch {}
    };
    applyPreset();
    window.addEventListener('tharo:wedding-broadcast-preset', applyPreset);
    return () => window.removeEventListener('tharo:wedding-broadcast-preset', applyPreset);
  }, [initialTemplateBody, templates]);

  useEffect(() => {
    setPage(1);
  }, [pipelineTab, audienceFilter, sortBy, search]);

  useEffect(() => {
    setDryRunPreview(null);
  }, [
    audienceMode,
    selectedGroupId,
    filterSide,
    filterRsvp,
    filterCustomTag,
    filterCeremonyId,
    filterFunctionGroupId,
    ceremonyGateMode,
    retargetHouseholdIds,
    messageTemplate,
    campaignTitle,
    pricingCategory,
    scheduleMode,
    scheduleDate,
    scheduleTime,
  ]);

  const inspectorOpen = viewMode === 'pipeline' && Boolean(selectedPipelineItem);

  const filterController = useWeddingFilterController(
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
      audienceMode: g.audienceMode === 'individual_member' ? 'individual_member' : 'household',
      audienceLabel: g.audienceMode === 'individual_member' ? 'Individual Members' : '1 / Household',
      count:
        typeof g.householdCount === 'number'
          ? g.householdCount
          : typeof g.estimatedCount === 'number'
          ? g.estimatedCount
          : households.length,
      status: 'Ready Segment',
      createdAt: g.updatedAt || g.createdAt,
      rawGroup: g,
    }));

    const sentRows = (campaignLogs || []).map((log) => ({
      id: log.id,
      kind: 'sent' as const,
      title: log.name,
      subtitle: log.messagePreview,
      audienceMode: log.audienceMode === 'individual_member' ? 'individual_member' : 'household',
      audienceLabel: `${log.groupName || 'Wedding Broadcast'} | ${
        senderCfg.mode === 'platform_shared'
          ? 'Our Number (Wedding Invite)'
          : `Own Number (${senderCfg.brandName})`
      }`,
      count: log.recipientCount,
      status: wedding?.isDemo
        ? 'Demo'
        : normalizeCampaignStatusLabel(log.status).label,
      createdAt: log.createdAt,
      rawLog: log,
    }));

    const combined =
      pipelineTab === 'groups'
        ? savedRows
        : pipelineTab === 'sent'
        ? sentRows
        : [...sentRows, ...savedRows];

    const audienceScoped =
      audienceFilter === 'all' ? combined : combined.filter((r) => r.audienceMode === audienceFilter);

    const q = search.trim().toLowerCase();
    const filtered = !q
      ? audienceScoped
      : audienceScoped.filter(
          (r) =>
            r.title.toLowerCase().includes(q) ||
            r.subtitle.toLowerCase().includes(q) ||
            r.audienceLabel.toLowerCase().includes(q)
        );

    return [...filtered].sort((a, b) => {
      if (sortBy === 'az') return a.title.localeCompare(b.title);
      if (sortBy === 'reach') return (b.count || 0) - (a.count || 0);
      return new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime();
    });
  }, [
    groups,
    households.length,
    campaignLogs,
    pipelineTab,
    audienceFilter,
    sortBy,
    search,
    wedding?.isDemo,
    senderCfg.mode,
    senderCfg.brandName,
  ]);

  useSalonGridZoomGesture({
    containerRef: listContainerRef,
    isGrid: pipelineLayout === 'grid',
    isAtlas: pipelineLayout === 'atlas',
    onZoomOut: () => setPipelineLayout('atlas'),
    onZoomIn: () => setPipelineLayout('grid'),
  });

  const pageSize = useSalonDynamicPageSize({
    layoutKey: 'wedding-broadcast-pipeline',
    viewMode: pipelineLayout === 'table' ? 'table' : 'grid',
    isFilterRailDocked: filterController.isInlineDocked,
    isRightInspectorOpen: filterController.isRightDocked,
    hasKpiRow: false,
    tableRowHeight: 58,
    gridCardHeight: 195,
    mobileCardHeight: 158,
    maxGridCols: 3,
    workspaceId: 'wedding-os-workspace',
    containerRef: listContainerRef,
  });

  const { pagedItems: pagedRows, safePage } = useMemo(
    () => paginateSalonItems(pipelineRows, page, pageSize),
    [pipelineRows, page, pageSize]
  );
  const broadcastToolbar = useWeddingToolbarLayout(filterController, 880);

  useSalonAnchorPage({
    items: pipelineRows,
    getItemId: (r) => r.id,
    activeId: selectedPipelineItem?.id || null,
    pageSize,
    currentPage: safePage,
    onPageChange: setPage,
    isActive: pipelineLayout !== 'atlas',
  });

  useSalonScrollSelectedIntoView(
    listContainerRef,
    selectedPipelineItem?.id || null,
    inspectorOpen && pipelineLayout !== 'atlas'
  );

  const getBroadcastStatusTone = (kind: string, status: string): WeddingStatusTone => {
    const s = String(status || '').toLowerCase();
    if (s.includes('fail') || s.includes('cancel') || s.includes('error')) return 'rose';
    if (s.includes('demo') || s.includes('partial') || s.includes('queue') || s.includes('pending')) return 'amber';
    if (kind === 'sent') return 'emerald';
    return 'teal';
  };

  const atlasBroadcastItems = useMemo(
    () =>
      pipelineRows.map((row, index) => ({
        id: row.id,
        index,
        title: row.title,
        subtitle: row.audienceLabel,
        metric: `${row.count} ${pluralize(row.count, 'recipient')}`,
        statusLabel: row.status,
        statusBadgeClass: getWeddingStatusClass(getBroadcastStatusTone(row.kind, row.status)),
        domainGroup: row.kind === 'sent' ? 'Dispatched Campaigns' : 'Saved Segments',
        dateValue: row.createdAt,
        isSelected: selectedPipelineItem?.id === row.id,
      })),
    [pipelineRows, selectedPipelineItem]
  );

  const activeBroadcastFilterCount =
    (pipelineTab !== 'all' ? 1 : 0) + (audienceFilter !== 'all' ? 1 : 0);

  const resetAllBroadcastFilters = () => {
    setPipelineTab('all');
    setAudienceFilter('all');
    setSortBy('recent');
    setSearch('');
    setPage(1);
  };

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
    return localDateTimeInZoneToIso(
      scheduleDate,
      scheduleTime || '10:00',
      wedding?.venueTimezone || 'Asia/Kolkata'
    );
  };

  const distinctCustomTags = useMemo(() => {
    const s = new Set<string>();
    for (const hh of households || []) {
      for (const t of hh.customTags || []) {
        const clean = String(t || '').trim();
        if (clean) s.add(clean);
      }
    }
    return Array.from(s).sort((a, b) => a.localeCompare(b));
  }, [households]);

  const buildComposerPayload = () => {
    const adHocFilter: Record<string, any> = {};
    if (filterSide) adHocFilter.side = filterSide;
    if (filterRsvp) adHocFilter.rsvpStatus = filterRsvp;
    if (filterCustomTag) adHocFilter.customTags = [filterCustomTag];
    if (filterFunctionGroupId) adHocFilter.functionGroupId = filterFunctionGroupId;
    const scheduledFor = computeScheduledIso();
    return {
      campaignTitle: campaignTitle.trim() || undefined,
      pricingCategory:
        pricingCategory === 'UTILITY'
          ? 'UTILITY'
          : pricingCategory === 'AUTHENTICATION'
          ? 'SERVICE'
          : 'MARKETING',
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
    if (typeof dryRunPreview?.billablePhoneCount === 'number') {
      return dryRunPreview.billablePhoneCount;
    }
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
      if (filterCustomTag && !(Array.isArray(hh.customTags) && hh.customTags.includes(filterCustomTag))) return false;
      if (filterFunctionGroupId) {
        const hhGroupId = readHouseholdFunctionGroupIdClient(hh);
        if (filterFunctionGroupId === '__unassigned__') {
          if (hhGroupId) return false;
        } else if (hhGroupId !== filterFunctionGroupId) {
          return false;
        }
      }
      if (filterCeremonyId) {
        const membersList = Array.isArray(hh.members) ? hh.members : [];
        if (ceremonyGateMode === 'gate1_invited') {
          const hasInvited = membersList.some((m: any) =>
            (m.invitedCeremonyIds || []).some((id: any) => String(id) === String(filterCeremonyId))
          );
          if (!hasInvited) return false;
        } else {
          const hasAttending = membersList.some((m: any) =>
            (m.ceremonyRsvps || []).some(
              (r: any) => String(r.ceremonyId) === String(filterCeremonyId) && r.status === 'attending'
            )
          );
          if (!hasAttending) return false;
        }
      }
      return true;
    });
    return base.reduce((sum: number, hh: any) => {
      const phones = new Set<string>();
      const primary = String(hh.primaryPhoneE164 || '').trim();
      if (primary) phones.add(primary);
      if (audienceMode === 'individual_member' || hh.notifyAllMemberPhones) {
        for (const m of hh.members || []) {
          const p = String(m.phoneE164 || '').trim();
          if (p && (audienceMode === 'individual_member' || m.whatsappRecipient)) phones.add(p);
        }
      }
      return sum + Math.min(8, Math.max(0, phones.size));
    }, 0);
  }, [dryRunPreview, retargetHouseholdIds, selectedGroupId, groups, households, filterSide, filterRsvp, filterCustomTag, filterFunctionGroupId, filterCeremonyId, ceremonyGateMode, audienceMode]);

  const optOutExcludedCount = useMemo(() => {
    if (typeof dryRunPreview?.optOutExcludedCount === 'number') {
      return dryRunPreview.optOutExcludedCount;
    }
    if (typeof dryRunPreview?.excludedOptOutCount === 'number') {
      return dryRunPreview.excludedOptOutCount;
    }
    return households.filter((hh: any) => {
      if (!hh?.whatsappOptOut) return false;
      if (retargetHouseholdIds && retargetHouseholdIds.length > 0) {
        return retargetHouseholdIds.includes(String(hh._id));
      }
      if (selectedGroupId) {
        const grp = (groups || []).find((g: any) => String(g._id) === String(selectedGroupId));
        if (grp && Array.isArray(grp.householdIds) && grp.householdIds.length > 0) {
          return grp.householdIds.some((id: any) => String(id) === String(hh._id));
        }
      }
      if (filterSide && hh.side !== filterSide) return false;
      if (filterRsvp && hh.rsvpStatus !== filterRsvp) return false;
      if (filterCustomTag && !(Array.isArray(hh.customTags) && hh.customTags.includes(filterCustomTag))) {
        return false;
      }
      if (filterFunctionGroupId) {
        const hhGroupId = readHouseholdFunctionGroupIdClient(hh);
        if (filterFunctionGroupId === '__unassigned__') {
          if (hhGroupId) return false;
        } else if (hhGroupId !== filterFunctionGroupId) {
          return false;
        }
      }
      return true;
    }).length;
  }, [
    dryRunPreview,
    households,
    retargetHouseholdIds,
    selectedGroupId,
    groups,
    filterSide,
    filterRsvp,
    filterCustomTag,
    filterFunctionGroupId,
  ]);

  const costForecast = useMemo(() => {
    const rate = getWeddingMetaCategoryRate(pricingCategory);
    const exGstTotal = estimatedRecipientCount * rate.exGst;
    const gstTotal = exGstTotal * WEDDING_META_GST_RATE;
    const inclGstTotal = exGstTotal + gstTotal;
    return { rate, exGstTotal, gstTotal, inclGstTotal };
  }, [pricingCategory, estimatedRecipientCount]);

  const insertVariableChip = (chip: string) => {
    const el = composerTextareaRef.current;
    if (!el) {
      setMessageTemplate((prev) => (prev.endsWith(' ') || !prev ? `${prev}${chip}` : `${prev} ${chip}`));
      return;
    }
    const start = el.selectionStart ?? messageTemplate.length;
    const end = el.selectionEnd ?? messageTemplate.length;
    const before = messageTemplate.slice(0, start);
    const after = messageTemplate.slice(end);
    const padLeft = before.length > 0 && !/\s$/.test(before) ? ' ' : '';
    const padRight = after.length > 0 && !/^\s/.test(after) ? ' ' : '';
    const nextValue = `${before}${padLeft}${chip}${padRight}${after}`;
    setMessageTemplate(nextValue);
    const nextCaret = before.length + padLeft.length + chip.length;
    requestAnimationFrame(() => {
      el.focus();
      try {
        el.setSelectionRange(nextCaret, nextCaret);
      } catch {}
    });
  };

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
      const filterCriteria: Record<string, any> = {};
      if (filterSide) filterCriteria.side = filterSide;
      if (filterRsvp) filterCriteria.rsvpStatus = filterRsvp;
      if (filterCustomTag) filterCriteria.customTags = [filterCustomTag];
      if (filterFunctionGroupId) filterCriteria.functionGroupId = filterFunctionGroupId;
      if (filterCeremonyId) filterCriteria.ceremonyId = filterCeremonyId;
      const res = await weddingApiFetch(
        `/planner/weddings/${encodeURIComponent(wedding._id)}/groups`,
        {
          method: 'POST',
          body: JSON.stringify({
            name: newGroupName.trim(),
            description: Object.values(filterCriteria).flat().join(' · ') || 'Custom studio segment',
            kind: Object.keys(filterCriteria).length > 0 ? 'smart_filter' : 'static',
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

  const openNewComposer = () => {
    setComposerContext({ mode: 'new' });
    setRetargetHouseholdIds(null);
    setSelectedGroupId('');
    setCampaignTitle(DEFAULT_BROADCAST_TITLE);
    setViewMode('composer');
  };

  const handleResetDraft = () => {
    setComposerContext({ mode: 'new' });
    setCampaignTitle(DEFAULT_BROADCAST_TITLE);
    setAudienceMode('household');
    setSelectedGroupId('');
    setFilterSide('');
    setFilterRsvp('');
    setFilterCustomTag('');
    setFilterCeremonyId('');
    setFilterFunctionGroupId('');
    setCeremonyGateMode('full_3_gate');
    setRetargetHouseholdIds(null);
    setSaveGroupOpen(false);
    setNewGroupName('');
    setSelectedTemplateId('');
    setPricingCategory('MARKETING');
    setMessageTemplate(DEFAULT_BROADCAST_BODY);
    setScheduleMode('now');
    const tmr = new Date(Date.now() + 24 * 60 * 60 * 1000);
    setScheduleDate(tmr.toISOString().slice(0, 10));
    setScheduleTime('10:00');
    setDryRunPreview(null);
    notifyBroadcast('Broadcast draft reset to defaults', 'info');
  };

  const launchGroupInStudio = (g: any) => {
    setSelectedGroupId(String(g._id));
    const nextTitle = g.name || 'Segment Broadcast';
    setCampaignTitle(nextTitle);
    setRetargetHouseholdIds(null);
    if (g.audienceMode) setAudienceMode(g.audienceMode);
    setComposerContext({ mode: 'edit_group', title: nextTitle });
    setSelectedPipelineItem(null);
    setViewMode('composer');
  };

  const isEditingExistingBroadcast =
    viewMode === 'composer' && composerContext.mode !== 'new';
  const composerHeaderTitle = isEditingExistingBroadcast
    ? campaignTitle.trim() || composerContext.title || 'Broadcast Studio'
    : 'New Broadcast';
  const composerHeaderSubtitle =
    composerContext.mode === 'edit_campaign'
      ? 'Re-opening dispatched campaign — review message, adjust audience, and preview live'
      : composerContext.mode === 'edit_group'
      ? 'Editing saved segment — adjust filters, copy, and preview personalized links'
      : composerContext.mode === 'retarget'
      ? 'Smart follow-up targeting pending or failed households from this campaign'
      : 'Choose wedding families or saved groups, preview personalized invite links, and schedule delivery';
  const composerSegmentLabel = isEditingExistingBroadcast ? 'Broadcast Studio' : 'New Broadcast';

  const selectedTemplate: WeddingTemplateItem | null = useMemo(() => {
    if (selectedTemplateId) {
      const match = templates.find((t) => String(t.id) === String(selectedTemplateId));
      if (match) return match;
    }
    const normalizedBody = messageTemplate.trim();
    if (!normalizedBody) return null;
    return templates.find((t) => String(t.body || '').trim() === normalizedBody) || null;
  }, [selectedTemplateId, templates, messageTemplate]);

  const workspaceBody = (
    <div className="flex-1 min-h-0 flex flex-col lg:overflow-hidden gap-3">
      {viewMode === 'pipeline' ? (
        <>
          <div className="relative flex items-start lg:items-stretch lg:flex-1 lg:min-h-0 lg:overflow-y-clip lg:overflow-x-visible min-w-0">
            <SalonAdaptiveFilterDrawer
              mode={filterController.mode}
              isDockedOpen={filterController.isDockedOpen}
              isOverlayOpen={filterController.isOverlayOpen}
              onCloseOverlay={filterController.closeOverlay}
              width={252}
            >
              <div className="flex flex-col h-full min-h-0 overflow-hidden">
                <div className="p-3 pb-2 flex items-center justify-between gap-2 shrink-0">
                  <span className="text-[13.5px] font-semibold tracking-tight text-slate-900 dark:text-white truncate">Filters</span>
                  <div className="flex items-center gap-1 shrink-0">
                    {(activeBroadcastFilterCount > 0 || search.trim() !== '') && (
                      <button
                        type="button"
                        onClick={resetAllBroadcastFilters}
                        className="tahoe-touch-target relative text-[11px] font-semibold text-teal-700 dark:text-teal-300 hover:underline px-1.5 py-0.5 rounded-lg cursor-pointer"
                      >
                        Reset
                      </button>
                    )}
                    {filterController.mode !== 'overlay' && (
                      <button
                        type="button"
                        onClick={filterController.mode === 'docked' ? filterController.toggleFilters : filterController.closeOverlay}
                        aria-label="Hide filters panel"
                        data-tahoe-tooltip={filterController.mode === 'docked' ? 'Hide Filters Panel' : 'Close Filters'}
                        className="tahoe-touch-target relative w-8 h-8 lg:w-7 lg:h-7 rounded-xl text-slate-500 hover:text-slate-800 dark:text-zinc-400 dark:hover:text-white hover:bg-black/[0.05] dark:hover:bg-white/[0.08] flex items-center justify-center cursor-pointer"
                      >
                        {filterController.mode === 'docked' ? (
                          <PanelLeftClose className="w-3.5 h-3.5" />
                        ) : (
                          <X className="w-3.5 h-3.5" />
                        )}
                      </button>
                    )}
                  </div>
                </div>

                <div className="px-3 pt-2 pb-3 space-y-2.5 min-h-0 overflow-y-auto overscroll-contain scrollbar-none">
                  <SalonAtlasFilterSection
                    layoutId="wedding-broadcast-atlas"
                    domainLabel="Pipeline"
                    hasDateValues
                    isVisible={pipelineLayout === 'atlas'}
                  />

                  <SalonFilterDisclosureSection
                    title="Pipeline Scope"
                    isOpen={typeSectionOpen}
                    onToggle={() => setTypeSectionOpen((v) => !v)}
                    summary={pipelineTab === 'all' ? 'All' : pipelineTab === 'groups' ? 'Groups' : 'Dispatched'}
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
                        className={`tahoe-touch-target relative w-full min-h-[40px] lg:min-h-[30px] px-2.5 py-1.5 rounded-xl flex items-center justify-between text-left text-[12.5px] transition cursor-pointer ${
                          pipelineTab === opt.value
                            ? 'bg-white/88 dark:bg-white/[0.11] text-[#0f766e] dark:text-teal-300 font-semibold shadow-[0_1px_3px_rgba(15,23,42,0.06),inset_0_1px_0_rgba(255,255,255,0.95)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.14)]'
                            : 'text-slate-700 dark:text-slate-300 hover:bg-white/55 dark:hover:bg-white/[0.06]'
                        }`}
                      >
                        <span>{opt.label}</span>
                      </button>
                    ))}
                  </SalonFilterDisclosureSection>

                  <SalonFilterDisclosureSection
                    title="Audience Granularity"
                    isOpen={audienceSectionOpen}
                    onToggle={() => setAudienceSectionOpen((v) => !v)}
                    summary={
                      audienceFilter === 'all'
                        ? 'All'
                        : audienceFilter === 'household'
                        ? 'Household Primary'
                        : 'Individual Members'
                    }
                  >
                    {[
                      { value: 'all', label: 'All Audiences' },
                      { value: 'household', label: 'Household Primary (1/Family)' },
                      { value: 'individual_member', label: 'Individual Members' },
                    ].map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => setAudienceFilter(opt.value as any)}
                        className={`tahoe-touch-target relative w-full min-h-[40px] lg:min-h-[30px] px-2.5 py-1.5 rounded-xl flex items-center justify-between text-left text-[12.5px] transition cursor-pointer ${
                          audienceFilter === opt.value
                            ? 'bg-white/88 dark:bg-white/[0.11] text-[#0f766e] dark:text-teal-300 font-semibold shadow-[0_1px_3px_rgba(15,23,42,0.06),inset_0_1px_0_rgba(255,255,255,0.95)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.14)]'
                            : 'text-slate-700 dark:text-slate-300 hover:bg-white/55 dark:hover:bg-white/[0.06]'
                        }`}
                      >
                        <span>{opt.label}</span>
                      </button>
                    ))}
                  </SalonFilterDisclosureSection>

                  <SalonFilterDisclosureSection
                    title="Sort By"
                    isOpen={sortSectionOpen}
                    onToggle={() => setSortSectionOpen((v) => !v)}
                    summary={sortBy === 'recent' ? 'Recent' : sortBy === 'az' ? 'Name A–Z' : 'Highest Reach'}
                  >
                    {[
                      { value: 'recent' as const, label: 'Most Recent First' },
                      { value: 'az' as const, label: 'Name (A–Z)' },
                      { value: 'reach' as const, label: 'Highest Reach' },
                    ].map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => setSortBy(opt.value)}
                        className={`tahoe-touch-target relative w-full min-h-[40px] lg:min-h-[30px] px-2.5 py-1.5 rounded-xl flex items-center justify-between text-left text-[12.5px] transition cursor-pointer ${
                          sortBy === opt.value
                            ? 'bg-white/88 dark:bg-white/[0.11] text-[#0f766e] dark:text-teal-300 font-semibold shadow-[0_1px_3px_rgba(15,23,42,0.06),inset_0_1px_0_rgba(255,255,255,0.95)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.14)]'
                            : 'text-slate-700 dark:text-slate-300 hover:bg-white/55 dark:hover:bg-white/[0.06]'
                        }`}
                      >
                        <span>{opt.label}</span>
                      </button>
                    ))}
                  </SalonFilterDisclosureSection>
                </div>
              </div>
            </SalonAdaptiveFilterDrawer>

            <div className="flex-1 min-w-0 space-y-3 lg:space-y-0 lg:flex lg:flex-col lg:min-h-0 lg:overflow-y-clip lg:overflow-x-visible lg:gap-3">
              <SalonToolbarBar
                workspaceId="wedding-os-workspace"
                compactThreshold={880}
                compact={broadcastToolbar.isCompact}
                nowrap={broadcastToolbar.useSingleRow}
                onWidthChange={broadcastToolbar.setToolbarWidth}
              >
                <div className="flex items-center gap-2 min-w-0 flex-1">
                  {!filterController.isInlineDocked && (
                    <SalonFiltersToggleButton
                      isOpen={filterController.mode !== 'docked' && filterController.isOverlayOpen}
                      compact={broadcastToolbar.isCompact}
                      onClick={filterController.toggleFilters}
                      activeCount={activeBroadcastFilterCount}
                    />
                  )}
                  <SalonToolbarSearch
                    value={search}
                    onChange={setSearch}
                    placeholder="Search campaigns, groups"
                    compact={broadcastToolbar.isCompact}
                    className={
                      broadcastToolbar.isCompact
                        ? 'w-auto shrink-0'
                        : 'flex-1 min-w-0 max-w-[320px]'
                    }
                  />
                </div>

                <div className="flex flex-wrap items-center justify-end gap-1.5 min-w-0 max-w-full ml-auto">
                  <SalonListPagination
                    totalItems={pipelineRows.length}
                    currentPage={safePage}
                    pageSize={pageSize}
                    onPageChange={setPage}
                    onOpenAtlas={() => setPipelineLayout('atlas')}
                  />
                  <SalonToolbarIconButton
                    icon={<RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />}
                    label="Refresh broadcasts"
                    title="Refresh broadcasts"
                    onClick={() => void (onRefresh ? onRefresh() : bundle.reload())}
                  />
                  <SalonToolbarOverflowMenu
                    compact={broadcastToolbar.isOverflowCompact}
                    viewToggle={{
                      layoutId: 'wedding-broadcast-layout',
                      ariaLabel: 'Broadcast pipeline view',
                      value: pipelineLayout,
                      onChange: (next) => setPipelineLayout(next as 'table' | 'grid' | 'atlas'),
                      options: appendAtlasViewOption([
                        { value: 'table', label: 'Table View', icon: <List className="w-3.5 h-3.5 shrink-0" /> },
                        { value: 'grid', label: 'Card Grid', icon: <LayoutGrid className="w-3.5 h-3.5 shrink-0" /> },
                      ]),
                    }}
                    items={[]}
                  />
                  {effectiveReadOnly ? (
                    <SalonToolbarPrimaryButton
                      label="New Broadcast"
                      mobileLabel="Studio"
                      compact={broadcastToolbar.isCompact}
                      icon={<Plus className="w-3.5 h-3.5" />}
                      onClick={openNewComposer}
                    />
                  ) : (
                    <WeddingToolbarSplitPrimaryButton
                      rootTestId="broadcast-add-split-btn"
                      primaryTestId="broadcast-add-primary-btn"
                      chevronTestId="broadcast-add-chevron-btn"
                      chevronRef={broadcastSplitChevronRef}
                      disabled={sending}
                      icon={<Plus className="w-3.5 h-3.5 shrink-0" />}
                      label="New Broadcast"
                      mobileLabel="Studio"
                      compact={broadcastToolbar.isCompact}
                      isMenuOpen={Boolean(broadcastMenuAnchorEl)}
                      menuId={broadcastMenuAnchorEl ? 'broadcast-add-options-menu' : undefined}
                      menuAriaLabel="More broadcast options"
                      onPrimaryClick={() => {
                        setBroadcastMenuAnchorEl(null);
                        openNewComposer();
                      }}
                      onChevronClick={() => {
                        const trigger = broadcastSplitChevronRef.current;
                        if (!trigger) return;
                        setBroadcastMenuAnchorEl((prev) => (prev === trigger ? null : trigger));
                      }}
                    />
                  )}
                </div>
              </SalonToolbarBar>

              <div
                ref={listContainerRef}
                data-salon-scroll-canvas="true"
                className={`flex-1 min-w-0 lg:min-h-0 pb-2 lg:pb-2 @container ${
                  pipelineRows.length > 0 && pipelineLayout === 'table'
                    ? 'lg:flex lg:flex-col lg:overflow-hidden'
                    : `lg:overflow-y-auto overscroll-contain scrollbar-none ${
                        pipelineRows.length > 0 && (pipelineLayout === 'grid' || pipelineLayout === 'atlas')
                          ? 'salon-grid-shadow-canvas'
                          : ''
                      }`
                }`}
              >
                {pipelineRows.length === 0 ? (
                  <SalonEmptyState
                    icon={<Megaphone className="w-5 h-5" />}
                    title="No saved segments or broadcasts match"
                    hint="Clear search or reset pipeline and audience filters, or create a new broadcast."
                    actionLabel="New Broadcast"
                    onAction={openNewComposer}
                    secondaryLabel={activeBroadcastFilterCount > 0 || search.trim() !== '' ? 'Reset Filters' : undefined}
                    onSecondaryAction={activeBroadcastFilterCount > 0 || search.trim() !== '' ? resetAllBroadcastFilters : undefined}
                  />
                ) : pipelineLayout === 'atlas' ? (
                  <SalonSemanticAtlas
                    layoutId="wedding-broadcast-atlas"
                    domainLabel="Pipeline"
                    gridPageSize={pageSize}
                    items={atlasBroadcastItems}
                    onSelectItem={(item, targetPage) => {
                      const target = pipelineRows[item.index];
                      setPage(targetPage);
                      setPipelineLayout('grid');
                      triggerBroadcastPulse(item.id);
                      if (target) setSelectedPipelineItem(target);
                    }}
                    onFocusGroup={(groupKey) => {
                      setPipelineTab(groupKey.includes('Segment') ? 'groups' : 'sent');
                      setPage(1);
                      setPipelineLayout('grid');
                    }}
                    onExitAtlas={() => setPipelineLayout('grid')}
                  />
                ) : (
                  <>
                    {pipelineLayout === 'table' && (
                      <div className="@container hidden lg:flex h-fit max-h-full flex-col rounded-2xl salon-tahoe-table-shell overflow-hidden min-w-0 w-full">
                        <div className="overflow-x-hidden flex-initial min-h-0 lg:overflow-y-auto overscroll-contain scrollbar-none">
                          <table data-tahoe-grid-table="true" className="w-full table-fixed text-xs border-collapse">
                            <thead className="sticky top-0 z-20">
                              <tr>
                                <th className="py-2.5 px-3 text-left align-middle whitespace-nowrap text-[11px] font-semibold">
                                  Campaign / Segment
                                </th>
                                <th className="hidden @[740px]:table-cell w-[26%] py-2.5 px-2.5 text-center align-middle whitespace-nowrap text-[11px] font-semibold">
                                  Audience / Sender
                                </th>
                                <th className="hidden @[620px]:table-cell w-[72px] py-2.5 px-2 text-center align-middle whitespace-nowrap text-[11px] font-semibold">
                                  Reach
                                </th>
                                <th className="w-[124px] py-2.5 px-2 text-center align-middle whitespace-nowrap text-[11px] font-semibold">
                                  Status
                                </th>
                                <th className="w-[96px] py-2.5 px-2 text-center align-middle whitespace-nowrap text-[11px] font-semibold">
                                  Action
                                </th>
                              </tr>
                            </thead>
                            <tbody>
                              {pagedRows.map((row) => {
                                const isSelected = selectedPipelineItem?.id === row.id;
                                const isExpanded = rowExpand.isRowExpanded(row.id);
                                const canExpand = rowExpand.canRowExpand(row.id);
                                const tdAlign = isExpanded ? 'align-top' : 'align-middle';
                                return (
                                  <tr
                                    key={row.id}
                                    data-salon-selected={isSelected ? 'true' : undefined}
                                    onClick={() => setSelectedPipelineItem(row)}
                                    className={`cursor-pointer ${
                                      isSelected ? 'salon-row-selected' : ''
                                    } ${highlightedBroadcastId === row.id ? 'salon-atlas-target-ring' : ''}`}
                                  >
                                    <td className={`py-2.5 px-3 ${tdAlign} text-left max-w-[300px] min-w-0`}>
                                      <WeddingExpandableCell
                                        rowKey={row.id}
                                        expanded={isExpanded}
                                        onCanExpandChange={rowExpand.reportCanExpand}
                                      >
                                        <p className="font-semibold text-slate-900 dark:text-white whitespace-normal break-words">
                                          {row.title}
                                        </p>
                                        <p className="text-[11px] text-slate-500 dark:text-zinc-400 whitespace-normal break-words mt-0.5">
                                          {row.subtitle}
                                        </p>
                                        <WeddingFoldedColumnBlock
                                          className="mt-1"
                                          entries={[
                                            {
                                              columnLabel: 'Audience / Sender',
                                              visibleWhenClass: '@[740px]:hidden',
                                              content: (
                                                <WeddingMetaPipeRow
                                                  as="span"
                                                  segments={[row.audienceLabel]}
                                                />
                                              ),
                                            },
                                            {
                                              columnLabel: 'Reach',
                                              visibleWhenClass: '@[620px]:hidden',
                                              className: 'tabular-nums text-slate-500 dark:text-zinc-400',
                                              content: `${row.count}`,
                                            },
                                          ]}
                                        />
                                      </WeddingExpandableCell>
                                    </td>
                                    <td className={`hidden @[740px]:table-cell py-2.5 px-3 ${tdAlign} text-center text-slate-700 dark:text-zinc-300`}>
                                      {row.audienceLabel}
                                    </td>
                                    <td className={`hidden @[620px]:table-cell py-2.5 px-3 ${tdAlign} text-center tabular-nums font-semibold text-slate-700 dark:text-zinc-200`}>
                                      {row.count}
                                    </td>
                                    <td className={`py-2.5 px-3 ${tdAlign} text-center`}>
                                      <span className={getWeddingStatusClass(getBroadcastStatusTone(row.kind, row.status))}>
                                        {row.status}
                                      </span>
                                    </td>
                                    <td className={`py-2.5 px-2 ${tdAlign} text-center`}>
                                      <div className="inline-flex items-center justify-center gap-1 whitespace-nowrap">
                                        <WeddingRowExpandButton
                                          expanded={isExpanded}
                                          canExpand={canExpand}
                                          onToggle={() => rowExpand.toggleRowExpand(row.id)}
                                          rowLabel={row.title}
                                        />
                                        <SalonViewActionButton
                                          onClick={() => setSelectedPipelineItem(row)}
                                          isSelected={isSelected}
                                          tooltip="Inspect & Funnel Audit"
                                          label={`Inspect ${row.title}`}
                                        />
                                      </div>
                                    </td>
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    )}

                    <SalonZoomCanvas
                      modeKey="wedding-broadcast-grid"
                      className={pipelineLayout === 'table' ? 'lg:hidden' : ''}
                    >
                      <div
                        className={
                          pipelineLayout === 'grid'
                            ? SALON_STANDARD_GRID_COLS_CLASS
                            : SALON_MOBILE_CARD_GRID_CLASS
                        }
                      >
                        {pagedRows.map((row) => {
                          const isSelected = selectedPipelineItem?.id === row.id;
                          return (
                            <div
                              key={row.id}
                              data-salon-selected={isSelected ? 'true' : undefined}
                              onClick={() => setSelectedPipelineItem(row)}
                              className={`h-full rounded-2xl p-4 salon-tahoe-grid-card flex flex-col justify-between gap-2.5 cursor-pointer ${
                                isSelected ? 'salon-card-selected' : ''
                              } ${highlightedBroadcastId === row.id ? 'salon-atlas-target-ring' : ''}`}
                            >
                              <div className="space-y-1.5">
                                <div className="flex items-start justify-between gap-2">
                                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white whitespace-normal break-words">
                                    {row.title}
                                  </h3>
                                  <span className={`${getWeddingStatusClass(getBroadcastStatusTone(row.kind, row.status))} shrink-0`}>
                                    {row.status}
                                  </span>
                                </div>
                                <p className="text-xs text-slate-500 dark:text-zinc-400 max-h-14 overflow-y-auto scrollbar-none whitespace-normal break-words">
                                  {row.subtitle}
                                </p>
                              </div>
                              <div className="mt-auto pt-2.5 border-t border-slate-200/70 dark:border-white/[0.07] flex items-center justify-between gap-2">
                                <span className="text-[11px] text-slate-500 dark:text-zinc-400 tabular-nums">
                                  {row.count} {pluralize(row.count, 'recipient')}
                                </span>
                                <div className="flex items-center gap-1.5">
                                  {row.kind === 'group' && (
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        launchGroupInStudio(row.rawGroup);
                                      }}
                                      className="tahoe-touch-target relative h-7 px-2.5 rounded-lg bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-700 text-white text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                                    >
                                      <Send className="w-3 h-3" />
                                      <span>Use</span>
                                    </button>
                                  )}
                                  <SalonViewActionButton
                                    onClick={() => setSelectedPipelineItem(row)}
                                    isSelected={isSelected}
                                    tooltip="Inspect & Funnel Audit"
                                    label={`Inspect ${row.title}`}
                                  />
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </SalonZoomCanvas>
                  </>
                )}
              </div>
            </div>

            {/* Right Split Inspector: Delivery Funnel + Audit Table + Smart Retargeting */}
            <WeddingSplitInspector
              isOpen={inspectorOpen}
              panelKey={selectedPipelineItem?.id || null}
              onClose={() => setSelectedPipelineItem(null)}
              size="standard"
              workspaceId="wedding-os-workspace"
              ariaLabel="Broadcast delivery audit and details"
            >
              {selectedPipelineItem && (
                <div className="flex flex-col h-full min-h-0">
                  <div className="shrink-0 px-4 pt-4 pb-2.5 border-b border-slate-200/75 dark:border-white/[0.08] flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="text-sm font-semibold text-slate-900 dark:text-white whitespace-normal break-words">
                        {selectedPipelineItem.title}
                      </h3>
                      <p className="text-[11px] text-slate-500 dark:text-zinc-400 tabular-nums">
                        {selectedPipelineItem.status} · {selectedPipelineItem.count} targeted
                      </p>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <SalonDrawerActionsMenu
                        ariaLabel="Campaign actions"
                        actions={[
                          ...(campaignAudit && campaignAudit.jobs.length > 0
                            ? [
                                {
                                  id: 'export-csv',
                                  label: 'Export Audit CSV',
                                  icon: <Download className="w-3.5 h-3.5" />,
                                  onSelect: exportAuditCsv,
                                },
                              ]
                            : []),
                          {
                            id: 'open-studio',
                            label: 'Open in Broadcast Studio',
                            icon: <Send className="w-3.5 h-3.5" />,
                            onSelect: () => {
                              if (selectedPipelineItem.rawGroup) {
                                launchGroupInStudio(selectedPipelineItem.rawGroup);
                              } else if (selectedPipelineItem.rawLog) {
                                setMessageTemplate(selectedPipelineItem.rawLog.messagePreview);
                                setCampaignTitle(selectedPipelineItem.title);
                                setRetargetHouseholdIds(null);
                                setComposerContext({
                                  mode: 'edit_campaign',
                                  title: selectedPipelineItem.title,
                                });
                                setSelectedPipelineItem(null);
                                setViewMode('composer');
                              }
                            },
                          },
                        ]}
                      />
                      <button
                        type="button"
                        onClick={() => setSelectedPipelineItem(null)}
                        aria-label="Close inspector"
                        data-tahoe-tooltip="Close"
                        className="tahoe-touch-target relative w-7 h-7 rounded-lg hover:bg-slate-200/70 dark:hover:bg-white/10 flex items-center justify-center cursor-pointer shrink-0"
                      >
                        <X className="w-4 h-4 text-slate-600 dark:text-zinc-300" />
                      </button>
                    </div>
                  </div>

                  <div className="flex-1 min-h-0 overflow-y-auto scrollbar-none p-4 space-y-3">
                    <SalonInspectorOverviewCard
                      title={selectedPipelineItem.kind === 'group' ? 'Segment Overview' : 'Campaign Overview'}
                      className="dark:!bg-[#17181b]"
                    >
                      <SalonInspectorKvRow label="Status" emphasis value={selectedPipelineItem.status} />
                      <SalonInspectorKvRow
                        label="Audience"
                        value={
                          selectedPipelineItem.audienceMode === 'individual_member'
                            ? 'Individual Members'
                            : 'Household Primary (1/Family)'
                        }
                      />
                      <SalonInspectorKvRow
                        label="Estimated Reach"
                        tabular
                        value={`${selectedPipelineItem.count} ${pluralize(selectedPipelineItem.count, 'recipient')}`}
                      />
                      <SalonInspectorKvRow label="Message / Criteria" value={selectedPipelineItem.subtitle} />
                    </SalonInspectorOverviewCard>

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
                            className="tahoe-touch-target relative h-7 px-2 rounded-lg salon-tahoe-control-pill text-[11px] font-semibold text-slate-700 dark:text-zinc-200 inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Download className="w-3 h-3" />
                            <span>Export CSV</span>
                          </button>
                        )}
                      </div>

                      {loadingAudit ? (
                        <div className="rounded-xl bg-white/85 dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 p-4 text-center text-xs text-slate-500 dark:text-zinc-400">
                          Loading recipient delivery funnel
                        </div>
                      ) : campaignAudit ? (
                        <>
                          <div className="grid grid-cols-5 gap-1 text-center text-[10.5px] tabular-nums">
                            {[
                              { label: 'Target', val: campaignAudit.funnel.targeted, cls: 'text-slate-900 dark:text-white' },
                              { label: 'Deliv.', val: campaignAudit.funnel.delivered, cls: 'text-teal-700 dark:text-teal-300' },
                              { label: 'Read', val: campaignAudit.funnel.read, cls: 'text-teal-700 dark:text-teal-300' },
                              { label: 'Queue', val: campaignAudit.funnel.queued, cls: 'text-slate-700 dark:text-zinc-300' },
                              { label: 'Skip/Fail', val: campaignAudit.funnel.failed, cls: 'text-amber-700 dark:text-amber-300' },
                            ].map((m) => (
                              <div
                                key={m.label}
                                className="rounded-lg bg-white/90 dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 p-1.5"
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
                                className="rounded-xl bg-white/90 dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 px-2.5 py-2 text-[11px] flex items-center justify-between gap-2"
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
                                  className={`${getWeddingStatusClass(
                                    job.status === 'failed' || job.status === 'cancelled'
                                      ? 'rose'
                                      : job.status === 'queued' || job.status === 'pending'
                                      ? 'amber'
                                      : 'emerald'
                                  )} !text-[10px] uppercase shrink-0`}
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
                                  const nextTitle = `Follow-Up: ${selectedPipelineItem.title}`;
                                  setCampaignTitle(nextTitle);
                                  if (selectedPipelineItem.rawLog?.messagePreview) {
                                    setMessageTemplate(selectedPipelineItem.rawLog.messagePreview);
                                  }
                                  setComposerContext({ mode: 'retarget', title: nextTitle });
                                  setSelectedPipelineItem(null);
                                  setViewMode('composer');
                                  notifyBroadcast(
                                    `Loaded ${retargetIds.length} failed/pending household(s) into Composer for smart retargeting`,
                                    'info'
                                  );
                                }}
                                className="w-full h-8 rounded-xl border border-amber-500/35 bg-amber-500/[0.08] dark:bg-amber-500/[0.11] text-amber-800 dark:text-amber-200 text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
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
                  </div>

                  <div className="shrink-0 px-4 py-3 border-t border-slate-200/75 dark:border-white/[0.08] flex items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        if (selectedPipelineItem.rawGroup) {
                          launchGroupInStudio(selectedPipelineItem.rawGroup);
                        } else if (selectedPipelineItem.rawLog) {
                          setMessageTemplate(selectedPipelineItem.rawLog.messagePreview);
                          setCampaignTitle(selectedPipelineItem.title);
                          setRetargetHouseholdIds(null);
                          setComposerContext({
                            mode: 'edit_campaign',
                            title: selectedPipelineItem.title,
                          });
                          setSelectedPipelineItem(null);
                          setViewMode('composer');
                        }
                      }}
                      className="w-full h-9 rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-700 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>Open in Broadcast Studio</span>
                    </button>
                  </div>
                </div>
              )}
            </WeddingSplitInspector>
          </div>
        </>
      ) : (
        /* ── STUDIO COMPOSER VIEW (Decluttered 3-Step Hierarchy; Desktop phone lives full-height beside header) ── */
        <div
          className={`flex-1 min-h-0 flex flex-col lg:overflow-hidden overflow-y-auto scrollbar-none ${
            !embedded ? 'pb-[calc(5.5rem+env(safe-area-inset-bottom))] lg:pb-1' : 'pb-1'
          }`}
        >
          <div className="min-w-0 flex flex-col gap-3 lg:h-full lg:min-h-0 lg:overflow-y-auto overscroll-contain lg:pr-0.5 scrollbar-none">
              {/* Step 1: Campaign & Audience */}
              <section className="salon-tahoe-grid-card rounded-2xl p-4 space-y-3.5 shrink-0">
                <div className="min-w-0">
                  <h3 className="text-[13.5px] font-semibold tracking-tight text-slate-900 dark:text-white leading-snug">
                    1. Campaign &amp; Audience
                  </h3>
                  <p className="text-[11.5px] text-slate-500 dark:text-zinc-400 mt-0.5 leading-snug">
                    Who receives this? Target saved wedding segments or live family filters
                  </p>
                </div>

                {filterRsvp === 'pending' && !selectedGroupId && !retargetHouseholdIds && (
                  <div className="rounded-xl border border-teal-500/25 bg-teal-500/[0.08] dark:bg-teal-500/[0.12] px-3 py-1.5 flex items-center justify-between gap-2 text-[11px]">
                    <span className="font-semibold text-teal-900 dark:text-teal-200 truncate">
                      Active filter: Pending RSVP · Non-Opted-Out
                    </span>
                    <button
                      type="button"
                      onClick={() => setFilterRsvp('')}
                      aria-label="Clear pending RSVP filter"
                      className="text-[11px] font-semibold text-teal-800 dark:text-teal-300 hover:underline cursor-pointer inline-flex items-center gap-0.5 shrink-0"
                    >
                      <X className="w-3 h-3" />
                      <span>Clear</span>
                    </button>
                  </div>
                )}

                {retargetHouseholdIds && retargetHouseholdIds.length > 0 && (
                  <div className="rounded-xl border border-amber-500/25 bg-amber-500/[0.08] dark:bg-amber-500/[0.11] px-3 py-1.5 flex items-center justify-between gap-2 text-[11px]">
                    <span className="font-medium text-amber-900 dark:text-amber-200 tabular-nums truncate">
                      Smart Retarget active: {retargetHouseholdIds.length} failed/pending household(s)
                    </span>
                    <button
                      type="button"
                      onClick={() => setRetargetHouseholdIds(null)}
                      className="text-[11px] font-semibold text-amber-800 dark:text-amber-300 hover:underline cursor-pointer shrink-0"
                    >
                      Clear Retarget
                    </button>
                  </div>
                )}

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                  <label className="block space-y-1.5 min-w-0">
                    <span className="text-[11.5px] font-semibold text-slate-700 dark:text-zinc-200 block">
                      Campaign Title
                    </span>
                    <input
                      type="text"
                      value={campaignTitle}
                      onChange={(e) => setCampaignTitle(e.target.value)}
                      className={`${WEDDING_SLATE_INPUT_CLASS} !h-9 !text-xs`}
                    />
                  </label>

                  <div className="space-y-1.5 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11.5px] font-semibold text-slate-700 dark:text-zinc-200 truncate">
                        Sender WhatsApp Line
                      </span>
                      {onNavigateWeddingSubTab && (
                        <button
                          type="button"
                          onClick={() => onNavigateWeddingSubTab('connectors')}
                          className="text-[11px] font-semibold text-teal-700 dark:text-teal-300 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          Connectors ↗
                        </button>
                      )}
                    </div>
                    <div className="h-9 px-3 rounded-xl border border-slate-200/85 dark:border-white/10 bg-slate-50/85 dark:bg-[#17181b] flex items-center justify-between gap-2 text-xs text-slate-900 dark:text-white min-w-0">
                      <span className="inline-flex items-center gap-1.5 font-medium min-w-0 truncate">
                        <Phone className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400 shrink-0" />
                        <span className="truncate">
                          {senderCfg.mode === 'platform_shared'
                            ? 'Our Number · Wedding Invite'
                            : `Own Number · ${senderCfg.brandName || 'Wedding Desk'}`}
                        </span>
                      </span>
                      {senderCfg.phoneNumber && (
                        <span className="text-[11px] text-slate-500 dark:text-zinc-400 tabular-nums shrink-0">
                          {senderCfg.phoneNumber}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="space-y-1.5 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11.5px] font-semibold text-slate-700 dark:text-zinc-200 truncate">
                        Saved Group
                      </span>
                      <button
                        type="button"
                        onClick={() => setSaveGroupOpen((v) => !v)}
                        className="text-[11px] font-semibold text-teal-700 dark:text-teal-300 hover:underline cursor-pointer whitespace-nowrap shrink-0"
                      >
                        {saveGroupOpen ? 'Cancel' : '+ Save Filter'}
                      </button>
                    </div>
                    <SalonSelect
                      value={selectedGroupId}
                      onChange={(e) => setSelectedGroupId(e.target.value)}
                      className="w-full h-9 rounded-xl border border-slate-200/85 dark:border-white/10 bg-white/85 dark:bg-[#17181b] px-3 text-base md:text-xs text-slate-900 dark:text-white"
                    >
                      <option value="">Dynamic Filter (All Matching)</option>
                      {groups.map((g) => (
                        <option key={String(g._id)} value={String(g._id)}>
                          {g.name}
                        </option>
                      ))}
                    </SalonSelect>
                  </div>

                  <label className="block space-y-1.5 min-w-0">
                    <span className="text-[11.5px] font-semibold text-slate-700 dark:text-zinc-200 block">
                      Recipient Granularity
                    </span>
                    <SalonSelect
                      value={audienceMode}
                      onChange={(e) => setAudienceMode(e.target.value as any)}
                      className="w-full h-9 rounded-xl border border-slate-200/85 dark:border-white/10 bg-white/85 dark:bg-[#17181b] px-3 text-base md:text-xs font-medium text-slate-900 dark:text-white"
                    >
                      <option value="household">Household Primary (1/Family)</option>
                      <option value="individual_member">Individual Members</option>
                    </SalonSelect>
                  </label>

                  <label className="block space-y-1.5 min-w-0">
                    <span className="text-[11.5px] font-semibold text-slate-700 dark:text-zinc-200 block">
                      Side &amp; RSVP Filter
                    </span>
                    <SalonSelect
                      value={`${filterSide}:${filterRsvp}`}
                      onChange={(e) => {
                        const [s, r] = e.target.value.split(':');
                        setFilterSide(s || '');
                        setFilterRsvp(r || '');
                      }}
                      className="w-full h-9 rounded-xl border border-slate-200/85 dark:border-white/10 bg-white/85 dark:bg-[#17181b] px-3 text-base md:text-xs text-slate-900 dark:text-white"
                    >
                      <option value=":">Any Side · Any RSVP</option>
                      <option value="bride:">Bride Side</option>
                      <option value="groom:">Groom Side</option>
                      <option value=":pending">Pending RSVP Only</option>
                      <option value=":confirmed">Confirmed Guests Only</option>
                    </SalonSelect>
                  </label>

                  <div className="space-y-1.5 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11.5px] font-semibold text-slate-700 dark:text-zinc-200 truncate">
                        Function Group
                      </span>
                      <button
                        type="button"
                        onClick={() => openFunctionGroupsManager()}
                        className="text-[11px] font-semibold text-teal-700 hover:underline dark:text-teal-300 whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        Manage ↗
                      </button>
                    </div>
                    <SalonSelect
                      value={filterFunctionGroupId}
                      onChange={(e) => setFilterFunctionGroupId(e.target.value)}
                      aria-label="Filter recipients by Function Group"
                      className="w-full h-9 rounded-xl border border-slate-200/85 dark:border-white/10 bg-white/85 dark:bg-[#17181b] px-3 text-base md:text-xs text-slate-900 dark:text-white"
                    >
                      <option value="">All Function Groups</option>
                      {weddingFunctionGroups.map((fg) => (
                        <option key={fg.groupId} value={fg.groupId}>
                          {fg.label}
                        </option>
                      ))}
                      <option value="__unassigned__">Custom / Unassigned</option>
                    </SalonSelect>
                  </div>

                  {ceremonies.length > 0 ? (
                    <label
                      className={`block space-y-1.5 min-w-0 ${
                        filterCeremonyId || distinctCustomTags.length > 0 ? '' : 'md:col-span-2'
                      }`}
                    >
                      <span className="text-[11.5px] font-semibold text-slate-700 dark:text-zinc-200 block">
                        Ceremony Eligibility
                      </span>
                      <SalonSelect
                        value={filterCeremonyId}
                        onChange={(e) => setFilterCeremonyId(e.target.value)}
                        className="w-full h-9 rounded-xl border border-slate-200/85 dark:border-white/10 bg-white/85 dark:bg-[#17181b] px-3 text-base md:text-xs text-slate-900 dark:text-white"
                      >
                        <option value="">All Ceremonies (No Ceremony Filter)</option>
                        {ceremonies.map((c: any) => (
                          <option key={String(c._id)} value={String(c._id)}>
                            {c.title}
                          </option>
                        ))}
                      </SalonSelect>
                    </label>
                  ) : (
                    <label className="block space-y-1.5 min-w-0 md:col-span-2">
                      <span className="text-[11.5px] font-semibold text-slate-700 dark:text-zinc-200 block">
                        Sub-Tag Filter
                      </span>
                      <SalonSelect
                        value={filterCustomTag}
                        onChange={(e) => setFilterCustomTag(e.target.value)}
                        disabled={distinctCustomTags.length === 0}
                        className="w-full h-9 rounded-xl border border-slate-200/85 dark:border-white/10 bg-white/85 dark:bg-[#17181b] px-3 text-base md:text-xs text-slate-900 dark:text-white disabled:opacity-55"
                      >
                        <option value="">
                          {distinctCustomTags.length === 0 ? 'No Sub-Tags' : 'All Sub-Tags'}
                        </option>
                        {distinctCustomTags.map((tag) => (
                          <option key={tag} value={tag}>
                            #{tag}
                          </option>
                        ))}
                      </SalonSelect>
                    </label>
                  )}

                  {filterCeremonyId && (
                    <label className="block space-y-1.5 min-w-0">
                      <span className="text-[11.5px] font-semibold text-slate-700 dark:text-zinc-200 block">
                        Delivery Eligibility
                      </span>
                      <SalonSelect
                        value={ceremonyGateMode}
                        onChange={(e) => setCeremonyGateMode(e.target.value as any)}
                        className="w-full h-9 rounded-xl border border-slate-200/85 dark:border-white/10 bg-white/85 dark:bg-[#17181b] px-3 text-base md:text-xs text-slate-900 dark:text-white"
                      >
                        <option value="full_3_gate">Invited, Attending &amp; Arrived</option>
                        <option value="gate2_attending">Invited &amp; Attending Only</option>
                        <option value="gate1_invited">All Invited Families</option>
                      </SalonSelect>
                    </label>
                  )}

                  {ceremonies.length > 0 && distinctCustomTags.length > 0 && (
                    <label className="block space-y-1.5 min-w-0">
                      <span className="text-[11.5px] font-semibold text-slate-700 dark:text-zinc-200 block">
                        Sub-Tag Filter
                      </span>
                      <SalonSelect
                        value={filterCustomTag}
                        onChange={(e) => setFilterCustomTag(e.target.value)}
                        className="w-full h-9 rounded-xl border border-slate-200/85 dark:border-white/10 bg-white/85 dark:bg-[#17181b] px-3 text-base md:text-xs text-slate-900 dark:text-white"
                      >
                        <option value="">All Sub-Tags</option>
                        {distinctCustomTags.map((tag) => (
                          <option key={tag} value={tag}>
                            #{tag}
                          </option>
                        ))}
                      </SalonSelect>
                    </label>
                  )}
                </div>

                {saveGroupOpen && (
                  <form
                    onSubmit={handleCreateInlineGroup}
                    className="rounded-xl bg-slate-50/90 dark:bg-[#14151a] border border-slate-200/80 dark:border-white/10 p-2.5 flex flex-wrap items-center gap-2"
                  >
                    <input
                      type="text"
                      required
                      value={newGroupName}
                      onChange={(e) => setNewGroupName(e.target.value)}
                      placeholder="e.g. Bride Side Confirmed"
                      className={`${WEDDING_SLATE_INPUT_CLASS} flex-1 min-w-[160px] !h-8 !text-xs`}
                    />
                    <button
                      type="submit"
                      disabled={savingGroup}
                      className="h-8 px-3 rounded-lg bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-700 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                    >
                      {savingGroup ? 'Saving' : 'Save Segment'}
                    </button>
                  </form>
                )}
              </section>

              {/* Step 2: Template & Message */}
              <section className="salon-tahoe-grid-card rounded-2xl p-4 space-y-3 shrink-0">
                <div className="min-w-0">
                  <h3 className="text-[13.5px] font-semibold tracking-tight text-slate-900 dark:text-white leading-snug">
                    2. Template &amp; Message
                  </h3>
                  <p className="text-[11.5px] text-slate-500 dark:text-zinc-400 mt-0.5 leading-snug">
                    What are we sending? Select a curated template or customize your copy
                  </p>
                </div>

                <label className="block space-y-1.5 min-w-0">
                  <span className="text-[11.5px] font-semibold text-slate-700 dark:text-zinc-200 block">
                    Wedding Template
                  </span>
                  <SalonSelect
                    aria-label="Wedding Template"
                    value={selectedTemplate?.id ? String(selectedTemplate.id) : ''}
                    onChange={(e) => {
                      const nextId = e.target.value;
                      if (!nextId) {
                        setSelectedTemplateId('');
                        return;
                      }
                      const tpl = templates.find((t) => String(t.id) === nextId);
                      if (!tpl) return;
                      setSelectedTemplateId(String(tpl.id));
                      setCampaignTitle(tpl.title || tpl.name);
                      setMessageTemplate(tpl.body || '');
                      setPricingCategory(
                        tpl.category === 'MARKETING'
                          ? 'MARKETING'
                          : tpl.category === 'AUTHENTICATION'
                          ? 'AUTHENTICATION'
                          : 'UTILITY'
                      );
                    }}
                    className="w-full h-9 rounded-xl border border-slate-200/85 dark:border-white/10 bg-white/85 dark:bg-[#17181b] px-3 text-base md:text-xs font-medium text-slate-900 dark:text-white"
                  >
                    <option value="">Custom Message</option>
                    {templates.map((tpl) => (
                      <option key={String(tpl.id)} value={String(tpl.id)}>
                        {tpl.title} ·{' '}
                        {tpl.category === 'MARKETING'
                          ? 'Marketing'
                          : tpl.category === 'AUTHENTICATION'
                          ? 'Auth'
                          : 'Utility'}
                      </option>
                    ))}
                  </SalonSelect>
                </label>

                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[11.5px] font-semibold text-slate-700 dark:text-zinc-200">
                      Message Body
                    </span>
                    <div className="flex flex-wrap items-center gap-1">
                      {VARIABLE_CHIPS.map((chip) => (
                        <button
                          key={chip}
                          type="button"
                          onClick={() => insertVariableChip(chip)}
                          className="px-2 py-0.5 rounded-lg border border-slate-200/80 dark:border-white/10 bg-slate-50 dark:bg-[#17181b] hover:bg-slate-100 dark:hover:bg-white/[0.1] text-[10.5px] font-mono text-slate-700 dark:text-zinc-200 cursor-pointer transition-colors"
                        >
                          {chip}
                        </button>
                      ))}
                    </div>
                  </div>
                  <textarea
                    ref={composerTextareaRef}
                    rows={4}
                    value={messageTemplate}
                    onChange={(e) => setMessageTemplate(e.target.value)}
                    className={`${WEDDING_SLATE_TEXTAREA_CLASS} min-h-[104px] !text-xs leading-relaxed`}
                  />
                </div>
              </section>

              {/* Step 3: Delivery & Action Bar */}
              <section className="salon-tahoe-grid-card rounded-2xl p-4 space-y-3 shrink-0">
                <div className="flex flex-wrap items-center justify-between gap-2.5">
                  <div className="min-w-0">
                    <h3 className="text-[13.5px] font-semibold tracking-tight text-slate-900 dark:text-white leading-snug">
                      3. Delivery &amp; Action Bar
                    </h3>
                    <p className="text-[11.5px] text-slate-500 dark:text-zinc-400 mt-0.5 leading-snug">
                      When to send? Dispatch now or schedule a ceremony window
                    </p>
                  </div>
                  <SalonSegmentedControl
                    layoutId="wedding-broadcast-sched-mode"
                    ariaLabel="Dispatch timing"
                    equalWidth={false}
                    value={scheduleMode}
                    onChange={(v) => setScheduleMode(v as 'now' | 'later')}
                    options={[
                      { value: 'now', label: 'Send Immediately' },
                      { value: 'later', label: 'Schedule' },
                    ]}
                  />
                </div>

                {scheduleMode === 'later' && (
                  <div className="space-y-2">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <SalonDatePicker
                        value={scheduleDate}
                        onValueChange={setScheduleDate}
                        className="w-full h-9 rounded-xl"
                      />
                      <SalonTimePicker
                        value={scheduleTime}
                        onValueChange={setScheduleTime}
                        className="w-full h-9 rounded-xl"
                      />
                    </div>
                    {(() => {
                      const hr = parseLocalHour(scheduleTime);
                      if (hr === null || (hr >= 7 && hr < 22)) return null;
                      return (
                        <div className="rounded-xl border border-amber-500/30 bg-amber-500/[0.08] dark:bg-amber-500/[0.12] px-3 py-1.5 text-[11px] font-medium text-amber-800 dark:text-amber-200">
                          Quiet hours notice: {scheduleTime} ({wedding?.venueTimezone || 'Asia/Kolkata'}) is
                          outside 07:00–22:00.
                        </div>
                      );
                    })()}
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-end gap-2 pt-2.5 border-t border-slate-200/70 dark:border-white/[0.08]">
                  <button
                    type="button"
                    disabled={sending}
                    onClick={handleDryRun}
                    className="h-9 px-3.5 rounded-xl salon-tahoe-control-pill text-xs font-semibold text-slate-800 dark:text-zinc-100 inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    <span>Dry-Run Preview</span>
                  </button>
                  <button
                    type="button"
                    data-wedding-mutating="true"
                    disabled={effectiveReadOnly || sending}
                    onClick={(e) => setConfirmDispatch({ mode: 'custom', anchorEl: e.currentTarget })}
                    className="h-9 px-4 rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-45 whitespace-nowrap shadow-xs"
                  >
                    {scheduleMode === 'later' ? (
                      <Clock className="w-3.5 h-3.5" />
                    ) : (
                      <Send className="w-3.5 h-3.5" />
                    )}
                    <span>{scheduleMode === 'later' ? 'Schedule Broadcast' : 'Queue Broadcast'}</span>
                  </button>
                </div>
              </section>

              {/* Audience & Cost Forecast Card (placed under Step 3 so right glass phone canvas stays full top-to-bottom) */}
              <section
                data-testid="broadcast-cost-forecast-card"
                className="shrink-0 salon-tahoe-grid-card rounded-2xl p-3.5 space-y-2 tabular-nums"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[12px] font-semibold text-slate-900 dark:text-white inline-flex items-center gap-1.5 min-w-0">
                    <Users className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400 shrink-0" />
                    <span className="truncate">Audience &amp; Cost Forecast</span>
                  </span>
                  <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-[#1c1e24] border border-slate-200/80 dark:border-white/10 text-[10.5px] font-semibold text-slate-700 dark:text-zinc-200 shrink-0">
                    {costForecast.rate.label} Rate
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-[11px]">
                  <div className="rounded-xl bg-slate-50/90 dark:bg-[#17181b] border border-slate-200/75 dark:border-white/[0.08] px-3 py-2 min-w-0">
                    <div className="text-[10.5px] text-slate-500 dark:text-zinc-400">Target Recipients</div>
                    <div className="text-xs font-semibold text-slate-900 dark:text-white mt-0.5">
                      {estimatedRecipientCount} {pluralize(estimatedRecipientCount, 'phone')}
                    </div>
                  </div>
                  <div className="rounded-xl bg-slate-50/90 dark:bg-[#17181b] border border-slate-200/75 dark:border-white/[0.08] px-3 py-2 min-w-0">
                    <div className="text-[10.5px] text-slate-500 dark:text-zinc-400">Opt-Out / DND Excluded</div>
                    <div className="text-xs font-semibold text-slate-900 dark:text-white mt-0.5">
                      {dryRunPreview?.skippedCounts?.total ?? optOutExcludedCount} excluded
                    </div>
                  </div>
                  <div className="rounded-xl bg-slate-50/90 dark:bg-[#17181b] border border-slate-200/75 dark:border-white/[0.08] px-3 py-2 min-w-0">
                    <div className="text-[10.5px] text-slate-500 dark:text-zinc-400">Est. Cost (incl. 18% GST)</div>
                    <div className="text-xs font-semibold text-teal-700 dark:text-teal-300 mt-0.5">
                      ₹{costForecast.inclGstTotal.toFixed(2)}{' '}
                      <span className="font-normal text-[10px] text-slate-500 dark:text-zinc-400">
                        (₹{costForecast.exGstTotal.toFixed(2)} + GST)
                      </span>
                    </div>
                  </div>
                </div>
              </section>

            {/* Mobile / Tablet Preview (< 1024px) */}
            <div className="lg:hidden">
              <BroadcastPhonePreviewStage
                wedding={wedding}
                households={households}
                ceremonies={ceremonies}
                senderCfg={senderCfg}
                selectedTemplate={selectedTemplate}
                messageTemplate={messageTemplate}
                estimatedRecipientCount={estimatedRecipientCount}
                optOutExcludedCount={optOutExcludedCount}
                pricingCategory={pricingCategory}
                eSignApproved={eSignApproved}
                dryRunPreview={dryRunPreview}
                showCostForecast
              />
            </div>
          </div>
        </div>
      )}

      <WeddingAnchoredPopover
        open={Boolean(broadcastMenuAnchorEl)}
        anchorEl={broadcastMenuAnchorEl}
        onClose={() => setBroadcastMenuAnchorEl(null)}
        preferredPlacement="bottom-end"
        mobileMode="popover"
        showArrow
        width={276}
        maxHeight={260}
        zIndex={270}
        role="menu"
        ariaLabel="More broadcast options"
      >
        <div id="broadcast-add-options-menu" className="p-2.5 space-y-1">
          <button
            type="button"
            role="menuitem"
            data-testid="broadcast-menu-custom-btn"
            onClick={() => {
              setBroadcastMenuAnchorEl(null);
              openNewComposer();
            }}
            className="tahoe-touch-target relative w-full min-h-[44px] sm:min-h-[38px] px-2.5 py-2 rounded-xl hover:bg-slate-900/5 dark:hover:bg-white/[0.08] flex items-start gap-2.5 text-left cursor-pointer transition-colors"
          >
            <Megaphone className="w-4 h-4 text-teal-700 dark:text-teal-300 shrink-0 mt-0.5" />
            <div className="min-w-0">
              <div className="text-xs font-semibold text-slate-900 dark:text-white leading-snug">
                New Custom Broadcast
              </div>
              <div className="text-[11px] text-slate-500 dark:text-zinc-400 leading-snug">
                Draft a targeted WhatsApp update to families
              </div>
            </div>
          </button>
          <button
            type="button"
            role="menuitem"
            disabled={sending}
            data-testid="broadcast-menu-official-invites-btn"
            onClick={() => {
              const anchor = broadcastSplitChevronRef.current;
              setBroadcastMenuAnchorEl(null);
              setConfirmDispatch({ mode: 'invites', anchorEl: anchor });
            }}
            className="tahoe-touch-target relative w-full min-h-[44px] sm:min-h-[38px] px-2.5 py-2 rounded-xl hover:bg-slate-900/5 dark:hover:bg-white/[0.08] flex items-start gap-2.5 text-left cursor-pointer transition-colors disabled:opacity-55"
          >
            <Send className="w-4 h-4 text-teal-700 dark:text-teal-300 shrink-0 mt-0.5" />
            <div className="min-w-0">
              <div className="text-xs font-semibold text-slate-900 dark:text-white leading-snug">
                Queue Official Invites
              </div>
              <div className="text-[11px] text-slate-500 dark:text-zinc-400 leading-snug">
                Send the official invite template to families
              </div>
            </div>
          </button>
        </div>
      </WeddingAnchoredPopover>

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
      <div className="flex-1 min-h-0 flex flex-row lg:overflow-hidden">
        <div className="flex-1 min-w-0 min-h-0 flex flex-col lg:overflow-hidden gap-3">
          <div className="flex items-center flex-wrap gap-2 shrink-0">
            {viewMode === 'composer' && (
              <button
                type="button"
                onClick={() => void bundle.reload()}
                aria-label="Refresh wedding broadcasts"
                data-tahoe-tooltip="Refresh wedding broadcasts"
                className="h-8 w-8 rounded-xl salon-tahoe-control-pill inline-flex items-center justify-center text-slate-600 dark:text-zinc-300 cursor-pointer shrink-0"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              </button>
            )}
            <SalonSegmentedControl
              layoutId="wedding-broadcast-embedded-mode"
              ariaLabel="Broadcast workspace mode"
              equalWidth={false}
              value={viewMode}
              onChange={(v) => {
                if (v === 'composer') openNewComposer();
                else setViewMode('pipeline');
              }}
              options={[
                { value: 'pipeline', label: 'Campaigns' },
                { value: 'composer', label: composerSegmentLabel },
              ]}
            />
            {viewMode === 'composer' && (
              <button
                type="button"
                onClick={handleResetDraft}
                className="h-8 px-2.5 rounded-xl salon-tahoe-control-pill text-xs font-semibold text-slate-700 dark:text-zinc-200 inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset Draft</span>
              </button>
            )}
          </div>
          {workspaceBody}
        </div>
        {viewMode === 'composer' && (
          <div
            data-testid="broadcast-right-preview-slot"
            className="hidden lg:flex w-[clamp(304px,34%,468px)] shrink-0 h-full min-h-0 flex-col p-3.5 sm:p-4 pl-2.5 overflow-visible"
          >
            <BroadcastPhonePreviewStage
              wedding={wedding}
              households={households}
              ceremonies={ceremonies}
              senderCfg={senderCfg}
              selectedTemplate={selectedTemplate}
              messageTemplate={messageTemplate}
              estimatedRecipientCount={estimatedRecipientCount}
              optOutExcludedCount={optOutExcludedCount}
              pricingCategory={pricingCategory}
              eSignApproved={eSignApproved}
              dryRunPreview={dryRunPreview}
            />
          </div>
        )}
      </div>
    );
  }

  return (
    <div
      data-tahoe-tooltip-scope="true"
      data-wedding-surface="true"
      className="relative flex-1 flex flex-row h-full min-h-0 min-w-0 overflow-hidden salon-tahoe-canvas text-slate-900 dark:text-zinc-100 font-sans"
    >
      <TahoeDelegatedTooltips />
      <div className="flex-1 min-w-0 h-full min-h-0 flex flex-col overflow-hidden">
        <header className="px-3 sm:px-5 pt-3 pb-2 bg-transparent flex flex-col xl:flex-row xl:items-center justify-between gap-2.5 shrink-0">
          <div className="min-w-0">
            <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-slate-900 dark:text-white leading-tight whitespace-normal break-words">
              {viewMode === 'composer' ? composerHeaderTitle : 'Wedding Broadcasts'}
            </h1>
            <p className="text-xs sm:text-[13px] font-medium text-slate-500 dark:text-zinc-400 mt-0.5 leading-snug whitespace-normal break-words">
              {viewMode === 'composer'
                ? composerHeaderSubtitle
                : 'Schedule, preview, and review WhatsApp invite & hospitality campaigns for your wedding families'}
            </p>
          </div>

          <div className="flex items-center flex-wrap gap-2 shrink-0">
            {viewMode === 'composer' && (
              <button
                type="button"
                onClick={() => void bundle.reload()}
                aria-label="Refresh wedding broadcasts"
                data-tahoe-tooltip="Refresh wedding broadcasts"
                className="h-8 w-8 rounded-xl salon-tahoe-control-pill inline-flex items-center justify-center text-slate-600 dark:text-zinc-300 cursor-pointer shrink-0"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              </button>
            )}
            <SalonSegmentedControl
              layoutId="wedding-broadcast-header-mode"
              ariaLabel="Broadcast workspace mode"
              equalWidth={false}
              value={viewMode}
              onChange={(next) => {
                if (next === 'composer') openNewComposer();
                else setViewMode('pipeline');
              }}
              options={[
                { value: 'pipeline', label: 'Campaigns' },
                { value: 'composer', label: composerSegmentLabel },
              ]}
            />
            {viewMode === 'composer' && (
              <button
                type="button"
                onClick={handleResetDraft}
                className="h-8 px-2.5 rounded-xl salon-tahoe-control-pill text-xs font-semibold text-slate-700 dark:text-zinc-200 inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset Draft</span>
              </button>
            )}
          </div>
        </header>

        <div
          id="wedding-broadcast-workspace"
          data-wedding-surface="true"
          data-tharo-workspace="true"
          data-salon-mint-selects="true"
          className={`@container flex-1 min-h-0 min-w-0 flex flex-col overflow-y-auto overflow-x-hidden lg:overflow-hidden px-3 sm:px-5 pt-2.5 sm:pt-3 ${
            !embedded ? 'pb-[calc(6rem+env(safe-area-inset-bottom))] lg:pb-4' : 'pb-3 sm:pb-4'
          }`}
        >
          <WeddingReadOnlyGuard isReadOnly={effectiveReadOnly}>
            {workspaceBody}
          </WeddingReadOnlyGuard>
        </div>
      </div>

      {/* Right Full-Height Edge-to-Edge Studio Phone Stage (1:1 Design & Preview / Host Portal) */}
      {viewMode === 'composer' && (
        <div
          data-testid="broadcast-right-preview-slot"
          className="hidden lg:flex w-[clamp(304px,34%,468px)] shrink-0 h-full min-h-0 flex-col p-3.5 sm:p-4 pl-2.5 overflow-visible"
        >
          <BroadcastPhonePreviewStage
            wedding={wedding}
            households={households}
            ceremonies={ceremonies}
            senderCfg={senderCfg}
            selectedTemplate={selectedTemplate}
            messageTemplate={messageTemplate}
            estimatedRecipientCount={estimatedRecipientCount}
            optOutExcludedCount={optOutExcludedCount}
            pricingCategory={pricingCategory}
            eSignApproved={eSignApproved}
            dryRunPreview={dryRunPreview}
          />
        </div>
      )}
    </div>
  );
}
