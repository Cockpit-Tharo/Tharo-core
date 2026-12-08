'use client';

import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { SalonDatePicker } from '../shared/SalonDatePicker';
import { SalonSelect } from '../shared/SalonSelect';
import {
  SALON_MOBILE_CARD_GRID_CLASS,
  SALON_STANDARD_GRID_BREAKPOINTS,
  SALON_STANDARD_GRID_COLS_CLASS,
  SalonAdaptiveFilterDrawer,
  SalonFilterDisclosureSection,
  SalonFiltersToggleButton,
  SalonListPagination,
  SalonToolbarBar,
  SalonToolbarOverflowMenu,
  SalonToolbarPrimaryButton,
  SalonToolbarSearch,
  SalonViewMode,
  paginateSalonItems,
  useSalonDynamicPageSize,
  useSalonFilterController,
} from '../shared/SalonToolbarPrimitives';
import {
  SalonAtlasFilterSection,
  SalonSemanticAtlas,
  SalonZoomCanvas,
  appendAtlasViewOption,
  useSalonAnchorPage,
  useSalonAtlasReturnPulse,
  useSalonGridZoomGesture,
} from '../shared/SalonSemanticAtlas';
import {
  Clock,
  UserPlus,
  Send,
  CheckCircle2,
  XCircle,
  RefreshCw,
  Phone,
  MessageSquare,
  Calendar,
  Sparkles,
  Scissors,
  User,
  AlertCircle,
  X,
  PanelLeftClose,
  Edit2,
  List,
  LayoutGrid,
  Copy,
  Check,
} from 'lucide-react';
import { Tenant } from '@/types';
import { SalonWaitlistEntry, SalonWaitlistStats, SalonService, SalonStaff } from '@/types/salon';
import { apiClient } from '@/lib/api';
import { SalonSplitInspector } from '../shared/SalonSplitInspector';
import { SalonKpiStrip, SalonKpiCard } from '../shared/SalonKpiStrip';
import {
  MicroCapsuleBars,
  MicroGradientRing,
  MicroProportionalTrack
} from '@/components/widgets/SalonBentoCharts';
import { SalonPagedForm, SalonPagedFormBlock } from '../shared/SalonPagedForm';
import { SalonConfirmDialog, SalonNoticeToast } from '../shared/SalonConfirmPopover';

interface SalonWaitlistViewProps {
  tenant: Tenant | null;
  isDarkMode: boolean;
  onNavigateToChats?: () => void;
  onNavigateToSchedule?: () => void;
  showKpiWidgets?: boolean;
}

const WAITLIST_LEFT_RAIL_STORAGE_KEY = 'salon_waitlist_left_rail_open';

