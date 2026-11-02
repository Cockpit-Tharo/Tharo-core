'use client';

import React, { useState, useEffect } from 'react';
import { Tenant, Customer, AvailableSlot } from '@/types';
import { apiClient } from '@/lib/api';
import {
  Calendar as CalendarIcon,
  Clock,
  User,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Plus,
  Phone,
  Sparkles,
  AlertCircle,
  X,
  ArrowLeft
} from 'lucide-react';

interface CalendarViewProps {
  tenant: Tenant | null;
  activeCustomer: Customer | null;
  onRefreshWallet?: () => void;
  onBack?: () => void;
}

export const CalendarView: React.FC<CalendarViewProps> = ({
  tenant,
  activeCustomer,
  onRefreshWallet,
  onBack,
}) => {
  const [selectedDate, setSelectedDate] = useState<string>(() => {
    const today = new Date();
    return today.toISOString().split('T')[0];
  });
  const [selectedResource, setSelectedResource] = useState<string>('staff_primary');
  const [slotDuration, setSlotDuration] = useState<number>(30);
  const [slots, setSlots] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(false);

  // Booking Modal State
  const [bookingSlot, setBookingSlot] = useState<any | null>(null);
  const [custName, setCustName] = useState(activeCustomer?.name || '');
  const [custPhone, setCustPhone] = useState(activeCustomer?.phone || '');
  const [serviceName, setServiceName] = useState('Consultation & Examination');
  const [notes, setNotes] = useState('Booked via Tharo WhatsApp CRM');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [bookingSuccess, setBookingSuccess] = useState<string | null>(null);
  const [bookingError, setBookingError] = useState<string | null>(null);

  const resources = [
    { id: 'staff_primary', name: 'Dr. Arjun Sharma (Lead Clinician)' },
    { id: 'staff_hygiene', name: 'Dr. Priya Mehta (Senior Specialist)' },
    { id: 'operatory_1', name: 'Clinical Suite 1' },
    { id: 'operatory_2', name: 'Clinical Suite 2' },
  ];

  const fetchSlots = async () => {
    if (!tenant) return;
    setIsLoading(true);
    try {
      const res = await apiClient(
        `/api/tenants/${tenant.slug}/slots?resourceId=${selectedResource}&date=${selectedDate}&slotDurationMinutes=${slotDuration}`
      );
      setSlots(res.slots || []);
    } catch (err) {
      console.error('Failed to load slots:', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchSlots();
  }, [tenant, selectedDate, selectedResource, slotDuration]);

  // Adjust date
  const handleShiftDate = (days: number) => {
    const current = new Date(selectedDate);
    current.setDate(current.getDate() + days);
    setSelectedDate(current.toISOString().split('T')[0]);
  };

  const handleOpenBooking = (slot: any) => {
    if (!slot.isAvailable) return;
    setBookingSlot(slot);
    setCustName(activeCustomer?.name || '');
    setCustPhone(activeCustomer?.phone || '');
    setBookingSuccess(null);
    setBookingError(null);
  };

  const handleConfirmBooking = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tenant || !bookingSlot) return;

    setIsSubmitting(true);
    setBookingError(null);
    setBookingSuccess(null);

    try {
      const currentResourceObj = resources.find((r) => r.id === selectedResource);
      const res = await apiClient(`/api/tenants/${tenant.slug}/slots/reserve`, {
        method: 'POST',
        body: JSON.stringify({
          customerId: activeCustomer?._id,
          customerName: custName.trim(),
          customerPhone: custPhone.trim(),
          resourceId: selectedResource,
          resourceName: currentResourceObj?.name || 'Specialist',
          serviceName: serviceName.trim(),
          startTime: bookingSlot.startTime,
          durationMinutes: slotDuration,
          notes: notes.trim(),
        }),
      });

      setBookingSuccess('Appointment confirmed and instant WhatsApp notification dispatched.');
      onRefreshWallet?.();
      setTimeout(async () => {
        setBookingSlot(null);
        await fetchSlots();
      }, 1500);
    } catch (err: any) {
      setBookingError(err.message || 'Failed to book appointment slot.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="flex-1 flex flex-col h-full bg-transparent overflow-y-auto select-none min-h-0">
      {/* ── 1. SUB-HEADER: MONOCHROME PILL & SEGMENTED HIERARCHY ── */}
      <div className="px-5 md:px-8 py-3.5 border-b border-slate-200/60 dark:border-slate-800/80 bg-white/70 dark:bg-[#0b141a]/70 backdrop-blur-md flex flex-col sm:flex-row sm:items-center justify-between gap-3 sticky top-0 z-20">
        <div className="flex items-center gap-2.5 overflow-x-auto scrollbar-none max-w-full">
          {onBack && (
            <button
              type="button"
              onClick={onBack}
              className="p-1.5 sm:px-2.5 sm:py-1 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 transition shadow-2xs cursor-pointer flex items-center gap-1 text-xs font-semibold shrink-0 group"
              title="Go back to previous page"
            >
              <ArrowLeft className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400 group-hover:text-slate-900 dark:group-hover:text-white transition" />
              <span className="hidden sm:inline">Back</span>
            </button>
          )}

          {/* Clinician / Resource Selector Pill */}
          <div className="flex items-center gap-1 p-1.5 rounded-[22px] bg-slate-100/80 dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700/80 w-fit">
          {resources.map((res) => {
            const isActive = selectedResource === res.id;
            return (
              <button
                key={res.id}
                onClick={() => setSelectedResource(res.id)}
                className={`px-4 py-2 text-xs sm:text-[13px] font-semibold rounded-[16px] transition-all duration-200 cursor-pointer whitespace-nowrap ${
                  isActive
                    ? 'bg-[#111b21] dark:bg-white text-white dark:text-[#111b21] shadow-xs font-bold scale-[1.01]'
                    : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-white/80 dark:hover:bg-slate-700/60'
                }`}
              >
                {res.name.split(' (')[0]}
              </button>
            );
          })}
          </div>
        </div>

        {/* Date Controls & Status Capsules */}
        <div className="flex items-center gap-2 flex-wrap text-xs">
          {/* Date Picker Capsule */}
          <div className="flex items-center bg-white dark:bg-slate-800/90 rounded-full px-2 py-1 border border-slate-200/80 dark:border-slate-700/80 shadow-2xs">
            <button
              onClick={() => handleShiftDate(-1)}
              className="p-1 hover:bg-slate-100 dark:hover:bg-slate-700 rounded-full text-slate-500 transition cursor-pointer"
              title="Previous Day"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
            <input
              type="date"
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
              className="px-2 py-0.5 text-xs bg-transparent border-0 font-semibold text-slate-800 dark:text-slate-200 focus:outline-none cursor-pointer"
            />
            <button
              onClick={() => handleShiftDate(1)}
              className="p-1 hover:bg-slate-100 dark:hover:bg-slate-700 rounded-full text-slate-500 transition cursor-pointer"
              title="Next Day"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <button
            onClick={() => setSelectedDate(new Date().toISOString().split('T')[0])}
            className="px-3 py-1.5 text-[11px] font-semibold text-slate-700 dark:text-slate-300 bg-white dark:bg-slate-800/80 hover:bg-slate-50 dark:hover:bg-slate-700/60 rounded-full border border-slate-200/80 dark:border-slate-700/80 shadow-2xs transition cursor-pointer"
          >
            Today
          </button>

          {/* Available Slots Indicator */}
          <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700/80 shadow-2xs text-[11px] font-semibold text-slate-700 dark:text-slate-300">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
            <span>{slots.filter((s) => s.isAvailable).length} Available</span>
          </div>

          {activeCustomer && (
            <div className="flex items-center gap-1 px-3 py-1.5 rounded-full bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200/80 dark:border-emerald-800/60 shadow-2xs text-[11px] font-semibold text-emerald-800 dark:text-emerald-300">
              <span>Patient:</span>
              <span className="font-bold">{activeCustomer.name || activeCustomer.phone}</span>
            </div>
          )}
        </div>
      </div>

      {/* ── 2. DURATION SELECTOR SUB-BAR ── */}
      <div className="px-5 md:px-8 py-3 shrink-0 flex items-center justify-between gap-3 flex-wrap border-b border-slate-100 dark:border-slate-800/60">
        <div className="flex items-center gap-2">
          <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
            Duration:
          </span>
          <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100/80 dark:bg-slate-800/60 border border-slate-200/60 dark:border-slate-700/60">
            {[15, 30, 45, 60].map((mins) => (
              <button
                key={mins}
                onClick={() => setSlotDuration(mins)}
                className={`px-3 py-1 text-xs font-semibold rounded-lg transition cursor-pointer ${
                  slotDuration === mins
                    ? 'bg-white dark:bg-slate-700 text-[#111b21] dark:text-white shadow-2xs font-bold'
                    : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                }`}
              >
                {mins} mins
              </button>
            ))}
          </div>
        </div>

        <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
          Viewing schedule for <span className="font-bold text-slate-800 dark:text-slate-200">{resources.find(r => r.id === selectedResource)?.name}</span>
        </div>
      </div>

      {/* ── 3. BENTO GRID CONTENT CONTAINER ── */}
      <div className="p-5 md:p-8 max-w-6xl w-full mx-auto flex-1 space-y-6">
        {/* Main Slot Grid Bento Card */}
        <div className="bg-white dark:bg-[#0f172a] rounded-3xl border border-slate-200/70 dark:border-slate-800/80 p-6 shadow-bento relative overflow-hidden group">
          {/* Subtle Ambient Hover Glow */}
          <div className="pointer-events-none absolute -top-12 -right-12 w-32 h-32 bg-[#008069]/5 dark:bg-[#008069]/10 rounded-full blur-2xl group-hover:scale-150 transition-transform duration-500" />

          {/* Card Top Title Row */}
          <div className="flex items-center justify-between gap-3 mb-6 relative z-10">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-2xl bg-emerald-50/90 dark:bg-emerald-950/40 border border-emerald-150/60 dark:border-emerald-800/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0 shadow-2xs">
                <CalendarIcon className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-bold text-sm text-slate-900 dark:text-white tracking-tight">
                  Available Consultation Slots
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {new Date(selectedDate).toLocaleDateString('en-IN', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })}
                </p>
              </div>
            </div>

            <div className="text-xs font-mono font-semibold px-3 py-1 rounded-full bg-slate-100/80 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 border border-slate-200/50 dark:border-slate-700/50">
              {slotDuration}m increments
            </div>
          </div>

          {/* Slots Interactive Area */}
          <div className="relative z-10">
            {isLoading ? (
              <div className="py-16 text-center text-xs text-slate-400 flex flex-col items-center justify-center gap-2">
                <Clock className="w-5 h-5 animate-spin text-slate-400" />
                <span>Scanning calendar availability for selected resource...</span>
              </div>
            ) : slots.length === 0 ? (
              <div className="py-16 text-center text-xs text-slate-400">
                No slots configured for this resource on this day. Select another date or resource above.
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3">
                {slots.map((slot, idx) => (
                  <button
                    key={idx}
                    onClick={() => handleOpenBooking(slot)}
                    disabled={!slot.isAvailable}
                    className={`p-3.5 rounded-2xl border transition-all duration-150 flex flex-col items-center justify-center gap-1 relative overflow-hidden group ${
                      slot.isAvailable
                        ? 'border-slate-200/80 dark:border-slate-700/80 bg-slate-50/70 dark:bg-slate-800/50 hover:bg-[#111b21] hover:border-[#111b21] hover:text-white dark:hover:bg-white dark:hover:text-[#111b21] cursor-pointer shadow-2xs hover:shadow-xs active:scale-97'
                        : 'border-slate-200/40 dark:border-slate-800/40 bg-slate-100/40 dark:bg-slate-800/20 text-slate-400 dark:text-slate-600 opacity-60 cursor-not-allowed'
                    }`}
                  >
                    <Clock className={`w-4 h-4 mb-0.5 transition-transform duration-200 ${slot.isAvailable ? 'group-hover:scale-110 text-slate-500 group-hover:text-white dark:group-hover:text-[#111b21]' : 'text-slate-300 dark:text-slate-600'}`} />
                    <span className="text-xs font-bold font-mono tracking-tight">{slot.formattedTime}</span>
                    <span className={`text-[10px] font-semibold ${
                      slot.isAvailable 
                        ? 'text-emerald-600 dark:text-emerald-400 group-hover:text-emerald-200 dark:group-hover:text-emerald-700' 
                        : 'text-slate-400 dark:text-slate-600'
                    }`}>
                      {slot.isAvailable ? 'Click to Book' : 'Reserved'}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* ── BOTTOM INFO BENTO CARDS (2 Columns) ── */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4.5">
          {/* Card 1: WhatsApp Automation */}
          <div className="bg-white dark:bg-[#0f172a] rounded-3xl border border-slate-200/70 dark:border-slate-800/80 p-5 shadow-bento flex flex-col justify-between space-y-4">
            <div className="space-y-3">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-2xl bg-indigo-50/90 dark:bg-indigo-950/40 border border-indigo-150/60 dark:border-indigo-800/60 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0 shadow-2xs">
                  <Sparkles className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-sm text-slate-900 dark:text-white tracking-tight">
                    WhatsApp Automation Sync
                  </h3>
                  <div className="flex items-center gap-1.5 mt-0.5">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                    <span className="text-[10.5px] font-semibold text-slate-500 dark:text-slate-400">
                      Active Webhook Trigger
                    </span>
                  </div>
                </div>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                When a slot is booked, Tharo OS automatically updates the calendar and dispatches an instant WhatsApp confirmation message with GPS location and appointment details.
              </p>
              <div className="flex items-center gap-1.5 flex-wrap pt-1">
                {['Instant Notification', 'Google Cal Sync', '24h SLA Reminder'].map((spec, sIdx) => (
                  <span
                    key={sIdx}
                    className="px-2.5 py-0.5 rounded-lg bg-slate-100/80 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 text-[10.5px] font-semibold border border-slate-200/50 dark:border-slate-700/50"
                  >
                    {spec}
                  </span>
                ))}
              </div>
            </div>
          </div>

          {/* Card 2: Buffer Times & Scheduling Policy */}
          <div className="bg-white dark:bg-[#0f172a] rounded-3xl border border-slate-200/70 dark:border-slate-800/80 p-5 shadow-bento flex flex-col justify-between space-y-4">
            <div className="space-y-3">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-2xl bg-amber-50/90 dark:bg-amber-950/40 border border-amber-150/60 dark:border-amber-800/60 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0 shadow-2xs">
                  <Clock className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-sm text-slate-900 dark:text-white tracking-tight">
                    Buffer Times & Sanity Guard
                  </h3>
                  <div className="flex items-center gap-1.5 mt-0.5">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                    <span className="text-[10.5px] font-semibold text-slate-500 dark:text-slate-400">
                      Zero Double-Booking
                    </span>
                  </div>
                </div>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                Dynamic concurrency locks prevent race conditions during simultaneous WhatsApp chat bookings. Built-in 10m buffers safeguard doctor turnaround time.
              </p>
              <div className="flex items-center gap-1.5 flex-wrap pt-1">
                {['Concurrency Lock', 'Buffer Protection', 'Doctor Safe'].map((spec, sIdx) => (
                  <span
                    key={sIdx}
                    className="px-2.5 py-0.5 rounded-lg bg-slate-100/80 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 text-[10.5px] font-semibold border border-slate-200/50 dark:border-slate-700/50"
                  >
                    {spec}
                  </span>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* ── 4. STUDIO UI BOOKING MODAL ── */}
      {bookingSlot && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm p-4 animate-fade-in">
          <div className="bg-white dark:bg-[#0f172a] rounded-3xl shadow-2xl max-w-md w-full overflow-hidden border border-slate-200/80 dark:border-slate-800 animate-stagger-settle">
            {/* Modal Header */}
            <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800/80 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-[#111b21] dark:bg-white text-white dark:text-[#111b21] flex items-center justify-center font-bold">
                  <CalendarIcon className="w-4 h-4" />
                </div>
                <div>
                  <h2 className="text-sm font-bold text-slate-900 dark:text-white">Book Appointment</h2>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">{resources.find(r => r.id === selectedResource)?.name}</p>
                </div>
              </div>
              <button
                onClick={() => setBookingSlot(null)}
                className="w-8 h-8 rounded-full flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleConfirmBooking} className="p-6 space-y-4">
              {bookingError && (
                <div className="p-3 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800/60 rounded-2xl text-xs text-red-700 dark:text-red-300 flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 text-red-600" />
                  <span>{bookingError}</span>
                </div>
              )}

              {bookingSuccess && (
                <div className="p-3 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/60 rounded-2xl text-xs text-emerald-700 dark:text-emerald-300 flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
                  <span>{bookingSuccess}</span>
                </div>
              )}

              {/* Time Capsule Summary */}
              <div className="p-3.5 bg-slate-50 dark:bg-slate-800/50 rounded-2xl border border-slate-200/60 dark:border-slate-700/60 text-xs flex justify-between items-center">
                <div>
                  <span className="text-slate-500 dark:text-slate-400 font-medium text-[11px]">Selected Time:</span>
                  <div className="font-bold text-slate-900 dark:text-white font-mono text-sm mt-0.5">
                    {bookingSlot.formattedTime} ({selectedDate})
                  </div>
                </div>
                <div className="text-right">
                  <span className="text-slate-500 dark:text-slate-400 font-medium text-[11px]">Duration:</span>
                  <div className="font-bold text-slate-900 dark:text-white mt-0.5">{slotDuration} mins</div>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  Customer / Patient Name
                </label>
                <input
                  type="text"
                  value={custName}
                  onChange={(e) => setCustName(e.target.value)}
                  className="w-full px-3.5 py-2 text-xs bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/80 rounded-xl focus:outline-none focus:border-slate-400 dark:focus:border-slate-500 text-slate-900 dark:text-white transition"
                  placeholder="e.g. Rahul Sharma"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  Customer WhatsApp Phone
                </label>
                <input
                  type="text"
                  value={custPhone}
                  onChange={(e) => setCustPhone(e.target.value)}
                  className="w-full px-3.5 py-2 text-xs bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/80 rounded-xl focus:outline-none focus:border-slate-400 dark:focus:border-slate-500 text-slate-900 dark:text-white transition"
                  placeholder="+919876543210"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  Service / Purpose of Visit
                </label>
                <input
                  type="text"
                  value={serviceName}
                  onChange={(e) => setServiceName(e.target.value)}
                  className="w-full px-3.5 py-2 text-xs bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/80 rounded-xl focus:outline-none focus:border-slate-400 dark:focus:border-slate-500 text-slate-900 dark:text-white transition"
                  required
                />
              </div>

              <div className="pt-3 flex items-center justify-end gap-2 border-t border-slate-100 dark:border-slate-800/80">
                <button
                  type="button"
                  onClick={() => setBookingSlot(null)}
                  disabled={isSubmitting}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="flex items-center gap-1.5 px-5 py-2 text-xs font-bold text-white bg-[#111b21] hover:bg-black dark:bg-white dark:text-[#111b21] dark:hover:bg-slate-100 rounded-xl shadow-xs transition disabled:opacity-50 cursor-pointer active:scale-97"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>{isSubmitting ? 'Confirming...' : 'Confirm & Send WhatsApp'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

