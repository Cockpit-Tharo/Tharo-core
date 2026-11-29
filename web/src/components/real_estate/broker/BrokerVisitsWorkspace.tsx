'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { MotionConfig } from 'framer-motion';
import {
  Calendar as CalendarIcon,
  CalendarClock,
  CheckCircle2,
  ClipboardCheck,
  Download,
  LayoutGrid,
  ListChecks,
  MapPin,
  PanelLeftClose,
  Plus,
  RefreshCw,
  ShieldCheck,
  Table as TableIcon,
  X
} from 'lucide-react';
import { apiClient } from '@/lib/api';
import type {
  DeveloperStaffMember,
  RealEstateActivityTask,
  RealEstateLead,
  RealEstateProperty,
  RealEstateSiteVisit
} from '@/types/realEstate';
import {
  HOUR_ROW_HEIGHT_PX,
  formatMinutesToHHMM,
  formatTimeRangeFromIso,
  parseLocalTimeMinutes,
  toLocalIsoDate
} from '@/lib/scheduleGrid';
import {
  CalendarProportionalColumn,
  CalendarTimeAxis
} from '@/components/shared/calendar/CalendarGridPrimitives';
import {
  paginateSalonItems,
  useSalonDynamicPageSize
} from '@/components/salon/shared/SalonToolbarPrimitives';
import {
  ReConfirmDialog,
  ReEmptyState,
  ReToastBanner,
  useReToast
} from '../shared/RealEstatePrimitives';
import { exportSafeCsv, extractErrorMessage } from '../shared/realEstateUtils';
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
import {
  BrokerDateStepper,
  BrokerModuleActionHeader,
  BrokerTaskDetailInspector,
  BrokerTaskFormInspector,
  BrokerVisitConvertDealInspector,
  BrokerVisitDetailInspector,
  BrokerVisitFormInspector,
  useBrokerWidgetsVisibility
} from './BrokerOperationsInspectors';
import {
  BrokerCrossfade,
  BrokerIconButton,
  BrokerKpiCard,
  BrokerKpiStrip,
  BrokerSegmentedControl,
  BrokerSplitInspector
} from './BrokerTahoePrimitives';

type VisitsSubPage = 'calendar' | 'visits' | 'tasks' | 'proof';
type CalendarScale = 'day' | 'week' | 'list';
type ListViewMode = 'table' | 'grid';

type InspectorMode =
  | { kind: 'visit_detail'; visit: RealEstateSiteVisit }
  | { kind: 'visit_convert'; visit: RealEstateSiteVisit }
  | { kind: 'visit_form'; visit?: RealEstateSiteVisit | null; date?: string; time?: string }
  | { kind: 'task_detail'; task: RealEstateActivityTask }
  | { kind: 'task_form'; date?: string; time?: string }
  | null;

interface UnifiedCalendarItem {
  id: string;
  kind: 'visit' | 'task';
  title: string;
  subtitle: string;
  clientName: string;
  advisor: string;
  startAt: string;
  durationMinutes: number;
  status: string;
  priority?: string;
  otpVerified?: boolean;
  visit?: RealEstateSiteVisit;
  task?: RealEstateActivityTask;
}

const OPERATING_HOURS = [8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20];

function getWeekDaysFromIso(centerIso: string): string[] {
  const base = new Date(`${centerIso}T12:00:00`);
  if (Number.isNaN(base.getTime())) return [centerIso];
  const day = base.getDay();
  const mondayOffset = day === 0 ? -6 : 1 - day;
  const start = new Date(base);
  start.setDate(base.getDate() + mondayOffset);
  return Array.from({ length: 7 }, (_, i) => {
    const d = new Date(start);
    d.setDate(start.getDate() + i);
    return toLocalIsoDate(d);
  });
}

function formatDateChipLabel(iso: string): string {
  const d = new Date(`${iso}T12:00:00`);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('en-IN', { weekday: 'short', day: '2-digit', month: 'short' });
}

function getVisitBadgeClass(status: string): string {
  if (status === 'Completed') {
    return 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border-emerald-500/25';
  }
  if (status === 'On Site' || status === 'In Chair') {
    return 'bg-teal-500/12 text-teal-700 dark:text-teal-300 border-teal-500/25';
  }
  if (status === 'Confirmed') {
    return 'bg-sky-500/12 text-sky-700 dark:text-sky-300 border-sky-500/25';
  }
  if (status === 'Cancelled' || status === 'No Show') {
    return 'bg-rose-500/12 text-rose-700 dark:text-rose-300 border-rose-500/25';
  }
  return 'bg-slate-100 dark:bg-white/[0.06] text-slate-700 dark:text-zinc-300 border-slate-200/80 dark:border-white/10';
}

function getTaskBadgeClass(status: string): string {
  if (status === 'Completed') {
    return 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border-emerald-500/25';
  }
  if (status === 'Snoozed') {
    return 'bg-amber-500/12 text-amber-700 dark:text-amber-300 border-amber-500/25';
  }
  if (status === 'Cancelled') {
    return 'bg-rose-500/12 text-rose-700 dark:text-rose-300 border-rose-500/25';
  }
  return 'bg-sky-500/12 text-sky-700 dark:text-sky-300 border-sky-500/25';
}

