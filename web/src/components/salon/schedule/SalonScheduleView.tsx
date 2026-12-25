'use client';

import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { createPortal } from 'react-dom';
import { SalonSelect } from '../shared/SalonSelect';
import {
  buildSalonCacheKey,
  getSalonCached,
  setSalonCached,
} from '../shared/salonDataCache';
import { SalonDatePicker } from '../shared/SalonDatePicker';
import { SalonTimePicker } from '../shared/SalonTimePicker';
import { SalonSegmentedControl } from '../shared/SalonSegmentedControl';
import { useSalonAnchorPage } from '../shared/SalonSemanticAtlas';
import {
  SALON_MOBILE_CARD_GRID_CLASS,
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
  paginateSalonItems,
  useSalonDynamicPageSize,
  useSalonFilterController,
} from '../shared/SalonToolbarPrimitives';
import { SalonSplitInspector } from '../shared/SalonSplitInspector';
import { SalonDrilldownPayload } from '../shared/salonDrilldown';
import { SalonDrilldownFilterPill } from '../shared/SalonDrilldownFilterPill';
import {
  SalonClientTierName,
  getClientTierLabel,
  resolveClientMembershipTier,
} from '../shared/SalonClientTierBadge';
import {
  formatScheduleStatusLabel,
  getScheduleStatusTheme,
} from '../shared/SalonStatusTheme';
import {
  SalonInspectorKvRow,
  SalonInspectorOverviewCard,
  SalonViewActionButton,
  useInspectorSubpageSize,
} from '../shared/SalonInspectorPrimitives';
import { TAHOE_GLASS_MENU_SURFACE } from '@/components/shared/ToolbarCompactContext';
import { SalonKpiCard, SalonKpiStrip } from '../shared/SalonKpiStrip';
import {
  MicroCapsuleBars,
  MicroGradientRing,
  MicroProportionalTrack,
  MicroSmoothSparkline
} from '@/components/widgets/SalonBentoCharts';
import { SalonPagedForm, SalonPagedFormBlock } from '../shared/SalonPagedForm';
import {
  SalonValidationError,
  SalonValidationPopover,
} from '../shared/SalonValidationPopover';
import { SalonConfirmDialog, SalonNoticeToast } from '../shared/SalonConfirmPopover';
import { AnimatePresence, motion, MotionConfig } from 'framer-motion';
import { Tenant } from '@/types';
import {
  SalonAppointment,
  SalonClient,
  SalonClientTreatment,
  SalonProduct,
  SalonService,
  SalonStaff,
} from '@/types/salon';
import {
  CompletionActionChoice,
  SalonScheduleCompletionPosPanel,
} from './SalonScheduleCompletionPosPanel';
import { apiClient, getStoredTenantId } from '@/lib/api';
import {
  HOUR_ROW_HEIGHT_PX,
  QUARTER_OFFSETS,
  computeSmartSlotDuration,
  formatMinutesToHHMM,
  formatTimeRangeFromIso,
  formatTimeRangeFromMinutes,
  parseHHMMToMinutes,
  parseLocalTimeMinutes,
  toLocalIsoDate
} from '@/lib/scheduleGrid';
import {
  CalendarMonthGrid,
  CalendarProportionalColumn,
  CalendarTimeAxis,
  DurationPresetPicker,
  QuarterHourIntervalPicker,
  SubHourScheduleControls
} from '@/components/shared/calendar/CalendarGridPrimitives';
import {
  SalonHoliday,
  evaluateSalonHolidayOnDate,
  isIntervalBlockedByHoliday,
  formatHolidayTimingBadge,
} from '@/lib/salonHolidays';
export { toLocalIsoDate };
import {
  List,
  Calendar as CalendarIcon,
  RefreshCw,
  Plus,
  CheckCircle2,
  ArrowLeft,
  ChevronDown,
  MessageSquare,
  X,
  Send,
  Copy,
  ExternalLink,
  CalendarOff,
  CalendarDays,
  History,
  Trash2,
  Check,
  PanelLeftClose,
  Clock,
  Receipt,
  Phone
} from 'lucide-react';

interface BookingCartLine {
  id: string;
  serviceId: string;
  serviceName: string;
  category?: string;
  stylistName: string;
  chairNumber: string;
  durationMinutes: number;
  bufferMinutes: number;
  price: number;
  gstRate?: number;
  taxInclusive?: boolean;
}

const BOOKING_CHAIR_OPTIONS = [
  'Floor Chair',
  'Station 1',
  'Station 2',
  'Station 3',
  'Wash Station',
  'Spa Suite',
];

interface SalonScheduleViewProps {
  tenant: Tenant | null;
  isDarkMode: boolean;
  showKpiWidgets?: boolean;
  selectedDate?: string;
  onDateChange?: (dateIso: string) => void;
  calendarScale?: 'day' | 'week' | 'month';
  onCalendarScaleChange?: (scale: 'day' | 'week' | 'month') => void;
  onNavigateToChats?: (phone?: string) => void;
  onOpenAppointmentInPOS?: (appt: SalonAppointment) => void;
  prefillClient?: { id?: string; name: string; phone: string } | null;
  onConsumePrefillClient?: () => void;
  drilldown?: SalonDrilldownPayload<'schedule'> | null;
  onConsumeDrilldown?: () => void;
  onBack?: () => void;
}

export interface SalonStylistConfig {
  id: string;
  name: string;
  role: string;
  specialty: string;
  status?: 'available' | 'in_chair' | 'break' | 'off_duty';
}

type StylistClusterFilter = 'all' | 'haircuts' | 'color_spa' | 'skin_nails';

