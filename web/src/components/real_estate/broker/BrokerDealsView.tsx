'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { MotionConfig } from 'framer-motion';
import {
  Briefcase,
  CheckCircle2,
  Download,
  FileCheck2,
  IndianRupee,
  Landmark,
  LayoutGrid,
  ListChecks,
  PanelLeftClose,
  Plus,
  RefreshCw,
  ShieldCheck,
  Table as TableIcon
} from 'lucide-react';
import { apiClient } from '@/lib/api';
import {
  BrokerDealStage,
  DeveloperStaffMember,
  RealEstateDeal
} from '@/types/realEstate';
import {
  paginateSalonItems,
  useSalonDynamicPageSize
} from '@/components/salon/shared/SalonToolbarPrimitives';
import {
  ReEmptyState,
  ReToastBanner,
  useReToast
} from '../shared/RealEstatePrimitives';
import { exportSafeCsv, extractErrorMessage, formatCompactMoney, formatMoney } from '../shared/realEstateUtils';
import {
  BrokerAdaptiveFilterDrawer,
  BrokerFilterDisclosureSection,
  BrokerFiltersToggleButton,
  BrokerListPagination,
  BrokerToolbarBar,
  BrokerToolbarOverflowMenu,
  BrokerToolbarPrimaryButton,
  BrokerToolbarSearch,
  useBrokerFilterController
} from './BrokerFilterPrimitives';
import { BrokerLegalRoomView } from './BrokerLegalRoomView';
import {
  BrokerModuleActionHeader,
  useBrokerWidgetsVisibility
} from './BrokerOperationsInspectors';
import {
  BrokerCreateDealInspector,
  BrokerDeal360Inspector,
  normalizeClientDealStage
} from './BrokerPostBookingDrawer';
import {
  BrokerCrossfade,
  BrokerIconButton,
  BrokerKpiCard,
  BrokerKpiStrip,
  BrokerSegmentedControl,
  BrokerSplitInspector
} from './BrokerTahoePrimitives';

type DealsSubPage = 'pipeline' | 'list' | 'legal';

type DealInspectorMode =
  | { kind: 'deal_360'; deal: RealEstateDeal }
  | { kind: 'create_deal' }
  | null;

const PIPELINE_COLUMNS: { stage: BrokerDealStage; label: string; dotClass: string }[] = [
  { stage: 'Offer', label: 'Offer', dotClass: 'bg-sky-500' },
  { stage: 'Token', label: 'Token', dotClass: 'bg-amber-500' },
  { stage: 'Booking', label: 'Booking', dotClass: 'bg-indigo-500' },
  { stage: 'Loan & Legal', label: 'Loan & Legal', dotClass: 'bg-purple-500' },
  { stage: 'Registration', label: 'Registration', dotClass: 'bg-teal-500' },
  { stage: 'Closed', label: 'Closed', dotClass: 'bg-emerald-500' }
];

const STAGE_BADGE_CLASS: Record<BrokerDealStage, string> = {
  Offer: 'bg-sky-500/12 text-sky-700 dark:text-sky-300 border-sky-500/25',
  Token: 'bg-amber-500/12 text-amber-700 dark:text-amber-300 border-amber-500/25',
  Booking: 'bg-indigo-500/12 text-indigo-700 dark:text-indigo-300 border-indigo-500/25',
  'Loan & Legal': 'bg-purple-500/12 text-purple-700 dark:text-purple-300 border-purple-500/25',
  Registration: 'bg-teal-500/12 text-teal-700 dark:text-teal-300 border-teal-500/25',
  Closed: 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border-emerald-500/25',
  Dropped: 'bg-rose-500/12 text-rose-700 dark:text-rose-300 border-rose-500/25'
};

interface BrokerDealsViewProps {
  initialTab?: DealsSubPage;
  showKpiWidgets?: boolean;
}

