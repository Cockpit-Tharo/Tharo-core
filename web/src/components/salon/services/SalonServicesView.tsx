'use client';

import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { MotionConfig } from 'framer-motion';
import { SalonSelect } from '../shared/SalonSelect';
import { SalonDatePicker } from '../shared/SalonDatePicker';
import { SalonSegmentedControl } from '../shared/SalonSegmentedControl';
import { Tenant } from '@/types';
import { SalonService, SalonAppointment, SalonStaff } from '@/types/salon';
import { apiClient } from '@/lib/api';
import { SalonSplitInspector } from '../shared/SalonSplitInspector';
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
  SALON_STYLISTS,
  ALL_SALON_SERVICES,
  SERVICE_GROUPS,
  OPERATING_HOURS,
  getDemoAppointments
} from '../schedule/SalonScheduleView';
import {
  Scissors,
  Plus,
  Clock,
  CreditCard,
  CheckCircle2,
  X,
  Edit2,
  Trash2,
  Sparkles,
  ArrowLeft,
  RotateCw,
  Tag,
  Calendar,
  CalendarDays,
  Send,
  Share2,
  UserCheck,
  MessageSquare,
  Check,
  User,
  Phone,
  FileText,
  PanelLeftClose,
  List,
  LayoutGrid,
} from 'lucide-react';