export const SalonWaitlistView: React.FC<SalonWaitlistViewProps> = ({
  tenant,
  isDarkMode,
  onNavigateToChats,
  onNavigateToSchedule,
  showKpiWidgets = true,
}) => {
  const [waitlist, setWaitlist] = useState<SalonWaitlistEntry[]>([]);
  const [stats, setStats] = useState<SalonWaitlistStats>({
    total: 0,
    waiting: 0,
    notified: 0,
    booked: 0,
    cancelled: 0,
    fillRate: 0
  });
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedSearchQuery, setDebouncedSearchQuery] = useState('');
  const [selectedStatus, setSelectedStatus] = useState<'all' | 'Waiting' | 'Notified' | 'Booked' | 'Cancelled'>('all');
  const [selectedDate, setSelectedDate] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const [viewMode, setViewMode] = useState<SalonViewMode>('table');
  const [openFilterSections, setOpenFilterSections] = useState({
    status: true,
    date: true,
  });

  useEffect(() => {
    setCurrentPage(1);
  }, [searchQuery, selectedStatus, selectedDate]);

  useEffect(() => {
    const trimmed = searchQuery.trim();
    if (!trimmed) {
      setDebouncedSearchQuery('');
      return;
    }
    const timer = window.setTimeout(() => {
      setDebouncedSearchQuery(trimmed);
    }, 220);
    return () => window.clearTimeout(timer);
  }, [searchQuery]);

  // Modals & Popovers
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [editingEntry, setEditingEntry] = useState<SalonWaitlistEntry | null>(null);
  const [isNotifyModalOpen, setIsNotifyModalOpen] = useState(false);
  const [selectedEntry, setSelectedEntry] = useState<SalonWaitlistEntry | null>(null);
  const [entryToDelete, setEntryToDelete] = useState<{
    entry: SalonWaitlistEntry;
    anchorEl: HTMLElement | null;
  } | null>(null);
  const [isDeletingEntry, setIsDeletingEntry] = useState(false);
  const [bookingEntryId, setBookingEntryId] = useState<string | null>(null);
  const [customNotifyMsg, setCustomNotifyMsg] = useState('');
  const [copiedBookingLink, setCopiedBookingLink] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [notice, setNotice] = useState<{ message: string; tone: 'info' | 'success' | 'error' } | null>(null);

  const showNotice = useCallback((message: string, tone: 'info' | 'success' | 'error' = 'info') => {
    setNotice({ message, tone });
    setTimeout(() => setNotice(null), 3600);
  }, []);

  // Live Services & Stylists Catalogs
  const [serviceCatalog, setServiceCatalog] = useState<SalonService[]>([]);
  const [stylistCatalog, setStylistCatalog] = useState<SalonStaff[]>([]);

  // Form State
  const [formData, setFormData] = useState({
    clientName: '',
    clientPhone: '',
    serviceName: '',
    stylistName: 'Any Available Senior Stylist',
    requestedDate: new Date().toISOString().split('T')[0],
    preferredTime: 'Morning (10:00 AM - 1:00 PM)',
    notes: ''
  });

  const fetchCatalogs = useCallback(async () => {
    const [svcRes, staffRes] = await Promise.allSettled([
      apiClient<{ services: SalonService[] }>('/api/salon/services'),
      apiClient<{ staff: SalonStaff[] }>('/api/salon/staff'),
    ]);
    if (svcRes.status === 'fulfilled' && svcRes.value?.services) {
      const svcs = svcRes.value.services;
      setServiceCatalog(svcs);
      setFormData(prev => ({
        ...prev,
        serviceName: prev.serviceName || svcs[0]?.name || ''
      }));
    }
    if (staffRes.status === 'fulfilled' && staffRes.value?.staff) {
      setStylistCatalog(staffRes.value.staff.filter(s => s.isActive !== false));
    }
  }, []);

  const fetchWaitlist = useCallback(async () => {
    try {
      setLoading(true);
      const queryParams = new URLSearchParams();
      if (selectedStatus !== 'all') queryParams.append('status', selectedStatus);
      if (selectedDate) queryParams.append('date', selectedDate);
      if (debouncedSearchQuery) queryParams.append('search', debouncedSearchQuery);

      const res = await apiClient<{ success: boolean; waitlist: SalonWaitlistEntry[]; stats: SalonWaitlistStats }>(
        `/api/salon/waitlist?${queryParams.toString()}`
      );
      if (res && res.waitlist) {
        setWaitlist(res.waitlist);
        if (res.stats) setStats(res.stats);
      }
    } catch (err) {
      console.warn('Could not load waitlist data:', err);
    } finally {
      setLoading(false);
    }
  }, [selectedStatus, selectedDate, debouncedSearchQuery]);

  const fetchWaitlistRef = useRef(fetchWaitlist);
  useEffect(() => {
    fetchWaitlistRef.current = fetchWaitlist;
  }, [fetchWaitlist]);

  useEffect(() => {
    void fetchWaitlist();
  }, [fetchWaitlist]);

  useEffect(() => {
    void fetchCatalogs();
    const handleSalonUpdate = () => {
      void fetchWaitlistRef.current();
      void fetchCatalogs();
    };
    window.addEventListener('salon-data-updated', handleSalonUpdate);
    return () => window.removeEventListener('salon-data-updated', handleSalonUpdate);
  }, [fetchCatalogs]);

  const handleOpenEditEntry = (entry: SalonWaitlistEntry) => {
    setIsNotifyModalOpen(false);
    setSelectedEntry(null);
    setEditingEntry(entry);
    setFormData({
      clientName: entry.clientName,
      clientPhone: entry.clientPhone,
      serviceName: entry.serviceName || serviceCatalog[0]?.name || '',
      stylistName: entry.stylistName || 'Any Available Senior Stylist',
      requestedDate: entry.requestedDate,
      preferredTime: entry.preferredTime || 'Morning (10:00 AM - 1:00 PM)',
      notes: entry.notes || '',
    });
    setIsAddModalOpen(true);
  };

  const handleSaveEntry = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.clientName.trim() || !formData.clientPhone.trim() || !formData.requestedDate) return;

    const matchedSvc = serviceCatalog.find(
      s => s.name.toLowerCase() === (formData.serviceName || '').toLowerCase()
    );
    const matchedStylist = stylistCatalog.find(
      s => s.name.toLowerCase() === (formData.stylistName || '').toLowerCase()
    );
    const payload = {
      ...formData,
      ...(matchedSvc?._id ? { serviceId: matchedSvc._id } : {}),
      ...(matchedStylist?._id ? { stylistId: matchedStylist._id } : {}),
    };

    try {
      setSubmitting(true);
      if (editingEntry) {
        await apiClient(`/api/salon/waitlist/${editingEntry._id}`, {
          method: 'PUT',
          body: JSON.stringify(payload)
        });
        showNotice(`Updated standby entry for ${formData.clientName}`, 'success');
      } else {
        await apiClient('/api/salon/waitlist', {
          method: 'POST',
          body: JSON.stringify(payload)
        });
        showNotice(`${formData.clientName} added to standby queue`, 'success');
      }
      setIsAddModalOpen(false);
      setEditingEntry(null);
      setFormData({
        clientName: '',
        clientPhone: '',
        serviceName: serviceCatalog[0]?.name || '',
        stylistName: 'Any Available Senior Stylist',
        requestedDate: new Date().toISOString().split('T')[0],
        preferredTime: 'Morning (10:00 AM - 1:00 PM)',
        notes: ''
      });
      fetchWaitlist();
      window.dispatchEvent(new CustomEvent('salon-data-updated'));
    } catch (err: any) {
      showNotice(err?.message || 'Could not save waitlist entry', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleBookFromWaitlist = async (entry: SalonWaitlistEntry) => {
    setBookingEntryId(entry._id);
    try {
      const lowerTime = (entry.preferredTime || '').toLowerCase();
      const startTime = lowerTime.includes('afternoon')
        ? '14:00'
        : lowerTime.includes('evening')
        ? '17:30'
        : '10:00';
      const datePart =
        entry.requestedDate && /^\d{4}-\d{2}-\d{2}$/.test(entry.requestedDate)
          ? entry.requestedDate
          : new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
      const [hh, mm] = startTime.split(':').map((n) => parseInt(n, 10));
      const scheduledDt = new Date(`${datePart}T00:00:00`);
      if (!Number.isNaN(hh) && !Number.isNaN(mm)) {
        scheduledDt.setHours(hh, mm, 0, 0);
      }

      const matchedSvc =
        serviceCatalog.find(
          (s) =>
            (entry.serviceId && s._id === entry.serviceId) ||
            s.name.toLowerCase() === (entry.serviceName || '').toLowerCase()
        ) || serviceCatalog[0];

      const prefersAnyStylist = !entry.stylistName || entry.stylistName.toLowerCase().includes('any');
      const matchedStylist =
        (!prefersAnyStylist &&
          stylistCatalog.find(
            (s) =>
              (entry.stylistId && s._id === entry.stylistId) ||
              s.name.toLowerCase() === entry.stylistName.toLowerCase()
          )) ||
        stylistCatalog.find((s) => s.isActive && s.status !== 'off_duty') ||
        stylistCatalog[0];

      const resolvedStylistName =
        !prefersAnyStylist && entry.stylistName
          ? entry.stylistName
          : matchedStylist?.name || 'Senior Stylist';

      const apptRes = await apiClient<{ success: boolean; appointment?: { _id: string } }>(
        '/api/salon/appointments',
        {
          method: 'POST',
          body: JSON.stringify({
            clientId: entry.clientId,
            clientName: entry.clientName,
            clientPhone: entry.clientPhone,
            serviceId: entry.serviceId || matchedSvc?._id,
            serviceName: entry.serviceName || matchedSvc?.name || 'Salon Consultation',
            serviceCategory: matchedSvc?.category,
            price: matchedSvc?.price ?? 0,
            durationMinutes: matchedSvc?.durationMinutes ?? 45,
            stylistId: matchedStylist?._id,
            stylistName: resolvedStylistName,
            scheduledTime: scheduledDt.toISOString(),
            source: 'waitlist',
            notes: entry.notes ? `From Waitlist: ${entry.notes}` : 'Converted from Standby Waitlist',
          })
        }
      );

      await apiClient(`/api/salon/waitlist/${entry._id}/status`, {
        method: 'PUT',
        body: JSON.stringify({
          status: 'Booked',
          bookedAppointmentId: apptRes?.appointment?._id,
        })
      });
      showNotice(`Booked ${entry.clientName} for ${datePart} at ${startTime}`, 'success');
      fetchWaitlist();
      window.dispatchEvent(new CustomEvent('salon-data-updated'));
    } catch (err: any) {
      showNotice(err?.message || 'Could not convert waitlist entry to appointment', 'error');
    } finally {
      setBookingEntryId(null);
    }
  };

  const getWaitlistBookingUrl = useCallback(
    (entry: SalonWaitlistEntry) => {
      const origin = typeof window !== 'undefined' ? window.location.origin : '';
      const slug = tenant?.slug || 'tharo-salon';
      const params = new URLSearchParams();
      if (entry._id) params.set('waitlistId', entry._id);
      if (entry.requestedDate) params.set('date', entry.requestedDate);
      const matchedSvc = serviceCatalog.find(
        s => s.name.toLowerCase() === (entry.serviceName || '').toLowerCase()
      );
      if (entry.serviceId || matchedSvc?._id) {
        params.set('serviceId', entry.serviceId || matchedSvc!._id);
      }
      if (entry.serviceName) params.set('service', entry.serviceName);
      if (entry.stylistName && !entry.stylistName.toLowerCase().includes('any')) {
        params.set('stylist', entry.stylistName);
      }
      if (entry.clientName) params.set('name', entry.clientName);
      if (entry.clientPhone) params.set('phone', entry.clientPhone);
      return `${origin}/book/${encodeURIComponent(slug)}?${params.toString()}`;
    },
    [tenant?.slug, serviceCatalog]
  );

  const handleOpenNotifyModal = (entry: SalonWaitlistEntry) => {
    if (isNotifyModalOpen && selectedEntry?._id === entry._id) {
      setIsNotifyModalOpen(false);
      return;
    }
    setIsAddModalOpen(false);
    setEditingEntry(null);
    setCopiedBookingLink(false);
    setSelectedEntry(entry);
    const bookingUrl = getWaitlistBookingUrl(entry);
    const hasSpecificStylist =
      entry.stylistName && !entry.stylistName.toLowerCase().includes('any');
    setCustomNotifyMsg(
      `Hi ${entry.clientName}, a styling slot for ${entry.serviceName}${hasSpecificStylist ? ` with ${entry.stylistName}` : ''} on ${entry.requestedDate} (${entry.preferredTime}) has opened at ${tenant?.name || 'our salon'}. Tap your personal link to pick a time & confirm:\n\n${bookingUrl}`
    );
    setIsNotifyModalOpen(true);
  };

  const handleSendWhatsAppNotification = async () => {
    if (!selectedEntry) return;
    try {
      setSubmitting(true);
      await apiClient(`/api/salon/waitlist/${selectedEntry._id}/notify`, {
        method: 'POST',
        body: JSON.stringify({
          message: customNotifyMsg,
          origin: typeof window !== 'undefined' ? window.location.origin : undefined,
          salonSlug: tenant?.slug,
        })
      });
      setIsNotifyModalOpen(false);
      setSelectedEntry(null);
      showNotice(`WhatsApp booking link sent to ${selectedEntry.clientName}`, 'success');
      fetchWaitlist();
      window.dispatchEvent(new CustomEvent('salon-data-updated'));
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Notification dispatch failed';
      showNotice(msg, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const confirmRemoveWaitlistEntry = async () => {
    if (!entryToDelete) return;
    const targetEntry = entryToDelete.entry;
    setIsDeletingEntry(true);
    try {
      await apiClient(`/api/salon/waitlist/${targetEntry._id}`, { method: 'DELETE' });
      showNotice(`${targetEntry.clientName} removed from waitlist`, 'info');
      setEntryToDelete(null);
      fetchWaitlist();
      window.dispatchEvent(new CustomEvent('salon-data-updated'));
    } catch (err: any) {
      showNotice(err?.message || 'Removal failed', 'error');
    } finally {
      setIsDeletingEntry(false);
    }
  };

  const isWaitlistInspectorOpen = isAddModalOpen || (isNotifyModalOpen && Boolean(selectedEntry));
  const [highlightedWaitlistId, triggerWaitlistPulse] = useSalonAtlasReturnPulse();
  const waitlistCanvasRef = useRef<HTMLDivElement>(null);
  const filterController = useSalonFilterController(
    WAITLIST_LEFT_RAIL_STORAGE_KEY,
    true,
    isWaitlistInspectorOpen
  );
  useSalonGridZoomGesture({
    containerRef: waitlistCanvasRef,
    isGrid: viewMode === 'grid',
    isAtlas: viewMode === 'atlas',
    onZoomOut: () => setViewMode('atlas'),
    onZoomIn: () => setViewMode('grid'),
  });
  const dynamicPageSize = useSalonDynamicPageSize({
    viewMode,
    isFilterRailDocked: filterController.isInlineDocked,
    isRightInspectorOpen: isWaitlistInspectorOpen,
    hasKpiRow: showKpiWidgets,
    tableRowHeight: 60,
    gridCardHeight: 138,
    mobileCardHeight: 108,
    maxGridCols: 4,
    containerRef: waitlistCanvasRef,
    gridBreakpoints: SALON_STANDARD_GRID_BREAKPOINTS,
  });
  useSalonAnchorPage({
    items: waitlist,
    getItemId: (e) => e._id,
    activeId: highlightedWaitlistId || (isAddModalOpen ? editingEntry?._id : selectedEntry?._id),
    pageSize: dynamicPageSize,
    currentPage,
    onPageChange: setCurrentPage,
    isActive: viewMode !== 'atlas',
  });
  const { pagedItems: paginatedWaitlist } = useMemo(
    () => paginateSalonItems(waitlist, currentPage, dynamicPageSize),
    [waitlist, currentPage, dynamicPageSize]
  );
  const activeWaitlistFilterCount = (selectedStatus !== 'all' ? 1 : 0) + (selectedDate ? 1 : 0);

  const handleCloseWaitlistDrawer = () => {
    if (filterController.mode === 'docked') {
      filterController.toggleFilters();
    } else {
      filterController.closeOverlay();
    }
  };

  const handleResetWaitlistFilters = () => {
    setSelectedStatus('all');
    setSelectedDate('');
    setSearchQuery('');
  };

  const [waitlistNowMs] = useState<number>(() => Date.now());
  const waitlistPulse = useMemo(() => {
    const priceMap = new Map<string, number>();
    serviceCatalog.forEach((s) => {
      priceMap.set(s.name.toLowerCase(), Number(s.price || 0));
    });
    const activeEntries = waitlist.filter((w) => w.status === 'Waiting' || w.status === 'Notified');
    let safe = 0;
    let watch = 0;
    let risk = 0;
    let waitingValue = 0;
    let notifiedValue = 0;

    activeEntries.forEach((w) => {
      const mins = w.createdAt ? Math.max(0, Math.round((waitlistNowMs - new Date(w.createdAt).getTime()) / 60000)) : 8;
      if (mins > 20) risk += 1;
      else if (mins >= 10) watch += 1;
      else safe += 1;

      const matchedPrice = priceMap.get((w.serviceName || '').toLowerCase()) || 850;
      if (w.status === 'Notified') notifiedValue += matchedPrice;
      else waitingValue += matchedPrice;
    });

    const standbyRevenue = waitingValue + notifiedValue;
    const activeTotal = Math.max(stats.waiting + stats.notified, 1);
    const notifiedPct = Math.round((stats.notified / activeTotal) * 100);
    return { safe, watch, risk, waitingValue, notifiedValue, standbyRevenue, notifiedPct };
  }, [waitlist, serviceCatalog, stats.waiting, stats.notified, waitlistNowMs]);

  return (
    <div className="flex-1 min-w-0 space-y-3 lg:space-y-0 lg:h-full lg:flex lg:flex-col lg:min-h-0 lg:overflow-hidden @container animate-in fade-in duration-200">
      {/* ── Bento Micro-Visual KPI Strip (4 Cards) ── */}
      <SalonKpiStrip visible={showKpiWidgets}>
        <SalonKpiCard
          label="Wait Aging & Risk"
          value={stats.waiting}
          tone={waitlistPulse.risk > 0 ? 'coral' : stats.waiting > 0 ? 'amber' : 'teal'}
          badge={waitlistPulse.risk > 0 ? `${waitlistPulse.risk} >20m risk` : 'Within SLA'}
          subtext={`<10m: ${waitlistPulse.safe} · 10-20m: ${waitlistPulse.watch} · >20m: ${waitlistPulse.risk}`}
          tooltip={`Standby aging breakdown — Safe (<10m): ${waitlistPulse.safe}, Watch (10-20m): ${waitlistPulse.watch}, Walk-out risk (>20m): ${waitlistPulse.risk}`}
          bottomVisual={
            <MicroProportionalTrack
              segments={[
                { pct: (waitlistPulse.safe / Math.max(waitlistPulse.safe + waitlistPulse.watch + waitlistPulse.risk, 1)) * 100, tone: 'teal', label: '<10m' },
                { pct: (waitlistPulse.watch / Math.max(waitlistPulse.safe + waitlistPulse.watch + waitlistPulse.risk, 1)) * 100, tone: 'amber', label: '10-20m' },
                { pct: (waitlistPulse.risk / Math.max(waitlistPulse.safe + waitlistPulse.watch + waitlistPulse.risk, 1)) * 100, tone: 'coral', label: '>20m' },
              ]}
            />
          }
          onClick={() => {
            setSelectedStatus((prev) => (prev === 'Waiting' ? 'all' : 'Waiting'));
            setCurrentPage(1);
          }}
          isActive={selectedStatus === 'Waiting'}
        />
        <SalonKpiCard
          label="Unanswered Slot Alerts"
          value={stats.notified}
          tone="sky"
          badge="WhatsApp"
          subtext="Notified · Awaiting guest reply"
          tooltip={`${stats.notified} guests notified via WhatsApp out of ${stats.waiting + stats.notified} active waitlist entries`}
          microVisual={<MicroGradientRing pct={waitlistPulse.notifiedPct} tone="sky" />}
          onClick={() => {
            setSelectedStatus((prev) => (prev === 'Notified' ? 'all' : 'Notified'));
            setCurrentPage(1);
          }}
          isActive={selectedStatus === 'Notified'}
        />
        <SalonKpiCard
          label="Standby Queue Value"
          value={`₹${waitlistPulse.standbyRevenue.toLocaleString('en-IN')}`}
          tone="blue"
          badge={`${stats.total} total`}
          subtext={`₹${waitlistPulse.waitingValue.toLocaleString('en-IN')} waiting · ₹${waitlistPulse.notifiedValue.toLocaleString('en-IN')} alerted`}
          tooltip={`Estimated revenue waiting in lobby matched to active service catalog (${stats.waiting + stats.notified} active guests)`}
          microVisual={
            <MicroCapsuleBars
              tone="blue"
              labels={['Waiting ₹', 'Notified ₹', 'Total ₹']}
              values={[
                Math.max(100, waitlistPulse.waitingValue),
                Math.max(100, waitlistPulse.notifiedValue),
                Math.max(100, waitlistPulse.standbyRevenue)
              ]}
            />
          }
          onClick={() => {
            setSelectedStatus('all');
            setCurrentPage(1);
          }}
        />
        <SalonKpiCard
          label="Slot Fill Conversion"
          value={`${stats.fillRate}%`}
          tone="teal"
          badge={`${stats.booked} seated`}
          subtext={`${stats.cancelled} dropped · Tap to view booked`}
          tooltip={`Converted to chair: ${stats.booked} · Dropped/Cancelled: ${stats.cancelled} · Overall fill rate: ${stats.fillRate}%`}
          microVisual={<MicroGradientRing pct={stats.fillRate} tone="teal" />}
          onClick={() => {
            setSelectedStatus((prev) => (prev === 'Booked' ? 'all' : 'Booked'));
            setCurrentPage(1);
          }}
          isActive={selectedStatus === 'Booked'}
        />
      </SalonKpiStrip>

      {/* ── ADAPTIVE LEFT FILTERS DRAWER + WAITLIST WORKSPACE ── */}
      <div className="relative flex items-start lg:items-stretch lg:flex-1 lg:min-h-0 lg:overflow-hidden min-w-0">
        <SalonAdaptiveFilterDrawer
          mode={filterController.mode}
          isDockedOpen={filterController.isDockedOpen}
          isOverlayOpen={filterController.isOverlayOpen}
          onCloseOverlay={filterController.closeOverlay}
          ariaLabel="Waitlist Filters and Operations"
        >
          <div className="flex flex-col h-full min-h-0 overflow-hidden">
                  {/* Pinned Header + Search */}
                  <div className="p-3 pb-2.5 space-y-2.5 shrink-0">
                    <div className="flex items-center justify-between gap-2 px-0.5">
                      <h3 className="text-[13.5px] font-semibold tracking-tight text-slate-900 dark:text-white truncate">
                        Filters
                      </h3>
                      <div className="flex items-center gap-1 shrink-0">
                        {(activeWaitlistFilterCount > 0 || searchQuery.trim() !== '') && (
                          <button
                            type="button"
                            onClick={handleResetWaitlistFilters}
                            className="tahoe-touch-target relative text-[11px] font-medium text-teal-700 dark:text-teal-400 hover:underline px-1.5 py-0.5 rounded-lg cursor-pointer"
                          >
                            Reset
                          </button>
                        )}
                        {filterController.mode !== 'overlay' && (
                          <button
                            type="button"
                            onClick={handleCloseWaitlistDrawer}
                            title="Close Filters Sidebar"
                            aria-label="Close Filters Sidebar"
                            className="tahoe-touch-target relative w-7 h-7 rounded-xl inline-flex items-center justify-center text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-white hover:bg-white/70 dark:hover:bg-white/[0.08] transition cursor-pointer"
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
                  </div>

                  {/* Scrollable Disclosure Sections (all ON by default) */}
                  <div className="px-3 pt-1 pb-3 space-y-2.5 min-h-0 overflow-y-auto overscroll-contain scrollbar-none">
                    <SalonAtlasFilterSection
                      layoutId="salon-waitlist-atlas"
                      domainLabel="Status"
                      hasDateValues
                      isVisible={viewMode === 'atlas'}
                    />

                    <SalonFilterDisclosureSection
                      title="Queue Status"
                      summary={!openFilterSections.status && selectedStatus !== 'all' ? selectedStatus : undefined}
                      isOpen={openFilterSections.status}
                      onToggle={() => setOpenFilterSections(prev => ({ ...prev, status: !prev.status }))}
                    >
                      <div className="space-y-0.5">
                        {([
                          { value: 'all', label: 'All Entries', count: stats.total },
                          { value: 'Waiting', label: 'Waiting', count: stats.waiting },
                          { value: 'Notified', label: 'Notified', count: stats.notified },
                          { value: 'Booked', label: 'Booked', count: stats.booked },
                          { value: 'Cancelled', label: 'Cancelled', count: stats.cancelled },
                        ] as const).map(item => {
                          const active = selectedStatus === item.value;
                          return (
                            <button
                              key={item.value}
                              type="button"
                              onClick={() => setSelectedStatus(item.value)}
                              className={`tahoe-touch-target relative w-full min-h-[38px] sm:min-h-[30px] px-2.5 py-1.5 rounded-xl flex items-center justify-between text-left text-[12.5px] transition cursor-pointer ${
                                active
                                  ? 'bg-white/88 dark:bg-white/[0.11] text-[#0f766e] dark:text-teal-300 font-semibold shadow-[0_1px_3px_rgba(15,23,42,0.06),inset_0_1px_0_rgba(255,255,255,0.95)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.14)]'
                                  : 'text-slate-700 dark:text-slate-300 hover:bg-white/55 dark:hover:bg-white/[0.06]'
                              }`}
                            >
                              <span className="truncate">{item.label}</span>
                              <span className="text-[11px] tabular-nums opacity-70">{item.count}</span>
                            </button>
                          );
                        })}
                      </div>
                    </SalonFilterDisclosureSection>
                  </div>
          </div>
        </SalonAdaptiveFilterDrawer>

        <div className="flex-1 min-w-0 space-y-3 lg:space-y-0 lg:flex lg:flex-col lg:min-h-0 lg:overflow-hidden lg:gap-3 @container">
          {/* Unified Responsive Toolbar */}
          <SalonToolbarBar className="shrink-0">
            <div className="flex items-center gap-2 min-w-0 flex-1">
              {!filterController.isInlineDocked && (
                <SalonFiltersToggleButton
                  isOpen={filterController.isFilterVisible}
                  onClick={filterController.toggleFilters}
                  activeCount={activeWaitlistFilterCount}
                  compact={filterController.isToolbarCompact}
                />
              )}

              {filterController.showToolbarSearch && (
                <SalonToolbarSearch
                  value={searchQuery}
                  onChange={setSearchQuery}
                  placeholder="Search client, service, stylist"
                  enableSlashShortcut
                  compact={filterController.isSearchCompact}
                  className="flex-1 min-w-0 max-w-[320px]"
                />
              )}
            </div>

            <div className="flex items-center gap-1.5 shrink-0 ml-auto">
              <SalonListPagination
                totalItems={waitlist.length}
                currentPage={currentPage}
                pageSize={dynamicPageSize}
                onPageChange={setCurrentPage}
                onOpenAtlas={() => setViewMode('atlas')}
              />
              <SalonToolbarOverflowMenu
                items={[
                  {
                    id: 'refresh-waitlist',
                    label: 'Refresh Waitlist',
                    title: 'Refresh Waitlist',
                    icon: (
                      <RefreshCw
                        className={`w-4 h-4 shrink-0 ${loading ? 'animate-spin text-teal-700 dark:text-teal-400' : ''}`}
                      />
                    ),
                    onClick: fetchWaitlist,
                  },
                ]}
                viewToggle={{
                  layoutId: 'salon-waitlist-view-mode',
                  ariaLabel: 'Waitlist view mode',
                  value: viewMode,
                  onChange: (next) => setViewMode(next as SalonViewMode),
                  options: appendAtlasViewOption([
                    { value: 'table', label: 'Table View', icon: <List className="w-3.5 h-3.5 shrink-0" /> },
                    { value: 'grid', label: 'Grid View', icon: <LayoutGrid className="w-3.5 h-3.5 shrink-0" /> },
                  ]),
                }}
              />
              {!(isAddModalOpen && !editingEntry) && (
                <SalonToolbarPrimaryButton
                  icon={<UserPlus className="w-3.5 h-3.5" />}
                  label="Add to Waitlist"
                  mobileLabel="Add"
                  compact={filterController.isToolbarCompact}
                  onClick={() => {
                    setIsNotifyModalOpen(false);
                    if (isAddModalOpen && editingEntry) {
                      setEditingEntry(null);
                      setFormData({
                        clientName: '',
                        clientPhone: '',
                        serviceName: serviceCatalog[0]?.name || '',
                        stylistName: 'Any Available Senior Stylist',
                        requestedDate: new Date().toISOString().split('T')[0],
                        preferredTime: 'Morning (10:00 AM - 1:00 PM)',
                        notes: ''
                      });
                      return;
                    }
                    setEditingEntry(null);
                    setIsAddModalOpen(prev => !prev);
                  }}
                  isActive={isAddModalOpen}
                />
              )}
            </div>
          </SalonToolbarBar>

      {/* ── Waitlist Queue Table (Desktop) / Grid / Cards (Mobile) ── */}
      <div className={`h-fit max-h-full lg:min-h-0 flex flex-col rounded-2xl overflow-hidden ${viewMode === 'table' || waitlist.length === 0 ? 'salon-tahoe-table-shell' : ''}`}>
        {viewMode === 'atlas' && waitlist.length > 0 ? (
          <div ref={waitlistCanvasRef} className="p-3.5 sm:p-4 lg:flex-1 lg:min-h-0 lg:overflow-y-auto overscroll-contain scrollbar-none @container">
            <SalonSemanticAtlas
              layoutId="salon-waitlist-atlas"
              domainLabel="Status"
              gridPageSize={dynamicPageSize}
              items={waitlist.map((entry, index) => ({
                id: entry._id,
                index,
                title: entry.clientName,
                subtitle: [entry.serviceName, entry.preferredTime].filter(Boolean).join(' · '),
                metric: entry.stylistName === 'Any Available Senior Stylist' ? 'Any Stylist' : entry.stylistName,
                statusLabel: entry.status,
                secondaryBadge: entry.preferredTime || 'Flexible',
                statusTone:
                  entry.status === 'Booked'
                    ? 'teal'
                    : entry.status === 'Waiting'
                    ? 'amber'
                    : entry.status === 'Cancelled'
                    ? 'rose'
                    : 'neutral',
                domainGroup: entry.status || 'Waiting',
                dateValue: entry.requestedDate,
                isSelected: editingEntry?._id === entry._id && isAddModalOpen,
              }))}
              onSelectItem={(item, targetPage) => {
                const target = waitlist[item.index];
                setCurrentPage(targetPage);
                setViewMode('grid');
                triggerWaitlistPulse(item.id);
                if (target) handleOpenEditEntry(target);
              }}
              onFocusGroup={(groupKey) => {
                if (
                  groupKey === 'Waiting' ||
                  groupKey === 'Notified' ||
                  groupKey === 'Booked' ||
                  groupKey === 'Cancelled'
                ) {
                  setSelectedStatus(groupKey);
                  setCurrentPage(1);
                }
                setViewMode('grid');
              }}
              onExitAtlas={() => setViewMode('grid')}
            />
          </div>
        ) : viewMode === 'grid' && waitlist.length > 0 ? (
          <div ref={waitlistCanvasRef} className="lg:flex-1 lg:min-h-0 lg:overflow-y-auto overscroll-contain scrollbar-none @container">
            <SalonZoomCanvas modeKey="waitlist-grid">
            <div className={`${SALON_STANDARD_GRID_COLS_CLASS} p-2.5 sm:p-3`}>
            {paginatedWaitlist.map(entry => (
              <div
                key={`grid_${entry._id}`}
                className={`p-2.5 sm:p-3 rounded-2xl salon-tahoe-grid-card flex flex-col justify-between gap-1.5 ${highlightedWaitlistId === entry._id ? 'salon-atlas-target-ring' : ''}`}
              >
                <div className="space-y-1.5">
                  <div className="flex items-start justify-between gap-1.5">
                    <div className="min-w-0">
                      <div className="font-bold text-xs text-slate-900 dark:text-white whitespace-normal break-words leading-snug">
                        {entry.clientName}
                      </div>
                      <div className="text-[10.5px] text-slate-500 tabular-nums flex items-center gap-1 mt-0.5">
                        <Phone className="w-3 h-3 shrink-0" />
                        <span>{entry.clientPhone}</span>
                      </div>
                    </div>

                    <span
                      className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[10px] font-semibold border shrink-0 ${
                        entry.status === 'Waiting'
                          ? 'bg-amber-50 text-amber-700 border-amber-200/80 dark:bg-white/[0.05] dark:text-zinc-200 dark:border-white/[0.1]'
                          : entry.status === 'Notified'
                          ? 'bg-sky-50 text-sky-700 border-sky-200/80 dark:bg-white/[0.05] dark:text-zinc-200 dark:border-white/[0.1]'
                          : entry.status === 'Booked'
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200/80 dark:bg-white/[0.05] dark:text-zinc-200 dark:border-white/[0.1]'
                          : 'bg-slate-100 dark:bg-white/[0.04] text-slate-600 dark:text-zinc-400 border-slate-200 dark:border-white/[0.09]'
                      }`}
                    >
                      <span
                        className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                          entry.status === 'Waiting'
                            ? 'bg-amber-500 dark:bg-amber-400'
                            : entry.status === 'Notified'
                            ? 'bg-sky-500 dark:bg-sky-400'
                            : entry.status === 'Booked'
                            ? 'bg-emerald-500 dark:bg-emerald-400'
                            : 'bg-slate-400 dark:bg-zinc-500'
                        }`}
                      />
                      <span>{entry.status}</span>
                    </span>
                  </div>

                  <div className="px-2 py-1.5 rounded-xl salon-tahoe-inset-well text-[10.5px] space-y-0.5">
                    <div className="flex items-start justify-between gap-2">
                      <span className="text-slate-400 shrink-0">Service</span>
                      <span
                        className="font-semibold text-slate-800 dark:text-zinc-200 text-right whitespace-normal break-words leading-snug"
                        title={entry.serviceName}
                      >
                        {entry.serviceName}
                      </span>
                    </div>
                    <div className="flex items-start justify-between gap-2">
                      <span className="text-slate-400 shrink-0">Stylist</span>
                      <span
                        className="font-semibold text-slate-800 dark:text-zinc-200 text-right whitespace-normal break-words leading-snug"
                        title={entry.stylistName}
                      >
                        {entry.stylistName}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2 tabular-nums">
                      <span className="text-slate-400 shrink-0">Slot</span>
                      <span className="font-medium text-slate-800 dark:text-zinc-300 text-right">
                        {entry.requestedDate} · {entry.preferredTime}
                      </span>
                    </div>
                    {entry.notes && (
                      <div
                        className="text-[10.5px] text-slate-500 pt-1 border-t border-slate-100 dark:border-white/[0.09] whitespace-normal break-words leading-snug max-h-12 overflow-y-auto overscroll-contain scrollbar-none"
                        title={entry.notes}
                      >
                        {entry.notes}
                      </div>
                    )}
                  </div>
                </div>

                <div className="pt-1.5 border-t border-slate-200/70 dark:border-white/[0.09] flex flex-wrap items-center justify-end gap-1">
                  {entry.status !== 'Booked' && (
                    <button
                      type="button"
                      onClick={() => handleOpenNotifyModal(entry)}
                      className="tahoe-touch-target relative flex-1 min-h-[34px] sm:min-h-0 py-1 px-2 rounded-lg bg-slate-50 hover:bg-slate-100 dark:bg-white/[0.06] dark:hover:bg-white/[0.11] border border-slate-200/80 dark:border-white/[0.12] text-slate-700 dark:text-zinc-200 font-semibold text-[10.5px] flex items-center justify-center gap-1 transition cursor-pointer"
                    >
                      <Send className="w-3 h-3" />
                      <span>Notify</span>
                    </button>
                  )}
                  {entry.status !== 'Booked' && (
                    <button
                      type="button"
                      disabled={bookingEntryId === entry._id}
                      onClick={() => handleBookFromWaitlist(entry)}
                      className="tahoe-touch-target relative min-h-[34px] sm:min-h-0 px-2 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 dark:bg-white/[0.1] dark:hover:bg-white/[0.16] border border-transparent dark:border-white/[0.14] text-white dark:text-zinc-100 font-semibold text-[10.5px] flex items-center gap-1 transition cursor-pointer disabled:opacity-50"
                    >
                      <CheckCircle2 className="w-3 h-3" />
                      <span>{bookingEntryId === entry._id ? 'Booking...' : 'Book'}</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => handleOpenEditEntry(entry)}
                    title="Edit waitlist entry"
                    aria-label={`Edit ${entry.clientName}`}
                    className="tahoe-touch-target relative min-h-[34px] min-w-[34px] sm:min-h-0 sm:min-w-0 p-1 rounded-lg border border-slate-200 dark:border-white/[0.12] text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 inline-flex items-center justify-center transition cursor-pointer"
                  >
                    <Edit2 className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    onClick={(e) => setEntryToDelete({ entry, anchorEl: e.currentTarget })}
                    title="Remove from waitlist"
                    aria-label={`Remove ${entry.clientName}`}
                    className="tahoe-touch-target relative min-h-[34px] min-w-[34px] sm:min-h-0 sm:min-w-0 p-1 rounded-lg border border-slate-200 dark:border-white/[0.12] text-slate-400 hover:text-rose-600 inline-flex items-center justify-center transition cursor-pointer"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </div>
              </div>
            ))}
            </div>
            </SalonZoomCanvas>
          </div>
        ) : (
        <div ref={waitlistCanvasRef} className="@container flex-1 min-h-0 flex flex-col">
        {/* Desktop Table View */}
        <div className="hidden md:block overflow-x-auto lg:flex-1 lg:min-h-0 lg:overflow-y-auto overscroll-contain scrollbar-none">
          <table className="w-full text-left border-collapse text-xs">
            <thead className="sticky top-0 z-10 bg-slate-50/95 dark:bg-[#16171e]/95 backdrop-blur-sm">
              <tr className="border-b border-slate-100 dark:border-white/[0.08] bg-slate-50/70 dark:bg-[#181920]/70 text-slate-500 dark:text-slate-400 font-semibold text-[11px]">
                <th className="py-2.5 px-3 @[960px]:px-4 text-center align-middle whitespace-nowrap">Client</th>
                <th className="hidden @[640px]:table-cell py-2.5 px-2.5 @[960px]:px-4 text-center align-middle whitespace-nowrap">Requested Service &amp; Stylist</th>
                <th className="py-2.5 px-2.5 @[960px]:px-4 text-center align-middle whitespace-nowrap">Date &amp; Slot</th>
                <th className="hidden @[920px]:table-cell py-2.5 px-2.5 @[960px]:px-4 text-center align-middle whitespace-nowrap">Notes</th>
                <th className="hidden @[540px]:table-cell py-2.5 px-2.5 @[960px]:px-4 text-center align-middle whitespace-nowrap">Status</th>
                <th className="py-2.5 pl-2 pr-3 @[960px]:px-4 text-center align-middle whitespace-nowrap">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-white/[0.06]">
              {waitlist.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-slate-400">
                    <Clock className="w-8 h-8 mx-auto mb-2 opacity-30" />
                    <p className="font-semibold text-xs">No clients currently on standby in this view.</p>
                    <p className="text-[11px] mt-0.5">Click "Add to Waitlist" to queue a client for slot openings.</p>
                  </td>
                </tr>
              ) : (
                paginatedWaitlist.map(entry => (
                  <tr key={entry._id} className="hover:bg-slate-50/70 dark:hover:bg-white/[0.05] transition">
                    {/* Client */}
                    <td className="py-2.5 px-3 @[960px]:px-4 text-left align-middle">
                      <div className="font-bold text-slate-900 dark:text-white break-words leading-snug">{entry.clientName}</div>
                      <div className="text-[11px] tabular-nums text-slate-400 flex items-center gap-1 mt-0.5">
                        <Phone className="w-3 h-3 text-slate-400 shrink-0" />
                        <span className="break-words">{entry.clientPhone}</span>
                      </div>
                      <div className="text-[10.5px] text-slate-500 dark:text-slate-400 break-words leading-snug mt-0.5 @[640px]:hidden">
                        <span className="font-semibold text-slate-600 dark:text-slate-300">Requested Service &amp; Stylist:</span> {entry.serviceName} · {entry.stylistName}
                      </div>
                      {entry.notes && (
                        <div
                          className="text-[10.5px] text-slate-500 dark:text-slate-400 break-words leading-snug mt-0.5 @[920px]:hidden max-h-14 overflow-y-auto overscroll-contain scrollbar-none"
                          title={entry.notes}
                        >
                          <span className="font-semibold text-slate-600 dark:text-slate-300">Notes:</span> {entry.notes}
                        </div>
                      )}
                    </td>

                    {/* Service & Stylist */}
                    <td className="hidden @[640px]:table-cell py-2.5 px-2.5 @[960px]:px-4 text-center align-middle">
                      <div className="font-semibold text-slate-800 dark:text-zinc-200 inline-flex items-start justify-center gap-1.5 min-w-0">
                        <Scissors className="w-3.5 h-3.5 text-slate-500 dark:text-zinc-400 shrink-0 mt-0.5" />
                        <span className="break-words leading-snug min-w-0">{entry.serviceName}</span>
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5 break-words leading-snug">
                        Stylist: <span className="font-semibold">{entry.stylistName}</span>
                      </div>
                    </td>

                    {/* Date & Time Slot */}
                    <td className="py-2.5 px-2.5 @[960px]:px-4 text-center align-middle">
                      <div className="tabular-nums text-slate-800 dark:text-zinc-200 font-semibold inline-flex items-center justify-center gap-1.5">
                        <Calendar className="w-3.5 h-3.5 text-slate-500 dark:text-zinc-400 shrink-0" />
                        <span>{entry.requestedDate}</span>
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5 break-words leading-snug">
                        {entry.preferredTime}
                      </div>
                      <div className="mt-1 flex items-center justify-center gap-1 @[540px]:hidden">
                        <span className="text-[10px] font-semibold text-slate-500 dark:text-zinc-400">Status:</span>
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-semibold border ${
                            entry.status === 'Waiting'
                              ? 'bg-amber-50 text-amber-700 border-amber-200/80 dark:bg-white/[0.05] dark:text-zinc-200 dark:border-white/[0.1]'
                              : entry.status === 'Notified'
                              ? 'bg-sky-50 text-sky-700 border-sky-200/80 dark:bg-white/[0.05] dark:text-zinc-200 dark:border-white/[0.1]'
                              : entry.status === 'Booked'
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200/80 dark:bg-white/[0.05] dark:text-zinc-200 dark:border-white/[0.1]'
                              : 'bg-slate-100 dark:bg-white/[0.04] text-slate-600 dark:text-zinc-400 border-transparent dark:border-white/[0.08]'
                          }`}
                        >
                          {entry.status}
                        </span>
                      </div>
                    </td>

                    {/* Notes */}
                    <td className="hidden @[920px]:table-cell py-2.5 px-2.5 @[960px]:px-4 text-center align-middle">
                      <div
                        className="text-[11px] text-slate-600 dark:text-zinc-300 break-words leading-snug max-h-14 overflow-y-auto overscroll-contain scrollbar-none"
                        title={entry.notes}
                      >
                        {entry.notes || <span className="text-slate-400">No notes</span>}
                      </div>
                      {entry.notifiedAt && (
                        <div className="text-[10px] text-slate-500 dark:text-zinc-400 mt-0.5 font-medium">
                          Notified {new Date(entry.notifiedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        </div>
                      )}
                    </td>

                    {/* Status Badge */}
                    <td className="hidden @[540px]:table-cell py-2.5 px-2.5 @[960px]:px-4 text-center align-middle">
                      <span
                        className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-[10.5px] font-semibold border ${
                          entry.status === 'Waiting'
                            ? 'bg-amber-50 text-amber-700 border-amber-200/80 dark:bg-white/[0.05] dark:text-zinc-200 dark:border-white/[0.1]'
                            : entry.status === 'Notified'
                            ? 'bg-sky-50 text-sky-700 border-sky-200/80 dark:bg-white/[0.05] dark:text-zinc-200 dark:border-white/[0.1]'
                            : entry.status === 'Booked'
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200/80 dark:bg-white/[0.05] dark:text-zinc-200 dark:border-white/[0.1]'
                            : 'bg-slate-100 dark:bg-white/[0.04] text-slate-600 dark:text-zinc-400 border-transparent dark:border-white/[0.08]'
                        }`}
                      >
                        <span
                          className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                            entry.status === 'Waiting'
                              ? 'bg-amber-500 dark:bg-amber-400'
                              : entry.status === 'Notified'
                              ? 'bg-sky-500 dark:bg-sky-400'
                              : entry.status === 'Booked'
                              ? 'bg-emerald-500 dark:bg-emerald-400'
                              : 'bg-slate-400 dark:bg-zinc-500'
                          }`}
                        />
                        <span>{entry.status}</span>
                      </span>
                    </td>

                    {/* Actions */}
                    <td className="py-2.5 pl-2 pr-3 @[960px]:px-4 text-center align-middle whitespace-nowrap">
                      <div className="inline-flex flex-nowrap items-center justify-center gap-1 whitespace-nowrap">
                        {entry.status !== 'Booked' && (
                          <button
                            type="button"
                            onClick={() => handleOpenNotifyModal(entry)}
                            title="Dispatch slot availability WhatsApp"
                            className="tahoe-touch-target relative px-1.5 @[800px]:px-2 py-1 rounded-lg bg-slate-50 hover:bg-slate-100 dark:bg-white/[0.06] dark:hover:bg-white/[0.11] border border-slate-200/80 dark:border-white/[0.12] text-slate-700 dark:text-zinc-200 font-semibold text-[11px] flex items-center gap-1 transition cursor-pointer"
                          >
                            <Send className="w-3 h-3" />
                            <span className="hidden @[680px]:inline">Notify</span>
                          </button>
                        )}

                        {entry.status !== 'Booked' && (
                          <button
                            type="button"
                            disabled={bookingEntryId === entry._id}
                            onClick={() => handleBookFromWaitlist(entry)}
                            title="Create confirmed appointment and mark Booked"
                            className="tahoe-touch-target relative px-1.5 @[800px]:px-2 py-1 rounded-lg bg-slate-50 hover:bg-slate-100 dark:bg-white/[0.08] dark:hover:bg-white/[0.14] border border-slate-200/80 dark:border-white/[0.14] text-slate-800 dark:text-zinc-100 font-semibold text-[11px] flex items-center gap-1 transition cursor-pointer disabled:opacity-50"
                          >
                            <CheckCircle2 className="w-3 h-3" />
                            <span className="hidden @[680px]:inline">{bookingEntryId === entry._id ? 'Booking...' : 'Book'}</span>
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => handleOpenEditEntry(entry)}
                          title="Edit waitlist entry"
                          aria-label={`Edit ${entry.clientName}`}
                          className="tahoe-touch-target relative p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-white/[0.08] text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 transition cursor-pointer"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>

                        <button
                          type="button"
                          onClick={(e) => setEntryToDelete({ entry, anchorEl: e.currentTarget })}
                          title="Remove from queue"
                          aria-label={`Remove ${entry.clientName}`}
                          className="tahoe-touch-target relative p-1 rounded-lg hover:bg-rose-50 dark:hover:bg-rose-950/50 text-slate-400 hover:text-rose-600 transition cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Mobile Responsive Cards View */}
        {waitlist.length === 0 ? (
          <div className="md:hidden py-10 text-center text-slate-400 p-4">
            <Clock className="w-8 h-8 mx-auto mb-2 opacity-30" />
            <p className="font-semibold text-xs">No clients on standby queue.</p>
          </div>
        ) : (
          <div className={`${SALON_MOBILE_CARD_GRID_CLASS} p-2`}>
            {paginatedWaitlist.map(entry => (
              <div key={entry._id} className="p-2.5 rounded-xl salon-tahoe-grid-card flex flex-col justify-between gap-1.5">
                <div className="space-y-1.5">
                  <div className="flex items-start justify-between gap-1.5">
                    <div className="min-w-0 flex-1">
                      <div className="font-bold text-[13px] text-slate-900 dark:text-white break-words leading-snug">{entry.clientName}</div>
                      <div className="text-[11px] text-slate-500 tabular-nums flex items-center gap-1 mt-0.5">
                        <Phone className="w-3 h-3 shrink-0" />
                        <span className="break-all">{entry.clientPhone}</span>
                      </div>
                    </div>

                    <span
                      className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[10px] font-semibold border shrink-0 ${
                        entry.status === 'Waiting'
                          ? 'bg-amber-50 text-amber-700 border-amber-200/80 dark:bg-white/[0.05] dark:text-zinc-200 dark:border-white/[0.1]'
                          : entry.status === 'Notified'
                          ? 'bg-sky-50 text-sky-700 border-sky-200/80 dark:bg-white/[0.05] dark:text-zinc-200 dark:border-white/[0.1]'
                          : entry.status === 'Booked'
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200/80 dark:bg-white/[0.05] dark:text-zinc-200 dark:border-white/[0.1]'
                          : 'bg-slate-100 dark:bg-white/[0.04] text-slate-600 dark:text-zinc-400 border-transparent dark:border-white/[0.08]'
                      }`}
                    >
                      <span
                        className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                          entry.status === 'Waiting'
                            ? 'bg-amber-500 dark:bg-amber-400'
                            : entry.status === 'Notified'
                            ? 'bg-sky-500 dark:bg-sky-400'
                            : entry.status === 'Booked'
                            ? 'bg-emerald-500 dark:bg-emerald-400'
                            : 'bg-slate-400 dark:bg-zinc-500'
                        }`}
                      />
                      <span>{entry.status}</span>
                    </span>
                  </div>

                  <div className="bg-slate-50 dark:bg-[#181920]/70 p-2 rounded-lg border border-slate-100 dark:border-white/[0.09] text-[11px] space-y-0.5">
                    <div className="flex items-start justify-between gap-2">
                      <span className="text-slate-500 shrink-0">Service:</span>
                      <span className="font-semibold text-slate-800 dark:text-zinc-200 text-right min-w-0 break-words leading-snug">{entry.serviceName}</span>
                    </div>
                    <div className="flex items-start justify-between gap-2">
                      <span className="text-slate-500 shrink-0">Stylist:</span>
                      <span className="font-semibold text-slate-800 dark:text-zinc-200 text-right min-w-0 break-words leading-snug">{entry.stylistName}</span>
                    </div>
                    <div className="flex items-start justify-between gap-2">
                      <span className="text-slate-500 shrink-0">Slot:</span>
                      <span className="tabular-nums text-slate-800 dark:text-zinc-200 font-semibold text-right min-w-0 break-words leading-snug">{entry.requestedDate} ({entry.preferredTime})</span>
                    </div>
                    {entry.notes && (
                      <div className="text-[10.5px] text-slate-500 pt-1 border-t border-slate-200/60 dark:border-white/[0.09] break-words leading-snug">
                        Note: {entry.notes}
                      </div>
                    )}
                  </div>
                </div>

                {/* Mobile Action Buttons */}
                <div className="flex flex-wrap items-center justify-end gap-1.5 pt-1 border-t border-slate-100 dark:border-white/[0.07]">
                  {entry.status !== 'Booked' && (
                    <button
                      type="button"
                      onClick={() => handleOpenNotifyModal(entry)}
                      className="tahoe-touch-target relative flex-1 min-w-[96px] min-h-[38px] py-1.5 px-2.5 rounded-xl bg-slate-50 dark:bg-white/[0.06] border border-slate-200 dark:border-white/[0.12] text-slate-700 dark:text-zinc-200 font-semibold text-[11.5px] flex items-center justify-center gap-1 cursor-pointer"
                    >
                      <Send className="w-3 h-3 shrink-0" />
                      <span>Notify</span>
                    </button>
                  )}

                  {entry.status !== 'Booked' && (
                    <button
                      type="button"
                      disabled={bookingEntryId === entry._id}
                      onClick={() => handleBookFromWaitlist(entry)}
                      className="tahoe-touch-target relative min-h-[38px] px-3 py-1.5 rounded-xl bg-slate-900 dark:bg-white/[0.1] border border-transparent dark:border-white/[0.14] text-white dark:text-zinc-100 font-semibold text-[11.5px] flex items-center justify-center gap-1 disabled:opacity-50 cursor-pointer"
                    >
                      <CheckCircle2 className="w-3 h-3 shrink-0" />
                      <span>{bookingEntryId === entry._id ? 'Booking...' : 'Book'}</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => handleOpenEditEntry(entry)}
                    className="tahoe-touch-target relative min-h-[38px] min-w-[38px] p-1.5 rounded-xl border border-slate-200 dark:border-white/[0.12] text-slate-500 hover:text-slate-700 dark:text-slate-300 inline-flex items-center justify-center cursor-pointer"
                    title="Edit waitlist entry"
                    aria-label={`Edit ${entry.clientName}`}
                  >
                    <Edit2 className="w-3.5 h-3.5" />
                  </button>

                  <button
                    type="button"
                    onClick={(e) => setEntryToDelete({ entry, anchorEl: e.currentTarget })}
                    className="tahoe-touch-target relative min-h-[38px] min-w-[38px] p-1.5 rounded-xl border border-slate-200 dark:border-white/[0.12] text-slate-500 hover:text-rose-600 dark:text-slate-300 inline-flex items-center justify-center cursor-pointer"
                    title="Remove from waitlist"
                    aria-label={`Remove ${entry.clientName}`}
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
        </div>
        )}
      </div>
      </div>

      <SalonSplitInspector
        isOpen={isWaitlistInspectorOpen}
        panelKey={
          isAddModalOpen
            ? 'waitlist-add'
            : isNotifyModalOpen && selectedEntry
            ? `waitlist-notify-${selectedEntry._id}`
            : null
        }
        onClose={() => {
          setIsAddModalOpen(false);
          setIsNotifyModalOpen(false);
        }}
        surface="glass"
        size="compact"
        ariaLabel="Waitlist Inspector"
      >
      {/* ── Modal: Add Client to Waitlist ── */}
      {isAddModalOpen && (
        <div className="flex flex-col flex-initial min-h-0 max-h-full overflow-hidden">
          <div className="px-4 py-3.5 flex items-center justify-between shrink-0">
            <div className="flex items-center gap-2 min-w-0">
              <div className="w-8 h-8 rounded-xl bg-teal-50 dark:bg-teal-950/60 border border-teal-200/80 dark:border-teal-800/80 text-teal-600 dark:text-teal-400 flex items-center justify-center shrink-0">
                <UserPlus className="w-4 h-4" />
              </div>
              <h3 className="font-bold text-sm text-slate-900 dark:text-white truncate">
                {editingEntry ? 'Edit Standby Waitlist Entry' : 'Add Client to Standby Waitlist'}
              </h3>
            </div>
            <button
              type="button"
              onClick={() => {
                setIsAddModalOpen(false);
                setEditingEntry(null);
              }}
              aria-label="Close waitlist form"
              className="tahoe-touch-target relative p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-white/70 dark:hover:bg-white/[0.08] cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <SalonPagedForm
            resetKey={`waitlist-add-${isAddModalOpen}-${editingEntry?._id || 'new'}`}
            onSubmit={handleSaveEntry}
            onCancel={() => {
              setIsAddModalOpen(false);
              setEditingEntry(null);
            }}
            submitLabel={editingEntry ? 'Save Waitlist Entry' : 'Add to Standby Queue'}
            submittingLabel={editingEntry ? 'Saving...' : 'Adding...'}
            isSubmitting={submitting}
            footerClassName="!bg-transparent !border-t-0"
            blocks={[
              {
                id: 'wl-client-identity',
                content: (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div className="min-w-0">
                      <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                        Client Full Name *
                      </label>
                      <input
                        type="text"
                        required
                        placeholder="e.g. Meera Kapoor"
                        value={formData.clientName}
                        onChange={e => setFormData({ ...formData, clientName: e.target.value })}
                        className="w-full min-w-0 px-3 py-2 rounded-xl bg-white/82 focus:bg-white dark:bg-white/[0.06] dark:focus:bg-white/[0.1] border border-slate-200/85 dark:border-white/10 text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-slate-400 text-base sm:text-xs"
                      />
                    </div>

                    <div className="min-w-0">
                      <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                        WhatsApp Phone *
                      </label>
                      <input
                        type="tel"
                        required
                        data-salon-phone="true"
                        placeholder="+91 98765 43210"
                        value={formData.clientPhone}
                        onChange={e => setFormData({ ...formData, clientPhone: e.target.value })}
                        className="w-full min-w-0 px-3 py-2 rounded-xl bg-white/82 focus:bg-white dark:bg-white/[0.06] dark:focus:bg-white/[0.1] border border-slate-200/85 dark:border-white/10 text-slate-900 dark:text-white tabular-nums focus:outline-none focus:ring-1 focus:ring-slate-400 text-base sm:text-xs"
                      />
                    </div>
                  </div>
                ),
              },
              {
                id: 'wl-date-slot',
                content: (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div className="min-w-0">
                      <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                        Requested Date *
                      </label>
                      <SalonDatePicker
                        required
                        value={formData.requestedDate}
                        onChange={e => setFormData({ ...formData, requestedDate: e.target.value })}
                        className="w-full min-w-0 px-2.5 py-2 rounded-xl bg-white/82 focus:bg-white dark:bg-white/[0.06] dark:focus:bg-white/[0.1] border border-slate-200/85 dark:border-white/10 text-slate-900 dark:text-white tabular-nums focus:outline-none focus:ring-1 focus:ring-slate-400 cursor-pointer text-base sm:text-xs"
                      />
                    </div>

                    <div className="min-w-0">
                      <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                        Preferred Slot
                      </label>
                      <SalonSelect
                        value={formData.preferredTime}
                        onChange={e => setFormData({ ...formData, preferredTime: e.target.value })}
                        className="w-full min-w-0 px-2.5 py-2 rounded-xl bg-white/82 focus:bg-white dark:bg-white/[0.06] dark:focus:bg-white/[0.1] border border-slate-200/85 dark:border-white/10 text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-slate-400 cursor-pointer text-base sm:text-xs"
                      >
                        <option value="Morning (10:00 AM - 1:00 PM)">Morning (10 AM - 1 PM)</option>
                        <option value="Afternoon (1:00 PM - 5:00 PM)">Afternoon (1 PM - 5 PM)</option>
                        <option value="Evening (5:00 PM - 8:30 PM)">Evening (5 PM - 8 PM)</option>
                        <option value="Any Available Time">Any Available Time</option>
                      </SalonSelect>
                    </div>
                  </div>
                ),
              },
              {
                id: 'wl-service-stylist',
                content: (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div className="min-w-0">
                      <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                        Desired Service
                      </label>
                      <SalonSelect
                        value={formData.serviceName}
                        onChange={e => setFormData({ ...formData, serviceName: e.target.value })}
                        className="w-full min-w-0 px-3 py-2 rounded-xl bg-white/82 focus:bg-white dark:bg-white/[0.06] dark:focus:bg-white/[0.1] border border-slate-200/85 dark:border-white/10 text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-slate-400 text-base sm:text-xs cursor-pointer"
                      >
                        <option value="">Select treatment</option>
                        {formData.serviceName &&
                          !serviceCatalog.some(s => s.name === formData.serviceName) && (
                            <option value={formData.serviceName}>{formData.serviceName}</option>
                          )}
                        {serviceCatalog.map(s => (
                          <option key={s._id} value={s.name}>
                            {s.name} · ₹{s.price}
                          </option>
                        ))}
                      </SalonSelect>
                    </div>

                    <div className="min-w-0">
                      <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                        Requested Stylist
                      </label>
                      <SalonSelect
                        value={formData.stylistName}
                        onChange={e => setFormData({ ...formData, stylistName: e.target.value })}
                        className="w-full min-w-0 px-3 py-2 rounded-xl bg-white/82 focus:bg-white dark:bg-white/[0.06] dark:focus:bg-white/[0.1] border border-slate-200/85 dark:border-white/10 text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-slate-400 text-base sm:text-xs cursor-pointer"
                      >
                        <option value="Any Available Senior Stylist">Any Senior Stylist</option>
                        {formData.stylistName &&
                          formData.stylistName !== 'Any Available Senior Stylist' &&
                          !stylistCatalog.some(s => s.name === formData.stylistName) && (
                            <option value={formData.stylistName}>{formData.stylistName}</option>
                          )}
                        {stylistCatalog.map(st => (
                          <option key={st._id} value={st.name}>
                            {st.name} ({st.role})
                          </option>
                        ))}
                      </SalonSelect>
                    </div>
                  </div>
                ),
              },
              {
                id: 'wl-notes',
                content: (
                  <div className="min-w-0">
                    <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                      Notes &amp; Special Instructions
                    </label>
                    <textarea
                      rows={2}
                      placeholder="e.g. Needs consultation patch test first..."
                      value={formData.notes}
                      onChange={e => setFormData({ ...formData, notes: e.target.value })}
                      className="w-full min-w-0 px-3 py-2 rounded-xl bg-white/82 focus:bg-white dark:bg-white/[0.06] dark:focus:bg-white/[0.1] border border-slate-200/85 dark:border-white/10 text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-slate-400 text-base sm:text-xs resize-none"
                    />
                  </div>
                ),
              },
            ] satisfies SalonPagedFormBlock[]}
          />
        </div>
      )}

      {/* ── Modal: Notify via WhatsApp ── */}
      {isNotifyModalOpen && selectedEntry && !isAddModalOpen && (
        <div className="flex flex-col flex-initial min-h-0 max-h-full overflow-hidden">
          <div className="px-4 py-3.5 flex items-center justify-between shrink-0">
            <div className="flex items-center gap-2 min-w-0">
              <div className="w-8 h-8 rounded-xl bg-sky-50 dark:bg-sky-950/60 border border-sky-200/80 dark:border-sky-800 text-sky-600 dark:text-sky-400 flex items-center justify-center shrink-0">
                <Send className="w-4 h-4" />
              </div>
              <h3 className="font-bold text-sm text-slate-900 dark:text-white truncate">Dispatch Slot Opening Alert</h3>
            </div>
            <button
              type="button"
              onClick={() => setIsNotifyModalOpen(false)}
              aria-label="Close slot alert form"
              className="tahoe-touch-target relative p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-white/70 dark:hover:bg-white/[0.08] cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <SalonPagedForm
            resetKey={`waitlist-notify-${selectedEntry._id}-${isNotifyModalOpen}`}
            onSubmit={(e) => {
              e.preventDefault();
              handleSendWhatsAppNotification();
            }}
            onCancel={() => setIsNotifyModalOpen(false)}
            submitLabel="Dispatch WhatsApp Alert"
            submittingLabel="Dispatching..."
            isSubmitting={submitting}
            submitIcon={<Send className="w-3.5 h-3.5" />}
            submitButtonClassName="px-4 py-1.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold shadow-2xs flex items-center gap-1.5 transition cursor-pointer disabled:opacity-50"
            footerClassName="!bg-transparent !border-t-0"
            blocks={[
              {
                id: 'wl-notify-summary',
                content: (
                  <div className="p-3 rounded-2xl bg-white/75 dark:bg-white/[0.05] border border-slate-200/80 dark:border-white/10 space-y-1 text-xs">
                    <div className="flex justify-between gap-2">
                      <span className="text-slate-500">Recipient</span>
                      <span className="font-bold text-slate-900 dark:text-white truncate">{selectedEntry.clientName}</span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-slate-500">Phone</span>
                      <span className="tabular-nums text-teal-600 dark:text-teal-400 font-bold">{selectedEntry.clientPhone}</span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-slate-500">Opening</span>
                      <span className="text-slate-700 dark:text-slate-300 font-semibold truncate">{selectedEntry.serviceName}</span>
                    </div>
                    <div className="pt-2 mt-1 border-t border-slate-200/70 dark:border-white/10 flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[11px] text-slate-500">Personal Booking Link</span>
                      <button
                        type="button"
                        onClick={async () => {
                          const url = getWaitlistBookingUrl(selectedEntry);
                          try {
                            await navigator.clipboard.writeText(url);
                            setCopiedBookingLink(true);
                            showNotice('Pre-filled booking link copied to clipboard', 'success');
                            setTimeout(() => setCopiedBookingLink(false), 2200);
                          } catch {}
                        }}
                        className="tahoe-touch-target relative px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-white/[0.08] dark:hover:bg-white/[0.14] text-slate-700 dark:text-slate-200 text-[11px] font-semibold inline-flex items-center gap-1.5 transition cursor-pointer shrink-0"
                      >
                        {copiedBookingLink ? (
                          <Check className="w-3 h-3 text-teal-600 dark:text-teal-400" />
                        ) : (
                          <Copy className="w-3 h-3" />
                        )}
                        <span>{copiedBookingLink ? 'Copied' : 'Copy Link'}</span>
                      </button>
                    </div>
                  </div>
                ),
              },
              {
                id: 'wl-notify-message',
                content: (
                  <div className="min-w-0">
                    <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                      WhatsApp Message Preview
                    </label>
                    <textarea
                      rows={4}
                      value={customNotifyMsg}
                      onChange={e => setCustomNotifyMsg(e.target.value)}
                      className="w-full min-w-0 p-2.5 rounded-xl bg-white/82 focus:bg-white dark:bg-white/[0.06] dark:focus:bg-white/[0.1] border border-slate-200/85 dark:border-white/10 text-slate-900 dark:text-white font-sans text-base sm:text-xs focus:outline-none focus:ring-1 focus:ring-slate-400"
                    />
                  </div>
                ),
              },
            ] satisfies SalonPagedFormBlock[]}
          />
        </div>
      )}
      </SalonSplitInspector>

      <SalonConfirmDialog
        open={Boolean(entryToDelete)}
        title="Remove From Standby Queue"
        description={
          entryToDelete
            ? `Remove ${entryToDelete.entry.clientName} (${entryToDelete.entry.serviceName}) from the standby waitlist?`
            : ''
        }
        confirmLabel="Remove"
        tone="danger"
        isBusy={isDeletingEntry}
        anchorEl={entryToDelete?.anchorEl ?? null}
        onCancel={() => setEntryToDelete(null)}
        onConfirm={confirmRemoveWaitlistEntry}
      />

      <SalonNoticeToast
        notice={notice}
        onDismiss={() => setNotice(null)}
      />
      </div>
    </div>
  );
};

