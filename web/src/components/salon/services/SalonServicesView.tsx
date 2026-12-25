'use client';

import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { MotionConfig } from 'framer-motion';
import { TahoeSwitchRow } from '@/components/shared/TahoeSwitch';
import { SalonSelect } from '../shared/SalonSelect';
import { SalonDatePicker } from '../shared/SalonDatePicker';
import { SalonSegmentedControl } from '../shared/SalonSegmentedControl';
import { SalonClientTierName, getClientTierLabel } from '../shared/SalonClientTierBadge';
import { Tenant } from '@/types';
import { SalonService, SalonAppointment, SalonStaff, SalonClient } from '@/types/salon';
import { apiClient } from '@/lib/api';
import {
  buildSalonCacheKey,
  getSalonCached,
  setSalonCached,
} from '../shared/salonDataCache';
import { SalonSplitInspector } from '../shared/SalonSplitInspector';
import {
  SALON_MINT_BOOK_BTN_CLASS,
  SALON_TABLE_ACTION_GROUP_CLASS,
  SalonInspectorKvRow,
  SalonInspectorOverviewCard,
  SalonViewActionButton,
  getSalonTableIconBtnClass,
} from '../shared/SalonInspectorPrimitives';
import {
  SALON_BENTO_STATUS_SURFACES,
  SALON_STATUS_BADGE_BASE,
} from '../shared/SalonStatusTheme';
import { SalonKpiCard, SalonKpiStrip } from '../shared/SalonKpiStrip';
import {
  MicroCapsuleBars,
  MicroGradientRing,
  MicroProportionalTrack,
  MicroStepDots
} from '@/components/widgets/SalonBentoCharts';
import { SalonPagedForm } from '../shared/SalonPagedForm';
import { SalonConfirmDialog } from '../shared/SalonConfirmPopover';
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
  SalonSortState,
  SalonToolbarBar,
  SalonToolbarOverflowMenu,
  SalonToolbarPrimaryButton,
  SalonToolbarSearch,
  SalonViewMode,
  paginateSalonItems,
  toggleSalonSortState,
  useSalonDynamicPageSize,
  useSalonFilterController,
} from '../shared/SalonToolbarPrimitives';
import { SalonDrilldownPayload } from '../shared/salonDrilldown';
import { SalonDrilldownFilterPill } from '../shared/SalonDrilldownFilterPill';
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
  SALON_STYLISTS,
  ALL_SALON_SERVICES,
  OPERATING_HOURS,
  getDemoAppointments
} from '../schedule/SalonScheduleView';
import {
  Scissors,
  Plus,
  CheckCircle2,
  AlertCircle,
  X,
  Edit2,
  Trash2,
  ArrowLeft,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  RotateCw,
  Calendar,
  CalendarDays,
  Share2,
  MessageSquare,
  Check,
  PanelLeftClose,
  List,
  LayoutGrid,
  Eye,
} from 'lucide-react';
import { SalonMobileListContainer, SalonMobileListRow } from '../shared/SalonMobileListRow';

type ServiceSortField = 'default' | 'name' | 'durationMinutes' | 'price' | 'yield';
type ServiceTableSortField = 'name' | 'durationMinutes' | 'price';

function toLocalIsoDateString(raw?: string | Date | null): string {
  if (typeof raw === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(raw.trim())) {
    return raw.trim();
  }
  const parsed = raw ? (raw instanceof Date ? raw : new Date(raw)) : new Date();
  const safe = Number.isNaN(parsed.getTime()) ? new Date() : parsed;
  return `${safe.getFullYear()}-${String(safe.getMonth() + 1).padStart(2, '0')}-${String(safe.getDate()).padStart(2, '0')}`;
}

function getErrorMessage(err: unknown, fallback: string): string {
  if (err instanceof Error && err.message) return err.message;
  if (typeof err === 'object' && err !== null && 'message' in err) {
    const msg = (err as { message?: unknown }).message;
    if (typeof msg === 'string' && msg.trim()) return msg;
  }
  return fallback;
}

function computeBusyHoursForStylistDate(
  appointments: SalonAppointment[],
  stylistName: string,
  targetDate: string,
  serviceDurationMinutes = 45
): Set<number> {
  const busy = new Set<number>();
  if (!stylistName || !targetDate) return busy;
  const durationSpan = Math.max(15, Number(serviceDurationMinutes) || 45);

  for (const appt of appointments) {
    if (appt.status === 'cancelled' || appt.status === 'no_show') continue;
    if (appt.stylistName !== stylistName) continue;

    const apptDate = new Date(appt.scheduledTime);
    if (Number.isNaN(apptDate.getTime())) continue;
    if (toLocalIsoDateString(apptDate) !== targetDate) continue;

    const apptStartMin = apptDate.getHours() * 60 + apptDate.getMinutes();
    const apptEndMin = apptStartMin + (appt.durationMinutes || 45);
    for (const hour of OPERATING_HOURS) {
      const slotStartMin = hour * 60;
      const slotEndMin = slotStartMin + durationSpan;
      if (slotStartMin < apptEndMin && slotEndMin > apptStartMin) {
        busy.add(hour);
      }
    }
  }
  return busy;
}

interface SalonServicesViewProps {
  tenant: Tenant | null;
  isDarkMode: boolean;
  showKpiWidgets?: boolean;
  onNavigateToSchedule?: () => void;
  onNavigateToChats?: (phone?: string) => void;
  onNavigateToInventory?: () => void;
  drilldown?: SalonDrilldownPayload<'services'> | null;
  onConsumeDrilldown?: () => void;
  onBack?: () => void;
}

export const STYLIST_OPTIONS = SALON_STYLISTS;

const DEFAULT_CATEGORIES = [
  'All',
  'Haircuts & Styling',
  'Hair Color & Balayage',
  'Keratin & Hair Spa',
  'Skin & Facials',
  'Nails & Manicure',
  'Bridal & Grooming'
];

const INITIAL_DEMO_SERVICES: SalonService[] = [
  {
    _id: 'srv_basic_cut',
    tenantId: 'tharo-demo',
    name: 'Basic Haircut & Wash',
    category: 'Haircuts & Styling',
    description: 'Quick trim, precision edge styling, wash, and blow dry finish.',
    durationMinutes: 30,
    price: 550,
    costPrice: 40,
    commissionRate: 20,
    isActive: true
  },
  {
    _id: 'srv_1',
    tenantId: 'tharo-demo',
    name: 'Precision Layer Cut & Blow Dry',
    category: 'Haircuts & Styling',
    description: 'Customized consultation, precision section cutting, wash, and signature blowout.',
    durationMinutes: 45,
    price: 950,
    costPrice: 50,
    commissionRate: 20,
    isActive: true
  },
  {
    _id: 'srv_2',
    tenantId: 'tharo-demo',
    name: 'Classic Scissor Cut & Texture Beard Trim',
    category: 'Haircuts & Styling',
    description: 'Ergonomic shear shaping, taper fade edges, and soothing aftershave mist.',
    durationMinutes: 40,
    price: 750,
    costPrice: 40,
    commissionRate: 20,
    isActive: true
  },
  {
    _id: 'srv_3',
    tenantId: 'tharo-demo',
    name: 'French Balayage & Gloss Toner',
    category: 'Hair Color & Balayage',
    description: 'Freehand dimensional light painting with ammonia-free conditioning gloss toner.',
    durationMinutes: 120,
    price: 4500,
    costPrice: 600,
    commissionRate: 18,
    isActive: true
  },
  {
    _id: 'srv_4',
    tenantId: 'tharo-demo',
    name: 'Express Root Touch-Up & Color Lock',
    category: 'Hair Color & Balayage',
    description: '100% grey coverage root re-growth application with color-locking shine seal.',
    durationMinutes: 45,
    price: 1650,
    costPrice: 200,
    commissionRate: 15,
    isActive: true
  },
  {
    _id: 'srv_5',
    tenantId: 'tharo-demo',
    name: 'Moroccan Oil Hydrating Hair Spa',
    category: 'Keratin & Hair Spa',
    description: 'Deep infusion scalp massage, steam treatment, and argan oil restoration mask.',
    durationMinutes: 60,
    price: 1800,
    costPrice: 250,
    commissionRate: 15,
    isActive: true
  },
  {
    _id: 'srv_6',
    tenantId: 'tharo-demo',
    name: 'Hydra-Gloss Keratin Spa & Smoothing',
    category: 'Keratin & Hair Spa',
    description: 'Formaldehyde-free nano-keratin bonding, anti-frizz heat sealing, and mirror shine.',
    durationMinutes: 90,
    price: 3800,
    costPrice: 450,
    commissionRate: 20,
    isActive: true
  },
  {
    _id: 'srv_7',
    tenantId: 'tharo-demo',
    name: 'Hydra-Oxygen Glow Facial',
    category: 'Skin & Facials',
    description: 'Micro-dermabrasion exfoliation, hyaluronic serum infusion, and cold hammer therapy.',
    durationMinutes: 75,
    price: 2800,
    costPrice: 350,
    commissionRate: 20,
    isActive: true
  },
  {
    _id: 'srv_8',
    tenantId: 'tharo-demo',
    name: 'O3+ Vitamin-C Radiance Brightening Peel',
    category: 'Skin & Facials',
    description: 'Triple active AHA-BHA glow peel, derma cooling mask, and pigment lightening therapy.',
    durationMinutes: 60,
    price: 2200,
    costPrice: 280,
    commissionRate: 18,
    isActive: true
  },
  {
    _id: 'srv_9',
    tenantId: 'tharo-demo',
    name: 'Gel Polish & Russian Manicure',
    category: 'Nails & Manicure',
    description: 'Detailed cuticle cleanup, strengthening rubber base coat, and UV gel shine.',
    durationMinutes: 50,
    price: 1200,
    costPrice: 120,
    commissionRate: 15,
    isActive: true
  },
  {
    _id: 'srv_10',
    tenantId: 'tharo-demo',
    name: 'Aroma Spa Pedicure & Reflexology',
    category: 'Nails & Manicure',
    description: 'Dead sea salt soak, exfoliating scrub, heel buffing, and acupressure foot massage.',
    durationMinutes: 55,
    price: 1100,
    costPrice: 100,
    commissionRate: 15,
    isActive: true
  },
  {
    _id: 'srv_11',
    tenantId: 'tharo-demo',
    name: 'Beard Sculpt & Charcoal Steam',
    category: 'Bridal & Grooming',
    description: 'Straight razor outline, hot towel steam therapy, and organic beard oil treatment.',
    durationMinutes: 30,
    price: 550,
    costPrice: 40,
    commissionRate: 25,
    isActive: true
  },
  {
    _id: 'srv_12',
    tenantId: 'tharo-demo',
    name: 'Bridal HD Airbrush Makeup & Royal Hairdo',
    category: 'Bridal & Grooming',
    description: 'High-definition waterproof airbrush foundation, floral bridal hairdo, and lash extensions.',
    durationMinutes: 150,
    price: 6500,
    costPrice: 850,
    commissionRate: 25,
    isActive: true
  }
];

