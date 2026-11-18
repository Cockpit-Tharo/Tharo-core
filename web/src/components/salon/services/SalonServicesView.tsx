'use client';

import React, { useState, useEffect } from 'react';
import { Tenant } from '@/types';
import { SalonService, SalonAppointment } from '@/types/salon';
import { apiClient } from '@/lib/api';
import { SalonSplitInspector } from '../shared/SalonSplitInspector';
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
  Search,
  Clock,
  CreditCard,
  Percent,
  CheckCircle2,
  X,
  Edit2,
  Trash2,
  Sparkles,
  ArrowLeft,
  RotateCw,
  Tag,
  Filter,
  Calendar,
  CalendarDays,
  Send,
  Share2,
  UserCheck,
  MessageSquare,
  Check,
  User,
  Phone,
  FileText
} from 'lucide-react';

interface SalonServicesViewProps {
  tenant: Tenant | null;
  isDarkMode: boolean;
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
  onNavigateToSchedule,
  onNavigateToChats,
  onBack
}) => {
  const [services, setServices] = useState<SalonService[]>(INITIAL_DEMO_SERVICES);
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [isModalOpen, setIsModalOpen] = useState<boolean>(false);
  const [editingService, setEditingService] = useState<SalonService | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(false);

  // Direct Booking State
  const [isDirectBookOpen, setIsDirectBookOpen] = useState<boolean>(false);
  const [selectedServiceForBooking, setSelectedServiceForBooking] = useState<SalonService | null>(null);
  const [isBookingSubmitting, setIsBookingSubmitting] = useState<boolean>(false);
  const [toastMessage, setToastMessage] = useState<{
    text: string;
    showScheduleBtn?: boolean;
    phone?: string;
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
    bufferTimeMinutes: 5,
    price: 850,
    costPrice: 80,
    commissionRate: 15,
    isActive: true
  });

  const showToast = (text: string, showScheduleBtn = false, phone?: string) => {
    setToastMessage({ text, showScheduleBtn, phone });
    setTimeout(() => {
      setToastMessage(null);
    }, 6000);
  };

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

  // Live schedule check: is stylist busy at the given hour?
  const checkSlotBusy = (hour: number, stylistName: string, dateStr: string): boolean => {
    const slotStartMin = hour * 60;
    const slotEndMin = slotStartMin + 60;

    return appointments.some(appt => {
      if (appt.status === 'cancelled' || appt.status === 'no_show') return false;
      if (appt.stylistName !== stylistName) return false;

      const apptDate = new Date(appt.scheduledTime);
      const apptDateStr = apptDate.toISOString().split('T')[0];
      if (apptDateStr !== dateStr) return false;

      const apptStartMin = apptDate.getHours() * 60 + apptDate.getMinutes();
      const apptEndMin = apptStartMin + (appt.durationMinutes || 45);

      return slotStartMin < apptEndMin && slotEndMin > apptStartMin;
    });
  };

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
      bufferTimeMinutes: 5,
      price: 850,
      costPrice: 80,
      commissionRate: 15,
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
      bufferTimeMinutes: srv.bufferTimeMinutes ?? 5,
      price: srv.price,
      costPrice: srv.costPrice ?? 0,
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
    const bookingUrl = `${typeof window !== 'undefined' ? window.location.origin : ''}/book/salon?serviceId=${srv._id}&name=${encodeURIComponent(srv.name)}`;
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
      alert('Please enter the client name');
      return;
    }
    if (!directBookForm.clientPhone.trim() || directBookForm.clientPhone.trim() === '+91') {
      alert('Please enter a valid WhatsApp phone number');
      return;
    }

    if (!selectedServiceForBooking) return;

    setIsBookingSubmitting(true);

    try {
      const scheduledDateTime = new Date(`${directBookForm.date}T${directBookForm.timeStr}:00`).toISOString();

      const bookingPayload = {
        tenantId: tenant?.id || 'tharo-demo',
        clientName: directBookForm.clientName.trim(),
        clientPhone: directBookForm.clientPhone.trim(),
        serviceId: selectedServiceForBooking._id,
        serviceName: selectedServiceForBooking.name,
        stylistId: directBookForm.stylistId || directBookForm.stylistName,
        stylistName: directBookForm.stylistName,
        chairNumber: 'Floor Chair',
        scheduledTime: scheduledDateTime,
        durationMinutes: selectedServiceForBooking.durationMinutes,
        price: selectedServiceForBooking.price,
        notes: directBookForm.notes.trim()
      };

      await apiClient('/api/salon/appointments', {
        method: 'POST',
        body: JSON.stringify(bookingPayload)
      });

      const newAppt: SalonAppointment = {
        _id: `appt_${Date.now()}`,
        tenantId: bookingPayload.tenantId,
        clientName: bookingPayload.clientName,
        clientPhone: bookingPayload.clientPhone,
        serviceId: bookingPayload.serviceId,
        serviceName: bookingPayload.serviceName,
        stylistId: bookingPayload.stylistId,
        stylistName: bookingPayload.stylistName,
        chairNumber: bookingPayload.chairNumber,
        scheduledTime: bookingPayload.scheduledTime,
        durationMinutes: bookingPayload.durationMinutes,
        price: bookingPayload.price,
        status: 'confirmed',
        notes: bookingPayload.notes
      };
      setAppointments(prev => [newAppt, ...prev]);

      setIsDirectBookOpen(false);
      showToast(
        `Appointment confirmed for ${directBookForm.clientName} (${selectedServiceForBooking.name})!`,
        true,
        directBookForm.clientPhone
      );
    } catch {
      // In case of network/offline fallback, record in local state and confirm
      const fallbackAppt: SalonAppointment = {
        _id: `appt_${Date.now()}`,
        tenantId: tenant?.id || 'tharo-demo',
        clientName: directBookForm.clientName.trim(),
        clientPhone: directBookForm.clientPhone.trim(),
        serviceId: selectedServiceForBooking._id,
        serviceName: selectedServiceForBooking.name,
        stylistId: directBookForm.stylistId || directBookForm.stylistName,
        stylistName: directBookForm.stylistName,
        chairNumber: 'Floor Chair',
        scheduledTime: new Date(`${directBookForm.date}T${directBookForm.timeStr}:00`).toISOString(),
        durationMinutes: selectedServiceForBooking.durationMinutes,
        price: selectedServiceForBooking.price,
        status: 'confirmed',
        notes: directBookForm.notes.trim()
      };
      setAppointments(prev => [fallbackAppt, ...prev]);

      setIsDirectBookOpen(false);
      showToast(
        `Appointment scheduled for ${directBookForm.clientName} (${selectedServiceForBooking.name})!`,
        true,
        directBookForm.clientPhone
      );
    } finally {
      setIsBookingSubmitting(false);
    }
  };

  const handleSaveService = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.name.trim()) return;

    if (editingService) {
      // Update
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
      } catch {
        // Updated in local state
      }
    } else {
      // Create new
      const newSrv: SalonService = {
        _id: `srv_${Date.now()}`,
        tenantId: tenant?.id || 'tharo-demo',
        ...formData
      };
      setServices([newSrv, ...services]);
      try {
        await apiClient('/api/salon/services', {
          method: 'POST',
          body: JSON.stringify(formData)
        });
      } catch {
        // Created in local state
      }
    }
    setIsModalOpen(false);
  };

  const handleDeleteService = async (id: string) => {
    if (confirm('Are you sure you want to remove this service from the catalog?')) {
      setServices(services.filter(s => s._id !== id));
      try {
        await apiClient(`/api/salon/services/${id}`, { method: 'DELETE' });
      } catch {
        // Deleted in local state
      }
    }
  };

  // Filtered Services
  const filteredServices = services.filter(srv => {
    const matchesCat = selectedCategory === 'All' || srv.category === selectedCategory;
    const matchesSearch =
      srv.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      srv.category.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (srv.description && srv.description.toLowerCase().includes(searchQuery.toLowerCase()));
    return matchesCat && matchesSearch;
  });

  const isAnyServicePanelOpen = Boolean((isDirectBookOpen && selectedServiceForBooking) || isModalOpen);
  const servicePanelKey = isModalOpen
    ? `service-form-${editingService?._id || 'new'}`
    : isDirectBookOpen && selectedServiceForBooking
      ? `service-book-${selectedServiceForBooking._id}`
      : null;

  return (
    <div className="space-y-4 animate-in fade-in duration-200 relative">
      {/* ── RICH TOAST NOTIFICATION WITH SCHEDULE & CHATS CTA ── */}
      {toastMessage && (
        <div className="fixed top-5 right-5 z-50 max-w-md p-3.5 rounded-2xl bg-slate-900 text-white text-xs shadow-2xl border border-slate-700/80 flex items-center justify-between gap-3 animate-in fade-in slide-in-from-top-3 duration-200">
          <div className="flex items-center gap-2.5 min-w-0">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            <p className="truncate font-medium">{toastMessage.text}</p>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            {toastMessage.showScheduleBtn && onNavigateToSchedule && (
              <button
                type="button"
                onClick={() => {
                  onNavigateToSchedule();
                  setToastMessage(null);
                }}
                className="px-2.5 py-1 rounded-lg bg-teal-600 hover:bg-teal-500 text-white font-bold text-[11px] flex items-center gap-1 transition cursor-pointer shadow-xs"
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
                className="p-1 rounded-lg hover:bg-slate-800 text-emerald-400 transition"
                title="Send WhatsApp confirmation"
              >
                <MessageSquare className="w-3.5 h-3.5" />
              </button>
            )}
            <button
              type="button"
              onClick={() => setToastMessage(null)}
              className="p-1 rounded-lg hover:bg-slate-800 text-slate-400 hover:text-white transition"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Split Layout: Catalog Workspace (Left) + Split Inspector / Mobile Sheet (Right) */}
      <div className="flex items-start min-w-0">
      <div className="flex-1 min-w-0 space-y-4">
      {/* ── TOOLBAR: SEARCH, CATEGORY PILLS & ACTION BUTTON ── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        {/* Category Pills Bar */}
        <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-none py-0.5 text-xs">
          {DEFAULT_CATEGORIES.map(cat => {
            const isSelected = selectedCategory === cat;
            const count =
              cat === 'All'
                ? services.length
                : services.filter(s => s.category === cat).length;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedCategory(cat)}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap transition cursor-pointer shrink-0 ${
                  isSelected
                    ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900 shadow-2xs'
                    : 'bg-white dark:bg-[#0f172a] text-slate-600 dark:text-slate-400 border border-slate-200/80 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                }`}
              >
                <span>{cat}</span>
                <span
                  className={`text-[10px] px-1.5 py-0.2 rounded-full font-mono ${
                    isSelected
                      ? 'bg-white/20 text-white dark:bg-slate-900/20 dark:text-slate-900 font-bold'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400'
                  }`}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>

        {/* Search & Action Controls */}
        <div className="flex items-center gap-2 shrink-0">
          <div className="relative flex-1 sm:w-60">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search treatments..."
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              className="w-full pl-8 pr-3 py-1.5 text-xs rounded-xl bg-white dark:bg-[#0f172a] border border-slate-200/80 dark:border-slate-800 focus:outline-none focus:border-teal-500 text-slate-800 dark:text-slate-200 shadow-2xs"
            />
          </div>

          <button
            type="button"
            onClick={fetchServices}
            className="p-1.5 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#0f172a] text-slate-500 hover:text-slate-900 dark:hover:text-slate-200 transition cursor-pointer shrink-0 shadow-2xs"
            title="Refresh Service Catalog"
          >
            <RotateCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
          </button>

          <button
            type="button"
            onClick={handleOpenAdd}
            className="px-3 py-1.5 rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-700 text-white font-bold text-xs flex items-center gap-1.5 shadow-2xs transition cursor-pointer shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Add Service</span>
            <span className="sm:hidden">Add</span>
          </button>
        </div>
      </div>

      {/* ── UNIFORM SERVICES CARD GRID WITH DIRECT BOOKING CTA ── */}
      <div className={`grid gap-4 ${isAnyServicePanelOpen ? 'grid-cols-1 md:grid-cols-2' : 'grid-cols-1 md:grid-cols-2 xl:grid-cols-3'}`}>
        {filteredServices.map(srv => {
          const stylistCommissionAmt = (srv.price * (srv.commissionRate / 100)).toFixed(0);
          return (
            <div
              key={srv._id}
              onClick={() => handleOpenDirectBook(srv)}
              className="p-4 rounded-2xl bg-white dark:bg-[#0f172a] border border-slate-200/80 dark:border-slate-800 shadow-2xs hover:shadow-xs hover:border-teal-500/50 hover:bg-teal-50/10 dark:hover:bg-teal-950/5 transition duration-200 flex flex-col justify-between group h-full min-h-[168px] cursor-pointer"
            >
              {/* Card Header & Description */}
              <div className="space-y-1.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <span className="text-[10px] font-bold text-teal-600 dark:text-teal-400 uppercase tracking-wider block">
                      {srv.category}
                    </span>
                    <h3
                      className="text-sm font-bold text-slate-900 dark:text-white truncate mt-0.5 group-hover:text-teal-600 dark:group-hover:text-teal-400 transition"
                      title={srv.name}
                    >
                      {srv.name}
                    </h3>
                  </div>

                  <div className="flex items-center gap-0.5 opacity-80 group-hover:opacity-100 transition shrink-0">
                    <button
                      type="button"
                      onClick={(e) => handleCopyShareLink(srv, e)}
                      className="p-1 rounded-lg text-slate-400 hover:text-teal-600 hover:bg-teal-50 dark:hover:bg-teal-950/40 transition"
                      title="Share direct booking link / WhatsApp"
                    >
                      <Share2 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleOpenEdit(srv);
                      }}
                      className="p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition"
                      title="Edit Service"
                    >
                      <Edit2 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleDeleteService(srv._id);
                      }}
                      className="p-1 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition"
                      title="Delete Service"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-2 leading-relaxed min-h-[34px]">
                  {srv.description || 'Professional customized treatment session with consultation and premium salon care.'}
                </p>
              </div>

              {/* Price, Duration & Direct Book Action Footer */}
              <div className="pt-3 mt-3 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-between text-xs">
                <div className="flex items-center gap-1.5 text-slate-500 dark:text-slate-400 text-[11px] font-medium">
                  <Clock className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                  <span>{srv.durationMinutes} mins</span>
                </div>

                <div className="flex items-center gap-2.5">
                  <div className="text-right">
                    <span className="text-[10px] text-slate-400 block leading-tight">
                      Stylist ({srv.commissionRate}%)
                    </span>
                    <span className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 font-mono">
                      ₹{stylistCommissionAmt}
                    </span>
                  </div>

                  <div className="text-base font-black text-slate-950 dark:text-white font-mono leading-none">
                    ₹{srv.price}
                  </div>

                  {/* 1-Tap Direct Book Button */}
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleOpenDirectBook(srv);
                    }}
                    className="ml-1 px-3 py-1.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-bold text-xs flex items-center gap-1.5 shadow-2xs hover:shadow-xs transition cursor-pointer shrink-0"
                    title={`Directly book ${srv.name}`}
                  >
                    <Calendar className="w-3.5 h-3.5" />
                    <span>Book</span>
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {filteredServices.length === 0 && (
        <div className="flex-1 flex flex-col items-center justify-center p-12 text-center bg-white dark:bg-[#0f172a] rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-2xs">
          <Scissors className="w-8 h-8 text-slate-400 mb-2" />
          <h3 className="text-sm font-bold text-slate-700 dark:text-slate-300">
            No services found
          </h3>
          <p className="text-xs text-slate-400 mt-1 max-w-xs">
            No services matched "{searchQuery}" in category "{selectedCategory}".
          </p>
          <button
            type="button"
            onClick={handleOpenAdd}
            className="mt-3 px-3.5 py-1.5 rounded-xl bg-teal-600 text-white font-bold text-xs flex items-center gap-1 shadow-2xs transition"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Create Service</span>
          </button>
        </div>
      )}

      {/* Close Left Catalog Workspace */}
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
        widthClassName={isModalOpen ? 'w-[380px] xl:w-[424px]' : undefined}
        heightClassName={isModalOpen ? 'h-[calc(100dvh-10.5rem)] max-h-[calc(100dvh-10.5rem)]' : undefined}
      >
      {/* ── DIRECT BOOKING INSPECTOR / SHEET ── */}
      {servicePanelKey?.startsWith('service-book-') && selectedServiceForBooking && (
        <div className="flex flex-col flex-1 min-h-0 overflow-hidden">
          <div className="p-4 space-y-4 overflow-y-auto overscroll-contain scrollbar-none flex-1">
            {/* Inspector Header */}
            <div className="flex items-center justify-between pb-3 border-b border-slate-200/80 dark:border-white/10">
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
                onClick={() => setIsDirectBookOpen(false)}
                className="p-1 rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-white transition cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleConfirmDirectBooking} className="space-y-4 text-xs">
              {/* Row 1: Client Name & WhatsApp Phone */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-[11px] font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                    Client Name *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="Priya Sharma"
                    value={directBookForm.clientName}
                    onChange={e => setDirectBookForm({ ...directBookForm, clientName: e.target.value })}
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
                    value={directBookForm.clientPhone}
                    onChange={e => setDirectBookForm({ ...directBookForm, clientPhone: e.target.value })}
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
                  <span className="text-[10px] text-slate-400 font-medium">
                    Duration: {selectedServiceForBooking.durationMinutes} mins
                  </span>
                </div>
                <select
                  value={selectedServiceForBooking._id}
                  onChange={e => {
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
                        stylistName: foundDemo.recommendedStylist,
                        stylistId: foundDemo.recommendedStylist
                      }));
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
                  value={directBookForm.stylistName}
                  onChange={e => {
                    setDirectBookForm({
                      ...directBookForm,
                      stylistName: e.target.value,
                      stylistId: e.target.value
                    });
                  }}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white focus:outline-none cursor-pointer"
                >
                  {SALON_STYLISTS.map(s => (
                    <option key={s.id} value={s.name}>
                      {s.name} ({s.specialty})
                    </option>
                  ))}
                </select>
              </div>

              {/* Row 3: Date & Quick Switchers */}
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
                        setDirectBookForm({ ...directBookForm, date: today });
                      }}
                      className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[10px] font-semibold text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                    >
                      Today
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const tomorrow = new Date();
                        tomorrow.setDate(tomorrow.getDate() + 1);
                        setDirectBookForm({ ...directBookForm, date: tomorrow.toISOString().split('T')[0] });
                      }}
                      className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[10px] font-semibold text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                    >
                      Tomorrow
                    </button>
                  </div>
                </div>
                <input
                  type="date"
                  required
                  value={directBookForm.date}
                  onChange={e => setDirectBookForm({ ...directBookForm, date: e.target.value })}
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
                    const isBusy = checkSlotBusy(hour, directBookForm.stylistName, directBookForm.date);
                    const isSelected = directBookForm.timeStr === timeStr;

                    if (isBusy) {
                      return (
                        <div
                          key={hour}
                          title={`${directBookForm.stylistName} is already booked at ${timeStr}`}
                          className="py-1.5 px-2 rounded-lg text-center text-[10.5px] font-mono border border-slate-200/50 dark:border-slate-800/50 bg-slate-100/60 dark:bg-slate-800/30 text-slate-400/70 dark:text-slate-600 line-through select-none cursor-not-allowed"
                        >
                          {timeStr}
                        </div>
                      );
                    }

                    return (
                      <button
                        key={hour}
                        type="button"
                        onClick={() => setDirectBookForm({ ...directBookForm, timeStr })}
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
                  Selected: <span className="font-mono font-semibold text-slate-700 dark:text-slate-300">{directBookForm.timeStr}</span> with {directBookForm.stylistName} on {directBookForm.date}
                </p>
              </div>

              {/* Styling Notes */}
              <div>
                <label className="text-[11px] font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                  Styling Notes / Preferences
                </label>
                <input
                  type="text"
                  placeholder="Notes, formula, scalp sensitivity..."
                  value={directBookForm.notes}
                  onChange={e => setDirectBookForm({ ...directBookForm, notes: e.target.value })}
                  className="w-full px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white focus:outline-none"
                />
              </div>

              {/* Action Buttons */}
              <div className="pt-2 flex items-center justify-between border-t border-slate-200 dark:border-slate-800">
                <div className="text-xs">
                  <span className="text-slate-400">Total: </span>
                  <span className="font-mono font-bold text-slate-900 dark:text-white">
                    ₹{selectedServiceForBooking.price}
                  </span>
                  <span className="text-slate-400 text-[10px]"> ({selectedServiceForBooking.durationMinutes} mins)</span>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setIsDirectBookOpen(false)}
                    className="px-3.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isBookingSubmitting}
                    className="px-4 py-1.5 rounded-xl bg-slate-900 text-white hover:bg-slate-800 dark:bg-white dark:text-slate-900 dark:hover:bg-slate-100 text-xs font-bold transition shadow-xs cursor-pointer flex items-center gap-1.5 disabled:opacity-50"
                  >
                    {isBookingSubmitting ? (
                      <>
                        <RotateCw className="w-3.5 h-3.5 animate-spin" />
                        <span>Confirming...</span>
                      </>
                    ) : (
                      <>
                        <Check className="w-3.5 h-3.5" />
                        <span>Confirm Appointment</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── ADD / EDIT SERVICE INSPECTOR / SHEET ── */}
      {servicePanelKey?.startsWith('service-form-') && isModalOpen && (() => {
        const stylistPayout = Math.round(((formData.price || 0) * (formData.commissionRate || 0)) / 100);
        const netMargin = Math.max(0, (formData.price || 0) - (formData.costPrice || 0) - stylistPayout);
        const totalChairBlock = (formData.durationMinutes || 0) + (formData.bufferTimeMinutes || 0);

        return (
          <div className="flex flex-col flex-1 min-h-0 overflow-hidden">
            {/* Pinned Header */}
            <div className="px-4 py-3.5 border-b border-slate-200/80 dark:border-white/10 flex items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-xl bg-teal-50 dark:bg-teal-950/60 border border-teal-200/70 dark:border-teal-800/70 text-teal-700 dark:text-teal-300 flex items-center justify-center shrink-0">
                  <Scissors className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-sm font-bold text-slate-950 dark:text-white truncate">
                    {editingService ? 'Edit Service' : 'Add New Salon Service'}
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                    Configure pricing, duration, commission, and chair buffer
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveService} className="flex-1 min-h-0 flex flex-col overflow-hidden text-xs">
              {/* Scrollable Body */}
              <div className="p-4 space-y-3.5 overflow-y-auto overscroll-contain flex-1">
                {/* Service Name */}
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Service Name *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Keratin Smooth Therapy"
                    value={formData.name}
                    onChange={e => setFormData({ ...formData, name: e.target.value })}
                    className="w-full h-9 px-3 rounded-xl bg-slate-50 dark:bg-slate-800/90 border border-slate-200 dark:border-slate-700 focus:outline-none focus:ring-2 focus:ring-teal-500/30 text-slate-900 dark:text-white font-medium"
                  />
                </div>

                {/* Category & Catalog Visibility */}
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1 truncate">
                      Category *
                    </label>
                    <select
                      value={formData.category}
                      onChange={e => setFormData({ ...formData, category: e.target.value })}
                      className="w-full h-9 px-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/90 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white cursor-pointer"
                    >
                      {DEFAULT_CATEGORIES.filter(c => c !== 'All').map(cat => (
                        <option key={cat} value={cat}>
                          {cat}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1 truncate">
                      Catalog Status
                    </label>
                    <select
                      value={formData.isActive ? 'active' : 'hidden'}
                      onChange={e => setFormData({ ...formData, isActive: e.target.value === 'active' })}
                      className="w-full h-9 px-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/90 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white cursor-pointer"
                    >
                      <option value="active">Active on Menu</option>
                      <option value="hidden">Hidden Draft</option>
                    </select>
                  </div>
                </div>

                {/* Duration & Chair Cleanup Buffer */}
                <div className="space-y-2">
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1 truncate">
                        Duration (Minutes) *
                      </label>
                      <input
                        type="number"
                        min={5}
                        step={5}
                        required
                        value={formData.durationMinutes}
                        onChange={e => setFormData({ ...formData, durationMinutes: parseInt(e.target.value) || 30 })}
                        className="w-full h-9 px-3 rounded-xl bg-slate-50 dark:bg-slate-800/90 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white font-mono"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1 truncate">
                        Cleanup Buffer (Min)
                      </label>
                      <input
                        type="number"
                        min={0}
                        step={5}
                        value={formData.bufferTimeMinutes}
                        onChange={e => setFormData({ ...formData, bufferTimeMinutes: Math.max(0, parseInt(e.target.value) || 0) })}
                        className="w-full h-9 px-3 rounded-xl bg-slate-50 dark:bg-slate-800/90 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white font-mono"
                      />
                    </div>
                  </div>

                  {/* Quick Duration Presets */}
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] text-slate-500 dark:text-slate-400">Quick duration</span>
                    <div className="flex items-center gap-1">
                      {[30, 45, 60, 90, 120].map(mins => (
                        <button
                          key={mins}
                          type="button"
                          onClick={() => setFormData({ ...formData, durationMinutes: mins })}
                          className={`px-2 py-0.5 rounded-lg text-[11px] font-semibold border transition cursor-pointer ${
                            formData.durationMinutes === mins
                              ? 'bg-slate-900 text-white border-slate-900 dark:bg-white dark:text-slate-900 dark:border-white'
                              : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-slate-400'
                          }`}
                        >
                          {mins}m
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Pricing & Consumable Cost */}
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1 truncate">
                      Service Price (₹ INR) *
                    </label>
                    <input
                      type="number"
                      min={0}
                      step={50}
                      required
                      value={formData.price}
                      onChange={e => setFormData({ ...formData, price: parseFloat(e.target.value) || 0 })}
                      className="w-full h-9 px-3 rounded-xl bg-slate-50 dark:bg-slate-800/90 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white font-mono font-bold"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1 truncate">
                      Consumable Cost (₹)
                    </label>
                    <input
                      type="number"
                      min={0}
                      step={10}
                      value={formData.costPrice}
                      onChange={e => setFormData({ ...formData, costPrice: Math.max(0, parseFloat(e.target.value) || 0) })}
                      className="w-full h-9 px-3 rounded-xl bg-slate-50 dark:bg-slate-800/90 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white font-mono"
                    />
                  </div>
                </div>

                {/* Commission & Live Margin Summary */}
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Stylist Commission (%)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={formData.commissionRate}
                    onChange={e => setFormData({ ...formData, commissionRate: Math.min(100, Math.max(0, parseFloat(e.target.value) || 0)) })}
                    className="w-full h-9 px-3 rounded-xl bg-slate-50 dark:bg-slate-800/90 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white font-mono"
                  />
                </div>

                {/* Live Service Economics & Chair Impact Preview */}
                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200/80 dark:border-slate-800 space-y-2">
                  <div className="text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                    Service Economics & Chair Summary
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    <div className="p-2 rounded-lg bg-white dark:bg-slate-800/80 border border-slate-200/70 dark:border-slate-700/70">
                      <div className="text-[10px] text-slate-500 dark:text-slate-400">Stylist Share</div>
                      <div className="text-xs font-bold text-slate-900 dark:text-white font-mono mt-0.5">
                        ₹{stylistPayout.toLocaleString('en-IN')}
                      </div>
                    </div>
                    <div className="p-2 rounded-lg bg-white dark:bg-slate-800/80 border border-slate-200/70 dark:border-slate-700/70">
                      <div className="text-[10px] text-slate-500 dark:text-slate-400">Net Profit</div>
                      <div className="text-xs font-bold text-teal-700 dark:text-teal-300 font-mono mt-0.5">
                        ₹{netMargin.toLocaleString('en-IN')}
                      </div>
                    </div>
                    <div className="p-2 rounded-lg bg-white dark:bg-slate-800/80 border border-slate-200/70 dark:border-slate-700/70">
                      <div className="text-[10px] text-slate-500 dark:text-slate-400">Chair Block</div>
                      <div className="text-xs font-bold text-slate-900 dark:text-white font-mono mt-0.5">
                        {totalChairBlock} min
                      </div>
                    </div>
                  </div>
                </div>

                {/* Description / Treatment Notes */}
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Description / Treatment Notes
                  </label>
                  <textarea
                    rows={3}
                    placeholder="Includes consultation, deep wash, organic serum application"
                    value={formData.description}
                    onChange={e => setFormData({ ...formData, description: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800/90 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white resize-none"
                  />
                </div>
              </div>

              {/* Pinned Bottom Footer */}
              <div className="px-4 py-3 border-t border-slate-200/80 dark:border-white/10 bg-slate-50/90 dark:bg-slate-900/80 flex items-center justify-end gap-2.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="h-9 px-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 text-xs font-semibold transition cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="h-9 px-4 rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-700 text-white text-xs font-bold shadow-2xs transition cursor-pointer"
                >
                  {editingService ? 'Save Changes' : 'Create Service'}
                </button>
              </div>
            </form>
          </div>
        );
      })()}
      </SalonSplitInspector>
      </div>
    </div>
  );
};

export default SalonServicesView;
