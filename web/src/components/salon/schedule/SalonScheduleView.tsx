'use client';

import React, { useState, useEffect, useMemo } from 'react';
import { Tenant } from '@/types';
import { SalonAppointment, SalonStylist, SalonService } from '@/types/salon';
import { apiClient } from '@/lib/api';
import {
  CalendarDays,
  Clock,
  Plus,
  Users,
  Search,
  Filter,
  CheckCircle2,
  AlertCircle,
  Scissors,
  Phone,
  MessageSquare,
  Sparkles,
  RotateCw,
  X,
  ChevronDown,
  Layers,
  ArrowRight,
  UserCheck,
  Check,
  ListFilter,
  Columns3
} from 'lucide-react';

interface SalonScheduleViewProps {
  tenant: Tenant | null;
  isDarkMode: boolean;
  onNavigateToChats?: (phone?: string) => void;
  onBack?: () => void;
}

const STATIONS = [
  { id: 'Station 1', name: 'Station 1 (Hair & Cuts)', defaultStylist: 'Rahul M.', role: 'Senior Stylist' },
  { id: 'Station 2', name: 'Station 2 (Color Studio)', defaultStylist: 'Simran K.', role: 'Color Specialist' },
  { id: 'Station 3', name: 'Station 3 (Styling & Spa)', defaultStylist: 'Arjun P.', role: 'Stylist & Grooming' },
  { id: 'Station 4', name: 'Station 4 (Keratin & Blowout)', defaultStylist: 'Meera T.', role: 'Blowout Artist' },
  { id: 'Spa Room 1', name: 'Spa Room 1 (Skin & Glow)', defaultStylist: 'Priya N.', role: 'Skin Aesthetician' },
  { id: 'Nail Bar', name: 'Nail Bar (Gel & Care)', defaultStylist: 'Ananya S.', role: 'Nail Artist' }
];

const INITIAL_DEMO_APPOINTMENTS: SalonAppointment[] = [
  {
    _id: 'appt_1',
    tenantId: 'tharo-demo',
    clientName: 'Vikram Malhotra',
    clientPhone: '+91 98920 44556',
    serviceId: 'srv_6',
    serviceName: 'Beard Sculpt & Charcoal Steam',
    stylistId: 'sty_1',
    stylistName: 'Rahul M.',
    chairNumber: 'Station 1',
    scheduledTime: new Date(new Date().setHours(10, 0, 0, 0)).toISOString(),
    durationMinutes: 30,
    price: 550,
    status: 'completed',
    notes: 'Straight razor finish requested.'
  },
  {
    _id: 'appt_2',
    tenantId: 'tharo-demo',
    clientName: 'Kavita Sundaram',
    clientPhone: '+91 98201 11223',
    serviceId: 'srv_2',
    serviceName: 'French Balayage & Gloss Toner',
    stylistId: 'sty_2',
    stylistName: 'Simran K.',
    chairNumber: 'Station 2',
    scheduledTime: new Date(new Date().setHours(11, 30, 0, 0)).toISOString(),
    durationMinutes: 120,
    price: 4500,
    status: 'in_chair',
    notes: 'Formula: L’Oreal Majirel 7.1 + 20vol.'
  },
  {
    _id: 'appt_3',
    tenantId: 'tharo-demo',
    clientName: 'Rohan Deshmukh',
    clientPhone: '+91 98192 33445',
    serviceId: 'srv_1',
    serviceName: 'Precision Layer Cut & Blow Dry',
    stylistId: 'sty_1',
    stylistName: 'Rahul M.',
    chairNumber: 'Station 1',
    scheduledTime: new Date(new Date().setHours(12, 0, 0, 0)).toISOString(),
    durationMinutes: 45,
    price: 950,
    status: 'confirmed',
    notes: 'Regular client. Prefers matte clay.'
  },
  {
    _id: 'appt_4',
    tenantId: 'tharo-demo',
    clientName: 'Ananya Sharma',
    clientPhone: '+91 98334 55667',
    serviceId: 'srv_4',
    serviceName: 'Hydra-Oxygen Glow Facial',
    stylistId: 'sty_5',
    stylistName: 'Priya N.',
    chairNumber: 'Spa Room 1',
    scheduledTime: new Date(new Date().setHours(12, 30, 0, 0)).toISOString(),
    durationMinutes: 75,
    price: 2800,
    status: 'confirmed',
    notes: 'Sensitive skin. Retinoid allergy on file.'
  },
  {
    _id: 'appt_5',
    tenantId: 'tharo-demo',
    clientName: 'Meera Patel',
    clientPhone: '+91 98765 88990',
    serviceId: 'srv_3',
    serviceName: 'Moroccan Oil Hydrating Hair Spa',
    stylistId: 'sty_3',
    stylistName: 'Arjun P.',
    chairNumber: 'Station 3',
    scheduledTime: new Date(new Date().setHours(14, 0, 0, 0)).toISOString(),
    durationMinutes: 60,
    price: 1800,
    status: 'confirmed',
    notes: '30-day win-back recall promo applied.'
  },
  {
    _id: 'appt_6',
    tenantId: 'tharo-demo',
    clientName: 'Dr. Sneha Nair',
    clientPhone: '+91 98450 77889',
    serviceId: 'srv_5',
    serviceName: 'Gel Polish & Russian Manicure',
    stylistId: 'sty_6',
    stylistName: 'Ananya S.',
    chairNumber: 'Nail Bar',
    scheduledTime: new Date(new Date().setHours(15, 30, 0, 0)).toISOString(),
    durationMinutes: 50,
    price: 1200,
    status: 'confirmed',
    notes: 'VIP passholder. Nude gel shade.'
  }
];