export const SalonServicesView: React.FC<SalonServicesViewProps> = ({
  tenant,
  isDarkMode,
  showKpiWidgets = true,
  onNavigateToSchedule,
  onNavigateToChats,
  onNavigateToInventory,
  drilldown,
  onConsumeDrilldown,
  onBack
}) => {
  void isDarkMode;
  const tenantCacheId = tenant?.id || tenant?.slug;
  const isDemoTenant = tenant?.slug === 'tharo-demo';
  const [activeDrilldownLabel, setActiveDrilldownLabel] = useState<string | null>(null);
  const [services, setServices] = useState<SalonService[]>(() => {
    const cached = getSalonCached<SalonService[]>(buildSalonCacheKey(tenantCacheId, '/api/salon/services'));
    if (cached) return cached;
    return tenant?.slug === 'tharo-demo' ? INITIAL_DEMO_SERVICES : [];
  });
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [debouncedSearchQuery, setDebouncedSearchQuery] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'paused'>('all');
  const [durationScope, setDurationScope] = useState<'all' | 'quick' | 'extended'>('all');
  const [sortState, setSortState] = useState<SalonSortState<ServiceSortField>>({
    field: 'default',
    direction: 'desc',
  });
  const [isModalOpen, setIsModalOpen] = useState<boolean>(false);
  const [editingService, setEditingService] = useState<SalonService | null>(null);
  const [viewingService, setViewingService] = useState<SalonService | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [isSavingService, setIsSavingService] = useState<boolean>(false);
  const [serviceFormError, setServiceFormError] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<SalonViewMode>('table');
  const [currentPage, setCurrentPage] = useState<number>(1);

  useEffect(() => {
    const delay = searchQuery.trim() === '' ? 0 : 180;
    const timer = window.setTimeout(() => {
      setDebouncedSearchQuery(searchQuery);
    }, delay);
    return () => window.clearTimeout(timer);
  }, [searchQuery]);
  const [openFilterSections, setOpenFilterSections] = useState({
    categories: true,
    status: true,
    duration: false,
    sort: true,
  });

  const toggleFilterSection = (key: 'duration' | 'categories' | 'status' | 'sort') => {
    setOpenFilterSections(prev => ({ ...prev, [key]: !prev[key] }));
  };

  // Direct Booking & Live Team State
  const [isDirectBookOpen, setIsDirectBookOpen] = useState<boolean>(false);
  const [selectedServiceForBooking, setSelectedServiceForBooking] = useState<SalonService | null>(null);
  const [isBookingSubmitting, setIsBookingSubmitting] = useState<boolean>(false);
  const [directBookError, setDirectBookError] = useState<string | null>(null);
  const [deleteTargetService, setDeleteTargetService] = useState<{
    id: string;
    anchorEl: HTMLElement | null;
    anchorRect: DOMRect | null;
  } | null>(null);
  const [isDeletingService, setIsDeletingService] = useState<boolean>(false);
  const [liveStylists, setLiveStylists] = useState<Array<{ id: string; name: string; specialty: string; status?: string }>>(() => {
    const cachedStaff = getSalonCached<SalonStaff[]>(buildSalonCacheKey(tenantCacheId, '/api/salon/staff'));
    if (cachedStaff && cachedStaff.length > 0) {
      return cachedStaff
        .filter((st) => st.isActive !== false)
        .map((st) => ({
          id: st._id || st.name,
          name: st.name,
          specialty:
            Array.isArray(st.specialties) && st.specialties.length > 0
              ? st.specialties.slice(0, 2).join(', ')
              : st.role || 'Stylist',
          status: st.status,
        }));
    }
    return tenant?.slug === 'tharo-demo'
      ? SALON_STYLISTS.map(s => ({ id: s.id, name: s.name, specialty: s.specialty, status: s.status }))
      : [];
  });
  const [clientsCatalog, setClientsCatalog] = useState<SalonClient[]>(() =>
    getSalonCached<SalonClient[]>(buildSalonCacheKey(tenantCacheId, '/api/salon/clients')) || []
  );
  const [toastMessage, setToastMessage] = useState<{
    text: string;
    showScheduleBtn?: boolean;
    phone?: string;
    isError?: boolean;
  } | null>(null);

  const [appointments, setAppointments] = useState<SalonAppointment[]>(() => {
    const cachedAppts = getSalonCached<SalonAppointment[]>(
      buildSalonCacheKey(tenantCacheId, '/api/salon/appointments')
    );
    if (cachedAppts) return cachedAppts;
    return tenant?.slug === 'tharo-demo' ? getDemoAppointments() : [];
  });

  const [directBookForm, setDirectBookForm] = useState(() => ({
    clientId: '',
    clientName: '',
    clientPhone: '+91 ',
    stylistName: tenant?.slug === 'tharo-demo' ? SALON_STYLISTS[0]?.name || '' : '',
    stylistId: tenant?.slug === 'tharo-demo' ? SALON_STYLISTS[0]?.id || '' : '',
    chairNumber: 'Floor Chair',
    date: toLocalIsoDateString(),
    timeStr: '10:00',
    notes: ''
  }));

  // Form State for Add / Edit Service Catalog
  const [formData, setFormData] = useState({
    name: '',
    category: 'Haircuts & Styling',
    description: '',
    durationMinutes: '45',
    price: '850',
    costPrice: '0',
    commissionRate: '0',
    bufferTimeMinutes: '5',
    gstRate: '18',
    taxInclusive: false,
    hsnSac: '999721',
    onlineBookable: true,
    isActive: true
  });

  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showToast = useCallback((text: string, showScheduleBtn = false, phone?: string, isError = false) => {
    setToastMessage({ text, showScheduleBtn, phone, isError });
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => {
      setToastMessage(null);
    }, 6000);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, []);

  const fetchLiveStylists = useCallback(async () => {
    try {
      const res = await apiClient<{ staff?: SalonStaff[] }>('/api/salon/staff');
      if (res?.staff?.length) {
        setSalonCached(buildSalonCacheKey(tenantCacheId, '/api/salon/staff'), res.staff);
        setLiveStylists(
          res.staff
            .filter(st => st.isActive !== false)
            .map(st => ({
              id: st._id || st.name,
              name: st.name,
              specialty: Array.isArray(st.specialties) && st.specialties.length > 0 ? st.specialties.slice(0, 2).join(', ') : st.role || 'Stylist',
              status: st.status,
            }))
        );
      }
    } catch {
      // Fallback retains defaults
    }
  }, [tenantCacheId]);

  const fetchServices = useCallback(async () => {
    const cacheKey = buildSalonCacheKey(tenantCacheId, '/api/salon/services');
    const cached = getSalonCached<SalonService[]>(cacheKey);
    if (!cached || cached.length === 0) {
      setIsLoading(true);
    }
    try {
      const res = await apiClient<{ services: SalonService[] }>('/api/salon/services');
      if (res && Array.isArray(res.services)) {
        if (res.services.length > 0 || !isDemoTenant) {
          setSalonCached(cacheKey, res.services);
          setServices(res.services);
        }
      }
    } catch {
      if (!isDemoTenant && !cached) setServices([]);
    } finally {
      setIsLoading(false);
    }
  }, [isDemoTenant, tenantCacheId]);

  const fetchAppointments = useCallback(async () => {
    const cacheKey = buildSalonCacheKey(tenantCacheId, '/api/salon/appointments');
    try {
      const res = await apiClient<{ appointments: SalonAppointment[] }>('/api/salon/appointments');
      if (res && Array.isArray(res.appointments)) {
        if (res.appointments.length > 0 || !isDemoTenant) {
          setSalonCached(cacheKey, res.appointments);
          setAppointments(res.appointments);
        }
      }
    } catch {
      if (!isDemoTenant && !getSalonCached(cacheKey)) setAppointments([]);
    }
  }, [isDemoTenant, tenantCacheId]);

  const fetchClientsCatalog = useCallback(async () => {
    try {
      const res = await apiClient<{ clients?: SalonClient[] }>('/api/salon/clients');
      if (res?.clients && Array.isArray(res.clients)) {
        setSalonCached(buildSalonCacheKey(tenantCacheId, '/api/salon/clients'), res.clients);
        setClientsCatalog(res.clients);
      }
    } catch {
      // Fallback gracefully when offline
    }
  }, [tenantCacheId]);

  useEffect(() => {
    const bootTimer = window.setTimeout(() => {
      void fetchServices();
      void fetchAppointments();
      void fetchLiveStylists();
      void fetchClientsCatalog();
    }, 0);

    const onDataSync = () => {
      void fetchServices();
      void fetchAppointments();
      void fetchLiveStylists();
      void fetchClientsCatalog();
    };
    const onStaffSync = () => {
      void fetchLiveStylists();
    };

    window.addEventListener('salon-data-updated', onDataSync);
    window.addEventListener('salon-staff-updated', onStaffSync);
    return () => {
      window.clearTimeout(bootTimer);
      window.removeEventListener('salon-data-updated', onDataSync);
      window.removeEventListener('salon-staff-updated', onStaffSync);
    };
  }, [fetchServices, fetchAppointments, fetchLiveStylists, fetchClientsCatalog]);

  // Pre-indexed busy hours set for Direct Booking slot grid checking full service duration
  const directBookBusyHours = useMemo(
    () =>
      computeBusyHoursForStylistDate(
        appointments,
        directBookForm.stylistName,
        directBookForm.date,
        selectedServiceForBooking?.durationMinutes || 45
      ),
    [appointments, directBookForm.stylistName, directBookForm.date, selectedServiceForBooking?.durationMinutes]
  );

  const sortedClientsCatalog = useMemo(
    () => [...clientsCatalog].sort((a, b) => a.name.localeCompare(b.name)),
    [clientsCatalog]
  );

  const matchedBookingClient = useMemo(() => {
    if (clientsCatalog.length === 0) return null;
    if (directBookForm.clientId) {
      const byId = clientsCatalog.find((c) => c._id === directBookForm.clientId);
      if (byId) return byId;
    }
    const rawDigits = directBookForm.clientPhone.replace(/\D/g, '');
    const tenDigits = rawDigits.length >= 10 ? rawDigits.slice(-10) : '';
    if (tenDigits) {
      const byPhone = clientsCatalog.find((c) => {
        const cDigits = String(c.phone || '').replace(/\D/g, '');
        const cTen = cDigits.length >= 10 ? cDigits.slice(-10) : cDigits;
        return cTen === tenDigits;
      });
      if (byPhone) return byPhone;
    }
    const cleanName = directBookForm.clientName.trim().toLowerCase();
    if (cleanName.length >= 3) {
      const byName = clientsCatalog.find((c) => c.name.trim().toLowerCase() === cleanName);
      if (byName) return byName;
    }
    return null;
  }, [clientsCatalog, directBookForm.clientId, directBookForm.clientPhone, directBookForm.clientName]);

  const resetServiceFormState = useCallback(
    (categoryOverride?: string) => {
      setFormData({
        name: '',
        category: categoryOverride || (selectedCategory === 'All' ? 'Haircuts & Styling' : selectedCategory),
        description: '',
        durationMinutes: '45',
        price: '850',
        costPrice: '0',
        commissionRate: '0',
        bufferTimeMinutes: '5',
        gstRate: '18',
        taxInclusive: false,
        hsnSac: '999721',
        onlineBookable: true,
        isActive: true,
      });
    },
    [selectedCategory]
  );

  const handleOpenAdd = () => {
    if (isModalOpen && !editingService) {
      setIsModalOpen(false);
      return;
    }
    setViewingService(null);
    setIsDirectBookOpen(false);
    setEditingService(null);
    setServiceFormError(null);
    resetServiceFormState();
    setIsModalOpen(true);
  };

  const handleOpenViewService = (srv: SalonService) => {
    if (viewingService?._id === srv._id && !isModalOpen && !isDirectBookOpen) {
      setViewingService(null);
      return;
    }
    setIsModalOpen(false);
    setIsDirectBookOpen(false);
    setViewingService(srv);
  };

  const handleOpenEdit = (srv: SalonService) => {
    setViewingService(null);
    setIsDirectBookOpen(false);
    setEditingService(srv);
    setServiceFormError(null);
    setFormData({
      name: srv.name,
      category: srv.category,
      description: srv.description || '',
      durationMinutes: String(srv.durationMinutes ?? 45),
      price: String(srv.price ?? 0),
      costPrice: String(srv.costPrice ?? 0),
      commissionRate: String(srv.commissionRate ?? 0),
      bufferTimeMinutes: String(srv.bufferTimeMinutes ?? 5),
      gstRate: String(srv.gstRate ?? 18),
      taxInclusive: Boolean(srv.taxInclusive),
      hsnSac: srv.hsnSac || srv.sacCode || '999721',
      onlineBookable: srv.onlineBookable !== false,
      isActive: srv.isActive !== false
    });
    setIsModalOpen(true);
  };

  // Direct Book Handler: 1-Click Booking from Service Catalog (toggle-to-close)
  const handleOpenDirectBook = (srv: SalonService) => {
    if (isDirectBookOpen && selectedServiceForBooking?._id === srv._id) {
      setIsDirectBookOpen(false);
      return;
    }
    setViewingService(null);
    setIsModalOpen(false);
    setDirectBookError(null);
    setSelectedServiceForBooking(srv);

    // Auto-select specialized stylist based on treatment category
    let suggestedStylist = 'Rahul M.';
    const cat = srv.category.toLowerCase();
    if (cat.includes('color') || cat.includes('balayage')) {
      suggestedStylist = 'Simran K.';
    } else if (cat.includes('facial') || cat.includes('skin')) {
      suggestedStylist = 'Priya N.';
    } else if (cat.includes('nail') || cat.includes('manicure') || cat.includes('pedicure')) {
      suggestedStylist = 'Ananya S.';
    } else if (cat.includes('spa') || cat.includes('keratin')) {
      suggestedStylist = 'Meera T.';
    } else if (cat.includes('grooming') || cat.includes('beard')) {
      suggestedStylist = 'Arjun P.';
    }

    const activeStylists = liveStylists.filter((st) => st.status !== 'off_duty');
    const matchedStylist =
      activeStylists.find((st) => st.name === suggestedStylist) ||
      activeStylists.find((st) => st.specialty.toLowerCase().includes(cat.split(' ')[0] || '')) ||
      activeStylists[0] ||
      liveStylists[0];
    const resolvedStylistName = matchedStylist?.name || '';
    const resolvedStylistId = matchedStylist?.id || '';

    const todayLocal = toLocalIsoDateString();
    const initialBusy = computeBusyHoursForStylistDate(
      appointments,
      resolvedStylistName,
      todayLocal,
      srv.durationMinutes || 45
    );
    const defaultHour = !initialBusy.has(10)
      ? 10
      : OPERATING_HOURS.find((h) => !initialBusy.has(h)) ?? 10;

    setDirectBookForm({
      clientId: '',
      clientName: '',
      clientPhone: '+91 ',
      stylistName: resolvedStylistName,
      stylistId: resolvedStylistId,
      chairNumber: 'Floor Chair',
      date: todayLocal,
      timeStr: `${String(defaultHour).padStart(2, '0')}:00`,
      notes: ''
    });

    setIsDirectBookOpen(true);
  };

  // Copy Direct Booking Link to clipboard
  const handleCopyShareLink = async (srv: SalonService, e: React.MouseEvent) => {
    e.stopPropagation();
    const tenantSlug = tenant?.slug || 'tharo-salon';
    const bookingUrl = `${typeof window !== 'undefined' ? window.location.origin : ''}/book/${encodeURIComponent(tenantSlug)}?serviceId=${srv._id}&name=${encodeURIComponent(srv.name)}`;
    try {
      await navigator.clipboard.writeText(bookingUrl);
      showToast(`Direct booking link for "${srv.name}" copied to clipboard!`);
    } catch {
      showToast(`Booking link copied for "${srv.name}"!`);
    }
  };

  // Confirm Direct Booking Submission
  const handleConfirmDirectBooking = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedServiceForBooking) return;

    const cleanName = directBookForm.clientName.trim();
    const cleanPhone = directBookForm.clientPhone.trim();
    const phoneDigits = cleanPhone.replace(/\D/g, '');
    if (!cleanName || phoneDigits.length < 10 || !directBookForm.date || !directBookForm.stylistName) {
      setDirectBookError('Complete all required client, stylist, and date fields before booking.');
      return;
    }

    const selectedHour = Number(directBookForm.timeStr.split(':')[0]);
    if (Number.isFinite(selectedHour) && directBookBusyHours.has(selectedHour)) {
      setDirectBookError(
        `${directBookForm.stylistName} already has a booking at ${directBookForm.timeStr}. Choose an open time slot.`
      );
      return;
    }

    const parsedDateTime = new Date(`${directBookForm.date}T${directBookForm.timeStr}:00`);
    if (Number.isNaN(parsedDateTime.getTime())) {
      setDirectBookError('Choose a valid appointment date and time.');
      return;
    }

    setDirectBookError(null);
    setIsBookingSubmitting(true);

    try {
      const scheduledDateTime = parsedDateTime.toISOString();

      const bookingPayload = {
        clientId: matchedBookingClient?._id || directBookForm.clientId || undefined,
        clientName: cleanName,
        clientPhone: cleanPhone,
        serviceId: selectedServiceForBooking._id,
        serviceName: selectedServiceForBooking.name,
        serviceCategory: selectedServiceForBooking.category,
        stylistId: directBookForm.stylistId || directBookForm.stylistName,
        stylistName: directBookForm.stylistName,
        chairNumber: 'Floor Chair',
        scheduledTime: scheduledDateTime,
        durationMinutes: selectedServiceForBooking.durationMinutes,
        price: selectedServiceForBooking.price,
        notes: directBookForm.notes.trim()
      };

      const res = await apiClient<{ success?: boolean; appointment?: SalonAppointment }>('/api/salon/appointments', {
        method: 'POST',
        body: JSON.stringify(bookingPayload)
      });

      if (res?.appointment) {
        setAppointments(prev => [res.appointment!, ...prev]);
      }

      setIsDirectBookOpen(false);
      showToast(
        `Appointment confirmed for ${cleanName} (${selectedServiceForBooking.name})`,
        true,
        cleanPhone
      );
    } catch (err: unknown) {
      setDirectBookError(
        getErrorMessage(err, 'Unable to book slot. Check stylist availability and try again.')
      );
    } finally {
      setIsBookingSubmitting(false);
    }
  };

  const handleSaveService = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = formData.name.trim();
    if (!cleanName || !formData.category) {
      setServiceFormError('Enter a service name and select a category.');
      return;
    }

    const parsedDuration = Number(formData.durationMinutes);
    const parsedPrice = Number(formData.price);
    const parsedCost = formData.costPrice.trim() === '' ? 0 : Number(formData.costPrice);
    const parsedCommission = formData.commissionRate.trim() === '' ? 0 : Number(formData.commissionRate);
    const parsedBuffer = formData.bufferTimeMinutes.trim() === '' ? 0 : Number(formData.bufferTimeMinutes);
    const parsedGstRate = Number(formData.gstRate);

    if (!Number.isFinite(parsedDuration) || parsedDuration < 5) {
      setServiceFormError('Duration must be at least 5 minutes.');
      return;
    }
    if (!Number.isFinite(parsedPrice) || parsedPrice < 0) {
      setServiceFormError('Price must be 0 or higher.');
      return;
    }
    if (!Number.isFinite(parsedCost) || parsedCost < 0) {
      setServiceFormError('Cost price cannot be negative.');
      return;
    }
    if (!Number.isFinite(parsedCommission) || parsedCommission < 0 || parsedCommission > 100) {
      setServiceFormError('Commission rate must be between 0% and 100%.');
      return;
    }
    if (!Number.isFinite(parsedBuffer) || parsedBuffer < 0) {
      setServiceFormError('Buffer time cannot be negative.');
      return;
    }

    const payload = {
      name: cleanName,
      category: formData.category,
      description: formData.description.trim(),
      durationMinutes: Math.round(parsedDuration),
      price: parsedPrice,
      costPrice: parsedCost,
      commissionRate: parsedCommission,
      bufferTimeMinutes: Math.round(parsedBuffer),
      gstRate: Number.isFinite(parsedGstRate) ? parsedGstRate : 18,
      taxInclusive: Boolean(formData.taxInclusive),
      hsnSac: formData.hsnSac.trim() || '999721',
      onlineBookable: Boolean(formData.onlineBookable),
      isActive: formData.isActive,
    };

    setServiceFormError(null);
    setIsSavingService(true);

    try {
      if (editingService) {
        const res = await apiClient<{ success?: boolean; service?: SalonService }>(
          `/api/salon/services/${editingService._id}`,
          {
            method: 'PUT',
            body: JSON.stringify(payload),
          }
        );
        const merged = res?.service ? res.service : { ...editingService, ...payload };
        setServices(prev => prev.map(s => (s._id === editingService._id ? merged : s)));
        showToast(`Updated service "${cleanName}"`);
      } else {
        const res = await apiClient<{ success?: boolean; service?: SalonService }>('/api/salon/services', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        if (res?.service?._id) {
          setServices(prev => [res.service!, ...prev]);
          showToast(`Created service "${res.service.name}"`);
        }
      }
      setIsModalOpen(false);
    } catch (err: unknown) {
      setServiceFormError(
        getErrorMessage(err, editingService ? 'Failed to save changes' : 'Failed to create service')
      );
    } finally {
      setIsSavingService(false);
    }
  };

  const handleDeleteService = (id: string, e?: React.MouseEvent<HTMLElement>) => {
    const anchorEl = e?.currentTarget ?? null;
    setDeleteTargetService({
      id,
      anchorEl,
      anchorRect: anchorEl?.getBoundingClientRect() ?? null,
    });
  };

  const confirmDeleteService = async () => {
    if (!deleteTargetService) return;
    const targetId = deleteTargetService.id;
    setIsDeletingService(true);
    try {
      await apiClient(`/api/salon/services/${targetId}`, { method: 'DELETE' });
      setServices(prev => prev.filter(s => s._id !== targetId));
      if (viewingService?._id === targetId) setViewingService(null);
      if (selectedServiceForBooking?._id === targetId) setIsDirectBookOpen(false);
      setDeleteTargetService(null);
      showToast('Service removed from catalog');
    } catch (err: unknown) {
      showToast(getErrorMessage(err, 'Failed to delete service'), false, undefined, true);
    } finally {
      setIsDeletingService(false);
    }
  };

  const handleSelectCategory = (cat: string) => {
    setSelectedCategory(cat);
    setCurrentPage(1);
  };

  const handleSelectStatusFilter = (nextStatus: 'all' | 'active' | 'paused') => {
    setStatusFilter(nextStatus);
    setCurrentPage(1);
  };

  const handleSelectDurationScope = (scope: 'all' | 'quick' | 'extended') => {
    setDurationScope(scope);
    setCurrentPage(1);
  };

  const handleSortColumn = (field: ServiceSortField) => {
    if (field === 'default') {
      setSortState({ field: 'default', direction: 'desc' });
    } else {
      setSortState((prev) =>
        toggleSalonSortState(
          prev,
          field,
          field === 'name' || field === 'durationMinutes' ? 'asc' : 'desc'
        )
      );
    }
    setCurrentPage(1);
  };

  const renderSortIcon = (field: ServiceTableSortField) => {
    if (sortState.field !== field) {
      return <ArrowUpDown className="w-3 h-3 text-slate-400 dark:text-zinc-500" />;
    }
    return sortState.direction === 'asc' ? (
      <ArrowUp className="w-3 h-3 opacity-100" />
    ) : (
      <ArrowDown className="w-3 h-3 opacity-100" />
    );
  };

  // Filtered & Sorted Services (debounced search + memoized)
  const filteredServices = useMemo(() => {
    const q = debouncedSearchQuery.trim().toLowerCase();
    const dir = sortState.direction === 'asc' ? 1 : -1;
    return services
      .filter(srv => {
        const matchesCat = selectedCategory === 'All' || srv.category === selectedCategory;
        const matchesStatus =
          statusFilter === 'all'
            ? true
            : statusFilter === 'active'
            ? srv.isActive !== false
            : srv.isActive === false;
        const matchesSearch =
          !q ||
          srv.name.toLowerCase().includes(q) ||
          srv.category.toLowerCase().includes(q) ||
          (srv.description && srv.description.toLowerCase().includes(q));
        const matchesDuration =
          durationScope === 'all'
            ? true
            : durationScope === 'quick'
            ? srv.durationMinutes <= 45
            : srv.durationMinutes > 45;
        return matchesCat && matchesStatus && matchesSearch && matchesDuration;
      })
      .sort((a, b) => {
        if (sortState.field === 'price') return (a.price - b.price) * dir;
        if (sortState.field === 'durationMinutes') return (a.durationMinutes - b.durationMinutes) * dir;
        if (sortState.field === 'name') return a.name.localeCompare(b.name) * dir;
        if (sortState.field === 'yield') {
          const aYield = a.price / Math.max(1, a.durationMinutes || 1);
          const bYield = b.price / Math.max(1, b.durationMinutes || 1);
          return (aYield - bYield) * dir;
        }
        return 0;
      });
  }, [services, selectedCategory, statusFilter, debouncedSearchQuery, durationScope, sortState]);

  const liveViewingService = useMemo(() => {
    if (!viewingService) return null;
    return services.find(s => s._id === viewingService._id) || viewingService;
  }, [services, viewingService]);

  const isAnyServicePanelOpen = Boolean(
    (isDirectBookOpen && selectedServiceForBooking) || isModalOpen || liveViewingService
  );
  const [highlightedServiceId, triggerServicePulse] = useSalonAtlasReturnPulse();
  const servicesCanvasRef = useRef<HTMLDivElement>(null);
  const filterController = useSalonFilterController(
    'tharo_salon_services_rail_open',
    false,
    isAnyServicePanelOpen
  );
  useSalonGridZoomGesture({
    containerRef: servicesCanvasRef,
    isGrid: viewMode === 'grid',
    isAtlas: viewMode === 'atlas',
    onZoomOut: () => setViewMode('atlas'),
    onZoomIn: () => setViewMode('grid'),
  });
  const dynamicPageSize = useSalonDynamicPageSize({
    layoutKey: 'services',
    viewMode,
    isFilterRailDocked: filterController.isInlineDocked,
    isRightInspectorOpen: filterController.isRightDocked,
    hasKpiRow: showKpiWidgets,
    tableRowHeight: 60,
    gridCardHeight: 204,
    mobileCardHeight: 128,
    rowFillTolerance: 0.75,
    tableFillTolerance: 0.85,
    maxGridCols: 4,
    containerRef: servicesCanvasRef,
    gridBreakpoints: SALON_STANDARD_GRID_BREAKPOINTS,
    deterministicTransition: true,
    rightInspectorSize: isDirectBookOpen ? 'wide' : 'standard',
  });
  const activeAnchorServiceId = isDirectBookOpen
    ? selectedServiceForBooking?._id
    : isModalOpen
    ? editingService?._id
    : liveViewingService?._id || null;
  useSalonAnchorPage({
    items: filteredServices,
    getItemId: (srv) => srv._id,
    activeId: activeAnchorServiceId,
    pageSize: dynamicPageSize,
    currentPage,
    onPageChange: setCurrentPage,
    isActive: viewMode !== 'atlas',
  });
  useSalonScrollSelectedIntoView(servicesCanvasRef, activeAnchorServiceId, viewMode === 'grid');
  const { pagedItems: paginatedServices, safePage: safeServicePage } = paginateSalonItems(
    filteredServices,
    currentPage,
    dynamicPageSize
  );
  const { allCategories, categoryCountsMap } = useMemo(() => {
    const base = DEFAULT_CATEGORIES.filter((c) => c !== 'All');
    const counts = new Map<string, number>();
    const dynamic: string[] = [];
    for (const s of services) {
      const cat = s.category?.trim();
      if (cat) {
        dynamic.push(cat);
        counts.set(cat, (counts.get(cat) || 0) + 1);
      }
    }
    return {
      allCategories: Array.from(new Set([...base, ...dynamic])),
      categoryCountsMap: counts,
    };
  }, [services]);

  const atlasServiceItems = useMemo(
    () =>
      filteredServices.map((srv, index) => {
        const isPaused = srv.isActive === false;
        const durationBadgeClass = `${SALON_STATUS_BADGE_BASE} ${SALON_BENTO_STATUS_SURFACES.slate}`;
        return {
          id: srv._id,
          index,
          title: srv.name,
          subtitle:
            srv.description?.trim() ||
            (srv.commissionRate ? `${srv.commissionRate}% staff comm` : undefined),
          metric: `₹${Math.round(srv.price || 0).toLocaleString('en-IN')}`,
          statusLabel: isPaused ? 'Paused' : srv.category,
          statusBadgeClass: isPaused
            ? `${SALON_STATUS_BADGE_BASE} ${SALON_BENTO_STATUS_SURFACES.pastelYellow}`
            : durationBadgeClass,
          secondaryBadge: `${srv.durationMinutes} min`,
          secondaryBadgeClass: durationBadgeClass,
          statusTone: (isPaused ? 'amber' : 'neutral') as 'amber' | 'neutral',
          domainGroup: srv.category || 'General',
          isSelected:
            (isDirectBookOpen && selectedServiceForBooking?._id === srv._id) ||
            (isModalOpen && editingService?._id === srv._id) ||
            (liveViewingService?._id === srv._id),
        };
      }),
    [filteredServices, selectedServiceForBooking?._id, isDirectBookOpen, isModalOpen, editingService?._id, liveViewingService?._id]
  );

  const directBookBlocks = useMemo(() => {
    if (!selectedServiceForBooking) return [];
    const serviceGroups = Array.from(new Set(services.map(s => s.category)));
    return [
      ...(sortedClientsCatalog.length > 0
        ? [
            {
              id: 'book-crm-client',
              content: (
                <div>
                  <label className="text-[11px] font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                    CRM Client (Optional)
                  </label>
                  <SalonSelect
                    aria-label="CRM Client"
                    value={directBookForm.clientId}
                    onChange={(e) => {
                      setDirectBookError(null);
                      const pickedId = e.target.value;
                      if (!pickedId) {
                        setDirectBookForm((prev) => ({ ...prev, clientId: '' }));
                        return;
                      }
                      const client = sortedClientsCatalog.find((c) => c._id === pickedId);
                      if (client) {
                        setDirectBookForm((prev) => ({
                          ...prev,
                          clientId: client._id,
                          clientName: client.name,
                          clientPhone: client.phone || '+91 ',
                        }));
                      }
                    }}
                    className="w-full min-h-[44px] md:min-h-[34px] px-3 py-1.5 rounded-xl border border-slate-200/85 dark:border-white/10 bg-white/82 focus:bg-white dark:bg-white/[0.06] dark:focus:bg-white/[0.1] text-base md:text-xs text-slate-900 dark:text-white focus:outline-none cursor-pointer"
                  >
                    <option value="">Walk-in / Manual Entry</option>
                    {sortedClientsCatalog.map((c) => (
                      <option key={c._id} value={c._id}>
                        {c.name}
                        {c.membershipTier && c.membershipTier !== 'None' ? ` · ${c.membershipTier}` : ''} ({c.phone})
                      </option>
                    ))}
                  </SalonSelect>
                </div>
              ),
            },
          ]
        : []),
      {
        id: 'book-client',
        content: (
          <div className="space-y-1.5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div className="min-w-0">
                <label className="text-[11px] font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                  Client Name *
                </label>
                <input
                  type="text"
                  required
                  placeholder="Priya Sharma"
                  value={directBookForm.clientName}
                  onChange={e => {
                    const nextName = e.target.value;
                    setDirectBookError(null);
                    setDirectBookForm(prev => ({
                      ...prev,
                      clientId: '',
                      clientName: nextName,
                    }));
                  }}
                  className="w-full min-h-[44px] md:min-h-[34px] px-3 py-1.5 rounded-xl border border-slate-200/85 dark:border-white/10 bg-white/82 focus:bg-white dark:bg-white/[0.06] dark:focus:bg-white/[0.1] text-base md:text-xs focus:outline-none focus:ring-1 focus:ring-slate-400 text-slate-900 dark:text-white"
                />
              </div>

              <div className="min-w-0">
                <label className="text-[11px] font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                  WhatsApp Phone *
                </label>
                <input
                  type="tel"
                  required
                  data-salon-phone="true"
                  placeholder="+91 98765 43210"
                  value={directBookForm.clientPhone}
                  onChange={e => {
                    const nextPhone = e.target.value;
                    setDirectBookError(null);
                    setDirectBookForm(prev => ({
                      ...prev,
                      clientId: '',
                      clientPhone: nextPhone,
                    }));
                  }}
                  className="w-full min-h-[44px] md:min-h-[34px] px-3 py-1.5 rounded-xl border border-slate-200/85 dark:border-white/10 bg-white/82 focus:bg-white dark:bg-white/[0.06] dark:focus:bg-white/[0.1] text-base md:text-xs focus:outline-none focus:ring-1 focus:ring-slate-400 tabular-nums text-slate-900 dark:text-white"
                />
              </div>
            </div>

            {matchedBookingClient && (
              <div className="flex flex-wrap items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl bg-white/75 dark:bg-white/[0.05] border border-slate-200/75 dark:border-white/10 text-[11px]">
                <div className="flex items-center gap-1.5 min-w-0">
                  <span className="text-slate-500 dark:text-zinc-400 shrink-0">CRM Match:</span>
                  <SalonClientTierName
                    name={matchedBookingClient.name}
                    tier={matchedBookingClient.membershipTier}
                    variant="compact"
                  />
                  {matchedBookingClient.membershipTier && matchedBookingClient.membershipTier !== 'None' && (
                    <span className="text-[10.5px] text-slate-500 dark:text-zinc-400 shrink-0">
                      · {getClientTierLabel(matchedBookingClient.membershipTier)}
                    </span>
                  )}
                </div>
                {matchedBookingClient.patchTestAlert?.trim() && (
                  <span className="text-[10.5px] font-medium text-amber-700 dark:text-amber-300 truncate">
                    Alert: {matchedBookingClient.patchTestAlert.trim()}
                  </span>
                )}
              </div>
            )}
          </div>
        ),
      },
      {
        id: 'book-service-stylist',
        content: (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div className="min-w-0">
              <div className="flex items-center justify-between mb-1 gap-1">
                <label className="text-[11px] font-semibold text-slate-700 dark:text-slate-300 lg:truncate">
                  Services *
                </label>
                <span className="text-[10px] text-slate-400 font-medium shrink-0 tabular-nums">
                  {selectedServiceForBooking.durationMinutes}m
                </span>
              </div>
              <SalonSelect
                required
                aria-label="Service"
                value={selectedServiceForBooking._id}
                onChange={e => {
                  setDirectBookError(null);
                  const matchedLive = services.find(s => s._id === e.target.value);
                  if (matchedLive) {
                    setSelectedServiceForBooking(matchedLive);
                    return;
                  }
                  const foundDemo = ALL_SALON_SERVICES.find(s => s.id === e.target.value);
                  if (foundDemo) {
                    const newSrv: SalonService = {
                      _id: foundDemo.id,
                      tenantId: tenant?.id || 'tharo-demo',
                      name: foundDemo.name,
                      category: foundDemo.category,
                      description: '',
                      durationMinutes: foundDemo.durationMinutes,
                      price: foundDemo.price,
                      costPrice: 50,
                      commissionRate: 20,
                      isActive: true
                    };
                    setSelectedServiceForBooking(newSrv);
                    setDirectBookForm(prev => ({
                      ...prev,
                      stylistName: liveStylists[0]?.name || foundDemo.recommendedStylist,
                      stylistId: liveStylists[0]?.id || foundDemo.recommendedStylist
                    }));
                  }
                }}
                className="w-full min-h-[44px] md:min-h-[34px] px-3 py-1.5 rounded-xl border border-slate-200/85 dark:border-white/10 bg-white/82 focus:bg-white dark:bg-white/[0.06] dark:focus:bg-white/[0.1] text-base md:text-xs text-slate-900 dark:text-white focus:outline-none cursor-pointer"
              >
                {serviceGroups.map(group => (
                  <optgroup key={group} label={group} className="font-bold text-slate-700 dark:text-slate-300">
                    {services.filter(s => s.category === group).map(s => (
                      <option key={s._id} value={s._id} className="font-normal text-slate-800 dark:text-slate-200">
                        {s.name} - ₹{s.price} ({s.durationMinutes}m)
                      </option>
                    ))}
                  </optgroup>
                ))}
              </SalonSelect>
            </div>

            <div className="min-w-0">
              <label className="text-[11px] font-semibold text-slate-700 dark:text-slate-300 block mb-1 lg:truncate">
                Stylist *
              </label>
              <SalonSelect
                required
                aria-label="Stylist"
                value={directBookForm.stylistName}
                onChange={e => {
                  setDirectBookError(null);
                  const matched = liveStylists.find(st => st.name === e.target.value);
                  setDirectBookForm(prev => ({
                    ...prev,
                    stylistName: e.target.value,
                    stylistId: matched?.id || e.target.value
                  }));
                }}
                className="w-full min-h-[44px] md:min-h-[34px] px-3 py-1.5 rounded-xl border border-slate-200/85 dark:border-white/10 bg-white/82 focus:bg-white dark:bg-white/[0.06] dark:focus:bg-white/[0.1] text-base md:text-xs text-slate-900 dark:text-white focus:outline-none cursor-pointer"
              >
                {liveStylists.map(s => (
                  <option key={s.id} value={s.name} disabled={s.status === 'off_duty'}>
                    {s.name} ({s.specialty}){s.status === 'off_duty' ? ' - Absent' : ''}
                  </option>
                ))}
              </SalonSelect>
            </div>
          </div>
        ),
      },
      {
        id: 'book-date',
        content: (
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
              <label className="text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                Date *
              </label>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setDirectBookError(null);
                    setDirectBookForm(prev => ({ ...prev, date: toLocalIsoDateString() }));
                  }}
                  className="tahoe-touch-target relative min-h-[30px] md:min-h-0 px-2.5 md:px-2 py-0.5 rounded bg-white/75 dark:bg-white/[0.06] border border-slate-200/70 dark:border-white/10 text-[10.5px] md:text-[10px] font-semibold text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                >
                  Today
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setDirectBookError(null);
                    const tomorrow = new Date();
                    tomorrow.setDate(tomorrow.getDate() + 1);
                    setDirectBookForm(prev => ({ ...prev, date: toLocalIsoDateString(tomorrow) }));
                  }}
                  className="tahoe-touch-target relative min-h-[30px] md:min-h-0 px-2.5 md:px-2 py-0.5 rounded bg-white/75 dark:bg-white/[0.06] border border-slate-200/70 dark:border-white/10 text-[10.5px] md:text-[10px] font-semibold text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                >
                  Tomorrow
                </button>
              </div>
            </div>
            <SalonDatePicker
              required
              aria-label="Date"
              value={directBookForm.date}
              onChange={e => {
                setDirectBookError(null);
                setDirectBookForm(prev => ({ ...prev, date: e.target.value }));
              }}
              className="w-full min-h-[44px] md:min-h-[34px] px-3 py-1.5 rounded-xl border border-slate-200/85 dark:border-white/10 bg-white/82 focus:bg-white dark:bg-white/[0.06] dark:focus:bg-white/[0.1] text-base md:text-xs text-slate-900 dark:text-white focus:outline-none tabular-nums cursor-pointer"
            />
          </div>
        ),
      },
      {
        id: 'book-slot-grid',
        content: (
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
              <label className="text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                Time Slot *
              </label>
              <span className="text-[10px] text-slate-500 dark:text-zinc-400 tabular-nums">
                {directBookForm.timeStr} · {directBookForm.stylistName || 'Stylist'} · Busy dimmed
              </span>
            </div>

            <div className="grid grid-cols-3 min-[330px]:grid-cols-4 sm:grid-cols-6 gap-1.5">
              {OPERATING_HOURS.map(hour => {
                const timeStr = `${String(hour).padStart(2, '0')}:00`;
                const isBusy = directBookBusyHours.has(hour);
                const isSelected = directBookForm.timeStr === timeStr;

                if (isBusy) {
                  return (
                    <div
                      key={hour}
                      title={`${directBookForm.stylistName} is already booked at ${timeStr}`}
                      className="min-h-[40px] md:min-h-0 py-1.5 px-2 rounded-lg text-center text-[11px] md:text-[10.5px] tabular-nums border border-slate-200/50 dark:border-white/5 bg-white/35 dark:bg-white/[0.02] text-slate-400/70 dark:text-slate-600 line-through select-none cursor-not-allowed flex items-center justify-center"
                    >
                      {timeStr}
                    </div>
                  );
                }

                return (
                  <button
                    key={hour}
                    type="button"
                    onClick={() => {
                      setDirectBookError(null);
                      setDirectBookForm(prev => ({ ...prev, timeStr }));
                    }}
                    className={`min-h-[40px] md:min-h-0 py-1.5 px-2 rounded-lg text-center text-[11px] md:text-[10.5px] tabular-nums font-semibold transition cursor-pointer border flex items-center justify-center ${
                      isSelected
                        ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900 border-slate-900 shadow-2xs'
                        : 'bg-white/82 hover:bg-white dark:bg-white/[0.06] dark:hover:bg-white/[0.1] text-slate-800 dark:text-slate-200 border-slate-200/85 dark:border-white/10 hover:border-slate-300'
                    }`}
                  >
                    {timeStr}
                  </button>
                );
              })}
            </div>
          </div>
        ),
      },
      {
        id: 'book-notes',
        content: (
          <div>
            <label className="text-[11px] font-semibold text-slate-700 dark:text-slate-300 block mb-1">
              Styling Notes / Preferences
            </label>
            <input
              type="text"
              placeholder="Notes, formula, scalp sensitivity"
              value={directBookForm.notes}
              onChange={e => setDirectBookForm(prev => ({ ...prev, notes: e.target.value }))}
              className="w-full min-h-[44px] md:min-h-[34px] px-3 py-1.5 rounded-xl border border-slate-200/85 dark:border-white/10 bg-white/82 focus:bg-white dark:bg-white/[0.06] dark:focus:bg-white/[0.1] text-base md:text-xs text-slate-900 dark:text-white focus:outline-none"
            />
          </div>
        ),
      },
    ];
  }, [
    selectedServiceForBooking,
    services,
    sortedClientsCatalog,
    matchedBookingClient,
    directBookForm,
    directBookBusyHours,
    liveStylists,
    tenant?.id,
  ]);

  const serviceFormBlocks = useMemo(
    () => [
      {
        id: 'srv-name',
        content: (
          <div>
            <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Service Name *
            </label>
            <input
              type="text"
              required
              placeholder="e.g. Keratin Smooth Therapy"
              value={formData.name}
              onChange={e => {
                setServiceFormError(null);
                setFormData(prev => ({ ...prev, name: e.target.value }));
              }}
              className="w-full min-h-[44px] md:min-h-[34px] px-3 py-1.5 rounded-xl text-base md:text-xs bg-white/82 focus:bg-white dark:bg-white/[0.06] dark:focus:bg-white/[0.1] border border-slate-200/85 dark:border-white/10 focus:outline-none focus:ring-1 focus:ring-slate-400 text-slate-900 dark:text-white font-medium"
            />
          </div>
        ),
      },
      {
        id: 'srv-category-buffer',
        content: (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div className="min-w-0">
              <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1 lg:truncate">
                Category *
              </label>
              <SalonSelect
                required
                aria-label="Category"
                value={formData.category}
                onChange={e => {
                  setServiceFormError(null);
                  setFormData(prev => ({ ...prev, category: e.target.value }));
                }}
                className="w-full min-h-[44px] md:min-h-[34px] px-3 py-1.5 rounded-xl text-base md:text-xs bg-white/82 focus:bg-white dark:bg-white/[0.06] dark:focus:bg-white/[0.1] border border-slate-200/85 dark:border-white/10 text-slate-900 dark:text-white cursor-pointer"
              >
                {allCategories.map(cat => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </SalonSelect>
            </div>
            <div className="min-w-0">
              <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1 lg:truncate">
                Buffer (Mins)
              </label>
              <input
                type="number"
                min={0}
                max={120}
                step={5}
                value={formData.bufferTimeMinutes}
                onChange={e => {
                  setServiceFormError(null);
                  setFormData(prev => ({ ...prev, bufferTimeMinutes: e.target.value }));
                }}
                className="w-full min-h-[44px] md:min-h-[34px] px-3 py-1.5 rounded-xl text-base md:text-xs bg-white/82 focus:bg-white dark:bg-white/[0.06] dark:focus:bg-white/[0.1] border border-slate-200/85 dark:border-white/10 focus:outline-none focus:ring-1 focus:ring-slate-400 text-slate-900 dark:text-white tabular-nums"
              />
            </div>
          </div>
        ),
      },
      {
        id: 'srv-duration-price',
        content: (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div className="min-w-0">
              <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1 lg:truncate">
                Duration (Mins) *
              </label>
              <input
                type="number"
                min={5}
                max={480}
                step={5}
                required
                value={formData.durationMinutes}
                onChange={e => {
                  setServiceFormError(null);
                  setFormData(prev => ({ ...prev, durationMinutes: e.target.value }));
                }}
                className="w-full min-h-[44px] md:min-h-[34px] px-3 py-1.5 rounded-xl text-base md:text-xs bg-white/82 focus:bg-white dark:bg-white/[0.06] dark:focus:bg-white/[0.1] border border-slate-200/85 dark:border-white/10 focus:outline-none focus:ring-1 focus:ring-slate-400 text-slate-900 dark:text-white tabular-nums"
              />
            </div>
            <div className="min-w-0">
              <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1 lg:truncate">
                Price (₹) *
              </label>
              <input
                type="number"
                min={0}
                step="any"
                required
                value={formData.price}
                onChange={e => {
                  setServiceFormError(null);
                  setFormData(prev => ({ ...prev, price: e.target.value }));
                }}
                className="w-full min-h-[44px] md:min-h-[34px] px-3 py-1.5 rounded-xl text-base md:text-xs bg-white/82 focus:bg-white dark:bg-white/[0.06] dark:focus:bg-white/[0.1] border border-slate-200/85 dark:border-white/10 focus:outline-none focus:ring-1 focus:ring-slate-400 text-slate-900 dark:text-white tabular-nums font-bold"
              />
            </div>
          </div>
        ),
      },
      {
        id: 'srv-cost-commission',
        content: (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div className="min-w-0">
              <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1 lg:truncate">
                Cost Price (₹)
              </label>
              <input
                type="number"
                min={0}
                step="any"
                value={formData.costPrice}
                onChange={e => {
                  setServiceFormError(null);
                  setFormData(prev => ({ ...prev, costPrice: e.target.value }));
                }}
                className="w-full min-h-[44px] md:min-h-[34px] px-3 py-1.5 rounded-xl text-base md:text-xs bg-white/82 focus:bg-white dark:bg-white/[0.06] dark:focus:bg-white/[0.1] border border-slate-200/85 dark:border-white/10 focus:outline-none focus:ring-1 focus:ring-slate-400 text-slate-900 dark:text-white tabular-nums"
              />
            </div>
            <div className="min-w-0">
              <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1 lg:truncate">
                Commission (%)
              </label>
              <input
                type="number"
                min={0}
                max={100}
                step="any"
                value={formData.commissionRate}
                onChange={e => {
                  setServiceFormError(null);
                  setFormData(prev => ({ ...prev, commissionRate: e.target.value }));
                }}
                className="w-full min-h-[44px] md:min-h-[34px] px-3 py-1.5 rounded-xl text-base md:text-xs bg-white/82 focus:bg-white dark:bg-white/[0.06] dark:focus:bg-white/[0.1] border border-slate-200/85 dark:border-white/10 focus:outline-none focus:ring-1 focus:ring-slate-400 text-slate-900 dark:text-white tabular-nums"
              />
            </div>
          </div>
        ),
      },
      {
        id: 'srv-tax-hsn',
        content: (
          <div className="space-y-2.5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div className="min-w-0">
                <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1 lg:truncate">
                  GST Rate (%)
                </label>
                <SalonSelect
                  aria-label="GST Rate (%)"
                  value={formData.gstRate}
                  onChange={e => {
                    setServiceFormError(null);
                    setFormData(prev => ({ ...prev, gstRate: e.target.value }));
                  }}
                  className="w-full min-h-[44px] md:min-h-[34px] px-3 py-1.5 rounded-xl text-base md:text-xs bg-white/82 focus:bg-white dark:bg-white/[0.06] dark:focus:bg-white/[0.1] border border-slate-200/85 dark:border-white/10 text-slate-900 dark:text-white cursor-pointer tabular-nums"
                >
                  <option value="0">0% (Exempt)</option>
                  <option value="5">5%</option>
                  <option value="12">12%</option>
                  <option value="18">18% (Standard Salon)</option>
                  <option value="28">28%</option>
                </SalonSelect>
              </div>
              <div className="min-w-0">
                <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1 lg:truncate">
                  HSN / SAC Code
                </label>
                <input
                  type="text"
                  placeholder="999721"
                  value={formData.hsnSac}
                  onChange={e => {
                    setServiceFormError(null);
                    setFormData(prev => ({ ...prev, hsnSac: e.target.value }));
                  }}
                  className="w-full min-h-[44px] md:min-h-[34px] px-3 py-1.5 rounded-xl text-base md:text-xs bg-white/82 focus:bg-white dark:bg-white/[0.06] dark:focus:bg-white/[0.1] border border-slate-200/85 dark:border-white/10 focus:outline-none focus:ring-1 focus:ring-slate-400 text-slate-900 dark:text-white tabular-nums"
                />
              </div>
            </div>
            <div className="px-3 py-2 rounded-xl bg-white/80 dark:bg-white/[0.05] border border-slate-200/85 dark:border-white/10">
              <TahoeSwitchRow
                checked={formData.taxInclusive}
                onChange={(next) => {
                  setServiceFormError(null);
                  setFormData(prev => ({ ...prev, taxInclusive: next }));
                }}
                title="Price Includes GST"
                description="Back-calculate tax from menu price at checkout"
                size="mini"
              />
            </div>
          </div>
        ),
      },
      {
        id: 'srv-notes',
        content: (
          <div>
            <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Description / Treatment Notes
            </label>
            <textarea
              rows={2}
              placeholder="Includes consultation, deep wash, organic serum application"
              value={formData.description}
              onChange={e => {
                setServiceFormError(null);
                setFormData(prev => ({ ...prev, description: e.target.value }));
              }}
              className="w-full px-3 py-2 rounded-xl text-base md:text-xs bg-white/82 focus:bg-white dark:bg-white/[0.06] dark:focus:bg-white/[0.1] border border-slate-200/85 dark:border-white/10 focus:outline-none focus:ring-1 focus:ring-slate-400 text-slate-900 dark:text-white resize-none"
            />
          </div>
        ),
      },
      {
        id: 'srv-active-status',
        content: (
          <div className="space-y-2">
            <div className="px-3 py-2 rounded-xl bg-white/80 dark:bg-white/[0.05] border border-slate-200/85 dark:border-white/10">
              <TahoeSwitchRow
                checked={formData.isActive}
                onChange={(next) => {
                  setServiceFormError(null);
                  setFormData(prev => ({ ...prev, isActive: next }));
                }}
                title="Active on Service Menu"
                description="Available for floor & desk billing"
                size="mini"
              />
            </div>
            <div className="px-3 py-2 rounded-xl bg-white/80 dark:bg-white/[0.05] border border-slate-200/85 dark:border-white/10">
              <TahoeSwitchRow
                checked={formData.onlineBookable}
                onChange={(next) => {
                  setServiceFormError(null);
                  setFormData(prev => ({ ...prev, onlineBookable: next }));
                }}
                title="Online Self-Booking"
                description="Show on public booking link & WhatsApp booking"
                size="mini"
              />
            </div>
          </div>
        ),
      },
      {
        id: 'srv-recipe-summary',
        content: (
          <div className="px-3 py-2 rounded-xl bg-white/80 dark:bg-white/[0.05] border border-slate-200/85 dark:border-white/10 flex items-center justify-between gap-2 text-xs">
            <div className="min-w-0">
              <div className="font-semibold text-slate-800 dark:text-zinc-200">
                Service Recipe &amp; Consumables
              </div>
              <div className="text-[11px] text-slate-500 dark:text-zinc-400 whitespace-normal break-words">
                {editingService?.consumables && editingService.consumables.length > 0
                  ? `${editingService.consumables.length} linked (${editingService.consumables
                      .slice(0, 2)
                      .map((c) => `${c.productName} ${c.qtyPerService}${c.unit}`)
                      .join(', ')})`
                  : 'Configured via Inventory Service Recipes'}
              </div>
            </div>
            {onNavigateToInventory && (
              <button
                type="button"
                onClick={() => {
                  setIsModalOpen(false);
                  onNavigateToInventory();
                }}
                className="shrink-0 px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-white/[0.08] dark:hover:bg-white/[0.14] text-slate-700 dark:text-zinc-200 text-[11px] font-semibold transition cursor-pointer"
              >
                Recipes
              </button>
            )}
          </div>
        ),
      },
    ],
    [formData, allCategories, editingService, onNavigateToInventory]
  );
  const serviceKpiStats = useMemo(() => {
    const count = services.length;
    const activeCount = services.filter((s) => s.isActive !== false).length;
    const inactiveCount = count - activeCount;
    const quickCount = services.filter((s) => s.durationMinutes <= 45).length;
    const standardCount = services.filter((s) => s.durationMinutes > 45 && s.durationMinutes < 90).length;
    const extendedCount = services.filter((s) => s.durationMinutes >= 90).length;

    let totalPrice = 0;
    let totalDuration = 0;
    let marginPctSum = 0;
    let marginCount = 0;
    let lowMarginCount = 0;
    const catYield = new Map<string, { price: number; mins: number }>();

    services.forEach((s) => {
      const price = Number(s.price || 0);
      const mins = Math.max(1, Number(s.durationMinutes || 30));
      const cost = Number(s.costPrice || 0);
      const comm = price * (Number(s.commissionRate || 0) / 100);
      totalPrice += price;
      totalDuration += mins;
      if (price > 0) {
        const netPct = Math.max(0, Math.round(((price - cost - comm) / price) * 100));
        marginPctSum += netPct;
        marginCount += 1;
        if (netPct < 55) lowMarginCount += 1;
      }
      const cat = s.category || 'General';
      const entry = catYield.get(cat) || { price: 0, mins: 0 };
      entry.price += price;
      entry.mins += mins;
      catYield.set(cat, entry);
    });

    const overallYieldPerMin = totalDuration > 0 ? Math.round(totalPrice / totalDuration) : 0;
    let topYieldCategory = allCategories[0] || 'Menu';
    let topYieldPerMin = overallYieldPerMin;
    catYield.forEach((v, cat) => {
      const y = v.mins > 0 ? Math.round(v.price / v.mins) : 0;
      if (y > topYieldPerMin) {
        topYieldPerMin = y;
        topYieldCategory = cat;
      }
    });
    const avgNetMarginPct = marginCount > 0 ? Math.round(marginPctSum / marginCount) : 0;
    const avgPrice = count > 0 ? Math.round(totalPrice / count) : 0;
    const avgDuration = count > 0 ? Math.round(totalDuration / count) : 0;

    return {
      count,
      activeCount,
      inactiveCount,
      quickCount,
      standardCount,
      extendedCount,
      overallYieldPerMin,
      topYieldCategory,
      topYieldPerMin,
      avgNetMarginPct,
      lowMarginCount,
      avgPrice,
      avgDuration,
    };
  }, [services, allCategories]);
  const activeFilterCount =
    (selectedCategory !== 'All' ? 1 : 0) +
    (statusFilter !== 'all' ? 1 : 0) +
    (durationScope !== 'all' ? 1 : 0) +
    (sortState.field !== 'default' ? 1 : 0);

  const servicePanelKey = isModalOpen
    ? `service-form-${editingService?._id || 'new'}`
    : isDirectBookOpen && selectedServiceForBooking
      ? `service-book-${selectedServiceForBooking._id}`
      : liveViewingService
        ? `service-detail-${liveViewingService._id}`
        : null;

  const handleCloseFilterDrawer = () => {
    if (filterController.mode === 'docked') {
      filterController.toggleFilters();
    } else {
      filterController.closeOverlay();
    }
  };

  const handleResetServiceFilters = () => {
    setSelectedCategory('All');
    setStatusFilter('all');
    setDurationScope('all');
    setSortState({ field: 'default', direction: 'desc' });
    setSearchQuery('');
    setCurrentPage(1);
    setActiveDrilldownLabel(null);
  };

  useEffect(() => {
    if (!drilldown) return;
    const timer = window.setTimeout(() => {
      if (drilldown.status) setStatusFilter(drilldown.status);
      if (drilldown.category) setSelectedCategory(drilldown.category);
      if (drilldown.serviceId) {
        const target = services.find((s) => s._id === drilldown.serviceId);
        if (target) {
          setIsModalOpen(false);
          setIsDirectBookOpen(false);
          setViewingService(target);
        }
      }
      setCurrentPage(1);
      setActiveDrilldownLabel(drilldown.label || null);
      onConsumeDrilldown?.();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [drilldown, services, onConsumeDrilldown]);

  const getFilterRowClass = (isActive: boolean) =>
    `w-full min-h-[40px] lg:min-h-[30px] px-2.5 py-1.5 rounded-xl flex items-center justify-between text-left text-[12.5px] transition cursor-pointer ${
      isActive
        ? 'bg-white/88 dark:bg-white/[0.11] text-[#0f766e] dark:text-teal-300 font-semibold shadow-[0_1px_3px_rgba(15,23,42,0.06),inset_0_1px_0_rgba(255,255,255,0.95)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.14)]'
        : 'text-slate-700 dark:text-slate-300 font-medium hover:bg-white/55 dark:hover:bg-white/[0.06]'
    }`;

  const getFilterCountClass = (isActive: boolean) =>
    `text-[11.5px] tabular-nums shrink-0 ${
      isActive
        ? 'text-[#0f766e] dark:text-teal-300 font-semibold'
        : 'text-slate-500 dark:text-slate-400 font-medium'
    }`;

  return (
    <MotionConfig reducedMotion="user">
    <div className="space-y-3 lg:space-y-0 lg:flex-1 lg:h-full lg:min-h-0 lg:flex lg:flex-col lg:overflow-y-clip lg:overflow-x-visible @container animate-in fade-in duration-200 relative">
      {/* ── RICH TOAST NOTIFICATION WITH SCHEDULE & CHATS CTA ── */}
      {toastMessage && typeof document !== 'undefined' && createPortal(
        <div className="fixed top-[max(1rem,env(safe-area-inset-top))] right-[max(1rem,env(safe-area-inset-right))] left-4 sm:left-auto z-[135] max-w-[calc(100vw-2rem)] sm:max-w-md p-3.5 rounded-2xl bg-slate-900 text-white text-xs shadow-2xl border border-slate-700/80 flex flex-wrap sm:flex-nowrap items-center justify-between gap-3 animate-in fade-in slide-in-from-top-3 duration-200">
          <div className="flex items-start sm:items-center gap-2.5 min-w-0 flex-1">
            {toastMessage.isError ? (
              <AlertCircle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5 sm:mt-0" />
            ) : (
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5 sm:mt-0" />
            )}
            <p className="whitespace-normal break-words sm:truncate font-medium leading-snug">{toastMessage.text}</p>
          </div>
          <div className="flex items-center gap-1.5 shrink-0 ml-auto">
            {toastMessage.showScheduleBtn && onNavigateToSchedule && (
              <button
                type="button"
                onClick={() => {
                  onNavigateToSchedule();
                  setToastMessage(null);
                }}
                className="tahoe-touch-target relative min-h-[34px] sm:min-h-0 px-2.5 py-1 rounded-lg bg-teal-600 hover:bg-teal-500 text-white font-bold text-[11px] flex items-center gap-1 transition cursor-pointer shadow-xs"
              >
                <CalendarDays className="w-3 h-3" />
                <span>View Schedule</span>
              </button>
            )}
            {toastMessage.phone && onNavigateToChats && (
              <button
                type="button"
                onClick={() => {
                  onNavigateToChats(toastMessage.phone);
                  setToastMessage(null);
                }}
                className="tahoe-touch-target relative w-8 h-8 sm:w-7 sm:h-7 flex items-center justify-center rounded-lg hover:bg-slate-800 text-emerald-400 transition cursor-pointer"
                title="Send WhatsApp confirmation"
              >
                <MessageSquare className="w-3.5 h-3.5" />
              </button>
            )}
            <button
              type="button"
              onClick={() => setToastMessage(null)}
              aria-label="Dismiss notification"
              className="tahoe-touch-target relative w-8 h-8 sm:w-7 sm:h-7 flex items-center justify-center rounded-lg hover:bg-slate-800 text-slate-400 hover:text-white transition cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>,
        document.body
      )}

      {/* ── SERVICES MENU BENTO KPI STRIP (Chair Yield, Net Margin, Duration Mix & Catalog) ── */}
      <SalonKpiStrip visible={showKpiWidgets}>
        <SalonKpiCard
          label="Top ₹/Min Chair Yield"
          value={`₹${serviceKpiStats.topYieldPerMin}/m`}
          tone="pink"
          badge={serviceKpiStats.topYieldCategory}
          subtext={`Menu avg ₹${serviceKpiStats.overallYieldPerMin}/min · Sort highest`}
          tooltip={`Highest chair yield category: ${serviceKpiStats.topYieldCategory} at ₹${serviceKpiStats.topYieldPerMin}/min vs menu average ₹${serviceKpiStats.overallYieldPerMin}/min`}
          microVisual={
            <MicroCapsuleBars
              tone="pink"
              labels={['Menu Avg', 'Top Category']}
              values={[
                Math.max(10, Math.round(serviceKpiStats.overallYieldPerMin * 0.7)),
                Math.max(12, serviceKpiStats.overallYieldPerMin),
                Math.max(14, Math.round((serviceKpiStats.overallYieldPerMin + serviceKpiStats.topYieldPerMin) / 2)),
                Math.max(16, serviceKpiStats.topYieldPerMin)
              ]}
            />
          }
          onClick={() => {
            setSortState((prev) =>
              prev.field === 'yield' && prev.direction === 'desc'
                ? { field: 'default', direction: 'desc' }
                : { field: 'yield', direction: 'desc' }
            );
            setCurrentPage(1);
          }}
          isActive={sortState.field === 'yield' && sortState.direction === 'desc'}
        />
        <SalonKpiCard
          label="Net Service Margin"
          value={`₹${serviceKpiStats.avgPrice.toLocaleString('en-IN')} avg`}
          tone={serviceKpiStats.lowMarginCount > 0 ? 'amber' : 'purple'}
          badge={
            serviceKpiStats.lowMarginCount > 0
              ? `${serviceKpiStats.lowMarginCount} <55%`
              : 'Healthy margin'
          }
          subtext="Avg ticket · After backbar & comm"
          tooltip={`Average net service margin after consumable cost and commission rate: ${serviceKpiStats.avgNetMarginPct}% (${serviceKpiStats.lowMarginCount} services below 55%)`}
          microVisual={
            <MicroGradientRing
              pct={serviceKpiStats.avgNetMarginPct}
              tone={serviceKpiStats.lowMarginCount > 0 ? 'amber' : 'purple'}
            />
          }
          onClick={handleResetServiceFilters}
        />
        <SalonKpiCard
          label="Express vs Extended"
          value={`${serviceKpiStats.quickCount} Express`}
          tone="purple"
          badge={`${serviceKpiStats.extendedCount} 90m+`}
          subtext={`${serviceKpiStats.standardCount} standard · ${serviceKpiStats.avgDuration}m avg slot`}
          tooltip={`Menu slot mix — Express (≤45m): ${serviceKpiStats.quickCount}, Standard (46–89m): ${serviceKpiStats.standardCount}, Extended (90m+): ${serviceKpiStats.extendedCount}`}
          bottomVisual={
            <MicroProportionalTrack
              segments={[
                { pct: (serviceKpiStats.quickCount / Math.max(serviceKpiStats.count, 1)) * 100, tone: 'sky', label: 'Express ≤45m' },
                { pct: (serviceKpiStats.standardCount / Math.max(serviceKpiStats.count, 1)) * 100, tone: 'purple', label: 'Standard' },
                { pct: (serviceKpiStats.extendedCount / Math.max(serviceKpiStats.count, 1)) * 100, tone: 'pink', label: 'Extended 90m+' },
              ]}
            />
          }
          onClick={() => {
            setDurationScope((prev) => (prev === 'quick' ? 'all' : 'quick'));
            setCurrentPage(1);
          }}
          isActive={durationScope === 'quick'}
        />
        <SalonKpiCard
          label="Active Menu Catalog"
          value={serviceKpiStats.activeCount}
          tone="purple"
          badge={`${allCategories.length} categories`}
          subtext={
            serviceKpiStats.inactiveCount > 0
              ? `${serviceKpiStats.inactiveCount} paused · ${serviceKpiStats.count} total SKUs`
              : `${serviceKpiStats.count} active catalog services`
          }
          tooltip={`${serviceKpiStats.activeCount} active services across ${allCategories.length} categories (${serviceKpiStats.inactiveCount} paused)`}
          microVisual={
            <MicroStepDots
              filled={Math.round((serviceKpiStats.activeCount / Math.max(serviceKpiStats.count, 1)) * 5)}
              total={5}
              tone="purple"
            />
          }
          onClick={() => {
            setIsDirectBookOpen(false);
            setEditingService(null);
            setServiceFormError(null);
            resetServiceFormState();
            setIsModalOpen(true);
          }}
        />
      </SalonKpiStrip>

      {/* Split Layout: Adaptive Left Filters Drawer + Main Catalog Column + Right Inspector */}
      <div className="relative flex items-start lg:items-stretch lg:flex-1 lg:min-h-0 lg:overflow-y-clip lg:overflow-x-visible min-w-0">
        {/* Column A: Unified Adaptive Filter Drawer (Docked / Floating Glass Overlay / Mobile Sheet) */}
        <SalonAdaptiveFilterDrawer
          mode={filterController.mode}
          isDockedOpen={filterController.isDockedOpen}
          isOverlayOpen={filterController.isOverlayOpen}
          onCloseOverlay={filterController.closeOverlay}
          ariaLabel="Services Filters and Operations"
        >
          <div className="flex flex-col h-full min-h-0 overflow-hidden">
            {/* Top Pinned Rail Header, CTA & Search */}
            <div className="px-3 pt-3 pb-2.5 space-y-2.5 shrink-0">
              <div className="flex items-center justify-between gap-2 px-1">
                <span className="text-[13px] font-semibold text-slate-900 dark:text-white tracking-normal">
                  Filters
                </span>
                <div className="flex items-center gap-1.5 -mr-1">
                  {(activeFilterCount > 0 || searchQuery.trim() !== '') && (
                    <button
                      type="button"
                      onClick={handleResetServiceFilters}
                      className="tahoe-touch-target relative text-[11.5px] font-semibold text-[#0f766e] dark:text-teal-300 hover:underline cursor-pointer px-1"
                    >
                      Reset
                    </button>
                  )}
                  {filterController.mode !== 'overlay' && (
                    <button
                      type="button"
                      onClick={handleCloseFilterDrawer}
                      title="Close Filters Panel"
                      aria-label="Close Filters Panel"
                      className="tahoe-touch-target relative w-8 h-8 lg:w-7 lg:h-7 flex items-center justify-center rounded-lg text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-white hover:bg-white/60 dark:hover:bg-white/10 transition cursor-pointer"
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

            {/* Scrollable Body */}
            <div className="px-3 pt-1 pb-3 space-y-2.5 min-h-0 overflow-y-auto overscroll-contain scrollbar-none">
              <SalonAtlasFilterSection
                layoutId="salon-services-atlas"
                domainLabel="Category"
                isVisible={viewMode === 'atlas'}
              />

              {/* 1. Categories List */}
              <SalonFilterDisclosureSection
                title="Categories"
                isOpen={openFilterSections.categories}
                onToggle={() => toggleFilterSection('categories')}
                summary={
                  selectedCategory === 'All'
                    ? `All (${services.length})`
                    : `${selectedCategory} (${categoryCountsMap.get(selectedCategory) || 0})`
                }
              >
                <button
                  type="button"
                  onClick={() => handleSelectCategory('All')}
                  className={getFilterRowClass(selectedCategory === 'All')}
                >
                  <span className="truncate">All Categories</span>
                  <span className={getFilterCountClass(selectedCategory === 'All')}>
                    {services.length}
                  </span>
                </button>

                {allCategories.map(cat => {
                  const count = categoryCountsMap.get(cat) || 0;
                  const isSelected = selectedCategory === cat;
                  return (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => handleSelectCategory(cat)}
                      className={getFilterRowClass(isSelected)}
                      title={`Filter by ${cat} (${count} services)`}
                    >
                      <span className="truncate">{cat}</span>
                      <span className={getFilterCountClass(isSelected)}>
                        {count}
                      </span>
                    </button>
                  );
                })}
              </SalonFilterDisclosureSection>

              {/* 2. Service Status */}
              <SalonFilterDisclosureSection
                title="Status"
                isOpen={openFilterSections.status}
                onToggle={() => toggleFilterSection('status')}
                summary={
                  !openFilterSections.status && statusFilter !== 'all'
                    ? statusFilter === 'active'
                      ? `Active (${serviceKpiStats.activeCount})`
                      : `Paused (${serviceKpiStats.inactiveCount})`
                    : undefined
                }
              >
                {([
                  { value: 'all', label: 'All Statuses', count: serviceKpiStats.count },
                  { value: 'active', label: 'Active', count: serviceKpiStats.activeCount },
                  { value: 'paused', label: 'Paused', count: serviceKpiStats.inactiveCount },
                ] as const).map((opt) => {
                  const isSelected = statusFilter === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => handleSelectStatusFilter(opt.value)}
                      className={getFilterRowClass(isSelected)}
                    >
                      <span className="truncate">{opt.label}</span>
                      <span className={getFilterCountClass(isSelected)}>{opt.count}</span>
                    </button>
                  );
                })}
              </SalonFilterDisclosureSection>

              {/* 3. Duration Scope */}
              <SalonFilterDisclosureSection
                title="Duration"
                isOpen={openFilterSections.duration}
                onToggle={() => toggleFilterSection('duration')}
                summary={
                  durationScope === 'all'
                    ? 'All'
                    : durationScope === 'quick'
                    ? '≤ 45m'
                    : '45m+'
                }
              >
                <div className="px-1 pt-0.5 pb-1">
                  <SalonSegmentedControl
                    layoutId="salon-services-duration-scope"
                    ariaLabel="Filter services by duration"
                    equalWidth={false}
                    className="w-fit self-start max-w-full"
                    buttonClassName="px-2.5 text-[11px] tahoe-touch-target"
                    value={durationScope}
                    onChange={handleSelectDurationScope}
                    options={[
                      { value: 'all', label: 'All' },
                      { value: 'quick', label: '≤ 45m' },
                      { value: 'extended', label: '45m+' },
                    ]}
                  />
                </div>
              </SalonFilterDisclosureSection>

              {/* 4. Sort (Open by default, collapsible) */}
              <SalonFilterSortSection
                isOpen={openFilterSections.sort}
                onToggle={() => toggleFilterSection('sort')}
                activeValue={sortState.field}
                activeDirection={sortState.field === 'default' ? null : sortState.direction}
                defaultValue="default"
                onSelect={handleSortColumn}
                options={[
                  { value: 'default', label: 'Default Order', direction: null },
                  { value: 'name', label: 'Service Name' },
                  { value: 'durationMinutes', label: 'Duration' },
                  { value: 'price', label: 'Price' },
                  { value: 'yield', label: 'Yield Rate (₹/min)' },
                ]}
              />
            </div>
          </div>
        </SalonAdaptiveFilterDrawer>

        {/* Column B: Main Catalog Column */}
        <div className="flex-1 min-w-0 space-y-3 lg:space-y-0 lg:flex lg:flex-col lg:min-h-0 lg:overflow-y-clip lg:overflow-x-visible lg:gap-3">
          {/* Unified Responsive Top Bar */}
          <SalonToolbarBar compact={isAnyServicePanelOpen ? true : undefined} className="shrink-0">
            <div className="flex items-center gap-2 min-w-0 flex-1">
              {onBack && (
                <button
                  type="button"
                  onClick={onBack}
                  title="Back"
                  className="tahoe-touch-target relative w-8 h-8 flex items-center justify-center rounded-full text-slate-600 dark:text-zinc-300 hover:bg-white/70 dark:hover:bg-white/10 transition cursor-pointer shrink-0"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                </button>
              )}

              {!filterController.isInlineDocked && (
                <SalonFiltersToggleButton
                  isOpen={filterController.isFilterVisible}
                  compact={filterController.isToolbarCompact}
                  onClick={filterController.toggleFilters}
                  activeCount={activeFilterCount}
                />
              )}

              {filterController.showToolbarSearch && (
                <SalonToolbarSearch
                  value={searchQuery}
                  onChange={(nextValue) => {
                    setSearchQuery(nextValue);
                    setCurrentPage(1);
                  }}
                  placeholder="Search treatments"
                  compact={filterController.isSearchCompact}
                  enableSlashShortcut={false}
                  className="flex-1 min-w-0 max-w-[320px]"
                />
              )}
              <SalonDrilldownFilterPill
                label={activeDrilldownLabel}
                onClear={handleResetServiceFilters}
              />
            </div>

            <div className="flex flex-wrap sm:flex-nowrap items-center justify-end gap-1.5 min-w-0 max-w-full shrink-0 ml-auto">
              <SalonListPagination
                totalItems={filteredServices.length}
                currentPage={safeServicePage}
                pageSize={dynamicPageSize}
                onPageChange={setCurrentPage}
                onOpenAtlas={() => setViewMode('atlas')}
              />
              <SalonToolbarOverflowMenu
                compact={filterController.isToolbarCompact || isAnyServicePanelOpen ? true : undefined}
                items={[
                  {
                    id: 'refresh-services',
                    label: 'Refresh Service Catalog',
                    title: 'Refresh Service Catalog',
                    icon: (
                      <RotateCw
                        className={`w-4 h-4 shrink-0 ${isLoading ? 'animate-spin text-teal-700 dark:text-teal-400' : ''}`}
                      />
                    ),
                    onClick: fetchServices,
                  },
                ]}
                viewToggle={{
                  layoutId: 'salon-services-view-mode',
                  ariaLabel: 'Services view mode',
                  value: viewMode,
                  onChange: (next) => setViewMode(next as SalonViewMode),
                  options: appendAtlasViewOption([
                    { value: 'table', label: 'Table View', icon: <List className="w-3.5 h-3.5 shrink-0" /> },
                    { value: 'grid', label: 'Grid View', icon: <LayoutGrid className="w-3.5 h-3.5 shrink-0" /> },
                  ]),
                }}
              />
              {!(isModalOpen && !editingService) && services.length > 0 && (
                <SalonToolbarPrimaryButton
                  icon={<Plus className="w-3.5 h-3.5" />}
                  label="Add Service"
                  mobileLabel="Add"
                  compact={filterController.isToolbarCompact || isAnyServicePanelOpen}
                  onClick={handleOpenAdd}
                  isActive={isModalOpen && !editingService}
                />
              )}
            </div>
          </SalonToolbarBar>

          {/* Service Catalog Canvas (Single Outer Ref for Deterministic Frame-0 Pagination) */}
          <div
            ref={servicesCanvasRef}
            data-salon-scroll-canvas="true"
            className={`flex-1 min-w-0 lg:min-h-0 pb-1 @container ${
              viewMode === 'table' && paginatedServices.length > 0
                ? 'lg:flex lg:flex-col lg:overflow-hidden'
                : `lg:overflow-y-auto overscroll-contain scrollbar-none ${
                    filteredServices.length > 0 && (viewMode === 'grid' || viewMode === 'atlas')
                      ? 'salon-grid-shadow-canvas'
                      : ''
                  }`
            }`}
          >
            {filteredServices.length === 0 ? (
              <SalonEmptyState
                icon={<Scissors className="w-5 h-5" />}
                title={isLoading ? 'Loading service menu' : services.length === 0 ? 'No services in your menu yet' : 'No matching services found'}
                hint={
                  isLoading
                    ? 'Syncing treatment catalog and pricing'
                    : services.length === 0
                      ? 'Add your first salon service with duration, GST rate, and stylist commission to enable bookings and POS billing'
                      : 'Adjust your search keywords or category filter to view matching treatments'
                }
                actionLabel={!isLoading && services.length === 0 ? 'Add First Service' : undefined}
                onAction={!isLoading && services.length === 0 ? () => handleOpenAdd() : undefined}
                secondaryLabel={!isLoading && services.length > 0 ? 'Clear Filters' : undefined}
                onSecondaryAction={!isLoading && services.length > 0 ? handleResetServiceFilters : undefined}
              />
            ) : viewMode === 'atlas' ? (
              <SalonSemanticAtlas
                layoutId="salon-services-atlas"
                domainLabel="Category"
                gridPageSize={dynamicPageSize}
                items={atlasServiceItems}
                onSelectItem={(item, targetPage) => {
                  const target = filteredServices[item.index];
                  setCurrentPage(targetPage);
                  setViewMode('grid');
                  triggerServicePulse(item.id);
                  if (target) handleOpenViewService(target);
                }}
                onFocusGroup={(groupKey) => {
                  setSelectedCategory(groupKey);
                  setCurrentPage(1);
                  setViewMode('grid');
                }}
                onExitAtlas={() => setViewMode('grid')}
              />
            ) : viewMode === 'table' ? (
              <div className="@container h-fit max-h-full flex flex-col rounded-2xl salon-tahoe-table-shell overflow-hidden">
                <div className="hidden lg:block overflow-x-auto overscroll-x-contain flex-initial min-h-0 lg:overflow-y-auto overscroll-contain scrollbar-none">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead className="sticky top-0 z-10 bg-slate-50/95 dark:bg-[#16171e]/95 backdrop-blur-sm">
                      <tr className="bg-slate-50/70 dark:bg-[#181920]/70 border-b border-slate-100 dark:border-white/[0.09] text-slate-500 dark:text-slate-400 font-semibold text-[11px]">
                        <th className="py-2.5 px-3 text-center align-middle whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => handleSortColumn('name')}
                            className="inline-flex items-center justify-center gap-1.5 mx-auto hover:text-slate-900 dark:hover:text-white cursor-pointer"
                          >
                            <span>Treatment</span>
                            {renderSortIcon('name')}
                          </button>
                        </th>
                        <th className="hidden @[620px]:table-cell py-2.5 px-2.5 @[960px]:px-4 text-center align-middle whitespace-nowrap">Category</th>
                        <th className="hidden @[720px]:table-cell py-2.5 px-2.5 @[960px]:px-4 text-center align-middle whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => handleSortColumn('durationMinutes')}
                            className="inline-flex items-center justify-center gap-1.5 mx-auto hover:text-slate-900 dark:hover:text-white cursor-pointer"
                          >
                            <span>Duration</span>
                            {renderSortIcon('durationMinutes')}
                          </button>
                        </th>
                        <th className="py-2.5 px-2.5 @[960px]:px-4 text-center align-middle whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => handleSortColumn('price')}
                            className="inline-flex items-center justify-center gap-1.5 mx-auto hover:text-slate-900 dark:hover:text-white cursor-pointer"
                          >
                            <span>Price</span>
                            {renderSortIcon('price')}
                          </button>
                        </th>
                        <th className="py-2.5 px-3 text-center align-middle whitespace-nowrap">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-white/[0.06]">
                      {paginatedServices.map(srv => {
                        const isSelected =
                          (isDirectBookOpen && selectedServiceForBooking?._id === srv._id) ||
                          (isModalOpen && editingService?._id === srv._id) ||
                          (liveViewingService?._id === srv._id && !isModalOpen && !isDirectBookOpen);
                        return (
                          <tr
                            key={`tbl_${srv._id}`}
                            data-salon-selected={isSelected ? 'true' : undefined}
                            onClick={() => handleOpenViewService(srv)}
                            className={`cursor-pointer ${
                              isSelected ? 'salon-row-selected' : ''
                            }`}
                          >
                            <td className="py-2.5 px-3 text-left align-middle">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span className="font-semibold text-slate-900 dark:text-white break-words leading-snug">
                                  {srv.name}
                                </span>
                                {srv.isActive === false && (
                                  <span className="text-[10.5px] font-semibold text-amber-700 dark:text-amber-300">
                                    Paused
                                  </span>
                                )}
                              </div>
                              {srv.description?.trim() && (
                                <div
                                  className="text-[11px] text-slate-500 dark:text-slate-400 break-words leading-snug mt-0.5 max-h-14 overflow-y-auto overscroll-contain scrollbar-none"
                                  title={srv.description}
                                >
                                  {srv.description}
                                </div>
                              )}
                              <div className="text-[10.5px] text-slate-500 dark:text-slate-400 break-words leading-snug mt-0.5 @[620px]:hidden">
                                <span className="font-semibold text-slate-600 dark:text-slate-300">Category:</span> {srv.category}
                              </div>
                              <div className="text-[10.5px] text-slate-500 dark:text-slate-400 break-words leading-snug mt-0.5 @[720px]:hidden tabular-nums">
                                <span className="font-semibold text-slate-600 dark:text-slate-300">Duration:</span> {srv.durationMinutes} mins
                              </div>
                            </td>
                            <td className="hidden @[620px]:table-cell py-2.5 px-2.5 @[960px]:px-4 text-center align-middle text-slate-600 dark:text-zinc-400 font-medium break-words leading-snug">
                              {srv.category}
                            </td>
                            <td className="hidden @[720px]:table-cell py-2.5 px-2.5 @[960px]:px-4 text-center align-middle text-slate-600 dark:text-zinc-300 tabular-nums">
                              {srv.durationMinutes} mins
                            </td>
                            <td className="py-2.5 px-2.5 @[960px]:px-4 text-center align-middle font-bold text-slate-950 dark:text-zinc-100 tabular-nums">
                              ₹{srv.price.toLocaleString('en-IN')}
                            </td>
                            <td className="py-2.5 px-3 text-center align-middle whitespace-nowrap">
                              <div
                                className={SALON_TABLE_ACTION_GROUP_CLASS}
                                onClick={e => e.stopPropagation()}
                              >
                                <SalonViewActionButton
                                  isSelected={liveViewingService?._id === srv._id && !isModalOpen && !isDirectBookOpen}
                                  onClick={() => handleOpenViewService(srv)}
                                  label={`View service ${srv.name}`}
                                />
                                <button
                                  type="button"
                                  onClick={() => handleOpenDirectBook(srv)}
                                  className={`tahoe-touch-target relative h-7 px-2.5 rounded-lg font-semibold text-[11px] inline-flex items-center justify-center gap-1 whitespace-nowrap cursor-pointer shrink-0 ${SALON_MINT_BOOK_BTN_CLASS}`}
                                  title={`Book ${srv.name}`}
                                >
                                  <Calendar className="w-3 h-3 shrink-0" />
                                  <span>Book</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={e => handleCopyShareLink(srv, e)}
                                  className={getSalonTableIconBtnClass('teal')}
                                  title="Share direct booking link"
                                  aria-label={`Share ${srv.name}`}
                                >
                                  <Share2 className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleOpenEdit(srv)}
                                  className={getSalonTableIconBtnClass('sky')}
                                  title="Edit Service"
                                  aria-label={`Edit ${srv.name}`}
                                >
                                  <Edit2 className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={(e) => handleDeleteService(srv._id, e)}
                                  className={getSalonTableIconBtnClass('rose')}
                                  title="Delete Service"
                                  aria-label={`Delete ${srv.name}`}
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

                {/* Mobile Single-Row List View (< md) & Tablet Cards (768px-1023px) */}
                <SalonMobileListContainer>
                  {paginatedServices.map((srv) => {
                    const isSelected =
                      (liveViewingService?._id === srv._id && !isModalOpen && !isDirectBookOpen) ||
                      (isDirectBookOpen && selectedServiceForBooking?._id === srv._id) ||
                      (isModalOpen && editingService?._id === srv._id);
                    return (
                      <SalonMobileListRow
                        key={`mob_list_srv_${srv._id}`}
                        isSelected={isSelected}
                        onClick={() => handleOpenViewService(srv)}
                        title={srv.name}
                        subtitle={`${srv.category} · ${srv.durationMinutes}m${srv.isActive === false ? ' · Paused' : ''}`}
                        trailingMetric={`₹${srv.price.toLocaleString('en-IN')}`}
                        actions={[
                          {
                            id: 'book',
                            label: 'Book Service',
                            icon: <Calendar className="w-3.5 h-3.5" />,
                            tone: 'primary',
                            onClick: () => handleOpenDirectBook(srv),
                          },
                          {
                            id: 'view',
                            label: 'View Details',
                            icon: <Eye className="w-3.5 h-3.5" />,
                            onClick: () => handleOpenViewService(srv),
                          },
                          {
                            id: 'edit',
                            label: 'Edit Service',
                            icon: <Edit2 className="w-3.5 h-3.5" />,
                            onClick: () => handleOpenEdit(srv),
                          },
                          {
                            id: 'delete',
                            label: 'Delete Service',
                            icon: <Trash2 className="w-3.5 h-3.5" />,
                            tone: 'danger',
                            onClick: () => handleDeleteService(srv._id),
                          },
                        ]}
                      />
                    );
                  })}
                </SalonMobileListContainer>

                <div className={`hidden md:grid ${SALON_MOBILE_CARD_GRID_CLASS} p-2 md:pb-2 min-h-0 overflow-y-auto scrollbar-none`}>
                  {paginatedServices.map(srv => {
                    const isSelected =
                      (liveViewingService?._id === srv._id && !isModalOpen && !isDirectBookOpen) ||
                      (isDirectBookOpen && selectedServiceForBooking?._id === srv._id) ||
                      (isModalOpen && editingService?._id === srv._id);
                    return (
                      <div
                        key={`mob_tbl_${srv._id}`}
                        role="button"
                        tabIndex={0}
                        onClick={() => handleOpenViewService(srv)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            handleOpenViewService(srv);
                          }
                        }}
                        className={`p-2.5 rounded-xl salon-tahoe-grid-card flex flex-col justify-between gap-1.5 transition cursor-pointer text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-900/25 dark:focus-visible:ring-white/30 ${
                          isSelected ? 'salon-card-selected' : ''
                        } ${highlightedServiceId === srv._id ? 'salon-atlas-target-ring' : ''}`}
                      >
                        <div className="space-y-1 min-w-0">
                          <div className="flex items-start justify-between gap-1.5 min-w-0">
                            <div className="min-w-0 flex-1 space-y-0.5">
                              <div className="text-[10.5px] font-medium text-slate-500 dark:text-zinc-400 whitespace-normal break-words leading-snug">
                                {srv.category}
                                {srv.isActive === false && (
                                  <span className="ml-1.5 font-semibold text-amber-700 dark:text-amber-300">
                                    · Paused
                                  </span>
                                )}
                              </div>
                              <div className="text-[13px] font-bold text-slate-900 dark:text-zinc-100 whitespace-normal break-words leading-snug">
                                {srv.name}
                              </div>
                            </div>
                            <div className="text-right tabular-nums shrink-0">
                              <div className="text-[13px] font-bold text-slate-900 dark:text-zinc-100">
                                ₹{srv.price.toLocaleString('en-IN')}
                              </div>
                              <div className="text-[10.5px] text-slate-500 dark:text-zinc-400">
                                {srv.durationMinutes}m
                              </div>
                            </div>
                          </div>

                          {srv.description?.trim() && (
                            <p className="text-[11px] text-slate-500 dark:text-slate-400 whitespace-normal break-words leading-snug max-h-12 overflow-y-auto overscroll-contain scrollbar-none">
                              {srv.description}
                            </p>
                          )}
                        </div>

                        <div
                          className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100/80 dark:border-white/[0.05]"
                          onClick={e => e.stopPropagation()}
                        >
                          <div className="flex items-center gap-0.5">
                            <button
                              type="button"
                              onClick={e => handleCopyShareLink(srv, e)}
                              className="tahoe-touch-target relative w-7 h-7 flex items-center justify-center rounded-lg text-slate-400 hover:text-teal-600 hover:bg-teal-50 dark:hover:bg-teal-950/40 transition cursor-pointer"
                              title="Share direct booking link"
                              aria-label={`Share ${srv.name}`}
                            >
                              <Share2 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleOpenEdit(srv)}
                              className="tahoe-touch-target relative w-7 h-7 flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/[0.08] transition cursor-pointer"
                              title="Edit Service"
                              aria-label={`Edit ${srv.name}`}
                            >
                              <Edit2 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={e => handleDeleteService(srv._id, e)}
                              className="tahoe-touch-target relative w-7 h-7 flex items-center justify-center rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition cursor-pointer"
                              title="Delete Service"
                              aria-label={`Delete ${srv.name}`}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>

                          <button
                            type="button"
                            onClick={() => handleOpenDirectBook(srv)}
                            className={`tahoe-touch-target relative min-h-[34px] px-2.5 py-1 rounded-lg font-semibold text-[11px] inline-flex items-center gap-1 cursor-pointer ml-auto ${SALON_MINT_BOOK_BTN_CLASS}`}
                          >
                            <Calendar className="w-3 h-3 shrink-0" />
                            <span>Book</span>
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ) : (
              <SalonZoomCanvas modeKey="services-grid">
                <div className={SALON_STANDARD_GRID_COLS_CLASS}>
                  {paginatedServices.map(srv => {
                    const isSelected =
                      (liveViewingService?._id === srv._id && !isModalOpen && !isDirectBookOpen) ||
                      (isDirectBookOpen && selectedServiceForBooking?._id === srv._id) ||
                      (isModalOpen && editingService?._id === srv._id);
                    return (
                      <div
                        key={srv._id}
                        role="button"
                        tabIndex={0}
                        data-salon-selected={isSelected ? 'true' : undefined}
                        onClick={() => handleOpenViewService(srv)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            handleOpenViewService(srv);
                          }
                        }}
                        className={`h-full p-2.5 sm:p-3 rounded-2xl salon-tahoe-grid-card flex flex-col justify-between gap-2 group min-w-0 cursor-pointer text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-900/25 dark:focus-visible:ring-white/30 transition ${
                          isSelected ? 'salon-card-selected' : ''
                        } ${highlightedServiceId === srv._id ? 'salon-atlas-target-ring' : ''}`}
                      >
                        <div className="space-y-1 min-w-0">
                          <div className="pb-1.5 border-b border-slate-100 dark:border-white/[0.06] flex items-start justify-between gap-2 min-w-0">
                            <h3
                              className="text-xs font-bold text-slate-900 dark:text-zinc-100 whitespace-normal break-words leading-snug group-hover:text-teal-600 dark:group-hover:text-teal-400 transition"
                              title={srv.name}
                            >
                              {srv.name}
                            </h3>
                            {srv.isActive === false && (
                              <span className="shrink-0 px-1.5 py-0.5 rounded-md text-[10px] font-semibold bg-amber-50 text-amber-700 border border-amber-200/80 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800/60">
                                Paused
                              </span>
                            )}
                          </div>

                          <div className="space-y-0.5 text-[11px] leading-snug tabular-nums min-w-0">
                            <div className="text-slate-800 dark:text-zinc-200 truncate">
                              <span className="text-slate-500 dark:text-zinc-400 font-normal">Category: </span>
                              <span className="font-medium">{srv.category}</span>
                            </div>
                            <div
                              className="text-slate-800 dark:text-zinc-200 line-clamp-2 break-words"
                              title={srv.description || ''}
                            >
                              <span className="text-slate-500 dark:text-zinc-400 font-normal">Description: </span>
                              <span>{srv.description?.trim() || 'Salon treatment service'}</span>
                            </div>
                            <div className="text-slate-800 dark:text-zinc-200">
                              <span className="text-slate-500 dark:text-zinc-400 font-normal">Duration: </span>
                              <span className="font-medium">{srv.durationMinutes} Mins</span>
                            </div>
                            <div className="text-slate-800 dark:text-zinc-200">
                              <span className="text-slate-500 dark:text-zinc-400 font-normal">Price: </span>
                              <span className="font-bold text-slate-950 dark:text-zinc-100">
                                ₹{srv.price.toLocaleString('en-IN')}
                              </span>
                            </div>
                          </div>
                        </div>

                        <div
                          className="mt-auto pt-2.5 border-t border-slate-100 dark:border-white/[0.06] grid grid-cols-4 gap-1.5"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <button
                            type="button"
                            onClick={() => handleOpenDirectBook(srv)}
                            className={`tahoe-touch-target relative h-[30px] px-1 rounded-lg text-[10.5px] font-semibold inline-flex items-center justify-center whitespace-nowrap cursor-pointer ${SALON_MINT_BOOK_BTN_CLASS}`}
                            title={`Directly book ${srv.name}`}
                          >
                            Book
                          </button>
                          <button
                            type="button"
                            onClick={(e) => handleCopyShareLink(srv, e)}
                            className="tahoe-touch-target relative h-[30px] px-1 rounded-lg bg-white hover:bg-slate-50 dark:bg-white/[0.05] dark:hover:bg-white/[0.1] border border-slate-200/80 dark:border-white/[0.12] text-slate-700 dark:text-zinc-200 text-[10.5px] font-semibold inline-flex items-center justify-center whitespace-nowrap transition cursor-pointer"
                            title="Share direct booking link / WhatsApp"
                            aria-label={`Share ${srv.name}`}
                          >
                            Share
                          </button>
                          <button
                            type="button"
                            onClick={() => handleOpenEdit(srv)}
                            className="tahoe-touch-target relative h-[30px] px-1 rounded-lg bg-white hover:bg-slate-50 dark:bg-white/[0.05] dark:hover:bg-white/[0.1] border border-slate-200/80 dark:border-white/[0.12] text-slate-700 dark:text-zinc-200 text-[10.5px] font-semibold inline-flex items-center justify-center whitespace-nowrap transition cursor-pointer"
                            title="Edit Service"
                            aria-label={`Edit ${srv.name}`}
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={(e) => handleDeleteService(srv._id, e)}
                            className="tahoe-touch-target relative h-[30px] px-1 rounded-lg bg-white hover:bg-rose-50 dark:bg-white/[0.05] dark:hover:bg-rose-950/35 border border-slate-200/80 dark:border-white/[0.12] text-rose-600 dark:text-rose-400 text-[10.5px] font-semibold inline-flex items-center justify-center whitespace-nowrap transition cursor-pointer"
                            title="Delete Service"
                            aria-label={`Delete ${srv.name}`}
                          >
                            Delete
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </SalonZoomCanvas>
            )}
          </div>

      {/* Close Column B: Main Catalog Column */}
      </div>

      {/* ── RIGHT SPLIT INSPECTOR (lg+) / APPLE HIG MOBILE SHEET (< lg) ── */}
      <SalonSplitInspector
        isOpen={isAnyServicePanelOpen}
        panelKey={servicePanelKey}
        onClose={() => {
          setIsDirectBookOpen(false);
          setIsModalOpen(false);
          setViewingService(null);
        }}
        ariaLabel="Service Inspector"
        surface={servicePanelKey?.startsWith('service-detail-') ? 'slate' : 'glass'}
        size={isDirectBookOpen ? 'wide' : 'standard'}
      >
      {/* ── VIEW SERVICE INSPECTOR / SHEET (IMAGE 1 PATTERN) ── */}
      {servicePanelKey?.startsWith('service-detail-') && liveViewingService && (() => {
        const srv = liveViewingService;
        const priceNum = Number(srv.price || 0);
        const costNum = Number(srv.costPrice || 0);
        const commPct = Number(srv.commissionRate || 0);
        const commAmt = Math.round((priceNum * commPct) / 100);
        const netMargin = Math.round(priceNum - costNum - commAmt);
        const netMarginPct = priceNum > 0 ? Math.round((netMargin / priceNum) * 100) : 0;
        const yieldPerMin = srv.durationMinutes > 0 ? Math.round(priceNum / srv.durationMinutes) : 0;
        const isActiveSrv = srv.isActive !== false;

        return (
          <div className="flex flex-col flex-initial min-h-0 max-h-full overflow-hidden">
            {/* Header: Service Name + Status Pill + Close X */}
            <div className="shrink-0 px-4 pt-3 pb-1.5 flex items-center justify-between gap-2">
              <div className="min-w-0 flex-1 flex items-center gap-1.5 flex-wrap">
                <h2 className="text-[15px] font-bold tracking-tight leading-snug text-slate-900 dark:text-white whitespace-normal break-words">
                  {srv.name}
                </h2>
                <span
                  className={`${SALON_STATUS_BADGE_BASE} ${
                    isActiveSrv
                      ? SALON_BENTO_STATUS_SURFACES.sage
                      : SALON_BENTO_STATUS_SURFACES.pastelYellow
                  }`}
                >
                  {isActiveSrv ? 'Active' : 'Paused'}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setViewingService(null)}
                aria-label="Close service details"
                className="tahoe-touch-target relative w-9 h-9 md:w-8 md:h-8 flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-white/70 dark:hover:bg-white/[0.08] transition cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Body: Sectioned Overview Cards */}
            <div
              data-testid="service-overview-body"
              className="flex-1 min-h-0 overflow-y-auto overscroll-contain scrollbar-none px-4 pt-1 pb-3 space-y-2.5"
            >
              <SalonInspectorOverviewCard title="Treatment Overview">
                <SalonInspectorKvRow label="Service Name" value={srv.name} emphasis />
                <SalonInspectorKvRow label="Category" value={srv.category} />
                <SalonInspectorKvRow
                  label="Duration"
                  value={`${srv.durationMinutes} mins`}
                  tabular
                />
                <SalonInspectorKvRow
                  label="Buffer Time"
                  value={`${srv.bufferTimeMinutes ?? 0} mins`}
                  tabular
                />
                <SalonInspectorKvRow
                  label="Booking Status"
                  value={isActiveSrv ? 'Active on Service Menu' : 'Paused from Booking'}
                />
                <SalonInspectorKvRow
                  label="Online Self-Book"
                  value={srv.onlineBookable !== false ? 'Bookable Online' : 'In-Salon Only'}
                />
                <SalonInspectorKvRow
                  label="GST & HSN/SAC"
                  value={`${srv.gstRate ?? 18}% (${srv.taxInclusive ? 'Inclusive' : 'Exclusive'}) · ${srv.hsnSac || srv.sacCode || '999721'}`}
                  tabular
                />
                <SalonInspectorKvRow
                  label="Service Recipe"
                  value={
                    srv.consumables && srv.consumables.length > 0
                      ? srv.consumables
                          .map((c) => `${c.productName} (${c.qtyPerService} ${c.unit})`)
                          .join(', ')
                      : 'None mapped'
                  }
                />
                <SalonInspectorKvRow
                  label="Description"
                  value={srv.description?.trim() || null}
                />
              </SalonInspectorOverviewCard>

              <SalonInspectorOverviewCard title="Pricing & Margin">
                <SalonInspectorKvRow
                  label="Service Price"
                  value={`₹${priceNum.toLocaleString('en-IN')}`}
                  emphasis
                  tabular
                />
                <SalonInspectorKvRow
                  label="Cost Price"
                  value={`₹${costNum.toLocaleString('en-IN')}`}
                  tabular
                />
                <SalonInspectorKvRow
                  label="Commission"
                  value={`${commPct}% (₹${commAmt.toLocaleString('en-IN')})`}
                  tabular
                />
                <SalonInspectorKvRow
                  label="Net Margin"
                  value={
                    netMargin > 0 ? (
                      <span className="font-semibold text-teal-700 dark:text-teal-400">
                        ₹{netMargin.toLocaleString('en-IN')} ({netMarginPct}%)
                      </span>
                    ) : netMargin < 0 ? (
                      <span className="font-semibold text-rose-700 dark:text-rose-400">
                        ₹{netMargin.toLocaleString('en-IN')} ({netMarginPct}%)
                      </span>
                    ) : (
                      `₹0 (${netMarginPct}%)`
                    )
                  }
                  emphasis
                  tabular
                />
                <SalonInspectorKvRow
                  label="Yield Rate"
                  value={`₹${yieldPerMin.toLocaleString('en-IN')}/min`}
                  tabular
                />
              </SalonInspectorOverviewCard>
            </div>

            {/* Mobile Sheet Compact Action Footer (Desktop uses adjacent list/grid actions) */}
            <div className="lg:hidden shrink-0 px-4 pt-2 pb-3 sm:pb-4 grid grid-cols-2 sm:grid-cols-4 gap-2 border-t border-slate-200/70 dark:border-white/[0.08]">
              <button
                type="button"
                onClick={() => handleOpenDirectBook(srv)}
                className="tahoe-touch-target min-h-[42px] px-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Calendar className="w-3.5 h-3.5 shrink-0" />
                <span>Book</span>
              </button>
              <button
                type="button"
                onClick={(e) => handleCopyShareLink(srv, e)}
                className="tahoe-touch-target min-h-[42px] px-2.5 rounded-xl border border-slate-200/85 dark:border-white/[0.12] bg-white/85 dark:bg-white/[0.06] text-slate-700 dark:text-zinc-200 text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Share2 className="w-3.5 h-3.5 shrink-0" />
                <span>Share</span>
              </button>
              <button
                type="button"
                onClick={() => handleOpenEdit(srv)}
                className="tahoe-touch-target min-h-[42px] px-2.5 rounded-xl border border-slate-200/85 dark:border-white/[0.12] bg-white/85 dark:bg-white/[0.06] text-slate-700 dark:text-zinc-200 text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Edit2 className="w-3.5 h-3.5 shrink-0" />
                <span>Edit</span>
              </button>
              <button
                type="button"
                onClick={(e) => handleDeleteService(srv._id, e)}
                className="tahoe-touch-target min-h-[42px] px-2.5 rounded-xl border border-rose-200/85 dark:border-rose-500/35 bg-rose-50/75 dark:bg-rose-950/40 text-rose-600 dark:text-rose-300 text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5 shrink-0" />
                <span>Delete</span>
              </button>
            </div>
          </div>
        );
      })()}
      {/* ── DIRECT BOOKING INSPECTOR / SHEET ── */}
      {servicePanelKey?.startsWith('service-book-') && selectedServiceForBooking && (
        <div className="flex flex-col flex-initial min-h-0 max-h-full overflow-hidden">
          <div className="px-4 py-3.5 flex items-center justify-between gap-2 shrink-0">
            <div className="min-w-0">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white whitespace-normal break-words leading-snug">
                Book Appointment
              </h3>
              <p
                className="text-[11px] text-slate-500 dark:text-zinc-400 whitespace-normal break-words leading-snug tabular-nums mt-0.5"
                title={`${selectedServiceForBooking.name} · ₹${selectedServiceForBooking.price} (${selectedServiceForBooking.durationMinutes}m)`}
              >
                {selectedServiceForBooking.name} · ₹{selectedServiceForBooking.price} ({selectedServiceForBooking.durationMinutes}m)
              </p>
            </div>
            <button
              type="button"
              onClick={() => setIsDirectBookOpen(false)}
              aria-label="Close direct booking"
              className="tahoe-touch-target relative w-9 h-9 md:w-8 md:h-8 flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-white/70 dark:hover:bg-white/[0.08] transition cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <SalonPagedForm
            blocks={directBookBlocks}
            resetKey={`service-book-${selectedServiceForBooking._id}`}
            onSubmit={handleConfirmDirectBooking}
            onCancel={() => setIsDirectBookOpen(false)}
            topBanner={
              directBookError ? (
                <div className="px-3 py-2 rounded-xl bg-white/85 dark:bg-white/[0.07] border border-amber-300/70 dark:border-amber-500/30 text-xs text-amber-900 dark:text-amber-200 font-medium shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
                  {directBookError}
                </div>
              ) : undefined
            }
            submitLabel={`Confirm ₹${selectedServiceForBooking.price}`}
            submittingLabel="Confirming..."
            isSubmitting={isBookingSubmitting}
            submitIcon={<Check className="w-3.5 h-3.5" />}
            footerClassName="!bg-transparent !border-t-0"
          />
        </div>
      )}

      {/* ── ADD / EDIT SERVICE INSPECTOR / SHEET ── */}
      {servicePanelKey?.startsWith('service-form-') && isModalOpen && (
        <div className="flex flex-col flex-initial min-h-0 max-h-full overflow-hidden">
          {/* Pinned Header */}
          <div className="px-4 py-3.5 flex items-center justify-between gap-2 shrink-0">
            <div className="min-w-0">
              <h3 className="text-sm font-semibold text-slate-950 dark:text-white whitespace-normal break-words leading-snug">
                {editingService ? 'Edit Service' : 'New Service'}
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-zinc-400 whitespace-normal break-words leading-snug mt-0.5">
                {editingService
                  ? `Updating ${editingService.name}`
                  : 'Pricing, duration, cost, and commission'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setIsModalOpen(false)}
              aria-label="Close service form"
              className="tahoe-touch-target relative w-9 h-9 md:w-8 md:h-8 flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-white/70 dark:hover:bg-white/[0.08] transition cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <SalonPagedForm
            blocks={serviceFormBlocks}
            resetKey={`service-form-${editingService?._id || 'new'}`}
            onSubmit={handleSaveService}
            onCancel={() => setIsModalOpen(false)}
            topBanner={
              serviceFormError ? (
                <div className="px-3 py-2 rounded-xl bg-white/85 dark:bg-white/[0.07] border border-amber-300/70 dark:border-amber-500/30 text-xs text-amber-900 dark:text-amber-200 font-medium shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
                  {serviceFormError}
                </div>
              ) : undefined
            }
            submitLabel={editingService ? 'Save Changes' : 'Create Service'}
            submittingLabel="Saving..."
            isSubmitting={isSavingService}
            footerClassName="!bg-transparent !border-t-0"
          />
        </div>
      )}
      </SalonSplitInspector>
      </div>
      <SalonConfirmDialog
        open={Boolean(deleteTargetService)}
        title="Remove Service"
        description="Are you sure you want to remove this service from the active salon catalog?"
        confirmLabel="Remove"
        isBusy={isDeletingService}
        anchorEl={deleteTargetService?.anchorEl ?? null}
        anchorRect={deleteTargetService?.anchorRect ?? null}
        onConfirm={confirmDeleteService}
        onCancel={() => setDeleteTargetService(null)}
      />
    </div>
    </MotionConfig>
  );
};

export default SalonServicesView;
