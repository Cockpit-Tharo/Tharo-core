'use client';

import React, { useState, useEffect, useMemo } from 'react';
import { Tenant } from '@/types';
import { SalonAppointment } from '@/types/salon';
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
  ChevronLeft,
  ChevronRight,
  MessageSquare,
  X,
  User,
  Phone,
  Scissors,
  Check,
  Send,
  UserCheck,
  Eye,
  Sparkles,
  Smile,
  Palette,
  HeartHandshake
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
  category: 'Haircut' | 'Color' | 'Grooming' | 'Spa' | 'Facial' | 'Nails' | 'All';
}

export const SALON_STYLISTS: SalonStylistConfig[] = [
  { id: 'Rahul M.', name: 'Rahul M.', role: 'Senior Stylist', specialty: 'Haircuts & Precision', category: 'Haircut' },
  { id: 'Simran K.', name: 'Simran K.', role: 'Color Specialist', specialty: 'Balayage & Hair Color', category: 'Color' },
  { id: 'Arjun P.', name: 'Arjun P.', role: 'Stylist & Grooming', specialty: 'Beard & Men’s Cuts', category: 'Grooming' },
  { id: 'Meera T.', name: 'Meera T.', role: 'Blowout Artist', specialty: 'Keratin & Hair Spa', category: 'Spa' },
  { id: 'Priya N.', name: 'Priya N.', role: 'Skin Aesthetician', specialty: 'Facials & Glow Skin', category: 'Facial' },
  { id: 'Ananya S.', name: 'Ananya S.', role: 'Nail Artist', specialty: 'Gel Polish & Nails', category: 'Nails' },
  { id: 'Any Available Stylist', name: 'Any Available (Queue)', role: 'First Free Stylist', specialty: 'Walk-ins & Flexible', category: 'All' }
];

export interface SalonTreatmentOption {
  id: string;
  name: string;
  category: 'Haircut' | 'Grooming' | 'Color' | 'Spa' | 'Facial' | 'Nails';
  categoryLabel: string;
  price: number;
  durationMinutes: number;
  recommendedStylist: string;
  eligibleStylists: string[];
}

export const SALON_TREATMENTS: SalonTreatmentOption[] = [
  // Haircuts
  {
    id: 'srv_1',
    name: 'Precision Layer Cut & Blow Dry',
    category: 'Haircut',
    categoryLabel: '✂️ Haircuts',
    price: 950,
    durationMinutes: 45,
    recommendedStylist: 'Rahul M.',
    eligibleStylists: ['Rahul M.', 'Arjun P.']
  },
  {
    id: 'srv_2',
    name: 'Classic Scissor Cut & Styling',
    category: 'Haircut',
    categoryLabel: '✂️ Haircuts',
    price: 750,
    durationMinutes: 40,
    recommendedStylist: 'Rahul M.',
    eligibleStylists: ['Rahul M.', 'Arjun P.']
  },
  // Grooming & Beard
  {
    id: 'srv_3',
    name: 'Beard Sculpt & Charcoal Steam',
    category: 'Grooming',
    categoryLabel: '🧔 Beard & Grooming',
    price: 650,
    durationMinutes: 30,
    recommendedStylist: 'Arjun P.',
    eligibleStylists: ['Arjun P.', 'Rahul M.']
  },
  {
    id: 'srv_4',
    name: 'Classic Beard Trim & Shave',
    category: 'Grooming',
    categoryLabel: '🧔 Beard & Grooming',
    price: 450,
    durationMinutes: 25,
    recommendedStylist: 'Arjun P.',
    eligibleStylists: ['Arjun P.', 'Rahul M.']
  },
  // Color & Balayage
  {
    id: 'srv_5',
    name: 'French Balayage & Gloss Toner',
    category: 'Color',
    categoryLabel: '🎨 Hair Color',
    price: 4500,
    durationMinutes: 120,
    recommendedStylist: 'Simran K.',
    eligibleStylists: ['Simran K.', 'Rahul M.']
  },
  {
    id: 'srv_6',
    name: 'Express Root Touch-Up & Color Lock',
    category: 'Color',
    categoryLabel: '🎨 Hair Color',
    price: 1650,
    durationMinutes: 45,
    recommendedStylist: 'Simran K.',
    eligibleStylists: ['Simran K.']
  },
  // Spa & Keratin
  {
    id: 'srv_7',
    name: 'Moroccan Oil Hydrating Hair Spa',
    category: 'Spa',
    categoryLabel: '💆 Hair Spa & Keratin',
    price: 1800,
    durationMinutes: 60,
    recommendedStylist: 'Meera T.',
    eligibleStylists: ['Meera T.', 'Rahul M.']
  },
  {
    id: 'srv_8',
    name: 'Hydra-Gloss Keratin Spa & Smoothing',
    category: 'Spa',
    categoryLabel: '💆 Hair Spa & Keratin',
    price: 3800,
    durationMinutes: 90,
    recommendedStylist: 'Meera T.',
    eligibleStylists: ['Meera T.']
  },
  // Facials & Skin
  {
    id: 'srv_9',
    name: 'Hydra-Oxygen Glow Facial',
    category: 'Facial',
    categoryLabel: '✨ Facial & Skin',
    price: 2800,
    durationMinutes: 75,
    recommendedStylist: 'Priya N.',
    eligibleStylists: ['Priya N.']
  },
  {
    id: 'srv_10',
    name: 'O3+ Vitamin-C Radiance Brightening Peel',
    category: 'Facial',
    categoryLabel: '✨ Facial & Skin',
    price: 2200,
    durationMinutes: 60,
    recommendedStylist: 'Priya N.',
    eligibleStylists: ['Priya N.']
  },
  // Nails & Manicure
  {
    id: 'srv_11',
    name: 'Gel Polish & Russian Manicure',
    category: 'Nails',
    categoryLabel: '💅 Nails & Care',
    price: 1200,
    durationMinutes: 50,
    recommendedStylist: 'Ananya S.',
    eligibleStylists: ['Ananya S.']
  },
  {
    id: 'srv_12',
    name: 'Aroma Spa Pedicure & Reflexology',
    category: 'Nails',
    categoryLabel: '💅 Nails & Care',
    price: 1100,
    durationMinutes: 55,
    recommendedStylist: 'Ananya S.',
    eligibleStylists: ['Ananya S.']
  }
];

