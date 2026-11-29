'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { MotionConfig } from 'framer-motion';
import {
  AlertTriangle,
  Building2,
  ClipboardList,
  Flame,
  Handshake,
  ListChecks,
  Loader2,
  PanelLeftClose,
  Plus,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Users,
  X,
} from 'lucide-react';
import { apiClient } from '@/lib/api';
import type { DeveloperStaffMember, RealEstateLead } from '@/types/realEstate';
import {
  BrokerAdaptiveFilterDrawer,
  BrokerFilterDisclosureSection,
  BrokerFiltersToggleButton,
  BrokerListPagination,
  BrokerToolbarBar,
  BrokerToolbarOverflowMenu,
  BrokerToolbarPrimaryButton,
  BrokerToolbarSearch,
  paginateSalonItems,
  useBrokerFilterController,
  useSalonDynamicPageSize,
} from './BrokerFilterPrimitives';
import {
  BrokerKpiCard,
  BrokerKpiStrip,
  BrokerSegmentedControl,
  BrokerSplitInspector,
  CP_CONTENT_SURFACE,
  CP_PRIMARY_BTN,
  CP_SECONDARY_BTN,
  type BrokerSegmentedOption,
} from './BrokerTahoePrimitives';
import {
  BrokerBuyerRequirement,
  BrokerClientsSummaryMetrics,
  BrokerCpTag,
  BrokerDeveloperSummary,
  BrokerDuplicateCollision,
  BrokerSubBroker,
  CpTagDetailPanel,
  CpTagFormPanel,
  DeveloperDetailPanel,
  RequirementDetailPanel,
  RequirementFormPanel,
  SubBrokerFormPanel,
  formatInrRange,
  formatShortDate,
} from './BrokerFrontOfficeInspectors';
import { ReEmptyState } from '../shared/RealEstatePrimitives';
import { extractErrorMessage } from '../shared/realEstateUtils';

export type BrokerClientsSectionKey =
  | 'database'
  | 'lead'
  | 'requirements'
  | 'cp_tags'
  | 'partners'
  | 'pulse';