interface SalonServicesViewProps {
  tenant: Tenant | null;
  isDarkMode: boolean;
  showKpiWidgets?: boolean;
  onNavigateToSchedule?: () => void;
  onNavigateToChats?: (phone?: string) => void;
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
  onBack
}) => {
  const [services, setServices] = useState<SalonService[]>(INITIAL_DEMO_SERVICES);
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [debouncedSearchQuery, setDebouncedSearchQuery] = useState<string>('');
  const [durationScope, setDurationScope] = useState<'all' | 'quick' | 'extended'>('all');
  const [sortBy, setSortBy] = useState<'default' | 'price_asc' | 'price_desc' | 'duration_asc' | 'name_asc'>('default');

  useEffect(() => {
    if (searchQuery.trim() === '') {
      setDebouncedSearchQuery('');
      return;
    }
    const timer = window.setTimeout(() => {
      setDebouncedSearchQuery(searchQuery);
    }, 180);
    return () => window.clearTimeout(timer);
  }, [searchQuery]);
  const [isModalOpen, setIsModalOpen] = useState<boolean>(false);
  const [editingService, setEditingService] = useState<SalonService | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [viewMode, setViewMode] = useState<SalonViewMode>('grid');
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [openFilterSections, setOpenFilterSections] = useState({
    categories: true,
    duration: false,
    sort: true,
  });

  const toggleFilterSection = (key: 'duration' | 'categories' | 'sort') => {
    setOpenFilterSections(prev => ({ ...prev, [key]: !prev[key] }));
  };

  // Direct Booking & Live Team State
  const [isDirectBookOpen, setIsDirectBookOpen] = useState<boolean>(false);
  const [selectedServiceForBooking, setSelectedServiceForBooking] = useState<SalonService | null>(null);
  const [isBookingSubmitting, setIsBookingSubmitting] = useState<boolean>(false);
  const [deleteTargetService, setDeleteTargetService] = useState<{
    id: string;
    anchorEl: HTMLElement | null;
  } | null>(null);
  const [isDeletingService, setIsDeletingService] = useState<boolean>(false);
  const [liveStylists, setLiveStylists] = useState<Array<{ id: string; name: string; specialty: string; status?: string }>>(
    SALON_STYLISTS.map(s => ({ id: s.id, name: s.name, specialty: s.specialty, status: s.status }))
  );
  const [toastMessage, setToastMessage] = useState<{
    text: string;
    showScheduleBtn?: boolean;
    phone?: string;
    isError?: boolean;
  } | null>(null);

  const [appointments, setAppointments] = useState<SalonAppointment[]>(() => {
    return getDemoAppointments();
  });

  const [directBookForm, setDirectBookForm] = useState({
    clientName: '',
    clientPhone: '+91 ',
    stylistName: 'Rahul M.',
    stylistId: 'Rahul M.',
    chairNumber: 'Floor Chair',
    date: new Date().toISOString().split('T')[0],
    timeStr: '10:00',
    notes: ''
  });

  // Form State for Add / Edit Service Catalog
  const [formData, setFormData] = useState({
    name: '',
    category: 'Haircuts & Styling',
    description: '',
    durationMinutes: 45,
    price: 850,
    commissionRate: 0,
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

  const fetchLiveStylists = async () => {
    try {
      const res = await apiClient<{ staff?: SalonStaff[] }>('/api/salon/staff');
      if (res?.staff?.length) {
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
  };

  useEffect(() => {
    fetchLiveStylists();
    const onDataSync = () => {
      fetchServices();
      fetchLiveStylists();
    };
    window.addEventListener('salon-data-updated', onDataSync);
    window.addEventListener('salon-staff-updated', fetchLiveStylists);
    return () => {
      window.removeEventListener('salon-data-updated', onDataSync);
      window.removeEventListener('salon-staff-updated', fetchLiveStylists);
    };
  }, []);

  const fetchServices = async () => {
    setIsLoading(true);
    try {
      const res = await apiClient<{ services: SalonService[] }>('/api/salon/services');
      if (res && res.services && res.services.length > 0) {
        setServices(res.services);
      }
    } catch {
      // Fallback gracefully to demo services
    } finally {
      setIsLoading(false);
    }
  };

  const fetchAppointments = async () => {
    try {
      const res = await apiClient<{ appointments: SalonAppointment[] }>('/api/salon/appointments');
      if (res && res.appointments && res.appointments.length > 0) {
        setAppointments(res.appointments);
      }
    } catch {
      // Keep demo appointments
    }
  };

  useEffect(() => {
    fetchServices();
    fetchAppointments();
  }, []);

  // Pre-indexed busy hours set for Direct Booking slot grid (O(1) per hour)
  const directBookBusyHours = useMemo(() => {
    const busy = new Set<number>();
    const targetStylist = directBookForm.stylistName;
    const targetDate = directBookForm.date;
    if (!targetStylist || !targetDate) return busy;

    for (const appt of appointments) {
      if (appt.status === 'cancelled' || appt.status === 'no_show') continue;
      if (appt.stylistName !== targetStylist) continue;

      const apptDate = new Date(appt.scheduledTime);
      if (Number.isNaN(apptDate.getTime())) continue;
      const apptDateStr = apptDate.toISOString().split('T')[0];
      if (apptDateStr !== targetDate) continue;

      const apptStartMin = apptDate.getHours() * 60 + apptDate.getMinutes();
      const apptEndMin = apptStartMin + (appt.durationMinutes || 45);
      for (const hour of OPERATING_HOURS) {
        const slotStartMin = hour * 60;
        const slotEndMin = slotStartMin + 60;
        if (slotStartMin < apptEndMin && slotEndMin > apptStartMin) {
          busy.add(hour);
        }
      }
    }
    return busy;
  }, [appointments, directBookForm.stylistName, directBookForm.date]);

  const handleOpenAdd = () => {
    if (isModalOpen && !editingService) {
      setIsModalOpen(false);
      return;
    }
    setIsDirectBookOpen(false);
    setEditingService(null);
    setFormData({
      name: '',
      category: selectedCategory === 'All' ? 'Haircuts & Styling' : selectedCategory,
      description: '',
      durationMinutes: 45,
      price: 850,
      commissionRate: 0,
      isActive: true
    });
    setIsModalOpen(true);
  };

  const handleOpenEdit = (srv: SalonService) => {
    setIsDirectBookOpen(false);
    setEditingService(srv);
    setFormData({
      name: srv.name,
      category: srv.category,
      description: srv.description || '',
      durationMinutes: srv.durationMinutes,
      price: srv.price,
      commissionRate: srv.commissionRate,
      isActive: srv.isActive
    });
    setIsModalOpen(true);
  };

  // Direct Book Handler: 1-Click Booking from Service Catalog (toggle-to-close)
  const handleOpenDirectBook = (srv: SalonService) => {
    if (isDirectBookOpen && selectedServiceForBooking?._id === srv._id) {
      setIsDirectBookOpen(false);
      return;
    }
    setIsModalOpen(false);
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

    setDirectBookForm({
      clientName: '',
      clientPhone: '+91 ',
      stylistName: suggestedStylist,
      stylistId: suggestedStylist,
      chairNumber: 'Floor Chair',
      date: new Date().toISOString().split('T')[0],
      timeStr: '10:00',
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
    if (!directBookForm.clientName.trim()) {
      showToast('Please enter the client name before confirming', false, undefined, true);
      return;
    }
    const phoneDigits = directBookForm.clientPhone.replace(/\D/g, '');
    if (phoneDigits.length < 10) {
      showToast('Please enter a valid 10-digit WhatsApp phone number', false, undefined, true);
      return;
    }

    if (!selectedServiceForBooking) return;

    setIsBookingSubmitting(true);

    try {
      const scheduledDateTime = new Date(`${directBookForm.date}T${directBookForm.timeStr}:00`).toISOString();

      const bookingPayload = {
        clientName: directBookForm.clientName.trim(),
        clientPhone: directBookForm.clientPhone.trim(),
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
        `Appointment confirmed for ${directBookForm.clientName} (${selectedServiceForBooking.name})`,
        true,
        directBookForm.clientPhone
      );
    } catch (err: any) {
      showToast(err?.message || 'Unable to book slot. Check stylist availability and try again.', false, undefined, true);
    } finally {
      setIsBookingSubmitting(false);
    }
  };

  const handleSaveService = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.name.trim()) return;

    if (editingService) {
      const updated = services.map(s =>
        s._id === editingService._id
          ? { ...s, ...formData }
          : s
      );
      setServices(updated);
      try {
        await apiClient(`/api/salon/services/${editingService._id}`, {
          method: 'PUT',
          body: JSON.stringify(formData)
        });
        showToast(`Updated service "${formData.name}"`);
      } catch (err: any) {
        showToast(err?.message || 'Failed to save changes', false, undefined, true);
      }
    } else {
      try {
        const res = await apiClient<{ success?: boolean; service?: SalonService }>('/api/salon/services', {
          method: 'POST',
          body: JSON.stringify(formData)
        });
        if (res?.service?._id) {
          setServices(prev => [res.service!, ...prev]);
          showToast(`Created service "${res.service.name}"`);
        }
      } catch (err: any) {
        showToast(err?.message || 'Failed to create service', false, undefined, true);
        return;
      }
    }
    setIsModalOpen(false);
  };

  const handleDeleteService = (id: string, e?: React.MouseEvent<HTMLElement>) => {
    setDeleteTargetService({ id, anchorEl: e?.currentTarget ?? null });
  };

  const confirmDeleteService = async () => {
    if (!deleteTargetService) return;
    const targetId = deleteTargetService.id;
    setIsDeletingService(true);
    try {
      await apiClient(`/api/salon/services/${targetId}`, { method: 'DELETE' });
      setServices(prev => prev.filter(s => s._id !== targetId));
      setDeleteTargetService(null);
      showToast('Service removed from catalog');
    } catch (err: any) {
      showToast(err?.message || 'Failed to delete service', false, undefined, true);
    } finally {
      setIsDeletingService(false);
    }
  };

  // Filtered & Sorted Services (debounced search + memoized)
  const filteredServices = useMemo(() => {
    const q = debouncedSearchQuery.trim().toLowerCase();
    return services
      .filter(srv => {
        const matchesCat = selectedCategory === 'All' || srv.category === selectedCategory;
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
        return matchesCat && matchesSearch && matchesDuration;
      })
      .sort((a, b) => {
        if (sortBy === 'price_asc') return a.price - b.price;
        if (sortBy === 'price_desc') return b.price - a.price;
        if (sortBy === 'duration_asc') return a.durationMinutes - b.durationMinutes;
        if (sortBy === 'name_asc') return a.name.localeCompare(b.name);
        return 0;
      });
  }, [services, selectedCategory, debouncedSearchQuery, durationScope, sortBy]);

  useEffect(() => {
    setCurrentPage(1);
  }, [debouncedSearchQuery, selectedCategory, durationScope, sortBy]);

  const isAnyServicePanelOpen = Boolean((isDirectBookOpen && selectedServiceForBooking) || isModalOpen);
  const [highlightedServiceId, triggerServicePulse] = useSalonAtlasReturnPulse();
  const servicesCanvasRef = useRef<HTMLDivElement>(null);
  const filterController = useSalonFilterController(
    'tharo_salon_services_rail_open',
    true,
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
    viewMode,
    isFilterRailDocked: filterController.isInlineDocked,
    isRightInspectorOpen: isAnyServicePanelOpen,
    hasKpiRow: showKpiWidgets,
    tableRowHeight: 58,
    gridCardHeight: 118,
    mobileCardHeight: 102,
    maxGridCols: 4,
    containerRef: servicesCanvasRef,
    gridBreakpoints: SALON_STANDARD_GRID_BREAKPOINTS,
  });
  useSalonAnchorPage({
    items: filteredServices,
    getItemId: (srv) => srv._id,
    activeId:
      highlightedServiceId ||
      (isDirectBookOpen ? selectedServiceForBooking?._id : isModalOpen ? editingService?._id : null),
    pageSize: dynamicPageSize,
    currentPage,
    onPageChange: setCurrentPage,
    isActive: viewMode !== 'atlas',
  });
  const { pagedItems: paginatedServices } = paginateSalonItems(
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
      filteredServices.map((srv, index) => ({
        id: srv._id,
        index,
        title: srv.name,
        subtitle: `${srv.durationMinutes} min treatment`,
        metric: `₹${Math.round(srv.price || 0).toLocaleString('en-IN')}`,
        statusLabel: srv.category,
        secondaryBadge: `${srv.durationMinutes}m`,
        statusTone: 'teal' as const,
        domainGroup: srv.category || 'General',
        isSelected: selectedServiceForBooking?._id === srv._id && isDirectBookOpen,
      })),
    [filteredServices, selectedServiceForBooking?._id, isDirectBookOpen]
  );

  const directBookBlocks = useMemo(() => {
    if (!selectedServiceForBooking) return [];
    const serviceGroups = Array.from(new Set(services.map(s => s.category)));
    return [
      {
        id: 'book-client',
        content: (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="min-w-0">
              <label className="text-[11px] font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                Client Name *
              </label>
              <input
                type="text"
                required
                placeholder="Priya Sharma"
                value={directBookForm.clientName}
                onChange={e => setDirectBookForm(prev => ({ ...prev, clientName: e.target.value }))}
                className="w-full min-h-[42px] md:min-h-0 px-3 py-2 rounded-xl border border-slate-200/85 dark:border-white/10 bg-white/82 focus:bg-white dark:bg-white/[0.06] dark:focus:bg-white/[0.1] text-base md:text-xs focus:outline-none focus:ring-1 focus:ring-slate-400 text-slate-900 dark:text-white"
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
                onChange={e => setDirectBookForm(prev => ({ ...prev, clientPhone: e.target.value }))}
                className="w-full min-h-[42px] md:min-h-0 px-3 py-2 rounded-xl border border-slate-200/85 dark:border-white/10 bg-white/82 focus:bg-white dark:bg-white/[0.06] dark:focus:bg-white/[0.1] text-base md:text-xs focus:outline-none focus:ring-1 focus:ring-slate-400 tabular-nums text-slate-900 dark:text-white"
              />
            </div>
          </div>
        ),
      },
      {
        id: 'book-service-stylist',
        content: (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div className="min-w-0">
              <div className="flex items-center justify-between mb-1 gap-1">
                <label className="text-[11px] font-semibold text-slate-700 dark:text-slate-300 truncate">
                  Services *
                </label>
                <span className="text-[10px] text-slate-400 font-medium shrink-0 tabular-nums">
                  {selectedServiceForBooking.durationMinutes}m
                </span>
              </div>
              <SalonSelect
                value={selectedServiceForBooking._id}
                onChange={e => {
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
                className="w-full min-h-[42px] md:min-h-0 px-3 py-2 rounded-xl border border-slate-200/85 dark:border-white/10 bg-white/82 focus:bg-white dark:bg-white/[0.06] dark:focus:bg-white/[0.1] text-base md:text-xs text-slate-900 dark:text-white focus:outline-none cursor-pointer"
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
              <label className="text-[11px] font-semibold text-slate-700 dark:text-slate-300 block mb-1 truncate">
                Stylist *
              </label>
              <SalonSelect
                value={directBookForm.stylistName}
                onChange={e => {
                  const matched = liveStylists.find(st => st.name === e.target.value);
                  setDirectBookForm(prev => ({
                    ...prev,
                    stylistName: e.target.value,
                    stylistId: matched?.id || e.target.value
                  }));
                }}
                className="w-full min-h-[42px] md:min-h-0 px-3 py-2 rounded-xl border border-slate-200/85 dark:border-white/10 bg-white/82 focus:bg-white dark:bg-white/[0.06] dark:focus:bg-white/[0.1] text-base md:text-xs text-slate-900 dark:text-white focus:outline-none cursor-pointer"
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
                    const today = new Date().toISOString().split('T')[0];
                    setDirectBookForm(prev => ({ ...prev, date: today }));
                  }}
                  className="tahoe-touch-target relative min-h-[30px] md:min-h-0 px-2.5 md:px-2 py-0.5 rounded bg-white/75 dark:bg-white/[0.06] border border-slate-200/70 dark:border-white/10 text-[10.5px] md:text-[10px] font-semibold text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                >
                  Today
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const tomorrow = new Date();
                    tomorrow.setDate(tomorrow.getDate() + 1);
                    setDirectBookForm(prev => ({ ...prev, date: tomorrow.toISOString().split('T')[0] }));
                  }}
                  className="tahoe-touch-target relative min-h-[30px] md:min-h-0 px-2.5 md:px-2 py-0.5 rounded bg-white/75 dark:bg-white/[0.06] border border-slate-200/70 dark:border-white/10 text-[10.5px] md:text-[10px] font-semibold text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                >
                  Tomorrow
                </button>
              </div>
            </div>
            <SalonDatePicker
              required
              value={directBookForm.date}
              onChange={e => setDirectBookForm(prev => ({ ...prev, date: e.target.value }))}
              className="w-full min-h-[42px] md:min-h-0 px-3 py-1.5 rounded-xl border border-slate-200/85 dark:border-white/10 bg-white/82 focus:bg-white dark:bg-white/[0.06] dark:focus:bg-white/[0.1] text-base md:text-xs text-slate-900 dark:text-white focus:outline-none tabular-nums cursor-pointer"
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
              <span className="text-[10px] text-slate-400">
                Busy slots dimmed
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
                    onClick={() => setDirectBookForm(prev => ({ ...prev, timeStr }))}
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
        id: 'book-slot-summary',
        content: (
          <p className="text-[10.5px] text-slate-500 dark:text-slate-400">
            Selected: <span className="tabular-nums font-semibold text-slate-700 dark:text-slate-300">{directBookForm.timeStr}</span> with {directBookForm.stylistName} on {directBookForm.date}
          </p>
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
              className="w-full min-h-[42px] md:min-h-0 px-3 py-1.5 rounded-xl border border-slate-200/85 dark:border-white/10 bg-white/82 focus:bg-white dark:bg-white/[0.06] dark:focus:bg-white/[0.1] text-base md:text-xs text-slate-900 dark:text-white focus:outline-none"
            />
          </div>
        ),
      },
    ];
  }, [selectedServiceForBooking, services, directBookForm, directBookBusyHours, liveStylists, tenant?.id]);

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
              onChange={e => setFormData(prev => ({ ...prev, name: e.target.value }))}
              className="w-full h-10 md:h-9 px-3 rounded-xl text-base md:text-xs bg-white/82 focus:bg-white dark:bg-white/[0.06] dark:focus:bg-white/[0.1] border border-slate-200/85 dark:border-white/10 focus:outline-none focus:ring-1 focus:ring-slate-400 text-slate-900 dark:text-white font-medium"
            />
          </div>
        ),
      },
      {
        id: 'srv-category-commission',
        content: (
          <div>
            <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Category *
            </label>
            <SalonSelect
              value={formData.category}
              onChange={e => setFormData(prev => ({ ...prev, category: e.target.value }))}
              className="w-full h-10 md:h-9 px-3 rounded-xl text-base md:text-xs bg-white/82 focus:bg-white dark:bg-white/[0.06] dark:focus:bg-white/[0.1] border border-slate-200/85 dark:border-white/10 text-slate-900 dark:text-white cursor-pointer"
            >
              {allCategories.map(cat => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </SalonSelect>
          </div>
        ),
      },
      {
        id: 'srv-duration-price',
        content: (
          <div className="grid grid-cols-1 min-[360px]:grid-cols-2 gap-2.5">
            <div className="min-w-0">
              <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1 truncate">
                Duration (Mins) *
              </label>
              <input
                type="number"
                min={5}
                step={5}
                required
                value={formData.durationMinutes}
                onChange={e => setFormData(prev => ({ ...prev, durationMinutes: parseInt(e.target.value) || 30 }))}
                className="w-full h-10 md:h-9 px-3 rounded-xl text-base md:text-xs bg-white/82 focus:bg-white dark:bg-white/[0.06] dark:focus:bg-white/[0.1] border border-slate-200/85 dark:border-white/10 focus:outline-none focus:ring-1 focus:ring-slate-400 text-slate-900 dark:text-white tabular-nums"
              />
            </div>
            <div className="min-w-0">
              <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1 truncate">
                Price (₹) *
              </label>
              <input
                type="number"
                min={0}
                step={50}
                required
                value={formData.price}
                onChange={e => setFormData(prev => ({ ...prev, price: parseFloat(e.target.value) || 0 }))}
                className="w-full h-10 md:h-9 px-3 rounded-xl text-base md:text-xs bg-white/82 focus:bg-white dark:bg-white/[0.06] dark:focus:bg-white/[0.1] border border-slate-200/85 dark:border-white/10 focus:outline-none focus:ring-1 focus:ring-slate-400 text-slate-900 dark:text-white tabular-nums font-bold"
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
              onChange={e => setFormData(prev => ({ ...prev, description: e.target.value }))}
              className="w-full px-3 py-2 rounded-xl text-base md:text-xs bg-white/82 focus:bg-white dark:bg-white/[0.06] dark:focus:bg-white/[0.1] border border-slate-200/85 dark:border-white/10 focus:outline-none focus:ring-1 focus:ring-slate-400 text-slate-900 dark:text-white resize-none"
            />
          </div>
        ),
      },
    ],
    [formData, allCategories]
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
    (durationScope !== 'all' ? 1 : 0) +
    (sortBy !== 'default' ? 1 : 0);

  const servicePanelKey = isModalOpen
    ? `service-form-${editingService?._id || 'new'}`
    : isDirectBookOpen && selectedServiceForBooking
      ? `service-book-${selectedServiceForBooking._id}`
      : null;

  const handleCloseFilterDrawer = () => {
    if (filterController.mode === 'docked') {
      filterController.toggleFilters();
    } else {
      filterController.closeOverlay();
    }
  };

  const handleResetFilters = () => {
    setSelectedCategory('All');
    setDurationScope('all');
    setSortBy('default');
    setSearchQuery('');
  };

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
    <div className="space-y-3 lg:space-y-0 lg:flex-1 lg:h-full lg:min-h-0 lg:flex lg:flex-col lg:overflow-hidden @container animate-in fade-in duration-200 relative">
      {/* ── RICH TOAST NOTIFICATION WITH SCHEDULE & CHATS CTA ── */}
      {toastMessage && (
        <div className="fixed top-[max(1rem,env(safe-area-inset-top))] right-[max(1rem,env(safe-area-inset-right))] left-4 sm:left-auto z-50 max-w-[calc(100vw-2rem)] sm:max-w-md p-3.5 rounded-2xl bg-slate-900 text-white text-xs shadow-2xl border border-slate-700/80 flex flex-wrap sm:flex-nowrap items-center justify-between gap-3 animate-in fade-in slide-in-from-top-3 duration-200">
          <div className="flex items-start sm:items-center gap-2.5 min-w-0 flex-1">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5 sm:mt-0" />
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
              className="tahoe-touch-target relative w-8 h-8 sm:w-7 sm:h-7 flex items-center justify-center rounded-lg hover:bg-slate-800 text-slate-400 hover:text-white transition cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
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
            setSortBy((prev) => (prev === 'price_desc' ? 'default' : 'price_desc'));
            setCurrentPage(1);
          }}
          isActive={sortBy === 'price_desc'}
        />
        <SalonKpiCard
          label="Net Service Margin"
          value={`${serviceKpiStats.avgNetMarginPct}%`}
          tone={serviceKpiStats.lowMarginCount > 0 ? 'amber' : 'purple'}
          badge={
            serviceKpiStats.lowMarginCount > 0
              ? `${serviceKpiStats.lowMarginCount} <55%`
              : 'Healthy margin'
          }
          subtext="After backbar cost & stylist commission"
          tooltip={`Average net service margin after consumable cost and commission rate: ${serviceKpiStats.avgNetMarginPct}% (${serviceKpiStats.lowMarginCount} services below 55%)`}
          microVisual={
            <MicroGradientRing
              pct={serviceKpiStats.avgNetMarginPct}
              tone={serviceKpiStats.lowMarginCount > 0 ? 'amber' : 'purple'}
            />
          }
          onClick={() => {
            setSelectedCategory('All');
            setDurationScope('all');
            setSortBy('default');
            setSearchQuery('');
            setCurrentPage(1);
          }}
        />
        <SalonKpiCard
          label="Express vs Extended"
          value={`${serviceKpiStats.quickCount} Express`}
          tone="purple"
          badge={`${serviceKpiStats.extendedCount} 90m+`}
          subtext={`≤45m: ${serviceKpiStats.quickCount} · 46–89m: ${serviceKpiStats.standardCount} · 90m+: ${serviceKpiStats.extendedCount}`}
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
              ? `${serviceKpiStats.inactiveCount} paused · Add new treatment`
              : 'Add new treatment'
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
            setEditingService(null);
            setIsModalOpen(true);
          }}
        />
      </SalonKpiStrip>

      {/* Split Layout: Adaptive Left Filters Drawer + Main Catalog Column + Right Inspector */}
      <div className="relative flex items-start lg:items-stretch lg:flex-1 lg:min-h-0 lg:overflow-hidden min-w-0">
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
                      onClick={handleResetFilters}
                      className="tahoe-touch-target relative text-[11.5px] font-semibold text-rose-600 dark:text-rose-400 hover:underline cursor-pointer px-1"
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
                  onClick={() => setSelectedCategory('All')}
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
                      onClick={() => setSelectedCategory(cat)}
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

              {/* 2. Duration Scope */}
              <SalonFilterDisclosureSection
                title="Duration"
                isOpen={openFilterSections.duration}
                onToggle={() => toggleFilterSection('duration')}
                summary={
                  durationScope === 'all'
                    ? 'All'
                    : durationScope === 'quick'
                    ? 'Quick ≤45m'
                    : '60m+'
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
                    onChange={setDurationScope}
                    options={[
                      { value: 'all', label: 'All' },
                      { value: 'quick', label: 'Quick ≤45m' },
                      { value: 'extended', label: '60m+' },
                    ]}
                  />
                </div>
              </SalonFilterDisclosureSection>

              {/* 3. Sort (Open by default, collapsible) */}
              <SalonFilterDisclosureSection
                title="Sort"
                isOpen={openFilterSections.sort}
                onToggle={() => toggleFilterSection('sort')}
                summary={
                  !openFilterSections.sort
                    ? sortBy === 'price_asc'
                      ? 'Price: Low to High'
                      : sortBy === 'price_desc'
                      ? 'Price: High to Low'
                      : sortBy === 'duration_asc'
                      ? 'Shortest First'
                      : sortBy === 'name_asc'
                      ? 'Name: A–Z'
                      : 'Default Order'
                    : undefined
                }
              >
                <div className="space-y-0.5">
                  {[
                    { id: 'default' as const, label: 'Default Order' },
                    { id: 'price_asc' as const, label: 'Price: Low to High' },
                    { id: 'price_desc' as const, label: 'Price: High to Low' },
                    { id: 'duration_asc' as const, label: 'Duration: Shortest First' },
                    { id: 'name_asc' as const, label: 'Name: A–Z' },
                  ].map(opt => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setSortBy(opt.id)}
                      className={getFilterRowClass(sortBy === opt.id)}
                    >
                      <span className="truncate">{opt.label}</span>
                    </button>
                  ))}
                </div>
              </SalonFilterDisclosureSection>
            </div>
          </div>
        </SalonAdaptiveFilterDrawer>

        {/* Column B: Main Catalog Column */}
        <div className="flex-1 min-w-0 space-y-3 lg:space-y-0 lg:flex lg:flex-col lg:min-h-0 lg:overflow-hidden lg:gap-3">
          {/* Unified Responsive Top Bar */}
          <SalonToolbarBar compact={isAnyServicePanelOpen ? true : undefined} className="shrink-0">
            <div className="flex items-center gap-2 min-w-0 flex-1">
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
                  onChange={setSearchQuery}
                  placeholder="Search treatments"
                  compact={filterController.isSearchCompact}
                  enableSlashShortcut={false}
                  className="flex-1 min-w-0 max-w-[320px]"
                />
              )}
            </div>

            <div className="flex flex-wrap sm:flex-nowrap items-center justify-end gap-1.5 min-w-0 max-w-full shrink-0 ml-auto">
              <SalonListPagination
                totalItems={filteredServices.length}
                currentPage={currentPage}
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
              {!(isModalOpen && !editingService) && (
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

          {/* Service Catalog View (Grid Cards or Sticky Content-Hugging Table) */}
          {filteredServices.length === 0 ? (
            <div className="flex flex-col items-center justify-center p-12 text-center bg-white dark:bg-[#14161c]/95 rounded-2xl border border-slate-200/80 dark:border-white/[0.09] shadow-2xs">
              <Scissors className="w-8 h-8 text-slate-400 mb-2" />
              <h3 className="text-sm font-bold text-slate-700 dark:text-slate-300">
                No services found
              </h3>
              <p className="text-xs text-slate-400 mt-1 max-w-xs">
                No services matched &ldquo;{searchQuery}&rdquo; in category &ldquo;{selectedCategory}&rdquo;.
              </p>
              <button
                type="button"
                onClick={handleOpenAdd}
                className="mt-3 px-3.5 py-1.5 rounded-xl bg-teal-600 text-white font-bold text-xs flex items-center gap-1 shadow-2xs transition cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Create Service</span>
              </button>
            </div>
          ) : viewMode === 'atlas' ? (
            <div ref={servicesCanvasRef} className="lg:flex-1 lg:min-h-0 lg:overflow-y-auto scrollbar-none pb-2 @container">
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
                  if (target) handleOpenDirectBook(target);
                }}
                onFocusGroup={(groupKey) => {
                  setSelectedCategory(groupKey);
                  setCurrentPage(1);
                  setViewMode('grid');
                }}
                onExitAtlas={() => setViewMode('grid')}
              />
            </div>
          ) : viewMode === 'table' ? (
            <div ref={servicesCanvasRef} className="@container lg:flex-1 lg:min-h-0 lg:flex lg:flex-col">
              <div className="h-fit max-h-full flex flex-col salon-tahoe-table-shell rounded-2xl overflow-hidden">
                <div className="hidden md:block overflow-x-auto overscroll-x-contain lg:flex-1 lg:min-h-0 lg:overflow-y-auto overscroll-contain scrollbar-none">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead className="sticky top-0 z-10 bg-slate-50/95 dark:bg-[#16171e]/95 backdrop-blur-sm">
                      <tr className="bg-slate-50/70 dark:bg-[#181920]/70 border-b border-slate-100 dark:border-white/[0.09] text-slate-500 dark:text-slate-400 font-semibold text-[11px]">
                        <th className="py-2.5 px-3 @[960px]:px-4 text-center align-middle whitespace-nowrap">Treatment</th>
                        <th className="hidden @[620px]:table-cell py-2.5 px-2.5 @[960px]:px-4 text-center align-middle whitespace-nowrap">Category</th>
                        <th className="hidden @[720px]:table-cell py-2.5 px-2.5 @[960px]:px-4 text-center align-middle whitespace-nowrap">Duration</th>
                        <th className="py-2.5 px-2.5 @[960px]:px-4 text-center align-middle whitespace-nowrap">Price</th>
                        <th className="py-2.5 pl-2 pr-3 @[960px]:px-4 text-center align-middle whitespace-nowrap">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-white/[0.06]">
                      {paginatedServices.map(srv => (
                          <tr
                            key={`tbl_${srv._id}`}
                            onClick={() => handleOpenDirectBook(srv)}
                            className="hover:bg-slate-50/70 dark:hover:bg-white/[0.04] transition cursor-pointer"
                          >
                            <td className="py-2.5 px-3 @[960px]:px-4 text-left align-middle">
                              <div className="font-semibold text-slate-900 dark:text-white break-words leading-snug">
                                {srv.name}
                              </div>
                              {srv.description && (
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
                            <td className="py-2.5 pl-2 pr-3 @[960px]:px-4 text-center align-middle">
                              <div
                                className="inline-flex flex-nowrap items-center justify-center gap-1 whitespace-nowrap"
                                onClick={e => e.stopPropagation()}
                              >
                                <button
                                  type="button"
                                  onClick={() => handleOpenDirectBook(srv)}
                                  className="tahoe-touch-target relative px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 dark:bg-white/[0.08] dark:hover:bg-white/[0.14] border border-transparent dark:border-white/[0.12] text-white dark:text-zinc-100 font-semibold text-[11px] inline-flex items-center gap-1 transition cursor-pointer"
                                  title={`Book ${srv.name}`}
                                >
                                  <Calendar className="w-3 h-3 shrink-0" />
                                  <span>Book</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={e => handleCopyShareLink(srv, e)}
                                  className="tahoe-touch-target relative w-7 h-7 flex items-center justify-center rounded-lg text-slate-400 hover:text-teal-600 hover:bg-teal-50 dark:hover:bg-teal-950/40 transition cursor-pointer"
                                  title="Share direct booking link"
                                >
                                  <Share2 className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleOpenEdit(srv)}
                                  className="tahoe-touch-target relative w-7 h-7 flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/[0.08] transition cursor-pointer"
                                  title="Edit Service"
                                >
                                  <Edit2 className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={(e) => handleDeleteService(srv._id, e)}
                                  className="tahoe-touch-target relative w-7 h-7 flex items-center justify-center rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition cursor-pointer"
                                  title="Delete Service"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </td>
                          </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Mobile Table Cards (Zero Horizontal Overflow) */}
                <div className={`${SALON_MOBILE_CARD_GRID_CLASS} p-2`}>
                  {paginatedServices.map(srv => (
                    <div
                      key={`mob_tbl_${srv._id}`}
                      onClick={() => handleOpenDirectBook(srv)}
                      className="p-2.5 rounded-xl salon-tahoe-grid-card flex flex-col justify-between gap-1.5 cursor-pointer"
                    >
                      <div className="space-y-1 min-w-0">
                        <div className="flex items-start justify-between gap-1.5 min-w-0">
                          <div className="min-w-0 flex-1 space-y-0.5">
                            <div className="text-[10.5px] font-medium text-slate-500 dark:text-zinc-400 whitespace-normal break-words leading-snug">
                              {srv.category}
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

                        {srv.description && (
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 whitespace-normal break-words leading-snug max-h-12 overflow-y-auto overscroll-contain scrollbar-none">
                            {srv.description}
                          </p>
                        )}
                      </div>

                      <div
                        className="flex flex-wrap items-center justify-between gap-1.5 pt-1.5 border-t border-slate-100/80 dark:border-white/[0.05]"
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
                          className="tahoe-touch-target relative min-h-[34px] px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 dark:bg-white/[0.08] dark:hover:bg-white/[0.14] border border-transparent dark:border-white/[0.12] text-white dark:text-zinc-100 font-semibold text-[11px] inline-flex items-center gap-1 cursor-pointer ml-auto"
                        >
                          <Calendar className="w-3 h-3 shrink-0" />
                          <span>Book</span>
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          ) : (
            <div ref={servicesCanvasRef} className="lg:flex-1 lg:min-h-0 lg:overflow-y-auto scrollbar-none pb-2 @container">
              <SalonZoomCanvas modeKey="services-grid">
              <div className={SALON_STANDARD_GRID_COLS_CLASS}>
                {paginatedServices.map(srv => (
                    <div
                      key={srv._id}
                      onClick={() => handleOpenDirectBook(srv)}
                      className={`p-2.5 sm:p-3 rounded-2xl salon-tahoe-grid-card flex flex-col justify-between group h-full min-w-0 cursor-pointer ${highlightedServiceId === srv._id ? 'salon-atlas-target-ring' : ''}`}
                    >
                      {/* Card Header & Description */}
                      <div className="space-y-1">
                        <div className="flex items-start justify-between gap-1.5">
                          <div className="min-w-0 flex-1">
                            <span className="text-[10.5px] font-medium text-slate-500 dark:text-zinc-400 block whitespace-normal break-words leading-snug">
                              {srv.category}
                            </span>
                    <h3
                      className="text-[13px] font-bold text-slate-900 dark:text-white whitespace-normal break-words leading-snug mt-0.5 group-hover:text-teal-600 dark:group-hover:text-teal-400 transition"
                      title={srv.name}
                    >
                      {srv.name}
                    </h3>
                  </div>

                  <div className="flex items-center gap-0.5 opacity-80 group-hover:opacity-100 transition shrink-0">
                    <button
                      type="button"
                      onClick={(e) => handleCopyShareLink(srv, e)}
                      className="tahoe-touch-target relative w-7 h-7 flex items-center justify-center rounded-lg text-slate-400 hover:text-teal-600 hover:bg-teal-50 dark:hover:bg-teal-950/40 transition cursor-pointer"
                      title="Share direct booking link / WhatsApp"
                    >
                      <Share2 className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleOpenEdit(srv);
                      }}
                      className="tahoe-touch-target relative w-7 h-7 flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/[0.08] transition cursor-pointer"
                      title="Edit Service"
                    >
                      <Edit2 className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleDeleteService(srv._id, e);
                      }}
                      className="tahoe-touch-target relative w-7 h-7 flex items-center justify-center rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition cursor-pointer"
                      title="Delete Service"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                </div>

                <p
                  className="text-[11.5px] text-slate-500 dark:text-slate-400 whitespace-normal break-words leading-snug max-h-12 overflow-y-auto overscroll-contain scrollbar-none"
                  title={srv.description || 'Professional customized treatment session with consultation and premium salon care.'}
                >
                  {srv.description || 'Professional customized treatment session with consultation and premium salon care.'}
                </p>
              </div>

              {/* Price, Duration & Direct Book Action Footer */}
              <div className="pt-1.5 mt-1.5 border-t border-slate-100 dark:border-white/[0.08] flex flex-wrap items-center justify-between gap-1.5 text-xs">
                <div className="flex items-center gap-1 text-slate-500 dark:text-zinc-400 text-[10.5px] font-medium whitespace-nowrap shrink-0 tabular-nums">
                  <Clock className="w-3 h-3 text-slate-400 dark:text-zinc-400 shrink-0" />
                  <span>{srv.durationMinutes} mins</span>
                </div>

                <div className="flex items-center gap-1.5 shrink-0 ml-auto">
                  <div className="text-sm font-bold text-slate-950 dark:text-zinc-100 tabular-nums whitespace-nowrap leading-none">
                    ₹{srv.price}
                  </div>

                  {/* 1-Tap Direct Book Button */}
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleOpenDirectBook(srv);
                    }}
                    className="tahoe-touch-target relative min-h-[34px] md:min-h-0 px-2 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 dark:bg-white/[0.08] dark:hover:bg-white/[0.14] border border-transparent dark:border-white/[0.12] text-white dark:text-zinc-100 font-semibold text-[11px] flex items-center gap-1 shadow-2xs hover:shadow-xs transition cursor-pointer shrink-0"
                    title={`Directly book ${srv.name}`}
                  >
                    <Calendar className="w-3 h-3 shrink-0" />
                    <span>Book</span>
                  </button>
                </div>
              </div>
            </div>
        ))}
              </div>
              </SalonZoomCanvas>
            </div>
          )}

      {/* Close Column B: Main Catalog Column */}
      </div>

      {/* ── RIGHT SPLIT INSPECTOR (lg+) / APPLE HIG MOBILE SHEET (< lg) ── */}
      <SalonSplitInspector
        isOpen={isAnyServicePanelOpen}
        panelKey={servicePanelKey}
        onClose={() => {
          setIsDirectBookOpen(false);
          setIsModalOpen(false);
        }}
        ariaLabel="Service Inspector"
        surface="glass"
        size={isDirectBookOpen ? 'wide' : 'compact'}
      >
      {/* ── DIRECT BOOKING INSPECTOR / SHEET ── */}
      {servicePanelKey?.startsWith('service-book-') && selectedServiceForBooking && (
        <div className="flex flex-col flex-initial min-h-0 max-h-full overflow-hidden">
          <div className="px-4 py-3.5 flex items-center justify-between gap-2 shrink-0">
            <div className="min-w-0">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white whitespace-normal break-words leading-snug">
                Book Appointment
              </h3>
              <p
                className="text-[11px] text-slate-500 whitespace-normal break-words leading-snug tabular-nums mt-0.5"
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
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-xl bg-teal-500/10 text-teal-600 flex items-center justify-center shrink-0">
                <Scissors className="w-4 h-4" />
              </div>
              <h3 className="text-sm font-bold text-slate-950 dark:text-white whitespace-normal break-words leading-snug">
                {editingService ? 'Edit Service' : 'Add New Salon Service'}
              </h3>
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
            submitLabel={editingService ? 'Save Changes' : 'Create Service'}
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
        onConfirm={confirmDeleteService}
        onCancel={() => setDeleteTargetService(null)}
      />
    </div>
    </MotionConfig>
  );
};

export default SalonServicesView;