export const SERVICE_CATEGORIES = [
  { id: 'Haircut', label: '✂️ Haircuts', desc: 'Layers, trims, fades' },
  { id: 'Grooming', label: '🧔 Beard', desc: 'Razor sculpt & steam' },
  { id: 'Color', label: '🎨 Color', desc: 'Balayage & root touch' },
  { id: 'Spa', label: '💆 Hair Spa', desc: 'Moroccan & keratin' },
  { id: 'Facial', label: '✨ Facials', desc: 'Oxygen glow & peels' },
  { id: 'Nails', label: '💅 Nails', desc: 'Russian gel & pedis' }
];

const OPERATING_HOURS = [8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20];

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

  // Stylist Group Filter for Matrix Columns: 'all' | 'hair' | 'color_spa' | 'skin_nails'
  const [stylistCluster, setStylistCluster] = useState<'all' | 'hair' | 'color_spa' | 'skin_nails'>('hair');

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
        serviceId: 'srv_3',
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
        serviceId: 'srv_5',
        serviceName: 'French Balayage & Gloss Toner',
        stylistId: 'sty_2',
        stylistName: 'Simran K.',
        chairNumber: 'Floor Chair',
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
        serviceId: 'srv_7',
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
        serviceId: 'srv_1',
        serviceName: 'Precision Layer Cut & Blow Dry',
        stylistId: 'sty_1',
        stylistName: 'Rahul M.',
        chairNumber: 'Floor Chair',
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
        serviceId: 'srv_9',
        serviceName: 'Hydra-Oxygen Glow Facial',
        stylistId: 'sty_5',
        stylistName: 'Priya N.',
        chairNumber: 'Floor Chair',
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
        serviceId: 'srv_5',
        serviceName: 'French Balayage & Gloss Toner',
        stylistId: 'sty_2',
        stylistName: 'Simran K.',
        chairNumber: 'Floor Chair',
        scheduledTime: makeDate(15, 30),
        durationMinutes: 120,
        price: 4500,
        status: 'confirmed',
        notes: 'Face-framing highlights.'
      },
      {
        _id: 'appt_8',
        tenantId: 'tharo-demo',
        clientName: 'Dr. Sneha Nair',
        clientPhone: '+91 98450 77889',
        serviceId: 'srv_11',
        serviceName: 'Gel Polish & Russian Manicure',
        stylistId: 'sty_6',
        stylistName: 'Ananya S.',
        chairNumber: 'Floor Chair',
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

  // New Booking State - Categorized, Zero Stations!
  const [bookingCategory, setBookingCategory] = useState<string>('Haircut');
  const [bookingForm, setBookingForm] = useState({
    clientName: '',
    clientPhone: '+91 ',
    serviceId: SALON_TREATMENTS[0].id,
    serviceName: SALON_TREATMENTS[0].name,
    price: SALON_TREATMENTS[0].price,
    durationMinutes: SALON_TREATMENTS[0].durationMinutes,
    stylistName: SALON_TREATMENTS[0].recommendedStylist,
    date: new Date().toISOString().split('T')[0],
    timeStr: '10:00',
    notes: ''
  });

  // Reassignment inside Details Modal
  const [assignStylistVal, setAssignStylistVal] = useState<string>('');

  useEffect(() => {
    if (selectedAppointment) {
      const isUnassigned =
        selectedAppointment.stylistName?.toLowerCase().includes('any') ||
        !selectedAppointment.stylistName;
      setAssignStylistVal(isUnassigned ? '' : selectedAppointment.stylistName);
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
    if (stylistCluster === 'hair') {
      return SALON_STYLISTS.filter(s => s.id === 'Rahul M.' || s.id === 'Arjun P.' || s.id === 'Simran K.');
    }
    if (stylistCluster === 'color_spa') {
      return SALON_STYLISTS.filter(s => s.id === 'Simran K.' || s.id === 'Meera T.' || s.id === 'Rahul M.');
    }
    if (stylistCluster === 'skin_nails') {
      return SALON_STYLISTS.filter(s => s.id === 'Priya N.' || s.id === 'Ananya S.' || s.id === 'Meera T.');
    }
    return SALON_STYLISTS; // All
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

  // Open Booking Modal: Pre-fills stylist and recommended treatment
  const handleOpenBooking = (targetStylistName?: string, hour?: number) => {
    const hourStr = hour ? `${String(hour).padStart(2, '0')}:00` : '10:00';

    let defaultCategory = 'Haircut';
    let defaultTreatment = SALON_TREATMENTS[0];
    let defaultStylist = targetStylistName || 'Rahul M.';

    if (targetStylistName) {
      const matchStylist = SALON_STYLISTS.find(s => s.name === targetStylistName || s.id === targetStylistName);
      if (matchStylist && matchStylist.category !== 'All') {
        defaultCategory = matchStylist.category;
        const matchingTreatment = SALON_TREATMENTS.find(t => t.category === matchStylist.category);
        if (matchingTreatment) {
          defaultTreatment = matchingTreatment;
        }
      }
    }

    setBookingCategory(defaultCategory);
    setBookingForm({
      clientName: '',
      clientPhone: '+91 ',
      serviceId: defaultTreatment.id,
      serviceName: defaultTreatment.name,
      price: defaultTreatment.price,
      durationMinutes: defaultTreatment.durationMinutes,
      stylistName: defaultStylist,
      date: selectedDayIso,
      timeStr: hourStr,
      notes: ''
    });

    setIsBookingModalOpen(true);
  };

  // Save New Booking (No Station input needed!)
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

  // Reassign Stylist (when walk-in was booked with Any Available)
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

    showToast(`Assigned to ${newStylist}! Commission and client history credited.`);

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
    const effectiveStylist =
      assignStylistVal && !assignStylistVal.toLowerCase().includes('any')
        ? assignStylistVal
        : selectedAppointment?._id === apptId
        ? selectedAppointment.stylistName
        : undefined;

    setAppointments(prev =>
      prev.map(a =>
        a._id === apptId
          ? {
              ...a,
              status: newStatus,
              ...(effectiveStylist ? { stylistName: effectiveStylist } : {})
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
              ...(effectiveStylist ? { stylistName: effectiveStylist } : {})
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

  // Current category's treatments in modal
  const modalTreatments = useMemo(() => {
    return SALON_TREATMENTS.filter(t => t.category === bookingCategory);
  }, [bookingCategory]);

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
              Organized directly by stylists and treatments. Zero station confusion.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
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
              <span>+ Book Appointment</span>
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

            {/* Stylists Cluster Pills (Quickly switches view between Hair, Color/Spa, Skin/Nails) */}
            <div className="hidden sm:flex items-center p-0.5 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[11px] font-semibold">
              <button
                type="button"
                onClick={() => { setStylistCluster('hair'); setStylistFilter('all'); }}
                className={`px-2 py-1 rounded-lg transition cursor-pointer ${
                  stylistCluster === 'hair' && stylistFilter === 'all'
                    ? 'bg-white dark:bg-slate-900 text-teal-700 dark:text-teal-300 font-bold shadow-2xs'
                    : 'text-slate-500 hover:text-slate-900'
                }`}
              >
                ✂️ Haircuts
              </button>
              <button
                type="button"
                onClick={() => { setStylistCluster('color_spa'); setStylistFilter('all'); }}
                className={`px-2 py-1 rounded-lg transition cursor-pointer ${
                  stylistCluster === 'color_spa' && stylistFilter === 'all'
                    ? 'bg-white dark:bg-slate-900 text-teal-700 dark:text-teal-300 font-bold shadow-2xs'
                    : 'text-slate-500 hover:text-slate-900'
                }`}
              >
                🎨 Color & Spa
              </button>
              <button
                type="button"
                onClick={() => { setStylistCluster('skin_nails'); setStylistFilter('all'); }}
                className={`px-2 py-1 rounded-lg transition cursor-pointer ${
                  stylistCluster === 'skin_nails' && stylistFilter === 'all'
                    ? 'bg-white dark:bg-slate-900 text-teal-700 dark:text-teal-300 font-bold shadow-2xs'
                    : 'text-slate-500 hover:text-slate-900'
                }`}
              >
                ✨ Skin & Nails
              </button>
              <button
                type="button"
                onClick={() => { setStylistCluster('all'); setStylistFilter('all'); }}
                className={`px-2 py-1 rounded-lg transition cursor-pointer ${
                  stylistCluster === 'all' && stylistFilter === 'all'
                    ? 'bg-white dark:bg-slate-900 text-teal-700 dark:text-teal-300 font-bold shadow-2xs'
                    : 'text-slate-500 hover:text-slate-900'
                }`}
              >
                All Team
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
                                className="w-full h-full min-h-[72px] rounded-xl border border-dashed border-slate-200 dark:border-slate-800 hover:border-teal-400 dark:hover:border-teal-600 bg-slate-50/40 dark:bg-slate-900/20 hover:bg-teal-50/40 dark:hover:bg-teal-950/20 text-slate-400 hover:text-teal-600 text-xs font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer"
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
                                    <span className="truncate font-medium text-slate-700 dark:text-slate-200">
                                      {appt.serviceName}
                                    </span>
                                    <span className="text-[10px] font-mono text-slate-400 shrink-0">
                                      {appt.clientPhone}
                                    </span>
                                  </div>

                                  {/* Row 3: Stylist Attribution / Status */}
                                  <div className="mt-2 pt-1.5 border-t border-slate-200/60 dark:border-slate-800 flex items-center justify-between text-[10.5px]">
                                    {appt.stylistName?.toLowerCase().includes('any') || !appt.stylistName ? (
                                      <span className="text-amber-600 dark:text-amber-400 font-bold flex items-center gap-1 text-[10px]">
                                        <Sparkles className="w-3 h-3" />
                                        <span>Tap to Assign Stylist</span>
                                      </span>
                                    ) : (
                                      <span className="text-slate-500 font-medium truncate flex items-center gap-1">
                                        <User className="w-3 h-3 text-teal-600 dark:text-teal-400" />
                                        <span>{appt.stylistName}</span>
                                      </span>
                                    )}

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
                              <div className="text-[10px] text-slate-600 dark:text-slate-300 truncate mt-0.5">
                                {a.serviceName}
                              </div>
                              <div className="text-[9.5px] text-teal-600 dark:text-teal-400 font-semibold mt-1">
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
                <CalendarDays className="w-10 h-10 text-teal-600 mx-auto mb-2" />
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Monthly Schedule: {monthHeadingLabel}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  Total of {filteredAppointments.length} bookings scheduled with your styling team.
                </p>
                <div className="mt-4 flex items-center justify-center gap-2">
                  <button
                    type="button"
                    onClick={() => setCalendarScale('day')}
                    className="px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-bold text-xs transition cursor-pointer shadow-xs"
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
                        <div className="text-[10px] text-slate-400">
                          {new Date(appt.scheduledTime).toLocaleDateString()}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-slate-700 dark:text-slate-300 font-medium">
                        {appt.serviceName}
                      </td>
                      <td className="py-3 px-4 font-semibold text-slate-800 dark:text-slate-200">
                        {appt.stylistName || 'Any Available'}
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

      {/* ── MODAL 1: NEW SALON APPOINTMENT (Dead Simple: Pick Category -> Service -> Stylist -> Book!) ── */}
      {isBookingModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in duration-200">
          <div className="w-full max-w-lg rounded-3xl bg-white dark:bg-[#0f172a] border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            {/* Modal Header */}
            <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-teal-50 dark:bg-teal-950/60 text-teal-600 dark:text-teal-400 flex items-center justify-center font-bold">
                  <Scissors className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                    Book Salon Appointment
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    Select treatment category, service & stylist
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

            <form onSubmit={handleSaveBooking} className="p-4 space-y-4 text-xs">
              {/* Client Info */}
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
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs focus:outline-none focus:ring-1 focus:ring-teal-500 font-medium"
                  />
                </div>

                <div>
                  <label className="text-[11px] font-bold text-slate-700 dark:text-slate-300 block mb-1">
                    WhatsApp Phone *
                  </label>
                  <input
                    type="tel"
                    required
                    placeholder="+91 98765 43210"
                    value={bookingForm.clientPhone}
                    onChange={e => setBookingForm({ ...bookingForm, clientPhone: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs focus:outline-none focus:ring-1 focus:ring-teal-500 font-mono"
                  />
                </div>
              </div>

              {/* STEP 1: What does the client want? Quick Category Selection */}
              <div className="space-y-1.5">
                <label className="text-[11px] font-bold text-slate-700 dark:text-slate-300 block">
                  1. What does the client want? (Select Category)
                </label>
                <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5">
                  {SERVICE_CATEGORIES.map(cat => {
                    const isSelected = bookingCategory === cat.id;
                    return (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => {
                          setBookingCategory(cat.id);
                          const firstInCat = SALON_TREATMENTS.find(t => t.category === cat.id);
                          if (firstInCat) {
                            setBookingForm({
                              ...bookingForm,
                              serviceId: firstInCat.id,
                              serviceName: firstInCat.name,
                              price: firstInCat.price,
                              durationMinutes: firstInCat.durationMinutes,
                              stylistName: firstInCat.recommendedStylist
                            });
                          }
                        }}
                        className={`py-2 px-1 rounded-xl text-center text-xs font-bold transition cursor-pointer border ${
                          isSelected
                            ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900 border-slate-900 shadow-2xs'
                            : 'bg-slate-50 dark:bg-slate-900 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-800 hover:border-slate-300'
                        }`}
                      >
                        <div className="truncate">{cat.label}</div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* STEP 2: Exact Treatment in this category */}
              <div className="space-y-1">
                <label className="text-[11px] font-bold text-slate-700 dark:text-slate-300 block">
                  2. Select Treatment / Service
                </label>
                <select
                  value={bookingForm.serviceId}
                  onChange={e => {
                    const srv = SALON_TREATMENTS.find(s => s.id === e.target.value);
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
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold focus:outline-none cursor-pointer"
                >
                  {modalTreatments.map(s => (
                    <option key={s.id} value={s.id}>
                      {s.name} • ₹{s.price} ({s.durationMinutes} mins)
                    </option>
                  ))}
                </select>
              </div>

              {/* STEP 3: Assigned Stylist (Smartly pre-selected based on treatment!) */}
              <div className="space-y-1">
                <div className="flex items-center justify-between">
                  <label className="text-[11px] font-bold text-slate-700 dark:text-slate-300">
                    3. Assigned Stylist
                  </label>
                  <span className="text-[10px] text-teal-600 dark:text-teal-400 font-semibold">
                    Auto-suggested for this service
                  </span>
                </div>
                <select
                  value={bookingForm.stylistName}
                  onChange={e => setBookingForm({ ...bookingForm, stylistName: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold focus:outline-none cursor-pointer"
                >
                  <option value="Any Available Stylist (First Free)">
                    ⚡ Any Available Stylist (First Free)
                  </option>
                  {/* Primary Specialist */}
                  {bookingCategory === 'Haircut' && (
                    <>
                      <option value="Rahul M.">Rahul M. (Senior Stylist • Hair & Precision)</option>
                      <option value="Arjun P.">Arjun P. (Stylist & Grooming)</option>
                    </>
                  )}
                  {bookingCategory === 'Grooming' && (
                    <>
                      <option value="Arjun P.">Arjun P. (Specialist • Beard & Shaves)</option>
                      <option value="Rahul M.">Rahul M. (Senior Stylist)</option>
                    </>
                  )}
                  {bookingCategory === 'Color' && (
                    <>
                      <option value="Simran K.">Simran K. (Color Specialist • French Balayage)</option>
                      <option value="Rahul M.">Rahul M. (Senior Stylist)</option>
                    </>
                  )}
                  {bookingCategory === 'Spa' && (
                    <>
                      <option value="Meera T.">Meera T. (Specialist • Keratin & Hair Spa)</option>
                      <option value="Rahul M.">Rahul M. (Senior Stylist)</option>
                    </>
                  )}
                  {bookingCategory === 'Facial' && (
                    <>
                      <option value="Priya N.">Priya N. (Skin Aesthetician • Facials & Glow)</option>
                    </>
                  )}
                  {bookingCategory === 'Nails' && (
                    <>
                      <option value="Ananya S.">Ananya S. (Nail Artist • Russian Gel & Care)</option>
                    </>
                  )}
                  {/* Other stylists fallback */}
                  <option disabled>────────── Other Stylists ──────────</option>
                  <option value="Rahul M.">Rahul M.</option>
                  <option value="Simran K.">Simran K.</option>
                  <option value="Arjun P.">Arjun P.</option>
                  <option value="Meera T.">Meera T.</option>
                  <option value="Priya N.">Priya N.</option>
                  <option value="Ananya S.">Ananya S.</option>
                </select>
              </div>

              {/* Date & Time */}
              <div className="grid grid-cols-2 gap-3">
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
              </div>

              <div>
                <label className="text-[11px] font-bold text-slate-700 dark:text-slate-300 block mb-1">
                  Styling Notes / Preferences
                </label>
                <input
                  type="text"
                  placeholder="e.g. Scalp sensitivity, beverage request, short fade..."
                  value={bookingForm.notes}
                  onChange={e => setBookingForm({ ...bookingForm, notes: e.target.value })}
                  className="w-full px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs focus:outline-none"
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
                    className="px-4 py-1.5 bg-teal-600 hover:bg-teal-700 text-white rounded-xl text-xs font-bold transition shadow-xs cursor-pointer"
                  >
                    Confirm Appointment
                  </button>
                </div>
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
                  Salon Booking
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
              {/* If booked as Any Available, show quick assign selector */}
              {(selectedAppointment.stylistName?.toLowerCase().includes('any') ||
                !selectedAppointment.stylistName) && (
                <div className="p-3 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800 space-y-2 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-amber-900 dark:text-amber-200 flex items-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5 text-amber-600" />
                      <span>Assign Stylist Who Did The Cut</span>
                    </span>
                    <span className="px-1.5 py-0.5 rounded text-[9.5px] font-bold bg-amber-200 dark:bg-amber-900 text-amber-900 dark:text-amber-100">
                      For Commission
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Select the stylist who served this client so their commission & client history are credited:
                  </p>
                  <div className="flex items-center gap-2 pt-1">
                    <select
                      value={assignStylistVal}
                      onChange={e => setAssignStylistVal(e.target.value)}
                      className="flex-1 px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold focus:outline-none"
                    >
                      <option value="">-- Choose Stylist --</option>
                      <option value="Rahul M.">Rahul M. (Haircuts)</option>
                      <option value="Simran K.">Simran K. (Color)</option>
                      <option value="Arjun P.">Arjun P. (Grooming)</option>
                      <option value="Meera T.">Meera T. (Spa)</option>
                      <option value="Priya N.">Priya N. (Facial)</option>
                      <option value="Ananya S.">Ananya S. (Nails)</option>
                    </select>
                    {assignStylistVal && (
                      <button
                        type="button"
                        onClick={() => handleReassignStylist(selectedAppointment._id, assignStylistVal)}
                        className="px-3 py-1.5 rounded-xl bg-teal-600 text-white font-bold text-xs"
                      >
                        Assign
                      </button>
                    )}
                  </div>
                </div>
              )}

              {/* Service Info Card */}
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
