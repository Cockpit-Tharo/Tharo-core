'use client';

import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { AnimatePresence, MotionConfig, motion } from 'framer-motion';
import { SalonDatePicker } from '../shared/SalonDatePicker';
import { SalonSelect } from '../shared/SalonSelect';
import {
  buildSalonCacheKey,
  getSalonCached,
  setSalonCached,
} from '../shared/salonDataCache';
import { SalonSegmentedControl } from '../shared/SalonSegmentedControl';
import {
  SalonClientTierName,
  getClientTierLabel,
  getClientTierNameClass,
  getClientTierTooltip,
  resolveClientMembershipTier,
} from '../shared/SalonClientTierBadge';
import { SalonPhoneInline } from '../shared/salonPhone';
import {
  SALON_TABLE_ACTION_GROUP_CLASS,
  SalonInspectorKvRow,
  SalonInspectorOverviewCard,
  SalonViewActionButton,
  getSalonTableIconBtnClass,
  useInspectorSubpageSize,
} from '../shared/SalonInspectorPrimitives';
import { calculateAgeFromDob } from '../staff/salonStaffHelpers';
import { getWaitlistStatusBadgeClass } from '../shared/SalonStatusTheme';
import {
  SALON_MOBILE_CARD_GRID_CLASS,
  SALON_STANDARD_GRID_BREAKPOINTS,
  SALON_STANDARD_GRID_COLS_CLASS,
  SalonAdaptiveFilterDrawer,
  SalonEmptyState,
  SalonFilterDisclosureSection,
  SalonFilterSortSection,
  SalonFiltersToggleButton,
  SalonListPagination,
  SalonSortableHeader,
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
  useSalonScrollSelectedIntoView,
} from '../shared/SalonSemanticAtlas';
import {
  Clock,
  UserPlus,
  Send,
  CheckCircle2,
  RefreshCw,
  X,
  PanelLeftClose,
  Edit2,
  Trash2,
  List,
  LayoutGrid,
  Copy,
  Check,
  Eye,
} from 'lucide-react';
import { SalonMobileListContainer, SalonMobileListRow } from '../shared/SalonMobileListRow';
import { Tenant } from '@/types';
import {
  SalonClient,
  SalonClientTreatment,
  SalonService,
  SalonStaff,
  SalonWaitlistEntry,
  SalonWaitlistStats,
} from '@/types/salon';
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
import { SalonDrilldownPayload } from '../shared/salonDrilldown';
import { SalonDrilldownFilterPill } from '../shared/SalonDrilldownFilterPill';

interface SalonWaitlistViewProps {
  tenant: Tenant | null;
  isDarkMode: boolean;
  onNavigateToChats?: () => void;
  onNavigateToSchedule?: () => void;
  showKpiWidgets?: boolean;
  drilldown?: SalonDrilldownPayload<'waitlist'> | null;
  onConsumeDrilldown?: () => void;
}

type WaitlistSortField = 'requestedDate' | 'clientName' | 'status';
type SortDirection = 'asc' | 'desc';

const WAITLIST_LEFT_RAIL_STORAGE_KEY = 'salon_waitlist_left_rail_open';

const STATUS_SORT_ORDER: Record<SalonWaitlistEntry['status'], number> = {
  Waiting: 0,
  Notified: 1,
  Booked: 2,
  Cancelled: 3,
};

function getTodayIsoLocal(): string {
  return getOffsetIsoLocal(0);
}

