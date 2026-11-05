'use client';

import React, { useState, useEffect, useMemo } from 'react';
import { Tenant } from '@/types';
import { SalonAppointment, SalonStylist, SalonService } from '@/types/salon';
import { apiClient } from '@/lib/api';
import {
  Table as TableIcon,
  Calendar as CalendarIcon,
  CalendarDays,
  Clock,
  Search,
  RefreshCw,
  Plus,
  CheckCircle2,
  FileText,
  XCircle,
  ChevronLeft,
  ChevronRight,
  MessageSquare,
  X,
  User,
  Phone,
  Building,
  Sparkles,
  Scissors,
  Check,
  Send,
  UserCheck,
  Edit2,
  Trash2,
  Eye,
  Filter,
  Armchair
} from 'lucide-react';

interface SalonScheduleViewProps {
  tenant: Tenant | null;
  isDarkMode: boolean;
  onNavigateToChats?: (phone?: string) => void;
  onBack?: () => void;
}

export interface SalonStationConfig {
  id: string;
  name: string;
  specialty: string;
  defaultStylist: string;
  stylistId: string;
  role: string;
}

export const SALON_STATIONS: SalonStationConfig[] = [
  { id: 'Station 1', name: 'Station 1', specialty: 'Hair & Cuts', defaultStylist: 'Rahul M.', stylistId: 'sty_1', role: 'Senior Stylist' },
  { id: 'Station 2', name: 'Station 2', specialty: 'Color Studio', defaultStylist: 'Simran K.', stylistId: 'sty_2', role: 'Color Specialist' },
  { id: 'Station 3', name: 'Station 3', specialty: 'Styling & Spa', defaultStylist: 'Arjun P.', stylistId: 'sty_3', role: 'Stylist & Grooming' },
  { id: 'Station 4', name: 'Station 4', specialty: 'Keratin & Blowout', defaultStylist: 'Meera T.', stylistId: 'sty_4', role: 'Blowout Artist' },
  { id: 'Spa Room 1', name: 'Spa Room 1', specialty: 'Skin & Glow', defaultStylist: 'Priya N.', stylistId: 'sty_5', role: 'Skin Aesthetician' },
  { id: 'Nail Bar', name: 'Nail Bar', specialty: 'Gel & Care', defaultStylist: 'Ananya S.', stylistId: 'sty_6', role: 'Nail Artist' }
];

export interface SalonStylistConfig {
  id: string;
  name: string;
  role: string;
  specialty: string;
  defaultChair: string;
}

export const SALON_STYLISTS: SalonStylistConfig[] = [
  { id: 'Rahul M.', name: 'Rahul M.', role: 'Senior Stylist', specialty: 'Precision Haircuts', defaultChair: 'Station 1' },
  { id: 'Simran K.', name: 'Simran K.', role: 'Color Specialist', specialty: 'French Balayage', defaultChair: 'Station 2' },
  { id: 'Arjun P.', name: 'Arjun P.', role: 'Stylist & Grooming', specialty: 'Beard & Scissor', defaultChair: 'Station 3' },
  { id: 'Meera T.', name: 'Meera T.', role: 'Blowout Artist', specialty: 'Keratin & Frizz', defaultChair: 'Station 4' },
  { id: 'Priya N.', name: 'Priya N.', role: 'Skin Aesthetician', specialty: 'Facials & Glow', defaultChair: 'Spa Room 1' },
  { id: 'Ananya S.', name: 'Ananya S.', role: 'Nail Artist', specialty: 'Gel & Russian', defaultChair: 'Nail Bar' },
  { id: 'Any Available Stylist', name: 'Any Available (Queue)', role: 'First Free Stylist', specialty: 'Walk-ins & Flex', defaultChair: 'First Free Chair' }
];

export const SALON_CHAIR_CHOICES = [
  { id: 'First Free Chair', name: 'First Free Chair on Floor (Flexible)', desc: 'Auto-route to any available station' },
  { id: 'Station 1', name: 'Station 1 (Hair & Cuts)', desc: 'Styling mirror + scissors' },
  { id: 'Station 2', name: 'Station 2 (Color Studio)', desc: 'Color bar + foil cart' },
  { id: 'Station 3', name: 'Station 3 (Styling & Spa)', desc: 'Hydra recliner chair' },
  { id: 'Station 4', name: 'Station 4 (Keratin & Blowout)', desc: 'Fume ventilation hood' },
  { id: 'Spa Room 1', name: 'Spa Room 1 (Skin & Glow)', desc: 'Private facial room' },
  { id: 'Nail Bar', name: 'Nail Bar (Gel & Care)', desc: 'UV LED curing desk' }
];

const OPERATING_HOURS = [8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20];

const COMMON_SALON_SERVICES = [
  { id: 'srv_1', name: 'Precision Layer Cut & Blow Dry', price: 950, duration: 45 },
  { id: 'srv_2', name: 'French Balayage & Gloss Toner', price: 4500, duration: 120 },
  { id: 'srv_3', name: 'Moroccan Oil Hydrating Hair Spa', price: 1800, duration: 60 },
  { id: 'srv_4', name: 'Hydra-Oxygen Glow Facial', price: 2800, duration: 75 },
  { id: 'srv_5', name: 'Gel Polish & Russian Manicure', price: 1200, duration: 50 },
  { id: 'srv_6', name: 'Beard Sculpt & Charcoal Steam', price: 650, duration: 30 },
  { id: 'srv_7', name: 'Brazilian Keratin Blowout Treatment', price: 5500, duration: 150 },
  { id: 'srv_8', name: 'Root Touch-Up & Ammonia-Free Gloss', price: 2200, duration: 90 }
];

