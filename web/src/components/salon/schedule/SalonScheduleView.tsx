'use client';

import React, { useState, useEffect, useMemo } from 'react';
import { SalonSelect } from '../shared/SalonSelect';
import { SalonDatePicker } from '../shared/SalonDatePicker';
import { SalonSegmentedControl } from '../shared/SalonSegmentedControl';
import {
  SalonAdaptiveFilterDrawer,
  SalonFilterDisclosureSection,
  SalonFiltersToggleButton,
  SalonListPagination,
  SalonToolbarIconButton,
  SalonToolbarSearch,
  paginateSalonItems,
  useSalonDynamicPageSize,
  useSalonFilterController,
} from '../shared/SalonToolbarPrimitives';
import { AnimatePresence, motion, MotionConfig, useDragControls } from 'framer-motion';
import { Tenant } from '@/types';
import { SalonAppointment, SalonStaff } from '@/types/salon';
import { apiClient, getStoredTenantId } from '@/lib/api';

const INSPECTOR_SPRING = {
  type: 'spring',
  stiffness: 420,
  damping: 36,
  mass: 0.85,
} as const;
import {
  Table as TableIcon,
  Calendar as CalendarIcon,
  Search,
  RefreshCw,
  Plus,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  ChevronUp,
  MessageSquare,
  X,
  Eye,
  Phone,
  Send,
  Copy,
  ExternalLink,
  CalendarOff,
  Trash2,
  Check,
  PanelLeftClose
} from 'lucide-react';

interface SalonScheduleViewProps {
  tenant: Tenant | null;
  isDarkMode: boolean;
  selectedDate?: string;
  onDateChange?: (dateIso: string) => void;
  calendarScale?: 'day' | 'week' | 'month';
  onCalendarScaleChange?: (scale: 'day' | 'week' | 'month') => void;
  onNavigateToChats?: (phone?: string) => void;
  onBack?: () => void;
}

export interface SalonStylistConfig {
  id: string;
  name: string;
  role: string;
  specialty: string;
  status?: 'available' | 'in_chair' | 'break' | 'off_duty';
}

export const SALON_STYLISTS: SalonStylistConfig[] = [
  { id: 'Rahul M.', name: 'Rahul M.', role: 'Senior Stylist', specialty: 'Haircuts & Precision' },
  { id: 'Simran K.', name: 'Simran K.', role: 'Color Specialist', specialty: 'Balayage & Hair Color' },
  { id: 'Arjun P.', name: 'Arjun P.', role: 'Stylist & Grooming', specialty: 'Beard & Men’s Cuts' },
  { id: 'Meera T.', name: 'Meera T.', role: 'Blowout Artist', specialty: 'Keratin & Hair Spa' },
  { id: 'Priya N.', name: 'Priya N.', role: 'Skin Aesthetician', specialty: 'Facials & Glow Skin' },
  { id: 'Ananya S.', name: 'Ananya S.', role: 'Nail Artist', specialty: 'Gel Polish & Nails' }
];

export interface SalonServiceOption {
  id: string;
  name: string;
  category: string;
  price: number;
  durationMinutes: number;
  recommendedStylist: string;
}

export const ALL_SALON_SERVICES: SalonServiceOption[] = [
  // Haircuts & Styling
  { id: 'srv_1', name: 'Basic Haircut & Wash', category: 'Haircuts & Styling', price: 550, durationMinutes: 30, recommendedStylist: 'Rahul M.' },
  { id: 'srv_2', name: 'Precision Layer Cut & Blow Dry', category: 'Haircuts & Styling', price: 950, durationMinutes: 45, recommendedStylist: 'Rahul M.' },
  { id: 'srv_3', name: 'Classic Scissor Cut & Styling', category: 'Haircuts & Styling', price: 750, durationMinutes: 40, recommendedStylist: 'Rahul M.' },
  
  // Beard & Men's Grooming
  { id: 'srv_4', name: 'Basic Beard Trim & Outline', category: 'Beard & Grooming', price: 350, durationMinutes: 20, recommendedStylist: 'Arjun P.' },
  { id: 'srv_5', name: 'Beard Sculpt & Charcoal Steam', category: 'Beard & Grooming', price: 650, durationMinutes: 30, recommendedStylist: 'Arjun P.' },
  { id: 'srv_6', name: 'Royal Shave & Hot Towel Treatment', category: 'Beard & Grooming', price: 500, durationMinutes: 25, recommendedStylist: 'Arjun P.' },

  // Hair Color & Highlights
  { id: 'srv_7', name: 'Express Root Touch-Up & Color Lock', category: 'Hair Color & Highlights', price: 1650, durationMinutes: 45, recommendedStylist: 'Simran K.' },
  { id: 'srv_8', name: 'French Balayage & Gloss Toner', category: 'Hair Color & Highlights', price: 4500, durationMinutes: 120, recommendedStylist: 'Simran K.' },
  { id: 'srv_9', name: 'Global Hair Color & Conditioning Gloss', category: 'Hair Color & Highlights', price: 3200, durationMinutes: 90, recommendedStylist: 'Simran K.' },

  // Hair Spa & Keratin
  { id: 'srv_10', name: 'Moroccan Oil Hydrating Hair Spa', category: 'Hair Spa & Keratin', price: 1800, durationMinutes: 60, recommendedStylist: 'Meera T.' },
  { id: 'srv_11', name: 'Hydra-Gloss Keratin Spa & Smoothing', category: 'Hair Spa & Keratin', price: 3800, durationMinutes: 90, recommendedStylist: 'Meera T.' },
  { id: 'srv_12', name: 'Brazilian Keratin Blowout Treatment', category: 'Hair Spa & Keratin', price: 5500, durationMinutes: 150, recommendedStylist: 'Meera T.' },

  // Facials & Skin Care
  { id: 'srv_13', name: 'Hydra-Oxygen Glow Facial', category: 'Facials & Skin Care', price: 2800, durationMinutes: 75, recommendedStylist: 'Priya N.' },
  { id: 'srv_14', name: 'O3+ Vitamin-C Radiance Brightening Peel', category: 'Facials & Skin Care', price: 2200, durationMinutes: 60, recommendedStylist: 'Priya N.' },
  { id: 'srv_15', name: 'Deep Cleansing Anti-Acne Facial', category: 'Facials & Skin Care', price: 1950, durationMinutes: 60, recommendedStylist: 'Priya N.' },

  // Nails, Manicure & Pedicure
  { id: 'srv_16', name: 'Classic Express Manicure', category: 'Nails & Pedicure', price: 600, durationMinutes: 30, recommendedStylist: 'Ananya S.' },
  { id: 'srv_17', name: 'Gel Polish & Russian Manicure', category: 'Nails & Pedicure', price: 1200, durationMinutes: 50, recommendedStylist: 'Ananya S.' },
  { id: 'srv_18', name: 'Aroma Spa Pedicure & Foot Reflexology', category: 'Nails & Pedicure', price: 1100, durationMinutes: 55, recommendedStylist: 'Ananya S.' }
];

export const SERVICE_GROUPS = [
  'Haircuts & Styling',
  'Beard & Grooming',
  'Hair Color & Highlights',
  'Hair Spa & Keratin',
  'Facials & Skin Care',
  'Nails & Pedicure'
];

export const OPERATING_HOURS = [8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20];

// Format Date or ISO string to YYYY-MM-DD in LOCAL timezone (avoids UTC off-by-one shift in IST)
export const toLocalIsoDate = (dateInput: Date | string): string => {
  const d = typeof dateInput === 'string' ? new Date(dateInput) : dateInput;
  if (Number.isNaN(d.getTime())) return '';
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
};

export interface SalonHoliday {
  date: string; // "YYYY-MM-DD"
  name: string;
}

export const DEFAULT_SALON_HOLIDAYS: SalonHoliday[] = [
  { date: '2026-11-20', name: 'Guru Nanak Jayanti' },
  { date: '2026-12-25', name: 'Christmas Day' },
  { date: '2027-01-01', name: 'New Year Day' },
  { date: '2027-01-14', name: 'Makar Sankranti / Pongal' },
  { date: '2027-01-26', name: 'Republic Day' }
];

export const DEFAULT_WEEKLY_OFF_DAYS: number[] = [1]; // 1 = Monday (Industry Standard for Salons)

// Refined diagonal cross lines / hatch pattern for holidays (clean, subtle, non-intrusive)
export const getHolidayHatchStyle = (isDark: boolean): React.CSSProperties => ({
  backgroundColor: isDark ? 'rgba(15, 23, 42, 0.70)' : 'rgba(248, 250, 252, 0.80)',
  backgroundImage: isDark
    ? 'repeating-linear-gradient(-45deg, rgba(255, 255, 255, 0.12), rgba(255, 255, 255, 0.12) 1.2px, transparent 1.2px, transparent 11px)'
    : 'repeating-linear-gradient(-45deg, rgba(148, 163, 184, 0.35), rgba(148, 163, 184, 0.35) 1.2px, transparent 1.2px, transparent 11px)'
});

export const getDemoAppointments = (): SalonAppointment[] => {
  const now = new Date();
  const makeDate = (hours: number, minutes: number, dayOffset = 0) => {
    const d = new Date(now);
    d.setDate(d.getDate() + dayOffset);
    d.setHours(hours, minutes, 0, 0);
    return d.toISOString();
  };

  return [
    {
      _id: 'appt_1',
      tenantId: 'tharo-demo',
      clientName: 'Lakshmi Ramaswamy',
      clientPhone: '+91 98765 43128',
      serviceId: 'srv_2',
      serviceName: 'Precision Layer Cut & Blow Dry',
      stylistId: 'sty_1',
      stylistName: 'Rahul M.',
      chairNumber: 'Floor Chair',
      scheduledTime: makeDate(9, 30),
      durationMinutes: 45,
      price: 950,
      status: 'completed',
      notes: 'Prefers texturizing shears.'
    },
    {
      _id: 'appt_2',
      tenantId: 'tharo-demo',
      clientName: 'Vishnu Vardhan',
      clientPhone: '+91 91987 65431',
      serviceId: 'srv_5',
      serviceName: 'Beard Sculpt & Charcoal Steam',
      stylistId: 'sty_3',
      stylistName: 'Arjun P.',
      chairNumber: 'Floor Chair',
      scheduledTime: makeDate(10, 45),
      durationMinutes: 30,
      price: 650,
      status: 'completed',
      notes: 'Straight razor finish.'
    },
    {
      _id: 'appt_3',
      tenantId: 'tharo-demo',
      clientName: 'Pooja Hegde',
      clientPhone: '+91 98765 43124',
      serviceId: 'srv_8',
      serviceName: 'French Balayage & Gloss Toner',
      stylistId: 'sty_2',
      stylistName: 'Simran K.',
      chairNumber: 'Floor Chair',
      scheduledTime: makeDate(11, 45),
      durationMinutes: 120,
      price: 4500,
      status: 'completed',
      notes: 'Formula 7.1 with Olaplex.'
    },
    {
      _id: 'appt_4',
      tenantId: 'tharo-demo',
      clientName: 'Kavita Sundaram',
      clientPhone: '+91 98201 11223',
      serviceId: 'srv_10',
      serviceName: 'Moroccan Oil Hydrating Hair Spa',
      stylistId: 'sty_4',
      stylistName: 'Meera T.',
      chairNumber: 'Floor Chair',
      scheduledTime: makeDate(12, 15),
      durationMinutes: 60,
      price: 1800,
      status: 'in_chair',
      notes: 'Deep conditioning scalp massage.'
    },
    {
      _id: 'appt_5',
      tenantId: 'tharo-demo',
      clientName: 'Rohan Deshmukh',
      clientPhone: '+91 98192 33445',
      serviceId: 'srv_2',
      serviceName: 'Precision Layer Cut & Blow Dry',
      stylistId: 'sty_1',
      stylistName: 'Rahul M.',
      chairNumber: 'Floor Chair',
      scheduledTime: makeDate(14, 0),
      durationMinutes: 45,
      price: 950,
      status: 'confirmed',
      notes: 'Regular client.'
    },
    {
      _id: 'appt_6',
      tenantId: 'tharo-demo',
      clientName: 'Ananya Sharma',
      clientPhone: '+91 98334 55667',
      serviceId: 'srv_13',
      serviceName: 'Hydra-Oxygen Glow Facial',
      stylistId: 'sty_5',
      stylistName: 'Priya N.',
      chairNumber: 'Floor Chair',
      scheduledTime: makeDate(12, 30),
      durationMinutes: 75,
      price: 2800,
      status: 'confirmed',
      notes: 'Sensitive skin.'
    },
    {
      _id: 'appt_7',
      tenantId: 'tharo-demo',
      clientName: 'Meera Patel',
      clientPhone: '+91 98765 88990',
      serviceId: 'srv_8',
      serviceName: 'French Balayage & Gloss Toner',
      stylistId: 'sty_2',
      stylistName: 'Simran K.',
      chairNumber: 'Floor Chair',
      scheduledTime: makeDate(15, 30),
      durationMinutes: 120,
      price: 4500,
      status: 'confirmed',
      notes: 'Face framing highlights.'
    },
    {
      _id: 'appt_8',
      tenantId: 'tharo-demo',
      clientName: 'Dr. Sneha Nair',
      clientPhone: '+91 98450 77889',
      serviceId: 'srv_17',
      serviceName: 'Gel Polish & Russian Manicure',
      stylistId: 'sty_6',
      stylistName: 'Ananya S.',
      chairNumber: 'Floor Chair',
      scheduledTime: makeDate(16, 30),
      durationMinutes: 50,
      price: 1200,
      status: 'confirmed',
      notes: 'Nude gel shade.'
    }
  ];
};