export const BrokerDealsView: React.FC<BrokerDealsViewProps> = ({
  initialTab = 'pipeline',
  showKpiWidgets: controlledWidgets
}) => {
  const { toast, showToast, clearToast } = useReToast();
  const { visible: showKpiWidgets, toggle: toggleWidgets } =
    useBrokerWidgetsVisibility(controlledWidgets);

  const [subPage, setSubPage] = useState<DealsSubPage>(initialTab);
  const [deals, setDeals] = useState<RealEstateDeal[]>([]);
  const [kpis, setKpis] = useState({
    activePipelineValue: 0,
    dealsInTokenBooking: 0,
    pendingLoanLegal: 0,
    closedThisQuarter: 0
  });
  const [staffList, setStaffList] = useState<DeveloperStaffMember[]>([]);
  const [loading, setLoading] = useState(true);

  const [searchQuery, setSearchQuery] = useState('');
  const [stageFilter, setStageFilter] = useState<string>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [loanFilter, setLoanFilter] = useState<string>('all');
  const [legalFilter, setLegalFilter] = useState<string>('all');
  const [advisorFilter, setAdvisorFilter] = useState<string>('all');
  const [sortOrder, setSortOrder] = useState<'recent' | 'value_desc' | 'closing_soon'>('recent');
  const [page, setPage] = useState(1);

  const [openSections, setOpenSections] = useState({
    stage: true,
    category: false,
    loanLegal: false,
    advisor: false,
    sort: true
  });

  const [inspector, setInspector] = useState<DealInspectorMode>(null);

  const isInspectorOpen = inspector !== null;
  const filterController = useBrokerFilterController(
    'tharo_broker_deals_filters_open',
    true,
    isInspectorOpen,
    'broker-os-workspace'
  );

  const dynamicPageSize = useSalonDynamicPageSize({
    viewMode: 'table',
    isFilterRailDocked: filterController.isInlineDocked && subPage !== 'legal',
    isRightInspectorOpen: isInspectorOpen,
    hasKpiRow: showKpiWidgets,
    tableRowHeight: 68,
    gridCardHeight: 210,
    maxGridCols: 3
  });

  const fetchDeals = useCallback(
    async (showSpinner = true) => {
      try {
        if (showSpinner) setLoading(true);
        const [dealsRes, staffRes] = await Promise.all([
          apiClient<{
            success: boolean;
            deals: RealEstateDeal[];
            kpis?: typeof kpis;
          }>('/api/real-estate/broker/operations/deals'),
          apiClient<{ staff?: DeveloperStaffMember[] }>(
            '/api/real-estate/leads/staff?vertical=broker_os'
          ).catch(() => ({ staff: [] as DeveloperStaffMember[] }))
        ]);

        if (dealsRes?.deals) setDeals(dealsRes.deals);
        if (dealsRes?.kpis) setKpis(dealsRes.kpis);
        if (staffRes?.staff) setStaffList(staffRes.staff);
      } catch (err) {
        showToast(extractErrorMessage(err, 'Unable to load brokerage pipeline.'), 'error');
      } finally {
        setLoading(false);
      }
    },
    [showToast]
  );

  useEffect(() => {
    void Promise.resolve().then(() => fetchDeals(true));
  }, [fetchDeals]);

  useEffect(() => {
    const handleSync = () => {
      void fetchDeals(false);
    };
    window.addEventListener('tharo:broker_data_updated', handleSync);
    window.addEventListener('tharo:metadata_updated', handleSync);
    window.addEventListener('salon-data-updated', handleSync);
    return () => {
      window.removeEventListener('tharo:broker_data_updated', handleSync);
      window.removeEventListener('tharo:metadata_updated', handleSync);
      window.removeEventListener('salon-data-updated', handleSync);
    };
  }, [fetchDeals]);

  const advisorOptions = useMemo(() => {
    const names = new Set<string>();
    staffList.forEach((s) => names.add(s.name));
    deals.forEach((d) => {
      if (d.agentName) names.add(d.agentName);
    });
    return Array.from(names).sort();
  }, [staffList, deals]);

  const getKycCounts = useCallback((deal: RealEstateDeal) => {
    const docs = deal.kycDocuments || [];
    const cleared = docs.filter((d) => d.status === 'Verified' || d.status === 'N/A').length;
    const flagged = docs.some((d) => d.status === 'Issue Flagged');
    const summaryStatus =
      deal.legalClearanceSummary?.status ||
      (flagged ? 'Flagged' : docs.length > 0 && cleared === docs.length ? 'Cleared' : 'Incomplete');
    return { total: docs.length, cleared, summaryStatus };
  }, []);

  const filteredDeals = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = deals
      .map((d) => ({
        ...d,
        pipelineStage: normalizeClientDealStage(d.pipelineStage || d.stage)
      }))
      .filter((d) => {
        if (stageFilter === 'token_booking') {
          if (d.pipelineStage !== 'Token' && d.pipelineStage !== 'Booking') return false;
        } else if (stageFilter !== 'all' && d.pipelineStage !== stageFilter) {
          return false;
        }
        if (categoryFilter !== 'all' && (d.dealCategory || 'Primary Developer') !== categoryFilter) {
          return false;
        }
        if (advisorFilter !== 'all' && d.agentName !== advisorFilter) {
          return false;
        }
        if (loanFilter !== 'all') {
          const funding = d.homeLoan?.fundingMode || (d.homeLoan?.required === false ? 'Self-Funded' : 'Home Loan');
          const loanSt = d.homeLoan?.status || d.homeLoan?.stage || 'Not Started';
          if (loanFilter === 'Self-Funded') {
            if (funding !== 'Self-Funded') return false;
          } else if (loanSt !== loanFilter) {
            return false;
          }
        }
        if (legalFilter !== 'all') {
          if (getKycCounts(d).summaryStatus !== legalFilter) return false;
        }
        if (q) {
          const hay = `${d.dealNumber} ${d.clientName} ${d.clientPhone} ${d.propertyOrUnitTitle} ${d.agentName} ${d.pipelineStage}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      });

    list.sort((a, b) => {
      if (sortOrder === 'value_desc') return (b.dealValue || 0) - (a.dealValue || 0);
      if (sortOrder === 'closing_soon') {
        const at = a.expectedCloseDate ? new Date(a.expectedCloseDate).getTime() : Number.MAX_SAFE_INTEGER;
        const bt = b.expectedCloseDate ? new Date(b.expectedCloseDate).getTime() : Number.MAX_SAFE_INTEGER;
        return at - bt;
      }
      return (
        new Date(b.updatedAt || b.createdAt).getTime() -
        new Date(a.updatedAt || a.createdAt).getTime()
      );
    });

    return list;
  }, [
    deals,
    searchQuery,
    stageFilter,
    categoryFilter,
    loanFilter,
    legalFilter,
    advisorFilter,
    sortOrder,
    getKycCounts
  ]);

  const paginatedDeals = useMemo(
    () => paginateSalonItems(filteredDeals, page, dynamicPageSize).pagedItems,
    [filteredDeals, page, dynamicPageSize]
  );

  const droppedDeals = useMemo(
    () => filteredDeals.filter((d) => d.pipelineStage === 'Dropped'),
    [filteredDeals]
  );

  const activeFilterCount =
    (stageFilter !== 'all' ? 1 : 0) +
    (categoryFilter !== 'all' ? 1 : 0) +
    (loanFilter !== 'all' ? 1 : 0) +
    (legalFilter !== 'all' ? 1 : 0) +
    (advisorFilter !== 'all' ? 1 : 0);

  const resetFilters = () => {
    setStageFilter('all');
    setCategoryFilter('all');
    setLoanFilter('all');
    setLegalFilter('all');
    setAdvisorFilter('all');
    setSearchQuery('');
    setPage(1);
  };

  const handleExportCsv = () => {
    const headers = [
      'Deal Number',
      'Stage',
      'Category',
      'Buyer',
      'Phone',
      'Property',
      'Agreement Value (INR)',
      'Brokerage (%)',
      'Gross Brokerage (INR)',
      'Token (INR)',
      'Home Loan Status',
      'BBA Status',
      'Advisor'
    ];
    const rows = filteredDeals.map((d) => [
      d.dealNumber,
      d.pipelineStage || d.stage,
      d.dealCategory || 'Primary Developer',
      d.clientName,
      d.clientPhone,
      d.propertyOrUnitTitle,
      d.dealValue,
      d.commissionPercentage || 2,
      d.grossCommission,
      d.tokenAndBooking?.tokenAmount ?? d.tokenAmount ?? 0,
      d.homeLoan?.status || d.homeLoan?.stage || 'Not Started',
      d.bbaStatus || 'Pending',
      d.agentName
    ]);
    exportSafeCsv('cp-deals-pipeline.csv', headers, rows);
    showToast(`Exported ${rows.length} deals to CSV.`);
  };

  const handleDealUpdated = (updated?: RealEstateDeal) => {
    if (updated) {
      setDeals((prev) => prev.map((d) => (d._id === updated._id ? updated : d)));
      if (inspector?.kind === 'deal_360' && inspector.deal._id === updated._id) {
        setInspector({ kind: 'deal_360', deal: updated });
      }
    }
    void fetchDeals(false);
  };

  const inspectorPanelKey =
    inspector?.kind === 'deal_360'
      ? `deal-${inspector.deal._id}`
      : inspector?.kind === 'create_deal'
      ? 'create-deal'
      : 'closed';

  return (
    <MotionConfig reducedMotion="user">
      <div className="flex-1 flex flex-col min-h-0 overflow-hidden">
        <BrokerModuleActionHeader
          title="Deals & Legal 360°"
          showKpiWidgets={showKpiWidgets}
          onToggleKpiWidgets={toggleWidgets}
        />

        <div className="flex-1 min-h-0 min-w-0 overflow-y-auto overflow-x-hidden lg:overflow-hidden lg:flex lg:flex-col px-3 sm:px-5 pt-2.5 sm:pt-3 pb-3 sm:pb-4 space-y-3 lg:space-y-0 scrollbar-none @container">
          <ReToastBanner toast={toast} onClose={clearToast} />

          <BrokerKpiStrip visible={showKpiWidgets} columns={4}>
            <BrokerKpiCard
              label="Active Pipeline Value"
              value={formatCompactMoney(kpis.activePipelineValue, 'INR')}
              subtext="Live deals pre-closure"
              icon={<IndianRupee className="w-4 h-4 text-teal-700 dark:text-teal-300" />}
              onClick={() => {
                setStageFilter('all');
                setSubPage('pipeline');
                setPage(1);
              }}
              isActive={stageFilter === 'all' && subPage === 'pipeline'}
            />
            <BrokerKpiCard
              label="Deals in Token / Booking"
              value={kpis.dealsInTokenBooking}
              subtext="Unit blocked & allotment due"
              valueClassName="text-amber-600 dark:text-amber-400"
              icon={<Briefcase className="w-4 h-4 text-amber-600 dark:text-amber-400" />}
              onClick={() => {
                setStageFilter('token_booking');
                setSubPage('list');
                setPage(1);
              }}
              isActive={stageFilter === 'token_booking'}
            />
            <BrokerKpiCard
              label="Pending Loan / Legal"
              value={kpis.pendingLoanLegal}
              subtext="DSA sanction & BBA audit"
              valueClassName="text-purple-700 dark:text-purple-300"
              icon={<Landmark className="w-4 h-4 text-purple-600 dark:text-purple-400" />}
              onClick={() => {
                setStageFilter('Loan & Legal');
                setSubPage('list');
                setPage(1);
              }}
              isActive={stageFilter === 'Loan & Legal'}
            />
            <BrokerKpiCard
              label="Closed / Registered"
              value={kpis.closedThisQuarter}
              subtext="Sub-registrar completed"
              valueClassName="text-emerald-600 dark:text-emerald-400"
              icon={<CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />}
              onClick={() => {
                setStageFilter('Closed');
                setSubPage('list');
                setPage(1);
              }}
              isActive={stageFilter === 'Closed'}
            />
          </BrokerKpiStrip>

          <div className="relative flex items-start lg:items-stretch lg:flex-1 lg:min-h-0 lg:overflow-hidden w-full min-w-0">
            {subPage !== 'legal' && (
              <BrokerAdaptiveFilterDrawer
                mode={filterController.mode}
                isDockedOpen={filterController.isDockedOpen}
                isOverlayOpen={filterController.isOverlayOpen}
                onCloseOverlay={filterController.closeOverlay}
                ariaLabel="Deals Pipeline Filters"
              >
                <div className="flex flex-col h-full min-h-0 overflow-hidden">
                  <div className="p-3 pb-2 shrink-0 flex items-center justify-between gap-2">
                    <h3 className="text-[13.5px] font-semibold tracking-tight text-slate-900 dark:text-white">
                      Filters
                    </h3>
                    <div className="flex items-center gap-1 shrink-0">
                      {(activeFilterCount > 0 || searchQuery.trim() !== '') && (
                        <button
                          type="button"
                          onClick={resetFilters}
                          className="text-[11px] font-medium text-teal-700 dark:text-teal-300 hover:underline px-1.5 py-0.5 rounded-lg cursor-pointer"
                        >
                          Reset
                        </button>
                      )}
                      {filterController.mode !== 'overlay' && (
                        <button
                          type="button"
                          onClick={filterController.toggleFilters}
                          aria-label="Collapse filters"
                          data-tahoe-tooltip="Collapse Filters"
                          className="w-7 h-7 rounded-lg inline-flex items-center justify-center text-slate-500 hover:text-slate-800 dark:text-zinc-400 dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
                        >
                          <PanelLeftClose className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-3 pb-3 space-y-2.5 scrollbar-none">
                    <BrokerFilterDisclosureSection
                      title="Pipeline Stage"
                      isOpen={openSections.stage}
                      onToggle={() => setOpenSections((p) => ({ ...p, stage: !p.stage }))}
                      summary={stageFilter !== 'all' ? stageFilter : undefined}
                    >
                      {[
                        { value: 'all', label: 'All Stages' },
                        { value: 'Offer', label: 'Offer' },
                        { value: 'Token', label: 'Token' },
                        { value: 'Booking', label: 'Booking' },
                        { value: 'Loan & Legal', label: 'Loan & Legal' },
                        { value: 'Registration', label: 'Registration' },
                        { value: 'Closed', label: 'Closed' },
                        { value: 'Dropped', label: 'Dropped' }
                      ].map((opt) => (
                        <button
                          key={opt.value}
                          type="button"
                          onClick={() => {
                            setStageFilter(opt.value);
                            setPage(1);
                          }}
                          className={`w-full min-h-[30px] px-2.5 py-1.5 rounded-xl text-left text-[12px] transition cursor-pointer ${
                            stageFilter === opt.value
                              ? 'bg-white/88 dark:bg-white/[0.11] text-[#0f766e] dark:text-teal-300 font-semibold shadow-2xs'
                              : 'text-slate-700 dark:text-zinc-300 hover:bg-white/55 dark:hover:bg-white/[0.06]'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </BrokerFilterDisclosureSection>

                    <BrokerFilterDisclosureSection
                      title="Deal Category"
                      isOpen={openSections.category}
                      onToggle={() => setOpenSections((p) => ({ ...p, category: !p.category }))}
                      summary={categoryFilter !== 'all' ? categoryFilter : undefined}
                    >
                      {[
                        'all',
                        'Primary Developer',
                        'Resale',
                        'Exclusive Mandate',
                        'Commercial',
                        'Land/Plot'
                      ].map((cat) => (
                        <button
                          key={cat}
                          type="button"
                          onClick={() => {
                            setCategoryFilter(cat);
                            setPage(1);
                          }}
                          className={`w-full min-h-[30px] px-2.5 py-1.5 rounded-xl text-left text-[12px] transition cursor-pointer ${
                            categoryFilter === cat
                              ? 'bg-white/88 dark:bg-white/[0.11] text-[#0f766e] dark:text-teal-300 font-semibold shadow-2xs'
                              : 'text-slate-700 dark:text-zinc-300 hover:bg-white/55 dark:hover:bg-white/[0.06]'
                          }`}
                        >
                          {cat === 'all' ? 'All Categories' : cat}
                        </button>
                      ))}
                    </BrokerFilterDisclosureSection>

                    <BrokerFilterDisclosureSection
                      title="Home Loan & Legal"
                      isOpen={openSections.loanLegal}
                      onToggle={() => setOpenSections((p) => ({ ...p, loanLegal: !p.loanLegal }))}
                      summary={
                        loanFilter !== 'all' || legalFilter !== 'all' ? 'Filtered' : undefined
                      }
                    >
                      <div className="space-y-1">
                        <div className="px-1 text-[10.5px] font-semibold uppercase tracking-wider text-slate-400">
                          Loan Status
                        </div>
                        {['all', 'Self-Funded', 'Not Started', 'Applied', 'Sanctioned', 'Disbursed'].map(
                          (st) => (
                            <button
                              key={st}
                              type="button"
                              onClick={() => {
                                setLoanFilter(st);
                                setPage(1);
                              }}
                              className={`w-full min-h-[28px] px-2.5 py-1 rounded-xl text-left text-[11.5px] transition cursor-pointer ${
                                loanFilter === st
                                  ? 'bg-white/88 dark:bg-white/[0.11] text-[#0f766e] dark:text-teal-300 font-semibold shadow-2xs'
                                  : 'text-slate-700 dark:text-zinc-300 hover:bg-white/55 dark:hover:bg-white/[0.06]'
                              }`}
                            >
                              {st === 'all' ? 'Any Loan Status' : st}
                            </button>
                          )
                        )}
                      </div>
                      <div className="space-y-1 pt-2 border-t border-slate-200/60 dark:border-white/10">
                        <div className="px-1 text-[10.5px] font-semibold uppercase tracking-wider text-slate-400">
                          KYC Audit
                        </div>
                        {['all', 'Cleared', 'Incomplete', 'Flagged'].map((st) => (
                          <button
                            key={st}
                            type="button"
                            onClick={() => {
                              setLegalFilter(st);
                              setPage(1);
                            }}
                            className={`w-full min-h-[28px] px-2.5 py-1 rounded-xl text-left text-[11.5px] transition cursor-pointer ${
                              legalFilter === st
                                ? 'bg-white/88 dark:bg-white/[0.11] text-[#0f766e] dark:text-teal-300 font-semibold shadow-2xs'
                                : 'text-slate-700 dark:text-zinc-300 hover:bg-white/55 dark:hover:bg-white/[0.06]'
                            }`}
                          >
                            {st === 'all' ? 'Any KYC Status' : st}
                          </button>
                        ))}
                      </div>
                    </BrokerFilterDisclosureSection>

                    <BrokerFilterDisclosureSection
                      title="Advisor"
                      isOpen={openSections.advisor}
                      onToggle={() => setOpenSections((p) => ({ ...p, advisor: !p.advisor }))}
                      summary={advisorFilter !== 'all' ? advisorFilter : undefined}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setAdvisorFilter('all');
                          setPage(1);
                        }}
                        className={`w-full min-h-[30px] px-2.5 py-1.5 rounded-xl text-left text-[12px] transition cursor-pointer ${
                          advisorFilter === 'all'
                            ? 'bg-white/88 dark:bg-white/[0.11] text-[#0f766e] dark:text-teal-300 font-semibold shadow-2xs'
                            : 'text-slate-700 dark:text-zinc-300 hover:bg-white/55 dark:hover:bg-white/[0.06]'
                        }`}
                      >
                        All Advisors
                      </button>
                      {advisorOptions.map((name) => (
                        <button
                          key={name}
                          type="button"
                          onClick={() => {
                            setAdvisorFilter(name);
                            setPage(1);
                          }}
                          className={`w-full min-h-[30px] px-2.5 py-1.5 rounded-xl text-left text-[12px] whitespace-normal break-words transition cursor-pointer ${
                            advisorFilter === name
                              ? 'bg-white/88 dark:bg-white/[0.11] text-[#0f766e] dark:text-teal-300 font-semibold shadow-2xs'
                              : 'text-slate-700 dark:text-zinc-300 hover:bg-white/55 dark:hover:bg-white/[0.06]'
                          }`}
                        >
                          {name}
                        </button>
                      ))}
                    </BrokerFilterDisclosureSection>

                    <BrokerFilterDisclosureSection
                      title="Sort"
                      isOpen={openSections.sort}
                      onToggle={() => setOpenSections((p) => ({ ...p, sort: !p.sort }))}
                      summary={
                        sortOrder === 'value_desc'
                          ? 'Highest Value'
                          : sortOrder === 'closing_soon'
                          ? 'Closing Soon'
                          : 'Recent Activity'
                      }
                    >
                      {(
                        [
                          { value: 'recent', label: 'Updated Recently' },
                          { value: 'value_desc', label: 'Highest Deal Value' },
                          { value: 'closing_soon', label: 'Closing Soonest' }
                        ] as const
                      ).map((opt) => (
                        <button
                          key={opt.value}
                          type="button"
                          onClick={() => setSortOrder(opt.value)}
                          className={`w-full min-h-[30px] px-2.5 py-1.5 rounded-xl text-left text-[12px] transition cursor-pointer ${
                            sortOrder === opt.value
                              ? 'bg-white/88 dark:bg-white/[0.11] text-[#0f766e] dark:text-teal-300 font-semibold shadow-2xs'
                              : 'text-slate-700 dark:text-zinc-300 hover:bg-white/55 dark:hover:bg-white/[0.06]'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </BrokerFilterDisclosureSection>
                  </div>
                </div>
              </BrokerAdaptiveFilterDrawer>
            )}

            <div className="flex-1 min-w-0 w-full @container space-y-3 lg:space-y-0 lg:flex lg:flex-col lg:min-h-0 lg:overflow-hidden lg:gap-3">
              <BrokerToolbarBar nowrap compactThreshold={860} className="shrink-0">
                <div className="flex items-center gap-2 min-w-0 flex-1 overflow-hidden">
                  {subPage !== 'legal' && !filterController.isInlineDocked && (
                    <BrokerFiltersToggleButton
                      isOpen={filterController.isFilterVisible}
                      activeCount={activeFilterCount}
                      onClick={filterController.toggleFilters}
                    />
                  )}
                  <BrokerSegmentedControl<DealsSubPage>
                    layoutId="broker-deals-subpage"
                    ariaLabel="Deals and legal sections"
                    equalWidth={false}
                    value={subPage}
                    onChange={(next) => {
                      setSubPage(next);
                      if (next === 'legal') {
                        setInspector(null);
                      }
                      setPage(1);
                    }}
                    options={[
                      {
                        value: 'pipeline',
                        label: 'Pipeline',
                        icon: <LayoutGrid className="w-3.5 h-3.5" />
                      },
                      {
                        value: 'list',
                        label: 'All Deals',
                        icon: <TableIcon className="w-3.5 h-3.5" />
                      },
                      {
                        value: 'legal',
                        label: 'Legal & KYC Vault',
                        icon: <ShieldCheck className="w-3.5 h-3.5" />
                      }
                    ]}
                  />
                  {subPage !== 'legal' && (
                    <BrokerToolbarSearch
                      value={searchQuery}
                      onChange={(val) => {
                        setSearchQuery(val);
                        setPage(1);
                      }}
                      placeholder="Search deal #, buyer or project"
                      compact={filterController.isSearchCompact}
                    />
                  )}
                </div>

                <div className="flex items-center gap-2 shrink-0 ml-auto">
                  {subPage === 'list' && (
                    <BrokerListPagination
                      page={page}
                      totalItems={filteredDeals.length}
                      pageSize={dynamicPageSize}
                      onPageChange={setPage}
                    />
                  )}

                  {subPage !== 'legal' && (
                    <BrokerToolbarOverflowMenu
                      items={[
                        {
                          id: 'refresh-deals',
                          label: 'Refresh Pipeline',
                          icon: <RefreshCw className="w-3.5 h-3.5" />,
                          onClick: () => void fetchDeals(true)
                        },
                        {
                          id: 'export-deals',
                          label: 'Export Deals CSV',
                          icon: <Download className="w-3.5 h-3.5" />,
                          onClick: handleExportCsv
                        }
                      ]}
                    />
                  )}

                  {inspector?.kind !== 'create_deal' && (
                    <BrokerToolbarPrimaryButton
                      icon={<Plus className="w-3.5 h-3.5" />}
                      label="New Deal"
                      mobileLabel="Deal"
                      onClick={() => setInspector({ kind: 'create_deal' })}
                    />
                  )}
                </div>
              </BrokerToolbarBar>

              <div className="flex-1 min-h-0 flex flex-col rounded-2xl border border-slate-200/80 dark:border-white/10 bg-white/85 dark:bg-[#14151a]/90 backdrop-blur-xl shadow-2xs overflow-hidden">
                <BrokerCrossfade viewKey={subPage} className="flex-1 min-h-0 flex flex-col">
                  {loading && subPage !== 'legal' ? (
                    <div className="p-4 grid grid-cols-1 md:grid-cols-3 gap-3.5">
                      {[1, 2, 3, 4, 5, 6].map((n) => (
                        <div
                          key={n}
                          className="h-36 rounded-2xl border border-slate-200/70 dark:border-white/10 bg-slate-100/70 dark:bg-white/[0.04] animate-pulse"
                        />
                      ))}
                    </div>
                  ) : subPage === 'legal' ? (
                    <BrokerLegalRoomView embedded />
                  ) : filteredDeals.length === 0 ? (
                    <div className="flex-1 flex items-center justify-center p-6">
                      <ReEmptyState
                        icon={<Briefcase className="w-5 h-5" />}
                        title="No matching brokerage deals"
                        description="Create a new offer or convert a qualified Site Visit into your Offer -> Token -> Registration pipeline."
                        action={
                          <button
                            type="button"
                            onClick={() => setInspector({ kind: 'create_deal' })}
                            className="h-8 px-3 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold cursor-pointer"
                          >
                            + Create Deal
                          </button>
                        }
                      />
                    </div>
                  ) : subPage === 'pipeline' ? (
                    <div className="flex-1 min-h-0 overflow-x-auto overflow-y-hidden p-3.5 flex flex-col gap-3">
                      <div className="flex-1 min-h-0 flex gap-3 items-stretch">
                        {PIPELINE_COLUMNS.map((col) => {
                          const colDeals = filteredDeals.filter(
                            (d) => d.pipelineStage === col.stage
                          );
                          const colVolume = colDeals.reduce(
                            (s, d) => s + (d.dealValue || 0),
                            0
                          );
                          return (
                            <div
                              key={col.stage}
                              className="w-[272px] shrink-0 flex flex-col min-h-0 rounded-2xl bg-slate-50/90 dark:bg-white/[0.03] border border-slate-200/75 dark:border-white/10"
                            >
                              <div className="px-3 py-2.5 border-b border-slate-200/70 dark:border-white/10 flex items-center justify-between gap-2 shrink-0">
                                <div className="flex items-center gap-2 min-w-0">
                                  <span
                                    className={`w-2 h-2 rounded-full shrink-0 ${col.dotClass}`}
                                  />
                                  <span className="text-xs font-semibold text-slate-900 dark:text-white whitespace-nowrap">
                                    {col.label}
                                  </span>
                                </div>
                                <div className="flex items-center gap-1.5 text-[11px] tabular-nums text-slate-500 dark:text-zinc-400 shrink-0">
                                  <span>{formatCompactMoney(colVolume, 'INR')}</span>
                                  <span className="px-1.5 py-0.5 rounded-md bg-white dark:bg-white/10 text-slate-800 dark:text-zinc-200 font-semibold">
                                    {colDeals.length}
                                  </span>
                                </div>
                              </div>

                              <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-2 space-y-2 scrollbar-none">
                                {colDeals.length === 0 ? (
                                  <div className="py-8 px-3 text-center text-[11.5px] text-slate-400 dark:text-zinc-500">
                                    No deals in {col.label}
                                  </div>
                                ) : (
                                  colDeals.map((deal) => {
                                    const kyc = getKycCounts(deal);
                                    const isSelected =
                                      inspector?.kind === 'deal_360' &&
                                      inspector.deal._id === deal._id;
                                    const loanBadge =
                                      deal.homeLoan?.fundingMode === 'Self-Funded'
                                        ? 'Self-Funded'
                                        : deal.homeLoan?.status || deal.homeLoan?.stage || 'Loan Pending';
                                    return (
                                      <div
                                        key={deal._id}
                                        onClick={() => setInspector({ kind: 'deal_360', deal })}
                                        className={`p-3 rounded-xl border bg-white dark:bg-[#1a1c22] shadow-2xs transition cursor-pointer space-y-2 ${
                                          isSelected
                                            ? 'border-teal-600/60 ring-2 ring-teal-500/20'
                                            : 'border-slate-200/80 dark:border-white/10 hover:border-slate-300 dark:hover:border-white/25'
                                        }`}
                                      >
                                        <div className="flex items-center justify-between gap-1.5">
                                          <span className="text-[10.5px] font-semibold text-teal-700 dark:text-teal-300 tabular-nums">
                                            {deal.dealNumber}
                                          </span>
                                          <span className="text-[10.5px] text-slate-500 dark:text-zinc-400">
                                            {deal.dealCategory || 'Primary Developer'}
                                          </span>
                                        </div>

                                        <div className="text-[13px] font-semibold text-slate-900 dark:text-white whitespace-normal break-words leading-snug">
                                          {deal.propertyOrUnitTitle}
                                        </div>

                                        <div className="text-[11.5px] text-slate-600 dark:text-zinc-400 whitespace-normal break-words">
                                          {deal.clientName} · {deal.agentName}
                                        </div>

                                        <div className="flex items-baseline justify-between gap-2 pt-0.5 tabular-nums">
                                          <span className="text-sm font-bold text-slate-900 dark:text-white">
                                            {formatCompactMoney(deal.dealValue, 'INR')}
                                          </span>
                                          <span className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                                            Fee {formatCompactMoney(deal.grossCommission, 'INR')}
                                          </span>
                                        </div>

                                        <div className="flex flex-wrap items-center justify-between gap-1.5 pt-1.5 border-t border-slate-100 dark:border-white/10">
                                          <div className="flex flex-wrap items-center gap-1 text-[10.5px] tabular-nums">
                                            <span className="px-1.5 py-0.5 rounded-md bg-slate-100 dark:bg-white/[0.08] text-slate-700 dark:text-zinc-300">
                                              {loanBadge}
                                            </span>
                                            <span className="px-1.5 py-0.5 rounded-md bg-slate-100 dark:bg-white/[0.08] text-slate-700 dark:text-zinc-300">
                                              KYC {kyc.cleared}/{kyc.total}
                                            </span>
                                          </div>
                                          <div onClick={(e) => e.stopPropagation()}>
                                            <BrokerIconButton
                                              label="Inspect Deal 360"
                                              onClick={() =>
                                                setInspector({ kind: 'deal_360', deal })
                                              }
                                            >
                                              <ListChecks className="w-3.5 h-3.5" />
                                            </BrokerIconButton>
                                          </div>
                                        </div>
                                      </div>
                                    );
                                  })
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>

                      {droppedDeals.length > 0 && (
                        <div className="shrink-0 flex items-center justify-between px-3 py-1.5 rounded-xl bg-rose-500/8 border border-rose-500/20 text-xs text-rose-700 dark:text-rose-300">
                          <span className="tabular-nums">
                            {droppedDeals.length} dropped deal{droppedDeals.length > 1 ? 's' : ''} hidden from active Kanban lanes
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              setStageFilter('Dropped');
                              setSubPage('list');
                              setPage(1);
                            }}
                            className="font-semibold hover:underline cursor-pointer"
                          >
                            Review Dropped
                          </button>
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden">
                      <table
                        data-tahoe-grid-table="true"
                        className="w-full text-xs border-collapse"
                      >
                        <thead className="sticky top-0 z-10 bg-slate-50/95 dark:bg-[#191b22]/95 backdrop-blur-md text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-zinc-400">
                          <tr>
                            <th className="py-2.5 px-3 text-center">Property &amp; Deal #</th>
                            <th className="hidden @[560px]:table-cell py-2.5 px-3 text-center">
                              Buyer &amp; Advisor
                            </th>
                            <th className="hidden @[720px]:table-cell py-2.5 px-3 text-center">
                              Value &amp; Brokerage
                            </th>
                            <th className="hidden @[860px]:table-cell py-2.5 px-3 text-center">
                              Loan &amp; KYC
                            </th>
                            <th className="hidden @[480px]:table-cell py-2.5 px-3 text-center">
                              Stage
                            </th>
                            <th className="py-2.5 px-3 text-center">Actions</th>
                          </tr>
                        </thead>
                        <tbody>
                          {paginatedDeals.map((deal) => {
                            const stage = normalizeClientDealStage(
                              deal.pipelineStage || deal.stage
                            );
                            const kyc = getKycCounts(deal);
                            const isSelected =
                              inspector?.kind === 'deal_360' &&
                              inspector.deal._id === deal._id;
                            const loanLabel =
                              deal.homeLoan?.fundingMode === 'Self-Funded'
                                ? 'Self-Funded'
                                : deal.homeLoan?.status || deal.homeLoan?.stage || 'Not Started';

                            return (
                              <tr
                                key={deal._id}
                                onClick={() => setInspector({ kind: 'deal_360', deal })}
                                className={`cursor-pointer transition ${
                                  isSelected
                                    ? 'bg-teal-500/[0.08] dark:bg-teal-500/[0.12]'
                                    : 'hover:bg-slate-50/80 dark:hover:bg-white/[0.04]'
                                }`}
                              >
                                <td className="py-2.5 px-3 text-left align-middle">
                                  <div className="font-semibold text-slate-900 dark:text-white whitespace-normal break-words leading-snug">
                                    {deal.propertyOrUnitTitle}
                                  </div>
                                  <div className="text-[11px] text-slate-500 dark:text-zinc-400 tabular-nums mt-0.5">
                                    {deal.dealNumber} · {deal.dealCategory || 'Primary Developer'}
                                  </div>
                                  <div className="@[720px]:hidden mt-1 space-y-0.5 text-[11px] text-slate-600 dark:text-zinc-300 tabular-nums">
                                    <div className="@[560px]:hidden">
                                      Buyer: {deal.clientName} ({deal.clientPhone})
                                    </div>
                                    <div>
                                      Value: {formatCompactMoney(deal.dealValue, 'INR')} · Fee:{' '}
                                      {formatCompactMoney(deal.grossCommission, 'INR')}
                                    </div>
                                    <div className="@[480px]:hidden">Stage: {stage}</div>
                                  </div>
                                </td>

                                <td className="hidden @[560px]:table-cell py-2.5 px-3 text-center align-middle">
                                  <div className="font-medium text-slate-900 dark:text-zinc-100 whitespace-normal break-words">
                                    {deal.clientName}
                                  </div>
                                  <div className="text-[11px] text-slate-500 dark:text-zinc-400 tabular-nums">
                                    {deal.clientPhone} · {deal.agentName}
                                  </div>
                                </td>

                                <td className="hidden @[720px]:table-cell py-2.5 px-3 text-center align-middle tabular-nums">
                                  <div className="font-semibold text-slate-900 dark:text-white">
                                    {formatMoney(deal.dealValue, 'INR')}
                                  </div>
                                  <div className="text-[11px] text-emerald-700 dark:text-emerald-300">
                                    Brokerage: {formatCompactMoney(deal.grossCommission, 'INR')} (
                                    {deal.commissionPercentage || 2}%)
                                  </div>
                                </td>

                                <td className="hidden @[860px]:table-cell py-2.5 px-3 text-center align-middle tabular-nums">
                                  <div className="text-slate-800 dark:text-zinc-200 font-medium">
                                    {loanLabel}
                                  </div>
                                  <div className="text-[11px] text-slate-500 dark:text-zinc-400 inline-flex items-center gap-1 justify-center">
                                    <FileCheck2 className="w-3 h-3" />
                                    <span>
                                      KYC {kyc.cleared}/{kyc.total} ({kyc.summaryStatus})
                                    </span>
                                  </div>
                                </td>

                                <td className="hidden @[480px]:table-cell py-2.5 px-3 text-center align-middle">
                                  <span
                                    className={`inline-block px-2 py-0.5 rounded-md border text-[11px] font-semibold ${
                                      STAGE_BADGE_CLASS[stage] || STAGE_BADGE_CLASS.Offer
                                    }`}
                                  >
                                    {stage}
                                  </span>
                                </td>

                                <td
                                  className="py-2.5 px-3 text-center align-middle"
                                  onClick={(e) => e.stopPropagation()}
                                >
                                  <div className="inline-flex flex-nowrap items-center justify-center gap-1">
                                    <BrokerIconButton
                                      label="Inspect & Actions"
                                      onClick={() =>
                                        setInspector({ kind: 'deal_360', deal })
                                      }
                                    >
                                      <ListChecks className="w-3.5 h-3.5" />
                                    </BrokerIconButton>
                                  </div>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </BrokerCrossfade>
              </div>
            </div>

            <BrokerSplitInspector
              isOpen={isInspectorOpen}
              panelKey={inspectorPanelKey}
              onClose={() => setInspector(null)}
              ariaLabel="Deal 360 Inspector"
              surface="slate"
              size="wide"
            >
              {inspector?.kind === 'deal_360' && (
                <BrokerDeal360Inspector
                  deal={inspector.deal}
                  onClose={() => setInspector(null)}
                  onUpdated={handleDealUpdated}
                  showToast={showToast}
                />
              )}
              {inspector?.kind === 'create_deal' && (
                <BrokerCreateDealInspector
                  staffList={staffList}
                  onClose={() => setInspector(null)}
                  onCreated={() => fetchDeals(false)}
                  showToast={showToast}
                />
              )}
            </BrokerSplitInspector>
          </div>
        </div>
      </div>
    </MotionConfig>
  );
};