export const SalonScheduleView: React.FC<SalonScheduleViewProps> = ({
  tenant,
  isDarkMode,
  onNavigateToChats,
  onBack
}) => {
  // Main View Mode Toggle: 'calendar' (default) vs 'table'
  const [viewMode, setViewMode] = useState<'calendar' | 'table'>('calendar');

  // Perspective Mode: 'stylist' (Default: Stylist-First) vs 'station' (Chair-First)
  const [schedulePerspective, setSchedulePerspective] = useState<'stylist' | 'station'>('stylist');

  // Calendar Scale: 'day' (default) vs 'week' vs 'month'
  const [calendarScale, setCalendarScale] = useState<'day' | 'week' | 'month'>('day');

  // Calendar Navigation Date
  const [currentCalendarDate, setCurrentCalendarDate] = useState<Date>(new Date());

  // Selected Day ISO
  const selectedDayIso = useMemo(() => {
    return currentCalendarDate.toISOString().split('T')[0];
  }, [currentCalendarDate]);

  // Selected clusters
  const [stylistGroup, setStylistGroup] = useState<'hair' | 'spa' | 'all'>('hair');
  const [stationGroup, setStationGroup] = useState<'hair' | 'spa' | 'all'>('hair');

  // Filters
  const [stationFilter, setStationFilter] = useState<string>('all');
  const [stylistFilter, setStylistFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [selectedDateFilter, setSelectedDateFilter] = useState<string>('');

  // Quick Dispatch Toolbar State
  const [quickClientName, setQuickClientName] = useState<string>('');
  const [quickClientPhone, setQuickClientPhone] = useState<string>('');
  const [isSendingLink, setIsSendingLink] = useState<boolean>(false);

  // Appointments State
  const [appointments, setAppointments] = useState<SalonAppointment[]>(() => {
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
        serviceId: 'srv_1',
        serviceName: 'Precision Cut & Styling',
        stylistId: 'sty_1',
        stylistName: 'Rahul M.',
        chairNumber: 'Station 1',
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
        serviceId: 'srv_6',
        serviceName: 'Beard Sculpt & Charcoal Steam',
        stylistId: 'sty_2',
        stylistName: 'Simran K.',
        chairNumber: 'Station 2',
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
        serviceId: 'srv_2',
        serviceName: 'French Balayage & Gloss Toner',
        stylistId: 'sty_3',
        stylistName: 'Arjun P.',
        chairNumber: 'Station 3',
        scheduledTime: makeDate(11, 45),
        durationMinutes: 120,
        price: 4500,
        status: 'completed',
        notes: 'L’Oreal Majirel 7.1 formula.'
      },
      {
        _id: 'appt_4',
        tenantId: 'tharo-demo',
        clientName: 'Kavita Sundaram',
        clientPhone: '+91 98201 11223',
        serviceId: 'srv_3',
        serviceName: 'Moroccan Oil Hydrating Hair Spa',
        stylistId: 'sty_1',
        stylistName: 'Rahul M.',
        chairNumber: 'Station 1',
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
        serviceId: 'srv_1',
        serviceName: 'Precision Layer Cut & Blow Dry',
        stylistId: 'sty_2',
        stylistName: 'Simran K.',
        chairNumber: 'Station 2',
        scheduledTime: makeDate(14, 0),
        durationMinutes: 45,
        price: 950,
        status: 'confirmed',
        notes: 'Regular client. Prefers matte clay.'
      },
      {
        _id: 'appt_6',
        tenantId: 'tharo-demo',
        clientName: 'Ananya Sharma',
        clientPhone: '+91 98334 55667',
        serviceId: 'srv_4',
        serviceName: 'Hydra-Oxygen Glow Facial',
        stylistId: 'sty_5',
        stylistName: 'Priya N.',
        chairNumber: 'Spa Room 1',
        scheduledTime: makeDate(12, 30),
        durationMinutes: 75,
        price: 2800,
        status: 'confirmed',
        notes: 'Sensitive skin. Retinoid allergy on file.'
      },
      {
        _id: 'appt_7',
        tenantId: 'tharo-demo',
        clientName: 'Meera Patel',
        clientPhone: '+91 98765 88990',
        serviceId: 'srv_3',
        serviceName: 'Moroccan Oil Hydrating Hair Spa',
        stylistId: 'sty_3',
        stylistName: 'Arjun P.',
        chairNumber: 'Station 3',
        scheduledTime: makeDate(15, 30),
        durationMinutes: 60,
        price: 1800,
        status: 'confirmed',
        notes: '30-day win-back recall promo applied.'
      },
      {
        _id: 'appt_8',
        tenantId: 'tharo-demo',
        clientName: 'Dr. Sneha Nair',
        clientPhone: '+91 98450 77889',
        serviceId: 'srv_5',
        serviceName: 'Gel Polish & Russian Manicure',
        stylistId: 'sty_6',
        stylistName: 'Ananya S.',
        chairNumber: 'Nail Bar',
        scheduledTime: makeDate(16, 30),
        durationMinutes: 50,
        price: 1200,
        status: 'confirmed',
        notes: 'VIP passholder. Nude gel shade.'
      }
    ];
  });

  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Modals
  const [isBookingModalOpen, setIsBookingModalOpen] = useState<boolean>(false);
  const [selectedAppointment, setSelectedAppointment] = useState<SalonAppointment | null>(null);

  // Stylist Hand-off & Reassignment in Modal
  const [assignStylistVal, setAssignStylistVal] = useState<string>('');
  const [assignChairVal, setAssignChairVal] = useState<string>('');

  useEffect(() => {
    if (selectedAppointment) {
      const isUnassigned =
        selectedAppointment.stylistName?.toLowerCase().includes('any') ||
        !selectedAppointment.stylistName;
      setAssignStylistVal(isUnassigned ? '' : selectedAppointment.stylistName);
      setAssignChairVal(selectedAppointment.chairNumber || 'First Free Chair');
    }
  }, [selectedAppointment]);

  // Form State for Booking
  const [bookingForm, setBookingForm] = useState({
    clientName: '',
    clientPhone: '+91 ',
    serviceName: 'Precision Layer Cut & Blow Dry',
    serviceId: 'srv_1',
    chairNumber: 'First Free Chair',
    stylistName: 'Rahul M.',
    date: new Date().toISOString().split('T')[0],
    timeStr: '10:00',
    durationMinutes: 45,
    price: 950,
    notes: ''
  });

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 4000);
  };

  // Fetch appointments from API
  const fetchAppointments = async () => {
    setIsLoading(true);
    try {
      const res = await apiClient<{ appointments: SalonAppointment[] }>(
        `/api/salon/appointments?date=${selectedDayIso}`
      );
      if (res && res.appointments && res.appointments.length > 0) {
        setAppointments(res.appointments);
      }
    } catch {
      // Keep demo data on offline / fallback
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchAppointments();
  }, [selectedDayIso]);

  // Calendar Day Label (e.g., "Thu, Nov 5, 2026 (Today)")
  const dayHeadingLabel = useMemo(() => {
    const todayIso = new Date().toISOString().split('T')[0];
    const isToday = selectedDayIso === todayIso;
    const formatted = currentCalendarDate.toLocaleDateString('en-US', {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
      year: 'numeric'
    });
    return isToday ? `${formatted} (Today)` : formatted;
  }, [currentCalendarDate, selectedDayIso]);

  // Calendar Week Days
  const weekDays = useMemo(() => {
    const d = new Date(currentCalendarDate);
    const day = d.getDay(); // 0 is Sun, 1 is Mon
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

  const weekHeadingLabel = useMemo(() => {
    if (weekDays.length === 0) return '';
    const start = weekDays[0];
    const end = weekDays[6];
    const startMonth = start.toLocaleDateString('en-US', { month: 'short' });
    const endMonth = end.toLocaleDateString('en-US', { month: 'short' });
    const year = end.getFullYear();

    if (startMonth === endMonth) {
      return `${start.getDate()} - ${end.getDate()} ${startMonth} ${year}`;
    }
    return `${start.getDate()} ${startMonth} - ${end.getDate()} ${endMonth} ${year}`;
  }, [weekDays]);

  const monthHeadingLabel = useMemo(() => {
    return currentCalendarDate.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
  }, [currentCalendarDate]);

  // Shifts calendar date
  const handleShiftCalendar = (direction: 'prev' | 'next') => {
    const factor = direction === 'prev' ? -1 : 1;
    const newDate = new Date(currentCalendarDate);
    if (calendarScale === 'day') {
      newDate.setDate(newDate.getDate() + factor * 1);
    } else if (calendarScale === 'week') {
      newDate.setDate(newDate.getDate() + factor * 7);
    } else {
      newDate.setMonth(newDate.getMonth() + factor);
    }
    setCurrentCalendarDate(newDate);
  };

  const handleJumpToToday = () => {
    setCurrentCalendarDate(new Date());
  };

  // Determine stylists to display in Stylist-First Matrix Mode
  const displayedStylists = useMemo(() => {
    if (stylistFilter !== 'all') {
      const single = SALON_STYLISTS.find(s => s.name === stylistFilter || s.id === stylistFilter);
      return single ? [single] : SALON_STYLISTS.slice(0, 3);
    }
    if (stylistGroup === 'hair') {
      return SALON_STYLISTS.slice(0, 3); // Rahul, Simran, Arjun (Matches 3-column reference!)
    }
    if (stylistGroup === 'spa') {
      return SALON_STYLISTS.slice(3, 6); // Meera, Priya, Ananya
    }
    return SALON_STYLISTS; // All 6 + Any Available
  }, [stylistGroup, stylistFilter]);

  // Determine stations to display in Station-First Matrix Mode
  const displayedStations = useMemo(() => {
    if (stationFilter !== 'all') {
      const single = SALON_STATIONS.find(s => s.id === stationFilter);
      return single ? [single] : SALON_STATIONS;
    }
    if (stationGroup === 'hair') {
      return SALON_STATIONS.slice(0, 3); // Station 1, 2, 3
    }
    if (stationGroup === 'spa') {
      return SALON_STATIONS.slice(3, 6); // Station 4, Spa Room 1, Nail Bar
    }
    return SALON_STATIONS; // All 6
  }, [stationGroup, stationFilter]);

  // Filtered Appointments
  const filteredAppointments = useMemo(() => {
    return appointments.filter(appt => {
      // Search Term
      if (searchTerm.trim()) {
        const query = searchTerm.toLowerCase();
        const matchesClient = appt.clientName.toLowerCase().includes(query);
        const matchesPhone = appt.clientPhone.toLowerCase().includes(query);
        const matchesService = appt.serviceName.toLowerCase().includes(query);
        if (!matchesClient && !matchesPhone && !matchesService) return false;
      }

      // Status Filter
      if (statusFilter !== 'all' && appt.status !== statusFilter) {
        return false;
      }

      // Stylist Filter
      if (stylistFilter !== 'all' && appt.stylistName !== stylistFilter) {
        return false;
      }

      // Date Filter (Table view specific)
      if (selectedDateFilter) {
        const aIso = new Date(appt.scheduledTime).toISOString().split('T')[0];
        if (aIso !== selectedDateFilter) return false;
      }

      return true;
    });
  }, [appointments, searchTerm, statusFilter, stylistFilter, selectedDateFilter]);

  // Format time display (e.g. "09:30 AM")
  const formatTimeDisplay = (dateInput: string | Date) => {
    const d = new Date(dateInput);
    return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  };

  // Event Card Style matching reference screenshot
  const getEventCardStyles = (status: string) => {
    switch (status) {
      case 'completed':
        return 'bg-emerald-50/90 dark:bg-emerald-950/60 border-l-4 border-l-emerald-500 border-emerald-200/80 dark:border-emerald-800 text-emerald-950 dark:text-emerald-100';
      case 'in_chair':
        return 'bg-amber-50/90 dark:bg-amber-950/60 border-l-4 border-l-amber-500 border-amber-200/80 dark:border-amber-800 text-amber-950 dark:text-amber-100 animate-pulse';
      case 'confirmed':
        return 'bg-teal-50/90 dark:bg-teal-950/60 border-l-4 border-l-teal-600 border-teal-200/80 dark:border-teal-800 text-teal-950 dark:text-teal-100';
      case 'cancelled':
        return 'bg-slate-100/90 dark:bg-slate-800/60 border-l-4 border-l-slate-400 border-slate-200 dark:border-slate-700 text-slate-500 line-through';
      default:
        return 'bg-teal-50/90 dark:bg-teal-950/60 border-l-4 border-l-teal-600 border-teal-200/80 dark:border-teal-800 text-teal-950 dark:text-teal-100';
    }
  };

  const getStatusDotColor = (status: string) => {
    switch (status) {
      case 'completed':
        return 'bg-emerald-500';
      case 'in_chair':
        return 'bg-amber-500';
      case 'confirmed':
        return 'bg-teal-500';
      case 'cancelled':
        return 'bg-slate-400';
      default:
        return 'bg-teal-500';
    }
  };

  // Open Booking Modal
  const handleOpenBooking = (targetId?: string, hour?: number) => {
    const hourStr = hour ? `${String(hour).padStart(2, '0')}:00` : '10:00';

    if (schedulePerspective === 'stylist') {
      const targetStylist = SALON_STYLISTS.find(s => s.name === targetId || s.id === targetId) || SALON_STYLISTS[0];
      setBookingForm({
        clientName: '',
        clientPhone: '+91 ',
        serviceName: 'Precision Layer Cut & Blow Dry',
        serviceId: 'srv_1',
        chairNumber: targetStylist.defaultChair || 'First Free Chair',
        stylistName: targetStylist.name,
        date: selectedDayIso,
        timeStr: hourStr,
        durationMinutes: 45,
        price: 950,
        notes: ''
      });
    } else {
      const targetStation = SALON_STATIONS.find(s => s.id === targetId) || SALON_STATIONS[0];
      setBookingForm({
        clientName: '',
        clientPhone: '+91 ',
        serviceName: 'Precision Layer Cut & Blow Dry',
        serviceId: 'srv_1',
        chairNumber: targetStation.id,
        stylistName: targetStation.defaultStylist,
        date: selectedDayIso,
        timeStr: hourStr,
        durationMinutes: 45,
        price: 950,
        notes: ''
      });
    }

    setIsBookingModalOpen(true);
  };

  // Save New Booking
  const handleSaveBooking = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bookingForm.clientName.trim() || !bookingForm.clientPhone.trim()) return;

    const [hours, minutes] = bookingForm.timeStr.split(':').map(Number);
    const scheduledDateTime = new Date(`${bookingForm.date}T00:00:00`);
    scheduledDateTime.setHours(hours, minutes, 0, 0);

    const newAppt: SalonAppointment = {
      _id: `appt_${Date.now()}`,
      tenantId: tenant?.id || 'tharo-demo',
      clientName: bookingForm.clientName,
      clientPhone: bookingForm.clientPhone,
      serviceId: bookingForm.serviceId,
      serviceName: bookingForm.serviceName,
      stylistId: `sty_${Date.now()}`,
      stylistName: bookingForm.stylistName,
      chairNumber: bookingForm.chairNumber,
      scheduledTime: scheduledDateTime.toISOString(),
      durationMinutes: bookingForm.durationMinutes,
      price: bookingForm.price,
      status: 'confirmed',
      notes: bookingForm.notes
    };

    setAppointments(prev => [...prev, newAppt]);
    setIsBookingModalOpen(false);
    showToast(`Appointment booked for ${newAppt.clientName} at ${bookingForm.timeStr}!`);

    try {
      await apiClient('/api/salon/appointments', {
        method: 'POST',
        body: JSON.stringify(newAppt)
      });
    } catch {
      // Saved in state
    }
  };

  // Reassign Stylist / Chair (Hand-off Walk-in to specific stylist for commission & history)
  const handleReassignStylist = async (apptId: string, newStylist: string, newChair?: string) => {
    if (!newStylist) return;
    const chair = newChair || 'First Free Chair';

    setAppointments(prev =>
      prev.map(a =>
        a._id === apptId ? { ...a, stylistName: newStylist, chairNumber: chair } : a
      )
    );

    if (selectedAppointment?._id === apptId) {
      setSelectedAppointment(prev =>
        prev ? { ...prev, stylistName: newStylist, chairNumber: chair } : null
      );
    }

    showToast(`Assigned to ${newStylist} at ${chair}! Commission and client history credited.`);

    try {
      await apiClient(`/api/salon/appointments/${apptId}/status`, {
        method: 'PATCH',
        body: JSON.stringify({
          stylistName: newStylist,
          chairNumber: chair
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
    const effectiveStylist =
      assignStylistVal && !assignStylistVal.toLowerCase().includes('any')
        ? assignStylistVal
        : selectedAppointment?._id === apptId
        ? selectedAppointment.stylistName
        : undefined;

    const effectiveChair =
      assignChairVal ||
      (selectedAppointment?._id === apptId ? selectedAppointment.chairNumber : undefined);

    setAppointments(prev =>
      prev.map(a =>
        a._id === apptId
          ? {
              ...a,
              status: newStatus,
              ...(effectiveStylist ? { stylistName: effectiveStylist } : {}),
              ...(effectiveChair ? { chairNumber: effectiveChair } : {})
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
              ...(effectiveStylist ? { stylistName: effectiveStylist } : {}),
              ...(effectiveChair ? { chairNumber: effectiveChair } : {})
            }
          : null
      );
    }
    showToast(
      `Status updated to ${newStatus.replace('_', ' ').toUpperCase()}${
        effectiveStylist && !effectiveStylist.toLowerCase().includes('any')
          ? ` • Stylist: ${effectiveStylist}`
          : ''
      }`
    );

    try {
      await apiClient(`/api/salon/appointments/${apptId}/status`, {
        method: 'PATCH',
        body: JSON.stringify({
          status: newStatus,
          stylistName: effectiveStylist,
          chairNumber: effectiveChair
        })
      });
    } catch {
      // State updated
    }
  };

  // Quick WhatsApp Booking Dispatch
  const handleSendBookingLink = async () => {
    if (!quickClientName.trim() || !quickClientPhone.trim()) {
      showToast('Please enter client name and WhatsApp phone number');
      return;
    }
    setIsSendingLink(true);
    const bookingUrl = `${typeof window !== 'undefined' ? window.location.origin : ''}/book/tharo-salon`;

    try {
      await navigator.clipboard.writeText(bookingUrl);
    } catch {}

    setTimeout(() => {
      setIsSendingLink(false);
      showToast(`Booking link sent to ${quickClientName} on WhatsApp & copied to clipboard!`);
      setQuickClientName('');
      setQuickClientPhone('');
    }, 700);
  };

  return (
    <div className="space-y-4 animate-in fade-in duration-200">
      {/* ── TOAST NOTIFICATION ── */}
      {toastMessage && (
        <div className="fixed top-4 right-4 z-50 px-4 py-2.5 rounded-xl bg-slate-900 text-white text-xs font-semibold shadow-lg flex items-center gap-2 border border-slate-700 animate-in fade-in slide-in-from-top-2 duration-200">
          <CheckCircle2 className="w-4 h-4 text-emerald-400" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* ── PRIMARY HEADER BAR ── */}
      <div className="p-4 rounded-2xl bg-white dark:bg-[#0f172a] border border-slate-200/80 dark:border-slate-800 shadow-2xs space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h1 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <span>Salon Schedule & Stylist Grid</span>
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Stylist-first scheduling matrix with floating chairs & walk-in queue support.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {/* View Perspective Toggle: [By Stylist] (Default) vs [By Chair] */}
            <div className="flex items-center p-0.5 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700">
              <button
                type="button"
                onClick={() => setSchedulePerspective('stylist')}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                  schedulePerspective === 'stylist'
                    ? 'bg-white dark:bg-[#0f172a] text-teal-700 dark:text-teal-300 shadow-2xs'
                    : 'text-slate-500 hover:text-slate-900 dark:text-slate-400'
                }`}
                title="View columns grouped by Stylists with flexible floating chairs"
              >
                <User className="w-3.5 h-3.5" />
                <span>By Stylist</span>
              </button>

              <button
                type="button"
                onClick={() => setSchedulePerspective('station')}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                  schedulePerspective === 'station'
                    ? 'bg-white dark:bg-[#0f172a] text-teal-700 dark:text-teal-300 shadow-2xs'
                    : 'text-slate-500 hover:text-slate-900 dark:text-slate-400'
                }`}
                title="View columns grouped by Station / Chair"
              >
                <Armchair className="w-3.5 h-3.5" />
                <span>By Chair</span>
              </button>
            </div>

            {/* View Mode Toggle: [Table] vs [Calendar] */}
            <div className="flex items-center p-0.5 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700">
              <button
                type="button"
                onClick={() => setViewMode('table')}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                  viewMode === 'table'
                    ? 'bg-white dark:bg-[#0f172a] text-slate-900 dark:text-white shadow-2xs'
                    : 'text-slate-500 hover:text-slate-900 dark:text-slate-400'
                }`}
              >
                <TableIcon className="w-3.5 h-3.5 text-teal-600" />
                <span>Table</span>
              </button>

              <button
                type="button"
                onClick={() => setViewMode('calendar')}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                  viewMode === 'calendar'
                    ? 'bg-white dark:bg-[#0f172a] text-slate-900 dark:text-white shadow-2xs'
                    : 'text-slate-500 hover:text-slate-900 dark:text-slate-400'
                }`}
              >
                <CalendarIcon className="w-3.5 h-3.5 text-teal-600" />
                <span>Calendar</span>
              </button>
            </div>

            {/* Primary Action Button: + Booking */}
            <button
              type="button"
              onClick={() => handleOpenBooking()}
              className="flex items-center gap-1.5 px-3.5 py-1.5 bg-[#111827] dark:bg-white text-white dark:text-slate-900 hover:bg-black dark:hover:bg-slate-100 rounded-xl text-xs font-bold transition shadow-xs cursor-pointer shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>+ Booking</span>
            </button>
          </div>
        </div>

        {/* ── SECONDARY TOOLBAR BAR (Date Nav, Quick Dispatch, Scale, Filters) ── */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 pt-2 border-t border-slate-100 dark:border-slate-800/80">
          {/* Left: Today button + Date Navigator */}
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={handleJumpToToday}
              className="px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer transition shadow-2xs"
            >
              Today
            </button>

            <div className="flex items-center gap-0.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-0.5 shadow-2xs">
              <button
                type="button"
                onClick={() => handleShiftCalendar('prev')}
                className="p-1 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
                title="Previous"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <span className="px-2 font-bold text-slate-900 dark:text-white whitespace-nowrap min-w-28 sm:min-w-36 text-center text-[11px] sm:text-xs">
                {calendarScale === 'day' ? dayHeadingLabel : calendarScale === 'week' ? weekHeadingLabel : monthHeadingLabel}
              </span>
              <button
                type="button"
                onClick={() => handleShiftCalendar('next')}
                className="p-1 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
                title="Next"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Center: Quick Dispatch Bar */}
          <div className="hidden lg:flex items-center gap-1.5 p-1 rounded-xl bg-slate-100 dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700/80 shadow-2xs">
            <input
              type="text"
              placeholder="Client Name"
              value={quickClientName}
              onChange={(e) => setQuickClientName(e.target.value)}
              className="w-28 px-2 py-1 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-1 focus:ring-teal-500"
            />
            <input
              type="tel"
              placeholder="WhatsApp Phone"
              value={quickClientPhone}
              onChange={(e) => setQuickClientPhone(e.target.value)}
              className="w-32 px-2 py-1 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-1 focus:ring-teal-500"
            />
            <button
              type="button"
              onClick={handleSendBookingLink}
              disabled={isSendingLink}
              className="flex items-center gap-1.5 px-3 py-1 bg-teal-600 hover:bg-teal-700 text-white rounded-lg text-xs font-bold transition shadow-2xs cursor-pointer tracking-wider shrink-0 disabled:opacity-50"
              title="Send booking link to client via WhatsApp and copy link to clipboard"
            >
              {isSendingLink ? (
                <RefreshCw className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Send className="w-3.5 h-3.5" />
              )}
              <span>Send Link</span>
            </button>
          </div>

          {/* Right: Scale (Day/Week/Month) + Stylist Filter + Group Toggle */}
          <div className="flex items-center gap-1.5 shrink-0">
            {/* Scale Switcher: Day vs Week vs Month */}
            <div className="flex items-center p-0.5 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 shadow-2xs">
              <button
                type="button"
                onClick={() => setCalendarScale('day')}
                className={`px-2.5 py-1 text-xs font-semibold rounded-lg transition cursor-pointer ${
                  calendarScale === 'day'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-2xs font-bold'
                    : 'text-slate-500 hover:text-slate-900 dark:text-slate-400'
                }`}
              >
                Day
              </button>
              <button
                type="button"
                onClick={() => setCalendarScale('week')}
                className={`px-2.5 py-1 text-xs font-semibold rounded-lg transition cursor-pointer ${
                  calendarScale === 'week'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-2xs font-bold'
                    : 'text-slate-500 hover:text-slate-900 dark:text-slate-400'
                }`}
              >
                Week
              </button>
              <button
                type="button"
                onClick={() => setCalendarScale('month')}
                className={`px-2.5 py-1 text-xs font-semibold rounded-lg transition cursor-pointer ${
                  calendarScale === 'month'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-2xs font-bold'
                    : 'text-slate-500 hover:text-slate-900 dark:text-slate-400'
                }`}
              >
                Month
              </button>
            </div>

            {/* Stylists Filter Dropdown */}
            <select
              value={stylistFilter}
              onChange={e => setStylistFilter(e.target.value)}
              className="px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-200 focus:outline-none cursor-pointer shadow-2xs"
            >
              <option value="all">All Stylists</option>
              <option value="Rahul M.">Rahul M.</option>
              <option value="Simran K.">Simran K.</option>
              <option value="Arjun P.">Arjun P.</option>
              <option value="Meera T.">Meera T.</option>
              <option value="Priya N.">Priya N.</option>
              <option value="Ananya S.">Ananya S.</option>
              <option value="Any Available Stylist">Any Available (Queue)</option>
            </select>

            {/* Perspective Cluster Toggle (3-Column Groups matching Dental Layout) */}
            {schedulePerspective === 'stylist' ? (
              <div className="hidden sm:flex items-center p-0.5 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[11px] font-semibold">
                <button
                  type="button"
                  onClick={() => { setStylistGroup('hair'); setStylistFilter('all'); }}
                  className={`px-2 py-1 rounded-lg transition cursor-pointer ${
                    stylistGroup === 'hair' && stylistFilter === 'all'
                      ? 'bg-white dark:bg-slate-900 text-teal-700 dark:text-teal-300 font-bold shadow-2xs'
                      : 'text-slate-500 hover:text-slate-900'
                  }`}
                >
                  Hair Stylists
                </button>
                <button
                  type="button"
                  onClick={() => { setStylistGroup('spa'); setStylistFilter('all'); }}
                  className={`px-2 py-1 rounded-lg transition cursor-pointer ${
                    stylistGroup === 'spa' && stylistFilter === 'all'
                      ? 'bg-white dark:bg-slate-900 text-teal-700 dark:text-teal-300 font-bold shadow-2xs'
                      : 'text-slate-500 hover:text-slate-900'
                  }`}
                >
                  Spa Specialists
                </button>
                <button
                  type="button"
                  onClick={() => { setStylistGroup('all'); setStylistFilter('all'); }}
                  className={`px-2 py-1 rounded-lg transition cursor-pointer ${
                    stylistGroup === 'all' && stylistFilter === 'all'
                      ? 'bg-white dark:bg-slate-900 text-teal-700 dark:text-teal-300 font-bold shadow-2xs'
                      : 'text-slate-500 hover:text-slate-900'
                  }`}
                >
                  All Stylists
                </button>
              </div>
            ) : (
              <div className="hidden sm:flex items-center p-0.5 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[11px] font-semibold">
                <button
                  type="button"
                  onClick={() => { setStationGroup('hair'); setStationFilter('all'); }}
                  className={`px-2 py-1 rounded-lg transition cursor-pointer ${
                    stationGroup === 'hair' && stationFilter === 'all'
                      ? 'bg-white dark:bg-slate-900 text-teal-700 dark:text-teal-300 font-bold shadow-2xs'
                      : 'text-slate-500 hover:text-slate-900'
                  }`}
                >
                  Stations 1–3
                </button>
                <button
                  type="button"
                  onClick={() => { setStationGroup('spa'); setStationFilter('all'); }}
                  className={`px-2 py-1 rounded-lg transition cursor-pointer ${
                    stationGroup === 'spa' && stationFilter === 'all'
                      ? 'bg-white dark:bg-slate-900 text-teal-700 dark:text-teal-300 font-bold shadow-2xs'
                      : 'text-slate-500 hover:text-slate-900'
                  }`}
                >
                  Stations 4–6
                </button>
                <button
                  type="button"
                  onClick={() => { setStationGroup('all'); setStationFilter('all'); }}
                  className={`px-2 py-1 rounded-lg transition cursor-pointer ${
                    stationGroup === 'all' && stationFilter === 'all'
                      ? 'bg-white dark:bg-slate-900 text-teal-700 dark:text-teal-300 font-bold shadow-2xs'
                      : 'text-slate-500 hover:text-slate-900'
                  }`}
                >
                  All 6
                </button>
              </div>
            )}

            {/* Refresh */}
            <button
              type="button"
              onClick={fetchAppointments}
              className="p-1.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 transition cursor-pointer shadow-2xs"
              title="Refresh Schedule"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>
      </div>

      {/* ── WORKSPACE VIEW 1: CALENDAR VIEW ── */}
      {viewMode === 'calendar' && (
        <div className="bg-white dark:bg-[#0f172a] rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-2xs overflow-hidden">
          {/* ========================================================================= */}
          {/* SCALE 1: DAY VIEW (Exact Reference Hourly Matrix as in Dental Image)      */}
          {/* ========================================================================= */}
          {calendarScale === 'day' && (
            <div className="flex flex-col overflow-x-auto scrollbar-none">
              {/* Day Columns Header Row (Pinned) */}
              {schedulePerspective === 'stylist' ? (
                /* STYLIST-FIRST COLUMNS HEADER */
                <div
                  className="border-b border-slate-200/80 dark:border-slate-800 bg-slate-50/90 dark:bg-slate-900/80 shrink-0 select-none shadow-2xs grid"
                  style={{
                    gridTemplateColumns: `90px repeat(${displayedStylists.length}, minmax(260px, 1fr))`
                  }}
                >
                  <div className="p-3.5 text-[10.5px] font-mono font-bold text-slate-400 border-r border-slate-200/80 dark:border-slate-800 flex items-center justify-center">
                    Time (IST)
                  </div>

                  {displayedStylists.map(stylist => {
                    const stylistApptsCount = filteredAppointments.filter(a => {
                      const aIso = new Date(a.scheduledTime).toISOString().split('T')[0];
                      if (aIso !== selectedDayIso) return false;
                      if (stylist.id === 'Any Available Stylist') {
                        return (
                          a.stylistName?.toLowerCase().includes('any') ||
                          a.stylistName === 'Any Available Stylist' ||
                          !a.stylistName
                        );
                      }
                      return a.stylistName === stylist.name;
                    }).length;

                    return (
                      <div
                        key={stylist.id}
                        className="p-3 text-center border-r border-slate-200/80 dark:border-slate-800 last:border-r-0 flex flex-col items-center justify-center"
                      >
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-bold text-slate-900 dark:text-white">
                            {stylist.name}
                          </span>
                          <span className="px-2 py-0.5 rounded-full text-[9.5px] font-mono font-bold bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-300 border border-teal-200/70 dark:border-teal-800/70">
                            {stylistApptsCount} Booked
                          </span>
                        </div>
                        <span className="text-[11px] text-slate-400 mt-0.5">
                          {stylist.specialty} • Flexible Floor
                        </span>
                      </div>
                    );
                  })}
                </div>
              ) : (
                /* CHAIR-FIRST COLUMNS HEADER */
                <div
                  className="border-b border-slate-200/80 dark:border-slate-800 bg-slate-50/90 dark:bg-slate-900/80 shrink-0 select-none shadow-2xs grid"
                  style={{
                    gridTemplateColumns: `90px repeat(${displayedStations.length}, minmax(260px, 1fr))`
                  }}
                >
                  <div className="p-3.5 text-[10.5px] font-mono font-bold text-slate-400 border-r border-slate-200/80 dark:border-slate-800 flex items-center justify-center">
                    Time (IST)
                  </div>

                  {displayedStations.map(station => {
                    const stationApptsCount = filteredAppointments.filter(a => {
                      const aIso = new Date(a.scheduledTime).toISOString().split('T')[0];
                      return aIso === selectedDayIso && a.chairNumber === station.id;
                    }).length;

                    return (
                      <div
                        key={station.id}
                        className="p-3 text-center border-r border-slate-200/80 dark:border-slate-800 last:border-r-0 flex flex-col items-center justify-center"
                      >
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-bold text-slate-900 dark:text-white">
                            {station.name}
                          </span>
                          <span className="px-2 py-0.5 rounded-full text-[9.5px] font-mono font-bold bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-300 border border-teal-200/70 dark:border-teal-800/70">
                            {stationApptsCount} Booked
                          </span>
                        </div>
                        <span className="text-[11px] text-slate-400 mt-0.5">
                          {station.specialty} - {station.defaultStylist}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Scrollable Hourly Day Grid */}
              <div className="divide-y divide-slate-150 dark:divide-slate-800">
                {OPERATING_HOURS.map(hour => {
                  if (schedulePerspective === 'stylist') {
                    return (
                      <div
                        key={hour}
                        className="min-h-[110px] items-stretch group hover:bg-slate-50/30 dark:hover:bg-slate-900/10 transition grid"
                        style={{
                          gridTemplateColumns: `90px repeat(${displayedStylists.length}, minmax(260px, 1fr))`
                        }}
                      >
                        {/* Column 1: Time Label */}
                        <div className="p-3 border-r border-slate-200/80 dark:border-slate-800 bg-slate-50/40 dark:bg-slate-900/20 text-right select-none flex items-start justify-end">
                          <span className="text-[11px] font-mono font-bold text-slate-400">
                            {String(hour).padStart(2, '0')}:00
                          </span>
                        </div>

                        {/* Stylist Columns */}
                        {displayedStylists.map(stylist => {
                          const cellAppts = filteredAppointments.filter(appt => {
                            try {
                              const apptDate = new Date(appt.scheduledTime);
                              const apptIso = apptDate.toISOString().split('T')[0];
                              const matchesHour = apptIso === selectedDayIso && apptDate.getHours() === hour;
                              if (!matchesHour) return false;

                              if (stylist.id === 'Any Available Stylist') {
                                return (
                                  appt.stylistName?.toLowerCase().includes('any') ||
                                  appt.stylistName === 'Any Available Stylist' ||
                                  !appt.stylistName
                                );
                              }
                              return appt.stylistName === stylist.name;
                            } catch {
                              return false;
                            }
                          });

                          return (
                            <div
                              key={stylist.id}
                              className="p-2 border-r border-slate-200/80 dark:border-slate-800 last:border-r-0 flex flex-col justify-center gap-2"
                            >
                              {cellAppts.length === 0 ? (
                                <button
                                  type="button"
                                  onClick={() => handleOpenBooking(stylist.name, hour)}
                                  className="w-full h-full min-h-[76px] rounded-xl border border-dashed border-slate-200 dark:border-slate-800 hover:border-teal-400 dark:hover:border-teal-600 bg-slate-50/40 dark:bg-slate-900/20 hover:bg-teal-50/40 dark:hover:bg-teal-950/20 text-slate-400 hover:text-teal-600 text-xs font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer"
                                  title={`Book ${stylist.name} at ${hour}:00`}
                                >
                                  <Plus className="w-3.5 h-3.5" />
                                  <span>+ Book Slot ({String(hour).padStart(2, '0')}:00)</span>
                                </button>
                              ) : (
                                cellAppts.map(appt => (
                                  <div
                                    key={appt._id}
                                    onClick={() => setSelectedAppointment(appt)}
                                    className={`p-3 rounded-xl border text-left cursor-pointer transition shadow-2xs hover:shadow-xs hover:scale-[1.008] ${getEventCardStyles(appt.status)}`}
                                  >
                                    {/* Row 1: Client Name & Time Badge */}
                                    <div className="flex items-center justify-between gap-2">
                                      <span className="font-bold text-xs text-slate-900 dark:text-white truncate">
                                        {appt.clientName}
                                      </span>
                                      <span className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded bg-white/80 dark:bg-slate-900/80 border border-slate-200/60 dark:border-slate-700/60 text-slate-700 dark:text-slate-300 shrink-0">
                                        {formatTimeDisplay(appt.scheduledTime)}
                                      </span>
                                    </div>

                                    {/* Row 2: Service & Client Phone */}
                                    <div className="mt-1 flex items-center justify-between text-[11px] gap-2">
                                      <span className="truncate font-medium text-slate-600 dark:text-slate-300">
                                        {appt.serviceName}
                                      </span>
                                      <span className="text-[10px] font-mono text-slate-400 shrink-0">
                                        {appt.clientPhone}
                                      </span>
                                    </div>

                                    {/* Row 3: Assigned Chair & Status Dot Badge */}
                                    <div className="mt-2 pt-1.5 border-t border-slate-200/60 dark:border-slate-800 flex items-center justify-between text-[10.5px]">
                                      <span className="text-slate-500 font-medium truncate flex items-center gap-1">
                                        <Armchair className="w-3 h-3 text-teal-600 dark:text-teal-400" />
                                        <span>{appt.chairNumber || 'Floating Chair'}</span>
                                      </span>
                                      <div className="flex items-center gap-1.5 shrink-0">
                                        <span className={`w-1.5 h-1.5 rounded-full ${getStatusDotColor(appt.status)}`} />
                                        <span className="font-semibold capitalize text-slate-700 dark:text-slate-300 text-[10px]">
                                          {appt.status.replace('_', ' ')}
                                        </span>
                                      </div>
                                    </div>
                                  </div>
                                ))
                              )}
                            </div>
                          );
                        })}
                      </div>
                    );
                  }

                  // Perspective: Station / Chair Columns
                  return (
                    <div
                      key={hour}
                      className="min-h-[110px] items-stretch group hover:bg-slate-50/30 dark:hover:bg-slate-900/10 transition grid"
                      style={{
                        gridTemplateColumns: `90px repeat(${displayedStations.length}, minmax(260px, 1fr))`
                      }}
                    >
                      {/* Column 1: Time Label */}
                      <div className="p-3 border-r border-slate-200/80 dark:border-slate-800 bg-slate-50/40 dark:bg-slate-900/20 text-right select-none flex items-start justify-end">
                        <span className="text-[11px] font-mono font-bold text-slate-400">
                          {String(hour).padStart(2, '0')}:00
                        </span>
                      </div>

                      {/* Station Columns */}
                      {displayedStations.map(station => {
                        const cellAppts = filteredAppointments.filter(appt => {
                          try {
                            const apptDate = new Date(appt.scheduledTime);
                            const apptIso = apptDate.toISOString().split('T')[0];
                            return (
                              apptIso === selectedDayIso &&
                              apptDate.getHours() === hour &&
                              appt.chairNumber === station.id
                            );
                          } catch {
                            return false;
                          }
                        });

                        return (
                          <div
                            key={station.id}
                            className="p-2 border-r border-slate-200/80 dark:border-slate-800 last:border-r-0 flex flex-col justify-center gap-2"
                          >
                            {cellAppts.length === 0 ? (
                              <button
                                type="button"
                                onClick={() => handleOpenBooking(station.id, hour)}
                                className="w-full h-full min-h-[76px] rounded-xl border border-dashed border-slate-200 dark:border-slate-800 hover:border-teal-400 dark:hover:border-teal-600 bg-slate-50/40 dark:bg-slate-900/20 hover:bg-teal-50/40 dark:hover:bg-teal-950/20 text-slate-400 hover:text-teal-600 text-xs font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer"
                                title={`Book ${station.name} at ${hour}:00`}
                              >
                                <Plus className="w-3.5 h-3.5" />
                                <span>+ Book Slot ({String(hour).padStart(2, '0')}:00)</span>
                              </button>
                            ) : (
                              cellAppts.map(appt => (
                                <div
                                  key={appt._id}
                                  onClick={() => setSelectedAppointment(appt)}
                                  className={`p-3 rounded-xl border text-left cursor-pointer transition shadow-2xs hover:shadow-xs hover:scale-[1.008] ${getEventCardStyles(appt.status)}`}
                                >
                                  {/* Row 1: Client Name & Time Badge */}
                                  <div className="flex items-center justify-between gap-2">
                                    <span className="font-bold text-xs text-slate-900 dark:text-white truncate">
                                      {appt.clientName}
                                    </span>
                                    <span className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded bg-white/80 dark:bg-slate-900/80 border border-slate-200/60 dark:border-slate-700/60 text-slate-700 dark:text-slate-300 shrink-0">
                                      {formatTimeDisplay(appt.scheduledTime)}
                                    </span>
                                  </div>

                                  {/* Row 2: Service & Client Phone */}
                                  <div className="mt-1 flex items-center justify-between text-[11px] gap-2">
                                    <span className="truncate font-medium text-slate-600 dark:text-slate-300">
                                      {appt.serviceName}
                                    </span>
                                    <span className="text-[10px] font-mono text-slate-400 shrink-0">
                                      {appt.clientPhone}
                                    </span>
                                  </div>

                                  {/* Row 3: Stylist & Status Dot Badge */}
                                  <div className="mt-2 pt-1.5 border-t border-slate-200/60 dark:border-slate-800 flex items-center justify-between text-[10.5px]">
                                    <span className="text-slate-500 font-medium truncate flex items-center gap-1">
                                      <User className="w-3 h-3 text-teal-600 dark:text-teal-400" />
                                      <span>{appt.stylistName || 'Any Available'}</span>
                                    </span>
                                    <div className="flex items-center gap-1.5 shrink-0">
                                      <span className={`w-1.5 h-1.5 rounded-full ${getStatusDotColor(appt.status)}`} />
                                      <span className="font-semibold capitalize text-slate-700 dark:text-slate-300 text-[10px]">
                                        {appt.status.replace('_', ' ')}
                                      </span>
                                    </div>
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
          )}

          {/* ========================================================================= */}
          {/* SCALE 2: WEEK VIEW (7-Day Overview)                                       */}
          {/* ========================================================================= */}
          {calendarScale === 'week' && (
            <div className="p-4 space-y-4">
              <div className="grid grid-cols-7 gap-2">
                {weekDays.map((dayDate, idx) => {
                  const dayIso = dayDate.toISOString().split('T')[0];
                  const isToday = dayIso === new Date().toISOString().split('T')[0];
                  const dayAppts = filteredAppointments.filter(a => {
                    const aIso = new Date(a.scheduledTime).toISOString().split('T')[0];
                    return aIso === dayIso;
                  });

                  return (
                    <div
                      key={idx}
                      className={`rounded-2xl p-3 border transition flex flex-col min-h-[320px] ${
                        isToday
                          ? 'bg-teal-50/40 dark:bg-teal-950/20 border-teal-300 dark:border-teal-800'
                          : 'bg-slate-50/50 dark:bg-slate-900/30 border-slate-200/80 dark:border-slate-800'
                      }`}
                    >
                      <div className="pb-2 mb-2 border-b border-slate-200/60 dark:border-slate-800 flex items-center justify-between">
                        <div>
                          <span className="text-[11px] font-bold text-slate-500 uppercase block">
                            {dayDate.toLocaleDateString('en-US', { weekday: 'short' })}
                          </span>
                          <span className="text-sm font-black text-slate-900 dark:text-white">
                            {dayDate.getDate()}
                          </span>
                        </div>
                        <span className="text-[9.5px] font-bold px-1.5 py-0.5 rounded-full bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                          {dayAppts.length}
                        </span>
                      </div>

                      <div className="space-y-1.5 flex-1 overflow-y-auto max-h-[380px] scrollbar-none">
                        {dayAppts.length === 0 ? (
                          <div className="text-center py-8 text-[11px] text-slate-400">
                            No slots booked
                          </div>
                        ) : (
                          dayAppts.map(a => (
                            <div
                              key={a._id}
                              onClick={() => setSelectedAppointment(a)}
                              className={`p-2 rounded-xl border text-left cursor-pointer transition text-xs ${getEventCardStyles(a.status)}`}
                            >
                              <div className="flex items-center justify-between font-bold text-[11px]">
                                <span className="truncate">{a.clientName}</span>
                                <span className="text-[10px] font-mono">{formatTimeDisplay(a.scheduledTime)}</span>
                              </div>
                              <div className="text-[10px] text-slate-500 truncate mt-0.5">
                                {a.serviceName}
                              </div>
                              <div className="text-[9.5px] text-teal-600 dark:text-teal-400 font-semibold mt-1 flex items-center justify-between">
                                <span>{a.stylistName}</span>
                                <span>{a.chairNumber}</span>
                              </div>
                            </div>
                          ))
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* ========================================================================= */}
          {/* SCALE 3: MONTH VIEW (Summary Overview)                                    */}
          {/* ========================================================================= */}
          {calendarScale === 'month' && (
            <div className="p-6 text-center space-y-4">
              <div className="max-w-md mx-auto p-6 rounded-2xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                <CalendarDays className="w-10 h-10 text-teal-600 mx-auto mb-2" />
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Monthly Schedule Pulse: {monthHeadingLabel}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  Total of {filteredAppointments.length} bookings scheduled across all styling stations and team members.
                </p>
                <div className="mt-4 flex items-center justify-center gap-2">
                  <button
                    type="button"
                    onClick={() => setCalendarScale('day')}
                    className="px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-bold text-xs transition cursor-pointer shadow-xs"
                  >
                    Switch to Day Matrix View
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ── WORKSPACE VIEW 2: TABLE VIEW ── */}
      {viewMode === 'table' && (
        <div className="bg-white dark:bg-[#0f172a] rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-2xs overflow-hidden space-y-3 p-4">
          {/* Search & Filters */}
          <div className="flex flex-wrap items-center justify-between gap-2.5 pb-2 border-b border-slate-100 dark:border-slate-800/80">
            <div className="relative flex-1 sm:w-64 min-w-[160px]">
              <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                placeholder="Search client name/phone..."
                value={searchTerm}
                onChange={e => setSearchTerm(e.target.value)}
                className="w-full pl-8 pr-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none"
              />
            </div>

            <div className="flex items-center gap-2">
              <input
                type="date"
                value={selectedDateFilter}
                onChange={e => setSelectedDateFilter(e.target.value)}
                className="px-2.5 py-1.5 text-xs bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-slate-900 dark:text-white focus:outline-none font-mono"
              />

              <select
                value={statusFilter}
                onChange={e => setStatusFilter(e.target.value)}
                className="px-2.5 py-1.5 text-xs bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-slate-900 dark:text-white focus:outline-none"
              >
                <option value="all">All Status</option>
                <option value="in_chair">In Chair</option>
                <option value="confirmed">Confirmed</option>
                <option value="completed">Completed</option>
                <option value="cancelled">Cancelled</option>
              </select>
            </div>
          </div>

          {/* Table */}
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-slate-100 dark:border-slate-800 text-[10.5px] uppercase tracking-wider text-slate-400 font-bold bg-slate-50/50 dark:bg-slate-900/40">
                  <th className="py-3 px-4">CLIENT</th>
                  <th className="py-3 px-4">DATE & TIME</th>
                  <th className="py-3 px-4">STYLIST</th>
                  <th className="py-3 px-4">CHAIR / STATION</th>
                  <th className="py-3 px-4">SERVICE</th>
                  <th className="py-3 px-4">PRICE</th>
                  <th className="py-3 px-4">STATUS</th>
                  <th className="py-3 px-4 text-right">ACTIONS</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
                {filteredAppointments.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-12 text-center text-slate-400">
                      No salon appointments match your criteria.
                    </td>
                  </tr>
                ) : (
                  filteredAppointments.map(appt => (
                    <tr
                      key={appt._id}
                      className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition cursor-pointer"
                      onClick={() => setSelectedAppointment(appt)}
                    >
                      <td className="py-3 px-4">
                        <div className="font-bold text-slate-900 dark:text-white">{appt.clientName}</div>
                        <div className="text-[10.5px] text-slate-400 font-mono">{appt.clientPhone}</div>
                      </td>
                      <td className="py-3 px-4">
                        <span className="font-mono text-slate-700 dark:text-slate-300 font-semibold">
                          {formatTimeDisplay(appt.scheduledTime)}
                        </span>
                        <div className="text-[10px] text-slate-400">
                          {new Date(appt.scheduledTime).toLocaleDateString()}
                        </div>
                      </td>
                      <td className="py-3 px-4 font-semibold text-slate-800 dark:text-slate-200">
                        {appt.stylistName || 'Any Available'}
                      </td>
                      <td className="py-3 px-4">
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200/60 dark:border-slate-700/60">
                          {appt.chairNumber || 'First Free Chair'}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-slate-700 dark:text-slate-300">
                        {appt.serviceName}
                      </td>
                      <td className="py-3 px-4 font-mono font-bold text-slate-900 dark:text-white">
                        ₹{appt.price}
                      </td>
                      <td className="py-3 px-4">
                        <span
                          className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-bold capitalize ${
                            appt.status === 'completed'
                              ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                              : appt.status === 'in_chair'
                              ? 'bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300'
                              : 'bg-teal-50 text-teal-700 dark:bg-teal-950/60 dark:text-teal-300'
                          }`}
                        >
                          <span className={`w-1.5 h-1.5 rounded-full ${getStatusDotColor(appt.status)}`} />
                          {appt.status.replace('_', ' ')}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right">
                        <div className="flex items-center justify-end gap-1" onClick={e => e.stopPropagation()}>
                          {onNavigateToChats && (
                            <button
                              type="button"
                              onClick={() => onNavigateToChats(appt.clientPhone)}
                              className="p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 hover:text-emerald-600 transition"
                              title="Message via WhatsApp"
                            >
                              <MessageSquare className="w-3.5 h-3.5" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => setSelectedAppointment(appt)}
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
        </div>
      )}

      {/* ── MODAL 1: NEW SALON APPOINTMENT (Supports Floating Chairs & Stylist Priority) ── */}
      {isBookingModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in duration-200">
          <div className="w-full max-w-lg rounded-3xl bg-white dark:bg-[#0f172a] border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-teal-50 dark:bg-teal-950/60 text-teal-600 dark:text-teal-400 flex items-center justify-center font-bold">
                  <Scissors className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                    New Salon Appointment
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    Book client with preferred stylist & flexible station
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsBookingModalOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 transition"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveBooking} className="p-4 space-y-3.5 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-[11px] font-bold text-slate-700 dark:text-slate-300 block mb-1">
                    Client Name *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Priya Sharma"
                    value={bookingForm.clientName}
                    onChange={e => setBookingForm({ ...bookingForm, clientName: e.target.value })}
                    className="w-full px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs focus:outline-none focus:ring-1 focus:ring-teal-500"
                  />
                </div>

                <div>
                  <label className="text-[11px] font-bold text-slate-700 dark:text-slate-300 block mb-1">
                    WhatsApp Phone *
                  </label>
                  <input
                    type="tel"
                    required
                    placeholder="+91 "
                    value={bookingForm.clientPhone}
                    onChange={e => setBookingForm({ ...bookingForm, clientPhone: e.target.value })}
                    className="w-full px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs focus:outline-none focus:ring-1 focus:ring-teal-500 font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="text-[11px] font-bold text-slate-700 dark:text-slate-300 block mb-1">
                  Treatment / Service
                </label>
                <select
                  value={bookingForm.serviceId}
                  onChange={e => {
                    const srv = COMMON_SALON_SERVICES.find(s => s.id === e.target.value);
                    if (srv) {
                      setBookingForm({
                        ...bookingForm,
                        serviceId: srv.id,
                        serviceName: srv.name,
                        price: srv.price,
                        durationMinutes: srv.duration
                      });
                    }
                  }}
                  className="w-full px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs focus:outline-none"
                >
                  {COMMON_SALON_SERVICES.map(s => (
                    <option key={s.id} value={s.id}>
                      {s.name} (₹{s.price} • {s.duration} mins)
                    </option>
                  ))}
                </select>
              </div>

              {/* Stylist & Flexible Chair Dropdowns */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-[11px] font-bold text-slate-700 dark:text-slate-300 block mb-1">
                    Assigned Stylist
                  </label>
                  <select
                    value={bookingForm.stylistName}
                    onChange={e => setBookingForm({ ...bookingForm, stylistName: e.target.value })}
                    className="w-full px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs focus:outline-none cursor-pointer"
                  >
                    <option value="Any Available Stylist (First Free)">Any Available Stylist (First Free)</option>
                    <option value="Rahul M.">Rahul M. (Senior Stylist • Hair & Precision)</option>
                    <option value="Simran K.">Simran K. (Color Specialist • French Balayage)</option>
                    <option value="Arjun P.">Arjun P. (Stylist & Grooming • Men)</option>
                    <option value="Meera T.">Meera T. (Blowout Artist • Keratin & Smoothing)</option>
                    <option value="Priya N.">Priya N. (Skin Aesthetician • Facials & Glow)</option>
                    <option value="Ananya S.">Ananya S. (Nail Artist • Gel & Manicure)</option>
                  </select>
                </div>

                <div>
                  <label className="text-[11px] font-bold text-slate-700 dark:text-slate-300 block mb-1">
                    Station / Chair
                  </label>
                  <select
                    value={bookingForm.chairNumber}
                    onChange={e => setBookingForm({ ...bookingForm, chairNumber: e.target.value })}
                    className="w-full px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs focus:outline-none cursor-pointer"
                  >
                    {SALON_CHAIR_CHOICES.map(c => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="text-[11px] font-bold text-slate-700 dark:text-slate-300 block mb-1">
                    Date
                  </label>
                  <input
                    type="date"
                    required
                    value={bookingForm.date}
                    onChange={e => setBookingForm({ ...bookingForm, date: e.target.value })}
                    className="w-full px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs focus:outline-none"
                  />
                </div>

                <div>
                  <label className="text-[11px] font-bold text-slate-700 dark:text-slate-300 block mb-1">
                    Time Slot
                  </label>
                  <input
                    type="time"
                    required
                    value={bookingForm.timeStr}
                    onChange={e => setBookingForm({ ...bookingForm, timeStr: e.target.value })}
                    className="w-full px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs focus:outline-none font-mono"
                  />
                </div>

                <div>
                  <label className="text-[11px] font-bold text-slate-700 dark:text-slate-300 block mb-1">
                    Duration (Mins)
                  </label>
                  <input
                    type="number"
                    value={bookingForm.durationMinutes}
                    onChange={e => setBookingForm({ ...bookingForm, durationMinutes: Number(e.target.value) })}
                    className="w-full px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs focus:outline-none font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="text-[11px] font-bold text-slate-700 dark:text-slate-300 block mb-1">
                  Styling Notes / Client Preference
                </label>
                <textarea
                  rows={2}
                  placeholder="e.g. Scalp sensitivity, beverage preference, hair wash..."
                  value={bookingForm.notes}
                  onChange={e => setBookingForm({ ...bookingForm, notes: e.target.value })}
                  className="w-full px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs focus:outline-none"
                />
              </div>

              <div className="pt-2 flex items-center justify-end gap-2 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsBookingModalOpen(false)}
                  className="px-3.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 bg-teal-600 hover:bg-teal-700 text-white rounded-xl text-xs font-bold transition shadow-xs cursor-pointer"
                >
                  Confirm Appointment
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── MODAL 2: APPOINTMENT DETAILS & STATUS DISPATCH ── */}
      {selectedAppointment && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in duration-200">
          <div className="w-full max-w-md rounded-3xl bg-white dark:bg-[#0f172a] border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <div>
                <span className="text-[10px] font-mono font-bold text-teal-600 uppercase">
                  {selectedAppointment.chairNumber || 'First Free Chair'}
                </span>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  {selectedAppointment.clientName}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedAppointment(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 transition"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 space-y-3">
              {/* Stylist Hand-off & Assignment Box (Resolves Any Available Stylist attribution for commission & history) */}
              <div
                className={`p-3 rounded-2xl border space-y-2 text-xs ${
                  selectedAppointment.stylistName?.toLowerCase().includes('any') ||
                  !selectedAppointment.stylistName
                    ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-300 dark:border-amber-800'
                    : 'bg-slate-50 dark:bg-slate-900/60 border-slate-200 dark:border-slate-800'
                }`}
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5 font-bold">
                    <UserCheck
                      className={`w-4 h-4 ${
                        selectedAppointment.stylistName?.toLowerCase().includes('any') ||
                        !selectedAppointment.stylistName
                          ? 'text-amber-600 dark:text-amber-400'
                          : 'text-teal-600 dark:text-teal-400'
                      }`}
                    />
                    <span
                      className={
                        selectedAppointment.stylistName?.toLowerCase().includes('any') ||
                        !selectedAppointment.stylistName
                          ? 'text-amber-900 dark:text-amber-200 font-bold'
                          : 'text-slate-900 dark:text-white'
                      }
                    >
                      {selectedAppointment.stylistName?.toLowerCase().includes('any') ||
                      !selectedAppointment.stylistName
                        ? '⚡ Assign Performing Stylist (Walk-in)'
                        : 'Stylist & Station Hand-off'}
                    </span>
                  </div>
                  {(selectedAppointment.stylistName?.toLowerCase().includes('any') ||
                    !selectedAppointment.stylistName) && (
                    <span className="px-2 py-0.5 rounded-full text-[9.5px] font-bold bg-amber-200 dark:bg-amber-900 text-amber-900 dark:text-amber-100">
                      Required for Commission
                    </span>
                  )}
                </div>

                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  {selectedAppointment.stylistName?.toLowerCase().includes('any') ||
                  !selectedAppointment.stylistName
                    ? 'Client booked with Any Available. Select the stylist who performed this cut to record their commission & visit history:'
                    : 'Change assigned stylist or chair for this appointment:'}
                </p>

                <div className="grid grid-cols-2 gap-2 pt-1">
                  <div>
                    <label className="text-[10px] font-bold text-slate-600 dark:text-slate-400 block mb-0.5">
                      Performing Stylist
                    </label>
                    <select
                      value={assignStylistVal}
                      onChange={e => setAssignStylistVal(e.target.value)}
                      className="w-full px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold focus:outline-none cursor-pointer"
                    >
                      <option value="">-- Choose Stylist --</option>
                      <option value="Rahul M.">Rahul M. (Senior Stylist • Haircuts)</option>
                      <option value="Simran K.">Simran K. (Color Specialist • Balayage)</option>
                      <option value="Arjun P.">Arjun P. (Stylist & Grooming • Men)</option>
                      <option value="Meera T.">Meera T. (Blowout Artist • Keratin)</option>
                      <option value="Priya N.">Priya N. (Skin Aesthetician • Facials)</option>
                      <option value="Ananya S.">Ananya S. (Nail Artist • Manicure)</option>
                    </select>
                  </div>

                  <div>
                    <label className="text-[10px] font-bold text-slate-600 dark:text-slate-400 block mb-0.5">
                      Assigned Chair
                    </label>
                    <select
                      value={assignChairVal}
                      onChange={e => setAssignChairVal(e.target.value)}
                      className="w-full px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold focus:outline-none cursor-pointer"
                    >
                      {SALON_CHAIR_CHOICES.map(c => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {assignStylistVal &&
                  assignStylistVal !== selectedAppointment.stylistName && (
                    <button
                      type="button"
                      onClick={() =>
                        handleReassignStylist(
                          selectedAppointment._id,
                          assignStylistVal,
                          assignChairVal
                        )
                      }
                      className="w-full mt-1.5 py-1.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-bold text-xs flex items-center justify-center gap-1.5 transition shadow-2xs cursor-pointer"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>
                        Assign to {assignStylistVal} (Move to Stylist Column & Credit)
                      </span>
                    </button>
                  )}
              </div>

              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900/50 border border-slate-100 dark:border-slate-800 space-y-2 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-slate-500 font-medium">Service</span>
                  <span className="font-bold text-slate-900 dark:text-white">{selectedAppointment.serviceName}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-500 font-medium">Stylist</span>
                  <span className="font-bold text-slate-900 dark:text-white">{selectedAppointment.stylistName || 'Any Available'}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-500 font-medium">Station / Chair</span>
                  <span className="font-bold text-slate-900 dark:text-white">{selectedAppointment.chairNumber || 'First Free Chair'}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-500 font-medium">Scheduled Time</span>
                  <span className="font-mono font-bold text-slate-900 dark:text-white">
                    {formatTimeDisplay(selectedAppointment.scheduledTime)} ({selectedAppointment.durationMinutes} mins)
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-500 font-medium">Service Fee</span>
                  <span className="font-mono font-bold text-slate-900 dark:text-white">₹{selectedAppointment.price}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-500 font-medium">Client Phone</span>
                  <span className="font-mono font-bold text-slate-700 dark:text-slate-300">{selectedAppointment.clientPhone}</span>
                </div>
                {selectedAppointment.notes && (
                  <div className="pt-2 border-t border-slate-200/60 dark:border-slate-800">
                    <span className="text-[10px] text-slate-400 block">Notes / Formula</span>
                    <p className="text-slate-700 dark:text-slate-300 text-[11px] mt-0.5">"{selectedAppointment.notes}"</p>
                  </div>
                )}
              </div>

              {/* Status Action Buttons */}
              <div className="space-y-2">
                <span className="text-[10.5px] font-bold text-slate-400 uppercase tracking-wider block">
                  Update Appointment State
                </span>
                <div className="grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => handleUpdateStatus(selectedAppointment._id, 'confirmed')}
                    className={`py-1.5 rounded-xl text-xs font-bold border transition ${
                      selectedAppointment.status === 'confirmed'
                        ? 'bg-teal-600 text-white border-teal-600'
                        : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100'
                    }`}
                  >
                    Confirmed
                  </button>

                  <button
                    type="button"
                    onClick={() => handleUpdateStatus(selectedAppointment._id, 'in_chair')}
                    className={`py-1.5 rounded-xl text-xs font-bold border transition ${
                      selectedAppointment.status === 'in_chair'
                        ? 'bg-amber-500 text-white border-amber-500'
                        : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100'
                    }`}
                  >
                    In Chair
                  </button>

                  <button
                    type="button"
                    onClick={() => handleUpdateStatus(selectedAppointment._id, 'completed')}
                    className={`py-1.5 rounded-xl text-xs font-bold border transition ${
                      selectedAppointment.status === 'completed'
                        ? 'bg-emerald-600 text-white border-emerald-600'
                        : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100'
                    }`}
                  >
                    Completed
                  </button>
                </div>
              </div>

              {/* WhatsApp Trigger */}
              <div className="pt-2 flex items-center justify-between border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => {
                    onNavigateToChats?.(selectedAppointment.clientPhone);
                    setSelectedAppointment(null);
                  }}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 text-xs font-bold transition"
                >
                  <MessageSquare className="w-3.5 h-3.5" />
                  <span>Open WhatsApp</span>
                </button>

                <button
                  type="button"
                  onClick={() => setSelectedAppointment(null)}
                  className="px-3.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-400 hover:bg-slate-100 transition"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default SalonScheduleView;