export const SalonScheduleView: React.FC<SalonScheduleViewProps> = ({
  tenant,
  isDarkMode,
  selectedDate,
  onDateChange,
  calendarScale: controlledCalendarScale,
  onCalendarScaleChange,
  onNavigateToChats,
  onBack
}) => {
  // Main View Mode Toggle: 'calendar' (default) vs 'table'
  const [viewMode, setViewMode] = useState<'calendar' | 'table'>('calendar');

  // Calendar Scale: 'day' (default) vs 'week' vs 'month' (controlled via SalonHubView header when provided)
  const [internalCalendarScale, setInternalCalendarScale] = useState<'day' | 'week' | 'month'>('day');
  const calendarScale = controlledCalendarScale ?? internalCalendarScale;
  const setCalendarScale = (nextScale: 'day' | 'week' | 'month') => {
    setInternalCalendarScale(nextScale);
    onCalendarScaleChange?.(nextScale);
  };

  // Calendar Navigation Date (kept synced with SalonHubView header date when provided)
  const [currentCalendarDate, setCurrentCalendarDate] = useState<Date>(() => {
    if (selectedDate && /^\d{4}-\d{2}-\d{2}$/.test(selectedDate)) {
      const [y, m, d] = selectedDate.split('-').map(Number);
      return new Date(y, m - 1, d);
    }
    return new Date();
  });

  const updateCalendarDate = (nextDate: Date) => {
    setCurrentCalendarDate(nextDate);
    const nextIso = toLocalIsoDate(nextDate);
    if (onDateChange && nextIso && nextIso !== selectedDate) {
      onDateChange(nextIso);
    }
  };

  useEffect(() => {
    if (!selectedDate || !/^\d{4}-\d{2}-\d{2}$/.test(selectedDate)) return;
    if (toLocalIsoDate(currentCalendarDate) !== selectedDate) {
      const [y, m, d] = selectedDate.split('-').map(Number);
      setCurrentCalendarDate(new Date(y, m - 1, d));
    }
  }, [selectedDate]);

  const todayIso = toLocalIsoDate(new Date());

  // Selected Day ISO (local timezone safe)
  const selectedDayIso = useMemo(() => {
    return toLocalIsoDate(currentCalendarDate);
  }, [currentCalendarDate]);

  // Stylist Group Filter for Matrix Columns: 'all' | 'haircuts' | 'color_spa' | 'skin_nails'
  const [stylistCluster, setStylistCluster] = useState<'all' | 'haircuts' | 'color_spa' | 'skin_nails'>('all');

  // Dynamic Stylists synced from /api/salon/staff (Staff & Shifts module)
  const [stylists, setStylists] = useState<SalonStylistConfig[]>(
    SALON_STYLISTS.map(s => ({ ...s, status: 'available' }))
  );

  // Separate Search & Filter States
  const [stylistFilter, setStylistFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [selectedDateFilter, setSelectedDateFilter] = useState<string>('');
  const [isSearchOpen, setIsSearchOpen] = useState<boolean>(false);
  const [tablePage, setTablePage] = useState<number>(1);
  const [openFilterSections, setOpenFilterSections] = useState({
    cluster: true,
    stylist: true,
    status: true,
    date: true,
    operations: true,
  });

  useEffect(() => {
    setTablePage(1);
  }, [searchTerm, statusFilter, stylistFilter, selectedDateFilter, stylistCluster]);

  // Quick Dispatch Booking Link Modal State
  const [isQuickDispatchOpen, setIsQuickDispatchOpen] = useState<boolean>(false);
  const [quickClientName, setQuickClientName] = useState<string>('');
  const [quickClientPhone, setQuickClientPhone] = useState<string>('+91 ');
  const [quickServiceId, setQuickServiceId] = useState<string>('');
  const [quickStylistName, setQuickStylistName] = useState<string>('all');
  const [isSendingLink, setIsSendingLink] = useState<boolean>(false);

  // Mobile Schedule State
  const [mobileSelectedStylist, setMobileSelectedStylist] = useState<string>('all');
  const [mobileStatusTarget, setMobileStatusTarget] = useState<string>('Rahul M.');
  const [mobileBookedOnly, setMobileBookedOnly] = useState<boolean>(false);
  const [expandedMobileApptKey, setExpandedMobileApptKey] = useState<string | null>(null);

  // Appointments State
  const [appointments, setAppointments] = useState<SalonAppointment[]>(() => {
    return getDemoAppointments();
  });

  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Modals
  const [isBookingModalOpen, setIsBookingModalOpen] = useState<boolean>(false);
  const [selectedAppointment, setSelectedAppointment] = useState<SalonAppointment | null>(null);

  // Booking Form State - Clear, Monochromatic, Zero Stations, Named Stylists
  const [bookingForm, setBookingForm] = useState({
    clientName: '',
    clientPhone: '+91 ',
    serviceId: ALL_SALON_SERVICES[0].id,
    serviceName: ALL_SALON_SERVICES[0].name,
    price: ALL_SALON_SERVICES[0].price,
    durationMinutes: ALL_SALON_SERVICES[0].durationMinutes,
    stylistName: ALL_SALON_SERVICES[0].recommendedStylist,
    date: toLocalIsoDate(new Date()),
    timeStr: '10:00',
    notes: ''
  });

  // Reassignment inside Details Modal
  const [assignStylistVal, setAssignStylistVal] = useState<string>('');

  useEffect(() => {
    if (selectedAppointment) {
      setAssignStylistVal(selectedAppointment.stylistName || 'Rahul M.');
    }
  }, [selectedAppointment]);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 4000);
  };

  // ── SALON HOLIDAYS & OFF-DAYS STATE ──
  const activeTenantId = tenant?.id || getStoredTenantId() || 'tharo-demo';

  // Specific Holiday Dates (persisted in localStorage per tenant)
  const [holidays, setHolidays] = useState<SalonHoliday[]>(() => {
    if (typeof window !== 'undefined') {
      try {
        const saved = localStorage.getItem(`tharo_salon_holidays_${activeTenantId}`);
        if (saved) return JSON.parse(saved);
      } catch {}
    }
    return DEFAULT_SALON_HOLIDAYS;
  });

  // Weekly Recurring Off Days (0=Sun, 1=Mon, ..., 6=Sat; Salons traditionally closed on Mondays)
  const [weeklyOffDays, setWeeklyOffDays] = useState<number[]>(() => {
    if (typeof window !== 'undefined') {
      try {
        const saved = localStorage.getItem(`tharo_salon_weekly_offs_${activeTenantId}`);
        if (saved) return JSON.parse(saved);
      } catch {}
    }
    return DEFAULT_WEEKLY_OFF_DAYS;
  });

  // Holiday Exceptions (dates exceptionally OPEN despite being a weekly off)
  const [holidayExceptions, setHolidayExceptions] = useState<string[]>(() => {
    if (typeof window !== 'undefined') {
      try {
        const saved = localStorage.getItem(`tharo_salon_holiday_exceptions_${activeTenantId}`);
        if (saved) return JSON.parse(saved);
      } catch {}
    }
    return [];
  });

  // Holiday Management Modal State
  const [isHolidayModalOpen, setIsHolidayModalOpen] = useState<boolean>(false);
  const [newHolidayDate, setNewHolidayDate] = useState<string>(toLocalIsoDate(new Date()));
  const [newHolidayName, setNewHolidayName] = useState<string>('');

  // Unified Side Inspector Panel State (Split View beside Calendar, un-dimmed)
  const activeSidePanel: 'booking' | 'details' | 'holidays' | 'dispatch' | null = isBookingModalOpen
    ? 'booking'
    : selectedAppointment
    ? 'details'
    : isHolidayModalOpen
    ? 'holidays'
    : isQuickDispatchOpen
    ? 'dispatch'
    : null;
  const isAnyPanelOpen = activeSidePanel !== null;
  const sheetDragControls = useDragControls();
  const filterController = useSalonFilterController(
    'salon_schedule_left_rail_open',
    true,
    isAnyPanelOpen
  );
  const dynamicPageSize = useSalonDynamicPageSize({
    viewMode: 'table',
    isFilterRailDocked: filterController.isInlineDocked,
    isRightInspectorOpen: isAnyPanelOpen,
    hasKpiRow: false,
    extraTopOffset: 44,
    tableRowHeight: 56,
  });
  const handleCloseScheduleDrawer = () => {
    if (filterController.mode === 'docked') {
      filterController.toggleFilters();
    } else {
      filterController.closeOverlay();
    }
  };
  const activeScheduleFilterCount =
    (stylistCluster !== 'all' ? 1 : 0) +
    (stylistFilter !== 'all' ? 1 : 0) +
    (statusFilter !== 'all' ? 1 : 0) +
    (selectedDateFilter ? 1 : 0);

  const handleResetScheduleFilters = () => {
    setStylistCluster('all');
    setStylistFilter('all');
    setStatusFilter('all');
    setSelectedDateFilter('');
    setSearchTerm('');
  };

  const closeAllPanels = () => {
    setIsBookingModalOpen(false);
    setSelectedAppointment(null);
    setIsHolidayModalOpen(false);
    setIsQuickDispatchOpen(false);
  };

  const openHolidayPanel = (dateIso?: string) => {
    if (activeSidePanel === 'holidays') {
      closeAllPanels();
      return;
    }
    closeAllPanels();
    if (dateIso) setNewHolidayDate(dateIso);
    setIsHolidayModalOpen(true);
  };

  const openDispatchPanel = () => {
    if (activeSidePanel === 'dispatch') {
      closeAllPanels();
      return;
    }
    closeAllPanels();
    setIsQuickDispatchOpen(true);
  };

  const openDetailsPanel = (appt: SalonAppointment) => {
    if (activeSidePanel === 'details' && selectedAppointment?._id === appt._id) {
      closeAllPanels();
      return;
    }
    closeAllPanels();
    setSelectedAppointment(appt);
  };

  useEffect(() => {
    if (!isAnyPanelOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        closeAllPanels();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isAnyPanelOpen]);

  const saveHolidays = (
    updatedHolidays: SalonHoliday[],
    updatedWeeklyOffs?: number[],
    updatedExceptions?: string[]
  ) => {
    setHolidays(updatedHolidays);
    if (typeof window !== 'undefined') {
      try {
        localStorage.setItem(`tharo_salon_holidays_${activeTenantId}`, JSON.stringify(updatedHolidays));
        if (updatedWeeklyOffs) {
          setWeeklyOffDays(updatedWeeklyOffs);
          localStorage.setItem(`tharo_salon_weekly_offs_${activeTenantId}`, JSON.stringify(updatedWeeklyOffs));
        }
        if (updatedExceptions) {
          setHolidayExceptions(updatedExceptions);
          localStorage.setItem(`tharo_salon_holiday_exceptions_${activeTenantId}`, JSON.stringify(updatedExceptions));
        }
      } catch {}
    }
  };

  // Helper to determine if a given date ISO is a Holiday / Off-Day
  const isDateHoliday = (dateIso: string): { isHoliday: boolean; name: string; isWeeklyOff?: boolean } | null => {
    if (!dateIso) return null;

    // 1. Check custom / specific dates
    const specific = holidays.find(h => h.date === dateIso);
    if (specific) {
      return { isHoliday: true, name: specific.name || 'Salon Holiday' };
    }

    // 2. If exceptionally opened on a recurring off day
    if (holidayExceptions.includes(dateIso)) {
      return null;
    }

    // 3. Check weekly recurring off-days (0=Sun, 1=Mon, ..., 6=Sat)
    const [y, m, d] = dateIso.split('-').map(Number);
    const dayOfWeek = new Date(y, m - 1, d).getDay();
    if (weeklyOffDays.includes(dayOfWeek)) {
      const dayNames = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
      return { isHoliday: true, name: `Weekly Off (${dayNames[dayOfWeek]})`, isWeeklyOff: true };
    }

    return null;
  };

  // Simple 1-click toggle for any date on calendar
  const handleToggleDateHoliday = (dateIso: string, defaultName?: string) => {
    const currentStatus = isDateHoliday(dateIso);

    if (currentStatus) {
      // Currently a holiday -> remove / make working day
      if (currentStatus.isWeeklyOff) {
        const updatedExceptions = [...holidayExceptions, dateIso];
        saveHolidays(holidays, weeklyOffDays, updatedExceptions);
        showToast(`${dateIso} marked as Working Day (open)`);
      } else {
        const updated = holidays.filter(h => h.date !== dateIso);
        saveHolidays(updated, weeklyOffDays, holidayExceptions);
        showToast(`${currentStatus.name} removed from holidays`);
      }
    } else {
      // Currently working day -> mark as holiday
      if (holidayExceptions.includes(dateIso)) {
        const updatedExceptions = holidayExceptions.filter(d => d !== dateIso);
        saveHolidays(holidays, weeklyOffDays, updatedExceptions);
        showToast(`${dateIso} restored as Holiday`);
      } else {
        const name = defaultName?.trim() || 'Salon Holiday';
        const updated = [...holidays, { date: dateIso, name }];
        saveHolidays(updated, weeklyOffDays, holidayExceptions);
        showToast(`${dateIso} marked as "${name}"`);
      }
    }
  };

  const handleToggleWeeklyOff = (dayIndex: number) => {
    const updatedWeeklyOffs = weeklyOffDays.includes(dayIndex)
      ? weeklyOffDays.filter(d => d !== dayIndex)
      : [...weeklyOffDays, dayIndex];
    saveHolidays(holidays, updatedWeeklyOffs, holidayExceptions);
    const dayNames = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
    showToast(`${dayNames[dayIndex]} ${updatedWeeklyOffs.includes(dayIndex) ? 'set as Weekly Off' : 'set as Working Day'}`);
  };

  const handleAddCustomHoliday = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newHolidayDate) return;
    const name = newHolidayName.trim() || 'Salon Holiday';
    const existingIndex = holidays.findIndex(h => h.date === newHolidayDate);
    let updated: SalonHoliday[];
    if (existingIndex >= 0) {
      updated = holidays.map((h, i) => (i === existingIndex ? { date: newHolidayDate, name } : h));
    } else {
      updated = [...holidays, { date: newHolidayDate, name }].sort((a, b) => a.date.localeCompare(b.date));
    }
    const updatedExceptions = holidayExceptions.filter(d => d !== newHolidayDate);
    saveHolidays(updated, weeklyOffDays, updatedExceptions);
    showToast(`Added Holiday: "${name}" on ${newHolidayDate}`);
    setNewHolidayName('');
  };

  const handleDeleteHoliday = (dateIso: string) => {
    const updated = holidays.filter(h => h.date !== dateIso);
    saveHolidays(updated, weeklyOffDays, holidayExceptions);
    showToast(`Holiday for ${dateIso} removed`);
  };

  // Current selected day's holiday status
  const selectedDayHoliday = useMemo(() => {
    return isDateHoliday(selectedDayIso);
  }, [selectedDayIso, holidays, weeklyOffDays, holidayExceptions]);

  // Fetch active stylists from Staff & Shifts API so newly added staff appear in Schedule
  const fetchStylists = async () => {
    try {
      const mergedMap = new Map<string, SalonStylistConfig>();

      const addStaffList = (list?: SalonStaff[]) => {
        if (!Array.isArray(list)) return;
        for (const st of list) {
          if (st.isActive === false) continue;
          const cleanName = (st.name || '').trim();
          if (!cleanName) continue;
          const key = cleanName.toLowerCase();
          if (!mergedMap.has(key)) {
            const specText =
              Array.isArray(st.specialties) && st.specialties.length > 0
                ? st.specialties.slice(0, 2).join(', ')
                : st.role || 'Salon Specialist';
            mergedMap.set(key, {
              id: st._id || cleanName,
              name: cleanName,
              role: st.role || 'Stylist',
              specialty: specText,
              status: st.status || 'available'
            });
          }
        }
      };

      // 1. Default endpoint used by Staff & Shifts UI
      try {
        const res = await fetch('/api/salon/staff');
        if (res.ok) {
          const data = await res.json();
          if (data?.staff) addStaffList(data.staff);
        }
      } catch {
        // Ignore network hiccup
      }

      // 2. Also query authenticated tenant endpoint if a stored tenantId is active
      if (getStoredTenantId()) {
        try {
          const authData = await apiClient<{ success?: boolean; staff?: SalonStaff[] }>('/api/salon/staff');
          if (authData?.staff) addStaffList(authData.staff);
        } catch {
          // Ignore if unavailable
        }
      }

      if (mergedMap.size > 0) {
        setStylists(Array.from(mergedMap.values()));
      }
    } catch {
      // Retain existing stylists list on failure
    }
  };

  // Fetch appointments from API
  const fetchAppointments = async () => {
    setIsLoading(true);
    try {
      const res = await apiClient<{ success?: boolean; appointments?: SalonAppointment[] }>(
        `/api/salon/appointments?date=${selectedDayIso}`
      );
      if (res && Array.isArray(res.appointments)) {
        setAppointments(res.appointments);
      }
    } catch {
      // Fallback
    } finally {
      setIsLoading(false);
    }
  };

  const handleRefreshAll = async () => {
    await Promise.all([fetchAppointments(), fetchStylists()]);
  };

  useEffect(() => {
    fetchStylists();
    const onStaffUpdated = () => fetchStylists();
    window.addEventListener('salon-staff-updated', onStaffUpdated);
    window.addEventListener('focus', onStaffUpdated);
    return () => {
      window.removeEventListener('salon-staff-updated', onStaffUpdated);
      window.removeEventListener('focus', onStaffUpdated);
    };
  }, []);

  useEffect(() => {
    fetchAppointments();
  }, [selectedDayIso]);

  // Calendar Day Labels (Desktop full vs Mobile compact; Today indicator handled inline only when away from today)
  const dayHeadingLabel = useMemo(() => {
    return currentCalendarDate.toLocaleDateString('en-US', {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
      year: 'numeric'
    });
  }, [currentCalendarDate]);

  // Calendar Week Days
  const weekDays = useMemo(() => {
    const d = new Date(currentCalendarDate);
    const day = d.getDay();
    const diff = d.getDate() - day + (day === 0 ? -6 : 1);
    const monday = new Date(d.setDate(diff));

    const days: Date[] = [];
    for (let i = 0; i < 7; i++) {
      const nextDay = new Date(monday);
      nextDay.setDate(monday.getDate() + i);
      days.push(nextDay);
    }
    return days;
  }, [currentCalendarDate]);

  // Control Stylist live floor status (Available / On Chair / Absent) directly from Schedule
  const handleUpdateStylistStatus = async (
    stylist: SalonStylistConfig,
    newStatus: 'available' | 'in_chair' | 'off_duty'
  ) => {
    setStylists(prev =>
      prev.map(s => (s.name === stylist.name || s.id === stylist.id ? { ...s, status: newStatus } : s))
    );

    const statusLabel = newStatus === 'available' ? 'Available' : newStatus === 'in_chair' ? 'On Chair' : 'Absent';
    showToast(`${stylist.name} marked ${statusLabel}`);

    try {
      await fetch('/api/salon/staff/status', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ staffId: stylist.id, name: stylist.name, status: newStatus })
      });
      if (getStoredTenantId()) {
        await apiClient('/api/salon/staff/status', {
          method: 'PATCH',
          body: JSON.stringify({ staffId: stylist.id, name: stylist.name, status: newStatus })
        }).catch(() => {});
      }
      window.dispatchEvent(new CustomEvent('salon-staff-updated'));
    } catch {
      // Optimistic state kept
    }
  };

  const getPublicBookingUrl = () => {
    const origin = typeof window !== 'undefined' ? window.location.origin : 'http://localhost:3000';
    const slug = tenant?.slug ? `${tenant.slug}-salon` : 'tharo-salon';
    const params = new URLSearchParams();
    if (quickServiceId) {
      const srv = ALL_SALON_SERVICES.find(s => s.id === quickServiceId);
      if (srv) {
        params.set('serviceId', srv.id);
        params.set('service', srv.name);
      }
    }
    if (quickStylistName && quickStylistName !== 'all') {
      params.set('stylist', quickStylistName);
    }
    if (selectedDayIso) {
      params.set('date', selectedDayIso);
    }
    const qs = params.toString();
    return `${origin}/book/${slug}${qs ? `?${qs}` : ''}`;
  };

  const handleSendBookingLink = async () => {
    const bookingUrl = getPublicBookingUrl();
    const cleanedPhone = quickClientPhone.replace(/[^0-9+]/g, '').trim();

    if (!cleanedPhone || cleanedPhone === '+91' || cleanedPhone.length < 8) {
      try {
        await navigator.clipboard.writeText(bookingUrl);
      } catch {}
      showToast('Booking link copied to clipboard! Add phone number to send via WhatsApp.');
      return;
    }

    setIsSendingLink(true);
    try {
      const srv = quickServiceId ? ALL_SALON_SERVICES.find(s => s.id === quickServiceId) : undefined;
      const res = await apiClient<{ success: boolean; bookingUrl?: string; message?: string }>(
        '/api/salon/appointments/send-booking-link',
        {
          method: 'POST',
          body: JSON.stringify({
            clientName: quickClientName.trim() || undefined,
            clientPhone: cleanedPhone,
            salonSlug: tenant?.slug ? `${tenant.slug}-salon` : 'tharo-salon',
            serviceId: srv?.id,
            serviceName: srv?.name,
            stylistName: quickStylistName !== 'all' ? quickStylistName : undefined,
            date: selectedDayIso
          })
        }
      );

      const finalUrl = res?.bookingUrl || bookingUrl;
      try {
        await navigator.clipboard.writeText(finalUrl);
      } catch {}
      showToast(res?.message || `Booking link sent to ${quickClientName.trim() || cleanedPhone} & copied!`);
      setQuickClientName('');
      setQuickClientPhone('+91 ');
      setIsQuickDispatchOpen(false);
    } catch (err: any) {
      showToast(`Could not send WhatsApp link: ${err?.message || 'Error'}`);
    } finally {
      setIsSendingLink(false);
    }
  };

  // Determine Stylists columns to display in Matrix View (from live Staff & Shifts roster)
  const displayedStylists = useMemo(() => {
    if (stylistFilter !== 'all') {
      const single = stylists.find(s => s.name === stylistFilter || s.id === stylistFilter);
      return single ? [single] : stylists;
    }
    if (stylistCluster === 'haircuts') {
      const matched = stylists.filter(s =>
        /(hair|cut|precision|beard|groom|fade|stylist)/i.test(`${s.role} ${s.specialty}`) &&
        !/(color|balayage|keratin|spa|blowout|skin|facial|nail|manicure)/i.test(s.specialty)
      );
      return matched.length > 0 ? matched : stylists;
    }
    if (stylistCluster === 'color_spa') {
      const matched = stylists.filter(s =>
        /(color|balayage|keratin|spa|blowout|highlight)/i.test(`${s.role} ${s.specialty}`)
      );
      return matched.length > 0 ? matched : stylists;
    }
    if (stylistCluster === 'skin_nails') {
      const matched = stylists.filter(s =>
        /(skin|facial|nail|manicure|pedicure|aesthetic|bridal|makeup)/i.test(`${s.role} ${s.specialty}`)
      );
      return matched.length > 0 ? matched : stylists;
    }
    return stylists;
  }, [stylists, stylistCluster, stylistFilter]);

  // Filtered Appointments
  const filteredAppointments = useMemo(() => {
    return appointments.filter(appt => {
      if (searchTerm.trim()) {
        const query = searchTerm.toLowerCase();
        const matchesClient = appt.clientName.toLowerCase().includes(query);
        const matchesPhone = appt.clientPhone.toLowerCase().includes(query);
        const matchesService = appt.serviceName.toLowerCase().includes(query);
        if (!matchesClient && !matchesPhone && !matchesService) return false;
      }

      if (statusFilter !== 'all' && appt.status !== statusFilter) {
        return false;
      }

      if (stylistFilter !== 'all' && appt.stylistName !== stylistFilter) {
        return false;
      }

      if (selectedDateFilter) {
        const aIso = toLocalIsoDate(appt.scheduledTime);
        if (aIso !== selectedDateFilter) return false;
      }

      return true;
    });
  }, [appointments, searchTerm, statusFilter, stylistFilter, selectedDateFilter]);

  const { pagedItems: paginatedAppointments } = useMemo(
    () => paginateSalonItems(filteredAppointments, tablePage, dynamicPageSize),
    [filteredAppointments, tablePage, dynamicPageSize]
  );

  const scheduleFacetCounts = useMemo(() => {
    const statuses: Record<string, number> = {
      all: appointments.length,
      confirmed: 0,
      in_chair: 0,
      completed: 0,
      pending: 0,
      no_show: 0,
      cancelled: 0,
    };
    const byStylist: Record<string, number> = { all: appointments.length };
    appointments.forEach(a => {
      statuses[a.status] = (statuses[a.status] || 0) + 1;
      byStylist[a.stylistName] = (byStylist[a.stylistName] || 0) + 1;
    });
    return { statuses, byStylist };
  }, [appointments]);

  // Base appointments matching search & status (ignoring stylistFilter) for selected day stats & mobile counts (empty on holidays)
  const selectedDayAllStylistAppts = useMemo(() => {
    if (selectedDayHoliday) return [];
    return appointments
      .filter(appt => {
        if (searchTerm.trim()) {
          const query = searchTerm.toLowerCase();
          const matchesClient = appt.clientName.toLowerCase().includes(query);
          const matchesPhone = appt.clientPhone.toLowerCase().includes(query);
          const matchesService = appt.serviceName.toLowerCase().includes(query);
          if (!matchesClient && !matchesPhone && !matchesService) return false;
        }
        if (statusFilter !== 'all' && appt.status !== statusFilter) return false;
        return toLocalIsoDate(appt.scheduledTime) === selectedDayIso;
      })
      .sort((a, b) => new Date(a.scheduledTime).getTime() - new Date(b.scheduledTime).getTime());
  }, [appointments, searchTerm, statusFilter, selectedDayIso, selectedDayHoliday]);

  const selectedDayPulse = useMemo(() => {
    if (selectedDayHoliday) {
      return { total: 0, inChair: 0, confirmed: 0, revenue: 0 };
    }
    const active = selectedDayAllStylistAppts.filter(a => a.status !== 'cancelled');
    const inChair = active.filter(a => a.status === 'in_chair').length;
    const confirmed = active.filter(a => a.status === 'confirmed').length;
    const revenue = active.reduce((sum, a) => sum + (a.price || 0), 0);
    return { total: active.length, inChair, confirmed, revenue };
  }, [selectedDayAllStylistAppts, selectedDayHoliday]);

  // Calendar Month Grid computation (42 cells: 6 weeks x 7 days, Monday start)
  const monthGridDays = useMemo(() => {
    const year = currentCalendarDate.getFullYear();
    const month = currentCalendarDate.getMonth();
    const firstDay = new Date(year, month, 1);

    // Monday start: 0=Mon, 1=Tue, ..., 6=Sun
    const startDayOfWeek = firstDay.getDay();
    const mondayOffset = startDayOfWeek === 0 ? 6 : startDayOfWeek - 1;

    const startDate = new Date(firstDay);
    startDate.setDate(startDate.getDate() - mondayOffset);

    const days = [];
    const totalDays = 42;

    for (let i = 0; i < totalDays; i++) {
      const d = new Date(startDate);
      d.setDate(startDate.getDate() + i);
      const iso = toLocalIsoDate(d);
      const isCurrentMonth = d.getMonth() === month;
      const isToday = iso === todayIso;
      const isSelected = iso === selectedDayIso;
      const cellHoliday = isDateHoliday(iso);

      // Never show customer appointments on a holiday
      const dayAppts = cellHoliday
        ? []
        : filteredAppointments
            .filter(a => toLocalIsoDate(a.scheduledTime) === iso)
            .sort((a, b) => new Date(a.scheduledTime).getTime() - new Date(b.scheduledTime).getTime());

      days.push({
        date: d,
        iso,
        dayNumber: d.getDate(),
        isCurrentMonth,
        isToday,
        isSelected,
        appointments: dayAppts
      });
    }

    return days;
  }, [currentCalendarDate, selectedDayIso, todayIso, filteredAppointments, holidays, weeklyOffDays, holidayExceptions]);

  const monthSummary = useMemo(() => {
    let booked = 0;
    let holidaysCount = 0;
    for (const cell of monthGridDays) {
      if (!cell.isCurrentMonth) continue;
      if (cell.iso >= todayIso && isDateHoliday(cell.iso)) {
        holidaysCount += 1;
      } else {
        booked += cell.appointments.filter(a => a.status !== 'cancelled').length;
      }
    }
    return { booked, holidaysCount };
  }, [monthGridDays, todayIso, holidays, weeklyOffDays, holidayExceptions]);

  const weekSummary = useMemo(() => {
    let booked = 0;
    for (const dayDate of weekDays) {
      const iso = toLocalIsoDate(dayDate);
      if (isDateHoliday(iso)) continue;
      booked += filteredAppointments.filter(
        a => a.status !== 'cancelled' && toLocalIsoDate(a.scheduledTime) === iso
      ).length;
    }
    return { booked };
  }, [weekDays, filteredAppointments, holidays, weeklyOffDays, holidayExceptions]);

  // Selected Day's appointments for Mobile Agenda & Week List (zero appointments on holidays)
  const dayAppointments = useMemo(() => {
    if (selectedDayHoliday) return [];
    return filteredAppointments
      .filter(appt => {
        const apptIso = toLocalIsoDate(appt.scheduledTime);
        if (apptIso !== selectedDayIso) return false;
        if (mobileSelectedStylist !== 'all' && appt.stylistName !== mobileSelectedStylist) return false;
        return true;
      })
      .sort((a, b) => new Date(a.scheduledTime).getTime() - new Date(b.scheduledTime).getTime());
  }, [filteredAppointments, selectedDayIso, mobileSelectedStylist, selectedDayHoliday]);

  const formatTimeDisplay = (dateInput: string | Date) => {
    const d = new Date(dateInput);
    return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  };

  // Neutral card styling (clean, monochrome, professional, zero loud colors)
  const getEventCardStyles = (status: string) => {
    switch (status) {
      case 'completed':
        return 'bg-slate-50/90 dark:bg-slate-900/70 border-l-4 border-l-slate-400 border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100';
      case 'in_chair':
        return 'bg-slate-100/90 dark:bg-slate-800/80 border-l-4 border-l-slate-900 dark:border-l-white border-slate-300 dark:border-slate-700 text-slate-950 dark:text-white';
      case 'confirmed':
        return 'bg-white dark:bg-slate-900 border-l-4 border-l-teal-600 border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100';
      case 'cancelled':
        return 'bg-slate-100 dark:bg-slate-900 border-l-4 border-l-slate-300 border-slate-200 dark:border-slate-800 text-slate-400 line-through';
      default:
        return 'bg-white dark:bg-slate-900 border-l-4 border-l-teal-600 border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100';
    }
  };

  const getStatusBadgeStyles = (status: string) => {
    switch (status) {
      case 'confirmed':
        return 'bg-teal-50 dark:bg-teal-950/50 text-teal-800 dark:text-teal-300 border-teal-200/80 dark:border-teal-800/60';
      case 'in_chair':
        return 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 border-slate-900 dark:border-white';
      case 'completed':
        return 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 border-slate-200 dark:border-slate-700';
      case 'cancelled':
        return 'bg-slate-100 dark:bg-slate-900 text-slate-400 border-slate-200 dark:border-slate-800 line-through';
      default:
        return 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700';
    }
  };

  // CHECK STYLIST AVAILABILITY FOR A GIVEN TIME SLOT
  // Returns isBusy: true if the stylist has an existing appointment overlapping that hour
  const checkSlotBusy = (hour: number, stylistName: string, dateStr: string) => {
    const slotStartMin = hour * 60;
    const slotEndMin = (hour + 1) * 60;

    const overlapping = appointments.find(appt => {
      if (appt.status === 'cancelled') return false;
      if (appt.stylistName !== stylistName) return false;

      const apptIso = toLocalIsoDate(appt.scheduledTime);
      if (apptIso !== dateStr) return false;

      const apptDate = new Date(appt.scheduledTime);
      const apptStartMin = apptDate.getHours() * 60 + apptDate.getMinutes();
      const apptEndMin = apptStartMin + (appt.durationMinutes || 45);

      // Overlap condition
      return slotStartMin < apptEndMin && slotEndMin > apptStartMin;
    });

    return !!overlapping;
  };

  // Open Booking Modal: Pre-fills stylist, selected hour, and optional date override
  const handleOpenBooking = (targetStylistName?: string, hour?: number, targetDateIso?: string) => {
    const hourStr = hour ? `${String(hour).padStart(2, '0')}:00` : '10:00';
    const firstAvailable = stylists.find(s => s.status !== 'off_duty')?.name || stylists[0]?.name || 'Rahul M.';
    const requestedObj = targetStylistName ? stylists.find(s => s.name === targetStylistName) : undefined;
    const targetStylist =
      targetStylistName && requestedObj?.status !== 'off_duty' ? targetStylistName : firstAvailable;

    // Suggest first service matching stylist specialty
    const matchingService = ALL_SALON_SERVICES.find(s => s.recommendedStylist === targetStylist) || ALL_SALON_SERVICES[0];

    setBookingForm({
      clientName: '',
      clientPhone: '+91 ',
      serviceId: matchingService.id,
      serviceName: matchingService.name,
      price: matchingService.price,
      durationMinutes: matchingService.durationMinutes,
      stylistName: targetStylist,
      date: targetDateIso || selectedDayIso,
      timeStr: hourStr,
      notes: ''
    });

    closeAllPanels();
    setIsBookingModalOpen(true);
  };

  // Save New Booking
  const handleSaveBooking = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bookingForm.clientName.trim() || !bookingForm.clientPhone.trim()) return;

    const [hours, minutes] = bookingForm.timeStr.split(':').map(Number);
    const scheduledDateTime = new Date(`${bookingForm.date}T00:00:00`);
    scheduledDateTime.setHours(hours, minutes, 0, 0);

    const tempId = `appt_${Date.now()}`;
    const newAppt: SalonAppointment = {
      _id: tempId,
      tenantId: tenant?.id || 'tharo-demo',
      clientName: bookingForm.clientName,
      clientPhone: bookingForm.clientPhone,
      serviceId: bookingForm.serviceId,
      serviceName: bookingForm.serviceName,
      stylistId: `sty_${Date.now()}`,
      stylistName: bookingForm.stylistName,
      chairNumber: 'Floor Chair',
      scheduledTime: scheduledDateTime.toISOString(),
      durationMinutes: bookingForm.durationMinutes,
      price: bookingForm.price,
      status: 'confirmed',
      notes: bookingForm.notes
    };

    setAppointments(prev => [...prev, newAppt]);
    setIsBookingModalOpen(false);
    showToast(`Booked ${newAppt.serviceName} for ${newAppt.clientName} with ${newAppt.stylistName}!`);

    try {
      const res = await apiClient<{ success?: boolean; appointment?: SalonAppointment }>(
        '/api/salon/appointments',
        {
          method: 'POST',
          body: JSON.stringify(newAppt)
        }
      );
      if (res?.appointment?._id) {
        const persisted = res.appointment;
        setAppointments(prev => prev.map(a => (a._id === tempId ? persisted : a)));
        setSelectedAppointment(prev => (prev?._id === tempId ? persisted : prev));
      }
    } catch {
      // Saved in state
    }
  };

  // Reassign Stylist
  const handleReassignStylist = async (apptId: string, newStylist: string) => {
    if (!newStylist) return;

    setAppointments(prev =>
      prev.map(a =>
        a._id === apptId ? { ...a, stylistName: newStylist } : a
      )
    );

    if (selectedAppointment?._id === apptId) {
      setSelectedAppointment(prev =>
        prev ? { ...prev, stylistName: newStylist } : null
      );
    }

    showToast(`Assigned to ${newStylist}!`);

    try {
      await apiClient(`/api/salon/appointments/${apptId}/status`, {
        method: 'PATCH',
        body: JSON.stringify({
          stylistName: newStylist
        })
      });
    } catch {
      // Updated locally
    }
  };

  // Update Status
  const handleUpdateStatus = async (
    apptId: string,
    newStatus: 'confirmed' | 'in_chair' | 'completed' | 'cancelled'
  ) => {
    const targetAppt = appointments.find(a => a._id === apptId);
    const effectiveStylist =
      selectedAppointment?._id === apptId
        ? assignStylistVal || selectedAppointment.stylistName || 'Rahul M.'
        : targetAppt?.stylistName || 'Rahul M.';

    setAppointments(prev =>
      prev.map(a =>
        a._id === apptId
          ? {
              ...a,
              status: newStatus,
              stylistName: effectiveStylist
            }
          : a
      )
    );

    if (selectedAppointment?._id === apptId) {
      setSelectedAppointment(prev =>
        prev
          ? {
              ...prev,
              status: newStatus,
              stylistName: effectiveStylist
            }
          : null
      );
    }

    showToast(`Status updated to ${newStatus.replace('_', ' ').toUpperCase()}`);

    try {
      await apiClient(`/api/salon/appointments/${apptId}/status`, {
        method: 'PATCH',
        body: JSON.stringify({
          status: newStatus,
          stylistName: effectiveStylist
        })
      });
    } catch {
      // State updated
    }
  };

  // Compact Mobile Appointment Card: minimum critical info by default, full details on click
  const renderMobileAppointmentCard = (a: SalonAppointment, scopeKey: string) => {
    const cardKey = `${scopeKey}:${a._id}`;
    const isExpanded = expandedMobileApptKey === cardKey;

    return (
      <div
        key={a._id}
        onClick={() => setExpandedMobileApptKey(isExpanded ? null : cardKey)}
        className={`px-3 py-2 rounded-xl border text-left shadow-2xs cursor-pointer transition ${getEventCardStyles(a.status)}`}
      >
        {/* Collapsed Compact Header (Minimum Important Info) */}
        <div className="flex items-center justify-between gap-2">
          <span className="font-bold text-[13px] text-slate-900 dark:text-white truncate">
            {a.clientName}
          </span>
          <div className="flex items-center gap-1.5 shrink-0">
            <span className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
              {formatTimeDisplay(a.scheduledTime)}
            </span>
            {isExpanded ? (
              <ChevronUp className="w-3.5 h-3.5 text-slate-400" />
            ) : (
              <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
            )}
          </div>
        </div>

        <div className="flex items-center justify-between gap-2 mt-1 text-[11px]">
          <span className="text-slate-600 dark:text-slate-400 truncate">
            {a.serviceName} · <span className="font-medium text-slate-700 dark:text-slate-300">{a.stylistName}</span>
          </span>
          <span
            className={`px-1.5 py-0.2 rounded-md border text-[9.5px] font-semibold capitalize shrink-0 ${getStatusBadgeStyles(a.status)}`}
          >
            {a.status.replace('_', ' ')}
          </span>
        </div>

        {/* Expanded Full Details (Shown on Click) */}
        {isExpanded && (
          <div className="mt-2.5 pt-2.5 border-t border-slate-200/70 dark:border-slate-800 space-y-2 animate-in fade-in duration-150">
            <div className="flex items-center justify-between text-xs text-slate-700 dark:text-slate-300 font-medium gap-2">
              <span>
                {a.serviceName} ({a.durationMinutes} mins)
              </span>
              <span className="font-mono font-bold text-slate-900 dark:text-white shrink-0">
                ₹{a.price}
              </span>
            </div>

            <div className="flex items-center justify-between text-[11px]">
              <span className="text-slate-500 font-medium">
                Stylist: <strong className="text-slate-800 dark:text-slate-200">{a.stylistName}</strong>
              </span>
              <a
                href={`tel:${a.clientPhone.replace(/\s+/g, '')}`}
                onClick={e => e.stopPropagation()}
                className="font-mono text-slate-600 dark:text-slate-300 hover:underline flex items-center gap-1"
              >
                <Phone className="w-3 h-3 text-slate-400" />
                <span>{new Date(a.scheduledTime).toLocaleDateString([], { day: '2-digit', month: 'short' })} · {a.clientPhone}</span>
              </a>
            </div>

            {a.notes && (
              <p className="text-[11px] text-slate-500 dark:text-slate-400 italic bg-slate-50 dark:bg-slate-900/60 px-2.5 py-1.5 rounded-lg border border-slate-100 dark:border-slate-800">
                "{a.notes}"
              </p>
            )}

            <div
              className="flex items-center justify-between gap-2 pt-1"
              onClick={e => e.stopPropagation()}
            >
              <button
                type="button"
                onClick={() => openDetailsPanel(a)}
                className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 transition"
              >
                Manage / Edit
              </button>

              <div className="flex items-center gap-1.5">
                {onNavigateToChats && (
                  <button
                    type="button"
                    onClick={() => onNavigateToChats(a.clientPhone)}
                    className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 text-xs font-semibold flex items-center gap-1 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
                  >
                    <MessageSquare className="w-3 h-3" />
                    <span>WhatsApp</span>
                  </button>
                )}
                {a.status === 'confirmed' && (
                  <button
                    type="button"
                    onClick={() => handleUpdateStatus(a._id, 'in_chair')}
                    className="px-2.5 py-1 rounded-lg bg-slate-900 text-white dark:bg-white dark:text-slate-900 text-xs font-bold"
                  >
                    In Chair
                  </button>
                )}
                {a.status === 'in_chair' && (
                  <button
                    type="button"
                    onClick={() => handleUpdateStatus(a._id, 'completed')}
                    className="px-2.5 py-1 rounded-lg bg-slate-900 text-white dark:bg-white dark:text-slate-900 text-xs font-bold"
                  >
                    Complete
                  </button>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    );
  };

  // Unified Side Inspector Panel Content (shared by Desktop Right Split Drawer & Mobile Sheet)
  const renderActivePanelContent = () => {
    const headerCloseBtnClass =
      'w-9 h-9 md:w-7 md:h-7 flex items-center justify-center rounded-xl md:rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/10 transition cursor-pointer shrink-0';
    const fieldClass =
      'w-full h-10 md:h-8 px-3 md:px-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-[15px] md:text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-slate-400';
    const selectClass =
      'w-full h-10 md:h-8 px-3 md:px-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-[15px] md:text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-slate-400 cursor-pointer';
    const bookingDateHoliday = isDateHoliday(bookingForm.date);

    if (activeSidePanel === 'dispatch') {
      return (
        <div className="flex flex-col min-h-0 flex-1 overflow-hidden">
          <div
            onPointerDown={(e) => sheetDragControls.start(e)}
            className="px-4 py-2.5 md:py-3 border-b border-slate-200/80 dark:border-white/10 flex items-center justify-between gap-2 shrink-0 touch-none md:touch-auto"
          >
            <div className="min-w-0">
              <h3 className="text-[15px] md:text-sm font-bold text-slate-900 dark:text-white truncate">
                Send Booking Link
              </h3>
              <p className="text-xs md:text-[11px] text-slate-600 dark:text-slate-400 truncate">
                Send live self-booking link to client via WhatsApp
              </p>
            </div>
            <button
              type="button"
              onClick={closeAllPanels}
              aria-label="Close panel"
              className={headerCloseBtnClass}
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="p-3.5 md:p-4 space-y-3 text-xs overflow-y-auto overscroll-contain scrollbar-none flex-1 min-h-0">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
              <div>
                <label className="text-xs md:text-[11px] font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                  Client Name
                </label>
                <input
                  type="text"
                  placeholder="e.g. Priya Sharma"
                  value={quickClientName}
                  onChange={(e) => setQuickClientName(e.target.value)}
                  className={fieldClass}
                />
              </div>
              <div>
                <label className="text-xs md:text-[11px] font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                  WhatsApp Phone
                </label>
                <input
                  type="tel"
                  placeholder="+91 98765 43210"
                  value={quickClientPhone}
                  onChange={(e) => setQuickClientPhone(e.target.value)}
                  className={`${fieldClass} tabular-nums`}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
              <div>
                <label className="text-xs md:text-[11px] font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                  Service (Optional)
                </label>
                <SalonSelect
                  value={quickServiceId}
                  onChange={(e) => setQuickServiceId(e.target.value)}
                  className={selectClass}
                >
                  <option value="">Any Service</option>
                  {ALL_SALON_SERVICES.map(s => (
                    <option key={s.id} value={s.id}>
                      {s.name} (₹{s.price})
                    </option>
                  ))}
                </SalonSelect>
              </div>
              <div>
                <label className="text-xs md:text-[11px] font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                  Stylist (Optional)
                </label>
                <SalonSelect
                  value={quickStylistName}
                  onChange={(e) => setQuickStylistName(e.target.value)}
                  className={selectClass}
                >
                  <option value="all">Client Chooses Stylist</option>
                  {stylists.map(s => (
                    <option key={s.id} value={s.name} disabled={s.status === 'off_duty'}>
                      {s.name}{s.status === 'off_duty' ? ' (Absent)' : ''}
                    </option>
                  ))}
                </SalonSelect>
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs md:text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                  Booking Link Preview
                </label>
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        await navigator.clipboard.writeText(getPublicBookingUrl());
                        showToast('Booking link copied to clipboard!');
                      } catch {}
                    }}
                    className="text-xs md:text-[11px] font-semibold text-slate-700 dark:text-slate-300 hover:underline flex items-center gap-1 cursor-pointer py-1"
                  >
                    <Copy className="w-3.5 h-3.5 md:w-3 md:h-3" />
                    <span>Copy</span>
                  </button>
                  <a
                    href={getPublicBookingUrl()}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-xs md:text-[11px] font-semibold text-teal-700 dark:text-teal-400 hover:underline flex items-center gap-1 py-1"
                  >
                    <ExternalLink className="w-3.5 h-3.5 md:w-3 md:h-3" />
                    <span>Open</span>
                  </a>
                </div>
              </div>
              <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs md:text-[11px] text-slate-600 dark:text-slate-400 break-all select-all">
                {getPublicBookingUrl()}
              </div>
            </div>
          </div>

          <div className="px-4 py-3 border-t border-slate-200/80 dark:border-white/10 flex items-center justify-end gap-2 shrink-0 bg-white/60 dark:bg-transparent">
            <button
              type="button"
              onClick={closeAllPanels}
              className="min-h-[40px] md:min-h-0 px-4 md:px-3.5 py-2 md:py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleSendBookingLink}
              disabled={isSendingLink}
              className="min-h-[40px] md:min-h-0 px-4 py-2 md:py-1.5 rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-700 text-white text-xs font-bold transition flex items-center gap-1.5 shadow-xs disabled:opacity-50 cursor-pointer"
            >
              {isSendingLink ? (
                <RefreshCw className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Send className="w-3.5 h-3.5" />
              )}
              <span>Send Link</span>
            </button>
          </div>
        </div>
      );
    }

    if (activeSidePanel === 'booking') {
      return (
        <form onSubmit={handleSaveBooking} className="flex flex-col min-h-0 flex-1 overflow-hidden">
          <div
            onPointerDown={(e) => sheetDragControls.start(e)}
            className="px-4 py-2.5 md:py-3 border-b border-slate-200/80 dark:border-white/10 flex items-center justify-between gap-2 shrink-0 touch-none md:touch-auto"
          >
            <div className="min-w-0">
              <h3 className="text-[15px] md:text-sm font-bold text-slate-900 dark:text-white truncate">
                Book Appointment
              </h3>
              <p className="text-xs md:text-[11px] text-slate-600 dark:text-slate-400 truncate">
                Select service, stylist, and an available time slot
              </p>
            </div>
            <button
              type="button"
              onClick={closeAllPanels}
              aria-label="Close panel"
              className={headerCloseBtnClass}
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="p-3.5 md:p-4 space-y-2.5 md:space-y-3 text-xs overflow-y-auto overscroll-contain scrollbar-none flex-1 min-h-0">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
              <div>
                <label className="text-xs md:text-[11px] font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                  Client Name *
                </label>
                <input
                  type="text"
                  required
                  placeholder="Priya Sharma"
                  value={bookingForm.clientName}
                  onChange={e => setBookingForm({ ...bookingForm, clientName: e.target.value })}
                  className={fieldClass}
                />
              </div>

              <div>
                <label className="text-xs md:text-[11px] font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                  WhatsApp Phone *
                </label>
                <input
                  type="tel"
                  required
                  placeholder="+91 98765 43210"
                  value={bookingForm.clientPhone}
                  onChange={e => setBookingForm({ ...bookingForm, clientPhone: e.target.value })}
                  className={`${fieldClass} tabular-nums`}
                />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs md:text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                  Services *
                </label>
                <span className="text-[11px] md:text-[10.5px] text-slate-500 dark:text-slate-400">
                  {bookingForm.durationMinutes} mins
                </span>
              </div>
              <SalonSelect
                value={bookingForm.serviceId}
                onChange={e => {
                  const srv = ALL_SALON_SERVICES.find(s => s.id === e.target.value);
                  if (srv) {
                    setBookingForm({
                      ...bookingForm,
                      serviceId: srv.id,
                      serviceName: srv.name,
                      price: srv.price,
                      durationMinutes: srv.durationMinutes,
                      stylistName: srv.recommendedStylist
                    });
                  }
                }}
                className={selectClass}
              >
                {SERVICE_GROUPS.map(group => (
                  <optgroup key={group} label={group} className="font-bold text-slate-700 dark:text-slate-300">
                    {ALL_SALON_SERVICES.filter(s => s.category === group).map(s => (
                      <option key={s.id} value={s.id} className="font-normal text-slate-800 dark:text-slate-200">
                        {s.name} - ₹{s.price} ({s.durationMinutes} mins)
                      </option>
                    ))}
                  </optgroup>
                ))}
              </SalonSelect>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs md:text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                  Stylist *
                </label>
                <span className="text-[11px] md:text-[10.5px] text-slate-500 dark:text-slate-400">
                  Matches specialty
                </span>
              </div>
              <SalonSelect
                value={bookingForm.stylistName}
                onChange={e => setBookingForm({ ...bookingForm, stylistName: e.target.value })}
                className={selectClass}
              >
                {stylists.map(s => (
                  <option key={s.id} value={s.name} disabled={s.status === 'off_duty'}>
                    {s.name} ({s.specialty}){s.status === 'off_duty' ? ' · Absent' : s.status === 'in_chair' ? ' · On Chair' : ''}
                  </option>
                ))}
              </SalonSelect>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs md:text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                  Date *
                </label>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setBookingForm({ ...bookingForm, date: toLocalIsoDate(new Date()) });
                    }}
                    className="px-2.5 py-1 md:px-2 md:py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-[11px] md:text-[10.5px] font-semibold text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                  >
                    Today
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const tmrw = new Date();
                      tmrw.setDate(tmrw.getDate() + 1);
                      setBookingForm({ ...bookingForm, date: toLocalIsoDate(tmrw) });
                    }}
                    className="px-2.5 py-1 md:px-2 md:py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-[11px] md:text-[10.5px] font-semibold text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                  >
                    Tomorrow
                  </button>
                </div>
              </div>
              <input
                type="date"
                required
                value={bookingForm.date}
                onChange={e => setBookingForm({ ...bookingForm, date: e.target.value })}
                className={`${fieldClass} tabular-nums`}
              />
              {bookingDateHoliday && (
                <div className="mt-1.5 px-2.5 py-1.5 rounded-lg bg-amber-50/95 dark:bg-amber-950/60 border border-amber-200/90 dark:border-amber-800/60 text-[11px] font-medium text-amber-950 dark:text-amber-100">
                  {bookingDateHoliday.name} — Salon Closed (Override Booking)
                </div>
              )}
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs md:text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                  Time Slot *
                </label>
                <span className="text-[11px] md:text-[10.5px] text-slate-500 dark:text-slate-400">
                  Busy slots dimmed
                </span>
              </div>

              <div className="grid grid-cols-4 md:grid-cols-5 gap-1.5">
                {OPERATING_HOURS.map(hour => {
                  const timeStr = `${String(hour).padStart(2, '0')}:00`;
                  const isBusy = checkSlotBusy(hour, bookingForm.stylistName, bookingForm.date);
                  const isSelected = bookingForm.timeStr === timeStr;

                  if (isBusy) {
                    return (
                      <div
                        key={hour}
                        title={`${bookingForm.stylistName} is already booked at ${timeStr}`}
                        className="min-h-[36px] md:min-h-0 py-2 md:py-1.5 px-1.5 rounded-lg text-center text-xs md:text-[11px] tabular-nums border border-slate-200/50 dark:border-slate-800/50 bg-slate-100/60 dark:bg-slate-800/30 text-slate-400/70 dark:text-slate-600 line-through select-none cursor-not-allowed flex items-center justify-center"
                      >
                        {timeStr}
                      </div>
                    );
                  }

                  return (
                    <button
                      key={hour}
                      type="button"
                      onClick={() => setBookingForm({ ...bookingForm, timeStr })}
                      className={`min-h-[36px] md:min-h-0 py-2 md:py-1.5 px-1.5 rounded-lg text-center text-xs md:text-[11px] tabular-nums font-semibold transition cursor-pointer border flex items-center justify-center ${
                        isSelected
                          ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900 border-slate-900 dark:border-white shadow-2xs'
                          : 'bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:border-slate-400'
                      }`}
                    >
                      {timeStr}
                    </button>
                  );
                })}
              </div>

              <p className="text-[11px] md:text-[10.5px] text-slate-500 dark:text-slate-400 mt-1.5">
                Selected: <span className="font-semibold text-slate-800 dark:text-slate-200 tabular-nums">{bookingForm.timeStr}</span> · {bookingForm.stylistName} · {bookingForm.date}
              </p>
            </div>

            <div>
              <label className="text-xs md:text-[11px] font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                Styling Notes / Preferences
              </label>
              <input
                type="text"
                placeholder="Notes, formula, scalp sensitivity..."
                value={bookingForm.notes}
                onChange={e => setBookingForm({ ...bookingForm, notes: e.target.value })}
                className={fieldClass}
              />
            </div>
          </div>

          <div className="px-4 py-3 border-t border-slate-200/80 dark:border-white/10 flex items-center justify-between gap-2 shrink-0 bg-white/60 dark:bg-transparent">
            <div className="text-xs">
              <span className="text-slate-500 dark:text-slate-400">Total: </span>
              <span className="font-bold text-slate-900 dark:text-white tabular-nums">
                ₹{bookingForm.price}
              </span>
              <span className="text-slate-500 dark:text-slate-400 text-[10.5px]"> ({bookingForm.durationMinutes}m)</span>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={closeAllPanels}
                className="min-h-[40px] md:min-h-0 px-3.5 py-2 md:py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="min-h-[40px] md:min-h-0 px-4 md:px-3.5 py-2 md:py-1.5 bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-700 text-white rounded-xl text-xs font-bold transition shadow-xs cursor-pointer active:scale-95"
              >
                Confirm
              </button>
            </div>
          </div>
        </form>
      );
    }

    if (activeSidePanel === 'details' && selectedAppointment) {
      const statusDisplay =
        selectedAppointment.status === 'in_chair'
          ? 'In Chair'
          : selectedAppointment.status.charAt(0).toUpperCase() + selectedAppointment.status.slice(1);

      return (
        <div className="flex flex-col min-h-0 flex-1 overflow-hidden">
          <div
            onPointerDown={(e) => sheetDragControls.start(e)}
            className="px-4 py-2.5 md:py-3 border-b border-slate-200/80 dark:border-white/10 flex items-center justify-between gap-2 shrink-0 touch-none md:touch-auto"
          >
            <div className="min-w-0">
              <h3 className="text-[15px] md:text-sm font-bold text-slate-900 dark:text-white truncate">
                {selectedAppointment.clientName}
              </h3>
              <p className="text-xs md:text-[11px] text-slate-600 dark:text-slate-400 truncate">
                Appointment Details ·{' '}
                <span className={selectedAppointment.status === 'in_chair' ? 'salon-active-shimmer-teal font-semibold' : ''}>
                  {statusDisplay}
                </span>
              </p>
            </div>
            <button
              type="button"
              onClick={closeAllPanels}
              aria-label="Close panel"
              className={headerCloseBtnClass}
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="p-3.5 md:p-4 space-y-3 overflow-y-auto overscroll-contain scrollbar-none flex-1 min-h-0">
            <div className="p-3 rounded-xl bg-slate-50/90 dark:bg-slate-900/60 border border-slate-200/70 dark:border-slate-800 space-y-2 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-500 dark:text-slate-400 font-medium">Service</span>
                <span className="font-bold text-slate-900 dark:text-white text-right">{selectedAppointment.serviceName}</span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-500 dark:text-slate-400 font-medium">Stylist</span>
                <span className="font-bold text-slate-900 dark:text-white">{selectedAppointment.stylistName}</span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-500 dark:text-slate-400 font-medium">Scheduled Time</span>
                <span className="font-bold text-slate-900 dark:text-white tabular-nums">
                  {formatTimeDisplay(selectedAppointment.scheduledTime)} ({selectedAppointment.durationMinutes} mins)
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-500 dark:text-slate-400 font-medium">Service Fee</span>
                <span className="font-bold text-slate-900 dark:text-white tabular-nums">₹{selectedAppointment.price}</span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-500 dark:text-slate-400 font-medium">Client Phone</span>
                <a
                  href={`tel:${selectedAppointment.clientPhone}`}
                  className="font-semibold text-teal-700 dark:text-teal-300 hover:underline tabular-nums flex items-center gap-1"
                >
                  <Phone className="w-3 h-3" />
                  <span>{selectedAppointment.clientPhone}</span>
                </a>
              </div>
              {selectedAppointment.notes && (
                <div className="pt-2 border-t border-slate-200/60 dark:border-slate-800">
                  <span className="text-[11px] text-slate-500 dark:text-slate-400 block">Notes</span>
                  <p className="text-slate-700 dark:text-slate-300 text-xs mt-0.5">&ldquo;{selectedAppointment.notes}&rdquo;</p>
                </div>
              )}
            </div>

            <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white/80 dark:bg-slate-900/70 space-y-1.5 text-xs">
              <label className="text-xs md:text-[11px] font-semibold text-slate-700 dark:text-slate-300 block">
                Change Stylist
              </label>
              <div className="flex items-center gap-2">
                <SalonSelect
                  value={assignStylistVal}
                  onChange={e => setAssignStylistVal(e.target.value)}
                  className={`${selectClass} flex-1 min-w-0`}
                >
                  {stylists.map(s => (
                    <option key={s.id} value={s.name}>
                      {s.name} ({s.specialty})
                    </option>
                  ))}
                </SalonSelect>
                {assignStylistVal && assignStylistVal !== selectedAppointment.stylistName && (
                  <button
                    type="button"
                    onClick={() => handleReassignStylist(selectedAppointment._id, assignStylistVal)}
                    className="min-h-[40px] md:min-h-0 px-3.5 md:px-3 py-2 md:py-1.5 rounded-xl bg-slate-900 text-white dark:bg-white dark:text-slate-900 font-bold text-xs cursor-pointer shrink-0"
                  >
                    Update
                  </button>
                )}
              </div>
            </div>

            <div className="space-y-2">
              <span className="text-xs md:text-[11px] font-semibold text-slate-600 dark:text-slate-400 block">
                Appointment Status
              </span>
              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => handleUpdateStatus(selectedAppointment._id, 'confirmed')}
                  className={`min-h-[40px] md:min-h-0 py-2 md:py-1.5 rounded-xl text-xs font-bold border transition cursor-pointer ${
                    selectedAppointment.status === 'confirmed'
                      ? 'bg-teal-700 text-white dark:bg-teal-600 border-teal-700 dark:border-teal-600'
                      : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-teal-700'
                  }`}
                >
                  Confirmed
                </button>

                <button
                  type="button"
                  onClick={() => handleUpdateStatus(selectedAppointment._id, 'in_chair')}
                  className={`min-h-[40px] md:min-h-0 py-2 md:py-1.5 rounded-xl text-xs font-bold border transition cursor-pointer ${
                    selectedAppointment.status === 'in_chair'
                      ? 'bg-teal-700 text-white dark:bg-teal-600 border-teal-700 dark:border-teal-600'
                      : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-teal-700'
                  }`}
                >
                  In Chair
                </button>

                <button
                  type="button"
                  onClick={() => handleUpdateStatus(selectedAppointment._id, 'completed')}
                  className={`min-h-[40px] md:min-h-0 py-2 md:py-1.5 rounded-xl text-xs font-bold border transition cursor-pointer ${
                    selectedAppointment.status === 'completed'
                      ? 'bg-teal-700 text-white dark:bg-teal-600 border-teal-700 dark:border-teal-600'
                      : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-teal-700'
                  }`}
                >
                  Completed
                </button>
              </div>
            </div>
          </div>

          <div className="px-4 py-3 border-t border-slate-200/80 dark:border-white/10 flex items-center justify-between gap-2 shrink-0 bg-white/60 dark:bg-transparent">
            <button
              type="button"
              onClick={() => {
                onNavigateToChats?.(selectedAppointment.clientPhone);
                closeAllPanels();
              }}
              className="min-h-[40px] md:min-h-0 flex items-center gap-1.5 px-3.5 md:px-3 py-2 md:py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold transition cursor-pointer"
            >
              <MessageSquare className="w-3.5 h-3.5" />
              <span>Send WhatsApp</span>
            </button>

            <button
              type="button"
              onClick={closeAllPanels}
              className="min-h-[40px] md:min-h-0 px-4 md:px-3.5 py-2 md:py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
            >
              Close
            </button>
          </div>
        </div>
      );
    }

    if (activeSidePanel === 'holidays') {
      return (
        <div className="flex flex-col min-h-0 flex-1 overflow-hidden">
          <div
            onPointerDown={(e) => sheetDragControls.start(e)}
            className="px-4 py-2.5 md:py-3 border-b border-slate-200/80 dark:border-white/10 flex items-center justify-between gap-2 shrink-0 touch-none md:touch-auto"
          >
            <div className="flex items-center gap-2 min-w-0">
              <CalendarOff className="w-4 h-4 text-teal-700 dark:text-teal-300 shrink-0" />
              <h3 className="text-[15px] md:text-sm font-bold text-slate-900 dark:text-white truncate">
                Working Days & Holidays
              </h3>
            </div>
            <button
              type="button"
              onClick={closeAllPanels}
              aria-label="Close panel"
              className={headerCloseBtnClass}
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="overflow-y-auto overscroll-contain scrollbar-none flex-1 min-h-0 divide-y divide-slate-100 dark:divide-white/10">
            {/* Section 1: Weekly Recurring Off Days */}
            <div className="p-3.5 md:p-4 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-900 dark:text-white">
                  Weekly Closed Days
                </span>
                <span className="text-[11px] text-slate-500 dark:text-slate-400">
                  Regular weekly closure
                </span>
              </div>
              <p className="text-[11px] text-slate-600 dark:text-slate-400">
                Tap any day to toggle regular closure (e.g. closed Mondays)
              </p>
              <div className="grid grid-cols-7 gap-1 pt-0.5">
                {[
                  { id: 1, label: 'Mon' },
                  { id: 2, label: 'Tue' },
                  { id: 3, label: 'Wed' },
                  { id: 4, label: 'Thu' },
                  { id: 5, label: 'Fri' },
                  { id: 6, label: 'Sat' },
                  { id: 0, label: 'Sun' }
                ].map(d => {
                  const isActive = weeklyOffDays.includes(d.id);
                  return (
                    <button
                      key={d.id}
                      type="button"
                      onClick={() => handleToggleWeeklyOff(d.id)}
                      className={`h-12 rounded-xl md:rounded-lg text-xs font-semibold transition cursor-pointer flex flex-col items-center justify-center border ${
                        isActive
                          ? 'bg-slate-900 text-white border-slate-900 dark:bg-white dark:text-slate-900 dark:border-white shadow-2xs'
                          : 'bg-slate-50 dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200/80 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800'
                      }`}
                    >
                      <span className="font-bold">{d.label}</span>
                      <span className="text-[9px] leading-none mt-1 opacity-80">
                        {isActive ? 'Closed' : 'Open'}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Section 2: Add Custom Holiday Date */}
            <form onSubmit={handleAddCustomHoliday} className="p-3.5 md:p-4 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-900 dark:text-white">
                  Add Specific Holiday Date
                </span>
                <span className="text-[11px] text-slate-500 dark:text-slate-400">
                  Single date closure
                </span>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-xs">
                <div>
                  <input
                    type="date"
                    value={newHolidayDate}
                    onChange={e => setNewHolidayDate(e.target.value)}
                    className={`${fieldClass} bg-slate-50 dark:bg-slate-900 tabular-nums`}
                    required
                  />
                </div>
                <div>
                  <input
                    type="text"
                    placeholder="Holiday name (e.g. Diwali)"
                    value={newHolidayName}
                    onChange={e => setNewHolidayName(e.target.value)}
                    className={`${fieldClass} bg-slate-50 dark:bg-slate-900`}
                  />
                </div>
              </div>
              <div className="flex justify-end pt-0.5">
                <button
                  type="submit"
                  className="min-h-[38px] md:min-h-0 md:h-8 px-3.5 md:px-3 rounded-xl md:rounded-lg bg-teal-700 hover:bg-teal-800 text-white dark:bg-teal-600 dark:hover:bg-teal-700 text-xs font-semibold transition cursor-pointer flex items-center gap-1.5 shadow-2xs"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Holiday</span>
                </button>
              </div>
            </form>

            {/* Section 3: List of Configured Specific Holidays */}
            <div className="p-3.5 md:p-4 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-900 dark:text-white">
                  Configured Holidays ({holidays.length})
                </span>
                <span className="text-[10.5px] text-slate-500 dark:text-slate-400">
                  Upcoming dates show cross lines
                </span>
              </div>

              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {holidays.length === 0 ? (
                  <div className="py-4 text-center text-xs text-slate-400">
                    No custom holidays added
                  </div>
                ) : (
                  holidays.map(h => (
                    <div
                      key={h.date}
                      className="py-2 flex items-center justify-between text-xs gap-2"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="text-xs md:text-[11px] font-semibold text-slate-600 dark:text-slate-400 tabular-nums shrink-0">
                          {h.date}
                        </span>
                        <span className="font-medium text-slate-900 dark:text-white truncate">
                          {h.name}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleDeleteHoliday(h.date)}
                        className="w-8 h-8 md:w-7 md:h-7 flex items-center justify-center rounded-lg text-slate-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-950/40 transition cursor-pointer shrink-0"
                        title={`Delete holiday ${h.name}`}
                        aria-label={`Delete holiday ${h.name}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>

          <div className="px-4 py-3 border-t border-slate-200/80 dark:border-white/10 flex items-center justify-end shrink-0 bg-white/60 dark:bg-transparent">
            <button
              type="button"
              onClick={closeAllPanels}
              className="min-h-[40px] md:min-h-0 px-5 md:px-4 py-2 md:py-1.5 rounded-xl md:rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-semibold transition cursor-pointer shadow-2xs"
            >
              Done
            </button>
          </div>
        </div>
      );
    }

    return null;
  };

  return (
    <MotionConfig reducedMotion="user">
      <div className="animate-in fade-in duration-200 lg:flex-1 lg:h-full lg:min-h-0 lg:flex lg:flex-col lg:overflow-hidden">
        {/* ── TOAST NOTIFICATION ── */}
        {toastMessage && (
          <div className="fixed top-4 right-4 z-50 px-4 py-2.5 rounded-xl bg-slate-900 text-white text-xs font-semibold shadow-lg flex items-center gap-2 border border-slate-700 animate-in fade-in slide-in-from-top-2 duration-200">
            <CheckCircle2 className="w-4 h-4 text-emerald-400" />
            <span>{toastMessage}</span>
          </div>
        )}

        {/* ── SPLIT WORKSPACE: ADAPTIVE LEFT FILTERS DRAWER + CALENDAR/TABLE + RIGHT INSPECTOR DRAWER ── */}
        <div className="relative flex items-start lg:items-stretch lg:flex-1 lg:min-h-0 lg:overflow-hidden w-full min-w-0">
          <SalonAdaptiveFilterDrawer
            mode={filterController.mode}
            isDockedOpen={filterController.isDockedOpen}
            isOverlayOpen={filterController.isOverlayOpen}
            onCloseOverlay={filterController.closeOverlay}
            ariaLabel="Schedule Filters and Operations"
          >
            <div className="flex flex-col h-full min-h-0 overflow-hidden">
                  {/* Pinned Header + Primary Action + Search */}
                  <div className="p-3 pb-2.5 space-y-2.5 shrink-0">
                    <div className="flex items-center justify-between gap-2 px-0.5">
                      <h3 className="text-[13.5px] font-semibold tracking-tight text-slate-900 dark:text-white truncate">
                        Filters &amp; Operations
                      </h3>
                      <div className="flex items-center gap-1 shrink-0">
                        {(activeScheduleFilterCount > 0 || searchTerm.trim() !== '') && (
                          <button
                            type="button"
                            onClick={handleResetScheduleFilters}
                            className="text-[11px] font-medium text-teal-700 dark:text-teal-400 hover:underline px-1.5 py-0.5 rounded-lg cursor-pointer"
                          >
                            Reset
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={handleCloseScheduleDrawer}
                          title="Close Filters Sidebar"
                          aria-label="Close Filters Sidebar"
                          className="w-7 h-7 rounded-xl inline-flex items-center justify-center text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-white hover:bg-white/70 dark:hover:bg-white/[0.08] transition cursor-pointer"
                        >
                          <PanelLeftClose className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleOpenBooking()}
                      className="w-full h-9 px-3.5 rounded-xl bg-[#0f766e] hover:bg-[#0d655e] dark:bg-teal-600 dark:hover:bg-teal-700 text-white text-[12.5px] font-semibold shadow-xs flex items-center justify-center gap-1.5 transition cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5 shrink-0" />
                      <span>Book Appointment</span>
                    </button>

                    <SalonToolbarSearch
                      value={searchTerm}
                      onChange={setSearchTerm}
                      placeholder="Search client, phone, service..."
                      enableSlashShortcut={filterController.isFilterVisible && filterController.mode !== 'mobile'}
                      className="w-full"
                    />
                  </div>

                  {/* Scrollable Disclosure Sections (all ON by default) */}
                  <div className="px-3 pt-1 pb-3 space-y-2.5 min-h-0 overflow-y-auto overscroll-contain scrollbar-none">
                    {calendarScale === 'day' && (
                      <SalonFilterDisclosureSection
                        title="Stylist Teams"
                        summary={!openFilterSections.cluster && stylistCluster !== 'all' ? (stylistCluster === 'haircuts' ? 'Haircuts' : stylistCluster === 'color_spa' ? 'Color & Spa' : 'Skin & Nails') : undefined}
                        isOpen={openFilterSections.cluster}
                        onToggle={() => setOpenFilterSections(prev => ({ ...prev, cluster: !prev.cluster }))}
                      >
                        <div className="space-y-0.5">
                          {([
                            { value: 'all', label: `All Teams (${stylists.length})` },
                            { value: 'haircuts', label: 'Haircuts & Styling' },
                            { value: 'color_spa', label: 'Color & Hair Spa' },
                            { value: 'skin_nails', label: 'Skin & Nails' },
                          ] as const).map(item => {
                            const active = stylistCluster === item.value && stylistFilter === 'all';
                            return (
                              <button
                                key={item.value}
                                type="button"
                                onClick={() => {
                                  setStylistCluster(item.value);
                                  setStylistFilter('all');
                                }}
                                className={`w-full min-h-[30px] px-2.5 py-1.5 rounded-xl flex items-center justify-between text-left text-[12.5px] transition cursor-pointer ${
                                  active
                                    ? 'bg-white/88 dark:bg-white/[0.11] text-[#0f766e] dark:text-teal-300 font-semibold shadow-[0_1px_3px_rgba(15,23,42,0.06),inset_0_1px_0_rgba(255,255,255,0.95)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.14)]'
                                    : 'text-slate-700 dark:text-slate-300 hover:bg-white/55 dark:hover:bg-white/[0.06]'
                                }`}
                              >
                                <span className="truncate">{item.label}</span>
                              </button>
                            );
                          })}
                        </div>
                      </SalonFilterDisclosureSection>
                    )}

                    <SalonFilterDisclosureSection
                      title="Stylist"
                      summary={!openFilterSections.stylist && stylistFilter !== 'all' ? stylistFilter : undefined}
                      isOpen={openFilterSections.stylist}
                      onToggle={() => setOpenFilterSections(prev => ({ ...prev, stylist: !prev.stylist }))}
                    >
                      <div className="space-y-0.5">
                        <button
                          type="button"
                          onClick={() => {
                            setStylistFilter('all');
                            setMobileSelectedStylist('all');
                          }}
                          className={`w-full min-h-[30px] px-2.5 py-1.5 rounded-xl flex items-center justify-between text-left text-[12.5px] transition cursor-pointer ${
                            stylistFilter === 'all'
                              ? 'bg-white/88 dark:bg-white/[0.11] text-[#0f766e] dark:text-teal-300 font-semibold shadow-[0_1px_3px_rgba(15,23,42,0.06),inset_0_1px_0_rgba(255,255,255,0.95)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.14)]'
                              : 'text-slate-700 dark:text-slate-300 hover:bg-white/55 dark:hover:bg-white/[0.06]'
                          }`}
                        >
                          <span className="truncate">All Stylists</span>
                          <span className="text-[11px] tabular-nums opacity-70">{scheduleFacetCounts.byStylist.all}</span>
                        </button>
                        {stylists.map(s => {
                          const active = stylistFilter === s.name;
                          return (
                            <button
                              key={s.id}
                              type="button"
                              onClick={() => {
                                setStylistFilter(active ? 'all' : s.name);
                                setMobileSelectedStylist(active ? 'all' : s.name);
                              }}
                              className={`w-full min-h-[30px] px-2.5 py-1.5 rounded-xl flex items-center justify-between gap-2 text-left text-[12.5px] transition cursor-pointer ${
                                active
                                  ? 'bg-white/88 dark:bg-white/[0.11] text-[#0f766e] dark:text-teal-300 font-semibold shadow-[0_1px_3px_rgba(15,23,42,0.06),inset_0_1px_0_rgba(255,255,255,0.95)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.14)]'
                                  : 'text-slate-700 dark:text-slate-300 hover:bg-white/55 dark:hover:bg-white/[0.06]'
                              }`}
                            >
                              <span className="truncate">{s.name}</span>
                              <span className="text-[11px] tabular-nums opacity-70 shrink-0">
                                {scheduleFacetCounts.byStylist[s.name] || 0}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </SalonFilterDisclosureSection>

                    <SalonFilterDisclosureSection
                      title="Appointment Status"
                      summary={!openFilterSections.status && statusFilter !== 'all' ? (statusFilter === 'in_chair' ? 'In Chair' : statusFilter === 'no_show' ? 'No Show' : statusFilter.charAt(0).toUpperCase() + statusFilter.slice(1)) : undefined}
                      isOpen={openFilterSections.status}
                      onToggle={() => setOpenFilterSections(prev => ({ ...prev, status: !prev.status }))}
                    >
                      <div className="space-y-0.5">
                        {[
                          { value: 'all', label: 'All Statuses', count: scheduleFacetCounts.statuses.all },
                          { value: 'confirmed', label: 'Confirmed', count: scheduleFacetCounts.statuses.confirmed },
                          { value: 'in_chair', label: 'In Chair', count: scheduleFacetCounts.statuses.in_chair },
                          { value: 'completed', label: 'Completed', count: scheduleFacetCounts.statuses.completed },
                          { value: 'pending', label: 'Pending', count: scheduleFacetCounts.statuses.pending },
                          { value: 'no_show', label: 'No Show', count: scheduleFacetCounts.statuses.no_show },
                          { value: 'cancelled', label: 'Cancelled', count: scheduleFacetCounts.statuses.cancelled },
                        ].map(item => {
                          const active = statusFilter === item.value;
                          return (
                            <button
                              key={item.value}
                              type="button"
                              onClick={() => setStatusFilter(item.value)}
                              className={`w-full min-h-[30px] px-2.5 py-1.5 rounded-xl flex items-center justify-between text-left text-[12.5px] transition cursor-pointer ${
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

                    {viewMode === 'table' && (
                      <SalonFilterDisclosureSection
                        title="Filter Date"
                        summary={!openFilterSections.date && selectedDateFilter ? selectedDateFilter : undefined}
                        isOpen={openFilterSections.date}
                        onToggle={() => setOpenFilterSections(prev => ({ ...prev, date: !prev.date }))}
                      >
                        <div className="space-y-1.5">
                          <SalonDatePicker
                            value={selectedDateFilter}
                            onChange={e => setSelectedDateFilter(e.target.value)}
                            align="left"
                            className="w-full h-8 px-2.5 text-xs bg-white/85 dark:bg-white/[0.06] border border-slate-200/80 dark:border-white/10 rounded-xl text-slate-900 dark:text-white tabular-nums cursor-pointer"
                          />
                          {selectedDateFilter && (
                            <button
                              type="button"
                              onClick={() => setSelectedDateFilter('')}
                              className="text-[11px] font-medium text-teal-700 dark:text-teal-400 hover:underline px-1 cursor-pointer"
                            >
                              Clear date filter
                            </button>
                          )}
                        </div>
                      </SalonFilterDisclosureSection>
                    )}

                    <SalonFilterDisclosureSection
                      title="Quick Operations"
                      isOpen={openFilterSections.operations}
                      onToggle={() => setOpenFilterSections(prev => ({ ...prev, operations: !prev.operations }))}
                    >
                      <div className="space-y-1.5">
                        <button
                          type="button"
                          onClick={openDispatchPanel}
                          className="w-full min-h-[32px] px-2.5 py-1.5 rounded-xl bg-white/75 dark:bg-white/[0.06] hover:bg-white dark:hover:bg-white/[0.1] border border-slate-200/70 dark:border-white/10 text-slate-700 dark:text-slate-200 text-xs font-medium flex items-center gap-2 transition cursor-pointer"
                        >
                          <Send className="w-3.5 h-3.5 text-teal-700 dark:text-teal-400 shrink-0" />
                          <span>Send Booking Link</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => openHolidayPanel()}
                          className="w-full min-h-[32px] px-2.5 py-1.5 rounded-xl bg-white/75 dark:bg-white/[0.06] hover:bg-white dark:hover:bg-white/[0.1] border border-slate-200/70 dark:border-white/10 text-slate-700 dark:text-slate-200 text-xs font-medium flex items-center gap-2 transition cursor-pointer"
                        >
                          <CalendarOff className="w-3.5 h-3.5 text-teal-700 dark:text-teal-400 shrink-0" />
                          <span>Holidays &amp; Off-Days</span>
                        </button>
                      </div>
                    </SalonFilterDisclosureSection>
                  </div>
            </div>
          </SalonAdaptiveFilterDrawer>

          <div className="flex-1 min-w-0 w-full @container space-y-3 sm:space-y-4 lg:space-y-0 lg:flex lg:flex-col lg:min-h-0 lg:overflow-hidden lg:gap-3">
            {/* ── PRIMARY HEADER BAR (Pinned above calendar/table on desktop) ── */}
      <div className="p-3 sm:px-4 sm:py-2.5 rounded-2xl bg-white dark:bg-[#0f172a] border border-slate-200/80 dark:border-slate-800 shadow-2xs space-y-2 shrink-0">
        {/* Top Row: Title + Compact Floor Count + Primary Actions */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 min-w-0">
            <SalonFiltersToggleButton
              isOpen={filterController.isFilterVisible}
              onClick={filterController.toggleFilters}
              activeCount={activeScheduleFilterCount}
            />
            <h1 className="text-[15px] sm:text-base font-bold text-slate-900 dark:text-white leading-tight truncate">
              Salon Schedule
            </h1>
            <div className="flex items-center gap-1.5 text-[11px]">
              {viewMode === 'table' ? (
                <span className="text-slate-600 dark:text-slate-400 font-medium">
                  {filteredAppointments.length} Appointments
                </span>
              ) : calendarScale === 'month' ? (
                <>
                  <span className="text-slate-600 dark:text-slate-400 font-medium">
                    {monthSummary.booked} Booked in {currentCalendarDate.toLocaleDateString('en-US', { month: 'short' })}
                  </span>
                  {monthSummary.holidaysCount > 0 && (
                    <span className="text-slate-500 dark:text-slate-400 font-medium">
                      · {monthSummary.holidaysCount} Off
                    </span>
                  )}
                </>
              ) : calendarScale === 'week' ? (
                <span className="text-slate-600 dark:text-slate-400 font-medium">
                  {weekSummary.booked} Booked this week
                </span>
              ) : selectedDayHoliday ? (
                <span className="text-slate-600 dark:text-slate-400 font-semibold">
                  Holiday: {selectedDayHoliday.name}
                </span>
              ) : (
                <>
                  <span className="text-slate-600 dark:text-slate-400 font-medium">
                    {selectedDayPulse.total} Booked
                  </span>
                  {selectedDayPulse.inChair > 0 && (
                    <span className="text-teal-700 dark:text-teal-300 font-bold">
                      · <span className="salon-active-shimmer-teal">{selectedDayPulse.inChair} Active</span>
                    </span>
                  )}
                </>
              )}
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {/* View Mode Toggle: Desktop compact icon switcher */}
            <SalonSegmentedControl
              layoutId="salon-schedule-view-mode-desktop"
              ariaLabel="Schedule view mode"
              equalWidth={false}
              className="hidden sm:inline-flex w-fit self-start shrink-0"
              buttonClassName="w-8 px-0"
              value={viewMode}
              onChange={setViewMode}
              options={[
                {
                  value: 'table',
                  title: 'Table View',
                  ariaLabel: 'Table View',
                  label: <TableIcon className="w-3.5 h-3.5 shrink-0" />,
                },
                {
                  value: 'calendar',
                  title: 'Calendar View',
                  ariaLabel: 'Calendar View',
                  label: <CalendarIcon className="w-3.5 h-3.5 shrink-0" />,
                },
              ]}
            />

            {viewMode === 'table' && (
              <SalonToolbarIconButton
                icon={
                  <RefreshCw
                    className={`w-4 h-4 shrink-0 ${isLoading ? 'animate-spin text-teal-700 dark:text-teal-400' : ''}`}
                  />
                }
                label="Refresh"
                title="Refresh Schedule & Staff"
                onClick={handleRefreshAll}
                className="hidden sm:inline-flex"
              />
            )}

            {/* Primary Action Button: + Booking (toggles open/close; icon-only when side panel is open or container is narrow) */}
            <button
              type="button"
              onClick={() => (activeSidePanel === 'booking' ? closeAllPanels() : handleOpenBooking())}
              title={activeSidePanel === 'booking' ? 'Close Book Appointment' : 'Book Appointment'}
              aria-label={activeSidePanel === 'booking' ? 'Close Book Appointment' : 'Book Appointment'}
              className={`flex items-center justify-center gap-1.5 h-8 bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-700 text-white rounded-xl text-xs font-bold transition shadow-xs cursor-pointer shrink-0 active:scale-95 ${
                isAnyPanelOpen
                  ? 'w-8 sm:w-8 px-0'
                  : 'px-3 sm:w-8 sm:px-0 @[560px]:w-auto @[560px]:px-3.5'
              } ${
                activeSidePanel === 'booking' ? 'ring-2 ring-teal-500/40 ring-offset-1 dark:ring-offset-slate-900' : ''
              }`}
            >
              <Plus className="w-3.5 h-3.5" />
              {!isAnyPanelOpen && (
                <>
                  <span className="sm:hidden">Book</span>
                  <span className="hidden @[560px]:inline">Book Appointment</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* Mobile Row 2: [Table | Calendar] + Utility Icons (Filter shown in Calendar mode only) */}
        <div className="flex sm:hidden items-center justify-between gap-2">
          <SalonSegmentedControl
            layoutId="salon-schedule-view-mode-mobile"
            ariaLabel="Schedule view mode"
            className="flex-1 max-w-[200px]"
            value={viewMode}
            onChange={setViewMode}
            options={[
              {
                value: 'table',
                label: (
                  <>
                    <TableIcon className="w-3.5 h-3.5 shrink-0" />
                    <span>Table</span>
                  </>
                ),
              },
              {
                value: 'calendar',
                label: (
                  <>
                    <CalendarIcon className="w-3.5 h-3.5 shrink-0" />
                    <span>Calendar</span>
                  </>
                ),
              },
            ]}
          />

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={openDispatchPanel}
              className={`h-8 w-8 flex items-center justify-center rounded-xl border transition shadow-2xs ${
                activeSidePanel === 'dispatch'
                  ? 'bg-teal-700 text-white border-teal-700 dark:bg-teal-600 dark:border-teal-600'
                  : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200'
              }`}
              title="Send booking link"
              aria-label="Send booking link"
            >
              <Send className="w-3.5 h-3.5" />
            </button>
            {viewMode === 'calendar' && (
              <>
                <button
                  type="button"
                  onClick={() => setIsSearchOpen(!isSearchOpen)}
                  className={`h-8 w-8 flex items-center justify-center rounded-xl border transition shadow-2xs ${
                    isSearchOpen || searchTerm
                      ? 'bg-teal-700 text-white dark:bg-teal-600 dark:text-white border-teal-700 dark:border-teal-600 font-bold'
                      : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300'
                  }`}
                  title="Search appointments"
                  aria-label="Search appointments"
                >
                  <Search className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => openHolidayPanel(selectedDayIso)}
                  className={`h-8 w-8 flex items-center justify-center rounded-xl border transition shadow-2xs ${
                    activeSidePanel === 'holidays'
                      ? 'bg-teal-700 text-white border-teal-700 dark:bg-teal-600 dark:border-teal-600'
                      : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300'
                  }`}
                  title="Configure Holidays & Off-Days"
                  aria-label="Configure Holidays & Off-Days"
                >
                  <CalendarOff className={`w-3.5 h-3.5 ${activeSidePanel === 'holidays' ? 'text-white' : 'text-teal-700 dark:text-teal-300'}`} />
                </button>
              </>
            )}
            <button
              type="button"
              onClick={handleRefreshAll}
              className="h-8 w-8 flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 transition shadow-2xs"
              title="Refresh Schedule & Staff"
              aria-label="Refresh Schedule & Staff"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>

        {/* ── SECONDARY TOOLBAR BAR (Calendar Mode Only — Date Stepper now unified in Top Header) ── */}
        {viewMode === 'calendar' && (
          <div className="flex flex-wrap items-center justify-between gap-1.5 pt-2 border-t border-slate-100 dark:border-slate-800/80 min-w-0">
            {/* Left: [Day|Week|Month] Scale Switcher + Optional Day Holiday Active Pill */}
            <div className="flex items-center gap-1.5 min-w-0 shrink-0">
              <SalonSegmentedControl
                layoutId="salon-schedule-calendar-scale"
                ariaLabel="Calendar scale"
                className="w-fit self-start max-w-full shrink-0"
                buttonClassName="px-2.5 @[620px]:px-3"
                value={calendarScale}
                onChange={setCalendarScale}
                options={[
                  { value: 'day', label: 'Day' },
                  { value: 'week', label: 'Week' },
                  { value: 'month', label: 'Month' },
                ]}
              />

              {calendarScale === 'day' && selectedDayHoliday && (
                <div className="hidden sm:flex items-center gap-1 px-2 h-8 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-200 shadow-2xs shrink-0">
                  <CalendarOff className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400 shrink-0" />
                  <span className="hidden @[620px]:inline truncate max-w-[120px]">{selectedDayHoliday.name}</span>
                  <button
                    type="button"
                    onClick={() => handleToggleDateHoliday(selectedDayIso)}
                    className="ml-0.5 p-0.5 rounded-md hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
                    title={`Unmark Holiday: ${selectedDayHoliday.name} (Open Today)`}
                    aria-label={`Unmark Holiday: ${selectedDayHoliday.name}`}
                  >
                    <X className="w-3 h-3" />
                  </button>
                </div>
              )}
            </div>

            {/* Right: Send Link / Search / Holidays (hidden when docked left rail is visible) + Refresh */}
            <div className="flex items-center justify-end gap-1 shrink-0 flex-wrap min-w-0">

              {/* Desktop Utility Buttons: Borderless Icon Actions with Hover Labels */}
              <div className="hidden sm:flex items-center gap-1">
                {!filterController.isInlineDocked && (
                  <>
                    <SalonToolbarIconButton
                      icon={<Send className="w-4 h-4 shrink-0" />}
                      label="Send Link"
                      title={
                        activeSidePanel === 'dispatch'
                          ? 'Close Send Booking Link'
                          : 'Send self-booking link via WhatsApp'
                      }
                      onClick={openDispatchPanel}
                      isActive={activeSidePanel === 'dispatch'}
                    />
                    <SalonToolbarIconButton
                      icon={<Search className="w-4 h-4 shrink-0" />}
                      label="Search"
                      title="Search appointments"
                      onClick={() => setIsSearchOpen(!isSearchOpen)}
                      isActive={Boolean(isSearchOpen || searchTerm)}
                    />
                    <SalonToolbarIconButton
                      icon={<CalendarOff className="w-4 h-4 shrink-0" />}
                      label="Holidays"
                      title={
                        activeSidePanel === 'holidays'
                          ? 'Close Holidays & Off-Days'
                          : 'Configure Salon Holidays & Off-Days'
                      }
                      onClick={() => openHolidayPanel(selectedDayIso)}
                      isActive={activeSidePanel === 'holidays'}
                    />
                  </>
                )}
                <SalonToolbarIconButton
                  icon={
                    <RefreshCw
                      className={`w-4 h-4 shrink-0 ${isLoading ? 'animate-spin text-teal-700 dark:text-teal-400' : ''}`}
                    />
                  }
                  label="Refresh"
                  title="Refresh Schedule & Staff"
                  onClick={handleRefreshAll}
                />
              </div>
            </div>
          </div>
        )}

        {/* ── DEDICATED SEARCH BAR (Fallback when drawer isn't docked inline) ── */}
        {viewMode === 'calendar' && !filterController.isInlineDocked && isSearchOpen && (
          <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center gap-2 animate-in fade-in duration-150">
            <div className="relative flex-1">
              <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                autoFocus
                placeholder="Search client name, phone, or service..."
                value={searchTerm}
                onChange={e => setSearchTerm(e.target.value)}
                className="w-full h-8 pl-8 pr-8 text-xs bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none"
              />
              {searchTerm && (
                <button
                  type="button"
                  onClick={() => setSearchTerm('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
                  title="Clear search"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      {/* ── WORKSPACE VIEW 1: CALENDAR VIEW ── */}
      {viewMode === 'calendar' && (
        <div className="bg-white dark:bg-[#0f172a] rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-2xs overflow-hidden w-full min-w-0 lg:flex-1 lg:min-h-0 lg:flex lg:flex-col">
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={calendarScale}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.12 }}
              className="lg:flex-1 lg:min-h-0 flex flex-col w-full min-w-0"
            >
          {/* SCALE 1: DAY VIEW */}
          {calendarScale === 'day' && (
            <>
              {/* 1A. DESKTOP DAY VIEW (Stylist Matrix Columns with Sticky Headers & Clean Empty Slots) */}
              <div className="hidden md:flex flex-col overflow-auto max-h-[72vh] lg:max-h-none lg:flex-1 lg:min-h-0 scrollbar-none w-full min-w-0">
                {/* Desktop Holiday Alert Banner */}
                {selectedDayHoliday && selectedDayIso >= todayIso && (
                  <div className="m-3 p-3 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/95 dark:bg-slate-900/90 flex flex-wrap items-center justify-between gap-3 shadow-2xs">
                    <div className="flex items-center gap-2.5">
                      <div className="w-8 h-8 rounded-xl bg-slate-200/80 dark:bg-slate-800 flex items-center justify-center text-slate-700 dark:text-slate-300 shrink-0">
                        <CalendarOff className="w-4 h-4 text-slate-500 dark:text-slate-400" />
                      </div>
                      <div>
                        <span className="font-bold text-xs text-slate-900 dark:text-white block">
                          Salon Holiday — {selectedDayHoliday.name}
                        </span>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                          Scheduled closure. Regular appointments are paused for this date.
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleToggleDateHoliday(selectedDayIso)}
                        className="px-2.5 py-1 text-xs font-semibold rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
                      >
                        Unmark / Open Today
                      </button>
                      <button
                        type="button"
                        onClick={() => handleOpenBooking(undefined, undefined, selectedDayIso)}
                        className="px-2.5 py-1 text-xs font-bold rounded-xl bg-teal-700 hover:bg-teal-800 text-white dark:bg-teal-600 transition cursor-pointer"
                      >
                        + Book Override
                      </button>
                    </div>
                  </div>
                )}

                {/* Stylists Header Row (Sticky Top Functional Layer — Regular Liquid Glass) */}
                <div
                  className="sticky top-0 z-20 border-b border-slate-200/80 dark:border-slate-800 bg-white/85 dark:bg-slate-900/85 backdrop-blur-md shrink-0 select-none shadow-2xs grid"
                  style={{
                    gridTemplateColumns: `68px repeat(${displayedStylists.length}, minmax(${isAnyPanelOpen ? '155px' : '185px'}, 1fr))`
                  }}
                >
                  <div className="sticky left-0 z-30 bg-white/90 dark:bg-slate-900/90 backdrop-blur-md p-3 text-[11px] font-semibold text-slate-700 dark:text-slate-200 border-r border-slate-200/80 dark:border-slate-800 flex items-center justify-center">
                    IST
                  </div>

                  {displayedStylists.map(stylist => {
                    const stylistApptsCount = selectedDayHoliday
                      ? 0
                      : filteredAppointments.filter(a => {
                          const aIso = toLocalIsoDate(a.scheduledTime);
                          return aIso === selectedDayIso && a.stylistName === stylist.name;
                        }).length;
                    const effectiveStatus = selectedDayHoliday ? 'off_duty' : (stylist.status || 'available');

                    return (
                      <div
                        key={stylist.id}
                        className="p-2 text-center border-r border-slate-200/80 dark:border-slate-800 last:border-r-0 flex flex-col items-center justify-center gap-1"
                      >
                        <div className="flex items-center gap-1.5">
                          <span className="text-[13px] font-semibold text-slate-900 dark:text-white">
                            {stylist.name}
                          </span>
                          {!selectedDayHoliday && stylistApptsCount > 0 && (
                            <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                              ({stylistApptsCount})
                            </span>
                          )}
                        </div>
                        <span className="text-[11px] text-slate-600 dark:text-slate-400 truncate max-w-full">
                          {stylist.specialty}
                        </span>
                        {/* Stylist Availability Control directly inside Schedule Header (auto-absent on holidays) */}
                        <SalonSegmentedControl<SalonStaff['status']>
                          layoutId={`salon-stylist-status-${stylist.id}`}
                          ariaLabel={`Availability for ${stylist.name}`}
                          equalWidth={false}
                          className="max-w-full"
                          buttonClassName="h-[23px] px-1.5 text-[10px]"
                          value={effectiveStatus}
                          onChange={(nextStatus) => {
                            if (nextStatus === 'break') return;
                            if (selectedDayHoliday) {
                              showToast(`Salon is closed on this date (${selectedDayHoliday.name}). All stylists are Absent.`);
                              return;
                            }
                            handleUpdateStylistStatus(stylist, nextStatus);
                          }}
                          options={[
                            { value: 'available', label: 'Available' },
                            { value: 'in_chair', label: 'On Chair' },
                            {
                              value: 'off_duty',
                              label: 'Absent',
                              activeTextClassName: 'text-slate-800 dark:text-slate-200',
                            },
                          ]}
                        />
                      </div>
                    );
                  })}
                </div>

                {/* Scrollable Hourly Day Grid */}
                <div
                  className="divide-y divide-slate-100 dark:divide-slate-800/80"
                  style={selectedDayHoliday && selectedDayIso >= todayIso ? getHolidayHatchStyle(isDarkMode) : undefined}
                >
                  {OPERATING_HOURS.map(hour => {
                    const isCurrentHour = selectedDayIso === todayIso && new Date().getHours() === hour;

                    return (
                      <div
                        key={hour}
                        className={`min-h-[88px] items-stretch group transition grid ${
                          isCurrentHour
                            ? 'bg-teal-50/25 dark:bg-teal-950/15'
                            : 'hover:bg-slate-50/40 dark:hover:bg-slate-900/10'
                        }`}
                        style={{
                          gridTemplateColumns: `68px repeat(${displayedStylists.length}, minmax(${isAnyPanelOpen ? '155px' : '185px'}, 1fr))`
                        }}
                      >
                        {/* Column 1: Time Label (Sticky Left Functional Rail — Regular Liquid Glass) */}
                        <div
                          className={`sticky left-0 z-10 p-2.5 border-r border-slate-200/80 dark:border-slate-800 backdrop-blur-md text-right select-none flex flex-col items-end justify-start gap-0.5 ${
                            isCurrentHour
                              ? 'bg-teal-50/90 dark:bg-teal-950/60'
                              : 'bg-white/90 dark:bg-slate-900/90'
                          }`}
                        >
                          <span
                            className={`text-xs tabular-nums ${
                              isCurrentHour ? 'font-bold text-teal-700 dark:text-teal-300' : 'font-semibold text-slate-900 dark:text-slate-100'
                            }`}
                          >
                            {String(hour).padStart(2, '0')}:00
                          </span>
                          {isCurrentHour && (
                            <span className="text-[10px] font-semibold text-teal-700 dark:text-teal-300">
                              Now
                            </span>
                          )}
                        </div>

                        {/* Stylist Columns */}
                        {displayedStylists.map(stylist => {
                          const cellAppts = selectedDayHoliday
                            ? []
                            : filteredAppointments
                                .filter(appt => {
                                  const apptDate = new Date(appt.scheduledTime);
                                  const apptIso = toLocalIsoDate(apptDate);
                                  const matchesHour = apptIso === selectedDayIso && apptDate.getHours() === hour;
                                  if (!matchesHour) return false;
                                  return appt.stylistName === stylist.name;
                                })
                                .sort((a, b) => new Date(a.scheduledTime).getTime() - new Date(b.scheduledTime).getTime());

                          const isStylistAbsent = Boolean(selectedDayHoliday) || stylist.status === 'off_duty';

                          return (
                            <div
                              key={stylist.id}
                              className={`p-1.5 border-r border-slate-200/70 dark:border-slate-800/80 last:border-r-0 flex flex-col justify-center gap-1.5 group/cell ${
                                !selectedDayHoliday && isStylistAbsent ? 'bg-slate-50/80 dark:bg-slate-900/40' : ''
                              }`}
                            >
                              {cellAppts.length === 0 ? (
                                isStylistAbsent ? (
                                  <div className="w-full h-full min-h-[70px] rounded-xl flex items-center justify-center text-[11px] font-medium text-slate-500 dark:text-slate-400 select-none">
                                    Absent
                                  </div>
                                ) : selectedDayHoliday ? (
                                  <button
                                    type="button"
                                    onClick={() => handleOpenBooking(stylist.name, hour)}
                                    className="w-full h-full min-h-[70px] rounded-xl border border-transparent hover:border-dashed hover:border-slate-300 dark:hover:border-slate-700 hover:bg-slate-100/60 dark:hover:bg-slate-800/40 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 text-[10.5px] font-semibold flex items-center justify-center gap-1 opacity-50 hover:opacity-100 transition cursor-pointer"
                                    title={`Salon Holiday: ${selectedDayHoliday.name}. Click to book override.`}
                                  >
                                    <CalendarOff className="w-3 h-3 text-slate-400" />
                                    <span className="truncate">Book Override</span>
                                  </button>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => handleOpenBooking(stylist.name, hour)}
                                    className="w-full h-full min-h-[70px] rounded-xl border border-transparent hover:border-dashed hover:border-slate-300 dark:hover:border-slate-700 hover:bg-slate-100/60 dark:hover:bg-slate-800/40 text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 text-[11px] font-semibold flex items-center justify-center gap-1 opacity-0 group-hover/cell:opacity-100 focus:opacity-100 transition cursor-pointer"
                                    title={`Book ${stylist.name} at ${String(hour).padStart(2, '0')}:00`}
                                  >
                                    <Plus className="w-3.5 h-3.5" />
                                    <span>Book {String(hour).padStart(2, '0')}:00</span>
                                  </button>
                                )
                              ) : (
                                cellAppts.map(appt => (
                                  <div
                                    key={appt._id}
                                    onClick={() => openDetailsPanel(appt)}
                                    className={`p-2.5 rounded-xl border text-left cursor-pointer transition shadow-2xs hover:shadow-xs hover:scale-[1.008] ${getEventCardStyles(appt.status)}`}
                                  >
                                    <div className="flex items-center justify-between gap-1.5">
                                      <span className="font-bold text-xs text-slate-900 dark:text-white truncate">
                                        {appt.clientName}
                                      </span>
                                      <span className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 shrink-0">
                                        {formatTimeDisplay(appt.scheduledTime)}
                                      </span>
                                    </div>

                                    <div className="mt-1 flex items-center justify-between text-[11px] gap-1.5">
                                      <span className="truncate font-medium text-slate-700 dark:text-slate-200">
                                        {appt.serviceName}
                                      </span>
                                      <span className="text-[10px] font-mono font-bold text-slate-600 dark:text-slate-300 shrink-0">
                                        ₹{appt.price}
                                      </span>
                                    </div>

                                    <div className="mt-1.5 pt-1.5 border-t border-slate-200/60 dark:border-slate-800 flex items-center justify-between text-[10px]">
                                      <span className="text-slate-400 font-mono truncate">
                                        {appt.durationMinutes}m
                                      </span>

                                      <span
                                        className={`px-1.5 py-0.2 rounded border text-[9.5px] font-semibold capitalize shrink-0 ${getStatusBadgeStyles(appt.status)}`}
                                      >
                                        {appt.status.replace('_', ' ')}
                                      </span>
                                    </div>
                                  </div>
                                ))
                              )}
                            </div>
                          );
                        })}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* 1B. MOBILE DAY VIEW (Zero Horizontal Sliding - Clean Vertical Timeline) */}
              <div className="md:hidden p-3 space-y-2.5">
                {/* Mobile Holiday Alert Banner */}
                {selectedDayHoliday && selectedDayIso >= todayIso && (
                  <div className="p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/90 flex items-center justify-between gap-2 text-xs shadow-2xs">
                    <div className="flex items-center gap-2">
                      <CalendarOff className="w-4 h-4 text-slate-500 dark:text-slate-400 shrink-0" />
                      <div>
                        <div className="font-bold text-slate-900 dark:text-white text-[11.5px]">
                          Salon Holiday: {selectedDayHoliday.name}
                        </div>
                        <span className="text-[10px] text-slate-500">Scheduled closure</span>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleToggleDateHoliday(selectedDayIso)}
                      className="px-2 py-0.5 rounded-lg border border-slate-200 dark:border-slate-700 text-[10.5px] font-semibold bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 shrink-0 cursor-pointer"
                    >
                      Open Today
                    </button>
                  </div>
                )}

                {/* Clean View Subheader: Count + Booked Only Toggle */}
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                    {mobileSelectedStylist === 'all'
                      ? `${dayAppointments.length} appointment${dayAppointments.length === 1 ? '' : 's'} · ${stylists.length} stylists`
                      : `${dayAppointments.length} booking${dayAppointments.length === 1 ? '' : 's'} with ${mobileSelectedStylist}`}
                  </span>
                  <button
                    type="button"
                    onClick={() => setMobileBookedOnly(!mobileBookedOnly)}
                    className={`h-7 px-2.5 rounded-lg text-[11px] font-semibold transition cursor-pointer shrink-0 border ${
                      mobileBookedOnly
                        ? 'bg-slate-900 text-white border-slate-900 dark:bg-white dark:text-slate-900 font-bold'
                        : 'bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {mobileBookedOnly ? 'Booked Only' : 'All Hours'}
                  </button>
                </div>

                {/* Stylist Selector Filter Pills (Edge-to-edge horizontal scroll) */}
                <div className="-mx-3 px-3 flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none text-xs">
                  <button
                    type="button"
                    onClick={() => setMobileSelectedStylist('all')}
                    className={`h-8 px-3 rounded-xl font-semibold whitespace-nowrap transition cursor-pointer shrink-0 flex items-center ${
                      mobileSelectedStylist === 'all'
                        ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900 shadow-2xs font-bold'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    All ({selectedDayAllStylistAppts.length})
                  </button>
                  {stylists.map(s => {
                    const sCount = selectedDayHoliday ? 0 : selectedDayAllStylistAppts.filter(a => a.stylistName === s.name).length;

                    return (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => {
                          setMobileSelectedStylist(s.name);
                          setMobileStatusTarget(s.name);
                        }}
                        className={`h-8 px-3 rounded-xl font-semibold whitespace-nowrap transition cursor-pointer shrink-0 flex items-center gap-1.5 ${
                          mobileSelectedStylist === s.name
                            ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900 shadow-2xs font-bold'
                            : 'bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-100'
                        }`}
                      >
                        <span>{s.name}</span>
                        {!selectedDayHoliday && sCount > 0 && (
                          <span className="text-[10px] text-slate-400">
                            ({sCount})
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>

                {/* Inline Stylist Status Control Bar on Mobile (Available | On Chair | Absent) */}
                {(() => {
                  const activeName = mobileSelectedStylist !== 'all' ? mobileSelectedStylist : mobileStatusTarget;
                  const targetStylist = stylists.find(s => s.name === activeName) || stylists[0];
                  if (!targetStylist) return null;
                  const currSt = selectedDayHoliday ? 'off_duty' : (targetStylist.status || 'available');

                  return (
                    <div className="flex items-center justify-between gap-2 p-2 rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200/80 dark:border-slate-800">
                      {mobileSelectedStylist === 'all' ? (
                        <SalonSelect
                          value={targetStylist.name}
                          onChange={e => setMobileStatusTarget(e.target.value)}
                          className="h-7 px-2 text-[11px] font-bold rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 focus:outline-none max-w-[125px] truncate"
                        >
                          {stylists.map(s => (
                            <option key={s.id} value={s.name}>
                              {s.name}
                            </option>
                          ))}
                        </SalonSelect>
                      ) : (
                        <span className="text-[11px] font-bold text-slate-700 dark:text-slate-300 truncate pl-1">
                          {targetStylist.name} Status
                        </span>
                      )}

                      <SalonSegmentedControl<SalonStaff['status']>
                        layoutId="salon-day-stylist-status"
                        ariaLabel={`Availability for ${targetStylist.name}`}
                        equalWidth={false}
                        className="shrink-0"
                        buttonClassName="h-[24px] px-2 text-[10.5px]"
                        value={currSt}
                        onChange={(nextStatus) => {
                          if (nextStatus === 'break') return;
                          if (selectedDayHoliday) {
                            showToast(`Salon is closed on this date (${selectedDayHoliday.name}). Stylists are off duty.`);
                            return;
                          }
                          handleUpdateStylistStatus(targetStylist, nextStatus);
                        }}
                        options={[
                          { value: 'available', label: 'Available' },
                          { value: 'in_chair', label: 'On Chair' },
                          {
                            value: 'off_duty',
                            label: 'Absent',
                            activeTextClassName: 'text-slate-800 dark:text-slate-200',
                          },
                        ]}
                      />
                    </div>
                  );
                })()}

                {/* Vertical Timeline Hours (100% width, No Horizontal Scroll) */}
                {mobileBookedOnly && dayAppointments.length === 0 ? (
                  <div className="p-8 text-center rounded-2xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2">
                    <p className="text-xs text-slate-500">No bookings for this selection.</p>
                    <button
                      type="button"
                      onClick={() => setMobileBookedOnly(false)}
                      className="text-xs font-bold text-slate-800 dark:text-white underline"
                    >
                      Show all hours to book
                    </button>
                  </div>
                ) : (
                  <div
                    className="space-y-2 pt-0.5 rounded-2xl p-1.5 transition"
                    style={selectedDayHoliday && selectedDayIso >= todayIso ? getHolidayHatchStyle(isDarkMode) : undefined}
                  >
                    {OPERATING_HOURS.map(hour => {
                      const hourStr = `${String(hour).padStart(2, '0')}:00`;
                      const isCurrentHour = selectedDayIso === todayIso && new Date().getHours() === hour;
                      const apptsAtHour = dayAppointments.filter(a => {
                        try {
                          return new Date(a.scheduledTime).getHours() === hour;
                        } catch {
                          return false;
                        }
                      });

                      if (mobileBookedOnly && apptsAtHour.length === 0) {
                        return null;
                      }

                      return (
                        <div key={hour} className="space-y-1.5">
                          {/* Hour Header */}
                          <div className="flex items-center gap-2">
                            <span
                              className={`text-xs tabular-nums ${
                                selectedDayHoliday ? 'px-1.5 py-0.5 rounded-md bg-white/85 dark:bg-slate-900/85 backdrop-blur-xs ' : ''
                              }${
                                isCurrentHour ? 'font-bold text-teal-700 dark:text-teal-300' : 'font-semibold text-slate-900 dark:text-slate-100'
                              }`}
                            >
                              {hourStr}
                            </span>
                            {isCurrentHour && (
                              <span className="text-[10px] font-semibold text-teal-700 dark:text-teal-300">
                                Now
                              </span>
                            )}
                            <div
                              className={`h-px flex-1 ${
                                isCurrentHour ? 'bg-teal-300/70 dark:bg-teal-700/70' : 'bg-slate-100 dark:bg-slate-800'
                              }`}
                            />
                          </div>

                          {/* Appointments or Empty Slot */}
                          {apptsAtHour.length === 0 ? (
                            selectedDayHoliday ||
                            (mobileSelectedStylist !== 'all' &&
                              stylists.find(s => s.name === mobileSelectedStylist)?.status === 'off_duty') ? (
                              <div className="w-full py-1.5 px-3 rounded-xl border border-dashed border-slate-200/70 dark:border-slate-800 text-slate-500 dark:text-slate-400 text-[11px] font-medium flex items-center justify-between">
                                <span>{mobileSelectedStylist !== 'all' ? `${mobileSelectedStylist} · ` : ''}Absent at {hourStr}</span>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => handleOpenBooking(mobileSelectedStylist !== 'all' ? mobileSelectedStylist : undefined, hour)}
                                className="w-full py-1.5 px-3 rounded-xl border border-dashed border-slate-200/80 dark:border-slate-800 hover:border-slate-400 text-slate-400 text-[11px] font-medium flex items-center justify-between transition cursor-pointer"
                              >
                                <span>+ Available at {hourStr}</span>
                                <span className="text-[10px] font-mono">Book</span>
                              </button>
                            )
                          ) : (
                            <div className="space-y-1.5">
                              {apptsAtHour.map(a => renderMobileAppointmentCard(a, 'day'))}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </>
          )}

          {/* SCALE 2: WEEK VIEW */}
          {calendarScale === 'week' && (
            <>
              {/* 2A. DESKTOP WEEK VIEW (7 Side-by-Side Day Columns fitting single view) */}
              <div className="hidden md:flex md:flex-col p-3 overflow-x-auto lg:flex-1 lg:min-h-0 scrollbar-none">
                <div className={`grid grid-cols-7 gap-2.5 flex-1 min-h-0 ${isAnyPanelOpen ? 'min-w-[660px]' : ''}`}>
                  {weekDays.map((dayDate, idx) => {
                    const dayIso = toLocalIsoDate(dayDate);
                    const isToday = dayIso === todayIso;
                    const isPast = dayIso < todayIso;
                    const isUpcomingOrToday = dayIso >= todayIso;
                    const isSelected = dayIso === selectedDayIso;
                    const dayHoliday = isDateHoliday(dayIso);
                    const showHatch = isUpcomingOrToday && Boolean(dayHoliday);
                    const dayAppts = dayHoliday
                      ? []
                      : filteredAppointments
                          .filter(a => toLocalIsoDate(a.scheduledTime) === dayIso)
                          .sort((a, b) => new Date(a.scheduledTime).getTime() - new Date(b.scheduledTime).getTime());

                    return (
                      <div
                        key={idx}
                        style={showHatch ? getHolidayHatchStyle(isDarkMode) : undefined}
                        className={`rounded-2xl p-2.5 border transition flex flex-col h-full min-h-[280px] relative ${
                          showHatch
                            ? 'border-slate-300 dark:border-slate-700 shadow-2xs'
                            : isToday
                            ? 'bg-teal-50/30 dark:bg-slate-800/60 border-teal-500/50 dark:border-teal-500/40'
                            : isSelected
                            ? 'bg-slate-100/70 dark:bg-slate-800/40 border-slate-400 dark:border-slate-600'
                            : isPast
                            ? 'bg-slate-50/50 dark:bg-slate-900/30 border-slate-200/80 dark:border-slate-800 text-slate-400'
                            : 'bg-white dark:bg-slate-900/50 border-slate-200/80 dark:border-slate-800'
                        }`}
                      >
                        <div
                          onClick={() => {
                            updateCalendarDate(dayDate);
                            setCalendarScale('day');
                          }}
                          className="pb-2 mb-2 border-b border-slate-200/60 dark:border-slate-800 flex items-center justify-between cursor-pointer group"
                          title="Click to view full day grid"
                        >
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span
                              className={`w-7 h-7 rounded-lg tabular-nums text-xs font-black flex items-center justify-center shrink-0 ${
                                isToday
                                  ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                                  : isPast
                                  ? 'bg-slate-100 dark:bg-slate-800 text-slate-400 dark:text-slate-500'
                                  : 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white border border-slate-200 dark:border-slate-800'
                              }`}
                            >
                              {dayDate.getDate()}
                            </span>
                            <div className="min-w-0">
                              <span className={`text-[10.5px] font-semibold block transition ${
                                isPast ? 'text-slate-400 dark:text-slate-600' : 'text-slate-500 group-hover:text-slate-900 dark:group-hover:text-white'
                              }`}>
                                {dayDate.toLocaleDateString('en-US', { weekday: 'short' })}
                              </span>
                              {isToday && (
                                <span className="text-[9.5px] font-semibold text-teal-600 dark:text-teal-400 block leading-none">
                                  Today
                                </span>
                              )}
                            </div>
                          </div>

                          <div className="flex items-center gap-1 shrink-0">
                            {dayHoliday ? (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleToggleDateHoliday(dayIso);
                                }}
                                className="w-5 h-5 rounded-md hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-400 hover:text-slate-700 dark:hover:text-white flex items-center justify-center transition cursor-pointer"
                                title={`Unmark holiday for ${dayIso} (${dayHoliday.name})`}
                              >
                                <CalendarOff className="w-3 h-3 text-slate-500" />
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleToggleDateHoliday(dayIso);
                                }}
                                className="w-5 h-5 rounded-md hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-400 hover:text-teal-700 dark:hover:text-teal-300 flex items-center justify-center opacity-0 group-hover:opacity-100 transition cursor-pointer"
                                title={`Mark ${dayIso} as holiday`}
                              >
                                <CalendarOff className="w-3 h-3" />
                              </button>
                            )}
                            {!dayHoliday && dayAppts.length > 0 && (
                              <span className="text-[10px] font-semibold text-slate-400">
                                ({dayAppts.length})
                              </span>
                            )}
                          </div>
                        </div>

                        {/* Holiday Card (only for upcoming specific holidays) */}
                        {showHatch && dayHoliday && !dayHoliday.isWeeklyOff && (
                          <div className="mb-2 p-2.5 rounded-xl bg-amber-50/95 dark:bg-amber-950/60 border border-amber-200/90 dark:border-amber-800/60 text-amber-950 dark:text-amber-100 shadow-2xs select-none">
                            <span className="font-semibold text-xs leading-snug block" title={dayHoliday.name}>
                              {dayHoliday.name}
                            </span>
                            <span className="text-[10px] font-medium text-amber-700/90 dark:text-amber-300/80 block mt-0.5">
                              Salon Holiday
                            </span>
                          </div>
                        )}

                        <div className="space-y-1.5 flex-1 min-h-0 overflow-y-auto scrollbar-none">
                          {dayAppts.length === 0 ? (
                            showHatch ? (
                              <div className="my-auto py-8 flex flex-col items-center justify-center text-center gap-1.5 p-2 select-none">
                                {dayHoliday?.isWeeklyOff && (
                                  <span className="text-[10.5px] font-medium text-slate-500 dark:text-slate-400">
                                    Weekly Off
                                  </span>
                                )}
                                <button
                                  type="button"
                                  onClick={() => handleToggleDateHoliday(dayIso)}
                                  className="text-[10.5px] font-semibold text-teal-700 dark:text-teal-300 hover:underline cursor-pointer"
                                >
                                  Open Day
                                </button>
                              </div>
                            ) : (
                              <div className="text-center py-8 text-[11px] text-slate-400">
                                No bookings
                              </div>
                            )
                          ) : (
                            dayAppts.map(a => (
                              <div
                                key={a._id}
                                onClick={() => openDetailsPanel(a)}
                                className={`p-2 rounded-xl border text-left cursor-pointer transition text-xs shadow-2xs hover:scale-[1.01] ${getEventCardStyles(a.status)}`}
                              >
                                <div className="flex items-center justify-between font-bold text-[11px] gap-1">
                                  <span className="truncate">{a.clientName}</span>
                                  <span className="text-[9.5px] font-mono shrink-0">{formatTimeDisplay(a.scheduledTime)}</span>
                                </div>
                                <div className="text-[10px] text-slate-600 dark:text-slate-300 truncate mt-0.5">
                                  {a.serviceName}
                                </div>
                                <div className="flex items-center justify-between text-[9.5px] text-slate-500 font-semibold mt-1">
                                  <span className="truncate">{a.stylistName}</span>
                                  <span className="font-mono text-slate-700 dark:text-slate-300">₹{a.price}</span>
                                </div>
                              </div>
                            ))
                          )}
                        </div>

                        <button
                          type="button"
                          onClick={() => handleOpenBooking(undefined, undefined, dayIso)}
                          className="mt-2 w-full py-1 text-center rounded-lg border border-dashed border-slate-300 dark:border-slate-700 hover:border-slate-500 text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 text-[10px] font-semibold transition cursor-pointer"
                        >
                          {dayHoliday ? `+ Book Override on ${dayDate.getDate()}` : `+ Book on ${dayDate.getDate()}`}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* 2B. MOBILE WEEK VIEW (7-Day Strip + Vertical Agenda - ZERO SLIDING) */}
              <div className="md:hidden p-3 space-y-3">
                {/* 7-Day Horizontal Date Ribbon */}
                <div className="grid grid-cols-7 gap-1 bg-slate-100 dark:bg-slate-800/80 p-1.5 rounded-2xl border border-slate-200/80 dark:border-slate-700">
                  {weekDays.map((dayDate, idx) => {
                    const dayIso = toLocalIsoDate(dayDate);
                    const isSelected = dayIso === selectedDayIso;
                    const isToday = dayIso === todayIso;
                    const isPast = dayIso < todayIso;
                    const isUpcomingOrToday = dayIso >= todayIso;
                    const dayHoliday = isDateHoliday(dayIso);
                    const showHatch = isUpcomingOrToday && Boolean(dayHoliday);
                    const dayCount = dayHoliday ? 0 : filteredAppointments.filter(a => toLocalIsoDate(a.scheduledTime) === dayIso).length;

                    return (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => updateCalendarDate(dayDate)}
                        style={showHatch ? getHolidayHatchStyle(isDarkMode) : undefined}
                        className={`py-2 px-1 rounded-xl text-center transition flex flex-col items-center justify-center cursor-pointer relative ${
                          isSelected
                            ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900 font-bold shadow-2xs'
                            : isToday
                            ? 'border border-slate-900 dark:border-white text-slate-900 dark:text-white font-bold'
                            : showHatch
                            ? 'border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                            : isPast
                            ? 'text-slate-400/60 dark:text-slate-600'
                            : 'hover:bg-slate-200/60 text-slate-700 dark:text-slate-300'
                        }`}
                      >
                        <span className="text-[10px] font-semibold opacity-80 flex items-center justify-center gap-0.5">
                          {dayDate.toLocaleDateString('en-US', { weekday: 'narrow' })}
                        </span>
                        <span className="text-xs tabular-nums font-extrabold mt-0.5">
                          {dayDate.getDate()}
                        </span>
                        <div className="flex items-center gap-0.5 mt-1 h-1.5">
                          {Array.from({ length: Math.min(dayCount, 3) }).map((_, dotIdx) => (
                            <span
                              key={dotIdx}
                              className={`w-1 h-1 rounded-full ${isSelected ? 'bg-teal-400' : 'bg-slate-800 dark:bg-slate-200'}`}
                            />
                          ))}
                        </div>
                      </button>
                    );
                  })}
                </div>

                {/* Day Header Info */}
                <div className="flex items-center justify-between px-1">
                  <div className="flex items-center gap-1.5">
                    <span className="font-bold text-xs text-slate-900 dark:text-white">
                      {dayHeadingLabel} ({dayAppointments.length})
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleToggleDateHoliday(selectedDayIso)}
                      className="text-[11px] font-semibold text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 underline cursor-pointer"
                    >
                      {selectedDayHoliday ? 'Open Today' : '+ Holiday'}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleOpenBooking(undefined, undefined, selectedDayIso)}
                      className="text-xs font-bold text-slate-800 dark:text-slate-200 underline cursor-pointer"
                    >
                      + Add Booking
                    </button>
                  </div>
                </div>

                {/* Specific Holiday Shaded Card */}
                {selectedDayHoliday && !selectedDayHoliday.isWeeklyOff && selectedDayIso >= todayIso && (
                  <div className="p-3 rounded-xl bg-amber-50/95 dark:bg-amber-950/60 border border-amber-200/90 dark:border-amber-800/60 text-amber-950 dark:text-amber-100 shadow-2xs">
                    <span className="font-semibold text-xs block">
                      {selectedDayHoliday.name}
                    </span>
                    <span className="text-[10px] font-medium text-amber-700/90 dark:text-amber-300/80 block mt-0.5">
                      Salon Holiday — Scheduled Closure
                    </span>
                  </div>
                )}

                {/* Vertical Agenda for Selected Date */}
                <div className="space-y-1.5">
                  {dayAppointments.length === 0 ? (
                    <div className="p-8 text-center rounded-2xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-400 text-xs">
                      No appointments on this date.
                    </div>
                  ) : (
                    dayAppointments.map(a => renderMobileAppointmentCard(a, 'week'))
                  )}
                </div>
              </div>
            </>
          )}

          {/* SCALE 3: FULL MONTH CALENDAR VIEW (Desktop 7-Column One-View Grid + Mobile Compact Grid) */}
          {calendarScale === 'month' && (
            <>
              {/* 3A. DESKTOP FULL MONTH CALENDAR (All 6 weeks fit in a single viewport) */}
              <div className="hidden md:flex md:flex-col p-2.5 sm:p-3 overflow-x-auto lg:flex-1 lg:min-h-0 overflow-y-hidden scrollbar-none">
                <div className={`flex-1 min-h-0 flex flex-col gap-1.5 ${isAnyPanelOpen ? 'min-w-[620px]' : ''}`}>
                  {/* Month Grid Headers (Mon to Sun) */}
                <div className="shrink-0 grid grid-cols-7 gap-px rounded-xl overflow-hidden bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-800 text-center py-1.5 text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                  <div>Mon</div>
                  <div>Tue</div>
                  <div>Wed</div>
                  <div>Thu</div>
                  <div>Fri</div>
                  <div>Sat</div>
                  <div>Sun</div>
                </div>

                {/* 42-Cell Month Day Grid (6 equal height rows filling 100% of remaining viewport) */}
                <div className="flex-1 min-h-0 grid grid-cols-7 grid-rows-6 gap-px rounded-2xl overflow-hidden bg-slate-200/80 dark:border-slate-800 dark:bg-slate-800 border border-slate-200 dark:border-slate-800">
                  {monthGridDays.map((cell, idx) => {
                    const cellHoliday = isDateHoliday(cell.iso);
                    const isPast = cell.iso < todayIso;
                    const isUpcomingOrToday = cell.iso >= todayIso;
                    const showHatch = cell.isCurrentMonth && isUpcomingOrToday && Boolean(cellHoliday);

                    return (
                      <div
                        key={idx}
                        onClick={() => {
                          updateCalendarDate(cell.date);
                          if (showHatch && cellHoliday) {
                            openHolidayPanel(cell.iso);
                          } else {
                            setCalendarScale('day');
                          }
                        }}
                        style={showHatch ? getHolidayHatchStyle(isDarkMode) : undefined}
                        className={`p-1.5 flex flex-col justify-between min-h-0 overflow-hidden transition-colors duration-150 cursor-pointer group relative ${
                          showHatch ? 'border border-slate-200/80 dark:border-slate-800' : ''
                        } ${
                          cell.isSelected && !cell.isToday
                            ? 'ring-1 ring-inset ring-teal-700/35 dark:ring-teal-400/35 bg-teal-500/[0.03]'
                            : ''
                        } ${
                          !cell.isCurrentMonth
                            ? 'bg-slate-50/75 dark:bg-[#090d16]/75 text-slate-300 dark:text-slate-600'
                            : isPast && !showHatch
                            ? 'bg-slate-50/35 dark:bg-[#0c1222]/55 text-slate-400 dark:text-slate-500 hover:bg-slate-50/80'
                            : cell.isToday && !showHatch
                            ? 'bg-teal-50/30 dark:bg-teal-950/20 hover:bg-teal-50/50 dark:hover:bg-teal-950/30'
                            : showHatch
                            ? 'hover:brightness-[0.98]'
                            : 'bg-white dark:bg-[#0f172a] hover:bg-slate-50/80 dark:hover:bg-slate-900/60'
                        }`}
                        title={
                          showHatch && cellHoliday
                            ? `${cellHoliday.name} — Click to manage holiday`
                            : 'Click to open day schedule'
                        }
                      >
                        {/* Day Cell Header: Number + Today label + Hover Actions */}
                        <div className="flex items-center justify-between pb-0.5 gap-1 shrink-0">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span
                              className={`font-mono text-[11px] font-bold shrink-0 ${
                                cell.isToday
                                  ? 'w-5 h-5 rounded-full bg-slate-900 text-white dark:bg-white dark:text-slate-900 flex items-center justify-center font-black shadow-2xs'
                                  : cell.isCurrentMonth && !isPast
                                  ? 'text-slate-900 dark:text-white'
                                  : cell.isCurrentMonth
                                  ? 'text-slate-500 dark:text-slate-400'
                                  : 'text-slate-300 dark:text-slate-600'
                              }`}
                            >
                              {cell.dayNumber}
                            </span>
                            {cell.isToday && (
                              <span className="text-[9.5px] font-semibold text-teal-700 dark:text-teal-300 truncate">
                                Today
                              </span>
                            )}
                          </div>

                          <div className="flex items-center gap-1 shrink-0">
                            {cellHoliday ? (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleToggleDateHoliday(cell.iso);
                                }}
                                className="w-5 h-5 rounded-md bg-white/80 dark:bg-slate-800/80 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-500 hover:text-slate-800 dark:hover:text-white flex items-center justify-center opacity-0 group-hover:opacity-100 transition cursor-pointer shadow-2xs"
                                title={`Open ${cell.iso} (remove holiday)`}
                              >
                                <X className="w-3 h-3" />
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleToggleDateHoliday(cell.iso);
                                }}
                                className="w-5 h-5 rounded-md bg-slate-100/80 dark:bg-slate-800/80 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-500 hover:text-slate-800 dark:hover:text-white flex items-center justify-center opacity-0 group-hover:opacity-100 transition cursor-pointer"
                                title={`Mark ${cell.iso} as Holiday`}
                              >
                                <CalendarOff className="w-3 h-3" />
                              </button>
                            )}
                            {!cellHoliday && cell.appointments.length > 0 && (
                              <span className="text-[10px] font-semibold text-slate-400">
                                ({cell.appointments.length})
                              </span>
                            )}
                            {!cellHoliday && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleOpenBooking(undefined, undefined, cell.iso);
                                }}
                                className="w-5 h-5 rounded-md bg-teal-50/90 dark:bg-teal-950/60 hover:bg-teal-100 dark:hover:bg-teal-900/60 text-teal-700 dark:text-teal-300 flex items-center justify-center opacity-0 group-hover:opacity-100 transition cursor-pointer"
                                title={`Book appointment on ${cell.iso}`}
                              >
                                <Plus className="w-3 h-3" />
                              </button>
                            )}
                          </div>
                        </div>

                        {/* Middle: Appointment Preview or Closed Indicator */}
                        {!cellHoliday ? (
                          <div className="space-y-0.5 flex-1 min-h-0 overflow-hidden mt-0.5">
                            {cell.appointments.slice(0, 2).map(a => (
                              <div
                                key={a._id}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  openDetailsPanel(a);
                                }}
                                className={`px-1.5 py-0.5 rounded text-[10px] leading-tight hover:bg-slate-200 dark:hover:bg-slate-700 transition flex items-center justify-between gap-1 border-l-2 ${
                                  a.status === 'confirmed'
                                    ? 'border-l-teal-600 bg-slate-100/90 dark:bg-slate-800 text-slate-800 dark:text-slate-200'
                                    : a.status === 'in_chair'
                                    ? 'border-l-slate-900 dark:border-l-white bg-slate-200/80 dark:bg-slate-700 text-slate-900 dark:text-white'
                                    : a.status === 'cancelled'
                                    ? 'border-l-slate-300 bg-slate-100 dark:bg-slate-900 text-slate-400 line-through'
                                    : 'border-l-slate-400 bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                                }`}
                                title={`${a.clientName} (${a.serviceName}) with ${a.stylistName}`}
                              >
                                <span className="truncate font-semibold">{a.clientName}</span>
                                <span className="font-mono text-[9px] text-slate-400 shrink-0">{formatTimeDisplay(a.scheduledTime)}</span>
                              </div>
                            ))}
                            {cell.appointments.length > 2 && (
                              <span className="text-[9.5px] font-semibold text-teal-700 dark:text-teal-300 hover:underline pl-1 block leading-tight">
                                +{cell.appointments.length - 2} more
                              </span>
                            )}
                          </div>
                        ) : !cellHoliday.isWeeklyOff ? (
                          <div className="flex-1 min-h-0 flex flex-col justify-center my-0.5 select-none">
                            <div className="p-1.5 rounded-lg bg-amber-50/95 dark:bg-amber-950/60 border border-amber-200/90 dark:border-amber-800/60 text-amber-950 dark:text-amber-100 shadow-2xs text-left">
                              <span
                                className="block text-[10.5px] font-semibold leading-tight break-words line-clamp-2"
                                title={cellHoliday.name}
                              >
                                {cellHoliday.name}
                              </span>
                              <span className="block text-[9px] font-medium text-amber-700/90 dark:text-amber-300/80 mt-0.5">
                                Salon Holiday
                              </span>
                            </div>
                          </div>
                        ) : (
                          <div className="flex-1 min-h-0 flex items-end select-none">
                            {showHatch && (
                              <span className="text-[9.5px] font-medium text-slate-400 dark:text-slate-500">
                                Weekly Off
                              </span>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
                </div>
              </div>

              {/* 3B. MOBILE MONTH VIEW (Compact Calendar + Day Agenda List - ZERO SLIDING) */}
              <div className="md:hidden p-3 space-y-3">
                {/* 7-Col Compact Header */}
                <div className="grid grid-cols-7 gap-1 text-center py-1 text-[10px] font-bold text-slate-500 uppercase">
                  <div>M</div>
                  <div>T</div>
                  <div>W</div>
                  <div>T</div>
                  <div>F</div>
                  <div>S</div>
                  <div>S</div>
                </div>

                {/* Compact Day Cells */}
                <div className="grid grid-cols-7 gap-1 bg-slate-50 dark:bg-slate-900/40 p-1.5 rounded-2xl border border-slate-200 dark:border-slate-800">
                  {monthGridDays.map((cell, idx) => {
                    const isSelected = cell.iso === selectedDayIso;
                    const cellHoliday = isDateHoliday(cell.iso);
                    const isPast = cell.iso < todayIso;
                    const isUpcomingOrToday = cell.iso >= todayIso;
                    const showHatch = cell.isCurrentMonth && isUpcomingOrToday && Boolean(cellHoliday);

                    return (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => updateCalendarDate(cell.date)}
                        style={showHatch ? getHolidayHatchStyle(isDarkMode) : undefined}
                        className={`h-10 rounded-xl flex flex-col items-center justify-center transition cursor-pointer relative ${
                          isSelected
                            ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900 font-bold shadow-2xs'
                            : cell.isToday
                            ? 'border border-slate-900 dark:border-white font-bold'
                            : showHatch
                            ? 'border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                            : !cell.isCurrentMonth || isPast
                            ? 'text-slate-400/50 dark:text-slate-600'
                            : 'text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                        }`}
                      >
                        <span className="font-mono text-xs leading-none flex items-center justify-center">
                          {cell.dayNumber}
                        </span>
                        <div className="flex items-center gap-0.5 mt-1 h-1">
                          {!cellHoliday && Array.from({ length: Math.min(cell.appointments.length, 3) }).map((_, dotIdx) => (
                            <span
                              key={dotIdx}
                              className={`w-1 h-1 rounded-full ${isSelected ? 'bg-teal-400' : 'bg-slate-800 dark:bg-white'}`}
                            />
                          ))}
                        </div>
                      </button>
                    );
                  })}
                </div>

                {/* Day Agenda Below Calendar */}
                <div className="space-y-2 pt-1">
                  <div className="flex items-center justify-between px-1">
                    <div className="flex items-center gap-1.5">
                      <span className="font-bold text-xs text-slate-900 dark:text-white">
                        {dayHeadingLabel} ({dayAppointments.length})
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleToggleDateHoliday(selectedDayIso)}
                        className="text-[11px] font-semibold text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 underline cursor-pointer"
                      >
                        {selectedDayHoliday ? 'Open Today' : '+ Holiday'}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleOpenBooking(undefined, undefined, selectedDayIso)}
                        className="text-xs font-bold text-slate-800 dark:text-slate-200 underline cursor-pointer"
                      >
                        + Book
                      </button>
                    </div>
                  </div>

                  {/* Specific Holiday Shaded Card */}
                  {selectedDayHoliday && !selectedDayHoliday.isWeeklyOff && selectedDayIso >= todayIso && (
                    <div className="p-3 rounded-xl bg-amber-50/95 dark:bg-amber-950/60 border border-amber-200/90 dark:border-amber-800/60 text-amber-950 dark:text-amber-100 shadow-2xs">
                      <span className="font-semibold text-xs block">
                        {selectedDayHoliday.name}
                      </span>
                      <span className="text-[10px] font-medium text-amber-700/90 dark:text-amber-300/80 block mt-0.5">
                        Salon Holiday — Scheduled Closure
                      </span>
                    </div>
                  )}

                  {dayAppointments.length === 0 ? (
                    <div className="p-6 text-center rounded-2xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-400 text-xs">
                      No appointments on this date.
                    </div>
                  ) : (
                    <div className="space-y-1.5">
                      {dayAppointments.map(a => renderMobileAppointmentCard(a, 'month'))}
                    </div>
                  )}
                </div>
              </div>
            </>
          )}
            </motion.div>
          </AnimatePresence>
        </div>
      )}

      {/* ── WORKSPACE VIEW 2: TABLE VIEW (Desktop Table + Mobile Cards - ZERO SLIDING) ── */}
      {viewMode === 'table' && (
        <div className="bg-white dark:bg-[#0f172a] rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-2xs overflow-hidden space-y-3 lg:space-y-0 lg:gap-3 p-3.5 sm:p-4 h-fit max-h-full lg:min-h-0 lg:flex lg:flex-col">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-slate-100 dark:border-slate-800/80 shrink-0">
            <div className="flex items-center gap-2 flex-wrap flex-1 min-w-0">
              {!filterController.isInlineDocked && (
                <div className="relative flex-1 min-w-[180px] sm:max-w-xs">
                  <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    placeholder="Search client name, phone, service..."
                    value={searchTerm}
                    onChange={e => setSearchTerm(e.target.value)}
                    className="w-full pl-8 pr-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-1 focus:ring-slate-400"
                  />
                </div>
              )}
              <div className="flex items-center gap-2 text-xs font-medium text-slate-500 dark:text-slate-400 tabular-nums">
                <span>
                  {filteredAppointments.length}{' '}
                  {filteredAppointments.length === 1 ? 'appointment' : 'appointments'}
                </span>
                {(searchTerm || selectedDateFilter || statusFilter !== 'all' || stylistFilter !== 'all') && (
                  <button
                    type="button"
                    onClick={() => {
                      handleResetScheduleFilters();
                      setTablePage(1);
                    }}
                    className="px-2 py-0.5 text-xs font-semibold text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                  >
                    Clear
                  </button>
                )}
              </div>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              <SalonListPagination
                totalItems={filteredAppointments.length}
                currentPage={tablePage}
                pageSize={dynamicPageSize}
                onPageChange={setTablePage}
              />
            </div>
          </div>

          {/* Desktop Table */}
          <div className="hidden md:block overflow-x-auto lg:flex-1 lg:min-h-0 lg:overflow-y-auto overscroll-contain scrollbar-none">
            <table className="w-full text-left text-xs border-collapse">
              <thead className="sticky top-0 z-10 bg-slate-50/95 dark:bg-slate-900/95 backdrop-blur-sm">
                <tr className="bg-slate-50/70 dark:bg-slate-900/60 border-b border-slate-100 dark:border-slate-800 text-[11px] text-slate-500 dark:text-slate-400 font-semibold whitespace-nowrap">
                  <th className="py-3 px-4">Client</th>
                  <th className="py-3 px-4">Date &amp; Time</th>
                  <th className="py-3 px-4">Service</th>
                  <th className="py-3 px-4">Stylist</th>
                  <th className="py-3 px-4">Price</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
                {filteredAppointments.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-12 text-center text-slate-400">
                      No appointments match your criteria.
                    </td>
                  </tr>
                ) : (
                  paginatedAppointments.map(appt => (
                    <tr
                      key={appt._id}
                      className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition cursor-pointer"
                      onClick={() => openDetailsPanel(appt)}
                    >
                      <td className="py-3 px-4">
                        <div className="font-bold text-slate-900 dark:text-white">{appt.clientName}</div>
                        <div className="text-[10.5px] text-slate-400 tabular-nums">{appt.clientPhone}</div>
                      </td>
                      <td className="py-3 px-4">
                        <span className="tabular-nums text-slate-700 dark:text-slate-300 font-semibold">
                          {formatTimeDisplay(appt.scheduledTime)}
                        </span>
                        <div className="text-[10px] text-slate-400 tabular-nums">
                          {new Date(appt.scheduledTime).toLocaleDateString()}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-slate-700 dark:text-slate-300 font-medium">
                        {appt.serviceName}
                      </td>
                      <td className="py-3 px-4 font-semibold text-slate-800 dark:text-slate-200">
                        {appt.stylistName}
                      </td>
                      <td className="py-3 px-4 tabular-nums font-bold text-slate-900 dark:text-white">
                        ₹{appt.price}
                      </td>
                      <td className="py-3 px-4">
                        <span className={`inline-flex items-center px-2 py-0.5 rounded text-[10px] font-semibold capitalize border ${getStatusBadgeStyles(appt.status)}`}>
                          {appt.status.replace('_', ' ')}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right">
                        <div className="flex items-center justify-end gap-1" onClick={e => e.stopPropagation()}>
                          {onNavigateToChats && (
                            <button
                              type="button"
                              onClick={() => onNavigateToChats(appt.clientPhone)}
                              className="p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 hover:text-slate-900 dark:hover:text-white transition"
                              title="Message via WhatsApp"
                            >
                              <MessageSquare className="w-3.5 h-3.5" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => openDetailsPanel(appt)}
                            className="p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 hover:text-slate-900 dark:hover:text-white transition"
                            title="View details"
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {/* Mobile Table Cards (Zero Horizontal Sliding) */}
          <div className="md:hidden space-y-1.5">
            {filteredAppointments.length === 0 ? (
              <div className="p-8 text-center text-slate-400 text-xs">
                No appointments match your criteria.
              </div>
            ) : (
              paginatedAppointments.map(appt => renderMobileAppointmentCard(appt, 'table'))
            )}
          </div>
        </div>
      )}

          </div>

          {/* ── RIGHT SIDE INSPECTOR DRAWER (Desktop Split Pane lg+ — Opposite Operations Sidebar, Below Header) ── */}
          <AnimatePresence initial={false}>
            {isAnyPanelOpen && (
              <motion.aside
                key="salon-schedule-right-inspector"
                aria-label="Schedule Inspector Panel"
                initial={{ width: 0, opacity: 0, marginLeft: 0 }}
                animate={{ width: 'auto', opacity: 1, marginLeft: 12 }}
                exit={{ width: 0, opacity: 0, marginLeft: 0 }}
                transition={INSPECTOR_SPRING}
                className="hidden lg:flex lg:flex-col h-full min-h-0 shrink-0 overflow-hidden z-30"
              >
                <motion.div
                  initial={{ x: 28, opacity: 0 }}
                  animate={{ x: 0, opacity: 1 }}
                  exit={{ x: 28, opacity: 0 }}
                  transition={INSPECTOR_SPRING}
                  className="w-[316px] xl:w-[352px] 2xl:w-[384px] max-w-[46vw] h-full min-h-0 flex flex-col rounded-2xl bg-white/92 dark:bg-[#14151a]/92 backdrop-blur-xl border border-slate-200/90 dark:border-white/15 shadow-[0_12px_36px_rgba(15,23,42,0.08)] dark:shadow-[0_14px_40px_rgba(0,0,0,0.42)] overflow-hidden"
                >
                  <AnimatePresence mode="wait" initial={false}>
                    <motion.div
                      key={activeSidePanel}
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -4 }}
                      transition={{ duration: 0.14 }}
                      className="flex flex-col flex-1 min-h-0 h-full overflow-hidden"
                    >
                      {renderActivePanelContent()}
                    </motion.div>
                  </AnimatePresence>
                </motion.div>
              </motion.aside>
            )}
          </AnimatePresence>
        </div>

        {/* ── MOBILE / TABLET BOTTOM SHEET PRESENTATION (< lg viewports, Apple HIG grabber + drag-to-dismiss) ── */}
        <AnimatePresence>
          {isAnyPanelOpen && (
            <motion.div
              key="salon-schedule-mobile-sheet"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.16 }}
              onClick={closeAllPanels}
              className="fixed inset-0 z-50 lg:hidden bg-black/25 backdrop-blur-[2px] flex items-end justify-center p-0"
            >
              <motion.div
                initial={{ y: '100%' }}
                animate={{ y: 0 }}
                exit={{ y: '100%' }}
                transition={INSPECTOR_SPRING}
                drag="y"
                dragControls={sheetDragControls}
                dragListener={false}
                dragConstraints={{ top: 0, bottom: 0 }}
                dragElastic={{ top: 0, bottom: 0.45 }}
                onDragEnd={(_, info) => {
                  if (info.offset.y > 90 || info.velocity.y > 500) {
                    closeAllPanels();
                  }
                }}
                onClick={e => e.stopPropagation()}
                className="w-full max-h-[86dvh] flex flex-col rounded-t-[24px] rounded-b-none bg-white/96 dark:bg-[#14151a]/96 backdrop-blur-xl border-t border-x border-slate-200/90 dark:border-white/15 shadow-2xl overflow-hidden pb-[env(safe-area-inset-bottom)]"
              >
                {/* Apple HIG Sheet Grabber */}
                <div
                  onPointerDown={(e) => sheetDragControls.start(e)}
                  className="pt-2.5 pb-1 flex justify-center shrink-0 cursor-grab active:cursor-grabbing touch-none"
                  aria-hidden="true"
                >
                  <div className="w-9 h-1 rounded-full bg-slate-300 dark:bg-white/25" />
                </div>
                <div className="flex flex-col flex-1 min-h-0 max-h-[calc(86dvh-1.75rem)] overflow-hidden">
                  {renderActivePanelContent()}
                </div>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </MotionConfig>
  );
};

export default SalonScheduleView;