export const SalonScheduleView: React.FC<SalonScheduleViewProps> = ({
  tenant,
  isDarkMode,
  onNavigateToChats,
  onBack
}) => {
  const [appointments, setAppointments] = useState<SalonAppointment[]>(INITIAL_DEMO_APPOINTMENTS);
  const [availableServices, setAvailableServices] = useState<SalonService[]>([]);
  const [viewMode, setViewMode] = useState<'stations' | 'timeline'>('stations');
  const [selectedDate, setSelectedDate] = useState<string>(new Date().toISOString().split('T')[0]);
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [isModalOpen, setIsModalOpen] = useState<boolean>(false);

  // Form State for Booking
  const [bookingForm, setBookingForm] = useState({
    clientName: '',
    clientPhone: '+91 ',
    serviceName: 'Precision Layer Cut & Blow Dry',
    serviceId: 'srv_1',
    chairNumber: 'Station 1',
    stylistName: 'Rahul M.',
    timeStr: '13:00',
    durationMinutes: 45,
    price: 950,
    notes: ''
  });

  const fetchAppointments = async () => {
    setIsLoading(true);
    try {
      const res = await apiClient<{ appointments: SalonAppointment[] }>(
        `/api/salon/appointments?date=${selectedDate}`
      );
      if (res && res.appointments && res.appointments.length > 0) {
        setAppointments(res.appointments);
      }
    } catch {
      // Keep demo appointments if offline
    } finally {
      setIsLoading(false);
    }
  };

  const fetchServices = async () => {
    try {
      const res = await apiClient<{ services: SalonService[] }>('/api/salon/services');
      if (res && res.services && res.services.length > 0) {
        setAvailableServices(res.services);
      }
    } catch {
      // Graceful fallback
    }
  };

  useEffect(() => {
    fetchAppointments();
    fetchServices();
  }, [selectedDate]);

  const handleOpenBooking = (stationId?: string) => {
    const station = STATIONS.find(s => s.id === stationId) || STATIONS[0];
    setBookingForm({
      clientName: '',
      clientPhone: '+91 ',
      serviceName: 'Precision Layer Cut & Blow Dry',
      serviceId: 'srv_1',
      chairNumber: station.id,
      stylistName: station.defaultStylist,
      timeStr: '13:00',
      durationMinutes: 45,
      price: 950,
      notes: ''
    });
    setIsModalOpen(true);
  };

  const handleSaveBooking = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bookingForm.clientName.trim() || !bookingForm.clientPhone.trim()) return;

    const [hours, minutes] = bookingForm.timeStr.split(':').map(Number);
    const scheduledDateTime = new Date(selectedDate);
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
    setIsModalOpen(false);

    try {
      await apiClient('/api/salon/appointments', {
        method: 'POST',
        body: JSON.stringify(newAppt)
      });
    } catch {
      // Recorded in state
    }
  };

  const handleUpdateStatus = async (
    apptId: string,
    newStatus: 'confirmed' | 'in_chair' | 'completed' | 'cancelled'
  ) => {
    setAppointments(prev =>
      prev.map(a => (a._id === apptId ? { ...a, status: newStatus } : a))
    );

    try {
      await apiClient(`/api/salon/appointments/${apptId}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status: newStatus })
      });
    } catch {
      // Saved in local state
    }
  };

  // Filtered Appointments
  const filteredAppointments = useMemo(() => {
    return appointments.filter(a => {
      if (statusFilter === 'all') return true;
      return a.status === statusFilter;
    });
  }, [appointments, statusFilter]);

  // Aggregate Metrics
  const totalBooked = appointments.length;
  const inChairNow = appointments.filter(a => a.status === 'in_chair').length;
  const completedToday = appointments.filter(a => a.status === 'completed').length;
  const projectedRevenue = appointments
    .filter(a => a.status !== 'cancelled')
    .reduce((sum, a) => sum + (a.price || 0), 0);

  const formatTimeSlot = (dateInput: string | Date, durationMinutes: number) => {
    const d = new Date(dateInput);
    const startStr = d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const end = new Date(d.getTime() + durationMinutes * 60 * 1000);
    const endStr = end.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    return `${startStr} - ${endStr}`;
  };

  return (
    <div className="space-y-4 animate-in fade-in duration-200">
      {/* ── TOOLBAR: VIEW TOGGLE, DATE, STATUS FILTERS & BOOK CTA ── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        {/* View Mode Toggle & Status Pills */}
        <div className="flex items-center gap-2 overflow-x-auto scrollbar-none py-0.5 text-xs">
          {/* Mode Switcher */}
          <div className="flex items-center p-0.5 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700 shrink-0">
            <button
              type="button"
              onClick={() => setViewMode('stations')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-bold transition cursor-pointer ${
                viewMode === 'stations'
                  ? 'bg-white dark:bg-[#0f172a] text-slate-900 dark:text-white shadow-2xs'
                  : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
            >
              <Columns3 className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
              <span>Stations Grid</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('timeline')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-bold transition cursor-pointer ${
                viewMode === 'timeline'
                  ? 'bg-white dark:bg-[#0f172a] text-slate-900 dark:text-white shadow-2xs'
                  : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
            >
              <ListFilter className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
              <span>Timeline List</span>
            </button>
          </div>

          {/* Status Filter Pills */}
          <div className="flex items-center gap-1.5">
            {[
              { id: 'all', label: 'All' },
              { id: 'in_chair', label: 'In Chair' },
              { id: 'confirmed', label: 'Confirmed' },
              { id: 'completed', label: 'Completed' }
            ].map(pill => {
              const isSelected = statusFilter === pill.id;
              return (
                <button
                  key={pill.id}
                  type="button"
                  onClick={() => setStatusFilter(pill.id)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap transition cursor-pointer ${
                    isSelected
                      ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900 shadow-2xs'
                      : 'bg-white dark:bg-[#0f172a] text-slate-600 dark:text-slate-400 border border-slate-200/80 dark:border-slate-800 hover:border-slate-300'
                  }`}
                >
                  {pill.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Date Selector & Primary Booking CTA */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={fetchAppointments}
            className="p-1.5 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#0f172a] text-slate-500 hover:text-slate-900 dark:hover:text-slate-200 transition cursor-pointer shrink-0 shadow-2xs"
            title="Refresh Appointments"
          >
            <RotateCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
          </button>

          <button
            type="button"
            onClick={() => handleOpenBooking()}
            className="px-3.5 py-1.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-bold text-xs flex items-center gap-1.5 shadow-2xs transition cursor-pointer shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Book Appointment</span>
          </button>
        </div>
      </div>

      {/* ── 4 KPI METRICS BAR (Uniform proportions, numbers-first) ── */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="p-3.5 rounded-2xl bg-white dark:bg-[#0f172a] border border-slate-200/80 dark:border-slate-800 shadow-2xs flex items-center justify-between min-h-[76px]">
          <div>
            <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">Total Bookings</div>
            <div className="text-xl font-black font-mono text-slate-900 dark:text-white mt-0.5">{totalBooked} Nos</div>
          </div>
          <CalendarDays className="w-5 h-5 text-teal-600 shrink-0" />
        </div>

        <div className="p-3.5 rounded-2xl bg-white dark:bg-[#0f172a] border border-slate-200/80 dark:border-slate-800 shadow-2xs flex items-center justify-between min-h-[76px]">
          <div>
            <div className="text-[11px] font-semibold text-teal-600 dark:text-teal-400">In Chair Now</div>
            <div className="text-xl font-black font-mono text-teal-600 dark:text-teal-300 mt-0.5">{inChairNow} Active</div>
          </div>
          <Scissors className="w-5 h-5 text-teal-600 shrink-0 animate-pulse" />
        </div>

        <div className="p-3.5 rounded-2xl bg-white dark:bg-[#0f172a] border border-slate-200/80 dark:border-slate-800 shadow-2xs flex items-center justify-between min-h-[76px]">
          <div>
            <div className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">Completed Today</div>
            <div className="text-xl font-black font-mono text-emerald-600 dark:text-emerald-300 mt-0.5">{completedToday} Done</div>
          </div>
          <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
        </div>

        <div className="p-3.5 rounded-2xl bg-white dark:bg-[#0f172a] border border-slate-200/80 dark:border-slate-800 shadow-2xs flex items-center justify-between min-h-[76px]">
          <div>
            <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">Projected Service Sales</div>
            <div className="text-xl font-black font-mono text-slate-900 dark:text-white mt-0.5">₹{projectedRevenue}</div>
          </div>
          <Sparkles className="w-5 h-5 text-amber-500 shrink-0" />
        </div>
      </div>

      {/* ── MODE 1: STATIONS COLUMNS GRID VIEW (Responsive Non-Sliding Grid) ── */}
      {viewMode === 'stations' && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 pb-4 pt-1">
          {STATIONS.map(station => {
            const stationAppts = filteredAppointments.filter(
              a => a.chairNumber === station.id
            );
            const isBusy = stationAppts.some(a => a.status === 'in_chair');

            return (
              <div
                key={station.id}
                className="w-full flex flex-col justify-between rounded-2xl bg-slate-50/70 dark:bg-slate-900/40 border border-slate-200/80 dark:border-slate-800 p-3.5 space-y-3 min-h-[340px]"
              >
                {/* Station Column Header */}
                <div className="p-3 rounded-xl bg-white dark:bg-[#0f172a] border border-slate-200/80 dark:border-slate-800 shadow-2xs flex items-center justify-between">
                  <div className="min-w-0 pr-2">
                    <h3 className="text-xs font-bold text-slate-900 dark:text-white truncate" title={station.name}>
                      {station.name}
                    </h3>
                    <div className="text-[10.5px] text-slate-500 dark:text-slate-400 flex items-center gap-1 mt-0.5">
                      <UserCheck className="w-3 h-3 text-teal-600 shrink-0" />
                      <span className="truncate">{station.defaultStylist} • {station.role}</span>
                    </div>
                  </div>

                  <span
                    className={`text-[9.5px] font-bold px-2 py-0.5 rounded-full shrink-0 ${
                      isBusy
                        ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30 animate-pulse'
                        : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                    }`}
                  >
                    {isBusy ? 'In Service' : 'Available'}
                  </span>
                </div>

                {/* Appointment Slots in Station */}
                <div className="flex-1 flex flex-col justify-between space-y-2.5 overflow-y-auto max-h-[420px] scrollbar-none pr-0.5">
                  <div className="space-y-2.5">
                    {stationAppts.length === 0 && (
                      <div className="py-6 text-center text-slate-400 dark:text-slate-500 text-xs">
                        <p className="font-medium">No bookings today</p>
                        <p className="text-[10px] text-slate-400 dark:text-slate-500 mt-0.5">Station is available</p>
                      </div>
                    )}
                    {stationAppts.map(appt => {
                    const isCompleted = appt.status === 'completed';
                    const isInChair = appt.status === 'in_chair';

                    return (
                      <div
                        key={appt._id}
                        className={`p-3 rounded-xl border transition shadow-2xs flex flex-col justify-between space-y-2 ${
                          isInChair
                            ? 'bg-amber-500/5 dark:bg-amber-950/20 border-amber-500/40'
                            : isCompleted
                            ? 'bg-slate-100/60 dark:bg-slate-800/40 border-slate-200 dark:border-slate-700/60 opacity-80'
                            : 'bg-white dark:bg-[#0f172a] border-slate-200/80 dark:border-slate-800'
                        }`}
                      >
                        {/* Time & Price Header */}
                        <div className="flex items-center justify-between text-[11px]">
                          <div className="flex items-center gap-1 font-mono font-semibold text-slate-700 dark:text-slate-300">
                            <Clock className="w-3 h-3 text-teal-600" />
                            <span>{formatTimeSlot(appt.scheduledTime, appt.durationMinutes)}</span>
                          </div>
                          <span className="font-mono font-black text-slate-900 dark:text-white">
                            ₹{appt.price}
                          </span>
                        </div>

                        {/* Client & Service */}
                        <div>
                          <div className="flex items-center justify-between">
                            <h4 className="text-xs font-bold text-slate-900 dark:text-white truncate">
                              {appt.clientName}
                            </h4>
                            <button
                              type="button"
                              onClick={() => onNavigateToChats?.(appt.clientPhone)}
                              className="p-1 rounded-md text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 transition"
                              title="Message Client on WhatsApp"
                            >
                              <MessageSquare className="w-3 h-3" />
                            </button>
                          </div>
                          <div className="text-[11px] text-teal-700 dark:text-teal-400 font-semibold truncate mt-0.5">
                            {appt.serviceName}
                          </div>
                          {appt.notes && (
                            <p className="text-[10px] text-slate-400 font-mono line-clamp-1 mt-1">
                              "{appt.notes}"
                            </p>
                          )}
                        </div>

                        {/* Action Stepper Footer */}
                        <div className="pt-2 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-between text-[10px]">
                          <span
                            className={`font-bold px-1.5 py-0.5 rounded-md ${
                              isInChair
                                ? 'bg-amber-500/20 text-amber-800 dark:text-amber-200'
                                : isCompleted
                                ? 'bg-emerald-500/20 text-emerald-800 dark:text-emerald-200'
                                : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
                            }`}
                          >
                            {appt.status.replace('_', ' ').toUpperCase()}
                          </span>

                          <div className="flex items-center gap-1">
                            {!isInChair && !isCompleted && (
                              <button
                                type="button"
                                onClick={() => handleUpdateStatus(appt._id, 'in_chair')}
                                className="px-2 py-0.5 rounded-md bg-amber-500 hover:bg-amber-600 text-white font-bold transition"
                              >
                                Seat Client
                              </button>
                            )}
                            {isInChair && (
                              <button
                                type="button"
                                onClick={() => handleUpdateStatus(appt._id, 'completed')}
                                className="px-2 py-0.5 rounded-md bg-emerald-600 hover:bg-emerald-700 text-white font-bold transition"
                              >
                                Complete
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                  </div>

                  {/* Empty Slot Placeholder to book appointment */}
                  <button
                    type="button"
                    onClick={() => handleOpenBooking(station.id)}
                    className="w-full p-2.5 mt-2 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 hover:border-teal-500 dark:hover:border-teal-500 text-slate-400 hover:text-teal-600 dark:hover:text-teal-400 flex items-center justify-center gap-1.5 text-xs font-semibold transition cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Book on {station.id}</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* ── MODE 2: CHRONOLOGICAL TIMELINE LIST VIEW ── */}
      {viewMode === 'timeline' && (
        <div className="p-4 rounded-2xl bg-white dark:bg-[#0f172a] border border-slate-200/80 dark:border-slate-800 shadow-2xs space-y-3">
          <div className="space-y-2">
            {filteredAppointments.map(appt => (
              <div
                key={appt._id}
                className="p-3.5 rounded-xl border border-slate-200/60 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/50 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-14 text-center shrink-0">
                    <span className="font-mono font-bold text-xs text-slate-900 dark:text-white block">
                      {new Date(appt.scheduledTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </span>
                    <span className="text-[10px] text-slate-400 font-mono">{appt.durationMinutes}m</span>
                  </div>

                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <h4 className="font-bold text-slate-900 dark:text-white truncate">{appt.clientName}</h4>
                      <span className="text-[9.5px] font-mono text-slate-400">{appt.clientPhone}</span>
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                      <span className="font-semibold text-teal-600 dark:text-teal-400">{appt.serviceName}</span>
                      <span> • {appt.chairNumber} ({appt.stylistName})</span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-3 shrink-0 self-end sm:self-center">
                  <div className="font-mono font-black text-slate-900 dark:text-white text-sm">
                    ₹{appt.price}
                  </div>

                  <span
                    className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                      appt.status === 'in_chair'
                        ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30'
                        : appt.status === 'completed'
                        ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                        : 'bg-teal-500/15 text-teal-700 dark:text-teal-300'
                    }`}
                  >
                    {appt.status.replace('_', ' ').toUpperCase()}
                  </span>

                  <button
                    type="button"
                    onClick={() => onNavigateToChats?.(appt.clientPhone)}
                    className="p-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300 transition"
                    title="Send WhatsApp confirmation"
                  >
                    <MessageSquare className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}

            {filteredAppointments.length === 0 && (
              <div className="text-center p-8 text-xs text-slate-400">
                No appointments found for the selected status.
              </div>
            )}
          </div>
        </div>
      )}

      {/* ── BOOK APPOINTMENT MODAL (Responsive with max-height & overflow) ── */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs animate-in fade-in duration-200">
          <div className="w-full max-w-lg max-h-[90vh] overflow-y-auto bg-white dark:bg-[#0f172a] rounded-3xl p-6 shadow-2xl border border-slate-200 dark:border-slate-800 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-teal-500/10 text-teal-600 flex items-center justify-center">
                  <CalendarDays className="w-4 h-4" />
                </div>
                <h3 className="text-sm font-bold text-slate-950 dark:text-white">
                  Book Salon Appointment
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveBooking} className="space-y-3.5 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Client Full Name *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Rohan Deshmukh"
                    value={bookingForm.clientName}
                    onChange={e => setBookingForm({ ...bookingForm, clientName: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    WhatsApp Phone *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="+91 98192 33445"
                    value={bookingForm.clientPhone}
                    onChange={e => setBookingForm({ ...bookingForm, clientPhone: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Treatment / Service *
                </label>
                <select
                  value={bookingForm.serviceName}
                  onChange={e => {
                    const selectedName = e.target.value;
                    const srv = availableServices.find(s => s.name === selectedName);
                    setBookingForm({
                      ...bookingForm,
                      serviceName: selectedName,
                      serviceId: srv?._id || 'srv_1',
                      durationMinutes: srv?.durationMinutes || 45,
                      price: srv?.price || 950
                    });
                  }}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
                >
                  {(availableServices.length > 0 ? availableServices : [
                    { name: 'Precision Layer Cut & Blow Dry', price: 950, durationMinutes: 45 },
                    { name: 'French Balayage & Gloss Toner', price: 4500, durationMinutes: 120 },
                    { name: 'Moroccan Oil Hydrating Hair Spa', price: 1800, durationMinutes: 60 },
                    { name: 'Hydra-Oxygen Glow Facial', price: 2800, durationMinutes: 75 },
                    { name: 'Gel Polish & Russian Manicure', price: 1200, durationMinutes: 50 },
                    { name: 'Beard Sculpt & Charcoal Steam', price: 550, durationMinutes: 30 }
                  ]).map((s: any) => (
                    <option key={s.name} value={s.name}>
                      {s.name} ({s.durationMinutes}m - ₹{s.price})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Station / Chair *
                  </label>
                  <select
                    value={bookingForm.chairNumber}
                    onChange={e => {
                      const chair = e.target.value;
                      const matched = STATIONS.find(s => s.id === chair);
                      setBookingForm({
                        ...bookingForm,
                        chairNumber: chair,
                        stylistName: matched?.defaultStylist || 'Simran K.'
                      });
                    }}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
                  >
                    {STATIONS.map(st => (
                      <option key={st.id} value={st.id}>
                        {st.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Assigned Stylist *
                  </label>
                  <input
                    type="text"
                    required
                    value={bookingForm.stylistName}
                    onChange={e => setBookingForm({ ...bookingForm, stylistName: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Time *
                  </label>
                  <input
                    type="time"
                    required
                    value={bookingForm.timeStr}
                    onChange={e => setBookingForm({ ...bookingForm, timeStr: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white font-mono"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Duration (mins)
                  </label>
                  <input
                    type="number"
                    min={15}
                    step={15}
                    value={bookingForm.durationMinutes}
                    onChange={e => setBookingForm({ ...bookingForm, durationMinutes: parseInt(e.target.value) || 30 })}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white font-mono"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Price (₹)
                  </label>
                  <input
                    type="number"
                    value={bookingForm.price}
                    onChange={e => setBookingForm({ ...bookingForm, price: parseFloat(e.target.value) || 0 })}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white font-mono font-bold"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Stylist Notes / Special Instructions
                </label>
                <textarea
                  rows={2}
                  placeholder="e.g. Low fragrance shampoo, prefers tea, requested curtain bangs trim..."
                  value={bookingForm.notes}
                  onChange={e => setBookingForm({ ...bookingForm, notes: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-3.5 py-2 rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-bold shadow-xs transition"
                >
                  Confirm Booking
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default SalonScheduleView;