function getOffsetIsoLocal(days: number): string {
  const now = new Date();
  now.setDate(now.getDate() + days);
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
    now.getDate()
  ).padStart(2, '0')}`;
}

function formatWaitlistDateSlash(iso?: string): string {
  if (!iso) return '—';
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso.trim());
  if (match) return `${match[3]}/${match[2]}/${match[1]}`;
  return iso;
}

function getWaitlistStatusPillClass(status: SalonWaitlistEntry['status']): string {
  return getWaitlistStatusBadgeClass(status);
}

export const SalonWaitlistView: React.FC<SalonWaitlistViewProps> = ({
  tenant,
  showKpiWidgets = true,
  drilldown,
  onConsumeDrilldown,
}) => {
  const tenantCacheId = tenant?.id || tenant?.slug;
  const waitlistCacheKey = buildSalonCacheKey(tenantCacheId, '/api/salon/waitlist');
  const cachedInitialWaitlist = getSalonCached<SalonWaitlistEntry[]>(waitlistCacheKey);
  const [activeDrilldownLabel, setActiveDrilldownLabel] = useState<string | null>(null);
  const [waitlist, setWaitlist] = useState<SalonWaitlistEntry[]>(() => cachedInitialWaitlist || []);
  const [stats, setStats] = useState<SalonWaitlistStats>({
    total: 0,
    waiting: 0,
    notified: 0,
    booked: 0,
    cancelled: 0,
    fillRate: 0
  });
  const [loading, setLoading] = useState(() => !cachedInitialWaitlist);
  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedSearchQuery, setDebouncedSearchQuery] = useState('');
  const [selectedStatus, setSelectedStatus] = useState<'all' | 'Waiting' | 'Notified' | 'Booked' | 'Cancelled'>('all');
  const [agingFilter, setAgingFilter] = useState<'all' | 'safe' | 'watch' | 'risk'>('all');
  const [selectedDate, setSelectedDate] = useState('');
  const [sortField, setSortField] = useState<WaitlistSortField>('requestedDate');
  const [sortDirection, setSortDirection] = useState<SortDirection>('asc');
  const [currentPage, setCurrentPage] = useState(1);
  const [viewMode, setViewMode] = useState<SalonViewMode>('table');
  const [openFilterSections, setOpenFilterSections] = useState({
    status: true,
    sort: true,
    date: true,
  });

  useEffect(() => {
    const trimmed = searchQuery.trim();
    const timer = window.setTimeout(() => {
      setDebouncedSearchQuery(trimmed);
    }, trimmed ? 220 : 0);
    return () => window.clearTimeout(timer);
  }, [searchQuery]);

  // Modals & Popovers
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [editingEntry, setEditingEntry] = useState<SalonWaitlistEntry | null>(null);
  const [isNotifyModalOpen, setIsNotifyModalOpen] = useState(false);
  const [selectedEntry, setSelectedEntry] = useState<SalonWaitlistEntry | null>(null);
  const [isViewDrawerOpen, setIsViewDrawerOpen] = useState(false);
  const [viewingEntry, setViewingEntry] = useState<SalonWaitlistEntry | null>(null);
  const [viewDrawerPage, setViewDrawerPage] = useState<'overview' | 'history'>('overview');
  const [viewHistoryPage, setViewHistoryPage] = useState(1);
  const [fetchedHistoryMap, setFetchedHistoryMap] = useState<Record<string, SalonClientTreatment[]>>({});
  const [loadingHistoryKey, setLoadingHistoryKey] = useState<string | null>(null);
  const [entryToDelete, setEntryToDelete] = useState<{
    entry: SalonWaitlistEntry;
    anchorEl: HTMLElement | null;
    anchorRect?: DOMRect | null;
  } | null>(null);
  const [isDeletingEntry, setIsDeletingEntry] = useState(false);
  const [bookingEntryId, setBookingEntryId] = useState<string | null>(null);
  const [customNotifyMsg, setCustomNotifyMsg] = useState('');
  const [notifyHoldMinutes, setNotifyHoldMinutes] = useState<number>(30);
  const [clientSuggestOpen, setClientSuggestOpen] = useState(false);
  const [selectedClientId, setSelectedClientId] = useState<string>('');
  const [copiedBookingLink, setCopiedBookingLink] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');
  const [notifyError, setNotifyError] = useState('');
  const [notice, setNotice] = useState<{ id?: string; message: string; tone: 'info' | 'success' | 'error' } | null>(null);

  const showNotice = useCallback((message: string, tone: 'info' | 'success' | 'error' = 'info') => {
    setNotice({ id: `${Date.now()}`, message, tone });
  }, []);

  // Live Services, Stylists & Clients Catalogs
  const [serviceCatalog, setServiceCatalog] = useState<SalonService[]>(
    () => getSalonCached<SalonService[]>(buildSalonCacheKey(tenantCacheId, '/api/salon/services')) || []
  );
  const [stylistCatalog, setStylistCatalog] = useState<SalonStaff[]>(() => {
    const cached = getSalonCached<SalonStaff[]>(buildSalonCacheKey(tenantCacheId, '/api/salon/staff'));
    return cached ? cached.filter((s) => s.isActive !== false) : [];
  });
  const [clientCatalog, setClientCatalog] = useState<SalonClient[]>(
    () => getSalonCached<SalonClient[]>(buildSalonCacheKey(tenantCacheId, '/api/salon/clients')) || []
  );

  // Form State
  const [formData, setFormData] = useState(() => ({
    clientName: '',
    clientPhone: '+91 ',
    serviceName:
      getSalonCached<SalonService[]>(buildSalonCacheKey(tenantCacheId, '/api/salon/services'))?.[0]?.name || '',
    stylistName: 'Any Available Senior Stylist',
    requestedDate: getTodayIsoLocal(),
    preferredTime: 'Morning (10:00 AM - 1:00 PM)',
    notes: ''
  }));

  const loadCatalogsData = useCallback(async () => {
    return Promise.allSettled([
      apiClient<{ services: SalonService[] }>('/api/salon/services'),
      apiClient<{ staff: SalonStaff[] }>('/api/salon/staff'),
      apiClient<{ clients: SalonClient[] }>('/api/salon/clients'),
    ]);
  }, []);

  const applyCatalogResults = useCallback(
    ([svcRes, staffRes, clientRes]: Awaited<ReturnType<typeof loadCatalogsData>>) => {
      if (svcRes.status === 'fulfilled' && svcRes.value?.services) {
        const svcs = svcRes.value.services;
        setSalonCached(buildSalonCacheKey(tenantCacheId, '/api/salon/services'), svcs);
        setServiceCatalog(svcs);
        setFormData((prev) => ({
          ...prev,
          serviceName: prev.serviceName || svcs[0]?.name || '',
        }));
      }
      if (staffRes.status === 'fulfilled' && staffRes.value?.staff) {
        setSalonCached(buildSalonCacheKey(tenantCacheId, '/api/salon/staff'), staffRes.value.staff);
        setStylistCatalog(staffRes.value.staff.filter((s) => s.isActive !== false));
      }
      if (clientRes.status === 'fulfilled' && Array.isArray(clientRes.value?.clients)) {
        setSalonCached(buildSalonCacheKey(tenantCacheId, '/api/salon/clients'), clientRes.value.clients);
        setClientCatalog(clientRes.value.clients);
      }
    },
    [tenantCacheId]
  );

  const loadWaitlistData = useCallback(async () => {
    const queryParams = new URLSearchParams();
    if (selectedStatus !== 'all') queryParams.append('status', selectedStatus);
    if (selectedDate) queryParams.append('date', selectedDate);
    if (debouncedSearchQuery) queryParams.append('search', debouncedSearchQuery);

    return apiClient<{ success: boolean; waitlist: SalonWaitlistEntry[]; stats: SalonWaitlistStats }>(
      `/api/salon/waitlist?${queryParams.toString()}`
    );
  }, [selectedStatus, selectedDate, debouncedSearchQuery]);

  const fetchWaitlist = useCallback(async () => {
    if (!getSalonCached(waitlistCacheKey)) {
      setLoading(true);
    }
    try {
      const res = await loadWaitlistData();
      if (res && res.waitlist) {
        if (selectedStatus === 'all' && !selectedDate && !debouncedSearchQuery) {
          setSalonCached(waitlistCacheKey, res.waitlist);
        }
        setWaitlist(res.waitlist);
        if (res.stats) setStats(res.stats);
      }
    } catch (err) {
      console.warn('Could not load waitlist data:', err);
    } finally {
      setLoading(false);
    }
  }, [loadWaitlistData, waitlistCacheKey, selectedStatus, selectedDate, debouncedSearchQuery]);

  const fetchWaitlistRef = useRef(fetchWaitlist);
  useEffect(() => {
    fetchWaitlistRef.current = fetchWaitlist;
  }, [fetchWaitlist]);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await loadWaitlistData();
        if (!active) return;
        if (res && res.waitlist) {
          if (selectedStatus === 'all' && !selectedDate && !debouncedSearchQuery) {
            setSalonCached(waitlistCacheKey, res.waitlist);
          }
          setWaitlist(res.waitlist);
          if (res.stats) setStats(res.stats);
        }
      } catch (err) {
        console.warn('Could not load waitlist data:', err);
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [loadWaitlistData, waitlistCacheKey, selectedStatus, selectedDate, debouncedSearchQuery]);

  useEffect(() => {
    let active = true;
    (async () => {
      const results = await loadCatalogsData();
      if (active) applyCatalogResults(results);
    })();
    const handleSalonUpdate = async () => {
      void fetchWaitlistRef.current();
      const results = await loadCatalogsData();
      if (active) applyCatalogResults(results);
    };
    window.addEventListener('salon-data-updated', handleSalonUpdate);
    return () => {
      active = false;
      window.removeEventListener('salon-data-updated', handleSalonUpdate);
    };
  }, [loadCatalogsData, applyCatalogResults]);

  const resolveEntryClient = useCallback(
    (entry: SalonWaitlistEntry): SalonClient | undefined => {
      const cleanPhone = String(entry.clientPhone || '').replace(/\D/g, '').slice(-10);
      return clientCatalog.find(
        (c) =>
          (entry.clientId && c._id === entry.clientId) ||
          (cleanPhone && String(c.phone || '').replace(/\D/g, '').slice(-10) === cleanPhone)
      );
    },
    [clientCatalog]
  );

  const resolveEntryTier = useCallback(
    (entry: SalonWaitlistEntry) =>
      resolveClientMembershipTier(clientCatalog, {
        clientId: entry.clientId,
        clientPhone: entry.clientPhone,
        fallbackTier: entry.membershipTier,
      }),
    [clientCatalog]
  );

  const loadClientHistoryById = useCallback(async (clientId: string) => {
    if (!clientId || clientId.startsWith('cli-')) return;
    setLoadingHistoryKey(clientId);
    try {
      const res = await apiClient<{ success?: boolean; history?: SalonClientTreatment[] }>(
        `/api/salon/clients/${clientId}/history`
      );
      if (res && Array.isArray(res.history)) {
        setFetchedHistoryMap((prev) => ({ ...prev, [clientId]: res.history! }));
      }
    } catch {
      // Retain client.treatmentHistory fallback
    } finally {
      setLoadingHistoryKey((curr) => (curr === clientId ? null : curr));
    }
  }, []);

  const handleOpenViewDrawer = useCallback(
    (entry: SalonWaitlistEntry) => {
      if (isViewDrawerOpen && viewingEntry?._id === entry._id && !isAddModalOpen && !isNotifyModalOpen) {
        setIsViewDrawerOpen(false);
        setViewingEntry(null);
        return;
      }
      setIsAddModalOpen(false);
      setEditingEntry(null);
      setSelectedClientId('');
      setIsNotifyModalOpen(false);
      setSelectedEntry(null);
      setFormError('');
      setNotifyError('');
      setViewingEntry(entry);
      setViewDrawerPage('overview');
      setViewHistoryPage(1);
      setIsViewDrawerOpen(true);

      const matchedClient = resolveEntryClient(entry);
      const targetClientId = entry.clientId || matchedClient?._id || '';
      if (targetClientId && !targetClientId.startsWith('cli-')) {
        void loadClientHistoryById(targetClientId);
      }
    },
    [isAddModalOpen, isNotifyModalOpen, isViewDrawerOpen, loadClientHistoryById, resolveEntryClient, viewingEntry]
  );

  const handleOpenAddEntry = useCallback(() => {
    setIsNotifyModalOpen(false);
    setSelectedEntry(null);
    setIsViewDrawerOpen(false);
    setViewingEntry(null);
    setNotifyError('');
    setFormError('');
    if (isAddModalOpen && !editingEntry) {
      setIsAddModalOpen(false);
      return;
    }
    setEditingEntry(null);
    setFormData({
      clientName: '',
      clientPhone: '+91 ',
      serviceName: serviceCatalog[0]?.name || '',
      stylistName: 'Any Available Senior Stylist',
      requestedDate: getTodayIsoLocal(),
      preferredTime: 'Morning (10:00 AM - 1:00 PM)',
      notes: '',
    });
    setIsAddModalOpen(true);
  }, [editingEntry, isAddModalOpen, serviceCatalog]);

  const handleOpenEditEntry = (entry: SalonWaitlistEntry) => {
    setIsNotifyModalOpen(false);
    setSelectedEntry(null);
    setIsViewDrawerOpen(false);
    setNotifyError('');
    setFormError('');
    setEditingEntry(entry);
    setFormData({
      clientName: entry.clientName,
      clientPhone: entry.clientPhone || '+91 ',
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
    const cleanName = formData.clientName.trim();
    const cleanPhone = formData.clientPhone.trim();
    const digits = cleanPhone.replace(/\D/g, '');
    const tenDigitCore = digits.startsWith('91') && digits.length >= 12 ? digits.slice(2) : digits;
    if (!cleanName) {
      setFormError('Client full name is required.');
      return;
    }
    if (!cleanPhone || cleanPhone === '+91' || tenDigitCore.length < 10) {
      setFormError('Enter a valid 10-digit WhatsApp phone number.');
      return;
    }
    if (!formData.requestedDate) {
      setFormError('Requested date is required.');
      return;
    }

    setFormError('');
    const matchedSvc = serviceCatalog.find(
      s => s.name.toLowerCase() === (formData.serviceName || '').toLowerCase()
    );
    const matchedStylist = stylistCatalog.find(
      s => s.name.toLowerCase() === (formData.stylistName || '').toLowerCase()
    );
    const matchedClient =
      clientCatalog.find((c) => selectedClientId && c._id === selectedClientId) ||
      clientCatalog.find(
        (c) => (c.phone || '').replace(/\D/g, '').slice(-10) === tenDigitCore.slice(-10)
      );
    const payload = {
      ...formData,
      clientName: cleanName,
      clientPhone: cleanPhone,
      ...(matchedClient?._id ? { clientId: matchedClient._id } : {}),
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
        showNotice(`Updated standby entry for ${cleanName}`, 'success');
      } else {
        await apiClient('/api/salon/waitlist', {
          method: 'POST',
          body: JSON.stringify(payload)
        });
        showNotice(`${cleanName} added to standby queue`, 'success');
      }
      setIsAddModalOpen(false);
      setEditingEntry(null);
      setSelectedClientId('');
      setFormData({
        clientName: '',
        clientPhone: '+91 ',
        serviceName: serviceCatalog[0]?.name || '',
        stylistName: 'Any Available Senior Stylist',
        requestedDate: getTodayIsoLocal(),
        preferredTime: 'Morning (10:00 AM - 1:00 PM)',
        notes: ''
      });
      void fetchWaitlist();
      window.dispatchEvent(new CustomEvent('salon-data-updated'));
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Could not save waitlist entry';
      setFormError(msg);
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
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Could not convert waitlist entry to appointment';
      showNotice(msg, 'error');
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
      setNotifyError('');
      return;
    }
    setIsAddModalOpen(false);
    setEditingEntry(null);
    setIsViewDrawerOpen(false);
    setFormError('');
    setNotifyError('');
    setCopiedBookingLink(false);
    setSelectedEntry(entry);
    setNotifyHoldMinutes(entry.holdMinutes || 30);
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
    if (!customNotifyMsg.trim()) {
      setNotifyError('Enter a WhatsApp message to send.');
      return;
    }
    setNotifyError('');
    try {
      setSubmitting(true);
      await apiClient(`/api/salon/waitlist/${selectedEntry._id}/notify`, {
        method: 'POST',
        body: JSON.stringify({
          message: customNotifyMsg,
          holdMinutes: Math.max(5, Math.min(1440, Math.round(Number(notifyHoldMinutes) || 30))),
          origin: typeof window !== 'undefined' ? window.location.origin : undefined,
          salonSlug: tenant?.slug,
        })
      });
      setIsNotifyModalOpen(false);
      setSelectedEntry(null);
      showNotice(`WhatsApp booking link sent to ${selectedEntry.clientName}`, 'success');
      void fetchWaitlist();
      window.dispatchEvent(new CustomEvent('salon-data-updated'));
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Notification dispatch failed';
      setNotifyError(msg);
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
      if (viewingEntry?._id === targetEntry._id) {
        setIsViewDrawerOpen(false);
        setViewingEntry(null);
      }
      void fetchWaitlist();
      window.dispatchEvent(new CustomEvent('salon-data-updated'));
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Removal failed';
      showNotice(msg, 'error');
    } finally {
      setIsDeletingEntry(false);
    }
  };

  const liveViewingEntry = useMemo(() => {
    if (!viewingEntry) return null;
    return waitlist.find((w) => w._id === viewingEntry._id) || viewingEntry;
  }, [viewingEntry, waitlist]);

  const viewingMatchedClient = useMemo(
    () => (liveViewingEntry ? resolveEntryClient(liveViewingEntry) : undefined),
    [liveViewingEntry, resolveEntryClient]
  );

  const viewingHistoryListRef = useRef<HTMLDivElement | null>(null);
  const viewHistoryPageSize = useInspectorSubpageSize(
    isViewDrawerOpen && viewDrawerPage === 'history',
    viewingHistoryListRef,
    74,
    2,
    8,
    4
  );

  const isWaitlistInspectorOpen =
    isAddModalOpen ||
    (isNotifyModalOpen && Boolean(selectedEntry)) ||
    (isViewDrawerOpen && Boolean(liveViewingEntry));
  const isViewPanelActive =
    isViewDrawerOpen && Boolean(liveViewingEntry) && !isAddModalOpen && !isNotifyModalOpen;
  const [highlightedWaitlistId, triggerWaitlistPulse] = useSalonAtlasReturnPulse();
  const waitlistCanvasRef = useRef<HTMLDivElement>(null);
  const filterController = useSalonFilterController(
    WAITLIST_LEFT_RAIL_STORAGE_KEY,
    false,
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
    layoutKey: 'waitlist',
    viewMode,
    isFilterRailDocked: filterController.isInlineDocked,
    isRightInspectorOpen: filterController.isRightDocked,
    hasKpiRow: showKpiWidgets,
    tableRowHeight: 62,
    gridCardHeight: 176,
    mobileCardHeight: 172,
    rowFillTolerance: 0.85,
    tableFillTolerance: 0.85,
    maxGridCols: 4,
    containerRef: waitlistCanvasRef,
    gridBreakpoints: SALON_STANDARD_GRID_BREAKPOINTS,
    deterministicTransition: true,
    rightInspectorSize: isViewPanelActive ? 'standard' : 'compact',
  });

  const [waitlistNowMs] = useState<number>(() => Date.now());
  const sortedWaitlist = useMemo(() => {
    const dir = sortDirection === 'asc' ? 1 : -1;
    const filtered = waitlist.filter((entry) => {
      if (agingFilter === 'all') return true;
      const mins = entry.createdAt
        ? Math.max(0, Math.round((waitlistNowMs - new Date(entry.createdAt).getTime()) / 60000))
        : 8;
      if (agingFilter === 'risk') return mins > 20;
      if (agingFilter === 'watch') return mins >= 10 && mins <= 20;
      return mins < 10;
    });
    return filtered.sort((a, b) => {
      if (sortField === 'clientName') {
        return a.clientName.localeCompare(b.clientName) * dir;
      }
      if (sortField === 'status') {
        const diff = (STATUS_SORT_ORDER[a.status] - STATUS_SORT_ORDER[b.status]) * dir;
        return diff !== 0 ? diff : a.clientName.localeCompare(b.clientName);
      }
      const dateCmp = (a.requestedDate || '').localeCompare(b.requestedDate || '') * dir;
      if (dateCmp !== 0) return dateCmp;
      const aTs = a.createdAt ? new Date(a.createdAt).getTime() : 0;
      const bTs = b.createdAt ? new Date(b.createdAt).getTime() : 0;
      return bTs - aTs;
    });
  }, [waitlist, agingFilter, waitlistNowMs, sortField, sortDirection]);

  const activeWaitlistId = isAddModalOpen
    ? editingEntry?._id ?? null
    : isNotifyModalOpen
    ? selectedEntry?._id ?? null
    : isViewPanelActive
    ? liveViewingEntry?._id ?? null
    : null;
  useSalonAnchorPage({
    items: sortedWaitlist,
    getItemId: (e) => e._id,
    activeId: activeWaitlistId,
    pageSize: dynamicPageSize,
    currentPage,
    onPageChange: setCurrentPage,
    isActive: viewMode !== 'atlas',
  });
  useSalonScrollSelectedIntoView(waitlistCanvasRef, activeWaitlistId, viewMode === 'grid');
  const { pagedItems: paginatedWaitlist, safePage: safeWaitlistPage } = useMemo(
    () => paginateSalonItems(sortedWaitlist, currentPage, dynamicPageSize),
    [sortedWaitlist, currentPage, dynamicPageSize]
  );
  const activeWaitlistFilterCount =
    (selectedStatus !== 'all' ? 1 : 0) +
    (agingFilter !== 'all' ? 1 : 0) +
    (selectedDate ? 1 : 0) +
    (sortField !== 'requestedDate' || sortDirection !== 'asc' ? 1 : 0);

  const handleSortColumn = (field: WaitlistSortField) => {
    setCurrentPage(1);
    if (sortField === field) {
      setSortDirection((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortField(field);
      setSortDirection('asc');
    }
  };

  const handleCloseWaitlistDrawer = () => {
    if (filterController.mode === 'docked') {
      filterController.toggleFilters();
    } else {
      filterController.closeOverlay();
    }
  };

  const handleResetWaitlistFilters = () => {
    setSelectedStatus('all');
    setAgingFilter('all');
    setSelectedDate('');
    setSearchQuery('');
    setDebouncedSearchQuery('');
    setSortField('requestedDate');
    setSortDirection('asc');
    setCurrentPage(1);
    setActiveDrilldownLabel(null);
  };

  const openViewDrawerRef = useRef(handleOpenViewDrawer);
  const consumeDrilldownRef = useRef(onConsumeDrilldown);

  useEffect(() => {
    openViewDrawerRef.current = handleOpenViewDrawer;
    consumeDrilldownRef.current = onConsumeDrilldown;
  });

  useEffect(() => {
    if (!drilldown) return;
    const timer = window.setTimeout(() => {
      if (drilldown.status) setSelectedStatus(drilldown.status);
      if (drilldown.aging) setAgingFilter(drilldown.aging);
      setCurrentPage(1);
      setActiveDrilldownLabel(drilldown.label || null);
      if (drilldown.entryId) {
        const target = waitlist.find((w) => w._id === drilldown.entryId);
        if (target) openViewDrawerRef.current(target);
      }
      consumeDrilldownRef.current?.();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [drilldown, waitlist]);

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

  const atlasWaitlistItems = useMemo(
    () =>
      sortedWaitlist.map((entry, index) => {
        const tier = resolveEntryTier(entry);
        return {
          id: entry._id,
          index,
          title: entry.clientName,
          titleClassName: getClientTierNameClass(tier) ?? undefined,
          titleTooltip: getClientTierTooltip(tier),
          subtitle: entry.serviceName,
          metric:
            entry.stylistName === 'Any Available Senior Stylist'
              ? 'Any Stylist'
              : entry.stylistName,
          statusLabel: entry.status,
          statusBadgeClass: getWaitlistStatusBadgeClass(entry.status),
          secondaryBadge: entry.preferredTime || 'Flexible',
          statusTone: (
            entry.status === 'Booked'
              ? 'teal'
              : entry.status === 'Waiting'
              ? 'amber'
              : entry.status === 'Cancelled'
              ? 'rose'
              : 'neutral'
          ) as 'teal' | 'amber' | 'rose' | 'neutral',
          domainGroup: entry.status || 'Waiting',
          dateValue: entry.requestedDate,
          isSelected:
            (editingEntry?._id === entry._id && isAddModalOpen) ||
            (selectedEntry?._id === entry._id && isNotifyModalOpen) ||
            (liveViewingEntry?._id === entry._id && isViewPanelActive),
        };
      }),
    [
      sortedWaitlist,
      resolveEntryTier,
      editingEntry?._id,
      isAddModalOpen,
      selectedEntry?._id,
      isNotifyModalOpen,
      liveViewingEntry?._id,
      isViewPanelActive,
    ]
  );

  const renderWaitlistCardActionBar = (entry: SalonWaitlistEntry, isMobile = false) => {
    const isBooked = entry.status === 'Booked';
    const isBooking = bookingEntryId === entry._id;
    const cellHeight = isMobile ? 'min-h-[38px]' : 'h-[30px]';
    const baseCell = `tahoe-touch-target relative ${cellHeight} px-0.5 @[245px]:px-1 rounded-lg border border-slate-200/85 dark:border-white/[0.12] bg-slate-50/85 dark:bg-white/[0.06] flex items-center justify-center gap-0.5 @[255px]:gap-1 text-[9.5px] @[255px]:text-[10px] font-semibold transition cursor-pointer min-w-0`;
    const iconCls = 'w-2.5 h-2.5 @[255px]:w-3 @[255px]:h-3 shrink-0';

    return (
      <div
        className="mt-auto pt-2.5 border-t border-slate-100 dark:border-white/[0.06] grid grid-cols-2 @[265px]:grid-cols-4 gap-2 @[265px]:gap-1.5 @container"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          disabled={isBooked}
          onClick={() => handleOpenNotifyModal(entry)}
          title={isBooked ? 'Already booked' : 'Notify via WhatsApp'}
          className={`${baseCell} text-slate-700 dark:text-zinc-200 hover:bg-slate-100 hover:border-slate-300/80 dark:hover:bg-white/[0.11] disabled:opacity-35 disabled:cursor-not-allowed`}
        >
          <Send className={iconCls} />
          <span className="truncate">Notify</span>
        </button>

        <button
          type="button"
          disabled={isBooked || isBooking}
          onClick={() => handleBookFromWaitlist(entry)}
          title={isBooked ? 'Already booked' : 'Convert to appointment'}
          className={`${baseCell} text-slate-800 dark:text-zinc-100 hover:bg-teal-50/80 hover:border-teal-300/70 hover:text-teal-800 dark:hover:bg-teal-500/15 dark:hover:text-teal-300 disabled:opacity-35 disabled:cursor-not-allowed`}
        >
          <CheckCircle2 className={iconCls} />
          <span className="truncate">{isBooking ? '...' : 'Book'}</span>
        </button>

        <button
          type="button"
          onClick={() => handleOpenEditEntry(entry)}
          title="Edit waitlist entry"
          aria-label={`Edit ${entry.clientName}`}
          className={`${baseCell} text-slate-600 dark:text-zinc-300 hover:bg-slate-100 hover:border-slate-300/80 hover:text-slate-900 dark:hover:bg-white/[0.11] dark:hover:text-white`}
        >
          <Edit2 className={iconCls} />
          <span className="truncate">Edit</span>
        </button>

        <button
          type="button"
          onClick={(e) => setEntryToDelete({ entry, anchorEl: e.currentTarget })}
          title="Remove from waitlist"
          aria-label={`Remove ${entry.clientName}`}
          className={`${baseCell} text-slate-600 dark:text-zinc-300 hover:bg-rose-50 hover:border-rose-200 hover:text-rose-600 dark:hover:bg-rose-950/50 dark:hover:border-rose-500/40 dark:hover:text-rose-400`}
        >
          <Trash2 className={iconCls} />
          <span className="truncate">Delete</span>
        </button>
      </div>
    );
  };

  return (
    <MotionConfig reducedMotion="user">
      <div className="flex-1 min-w-0 space-y-3 lg:space-y-0 lg:h-full lg:flex lg:flex-col lg:min-h-0 lg:overflow-y-clip lg:overflow-x-visible @container animate-in fade-in duration-200">
      {/* ── Bento Micro-Visual KPI Strip (4 Cards) ── */}
      <SalonKpiStrip visible={showKpiWidgets}>
        <SalonKpiCard
          label="Wait Aging & Risk"
          value={stats.waiting}
          tone={waitlistPulse.risk > 0 ? 'coral' : stats.waiting > 0 ? 'amber' : 'teal'}
          badge={waitlistPulse.risk > 0 ? `${waitlistPulse.risk} overdue (>20m)` : 'Within SLA'}
          subtext={`${waitlistPulse.safe} under 10m · ${waitlistPulse.watch} watching`}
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
          value={`${stats.booked} Seated`}
          tone="teal"
          badge={`${stats.total} queued`}
          subtext={`${stats.cancelled} dropped before chair`}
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
      <div className="relative flex items-start lg:items-stretch lg:flex-1 lg:min-h-0 lg:overflow-y-clip lg:overflow-x-visible min-w-0">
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
                            className="tahoe-touch-target relative text-[11px] font-medium text-[#0f766e] dark:text-teal-300 hover:underline px-1.5 py-0.5 rounded-lg cursor-pointer"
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
                              onClick={() => {
                                setSelectedStatus(item.value);
                                setCurrentPage(1);
                              }}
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

                    <SalonFilterDisclosureSection
                      title="Lounge Wait Aging"
                      summary={agingFilter !== 'all' ? agingFilter.toUpperCase() : undefined}
                      isOpen={agingFilter !== 'all'}
                      onToggle={() => setAgingFilter((prev) => (prev === 'risk' ? 'all' : 'risk'))}
                    >
                      <div className="grid grid-cols-2 gap-1">
                        {(
                          [
                            { id: 'all', label: 'All Bands' },
                            { id: 'risk', label: '> 20m Risk' },
                            { id: 'watch', label: '10–20m Watch' },
                            { id: 'safe', label: '< 10m Fresh' },
                          ] as const
                        ).map((opt) => (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => {
                              setAgingFilter(opt.id);
                              setCurrentPage(1);
                            }}
                            className={`h-7 px-2 rounded-lg text-[11px] font-medium cursor-pointer transition ${
                              agingFilter === opt.id
                                ? 'bg-white dark:bg-white/[0.14] text-[#0f766e] dark:text-teal-300 font-semibold shadow-2xs'
                                : 'text-slate-600 dark:text-slate-400 hover:bg-white/60 dark:hover:bg-white/[0.06]'
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    </SalonFilterDisclosureSection>

                    {(() => {
                      const todayIso = getTodayIsoLocal();
                      const tomorrowIso = getOffsetIsoLocal(1);
                      const dateSummary = !openFilterSections.date && selectedDate
                        ? selectedDate === todayIso
                          ? 'Today'
                          : selectedDate === tomorrowIso
                          ? 'Tomorrow'
                          : formatWaitlistDateSlash(selectedDate)
                        : undefined;
                      return (
                        <SalonFilterDisclosureSection
                          title="Requested Date"
                          summary={dateSummary}
                          isOpen={openFilterSections.date}
                          onToggle={() => setOpenFilterSections(prev => ({ ...prev, date: !prev.date }))}
                        >
                          <div className="space-y-2">
                            <div className="grid grid-cols-3 gap-1">
                              {[
                                { label: 'All Dates', value: '' },
                                { label: 'Today', value: todayIso },
                                { label: 'Tomorrow', value: tomorrowIso },
                              ].map((preset) => {
                                const isActive = selectedDate === preset.value;
                                return (
                                  <button
                                    key={preset.label}
                                    type="button"
                                    onClick={() => {
                                      setSelectedDate(preset.value);
                                      setCurrentPage(1);
                                    }}
                                    className={`h-7 px-1.5 rounded-lg text-[11px] font-medium transition cursor-pointer ${
                                      isActive
                                        ? 'bg-white dark:bg-white/[0.14] text-[#0f766e] dark:text-teal-300 font-semibold shadow-2xs'
                                        : 'text-slate-600 dark:text-slate-400 hover:bg-white/60 dark:hover:bg-white/[0.06]'
                                    }`}
                                  >
                                    {preset.label}
                                  </button>
                                );
                              })}
                            </div>
                            <SalonDatePicker
                              value={selectedDate}
                              onValueChange={(v) => {
                                setSelectedDate(v || '');
                                setCurrentPage(1);
                              }}
                              placeholder="All dates"
                              aria-label="Filter waitlist by requested date"
                              className="w-full h-8 px-2.5 rounded-xl border border-slate-200/80 dark:border-white/10 bg-white/90 dark:bg-[#181920]/80 text-[12px] font-medium text-slate-800 dark:text-slate-200 shadow-2xs"
                            />
                          </div>
                        </SalonFilterDisclosureSection>
                      );
                    })()}

                    <SalonFilterSortSection
                      isOpen={openFilterSections.sort}
                      onToggle={() => setOpenFilterSections(prev => ({ ...prev, sort: !prev.sort }))}
                      activeValue={sortField}
                      activeDirection={sortDirection}
                      defaultValue="requestedDate"
                      onSelect={handleSortColumn}
                      options={[
                        { value: 'requestedDate', label: 'Date & Slot' },
                        { value: 'clientName', label: 'Client Name' },
                        { value: 'status', label: 'Status' },
                      ]}
                    />
                  </div>
          </div>
        </SalonAdaptiveFilterDrawer>

        <div className="flex-1 min-w-0 space-y-3 lg:space-y-0 lg:flex lg:flex-col lg:min-h-0 lg:overflow-y-clip lg:overflow-x-visible lg:gap-3 @container">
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
                  onChange={(nextValue) => {
                    setSearchQuery(nextValue);
                    setCurrentPage(1);
                  }}
                  placeholder="Search client, service, stylist"
                  enableSlashShortcut
                  compact={filterController.isSearchCompact}
                  className="flex-1 min-w-0 max-w-[320px]"
                />
              )}
              <SalonDrilldownFilterPill
                label={activeDrilldownLabel}
                onClear={handleResetWaitlistFilters}
              />
            </div>

            <div className="flex items-center gap-1.5 shrink-0 ml-auto">
              <SalonListPagination
                totalItems={sortedWaitlist.length}
                currentPage={safeWaitlistPage}
                pageSize={dynamicPageSize}
                onPageChange={setCurrentPage}
                onOpenAtlas={() => setViewMode('atlas')}
              />
              <SalonToolbarOverflowMenu
                compact={
                  filterController.isToolbarCompact || isWaitlistInspectorOpen ? true : undefined
                }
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
                    onClick: () => {
                      void fetchWaitlist();
                    },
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
              {!(isAddModalOpen && !editingEntry) && stats.total > 0 && (
                <SalonToolbarPrimaryButton
                  icon={<UserPlus className="w-3.5 h-3.5" />}
                  label="Add to Waitlist"
                  mobileLabel="Add"
                  compact={filterController.isToolbarCompact || isWaitlistInspectorOpen}
                  onClick={handleOpenAddEntry}
                  isActive={isAddModalOpen && !editingEntry}
                />
              )}
            </div>
          </SalonToolbarBar>

      {/* ── Waitlist Queue Table (Desktop) / Grid / Cards (Mobile) ── */}
      <div
        ref={waitlistCanvasRef}
        data-salon-scroll-canvas="true"
        className={`flex-1 min-w-0 lg:min-h-0 pb-1 @container ${
          viewMode === 'table' && paginatedWaitlist.length > 0
            ? 'lg:flex lg:flex-col lg:overflow-hidden'
            : `lg:overflow-y-auto overscroll-contain scrollbar-none ${
                sortedWaitlist.length > 0 && (viewMode === 'grid' || viewMode === 'atlas')
                  ? 'salon-grid-shadow-canvas'
                  : ''
              }`
        }`}
      >
        {sortedWaitlist.length === 0 ? (
          <SalonEmptyState
            icon={<Clock className="w-5 h-5" />}
            title={loading ? 'Loading waitlist queue' : stats.total === 0 ? 'No clients on waitlist yet' : 'No matching waitlist entries'}
            hint={
              loading
                ? 'Syncing standby slot requests'
                : stats.total === 0
                  ? 'Queue your first walk-in or requested client so the desk can notify them when a chair opens'
                  : 'Adjust your search keywords or queue status filter to view matching entries'
            }
            actionLabel={!loading && stats.total === 0 ? 'Add First Client to Waitlist' : undefined}
            onAction={!loading && stats.total === 0 ? () => handleOpenAddEntry() : undefined}
            secondaryLabel={!loading && stats.total > 0 ? 'Clear Filters' : undefined}
            onSecondaryAction={!loading && stats.total > 0 ? handleResetWaitlistFilters : undefined}
          />
        ) : viewMode === 'atlas' ? (
          <SalonSemanticAtlas
            layoutId="salon-waitlist-atlas"
            domainLabel="Status"
            gridPageSize={dynamicPageSize}
            items={atlasWaitlistItems}
            onSelectItem={(item, targetPage) => {
              const target = sortedWaitlist[item.index];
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
        ) : viewMode === 'grid' ? (
          <SalonZoomCanvas modeKey="waitlist-grid">
            <div className={SALON_STANDARD_GRID_COLS_CLASS}>
              {paginatedWaitlist.map((entry) => {
                const tier = resolveEntryTier(entry);
                const isSelected =
                  (isAddModalOpen && editingEntry?._id === entry._id) ||
                  (isNotifyModalOpen && selectedEntry?._id === entry._id) ||
                  (isViewPanelActive && liveViewingEntry?._id === entry._id);
                const stylistDisplay =
                  entry.stylistName === 'Any Available Senior Stylist'
                    ? 'Any Senior Stylist'
                    : entry.stylistName;

                return (
                  <div
                    key={`grid_${entry._id}`}
                    role="button"
                    tabIndex={0}
                    data-salon-selected={isSelected ? 'true' : undefined}
                    onClick={() => handleOpenViewDrawer(entry)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        handleOpenViewDrawer(entry);
                      }
                    }}
                    className={`p-2.5 rounded-2xl salon-tahoe-grid-card flex flex-col justify-between gap-2 text-left cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-900/25 dark:focus-visible:ring-white/30 ${
                      isSelected ? 'salon-card-selected' : ''
                    } ${highlightedWaitlistId === entry._id ? 'salon-atlas-target-ring' : ''}`}
                  >
                    <div className="space-y-0.5 min-w-0 text-[11px] leading-snug">
                      <div className="flex items-center justify-between gap-2 min-w-0">
                        <div className="min-w-0 flex-1 truncate">
                          <SalonClientTierName
                            name={entry.clientName}
                            tier={tier}
                            variant="card"
                            className="max-w-full truncate !whitespace-nowrap"
                          />
                        </div>
                        <span className={getWaitlistStatusPillClass(entry.status)}>
                          {entry.status}
                        </span>
                      </div>

                      <SalonPhoneInline
                        phone={entry.clientPhone}
                        className="text-slate-700 dark:text-zinc-200 font-medium"
                        iconClassName="w-3 h-3 text-slate-500 dark:text-zinc-400 shrink-0"
                      />

                      <div
                        className="text-slate-800 dark:text-zinc-200 truncate"
                        title={`Req. Service: ${entry.serviceName}`}
                      >
                        <span className="text-slate-500 dark:text-zinc-400 font-normal">Req. Service: </span>
                        <span className="font-medium">{entry.serviceName}</span>
                      </div>

                      <div
                        className="text-slate-600 dark:text-zinc-300 truncate"
                        title={`Stylist: ${stylistDisplay}`}
                      >
                        <span className="text-slate-500 dark:text-zinc-400">Stylist: </span>
                        {stylistDisplay}
                      </div>

                      <div
                        className="text-slate-600 dark:text-zinc-300 tabular-nums truncate"
                        title={`${formatWaitlistDateSlash(entry.requestedDate)} | ${entry.preferredTime}`}
                      >
                        {formatWaitlistDateSlash(entry.requestedDate)} | {entry.preferredTime}
                      </div>

                      <div
                        className="text-[10.5px] text-slate-500 dark:text-zinc-400 truncate"
                        title={entry.notes?.trim() || undefined}
                      >
                        <span className="font-medium text-slate-600 dark:text-zinc-300">Notes: </span>
                        {entry.notes?.trim() || '—'}
                      </div>
                    </div>

                    {renderWaitlistCardActionBar(entry)}
                  </div>
                );
              })}
            </div>
          </SalonZoomCanvas>
        ) : (
          <div className="@container h-fit max-h-full flex flex-col rounded-2xl salon-tahoe-table-shell overflow-hidden">
            {/* Desktop Table View */}
            <div className="hidden lg:block overflow-x-auto overscroll-x-contain flex-initial min-h-0 lg:overflow-y-auto overscroll-contain scrollbar-none">
              <table className="w-full text-left border-collapse text-xs">
                <thead className="sticky top-0 z-10 bg-slate-50/95 dark:bg-[#18181d]/95 backdrop-blur-sm">
                  <tr className="border-b border-slate-200/80 dark:border-white/10 bg-slate-50/70 dark:bg-white/[0.03] text-slate-600 dark:text-zinc-400 font-semibold text-[11px]">
                    <th className="py-2.5 px-3 text-center align-middle whitespace-nowrap">
                      <SalonSortableHeader
                        label="Client"
                        direction={sortField === 'clientName' ? sortDirection : null}
                        onClick={() => handleSortColumn('clientName')}
                      />
                    </th>
                    <th className="hidden @[640px]:table-cell py-2.5 px-2.5 @[960px]:px-4 text-center align-middle whitespace-nowrap">
                      Requested Service &amp; Stylist
                    </th>
                    <th className="py-2.5 px-2.5 @[960px]:px-4 text-center align-middle whitespace-nowrap">
                      <SalonSortableHeader
                        label="Date & Slot"
                        direction={sortField === 'requestedDate' ? sortDirection : null}
                        onClick={() => handleSortColumn('requestedDate')}
                      />
                    </th>
                    <th className="hidden @[920px]:table-cell py-2.5 px-2.5 @[960px]:px-4 text-center align-middle whitespace-nowrap">
                      Notes
                    </th>
                    <th className="hidden @[540px]:table-cell py-2.5 px-2.5 @[960px]:px-4 text-center align-middle whitespace-nowrap">
                      <SalonSortableHeader
                        label="Status"
                        direction={sortField === 'status' ? sortDirection : null}
                        onClick={() => handleSortColumn('status')}
                      />
                    </th>
                    <th className="py-2.5 px-3 text-center align-middle whitespace-nowrap">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-white/[0.06]">
                  {paginatedWaitlist.map((entry) => {
                    const tier = resolveEntryTier(entry);
                    const isSelected =
                      (isAddModalOpen && editingEntry?._id === entry._id) ||
                      (isNotifyModalOpen && selectedEntry?._id === entry._id) ||
                      (isViewPanelActive && liveViewingEntry?._id === entry._id);
                    const stylistDisplay =
                      entry.stylistName === 'Any Available Senior Stylist'
                        ? 'Any Senior Stylist'
                        : entry.stylistName;

                    return (
                      <tr
                        key={entry._id}
                        data-salon-selected={isSelected ? 'true' : undefined}
                        onClick={() => handleOpenViewDrawer(entry)}
                        className={`cursor-pointer ${
                          isSelected ? 'salon-row-selected' : ''
                        }`}
                      >
                        {/* Client */}
                        <td className="py-2.5 px-3 text-left align-middle">
                          <div className="whitespace-normal break-words leading-snug">
                            <SalonClientTierName name={entry.clientName} tier={tier} variant="table" />
                          </div>
                          <div className="text-[11px] tabular-nums text-slate-500 dark:text-zinc-400 mt-0.5 break-words">
                            {entry.clientPhone}
                          </div>
                          <div className="text-[10.5px] text-slate-500 dark:text-slate-400 break-words leading-snug mt-0.5 @[640px]:hidden">
                            <span className="font-semibold text-slate-600 dark:text-slate-300">
                              Service:
                            </span>{' '}
                            {entry.serviceName} · {stylistDisplay}
                          </div>
                          {entry.notes && (
                            <div
                              className="text-[10.5px] text-slate-500 dark:text-slate-400 break-words leading-snug mt-0.5 @[920px]:hidden max-h-14 overflow-y-auto overscroll-contain scrollbar-none"
                              title={entry.notes}
                            >
                              <span className="font-semibold text-slate-600 dark:text-slate-300">
                                Notes:
                              </span>{' '}
                              {entry.notes}
                            </div>
                          )}
                        </td>

                        {/* Service & Stylist */}
                        <td className="hidden @[640px]:table-cell py-2.5 px-2.5 @[960px]:px-4 text-center align-middle">
                          <div className="font-semibold text-slate-800 dark:text-zinc-200 break-words leading-snug">
                            {entry.serviceName}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5 break-words leading-snug">
                            Stylist: <span className="font-semibold">{stylistDisplay}</span>
                          </div>
                        </td>

                        {/* Date & Time Slot */}
                        <td className="py-2.5 px-2.5 @[960px]:px-4 text-center align-middle">
                          <div className="tabular-nums text-slate-800 dark:text-zinc-200 font-semibold">
                            {entry.requestedDate}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5 break-words leading-snug">
                            {entry.preferredTime}
                          </div>
                          <div className="mt-1 flex items-center justify-center @[540px]:hidden">
                            <span className={getWaitlistStatusPillClass(entry.status)}>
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
                            {entry.notes || (
                              <span className="text-slate-400 dark:text-zinc-500">—</span>
                            )}
                          </div>
                          {entry.notifiedAt && (
                            <div className="text-[10px] text-slate-500 dark:text-zinc-400 mt-0.5 font-medium tabular-nums">
                              Notified{' '}
                              {new Date(entry.notifiedAt).toLocaleTimeString([], {
                                hour: '2-digit',
                                minute: '2-digit',
                              })}
                            </div>
                          )}
                        </td>

                        {/* Status Badge */}
                        <td className="hidden @[540px]:table-cell py-2.5 px-2.5 @[960px]:px-4 text-center align-middle">
                          <span className={getWaitlistStatusPillClass(entry.status)}>
                            {entry.status}
                          </span>
                        </td>

                        {/* Actions */}
                        <td
                          className="py-2.5 px-3 text-center align-middle whitespace-nowrap"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <div className={SALON_TABLE_ACTION_GROUP_CLASS}>
                            <SalonViewActionButton
                              isSelected={isViewPanelActive && liveViewingEntry?._id === entry._id}
                              onClick={() => handleOpenViewDrawer(entry)}
                              label={`View waitlist details for ${entry.clientName}`}
                            />
                            <button
                              type="button"
                              disabled={entry.status === 'Booked'}
                              onClick={() => handleOpenNotifyModal(entry)}
                              title={entry.status === 'Booked' ? 'Already booked' : 'Dispatch slot availability WhatsApp'}
                              className="tahoe-touch-target relative h-7 px-2 rounded-lg bg-white/90 hover:bg-teal-50/85 hover:border-teal-300/85 dark:bg-white/[0.05] dark:hover:bg-teal-500/15 dark:hover:border-teal-500/40 border border-slate-200/85 dark:border-white/[0.12] text-slate-700 hover:text-teal-700 dark:text-zinc-200 dark:hover:text-teal-300 font-semibold text-[11px] inline-flex items-center justify-center gap-1 transition cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed shrink-0"
                            >
                              <Send className="w-3 h-3 shrink-0" />
                              <span className="hidden @[680px]:inline">Notify</span>
                            </button>

                            <button
                              type="button"
                              disabled={entry.status === 'Booked' || bookingEntryId === entry._id}
                              onClick={() => handleBookFromWaitlist(entry)}
                              title={entry.status === 'Booked' ? 'Already booked' : 'Create confirmed appointment and mark Booked'}
                              className="tahoe-touch-target relative h-7 px-2 rounded-lg bg-white/90 hover:bg-emerald-50/85 hover:border-emerald-300/85 dark:bg-white/[0.05] dark:hover:bg-emerald-500/15 dark:hover:border-emerald-500/40 border border-slate-200/85 dark:border-white/[0.12] text-slate-800 hover:text-emerald-700 dark:text-zinc-100 dark:hover:text-emerald-300 font-semibold text-[11px] inline-flex items-center justify-center gap-1 transition cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed shrink-0"
                            >
                              <CheckCircle2 className="w-3 h-3 shrink-0" />
                              <span className="hidden @[680px]:inline">
                                {bookingEntryId === entry._id ? 'Booking...' : 'Book'}
                              </span>
                            </button>

                            <button
                              type="button"
                              onClick={() => handleOpenEditEntry(entry)}
                              title="Edit waitlist entry"
                              aria-label={`Edit ${entry.clientName}`}
                              className={getSalonTableIconBtnClass('sky')}
                            >
                              <Edit2 className="w-3.5 h-3.5" />
                            </button>

                            <button
                              type="button"
                              onClick={(e) => setEntryToDelete({ entry, anchorEl: e.currentTarget })}
                              title="Remove from queue"
                              aria-label={`Remove ${entry.clientName}`}
                              className={getSalonTableIconBtnClass('rose')}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Phone Single-Row List View (< md) & Tablet Responsive Cards (768px-1023px) */}
            <SalonMobileListContainer>
              {paginatedWaitlist.map((entry) => {
                const tier = resolveEntryTier(entry);
                const isSelected =
                  (isAddModalOpen && editingEntry?._id === entry._id) ||
                  (isNotifyModalOpen && selectedEntry?._id === entry._id) ||
                  (isViewPanelActive && liveViewingEntry?._id === entry._id);
                const isBooked = entry.status === 'Booked';
                return (
                  <SalonMobileListRow
                    key={`mob_list_wl_${entry._id}`}
                    isSelected={isSelected}
                    onClick={() => handleOpenViewDrawer(entry)}
                    title={<SalonClientTierName name={entry.clientName} tier={tier} variant="table" />}
                    subtitle={`${entry.serviceName} · ${formatWaitlistDateSlash(entry.requestedDate)} ${entry.preferredTime}`}
                    statusPill={
                      <span className={getWaitlistStatusPillClass(entry.status)}>{entry.status}</span>
                    }
                    actions={[
                      {
                        id: 'view',
                        label: 'View Request',
                        icon: <Eye className="w-3.5 h-3.5" />,
                        onClick: () => handleOpenViewDrawer(entry),
                      },
                      {
                        id: 'notify',
                        label: 'Notify via WhatsApp',
                        icon: <Send className="w-3.5 h-3.5" />,
                        disabled: isBooked,
                        onClick: () => handleOpenNotifyModal(entry),
                      },
                      {
                        id: 'book',
                        label: 'Convert to Booking',
                        icon: <CheckCircle2 className="w-3.5 h-3.5" />,
                        tone: 'primary',
                        disabled: isBooked || bookingEntryId === entry._id,
                        onClick: () => handleBookFromWaitlist(entry),
                      },
                      {
                        id: 'edit',
                        label: 'Edit Request',
                        icon: <Edit2 className="w-3.5 h-3.5" />,
                        onClick: () => handleOpenEditEntry(entry),
                      },
                      {
                        id: 'delete',
                        label: 'Remove Entry',
                        icon: <Trash2 className="w-3.5 h-3.5" />,
                        tone: 'danger',
                        onClick: () => setEntryToDelete({ entry, anchorEl: document.body }),
                      },
                    ]}
                  />
                );
              })}
            </SalonMobileListContainer>

            <div className={`hidden md:grid ${SALON_MOBILE_CARD_GRID_CLASS} p-2 md:pb-2 min-h-0 overflow-y-auto scrollbar-none`}>
              {paginatedWaitlist.map((entry) => {
                const tier = resolveEntryTier(entry);
                const isSelected =
                  (isAddModalOpen && editingEntry?._id === entry._id) ||
                  (isNotifyModalOpen && selectedEntry?._id === entry._id) ||
                  (isViewPanelActive && liveViewingEntry?._id === entry._id);
                const stylistDisplay =
                  entry.stylistName === 'Any Available Senior Stylist'
                    ? 'Any Senior Stylist'
                    : entry.stylistName;

                return (
                  <div
                    key={entry._id}
                    role="button"
                    tabIndex={0}
                    onClick={() => handleOpenViewDrawer(entry)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        handleOpenViewDrawer(entry);
                      }
                    }}
                    className={`p-2.5 rounded-xl salon-tahoe-grid-card flex flex-col justify-between gap-2 text-left cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-900/25 dark:focus-visible:ring-white/30 ${
                      isSelected ? 'salon-card-selected' : ''
                    } ${highlightedWaitlistId === entry._id ? 'salon-atlas-target-ring' : ''}`}
                  >
                    <div className="space-y-0.5 min-w-0 text-[11px] leading-snug">
                      <div className="flex items-center justify-between gap-2 min-w-0">
                        <div className="min-w-0 flex-1 truncate">
                          <SalonClientTierName
                            name={entry.clientName}
                            tier={tier}
                            variant="card"
                            className="max-w-full truncate !whitespace-nowrap"
                          />
                        </div>
                        <span className={getWaitlistStatusPillClass(entry.status)}>
                          {entry.status}
                        </span>
                      </div>

                      <SalonPhoneInline
                        phone={entry.clientPhone}
                        className="text-slate-700 dark:text-zinc-200 font-medium"
                        iconClassName="w-3 h-3 text-slate-500 dark:text-zinc-400 shrink-0"
                      />

                      <div
                        className="text-slate-800 dark:text-zinc-200 truncate"
                        title={`Req. Service: ${entry.serviceName}`}
                      >
                        <span className="text-slate-500 dark:text-zinc-400 font-normal">Req. Service: </span>
                        <span className="font-medium">{entry.serviceName}</span>
                      </div>

                      <div
                        className="text-slate-600 dark:text-zinc-300 truncate"
                        title={`Stylist: ${stylistDisplay}`}
                      >
                        <span className="text-slate-500 dark:text-zinc-400">Stylist: </span>
                        {stylistDisplay}
                      </div>

                      <div className="text-slate-600 dark:text-zinc-300 tabular-nums truncate">
                        {formatWaitlistDateSlash(entry.requestedDate)} | {entry.preferredTime}
                      </div>

                      <div
                        className="text-[10.5px] text-slate-500 dark:text-zinc-400 truncate"
                        title={entry.notes?.trim() || undefined}
                      >
                        <span className="font-medium text-slate-600 dark:text-zinc-300">Notes: </span>
                        {entry.notes?.trim() || '—'}
                      </div>
                    </div>

                    {renderWaitlistCardActionBar(entry, true)}
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
      </div>

      <SalonSplitInspector
        isOpen={isWaitlistInspectorOpen}
        panelKey={
          isAddModalOpen
            ? `waitlist-add-${editingEntry?._id || 'new'}`
            : isNotifyModalOpen && selectedEntry
            ? `waitlist-notify-${selectedEntry._id}`
            : isViewPanelActive && liveViewingEntry
            ? `waitlist-detail-${liveViewingEntry._id}`
            : null
        }
        onClose={() => {
          setIsAddModalOpen(false);
          setIsNotifyModalOpen(false);
          setIsViewDrawerOpen(false);
          setViewingEntry(null);
          setFormError('');
          setNotifyError('');
        }}
        surface={isViewPanelActive ? 'slate' : 'glass'}
        size={isViewPanelActive ? 'standard' : 'compact'}
        ariaLabel="Waitlist Inspector"
      >
      {/* ── View Drawer: Waitlist Entry + Matched Client Profile ── */}
      {isViewPanelActive && liveViewingEntry && (() => {
        const viewTier = resolveEntryTier(liveViewingEntry);
        const viewStylist =
          liveViewingEntry.stylistName === 'Any Available Senior Stylist'
            ? 'Any Senior Stylist'
            : liveViewingEntry.stylistName;
        const matchedClientId = liveViewingEntry.clientId || viewingMatchedClient?._id || '';
        const historyItems =
          (matchedClientId && fetchedHistoryMap[matchedClientId]) ||
          viewingMatchedClient?.treatmentHistory ||
          [];
        const isHistoryLoading = Boolean(matchedClientId && loadingHistoryKey === matchedClientId);
        const totalHistory = historyItems.length;
        const maxHistoryPage = Math.max(1, Math.ceil(totalHistory / viewHistoryPageSize));
        const safeHistoryPage = Math.min(viewHistoryPage, maxHistoryPage);
        const pagedHistory = historyItems.slice(
          (safeHistoryPage - 1) * viewHistoryPageSize,
          safeHistoryPage * viewHistoryPageSize
        );
        const clientAge = viewingMatchedClient?.dateOfBirth
          ? calculateAgeFromDob(viewingMatchedClient.dateOfBirth)
          : null;

        return (
          <div className="flex flex-col flex-initial min-h-0 max-h-full overflow-hidden">
            {/* Header: Metallic Tier Name + Bento Status Pill + Close X */}
            <div className="shrink-0 px-4 pt-3 pb-1.5 flex items-center justify-between gap-2">
              <div className="min-w-0 flex-1 flex items-center gap-1.5 flex-wrap">
                <h2 className="min-w-0">
                  <SalonClientTierName
                    name={liveViewingEntry.clientName}
                    tier={viewTier}
                    variant="drawer"
                  />
                </h2>
                <span className={getWaitlistStatusPillClass(liveViewingEntry.status)}>
                  {liveViewingEntry.status}
                </span>
              </div>

              <button
                type="button"
                onClick={() => {
                  setIsViewDrawerOpen(false);
                  setViewingEntry(null);
                }}
                aria-label="Close waitlist details"
                className="tahoe-touch-target relative w-9 h-9 md:w-8 md:h-8 flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-zinc-200 hover:bg-white/70 dark:hover:bg-white/10 transition cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* 2-Tab Curved Rectangular Segmented Control */}
            <div className="px-4 pb-2 shrink-0">
              <SalonSegmentedControl<'overview' | 'history'>
                layoutId={`waitlist-view-tabs-${liveViewingEntry._id}`}
                ariaLabel="Waitlist entry sections"
                compact={false}
                shape="rect"
                equalWidth={true}
                className="w-full"
                buttonClassName="text-[11px] min-h-[38px] sm:min-h-0 whitespace-nowrap"
                value={viewDrawerPage}
                onChange={(nextPage) => {
                  if (nextPage === 'history') setViewHistoryPage(1);
                  setViewDrawerPage(nextPage);
                }}
                options={[
                  { value: 'overview', label: 'Overview' },
                  { value: 'history', label: `Visit History (${totalHistory})` },
                ]}
              />
            </div>

            <AnimatePresence mode="wait" initial={false}>
            {viewDrawerPage === 'history' ? (
              <motion.div
                key="history"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.12, ease: [0.22, 1, 0.36, 1] }}
                className="flex-1 min-h-0 flex flex-col overflow-hidden"
              >
                <div
                  ref={viewingHistoryListRef}
                  className="flex-1 min-h-0 overflow-y-auto overscroll-contain scrollbar-none px-4 py-1.5 space-y-2"
                >
                  {isHistoryLoading && historyItems.length === 0 ? (
                    <div className="p-4 rounded-2xl bg-white/80 dark:bg-white/[0.05] border border-slate-200/80 dark:border-white/10 text-center text-xs text-slate-500 dark:text-zinc-400">
                      Loading client history...
                    </div>
                  ) : pagedHistory.length === 0 ? (
                    <div className="p-4 rounded-2xl bg-white/80 dark:bg-white/[0.05] border border-slate-200/80 dark:border-white/10 text-center text-xs text-slate-500 dark:text-zinc-400">
                      No prior completed treatments recorded yet.
                    </div>
                  ) : (
                    pagedHistory.map((item, idx) => (
                      <div
                        key={`${item.date}-${item.serviceName}-${idx}`}
                        className="rounded-xl bg-white/85 dark:bg-white/[0.05] border border-slate-200/80 dark:border-white/10 px-3 py-2 text-xs space-y-0.5"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <span className="font-semibold text-slate-900 dark:text-white whitespace-normal break-words min-w-0">
                            {item.serviceName}
                          </span>
                          <span className="font-semibold text-slate-800 dark:text-zinc-200 tabular-nums shrink-0">
                            ₹{Math.round(item.price || 0).toLocaleString('en-IN')}
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-zinc-400">
                          <span className="whitespace-normal break-words">
                            {item.stylistName || 'Salon Team'}
                          </span>
                          <span className="tabular-nums shrink-0">
                            {new Date(item.date).toLocaleDateString('en-IN', {
                              day: '2-digit',
                              month: 'short',
                              year: 'numeric',
                            })}
                          </span>
                        </div>
                        {item.colorFormula && (
                          <div className="text-[11px] text-slate-600 dark:text-zinc-300 whitespace-normal break-words">
                            <span className="font-medium text-slate-700 dark:text-zinc-200">Formula: </span>
                            {item.colorFormula}
                          </div>
                        )}
                        {item.notes && (
                          <div className="text-[11px] text-slate-500 dark:text-zinc-400 whitespace-normal break-words">
                            {item.notes}
                          </div>
                        )}
                      </div>
                    ))
                  )}
                </div>

                {totalHistory > viewHistoryPageSize && (
                  <div className="shrink-0 px-4 py-2.5 flex items-center justify-end gap-2">
                    <SalonListPagination
                      totalItems={totalHistory}
                      currentPage={safeHistoryPage}
                      pageSize={viewHistoryPageSize}
                      onPageChange={setViewHistoryPage}
                    />
                  </div>
                )}
              </motion.div>
            ) : (
              <motion.div
                key="overview"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.12, ease: [0.22, 1, 0.36, 1] }}
                className="flex-1 min-h-0 flex flex-col overflow-hidden"
              >
                <div
                  data-testid="waitlist-overview-body"
                  className="flex-1 min-h-0 overflow-y-auto overscroll-contain scrollbar-none px-4 pt-1 pb-3 space-y-2.5"
                >
                  <SalonInspectorOverviewCard title="Waitlist Request">
                    <SalonInspectorKvRow
                      label="Client Name"
                      value={liveViewingEntry.clientName}
                      emphasis
                    />
                    <SalonInspectorKvRow
                      label="WhatsApp Phone"
                      value={
                        <a
                          href={`tel:${String(liveViewingEntry.clientPhone || '').replace(/\s+/g, '')}`}
                          className="font-medium text-slate-800 dark:text-zinc-200 hover:underline tabular-nums transition"
                        >
                          {liveViewingEntry.clientPhone}
                        </a>
                      }
                    />
                    <SalonInspectorKvRow
                      label="Desired Service"
                      value={liveViewingEntry.serviceName || 'Any service'}
                      emphasis
                    />
                    <SalonInspectorKvRow label="Requested Stylist" value={viewStylist} />
                    <SalonInspectorKvRow
                      label="Requested Date"
                      value={formatWaitlistDateSlash(liveViewingEntry.requestedDate)}
                      tabular
                    />
                    <SalonInspectorKvRow
                      label="Preferred Slot"
                      value={liveViewingEntry.preferredTime}
                      tabular
                    />
                    <SalonInspectorKvRow label="Queue Status" value={liveViewingEntry.status} />
                    <SalonInspectorKvRow
                      label="Notified At"
                      value={
                        liveViewingEntry.notifiedAt
                          ? new Date(liveViewingEntry.notifiedAt).toLocaleString('en-IN', {
                              day: '2-digit',
                              month: 'short',
                              hour: '2-digit',
                              minute: '2-digit',
                            })
                          : null
                      }
                      tabular
                    />
                    {liveViewingEntry.offerExpiresAt && (
                      <SalonInspectorKvRow
                        label="Offer Hold Expiry"
                        value={(() => {
                          const expMs = new Date(liveViewingEntry.offerExpiresAt).getTime();
                          const isExpired = !Number.isNaN(expMs) && expMs < Date.now();
                          const labelTime = new Date(liveViewingEntry.offerExpiresAt).toLocaleTimeString('en-IN', {
                            hour: '2-digit',
                            minute: '2-digit',
                          });
                          return (
                            <span
                              className={`inline-flex items-center px-2 py-0.5 rounded-md text-[10.5px] font-semibold border tabular-nums ${
                                isExpired
                                  ? 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800/50'
                                  : 'bg-teal-50 text-teal-800 border-teal-200 dark:bg-teal-950/40 dark:text-teal-300 dark:border-teal-800/50'
                              }`}
                            >
                              {isExpired
                                ? `Expired (${labelTime})`
                                : `${liveViewingEntry.holdMinutes || 30}m Hold · Until ${labelTime}`}
                            </span>
                          );
                        })()}
                      />
                    )}
                    <SalonInspectorKvRow
                      label="Queue Notes"
                      value={liveViewingEntry.notes?.trim() || null}
                    />
                  </SalonInspectorOverviewCard>

                  <SalonInspectorOverviewCard title="Client Profile">
                    {viewingMatchedClient ? (
                      <>
                        <SalonInspectorKvRow
                          label="Email"
                          value={viewingMatchedClient.email || null}
                        />
                        <SalonInspectorKvRow
                          label="DOB & Age"
                          value={
                            viewingMatchedClient.dateOfBirth
                              ? `${formatWaitlistDateSlash(viewingMatchedClient.dateOfBirth)}${
                                  clientAge !== null ? ` (${clientAge} yrs)` : ''
                                }`
                              : null
                          }
                          tabular
                        />
                        <SalonInspectorKvRow
                          label="Segment & Tier"
                          value={`${viewingMatchedClient.segment || 'Regular'} | ${getClientTierLabel(viewTier)}`}
                        />
                        <SalonInspectorKvRow
                          label="Gender"
                          value={
                            viewingMatchedClient.gender
                              ? viewingMatchedClient.gender.charAt(0).toUpperCase() +
                                viewingMatchedClient.gender.slice(1)
                              : null
                          }
                        />
                        <SalonInspectorKvRow
                          label="Visits & Spend"
                          value={`${Number(viewingMatchedClient.totalVisits || 0)} visits | ₹${Number(
                            viewingMatchedClient.totalSpent || 0
                          ).toLocaleString('en-IN')}`}
                          tabular
                        />
                        <SalonInspectorKvRow
                          label="Last Visit"
                          value={
                            viewingMatchedClient.lastVisit
                              ? new Date(viewingMatchedClient.lastVisit).toLocaleDateString('en-IN', {
                                  day: '2-digit',
                                  month: 'short',
                                  year: 'numeric',
                                })
                              : null
                          }
                          tabular
                        />
                        <SalonInspectorKvRow
                          label="Loyalty & Wallet"
                          value={`${Number(viewingMatchedClient.loyaltyPoints || 0)} pts | ₹${Number(
                            viewingMatchedClient.walletBalance || 0
                          ).toLocaleString('en-IN')} Wallet`}
                          tabular
                        />
                        <SalonInspectorKvRow
                          label="Default Stylist"
                          value={viewingMatchedClient.preferredStylist || 'No preference'}
                        />
                        <SalonInspectorKvRow
                          label="Allergy Alert"
                          value={
                            viewingMatchedClient.patchTestAlert?.trim() ? (
                              <span className="font-semibold text-rose-700 dark:text-rose-300">
                                {viewingMatchedClient.patchTestAlert}
                              </span>
                            ) : (
                              'None'
                            )
                          }
                        />
                        <SalonInspectorKvRow
                          label="Color Formula"
                          value={viewingMatchedClient.colorFormulaNotes?.trim() || null}
                        />
                        <SalonInspectorKvRow
                          label="Client Notes"
                          value={viewingMatchedClient.generalNotes?.trim() || null}
                        />
                      </>
                    ) : (
                      <SalonInspectorKvRow
                        label="Client Record"
                        value="Walk-in standby guest (not yet in Clients)"
                      />
                    )}
                  </SalonInspectorOverviewCard>
                </div>

                {/* Mobile Sheet Compact Action Footer (Desktop keeps adjacent list/grid actions) */}
                <div className="lg:hidden shrink-0 px-4 pt-2 pb-3 sm:pb-4 grid grid-cols-2 sm:grid-cols-4 gap-2 border-t border-slate-200/70 dark:border-white/[0.08]">
                  <button
                    type="button"
                    disabled={liveViewingEntry.status === 'Booked'}
                    onClick={() => handleOpenNotifyModal(liveViewingEntry)}
                    className="tahoe-touch-target min-h-[42px] px-2.5 rounded-xl border border-slate-200/85 dark:border-white/[0.12] bg-white/85 dark:bg-white/[0.06] text-slate-700 dark:text-zinc-200 text-xs font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-40 cursor-pointer"
                  >
                    <Send className="w-3.5 h-3.5 shrink-0" />
                    <span>Notify</span>
                  </button>
                  <button
                    type="button"
                    disabled={liveViewingEntry.status === 'Booked' || bookingEntryId === liveViewingEntry._id}
                    onClick={() => handleBookFromWaitlist(liveViewingEntry)}
                    className="tahoe-touch-target min-h-[42px] px-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-40 cursor-pointer"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                    <span>{bookingEntryId === liveViewingEntry._id ? 'Booking...' : 'Book'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleOpenEditEntry(liveViewingEntry)}
                    className="tahoe-touch-target min-h-[42px] px-2.5 rounded-xl border border-slate-200/85 dark:border-white/[0.12] bg-white/85 dark:bg-white/[0.06] text-slate-700 dark:text-zinc-200 text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Edit2 className="w-3.5 h-3.5 shrink-0" />
                    <span>Edit</span>
                  </button>
                  <button
                    type="button"
                    onClick={(e) => setEntryToDelete({ entry: liveViewingEntry, anchorEl: e.currentTarget })}
                    className="tahoe-touch-target min-h-[42px] px-2.5 rounded-xl border border-rose-200/85 dark:border-rose-500/35 bg-rose-50/75 dark:bg-rose-950/40 text-rose-600 dark:text-rose-300 text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5 shrink-0" />
                    <span>Delete</span>
                  </button>
                </div>
              </motion.div>
            )}
            </AnimatePresence>
          </div>
        );
      })()}
      {/* ── Modal: Add Client to Waitlist ── */}
      {isAddModalOpen && (
        <div className="flex flex-col flex-initial min-h-0 max-h-full overflow-hidden">
          <div className="px-4 py-3 flex items-center justify-between gap-2 shrink-0">
            <div className="min-w-0">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white whitespace-normal break-words leading-snug">
                {editingEntry ? 'Edit Waitlist Entry' : 'Add to Waitlist'}
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-zinc-400 whitespace-normal break-words leading-snug">
                {editingEntry
                  ? `Updating ${editingEntry.clientName}`
                  : 'Standby client, preferred slot, and service'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setFormError('');
                setIsAddModalOpen(false);
                setEditingEntry(null);
              }}
              aria-label="Close waitlist form"
              className="tahoe-touch-target relative w-9 h-9 md:w-8 md:h-8 flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-zinc-200 hover:bg-white/70 dark:hover:bg-white/10 transition cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <SalonPagedForm
            resetKey={`waitlist-add-${isAddModalOpen}-${editingEntry?._id || 'new'}`}
            onSubmit={handleSaveEntry}
            onCancel={() => {
              setFormError('');
              setIsAddModalOpen(false);
              setEditingEntry(null);
            }}
            topBanner={
              formError ? (
                <div className="px-3 py-2 rounded-xl bg-white/85 dark:bg-white/[0.07] border border-amber-300/70 dark:border-amber-500/30 text-xs text-amber-900 dark:text-amber-200 font-medium shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
                  {formError}
                </div>
              ) : undefined
            }
            submitLabel={editingEntry ? 'Save Waitlist Entry' : 'Add to Standby Queue'}
            submittingLabel={editingEntry ? 'Saving...' : 'Adding...'}
            isSubmitting={submitting}
            footerClassName="!bg-transparent !border-t-0"
            blocks={[
              {
                id: 'wl-client-identity',
                content: (() => {
                  const q = formData.clientName.trim().toLowerCase();
                  const qDigits = formData.clientPhone.replace(/\D/g, '');
                  const suggestedClients =
                    !editingEntry && clientSuggestOpen && clientCatalog.length > 0
                      ? clientCatalog
                          .filter((c) => {
                            if (!q && qDigits.length <= 2) return true;
                            const nameMatch = q ? c.name.toLowerCase().includes(q) : false;
                            const phoneMatch =
                              qDigits.length > 2
                                ? (c.phone || '').replace(/\D/g, '').includes(qDigits)
                                : false;
                            return nameMatch || phoneMatch;
                          })
                          .slice(0, 6)
                      : [];

                  return (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <div className="min-w-0 relative">
                        <label className="block text-xs font-medium text-slate-700 dark:text-zinc-300 mb-1">
                          Client Full Name *
                        </label>
                        <input
                          type="text"
                          required
                          placeholder="Search or enter name"
                          value={formData.clientName}
                          onFocus={() => setClientSuggestOpen(true)}
                          onBlur={() => window.setTimeout(() => setClientSuggestOpen(false), 160)}
                          onChange={e => {
                            setSelectedClientId('');
                            setClientSuggestOpen(true);
                            setFormData({ ...formData, clientName: e.target.value });
                          }}
                          className="w-full min-w-0 min-h-[44px] md:min-h-[34px] px-3 py-1.5 rounded-xl bg-white/82 focus:bg-white dark:bg-white/[0.06] dark:focus:bg-white/[0.1] border border-slate-200/85 dark:border-white/10 text-slate-900 dark:text-white focus:outline-none focus:border-slate-400 text-base md:text-xs"
                        />
                        {suggestedClients.length > 0 && (
                          <div className="absolute z-40 left-0 right-0 mt-1 rounded-xl bg-white/95 dark:bg-[#1a1c24]/98 border border-slate-200/90 dark:border-white/15 shadow-lg max-h-44 overflow-y-auto py-1">
                            {suggestedClients.map((c) => (
                              <button
                                key={c._id}
                                type="button"
                                onMouseDown={(e) => {
                                  e.preventDefault();
                                  setSelectedClientId(c._id);
                                  setFormData((prev) => ({
                                    ...prev,
                                    clientName: c.name,
                                    clientPhone: c.phone || prev.clientPhone,
                                  }));
                                  setClientSuggestOpen(false);
                                }}
                                className="w-full px-3 py-1.5 text-left hover:bg-teal-50/80 dark:hover:bg-teal-950/40 flex items-center justify-between gap-2 text-xs cursor-pointer"
                              >
                                <span className="font-semibold text-slate-900 dark:text-white truncate">
                                  {c.name}
                                </span>
                                <span className="text-[11px] text-slate-500 dark:text-zinc-400 tabular-nums shrink-0">
                                  {c.phone}
                                </span>
                              </button>
                            ))}
                          </div>
                        )}
                      </div>

                      <div className="min-w-0">
                        <label className="block text-xs font-medium text-slate-700 dark:text-zinc-300 mb-1">
                          WhatsApp Phone *
                        </label>
                        <input
                          type="tel"
                          required
                          data-salon-phone="true"
                          placeholder="+91 98765 43210"
                          value={formData.clientPhone}
                          onChange={e => setFormData({ ...formData, clientPhone: e.target.value })}
                          className="w-full min-w-0 min-h-[44px] md:min-h-[34px] px-3 py-1.5 rounded-xl bg-white/82 focus:bg-white dark:bg-white/[0.06] dark:focus:bg-white/[0.1] border border-slate-200/85 dark:border-white/10 text-slate-900 dark:text-white tabular-nums focus:outline-none focus:border-slate-400 text-base md:text-xs"
                        />
                      </div>
                    </div>
                  );
                })(),
              },
              {
                id: 'wl-date-slot',
                content: (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div className="min-w-0">
                      <label className="block text-xs font-medium text-slate-700 dark:text-zinc-300 mb-1">
                        Requested Date *
                      </label>
                      <SalonDatePicker
                        required
                        aria-label="Requested Date"
                        value={formData.requestedDate}
                        onChange={e => setFormData({ ...formData, requestedDate: e.target.value })}
                        className="w-full min-w-0 min-h-[44px] md:min-h-[34px] px-2.5 py-1.5 rounded-xl bg-white/82 focus:bg-white dark:bg-white/[0.06] dark:focus:bg-white/[0.1] border border-slate-200/85 dark:border-white/10 text-slate-900 dark:text-white tabular-nums focus:outline-none focus:border-slate-400 cursor-pointer text-base md:text-xs"
                      />
                    </div>

                    <div className="min-w-0">
                      <label className="block text-xs font-medium text-slate-700 dark:text-zinc-300 mb-1">
                        Preferred Slot
                      </label>
                      <SalonSelect
                        value={formData.preferredTime}
                        onChange={e => setFormData({ ...formData, preferredTime: e.target.value })}
                        className="w-full min-w-0 min-h-[44px] md:min-h-[34px] px-2.5 py-1.5 rounded-xl bg-white/82 focus:bg-white dark:bg-white/[0.06] dark:focus:bg-white/[0.1] border border-slate-200/85 dark:border-white/10 text-slate-900 dark:text-white focus:outline-none focus:border-slate-400 cursor-pointer text-base md:text-xs"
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
                      <label className="block text-xs font-medium text-slate-700 dark:text-zinc-300 mb-1">
                        Desired Service
                      </label>
                      <SalonSelect
                        searchable
                        searchPlaceholder="Select treatment — type name"
                        value={formData.serviceName}
                        onChange={e => setFormData({ ...formData, serviceName: e.target.value })}
                        className="w-full min-w-0 min-h-[44px] md:min-h-[34px] px-3 py-1.5 rounded-xl bg-white/82 focus:bg-white dark:bg-white/[0.06] dark:focus:bg-white/[0.1] border border-slate-200/85 dark:border-white/10 text-slate-900 dark:text-white focus:outline-none focus:border-slate-400 text-base md:text-xs cursor-pointer"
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
                      <label className="block text-xs font-medium text-slate-700 dark:text-zinc-300 mb-1">
                        Requested Stylist
                      </label>
                      <SalonSelect
                        searchable
                        searchPlaceholder="Any Senior Stylist — type name"
                        value={formData.stylistName}
                        onChange={e => setFormData({ ...formData, stylistName: e.target.value })}
                        className="w-full min-w-0 min-h-[44px] md:min-h-[34px] px-3 py-1.5 rounded-xl bg-white/82 focus:bg-white dark:bg-white/[0.06] dark:focus:bg-white/[0.1] border border-slate-200/85 dark:border-white/10 text-slate-900 dark:text-white focus:outline-none focus:border-slate-400 text-base md:text-xs cursor-pointer"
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
                    <label className="block text-xs font-medium text-slate-700 dark:text-zinc-300 mb-1">
                      Notes &amp; Special Instructions
                    </label>
                    <textarea
                      rows={2}
                      placeholder="e.g. Needs consultation patch test first..."
                      value={formData.notes}
                      onChange={e => setFormData({ ...formData, notes: e.target.value })}
                      className="w-full min-w-0 px-3 py-2 rounded-xl bg-white/82 focus:bg-white dark:bg-white/[0.06] dark:focus:bg-white/[0.1] border border-slate-200/85 dark:border-white/10 text-slate-900 dark:text-white focus:outline-none focus:border-slate-400 text-base md:text-xs resize-none"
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
          <div className="px-4 py-3 flex items-center justify-between gap-2 shrink-0">
            <div className="min-w-0">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white whitespace-normal break-words leading-snug">
                Dispatch Slot Opening Alert
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-zinc-400 whitespace-normal break-words leading-snug">
                Send WhatsApp booking link to {selectedEntry.clientName}
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setNotifyError('');
                setIsNotifyModalOpen(false);
              }}
              aria-label="Close slot alert form"
              className="tahoe-touch-target relative w-9 h-9 md:w-8 md:h-8 flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-zinc-200 hover:bg-white/70 dark:hover:bg-white/10 transition cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <SalonPagedForm
            resetKey={`waitlist-notify-${selectedEntry._id}-${isNotifyModalOpen}`}
            onSubmit={(e) => {
              e.preventDefault();
              void handleSendWhatsAppNotification();
            }}
            onCancel={() => {
              setNotifyError('');
              setIsNotifyModalOpen(false);
            }}
            topBanner={
              notifyError ? (
                <div className="px-3 py-2 rounded-xl bg-white/85 dark:bg-white/[0.07] border border-amber-300/70 dark:border-amber-500/30 text-xs text-amber-900 dark:text-amber-200 font-medium shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
                  {notifyError}
                </div>
              ) : undefined
            }
            submitLabel="Dispatch WhatsApp Alert"
            submittingLabel="Dispatching..."
            isSubmitting={submitting}
            submitIcon={<Send className="w-3.5 h-3.5" />}
            footerClassName="!bg-transparent !border-t-0"
            blocks={[
              {
                id: 'wl-notify-summary',
                content: (
                  <div className="p-3 rounded-2xl bg-white/75 dark:bg-white/[0.05] border border-slate-200/80 dark:border-white/10 space-y-1 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-slate-500 shrink-0">Recipient</span>
                      <span className="min-w-0 text-right">
                        <SalonClientTierName
                          name={selectedEntry.clientName}
                          tier={resolveEntryTier(selectedEntry)}
                          variant="table"
                        />
                      </span>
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
                id: 'wl-notify-hold-expiry',
                content: (
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <label className="text-xs font-medium text-slate-700 dark:text-zinc-300">
                        Slot Offer Hold Expiry (Minutes)
                      </label>
                      <span className="text-[11px] font-semibold text-teal-700 dark:text-teal-300 tabular-nums">
                        {notifyHoldMinutes}m hold window
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {[15, 30, 60, 120].map((mins) => (
                        <button
                          key={mins}
                          type="button"
                          onClick={() => setNotifyHoldMinutes(mins)}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition cursor-pointer tabular-nums ${
                            notifyHoldMinutes === mins
                              ? 'bg-[#0f766e] text-white border-[#0f766e] dark:bg-teal-600 dark:border-teal-500'
                              : 'bg-white/82 dark:bg-white/[0.06] text-slate-700 dark:text-zinc-200 border-slate-200/85 dark:border-white/10'
                          }`}
                        >
                          {mins}m
                        </button>
                      ))}
                      <input
                        type="number"
                        min={5}
                        max={1440}
                        value={notifyHoldMinutes}
                        onChange={(e) =>
                          setNotifyHoldMinutes(Math.max(5, Math.min(1440, Math.round(Number(e.target.value) || 30))))
                        }
                        aria-label="Custom hold minutes"
                        className="w-20 min-h-[30px] px-2 py-1 rounded-lg bg-white/82 dark:bg-white/[0.06] border border-slate-200/85 dark:border-white/10 text-xs tabular-nums text-slate-900 dark:text-white"
                      />
                    </div>
                  </div>
                ),
              },
              {
                id: 'wl-notify-message',
                content: (
                  <div className="min-w-0">
                    <label className="block text-xs font-medium text-slate-700 dark:text-zinc-300 mb-1">
                      WhatsApp Message Preview
                    </label>
                    <textarea
                      rows={4}
                      required
                      value={customNotifyMsg}
                      onChange={e => setCustomNotifyMsg(e.target.value)}
                      className="w-full min-w-0 p-2.5 rounded-xl bg-white/82 focus:bg-white dark:bg-white/[0.06] dark:focus:bg-white/[0.1] border border-slate-200/85 dark:border-white/10 text-slate-900 dark:text-white font-sans text-base md:text-xs focus:outline-none focus:border-slate-400"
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
    </MotionConfig>
  );
};