interface BrokerClientsWorkspaceProps {
  section: 'requirements' | 'cp_tags' | 'partners';
  sectionOptions: readonly BrokerSegmentedOption<BrokerClientsSectionKey>[];
  onChangeSection: (next: BrokerClientsSectionKey) => void;
  showKpiWidgets: boolean;
  staffList: DeveloperStaffMember[];
  onNotify: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

type RightPanelState =
  | { kind: 'req-add' }
  | { kind: 'req-edit'; item: BrokerBuyerRequirement }
  | { kind: 'req-detail'; item: BrokerBuyerRequirement }
  | { kind: 'tag-add'; presetDeveloper?: string }
  | { kind: 'tag-detail'; item: BrokerCpTag }
  | { kind: 'sb-add' }
  | { kind: 'sb-edit'; item: BrokerSubBroker }
  | { kind: 'dev-detail'; item: BrokerDeveloperSummary }
  | null;

const TABLE_CELL_BORDER =
  'border-b border-slate-200/80 dark:border-white/[0.085] [&:not(:last-child)]:border-r [&:not(:last-child)]:border-slate-200/75 dark:[&:not(:last-child)]:border-white/[0.075]';

export const BrokerClientsWorkspace: React.FC<BrokerClientsWorkspaceProps> = ({
  section,
  sectionOptions,
  onChangeSection,
  showKpiWidgets,
  staffList,
  onNotify,
}) => {
  const [summary, setSummary] = useState<BrokerClientsSummaryMetrics>({
    totalLeads: 0,
    activeRequirements: 0,
    hotRequirements: 0,
    activeCpTags: 0,
    expiringCpTags7d: 0,
    expiredCpTags: 0,
    openConflicts: 0,
    disputedTags: 0,
    duplicatePhoneConflicts: 0,
    subBrokersCount: 0,
    developersCount: 0,
  });

  const [leads, setLeads] = useState<
    Array<Pick<RealEstateLead, '_id' | 'name' | 'phone' | 'assignedAgentName' | 'interestedProject'>>
  >([]);
  const [requirements, setRequirements] = useState<BrokerBuyerRequirement[]>([]);
  const [cpTags, setCpTags] = useState<BrokerCpTag[]>([]);
  const [duplicateCollisions, setDuplicateCollisions] = useState<BrokerDuplicateCollision[]>([]);
  const [subBrokers, setSubBrokers] = useState<BrokerSubBroker[]>([]);
  const [developers, setDevelopers] = useState<BrokerDeveloperSummary[]>([]);

  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Search & Sub-modes
  const [searchInput, setSearchInput] = useState('');
  const [cpTagMode, setCpTagMode] = useState<'tags' | 'conflicts'>('tags');
  const [partnerMode, setPartnerMode] = useState<'subbrokers' | 'developers'>('subbrokers');

  // Filters
  const [reqStatusFilter, setReqStatusFilter] = useState('all');
  const [reqUrgencyFilter, setReqUrgencyFilter] = useState('all');
  const [reqIntentFilter, setReqIntentFilter] = useState('all');
  const [reqBudgetBand, setReqBudgetBand] = useState('all');
  const [reqAgentFilter, setReqAgentFilter] = useState('all');
  const [reqSort, setReqSort] = useState('newest');

  const [tagStatusFilter, setTagStatusFilter] = useState('all');
  const [tagSort, setTagSort] = useState('expiry_asc');

  const [partnerKycFilter, setPartnerKycFilter] = useState('all');

  // Filter accordion open state (#1 + Sort open by default per filter-drawers.md)
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({
    primary: true,
    secondary: false,
    budget: false,
    advisor: false,
    sort: true,
  });
  const toggleGroup = (key: string) =>
    setOpenGroups((prev) => ({ ...prev, [key]: !prev[key] }));

  // Pagination & Right Split Inspector
  const [page, setPage] = useState(1);
  const [rightPanel, setRightPanel] = useState<RightPanelState>(null);

  const isPrimaryAddOpen =
    rightPanel?.kind === 'req-add' ||
    rightPanel?.kind === 'tag-add' ||
    rightPanel?.kind === 'sb-add';

  const filterController = useBrokerFilterController(
    'tharo_broker_clients2_filter_open',
    false,
    Boolean(rightPanel),
    'broker-os-workspace'
  );

  const dynamicPageSize = useSalonDynamicPageSize({
    viewMode: 'table',
    hasKpiRow: showKpiWidgets,
    isFilterRailDocked: filterController.isInlineDocked,
    isRightInspectorOpen: Boolean(rightPanel),
    tableRowHeight: 62,
    extraTopOffset: section === 'cp_tags' || section === 'partners' ? 44 : 0,
  });

  const handleSectionChange = useCallback(
    (next: BrokerClientsSectionKey) => {
      setPage(1);
      setRightPanel(null);
      onChangeSection(next);
    },
    [onChangeSection]
  );

  const loadAllData = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const [summaryRes, leadsRes, reqsRes, tagsRes, conflictsRes, partnersRes] =
        await Promise.all([
          apiClient<{ summary?: BrokerClientsSummaryMetrics }>(
            '/api/real-estate/broker/front-office/clients/summary'
          ),
          apiClient<{ leads?: RealEstateLead[] }>(
            '/api/real-estate/leads?vertical=broker_os&limit=200'
          ).catch(() => ({ leads: [] })),
          apiClient<{ requirements?: BrokerBuyerRequirement[] }>(
            '/api/real-estate/broker/front-office/requirements'
          ),
          apiClient<{ tags?: BrokerCpTag[] }>(
            '/api/real-estate/broker/front-office/cp-tags'
          ),
          apiClient<{ duplicatePhoneCollisions?: BrokerDuplicateCollision[] }>(
            '/api/real-estate/broker/front-office/cp-tags/conflicts'
          ),
          apiClient<{
            subBrokers?: BrokerSubBroker[];
            developers?: BrokerDeveloperSummary[];
          }>('/api/real-estate/broker/front-office/partners'),
        ]);

      if (summaryRes?.summary) setSummary(summaryRes.summary);
      if (leadsRes?.leads) setLeads(leadsRes.leads);
      if (reqsRes?.requirements) setRequirements(reqsRes.requirements);
      if (tagsRes?.tags) setCpTags(tagsRes.tags);
      if (conflictsRes?.duplicatePhoneCollisions) {
        setDuplicateCollisions(conflictsRes.duplicatePhoneCollisions);
      }
      if (partnersRes?.subBrokers) setSubBrokers(partnersRes.subBrokers);
      if (partnersRes?.developers) setDevelopers(partnersRes.developers);
    } catch (err: unknown) {
      setErrorMsg(extractErrorMessage(err, 'Could not load Clients 2.0 workspace data.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadAllData();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [loadAllData]);

  useEffect(() => {
    const handleSync = () => {
      void loadAllData();
    };
    window.addEventListener('tharo:broker_data_updated', handleSync);
    window.addEventListener('tharo:metadata_updated', handleSync);
    window.addEventListener('salon-data-updated', handleSync);
    return () => {
      window.removeEventListener('tharo:broker_data_updated', handleSync);
      window.removeEventListener('tharo:metadata_updated', handleSync);
      window.removeEventListener('salon-data-updated', handleSync);
    };
  }, [loadAllData]);

  // ── Filtered & Sorted Lists ───────────────────────────────────────────────

  const queryLower = searchInput.trim().toLowerCase();

  const filteredRequirements = useMemo(() => {
    return requirements
      .filter((r) => {
        if (reqStatusFilter !== 'all' && r.status !== reqStatusFilter) return false;
        if (reqUrgencyFilter !== 'all' && r.urgency !== reqUrgencyFilter) return false;
        if (reqIntentFilter !== 'all' && r.intent !== reqIntentFilter) return false;
        if (reqAgentFilter !== 'all' && (r.assignedAgentName || '') !== reqAgentFilter) return false;
        if (reqBudgetBand !== 'all') {
          const maxB = Number(r.budgetMax || r.budgetMin || 0);
          if (reqBudgetBand === 'under_1cr' && !(maxB > 0 && maxB <= 10000000)) return false;
          if (reqBudgetBand === '1cr_3cr' && !(maxB > 10000000 && maxB <= 30000000)) return false;
          if (reqBudgetBand === '3cr_7cr' && !(maxB > 30000000 && maxB <= 70000000)) return false;
          if (reqBudgetBand === 'above_7cr' && !(maxB > 70000000)) return false;
        }
        if (queryLower) {
          const hay = [
            r.title,
            r.contactName,
            r.contactPhone,
            r.bhkConfig,
            r.preferredCity,
            ...(r.preferredLocations || []),
            r.notes,
          ]
            .filter(Boolean)
            .join(' ')
            .toLowerCase();
          if (!hay.includes(queryLower)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (reqSort === 'budget_desc') return (b.budgetMax || 0) - (a.budgetMax || 0);
        if (reqSort === 'budget_asc') return (a.budgetMin || 0) - (b.budgetMin || 0);
        if (reqSort === 'urgency') {
          const rank = { Hot: 0, Warm: 1, Exploratory: 2 };
          return rank[a.urgency] - rank[b.urgency];
        }
        return new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime();
      });
  }, [
    requirements,
    reqStatusFilter,
    reqUrgencyFilter,
    reqIntentFilter,
    reqAgentFilter,
    reqBudgetBand,
    reqSort,
    queryLower,
  ]);

  const filteredCpTags = useMemo(() => {
    return cpTags
      .filter((t) => {
        const eff = t.effectiveStatus || t.status;
        if (cpTagMode === 'conflicts' && !t.hasConflict && eff !== 'Disputed') return false;
        if (tagStatusFilter !== 'all' && eff !== tagStatusFilter) return false;
        if (queryLower) {
          const hay = [
            t.tagCode,
            t.leadName,
            t.leadPhone,
            t.developerName,
            t.projectName,
            t.subBrokerName,
            t.acknowledgementRef,
          ]
            .filter(Boolean)
            .join(' ')
            .toLowerCase();
          if (!hay.includes(queryLower)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (tagSort === 'newest') {
          return new Date(b.taggedAt).getTime() - new Date(a.taggedAt).getTime();
        }
        if (tagSort === 'developer') {
          return a.developerName.localeCompare(b.developerName);
        }
        return new Date(a.expiresAt).getTime() - new Date(b.expiresAt).getTime();
      });
  }, [cpTags, cpTagMode, tagStatusFilter, tagSort, queryLower]);

  const filteredSubBrokers = useMemo(() => {
    return subBrokers.filter((sb) => {
      if (partnerKycFilter !== 'all' && sb.kycStatus !== partnerKycFilter) return false;
      if (queryLower) {
        const hay = [sb.agencyName, sb.contactPerson, sb.phone, sb.reraNumber, sb.subBrokerCode]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!hay.includes(queryLower)) return false;
      }
      return true;
    });
  }, [subBrokers, partnerKycFilter, queryLower]);

  const filteredDevelopers = useMemo(() => {
    return developers.filter((d) => {
      if (!queryLower) return true;
      const hay = [d.developerName, d.spocName, ...d.cities, ...d.projects]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return hay.includes(queryLower);
    });
  }, [developers, queryLower]);

  const activeTotalItems =
    section === 'requirements'
      ? filteredRequirements.length
      : section === 'cp_tags'
      ? filteredCpTags.length
      : partnerMode === 'subbrokers'
      ? filteredSubBrokers.length
      : filteredDevelopers.length;

  const pagedRequirements = useMemo(
    () => paginateSalonItems(filteredRequirements, page, dynamicPageSize).pagedItems,
    [filteredRequirements, page, dynamicPageSize]
  );
  const pagedCpTags = useMemo(
    () => paginateSalonItems(filteredCpTags, page, dynamicPageSize).pagedItems,
    [filteredCpTags, page, dynamicPageSize]
  );
  const pagedSubBrokers = useMemo(
    () => paginateSalonItems(filteredSubBrokers, page, dynamicPageSize).pagedItems,
    [filteredSubBrokers, page, dynamicPageSize]
  );
  const pagedDevelopers = useMemo(
    () => paginateSalonItems(filteredDevelopers, page, dynamicPageSize).pagedItems,
    [filteredDevelopers, page, dynamicPageSize]
  );

  const activeFilterCount = useMemo(() => {
    if (section === 'requirements') {
      return [reqStatusFilter, reqUrgencyFilter, reqIntentFilter, reqBudgetBand, reqAgentFilter].filter(
        (v) => v !== 'all'
      ).length;
    }
    if (section === 'cp_tags') {
      return (tagStatusFilter !== 'all' ? 1 : 0) + (cpTagMode === 'conflicts' ? 1 : 0);
    }
    return partnerKycFilter !== 'all' ? 1 : 0;
  }, [
    section,
    reqStatusFilter,
    reqUrgencyFilter,
    reqIntentFilter,
    reqBudgetBand,
    reqAgentFilter,
    tagStatusFilter,
    cpTagMode,
    partnerKycFilter,
  ]);

  const resetCurrentFilters = () => {
    setPage(1);
    if (section === 'requirements') {
      setReqStatusFilter('all');
      setReqUrgencyFilter('all');
      setReqIntentFilter('all');
      setReqBudgetBand('all');
      setReqAgentFilter('all');
      setReqSort('newest');
    } else if (section === 'cp_tags') {
      setTagStatusFilter('all');
      setCpTagMode('tags');
      setTagSort('expiry_asc');
    } else {
      setPartnerKycFilter('all');
    }
  };

  const primaryCtaConfig =
    section === 'requirements'
      ? {
          label: 'Add Requirement',
          mobileLabel: 'Add',
          onClick: () => setRightPanel({ kind: 'req-add' }),
        }
      : section === 'cp_tags'
      ? {
          label: 'Register CP Tag',
          mobileLabel: 'Tag',
          onClick: () => setRightPanel({ kind: 'tag-add' }),
        }
      : {
          label: 'Add Sub-Broker',
          mobileLabel: 'Add',
          onClick: () => setRightPanel({ kind: 'sb-add' }),
        };

  const overflowItems = useMemo(
    () => [
      {
        id: 'refresh-a1',
        label: 'Refresh',
        icon: <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />,
        onClick: () => void loadAllData(),
        tooltip: 'Refresh Data',
      },
      {
        id: 'open-conflicts',
        label: `Conflict Centre (${summary.openConflicts})`,
        icon: <ShieldAlert className="w-3.5 h-3.5 text-rose-500" />,
        hidden: section !== 'cp_tags',
        onClick: () => {
          setCpTagMode((prev) => (prev === 'conflicts' ? 'tags' : 'conflicts'));
          setPage(1);
        },
        tooltip: 'Toggle Lead Conflict Centre',
      },
    ],
    [loading, loadAllData, section, summary.openConflicts]
  );

  const filterOptionClass = (active: boolean) =>
    `w-full text-left px-2.5 py-1.5 rounded-lg text-xs transition flex items-center justify-between gap-2 cursor-pointer ${
      active
        ? 'bg-emerald-600/12 text-emerald-800 dark:text-emerald-300 font-semibold'
        : 'text-slate-600 dark:text-zinc-300 hover:bg-white/60 dark:hover:bg-white/[0.06] font-medium'
    }`;

  const inspectorPanelKey = rightPanel
    ? rightPanel.kind === 'req-detail' || rightPanel.kind === 'req-edit'
      ? `${rightPanel.kind}-${rightPanel.item._id}`
      : rightPanel.kind === 'tag-detail'
      ? `tag-detail-${rightPanel.item._id}`
      : rightPanel.kind === 'sb-edit'
      ? `sb-edit-${rightPanel.item._id}`
      : rightPanel.kind === 'dev-detail'
      ? `dev-detail-${rightPanel.item.developerName}`
      : rightPanel.kind
    : null;

  return (
    <MotionConfig reducedMotion="user">
      <div className="flex-1 flex flex-col min-h-0 overflow-y-auto lg:overflow-hidden px-3 sm:px-5 pt-2.5 sm:pt-3 pb-3 sm:pb-4">
        {/* Collapsible 4-Column Tahoe KPI Strip (12px macro rhythm via pb-3 inside BrokerKpiStrip) */}
        <BrokerKpiStrip visible={showKpiWidgets} columns={4}>
          <BrokerKpiCard
            label="Active Briefs"
            value={summary.activeRequirements}
            subtext={`${summary.totalLeads} total leads linked`}
            icon={<ClipboardList className="w-4 h-4 text-teal-600 dark:text-teal-400" />}
            isActive={section === 'requirements' && reqUrgencyFilter === 'all'}
            onClick={() => {
              handleSectionChange('requirements');
              setReqUrgencyFilter('all');
            }}
          />
          <BrokerKpiCard
            label="Hot Requirements"
            value={summary.hotRequirements}
            subtext="Immediate buy or lease intent"
            icon={<Flame className="w-4 h-4 text-amber-500 dark:text-amber-400" />}
            isActive={section === 'requirements' && reqUrgencyFilter === 'Hot'}
            onClick={() => {
              handleSectionChange('requirements');
              setReqUrgencyFilter((prev) => (prev === 'Hot' ? 'all' : 'Hot'));
            }}
          />
          <BrokerKpiCard
            label="Expiring CP Tags (7d)"
            value={summary.expiringCpTags7d}
            subtext={`${summary.activeCpTags} protected registrations`}
            icon={<ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />}
            isActive={section === 'cp_tags' && tagStatusFilter === 'Expiring Soon'}
            onClick={() => {
              handleSectionChange('cp_tags');
              setCpTagMode('tags');
              setTagStatusFilter((prev) => (prev === 'Expiring Soon' ? 'all' : 'Expiring Soon'));
            }}
          />
          <BrokerKpiCard
            label="Open Conflicts"
            value={summary.openConflicts}
            subtext={`${summary.disputedTags} disputed · ${summary.duplicatePhoneConflicts} duplicate phones`}
            icon={<ShieldAlert className="w-4 h-4 text-rose-500 dark:text-rose-400" />}
            isActive={section === 'cp_tags' && cpTagMode === 'conflicts'}
            onClick={() => {
              handleSectionChange('cp_tags');
              setCpTagMode('conflicts');
              setTagStatusFilter('all');
            }}
          />
        </BrokerKpiStrip>

        {/* Tri-Pane Workspace Row */}
        <div className="relative flex items-start lg:items-stretch lg:flex-1 lg:min-h-0 lg:overflow-hidden w-full min-w-0">
          {/* Left Adaptive Filter Drawer */}
          <BrokerAdaptiveFilterDrawer
            mode={filterController.mode}
            isDockedOpen={filterController.isDockedOpen}
            isOverlayOpen={filterController.isOverlayOpen}
            onCloseOverlay={filterController.closeOverlay}
            ariaLabel="Clients 2.0 Filters"
          >
            <div className="flex flex-col h-full min-h-0">
              {/* Filter Rail Header with Context-Aware Close Icon */}
              <div className="px-3 pt-3 pb-2 flex items-center justify-between gap-2 shrink-0">
                <span className="text-xs font-bold text-slate-800 dark:text-zinc-100">
                  Filters
                </span>
                <div className="flex items-center gap-1">
                  {activeFilterCount > 0 && (
                    <button
                      type="button"
                      onClick={resetCurrentFilters}
                      className="px-2 py-1 rounded-lg text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 hover:bg-white/60 dark:hover:bg-white/10 transition cursor-pointer"
                    >
                      Clear
                    </button>
                  )}
                  {filterController.mode === 'docked' && (
                    <button
                      type="button"
                      onClick={filterController.toggleFilters}
                      data-tahoe-tooltip="Collapse Filters"
                      aria-label="Collapse Filters"
                      className="h-7 w-7 rounded-lg inline-flex items-center justify-center text-slate-500 hover:text-slate-900 dark:text-zinc-400 dark:hover:text-white hover:bg-white/60 dark:hover:bg-white/10 transition cursor-pointer"
                    >
                      <PanelLeftClose className="w-3.5 h-3.5" />
                    </button>
                  )}
                  {filterController.mode === 'mobile' && (
                    <button
                      type="button"
                      onClick={filterController.closeOverlay}
                      aria-label="Close Filters"
                      className="h-7 w-7 rounded-lg inline-flex items-center justify-center text-slate-500 hover:text-slate-900 dark:text-zinc-400 dark:hover:text-white hover:bg-white/60 dark:hover:bg-white/10 transition cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>

              <div className="flex-1 min-h-0 overflow-y-auto px-2 pb-3 space-y-2.5">
                {section === 'requirements' && (
                  <>
                    <BrokerFilterDisclosureSection
                      title="Urgency & Status"
                      isOpen={openGroups.primary}
                      onToggle={() => toggleGroup('primary')}
                      summary={reqUrgencyFilter !== 'all' ? reqUrgencyFilter : undefined}
                    >
                      {(['all', 'Hot', 'Warm', 'Exploratory'] as const).map((u) => (
                        <button
                          key={u}
                          type="button"
                          onClick={() => {
                            setReqUrgencyFilter(u);
                            setPage(1);
                          }}
                          className={filterOptionClass(reqUrgencyFilter === u)}
                        >
                          <span>{u === 'all' ? 'All Urgencies' : u}</span>
                        </button>
                      ))}
                    </BrokerFilterDisclosureSection>

                    <BrokerFilterDisclosureSection
                      title="Intent & Stage"
                      isOpen={openGroups.secondary}
                      onToggle={() => toggleGroup('secondary')}
                      summary={
                        reqIntentFilter !== 'all'
                          ? reqIntentFilter
                          : reqStatusFilter !== 'all'
                          ? reqStatusFilter
                          : undefined
                      }
                    >
                      {(['all', 'Buy', 'Invest', 'Rent'] as const).map((i) => (
                        <button
                          key={i}
                          type="button"
                          onClick={() => {
                            setReqIntentFilter(i);
                            setPage(1);
                          }}
                          className={filterOptionClass(reqIntentFilter === i)}
                        >
                          <span>{i === 'all' ? 'All Intents' : i}</span>
                        </button>
                      ))}
                      <div className="my-1 border-t border-slate-200/70 dark:border-white/[0.08]" />
                      {(['all', 'Active', 'Matched', 'Visited', 'Closed', 'Paused'] as const).map(
                        (s) => (
                          <button
                            key={s}
                            type="button"
                            onClick={() => {
                              setReqStatusFilter(s);
                              setPage(1);
                            }}
                            className={filterOptionClass(reqStatusFilter === s)}
                          >
                            <span>{s === 'all' ? 'All Statuses' : s}</span>
                          </button>
                        )
                      )}
                    </BrokerFilterDisclosureSection>

                    <BrokerFilterDisclosureSection
                      title="Budget Band (₹)"
                      isOpen={openGroups.budget}
                      onToggle={() => toggleGroup('budget')}
                      summary={reqBudgetBand !== 'all' ? reqBudgetBand.replace('_', '–') : undefined}
                    >
                      {[
                        { value: 'all', label: 'Any Budget' },
                        { value: 'under_1cr', label: 'Under ₹1 Cr' },
                        { value: '1cr_3cr', label: '₹1 Cr – ₹3 Cr' },
                        { value: '3cr_7cr', label: '₹3 Cr – ₹7 Cr' },
                        { value: 'above_7cr', label: 'Above ₹7 Cr' },
                      ].map((b) => (
                        <button
                          key={b.value}
                          type="button"
                          onClick={() => {
                            setReqBudgetBand(b.value);
                            setPage(1);
                          }}
                          className={filterOptionClass(reqBudgetBand === b.value)}
                        >
                          <span>{b.label}</span>
                        </button>
                      ))}
                    </BrokerFilterDisclosureSection>

                    {staffList.length > 0 && (
                      <BrokerFilterDisclosureSection
                        title="Assigned Advisor"
                        isOpen={openGroups.advisor}
                        onToggle={() => toggleGroup('advisor')}
                        summary={reqAgentFilter !== 'all' ? reqAgentFilter : undefined}
                      >
                        <button
                          type="button"
                          onClick={() => {
                            setReqAgentFilter('all');
                            setPage(1);
                          }}
                          className={filterOptionClass(reqAgentFilter === 'all')}
                        >
                          <span>All Advisors</span>
                        </button>
                        {staffList.map((st) => (
                          <button
                            key={st.id}
                            type="button"
                            onClick={() => {
                              setReqAgentFilter(st.name);
                              setPage(1);
                            }}
                            className={filterOptionClass(reqAgentFilter === st.name)}
                          >
                            <span className="whitespace-normal break-words">{st.name}</span>
                          </button>
                        ))}
                      </BrokerFilterDisclosureSection>
                    )}

                    <BrokerFilterDisclosureSection
                      title="Sort"
                      isOpen={openGroups.sort}
                      onToggle={() => toggleGroup('sort')}
                    >
                      {[
                        { value: 'newest', label: 'Newest First' },
                        { value: 'budget_desc', label: 'Highest Budget' },
                        { value: 'budget_asc', label: 'Lowest Budget' },
                        { value: 'urgency', label: 'Urgency (Hot First)' },
                      ].map((opt) => (
                        <button
                          key={opt.value}
                          type="button"
                          onClick={() => setReqSort(opt.value)}
                          className={filterOptionClass(reqSort === opt.value)}
                        >
                          <span>{opt.label}</span>
                        </button>
                      ))}
                    </BrokerFilterDisclosureSection>
                  </>
                )}

                {section === 'cp_tags' && (
                  <>
                    <BrokerFilterDisclosureSection
                      title="Tag Health"
                      isOpen={openGroups.primary}
                      onToggle={() => toggleGroup('primary')}
                      summary={tagStatusFilter !== 'all' ? tagStatusFilter : undefined}
                    >
                      {(
                        [
                          'all',
                          'Active',
                          'Expiring Soon',
                          'Disputed',
                          'Expired',
                          'Converted',
                        ] as const
                      ).map((st) => (
                        <button
                          key={st}
                          type="button"
                          onClick={() => {
                            setTagStatusFilter(st);
                            if (st === 'Disputed') setCpTagMode('conflicts');
                            else setCpTagMode('tags');
                            setPage(1);
                          }}
                          className={filterOptionClass(tagStatusFilter === st)}
                        >
                          <span>{st === 'all' ? 'All Tags' : st}</span>
                        </button>
                      ))}
                    </BrokerFilterDisclosureSection>

                    <BrokerFilterDisclosureSection
                      title="Sort"
                      isOpen={openGroups.sort}
                      onToggle={() => toggleGroup('sort')}
                    >
                      {[
                        { value: 'expiry_asc', label: 'Expiring Soonest' },
                        { value: 'newest', label: 'Recently Tagged' },
                        { value: 'developer', label: 'Developer (A–Z)' },
                      ].map((opt) => (
                        <button
                          key={opt.value}
                          type="button"
                          onClick={() => setTagSort(opt.value)}
                          className={filterOptionClass(tagSort === opt.value)}
                        >
                          <span>{opt.label}</span>
                        </button>
                      ))}
                    </BrokerFilterDisclosureSection>
                  </>
                )}

                {section === 'partners' && (
                  <BrokerFilterDisclosureSection
                    title="Sub-Broker KYC"
                    isOpen={openGroups.primary}
                    onToggle={() => toggleGroup('primary')}
                    summary={partnerKycFilter !== 'all' ? partnerKycFilter : undefined}
                  >
                    {(['all', 'Verified', 'Pending Review', 'Suspended'] as const).map((st) => (
                      <button
                        key={st}
                        type="button"
                        onClick={() => {
                          setPartnerKycFilter(st);
                          setPage(1);
                        }}
                        className={filterOptionClass(partnerKycFilter === st)}
                      >
                        <span>{st === 'all' ? 'All Partners' : st}</span>
                      </button>
                    ))}
                  </BrokerFilterDisclosureSection>
                )}
              </div>
            </div>
          </BrokerAdaptiveFilterDrawer>

          {/* Center Workspace Column */}
          <div className="flex-1 min-w-0 w-full @container space-y-3 lg:space-y-0 lg:flex lg:flex-col lg:min-h-0 lg:overflow-hidden lg:gap-3">
            {/* Unified Upper Concentric Toolbar */}
            <BrokerToolbarBar
              nowrap
              compactThreshold={900}
              workspaceId="broker-os-workspace"
              className="shrink-0"
            >
              <div className="flex items-center gap-2 min-w-0 flex-1 overflow-hidden">
                {!filterController.isInlineDocked && (
                  <BrokerFiltersToggleButton
                    isOpen={filterController.isOverlayOpen}
                    activeCount={activeFilterCount}
                    onClick={filterController.toggleFilters}
                  />
                )}
                <BrokerSegmentedControl
                  layoutId="clients-section-tabs"
                  options={sectionOptions}
                  value={section}
                  onChange={handleSectionChange}
                  ariaLabel="Clients section"
                  equalWidth={false}
                />
                <BrokerToolbarSearch
                  value={searchInput}
                  onChange={(val) => {
                    setSearchInput(val);
                    setPage(1);
                  }}
                  placeholder={
                    section === 'requirements'
                      ? 'Search buyer, location, BHK or notes'
                      : section === 'cp_tags'
                      ? 'Search tag code, buyer, developer or project'
                      : 'Search agency, RERA, developer or city'
                  }
                  surface="toolbar"
                  compact={filterController.isSearchCompact}
                />
              </div>

              <div className="flex items-center gap-2 shrink-0 ml-auto">
                <BrokerListPagination
                  page={page}
                  totalItems={activeTotalItems}
                  pageSize={dynamicPageSize}
                  onPageChange={setPage}
                />
                <BrokerToolbarOverflowMenu items={overflowItems} />
                {!isPrimaryAddOpen && (
                  <BrokerToolbarPrimaryButton
                    icon={<Plus className="w-3.5 h-3.5" />}
                    label={primaryCtaConfig.label}
                    mobileLabel={primaryCtaConfig.mobileLabel}
                    onClick={primaryCtaConfig.onClick}
                  />
                )}
              </div>
            </BrokerToolbarBar>

            {/* Contextual Sub-Mode Strip for CP Tags (All Tags vs Conflict Centre) & Partners (Sub-Brokers vs Developers) */}
            {section === 'cp_tags' && (
              <div className="flex flex-wrap items-center justify-between gap-2 shrink-0">
                <BrokerSegmentedControl
                  layoutId="cp-tags-submode"
                  ariaLabel="CP Tags or Conflict Centre"
                  value={cpTagMode}
                  onChange={(v) => {
                    setCpTagMode(v);
                    setPage(1);
                  }}
                  options={[
                    { value: 'tags', label: `All CP Tags (${cpTags.length})` },
                    {
                      value: 'conflicts',
                      label: `Conflict Centre (${summary.openConflicts})`,
                    },
                  ]}
                  equalWidth={false}
                />
                {summary.openConflicts > 0 && cpTagMode === 'tags' && (
                  <button
                    type="button"
                    onClick={() => setCpTagMode('conflicts')}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/85 dark:bg-white/[0.07] border border-amber-300/75 dark:border-amber-500/30 text-amber-900 dark:text-amber-200 text-xs font-semibold cursor-pointer hover:bg-amber-50/80 dark:hover:bg-amber-500/15 transition"
                  >
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                    <span className="tabular-nums">
                      {summary.openConflicts} open brokerage conflict
                      {summary.openConflicts === 1 ? '' : 's'} to review
                    </span>
                  </button>
                )}
              </div>
            )}

            {section === 'partners' && (
              <div className="flex items-center justify-between gap-2 shrink-0">
                <BrokerSegmentedControl
                  layoutId="partners-submode"
                  ariaLabel="Partner Directory View"
                  value={partnerMode}
                  onChange={(v) => {
                    setPartnerMode(v);
                    setPage(1);
                  }}
                  options={[
                    { value: 'subbrokers', label: `Sub-Brokers (${subBrokers.length})` },
                    { value: 'developers', label: `Developers (${developers.length})` },
                  ]}
                  equalWidth={false}
                />
              </div>
            )}

            {/* Error Banner */}
            {errorMsg && (
              <div className="px-3.5 py-2.5 rounded-xl bg-white/85 dark:bg-white/[0.07] border border-amber-300/70 dark:border-amber-500/30 flex items-center justify-between gap-3 text-xs text-amber-900 dark:text-amber-200 shrink-0">
                <span>{errorMsg}</span>
                <button
                  type="button"
                  onClick={() => void loadAllData()}
                  className="font-semibold underline cursor-pointer shrink-0"
                >
                  Retry
                </button>
              </div>
            )}

            {/* Main Content Canvas */}
            <div className={`${CP_CONTENT_SURFACE} flex-1 min-h-0 flex flex-col overflow-hidden`}>
              {loading ? (
                <div className="flex-1 flex flex-col items-center justify-center py-16 gap-2 text-xs text-slate-500 dark:text-zinc-400">
                  <Loader2 className="w-5 h-5 animate-spin text-emerald-600" />
                  <span>Loading workspace</span>
                </div>
              ) : section === 'requirements' ? (
                /* ── TAB 1: BUYER REQUIREMENTS TABLE ── */
                pagedRequirements.length === 0 ? (
                  <div className="p-8">
                    <ReEmptyState
                      icon={<ClipboardList className="w-6 h-6" />}
                      title="No buyer requirements match"
                      description="Attach multiple buy, invest, or rental briefs to any contact so your team can match inventory accurately."
                      action={
                        <button
                          type="button"
                          onClick={() => setRightPanel({ kind: 'req-add' })}
                          className={CP_PRIMARY_BTN}
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>Add Buyer Requirement</span>
                        </button>
                      }
                    />
                  </div>
                ) : (
                  <div className="flex-1 overflow-y-auto overflow-x-hidden">
                    <table className="w-full border-collapse text-xs">
                      <thead className="sticky top-0 z-10 bg-slate-50/95 dark:bg-[#181920]/95 backdrop-blur-sm">
                        <tr>
                          <th
                            className={`px-3.5 py-2.5 text-center align-middle text-[11px] font-semibold text-slate-600 dark:text-zinc-300 whitespace-nowrap ${TABLE_CELL_BORDER}`}
                          >
                            Requirement &amp; Buyer
                          </th>
                          <th
                            className={`hidden @[580px]:table-cell px-3 py-2.5 text-center align-middle text-[11px] font-semibold text-slate-600 dark:text-zinc-300 whitespace-nowrap ${TABLE_CELL_BORDER}`}
                          >
                            Intent &amp; BHK
                          </th>
                          <th
                            className={`px-3 py-2.5 text-center align-middle text-[11px] font-semibold text-slate-600 dark:text-zinc-300 whitespace-nowrap ${TABLE_CELL_BORDER}`}
                          >
                            Budget (₹)
                          </th>
                          <th
                            className={`hidden @[740px]:table-cell px-3 py-2.5 text-center align-middle text-[11px] font-semibold text-slate-600 dark:text-zinc-300 whitespace-nowrap ${TABLE_CELL_BORDER}`}
                          >
                            Micro-Markets
                          </th>
                          <th
                            className={`hidden @[880px]:table-cell px-3 py-2.5 text-center align-middle text-[11px] font-semibold text-slate-600 dark:text-zinc-300 whitespace-nowrap ${TABLE_CELL_BORDER}`}
                          >
                            Status
                          </th>
                          <th
                            className={`px-3 py-2.5 text-center align-middle text-[11px] font-semibold text-slate-600 dark:text-zinc-300 whitespace-nowrap w-16 ${TABLE_CELL_BORDER}`}
                          >
                            Actions
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        {pagedRequirements.map((req) => {
                          const isSelected =
                            (rightPanel?.kind === 'req-detail' ||
                              rightPanel?.kind === 'req-edit') &&
                            rightPanel.item._id === req._id;
                          return (
                            <tr
                              key={req._id}
                              onClick={() => setRightPanel({ kind: 'req-detail', item: req })}
                              className={`cursor-pointer transition-colors ${
                                isSelected
                                  ? 'bg-emerald-500/[0.06] dark:bg-emerald-500/[0.09]'
                                  : 'hover:bg-slate-50/90 dark:hover:bg-white/[0.03]'
                              }`}
                            >
                              <td
                                className={`px-3.5 py-2.5 text-left align-middle ${TABLE_CELL_BORDER}`}
                              >
                                <div className="font-semibold text-slate-900 dark:text-zinc-100 whitespace-normal break-words leading-snug">
                                  {req.title}
                                </div>
                                <div className="text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5 tabular-nums whitespace-normal break-words">
                                  {req.contactName} · {req.contactPhone}
                                </div>
                                {/* Zero-data-loss @container labeled column merging */}
                                <div className="@[580px]:hidden text-[11px] text-slate-600 dark:text-zinc-400 mt-0.5">
                                  Intent: {req.intent} · {req.bhkConfig || 'Any'}
                                </div>
                                {req.preferredLocations?.length > 0 && (
                                  <div className="@[740px]:hidden text-[11px] text-slate-600 dark:text-zinc-400 mt-0.5 whitespace-normal break-words">
                                    Locations: {req.preferredLocations.join(', ')}
                                  </div>
                                )}
                                <div className="@[880px]:hidden text-[11px] text-slate-600 dark:text-zinc-400 mt-0.5">
                                  Status: {req.status} ({req.urgency})
                                </div>
                              </td>
                              <td
                                className={`hidden @[580px]:table-cell px-3 py-2.5 text-center align-middle ${TABLE_CELL_BORDER}`}
                              >
                                <div className="font-medium text-slate-800 dark:text-zinc-200">
                                  {req.intent}
                                </div>
                                <div className="text-[11px] text-slate-500 dark:text-zinc-400">
                                  {req.bhkConfig || req.propertyTypes?.[0] || 'Residential'}
                                </div>
                              </td>
                              <td
                                className={`px-3 py-2.5 text-center align-middle tabular-nums ${TABLE_CELL_BORDER}`}
                              >
                                <div className="font-semibold text-slate-900 dark:text-zinc-100 whitespace-normal break-words">
                                  {formatInrRange(req.budgetMin, req.budgetMax)}
                                </div>
                                <div className="text-[10.5px] text-slate-500 dark:text-zinc-400">
                                  {req.fundingMode}
                                </div>
                              </td>
                              <td
                                className={`hidden @[740px]:table-cell px-3 py-2.5 text-center align-middle ${TABLE_CELL_BORDER}`}
                              >
                                <div className="text-slate-700 dark:text-zinc-300 whitespace-normal break-words leading-snug">
                                  {req.preferredLocations?.length > 0
                                    ? req.preferredLocations.join(', ')
                                    : req.preferredCity || 'Flexible'}
                                </div>
                              </td>
                              <td
                                className={`hidden @[880px]:table-cell px-3 py-2.5 text-center align-middle ${TABLE_CELL_BORDER}`}
                              >
                                <span
                                  className={`inline-flex px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                                    req.urgency === 'Hot'
                                      ? 'bg-amber-500/15 text-amber-800 dark:text-amber-300'
                                      : req.status === 'Closed'
                                      ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                                      : 'bg-slate-100 dark:bg-white/[0.08] text-slate-700 dark:text-zinc-300'
                                  }`}
                                >
                                  {req.status} · {req.urgency}
                                </span>
                              </td>
                              <td
                                className={`px-3 py-2.5 text-center align-middle ${TABLE_CELL_BORDER}`}
                                onClick={(e) => e.stopPropagation()}
                              >
                                <button
                                  type="button"
                                  data-tahoe-tooltip="Inspect Requirement"
                                  aria-label="Inspect Requirement"
                                  onClick={() => setRightPanel({ kind: 'req-detail', item: req })}
                                  className="h-7 w-7 rounded-lg inline-flex items-center justify-center text-slate-600 dark:text-zinc-300 hover:bg-slate-100 dark:hover:bg-white/10 transition cursor-pointer"
                                >
                                  <ListChecks className="w-3.5 h-3.5" />
                                </button>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )
              ) : section === 'cp_tags' ? (
                /* ── TAB 2: CP TAGS & LEAD CONFLICT CENTRE ── */
                <div className="flex-1 overflow-y-auto overflow-x-hidden flex flex-col">
                  {/* Duplicate Phone Collisions Panel when in Conflict Centre mode */}
                  {cpTagMode === 'conflicts' && duplicateCollisions.length > 0 && (
                    <div className="p-3.5 border-b border-slate-200/80 dark:border-white/[0.08] bg-slate-50/70 dark:bg-white/[0.02] space-y-2">
                      <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800 dark:text-zinc-100">
                        <Users className="w-3.5 h-3.5 text-rose-500" />
                        <span>
                          Duplicate Phone Lead Collisions ({duplicateCollisions.length})
                        </span>
                      </div>
                      <div className="grid grid-cols-1 @[680px]:grid-cols-2 gap-2.5">
                        {duplicateCollisions.map((col) => (
                          <div
                            key={col.normalizedPhone}
                            className="p-3 rounded-xl bg-white dark:bg-[#14151a] border border-amber-300/70 dark:border-amber-500/30 space-y-1.5"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-bold text-xs text-slate-900 dark:text-white tabular-nums">
                                {col.displayPhone}
                              </span>
                              <span className="text-[11px] font-semibold text-amber-800 dark:text-amber-300">
                                {col.agents.length} Advisors Claiming
                              </span>
                            </div>
                            <div className="space-y-1 text-[11px] text-slate-600 dark:text-zinc-300">
                              {col.leads.map((l) => (
                                <div
                                  key={l._id}
                                  className="flex items-center justify-between gap-2"
                                >
                                  <span className="whitespace-normal break-words">
                                    {l.name} ({l.assignedAgentName})
                                  </span>
                                  <span className="text-slate-400 dark:text-zinc-500 shrink-0">
                                    {l.stage || 'New'}
                                  </span>
                                </div>
                              ))}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {pagedCpTags.length === 0 ? (
                    <div className="p-8">
                      <ReEmptyState
                        icon={<ShieldCheck className="w-6 h-6" />}
                        title={
                          cpTagMode === 'conflicts'
                            ? 'No disputed CP tags'
                            : 'No developer CP tags registered yet'
                        }
                        description={
                          cpTagMode === 'conflicts'
                            ? 'All active developer registrations are currently conflict-free.'
                            : 'Register your buyer leads with developers to track lock-in expiry windows and prevent brokerage leakage.'
                        }
                        action={
                          cpTagMode === 'tags' ? (
                            <button
                              type="button"
                              onClick={() => setRightPanel({ kind: 'tag-add' })}
                              className={CP_PRIMARY_BTN}
                            >
                              <Plus className="w-3.5 h-3.5" />
                              <span>Register CP Tag</span>
                            </button>
                          ) : undefined
                        }
                      />
                    </div>
                  ) : (
                    <table className="w-full border-collapse text-xs">
                      <thead className="sticky top-0 z-10 bg-slate-50/95 dark:bg-[#181920]/95 backdrop-blur-sm">
                        <tr>
                          <th
                            className={`px-3.5 py-2.5 text-center align-middle text-[11px] font-semibold text-slate-600 dark:text-zinc-300 whitespace-nowrap ${TABLE_CELL_BORDER}`}
                          >
                            Tag &amp; Buyer
                          </th>
                          <th
                            className={`hidden @[580px]:table-cell px-3 py-2.5 text-center align-middle text-[11px] font-semibold text-slate-600 dark:text-zinc-300 whitespace-nowrap ${TABLE_CELL_BORDER}`}
                          >
                            Developer &amp; Project
                          </th>
                          <th
                            className={`px-3 py-2.5 text-center align-middle text-[11px] font-semibold text-slate-600 dark:text-zinc-300 whitespace-nowrap ${TABLE_CELL_BORDER}`}
                          >
                            Validity
                          </th>
                          <th
                            className={`hidden @[760px]:table-cell px-3 py-2.5 text-center align-middle text-[11px] font-semibold text-slate-600 dark:text-zinc-300 whitespace-nowrap ${TABLE_CELL_BORDER}`}
                          >
                            Status
                          </th>
                          <th
                            className={`hidden @[880px]:table-cell px-3 py-2.5 text-center align-middle text-[11px] font-semibold text-slate-600 dark:text-zinc-300 whitespace-nowrap ${TABLE_CELL_BORDER}`}
                          >
                            Owner / Channel
                          </th>
                          <th
                            className={`px-3 py-2.5 text-center align-middle text-[11px] font-semibold text-slate-600 dark:text-zinc-300 whitespace-nowrap w-16 ${TABLE_CELL_BORDER}`}
                          >
                            Actions
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        {pagedCpTags.map((tag) => {
                          const eff = tag.effectiveStatus || tag.status;
                          const days = tag.daysRemaining ?? 0;
                          const isSelected =
                            rightPanel?.kind === 'tag-detail' && rightPanel.item._id === tag._id;
                          return (
                            <tr
                              key={tag._id}
                              onClick={() => setRightPanel({ kind: 'tag-detail', item: tag })}
                              className={`cursor-pointer transition-colors ${
                                isSelected
                                  ? 'bg-emerald-500/[0.06] dark:bg-emerald-500/[0.09]'
                                  : 'hover:bg-slate-50/90 dark:hover:bg-white/[0.03]'
                              }`}
                            >
                              <td
                                className={`px-3.5 py-2.5 text-left align-middle ${TABLE_CELL_BORDER}`}
                              >
                                <div className="font-semibold text-slate-900 dark:text-zinc-100 whitespace-normal break-words leading-snug">
                                  {tag.leadName}{' '}
                                  <span className="text-[11px] font-medium text-slate-500 dark:text-zinc-400 tabular-nums">
                                    ({tag.tagCode})
                                  </span>
                                </div>
                                <div className="text-[11px] text-slate-500 dark:text-zinc-400 tabular-nums mt-0.5">
                                  {tag.leadPhone}
                                </div>
                                <div className="@[580px]:hidden text-[11px] text-slate-600 dark:text-zinc-400 mt-0.5 whitespace-normal break-words">
                                  Builder: {tag.developerName} · {tag.projectName}
                                </div>
                                <div className="@[760px]:hidden text-[11px] text-slate-600 dark:text-zinc-400 mt-0.5">
                                  Status: {eff}
                                </div>
                              </td>
                              <td
                                className={`hidden @[580px]:table-cell px-3 py-2.5 text-center align-middle ${TABLE_CELL_BORDER}`}
                              >
                                <div className="font-medium text-slate-900 dark:text-zinc-100 whitespace-normal break-words">
                                  {tag.developerName}
                                </div>
                                <div className="text-[11px] text-slate-500 dark:text-zinc-400 whitespace-normal break-words">
                                  {tag.projectName}
                                </div>
                              </td>
                              <td
                                className={`px-3 py-2.5 text-center align-middle tabular-nums ${TABLE_CELL_BORDER}`}
                              >
                                <div className="font-semibold text-slate-900 dark:text-zinc-100">
                                  {eff === 'Converted'
                                    ? 'Locked'
                                    : days > 0
                                    ? `${days}d left`
                                    : 'Expired'}
                                </div>
                                <div className="text-[10.5px] text-slate-500 dark:text-zinc-400">
                                  {formatShortDate(tag.expiresAt)}
                                </div>
                              </td>
                              <td
                                className={`hidden @[760px]:table-cell px-3 py-2.5 text-center align-middle ${TABLE_CELL_BORDER}`}
                              >
                                <span
                                  className={`inline-flex px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                                    eff === 'Disputed'
                                      ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                                      : eff === 'Expiring Soon'
                                      ? 'bg-amber-500/15 text-amber-800 dark:text-amber-300'
                                      : eff === 'Expired'
                                      ? 'bg-slate-200 dark:bg-white/10 text-slate-600 dark:text-zinc-400'
                                      : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                                  }`}
                                >
                                  {eff}
                                </span>
                              </td>
                              <td
                                className={`hidden @[880px]:table-cell px-3 py-2.5 text-center align-middle ${TABLE_CELL_BORDER}`}
                              >
                                <div className="text-slate-800 dark:text-zinc-200 whitespace-normal break-words">
                                  {tag.subBrokerName || tag.assignedAgentName || 'Direct Desk'}
                                </div>
                                <div className="text-[10.5px] text-slate-500 dark:text-zinc-400">
                                  {tag.proofChannel}
                                </div>
                              </td>
                              <td
                                className={`px-3 py-2.5 text-center align-middle ${TABLE_CELL_BORDER}`}
                                onClick={(e) => e.stopPropagation()}
                              >
                                <button
                                  type="button"
                                  data-tahoe-tooltip="Inspect CP Tag"
                                  aria-label="Inspect CP Tag"
                                  onClick={() => setRightPanel({ kind: 'tag-detail', item: tag })}
                                  className="h-7 w-7 rounded-lg inline-flex items-center justify-center text-slate-600 dark:text-zinc-300 hover:bg-slate-100 dark:hover:bg-white/10 transition cursor-pointer"
                                >
                                  <ListChecks className="w-3.5 h-3.5" />
                                </button>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  )}
                </div>
              ) : partnerMode === 'subbrokers' ? (
                /* ── TAB 3A: SUB-BROKERS DIRECTORY ── */
                pagedSubBrokers.length === 0 ? (
                  <div className="p-8">
                    <ReEmptyState
                      icon={<Handshake className="w-6 h-6" />}
                      title="No sub-broker partners added yet"
                      description="Onboard co-broking agencies with RERA registration, PAN/GSTIN, TDS section, and default commission splits."
                      action={
                        <button
                          type="button"
                          onClick={() => setRightPanel({ kind: 'sb-add' })}
                          className={CP_PRIMARY_BTN}
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>Add Sub-Broker</span>
                        </button>
                      }
                    />
                  </div>
                ) : (
                  <div className="flex-1 overflow-y-auto overflow-x-hidden">
                    <table className="w-full border-collapse text-xs">
                      <thead className="sticky top-0 z-10 bg-slate-50/95 dark:bg-[#181920]/95 backdrop-blur-sm">
                        <tr>
                          <th
                            className={`px-3.5 py-2.5 text-center align-middle text-[11px] font-semibold text-slate-600 dark:text-zinc-300 whitespace-nowrap ${TABLE_CELL_BORDER}`}
                          >
                            Agency &amp; Contact
                          </th>
                          <th
                            className={`hidden @[620px]:table-cell px-3 py-2.5 text-center align-middle text-[11px] font-semibold text-slate-600 dark:text-zinc-300 whitespace-nowrap ${TABLE_CELL_BORDER}`}
                          >
                            RERA &amp; Compliance
                          </th>
                          <th
                            className={`px-3 py-2.5 text-center align-middle text-[11px] font-semibold text-slate-600 dark:text-zinc-300 whitespace-nowrap ${TABLE_CELL_BORDER}`}
                          >
                            Split &amp; TDS
                          </th>
                          <th
                            className={`hidden @[780px]:table-cell px-3 py-2.5 text-center align-middle text-[11px] font-semibold text-slate-600 dark:text-zinc-300 whitespace-nowrap ${TABLE_CELL_BORDER}`}
                          >
                            KYC Status
                          </th>
                          <th
                            className={`px-3 py-2.5 text-center align-middle text-[11px] font-semibold text-slate-600 dark:text-zinc-300 whitespace-nowrap w-16 ${TABLE_CELL_BORDER}`}
                          >
                            Actions
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        {pagedSubBrokers.map((sb) => {
                          const isSelected =
                            rightPanel?.kind === 'sb-edit' && rightPanel.item._id === sb._id;
                          return (
                            <tr
                              key={sb._id}
                              onClick={() => setRightPanel({ kind: 'sb-edit', item: sb })}
                              className={`cursor-pointer transition-colors ${
                                isSelected
                                  ? 'bg-emerald-500/[0.06] dark:bg-emerald-500/[0.09]'
                                  : 'hover:bg-slate-50/90 dark:hover:bg-white/[0.03]'
                              }`}
                            >
                              <td
                                className={`px-3.5 py-2.5 text-left align-middle ${TABLE_CELL_BORDER}`}
                              >
                                <div className="font-semibold text-slate-900 dark:text-zinc-100 whitespace-normal break-words leading-snug">
                                  {sb.agencyName}{' '}
                                  <span className="text-[11px] font-medium text-slate-500 dark:text-zinc-400 tabular-nums">
                                    ({sb.subBrokerCode})
                                  </span>
                                </div>
                                <div className="text-[11px] text-slate-500 dark:text-zinc-400 tabular-nums mt-0.5">
                                  {sb.contactPerson} · {sb.phone}
                                </div>
                                <div className="@[620px]:hidden text-[11px] text-slate-600 dark:text-zinc-400 mt-0.5">
                                  RERA: {sb.reraNumber || 'Not filed'}
                                </div>
                                <div className="@[780px]:hidden text-[11px] text-slate-600 dark:text-zinc-400 mt-0.5">
                                  KYC: {sb.kycStatus}
                                </div>
                              </td>
                              <td
                                className={`hidden @[620px]:table-cell px-3 py-2.5 text-center align-middle tabular-nums ${TABLE_CELL_BORDER}`}
                              >
                                <div className="text-slate-800 dark:text-zinc-200">
                                  {sb.reraNumber || '—'}
                                </div>
                                <div className="text-[10.5px] text-slate-500 dark:text-zinc-400">
                                  {sb.panNumber ? `PAN ${sb.panNumber}` : 'PAN pending'}
                                </div>
                              </td>
                              <td
                                className={`px-3 py-2.5 text-center align-middle tabular-nums ${TABLE_CELL_BORDER}`}
                              >
                                <div className="font-semibold text-slate-900 dark:text-zinc-100">
                                  {sb.defaultSplitPct}%
                                </div>
                                <div className="text-[10.5px] text-slate-500 dark:text-zinc-400">
                                  Sec {sb.tdsSection}
                                </div>
                              </td>
                              <td
                                className={`hidden @[780px]:table-cell px-3 py-2.5 text-center align-middle ${TABLE_CELL_BORDER}`}
                              >
                                <span
                                  className={`inline-flex px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                                    sb.kycStatus === 'Verified'
                                      ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                                      : sb.kycStatus === 'Suspended'
                                      ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                                      : 'bg-amber-500/15 text-amber-800 dark:text-amber-300'
                                  }`}
                                >
                                  {sb.kycStatus}
                                </span>
                              </td>
                              <td
                                className={`px-3 py-2.5 text-center align-middle ${TABLE_CELL_BORDER}`}
                                onClick={(e) => e.stopPropagation()}
                              >
                                <button
                                  type="button"
                                  data-tahoe-tooltip="Edit Sub-Broker"
                                  aria-label="Edit Sub-Broker"
                                  onClick={() => setRightPanel({ kind: 'sb-edit', item: sb })}
                                  className="h-7 w-7 rounded-lg inline-flex items-center justify-center text-slate-600 dark:text-zinc-300 hover:bg-slate-100 dark:hover:bg-white/10 transition cursor-pointer"
                                >
                                  <ListChecks className="w-3.5 h-3.5" />
                                </button>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )
              ) : (
                /* ── TAB 3B: DEVELOPERS DIRECTORY ── */
                pagedDevelopers.length === 0 ? (
                  <div className="p-8">
                    <ReEmptyState
                      icon={<Building2 className="w-6 h-6" />}
                      title="No developer partners found yet"
                      description="Developers automatically appear here once you add projects, mandates, or register a CP Tag with a builder."
                      action={
                        <button
                          type="button"
                          onClick={() => {
                            onChangeSection('cp_tags');
                            setRightPanel({ kind: 'tag-add' });
                          }}
                          className={CP_SECONDARY_BTN}
                        >
                          <ShieldCheck className="w-3.5 h-3.5" />
                          <span>Register a CP Tag</span>
                        </button>
                      }
                    />
                  </div>
                ) : (
                  <div className="flex-1 overflow-y-auto overflow-x-hidden">
                    <table className="w-full border-collapse text-xs">
                      <thead className="sticky top-0 z-10 bg-slate-50/95 dark:bg-[#181920]/95 backdrop-blur-sm">
                        <tr>
                          <th
                            className={`px-3.5 py-2.5 text-center align-middle text-[11px] font-semibold text-slate-600 dark:text-zinc-300 whitespace-nowrap ${TABLE_CELL_BORDER}`}
                          >
                            Developer &amp; Cities
                          </th>
                          <th
                            className={`hidden @[620px]:table-cell px-3 py-2.5 text-center align-middle text-[11px] font-semibold text-slate-600 dark:text-zinc-300 whitespace-nowrap ${TABLE_CELL_BORDER}`}
                          >
                            Projects / Mandates
                          </th>
                          <th
                            className={`px-3 py-2.5 text-center align-middle text-[11px] font-semibold text-slate-600 dark:text-zinc-300 whitespace-nowrap ${TABLE_CELL_BORDER}`}
                          >
                            Active CP Tags
                          </th>
                          <th
                            className={`hidden @[780px]:table-cell px-3 py-2.5 text-center align-middle text-[11px] font-semibold text-slate-600 dark:text-zinc-300 whitespace-nowrap ${TABLE_CELL_BORDER}`}
                          >
                            Avg Slab
                          </th>
                          <th
                            className={`px-3 py-2.5 text-center align-middle text-[11px] font-semibold text-slate-600 dark:text-zinc-300 whitespace-nowrap w-16 ${TABLE_CELL_BORDER}`}
                          >
                            Actions
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        {pagedDevelopers.map((dev) => {
                          const isSelected =
                            rightPanel?.kind === 'dev-detail' &&
                            rightPanel.item.developerName === dev.developerName;
                          return (
                            <tr
                              key={dev.developerName}
                              onClick={() => setRightPanel({ kind: 'dev-detail', item: dev })}
                              className={`cursor-pointer transition-colors ${
                                isSelected
                                  ? 'bg-emerald-500/[0.06] dark:bg-emerald-500/[0.09]'
                                  : 'hover:bg-slate-50/90 dark:hover:bg-white/[0.03]'
                              }`}
                            >
                              <td
                                className={`px-3.5 py-2.5 text-left align-middle ${TABLE_CELL_BORDER}`}
                              >
                                <div className="font-semibold text-slate-900 dark:text-zinc-100 whitespace-normal break-words leading-snug">
                                  {dev.developerName}
                                </div>
                                <div className="text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5 whitespace-normal break-words">
                                  {dev.cities.length > 0 ? dev.cities.join(', ') : 'India'}
                                  {dev.spocName ? ` · SPOC: ${dev.spocName}` : ''}
                                </div>
                                <div className="@[620px]:hidden text-[11px] text-slate-600 dark:text-zinc-400 mt-0.5 tabular-nums">
                                  Portfolio: {dev.projectCount} projects · {dev.mandateCount} mandates
                                </div>
                              </td>
                              <td
                                className={`hidden @[620px]:table-cell px-3 py-2.5 text-center align-middle tabular-nums ${TABLE_CELL_BORDER}`}
                              >
                                <div className="font-medium text-slate-800 dark:text-zinc-200">
                                  {dev.projectCount} projects
                                </div>
                                <div className="text-[10.5px] text-slate-500 dark:text-zinc-400">
                                  {dev.mandateCount} mandates
                                </div>
                              </td>
                              <td
                                className={`px-3 py-2.5 text-center align-middle tabular-nums ${TABLE_CELL_BORDER}`}
                              >
                                <div className="font-semibold text-slate-900 dark:text-zinc-100">
                                  {dev.activeTagsCount} active
                                </div>
                                {dev.disputedTagsCount > 0 && (
                                  <div className="text-[10.5px] font-semibold text-rose-600 dark:text-rose-400">
                                    {dev.disputedTagsCount} disputed
                                  </div>
                                )}
                              </td>
                              <td
                                className={`hidden @[780px]:table-cell px-3 py-2.5 text-center align-middle tabular-nums ${TABLE_CELL_BORDER}`}
                              >
                                {dev.avgCommissionPct > 0 ? `${dev.avgCommissionPct}%` : '—'}
                              </td>
                              <td
                                className={`px-3 py-2.5 text-center align-middle ${TABLE_CELL_BORDER}`}
                                onClick={(e) => e.stopPropagation()}
                              >
                                <button
                                  type="button"
                                  data-tahoe-tooltip="Inspect Developer"
                                  aria-label="Inspect Developer"
                                  onClick={() => setRightPanel({ kind: 'dev-detail', item: dev })}
                                  className="h-7 w-7 rounded-lg inline-flex items-center justify-center text-slate-600 dark:text-zinc-300 hover:bg-slate-100 dark:hover:bg-white/10 transition cursor-pointer"
                                >
                                  <ListChecks className="w-3.5 h-3.5" />
                                </button>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )
              )}
            </div>
          </div>

          {/* Right Split Inspector (Mandatory operational surface="slate") */}
          <BrokerSplitInspector
            isOpen={Boolean(rightPanel)}
            panelKey={inspectorPanelKey}
            onClose={() => setRightPanel(null)}
            ariaLabel="Clients 2.0 Inspector"
            size="standard"
            surface="slate"
            workspaceId="broker-os-workspace"
          >
            {rightPanel?.kind === 'req-add' && (
              <RequirementFormPanel
                leads={leads}
                onClose={() => setRightPanel(null)}
                onSaved={(created) => {
                  setRequirements((prev) => [created, ...prev]);
                  setRightPanel({ kind: 'req-detail', item: created });
                  void loadAllData();
                }}
                onNotify={onNotify}
              />
            )}
            {rightPanel?.kind === 'req-edit' && (
              <RequirementFormPanel
                initial={rightPanel.item}
                leads={leads}
                onClose={() => setRightPanel({ kind: 'req-detail', item: rightPanel.item })}
                onSaved={(updated) => {
                  setRequirements((prev) =>
                    prev.map((r) => (r._id === updated._id ? updated : r))
                  );
                  setRightPanel({ kind: 'req-detail', item: updated });
                  void loadAllData();
                }}
                onNotify={onNotify}
              />
            )}
            {rightPanel?.kind === 'req-detail' && (
              <RequirementDetailPanel
                requirement={rightPanel.item}
                onClose={() => setRightPanel(null)}
                onEdit={() => setRightPanel({ kind: 'req-edit', item: rightPanel.item })}
                onUpdated={(updated) => {
                  setRequirements((prev) =>
                    prev.map((r) => (r._id === updated._id ? updated : r))
                  );
                  setRightPanel({ kind: 'req-detail', item: updated });
                  void loadAllData();
                }}
                onDeleted={(deletedId) => {
                  setRequirements((prev) => prev.filter((r) => r._id !== deletedId));
                  setRightPanel(null);
                  void loadAllData();
                }}
                onNotify={onNotify}
              />
            )}
            {rightPanel?.kind === 'tag-add' && (
              <CpTagFormPanel
                leads={leads}
                developers={developers}
                subBrokers={subBrokers}
                onClose={() => setRightPanel(null)}
                onCreated={(created) => {
                  setCpTags((prev) => [created, ...prev]);
                  setRightPanel({ kind: 'tag-detail', item: created });
                  void loadAllData();
                }}
                onNotify={onNotify}
              />
            )}
            {rightPanel?.kind === 'tag-detail' && (
              <CpTagDetailPanel
                tag={rightPanel.item}
                onClose={() => setRightPanel(null)}
                onUpdated={(updated) => {
                  setCpTags((prev) => prev.map((t) => (t._id === updated._id ? updated : t)));
                  setRightPanel({ kind: 'tag-detail', item: updated });
                  void loadAllData();
                }}
                onDeleted={(deletedId) => {
                  setCpTags((prev) => prev.filter((t) => t._id !== deletedId));
                  setRightPanel(null);
                  void loadAllData();
                }}
                onNotify={onNotify}
              />
            )}
            {rightPanel?.kind === 'sb-add' && (
              <SubBrokerFormPanel
                onClose={() => setRightPanel(null)}
                onSaved={(created) => {
                  setSubBrokers((prev) => [created, ...prev]);
                  setRightPanel(null);
                  void loadAllData();
                }}
                onNotify={onNotify}
              />
            )}
            {rightPanel?.kind === 'sb-edit' && (
              <SubBrokerFormPanel
                initial={rightPanel.item}
                onClose={() => setRightPanel(null)}
                onSaved={(updated) => {
                  setSubBrokers((prev) =>
                    prev.map((s) => (s._id === updated._id ? updated : s))
                  );
                  setRightPanel(null);
                  void loadAllData();
                }}
                onDeleted={(deletedId) => {
                  setSubBrokers((prev) => prev.filter((s) => s._id !== deletedId));
                  setRightPanel(null);
                  void loadAllData();
                }}
                onNotify={onNotify}
              />
            )}
            {rightPanel?.kind === 'dev-detail' && (
              <DeveloperDetailPanel
                developer={rightPanel.item}
                onClose={() => setRightPanel(null)}
                onQuickRegisterTag={() => {
                  onChangeSection('cp_tags');
                  setRightPanel({ kind: 'tag-add' });
                }}
              />
            )}
          </BrokerSplitInspector>
        </div>
      </div>
    </MotionConfig>
  );
};
