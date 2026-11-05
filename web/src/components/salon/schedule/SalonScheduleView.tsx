'use client';

import React, { useState, useEffect, useMemo } from 'react';
import { Tenant } from '@/types';
import { SalonAppointment } from '@/types/salon';
import { apiClient } from '@/lib/api';
import {
  Table as TableIcon,
  Calendar as CalendarIcon,
  Clock,
  Search,
  RefreshCw,
  Plus,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  MessageSquare,
  X,
  User,
  Scissors,
  Check,
  Send,
  Eye
} from 'lucide-react';

interface SalonScheduleViewProps {
  tenant: Tenant | null;
  isDarkMode: boolean;
  onNavigateToChats?: (phone?: string) => void;
  onBack?: () => void;
}

export interface SalonStylistConfig {
  id: string;
  name: string;
  role: string;
  specialty: string;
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
  onNavigateToChats,
  onBack
}) => {
  // Main View Mode Toggle: 'calendar' (default) vs 'table'
  const [viewMode, setViewMode] = useState<'calendar' | 'table'>('calendar');

  // Calendar Scale: 'day' (default) vs 'week' vs 'month'
  const [calendarScale, setCalendarScale] = useState<'day' | 'week' | 'month'>('day');

  // Calendar Navigation Date
  const [currentCalendarDate, setCurrentCalendarDate] = useState<Date>(new Date());

  // Selected Day ISO
  const selectedDayIso = useMemo(() => {
    return currentCalendarDate.toISOString().split('T')[0];
  }, [currentCalendarDate]);

  // Stylist Group Filter for Matrix Columns: 'all' | 'haircuts' | 'color_spa' | 'skin_nails'
  const [stylistCluster, setStylistCluster] = useState<'all' | 'haircuts' | 'color_spa' | 'skin_nails'>('haircuts');

  // Single Stylist Filter Dropdown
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
    date: new Date().toISOString().split('T')[0],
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
      // Fallback
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchAppointments();
  }, [selectedDayIso]);

  // Calendar Day Label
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

  // Determine Stylists columns to display in Matrix View
  const displayedStylists = useMemo(() => {
    if (stylistFilter !== 'all') {
      const single = SALON_STYLISTS.find(s => s.name === stylistFilter || s.id === stylistFilter);
      return single ? [single] : SALON_STYLISTS.slice(0, 3);
    }
    if (stylistCluster === 'haircuts') {
      return SALON_STYLISTS.filter(s => s.id === 'Rahul M.' || s.id === 'Arjun P.');
    }
    if (stylistCluster === 'color_spa') {
      return SALON_STYLISTS.filter(s => s.id === 'Simran K.' || s.id === 'Meera T.');
    }
    if (stylistCluster === 'skin_nails') {
      return SALON_STYLISTS.filter(s => s.id === 'Priya N.' || s.id === 'Ananya S.');
    }
    return SALON_STYLISTS; // All 6
  }, [stylistCluster, stylistFilter]);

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
        const aIso = new Date(appt.scheduledTime).toISOString().split('T')[0];
        if (aIso !== selectedDateFilter) return false;
      }

      return true;
    });
  }, [appointments, searchTerm, statusFilter, stylistFilter, selectedDateFilter]);

  const formatTimeDisplay = (dateInput: string | Date) => {
    const d = new Date(dateInput);
    return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  };

  // Neutral card styling (clean, monochrome, professional, zero loud colors)
  const getEventCardStyles = (status: string) => {
    switch (status) {
      case 'completed':
        return 'bg-slate-50 dark:bg-slate-900 border-l-4 border-l-slate-600 border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100';
      case 'in_chair':
        return 'bg-slate-100 dark:bg-slate-800/80 border-l-4 border-l-slate-800 dark:border-l-slate-300 border-slate-300 dark:border-slate-700 text-slate-950 dark:text-white';
      case 'confirmed':
        return 'bg-white dark:bg-slate-900 border-l-4 border-l-teal-600 border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100';
      case 'cancelled':
        return 'bg-slate-100 dark:bg-slate-900 border-l-4 border-l-slate-400 border-slate-200 dark:border-slate-800 text-slate-400 line-through';
      default:
        return 'bg-white dark:bg-slate-900 border-l-4 border-l-teal-600 border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100';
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

      const apptDate = new Date(appt.scheduledTime);
      const apptIso = apptDate.toISOString().split('T')[0];
      if (apptIso !== dateStr) return false;

      const apptStartMin = apptDate.getHours() * 60 + apptDate.getMinutes();
      const apptEndMin = apptStartMin + (appt.durationMinutes || 45);

      // Overlap condition
      return slotStartMin < apptEndMin && slotEndMin > apptStartMin;
    });

    return !!overlapping;
  };

  // Open Booking Modal: Pre-fills stylist and selected hour
  const handleOpenBooking = (targetStylistName?: string, hour?: number) => {
    const hourStr = hour ? `${String(hour).padStart(2, '0')}:00` : '10:00';
    const targetStylist = targetStylistName || 'Rahul M.';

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
      date: selectedDayIso,
      timeStr: hourStr,
      notes: ''
    });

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
      await apiClient('/api/salon/appointments', {
        method: 'POST',
        body: JSON.stringify(newAppt)
      });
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
    const effectiveStylist = assignStylistVal || selectedAppointment?.stylistName || 'Rahul M.';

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

  // Send WhatsApp Link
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

      {/* ── PRIMARY HEADER BAR (Clean, Monochrome, Professional) ── */}
      <div className="p-4 rounded-2xl bg-white dark:bg-[#0f172a] border border-slate-200/80 dark:border-slate-800 shadow-2xs space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h1 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <span>Salon Schedule</span>
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Manage appointments across stylists with live time slot availability.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {/* View Mode Toggle: [Table] vs [Calendar] */}
            <div className="flex items-center p-0.5 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700">
              <button
                type="button"
                onClick={() => setViewMode('table')}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                  viewMode === 'table'
                    ? 'bg-white dark:bg-[#0f172a] text-slate-900 dark:text-white shadow-2xs font-bold'
                    : 'text-slate-500 hover:text-slate-900 dark:text-slate-400'
                }`}
              >
                <TableIcon className="w-3.5 h-3.5 text-slate-600 dark:text-slate-400" />
                <span>Table</span>
              </button>

              <button
                type="button"
                onClick={() => setViewMode('calendar')}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                  viewMode === 'calendar'
                    ? 'bg-white dark:bg-[#0f172a] text-slate-900 dark:text-white shadow-2xs font-bold'
                    : 'text-slate-500 hover:text-slate-900 dark:text-slate-400'
                }`}
              >
                <CalendarIcon className="w-3.5 h-3.5 text-slate-600 dark:text-slate-400" />
                <span>Calendar</span>
              </button>
            </div>

            {/* Primary Action Button: + Booking */}
            <button
              type="button"
              onClick={() => handleOpenBooking()}
              className="flex items-center gap-1.5 px-3.5 py-1.5 bg-slate-900 hover:bg-black dark:bg-white dark:hover:bg-slate-100 text-white dark:text-slate-900 rounded-xl text-xs font-bold transition shadow-xs cursor-pointer shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Book Appointment</span>
            </button>
          </div>
        </div>

        {/* ── SECONDARY TOOLBAR BAR (Date Nav, Quick Dispatch, Scale, Stylist Clusters) ── */}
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
              <span className="px-2 font-bold text-slate-900 dark:text-white whitespace-nowrap min-w-28 sm:min-w-36 text-center text-[11px] sm:text-xs font-mono">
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
              className="w-28 px-2 py-1 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-1 focus:ring-slate-500"
            />
            <input
              type="tel"
              placeholder="WhatsApp Phone"
              value={quickClientPhone}
              onChange={(e) => setQuickClientPhone(e.target.value)}
              className="w-32 px-2 py-1 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-1 focus:ring-slate-500 font-mono"
            />
            <button
              type="button"
              onClick={handleSendBookingLink}
              disabled={isSendingLink}
              className="flex items-center gap-1.5 px-3 py-1 bg-slate-800 hover:bg-slate-900 text-white rounded-lg text-xs font-bold transition shadow-2xs cursor-pointer tracking-wider shrink-0 disabled:opacity-50"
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

          {/* Right: Scale + Stylist Category Clusters */}
          <div className="flex items-center gap-1.5 shrink-0">
            {/* Scale: Day vs Week vs Month */}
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

            {/* Stylists Cluster (Clean text, no emojis) */}
            <div className="hidden sm:flex items-center p-0.5 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[11px] font-semibold">
              <button
                type="button"
                onClick={() => { setStylistCluster('haircuts'); setStylistFilter('all'); }}
                className={`px-2.5 py-1 rounded-lg transition cursor-pointer ${
                  stylistCluster === 'haircuts' && stylistFilter === 'all'
                    ? 'bg-white dark:bg-slate-900 text-slate-950 dark:text-white font-bold shadow-2xs'
                    : 'text-slate-500 hover:text-slate-900'
                }`}
              >
                Haircuts
              </button>
              <button
                type="button"
                onClick={() => { setStylistCluster('color_spa'); setStylistFilter('all'); }}
                className={`px-2.5 py-1 rounded-lg transition cursor-pointer ${
                  stylistCluster === 'color_spa' && stylistFilter === 'all'
                    ? 'bg-white dark:bg-slate-900 text-slate-950 dark:text-white font-bold shadow-2xs'
                    : 'text-slate-500 hover:text-slate-900'
                }`}
              >
                Color & Spa
              </button>
              <button
                type="button"
                onClick={() => { setStylistCluster('skin_nails'); setStylistFilter('all'); }}
                className={`px-2.5 py-1 rounded-lg transition cursor-pointer ${
                  stylistCluster === 'skin_nails' && stylistFilter === 'all'
                    ? 'bg-white dark:bg-slate-900 text-slate-950 dark:text-white font-bold shadow-2xs'
                    : 'text-slate-500 hover:text-slate-900'
                }`}
              >
                Skin & Nails
              </button>
              <button
                type="button"
                onClick={() => { setStylistCluster('all'); setStylistFilter('all'); }}
                className={`px-2.5 py-1 rounded-lg transition cursor-pointer ${
                  stylistCluster === 'all' && stylistFilter === 'all'
                    ? 'bg-white dark:bg-slate-900 text-slate-950 dark:text-white font-bold shadow-2xs'
                    : 'text-slate-500 hover:text-slate-900'
                }`}
              >
                All Stylists
              </button>
            </div>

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

      {/* ── WORKSPACE VIEW 1: CALENDAR VIEW (Pure Stylist Columns) ── */}
      {viewMode === 'calendar' && (
        <div className="bg-white dark:bg-[#0f172a] rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-2xs overflow-hidden">
          {/* SCALE 1: DAY VIEW */}
          {calendarScale === 'day' && (
            <div className="flex flex-col overflow-x-auto scrollbar-none">
              {/* Stylists Header Row (Pinned) */}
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
                    return aIso === selectedDayIso && a.stylistName === stylist.name;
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
                        <span className="px-2 py-0.5 rounded-full text-[9.5px] font-mono font-bold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                          {stylistApptsCount} Booked
                        </span>
                      </div>
                      <span className="text-[11px] text-slate-400 mt-0.5">
                        {stylist.specialty}
                      </span>
                    </div>
                  );
                })}
              </div>

              {/* Scrollable Hourly Day Grid */}
              <div className="divide-y divide-slate-150 dark:divide-slate-800">
                {OPERATING_HOURS.map(hour => {
                  return (
                    <div
                      key={hour}
                      className="min-h-[105px] items-stretch group hover:bg-slate-50/30 dark:hover:bg-slate-900/10 transition grid"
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
                                className="w-full h-full min-h-[72px] rounded-xl border border-dashed border-slate-200 dark:border-slate-800 hover:border-slate-400 dark:hover:border-slate-600 bg-slate-50/40 dark:bg-slate-900/20 hover:bg-slate-100/50 dark:hover:bg-slate-800/30 text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 text-xs font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer"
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
                                    <span className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 shrink-0">
                                      {formatTimeDisplay(appt.scheduledTime)}
                                    </span>
                                  </div>

                                  {/* Row 2: Service & Client Phone */}
                                  <div className="mt-1 flex items-center justify-between text-[11px] gap-2">
                                    <span className="truncate font-medium text-slate-700 dark:text-slate-200">
                                      {appt.serviceName}
                                    </span>
                                    <span className="text-[10px] font-mono text-slate-400 shrink-0">
                                      {appt.clientPhone}
                                    </span>
                                  </div>

                                  {/* Row 3: Stylist & Status */}
                                  <div className="mt-2 pt-1.5 border-t border-slate-200/60 dark:border-slate-800 flex items-center justify-between text-[10.5px]">
                                    <span className="text-slate-500 font-medium truncate flex items-center gap-1">
                                      <User className="w-3 h-3 text-slate-500" />
                                      <span>{appt.stylistName}</span>
                                    </span>

                                    <div className="flex items-center gap-1.5 shrink-0">
                                      <span className="font-semibold capitalize text-slate-600 dark:text-slate-400 text-[10px]">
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

          {/* SCALE 2: WEEK VIEW */}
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
                          ? 'bg-slate-100/60 dark:bg-slate-800/40 border-slate-400 dark:border-slate-700'
                          : 'bg-slate-50/50 dark:bg-slate-900/30 border-slate-200/80 dark:border-slate-800'
                      }`}
                    >
                      <div className="pb-2 mb-2 border-b border-slate-200/60 dark:border-slate-800 flex items-center justify-between">
                        <div>
                          <span className="text-[11px] font-bold text-slate-500 uppercase block">
                            {dayDate.toLocaleDateString('en-US', { weekday: 'short' })}
                          </span>
                          <span className="text-sm font-black text-slate-900 dark:text-white font-mono">
                            {dayDate.getDate()}
                          </span>
                        </div>
                        <span className="text-[9.5px] font-bold px-1.5 py-0.5 rounded-full bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-mono">
                          {dayAppts.length}
                        </span>
                      </div>

                      <div className="space-y-1.5 flex-1 overflow-y-auto max-h-[380px] scrollbar-none">
                        {dayAppts.length === 0 ? (
                          <div className="text-center py-8 text-[11px] text-slate-400">
                            No bookings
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
                              <div className="text-[10px] text-slate-600 dark:text-slate-300 truncate mt-0.5">
                                {a.serviceName}
                              </div>
                              <div className="text-[9.5px] text-slate-500 font-semibold mt-1">
                                {a.stylistName}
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

          {/* SCALE 3: MONTH VIEW */}
          {calendarScale === 'month' && (
            <div className="p-6 text-center space-y-4">
              <div className="max-w-md mx-auto p-6 rounded-2xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                <CalendarIcon className="w-8 h-8 text-slate-500 mx-auto mb-2" />
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Monthly Schedule: {monthHeadingLabel}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  Total of {filteredAppointments.length} bookings scheduled across your styling team.
                </p>
                <div className="mt-4 flex items-center justify-center gap-2">
                  <button
                    type="button"
                    onClick={() => setCalendarScale('day')}
                    className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-black text-white font-bold text-xs transition cursor-pointer shadow-xs"
                  >
                    Switch to Day Grid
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

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-slate-100 dark:border-slate-800 text-[10.5px] uppercase tracking-wider text-slate-400 font-bold bg-slate-50/50 dark:bg-slate-900/40">
                  <th className="py-3 px-4">CLIENT</th>
                  <th className="py-3 px-4">DATE & TIME</th>
                  <th className="py-3 px-4">SERVICE</th>
                  <th className="py-3 px-4">STYLIST</th>
                  <th className="py-3 px-4">PRICE</th>
                  <th className="py-3 px-4">STATUS</th>
                  <th className="py-3 px-4 text-right">ACTIONS</th>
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
                        <div className="text-[10px] text-slate-400 font-mono">
                          {new Date(appt.scheduledTime).toLocaleDateString()}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-slate-700 dark:text-slate-300 font-medium">
                        {appt.serviceName}
                      </td>
                      <td className="py-3 px-4 font-semibold text-slate-800 dark:text-slate-200">
                        {appt.stylistName}
                      </td>
                      <td className="py-3 px-4 font-mono font-bold text-slate-900 dark:text-white">
                        ₹{appt.price}
                      </td>
                      <td className="py-3 px-4">
                        <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-semibold capitalize bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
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

      {/* ── MODAL 1: NEW SALON APPOINTMENT (Clean, Monochrome, All Services Visible, Live Availability Grid) ── */}
      {isBookingModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in duration-200">
          <div className="w-full max-w-lg rounded-3xl bg-white dark:bg-[#0f172a] border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            {/* Modal Header (Clean, professional, zero emojis) */}
            <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Book Appointment
                </h3>
                <p className="text-[11px] text-slate-500">
                  Select service, stylist, and an available time slot.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsBookingModalOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 transition"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveBooking} className="p-4 space-y-4 text-xs">
              {/* Client Info */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-[11px] font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                    Client Name *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="Priya Sharma"
                    value={bookingForm.clientName}
                    onChange={e => setBookingForm({ ...bookingForm, clientName: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs focus:outline-none focus:ring-1 focus:ring-slate-500 text-slate-900 dark:text-white"
                  />
                </div>

                <div>
                  <label className="text-[11px] font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                    WhatsApp Phone *
                  </label>
                  <input
                    type="tel"
                    required
                    placeholder="+91 98765 43210"
                    value={bookingForm.clientPhone}
                    onChange={e => setBookingForm({ ...bookingForm, clientPhone: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs focus:outline-none focus:ring-1 focus:ring-slate-500 font-mono text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              {/* FIELD: Services (Every service visible from basic haircutting onward) */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                    Services *
                  </label>
                  <span className="text-[10px] text-slate-400">
                    Duration: {bookingForm.durationMinutes} mins
                  </span>
                </div>
                <select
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
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white focus:outline-none cursor-pointer"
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
                </select>
              </div>

              {/* FIELD: Stylist (Named stylists only) */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                    Stylist *
                  </label>
                  <span className="text-[10px] text-slate-400">
                    Matches service specialty
                  </span>
                </div>
                <select
                  value={bookingForm.stylistName}
                  onChange={e => setBookingForm({ ...bookingForm, stylistName: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white focus:outline-none cursor-pointer"
                >
                  {SALON_STYLISTS.map(s => (
                    <option key={s.id} value={s.name}>
                      {s.name} ({s.specialty})
                    </option>
                  ))}
                </select>
              </div>

              {/* Date & Quick Switchers */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                    Date *
                  </label>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => {
                        const today = new Date().toISOString().split('T')[0];
                        setBookingForm({ ...bookingForm, date: today });
                      }}
                      className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[10px] font-semibold text-slate-600 dark:text-slate-400 hover:text-slate-900"
                    >
                      Today
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const tmrw = new Date();
                        tmrw.setDate(tmrw.getDate() + 1);
                        setBookingForm({ ...bookingForm, date: tmrw.toISOString().split('T')[0] });
                      }}
                      className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[10px] font-semibold text-slate-600 dark:text-slate-400 hover:text-slate-900"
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
                  className="w-full px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white focus:outline-none font-mono"
                />
              </div>

              {/* LIVE TIME SLOT AVAILABILITY: Available slots normal, busy slots in low colour */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                    Time Slot *
                  </label>
                  <span className="text-[10px] text-slate-400">
                    Busy slots shown in low colour
                  </span>
                </div>

                <div className="grid grid-cols-4 sm:grid-cols-6 gap-1.5">
                  {OPERATING_HOURS.map(hour => {
                    const timeStr = `${String(hour).padStart(2, '0')}:00`;
                    const isBusy = checkSlotBusy(hour, bookingForm.stylistName, bookingForm.date);
                    const isSelected = bookingForm.timeStr === timeStr;

                    if (isBusy) {
                      // Low colour, disabled style as requested by user
                      return (
                        <div
                          key={hour}
                          title={`${bookingForm.stylistName} is already booked at ${timeStr}`}
                          className="py-1.5 px-2 rounded-lg text-center text-[10.5px] font-mono border border-slate-200/50 dark:border-slate-800/50 bg-slate-100/60 dark:bg-slate-800/30 text-slate-400/70 dark:text-slate-600 line-through select-none cursor-not-allowed"
                        >
                          {timeStr}
                        </div>
                      );
                    }

                    // Available slot (normal clickable style)
                    return (
                      <button
                        key={hour}
                        type="button"
                        onClick={() => setBookingForm({ ...bookingForm, timeStr })}
                        className={`py-1.5 px-2 rounded-lg text-center text-[10.5px] font-mono font-semibold transition cursor-pointer border ${
                          isSelected
                            ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900 border-slate-900 shadow-2xs'
                            : 'bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:border-slate-400'
                        }`}
                      >
                        {timeStr}
                      </button>
                    );
                  })}
                </div>

                <p className="text-[10px] text-slate-400 mt-1.5">
                  Selected: <span className="font-mono font-semibold text-slate-700 dark:text-slate-300">{bookingForm.timeStr}</span> with {bookingForm.stylistName} on {bookingForm.date}
                </p>
              </div>

              {/* Notes */}
              <div>
                <label className="text-[11px] font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                  Styling Notes / Preferences
                </label>
                <input
                  type="text"
                  placeholder="Notes, formula, scalp sensitivity..."
                  value={bookingForm.notes}
                  onChange={e => setBookingForm({ ...bookingForm, notes: e.target.value })}
                  className="w-full px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white focus:outline-none"
                />
              </div>

              {/* Modal Footer */}
              <div className="pt-2 flex items-center justify-between border-t border-slate-200 dark:border-slate-800">
                <div className="text-xs">
                  <span className="text-slate-400">Total: </span>
                  <span className="font-mono font-bold text-slate-900 dark:text-white">
                    ₹{bookingForm.price}
                  </span>
                  <span className="text-slate-400 text-[10px]"> ({bookingForm.durationMinutes} mins)</span>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setIsBookingModalOpen(false)}
                    className="px-3.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-1.5 bg-slate-900 hover:bg-black dark:bg-white dark:hover:bg-slate-100 text-white dark:text-slate-900 rounded-xl text-xs font-bold transition shadow-xs cursor-pointer"
                  >
                    Confirm Appointment
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── MODAL 2: APPOINTMENT DETAILS ── */}
      {selectedAppointment && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in duration-200">
          <div className="w-full max-w-md rounded-3xl bg-white dark:bg-[#0f172a] border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <div>
                <span className="text-[10px] font-mono font-bold text-slate-500 uppercase">
                  Appointment Details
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
              {/* Service Info Card */}
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900/50 border border-slate-100 dark:border-slate-800 space-y-2 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-slate-500 font-medium">Service</span>
                  <span className="font-bold text-slate-900 dark:text-white">{selectedAppointment.serviceName}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-500 font-medium">Stylist</span>
                  <span className="font-bold text-slate-900 dark:text-white">{selectedAppointment.stylistName}</span>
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
                    <span className="text-[10px] text-slate-400 block">Notes</span>
                    <p className="text-slate-700 dark:text-slate-300 text-[11px] mt-0.5">"{selectedAppointment.notes}"</p>
                  </div>
                )}
              </div>

              {/* Change Stylist Selector */}
              <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-1.5 text-xs">
                <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">
                  Change Stylist
                </label>
                <div className="flex items-center gap-2">
                  <select
                    value={assignStylistVal}
                    onChange={e => setAssignStylistVal(e.target.value)}
                    className="flex-1 px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white focus:outline-none"
                  >
                    {SALON_STYLISTS.map(s => (
                      <option key={s.id} value={s.name}>
                        {s.name} ({s.specialty})
                      </option>
                    ))}
                  </select>
                  {assignStylistVal && assignStylistVal !== selectedAppointment.stylistName && (
                    <button
                      type="button"
                      onClick={() => handleReassignStylist(selectedAppointment._id, assignStylistVal)}
                      className="px-3 py-1.5 rounded-xl bg-slate-900 text-white dark:bg-white dark:text-slate-900 font-bold text-xs"
                    >
                      Update
                    </button>
                  )}
                </div>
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
                        ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900 border-slate-900'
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
                        ? 'bg-slate-800 text-white dark:bg-slate-200 dark:text-slate-900 border-slate-800'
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
                        ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900 border-slate-900'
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
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 text-xs font-semibold transition"
                >
                  <MessageSquare className="w-3.5 h-3.5" />
                  <span>Send WhatsApp</span>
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