export const BrokerVisitsWorkspace: React.FC<{ showKpiWidgets?: boolean }> = ({
  showKpiWidgets: controlledWidgets
}) => {
  const { visible: showKpiWidgets, toggle: toggleWidgets } =
    useBrokerWidgetsVisibility(controlledWidgets);
  const { toast, showToast, clearToast } = useReToast();

  const [subPage, setSubPage] = useState<VisitsSubPage>('calendar');
  const [calendarScale, setCalendarScale] = useState<CalendarScale>('day');
  const [listViewMode, setListViewMode] = useState<ListViewMode>('table');
  const [selectedDateIso, setSelectedDateIso] = useState<string>(() => toLocalIsoDate(new Date()));

  const [visits, setVisits] = useState<RealEstateSiteVisit[]>([]);
  const [tasks, setTasks] = useState<RealEstateActivityTask[]>([]);
  const [leads, setLeads] = useState<RealEstateLead[]>([]);
  const [properties, setProperties] = useState<RealEstateProperty[]>([]);
  const [staffList, setStaffList] = useState<DeveloperStaffMember[]>([]);
  const [kpis, setKpis] = useState({
    todaysVisits: 0,
    dueCallbacks: 0,
    verifiedCheckins: 0,
    conversionRatePct: 0
  });
  const [loading, setLoading] = useState(true);

  const [searchQuery, setSearchQuery] = useState('');
  const [itemTypeFilter, setItemTypeFilter] = useState<'all' | 'visit' | 'task'>('all');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [advisorFilter, setAdvisorFilter] = useState<string>('all');
  const [priorityFilter, setPriorityFilter] = useState<string>('all');
  const [sortOrder, setSortOrder] = useState<'soonest' | 'latest'>('soonest');
  const [page, setPage] = useState(1);

  const [openSections, setOpenSections] = useState({
    primary: true,
    advisor: false,
    priority: false,
    sort: true
  });

  const [inspector, setInspector] = useState<InspectorMode>(null);
  const [deleteTarget, setDeleteTarget] = useState<{
    kind: 'visit' | 'task';
    id: string;
    label: string;
    anchorEl: HTMLElement | null;
  } | null>(null);
  const [deleting, setDeleting] = useState(false);

  const isInspectorOpen = inspector !== null;
  const filterController = useBrokerFilterController(
    'tharo_broker_visits_filters_open',
    true,
    isInspectorOpen,
    'broker-os-workspace'
  );

  const dynamicPageSize = useSalonDynamicPageSize({
    viewMode: listViewMode,
    isFilterRailDocked: filterController.isInlineDocked,
    isRightInspectorOpen: isInspectorOpen,
    hasKpiRow: showKpiWidgets,
    tableRowHeight: 64,
    gridCardHeight: 205,
    maxGridCols: 3
  });

  const fetchData = useCallback(async (showSpinner = true) => {
    try {
      if (showSpinner) setLoading(true);
      const [calRes, leadsRes, propsRes, staffRes] = await Promise.all([
        apiClient<{
          success: boolean;
          visits: RealEstateSiteVisit[];
          tasks: RealEstateActivityTask[];
          kpis?: {
            todaysVisits: number;
            dueCallbacks: number;
            verifiedCheckins: number;
            conversionRatePct: number;
          };
        }>('/api/real-estate/broker/operations/calendar'),
        apiClient<{ leads?: RealEstateLead[] }>(
          '/api/real-estate/leads?vertical=broker_os&recordType=database&limit=100'
        ).catch(() => ({ leads: [] as RealEstateLead[] })),
        apiClient<{ properties?: RealEstateProperty[] }>(
          '/api/real-estate/properties?vertical=broker_os'
        ).catch(() => ({ properties: [] as RealEstateProperty[] })),
        apiClient<{ staff?: DeveloperStaffMember[] }>(
          '/api/real-estate/leads/staff?vertical=broker_os'
        ).catch(() => ({ staff: [] as DeveloperStaffMember[] }))
      ]);

      if (calRes?.visits) setVisits(calRes.visits);
      if (calRes?.tasks) setTasks(calRes.tasks);
      if (calRes?.kpis) setKpis(calRes.kpis);
      if (leadsRes?.leads) setLeads(leadsRes.leads);
      if (propsRes?.properties) setProperties(propsRes.properties);
      if (staffRes?.staff) setStaffList(staffRes.staff);
    } catch (err) {
      showToast(extractErrorMessage(err, 'Unable to load field operations.'), 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    void Promise.resolve().then(() => fetchData(true));
  }, [fetchData]);

  useEffect(() => {
    const handleSync = () => {
      void fetchData(false);
    };
    window.addEventListener('tharo:broker_data_updated', handleSync);
    window.addEventListener('tharo:metadata_updated', handleSync);
    window.addEventListener('salon-data-updated', handleSync);
    return () => {
      window.removeEventListener('tharo:broker_data_updated', handleSync);
      window.removeEventListener('tharo:metadata_updated', handleSync);
      window.removeEventListener('salon-data-updated', handleSync);
    };
  }, [fetchData]);

  const advisorOptions = useMemo(() => {
    const set = new Set<string>();
    visits.forEach((v) => v.agentName && set.add(v.agentName));
    tasks.forEach((t) => t.assignedTo && set.add(t.assignedTo));
    staffList.forEach((s) => s.name && set.add(s.name));
    return Array.from(set).sort();
  }, [visits, tasks, staffList]);

  const filteredVisits = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = visits.filter((v) => {
      if (statusFilter !== 'all' && v.status !== statusFilter) return false;
      if (advisorFilter !== 'all' && v.agentName !== advisorFilter) return false;
      if (subPage === 'proof' && priorityFilter !== 'all') {
        const verified = Boolean(v.otpVerifiedAt || v.otpVerificationStatus === 'Verified');
        if (priorityFilter === 'Verified' && !verified) return false;
        if (priorityFilter === 'Pending' && verified) return false;
      }
      if (!q) return true;
      const hay = `${v.clientName} ${v.clientPhone} ${v.projectNameOrProperty} ${v.agentName} ${v.visitProofOtp || ''}`.toLowerCase();
      return hay.includes(q);
    });
    return list.sort((a, b) => {
      const diff = new Date(a.scheduledAt).getTime() - new Date(b.scheduledAt).getTime();
      return sortOrder === 'soonest' ? diff : -diff;
    });
  }, [visits, statusFilter, advisorFilter, priorityFilter, subPage, searchQuery, sortOrder]);

  const filteredTasks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = tasks.filter((t) => {
      if (statusFilter !== 'all' && t.status !== statusFilter) return false;
      if (advisorFilter !== 'all' && t.assignedTo !== advisorFilter) return false;
      if (priorityFilter !== 'all' && t.priority !== priorityFilter) return false;
      if (!q) return true;
      const hay = `${t.title} ${t.type} ${t.clientName || ''} ${t.propertyTitle || ''} ${t.assignedTo}`.toLowerCase();
      return hay.includes(q);
    });
    return list.sort((a, b) => {
      const diff = new Date(a.dueAt).getTime() - new Date(b.dueAt).getTime();
      return sortOrder === 'soonest' ? diff : -diff;
    });
  }, [tasks, statusFilter, advisorFilter, priorityFilter, searchQuery, sortOrder]);

  const unifiedCalendarItems = useMemo<UnifiedCalendarItem[]>(() => {
    const items: UnifiedCalendarItem[] = [];
    if (itemTypeFilter === 'all' || itemTypeFilter === 'visit') {
      filteredVisits.forEach((v) => {
        items.push({
          id: `visit_${v._id}`,
          kind: 'visit',
          title: v.projectNameOrProperty,
          subtitle: v.agentName,
          clientName: v.clientName,
          advisor: v.agentName,
          startAt: v.scheduledAt,
          durationMinutes: 45,
          status: v.status,
          otpVerified: Boolean(v.otpVerifiedAt || v.otpVerificationStatus === 'Verified'),
          visit: v
        });
      });
    }
    if (itemTypeFilter === 'all' || itemTypeFilter === 'task') {
      filteredTasks.forEach((t) => {
        items.push({
          id: `task_${t._id}`,
          kind: 'task',
          title: t.title,
          subtitle: `${t.type} · ${t.assignedTo}`,
          clientName: t.clientName || t.type,
          advisor: t.assignedTo,
          startAt: t.dueAt,
          durationMinutes: 30,
          status: t.status,
          priority: t.priority,
          task: t
        });
      });
    }
    return items.sort((a, b) => {
      const diff = new Date(a.startAt).getTime() - new Date(b.startAt).getTime();
      return sortOrder === 'soonest' ? diff : -diff;
    });
  }, [filteredVisits, filteredTasks, itemTypeFilter, sortOrder]);

  const weekDayIsos = useMemo(() => getWeekDaysFromIso(selectedDateIso), [selectedDateIso]);

  const activeListItems = useMemo(() => {
    if (subPage === 'tasks') return filteredTasks;
    return filteredVisits;
  }, [subPage, filteredTasks, filteredVisits]);

  const paginatedVisits = useMemo(
    () => paginateSalonItems(filteredVisits, page, dynamicPageSize).pagedItems,
    [filteredVisits, page, dynamicPageSize]
  );

  const paginatedTasks = useMemo(
    () => paginateSalonItems(filteredTasks, page, dynamicPageSize).pagedItems,
    [filteredTasks, page, dynamicPageSize]
  );

  const activeFilterCount = useMemo(() => {
    let count = 0;
    if (itemTypeFilter !== 'all') count += 1;
    if (statusFilter !== 'all') count += 1;
    if (advisorFilter !== 'all') count += 1;
    if (priorityFilter !== 'all') count += 1;
    return count;
  }, [itemTypeFilter, statusFilter, advisorFilter, priorityFilter]);

  const resetFilters = () => {
    setItemTypeFilter('all');
    setStatusFilter('all');
    setAdvisorFilter('all');
    setPriorityFilter('all');
    setSortOrder('soonest');
    setSearchQuery('');
    setPage(1);
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    try {
      setDeleting(true);
      const url =
        deleteTarget.kind === 'visit'
          ? `/api/real-estate/broker/operations/visits/${deleteTarget.id}`
          : `/api/real-estate/broker/operations/tasks/${deleteTarget.id}`;
      await apiClient(url, { method: 'DELETE' });
      showToast(`Removed ${deleteTarget.label}.`);
      setDeleteTarget(null);
      setInspector(null);
      await fetchData(false);
    } catch (err) {
      showToast(extractErrorMessage(err, 'Unable to remove record.'), 'error');
    } finally {
      setDeleting(false);
    }
  };

  const handleExportCsv = () => {
    if (subPage === 'tasks') {
      exportSafeCsv(
        'broker-tasks-callbacks',
        ['Code', 'Title', 'Type', 'Client', 'Property', 'Due At', 'Priority', 'Advisor', 'Status'],
        filteredTasks.map((t) => [
          t.taskCode,
          t.title,
          t.type,
          t.clientName || '',
          t.propertyTitle || '',
          new Date(t.dueAt).toLocaleString('en-IN'),
          t.priority,
          t.assignedTo,
          t.status
        ])
      );
      showToast('Exported Tasks & Callbacks CSV.');
      return;
    }
    exportSafeCsv(
      'broker-site-visits-proof',
      ['Client', 'Phone', 'Property', 'Scheduled At', 'Advisor', 'Status', 'Gate OTP', 'OTP Verified', 'Feedback'],
      filteredVisits.map((v) => [
        v.clientName,
        v.clientPhone,
        v.projectNameOrProperty,
        new Date(v.scheduledAt).toLocaleString('en-IN'),
        v.agentName,
        v.status,
        v.visitProofOtp || '',
        v.otpVerifiedAt ? 'Yes' : 'No',
        v.structuredFeedback || v.feedbackNotes || ''
      ])
    );
    showToast('Exported Site Visits CSV.');
  };

  const isCreateDrawerOpen =
    (inspector?.kind === 'visit_form' && !inspector.visit) ||
    inspector?.kind === 'task_form';

  const inspectorPanelKey = useMemo(() => {
    if (!inspector) return null;
    if (inspector.kind === 'visit_detail') return `visit-detail-${inspector.visit._id}`;
    if (inspector.kind === 'visit_convert') return `visit-convert-${inspector.visit._id}`;
    if (inspector.kind === 'visit_form') {
      return inspector.visit ? `visit-edit-${inspector.visit._id}` : `visit-new-${inspector.date || ''}-${inspector.time || ''}`;
    }
    if (inspector.kind === 'task_detail') return `task-detail-${inspector.task._id}`;
    return `task-new-${inspector.date || ''}`;
  }, [inspector]);

  const todayIso = useMemo(() => toLocalIsoDate(new Date()), []);

  const renderCalendarCard = (item: UnifiedCalendarItem, compact: boolean) => {
    const isVisit = item.kind === 'visit';
    const isSelected =
      (inspector?.kind === 'visit_detail' && inspector.visit._id === item.visit?._id) ||
      (inspector?.kind === 'task_detail' && inspector.task._id === item.task?._id);

    return (
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          if (item.visit) setInspector({ kind: 'visit_detail', visit: item.visit });
          else if (item.task) setInspector({ kind: 'task_detail', task: item.task });
        }}
        className={`h-full w-full rounded-xl border text-left cursor-pointer transition overflow-hidden flex flex-col justify-between px-2.5 py-1.5 shadow-2xs ${
          isVisit
            ? 'bg-emerald-50/95 dark:bg-emerald-950/60 border-emerald-200/90 dark:border-emerald-500/30 hover:border-emerald-400'
            : 'bg-amber-50/95 dark:bg-amber-950/55 border-amber-200/90 dark:border-amber-500/30 hover:border-amber-400'
        } ${isSelected ? 'ring-2 ring-teal-600/45' : ''}`}
      >
        <div className="flex items-start justify-between gap-1.5 min-w-0">
          <span className="text-[11.5px] font-semibold text-slate-900 dark:text-zinc-100 whitespace-normal break-words leading-snug">
            {isVisit ? item.clientName : item.title}
          </span>
          <span className="text-[10.5px] font-semibold tabular-nums text-slate-600 dark:text-zinc-300 shrink-0">
            {formatTimeRangeFromIso(item.startAt, item.durationMinutes)}
          </span>
        </div>
        {!compact && (
          <div className="flex items-center justify-between gap-1.5 text-[11px] text-slate-600 dark:text-zinc-300 mt-0.5">
            <span className="whitespace-normal break-words leading-snug">
              {isVisit ? item.title : item.subtitle}
            </span>
            <span className="px-1.5 py-0.2 rounded-md border border-current/20 text-[10px] font-semibold shrink-0">
              {isVisit ? (item.otpVerified ? 'OTP Verified' : item.status) : item.status}
            </span>
          </div>
        )}
      </button>
    );
  };

  return (
    <MotionConfig reducedMotion="user">
      <div className="flex-1 flex flex-col min-h-0 overflow-hidden">
        <BrokerModuleActionHeader
          title="Visits & Tasks"
          showKpiWidgets={showKpiWidgets}
          onToggleKpiWidgets={toggleWidgets}
          rightAccessory={
            subPage === 'calendar' ? (
              <BrokerDateStepper
                dateIso={selectedDateIso}
                onChangeDate={setSelectedDateIso}
                stepDays={calendarScale === 'week' ? 7 : 1}
              />
            ) : undefined
          }
        />

        <div className="flex-1 min-h-0 min-w-0 overflow-y-auto overflow-x-hidden lg:overflow-hidden lg:flex lg:flex-col px-3 sm:px-5 pt-2.5 sm:pt-3 pb-3 sm:pb-4 space-y-3 lg:space-y-0 scrollbar-none @container">
          <ReToastBanner toast={toast} onClose={clearToast} />

          <BrokerKpiStrip visible={showKpiWidgets} columns={4}>
            <BrokerKpiCard
              label="Today's Visits"
              value={kpis.todaysVisits}
              subtext={`${visits.length} total scheduled tours`}
              icon={<CalendarIcon className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />}
              onClick={() => {
                setSubPage('visits');
                setPage(1);
              }}
              isActive={subPage === 'visits'}
            />
            <BrokerKpiCard
              label="Due Callbacks"
              value={kpis.dueCallbacks}
              subtext="Open follow-ups & pickups"
              valueClassName="text-amber-600 dark:text-amber-400"
              icon={<CalendarClock className="w-4 h-4 text-amber-600 dark:text-amber-400" />}
              onClick={() => {
                setSubPage('tasks');
                setPage(1);
              }}
              isActive={subPage === 'tasks'}
            />
            <BrokerKpiCard
              label="Verified Check-ins"
              value={kpis.verifiedCheckins}
              subtext="Gate OTP & GPS logged"
              valueClassName="text-teal-700 dark:text-teal-300"
              icon={<ShieldCheck className="w-4 h-4 text-teal-700 dark:text-teal-300" />}
              onClick={() => {
                setSubPage('proof');
                setPage(1);
              }}
              isActive={subPage === 'proof'}
            />
            <BrokerKpiCard
              label="Post-Visit Conversion"
              value={`${kpis.conversionRatePct}%`}
              subtext="Completed or moved to offer"
              valueClassName="text-slate-900 dark:text-white"
              icon={<CheckCircle2 className="w-4 h-4 text-sky-600 dark:text-sky-400" />}
            />
          </BrokerKpiStrip>

          <div className="relative flex items-start lg:items-stretch lg:flex-1 lg:min-h-0 lg:overflow-hidden w-full min-w-0">
            <BrokerAdaptiveFilterDrawer
              mode={filterController.mode}
              isDockedOpen={filterController.isDockedOpen}
              isOverlayOpen={filterController.isOverlayOpen}
              onCloseOverlay={filterController.closeOverlay}
              ariaLabel="Visits and Tasks Filters"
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
                        onClick={
                          filterController.mode === 'docked'
                            ? filterController.toggleFilters
                            : filterController.closeOverlay
                        }
                        aria-label="Close Filters Sidebar"
                        data-tahoe-tooltip="Hide Filters"
                        className="w-7 h-7 rounded-xl inline-flex items-center justify-center text-slate-500 hover:text-slate-800 dark:text-zinc-400 dark:hover:text-white hover:bg-white/70 dark:hover:bg-white/[0.08] transition cursor-pointer"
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

                <div className="px-3 pt-1 pb-3 space-y-2.5 min-h-0 overflow-y-auto overscroll-contain scrollbar-none">
                  {subPage === 'calendar' && (
                    <BrokerFilterDisclosureSection
                      title="Feed Type"
                      isOpen={openSections.primary}
                      onToggle={() =>
                        setOpenSections((p) => ({ ...p, primary: !p.primary }))
                      }
                      summary={itemTypeFilter !== 'all' ? itemTypeFilter : undefined}
                    >
                      {(
                        [
                          { value: 'all', label: 'All Activity', count: visits.length + tasks.length },
                          { value: 'visit', label: 'Site Visits', count: visits.length },
                          { value: 'task', label: 'Tasks & Callbacks', count: tasks.length }
                        ] as const
                      ).map((opt) => {
                        const active = itemTypeFilter === opt.value;
                        return (
                          <button
                            key={opt.value}
                            type="button"
                            onClick={() => setItemTypeFilter(opt.value)}
                            className={`w-full min-h-[30px] px-2.5 py-1.5 rounded-xl flex items-center justify-between text-left text-[12px] transition cursor-pointer ${
                              active
                                ? 'bg-white/88 dark:bg-white/[0.11] text-[#0f766e] dark:text-teal-300 font-semibold shadow-2xs'
                                : 'text-slate-700 dark:text-zinc-300 hover:bg-white/55 dark:hover:bg-white/[0.06]'
                            }`}
                          >
                            <span>{opt.label}</span>
                            <span className="text-[11px] tabular-nums opacity-70">{opt.count}</span>
                          </button>
                        );
                      })}
                    </BrokerFilterDisclosureSection>
                  )}

                  {subPage !== 'calendar' && (
                    <BrokerFilterDisclosureSection
                      title={subPage === 'tasks' ? 'Task Status' : 'Visit Status'}
                      isOpen={openSections.primary}
                      onToggle={() =>
                        setOpenSections((p) => ({ ...p, primary: !p.primary }))
                      }
                      summary={statusFilter !== 'all' ? statusFilter : undefined}
                    >
                      {(subPage === 'tasks'
                        ? ['all', 'Open', 'Snoozed', 'Completed', 'Cancelled']
                        : ['all', 'Scheduled', 'Booked', 'Confirmed', 'On Site', 'Completed', 'Cancelled']
                      ).map((st) => {
                        const active = statusFilter === st;
                        return (
                          <button
                            key={st}
                            type="button"
                            onClick={() => {
                              setStatusFilter(st);
                              setPage(1);
                            }}
                            className={`w-full min-h-[30px] px-2.5 py-1.5 rounded-xl flex items-center justify-between text-left text-[12px] transition cursor-pointer ${
                              active
                                ? 'bg-white/88 dark:bg-white/[0.11] text-[#0f766e] dark:text-teal-300 font-semibold shadow-2xs'
                                : 'text-slate-700 dark:text-zinc-300 hover:bg-white/55 dark:hover:bg-white/[0.06]'
                            }`}
                          >
                            <span>{st === 'all' ? 'All Statuses' : st}</span>
                          </button>
                        );
                      })}
                    </BrokerFilterDisclosureSection>
                  )}

                  <BrokerFilterDisclosureSection
                    title="Advisor"
                    isOpen={openSections.advisor}
                    onToggle={() =>
                      setOpenSections((p) => ({ ...p, advisor: !p.advisor }))
                    }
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
                    {advisorOptions.map((adv) => (
                      <button
                        key={adv}
                        type="button"
                        onClick={() => {
                          setAdvisorFilter(adv);
                          setPage(1);
                        }}
                        className={`w-full min-h-[30px] px-2.5 py-1.5 rounded-xl text-left text-[12px] whitespace-normal break-words transition cursor-pointer ${
                          advisorFilter === adv
                            ? 'bg-white/88 dark:bg-white/[0.11] text-[#0f766e] dark:text-teal-300 font-semibold shadow-2xs'
                            : 'text-slate-700 dark:text-zinc-300 hover:bg-white/55 dark:hover:bg-white/[0.06]'
                        }`}
                      >
                        {adv}
                      </button>
                    ))}
                  </BrokerFilterDisclosureSection>

                  {(subPage === 'tasks' || subPage === 'proof') && (
                    <BrokerFilterDisclosureSection
                      title={subPage === 'proof' ? 'OTP Verification' : 'Priority'}
                      isOpen={openSections.priority}
                      onToggle={() =>
                        setOpenSections((p) => ({ ...p, priority: !p.priority }))
                      }
                      summary={priorityFilter !== 'all' ? priorityFilter : undefined}
                    >
                      {(subPage === 'proof'
                        ? ['all', 'Verified', 'Pending']
                        : ['all', 'High', 'Medium', 'Low']
                      ).map((opt) => (
                        <button
                          key={opt}
                          type="button"
                          onClick={() => {
                            setPriorityFilter(opt);
                            setPage(1);
                          }}
                          className={`w-full min-h-[30px] px-2.5 py-1.5 rounded-xl text-left text-[12px] transition cursor-pointer ${
                            priorityFilter === opt
                              ? 'bg-white/88 dark:bg-white/[0.11] text-[#0f766e] dark:text-teal-300 font-semibold shadow-2xs'
                              : 'text-slate-700 dark:text-zinc-300 hover:bg-white/55 dark:hover:bg-white/[0.06]'
                          }`}
                        >
                          {opt === 'all' ? 'All' : opt}
                        </button>
                      ))}
                    </BrokerFilterDisclosureSection>
                  )}

                  <BrokerFilterDisclosureSection
                    title="Sort"
                    isOpen={openSections.sort}
                    onToggle={() => setOpenSections((p) => ({ ...p, sort: !p.sort }))}
                    summary={sortOrder === 'soonest' ? 'Chronological' : 'Newest First'}
                  >
                    {(
                      [
                        { value: 'soonest', label: 'Chronological (Earliest)' },
                        { value: 'latest', label: 'Latest / Upcoming First' }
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

            <div className="flex-1 min-w-0 w-full @container space-y-3 lg:space-y-0 lg:flex lg:flex-col lg:min-h-0 lg:overflow-hidden lg:gap-3">
              <BrokerToolbarBar nowrap compactThreshold={860} className="shrink-0">
                <div className="flex items-center gap-2 min-w-0 flex-1 overflow-hidden">
                  {!filterController.isInlineDocked && (
                    <BrokerFiltersToggleButton
                      isOpen={filterController.isFilterVisible}
                      activeCount={activeFilterCount}
                      onClick={filterController.toggleFilters}
                    />
                  )}
                  <BrokerSegmentedControl<VisitsSubPage>
                    layoutId="broker-visits-subpage"
                    ariaLabel="Visits and tasks sections"
                    equalWidth={false}
                    value={subPage}
                    onChange={(next) => {
                      setSubPage(next);
                      setStatusFilter('all');
                      setPriorityFilter('all');
                      setPage(1);
                    }}
                    options={[
                      { value: 'calendar', label: 'Calendar' },
                      { value: 'visits', label: 'Site Visits' },
                      { value: 'tasks', label: 'Tasks & Callbacks' },
                      { value: 'proof', label: 'Visit Proof' }
                    ]}
                  />
                  <BrokerToolbarSearch
                    value={searchQuery}
                    onChange={(val) => {
                      setSearchQuery(val);
                      setPage(1);
                    }}
                    placeholder="Search client, property, task or OTP"
                    compact={filterController.isSearchCompact}
                  />
                </div>

                <div className="flex items-center gap-2 shrink-0 ml-auto">
                  {subPage === 'calendar' ? (
                    <BrokerSegmentedControl<CalendarScale>
                      layoutId="broker-visits-calendar-scale"
                      ariaLabel="Calendar view scale"
                      equalWidth={false}
                      value={calendarScale}
                      onChange={setCalendarScale}
                      options={[
                        { value: 'day', label: 'Day' },
                        { value: 'week', label: 'Week' },
                        { value: 'list', label: 'List' }
                      ]}
                    />
                  ) : (
                    <BrokerListPagination
                      page={page}
                      totalItems={activeListItems.length}
                      pageSize={dynamicPageSize}
                      onPageChange={setPage}
                    />
                  )}

                  <BrokerToolbarOverflowMenu
                    viewToggle={
                      subPage !== 'calendar'
                        ? {
                            value: listViewMode,
                            layoutId: 'broker-visits-view-mode',
                            ariaLabel: 'List view mode',
                            onChange: (next) => setListViewMode(next as ListViewMode),
                            options: [
                              { value: 'table', label: 'Table View', icon: <TableIcon className="w-3.5 h-3.5" /> },
                              { value: 'grid', label: 'Card Grid', icon: <LayoutGrid className="w-3.5 h-3.5" /> }
                            ]
                          }
                        : undefined
                    }
                    items={[
                      {
                        id: 'refresh',
                        label: 'Refresh',
                        icon: <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />,
                        onClick: () => void fetchData(true),
                        disabled: loading
                      },
                      {
                        id: 'export-csv',
                        label: 'Export CSV',
                        icon: <Download className="w-3.5 h-3.5" />,
                        onClick: handleExportCsv
                      },
                      ...(subPage !== 'tasks'
                        ? [
                            {
                              id: 'quick-new-task',
                              label: 'New Callback / Task',
                              icon: <CalendarClock className="w-3.5 h-3.5" />,
                              onClick: () => setInspector({ kind: 'task_form', date: selectedDateIso })
                            }
                          ]
                        : [])
                    ]}
                  />

                  {!isCreateDrawerOpen && (
                    <BrokerToolbarPrimaryButton
                      icon={<Plus className="w-3.5 h-3.5" />}
                      label={subPage === 'tasks' ? 'New Task' : 'Schedule Visit'}
                      mobileLabel="Add"
                      onClick={() => {
                        if (subPage === 'tasks') {
                          setInspector({ kind: 'task_form', date: selectedDateIso });
                        } else {
                          setInspector({ kind: 'visit_form', date: selectedDateIso, time: '11:00' });
                        }
                      }}
                    />
                  )}
                </div>
              </BrokerToolbarBar>

              <div className="flex-1 min-h-0 flex flex-col rounded-2xl border border-slate-200/80 dark:border-white/10 bg-white/85 dark:bg-[#14151a]/90 backdrop-blur-xl shadow-2xs overflow-hidden">
                <BrokerCrossfade viewKey={`${subPage}-${calendarScale}-${listViewMode}`} className="flex-1 min-h-0 flex flex-col">
                  {loading ? (
                    <div className="p-4 grid grid-cols-1 md:grid-cols-3 gap-3.5">
                      {[1, 2, 3, 4, 5, 6].map((n) => (
                        <div
                          key={n}
                          className="h-32 rounded-2xl border border-slate-200/70 dark:border-white/10 bg-slate-100/70 dark:bg-white/[0.04] animate-pulse"
                        />
                      ))}
                    </div>
                  ) : subPage === 'calendar' ? (
                    calendarScale === 'list' ? (
                      <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-2.5">
                        {unifiedCalendarItems.length === 0 ? (
                          <ReEmptyState
                            icon={<CalendarIcon className="w-5 h-5" />}
                            title="No visits or callbacks scheduled"
                            description="Schedule a site visit with automatic Gate OTP proof or queue a client callback."
                            action={
                              <button
                                type="button"
                                onClick={() => setInspector({ kind: 'visit_form', date: selectedDateIso })}
                                className="h-8 px-3.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                              >
                                <Plus className="w-3.5 h-3.5" />
                                <span>Schedule Visit</span>
                              </button>
                            }
                          />
                        ) : (
                          unifiedCalendarItems.map((item) => (
                            <div
                              key={item.id}
                              className="p-3.5 rounded-2xl border border-slate-200/80 dark:border-white/10 bg-white dark:bg-[#181920] flex flex-wrap items-center justify-between gap-3"
                            >
                              <div className="min-w-0 flex-1 space-y-0.5">
                                <div className="flex flex-wrap items-center gap-2 text-[11px] tabular-nums">
                                  <span
                                    className={`px-2 py-0.5 rounded-md border font-semibold ${
                                      item.kind === 'visit'
                                        ? getVisitBadgeClass(item.status)
                                        : getTaskBadgeClass(item.status)
                                    }`}
                                  >
                                    {item.kind === 'visit' ? 'Site Visit' : item.task?.type || 'Task'} · {item.status}
                                  </span>
                                  <span className="font-semibold text-slate-600 dark:text-zinc-300">
                                    {formatDateChipLabel(toLocalIsoDate(item.startAt))} ·{' '}
                                    {formatTimeRangeFromIso(item.startAt, item.durationMinutes)}
                                  </span>
                                </div>
                                <div className="text-xs font-semibold text-slate-900 dark:text-white whitespace-normal break-words leading-snug">
                                  {item.kind === 'visit' ? `${item.clientName} — ${item.title}` : item.title}
                                </div>
                                <div className="text-[11.5px] text-slate-500 dark:text-zinc-400 whitespace-normal break-words">
                                  Advisor: {item.advisor}
                                </div>
                              </div>
                              <button
                                type="button"
                                onClick={() => {
                                  if (item.visit) setInspector({ kind: 'visit_detail', visit: item.visit });
                                  else if (item.task) setInspector({ kind: 'task_detail', task: item.task });
                                }}
                                data-tahoe-tooltip="Inspect & Actions"
                                className="h-8 px-2.5 rounded-xl border border-slate-200/80 dark:border-white/10 bg-slate-50 hover:bg-white dark:bg-white/[0.06] dark:hover:bg-white/[0.1] text-xs font-semibold text-slate-700 dark:text-zinc-200 inline-flex items-center gap-1.5 cursor-pointer shrink-0"
                              >
                                <ListChecks className="w-3.5 h-3.5" />
                                <span>Action</span>
                              </button>
                            </div>
                          ))
                        )}
                      </div>
                    ) : (
                      <div className="flex-1 min-h-0 overflow-auto scrollbar-none">
                        {(() => {
                          const cols =
                            calendarScale === 'day'
                              ? [selectedDateIso]
                              : weekDayIsos;
                          return (
                            <div
                              className="w-full min-w-max"
                              style={{
                                minWidth: `${68 + cols.length * (calendarScale === 'day' ? 320 : 185)}px`
                              }}
                            >
                              <div
                                className="grid sticky top-0 z-30"
                                style={{
                                  gridTemplateColumns: `68px repeat(${cols.length}, minmax(${
                                    calendarScale === 'day' ? '320px' : '185px'
                                  }, 1fr))`
                                }}
                              >
                                <div className="sticky left-0 top-0 z-40 bg-slate-50 dark:bg-[#121216] p-2.5 text-[11px] font-semibold text-slate-600 dark:text-zinc-300 border-b border-r border-slate-200/80 dark:border-white/10 flex items-center justify-center">
                                  IST
                                </div>
                                {cols.map((dayIso, idx) => {
                                  const dayEvents = unifiedCalendarItems.filter(
                                    (it) => toLocalIsoDate(it.startAt) === dayIso
                                  );
                                  const isToday = dayIso === todayIso;
                                  return (
                                    <div
                                      key={dayIso}
                                      className={`p-2.5 border-b ${
                                        idx < cols.length - 1 ? 'border-r' : ''
                                      } border-slate-200/80 dark:border-white/10 text-center ${
                                        isToday
                                          ? 'bg-emerald-50/70 dark:bg-emerald-950/35'
                                          : 'bg-white dark:bg-[#14151a]'
                                      }`}
                                    >
                                      <div className="text-xs font-semibold text-slate-900 dark:text-white tabular-nums">
                                        {formatDateChipLabel(dayIso)}
                                      </div>
                                      <div className="text-[11px] text-slate-500 dark:text-zinc-400 tabular-nums">
                                        {dayEvents.length} {dayEvents.length === 1 ? 'item' : 'items'}
                                      </div>
                                    </div>
                                  );
                                })}
                              </div>

                              <div
                                className="grid items-stretch"
                                style={{
                                  gridTemplateColumns: `68px repeat(${cols.length}, minmax(${
                                    calendarScale === 'day' ? '320px' : '185px'
                                  }, 1fr))`
                                }}
                              >
                                <CalendarTimeAxis
                                  hours={OPERATING_HOURS}
                                  hourHeightPx={HOUR_ROW_HEIGHT_PX}
                                  className="sticky left-0 z-20 bg-slate-50 dark:bg-[#121216]"
                                />
                                {cols.map((dayIso, idx) => {
                                  const dayEvents = unifiedCalendarItems.filter(
                                    (it) => toLocalIsoDate(it.startAt) === dayIso
                                  );
                                  return (
                                    <CalendarProportionalColumn<UnifiedCalendarItem>
                                      key={dayIso}
                                      hours={OPERATING_HOURS}
                                      hourHeightPx={HOUR_ROW_HEIGHT_PX}
                                      events={dayEvents}
                                      getId={(it) => it.id}
                                      getStartMin={(it) => parseLocalTimeMinutes(it.startAt)}
                                      getDurationMin={(it) => it.durationMinutes}
                                      isToday={dayIso === todayIso}
                                      compactLabels={calendarScale === 'week'}
                                      className={`${
                                        idx < cols.length - 1 ? 'border-r' : ''
                                      } border-slate-200/70 dark:border-white/10`}
                                      getQuarterSlotState={(hour, minuteOffset) => ({
                                        label: `Schedule ${formatMinutesToHHMM(hour * 60 + minuteOffset)}`
                                      })}
                                      onSelectQuarterSlot={(_h, _m, timeStr) => {
                                        setInspector({
                                          kind: 'visit_form',
                                          date: dayIso,
                                          time: timeStr
                                        });
                                      }}
                                      renderEvent={(layout) =>
                                        renderCalendarCard(
                                          layout.item,
                                          layout.density === 'micro' || calendarScale === 'week'
                                        )
                                      }
                                    />
                                  );
                                })}
                              </div>
                            </div>
                          );
                        })()}
                      </div>
                    )
                  ) : subPage === 'tasks' ? (
                    filteredTasks.length === 0 ? (
                      <div className="p-6">
                        <ReEmptyState
                          icon={<ClipboardCheck className="w-5 h-5" />}
                          title="All callbacks caught up"
                          description="No pending callbacks, document pickups, or builder follow-up tasks match your current filters."
                          action={
                            <button
                              type="button"
                              onClick={() => setInspector({ kind: 'task_form', date: selectedDateIso })}
                              className="h-8 px-3.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                            >
                              <Plus className="w-3.5 h-3.5" />
                              <span>New Task</span>
                            </button>
                          }
                        />
                      </div>
                    ) : listViewMode === 'grid' ? (
                      <div className="flex-1 min-h-0 overflow-y-auto p-3.5 sm:p-4 grid grid-cols-1 @[520px]:grid-cols-2 @[860px]:grid-cols-3 gap-3.5 auto-rows-fr">
                        {paginatedTasks.map((task) => (
                          <div
                            key={task._id}
                            className="h-full flex flex-col justify-between rounded-2xl p-4 bg-white dark:bg-[#14151a] border border-slate-200/80 dark:border-white/[0.08] shadow-2xs gap-3"
                          >
                            <div className="space-y-2 min-w-0">
                              <div className="flex items-start justify-between gap-2">
                                <span className="text-[11px] font-semibold text-teal-700 dark:text-teal-300 tabular-nums">
                                  {task.taskCode} · {task.type}
                                </span>
                                <span
                                  className={`px-2 py-0.5 rounded-md border text-[11px] font-semibold shrink-0 ${getTaskBadgeClass(
                                    task.status
                                  )}`}
                                >
                                  {task.status}
                                </span>
                              </div>
                              <h4 className="text-xs sm:text-[13px] font-bold text-slate-900 dark:text-white whitespace-normal break-words leading-snug">
                                {task.title}
                              </h4>
                              {task.clientName && (
                                <p className="text-[11.5px] text-slate-600 dark:text-zinc-300 whitespace-normal break-words">
                                  {task.clientName} {task.propertyTitle ? `· ${task.propertyTitle}` : ''}
                                </p>
                              )}
                              {task.notes && (
                                <div className="max-h-14 overflow-y-auto overscroll-contain scrollbar-none text-[11px] text-slate-500 dark:text-zinc-400 whitespace-normal break-words leading-snug">
                                  {task.notes}
                                </div>
                              )}
                            </div>

                            <div className="mt-auto pt-2.5 border-t border-slate-100 dark:border-white/[0.06] flex items-center justify-between gap-2">
                              <span className="text-[11px] font-medium text-slate-600 dark:text-zinc-400 tabular-nums">
                                {new Date(task.dueAt).toLocaleString('en-IN', {
                                  day: '2-digit',
                                  month: 'short',
                                  hour: '2-digit',
                                  minute: '2-digit'
                                })}
                              </span>
                              <button
                                type="button"
                                onClick={() => setInspector({ kind: 'task_detail', task })}
                                data-tahoe-tooltip="Inspect & Actions"
                                className="h-7 px-2.5 inline-flex items-center justify-center gap-1.5 rounded-lg bg-slate-100 hover:bg-teal-50 text-slate-700 hover:text-teal-700 dark:bg-white/[0.06] dark:hover:bg-teal-500/15 dark:text-zinc-200 dark:hover:text-teal-300 border border-slate-200/70 dark:border-white/[0.08] text-[11px] font-semibold transition-colors cursor-pointer shrink-0"
                              >
                                <ListChecks className="w-3.5 h-3.5" />
                                <span>Action</span>
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden scrollbar-none">
                        <table data-tahoe-grid-table="true" className="w-full text-left border-collapse text-xs">
                          <thead className="sticky top-0 z-10 bg-slate-50/95 dark:bg-[#14161c]/95 backdrop-blur-sm">
                            <tr className="text-[11px] font-semibold text-slate-500 dark:text-zinc-400">
                              <th className="py-2.5 px-3 text-center align-middle whitespace-nowrap">Task &amp; Client</th>
                              <th className="hidden @[640px]:table-cell py-2.5 px-3 text-center align-middle whitespace-nowrap">Type &amp; Priority</th>
                              <th className="hidden @[780px]:table-cell py-2.5 px-3 text-center align-middle whitespace-nowrap">Advisor</th>
                              <th className="py-2.5 px-3 text-center align-middle whitespace-nowrap">Due</th>
                              <th className="hidden @[520px]:table-cell py-2.5 px-3 text-center align-middle whitespace-nowrap">Status</th>
                              <th className="py-2.5 px-3 text-center align-middle whitespace-nowrap">Actions</th>
                            </tr>
                          </thead>
                          <tbody>
                            {paginatedTasks.map((task) => (
                              <tr
                                key={task._id}
                                className="hover:bg-slate-50/85 dark:hover:bg-white/[0.04] transition-colors"
                              >
                                <td className="py-2.5 px-3 text-left align-middle">
                                  <div className="font-semibold text-slate-900 dark:text-white whitespace-normal break-words leading-snug">
                                    {task.title}
                                  </div>
                                  {(task.clientName || task.propertyTitle) && (
                                    <div className="text-[11px] text-slate-500 dark:text-zinc-400 whitespace-normal break-words">
                                      {task.clientName || ''}
                                      {task.clientName && task.propertyTitle ? ' · ' : ''}
                                      {task.propertyTitle || ''}
                                    </div>
                                  )}
                                  <div className="@[780px]:hidden mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-[11px] text-slate-500 dark:text-zinc-400">
                                    <span className="@[520px]:hidden">Status: {task.status}</span>
                                    <span className="@[640px]:hidden">
                                      Type: {task.type} ({task.priority})
                                    </span>
                                    <span>Advisor: {task.assignedTo}</span>
                                  </div>
                                </td>
                                <td className="hidden @[640px]:table-cell py-2.5 px-3 text-center align-middle">
                                  <div className="font-medium text-slate-800 dark:text-zinc-200">{task.type}</div>
                                  <div className="text-[11px] text-slate-500 dark:text-zinc-400">{task.priority}</div>
                                </td>
                                <td className="hidden @[780px]:table-cell py-2.5 px-3 text-center align-middle text-slate-700 dark:text-zinc-300">
                                  {task.assignedTo}
                                </td>
                                <td className="py-2.5 px-3 text-center align-middle tabular-nums text-slate-700 dark:text-zinc-200">
                                  {new Date(task.dueAt).toLocaleString('en-IN', {
                                    day: '2-digit',
                                    month: 'short',
                                    hour: '2-digit',
                                    minute: '2-digit'
                                  })}
                                </td>
                                <td className="hidden @[520px]:table-cell py-2.5 px-3 text-center align-middle">
                                  <span
                                    className={`inline-block px-2 py-0.5 rounded-md border text-[11px] font-semibold ${getTaskBadgeClass(
                                      task.status
                                    )}`}
                                  >
                                    {task.status}
                                  </span>
                                </td>
                                <td className="py-2.5 px-3 text-center align-middle">
                                  <div className="inline-flex flex-nowrap items-center justify-center gap-1">
                                    <BrokerIconButton
                                      label="Inspect & Actions"
                                      onClick={() => setInspector({ kind: 'task_detail', task })}
                                    >
                                      <ListChecks className="w-3.5 h-3.5" />
                                    </BrokerIconButton>
                                  </div>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )
                  ) : filteredVisits.length === 0 ? (
                    <div className="p-6">
                      <ReEmptyState
                        icon={<MapPin className="w-5 h-5" />}
                        title="No visits scheduled today"
                        description="Schedule a site tour to auto-generate a 4-digit Gate OTP and log buyer check-in proof."
                        action={
                          <button
                            type="button"
                            onClick={() => setInspector({ kind: 'visit_form', date: selectedDateIso })}
                            className="h-8 px-3.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            <span>Schedule Visit</span>
                          </button>
                        }
                      />
                    </div>
                  ) : listViewMode === 'grid' ? (
                    <div className="flex-1 min-h-0 overflow-y-auto p-3.5 sm:p-4 grid grid-cols-1 @[520px]:grid-cols-2 @[860px]:grid-cols-3 gap-3.5 auto-rows-fr">
                      {paginatedVisits.map((visit) => {
                        const verified = Boolean(
                          visit.otpVerifiedAt || visit.otpVerificationStatus === 'Verified'
                        );
                        return (
                          <div
                            key={visit._id}
                            className="h-full flex flex-col justify-between rounded-2xl p-4 bg-white dark:bg-[#14151a] border border-slate-200/80 dark:border-white/[0.08] shadow-2xs gap-3"
                          >
                            <div className="space-y-2 min-w-0">
                              <div className="flex items-start justify-between gap-2">
                                <div className="min-w-0">
                                  <h4 className="text-xs sm:text-[13px] font-bold text-slate-900 dark:text-white whitespace-normal break-words leading-snug">
                                    {visit.clientName}
                                  </h4>
                                  <div className="text-[11px] text-slate-500 dark:text-zinc-400 tabular-nums">
                                    {visit.clientPhone}
                                  </div>
                                </div>
                                <span
                                  className={`px-2 py-0.5 rounded-md border text-[11px] font-semibold shrink-0 ${getVisitBadgeClass(
                                    visit.status
                                  )}`}
                                >
                                  {visit.status}
                                </span>
                              </div>
                              <div className="text-[11.5px] font-medium text-slate-700 dark:text-zinc-200 whitespace-normal break-words leading-snug">
                                {visit.projectNameOrProperty}
                              </div>
                              <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500 dark:text-zinc-400 tabular-nums">
                                <span>
                                  {verified ? 'OTP Verified' : `Gate OTP: ${visit.visitProofOtp || 'Pending'}`}
                                </span>
                                {visit.structuredFeedback && (
                                  <span>· {visit.structuredFeedback}</span>
                                )}
                              </div>
                              {visit.feedbackNotes && (
                                <div className="max-h-14 overflow-y-auto overscroll-contain scrollbar-none text-[11px] text-slate-500 dark:text-zinc-400 whitespace-normal break-words leading-snug">
                                  {visit.feedbackNotes}
                                </div>
                              )}
                            </div>

                            <div className="mt-auto pt-2.5 border-t border-slate-100 dark:border-white/[0.06] flex items-center justify-between gap-2">
                              <span className="text-[11px] text-slate-500 dark:text-zinc-400 tabular-nums">
                                {new Date(visit.scheduledAt).toLocaleString('en-IN', {
                                  day: '2-digit',
                                  month: 'short',
                                  hour: '2-digit',
                                  minute: '2-digit'
                                })}
                              </span>
                              <button
                                type="button"
                                onClick={() => setInspector({ kind: 'visit_detail', visit })}
                                data-tahoe-tooltip="Inspect & Actions"
                                className="h-7 px-2.5 inline-flex items-center justify-center gap-1.5 rounded-lg bg-slate-100 hover:bg-teal-50 text-slate-700 hover:text-teal-700 dark:bg-white/[0.06] dark:hover:bg-teal-500/15 dark:text-zinc-200 dark:hover:text-teal-300 border border-slate-200/70 dark:border-white/[0.08] text-[11px] font-semibold transition-colors cursor-pointer shrink-0"
                              >
                                <ListChecks className="w-3.5 h-3.5" />
                                <span>Action</span>
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden scrollbar-none">
                      <table data-tahoe-grid-table="true" className="w-full text-left border-collapse text-xs">
                        <thead className="sticky top-0 z-10 bg-slate-50/95 dark:bg-[#14161c]/95 backdrop-blur-sm">
                          <tr className="text-[11px] font-semibold text-slate-500 dark:text-zinc-400">
                            <th className="py-2.5 px-3 text-center align-middle whitespace-nowrap">
                              Client &amp; Property
                            </th>
                            <th className="hidden @[640px]:table-cell py-2.5 px-3 text-center align-middle whitespace-nowrap">
                              {subPage === 'proof' ? 'Gate OTP & Proof' : 'Advisor'}
                            </th>
                            <th className="py-2.5 px-3 text-center align-middle whitespace-nowrap">
                              {subPage === 'proof' ? 'Feedback' : 'Slot'}
                            </th>
                            <th className="hidden @[520px]:table-cell py-2.5 px-3 text-center align-middle whitespace-nowrap">
                              Status
                            </th>
                            <th className="py-2.5 px-3 text-center align-middle whitespace-nowrap">
                              Actions
                            </th>
                          </tr>
                        </thead>
                        <tbody>
                          {paginatedVisits.map((visit) => {
                            const verified = Boolean(
                              visit.otpVerifiedAt || visit.otpVerificationStatus === 'Verified'
                            );
                            return (
                              <tr
                                key={visit._id}
                                className="hover:bg-slate-50/85 dark:hover:bg-white/[0.04] transition-colors"
                              >
                                <td className="py-2.5 px-3 text-left align-middle">
                                  <div className="font-semibold text-slate-900 dark:text-white whitespace-normal break-words leading-snug">
                                    {visit.clientName}
                                  </div>
                                  <div className="text-[11px] text-slate-600 dark:text-zinc-300 whitespace-normal break-words leading-snug">
                                    {visit.projectNameOrProperty}
                                  </div>
                                  <div className="@[640px]:hidden mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-[11px] text-slate-500 dark:text-zinc-400 tabular-nums">
                                    <span className="@[520px]:hidden">Status: {visit.status}</span>
                                    <span>Advisor: {visit.agentName}</span>
                                    <span>
                                      OTP: {verified ? 'Verified' : visit.visitProofOtp || 'Pending'}
                                    </span>
                                  </div>
                                </td>
                                <td className="hidden @[640px]:table-cell py-2.5 px-3 text-center align-middle tabular-nums">
                                  {subPage === 'proof' ? (
                                    <div>
                                      <div
                                        className={`font-semibold ${
                                          verified
                                            ? 'text-emerald-700 dark:text-emerald-300'
                                            : 'text-amber-700 dark:text-amber-300'
                                        }`}
                                      >
                                        {verified
                                          ? `Verified (${visit.visitProofOtp || 'OTP'})`
                                          : `OTP: ${visit.visitProofOtp || 'Pending'}`}
                                      </div>
                                      {visit.checkInLocationNote && (
                                        <div className="text-[11px] text-slate-500 dark:text-zinc-400 whitespace-normal break-words">
                                          {visit.checkInLocationNote}
                                        </div>
                                      )}
                                    </div>
                                  ) : (
                                    <span className="text-slate-700 dark:text-zinc-200">
                                      {visit.agentName}
                                    </span>
                                  )}
                                </td>
                                <td className="py-2.5 px-3 text-center align-middle tabular-nums text-slate-700 dark:text-zinc-200">
                                  {subPage === 'proof' ? (
                                    <div className="space-y-0.5">
                                      <div className="font-medium">
                                        {visit.structuredFeedback || 'Awaiting feedback'}
                                      </div>
                                      {visit.feedbackNotes && (
                                        <div className="text-[11px] text-slate-500 dark:text-zinc-400 max-h-14 overflow-y-auto overscroll-contain scrollbar-none whitespace-normal break-words">
                                          {visit.feedbackNotes}
                                        </div>
                                      )}
                                    </div>
                                  ) : (
                                    new Date(visit.scheduledAt).toLocaleString('en-IN', {
                                      day: '2-digit',
                                      month: 'short',
                                      hour: '2-digit',
                                      minute: '2-digit'
                                    })
                                  )}
                                </td>
                                <td className="hidden @[520px]:table-cell py-2.5 px-3 text-center align-middle">
                                  <span
                                    className={`inline-block px-2 py-0.5 rounded-md border text-[11px] font-semibold ${getVisitBadgeClass(
                                      visit.status
                                    )}`}
                                  >
                                    {visit.status}
                                  </span>
                                </td>
                                <td className="py-2.5 px-3 text-center align-middle">
                                  <div className="inline-flex flex-nowrap items-center justify-center gap-1">
                                    <BrokerIconButton
                                      label="Inspect & Actions"
                                      onClick={() => setInspector({ kind: 'visit_detail', visit })}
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
              ariaLabel="Field Operations Inspector"
              surface="slate"
              size="standard"
            >
              {inspector?.kind === 'visit_detail' && (
                <BrokerVisitDetailInspector
                  visit={inspector.visit}
                  onClose={() => setInspector(null)}
                  onUpdated={(updated) => {
                    setVisits((prev) => prev.map((v) => (v._id === updated._id ? updated : v)));
                    setInspector({ kind: 'visit_detail', visit: updated });
                  }}
                  onConvertToDeal={(visit) => setInspector({ kind: 'visit_convert', visit })}
                  onEditVisit={(visit) => setInspector({ kind: 'visit_form', visit })}
                  onDeleteVisit={(visit, anchorEl) =>
                    setDeleteTarget({
                      kind: 'visit',
                      id: visit._id,
                      label: `visit for ${visit.clientName}`,
                      anchorEl
                    })
                  }
                  showToast={showToast}
                />
              )}

              {inspector?.kind === 'visit_convert' && (
                <BrokerVisitConvertDealInspector
                  visit={inspector.visit}
                  staffList={staffList}
                  onClose={() => setInspector({ kind: 'visit_detail', visit: inspector.visit })}
                  onConverted={() => fetchData(false)}
                  showToast={showToast}
                />
              )}

              {inspector?.kind === 'visit_form' && (
                <BrokerVisitFormInspector
                  editingVisit={inspector.visit}
                  prefillDate={inspector.date}
                  prefillTime={inspector.time}
                  leads={leads}
                  properties={properties}
                  staffList={staffList}
                  onClose={() => setInspector(null)}
                  onSaved={() => fetchData(false)}
                  showToast={showToast}
                />
              )}

              {inspector?.kind === 'task_detail' && (
                <BrokerTaskDetailInspector
                  task={inspector.task}
                  onClose={() => setInspector(null)}
                  onUpdated={(updated) => {
                    setTasks((prev) => prev.map((t) => (t._id === updated._id ? updated : t)));
                    setInspector({ kind: 'task_detail', task: updated });
                  }}
                  onDeleteTask={(task, anchorEl) =>
                    setDeleteTarget({
                      kind: 'task',
                      id: task._id,
                      label: task.title,
                      anchorEl
                    })
                  }
                  showToast={showToast}
                />
              )}

              {inspector?.kind === 'task_form' && (
                <BrokerTaskFormInspector
                  prefillDate={inspector.date}
                  prefillTime={inspector.time}
                  leads={leads}
                  staffList={staffList}
                  onClose={() => setInspector(null)}
                  onSaved={() => fetchData(false)}
                  showToast={showToast}
                />
              )}
            </BrokerSplitInspector>
          </div>
        </div>

        <ReConfirmDialog
          open={Boolean(deleteTarget)}
          title={deleteTarget?.kind === 'visit' ? 'Remove Site Visit?' : 'Remove Task?'}
          description={
            deleteTarget
              ? `Permanently delete ${deleteTarget.label} from field operations?`
              : ''
          }
          confirmLabel="Remove"
          destructive
          loading={deleting}
          anchorEl={deleteTarget?.anchorEl || null}
          onConfirm={() => void handleConfirmDelete()}
          onCancel={() => setDeleteTarget(null)}
        />
      </div>
    </MotionConfig>
  );
};