function stylistConfigMatchesCluster(
  s: Pick<SalonStylistConfig, 'role' | 'specialty'>,
  cluster: StylistClusterFilter
): boolean {
  if (cluster === 'all') return true;
  if (cluster === 'haircuts') {
    return (
      /(hair|cut|precision|beard|groom|fade|stylist)/i.test(`${s.role} ${s.specialty}`) &&
      !/(color|balayage|keratin|spa|blowout|skin|facial|nail|manicure)/i.test(s.specialty)
    );
  }
  if (cluster === 'color_spa') {
    return /(color|balayage|keratin|spa|blowout|highlight)/i.test(`${s.role} ${s.specialty}`);
  }
  if (cluster === 'skin_nails') {
    return /(skin|facial|nail|manicure|pedicure|aesthetic|bridal|makeup)/i.test(`${s.role} ${s.specialty}`);
  }
  return true;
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

export type { SalonHoliday };

export const DEFAULT_SALON_HOLIDAYS: SalonHoliday[] = [
  { date: '2026-11-20', name: 'Guru Nanak Jayanti' },
  { date: '2026-12-25', name: 'Christmas Day' },
  { date: '2027-01-01', name: 'New Year Day' },
  { date: '2027-01-14', name: 'Makar Sankranti / Pongal' },
  { date: '2027-01-26', name: 'Republic Day' }
];

export const DEFAULT_WEEKLY_OFF_DAYS: number[] = [1]; // 1 = Monday (Industry Standard for Salons)

// Subtle muted surface fill for holiday / closed dates
export const getHolidayHatchStyle = (isDark: boolean): React.CSSProperties => ({
  backgroundColor: isDark ? 'rgba(15, 23, 42, 0.58)' : 'rgba(241, 245, 249, 0.88)',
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

const getScheduleApptId = (a: SalonAppointment) => a._id;
const getScheduleApptStartMin = (a: SalonAppointment) => parseLocalTimeMinutes(a.scheduledTime);
const getScheduleApptDurationMin = (a: SalonAppointment) => Number(a.durationMinutes) || 45;
const getScheduleApptTitle = (a: SalonAppointment) => a.clientName;
const getScheduleApptSubtitle = (a: SalonAppointment) => `${a.serviceName} · ${a.stylistName}`;
const getScheduleApptStartTimeLabel = (a: SalonAppointment) =>
  new Date(a.scheduledTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
const getScheduleMonthStripToneClass = (a: SalonAppointment) =>
  getScheduleStatusTheme(a.status).monthStripClass;

export const SalonScheduleView: React.FC<SalonScheduleViewProps> = ({
  tenant,
  isDarkMode,
  showKpiWidgets = true,
  selectedDate,
  onDateChange,
  calendarScale: controlledCalendarScale,
  onCalendarScaleChange,
  onNavigateToChats,
  onOpenAppointmentInPOS,
  prefillClient,
  onConsumePrefillClient,
  drilldown,
  onConsumeDrilldown,
}) => {
  const isDemoTenant = tenant?.slug === 'tharo-demo';
  const [activeDrilldownLabel, setActiveDrilldownLabel] = useState<string | null>(null);
  // Main View Mode Toggle: 'table' (default) vs 'calendar'
  const [viewMode, setViewMode] = useState<'calendar' | 'table'>('table');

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

  const [prevSelectedDateProp, setPrevSelectedDateProp] = useState(selectedDate);
  if (selectedDate !== prevSelectedDateProp) {
    setPrevSelectedDateProp(selectedDate);
    if (selectedDate && /^\d{4}-\d{2}-\d{2}$/.test(selectedDate)) {
      const [y, m, d] = selectedDate.split('-').map(Number);
      setCurrentCalendarDate(new Date(y, m - 1, d));
    }
  }

  const [nowTick, setNowTick] = useState<number>(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNowTick(Date.now()), 60000);
    return () => clearInterval(timer);
  }, []);

  const nowDate = useMemo(() => new Date(nowTick), [nowTick]);
  const todayIso = useMemo(() => toLocalIsoDate(nowDate), [nowDate]);
  const tomorrowIso = useMemo(() => {
    const next = new Date(nowDate);
    next.setDate(next.getDate() + 1);
    return toLocalIsoDate(next);
  }, [nowDate]);
  const nowMinutes = nowDate.getHours() * 60 + nowDate.getMinutes();

  const [businessHours, setBusinessHours] = useState<{ start: string; end: string }>({
    start: '09:00',
    end: '20:00',
  });

  // Selected Day ISO (local timezone safe)
  const selectedDayIso = useMemo(() => {
    return toLocalIsoDate(currentCalendarDate);
  }, [currentCalendarDate]);

  // Stylist Group Filter for Matrix Columns: 'all' | 'haircuts' | 'color_spa' | 'skin_nails'
  const [stylistCluster, setStylistCluster] = useState<StylistClusterFilter>('all');

  // Dynamic Stylists synced from /api/salon/staff (Staff & Shifts module)
  const [stylists, setStylists] = useState<SalonStylistConfig[]>(() =>
    isDemoTenant ? SALON_STYLISTS.map(s => ({ ...s, status: 'available' })) : []
  );

  // Separate Search & Filter States
  const [stylistFilter, setStylistFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [debouncedSearchTerm, setDebouncedSearchTerm] = useState<string>('');

  useEffect(() => {
    const trimmed = searchTerm.trim();
    const timer = window.setTimeout(() => {
      setDebouncedSearchTerm(trimmed ? searchTerm : '');
    }, trimmed ? 180 : 0);
    return () => window.clearTimeout(timer);
  }, [searchTerm]);
  const [tablePage, setTablePage] = useState<number>(1);
  const [scheduleSortField, setScheduleSortField] = useState<
    'scheduledTime' | 'clientName' | 'price' | 'status'
  >('scheduledTime');
  const [scheduleSortDirection, setScheduleSortDirection] = useState<'asc' | 'desc'>('asc');

  const handleScheduleSortColumn = (
    field: 'scheduledTime' | 'clientName' | 'price' | 'status'
  ) => {
    setTablePage(1);
    if (scheduleSortField === field) {
      setScheduleSortDirection((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setScheduleSortField(field);
      setScheduleSortDirection(field === 'price' ? 'desc' : 'asc');
    }
  };

  const [openFilterSections, setOpenFilterSections] = useState({
    status: true,
    sort: true,
    cluster: false,
    stylist: false,
  });

  const scheduleFilterResetKey = `${debouncedSearchTerm}|${statusFilter}|${stylistFilter}|${stylistCluster}`;
  const [prevScheduleFilterResetKey, setPrevScheduleFilterResetKey] = useState(scheduleFilterResetKey);
  if (scheduleFilterResetKey !== prevScheduleFilterResetKey) {
    setPrevScheduleFilterResetKey(scheduleFilterResetKey);
    setTablePage(1);
  }

  // Quick Dispatch Booking Link Modal State
  const [isQuickDispatchOpen, setIsQuickDispatchOpen] = useState<boolean>(false);
  const [quickClientName, setQuickClientName] = useState<string>('');
  const [quickClientPhone, setQuickClientPhone] = useState<string>('+91 ');
  const [quickServiceId, setQuickServiceId] = useState<string>('');
  const [quickStylistName, setQuickStylistName] = useState<string>('all');
  const [isSendingLink, setIsSendingLink] = useState<boolean>(false);

  // Mobile Schedule State
  const [mobileSelectedStylist, setMobileSelectedStylist] = useState<string>('all');
  const [mobileStatusTarget, setMobileStatusTarget] = useState<string>(isDemoTenant ? 'Rahul M.' : '');
  const [mobileBookedOnly, setMobileBookedOnly] = useState<boolean>(false);

  const tenantCacheId = tenant?.id || tenant?.slug;
  const cachedScheduleStaff = getSalonCached<SalonStaff[]>(buildSalonCacheKey(tenantCacheId, '/api/salon/staff'));
  const cachedScheduleServices = getSalonCached<SalonService[]>(
    buildSalonCacheKey(tenantCacheId, '/api/salon/services')
  );
  const cachedScheduleProducts = getSalonCached<SalonProduct[]>(
    buildSalonCacheKey(tenantCacheId, '/api/salon/products')
  );
  const cachedScheduleClients = getSalonCached<SalonClient[]>(
    buildSalonCacheKey(tenantCacheId, '/api/salon/clients')
  );
  const cachedTodayAppts = getSalonCached<SalonAppointment[]>(
    buildSalonCacheKey(tenantCacheId, `/api/salon/appointments?date=${toLocalIsoDate(new Date())}`)
  );

  // Appointments & Catalog State
  const [appointments, setAppointments] = useState<SalonAppointment[]>(() => {
    if (cachedTodayAppts) return cachedTodayAppts;
    return isDemoTenant ? getDemoAppointments() : [];
  });
  const [liveServices, setLiveServices] = useState<
    Array<{ id: string; name: string; price: number; durationMinutes: number; recommendedStylist: string; category?: string }>
  >(() => {
    if (cachedScheduleServices && cachedScheduleServices.length > 0) {
      const defSty = cachedScheduleStaff?.[0]?.name || '';
      return cachedScheduleServices.map((s) => ({
        id: s._id || s.name,
        name: s.name,
        price: Number(s.price) || 0,
        durationMinutes: Number(s.durationMinutes) || 45,
        recommendedStylist: defSty,
        category: s.category || 'Haircuts & Styling',
      }));
    }
    return isDemoTenant ? ALL_SALON_SERVICES : [];
  });
  const [servicesRecords, setServicesRecords] = useState<SalonService[]>(() => cachedScheduleServices || []);
  const [staffRecords, setStaffRecords] = useState<SalonStaff[]>(() =>
    cachedScheduleStaff ? cachedScheduleStaff.filter((s) => s.isActive !== false) : []
  );
  const [productsCatalog, setProductsCatalog] = useState<SalonProduct[]>(() => cachedScheduleProducts || []);
  const [clientsRecords, setClientsRecords] = useState<SalonClient[]>(() => cachedScheduleClients || []);
  const [salonPosMeta, setSalonPosMeta] = useState<{
    branchName: string;
    gstin: string;
    address: string;
    upiVpa: string;
  }>({
    branchName: tenant?.name || 'Tharo Salon & Spa',
    gstin: '',
    address: '',
    upiVpa: '',
  });
  const [knownClients, setKnownClients] = useState<Array<{ id: string; name: string; phone: string }>>([]);
  const [activeClientSuggestField, setActiveClientSuggestField] = useState<'dispatch' | 'booking' | null>(null);
  const dispatchClientInputRef = useRef<HTMLInputElement>(null);
  const bookingClientInputRef = useRef<HTMLInputElement>(null);
  const [clientSuggestCoords, setClientSuggestCoords] = useState<{
    top: number;
    left: number;
    width: number;
    maxHeight: number;
  } | null>(null);

  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [noticeToast, setNoticeToast] = useState<{
    id: string;
    message: string;
    tone: 'info' | 'success' | 'error';
  } | null>(null);
  const [holidayValidationError, setHolidayValidationError] = useState<SalonValidationError | null>(null);
  const [deleteTargetAppt, setDeleteTargetAppt] = useState<{
    appt: SalonAppointment;
    anchorEl?: HTMLElement | null;
    anchorRect?: DOMRect | null;
  } | null>(null);
  const [isDeletingAppt, setIsDeletingAppt] = useState<boolean>(false);
  const [waitlistRecovery, setWaitlistRecovery] = useState<{
    freedSlot: { date: string; time: string; stylistName: string };
    matches: Array<{
      _id: string;
      clientName: string;
      clientPhone: string;
      serviceName: string;
      stylistName: string;
      requestedDate: string;
      preferredTime: string;
      status: string;
    }>;
  } | null>(null);
  const [notifyingWaitlistId, setNotifyingWaitlistId] = useState<string | null>(null);

  // Modals
  const [isBookingModalOpen, setIsBookingModalOpen] = useState<boolean>(false);
  const [isHolidayOverrideBooking, setIsHolidayOverrideBooking] = useState<boolean>(false);
  const [isSubmittingBooking, setIsSubmittingBooking] = useState<boolean>(false);
  const [bookingSubmitError, setBookingSubmitError] = useState<string | null>(null);
  const [selectedAppointment, setSelectedAppointment] = useState<SalonAppointment | null>(null);
  const [mobileQuickViewAppt, setMobileQuickViewAppt] = useState<SalonAppointment | null>(null);

  const [bookingForm, setBookingForm] = useState<{
    clientName: string;
    clientPhone: string;
    serviceId: string;
    serviceName: string;
    price: number;
    durationMinutes: number;
    stylistName: string;
    date: string;
    timeStr: string;
    notes: string;
    cartLines: BookingCartLine[];
  }>(() => {
    const firstSrv = isDemoTenant ? ALL_SALON_SERVICES[0] : undefined;
    return {
      clientName: '',
      clientPhone: '+91 ',
      serviceId: firstSrv?.id || '',
      serviceName: firstSrv?.name || '',
      price: firstSrv?.price || 0,
      durationMinutes: firstSrv?.durationMinutes || 45,
      stylistName: firstSrv?.recommendedStylist || '',
      date: toLocalIsoDate(new Date()),
      timeStr: '10:00',
      notes: '',
      cartLines: firstSrv
        ? [
            {
              id: 'line-0',
              serviceId: firstSrv.id,
              serviceName: firstSrv.name,
              category: firstSrv.category,
              stylistName: firstSrv.recommendedStylist || '',
              chairNumber: 'Floor Chair',
              durationMinutes: firstSrv.durationMinutes || 45,
              bufferMinutes: 0,
              price: firstSrv.price || 0,
            },
          ]
        : [],
    };
  });

  // Reschedule & Assignment inside Details Drawer
  const [assignStylistVal, setAssignStylistVal] = useState<string>('');
  const [rescheduleDate, setRescheduleDate] = useState<string>(() => toLocalIsoDate(new Date()));
  const [rescheduleTimeStr, setRescheduleTimeStr] = useState<string>('10:00');
  const [rescheduleDuration, setRescheduleDuration] = useState<number>(45);
  const [rescheduleError, setRescheduleError] = useState<string | null>(null);
  const [isUpdatingSchedule, setIsUpdatingSchedule] = useState<boolean>(false);

  const showToast = useCallback((msg: string, tone: 'info' | 'success' | 'error' = 'info') => {
    setNoticeToast((prev) => {
      const prevSeq = prev?.id?.startsWith('sch-toast-')
        ? Number(prev.id.slice('sch-toast-'.length)) || 0
        : 0;
      return {
        id: `sch-toast-${prevSeq + 1}`,
        message: msg,
        tone,
      };
    });
  }, []);

  // ── SALON HOLIDAYS & OFF-DAYS STATE ──
  const activeTenantId = tenant?.id || getStoredTenantId() || '';

  // Specific Holiday Dates (persisted in localStorage per tenant)
  const [holidays, setHolidays] = useState<SalonHoliday[]>(() => {
    if (typeof window !== 'undefined' && activeTenantId) {
      try {
        const saved = localStorage.getItem(`tharo_salon_holidays_${activeTenantId}`);
        if (saved) return JSON.parse(saved);
      } catch { }
    }
    return isDemoTenant ? DEFAULT_SALON_HOLIDAYS : [];
  });

  // Weekly Recurring Off Days (0=Sun, 1=Mon, ..., 6=Sat; Salons traditionally closed on Mondays)
  const [weeklyOffDays, setWeeklyOffDays] = useState<number[]>(() => {
    if (typeof window !== 'undefined' && activeTenantId) {
      try {
        const saved = localStorage.getItem(`tharo_salon_weekly_offs_${activeTenantId}`);
        if (saved) return JSON.parse(saved);
      } catch { }
    }
    return isDemoTenant ? DEFAULT_WEEKLY_OFF_DAYS : [];
  });

  // Holiday Exceptions (dates exceptionally OPEN despite being a weekly off)
  const [holidayExceptions, setHolidayExceptions] = useState<string[]>(() => {
    if (typeof window !== 'undefined') {
      try {
        const saved = localStorage.getItem(`tharo_salon_holiday_exceptions_${activeTenantId}`);
        if (saved) return JSON.parse(saved);
      } catch { }
    }
    return [];
  });

  // Holiday Management Modal State
  const [isHolidayModalOpen, setIsHolidayModalOpen] = useState<boolean>(false);
  const [newHolidayDate, setNewHolidayDate] = useState<string>(toLocalIsoDate(new Date()));
  const [newHolidayName, setNewHolidayName] = useState<string>('');
  const [newHolidayFullDay, setNewHolidayFullDay] = useState<boolean>(true);
  const [newHolidayFrom, setNewHolidayFrom] = useState<string>('09:00');
  const [newHolidayTo, setNewHolidayTo] = useState<string>('14:00');

  // Unified Side Inspector Panel State (Split View beside Calendar, un-dimmed)
  const [detailsTab, setDetailsTab] = useState<'details' | 'reschedule'>('details');
  const [detailsPage, setDetailsPage] = useState<'overview' | 'history'>('overview');
  const [apptHistoryPage, setApptHistoryPage] = useState<number>(1);
  const [fetchedHistoryMap, setFetchedHistoryMap] = useState<Record<string, SalonClientTreatment[]>>({});
  const [loadingHistoryKey, setLoadingHistoryKey] = useState<string | null>(null);
  const apptHistoryBodyRef = useRef<HTMLDivElement | null>(null);
  const [completingAppointment, setCompletingAppointment] = useState<SalonAppointment | null>(null);
  const [savedReviewUrl, setSavedReviewUrl] = useState('');

  const activeSidePanel: 'booking' | 'details' | 'holidays' | 'dispatch' | 'complete' | null = isBookingModalOpen
    ? 'booking'
    : completingAppointment
      ? 'complete'
      : selectedAppointment
        ? 'details'
        : isHolidayModalOpen
          ? 'holidays'
          : isQuickDispatchOpen
            ? 'dispatch'
            : null;
  const isAnyPanelOpen = activeSidePanel !== null;

  const detailsSelectionKey =
    activeSidePanel === 'details' && selectedAppointment ? selectedAppointment._id : null;
  const [prevDetailsSelectionKey, setPrevDetailsSelectionKey] = useState<string | null>(null);
  if (detailsSelectionKey !== prevDetailsSelectionKey) {
    setPrevDetailsSelectionKey(detailsSelectionKey);
    setDetailsPage('overview');
    setApptHistoryPage(1);
    if (selectedAppointment) {
      setAssignStylistVal(selectedAppointment.stylistName || 'Rahul M.');
      setRescheduleDate(toLocalIsoDate(selectedAppointment.scheduledTime));
      setRescheduleTimeStr(
        formatMinutesToHHMM(parseLocalTimeMinutes(selectedAppointment.scheduledTime))
      );
      setRescheduleDuration(Number(selectedAppointment.durationMinutes) || 45);
    }
  }

  const apptHistoryPageSize = useInspectorSubpageSize(
    activeSidePanel === 'details' && detailsTab === 'details' && detailsPage === 'history',
    apptHistoryBodyRef
  );
  const [openStylistStatusMenuId, setOpenStylistStatusMenuId] = useState<string | null>(null);
  const [stylistMenuCoords, setStylistMenuCoords] = useState<{ top: number; left: number } | null>(null);

  useEffect(() => {
    if (!openStylistStatusMenuId) return;
    const handlePointerDown = (e: PointerEvent) => {
      const target = e.target as HTMLElement | null;
      if (target?.closest('[data-stylist-status-menu="true"]')) return;
      if (target?.closest('[data-stylist-status-portal="true"]')) return;
      setOpenStylistStatusMenuId(null);
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenStylistStatusMenuId(null);
    };
    const handleScroll = () => setOpenStylistStatusMenuId(null);
    window.addEventListener('pointerdown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('scroll', handleScroll, true);
    return () => {
      window.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('scroll', handleScroll, true);
    };
  }, [openStylistStatusMenuId]);

  const filterController = useSalonFilterController(
    'salon_schedule_left_rail_open',
    false,
    isAnyPanelOpen
  );
  const [toolbarWidth, setToolbarWidth] = useState<number>(0);
  const effectiveToolbarWidth =
    toolbarWidth > 0
      ? toolbarWidth
      : Math.max(
        320,
        filterController.canvasWidth -
        (filterController.isInlineDocked ? 266 : 0) -
        (isAnyPanelOpen ? 360 : 0)
      );
  // Keep 3-dots actions (Send Booking Link, Refresh, Table/Calendar) visible inline whenever
  // bar width >= 430px, keeping Layers & secondary text compact first when Booking drawer is open.
  const isOverflowMenuCompact = effectiveToolbarWidth < 430;
  const isScaleControlCompact =
    effectiveToolbarWidth < (isAnyPanelOpen ? 820 : 720);
  const isFilterToggleCompact =
    effectiveToolbarWidth < (isAnyPanelOpen ? 760 : 660);
  const isPrimaryButtonCompact =
    effectiveToolbarWidth < (isAnyPanelOpen ? 780 : 640);
  const scheduleCanvasRef = useRef<HTMLDivElement>(null);
  const dynamicPageSize = useSalonDynamicPageSize({
    layoutKey: 'schedule',
    viewMode: viewMode === 'table' ? 'table' : 'grid',
    isFilterRailDocked: filterController.isInlineDocked,
    isRightInspectorOpen: filterController.isRightDocked,
    hasKpiRow: showKpiWidgets,
    extraTopOffset: 0,
    tableRowHeight: 58,
    mobileCardHeight: 96,
    rowFillTolerance: 0.85,
    tableFillTolerance: 0.85,
    deterministicTransition: true,
    rightInspectorSize:
      activeSidePanel === 'booking' || activeSidePanel === 'complete' ? 'wide' : 'standard',
    containerRef: scheduleCanvasRef,
  });
  const handleCloseScheduleDrawer = () => {
    if (filterController.mode === 'docked') {
      filterController.toggleFilters();
    } else {
      filterController.closeOverlay();
    }
  };
  const activeScheduleFilterCount =
    ((viewMode === 'table' || calendarScale === 'day') &&
    stylistFilter === 'all' &&
    stylistCluster !== 'all'
      ? 1
      : 0) +
    (stylistFilter !== 'all' ? 1 : 0) +
    (statusFilter !== 'all' ? 1 : 0) +
    (viewMode === 'table' &&
    (scheduleSortField !== 'scheduledTime' || scheduleSortDirection !== 'asc')
      ? 1
      : 0);

  const handleSelectStylistFilter = useCallback((stylistName: string) => {
    setStylistFilter(stylistName);
    setMobileSelectedStylist(stylistName);
    if (stylistName !== 'all') {
      setMobileStatusTarget(stylistName);
    }
    setStylistCluster('all');
  }, []);

  const handleResetScheduleFilters = () => {
    setStylistCluster('all');
    setStylistFilter('all');
    setMobileSelectedStylist('all');
    setStatusFilter('all');
    setSearchTerm('');
    setScheduleSortField('scheduledTime');
    setScheduleSortDirection('asc');
    setTablePage(1);
    setActiveDrilldownLabel(null);
  };

  const closeAllPanels = useCallback(() => {
    setIsBookingModalOpen(false);
    setBookingSubmitError(null);
    setSelectedAppointment(null);
    setDetailsTab('details');
    setDetailsPage('overview');
    setApptHistoryPage(1);
    setCompletingAppointment(null);
    setIsHolidayModalOpen(false);
    setIsQuickDispatchOpen(false);
  }, []);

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
      // Retain clientRecords.treatmentHistory fallback gracefully
    } finally {
      setLoadingHistoryKey((curr) => (curr === clientId ? null : curr));
    }
  }, []);

  const openDetailsPanel = (appt: SalonAppointment) => {
    if (activeSidePanel === 'details' && selectedAppointment?._id === appt._id) {
      closeAllPanels();
      return;
    }
    closeAllPanels();
    setDetailsTab('details');
    setDetailsPage('overview');
    setApptHistoryPage(1);
    setAssignStylistVal(appt.stylistName || 'Rahul M.');
    setRescheduleDate(toLocalIsoDate(appt.scheduledTime));
    setRescheduleTimeStr(formatMinutesToHHMM(parseLocalTimeMinutes(appt.scheduledTime)));
    setRescheduleDuration(Number(appt.durationMinutes) || 45);
    setRescheduleError(null);
    setSelectedAppointment(appt);

    const cleanPhone = String(appt.clientPhone || '').replace(/\D/g, '').slice(-10);
    const matched = clientsRecords.find(
      (c) =>
        (appt.clientId && c._id === appt.clientId) ||
        (cleanPhone && c.phone.replace(/\D/g, '').slice(-10) === cleanPhone)
    );
    const targetClientId = appt.clientId || matched?._id || '';
    if (targetClientId && !targetClientId.startsWith('cli-')) {
      void loadClientHistoryById(targetClientId);
    }
  };

  const openDetailsPanelRef = useRef(openDetailsPanel);
  const onDateChangeRef = useRef(onDateChange);
  const setCalendarScaleRef = useRef(setCalendarScale);
  const onConsumeDrilldownRef = useRef(onConsumeDrilldown);

  useEffect(() => {
    openDetailsPanelRef.current = openDetailsPanel;
    onDateChangeRef.current = onDateChange;
    setCalendarScaleRef.current = setCalendarScale;
    onConsumeDrilldownRef.current = onConsumeDrilldown;
  });

  useEffect(() => {
    if (!drilldown) return;
    const timer = window.setTimeout(() => {
      if (drilldown.viewMode) {
        setViewMode(drilldown.viewMode);
      } else if (drilldown.statusFilter) {
        setViewMode('table');
      }
      if (drilldown.calendarScale) {
        setCalendarScaleRef.current(drilldown.calendarScale);
      }
      if (drilldown.date) {
        onDateChangeRef.current?.(drilldown.date);
      }
      if (drilldown.statusFilter) {
        setStatusFilter(drilldown.statusFilter);
        setTablePage(1);
      }
      setActiveDrilldownLabel(drilldown.label || null);

      if (drilldown.appointmentId) {
        const found = appointments.find((a) => a._id === drilldown.appointmentId);
        if (found) {
          openDetailsPanelRef.current(found);
        }
      }
      onConsumeDrilldownRef.current?.();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [drilldown, appointments]);

  useEffect(() => {
    if (!isAnyPanelOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        closeAllPanels();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isAnyPanelOpen, closeAllPanels]);

  const saveHolidays = (
    updatedHolidays: SalonHoliday[],
    updatedWeeklyOffs?: number[],
    updatedExceptions?: string[]
  ) => {
    const nextWeekly = updatedWeeklyOffs ?? weeklyOffDays;
    const nextExceptions = updatedExceptions ?? holidayExceptions;
    setHolidays(updatedHolidays);
    if (updatedWeeklyOffs) setWeeklyOffDays(updatedWeeklyOffs);
    if (updatedExceptions) setHolidayExceptions(updatedExceptions);

    if (typeof window !== 'undefined') {
      try {
        localStorage.setItem(`tharo_salon_holidays_${activeTenantId}`, JSON.stringify(updatedHolidays));
        localStorage.setItem(`tharo_salon_weekly_offs_${activeTenantId}`, JSON.stringify(nextWeekly));
        localStorage.setItem(`tharo_salon_holiday_exceptions_${activeTenantId}`, JSON.stringify(nextExceptions));
      } catch { }
    }

    apiClient('/api/salon/schedule/settings', {
      method: 'PUT',
      body: JSON.stringify({
        holidays: updatedHolidays,
        weeklyOffDays: nextWeekly,
        holidayWorkOverrides: nextExceptions,
      }),
    }).catch(() => { });
  };

  const tenantBranchFallback = tenant?.name || 'Tharo Salon & Spa';

  const fetchScheduleSettings = useCallback(async () => {
    try {
      const res = await apiClient<{
        success?: boolean;
        settings?: {
          holidays?: SalonHoliday[];
          weeklyOffDays?: number[];
          holidayWorkOverrides?: string[];
          upiVpa?: string;
          branchName?: string;
          gstin?: string;
          address?: string;
          reviewUrl?: string;
          googleProfile?: { reviewUrl?: string; mapsUrl?: string };
          businessHours?: { start?: string; end?: string };
        };
      }>('/api/salon/schedule/settings');
      if (!res?.settings) return;
      const s = res.settings;
      const loadedReview = s.reviewUrl || s.googleProfile?.reviewUrl || s.googleProfile?.mapsUrl || '';
      if (loadedReview) {
        setSavedReviewUrl(loadedReview);
      }
      setSalonPosMeta({
        branchName: s.branchName || tenantBranchFallback,
        gstin: s.gstin || '',
        address: s.address || '',
        upiVpa: s.upiVpa || '',
      });
      if (s.businessHours?.start || s.businessHours?.end) {
        setBusinessHours({
          start: s.businessHours.start || '09:00',
          end: s.businessHours.end || '20:00',
        });
      }
      if (Array.isArray(s.holidays)) {
        setHolidays(s.holidays);
        if (typeof window !== 'undefined') {
          try {
            localStorage.setItem(`tharo_salon_holidays_${activeTenantId}`, JSON.stringify(s.holidays));
          } catch { }
        }
      }
      if (Array.isArray(s.weeklyOffDays)) {
        setWeeklyOffDays(s.weeklyOffDays);
        if (typeof window !== 'undefined') {
          try {
            localStorage.setItem(`tharo_salon_weekly_offs_${activeTenantId}`, JSON.stringify(s.weeklyOffDays));
          } catch { }
        }
      }
      if (Array.isArray(s.holidayWorkOverrides)) {
        setHolidayExceptions(s.holidayWorkOverrides);
        if (typeof window !== 'undefined') {
          try {
            localStorage.setItem(`tharo_salon_holiday_exceptions_${activeTenantId}`, JSON.stringify(s.holidayWorkOverrides));
          } catch { }
        }
      }
    } catch {
      // Retain cached holidays when offline
    }
  }, [activeTenantId, tenantBranchFallback]);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active) void fetchScheduleSettings();
    });
    return () => {
      active = false;
    };
  }, [fetchScheduleSettings]);

  // Memoized Holiday / Off-Day lookup per holiday configuration
  const isDateHoliday = useCallback(
    (dateIso: string) =>
      evaluateSalonHolidayOnDate(dateIso, holidays, weeklyOffDays, holidayExceptions),
    [holidays, weeklyOffDays, holidayExceptions]
  );

  const closingMinutes = useMemo(
    () => parseHHMMToMinutes(businessHours.end || '20:00'),
    [businessHours.end]
  );

  const hasAnyOpenSlotToday = useMemo(() => {
    const todayClosure = evaluateSalonHolidayOnDate(
      todayIso,
      holidays,
      weeklyOffDays,
      holidayExceptions
    );
    if (todayClosure?.isFullDay) return false;
    for (const hour of OPERATING_HOURS) {
      for (const q of QUARTER_OFFSETS) {
        const startMin = hour * 60 + q;
        if (
          startMin >= nowMinutes &&
          startMin < closingMinutes &&
          !isIntervalBlockedByHoliday(startMin, 15, todayClosure)
        ) {
          return true;
        }
      }
    }
    return false;
  }, [todayIso, nowMinutes, closingMinutes, holidays, weeklyOffDays, holidayExceptions]);

  const minBookingDate = hasAnyOpenSlotToday ? todayIso : tomorrowIso;

  const getNextBookableDate = useCallback((preferredIso?: string): string => {
    const startIso =
      preferredIso && /^\d{4}-\d{2}-\d{2}$/.test(preferredIso) && preferredIso >= minBookingDate
        ? preferredIso
        : minBookingDate;
    const [y, m, d] = startIso.split('-').map(Number);
    const cursor = new Date(y, m - 1, d);
    for (let i = 0; i < 60; i++) {
      const iso = toLocalIsoDate(cursor);
      const closure = isDateHoliday(iso);
      if (!closure?.isFullDay) return iso;
      cursor.setDate(cursor.getDate() + 1);
    }
    return startIso;
  }, [isDateHoliday, minBookingDate]);

  const getPickerDateStatus = (dateIso: string) => {
    if (!dateIso || dateIso < todayIso) return null;
    const h = isDateHoliday(dateIso);
    if (!h) return null;
    if (!h.isFullDay) {
      return {
        isHalfDay: true,
        label: `${h.name} (Closed ${h.closedFrom}–${h.closedTo})`,
      };
    }
    return { isClosed: true, label: h.name };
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

  const handleAddCustomHoliday = (e: React.FormEvent<HTMLFormElement> | React.MouseEvent<HTMLElement>) => {
    e.preventDefault();
    const scopeEl =
      (e.currentTarget.closest?.('[data-holiday-add-block="true"]') as HTMLElement | null) ||
      (e.currentTarget as HTMLElement);
    const dateTriggerEl =
      scopeEl?.querySelector<HTMLElement>('[data-date-picker-trigger="true"]') || null;
    if (!newHolidayDate || !/^\d{4}-\d{2}-\d{2}$/.test(newHolidayDate)) {
      dateTriggerEl?.focus({ preventScroll: true });
      setHolidayValidationError({
        anchorEl: dateTriggerEl,
        fieldLabel: 'Holiday Date',
        message: 'Select Holiday Date',
      });
      return;
    }
    if (newHolidayDate < todayIso) {
      dateTriggerEl?.focus({ preventScroll: true });
      setHolidayValidationError({
        anchorEl: dateTriggerEl,
        fieldLabel: 'Holiday Date',
        message: 'Choose today or an upcoming date',
      });
      return;
    }
    setHolidayValidationError(null);
    const name = newHolidayName.trim() || 'Salon Holiday';
    const nextEntry: SalonHoliday = newHolidayFullDay
      ? { date: newHolidayDate, name, isFullDay: true }
      : {
        date: newHolidayDate,
        name,
        isFullDay: false,
        closedFrom: newHolidayFrom || '09:00',
        closedTo: newHolidayTo && newHolidayTo > (newHolidayFrom || '09:00') ? newHolidayTo : '14:00',
      };
    const existingIndex = holidays.findIndex(h => h.date === newHolidayDate);
    let updated: SalonHoliday[];
    if (existingIndex >= 0) {
      updated = holidays.map((h, i) => (i === existingIndex ? nextEntry : h));
    } else {
      updated = [...holidays, nextEntry].sort((a, b) => a.date.localeCompare(b.date));
    }
    const updatedExceptions = holidayExceptions.filter(d => d !== newHolidayDate);
    saveHolidays(updated, weeklyOffDays, updatedExceptions);
    showToast(
      newHolidayFullDay
        ? `Added Holiday: "${name}" on ${newHolidayDate}`
        : `Added Half Day: "${name}" (${nextEntry.closedFrom}–${nextEntry.closedTo}) on ${newHolidayDate}`
    );
    setNewHolidayName('');
    setNewHolidayFullDay(true);
  };

  const handleDeleteHoliday = (dateIso: string) => {
    const updated = holidays.filter(h => h.date !== dateIso);
    saveHolidays(updated, weeklyOffDays, holidayExceptions);
    showToast(`Holiday for ${dateIso} removed`);
  };

  // Current selected day's holiday status (selectedDayHoliday tracks full-day closures; half-days block only closed hours)
  const selectedDayClosure = useMemo(() => {
    return isDateHoliday(selectedDayIso);
  }, [selectedDayIso, isDateHoliday]);

  const selectedDayHoliday = useMemo(() => {
    return selectedDayClosure?.isFullDay ? selectedDayClosure : null;
  }, [selectedDayClosure]);

  // Fetch active stylists & services strictly via authenticated apiClient
  const fetchStylists = useCallback(async () => {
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

      const authData = await apiClient<{ success?: boolean; staff?: SalonStaff[] }>('/api/salon/staff');
      if (authData?.staff) {
        setSalonCached(buildSalonCacheKey(tenantCacheId, '/api/salon/staff'), authData.staff);
        addStaffList(authData.staff);
        setStaffRecords(authData.staff.filter((s) => s.isActive !== false));
      }

      if (mergedMap.size > 0) {
        setStylists(Array.from(mergedMap.values()));
      }
    } catch {
      // Retain existing stylists list on failure
    }
  }, []);

  const stylistsRef = useRef(stylists);
  useEffect(() => {
    stylistsRef.current = stylists;
  }, [stylists]);

  const fetchServicesCatalog = useCallback(async () => {
    try {
      const res = await apiClient<{ success?: boolean; services?: SalonService[] }>('/api/salon/services');
      if (res?.services && (res.services.length > 0 || !isDemoTenant)) {
        setSalonCached(buildSalonCacheKey(tenantCacheId, '/api/salon/services'), res.services);
        setServicesRecords(res.services);
        const defaultStylistName = stylistsRef.current[0]?.name || '';
        const mapped = res.services.map((s) => ({
          id: s._id || s.name,
          name: s.name,
          price: Number(s.price) || 0,
          durationMinutes: Number(s.durationMinutes) || 45,
          recommendedStylist: defaultStylistName,
          category: s.category || 'Haircuts & Styling',
        }));
        setLiveServices(mapped);
      }
    } catch {
      if (!isDemoTenant) setLiveServices([]);
    }
  }, [isDemoTenant, tenantCacheId]);

  const fetchProductsCatalog = useCallback(async () => {
    try {
      const res = await apiClient<{ success?: boolean; products?: SalonProduct[] }>('/api/salon/products');
      if (res?.products) {
        setSalonCached(buildSalonCacheKey(tenantCacheId, '/api/salon/products'), res.products);
        setProductsCatalog(res.products);
      }
    } catch {
      // Retain existing retail catalog
    }
  }, [tenantCacheId]);

  const fetchKnownClients = useCallback(async () => {
    try {
      const res = await apiClient<{ success?: boolean; clients?: SalonClient[] }>('/api/salon/clients');
      if (res?.clients && Array.isArray(res.clients)) {
        setSalonCached(buildSalonCacheKey(tenantCacheId, '/api/salon/clients'), res.clients);
        setClientsRecords(res.clients);
        setKnownClients(
          res.clients
            .filter((c) => c.name && c.phone)
            .map((c) => ({ id: c._id || `${c.name}-${c.phone}`, name: c.name, phone: c.phone }))
        );
      }
    } catch {
      // Fallback gracefully to scheduled appointment client directory
    }
  }, [tenantCacheId]);

  const clientDirectoryOptions = useMemo(() => {
    const seen = new Map<string, { id: string; name: string; phone: string }>();
    const addEntry = (id: string, name?: string, phone?: string) => {
      const trimmedName = (name || '').trim();
      const trimmedPhone = (phone || '').trim();
      if (!trimmedName) return;
      const phoneDigits = trimmedPhone.replace(/\D/g, '').slice(-10);
      const dedupeKey = phoneDigits || trimmedName.toLowerCase();
      if (!seen.has(dedupeKey)) {
        seen.set(dedupeKey, { id, name: trimmedName, phone: trimmedPhone });
      }
    };
    knownClients.forEach((c) => addEntry(c.id, c.name, c.phone));
    appointments.forEach((a) => addEntry(a._id, a.clientName, a.clientPhone));
    return Array.from(seen.values()).sort((a, b) => a.name.localeCompare(b.name));
  }, [knownClients, appointments]);

  const getMatchingClients = (query: string) => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    const digits = q.replace(/\D/g, '');
    return clientDirectoryOptions
      .filter((c) => {
        if (c.name.toLowerCase().includes(q)) return true;
        if (digits && c.phone.replace(/\D/g, '').includes(digits)) return true;
        return false;
      })
      .slice(0, 5);
  };

  // Fetch appointments scoped for current day / week / month
  const fetchAppointments = useCallback(async () => {
    let queryStr = `date=${selectedDayIso}`;
    if (calendarScale === 'week') {
      const d = new Date(currentCalendarDate);
      const day = d.getDay();
      const diff = d.getDate() - day + (day === 0 ? -6 : 1);
      const mon = new Date(d.getFullYear(), d.getMonth(), diff);
      const sun = new Date(mon);
      sun.setDate(mon.getDate() + 6);
      queryStr = `startDate=${toLocalIsoDate(mon)}&endDate=${toLocalIsoDate(sun)}`;
    } else if (calendarScale === 'month') {
      const first = new Date(currentCalendarDate.getFullYear(), currentCalendarDate.getMonth(), 1);
      const last = new Date(currentCalendarDate.getFullYear(), currentCalendarDate.getMonth() + 1, 0);
      queryStr = `startDate=${toLocalIsoDate(first)}&endDate=${toLocalIsoDate(last)}`;
    }
    const cacheKey = buildSalonCacheKey(tenantCacheId, `/api/salon/appointments?${queryStr}`);
    const cached = getSalonCached<SalonAppointment[]>(cacheKey);
    if (cached) {
      setAppointments(cached);
    } else {
      setIsLoading(true);
    }
    try {
      const res = await apiClient<{ success?: boolean; appointments?: SalonAppointment[] }>(
        `/api/salon/appointments?${queryStr}`
      );
      if (res && Array.isArray(res.appointments)) {
        setSalonCached(cacheKey, res.appointments);
        setAppointments(res.appointments);
      }
    } catch {
      // Fallback
    } finally {
      setIsLoading(false);
    }
  }, [selectedDayIso, calendarScale, currentCalendarDate, tenantCacheId]);

  const handleRefreshAll = async () => {
    await Promise.all([
      fetchAppointments(),
      fetchStylists(),
      fetchServicesCatalog(),
      fetchProductsCatalog(),
      fetchKnownClients(),
      fetchScheduleSettings(),
    ]);
  };

  const salonDataSyncHandlersRef = useRef({
    fetchAppointments,
    fetchScheduleSettings,
  });
  useEffect(() => {
    salonDataSyncHandlersRef.current = {
      fetchAppointments,
      fetchScheduleSettings,
    };
  }, [fetchAppointments, fetchScheduleSettings]);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (!active) return;
      void fetchStylists();
      void fetchServicesCatalog();
      void fetchProductsCatalog();
      void fetchKnownClients();
    });
    const onStaffUpdated = () => void fetchStylists();
    const onInventoryUpdated = () => {
      void fetchProductsCatalog();
    };
    const onSalonDataUpdated = () => {
      void salonDataSyncHandlersRef.current.fetchAppointments();
      void fetchStylists();
      void fetchServicesCatalog();
      void fetchProductsCatalog();
      void fetchKnownClients();
      void salonDataSyncHandlersRef.current.fetchScheduleSettings();
    };
    window.addEventListener('salon-staff-updated', onStaffUpdated);
    window.addEventListener('salon-inventory-updated', onInventoryUpdated);
    window.addEventListener('salon-data-updated', onSalonDataUpdated);
    window.addEventListener('focus', onStaffUpdated);
    return () => {
      active = false;
      window.removeEventListener('salon-staff-updated', onStaffUpdated);
      window.removeEventListener('salon-inventory-updated', onInventoryUpdated);
      window.removeEventListener('salon-data-updated', onSalonDataUpdated);
      window.removeEventListener('focus', onStaffUpdated);
    };
  }, [
    fetchKnownClients,
    fetchProductsCatalog,
    fetchServicesCatalog,
    fetchStylists,
  ]);

  const currentMonthKey = `${currentCalendarDate.getFullYear()}-${currentCalendarDate.getMonth()}`;

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active) void fetchAppointments();
    });
    return () => {
      active = false;
    };
  }, [selectedDayIso, calendarScale, currentMonthKey, fetchAppointments]);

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
    const prevStatus = stylist.status || 'available';
    setStylists(prev =>
      prev.map(s => (s.name === stylist.name || s.id === stylist.id ? { ...s, status: newStatus } : s))
    );

    const statusLabel = newStatus === 'available' ? 'Available' : newStatus === 'in_chair' ? 'On Chair' : 'Absent';
    showToast(`${stylist.name} marked ${statusLabel}`, 'success');

    try {
      await apiClient('/api/salon/staff/status', {
        method: 'PATCH',
        body: JSON.stringify({ staffId: stylist.id, name: stylist.name, status: newStatus })
      });
      window.dispatchEvent(new CustomEvent('salon-staff-updated'));
    } catch {
      setStylists(prev =>
        prev.map(s => (s.name === stylist.name || s.id === stylist.id ? { ...s, status: prevStatus } : s))
      );
      showToast(`Could not update ${stylist.name}'s availability. Reverted.`, 'error');
    }
  };

  const getPublicBookingUrl = () => {
    const origin = typeof window !== 'undefined' ? window.location.origin : 'http://localhost:3000';
    const slug = tenant?.slug ? `${tenant.slug}-salon` : 'tharo-salon';
    const params = new URLSearchParams();
    if (quickServiceId) {
      const srv = liveServices.find(s => s.id === quickServiceId) || ALL_SALON_SERVICES.find(s => s.id === quickServiceId);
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
      } catch { }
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
      } catch { }
      showToast(res?.message || `Booking link sent to ${quickClientName.trim() || cleanedPhone} & copied!`);
      setQuickClientName('');
      setQuickClientPhone('+91 ');
      setIsQuickDispatchOpen(false);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Error';
      showToast(`Could not send WhatsApp link: ${msg}`);
    } finally {
      setIsSendingLink(false);
    }
  };

  const matchesStylistCluster = useCallback(
    (stylistName: string, cluster: StylistClusterFilter): boolean => {
      if (cluster === 'all') return true;
      const matchedStylist = stylists.find(
        (s) => s.name === stylistName || s.id === stylistName
      );
      if (!matchedStylist) return false;
      return stylistConfigMatchesCluster(matchedStylist, cluster);
    },
    [stylists]
  );

  // Determine Stylists columns to display in Matrix View (from live Staff & Shifts roster)
  const displayedStylists = useMemo(() => {
    if (stylistFilter !== 'all') {
      const single = stylists.find(s => s.name === stylistFilter || s.id === stylistFilter);
      return single ? [single] : stylists;
    }
    if (stylistCluster !== 'all') {
      const matched = stylists.filter(s => matchesStylistCluster(s.name, stylistCluster));
      return matched.length > 0 ? matched : stylists;
    }
    return stylists;
  }, [stylists, stylistCluster, stylistFilter, matchesStylistCluster]);

  // Pre-indexed active occupied intervals per date -> stylist for O(1) availability checks
  const activeOccupiedIntervalsByDateAndStylist = useMemo(() => {
    const byDate = new Map<
      string,
      Map<string, Array<{ id: string; startMin: number; endMin: number }>>
    >();
    for (const appt of appointments) {
      if (appt.status === 'cancelled' || appt.status === 'no_show') continue;
      const dateIso = toLocalIsoDate(appt.scheduledTime);
      if (!dateIso) continue;
      const startMin = parseLocalTimeMinutes(appt.scheduledTime);
      const endMin = startMin + (Number(appt.durationMinutes) || 45);
      let byStylist = byDate.get(dateIso);
      if (!byStylist) {
        byStylist = new Map();
        byDate.set(dateIso, byStylist);
      }
      const list = byStylist.get(appt.stylistName);
      const entry = { id: appt._id, startMin, endMin };
      if (list) list.push(entry);
      else byStylist.set(appt.stylistName, [entry]);
    }
    return byDate;
  }, [appointments]);

  // Filtered & Sorted Appointments
  const filteredAppointments = useMemo(() => {
    const query = debouncedSearchTerm.trim().toLowerCase();
    const filtered = appointments.filter(appt => {
      if (query) {
        const matchesClient = appt.clientName.toLowerCase().includes(query);
        const matchesPhone = appt.clientPhone.toLowerCase().includes(query);
        const matchesService = appt.serviceName.toLowerCase().includes(query);
        if (!matchesClient && !matchesPhone && !matchesService) return false;
      }

      if (statusFilter === 'unbilled') {
        if (!(appt.status === 'completed' && !appt.crmRecordedByInvoice)) return false;
      } else if (statusFilter === 'cancelled_or_no_show') {
        if (appt.status !== 'cancelled' && appt.status !== 'no_show') return false;
      } else if (statusFilter !== 'all' && appt.status !== statusFilter) {
        return false;
      }

      if (stylistFilter !== 'all' && appt.stylistName !== stylistFilter) {
        return false;
      }

      if (
        stylistFilter === 'all' &&
        stylistCluster !== 'all' &&
        !matchesStylistCluster(appt.stylistName, stylistCluster)
      ) {
        return false;
      }

      return true;
    });

    const directionFactor = scheduleSortDirection === 'asc' ? 1 : -1;
    return [...filtered].sort((a, b) => {
      if (scheduleSortField === 'clientName') {
        return (a.clientName || '').localeCompare(b.clientName || '') * directionFactor;
      }
      if (scheduleSortField === 'price') {
        return ((Number(a.price) || 0) - (Number(b.price) || 0)) * directionFactor;
      }
      if (scheduleSortField === 'status') {
        return (a.status || '').localeCompare(b.status || '') * directionFactor;
      }
      return (
        (new Date(a.scheduledTime).getTime() - new Date(b.scheduledTime).getTime()) *
        directionFactor
      );
    });
  }, [
    appointments,
    debouncedSearchTerm,
    statusFilter,
    stylistFilter,
    stylistCluster,
    viewMode,
    calendarScale,
    matchesStylistCluster,
    scheduleSortField,
    scheduleSortDirection,
  ]);

  // Pre-indexed sorted appointment maps by date & by (date, stylist) to eliminate N*M scans
  const { filteredApptsByDateMap, filteredApptsByDateAndStylistMap } = useMemo(() => {
    const byDate = new Map<string, SalonAppointment[]>();
    const byDateStylist = new Map<string, SalonAppointment[]>();
    const sortedByTime = [...filteredAppointments].sort(
      (a, b) => new Date(a.scheduledTime).getTime() - new Date(b.scheduledTime).getTime()
    );
    for (const appt of sortedByTime) {
      const iso = toLocalIsoDate(appt.scheduledTime);
      if (!iso) continue;
      const dateList = byDate.get(iso);
      if (dateList) dateList.push(appt);
      else byDate.set(iso, [appt]);

      const dsKey = `${iso}::${appt.stylistName}`;
      const dsList = byDateStylist.get(dsKey);
      if (dsList) dsList.push(appt);
      else byDateStylist.set(dsKey, [appt]);
    }
    return {
      filteredApptsByDateMap: byDate,
      filteredApptsByDateAndStylistMap: byDateStylist,
    };
  }, [filteredAppointments]);

  useSalonAnchorPage({
    items: filteredAppointments,
    getItemId: (appt) => appt._id,
    activeId: activeSidePanel === 'details' ? selectedAppointment?._id : null,
    pageSize: dynamicPageSize,
    currentPage: tablePage,
    onPageChange: setTablePage,
    isActive: viewMode === 'table',
  });

  const { pagedItems: paginatedAppointments, safePage: safeTablePage } = useMemo(
    () => paginateSalonItems(filteredAppointments, tablePage, dynamicPageSize),
    [filteredAppointments, tablePage, dynamicPageSize]
  );

  const scheduleFacetCounts = useMemo(() => {
    const statuses: Record<string, number> = {
      all: appointments.length,
      booked: 0,
      confirmed: 0,
      checked_in: 0,
      in_chair: 0,
      completed: 0,
      unbilled: 0,
      pending: 0,
      no_show: 0,
      cancelled: 0,
      cancelled_or_no_show: 0,
    };
    const byStylist: Record<string, number> = { all: appointments.length };
    appointments.forEach(a => {
      statuses[a.status] = (statuses[a.status] || 0) + 1;
      if (a.status === 'completed' && !a.crmRecordedByInvoice) {
        statuses.unbilled = (statuses.unbilled || 0) + 1;
      }
      if (a.status === 'cancelled' || a.status === 'no_show') {
        statuses.cancelled_or_no_show = (statuses.cancelled_or_no_show || 0) + 1;
      }
      byStylist[a.stylistName] = (byStylist[a.stylistName] || 0) + 1;
    });
    return { statuses, byStylist };
  }, [appointments]);

  // Base appointments matching search & status (ignoring stylistFilter) for selected day stats & mobile counts (empty on holidays)
  const selectedDayAllStylistAppts = useMemo(() => {
    if (selectedDayHoliday) return [];
    const query = debouncedSearchTerm.trim().toLowerCase();
    return appointments
      .filter(appt => {
        if (query) {
          const matchesClient = appt.clientName.toLowerCase().includes(query);
          const matchesPhone = appt.clientPhone.toLowerCase().includes(query);
          const matchesService = appt.serviceName.toLowerCase().includes(query);
          if (!matchesClient && !matchesPhone && !matchesService) return false;
        }
        if (statusFilter === 'unbilled') {
          if (!(appt.status === 'completed' && !appt.crmRecordedByInvoice)) return false;
        } else if (statusFilter === 'cancelled_or_no_show') {
          if (appt.status !== 'cancelled' && appt.status !== 'no_show') return false;
        } else if (statusFilter !== 'all' && appt.status !== statusFilter) {
          return false;
        }
        return toLocalIsoDate(appt.scheduledTime) === selectedDayIso;
      })
      .sort((a, b) => new Date(a.scheduledTime).getTime() - new Date(b.scheduledTime).getTime());
  }, [appointments, debouncedSearchTerm, statusFilter, selectedDayIso, selectedDayHoliday]);

  const selectedDayStylistCountMap = useMemo(() => {
    const counts = new Map<string, number>();
    if (selectedDayHoliday) return counts;
    for (const appt of selectedDayAllStylistAppts) {
      counts.set(appt.stylistName, (counts.get(appt.stylistName) || 0) + 1);
    }
    return counts;
  }, [selectedDayAllStylistAppts, selectedDayHoliday]);

  const selectedDayPulse = useMemo(() => {
    if (selectedDayHoliday) {
      return {
        total: 0,
        inChair: 0,
        confirmed: 0,
        unconfirmed: 0,
        checkedIn: 0,
        completed: 0,
        unbilledCompleted: 0,
        cancelled: 0,
        lostCancelValue: 0,
        revenue: 0,
        realizedRevenue: 0,
        openChairHours: 0,
      };
    }
    const cancelledList = selectedDayAllStylistAppts.filter(
      (a) => a.status === 'cancelled' || a.status === 'no_show'
    );
    const active = selectedDayAllStylistAppts.filter(
      (a) => a.status !== 'cancelled' && a.status !== 'no_show'
    );
    const inChair = active.filter((a) => a.status === 'in_chair').length;
    const confirmed = active.filter((a) => a.status === 'confirmed').length;
    const unconfirmed = active.filter((a) => a.status === 'pending' || a.status === 'booked').length;
    const checkedIn = active.filter((a) => a.status === 'checked_in').length;
    const completedList = active.filter((a) => a.status === 'completed');
    const completed = completedList.length;
    const unbilledCompleted = completedList.filter((a) => !a.crmRecordedByInvoice).length;
    const revenue = active.reduce((sum, a) => sum + (a.price || 0), 0);
    const realizedRevenue = active
      .filter((a) => a.status === 'completed' || a.status === 'in_chair')
      .reduce((sum, a) => sum + (a.price || 0), 0);
    const lostCancelValue = cancelledList.reduce((sum, a) => sum + (a.price || 0), 0);
    const bookedMinutes = active.reduce((sum, a) => sum + (a.durationMinutes || 45), 0);
    const activeStylistCount = stylists.filter((s) => s.status !== 'off_duty').length;
    const openChairHours = Math.max(
      0,
      Math.round(((activeStylistCount * 9 * 60 - bookedMinutes) / 60) * 10) / 10
    );
    return {
      total: active.length,
      inChair,
      confirmed,
      unconfirmed,
      checkedIn,
      completed,
      unbilledCompleted,
      cancelled: cancelledList.length,
      lostCancelValue,
      revenue,
      realizedRevenue,
      openChairHours,
    };
  }, [selectedDayAllStylistAppts, selectedDayHoliday, stylists]);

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
        : filteredApptsByDateMap.get(iso) || [];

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
  }, [currentCalendarDate, selectedDayIso, todayIso, filteredApptsByDateMap, isDateHoliday]);

  const monthCalendarGridItems = useMemo(
    () =>
      monthGridDays.map(cell => {
        const cellHoliday = isDateHoliday(cell.iso);
        const showFullHoliday =
          cell.isCurrentMonth && cell.iso >= todayIso && Boolean(cellHoliday?.isFullDay);
        const showHalfDay =
          cell.isCurrentMonth &&
          cell.iso >= todayIso &&
          Boolean(cellHoliday && !cellHoliday.isFullDay);
        return {
          iso: cell.iso,
          dayNumber: cell.dayNumber,
          dateObj: cell.date,
          isCurrentMonth: cell.isCurrentMonth,
          isToday: cell.isToday,
          isSelected: cell.isSelected,
          holidayLabel: showFullHoliday && cellHoliday ? cellHoliday.name : undefined,
          halfDayLabel:
            showHalfDay && cellHoliday?.closedFrom && cellHoliday?.closedTo
              ? `Half Day · ${cellHoliday.closedFrom}–${cellHoliday.closedTo}`
              : undefined,
          events: cell.appointments,
        };
      }),
    [monthGridDays, isDateHoliday, todayIso]
  );

  // Selected Day's appointments for Mobile Agenda & Week List (zero appointments on holidays)
  const dayAppointments = useMemo(() => {
    if (selectedDayHoliday) return [];
    if (mobileSelectedStylist !== 'all') {
      return filteredApptsByDateAndStylistMap.get(`${selectedDayIso}::${mobileSelectedStylist}`) || [];
    }
    return filteredApptsByDateMap.get(selectedDayIso) || [];
  }, [filteredApptsByDateMap, filteredApptsByDateAndStylistMap, selectedDayIso, mobileSelectedStylist, selectedDayHoliday]);

  const dayAppointmentsByHourMap = useMemo(() => {
    const byHour = new Map<number, SalonAppointment[]>();
    for (const appt of dayAppointments) {
      const hour = new Date(appt.scheduledTime).getHours();
      if (Number.isNaN(hour)) continue;
      const list = byHour.get(hour);
      if (list) list.push(appt);
      else byHour.set(hour, [appt]);
    }
    return byHour;
  }, [dayAppointments]);

  const formatTimeDisplay = (dateInput: string | Date) => {
    const d = new Date(dateInput);
    return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  };

  // Semantic multi-stop status gradients (Calendar) & matching high-contrast pills (Table/Mobile/Drawer)
  const getEventCardStyles = (status: string) =>
    getScheduleStatusTheme(status).cardGradientClass;

  const getStatusBadgeStyles = (status: string) =>
    getScheduleStatusTheme(status).badgeClass;

  // CHECK STYLIST AVAILABILITY FOR AN EXACT SUB-HOUR MINUTE INTERVAL (plus past dates/times & full/half-day closures)
  const checkIntervalBusy = useCallback((
    startMin: number,
    durationMin: number,
    stylistName: string,
    dateStr: string,
    excludeApptId?: string
  ) => {
    if (dateStr < todayIso) return true;
    if (dateStr === todayIso && startMin < nowMinutes) return true;

    const dur = Math.max(10, Number(durationMin) || 30);
    const dateClosure = isDateHoliday(dateStr);
    if (dateClosure?.isFullDay) return true;
    if (dateClosure && !dateClosure.isFullDay && isIntervalBlockedByHoliday(startMin, dur, dateClosure)) {
      return true;
    }

    const intervals = activeOccupiedIntervalsByDateAndStylist.get(dateStr)?.get(stylistName);
    if (!intervals || intervals.length === 0) return false;

    const endMin = startMin + dur;
    for (const iv of intervals) {
      if (excludeApptId && iv.id === excludeApptId) continue;
      if (startMin < iv.endMin && endMin > iv.startMin) return true;
    }
    return false;
  }, [todayIso, nowMinutes, isDateHoliday, activeOccupiedIntervalsByDateAndStylist]);

  // Returns true only when all 4 quarter-hour slots in an hour are unavailable for the given duration
  const checkSlotBusy = (
    hour: number,
    stylistName: string,
    dateStr: string,
    durationMin: number = 30
  ) => {
    return QUARTER_OFFSETS.every(qMin =>
      checkIntervalBusy(hour * 60 + qMin, durationMin, stylistName, dateStr)
    );
  };

  const getFirstOpenQuarterInHour = useCallback((
    hour: number,
    stylistName: string,
    dateStr: string,
    durationMin: number = 30
  ): string | null => {
    for (const qMin of QUARTER_OFFSETS) {
      const startMin = hour * 60 + qMin;
      if (!checkIntervalBusy(startMin, durationMin, stylistName, dateStr)) {
        return formatMinutesToHHMM(startMin);
      }
    }
    return null;
  }, [checkIntervalBusy]);

  const findFirstOpenBookingSlot = useCallback((
    stylistName: string,
    dateStr: string,
    durationMin: number = 30
  ): string | null => {
    for (const hour of OPERATING_HOURS) {
      const open = getFirstOpenQuarterInHour(hour, stylistName, dateStr, durationMin);
      if (open) return open;
    }
    return null;
  }, [getFirstOpenQuarterInHour]);

  useEffect(() => {
    if (!prefillClient) return;
    const rafId = window.requestAnimationFrame(() => {
      const activeStylists = stylists.filter(s => s.status !== 'off_duty');
      const defaultSrv = liveServices[0] || ALL_SALON_SERVICES[0];
      const resolvedDate = getNextBookableDate(selectedDayIso);
      let chosenStylist = activeStylists[0]?.name || stylists[0]?.name || 'Rahul M.';
      let chosenTime = findFirstOpenBookingSlot(chosenStylist, resolvedDate, defaultSrv.durationMinutes);
      if (!chosenTime) {
        for (const s of activeStylists) {
          const candidateSlot = findFirstOpenBookingSlot(s.name, resolvedDate, defaultSrv.durationMinutes);
          if (candidateSlot) {
            chosenStylist = s.name;
            chosenTime = candidateSlot;
            break;
          }
        }
      }
      const defaultRec = servicesRecords.find((s) => (s._id || s.name) === defaultSrv.id || s.name === defaultSrv.name);
      setBookingForm({
        clientName: prefillClient.name || '',
        clientPhone: prefillClient.phone || '+91 ',
        serviceId: defaultSrv.id,
        serviceName: defaultSrv.name,
        price: defaultSrv.price,
        durationMinutes: defaultSrv.durationMinutes,
        stylistName: chosenStylist,
        date: resolvedDate,
        timeStr: chosenTime || '10:00',
        notes: '',
        cartLines: [
          {
            id: `line-${Date.now()}`,
            serviceId: defaultSrv.id,
            serviceName: defaultSrv.name,
            category: defaultSrv.category || defaultRec?.category || 'Haircuts & Styling',
            stylistName: chosenStylist,
            chairNumber: 'Floor Chair',
            durationMinutes: defaultSrv.durationMinutes,
            bufferMinutes: 0,
            price: defaultSrv.price,
            gstRate: defaultRec?.gstRate,
            taxInclusive: defaultRec?.taxInclusive,
          },
        ],
      });
      closeAllPanels();
      setBookingSubmitError(null);
      setIsBookingModalOpen(true);
      onConsumePrefillClient?.();
    });
    return () => window.cancelAnimationFrame(rafId);
  }, [
    prefillClient,
    stylists,
    liveServices,
    selectedDayIso,
    getNextBookableDate,
    findFirstOpenBookingSlot,
    closeAllPanels,
    onConsumePrefillClient,
  ]);

  const selectedMatchedClient = useMemo(() => {
    if (!selectedAppointment) return null;
    const cleanPhone = String(selectedAppointment.clientPhone || '').replace(/\D/g, '').slice(-10);
    return (
      clientsRecords.find(
        (c) =>
          (selectedAppointment.clientId && c._id === selectedAppointment.clientId) ||
          (cleanPhone && c.phone.replace(/\D/g, '').slice(-10) === cleanPhone)
      ) || null
    );
  }, [clientsRecords, selectedAppointment]);

  const resolvedDetailsClientId =
    selectedAppointment?.clientId || selectedMatchedClient?._id || '';

  useEffect(() => {
    if (activeSidePanel !== 'details' || !resolvedDetailsClientId) return;
    if (resolvedDetailsClientId.startsWith('cli-')) return;
    if (Object.prototype.hasOwnProperty.call(fetchedHistoryMap, resolvedDetailsClientId)) return;
    let active = true;
    apiClient<{ success?: boolean; history?: SalonClientTreatment[] }>(
      `/api/salon/clients/${resolvedDetailsClientId}/history`
    )
      .then((res) => {
        if (!active) return;
        if (res && Array.isArray(res.history)) {
          setFetchedHistoryMap((prev) => ({
            ...prev,
            [resolvedDetailsClientId]: res.history!,
          }));
        }
      })
      .catch(() => {
        // Fallback to clientRecords.treatmentHistory
      });
    return () => {
      active = false;
    };
  }, [activeSidePanel, resolvedDetailsClientId, fetchedHistoryMap]);

  const clientHistoryItems = useMemo<SalonClientTreatment[]>(() => {
    if (!selectedAppointment) return [];
    if (resolvedDetailsClientId && Array.isArray(fetchedHistoryMap[resolvedDetailsClientId])) {
      return fetchedHistoryMap[resolvedDetailsClientId];
    }
    return selectedMatchedClient?.treatmentHistory || [];
  }, [selectedAppointment, resolvedDetailsClientId, fetchedHistoryMap, selectedMatchedClient]);

  // Open Booking Modal: Pre-fills stylist, exact time ("HH:MM" or hour) or next open slot, date, and duration
  const handleOpenBooking = (
    targetStylistName?: string,
    hourOrTimeStr?: number | string,
    targetDateIso?: string,
    overrideDurationMinutes?: number,
    options?: { holidayOverride?: boolean }
  ) => {
    const isOverride = Boolean(options?.holidayOverride);
    const activeStylists = stylists.filter(s => s.status !== 'off_duty');
    const firstAvailable = activeStylists[0]?.name || stylists[0]?.name || '';
    const requestedObj = targetStylistName ? stylists.find(s => s.name === targetStylistName) : undefined;
    let targetStylist =
      targetStylistName && requestedObj?.status !== 'off_duty' ? targetStylistName : firstAvailable;

    const requestedIso = targetDateIso || selectedDayIso;
    const resolvedDate = isOverride ? requestedIso : getNextBookableDate(requestedIso);
    // Suggest first service matching stylist specialty
    const fallbackSrv = isDemoTenant ? ALL_SALON_SERVICES[0] : undefined;
    const matchingService =
      liveServices.find(s => s.recommendedStylist === targetStylist) ||
      liveServices[0] ||
      fallbackSrv || {
        id: '',
        name: 'Salon Service',
        price: 0,
        durationMinutes: 45,
        recommendedStylist: targetStylist,
      };
    const resolvedDuration =
      typeof overrideDurationMinutes === 'number' && overrideDurationMinutes >= 10
        ? overrideDurationMinutes
        : matchingService.durationMinutes;

    let resolvedTimeStr: string | null = null;
    if (typeof hourOrTimeStr === 'string' && /^\d{1,2}:\d{2}$/.test(hourOrTimeStr)) {
      const normalized = hourOrTimeStr.padStart(5, '0');
      resolvedTimeStr = checkIntervalBusy(parseHHMMToMinutes(normalized), resolvedDuration, targetStylist, resolvedDate)
        ? findFirstOpenBookingSlot(targetStylist, resolvedDate, resolvedDuration) || normalized
        : normalized;
    } else if (typeof hourOrTimeStr === 'number') {
      resolvedTimeStr =
        getFirstOpenQuarterInHour(hourOrTimeStr, targetStylist, resolvedDate, resolvedDuration) ||
        findFirstOpenBookingSlot(targetStylist, resolvedDate, resolvedDuration) ||
        `${String(hourOrTimeStr).padStart(2, '0')}:00`;
    } else {
      resolvedTimeStr = findFirstOpenBookingSlot(targetStylist, resolvedDate, resolvedDuration);
      if (!resolvedTimeStr) {
        for (const candidate of activeStylists) {
          const openSlot = findFirstOpenBookingSlot(candidate.name, resolvedDate, resolvedDuration);
          if (openSlot) {
            targetStylist = candidate.name;
            resolvedTimeStr = openSlot;
            break;
          }
        }
      }
    }

    const matchingRec = servicesRecords.find((s) => (s._id || s.name) === matchingService.id || s.name === matchingService.name);
    setBookingForm({
      clientName: '',
      clientPhone: '+91 ',
      serviceId: matchingService.id,
      serviceName: matchingService.name,
      price: matchingService.price,
      durationMinutes: resolvedDuration,
      stylistName: targetStylist,
      date: resolvedDate,
      timeStr: resolvedTimeStr || '10:00',
      notes: isOverride ? 'Holiday manager override booking' : '',
      cartLines: [
        {
          id: `line-${Date.now()}`,
          serviceId: matchingService.id,
          serviceName: matchingService.name,
          category: matchingService.category || matchingRec?.category || 'Haircuts & Styling',
          stylistName: targetStylist,
          chairNumber: 'Floor Chair',
          durationMinutes: resolvedDuration,
          bufferMinutes: 0,
          price: matchingService.price,
          gstRate: matchingRec?.gstRate,
          taxInclusive: matchingRec?.taxInclusive,
        },
      ],
    });

    closeAllPanels();
    setBookingSubmitError(null);
    setIsHolidayOverrideBooking(isOverride);
    setIsBookingModalOpen(true);
  };

  // Save New Booking (supports multi-service/multi-stylist cart + past/holiday/overlap checks)
  const handleSaveBooking = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmittingBooking) return;
    if (!bookingForm.clientName.trim() || !bookingForm.clientPhone.trim()) return;

    const activeLines: BookingCartLine[] =
      bookingForm.cartLines && bookingForm.cartLines.length > 0
        ? bookingForm.cartLines
        : [
            {
              id: 'line-primary',
              serviceId: bookingForm.serviceId,
              serviceName: bookingForm.serviceName,
              stylistName: bookingForm.stylistName,
              chairNumber: 'Floor Chair',
              durationMinutes: Math.min(240, Math.max(10, Number(bookingForm.durationMinutes) || 30)),
              bufferMinutes: 0,
              price: bookingForm.price,
            },
          ];

    const [hours, minutes] = bookingForm.timeStr.split(':').map(Number);
    const startMin = hours * 60 + minutes;
    const totalDur = Math.max(
      10,
      activeLines.reduce((acc, l, idx) => {
        const sDur = Math.min(240, Math.max(10, Number(l.durationMinutes) || 30));
        const sBuf = idx < activeLines.length - 1 ? Math.max(0, Number(l.bufferMinutes) || 0) : 0;
        return acc + sDur + sBuf;
      }, 0)
    );
    const totalFee = activeLines.reduce((acc, l) => acc + Math.max(0, Number(l.price) || 0), 0);

    if (bookingForm.date < todayIso) {
      const msg = 'Past dates cannot be selected for new bookings.';
      setBookingSubmitError(msg);
      showToast(msg, 'error');
      return;
    }
    if (bookingForm.date === todayIso && startMin < nowMinutes) {
      const msg = 'Please select an upcoming time slot.';
      setBookingSubmitError(msg);
      showToast(msg, 'error');
      return;
    }
    const bookingClosure = isDateHoliday(bookingForm.date);
    if (!isHolidayOverrideBooking && bookingClosure?.isFullDay) {
      const msg = `Salon is closed on ${bookingForm.date} (${bookingClosure.name}). Choose another date or use + Book Override.`;
      setBookingSubmitError(msg);
      showToast(msg, 'error');
      return;
    }
    if (
      !isHolidayOverrideBooking &&
      bookingClosure &&
      !bookingClosure.isFullDay &&
      isIntervalBlockedByHoliday(startMin, totalDur, bookingClosure)
    ) {
      const msg = `Salon is closed ${bookingClosure.closedFrom}–${bookingClosure.closedTo} on ${bookingForm.date}.`;
      setBookingSubmitError(msg);
      showToast(msg, 'error');
      return;
    }

    const scheduledDateTime = new Date(`${bookingForm.date}T00:00:00`);
    scheduledDateTime.setHours(hours || 0, minutes || 0, 0, 0);

    let cursorMin = startMin;
    const serializedSegments: Array<{
      serviceId?: string;
      serviceName: string;
      category?: string;
      stylistId?: string;
      stylistName: string;
      chairNumber: string;
      durationMinutes: number;
      bufferMinutes: number;
      price: number;
      gstRate?: number;
      taxInclusive?: boolean;
    }> = [];

    for (const seg of activeLines) {
      const segStylistObj = stylists.find((s) => s.name === seg.stylistName);
      if (segStylistObj?.status === 'off_duty') {
        const msg = `${seg.stylistName} is currently absent or off duty. Select an available stylist.`;
        setBookingSubmitError(msg);
        showToast(msg, 'error');
        return;
      }
      const sDur = Math.min(240, Math.max(10, Number(seg.durationMinutes) || 30));
      const sBuf = Math.max(0, Math.min(60, Number(seg.bufferMinutes) || 0));
      if (checkIntervalBusy(cursorMin, sDur, seg.stylistName, bookingForm.date)) {
        const nextFree = findFirstOpenBookingSlot(seg.stylistName, bookingForm.date, sDur);
        const msg = nextFree
          ? `${seg.stylistName} already has a booking overlapping ${formatTimeRangeFromMinutes(cursorMin, sDur)}. Switch to ${nextFree} or choose another stylist.`
          : `${seg.stylistName} is already booked during ${formatTimeRangeFromMinutes(cursorMin, sDur)}.`;
        setBookingSubmitError(msg);
        showToast(msg, 'error');
        return;
      }
      const srvMeta = servicesRecords.find(
        (r) => r._id === seg.serviceId || r.name.toLowerCase() === seg.serviceName.toLowerCase()
      );
      serializedSegments.push({
        serviceId: srvMeta?._id || seg.serviceId || undefined,
        serviceName: seg.serviceName,
        category: seg.category || srvMeta?.category || 'Haircuts & Styling',
        stylistId: segStylistObj?.id,
        stylistName: seg.stylistName,
        chairNumber: seg.chairNumber || 'Floor Chair',
        durationMinutes: sDur,
        bufferMinutes: sBuf,
        price: Math.max(0, Number(seg.price) || 0),
        gstRate: seg.gstRate ?? srvMeta?.gstRate,
        taxInclusive: seg.taxInclusive ?? srvMeta?.taxInclusive,
      });
      cursorMin += sDur + sBuf;
    }

    const firstSeg = serializedSegments[0];
    setIsSubmittingBooking(true);
    setBookingSubmitError(null);

    try {
      const res = await apiClient<{ success?: boolean; appointment?: SalonAppointment; error?: string }>(
        '/api/salon/appointments',
        {
          method: 'POST',
          body: JSON.stringify({
            ...(activeTenantId ? { tenantId: activeTenantId } : {}),
            clientName: bookingForm.clientName.trim(),
            clientPhone: bookingForm.clientPhone.trim(),
            serviceId: firstSeg.serviceId,
            serviceName:
              serializedSegments.length > 1
                ? serializedSegments.map((s) => s.serviceName).join(' + ')
                : firstSeg.serviceName,
            serviceCategory: firstSeg.category,
            stylistId: firstSeg.stylistId,
            stylistName: firstSeg.stylistName,
            chairNumber: firstSeg.chairNumber || 'Floor Chair',
            scheduledTime: scheduledDateTime.toISOString(),
            durationMinutes: Math.min(240, totalDur),
            price: totalFee,
            services: serializedSegments,
            notes: bookingForm.notes,
            allowHolidayOverride: isHolidayOverrideBooking || Boolean(isDateHoliday(bookingForm.date)),
          })
        }
      );

      if (res?.appointment?._id) {
        const persisted = res.appointment;
        setAppointments(prev => [...prev, persisted]);
        setIsBookingModalOpen(false);
        setBookingSubmitError(null);
        showToast(`Booked ${persisted.serviceName} for ${persisted.clientName} with ${persisted.stylistName}!`, 'success');
      } else {
        await fetchAppointments();
        setIsBookingModalOpen(false);
        setBookingSubmitError(null);
        showToast(`Booked ${firstSeg.serviceName} for ${bookingForm.clientName}!`, 'success');
      }
    } catch (err: unknown) {
      const message =
        err instanceof Error
          ? err.message
          : 'Could not save appointment. Please check slot availability.';
      setBookingSubmitError(message);
      showToast(message, 'error');
      await fetchAppointments();
    } finally {
      setIsSubmittingBooking(false);
    }
  };

  // Full Reschedule + Duration + Stylist Save with past/holiday/overlap validation
  const handleSaveReschedule = async () => {
    if (!selectedAppointment) return;
    if (!rescheduleDate || !/^\d{4}-\d{2}-\d{2}$/.test(rescheduleDate) || !/^\d{1,2}:\d{2}$/.test(rescheduleTimeStr)) {
      const msg = 'Select a valid reschedule date and start time.';
      setRescheduleError(msg);
      showToast(msg, 'error');
      return;
    }

    const [hours, minutes] = rescheduleTimeStr.split(':').map(Number);
    const startMin = (hours || 0) * 60 + (minutes || 0);
    const nextDuration = Math.min(240, Math.max(10, Number(rescheduleDuration) || 30));
    const nextStylist = assignStylistVal || selectedAppointment.stylistName;

    if (rescheduleDate < todayIso) {
      const msg = 'Cannot reschedule an appointment to a past date.';
      setRescheduleError(msg);
      showToast(msg, 'error');
      return;
    }
    if (rescheduleDate === todayIso && startMin < nowMinutes) {
      const msg = 'Select an upcoming time slot for today.';
      setRescheduleError(msg);
      showToast(msg, 'error');
      return;
    }

    const closure = isDateHoliday(rescheduleDate);
    if (closure?.isFullDay) {
      const msg = `Salon is closed on ${rescheduleDate} (${closure.name}). Choose another date.`;
      setRescheduleError(msg);
      showToast(msg, 'error');
      return;
    }
    if (closure && !closure.isFullDay && isIntervalBlockedByHoliday(startMin, nextDuration, closure)) {
      const msg = `Salon is closed ${closure.closedFrom}–${closure.closedTo} on ${rescheduleDate}.`;
      setRescheduleError(msg);
      showToast(msg, 'error');
      return;
    }

    if (checkIntervalBusy(startMin, nextDuration, nextStylist, rescheduleDate, selectedAppointment._id)) {
      const msg = `${nextStylist} already has a conflicting booking during ${formatTimeRangeFromMinutes(startMin, nextDuration)}.`;
      setRescheduleError(msg);
      showToast(msg, 'error');
      return;
    }

    setRescheduleError(null);
    const nextDate = new Date(`${rescheduleDate}T00:00:00`);
    nextDate.setHours(hours || 0, minutes || 0, 0, 0);
    const nextIso = nextDate.toISOString();

    setIsUpdatingSchedule(true);
    try {
      const res = await apiClient<{ success?: boolean; appointment?: SalonAppointment; error?: string }>(
        `/api/salon/appointments/${selectedAppointment._id}`,
        {
          method: 'PUT',
          body: JSON.stringify({
            scheduledTime: nextIso,
            durationMinutes: nextDuration,
            stylistName: nextStylist,
          })
        }
      );

      const updated: SalonAppointment = res?.appointment || {
        ...selectedAppointment,
        scheduledTime: nextIso,
        durationMinutes: nextDuration,
        stylistName: nextStylist
      };

      setAppointments(prev => prev.map(a => (a._id === selectedAppointment._id ? updated : a)));
      setSelectedAppointment(updated);
      setDetailsTab('details');
      showToast(
        `Updated to ${rescheduleTimeStr} (${nextDuration}m) with ${nextStylist}`
      );
    } catch (err: unknown) {
      const msg = err instanceof Error
        ? err.message
        : 'Could not reschedule appointment. Please check stylist availability.';
      setRescheduleError(msg);
      showToast(msg, 'error');
    } finally {
      setIsUpdatingSchedule(false);
    }
  };

  const handleFinalizeVisitCompletion = async (params: {
    appointment: SalonAppointment;
    completionAction: CompletionActionChoice;
    customMessage?: string;
    followUpBooking?: {
      date: string;
      time: string;
      serviceName: string;
      stylistName: string;
      chairNumber: string;
    };
  }) => {
    const { appointment, completionAction, customMessage, followUpBooking } = params;
    try {
      const res = await apiClient<{ followUpAppointment?: SalonAppointment }>(
        `/api/salon/appointments/${appointment._id}/status`,
        {
          method: 'PATCH',
          body: JSON.stringify({
            status: 'completed',
            stylistName: appointment.stylistName,
            completionAction,
            customMessage,
            followUpBooking,
          }),
        }
      );

      setAppointments((prev) => {
        const updated = prev.map((a) =>
          a._id === appointment._id ? { ...a, status: 'completed' as const } : a
        );
        return res?.followUpAppointment ? [res.followUpAppointment, ...updated] : updated;
      });
      setCompletingAppointment(null);

      const toastText =
        completionAction === 'complete_all_three'
          ? `Visit completed, follow-up scheduled (${followUpBooking?.date}) & thank you + review sent`
          : completionAction === 'followup_and_review'
            ? `Visit completed, follow-up scheduled (${followUpBooking?.date}) & review link sent`
            : completionAction === 'review_and_thank_you'
              ? `Visit completed & thank you + review link sent to ${appointment.clientName}`
              : completionAction === 'thank_you_only'
                ? `Visit completed & thank you sent to ${appointment.clientName}`
                : completionAction === 'schedule_followup'
                  ? `Visit completed & follow-up scheduled for ${followUpBooking?.date}`
                  : `Visit marked completed for ${appointment.clientName}`;
      showToast(toastText, 'success');
      window.dispatchEvent(new CustomEvent('salon-data-updated'));
    } catch {
      showToast('Could not complete visit. Please try again.', 'error');
    }
  };

  const openCompleteSalonPanel = (appt: SalonAppointment) => {
    closeAllPanels();
    setCompletingAppointment(appt);
  };

  // Update Status
  const handleUpdateStatus = async (
    apptId: string,
    newStatus: 'booked' | 'confirmed' | 'checked_in' | 'in_chair' | 'completed' | 'cancelled' | 'no_show'
  ) => {
    const targetAppt = appointments.find(a => a._id === apptId);
    if (newStatus === 'completed' && targetAppt) {
      openCompleteSalonPanel(targetAppt);
      return;
    }

    const prevStatus = targetAppt?.status;
    const prevStylist = targetAppt?.stylistName;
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

    showToast(`Status updated to ${newStatus.replace('_', ' ')}`, 'success');

    try {
      const res = await apiClient<{
        success: boolean;
        freedSlot?: { date: string; time: string; stylistName: string } | null;
        waitlistMatches?: Array<{
          _id: string;
          clientName: string;
          clientPhone: string;
          serviceName: string;
          stylistName: string;
          requestedDate: string;
          preferredTime: string;
          status: string;
        }>;
      }>(`/api/salon/appointments/${apptId}/status`, {
        method: 'PATCH',
        body: JSON.stringify({
          status: newStatus,
          stylistName: effectiveStylist
        })
      });
      if (newStatus === 'cancelled' && res?.waitlistMatches && res.waitlistMatches.length > 0 && res.freedSlot) {
        setWaitlistRecovery({
          freedSlot: res.freedSlot,
          matches: res.waitlistMatches,
        });
      }
    } catch {
      if (prevStatus) {
        setAppointments(prev =>
          prev.map(a =>
            a._id === apptId
              ? {
                ...a,
                status: prevStatus,
                ...(prevStylist ? { stylistName: prevStylist } : {}),
              }
              : a
          )
        );
        if (selectedAppointment?._id === apptId) {
          setSelectedAppointment(prev =>
            prev
              ? {
                ...prev,
                status: prevStatus,
                ...(prevStylist ? { stylistName: prevStylist } : {}),
              }
              : null
          );
        }
      }
      showToast('Could not update status. Reverted.', 'error');
    }
  };

  const handleConfirmDeleteAppt = async () => {
    if (!deleteTargetAppt) return;
    const targetAppt = deleteTargetAppt.appt;
    setIsDeletingAppt(true);
    try {
      const res = await apiClient<{
        success: boolean;
        freedSlot?: { date: string; time: string; stylistName: string } | null;
        waitlistMatches?: Array<{
          _id: string;
          clientName: string;
          clientPhone: string;
          serviceName: string;
          stylistName: string;
          requestedDate: string;
          preferredTime: string;
          status: string;
        }>;
      }>(`/api/salon/appointments/${targetAppt._id}`, {
        method: 'DELETE'
      });
      setAppointments(prev => prev.filter(a => a._id !== targetAppt._id));
      if (selectedAppointment?._id === targetAppt._id) {
        setSelectedAppointment(null);
        setDetailsTab('details');
        setDetailsPage('overview');
        setApptHistoryPage(1);
      }
      showToast(`Removed appointment for ${targetAppt.clientName}`);
      setDeleteTargetAppt(null);
      if (res?.waitlistMatches && res.waitlistMatches.length > 0 && res.freedSlot) {
        setWaitlistRecovery({
          freedSlot: res.freedSlot,
          matches: res.waitlistMatches,
        });
      }
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Failed to delete appointment');
    } finally {
      setIsDeletingAppt(false);
    }
  };

  // Compact Mobile Appointment Card: tap opens compact Quick-View Bottom Sheet on phones (< 768px)
  const renderMobileAppointmentCard = (a: SalonAppointment) => {
    const isSelected =
      (selectedAppointment?._id === a._id && activeSidePanel === 'details') ||
      mobileQuickViewAppt?._id === a._id;
    const apptTier = resolveClientMembershipTier(clientsRecords, {
      clientId: a.clientId,
      clientPhone: a.clientPhone,
      fallbackTier: a.membershipTier,
    });
    const statusLabel = formatScheduleStatusLabel(a.status);

    return (
      <div
        key={a._id}
        role="button"
        tabIndex={0}
        onClick={() => {
          if (typeof window !== 'undefined' && window.innerWidth < 768) {
            setMobileQuickViewAppt(a);
          } else {
            openDetailsPanel(a);
          }
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            if (typeof window !== 'undefined' && window.innerWidth < 768) {
              setMobileQuickViewAppt(a);
            } else {
              openDetailsPanel(a);
            }
          }
        }}
        className={`p-2.5 rounded-xl salon-tahoe-grid-card flex flex-col justify-between gap-1.5 text-left cursor-pointer transition focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-900/25 dark:focus-visible:ring-white/30 ${
          isSelected ? 'salon-card-selected' : ''
        }`}
      >
        <div className="space-y-0.5 min-w-0">
          <div className="flex items-start justify-between gap-2 min-w-0">
            <div className="min-w-0 flex-1 whitespace-normal break-words leading-snug">
              <SalonClientTierName name={a.clientName} tier={apptTier} variant="card" />
            </div>
            <span className="text-[11px] tabular-nums font-semibold text-slate-700 dark:text-zinc-200 shrink-0">
              {formatTimeDisplay(a.scheduledTime)} · {a.durationMinutes}m
            </span>
          </div>

          <div className="flex items-center justify-between gap-2 text-[11px] text-slate-600 dark:text-zinc-300 min-w-0">
            <span className="truncate min-w-0">
              {a.serviceName} · {a.stylistName}
            </span>
            <span
              className={`inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-semibold border shrink-0 whitespace-nowrap ${getStatusBadgeStyles(
                a.status
              )}`}
            >
              {statusLabel}
            </span>
          </div>
        </div>

        <div
          className="mt-auto pt-2 border-t border-slate-100/80 dark:border-white/[0.06] flex items-center justify-between gap-2 text-[11px]"
          onClick={(e) => e.stopPropagation()}
        >
          <span className="text-slate-600 dark:text-zinc-300 font-semibold tabular-nums truncate">
            {new Date(a.scheduledTime).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' })} · ₹{Number(a.price || 0).toLocaleString('en-IN')}
          </span>
          {onNavigateToChats && (
            <button
              type="button"
              onClick={() => onNavigateToChats(a.clientPhone)}
              aria-label={`Send WhatsApp to ${a.clientName}`}
              title="Send WhatsApp"
              className="tahoe-touch-target relative w-7 h-7 rounded-lg text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/10 inline-flex items-center justify-center transition cursor-pointer shrink-0"
            >
              <MessageSquare className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>
    );
  };

  useEffect(() => {
    if (!activeClientSuggestField || typeof window === 'undefined') {
      return;
    }
    const syncSuggestCoords = () => {
      const el =
        activeClientSuggestField === 'dispatch'
          ? dispatchClientInputRef.current
          : bookingClientInputRef.current;
      if (!el) return;
      const r = el.getBoundingClientRect();
      const vv = window.visualViewport;
      const vw = vv?.width || window.innerWidth;
      const vh = vv?.height || window.innerHeight;
      const vLeft = vv?.offsetLeft || 0;
      const vTop = vv?.offsetTop || 0;
      const width = Math.min(Math.max(r.width, 210), vw - 24);
      const left = Math.max(vLeft + 12, Math.min(r.left, vLeft + vw - width - 12));
      const spaceBelow = vTop + vh - r.bottom - 12;
      const spaceAbove = r.top - (vTop + 12);
      const openAbove = spaceBelow < 150 && spaceAbove > spaceBelow;
      const maxHeight = Math.max(110, Math.min(188, openAbove ? spaceAbove : spaceBelow));
      const top = openAbove ? Math.max(vTop + 12, r.top - maxHeight - 4) : r.bottom + 4;
      setClientSuggestCoords({
        top: Math.round(top),
        left: Math.round(left),
        width: Math.round(width),
        maxHeight: Math.round(maxHeight),
      });
    };
    syncSuggestCoords();
    window.addEventListener('resize', syncSuggestCoords);
    window.addEventListener('scroll', syncSuggestCoords, true);
    window.visualViewport?.addEventListener('resize', syncSuggestCoords);
    window.visualViewport?.addEventListener('scroll', syncSuggestCoords);
    return () => {
      window.removeEventListener('resize', syncSuggestCoords);
      window.removeEventListener('scroll', syncSuggestCoords, true);
      window.visualViewport?.removeEventListener('resize', syncSuggestCoords);
      window.visualViewport?.removeEventListener('scroll', syncSuggestCoords);
    };
  }, [activeClientSuggestField, quickClientName, bookingForm.clientName]);

  // Unified Side Inspector Panel Content (shared by Desktop Right Split Drawer & Mobile Sheet)
  const renderActivePanelContent = () => {
    const headerCloseBtnClass =
      'tahoe-touch-target relative w-9 h-9 lg:w-7 lg:h-7 flex items-center justify-center rounded-xl text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-white hover:bg-white/70 dark:hover:bg-white/[0.08] transition cursor-pointer shrink-0';
    const fieldClass =
      'w-full min-h-[44px] lg:min-h-[32px] h-auto px-3 lg:px-2.5 py-2 lg:py-1.5 rounded-xl border border-slate-200/85 dark:border-white/10 bg-white/82 focus:bg-white dark:bg-white/[0.06] dark:focus:bg-white/[0.1] text-sm lg:text-xs text-slate-900 dark:text-white placeholder:text-slate-400 shadow-[0_1px_2px_rgba(15,23,42,0.03)] focus:outline-none focus:ring-1 focus:ring-slate-300 dark:focus:ring-white/20 transition-colors';
    const selectClass =
      'w-full min-h-[44px] lg:min-h-[32px] h-auto py-2.5 px-3 lg:py-1.5 lg:px-2.5 rounded-xl border border-slate-200/85 dark:border-white/10 bg-white/82 hover:bg-white/95 focus:bg-white dark:bg-white/[0.06] dark:hover:bg-white/[0.1] text-sm lg:text-xs font-medium leading-snug text-slate-900 dark:text-white shadow-[0_1px_2px_rgba(15,23,42,0.03)] focus:outline-none focus:ring-1 focus:ring-slate-300 dark:focus:ring-white/20 cursor-pointer transition-colors';
    const bookingDateHoliday = isDateHoliday(bookingForm.date);

    const renderClientSuggestions = (
      field: 'dispatch' | 'booking',
      query: string,
      onSelect: (client: { name: string; phone: string }) => void
    ) => {
      if (activeClientSuggestField !== field || !clientSuggestCoords || typeof document === 'undefined') return null;
      const matches = getMatchingClients(query);
      if (matches.length === 0) return null;
      return createPortal(
        <div
          role="listbox"
          aria-label="Existing clients"
          data-tahoe-popover-child="true"
          style={{
            position: 'fixed',
            top: clientSuggestCoords.top,
            left: clientSuggestCoords.left,
            width: clientSuggestCoords.width,
            maxHeight: clientSuggestCoords.maxHeight,
          }}
          className={`z-[140] overflow-y-auto overscroll-contain rounded-2xl ${TAHOE_GLASS_MENU_SURFACE} p-1.5 space-y-0.5 shadow-xl select-none animate-in fade-in zoom-in-95 duration-100`}
        >
          {matches.map((client) => {
            const clientTier = resolveClientMembershipTier(clientsRecords, {
              clientId: client.id,
              clientPhone: client.phone,
            });
            return (
              <button
                key={client.id}
                type="button"
                role="option"
                aria-selected={false}
                onMouseDown={(e) => e.preventDefault()}
                onPointerDown={(e) => e.preventDefault()}
                onClick={() => {
                  onSelect(client);
                  setActiveClientSuggestField(null);
                }}
                className="group w-full min-h-[40px] lg:min-h-0 px-2.5 py-1.5 rounded-xl flex flex-col items-start justify-center gap-0.5 text-left text-xs text-slate-900 dark:text-white hover:bg-[#80ef80] hover:text-slate-950 dark:hover:bg-[#80ef80] dark:hover:text-slate-950 transition-colors cursor-pointer"
              >
                <span className="max-w-full truncate">
                  <SalonClientTierName name={client.name} tier={clientTier} variant="compact" className="truncate !whitespace-nowrap" />
                </span>
                {client.phone && (
                  <span className="text-[10.5px] text-slate-500 dark:text-slate-400 group-hover:text-slate-800 dark:group-hover:text-slate-900 tabular-nums truncate max-w-full">
                    {client.phone}
                  </span>
                )}
              </button>
            );
          })}
        </div>,
        document.body
      );
    };

    if (activeSidePanel === 'dispatch') {
      return (
        <div className="flex flex-col flex-initial min-h-0 max-h-full overflow-hidden">
          <div className="px-4 pt-3.5 pb-1 flex items-center justify-between gap-2 shrink-0">
            <div className="min-w-0">
              <h3 className="text-[15px] md:text-sm font-bold text-slate-900 dark:text-white whitespace-normal break-words leading-snug">
                Send Booking Link
              </h3>
              <p className="text-xs md:text-[11px] text-slate-600 dark:text-slate-400 whitespace-normal break-words leading-snug">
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

          <SalonPagedForm
            resetKey={`schedule-dispatch-${isQuickDispatchOpen}`}
            onSubmit={(e) => {
              e.preventDefault();
              handleSendBookingLink();
            }}
            onCancel={closeAllPanels}
            submitLabel="Send Link"
            submittingLabel="Sending..."
            isSubmitting={isSendingLink}
            submitIcon={<Send className="w-3.5 h-3.5" />}
            footerClassName="!bg-transparent !border-t-0"
            blocks={[
              {
                id: 'dispatch-client',
                content: (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                    <div className="relative">
                      <label className="text-xs lg:text-[11px] font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                        Client Name
                      </label>
                      <input
                        ref={dispatchClientInputRef}
                        type="text"
                        placeholder="e.g. Priya Sharma"
                        value={quickClientName}
                        onFocus={() => setActiveClientSuggestField('dispatch')}
                        onBlur={() => setActiveClientSuggestField(null)}
                        onChange={(e) => {
                          setQuickClientName(e.target.value);
                          setActiveClientSuggestField('dispatch');
                        }}
                        className={fieldClass}
                      />
                      {renderClientSuggestions('dispatch', quickClientName, (client) => {
                        setQuickClientName(client.name);
                        if (client.phone) setQuickClientPhone(client.phone);
                      })}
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
                ),
              },
              {
                id: 'dispatch-prefs',
                content: (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 text-xs">
                    <div>
                      <label className="text-xs md:text-[11px] font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                        Service (Optional)
                      </label>
                      <SalonSelect
                        searchable
                        searchPlaceholder="Any Service — type treatment name"
                        hoverHighlightTone="mint"
                        value={quickServiceId}
                        onChange={(e) => setQuickServiceId(e.target.value)}
                        className={selectClass}
                      >
                        <option value="">Any Service</option>
                        {liveServices.map(s => (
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
                        searchable
                        searchPlaceholder="Client Chooses Stylist — type name"
                        hoverHighlightTone="mint"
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
                ),
              },
              {
                id: 'dispatch-link-preview',
                content: (
                  <div className="text-xs">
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
                            } catch { }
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
                    <div className="p-2.5 rounded-xl bg-white/65 dark:bg-white/[0.05] border border-slate-300/65 dark:border-white/10 text-xs md:text-[11px] text-slate-600 dark:text-slate-400 break-all select-all">
                      {getPublicBookingUrl()}
                    </div>
                  </div>
                ),
              },
            ] satisfies SalonPagedFormBlock[]}
          />
        </div>
      );
    }

    if (activeSidePanel === 'booking') {
      const bookingStartMin = parseHHMMToMinutes(bookingForm.timeStr);
      const bookingDur = Number(bookingForm.durationMinutes) || 30;
      const isSelectedSlotBusy = checkIntervalBusy(
        bookingStartMin,
        bookingDur,
        bookingForm.stylistName,
        bookingForm.date
      );
      const isSelectedStylistOffDuty =
        stylists.find(s => s.name === bookingForm.stylistName)?.status === 'off_duty';
      const nextFreeBookingSlot = isSelectedSlotBusy
        ? findFirstOpenBookingSlot(bookingForm.stylistName, bookingForm.date, bookingDur)
        : null;
      const isSelectedSlotPast =
        bookingForm.date < todayIso ||
        (bookingForm.date === todayIso && bookingStartMin < nowMinutes);
      const isSelectedSlotHolidayBlocked = Boolean(
        bookingDateHoliday?.isFullDay ||
        (bookingDateHoliday &&
          !bookingDateHoliday.isFullDay &&
          isIntervalBlockedByHoliday(bookingStartMin, bookingDur, bookingDateHoliday))
      );
      const bookingBannerMessage =
        bookingSubmitError ||
        (isSelectedStylistOffDuty
          ? `${bookingForm.stylistName} is currently absent or off duty.`
          : isSelectedSlotPast
            ? 'Selected date or time has already passed. Pick an upcoming slot.'
            : bookingDateHoliday?.isFullDay
              ? `Salon is closed on ${bookingForm.date} (${bookingDateHoliday.name}).`
              : isSelectedSlotHolidayBlocked && bookingDateHoliday
                ? `Salon is closed ${bookingDateHoliday.closedFrom}–${bookingDateHoliday.closedTo} (${bookingDateHoliday.name}).`
                : isSelectedSlotBusy
                  ? `${bookingForm.stylistName} already has a booking overlapping ${formatTimeRangeFromMinutes(
                    bookingStartMin,
                    bookingDur
                  )}`
                  : null);

      const bookingFormBlocks = [
        {
          id: 'booking-client',
          content: (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div className="relative">
                <label className="text-xs lg:text-[11px] font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                  Client Name *
                </label>
                <input
                  ref={bookingClientInputRef}
                  type="text"
                  required
                  placeholder="Priya Sharma"
                  value={bookingForm.clientName}
                  onFocus={() => setActiveClientSuggestField('booking')}
                  onBlur={() => setActiveClientSuggestField(null)}
                  onChange={e => {
                    setBookingForm({ ...bookingForm, clientName: e.target.value });
                    setActiveClientSuggestField('booking');
                  }}
                  className={fieldClass}
                />
                {renderClientSuggestions('booking', bookingForm.clientName, (client) => {
                  setBookingForm((prev) => ({
                    ...prev,
                    clientName: client.name,
                    clientPhone: client.phone || prev.clientPhone,
                  }));
                })}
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
          ),
        },
        {
          id: 'booking-service',
          content: (() => {
            const syncCart = (nextLines: BookingCartLine[], overrideTimeStr?: string) => {
              const totalDur = nextLines.reduce((acc, l, idx) => {
                const sDur = Math.min(240, Math.max(10, Number(l.durationMinutes) || 30));
                const sBuf = idx < nextLines.length - 1 ? Math.max(0, Number(l.bufferMinutes) || 0) : 0;
                return acc + sDur + sBuf;
              }, 0);
              const totalAmt = nextLines.reduce((acc, l) => acc + Math.max(0, Number(l.price) || 0), 0);
              const head = nextLines[0];
              setBookingForm((prev) => ({
                ...prev,
                serviceId: head?.serviceId || prev.serviceId,
                serviceName:
                  nextLines.length > 1
                    ? nextLines.map((l) => l.serviceName).join(' + ')
                    : head?.serviceName || prev.serviceName,
                stylistName: head?.stylistName || prev.stylistName,
                durationMinutes: totalDur,
                price: totalAmt,
                timeStr: overrideTimeStr ?? prev.timeStr,
                cartLines: nextLines,
              }));
            };

            const lines =
              bookingForm.cartLines && bookingForm.cartLines.length > 0
                ? bookingForm.cartLines
                : [
                    {
                      id: 'line-0',
                      serviceId: bookingForm.serviceId,
                      serviceName: bookingForm.serviceName,
                      stylistName: bookingForm.stylistName,
                      chairNumber: 'Floor Chair',
                      durationMinutes: bookingForm.durationMinutes || 45,
                      bufferMinutes: 0,
                      price: bookingForm.price || 0,
                    },
                  ];

            let runningCursorMin = parseHHMMToMinutes(bookingForm.timeStr);
            const totalDurationMins = lines.reduce((acc, l, idx) => {
              const d = Math.min(240, Math.max(10, Number(l.durationMinutes) || 30));
              const b = idx < lines.length - 1 ? Math.max(0, Number(l.bufferMinutes) || 0) : 0;
              return acc + d + b;
            }, 0);
            const totalPriceInr = lines.reduce((acc, l) => acc + Math.max(0, Number(l.price) || 0), 0);

            return (
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-sm md:text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                    Service Queue ({lines.length}) *
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      const nextSrv =
                        liveServices[lines.length % Math.max(1, liveServices.length)] ||
                        liveServices[0] ||
                        ALL_SALON_SERVICES[0];
                      const srvMeta = servicesRecords.find(
                        (r) => (r._id || r.name) === nextSrv.id || r.name === nextSrv.name
                      );
                      const activeStylist =
                        stylists.find((s) => s.name === nextSrv.recommendedStylist && s.status !== 'off_duty')?.name ||
                        stylists.find((s) => s.status !== 'off_duty')?.name ||
                        bookingForm.stylistName;
                      const nextLine: BookingCartLine = {
                        id: `line-${Date.now()}-${lines.length}`,
                        serviceId: nextSrv.id,
                        serviceName: nextSrv.name,
                        category: nextSrv.category || srvMeta?.category || 'Haircuts & Styling',
                        stylistName: activeStylist,
                        chairNumber: BOOKING_CHAIR_OPTIONS[Math.min(lines.length, BOOKING_CHAIR_OPTIONS.length - 1)],
                        durationMinutes: nextSrv.durationMinutes || 30,
                        bufferMinutes: 0,
                        price: nextSrv.price || 0,
                        gstRate: srvMeta?.gstRate,
                        taxInclusive: srvMeta?.taxInclusive,
                      };
                      syncCart([...lines, nextLine]);
                    }}
                    className="h-8 md:h-7 px-3 md:px-2.5 rounded-lg bg-slate-900/6 hover:bg-slate-900/12 dark:bg-white/10 dark:hover:bg-white/16 text-xs md:text-[11px] font-semibold text-slate-800 dark:text-zinc-100 inline-flex items-center gap-1 cursor-pointer transition shrink-0"
                  >
                    <Plus className="w-3 h-3" />
                    <span>Add Service</span>
                  </button>
                </div>

                <div className="space-y-2 max-h-56 overflow-y-auto scrollbar-none pr-0.5">
                  {lines.map((line, idx) => {
                    const segStart = runningCursorMin;
                    const segDur = Math.min(240, Math.max(10, Number(line.durationMinutes) || 30));
                    const segBuf = idx < lines.length - 1 ? Math.max(0, Number(line.bufferMinutes) || 0) : 0;
                    runningCursorMin += segDur + segBuf;

                    return (
                      <div
                        key={line.id}
                        className="p-2.5 rounded-xl bg-white/75 dark:bg-white/[0.04] border border-slate-200/80 dark:border-white/10 space-y-2"
                      >
                        <div className="flex items-center justify-between gap-2 text-[10.5px]">
                          <span className="font-semibold text-slate-500 dark:text-zinc-400 tabular-nums">
                            #{idx + 1} · {formatTimeRangeFromMinutes(segStart, segDur)} ({segDur}m)
                          </span>
                          <div className="flex items-center gap-2">
                            <span className="font-bold text-slate-900 dark:text-white tabular-nums">
                              ₹{Math.round(line.price || 0).toLocaleString('en-IN')}
                            </span>
                            {lines.length > 1 && (
                              <button
                                type="button"
                                onClick={() => syncCart(lines.filter((l) => l.id !== line.id))}
                                aria-label={`Remove ${line.serviceName}`}
                                className="text-slate-400 hover:text-rose-600 cursor-pointer p-0.5 rounded"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </div>

                        <SalonSelect
                          required
                          searchable
                          searchPlaceholder="Select service — type name"
                          aria-label={`Service ${idx + 1}`}
                          hoverHighlightTone="mint"
                          value={line.serviceId}
                          onChange={(e) => {
                            const srv =
                              liveServices.find((s) => s.id === e.target.value) ||
                              ALL_SALON_SERVICES.find((s) => s.id === e.target.value);
                            if (!srv) return;
                            setBookingSubmitError(null);
                            const srvMeta = servicesRecords.find(
                              (r) => (r._id || r.name) === srv.id || r.name === srv.name
                            );
                            const recStylist = srv.recommendedStylist;
                            const recObj = recStylist ? stylists.find((s) => s.name === recStylist) : undefined;
                            const nextStylist =
                              idx === 0 &&
                              recStylist &&
                              recObj?.status !== 'off_duty' &&
                              !checkIntervalBusy(segStart, srv.durationMinutes, recStylist, bookingForm.date)
                                ? recStylist
                                : line.stylistName;
                            const updatedLines = lines.map((l) =>
                              l.id === line.id
                                ? {
                                    ...l,
                                    serviceId: srv.id,
                                    serviceName: srv.name,
                                    category: srv.category || srvMeta?.category,
                                    price: srv.price,
                                    durationMinutes: srv.durationMinutes,
                                    stylistName: nextStylist,
                                    gstRate: srvMeta?.gstRate,
                                    taxInclusive: srvMeta?.taxInclusive,
                                  }
                                : l
                            );
                            let overrideStart: string | undefined;
                            if (idx === 0 && checkIntervalBusy(segStart, srv.durationMinutes, nextStylist, bookingForm.date)) {
                              overrideStart =
                                findFirstOpenBookingSlot(nextStylist, bookingForm.date, srv.durationMinutes) ||
                                undefined;
                            }
                            syncCart(updatedLines, overrideStart);
                          }}
                          className={selectClass}
                        >
                          {Array.from(new Set(liveServices.map((s) => s.category || 'Haircuts & Styling'))).map((group) => (
                            <optgroup key={group} label={group} className="font-bold text-slate-700 dark:text-slate-300">
                              {liveServices
                                .filter((s) => (s.category || 'Haircuts & Styling') === group)
                                .map((s) => (
                                  <option key={s.id} value={s.id} className="font-normal text-slate-800 dark:text-slate-200">
                                    {s.name} · ₹{s.price} ({s.durationMinutes}m)
                                  </option>
                                ))}
                            </optgroup>
                          ))}
                        </SalonSelect>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          <SalonSelect
                            required
                            searchable
                            structuredOptionLayout
                            searchPlaceholder="Select stylist"
                            aria-label={`Stylist ${idx + 1}`}
                            hoverHighlightTone="mint"
                            value={line.stylistName}
                            onChange={(e) => {
                              setBookingSubmitError(null);
                              syncCart(
                                lines.map((l) =>
                                  l.id === line.id ? { ...l, stylistName: e.target.value } : l
                                )
                              );
                            }}
                            className={selectClass}
                          >
                            {stylists.map((s) => (
                              <option key={s.id} value={s.name} disabled={s.status === 'off_duty'}>
                                {s.name} ({s.specialty})
                                {s.status === 'off_duty' ? ' · Absent' : s.status === 'in_chair' ? ' · On Chair' : ''}
                              </option>
                            ))}
                          </SalonSelect>

                          <SalonSelect
                            aria-label={`Chair ${idx + 1}`}
                            hoverHighlightTone="mint"
                            value={line.chairNumber || 'Floor Chair'}
                            onChange={(e) =>
                              syncCart(
                                lines.map((l) =>
                                  l.id === line.id ? { ...l, chairNumber: e.target.value } : l
                                )
                              )
                            }
                            className={selectClass}
                          >
                            {BOOKING_CHAIR_OPTIONS.map((ch) => (
                              <option key={ch} value={ch}>
                                {ch}
                              </option>
                            ))}
                          </SalonSelect>
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div className="px-3 py-2 rounded-xl bg-white/80 dark:bg-white/[0.05] border border-slate-200/80 dark:border-white/10 flex items-center justify-between text-[11px] tabular-nums">
                  <span className="text-slate-600 dark:text-zinc-300 font-medium">
                    Sequential: {formatTimeRangeFromMinutes(parseHHMMToMinutes(bookingForm.timeStr), totalDurationMins)} ({totalDurationMins}m)
                  </span>
                  <span className="font-bold text-slate-900 dark:text-white">
                    Total ₹{Math.round(totalPriceInr).toLocaleString('en-IN')}
                  </span>
                </div>
              </div>
            );
          })(),
        },
        {
          id: `booking-date-time-${bookingDateHoliday ? 'hol' : 'norm'}`,
          content: (
            <div className="space-y-1.5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <div className="flex items-center justify-between mb-1 gap-1">
                    <label className="text-xs md:text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                      Date *
                    </label>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        disabled={!hasAnyOpenSlotToday}
                        onClick={() => {
                          setBookingForm({ ...bookingForm, date: todayIso });
                        }}
                        className="px-2 py-0.5 rounded-md border border-slate-200/80 dark:border-white/10 bg-white/80 hover:bg-white dark:bg-white/[0.08] dark:hover:bg-white/[0.14] text-[10.5px] font-semibold text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition"
                      >
                        Today
                      </button>
                      <button
                        type="button"
                        disabled={Boolean(isDateHoliday(tomorrowIso)?.isFullDay)}
                        onClick={() => {
                          setBookingForm({ ...bookingForm, date: tomorrowIso });
                        }}
                        className="px-2 py-0.5 rounded-md border border-slate-200/80 dark:border-white/10 bg-white/80 hover:bg-white dark:bg-white/[0.08] dark:hover:bg-white/[0.14] text-[10.5px] font-semibold text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition"
                      >
                        Tomorrow
                      </button>
                    </div>
                  </div>
                  <SalonDatePicker
                    required
                    min={minBookingDate}
                    disableClosedDates={!isHolidayOverrideBooking}
                    value={bookingForm.date}
                    onChange={e => {
                      setBookingSubmitError(null);
                      setIsHolidayOverrideBooking(Boolean(isDateHoliday(e.target.value)));
                      setBookingForm({ ...bookingForm, date: e.target.value });
                    }}
                    getDateStatus={getPickerDateStatus}
                    className={`${fieldClass} tabular-nums`}
                  />
                </div>

                <div>
                  <label className="text-xs md:text-[11px] font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                    Exact Start Time *
                  </label>
                  <SalonTimePicker
                    step={300}
                    required
                    isTimeDisabled={(t) =>
                      checkIntervalBusy(
                        parseHHMMToMinutes(t),
                        bookingForm.durationMinutes,
                        bookingForm.stylistName,
                        bookingForm.date
                      )
                    }
                    value={bookingForm.timeStr}
                    onChange={e => {
                      setBookingSubmitError(null);
                      setBookingForm({ ...bookingForm, timeStr: e.target.value });
                    }}
                    align="right"
                    className={`${fieldClass} tabular-nums`}
                  />
                </div>
              </div>

              {bookingDateHoliday && (
                <div className="px-2.5 py-1.5 rounded-lg bg-amber-50/95 dark:bg-amber-950/60 border border-amber-200/90 dark:border-amber-800/60 text-[11px] font-medium text-amber-950 dark:text-amber-100">
                  {bookingDateHoliday.isFullDay
                    ? `${bookingDateHoliday.name} · Salon Closed (Override Booking)`
                    : `${bookingDateHoliday.name} · Half Day Closed (${bookingDateHoliday.closedFrom}–${bookingDateHoliday.closedTo})`}
                </div>
              )}
            </div>
          ),
        },
        {
          id: 'booking-hourly-jump',
          content: (
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs md:text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                  Hourly Jump Availability
                </label>
                <span className="text-[10.5px] text-slate-500 dark:text-slate-400">
                  Partial hours remain open
                </span>
              </div>

              <div className="grid grid-cols-4 md:grid-cols-5 gap-1">
                {OPERATING_HOURS.map(hour => {
                  const defaultHourStr = `${String(hour).padStart(2, '0')}:00`;
                  const isAllQuartersBusy = checkSlotBusy(
                    hour,
                    bookingForm.stylistName,
                    bookingForm.date,
                    bookingForm.durationMinutes
                  );
                  const firstOpenInHour = getFirstOpenQuarterInHour(
                    hour,
                    bookingForm.stylistName,
                    bookingForm.date,
                    bookingForm.durationMinutes
                  );
                  const hasSomeBooking = QUARTER_OFFSETS.some(q =>
                    checkIntervalBusy(
                      hour * 60 + q,
                      15,
                      bookingForm.stylistName,
                      bookingForm.date
                    )
                  );
                  const activeHour = Math.floor(parseHHMMToMinutes(bookingForm.timeStr) / 60);
                  const isSelectedHour = activeHour === hour;

                  if (isAllQuartersBusy) {
                    return (
                      <div
                        key={hour}
                        title={`${bookingForm.stylistName} has no open ${bookingForm.durationMinutes}m intervals in ${defaultHourStr}`}
                        className="min-h-[44px] md:min-h-0 py-1 px-1 rounded-lg text-center text-xs md:text-[11px] tabular-nums border border-slate-200/70 dark:border-white/[0.06] bg-white/35 dark:bg-white/[0.03] text-slate-400 dark:text-slate-600 line-through select-none cursor-not-allowed flex items-center justify-center"
                      >
                        {defaultHourStr}
                      </div>
                    );
                  }

                  return (
                    <button
                      key={hour}
                      type="button"
                      onClick={() =>
                        setBookingForm({
                          ...bookingForm,
                          timeStr: firstOpenInHour || defaultHourStr
                        })
                      }
                      title={
                        hasSomeBooking && firstOpenInHour
                          ? `Sub-hour slots open inside ${hour}:00 (jumps to ${firstOpenInHour})`
                          : `Select ${defaultHourStr}`
                      }
                      className={`min-h-[44px] md:min-h-0 py-1 px-1 rounded-lg text-center text-xs md:text-[11px] tabular-nums font-semibold transition cursor-pointer border flex items-center justify-center gap-1 ${isSelectedHour
                        ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900 border-slate-900 dark:border-white shadow-2xs'
                        : hasSomeBooking
                          ? 'bg-teal-50/85 dark:bg-teal-950/35 text-teal-800 dark:text-teal-200 border-teal-300/80 dark:border-teal-700/60 hover:border-teal-500'
                          : 'bg-white/85 hover:bg-white dark:bg-white/[0.08] dark:hover:bg-white/[0.13] text-slate-800 dark:text-slate-200 border-slate-200/80 dark:border-white/12 shadow-[0_1px_2px_rgba(15,23,42,0.03)]'
                        }`}
                    >
                      <span>{defaultHourStr}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          ),
        },
        {
          id: 'booking-quarter-interval',
          content: (
            <QuarterHourIntervalPicker
              timeStr={bookingForm.timeStr}
              durationMinutes={Number(bookingForm.durationMinutes) || 30}
              onChangeTime={nextTime => setBookingForm(prev => ({ ...prev, timeStr: nextTime }))}
              isQuarterBusy={(startMin, dur) =>
                checkIntervalBusy(startMin, dur, bookingForm.stylistName, bookingForm.date)
              }
            />
          ),
        },
        {
          id: 'booking-duration',
          content: (
            <DurationPresetPicker
              durationMinutes={Number(bookingForm.durationMinutes) || 30}
              onChangeDuration={nextDuration =>
                setBookingForm(prev => ({ ...prev, durationMinutes: nextDuration }))
              }
              inputClassName={fieldClass}
            />
          ),
        },
        {
          id: 'booking-notes',
          content: (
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
          ),
        },
      ];

      const activeBookingLines =
        bookingForm.cartLines && bookingForm.cartLines.length > 0 ? bookingForm.cartLines : null;
      const liveBookingPrice = activeBookingLines
        ? activeBookingLines.reduce((acc, l) => acc + Math.max(0, Number(l.price) || 0), 0)
        : Math.max(0, Number(bookingForm.price) || 0);
      const liveBookingDuration = activeBookingLines
        ? activeBookingLines.reduce((acc, l, idx) => {
            const sDur = Math.min(240, Math.max(10, Number(l.durationMinutes) || 30));
            const sBuf = idx < activeBookingLines.length - 1 ? Math.max(0, Number(l.bufferMinutes) || 0) : 0;
            return acc + sDur + sBuf;
          }, 0)
        : Math.max(10, Number(bookingForm.durationMinutes) || 30);
      const liveBookingServiceLabel = activeBookingLines
        ? activeBookingLines.length > 1
          ? activeBookingLines.map((l) => l.serviceName).join(' + ')
          : activeBookingLines[0]?.serviceName || bookingForm.serviceName
        : bookingForm.serviceName;

      return (
        <div className="flex flex-col flex-initial min-h-0 max-h-full overflow-hidden">
          <div className="px-4 pt-3.5 pb-1 flex items-center justify-between gap-2 shrink-0">
            <div className="min-w-0">
              <h3 className="text-base md:text-sm font-semibold md:font-bold text-slate-900 dark:text-white truncate">
                Book Appointment
              </h3>
              <p className="text-xs md:text-[11px] text-slate-600 dark:text-slate-400 truncate tabular-nums">
                {liveBookingServiceLabel} · ₹{Math.round(liveBookingPrice).toLocaleString('en-IN')} ({liveBookingDuration}m)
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

          <SalonPagedForm
            blocks={bookingFormBlocks}
            resetKey={`booking-modal-${isBookingModalOpen ? 'open' : 'closed'}`}
            onSubmit={handleSaveBooking}
            onCancel={closeAllPanels}
            submitLabel={`Confirm ₹${Math.round(liveBookingPrice).toLocaleString('en-IN')}`}
            submittingLabel="Confirming..."
            isSubmitting={isSubmittingBooking}
            submitDisabled={isSelectedSlotBusy || isSelectedStylistOffDuty}
            cancelButtonClassName="h-10 md:h-9 px-4 text-sm md:text-xs font-medium"
            submitButtonClassName="h-10 md:h-9 px-4 text-sm md:text-xs font-medium"
            footerClassName="!bg-transparent !border-t-0 pt-1 pb-3.5"
            topBanner={
              bookingBannerMessage ? (
                <div className="px-3 py-2 rounded-xl bg-white/85 dark:bg-white/[0.07] border border-amber-300/70 dark:border-amber-500/30 text-slate-700 dark:text-slate-200 text-xs flex flex-wrap items-center justify-between gap-2 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
                  <span className="min-w-0 flex-1 leading-snug text-amber-900 dark:text-amber-200 font-medium">
                    {bookingBannerMessage}
                  </span>
                  {nextFreeBookingSlot && (
                    <button
                      type="button"
                      onClick={() => {
                        setBookingSubmitError(null);
                        setBookingForm(prev => ({ ...prev, timeStr: nextFreeBookingSlot }));
                      }}
                      className="tahoe-touch-target relative min-h-[34px] md:min-h-0 px-2.5 py-1 rounded-lg bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-700 text-white text-[11px] font-semibold shrink-0 cursor-pointer tabular-nums transition"
                    >
                      Use {nextFreeBookingSlot}
                    </button>
                  )}
                </div>
              ) : undefined
            }
          />
        </div>
      );
    }

    if (activeSidePanel === 'details' && selectedAppointment) {
      const selectedClientTier = resolveClientMembershipTier(clientsRecords, {
        clientId: selectedAppointment.clientId,
        clientPhone: selectedAppointment.clientPhone,
        fallbackTier: selectedAppointment.membershipTier ?? selectedMatchedClient?.membershipTier,
      });
      const resolvedCategory =
        selectedAppointment.serviceCategory ||
        liveServices.find(
          (s) =>
            s.id === selectedAppointment.serviceId ||
            s.name.toLowerCase() === selectedAppointment.serviceName.toLowerCase()
        )?.category ||
        servicesRecords.find(
          (s) =>
            s._id === selectedAppointment.serviceId ||
            s.name.toLowerCase() === selectedAppointment.serviceName.toLowerCase()
        )?.category ||
        'General';

      const statusLabel = formatScheduleStatusLabel(selectedAppointment.status);
      const statusToneClass = getStatusBadgeStyles(selectedAppointment.status);

      if (detailsTab === 'reschedule') {
        return (
          <div className="flex flex-col flex-initial min-h-0 max-h-full overflow-hidden">
            <div className="shrink-0 px-4 pt-3 pb-1.5 flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 min-w-0 flex-1">
                <button
                  type="button"
                  onClick={() => setDetailsTab('details')}
                  aria-label="Back to appointment overview"
                  className="tahoe-touch-target relative w-8 h-8 -ml-1.5 rounded-xl flex items-center justify-center text-slate-500 hover:text-slate-900 dark:text-zinc-400 dark:hover:text-white hover:bg-white/70 dark:hover:bg-white/10 transition shrink-0 cursor-pointer"
                >
                  <ArrowLeft className="w-4 h-4" />
                </button>
                <div className="min-w-0">
                  <h2 className="text-sm font-semibold text-slate-900 dark:text-white leading-snug truncate">
                    Reschedule Appointment
                  </h2>
                  <p className="text-[11px] text-slate-500 dark:text-zinc-400 leading-snug flex items-center gap-1 truncate">
                    <SalonClientTierName
                      name={selectedAppointment.clientName}
                      tier={selectedClientTier}
                      variant="compact"
                      className="truncate !whitespace-nowrap"
                    />
                    <span className="truncate">· {selectedAppointment.serviceName}</span>
                  </p>
                </div>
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

            <SalonPagedForm
              resetKey={`schedule-reschedule-${selectedAppointment._id}`}
              topBanner={
                rescheduleError ? (
                  <div className="px-3 py-2 rounded-xl bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 text-[11px] font-medium text-rose-800 dark:text-rose-200">
                    {rescheduleError}
                  </div>
                ) : undefined
              }
              onSubmit={(e) => {
                e.preventDefault();
                handleSaveReschedule();
              }}
              onCancel={() => setDetailsTab('details')}
              submitLabel="Update"
              submittingLabel="Saving..."
              isSubmitting={isUpdatingSchedule}
              submitIcon={<CheckCircle2 className="w-3.5 h-3.5" />}
              footerClassName="!bg-transparent !border-t-0"
              blocks={[
                {
                  id: 'reschedule-date-time',
                  content: (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                      <div>
                        <label className="text-[11px] text-slate-500 dark:text-slate-400 block mb-1">
                          Date *
                        </label>
                        <SalonDatePicker
                          required
                          aria-label="Reschedule Date"
                          min={minBookingDate}
                          disableClosedDates
                          value={rescheduleDate}
                          onChange={e => setRescheduleDate(e.target.value)}
                          getDateStatus={getPickerDateStatus}
                          className={`${fieldClass} tabular-nums`}
                        />
                      </div>
                      <div>
                        <label className="text-[11px] text-slate-500 dark:text-slate-400 block mb-1">
                          Start Time *
                        </label>
                        <SalonTimePicker
                          required
                          aria-label="Reschedule Start Time"
                          step={300}
                          isTimeDisabled={(t) =>
                            checkIntervalBusy(
                              parseHHMMToMinutes(t),
                              rescheduleDuration,
                              assignStylistVal || selectedAppointment.stylistName,
                              rescheduleDate,
                              selectedAppointment._id
                            )
                          }
                          value={rescheduleTimeStr}
                          onChange={e => setRescheduleTimeStr(e.target.value)}
                          align="right"
                          className={`${fieldClass} tabular-nums`}
                        />
                      </div>
                    </div>
                  ),
                },
                {
                  id: 'reschedule-duration',
                  content: (
                    <SubHourScheduleControls
                      timeStr={rescheduleTimeStr}
                      durationMinutes={rescheduleDuration}
                      onChangeTime={setRescheduleTimeStr}
                      onChangeDuration={setRescheduleDuration}
                      isQuarterBusy={(startMin, dur) =>
                        checkIntervalBusy(
                          startMin,
                          dur,
                          assignStylistVal || selectedAppointment.stylistName,
                          rescheduleDate,
                          selectedAppointment._id
                        )
                      }
                      inputClassName={fieldClass}
                    />
                  ),
                },
                {
                  id: 'reschedule-stylist',
                  content: (
                    <div className="space-y-1 text-xs">
                      <label className="text-[11px] text-slate-500 dark:text-slate-400 block">
                        Assigned Stylist *
                      </label>
                      <SalonSelect
                        required
                        searchable
                        searchPlaceholder="Assigned Stylist — type name"
                        aria-label="Assigned Stylist"
                        hoverHighlightTone="mint"
                        value={assignStylistVal}
                        onChange={e => setAssignStylistVal(e.target.value)}
                        className={selectClass}
                      >
                        {stylists.map(s => (
                          <option key={s.id} value={s.name}>
                            {s.name} ({s.specialty})
                          </option>
                        ))}
                      </SalonSelect>
                    </div>
                  ),
                },
              ] satisfies SalonPagedFormBlock[]}
            />
          </div>
        );
      }

      const nextLifecycleAction:
        | { label: string; onClick: () => void }
        | null =
        selectedAppointment.status === 'pending' || selectedAppointment.status === 'booked'
          ? {
              label: 'Confirm',
              onClick: () => handleUpdateStatus(selectedAppointment._id, 'confirmed'),
            }
          : selectedAppointment.status === 'confirmed'
          ? {
              label: 'Check In',
              onClick: () => handleUpdateStatus(selectedAppointment._id, 'checked_in'),
            }
          : selectedAppointment.status === 'checked_in'
          ? {
              label: 'Start Chair',
              onClick: () => handleUpdateStatus(selectedAppointment._id, 'in_chair'),
            }
          : selectedAppointment.status === 'in_chair'
          ? {
              label: 'Complete & Bill',
              onClick: () => openCompleteSalonPanel(selectedAppointment),
            }
          : null;

      const totalHistory = clientHistoryItems.length;
      const totalHistoryPages = Math.max(1, Math.ceil(totalHistory / apptHistoryPageSize));
      const safeHistoryPage = Math.min(apptHistoryPage, totalHistoryPages);
      const startIdx = (safeHistoryPage - 1) * apptHistoryPageSize;
      const endIdx = Math.min(startIdx + apptHistoryPageSize, totalHistory);
      const pagedHistory = clientHistoryItems.slice(startIdx, endIdx);
      const isLoadingSelectedHistory =
        Boolean(resolvedDetailsClientId) && loadingHistoryKey === resolvedDetailsClientId;

      return (
        <div className="flex flex-col flex-initial min-h-0 max-h-full overflow-hidden">
          {/* Header: Metallic Tier Name + Translucent Bento Status + Close X */}
          <div className="shrink-0 px-4 pt-3 pb-1.5 flex items-center justify-between gap-2">
            <div className="min-w-0 flex-1 flex items-center gap-1.5 flex-wrap">
              <h2 className="min-w-0">
                <SalonClientTierName
                  name={selectedAppointment.clientName}
                  tier={selectedClientTier}
                  variant="drawer"
                />
              </h2>
              <span
                className={`inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-semibold border shrink-0 whitespace-nowrap ${statusToneClass}`}
              >
                {statusLabel}
              </span>
            </div>

            <button
              type="button"
              onClick={closeAllPanels}
              aria-label="Close appointment details"
              className={headerCloseBtnClass}
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* 2-Tab Curved Rectangular Segmented Control */}
          <div className="px-4 pb-2 shrink-0">
            <SalonSegmentedControl<'overview' | 'history'>
              layoutId={`sched-details-tabs-${selectedAppointment._id}`}
              ariaLabel="Appointment details sections"
              compact={false}
              shape="rect"
              equalWidth={true}
              className="w-full"
              buttonClassName="text-[11px] min-h-[38px] sm:min-h-0 whitespace-nowrap"
              value={detailsPage}
              onChange={(nextPage) => {
                if (nextPage === 'history') setApptHistoryPage(1);
                setDetailsPage(nextPage);
              }}
              options={[
                { value: 'overview', label: 'Overview' },
                { value: 'history', label: `Visit History (${totalHistory})` },
              ]}
            />
          </div>

          {detailsPage === 'history' ? (
            <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
              <div
                ref={apptHistoryBodyRef}
                className="flex-1 min-h-0 overflow-y-auto overscroll-contain scrollbar-none px-4 py-1"
              >
                {isLoadingSelectedHistory && totalHistory === 0 ? (
                  <div className="rounded-2xl bg-white/80 dark:bg-white/[0.05] border border-slate-200/80 dark:border-white/10 px-3.5 py-2.5 text-xs text-slate-500 dark:text-zinc-400 flex items-center gap-2">
                    <RefreshCw className="w-3.5 h-3.5 animate-spin shrink-0" />
                    <span>Loading visit history…</span>
                  </div>
                ) : totalHistory === 0 ? (
                  <div className="rounded-2xl bg-white/80 dark:bg-white/[0.05] border border-slate-200/80 dark:border-white/10 px-3.5 py-2.5 space-y-1.5">
                    <div className="flex items-center gap-2 text-xs font-semibold text-slate-800 dark:text-zinc-200">
                      <History className="w-3.5 h-3.5 text-slate-400 dark:text-zinc-500 shrink-0" />
                      <span>No past visits recorded yet</span>
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-zinc-400 leading-relaxed">
                      Completed appointments and paid salon invoices appear here automatically.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-2 pb-2">
                    {pagedHistory.map((item, index) => (
                      <div
                        key={`${item.date}-${item.serviceName}-${startIdx + index}`}
                        className="rounded-2xl bg-white/80 dark:bg-white/[0.05] border border-slate-200/80 dark:border-white/10 px-3 py-2.5 space-y-1"
                      >
                        <div className="flex items-start justify-between gap-2 text-xs">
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
                            <span className="font-medium text-slate-700 dark:text-zinc-200">
                              Formula:{' '}
                            </span>
                            {item.colorFormula}
                          </div>
                        )}
                        {item.notes && (
                          <div className="text-[11px] text-slate-500 dark:text-zinc-400 whitespace-normal break-words">
                            {item.notes}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
              {totalHistory > apptHistoryPageSize && (
                <div className="shrink-0 px-4 py-2.5 flex items-center justify-end gap-2">
                  <SalonListPagination
                    totalItems={totalHistory}
                    currentPage={safeHistoryPage}
                    pageSize={apptHistoryPageSize}
                    onPageChange={setApptHistoryPage}
                  />
                </div>
              )}
            </div>
          ) : (
            <>
              <div
                data-testid="appointment-overview-body"
                className="flex-1 min-h-0 overflow-y-auto overscroll-contain scrollbar-none px-4 pt-1 pb-3 lg:py-1"
              >
                <SalonInspectorOverviewCard title="Appointment Overview">
                  <SalonInspectorKvRow
                    label="Client Name"
                    value={selectedAppointment.clientName}
                    emphasis
                  />
                  <SalonInspectorKvRow
                    label="Service"
                    value={selectedAppointment.serviceName}
                    emphasis
                  />
                  <SalonInspectorKvRow label="Category" value={resolvedCategory} />
                  <SalonInspectorKvRow label="Stylist" value={selectedAppointment.stylistName} />
                  <SalonInspectorKvRow
                    label="Date & Time"
                    value={`${new Date(selectedAppointment.scheduledTime).toLocaleDateString('en-IN', {
                      day: '2-digit',
                      month: 'short',
                    })} | ${formatTimeDisplay(selectedAppointment.scheduledTime)}`}
                    tabular
                  />
                  <SalonInspectorKvRow
                    label="Duration"
                    value={`${selectedAppointment.durationMinutes} mins`}
                    tabular
                  />
                  <SalonInspectorKvRow
                    label="Service Fee"
                    value={`₹${Number(selectedAppointment.price || 0).toLocaleString('en-IN')}`}
                    emphasis
                    tabular
                  />
                  {Array.isArray(selectedAppointment.services) &&
                    selectedAppointment.services.length > 0 && (
                      <SalonInspectorKvRow
                        label="Service Breakdown"
                        value={
                          <div className="space-y-1 text-right">
                            {selectedAppointment.services.map((seg, i) => (
                              <div key={`${seg.serviceName}-${i}`} className="text-[11px] text-slate-700 dark:text-zinc-200">
                                {seg.serviceName} · {seg.stylistName}
                                {seg.chairNumber ? ` (${seg.chairNumber})` : ''} · ₹{Math.round(seg.price || 0).toLocaleString('en-IN')}
                              </div>
                            ))}
                          </div>
                        }
                      />
                    )}
                  <SalonInspectorKvRow
                    label="Phone"
                    value={
                      <a
                        href={`tel:${String(selectedAppointment.clientPhone || '').replace(/\s+/g, '')}`}
                        className="font-medium text-slate-800 dark:text-zinc-200 hover:underline tabular-nums transition"
                      >
                        {selectedAppointment.clientPhone}
                      </a>
                    }
                  />
                  <SalonInspectorKvRow
                    label="Email"
                    value={selectedMatchedClient?.email || null}
                  />
                  <SalonInspectorKvRow
                    label="Membership Tier"
                    value={getClientTierLabel(selectedClientTier)}
                  />
                  <SalonInspectorKvRow
                    label="Status"
                    value={
                      <SalonSelect
                        aria-label="Appointment status"
                        hoverHighlightTone="mint"
                        value={
                          selectedAppointment.status === 'pending'
                            ? 'booked'
                            : selectedAppointment.status
                        }
                        onChange={(e) =>
                          handleUpdateStatus(
                            selectedAppointment._id,
                            e.target.value as
                              | 'booked'
                              | 'confirmed'
                              | 'checked_in'
                              | 'in_chair'
                              | 'completed'
                              | 'cancelled'
                              | 'no_show'
                          )
                        }
                        className="min-h-[26px] py-0.5 px-2 rounded-lg border border-slate-200/85 dark:border-white/12 bg-white/90 dark:bg-white/[0.07] text-[11.5px] font-semibold text-slate-800 dark:text-zinc-100 cursor-pointer"
                      >
                        <option value="booked">Booked</option>
                        <option value="confirmed">Confirmed</option>
                        <option value="checked_in">Checked In</option>
                        <option value="in_chair">In Chair</option>
                        <option value="completed">Completed</option>
                        <option value="no_show">No Show</option>
                        <option value="cancelled">Cancelled</option>
                      </SalonSelect>
                    }
                  />
                  <SalonInspectorKvRow
                    label="Notes"
                    value={selectedAppointment.notes?.trim() || null}
                  />
                </SalonInspectorOverviewCard>
              </div>

              {/* Directly Visible Actions Footer */}
              <div className="shrink-0 px-4 pt-2 pb-3 space-y-2 bg-transparent">
                {nextLifecycleAction && (
                  <button
                    type="button"
                    onClick={nextLifecycleAction.onClick}
                    className="w-full min-h-[40px] md:min-h-0 md:h-9 px-3 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold flex items-center justify-center gap-1.5 shadow-2xs transition cursor-pointer"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">{nextLifecycleAction.label}</span>
                  </button>
                )}

                <div className="grid grid-flow-col auto-cols-fr gap-2 lg:gap-1.5">
                  {onOpenAppointmentInPOS && selectedAppointment.status !== 'cancelled' && (
                    <button
                      type="button"
                      onClick={() => {
                        onOpenAppointmentInPOS(selectedAppointment);
                        closeAllPanels();
                      }}
                      title="Open in POS Billing Cart"
                      aria-label="Open in POS Billing Cart"
                      className="tahoe-touch-target min-h-[40px] md:min-h-0 md:h-9 px-1.5 rounded-lg border border-teal-200/90 dark:border-teal-700/60 bg-teal-50/85 hover:bg-teal-100/90 dark:bg-teal-950/40 dark:hover:bg-teal-900/50 text-teal-800 dark:text-teal-300 text-[11px] font-semibold inline-flex items-center justify-center gap-1 transition cursor-pointer min-w-0 whitespace-nowrap"
                    >
                      <Receipt className="w-3 h-3 shrink-0" />
                      <span>POS</span>
                    </button>
                  )}
                  {onNavigateToChats && (
                    <button
                      type="button"
                      onClick={() => {
                        onNavigateToChats(selectedAppointment.clientPhone);
                        closeAllPanels();
                      }}
                      title="Message via WhatsApp"
                      aria-label="Message via WhatsApp"
                      className="tahoe-touch-target min-h-[40px] md:min-h-0 md:h-9 px-1.5 rounded-lg border border-slate-200/85 dark:border-white/[0.12] bg-white/85 hover:bg-emerald-50/80 hover:border-emerald-300/70 hover:text-emerald-800 dark:bg-white/[0.06] dark:hover:bg-emerald-500/15 dark:hover:text-emerald-300 text-slate-800 dark:text-zinc-100 text-[11px] font-semibold inline-flex items-center justify-center gap-1 transition cursor-pointer min-w-0 whitespace-nowrap"
                    >
                      <MessageSquare className="w-3 h-3 shrink-0" />
                      <span>WhatsApp</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setDetailsPage('overview');
                      setDetailsTab('reschedule');
                    }}
                    title="Reschedule appointment"
                    className="tahoe-touch-target min-h-[40px] md:min-h-0 md:h-9 px-1.5 rounded-lg border border-slate-200/85 dark:border-white/[0.12] bg-white/85 hover:bg-slate-100 hover:border-slate-300/80 dark:bg-white/[0.06] dark:hover:bg-white/[0.11] text-slate-700 dark:text-zinc-200 text-[11px] font-semibold inline-flex items-center justify-center gap-1 transition cursor-pointer min-w-0 whitespace-nowrap"
                  >
                    <CalendarDays className="w-3 h-3 shrink-0" />
                    <span>Reschedule</span>
                  </button>
                  <button
                    type="button"
                    onClick={(e) =>
                      setDeleteTargetAppt({
                        appt: selectedAppointment,
                        anchorEl: e.currentTarget,
                        anchorRect: null,
                      })
                    }
                    aria-label="Delete appointment"
                    title="Delete appointment"
                    className="tahoe-touch-target min-h-[40px] md:min-h-0 md:h-9 px-1.5 rounded-lg border border-slate-200/85 dark:border-white/[0.12] bg-white/85 hover:bg-rose-50 hover:border-rose-200 hover:text-rose-600 dark:bg-white/[0.06] dark:hover:bg-rose-950/50 dark:hover:border-rose-500/40 dark:hover:text-rose-400 text-slate-600 dark:text-zinc-300 text-[11px] font-semibold inline-flex items-center justify-center gap-1 transition cursor-pointer min-w-0 whitespace-nowrap"
                  >
                    <Trash2 className="w-3 h-3 shrink-0" />
                    <span>Delete</span>
                  </button>
                </div>
              </div>
            </>
          )}
        </div>
      );
    }

    if (activeSidePanel === 'complete' && completingAppointment) {
      return (
        <SalonScheduleCompletionPosPanel
          key={`complete-pos-${completingAppointment._id}`}
          appointment={completingAppointment}
          salonName={tenant?.name || salonPosMeta.branchName || 'our salon'}
          salonMeta={salonPosMeta}
          servicesCatalog={servicesRecords}
          productsCatalog={productsCatalog}
          staffList={staffRecords}
          clientsList={clientsRecords}
          savedReviewUrl={savedReviewUrl}
          minBookingDate={minBookingDate}
          getDateStatus={getPickerDateStatus}
          onReviewUrlSaved={(url) => setSavedReviewUrl(url)}
          onClose={closeAllPanels}
          onInvoicePaid={(invoice, updatedAppt) => {
            setAppointments((prev) =>
              prev.map((a) =>
                a._id === completingAppointment._id
                  ? { ...(updatedAppt || a), status: 'completed' as const }
                  : a
              )
            );
            window.dispatchEvent(new CustomEvent('salon-staff-updated'));
            window.dispatchEvent(new CustomEvent('salon-data-updated'));
            if (invoice.lineItems.some((li) => li.itemType === 'product')) {
              window.dispatchEvent(new CustomEvent('salon-inventory-updated'));
            }
          }}
          onFinalizeVisit={handleFinalizeVisitCompletion}
          onToast={(msg, tone) => showToast(msg, tone || 'info')}
        />
      );
    }

    if (activeSidePanel === 'holidays') {
      const holidayChunks: SalonHoliday[][] = [];
      for (let i = 0; i < holidays.length; i += 3) {
        holidayChunks.push(holidays.slice(i, i + 3));
      }

      const holidayListBlocks: SalonPagedFormBlock[] =
        holidayChunks.length === 0
          ? [
              {
                id: 'holidays-configured-empty',
                content: (
                  <div className="space-y-2 pt-2 border-t border-slate-200/70 dark:border-white/10">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-slate-900 dark:text-white tabular-nums">
                        Configured Holidays (0)
                      </span>
                      <span className="text-[10.5px] text-slate-500 dark:text-slate-400">
                        Upcoming dates gray out
                      </span>
                    </div>
                    <div className="py-5 text-center text-xs text-slate-400">
                      No custom holidays added
                    </div>
                  </div>
                ),
              },
            ]
          : holidayChunks.map((chunk, chunkIdx) => ({
              id: `holidays-configured-chunk-${chunkIdx}-n${chunk.length}-t${holidays.length}`,
              content: (
                <div className={`space-y-1.5 ${chunkIdx === 0 ? 'pt-2 border-t border-slate-200/70 dark:border-white/10' : ''}`}>
                  {chunkIdx === 0 && (
                    <div className="flex flex-wrap items-center justify-between gap-2 pb-0.5">
                      <span className="text-xs font-semibold text-slate-900 dark:text-white tabular-nums">
                        Configured Holidays ({holidays.length})
                      </span>
                      <span className="text-[10.5px] text-slate-500 dark:text-slate-400">
                        Upcoming dates gray out
                      </span>
                    </div>
                  )}
                  <div className="divide-y divide-slate-100 dark:divide-white/[0.06] rounded-xl bg-white/65 dark:bg-white/[0.04] border border-slate-200/75 dark:border-white/10 px-2.5">
                    {chunk.map((h) => (
                      <div
                        key={h.date}
                        className="py-2 flex items-center justify-between text-xs gap-2"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 min-w-0 flex-wrap">
                            <span className="text-xs md:text-[11px] font-semibold text-slate-600 dark:text-slate-400 tabular-nums shrink-0">
                              {h.date}
                            </span>
                            <span className="font-medium text-slate-900 dark:text-white whitespace-normal break-words">
                              {h.name}
                            </span>
                          </div>
                          {h.isFullDay === false && h.closedFrom && h.closedTo && (
                            <span className="text-[10.5px] text-slate-500 dark:text-slate-400 tabular-nums block mt-0.5">
                              {formatHolidayTimingBadge(h)}
                            </span>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => handleDeleteHoliday(h.date)}
                          className="tahoe-touch-target relative w-8 h-8 md:w-7 md:h-7 flex items-center justify-center rounded-lg text-slate-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-950/40 transition cursor-pointer shrink-0"
                          title={`Delete holiday ${h.name}`}
                          aria-label={`Delete holiday ${h.name}`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              ),
            }));

      return (
        <div className="flex flex-col flex-initial min-h-0 max-h-full overflow-hidden">
          <div className="px-4 pt-3.5 pb-1 flex items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-2 min-w-0">
              <CalendarOff className="w-4 h-4 text-teal-700 dark:text-teal-300 shrink-0" />
              <h3 className="text-[15px] md:text-sm font-bold text-slate-900 dark:text-white whitespace-normal break-words leading-snug">
                Working Days &amp; Holidays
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

          <SalonPagedForm
            resetKey={`schedule-holidays-${isHolidayModalOpen}`}
            onSubmit={(e) => {
              e.preventDefault();
              saveHolidays(holidays, weeklyOffDays, holidayExceptions);
              closeAllPanels();
            }}
            onCancel={closeAllPanels}
            submitLabel="Done"
            submittingLabel="Closing..."
            isSubmitting={false}
            footerClassName="!bg-transparent !border-t-0"
            blocks={[
              {
                id: 'holidays-weekly-off',
                content: (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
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
                    <div className="grid grid-cols-4 sm:grid-cols-7 gap-1.5 sm:gap-1 pt-0.5">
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
                            className={`h-12 rounded-xl md:rounded-lg text-xs font-semibold transition cursor-pointer flex flex-col items-center justify-center border ${isActive
                              ? 'bg-slate-900 text-white border-slate-900 dark:bg-white dark:text-slate-900 dark:border-white shadow-2xs'
                              : 'bg-white/75 hover:bg-white dark:bg-white/[0.06] dark:hover:bg-white/[0.12] text-slate-700 dark:text-slate-300 border-slate-300/70 dark:border-white/10'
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
                ),
              },
              {
                id: `holidays-add-custom-${newHolidayFullDay ? 'full' : 'half'}`,
                content: (
                  <div data-holiday-add-block="true" className="pt-2 border-t border-slate-200/70 dark:border-white/10 space-y-2.5">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <span className="text-xs font-semibold text-slate-900 dark:text-white">
                        Add Specific Holiday Date
                      </span>
                      <span className="text-[11px] text-slate-500 dark:text-slate-400">
                        Full or half-day closure
                      </span>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-xs">
                      <div>
                        <SalonDatePicker
                          min={todayIso}
                          value={newHolidayDate}
                          onChange={e => setNewHolidayDate(e.target.value)}
                          className={`${fieldClass} tabular-nums`}
                          data-skip-validate="true"
                        />
                      </div>
                      <div>
                        <input
                          type="text"
                          placeholder="Holiday name (e.g. Diwali)"
                          value={newHolidayName}
                          onChange={e => setNewHolidayName(e.target.value)}
                          className={fieldClass}
                        />
                      </div>
                    </div>

                    <div className="space-y-2 pt-0.5 text-xs">
                      <div className="inline-flex flex-wrap rounded-xl p-0.5 bg-slate-100 dark:bg-[#181920] border border-slate-200/80 dark:border-white/[0.09]">
                        <button
                          type="button"
                          onClick={() => setNewHolidayFullDay(true)}
                          className={`tahoe-touch-target relative min-h-[34px] lg:min-h-0 px-2.5 py-1 rounded-lg text-[11px] font-semibold transition cursor-pointer ${newHolidayFullDay
                            ? 'bg-white dark:bg-[#22242c] text-slate-900 dark:text-white shadow-2xs'
                            : 'text-slate-500 dark:text-slate-400 hover:text-slate-800'
                            }`}
                        >
                          Full Day
                        </button>
                        <button
                          type="button"
                          onClick={() => setNewHolidayFullDay(false)}
                          className={`tahoe-touch-target relative min-h-[34px] lg:min-h-0 px-2.5 py-1 rounded-lg text-[11px] font-semibold transition cursor-pointer ${!newHolidayFullDay
                            ? 'bg-white dark:bg-[#22242c] text-slate-900 dark:text-white shadow-2xs'
                            : 'text-slate-500 dark:text-slate-400 hover:text-slate-800'
                            }`}
                        >
                          Half Day / Timing
                        </button>
                      </div>

                      {!newHolidayFullDay && (
                        <div className="space-y-2">
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            <div>
                              <label className="text-[11px] text-slate-500 dark:text-slate-400 block mb-1">
                                Closed From
                              </label>
                              <SalonTimePicker
                                step={900}
                                value={newHolidayFrom}
                                onChange={e => setNewHolidayFrom(e.target.value)}
                                className={`${fieldClass} bg-slate-50 dark:bg-[#181920]`}
                              />
                            </div>
                            <div>
                              <label className="text-[11px] text-slate-500 dark:text-slate-400 block mb-1">
                                Closed To
                              </label>
                              <SalonTimePicker
                                step={900}
                                value={newHolidayTo}
                                onChange={e => setNewHolidayTo(e.target.value)}
                                align="right"
                                className={`${fieldClass} bg-slate-50 dark:bg-[#181920]`}
                              />
                            </div>
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                setNewHolidayFrom('09:00');
                                setNewHolidayTo('14:00');
                              }}
                              className="tahoe-touch-target relative min-h-[34px] md:min-h-0 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-white/[0.12] text-[11px] font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/[0.08] cursor-pointer"
                            >
                              Morning (09:00–14:00)
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setNewHolidayFrom('14:00');
                                setNewHolidayTo('20:00');
                              }}
                              className="tahoe-touch-target relative min-h-[34px] md:min-h-0 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-white/[0.12] text-[11px] font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/[0.08] cursor-pointer"
                            >
                              Afternoon (14:00–20:00)
                            </button>
                          </div>
                        </div>
                      )}
                    </div>

                    <div className="flex justify-end pt-0.5">
                      <button
                        type="button"
                        onClick={handleAddCustomHoliday}
                        className="min-h-[44px] md:min-h-0 md:h-8 px-3.5 md:px-3 rounded-xl md:rounded-lg bg-teal-700 hover:bg-teal-800 text-white dark:bg-teal-600 dark:hover:bg-teal-700 text-xs font-semibold transition cursor-pointer flex items-center gap-1.5 shadow-2xs"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Add Holiday</span>
                      </button>
                    </div>
                  </div>
                ),
              },
              ...holidayListBlocks,
            ] satisfies SalonPagedFormBlock[]}
          />
        </div>
      );
    }

    return null;
  };

  return (
    <MotionConfig reducedMotion="user">
      <div className="animate-in fade-in duration-200 lg:flex-1 lg:h-full lg:min-h-0 lg:flex lg:flex-col lg:overflow-hidden @container">
        <SalonValidationPopover
          error={holidayValidationError}
          onDismiss={() => setHolidayValidationError(null)}
        />
        <SalonConfirmDialog
          open={Boolean(deleteTargetAppt)}
          title="Delete Appointment"
          description={`Remove ${deleteTargetAppt?.appt.clientName || 'this client'}'s booking for ${deleteTargetAppt?.appt.serviceName || 'this service'}?`}
          confirmLabel="Delete"
          isBusy={isDeletingAppt}
          anchorEl={deleteTargetAppt?.anchorEl ?? null}
          anchorRect={deleteTargetAppt?.anchorRect ?? null}
          onConfirm={handleConfirmDeleteAppt}
          onCancel={() => setDeleteTargetAppt(null)}
        />
        <SalonNoticeToast
          notice={noticeToast}
          onDismiss={() => setNoticeToast(null)}
        />

        <AnimatePresence>
          {waitlistRecovery && waitlistRecovery.matches.length > 0 && (
            <motion.div
              initial={{ opacity: 0, y: -10, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -8, scale: 0.97 }}
              transition={{ duration: 0.16 }}
              className={`fixed ${noticeToast ? 'top-[calc(3.5rem+env(safe-area-inset-top))]' : 'top-[max(1rem,env(safe-area-inset-top))]'} right-[max(1rem,env(safe-area-inset-right))] left-4 sm:left-auto z-50 sm:w-[348px] max-w-[calc(100vw-2rem)] rounded-2xl salon-liquid-glass p-3.5 space-y-2.5`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <div className="w-7 h-7 rounded-xl bg-amber-500/15 border border-amber-500/30 text-amber-700 dark:text-amber-300 flex items-center justify-center shrink-0">
                    <Clock className="w-3.5 h-3.5" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-slate-900 dark:text-white leading-snug">
                      Waitlist Match for Opened Slot
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums leading-snug">
                      {waitlistRecovery.freedSlot.date} · {waitlistRecovery.freedSlot.time} · {waitlistRecovery.freedSlot.stylistName}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setWaitlistRecovery(null)}
                  aria-label="Dismiss waitlist match"
                  className="tahoe-touch-target relative w-8 h-8 flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer shrink-0"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="space-y-1.5 max-h-48 overflow-y-auto scrollbar-none">
                {waitlistRecovery.matches.slice(0, 3).map((match) => (
                  <div
                    key={match._id}
                    className="p-2 rounded-xl bg-white/75 dark:bg-white/[0.06] border border-slate-200/80 dark:border-white/10 flex flex-wrap items-center justify-between gap-2"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-semibold text-slate-900 dark:text-white break-words">
                        <SalonClientTierName
                          name={match.clientName}
                          tier={resolveClientMembershipTier(clientsRecords, {
                            clientPhone: match.clientPhone,
                          })}
                          variant="compact"
                        />
                      </p>
                      <p className="text-[10.5px] text-slate-500 dark:text-slate-400 break-words">
                        {match.serviceName} · {match.preferredTime}
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={notifyingWaitlistId === match._id}
                      onClick={async () => {
                        setNotifyingWaitlistId(match._id);
                        try {
                          await apiClient(`/api/salon/waitlist/${match._id}/notify`, {
                            method: 'POST',
                            body: JSON.stringify({
                              origin: typeof window !== 'undefined' ? window.location.origin : undefined,
                              salonSlug: tenant?.slug,
                              freedTime: waitlistRecovery.freedSlot.time,
                            }),
                          });
                          showToast(`Sent personal booking link to ${match.clientName}`, 'success');
                          setWaitlistRecovery(prev => {
                            if (!prev) return null;
                            const remaining = prev.matches.filter(m => m._id !== match._id);
                            return remaining.length > 0 ? { ...prev, matches: remaining } : null;
                          });
                          window.dispatchEvent(new CustomEvent('salon-data-updated'));
                        } catch (err: unknown) {
                          const msg = err instanceof Error ? err.message : 'Could not send booking link';
                          showToast(msg, 'error');
                        } finally {
                          setNotifyingWaitlistId(null);
                        }
                      }}
                      className="tahoe-touch-target relative min-h-[36px] md:min-h-0 px-2.5 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-[11px] font-bold inline-flex items-center gap-1 transition cursor-pointer disabled:opacity-50 shrink-0"
                    >
                      <Send className="w-3 h-3" />
                      <span>{notifyingWaitlistId === match._id ? 'Sending' : 'Send Link'}</span>
                    </button>
                  </div>
                ))}
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* ── SCHEDULE BENTO KPI STRIP (Full-width & Stationary Above Split Workspace) ── */}
        <SalonKpiStrip visible={showKpiWidgets}>
          {(() => {
            const activeStaff = stylists.filter((s) => s.status !== 'off_duty').length;
            const busyStaff = stylists.filter((s) => s.status === 'in_chair').length;
            const availStaff = stylists.filter((s) => s.status === 'available').length;
            const offStaff = stylists.filter((s) => s.status === 'off_duty').length;
            const totalStaff = Math.max(stylists.length, 1);
            const chairOccPct = selectedDayHoliday
              ? 0
              : Math.min(100, Math.round((selectedDayPulse.inChair / Math.max(activeStaff, 1)) * 100));
            const totalBookDenom = Math.max(selectedDayPulse.total, 1);
            const realizedPct =
              selectedDayPulse.revenue > 0
                ? Math.round((selectedDayPulse.realizedRevenue / selectedDayPulse.revenue) * 100)
                : 0;
            const grossWithLost = Math.max(selectedDayPulse.revenue + selectedDayPulse.lostCancelValue, 1);

            return (
              <>
                <SalonKpiCard
                  label="Confirmation & Risk"
                  value={selectedDayHoliday ? 0 : selectedDayPulse.total}
                  tone={selectedDayPulse.unconfirmed > 0 ? 'amber' : 'purple'}
                  badge={
                    selectedDayHoliday
                      ? 'Holiday'
                      : selectedDayPulse.unconfirmed > 0
                      ? `${selectedDayPulse.unconfirmed} unconfirmed`
                      : 'All confirmed'
                  }
                  subtext={
                    selectedDayHoliday
                      ? selectedDayHoliday.name
                      : `${selectedDayPulse.confirmed} confirmed · ${selectedDayPulse.completed} completed`
                  }
                  tooltip={`Booked: ${selectedDayPulse.total} · Confirmed: ${selectedDayPulse.confirmed} · Unconfirmed: ${selectedDayPulse.unconfirmed} · Completed: ${selectedDayPulse.completed}`}
                  bottomVisual={
                    <MicroProportionalTrack
                      segments={[
                        { pct: (selectedDayPulse.completed / totalBookDenom) * 100, tone: 'purple', label: 'Completed' },
                        { pct: (selectedDayPulse.confirmed / totalBookDenom) * 100, tone: 'blue', label: 'Confirmed' },
                        { pct: (selectedDayPulse.unconfirmed / totalBookDenom) * 100, tone: 'amber', label: 'Unconfirmed' },
                      ]}
                    />
                  }
                  onClick={() => {
                    setViewMode('table');
                    setStatusFilter('all');
                    setTablePage(1);
                  }}
                />
                <SalonKpiCard
                  label="Live Chair Flow"
                  value={selectedDayHoliday ? 0 : selectedDayPulse.inChair}
                  tone={selectedDayPulse.unbilledCompleted > 0 ? 'amber' : 'purple'}
                  badgeTone={selectedDayPulse.unbilledCompleted > 0 ? 'amber' : 'mint'}
                  badge={
                    selectedDayPulse.unbilledCompleted > 0
                      ? `${selectedDayPulse.unbilledCompleted} unbilled`
                      : 'All billed'
                  }
                  subtext={
                    selectedDayHoliday
                      ? 'Closed on holiday'
                      : `${busyStaff} active stylist${busyStaff === 1 ? '' : 's'} · ${selectedDayPulse.checkedIn} waiting`
                  }
                  tooltip={`In chair: ${selectedDayPulse.inChair} · Lobby checked-in: ${selectedDayPulse.checkedIn} · Completed unbilled: ${selectedDayPulse.unbilledCompleted}`}
                  microVisual={
                    <MicroGradientRing
                      pct={chairOccPct}
                      tone={selectedDayPulse.unbilledCompleted > 0 ? 'amber' : 'purple'}
                    />
                  }
                  onClick={() => {
                    setViewMode('table');
                    setStatusFilter((prev) => (prev === 'in_chair' ? 'all' : 'in_chair'));
                    setTablePage(1);
                  }}
                  isActive={viewMode === 'table' && statusFilter === 'in_chair'}
                />
                <SalonKpiCard
                  label="Day Value & Lost Slots"
                  value={`₹${selectedDayPulse.revenue.toLocaleString('en-IN')}`}
                  tone={selectedDayPulse.lostCancelValue > 0 ? 'coral' : 'blue'}
                  badge={
                    selectedDayPulse.lostCancelValue > 0
                      ? `₹${selectedDayPulse.lostCancelValue.toLocaleString('en-IN')} lost`
                      : `${realizedPct}% realized`
                  }
                  subtext={
                    selectedDayPulse.cancelled > 0
                      ? `${selectedDayPulse.cancelled} cancelled/no-show · Open ledger`
                      : `₹${selectedDayPulse.realizedRevenue.toLocaleString('en-IN')} realized so far`
                  }
                  tooltip={`Scheduled day value: ₹${selectedDayPulse.revenue.toLocaleString('en-IN')} · Realized (in-chair + done): ₹${selectedDayPulse.realizedRevenue.toLocaleString('en-IN')} · Cancelled/No-show loss: ₹${selectedDayPulse.lostCancelValue.toLocaleString('en-IN')}`}
                  microVisual={
                    <MicroSmoothSparkline
                      tone={selectedDayPulse.lostCancelValue > 0 ? 'coral' : 'blue'}
                      values={[
                        Math.max(10, Math.round(selectedDayPulse.realizedRevenue * 0.25)),
                        Math.max(15, Math.round(selectedDayPulse.realizedRevenue * 0.6)),
                        Math.max(20, selectedDayPulse.realizedRevenue),
                        Math.max(20, selectedDayPulse.revenue),
                        Math.max(10, Math.round(grossWithLost * 0.9))
                      ]}
                    />
                  }
                  onClick={() => {
                    window.dispatchEvent(
                      new CustomEvent('tharo:widget-drilldown', {
                        detail: {
                          vertical: 'salon',
                          widgetId: 'salon_revenue_collected',
                          targetSubTab: 'invoices',
                        },
                      })
                    );
                  }}
                />
                <SalonKpiCard
                  label="Open Chair Capacity"
                  value={selectedDayHoliday ? '0h' : `${selectedDayPulse.openChairHours}h`}
                  tone={selectedDayHoliday ? 'neutral' : 'purple'}
                  badge={`${selectedDayHoliday ? 0 : activeStaff}/${stylists.length} on duty`}
                  subtext={
                    selectedDayHoliday
                      ? 'All staff off duty'
                      : `${availStaff} open · ${busyStaff} seated · ${offStaff} absent`
                  }
                  tooltip={`Estimated open bookable chair hours today: ${selectedDayPulse.openChairHours}h across ${activeStaff} on-duty stylists`}
                  microVisual={
                    <MicroCapsuleBars
                      tone="purple"
                      labels={['In Chair', 'Available', 'Off Duty', 'Active']}
                      values={[
                        Math.max(1, busyStaff),
                        Math.max(1, availStaff),
                        Math.max(0, offStaff),
                        Math.max(1, activeStaff),
                        Math.max(1, totalStaff)
                      ]}
                    />
                  }
                  onClick={() => {
                    window.dispatchEvent(
                      new CustomEvent('tharo:widget-drilldown', {
                        detail: {
                          vertical: 'salon',
                          widgetId: 'salon_staff_utilization',
                          targetSubTab: 'staff',
                        },
                      })
                    );
                  }}
                />
              </>
            );
          })()}
        </SalonKpiStrip>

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
                  <h3 className="text-[13.5px] font-semibold text-slate-900 dark:text-white truncate">
                    Filters
                  </h3>
                  <div className="flex items-center gap-1 shrink-0">
                    {(activeScheduleFilterCount > 0 || searchTerm.trim() !== '') && (
                      <button
                        type="button"
                        onClick={handleResetScheduleFilters}
                        className="tahoe-touch-target relative text-[11px] font-medium text-teal-700 dark:text-teal-400 hover:underline px-1.5 py-0.5 rounded-lg cursor-pointer"
                      >
                        Reset
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={handleCloseScheduleDrawer}
                      title="Close Filters Sidebar"
                      aria-label="Close Filters Sidebar"
                      className="tahoe-touch-target relative w-8 h-8 lg:w-7 lg:h-7 rounded-xl inline-flex items-center justify-center text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-white hover:bg-white/70 dark:hover:bg-white/[0.08] transition cursor-pointer"
                    >
                      {filterController.mode === 'docked' ? (
                        <PanelLeftClose className="w-3.5 h-3.5" />
                      ) : (
                        <X className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>
                </div>
              </div>

              {/* Scrollable Disclosure Sections (all ON by default) */}
              <div className="px-3 pt-1 pb-3 space-y-2.5 min-h-0 overflow-y-auto overscroll-contain scrollbar-none">
                <SalonFilterDisclosureSection
                  title="Appointment Status"
                  summary={
                    !openFilterSections.status && statusFilter !== 'all'
                      ? statusFilter === 'unbilled'
                        ? 'Unbilled'
                        : statusFilter === 'cancelled_or_no_show'
                        ? 'Cancelled / No Show'
                        : formatScheduleStatusLabel(statusFilter)
                      : undefined
                  }
                  isOpen={openFilterSections.status}
                  onToggle={() => setOpenFilterSections(prev => ({ ...prev, status: !prev.status }))}
                >
                  <div className="space-y-0.5">
                    {[
                      { value: 'all', label: 'All Statuses', count: scheduleFacetCounts.statuses.all },
                      { value: 'booked', label: 'Booked', count: scheduleFacetCounts.statuses.booked },
                      { value: 'confirmed', label: 'Confirmed', count: scheduleFacetCounts.statuses.confirmed },
                      { value: 'checked_in', label: 'Checked In', count: scheduleFacetCounts.statuses.checked_in },
                      { value: 'in_chair', label: 'In Chair', count: scheduleFacetCounts.statuses.in_chair },
                      { value: 'completed', label: 'Completed', count: scheduleFacetCounts.statuses.completed },
                      { value: 'unbilled', label: 'Completed (Unbilled)', count: scheduleFacetCounts.statuses.unbilled },
                      { value: 'pending', label: 'Pending', count: scheduleFacetCounts.statuses.pending },
                      { value: 'cancelled_or_no_show', label: 'Cancelled & No Show', count: scheduleFacetCounts.statuses.cancelled_or_no_show },
                      { value: 'no_show', label: 'No Show', count: scheduleFacetCounts.statuses.no_show },
                      { value: 'cancelled', label: 'Cancelled', count: scheduleFacetCounts.statuses.cancelled },
                    ].map(item => {
                      const active = statusFilter === item.value;
                      return (
                        <button
                          key={item.value}
                          type="button"
                          onClick={() => setStatusFilter(item.value)}
                          className={`w-full min-h-[40px] lg:min-h-[30px] px-2.5 py-1.5 rounded-xl flex items-center justify-between text-left text-[12.5px] transition cursor-pointer ${active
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
                  <SalonFilterSortSection
                    isOpen={openFilterSections.sort}
                    onToggle={() => setOpenFilterSections(prev => ({ ...prev, sort: !prev.sort }))}
                    activeValue={scheduleSortField}
                    activeDirection={scheduleSortDirection}
                    defaultValue="scheduledTime"
                    onSelect={handleScheduleSortColumn}
                    options={[
                      { value: 'scheduledTime', label: 'Date & Time' },
                      { value: 'clientName', label: 'Client Name' },
                      { value: 'price', label: 'Price' },
                      { value: 'status', label: 'Status' },
                    ]}
                  />
                )}

                {(viewMode === 'table' || calendarScale === 'day') && (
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
                              setMobileSelectedStylist('all');
                            }}
                            className={`w-full min-h-[40px] lg:min-h-[30px] px-2.5 py-1.5 rounded-xl flex items-center justify-between text-left text-[12.5px] transition cursor-pointer ${active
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
                      onClick={() => handleSelectStylistFilter('all')}
                      className={`w-full min-h-[30px] px-2.5 py-1.5 rounded-xl flex items-center justify-between text-left text-[12.5px] transition cursor-pointer ${stylistFilter === 'all'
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
                          onClick={() => handleSelectStylistFilter(active ? 'all' : s.name)}
                          className={`w-full min-h-[30px] px-2.5 py-1.5 rounded-xl flex items-center justify-between gap-2 text-left text-[12.5px] transition cursor-pointer ${active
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
              </div>
            </div>
          </SalonAdaptiveFilterDrawer>

          <div className="flex-1 min-w-0 w-full @container space-y-3 sm:space-y-4 lg:space-y-0 lg:flex lg:flex-col lg:min-h-0 lg:overflow-hidden lg:gap-3">
            {/* ── UNIFIED SINGLE-ROW TOOLBAR (Desktop/Tablet >= 768px untouched) ── */}
            <div className="hidden md:block shrink-0">
              <SalonToolbarBar
                compact={isOverflowMenuCompact}
                nowrap={effectiveToolbarWidth >= 600}
                onWidthChange={setToolbarWidth}
                className="shrink-0"
              >
                <div className="flex items-center gap-1.5 sm:gap-2 min-w-0 flex-1 overflow-hidden">
                  {!filterController.isInlineDocked && (
                    <SalonFiltersToggleButton
                      isOpen={filterController.isFilterVisible}
                      compact={isFilterToggleCompact}
                      onClick={filterController.toggleFilters}
                      activeCount={activeScheduleFilterCount}
                    />
                  )}

                  {viewMode === 'calendar' && (
                    <SalonSegmentedControl
                      layoutId="salon-schedule-calendar-scale"
                      ariaLabel="Calendar scale"
                      compact={isScaleControlCompact}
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
                  )}

                  {filterController.showToolbarSearch && (
                    <SalonToolbarSearch
                      value={searchTerm}
                      onChange={setSearchTerm}
                      placeholder="Search client, phone, service..."
                      compact={filterController.isSearchCompact}
                      surface="toolbar"
                      enableSlashShortcut={false}
                      className="flex-1 min-w-0 max-w-[300px]"
                    />
                  )}

                  <SalonDrilldownFilterPill
                    label={activeDrilldownLabel}
                    onClear={handleResetScheduleFilters}
                  />

                  {viewMode === 'calendar' && calendarScale === 'day' && selectedDayHoliday && (
                    <div className="hidden sm:flex items-center gap-1 px-2 h-8 rounded-xl bg-slate-100 dark:bg-white/[0.08] border border-slate-200 dark:border-white/15 text-xs font-semibold text-slate-800 dark:text-zinc-200 shrink-0">
                      <CalendarOff className="w-3.5 h-3.5 text-slate-500 dark:text-zinc-400 shrink-0" />
                      <span className="hidden @[740px]:inline truncate max-w-[110px]">
                        {selectedDayHoliday.name}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleToggleDateHoliday(selectedDayIso)}
                        className="tahoe-touch-target relative ml-0.5 p-0.5 rounded-md hover:bg-slate-200 dark:hover:bg-white/15 text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
                        title={`Unmark Holiday: ${selectedDayHoliday.name} (Open Today)`}
                        aria-label={`Unmark Holiday: ${selectedDayHoliday.name}`}
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  )}
                </div>

                {/* Trailing Edge Strict Order: Pagination → Utilities / Overflow → +Book */}
                <div className="flex flex-wrap sm:flex-nowrap items-center justify-end gap-1.5 min-w-0 max-w-full shrink-0 ml-auto">
                  {viewMode === 'table' && (
                    <SalonListPagination
                      totalItems={filteredAppointments.length}
                      currentPage={safeTablePage}
                      pageSize={dynamicPageSize}
                      onPageChange={setTablePage}
                    />
                  )}

                  <SalonToolbarOverflowMenu
                    compact={isOverflowMenuCompact}
                    items={[
                      {
                        id: 'send-booking-link',
                        label:
                          activeSidePanel === 'dispatch'
                            ? 'Close Send Booking Link'
                            : 'Send Booking Link',
                        title:
                          activeSidePanel === 'dispatch'
                            ? 'Close Send Booking Link'
                            : 'Send Booking Link',
                        icon: <Send className="w-4 h-4 shrink-0" />,
                        onClick: openDispatchPanel,
                        isActive: activeSidePanel === 'dispatch',
                      },
                      {
                        id: 'manage-holidays',
                        label:
                          activeSidePanel === 'holidays'
                            ? 'Close Holidays & Offs'
                            : 'Working Days & Holidays',
                        title:
                          activeSidePanel === 'holidays'
                            ? 'Close Holidays & Offs'
                            : 'Working Days & Holidays',
                        icon: <CalendarOff className="w-4 h-4 shrink-0" />,
                        onClick: () => openHolidayPanel(),
                        isActive: activeSidePanel === 'holidays',
                      },
                      {
                        id: 'refresh-schedule',
                        label: 'Refresh Schedule & Staff',
                        title: 'Refresh Schedule & Staff',
                        icon: (
                          <RefreshCw
                            className={`w-4 h-4 shrink-0 ${isLoading ? 'animate-spin text-teal-700 dark:text-teal-400' : ''}`}
                          />
                        ),
                        onClick: handleRefreshAll,
                      },
                    ]}
                    viewToggle={{
                      layoutId: 'salon-schedule-view-mode',
                      ariaLabel: 'Schedule view mode',
                      value: viewMode,
                      onChange: (next) => setViewMode(next as 'table' | 'calendar'),
                      options: [
                        { value: 'table', label: 'Table View', icon: <List className="w-3.5 h-3.5 shrink-0" /> },
                        { value: 'calendar', label: 'Calendar View', icon: <CalendarIcon className="w-3.5 h-3.5 shrink-0" /> },
                      ],
                    }}
                  />

                  {activeSidePanel !== 'booking' && (viewMode === 'calendar' || appointments.length > 0) && (
                    <SalonToolbarPrimaryButton
                      icon={<Plus className="w-3.5 h-3.5" />}
                      label="Book Appointment"
                      mobileLabel="Book"
                      compact={isPrimaryButtonCompact || isAnyPanelOpen}
                      onClick={() => handleOpenBooking()}
                      isActive={false}
                      title="Book Appointment"
                    />
                  )}
                </div>
              </SalonToolbarBar>
            </div>

            {/* Mobile Non-Overlapping 2-Tier Schedule Toolbar (< 768px) */}
            <div className="md:hidden shrink-0">
              <SalonToolbarBar compact className="!flex-col !items-stretch !gap-2">
                <div className="flex flex-wrap items-center justify-between gap-1.5 min-w-0 w-full">
                  <div className="flex items-center gap-1 min-w-0 flex-1">
                    <SalonFiltersToggleButton
                      isOpen={filterController.isFilterVisible}
                      compact
                      onClick={filterController.toggleFilters}
                      activeCount={activeScheduleFilterCount}
                    />
                    {viewMode === 'calendar' && (
                      <SalonSegmentedControl
                        layoutId="salon-schedule-calendar-scale-mobile"
                        ariaLabel="Calendar scale"
                        compact
                        className="w-fit shrink-0"
                        buttonClassName="px-2 text-[11px]"
                        value={calendarScale}
                        onChange={setCalendarScale}
                        options={[
                          { value: 'day', label: 'Day' },
                          { value: 'week', label: 'Wk' },
                          { value: 'month', label: 'Mo' },
                        ]}
                      />
                    )}
                    <SalonToolbarSearch
                      value={searchTerm}
                      onChange={setSearchTerm}
                      placeholder="Search client, phone..."
                      compact
                      surface="toolbar"
                      enableSlashShortcut={false}
                      className="min-w-0 max-w-full"
                    />
                  </div>

                  <div className="flex items-center justify-end gap-1 shrink-0 ml-auto">
                    {viewMode === 'table' && (
                      <SalonListPagination
                        totalItems={filteredAppointments.length}
                        currentPage={safeTablePage}
                        pageSize={dynamicPageSize}
                        onPageChange={setTablePage}
                      />
                    )}
                    <SalonToolbarOverflowMenu
                      compact
                      items={[
                        {
                          id: 'send-booking-link-mobile',
                          label: activeSidePanel === 'dispatch' ? 'Close Send Booking Link' : 'Send Booking Link',
                          title: activeSidePanel === 'dispatch' ? 'Close Send Booking Link' : 'Send Booking Link',
                          icon: <Send className="w-4 h-4 shrink-0" />,
                          onClick: openDispatchPanel,
                          isActive: activeSidePanel === 'dispatch',
                        },
                        {
                          id: 'manage-holidays-mobile',
                          label: activeSidePanel === 'holidays' ? 'Close Holidays & Offs' : 'Working Days & Holidays',
                          title: activeSidePanel === 'holidays' ? 'Close Holidays & Offs' : 'Working Days & Holidays',
                          icon: <CalendarOff className="w-4 h-4 shrink-0" />,
                          onClick: () => openHolidayPanel(),
                          isActive: activeSidePanel === 'holidays',
                        },
                        {
                          id: 'refresh-schedule-mobile',
                          label: 'Refresh Schedule & Staff',
                          title: 'Refresh Schedule & Staff',
                          icon: (
                            <RefreshCw
                              className={`w-4 h-4 shrink-0 ${isLoading ? 'animate-spin text-teal-700 dark:text-teal-400' : ''}`}
                            />
                          ),
                          onClick: handleRefreshAll,
                        },
                      ]}
                      viewToggle={{
                        layoutId: 'salon-schedule-view-mode-mobile',
                        ariaLabel: 'Schedule view mode',
                        value: viewMode,
                        onChange: (next) => setViewMode(next as 'table' | 'calendar'),
                        options: [
                          { value: 'table', label: 'Table View', icon: <List className="w-3.5 h-3.5 shrink-0" /> },
                          { value: 'calendar', label: 'Calendar View', icon: <CalendarIcon className="w-3.5 h-3.5 shrink-0" /> },
                        ],
                      }}
                    />
                    {activeSidePanel !== 'booking' && (viewMode === 'calendar' || appointments.length > 0) && (
                      <SalonToolbarPrimaryButton
                        icon={<Plus className="w-3.5 h-3.5" />}
                        label="Book Appointment"
                        mobileLabel="Book"
                        compact
                        onClick={() => handleOpenBooking()}
                        isActive={false}
                        title="Book Appointment"
                      />
                    )}
                  </div>
                </div>

                {(Boolean(activeDrilldownLabel) || activeScheduleFilterCount > 0) && (
                  <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-slate-200/60 dark:border-white/[0.08] min-w-0 w-full">
                    <div className="flex items-center gap-1.5 min-w-0 flex-1 overflow-x-auto scrollbar-none">
                      {activeDrilldownLabel ? (
                        <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-teal-500/12 text-teal-800 dark:text-teal-300 text-[11px] font-semibold truncate">
                          Showing: {activeDrilldownLabel}
                        </span>
                      ) : (
                        <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-slate-900/[0.06] dark:bg-white/[0.08] text-slate-700 dark:text-zinc-200 text-[11px] font-semibold truncate">
                          {activeScheduleFilterCount} filter{activeScheduleFilterCount === 1 ? '' : 's'} active
                        </span>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={handleResetScheduleFilters}
                      className="shrink-0 inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-semibold text-slate-600 hover:text-slate-900 dark:text-zinc-300 dark:hover:text-white bg-slate-900/[0.05] dark:bg-white/[0.08] cursor-pointer"
                    >
                      <span>Clear</span>
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                )}
              </SalonToolbarBar>
            </div>

            {/* ── WORKSPACE VIEW 1: CALENDAR VIEW ── */}
            {viewMode === 'calendar' && (
              <div className="salon-tahoe-table-shell rounded-2xl overflow-hidden w-full min-w-0 lg:flex-1 lg:min-h-0 lg:flex lg:flex-col">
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
                        <div className="hidden lg:flex flex-col overflow-auto overscroll-x-contain max-h-[72vh] lg:max-h-none lg:flex-1 lg:min-h-0 scrollbar-none w-full min-w-0">
                          {/* Desktop Holiday / Half-Day Alert Banner */}
                          {selectedDayClosure && selectedDayIso >= todayIso && (
                            <div className="m-3 p-3 rounded-2xl border border-slate-200 dark:border-white/[0.09] bg-slate-50/95 dark:bg-[#181920]/95 flex flex-wrap items-center justify-between gap-3 shadow-2xs">
                              <div className="flex items-center gap-2.5">
                                <div className="w-8 h-8 rounded-xl bg-slate-200/80 dark:bg-white/[0.08] flex items-center justify-center text-slate-700 dark:text-zinc-300 shrink-0">
                                  <CalendarOff className="w-4 h-4 text-slate-500 dark:text-zinc-400" />
                                </div>
                                <div>
                                  <span className="font-bold text-xs text-slate-900 dark:text-white block">
                                    {selectedDayClosure.isFullDay
                                      ? `Salon Holiday · ${selectedDayClosure.name}`
                                      : `Half-Day Closure · ${selectedDayClosure.name} (${selectedDayClosure.closedFrom}–${selectedDayClosure.closedTo})`}
                                  </span>
                                  <p className="text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5">
                                    {selectedDayClosure.isFullDay
                                      ? 'Scheduled closure. Regular appointments are paused for this date.'
                                      : 'Closed during shaded hours below. Open hours remain bookable as normal.'}
                                  </p>
                                </div>
                              </div>
                              <div className="flex items-center gap-2 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => handleToggleDateHoliday(selectedDayIso)}
                                  className="tahoe-touch-target relative min-h-[36px] lg:min-h-0 px-2.5 py-1 text-xs font-semibold rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-[#14161c] text-slate-800 dark:text-zinc-200 hover:bg-slate-100 dark:hover:bg-white/[0.08] transition cursor-pointer"
                                >
                                  {selectedDayClosure.isFullDay ? 'Unmark / Open Today' : 'Open Full Day'}
                                </button>
                                {selectedDayClosure.isFullDay && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleOpenBooking(undefined, undefined, selectedDayIso, undefined, {
                                        holidayOverride: true,
                                      })
                                    }
                                    className="tahoe-touch-target relative min-h-[36px] lg:min-h-0 px-2.5 py-1 text-xs font-bold rounded-xl bg-teal-700 hover:bg-teal-800 text-white dark:bg-teal-600 transition cursor-pointer"
                                  >
                                    + Book Override
                                  </button>
                                )}
                              </div>
                            </div>
                          )}

                          {/* Unified Shared CSS Grid (Header + Proportional 15-Min Columns share exact tracks) */}
                          <div
                            className="w-full min-w-max"
                            style={{
                              minWidth: `${68 + displayedStylists.length * 176}px`,
                              ...(selectedDayHoliday && selectedDayIso >= todayIso ? getHolidayHatchStyle(isDarkMode) : {})
                            }}
                          >
                            <div
                              className="grid sticky top-0 z-30"
                              style={{
                                gridTemplateColumns: `68px repeat(${displayedStylists.length}, minmax(176px, 1fr))`
                              }}
                            >
                              <div className="sticky left-0 top-0 z-40 bg-slate-50 dark:bg-[#121216] p-2.5 text-[11px] font-semibold text-slate-700 dark:text-zinc-200 border-b border-r border-slate-200/80 dark:border-white/10 flex items-center justify-center select-none shadow-2xs">
                                IST
                              </div>

                              {displayedStylists.map((stylist, stylistIdx) => {
                                const isLastCol = stylistIdx === displayedStylists.length - 1;
                                const stylistApptsCount = selectedDayHoliday
                                  ? 0
                                  : (filteredApptsByDateAndStylistMap.get(`${selectedDayIso}::${stylist.name}`) || []).length;
                                const effectiveStatus = selectedDayHoliday ? 'off_duty' : (stylist.status || 'available');
                                const statusLabel =
                                  effectiveStatus === 'in_chair'
                                    ? 'On Chair'
                                    : effectiveStatus === 'off_duty'
                                      ? 'Absent'
                                      : 'Available';
                                const isMenuOpen = openStylistStatusMenuId === stylist.id;

                                return (
                                  <div
                                    key={stylist.id}
                                    className={`relative p-2.5 border-b ${isLastCol ? '' : 'border-r'
                                      } border-slate-200/80 dark:border-white/10 flex flex-col items-center justify-center gap-0.5 min-w-0 text-center transition select-none shadow-2xs ${effectiveStatus === 'off_duty'
                                        ? 'bg-slate-50 dark:bg-[#141418]'
                                        : effectiveStatus === 'in_chair'
                                          ? 'bg-teal-50 dark:bg-[#0d2826]'
                                          : 'bg-white dark:bg-[#121216]'
                                      }`}
                                  >
                                    <div className="flex items-center justify-center gap-1.5 px-2 min-w-0 max-w-full">
                                      <span className="text-[13px] font-semibold text-slate-900 dark:text-white truncate">
                                        {stylist.name}
                                      </span>
                                      {!selectedDayHoliday && stylistApptsCount > 0 && (
                                        <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 shrink-0 tabular-nums">
                                          ({stylistApptsCount})
                                        </span>
                                      )}
                                    </div>
                                    <span className="text-[11px] text-slate-500 dark:text-slate-400 truncate max-w-full px-2">
                                      {stylist.specialty}
                                    </span>
                                    <button
                                      type="button"
                                      data-stylist-status-menu="true"
                                      aria-expanded={isMenuOpen}
                                      aria-haspopup="menu"
                                      aria-label={`${stylist.name} availability: ${statusLabel}`}
                                      title={`Change availability for ${stylist.name}`}
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        if (isMenuOpen) {
                                          setOpenStylistStatusMenuId(null);
                                          return;
                                        }
                                        const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
                                        const menuWidth = 176;
                                        const menuHeight = 148;
                                        const vv = window.visualViewport;
                                        const vvLeft = vv?.offsetLeft ?? 0;
                                        const vvTop = vv?.offsetTop ?? 0;
                                        const vvWidth = vv?.width ?? window.innerWidth;
                                        const vvHeight = vv?.height ?? window.innerHeight;
                                        const clampedLeft = Math.max(
                                          vvLeft + 12,
                                          Math.min(
                                            rect.left + rect.width / 2 - menuWidth / 2,
                                            vvLeft + vvWidth - menuWidth - 12
                                          )
                                        );
                                        const clampedTop = Math.max(
                                          vvTop + 12,
                                          Math.min(
                                            rect.bottom + 6,
                                            vvTop + vvHeight - menuHeight - 12
                                          )
                                        );
                                        setStylistMenuCoords({
                                          top: clampedTop,
                                          left: clampedLeft
                                        });
                                        setOpenStylistStatusMenuId(stylist.id);
                                      }}
                                      className={`tahoe-touch-target relative mt-0.5 min-h-[28px] lg:min-h-0 lg:h-5 px-2 rounded-md inline-flex items-center justify-center gap-1 text-[11px] font-medium transition cursor-pointer ${isMenuOpen
                                        ? 'bg-slate-900/10 dark:bg-white/15 text-slate-900 dark:text-white'
                                        : 'hover:bg-slate-900/[0.06] dark:hover:bg-white/[0.08]'
                                        } ${effectiveStatus === 'in_chair'
                                          ? 'salon-active-shimmer-teal font-semibold'
                                          : effectiveStatus === 'off_duty'
                                            ? 'text-slate-400 dark:text-slate-500'
                                            : 'text-slate-600 dark:text-slate-300'
                                        }`}
                                    >
                                      <span>{statusLabel}</span>
                                      <ChevronDown
                                        className={`w-3 h-3 shrink-0 opacity-70 transition-transform duration-150 ${isMenuOpen ? 'rotate-180' : ''
                                          }`}
                                      />
                                    </button>
                                  </div>
                                );
                              })}
                            </div>

                            {/* Portaled Tahoe Liquid Glass Stylist Availability Menu (zero backdrop-root bleed) */}
                            {typeof document !== 'undefined' &&
                              openStylistStatusMenuId &&
                              stylistMenuCoords &&
                              (() => {
                                const activeStylist = displayedStylists.find(
                                  s => s.id === openStylistStatusMenuId
                                );
                                if (!activeStylist) return null;
                                const activeStatus = selectedDayHoliday
                                  ? 'off_duty'
                                  : activeStylist.status || 'available';
                                return createPortal(
                                  <div className={isDarkMode ? 'dark' : ''}>
                                    <div
                                      data-stylist-status-portal="true"
                                      role="menu"
                                      aria-label={`Set availability for ${activeStylist.name}`}
                                      style={{
                                        position: 'fixed',
                                        top: `${stylistMenuCoords.top}px`,
                                        left: `${stylistMenuCoords.left}px`,
                                        width: '176px'
                                      }}
                                      className={`z-[220] rounded-2xl ${TAHOE_GLASS_MENU_SURFACE} p-1.5 text-left space-y-0.5 select-none animate-in fade-in zoom-in-95 duration-100`}
                                    >
                                      <div className="px-2.5 py-1 text-[11px] font-semibold text-slate-400 dark:text-zinc-500 truncate">
                                        {activeStylist.name}
                                      </div>
                                      {(
                                        [
                                          { value: 'available', label: 'Available' },
                                          { value: 'in_chair', label: 'On Chair' },
                                          { value: 'off_duty', label: 'Absent' },
                                        ] as const
                                      ).map(opt => {
                                        const isSelected = activeStatus === opt.value;
                                        return (
                                          <button
                                            key={opt.value}
                                            type="button"
                                            role="menuitemradio"
                                            aria-checked={isSelected}
                                            onClick={() => {
                                              setOpenStylistStatusMenuId(null);
                                              if (selectedDayHoliday) {
                                                showToast(
                                                  `Salon is closed on this date (${selectedDayHoliday.name}). All stylists are Absent.`
                                                );
                                                return;
                                              }
                                              handleUpdateStylistStatus(activeStylist, opt.value);
                                            }}
                                            className={`group w-full px-2.5 py-2 rounded-xl text-xs flex items-center justify-between gap-2 transition cursor-pointer ${isSelected
                                              ? 'bg-slate-900/[0.08] dark:bg-white/[0.12] text-slate-950 dark:text-white font-semibold hover:bg-[#80ef80] hover:text-slate-950 dark:hover:bg-[#80ef80] dark:hover:text-slate-950'
                                              : 'text-slate-700 dark:text-zinc-200 hover:bg-[#80ef80] hover:text-slate-950 dark:hover:bg-[#80ef80] dark:hover:text-slate-950 font-medium'
                                              }`}
                                          >
                                            <span>{opt.label}</span>
                                            {isSelected && (
                                              <Check className="w-3.5 h-3.5 text-slate-900 dark:text-white group-hover:text-slate-950 dark:group-hover:text-slate-950 shrink-0" />
                                            )}
                                          </button>
                                        );
                                      })}
                                    </div>
                                  </div>,
                                  document.body
                                );
                              })()}

                            {/* Proportional 15-Min Stylist Grid Body */}
                            <div
                              className="grid items-stretch"
                              style={{
                                gridTemplateColumns: `68px repeat(${displayedStylists.length}, minmax(176px, 1fr))`
                              }}
                            >
                              <CalendarTimeAxis
                                hours={OPERATING_HOURS}
                                hourHeightPx={HOUR_ROW_HEIGHT_PX}
                                showNowIndicator={selectedDayIso === todayIso}
                                className="sticky left-0 z-20 bg-slate-50 dark:bg-[#121216]"
                              />

                              {displayedStylists.map((stylist, stylistIdx) => {
                                const isLastCol = stylistIdx === displayedStylists.length - 1;
                                const stylistDayAppts = selectedDayHoliday
                                  ? []
                                  : filteredApptsByDateAndStylistMap.get(`${selectedDayIso}::${stylist.name}`) || [];

                                const occupiedIntervals =
                                  activeOccupiedIntervalsByDateAndStylist
                                    .get(selectedDayIso)
                                    ?.get(stylist.name) || [];

                                const isStylistOffDuty = stylist.status === 'off_duty';

                                const dayHalfClosedWindow =
                                  selectedDayClosure &&
                                    !selectedDayClosure.isFullDay &&
                                    selectedDayIso >= todayIso &&
                                    selectedDayClosure.closedFrom &&
                                    selectedDayClosure.closedTo
                                    ? {
                                      fromMin: parseHHMMToMinutes(selectedDayClosure.closedFrom),
                                      toMin: parseHHMMToMinutes(selectedDayClosure.closedTo),
                                      label: selectedDayClosure.name,
                                    }
                                    : undefined;

                                return (
                                  <CalendarProportionalColumn<SalonAppointment>
                                    key={stylist.id}
                                    hours={OPERATING_HOURS}
                                    hourHeightPx={HOUR_ROW_HEIGHT_PX}
                                    events={stylistDayAppts}
                                    getId={getScheduleApptId}
                                    getStartMin={getScheduleApptStartMin}
                                    getDurationMin={getScheduleApptDurationMin}
                                    isToday={selectedDayIso === todayIso}
                                    closedTimeWindow={dayHalfClosedWindow}
                                    className={`${isLastCol ? '' : 'border-r'} border-slate-200/70 dark:border-white/[0.08]`}
                                    isClosedOverlay={
                                      isStylistOffDuty ? (
                                        <span className="text-xs font-medium text-slate-500 dark:text-zinc-400">
                                          Stylist Absent
                                        </span>
                                      ) : selectedDayHoliday ? (
                                        <div className="flex flex-col items-center gap-2 text-center">
                                          <span className="text-xs font-medium text-slate-600 dark:text-zinc-300">
                                            {selectedDayHoliday.name}
                                          </span>
                                          <button
                                            type="button"
                                            onClick={() =>
                                              handleOpenBooking(stylist.name, '10:00', selectedDayIso, undefined, {
                                                holidayOverride: true,
                                              })
                                            }
                                            className="tahoe-touch-target relative px-2.5 py-1 rounded-lg border border-slate-300 dark:border-white/15 bg-white dark:bg-[#14161c] text-[11px] font-semibold text-slate-700 dark:text-zinc-200 hover:bg-slate-100 dark:hover:bg-white/[0.08] transition cursor-pointer"
                                          >
                                            + Book Override
                                          </button>
                                        </div>
                                      ) : undefined
                                    }
                                    getQuarterSlotState={(hour, minuteOffset) => {
                                      const slotMin = hour * 60 + minuteOffset;
                                      const timeStr = formatMinutesToHHMM(slotMin);
                                      const busy = occupiedIntervals.some(
                                        iv => iv.startMin <= slotMin && iv.endMin > slotMin
                                      );
                                      return {
                                        isBusy: busy,
                                        label: busy
                                          ? `${stylist.name} has a booking at ${timeStr}`
                                          : `Book ${stylist.name} at ${timeStr}`
                                      };
                                    }}
                                    onSelectQuarterSlot={(hour, minuteOffset, timeStr) => {
                                      const slotMin = hour * 60 + minuteOffset;
                                      const smart = computeSmartSlotDuration(
                                        slotMin,
                                        occupiedIntervals,
                                        30,
                                        21 * 60
                                      );
                                      handleOpenBooking(
                                        stylist.name,
                                        timeStr,
                                        selectedDayIso,
                                        smart.suggestedDurationMinutes
                                      );
                                    }}
                                    renderEvent={layout => {
                                      const appt = layout.item;
                                      const dur = Number(appt.durationMinutes) || 45;
                                      const rangeLabel = formatTimeRangeFromIso(appt.scheduledTime, dur);
                                      const statusTheme = getScheduleStatusTheme(appt.status);

                                      return (
                                        <button
                                          type="button"
                                          onClick={e => {
                                            e.stopPropagation();
                                            openDetailsPanel(appt);
                                          }}
                                          title={`${statusTheme.label} · ${rangeLabel} (${dur}m) · ${appt.clientName} · ${appt.serviceName} · ₹${appt.price}`}
                                          className={`h-full w-full rounded-lg border text-left cursor-pointer transition overflow-hidden flex flex-col justify-between shadow-2xs hover:brightness-95 dark:hover:brightness-110 hover:shadow-[0_6px_16px_-4px_rgba(15,23,42,0.22)] dark:hover:shadow-[0_8px_20px_-4px_rgba(0,0,0,0.65)] ${getEventCardStyles(
                                            appt.status
                                          )} ${appt._id === selectedAppointment?._id && activeSidePanel === 'details' ? 'ring-[1.5px] ring-slate-900/60 dark:ring-white/65 shadow-md' : ''} ${layout.density === 'micro'
                                            ? 'px-2 py-0.5'
                                            : layout.density === 'compact'
                                              ? 'px-2.5 py-1'
                                              : 'px-2.5 py-1.5'
                                            }`}
                                        >
                                          {layout.density === 'micro' ? (
                                            <div className="flex items-center justify-between gap-1.5 min-w-0 my-auto">
                                              <span className={`text-[11px] font-bold tabular-nums shrink-0 ${statusTheme.secondaryTextClass}`}>
                                                {formatTimeDisplay(appt.scheduledTime)}
                                              </span>
                                              <span className="flex-1 min-w-0 truncate text-[11.5px] font-bold">
                                                {appt.clientName}
                                              </span>
                                              <span className={`text-[10.5px] tabular-nums shrink-0 ${statusTheme.secondaryTextClass}`}>
                                                {dur}m
                                              </span>
                                            </div>
                                          ) : layout.density === 'compact' ? (
                                            <>
                                              <div className="flex items-center justify-between gap-1.5 min-w-0">
                                                <span className="min-w-0 flex-1 truncate text-[12px] font-bold">
                                                  {appt.clientName}
                                                </span>
                                                <span className={`text-[11px] tabular-nums font-semibold shrink-0 ${statusTheme.secondaryTextClass}`}>
                                                  {rangeLabel}
                                                </span>
                                              </div>
                                              <div className={`flex items-center justify-between gap-1.5 text-[11px] min-w-0 ${statusTheme.secondaryTextClass}`}>
                                                <span className="truncate font-medium">{appt.serviceName}</span>
                                                <span className="tabular-nums font-semibold shrink-0">
                                                  ₹{appt.price}
                                                </span>
                                              </div>
                                            </>
                                          ) : (
                                            <>
                                              <div className="flex items-center justify-between gap-1.5 min-w-0">
                                                <span className="min-w-0 flex-1 truncate text-[12.5px] font-bold">
                                                  {appt.clientName}
                                                </span>
                                                <span className={`text-[11px] tabular-nums font-bold px-1.5 py-0.5 rounded-md border shrink-0 ${statusTheme.innerChipClass}`}>
                                                  {formatTimeDisplay(appt.scheduledTime)}
                                                </span>
                                              </div>
                                              <div className={`flex items-center justify-between text-[11px] gap-1.5 min-w-0 ${statusTheme.secondaryTextClass}`}>
                                                <span className="truncate font-semibold">
                                                  {appt.serviceName}
                                                </span>
                                                <span className="text-[11px] tabular-nums font-bold shrink-0">
                                                  ₹{appt.price}
                                                </span>
                                              </div>
                                              <div className="flex items-center justify-between text-[10.5px] min-w-0">
                                                <span className={`tabular-nums truncate font-medium ${statusTheme.secondaryTextClass}`}>
                                                  {dur}m
                                                </span>
                                                <span
                                                  className={`px-1.5 py-0.2 rounded-md border text-[10.5px] font-semibold shrink-0 whitespace-nowrap ${statusTheme.innerChipClass}`}
                                                >
                                                  {statusTheme.label}
                                                </span>
                                              </div>
                                            </>
                                          )}
                                        </button>
                                      );
                                    }}
                                  />
                                );
                              })}
                            </div>
                          </div>
                        </div>

                        {/* 1B. MOBILE DAY VIEW (Zero Horizontal Sliding - Clean Vertical Timeline) */}
                        <div className="lg:hidden p-3 pb-[calc(96px+env(safe-area-inset-bottom))] space-y-2.5">
                          {/* Mobile Holiday / Half-Day Alert Banner */}
                          {selectedDayClosure && selectedDayIso >= todayIso && (
                            <div className="p-2.5 rounded-xl border border-slate-200 dark:border-white/[0.09] bg-slate-50 dark:bg-[#181920]/95 flex flex-wrap items-center justify-between gap-2 text-xs shadow-2xs">
                              <div className="flex items-center gap-2 min-w-0 flex-1">
                                <CalendarOff className="w-4 h-4 text-slate-500 dark:text-zinc-400 shrink-0" />
                                <div className="min-w-0">
                                  <div className="font-bold text-slate-900 dark:text-white text-[11.5px] break-words">
                                    {selectedDayClosure.isFullDay
                                      ? `Salon Holiday · ${selectedDayClosure.name}`
                                      : `Half Day · ${selectedDayClosure.name}`}
                                  </div>
                                  <span className="text-[10px] text-slate-500">
                                    {selectedDayClosure.isFullDay
                                      ? 'Scheduled closure'
                                      : `Closed ${selectedDayClosure.closedFrom}–${selectedDayClosure.closedTo}`}
                                  </span>
                                </div>
                              </div>
                              <button
                                type="button"
                                onClick={() => handleToggleDateHoliday(selectedDayIso)}
                                className="tahoe-touch-target relative min-h-[32px] px-2.5 py-1 rounded-lg border border-slate-200 dark:border-white/15 text-[10.5px] font-semibold bg-white dark:bg-[#14161c] text-slate-800 dark:text-zinc-200 shrink-0 cursor-pointer"
                              >
                                {selectedDayClosure.isFullDay ? 'Open Today' : 'Open Full Day'}
                              </button>
                            </div>
                          )}

                          {/* Clean View Subheader: Count + Booked Only Toggle */}
                          <div className="flex items-center justify-between gap-2 min-w-0">
                            <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 min-w-0 truncate tabular-nums">
                              {mobileSelectedStylist === 'all' ? (
                                <>
                                  <span className="md:hidden">
                                    {dayAppointments.length} appt{dayAppointments.length === 1 ? '' : 's'} · {stylists.length} stylists
                                  </span>
                                  <span className="hidden md:inline">
                                    {dayAppointments.length} appointment{dayAppointments.length === 1 ? '' : 's'} · {stylists.length} stylists
                                  </span>
                                </>
                              ) : (
                                `${dayAppointments.length} booking${dayAppointments.length === 1 ? '' : 's'} with ${mobileSelectedStylist}`
                              )}
                            </span>
                            <button
                              type="button"
                              onClick={() => setMobileBookedOnly(!mobileBookedOnly)}
                              className={`tahoe-touch-target relative min-h-[32px] h-7 px-2.5 rounded-lg text-[11px] font-semibold transition cursor-pointer shrink-0 whitespace-nowrap border ${mobileBookedOnly
                                ? 'bg-slate-900 text-white border-slate-900 dark:bg-white dark:text-slate-900 font-bold'
                                : 'bg-slate-50 dark:bg-[#181920] border-slate-200 dark:border-white/15 text-slate-600 dark:text-zinc-300'
                                }`}
                            >
                              {mobileBookedOnly ? 'Booked Only' : 'All Hours'}
                            </button>
                          </div>

                          {/* Stylist Selector Filter Pills (Edge-to-edge horizontal scroll) */}
                          <div data-no-ptr="true" className="-mx-3 px-3 flex items-center gap-1.5 overflow-x-auto overscroll-x-contain pb-1 scrollbar-none text-xs">
                            <button
                              type="button"
                              onClick={() => handleSelectStylistFilter('all')}
                              className={`tahoe-touch-target relative h-9 px-3 rounded-xl font-semibold whitespace-nowrap transition cursor-pointer shrink-0 flex items-center ${mobileSelectedStylist === 'all'
                                ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900 shadow-2xs font-bold'
                                : 'bg-slate-100 dark:bg-white/[0.06] text-slate-600 dark:text-zinc-300'
                                }`}
                            >
                              All ({selectedDayAllStylistAppts.length})
                            </button>
                            {stylists.map(s => {
                              const sCount = selectedDayHoliday ? 0 : (selectedDayStylistCountMap.get(s.name) || 0);

                              return (
                                <button
                                  key={s.id}
                                  type="button"
                                  onClick={() => handleSelectStylistFilter(s.name)}
                                  className={`tahoe-touch-target relative h-9 px-3 rounded-xl font-semibold whitespace-nowrap transition cursor-pointer shrink-0 flex items-center gap-1.5 ${mobileSelectedStylist === s.name
                                    ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900 shadow-2xs font-bold'
                                    : 'bg-slate-100 dark:bg-white/[0.06] text-slate-800 dark:text-zinc-100'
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
                              <div className="flex flex-wrap items-center justify-between gap-2 p-2 rounded-xl bg-slate-50 dark:bg-[#181920]/90 border border-slate-200/80 dark:border-white/[0.09]">
                                {mobileSelectedStylist === 'all' ? (
                                  <SalonSelect
                                    hoverHighlightTone="mint"
                                    value={targetStylist.name}
                                    onChange={e => setMobileStatusTarget(e.target.value)}
                                    className="h-9 md:h-7 px-2.5 text-base md:text-[11px] font-bold rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-[#14161c] text-slate-800 dark:text-zinc-200 focus:outline-none min-w-0 flex-1 max-w-full sm:max-w-[160px] truncate"
                                  >
                                    {stylists.map(s => (
                                      <option key={s.id} value={s.name}>
                                        {s.name}
                                      </option>
                                    ))}
                                  </SalonSelect>
                                ) : (
                                  <span className="text-[11px] font-bold text-slate-700 dark:text-slate-300 truncate pl-1 min-w-0">
                                    {targetStylist.name} Status
                                  </span>
                                )}

                                <SalonSegmentedControl<SalonStaff['status']>
                                  layoutId="salon-day-stylist-status"
                                  ariaLabel={`Availability for ${targetStylist.name}`}
                                  equalWidth
                                  compact={false}
                                  className="w-full sm:w-auto max-w-full shrink-0"
                                  buttonClassName="h-[30px] px-1.5 min-[340px]:px-2.5 text-[10.5px] tahoe-touch-target"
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
                            <div className="p-8 text-center rounded-2xl bg-slate-50 dark:bg-[#181920] border border-slate-200 dark:border-white/[0.09] space-y-2">
                              <p className="text-xs text-slate-500">No bookings for this selection.</p>
                              <button
                                type="button"
                                onClick={() => setMobileBookedOnly(false)}
                                className="tahoe-touch-target relative min-h-[36px] px-3 rounded-lg text-xs font-bold text-slate-800 dark:text-white underline cursor-pointer"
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
                                const isCurrentHour = selectedDayIso === todayIso && nowDate.getHours() === hour;
                                const apptsAtHour = dayAppointmentsByHourMap.get(hour) || [];

                                if (mobileBookedOnly && apptsAtHour.length === 0) {
                                  return null;
                                }

                                return (
                                  <div key={hour} className="space-y-1.5">
                                    {/* Hour Header */}
                                    <div className="flex items-center gap-2">
                                      <span
                                        className={`text-xs tabular-nums ${selectedDayHoliday ? 'px-1.5 py-0.5 rounded-md bg-white/85 dark:bg-[#14161c]/85 backdrop-blur-xs ' : ''
                                          }${isCurrentHour ? 'font-bold text-teal-700 dark:text-teal-300' : 'font-semibold text-slate-900 dark:text-zinc-100'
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
                                        className={`h-px flex-1 ${isCurrentHour ? 'bg-teal-300/70 dark:bg-teal-700/70' : 'bg-slate-100 dark:bg-white/[0.08]'
                                          }`}
                                      />
                                    </div>

                                    {/* Appointments or Empty Slot */}
                                    {apptsAtHour.length === 0 ? (
                                      selectedDayHoliday ||
                                        (selectedDayIso >= todayIso &&
                                          selectedDayClosure &&
                                          !selectedDayClosure.isFullDay &&
                                          isIntervalBlockedByHoliday(hour * 60, 15, selectedDayClosure)) ||
                                        (mobileSelectedStylist !== 'all' &&
                                          stylists.find(s => s.name === mobileSelectedStylist)?.status === 'off_duty') ? (
                                        <div className="w-full min-h-[40px] py-1.5 px-3 rounded-xl border border-dashed border-slate-200/70 dark:border-white/[0.09] text-slate-500 dark:text-zinc-400 text-[11px] font-medium flex items-center justify-between">
                                          <span>
                                            {selectedDayClosure && !selectedDayClosure.isFullDay && isIntervalBlockedByHoliday(hour * 60, 15, selectedDayClosure)
                                              ? `Closed (${selectedDayClosure.name}) at ${hourStr}`
                                              : `${mobileSelectedStylist !== 'all' ? `${mobileSelectedStylist} · ` : ''}Absent at ${hourStr}`}
                                          </span>
                                        </div>
                                      ) : (
                                        <button
                                          type="button"
                                          onClick={() => handleOpenBooking(mobileSelectedStylist !== 'all' ? mobileSelectedStylist : undefined, hour)}
                                          className="w-full min-h-[44px] py-2 px-3 rounded-xl border border-dashed border-slate-200/80 dark:border-white/[0.09] hover:border-slate-400 dark:hover:border-white/25 text-slate-400 text-[11px] font-medium flex items-center justify-between gap-2 transition cursor-pointer"
                                        >
                                          <span className="truncate">+ Available at {hourStr}</span>
                                          <span className="text-[10.5px] font-semibold tabular-nums shrink-0">Book</span>
                                        </button>
                                      )
                                    ) : (
                                      <div className="space-y-1.5">
                                        {apptsAtHour.map(a => renderMobileAppointmentCard(a))}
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
                        {/* 2A. DESKTOP WEEK VIEW (Google Calendar 7-Day Proportional 15-min Time-Grid) */}
                        <div className="hidden lg:flex lg:flex-col overflow-auto overscroll-x-contain max-h-[72vh] lg:max-h-none lg:flex-1 lg:min-h-0 scrollbar-none w-full min-w-0">
                          <div className="min-w-[680px] lg:min-w-[860px] w-full">
                            <div
                              style={{ gridTemplateColumns: '68px repeat(7, minmax(0, 1fr))' }}
                              className="grid sticky top-0 z-30 border-b border-slate-200/80 dark:border-white/10 bg-slate-50 dark:bg-[#121216] select-none"
                            >
                              <div className="sticky left-0 top-0 z-40 bg-slate-50 dark:bg-[#121216] p-2.5 text-[11px] font-semibold text-slate-600 dark:text-zinc-300 border-r border-slate-200/80 dark:border-white/10 flex items-center justify-center">
                                IST
                              </div>

                              {weekDays.map((dayDate, idx) => {
                                const dayIso = toLocalIsoDate(dayDate);
                                const isToday = dayIso === todayIso;
                                const isUpcomingOrToday = dayIso >= todayIso;
                                const dayClosure = isDateHoliday(dayIso);
                                const isFullHoliday = Boolean(dayClosure?.isFullDay);
                                const isHalfDayClosure = Boolean(dayClosure && !dayClosure.isFullDay);
                                const showHatch = isUpcomingOrToday && isFullHoliday;
                                const dayCount = isFullHoliday
                                  ? 0
                                  : (filteredApptsByDateMap.get(dayIso) || []).length;

                                return (
                                  <div
                                    key={idx}
                                    onClick={() => {
                                      updateCalendarDate(dayDate);
                                      setCalendarScale('day');
                                    }}
                                    className={`px-2 py-2 border-r border-slate-200/80 dark:border-white/[0.08] last:border-r-0 flex items-center justify-between gap-1.5 cursor-pointer group transition ${isToday
                                      ? 'bg-teal-500/[0.06] dark:bg-teal-400/[0.08]'
                                      : showHatch
                                        ? 'bg-slate-100/90 dark:bg-white/[0.045] text-slate-400 dark:text-zinc-500'
                                        : isHalfDayClosure && isUpcomingOrToday
                                          ? 'bg-amber-500/[0.06] dark:bg-amber-400/[0.06]'
                                          : 'hover:bg-slate-100/70 dark:hover:bg-white/5'
                                      }`}
                                    title={
                                      showHatch && dayClosure
                                        ? `${dayClosure.name} · Click to view day`
                                        : isHalfDayClosure && isUpcomingOrToday && dayClosure
                                          ? `${dayClosure.name} (${dayClosure.closedFrom}–${dayClosure.closedTo}) · Click to view day`
                                          : isToday
                                            ? 'Today · Click to view full day schedule'
                                            : 'Click to view full day schedule'
                                    }
                                  >
                                    <div className="flex items-center gap-1.5 min-w-0">
                                      <span
                                        className={`w-6 h-6 rounded-lg tabular-nums text-xs font-bold flex items-center justify-center shrink-0 ${isToday
                                          ? 'bg-teal-600 text-white'
                                          : showHatch
                                            ? 'text-slate-400 dark:text-zinc-500 bg-slate-200/60 dark:bg-white/[0.06] border border-slate-200/80 dark:border-white/10'
                                            : 'text-slate-800 dark:text-zinc-200 bg-white dark:bg-[#1a1c24] border border-slate-200/80 dark:border-white/[0.1]'
                                          }`}
                                      >
                                        {dayDate.getDate()}
                                      </span>
                                      <div className="min-w-0">
                                        <span
                                          className={`text-[11px] font-semibold block whitespace-nowrap ${showHatch
                                            ? 'text-slate-400 dark:text-zinc-500'
                                            : isToday
                                              ? 'text-teal-700 dark:text-teal-300'
                                              : 'text-slate-700 dark:text-zinc-200'
                                            }`}
                                        >
                                          {dayDate.toLocaleDateString('en-US', { weekday: 'short' })}
                                        </span>
                                        {isHalfDayClosure && isUpcomingOrToday && dayClosure ? (
                                          <span className="text-[9.5px] font-medium text-amber-700 dark:text-amber-300 block leading-none truncate">
                                            {dayClosure.closedFrom}–{dayClosure.closedTo}
                                          </span>
                                        ) : null}
                                      </div>
                                    </div>

                                    <div className="flex items-center justify-end shrink-0">
                                      {!showHatch && dayCount > 0 && (
                                        <span
                                          className={`text-[10.5px] font-semibold text-slate-500 dark:text-zinc-400 tabular-nums ${dayClosure ? '' : 'group-hover:hidden'}`}
                                        >
                                          ({dayCount})
                                        </span>
                                      )}
                                      <button
                                        type="button"
                                        onClick={e => {
                                          e.stopPropagation();
                                          handleToggleDateHoliday(dayIso);
                                        }}
                                        className={`tahoe-touch-target relative w-7 h-7 lg:w-5 lg:h-5 rounded-md items-center justify-center transition cursor-pointer ${dayClosure
                                          ? 'flex text-slate-600 dark:text-zinc-300 hover:bg-slate-200 dark:hover:bg-white/15'
                                          : 'hidden group-hover:flex focus-visible:flex [@media(hover:none),(pointer:coarse)]:flex text-slate-400 hover:text-teal-700 dark:hover:text-teal-300 hover:bg-slate-200/80 dark:hover:bg-white/10'
                                          }`}
                                        title={
                                          dayClosure
                                            ? `Unmark holiday for ${dayIso} (${dayClosure.name})`
                                            : `Mark ${dayIso} as holiday`
                                        }
                                      >
                                        <CalendarOff className="w-3 h-3" />
                                      </button>
                                    </div>
                                  </div>
                                );
                              })}
                            </div>

                            <div
                              style={{ gridTemplateColumns: '68px repeat(7, minmax(0, 1fr))' }}
                              className="grid items-stretch"
                            >
                              <CalendarTimeAxis
                                hours={OPERATING_HOURS}
                                hourHeightPx={HOUR_ROW_HEIGHT_PX}
                                showNowIndicator={weekDays.some((d) => toLocalIsoDate(d) === todayIso)}
                                className="sticky left-0 z-20 bg-slate-50 dark:bg-[#121216]"
                              />

                              {weekDays.map((dayDate, idx) => {
                                const dayIso = toLocalIsoDate(dayDate);
                                const isToday = dayIso === todayIso;
                                const isUpcomingOrToday = dayIso >= todayIso;
                                const dayClosure = isDateHoliday(dayIso);
                                const isFullHoliday = Boolean(dayClosure?.isFullDay);
                                const showHatch = isUpcomingOrToday && isFullHoliday;
                                const weekHalfClosedWindow =
                                  isUpcomingOrToday &&
                                    dayClosure &&
                                    !dayClosure.isFullDay &&
                                    dayClosure.closedFrom &&
                                    dayClosure.closedTo
                                    ? {
                                      fromMin: parseHHMMToMinutes(dayClosure.closedFrom),
                                      toMin: parseHHMMToMinutes(dayClosure.closedTo),
                                      label: dayClosure.name,
                                    }
                                    : undefined;
                                const dayAppts = isFullHoliday
                                  ? []
                                  : filteredApptsByDateMap.get(dayIso) || [];

                                return (
                                  <CalendarProportionalColumn<SalonAppointment>
                                    key={idx}
                                    hours={OPERATING_HOURS}
                                    hourHeightPx={HOUR_ROW_HEIGHT_PX}
                                    events={dayAppts}
                                    getId={getScheduleApptId}
                                    getStartMin={getScheduleApptStartMin}
                                    getDurationMin={getScheduleApptDurationMin}
                                    isToday={isToday}
                                    showNowDot={isToday && idx > 0}
                                    closedTimeWindow={weekHalfClosedWindow}
                                    compactLabels
                                    className={`border-r border-slate-200/70 dark:border-white/[0.08] last:border-r-0 ${isToday ? 'bg-teal-500/[0.02] dark:bg-teal-400/[0.02]' : ''
                                      }`}
                                    isClosedOverlay={
                                      showHatch && dayClosure ? (
                                        <div className="flex flex-col items-center text-center gap-2 p-2">
                                          <span className="text-xs font-semibold text-slate-700 dark:text-zinc-200">
                                            {dayClosure.name}
                                          </span>
                                          <button
                                            type="button"
                                            onClick={() => handleToggleDateHoliday(dayIso)}
                                            className="tahoe-touch-target relative text-[11px] font-semibold text-teal-700 dark:text-teal-300 hover:underline cursor-pointer"
                                          >
                                            Open Day
                                          </button>
                                          <button
                                            type="button"
                                            onClick={() => handleOpenBooking(undefined, '10:00', dayIso)}
                                            className="tahoe-touch-target relative px-2 py-1 rounded-lg border border-slate-300 dark:border-white/15 bg-white dark:bg-[#14161c] text-[10.5px] font-semibold text-slate-700 dark:text-zinc-200 cursor-pointer"
                                          >
                                            + Override
                                          </button>
                                        </div>
                                      ) : undefined
                                    }
                                    getQuarterSlotState={(hour, minuteOffset) => {
                                      const slotMin = hour * 60 + minuteOffset;
                                      const timeStr = formatMinutesToHHMM(slotMin);
                                      const freeStylistsCount = displayedStylists.filter(
                                        s =>
                                          s.status !== 'off_duty' &&
                                          !checkIntervalBusy(slotMin, 15, s.name, dayIso)
                                      ).length;
                                      return {
                                        isBusy: freeStylistsCount === 0,
                                        availableCount: freeStylistsCount,
                                        label: `${freeStylistsCount} stylist(s) open at ${timeStr}`
                                      };
                                    }}
                                    onSelectQuarterSlot={(hour, minuteOffset, timeStr) => {
                                      const slotMin = hour * 60 + minuteOffset;
                                      const openStylist = displayedStylists.find(
                                        s =>
                                          s.status !== 'off_duty' &&
                                          !checkIntervalBusy(slotMin, 30, s.name, dayIso)
                                      );
                                      handleOpenBooking(openStylist?.name, timeStr, dayIso, 30);
                                    }}
                                    renderEvent={layout => {
                                      const a = layout.item;
                                      const dur = Number(a.durationMinutes) || 45;
                                      const rangeLabel = formatTimeRangeFromIso(a.scheduledTime, dur);
                                      const statusTheme = getScheduleStatusTheme(a.status);
                                      const nameParts = String(a.clientName || '').trim().split(/\s+/).filter(Boolean);
                                      const firstName = nameParts[0] || a.clientName;
                                      const initials =
                                        nameParts.length >= 2
                                          ? `${nameParts[0][0]}${nameParts[nameParts.length - 1][0]}`.toUpperCase()
                                          : String(a.clientName || '?').slice(0, 2).toUpperCase();
                                      const weekTooltip = `${statusTheme.label} · ${a.clientName} · ${rangeLabel} (${dur}m) · ${a.serviceName} · ${a.stylistName}`;

                                      if (layout.totalLanes >= 3) {
                                        return (
                                          <button
                                            type="button"
                                            onClick={e => {
                                              e.stopPropagation();
                                              openDetailsPanel(a);
                                            }}
                                            data-tahoe-tooltip={weekTooltip}
                                            data-tahoe-always="true"
                                            aria-label={weekTooltip}
                                            className={`h-full w-full rounded-lg border text-center cursor-pointer transition overflow-hidden flex flex-col items-center justify-start px-0.5 py-1 shadow-2xs hover:brightness-95 dark:hover:brightness-110 hover:shadow-[0_6px_16px_-4px_rgba(15,23,42,0.22)] dark:hover:shadow-[0_8px_20px_-4px_rgba(0,0,0,0.65)] ${getEventCardStyles(
                                              a.status
                                            )} ${a._id === selectedAppointment?._id && activeSidePanel === 'details' ? 'ring-[1.5px] ring-slate-900/60 dark:ring-white/65 shadow-md' : ''}`}
                                          >
                                            {layout.heightPx >= 34 && (
                                              <span className="text-[10px] font-bold leading-none tracking-tight select-none opacity-95">
                                                {initials}
                                              </span>
                                            )}
                                          </button>
                                        );
                                      }

                                      if (layout.totalLanes === 2) {
                                        return (
                                          <button
                                            type="button"
                                            onClick={e => {
                                              e.stopPropagation();
                                              openDetailsPanel(a);
                                            }}
                                            data-tahoe-tooltip={weekTooltip}
                                            data-tahoe-always="true"
                                            aria-label={weekTooltip}
                                            className={`h-full w-full rounded-lg border text-left cursor-pointer transition overflow-hidden flex flex-col justify-start px-1.5 py-1 shadow-2xs hover:brightness-95 dark:hover:brightness-110 hover:shadow-[0_6px_16px_-4px_rgba(15,23,42,0.22)] dark:hover:shadow-[0_8px_20px_-4px_rgba(0,0,0,0.65)] ${getEventCardStyles(
                                              a.status
                                            )} ${a._id === selectedAppointment?._id && activeSidePanel === 'details' ? 'ring-[1.5px] ring-slate-900/60 dark:ring-white/65 shadow-md' : ''}`}
                                          >
                                            <span className="w-full min-w-0 truncate text-[11px] font-bold leading-tight">
                                              {firstName}
                                            </span>
                                            {layout.density === 'expanded' && a.stylistName && (
                                              <span className={`text-[9.5px] font-medium truncate leading-tight w-full mt-0.5 ${statusTheme.secondaryTextClass}`}>
                                                {a.stylistName.split(' ')[0]}
                                              </span>
                                            )}
                                          </button>
                                        );
                                      }

                                      return (
                                        <button
                                          type="button"
                                          onClick={e => {
                                            e.stopPropagation();
                                            openDetailsPanel(a);
                                          }}
                                          data-tahoe-tooltip={weekTooltip}
                                          data-tahoe-always="true"
                                          aria-label={weekTooltip}
                                          className={`h-full w-full rounded-lg border text-left cursor-pointer transition overflow-hidden flex flex-col justify-start px-1.5 py-1 shadow-2xs hover:brightness-95 dark:hover:brightness-110 hover:shadow-[0_6px_16px_-4px_rgba(15,23,42,0.22)] dark:hover:shadow-[0_8px_20px_-4px_rgba(0,0,0,0.65)] ${getEventCardStyles(
                                            a.status
                                          )} ${a._id === selectedAppointment?._id && activeSidePanel === 'details' ? 'ring-[1.5px] ring-slate-900/60 dark:ring-white/65 shadow-md' : ''}`}
                                        >
                                          <span className="w-full min-w-0 truncate text-[11px] font-bold leading-tight">
                                            {a.clientName}
                                          </span>
                                          {layout.density !== 'micro' && (
                                            <span className={`text-[10px] font-medium truncate leading-tight w-full mt-0.5 ${statusTheme.secondaryTextClass}`}>
                                              {a.serviceName}
                                            </span>
                                          )}
                                        </button>
                                      );
                                    }}
                                  />
                                );
                              })}
                            </div>
                          </div>
                        </div>

                        {/* 2B. MOBILE WEEK VIEW (7-Day Strip + Vertical Agenda - ZERO SLIDING) */}
                        <div className="lg:hidden p-3 space-y-3">
                          {/* 7-Day Horizontal Date Ribbon */}
                          <div className="grid grid-cols-7 gap-0.5 min-[360px]:gap-1 bg-slate-100 dark:bg-[#181920] p-1.5 rounded-2xl border border-slate-200/80 dark:border-white/[0.09]">
                            {weekDays.map((dayDate, idx) => {
                              const dayIso = toLocalIsoDate(dayDate);
                              const isSelected = dayIso === selectedDayIso;
                              const isToday = dayIso === todayIso;
                              const isPast = dayIso < todayIso;
                              const isUpcomingOrToday = dayIso >= todayIso;
                              const dayHoliday = isDateHoliday(dayIso);
                              const showHatch = isUpcomingOrToday && Boolean(dayHoliday);
                              const dayCount = dayHoliday ? 0 : (filteredApptsByDateMap.get(dayIso) || []).length;

                              return (
                                <button
                                  key={idx}
                                  type="button"
                                  onClick={() => updateCalendarDate(dayDate)}
                                  style={showHatch ? getHolidayHatchStyle(isDarkMode) : undefined}
                                  className={`min-h-[44px] min-w-0 py-2 px-0.5 min-[360px]:px-1 rounded-xl text-center transition flex flex-col items-center justify-center cursor-pointer relative ${isSelected
                                    ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900 font-bold shadow-2xs'
                                    : isToday
                                      ? 'border border-slate-900 dark:border-white text-slate-900 dark:text-white font-bold'
                                      : showHatch
                                        ? 'border border-slate-200/80 dark:border-white/10 text-slate-400 dark:text-slate-500'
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
                                        className={`w-1.5 h-0.5 rounded-xs ${isSelected ? 'bg-teal-400' : 'bg-slate-800 dark:bg-slate-200'}`}
                                      />
                                    ))}
                                  </div>
                                </button>
                              );
                            })}
                          </div>

                          {/* Day Header Info */}
                          <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1.5 px-1">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <span className="font-bold text-xs text-slate-900 dark:text-white break-words">
                                {dayHeadingLabel} ({dayAppointments.length})
                              </span>
                            </div>
                            <div className="flex items-center gap-2.5 shrink-0">
                              <button
                                type="button"
                                onClick={() => handleToggleDateHoliday(selectedDayIso)}
                                className="tahoe-touch-target relative min-h-[32px] inline-flex items-center text-[11px] font-semibold text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 underline cursor-pointer"
                              >
                                {selectedDayHoliday ? 'Open Today' : '+ Holiday'}
                              </button>
                              <button
                                type="button"
                                onClick={() => handleOpenBooking(undefined, undefined, selectedDayIso)}
                                className="tahoe-touch-target relative min-h-[32px] inline-flex items-center text-xs font-bold text-slate-800 dark:text-slate-200 underline cursor-pointer"
                              >
                                + Add Booking
                              </button>
                            </div>
                          </div>

                          {/* Specific Holiday / Half-Day Shaded Card */}
                          {selectedDayClosure && !selectedDayClosure.isWeeklyOff && selectedDayIso >= todayIso && (
                            <div className="p-3 rounded-xl bg-amber-50/95 dark:bg-amber-950/60 border border-amber-200/90 dark:border-amber-800/60 text-amber-950 dark:text-amber-100 shadow-2xs">
                              <span className="font-semibold text-xs block">
                                {selectedDayClosure.name}
                              </span>
                              <span className="text-[10px] font-medium text-amber-700/90 dark:text-amber-300/80 block mt-0.5">
                                {selectedDayClosure.isFullDay
                                  ? 'Salon Holiday · Scheduled Closure'
                                  : `Half Day · Closed ${selectedDayClosure.closedFrom}–${selectedDayClosure.closedTo}`}
                              </span>
                            </div>
                          )}

                          {/* Vertical Agenda for Selected Date */}
                          <div className="space-y-1.5">
                            {dayAppointments.length === 0 ? (
                              <div className="p-8 text-center rounded-2xl bg-slate-50 dark:bg-[#181920] border border-slate-200 dark:border-white/[0.09] text-slate-400 text-xs">
                                No appointments on this date.
                              </div>
                            ) : (
                              dayAppointments.map(a => renderMobileAppointmentCard(a))
                            )}
                          </div>
                        </div>
                      </>
                    )}

                    {/* SCALE 3: FULL MONTH CALENDAR VIEW (Desktop 7-Column One-View Grid + Mobile Compact Grid) */}
                    {calendarScale === 'month' && (
                      <>
                        {/* 3A. DESKTOP FULL MONTH CALENDAR (Contained Tahoe Grid + "+N more" Popover) */}
                        <div className="hidden lg:flex lg:flex-col flex-1 min-h-0 overflow-hidden">
                          <CalendarMonthGrid<SalonAppointment>
                            days={monthCalendarGridItems}
                            getId={getScheduleApptId}
                            getStartTimeLabel={getScheduleApptStartTimeLabel}
                            getDurationMinutes={getScheduleApptDurationMin}
                            getTitle={getScheduleApptTitle}
                            getSubtitle={getScheduleApptSubtitle}
                            getStripToneClass={(a) => getScheduleMonthStripToneClass(a)}
                            onSelectDay={day => {
                              updateCalendarDate(day.dateObj);
                              if (day.holidayLabel) {
                                openHolidayPanel(day.iso);
                              } else {
                                setCalendarScale('day');
                              }
                            }}
                            onQuickBookDay={day => handleOpenBooking(undefined, '10:00', day.iso)}
                            onSelectEvent={a => openDetailsPanel(a)}
                          />
                        </div>

                        {/* 3B. MOBILE MONTH VIEW (Compact Calendar + Day Agenda List - ZERO SLIDING) */}
                        <div className="lg:hidden p-3 space-y-3">
                          {/* 7-Col Compact Header */}
                          <div className="grid grid-cols-7 gap-0.5 min-[360px]:gap-1 px-1.5 text-center py-1 text-[9.5px] min-[360px]:text-[10px] font-bold text-slate-500">
                            <div>Mon</div>
                            <div>Tue</div>
                            <div>Wed</div>
                            <div>Thu</div>
                            <div>Fri</div>
                            <div>Sat</div>
                            <div>Sun</div>
                          </div>

                          {/* Compact Day Cells */}
                          <div className="grid grid-cols-7 gap-0.5 min-[360px]:gap-1 bg-slate-50 dark:bg-[#181920]/70 p-1.5 rounded-2xl border border-slate-200 dark:border-white/[0.09]">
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
                                  className={`tahoe-touch-target relative h-11 min-w-0 rounded-xl flex flex-col items-center justify-center transition cursor-pointer ${isSelected
                                    ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900 font-bold shadow-2xs'
                                    : cell.isToday
                                      ? 'border border-slate-900 dark:border-white font-bold'
                                      : showHatch
                                        ? 'border border-slate-200/80 dark:border-white/10 text-slate-400 dark:text-zinc-500'
                                        : !cell.isCurrentMonth || isPast
                                          ? 'text-slate-400/50 dark:text-zinc-600'
                                          : 'text-slate-800 dark:text-zinc-200 hover:bg-slate-100 dark:hover:bg-white/[0.08]'
                                    }`}
                                >
                                  <span className="tabular-nums font-semibold text-xs leading-none flex items-center justify-center">
                                    {cell.dayNumber}
                                  </span>
                                  <div className="flex items-center gap-0.5 mt-1 h-1">
                                    {!cellHoliday && Array.from({ length: Math.min(cell.appointments.length, 3) }).map((_, dotIdx) => (
                                      <span
                                        key={dotIdx}
                                        className={`w-1.5 h-0.5 rounded-xs ${isSelected ? 'bg-teal-400' : 'bg-slate-800 dark:bg-white'}`}
                                      />
                                    ))}
                                  </div>
                                </button>
                              );
                            })}
                          </div>

                          {/* Day Agenda Below Calendar */}
                          <div className="space-y-2 pt-1">
                            <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1.5 px-1">
                              <div className="flex items-center gap-1.5 min-w-0">
                                <span className="font-bold text-xs text-slate-900 dark:text-white break-words">
                                  {dayHeadingLabel} ({dayAppointments.length})
                                </span>
                              </div>
                              <div className="flex items-center gap-2.5 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => handleToggleDateHoliday(selectedDayIso)}
                                  className="tahoe-touch-target relative min-h-[32px] inline-flex items-center text-[11px] font-semibold text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 underline cursor-pointer"
                                >
                                  {selectedDayHoliday ? 'Open Today' : '+ Holiday'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleOpenBooking(undefined, undefined, selectedDayIso)}
                                  className="tahoe-touch-target relative min-h-[32px] inline-flex items-center text-xs font-bold text-slate-800 dark:text-slate-200 underline cursor-pointer"
                                >
                                  + Book
                                </button>
                              </div>
                            </div>

                            {/* Specific Holiday / Half-Day Shaded Card */}
                            {selectedDayClosure && !selectedDayClosure.isWeeklyOff && selectedDayIso >= todayIso && (
                              <div className="p-3 rounded-xl bg-amber-50/95 dark:bg-amber-950/60 border border-amber-200/90 dark:border-amber-800/60 text-amber-950 dark:text-amber-100 shadow-2xs">
                                <span className="font-semibold text-xs block">
                                  {selectedDayClosure.name}
                                </span>
                                <span className="text-[10px] font-medium text-amber-700/90 dark:text-amber-300/80 block mt-0.5">
                                  {selectedDayClosure.isFullDay
                                    ? 'Salon Holiday · Scheduled Closure'
                                    : `Half Day · Closed ${selectedDayClosure.closedFrom}–${selectedDayClosure.closedTo}`}
                                </span>
                              </div>
                            )}

                            {dayAppointments.length === 0 ? (
                              <SalonEmptyState
                                icon={<CalendarIcon className="w-5 h-5" />}
                                title={appointments.length === 0 ? 'No appointments scheduled yet' : 'No appointments on this date'}
                                hint={
                                  appointments.length === 0
                                    ? 'Schedule your first client visit, assign a stylist and station, and track chair progress'
                                    : 'No visits are booked for the selected date under active filters'
                                }
                                actionLabel={appointments.length === 0 ? 'Schedule First Appointment' : undefined}
                                onAction={appointments.length === 0 ? () => handleOpenBooking() : undefined}
                                secondaryLabel={appointments.length > 0 ? 'Clear Filters' : undefined}
                                onSecondaryAction={appointments.length > 0 ? handleResetScheduleFilters : undefined}
                              />
                            ) : (
                              <div className="space-y-1.5">
                                {dayAppointments.map(a => renderMobileAppointmentCard(a))}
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
              <div ref={scheduleCanvasRef} data-salon-scroll-canvas="true" className="flex-1 min-w-0 lg:min-h-0 lg:flex lg:flex-col lg:overflow-hidden @container">
              {filteredAppointments.length === 0 ? (
                <SalonEmptyState
                  icon={<CalendarIcon className="w-5 h-5" />}
                  title={isLoading ? 'Loading appointments' : appointments.length === 0 ? 'No appointments scheduled yet' : 'No appointments match your filters'}
                  hint={
                    isLoading
                      ? 'Syncing stylist bookings and chair status'
                      : appointments.length === 0
                        ? 'Schedule your first client visit, assign a stylist and station, and track live floor progress'
                        : 'Adjust your search keywords, stylist, or status filter to view matching bookings'
                  }
                  actionLabel={!isLoading && appointments.length === 0 ? 'Schedule First Appointment' : undefined}
                  onAction={!isLoading && appointments.length === 0 ? () => handleOpenBooking() : undefined}
                  secondaryLabel={!isLoading && appointments.length > 0 ? 'Clear Filters' : undefined}
                  onSecondaryAction={!isLoading && appointments.length > 0 ? handleResetScheduleFilters : undefined}
                />
              ) : (
              <div className="h-fit max-h-full lg:min-h-0 flex flex-col salon-tahoe-table-shell rounded-2xl overflow-hidden">

                {/* Desktop Table */}
                <div className="hidden lg:block overflow-x-auto overscroll-x-contain flex-initial min-h-0 lg:overflow-y-auto overscroll-contain scrollbar-none">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead className="sticky top-0 z-10 bg-slate-50/95 dark:bg-[#16171e]/95 backdrop-blur-sm">
                      <tr className="bg-slate-50/70 dark:bg-[#16171e]/80 border-b border-slate-100 dark:border-white/[0.08] text-[11px] text-slate-500 dark:text-zinc-400 font-semibold">
                        <th className="py-2.5 px-3 text-center align-middle whitespace-nowrap">
                          <SalonSortableHeader
                            label="Client"
                            direction={scheduleSortField === 'clientName' ? scheduleSortDirection : null}
                            onClick={() => handleScheduleSortColumn('clientName')}
                          />
                        </th>
                        <th className="py-2.5 px-2.5 @[960px]:px-4 text-center align-middle whitespace-nowrap">
                          <SalonSortableHeader
                            label="Date & Time"
                            direction={scheduleSortField === 'scheduledTime' ? scheduleSortDirection : null}
                            onClick={() => handleScheduleSortColumn('scheduledTime')}
                          />
                        </th>
                        <th className="hidden @[640px]:table-cell py-2.5 px-2.5 @[960px]:px-4 text-center align-middle whitespace-nowrap">Service</th>
                        <th className="hidden @[800px]:table-cell py-2.5 px-2.5 @[960px]:px-4 text-center align-middle whitespace-nowrap">Stylist</th>
                        <th className="hidden @[720px]:table-cell py-2.5 px-2.5 @[960px]:px-4 text-center align-middle whitespace-nowrap">
                          <SalonSortableHeader
                            label="Price"
                            direction={scheduleSortField === 'price' ? scheduleSortDirection : null}
                            onClick={() => handleScheduleSortColumn('price')}
                          />
                        </th>
                        <th className="hidden @[560px]:table-cell py-2.5 px-2.5 @[960px]:px-4 text-center align-middle whitespace-nowrap">
                          <SalonSortableHeader
                            label="Status"
                            direction={scheduleSortField === 'status' ? scheduleSortDirection : null}
                            onClick={() => handleScheduleSortColumn('status')}
                          />
                        </th>
                        <th className="py-2.5 px-3 text-center align-middle whitespace-nowrap">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-white/[0.06]">
                      {filteredAppointments.length === 0 ? (
                        <tr>
                          <td colSpan={7} className="py-12 text-center text-slate-400">
                            No appointments match your criteria.
                          </td>
                        </tr>
                      ) : (
                        paginatedAppointments.map(appt => {
                          const isSelected =
                            selectedAppointment?._id === appt._id && activeSidePanel === 'details';
                          const apptTier = resolveClientMembershipTier(clientsRecords, {
                            clientId: appt.clientId,
                            clientPhone: appt.clientPhone,
                            fallbackTier: appt.membershipTier,
                          });

                          return (
                            <tr
                              key={appt._id}
                              data-salon-selected={isSelected ? 'true' : undefined}
                              className={`cursor-pointer ${
                                isSelected ? 'salon-row-selected' : ''
                              }`}
                              onClick={() => openDetailsPanel(appt)}
                            >
                              <td className="py-2.5 px-3 text-left align-middle">
                                <div className="break-words leading-snug">
                                  <SalonClientTierName name={appt.clientName} tier={apptTier} variant="table" />
                                </div>
                                <div className="text-[10.5px] text-slate-400 tabular-nums break-words mt-0.5">{appt.clientPhone}</div>
                                <div className="text-[10.5px] text-slate-500 dark:text-slate-400 break-words leading-snug mt-0.5 @[640px]:hidden">
                                  <span className="font-semibold text-slate-600 dark:text-slate-300">Service:</span> {appt.serviceName}
                                </div>
                                <div className="text-[10.5px] text-slate-500 dark:text-slate-400 break-words leading-snug mt-0.5 @[800px]:hidden">
                                  <span className="font-semibold text-slate-600 dark:text-slate-300">Stylist:</span> {appt.stylistName}
                                </div>
                              </td>
                              <td className="py-2.5 px-2.5 @[960px]:px-4 text-center align-middle">
                                <span className="tabular-nums text-slate-700 dark:text-slate-300 font-semibold">
                                  {formatTimeDisplay(appt.scheduledTime)}
                                </span>
                                <div className="text-[10px] text-slate-400 tabular-nums">
                                  {new Date(appt.scheduledTime).toLocaleDateString('en-IN')}
                                </div>
                                <div className="text-[10.5px] text-slate-500 dark:text-slate-400 tabular-nums mt-0.5 @[720px]:hidden">
                                  <span className="font-semibold text-slate-600 dark:text-slate-300">Price:</span> ₹{Number(appt.price || 0).toLocaleString('en-IN')}
                                </div>
                                <div className="mt-1 flex items-center justify-center gap-1 @[560px]:hidden">
                                  <span className="text-[10px] font-semibold text-slate-500 dark:text-slate-400">Status:</span>
                                  <span className={`inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-semibold border whitespace-nowrap ${getStatusBadgeStyles(appt.status)}`}>
                                    {formatScheduleStatusLabel(appt.status)}
                                  </span>
                                </div>
                              </td>
                              <td className="hidden @[640px]:table-cell py-2.5 px-2.5 @[960px]:px-4 text-center align-middle text-slate-700 dark:text-slate-300 font-medium">
                                <div className="break-words leading-snug">{appt.serviceName}</div>
                              </td>
                              <td className="hidden @[800px]:table-cell py-2.5 px-2.5 @[960px]:px-4 text-center align-middle font-semibold text-slate-800 dark:text-slate-200">
                                <div className="break-words leading-snug">{appt.stylistName}</div>
                              </td>
                              <td className="hidden @[720px]:table-cell py-2.5 px-2.5 @[960px]:px-4 text-center align-middle tabular-nums font-bold text-slate-900 dark:text-white">
                                ₹{Number(appt.price || 0).toLocaleString('en-IN')}
                              </td>
                              <td className="hidden @[560px]:table-cell py-2.5 px-2.5 @[960px]:px-4 text-center align-middle">
                                <span className={`inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-semibold border whitespace-nowrap ${getStatusBadgeStyles(appt.status)}`}>
                                  {formatScheduleStatusLabel(appt.status)}
                                </span>
                              </td>
                              <td
                                className="py-2.5 px-3 text-center align-middle whitespace-nowrap"
                                onClick={e => e.stopPropagation()}
                              >
                                <div className="inline-flex flex-nowrap items-center justify-center whitespace-nowrap">
                                  <SalonViewActionButton
                                    isSelected={isSelected}
                                    onClick={() => openDetailsPanel(appt)}
                                    label={`View appointment for ${appt.clientName}`}
                                  />
                                </div>
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>

                {/* Mobile Table Cards (Zero Horizontal Sliding) */}
                <div className={`${SALON_MOBILE_CARD_GRID_CLASS} p-2 pb-[calc(96px+env(safe-area-inset-bottom))] md:pb-2 min-h-0 overflow-y-auto scrollbar-none`}>
                  {filteredAppointments.length === 0 ? (
                    <div className="col-span-full p-8 text-center text-slate-400 text-xs">
                      No appointments match your criteria.
                    </div>
                  ) : (
                    paginatedAppointments.map(appt => renderMobileAppointmentCard(appt))
                  )}
                </div>
              </div>
              )}
              </div>
            )}

          </div>

          {/* ── MOBILE APPOINTMENT QUICK-VIEW BOTTOM SHEET (<= 767px Salon Only) ── */}
          {typeof document !== 'undefined' &&
            createPortal(
              <MotionConfig reducedMotion="user">
                <AnimatePresence>
                  {mobileQuickViewAppt && (() => {
                    const qvAppt = mobileQuickViewAppt;
                    const qvTier = resolveClientMembershipTier(clientsRecords, {
                      clientId: qvAppt.clientId,
                      clientPhone: qvAppt.clientPhone,
                      fallbackTier: qvAppt.membershipTier,
                    });
                    const qvStatus = String(qvAppt.status || 'booked').toLowerCase();
                    const canSeatOrCheckIn =
                      qvStatus === 'booked' || qvStatus === 'confirmed' || qvStatus === 'checked_in';
                    const nextSeatStatus = qvStatus === 'checked_in' ? 'in_chair' : 'checked_in';
                    const nextSeatLabel = qvStatus === 'checked_in' ? 'Seat' : 'Check In';

                    return (
                      <motion.div
                        key="salon-mobile-appt-quick-view"
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        transition={{ duration: 0.16 }}
                        onClick={() => setMobileQuickViewAppt(null)}
                        className={`${isDarkMode ? 'dark' : ''} fixed inset-0 z-[120] md:hidden bg-black/25 dark:bg-black/45 flex items-end justify-center p-0`}
                      >
                        <motion.div
                          role="dialog"
                          aria-modal="true"
                          aria-label="Appointment Quick View"
                          data-salon-mobile-modal="true"
                          initial={{ y: '100%', opacity: 0.96 }}
                          animate={{ y: 0, opacity: 1 }}
                          exit={{ y: '100%', opacity: 0.96 }}
                          transition={{ type: 'spring', stiffness: 420, damping: 36, mass: 0.85 }}
                          onClick={(e) => e.stopPropagation()}
                          className="w-full max-h-[calc(100dvh-env(safe-area-inset-top)-0.75rem)] flex flex-col rounded-t-[24px] salon-tahoe-drawer-glass-floating overflow-hidden pb-[max(1.25rem,calc(env(safe-area-inset-bottom)+0.75rem))] text-slate-900 dark:text-zinc-100"
                        >
                          <div className="pt-3 pb-1 flex justify-center shrink-0" aria-hidden="true">
                            <div className="w-10 h-1 rounded-full bg-slate-300 dark:bg-white/25" />
                          </div>

                          <div className="px-4 py-2.5 flex items-start justify-between gap-2 border-b border-slate-200/70 dark:border-white/10">
                            <div className="min-w-0 flex-1 space-y-1">
                              <div className="flex items-center gap-2 min-w-0">
                                <SalonClientTierName
                                  name={qvAppt.clientName}
                                  tier={qvTier}
                                  variant="card"
                                  className="text-base font-semibold truncate"
                                />
                                <span
                                  className={`inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-semibold border shrink-0 whitespace-nowrap ${getStatusBadgeStyles(
                                    qvAppt.status
                                  )}`}
                                >
                                  {formatScheduleStatusLabel(qvAppt.status)}
                                </span>
                              </div>
                              {qvAppt.clientPhone && (
                                <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-zinc-300 tabular-nums">
                                  <span className="truncate">{qvAppt.clientPhone}</span>
                                  <a
                                    href={`tel:${qvAppt.clientPhone.replace(/\s+/g, '')}`}
                                    aria-label="Call client"
                                    className="w-7 h-7 rounded-lg bg-slate-100 dark:bg-white/10 inline-flex items-center justify-center text-slate-700 dark:text-zinc-200 shrink-0"
                                  >
                                    <Phone className="w-3.5 h-3.5" />
                                  </a>
                                  {onNavigateToChats && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        const phone = qvAppt.clientPhone;
                                        setMobileQuickViewAppt(null);
                                        onNavigateToChats(phone);
                                      }}
                                      aria-label="Message on WhatsApp"
                                      className="w-7 h-7 rounded-lg bg-[#008069]/12 dark:bg-emerald-500/20 inline-flex items-center justify-center text-[#008069] dark:text-emerald-300 cursor-pointer shrink-0"
                                    >
                                      <MessageSquare className="w-3.5 h-3.5" />
                                    </button>
                                  )}
                                </div>
                              )}
                            </div>
                            <button
                              type="button"
                              onClick={() => setMobileQuickViewAppt(null)}
                              aria-label="Close quick view"
                              className="w-9 h-9 rounded-xl flex items-center justify-center text-slate-500 dark:text-zinc-400 hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer shrink-0"
                            >
                              <X className="w-4 h-4" />
                            </button>
                          </div>

                          <div className="p-4 space-y-3 overflow-y-auto scrollbar-none text-xs">
                            <div className="grid grid-cols-2 gap-2.5 p-3 rounded-2xl bg-white/75 dark:bg-white/[0.05] border border-slate-200/75 dark:border-white/10">
                              <div className="min-w-0 col-span-2">
                                <span className="text-[11px] font-medium text-slate-500 dark:text-zinc-400 block">
                                  Service(s)
                                </span>
                                <span className="text-sm font-semibold text-slate-900 dark:text-white break-words">
                                  {qvAppt.serviceName}
                                </span>
                              </div>
                              <div className="min-w-0">
                                <span className="text-[11px] font-medium text-slate-500 dark:text-zinc-400 block">
                                  Date &amp; Time
                                </span>
                                <span className="font-semibold tabular-nums text-slate-800 dark:text-zinc-100">
                                  {new Date(qvAppt.scheduledTime).toLocaleDateString('en-IN', {
                                    day: '2-digit',
                                    month: 'short',
                                  })}{' '}
                                  · {formatTimeDisplay(qvAppt.scheduledTime)} ({qvAppt.durationMinutes}m)
                                </span>
                              </div>
                              <div className="min-w-0 text-right">
                                <span className="text-[11px] font-medium text-slate-500 dark:text-zinc-400 block">
                                  Bill Amount
                                </span>
                                <span className="text-sm font-bold tabular-nums text-slate-900 dark:text-white">
                                  ₹{Number(qvAppt.price || 0).toLocaleString('en-IN')}
                                </span>
                              </div>
                              <div className="min-w-0">
                                <span className="text-[11px] font-medium text-slate-500 dark:text-zinc-400 block">
                                  Stylist
                                </span>
                                <span className="font-semibold text-slate-800 dark:text-zinc-100 truncate block">
                                  {qvAppt.stylistName}
                                </span>
                              </div>
                              <div className="min-w-0 text-right">
                                <span className="text-[11px] font-medium text-slate-500 dark:text-zinc-400 block">
                                  Station / Chair
                                </span>
                                <span className="font-semibold text-slate-800 dark:text-zinc-100 truncate block">
                                  {qvAppt.chairNumber || 'Floor Chair'}
                                </span>
                              </div>
                            </div>

                            <div className="grid grid-cols-2 gap-2">
                              {canSeatOrCheckIn && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    void handleUpdateStatus(qvAppt._id, nextSeatStatus);
                                    setMobileQuickViewAppt(null);
                                  }}
                                  className="h-10 px-3 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-sm font-medium cursor-pointer"
                                >
                                  {nextSeatLabel}
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => {
                                  const target = qvAppt;
                                  setMobileQuickViewAppt(null);
                                  openDetailsPanel(target);
                                  setDetailsTab('reschedule');
                                }}
                                className="h-10 px-3 rounded-xl bg-slate-100 dark:bg-white/[0.08] border border-slate-200/80 dark:border-white/10 text-slate-800 dark:text-zinc-100 text-sm font-medium cursor-pointer"
                              >
                                Reschedule
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  const target = qvAppt;
                                  setMobileQuickViewAppt(null);
                                  openDetailsPanel(target);
                                }}
                                className="h-10 px-3 rounded-xl bg-slate-100 dark:bg-white/[0.08] border border-slate-200/80 dark:border-white/10 text-slate-800 dark:text-zinc-100 text-sm font-medium cursor-pointer"
                              >
                                Open Full Dossier
                              </button>
                              <button
                                type="button"
                                onClick={() => setMobileQuickViewAppt(null)}
                                className="h-10 px-3 rounded-xl bg-white dark:bg-white/[0.04] border border-slate-200/80 dark:border-white/10 text-slate-600 dark:text-zinc-300 text-sm font-medium cursor-pointer"
                              >
                                Close
                              </button>
                            </div>
                          </div>
                        </motion.div>
                      </motion.div>
                    );
                  })()}
                </AnimatePresence>
              </MotionConfig>,
              document.body
            )}

          {/* ── RIGHT SIDE INSPECTOR DRAWER / MOBILE BOTTOM SHEET ── */}
          <SalonSplitInspector
            isOpen={isAnyPanelOpen}
            panelKey={
              activeSidePanel === 'details'
                ? `details-${selectedAppointment?._id || 'none'}-${detailsTab}`
                : activeSidePanel
            }
            onClose={closeAllPanels}
            ariaLabel="Schedule Inspector Panel"
            surface={activeSidePanel === 'details' && detailsTab === 'details' ? 'slate' : 'glass'}
            size={
              activeSidePanel === 'booking' || activeSidePanel === 'complete'
                ? 'wide'
                : 'standard'
            }
          >
            {renderActivePanelContent()}
          </SalonSplitInspector>
        </div>
      </div>
    </MotionConfig>
  );
};

export default SalonScheduleView;
