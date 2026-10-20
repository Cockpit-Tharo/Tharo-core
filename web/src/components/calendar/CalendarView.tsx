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
  X
} from 'lucide-react';

interface CalendarViewProps {
  tenant: Tenant | null;
  activeCustomer: Customer | null;
  onRefreshWallet?: () => void;
}

export const CalendarView: React.FC<CalendarViewProps> = ({
  tenant,
  activeCustomer,
  onRefreshWallet,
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
  const [custPhone, setCustPhone] = useState(activeCustomer?.phone || '+919876543210');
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
    setCustName(activeCustomer?.name || 'Rahul Verma');
    setCustPhone(activeCustomer?.phone || '+919876543210');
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
    <div className="flex-1 flex flex-col h-full bg-[#f0f2f5] select-none overflow-hidden">
      {/* Top Header */}
      <div className="px-4 py-2.5 sm:px-6 border-b border-[#e9edef] bg-white flex flex-wrap items-center justify-between gap-2.5 shrink-0 shadow-xs">
        <div className="flex items-center gap-2.5">
          <div className="flex items-center gap-2">
            <CalendarIcon className="w-5 h-5 text-[#008069]" />
            <h1 className="text-[15px] sm:text-[17px] font-bold text-[#111b21] tracking-tight">
              Appointment & Slot Engine
            </h1>
          </div>
          <span className="text-xs px-2.5 py-0.5 rounded-full bg-[#e9edef] text-[#54656f] font-mono">
            {slots.filter((s) => s.isAvailable).length} slots
          </span>
        </div>

        {/* Date Selector Controls */}
        <div className="flex items-center gap-2 flex-wrap">
          <div className="flex items-center bg-[#f0f2f5] rounded-lg p-0.5 border border-[#d1d7db]">
            <button
              onClick={() => handleShiftDate(-1)}
              className="p-1 hover:bg-white rounded-md text-[#54656f] transition"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <input
              type="date"
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
              className="px-2 py-0.5 text-xs bg-transparent border-0 font-medium text-[#111b21] focus:outline-none"
            />
            <button
              onClick={() => handleShiftDate(1)}
              className="p-1 hover:bg-white rounded-md text-[#54656f] transition"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          <button
            onClick={() => setSelectedDate(new Date().toISOString().split('T')[0])}
            className="px-2.5 py-1 text-xs font-medium text-[#111b21] bg-[#f0f2f5] hover:bg-[#e9edef] rounded-lg border border-[#d1d7db] transition"
          >
            Today
          </button>
        </div>
      </div>

      {/* Main Content Area (Smoothly scrollable on mobile, split-pane on desktop) */}
      <div className="flex-1 flex flex-col md:flex-row overflow-y-auto md:overflow-hidden p-3 md:p-4 gap-3 sm:gap-4 pb-24 md:pb-4">
        {/* Left Side: Resource & Filter Selection */}
        <div className="w-full md:w-72 bg-white rounded-xl border border-[#e9edef] shadow-xs p-3.5 sm:p-4 flex flex-col md:h-full md:overflow-y-auto shrink-0 space-y-3 sm:space-y-4">
          <div>
            <label className="block text-[11px] font-semibold text-[#54656f] uppercase mb-1.5 sm:mb-2">
              Practitioner / Resource
            </label>
            {/* Mobile native dropdown */}
            <div className="md:hidden">
              <select
                value={selectedResource}
                onChange={(e) => setSelectedResource(e.target.value)}
                className="w-full p-2.5 rounded-lg border border-[#d1d7db] bg-[#f0f2f5] text-xs font-semibold text-[#111b21] focus:bg-white focus:border-[#008069] outline-none"
              >
                {resources.map((res) => (
                  <option key={res.id} value={res.id}>
                    {res.name}
                  </option>
                ))}
              </select>
            </div>

            {/* Desktop practitioner list */}
            <div className="hidden md:block space-y-1.5">
              {resources.map((res) => {
                const isSelected = selectedResource === res.id;
                return (
                  <button
                    key={res.id}
                    onClick={() => setSelectedResource(res.id)}
                    className={`w-full text-left p-2.5 rounded-lg border text-xs font-medium transition ${
                      isSelected
                        ? 'border-[#008069] bg-[#008069]/5 text-[#008069]'
                        : 'border-[#e9edef] text-[#111b21] hover:bg-[#f5f6f6]'
                    }`}
                  >
                    {res.name}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-[#54656f] uppercase mb-1.5 sm:mb-2">
              Slot Duration
            </label>
            <div className="grid grid-cols-3 gap-1 bg-[#f0f2f5] p-1 rounded-lg">
              {[15, 30, 45].map((mins) => (
                <button
                  key={mins}
                  onClick={() => setSlotDuration(mins)}
                  className={`py-1 text-xs font-medium rounded transition ${
                    slotDuration === mins
                      ? 'bg-white text-[#008069] shadow-xs font-semibold'
                      : 'text-[#54656f] hover:text-[#111b21]'
                  }`}
                >
                  {mins} min
                </button>
              ))}
            </div>
          </div>

          <div className="p-3 bg-[#e9edef]/60 rounded-xl border border-[#d1d7db] text-xs space-y-1 text-[#54656f] hidden sm:block">
            <div className="font-semibold text-[#111b21]">WhatsApp Automation:</div>
            <p>
              When a booking is confirmed, Tharo OS automatically updates the calendar and delivers an immediate WhatsApp confirmation to the patient with location and appointment details.
            </p>
          </div>
        </div>

        {/* Right Side: Available Slots Grid (Scrolls naturally on mobile, internal scroll on desktop) */}
        <div className="w-full md:flex-1 bg-white rounded-xl border border-[#e9edef] shadow-xs flex flex-col md:overflow-hidden shrink-0 md:shrink">
          <div className="h-10 px-4 border-b border-[#e9edef] bg-[#f0f2f5] flex items-center justify-between shrink-0">
            <span className="text-xs font-semibold text-[#111b21]">
              Daily Schedule for {new Date(selectedDate).toLocaleDateString('en-IN', { weekday: 'short', month: 'short', day: 'numeric' })}
            </span>
            <div className="flex items-center gap-3 text-[11px] font-medium text-[#54656f]">
              <span className="flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded-full bg-[#008069]"></span>
                <span>Available</span>
              </span>
              <span className="flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded-full bg-[#d1d7db]"></span>
                <span>Booked</span>
              </span>
            </div>
          </div>

          <div className="p-3.5 sm:p-5 md:flex-1 md:overflow-y-auto">
            {isLoading ? (
              <div className="py-12 text-center text-xs text-[#8696a0]">
                Scanning calendar availability...
              </div>
            ) : slots.length === 0 ? (
              <div className="py-12 text-center text-xs text-[#8696a0]">
                No slots configured for this resource on this day.
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-2.5 sm:gap-3">
                {slots.map((slot, idx) => (
                  <button
                    key={idx}
                    onClick={() => handleOpenBooking(slot)}
                    disabled={!slot.isAvailable}
                    className={`p-3 rounded-xl border flex flex-col items-center justify-center gap-1 transition ${
                      slot.isAvailable
                        ? 'border-[#008069]/40 bg-[#008069]/5 hover:bg-[#008069] text-[#008069] hover:text-white group cursor-pointer shadow-xs'
                        : 'border-[#e9edef] bg-[#f5f6f6] text-[#8696a0] cursor-not-allowed opacity-60'
                    }`}
                  >
                    <Clock className="w-4 h-4 mb-0.5 group-hover:scale-110 transition" />
                    <span className="text-xs font-bold font-mono">{slot.formattedTime}</span>
                    <span className="text-[10px] font-medium">
                      {slot.isAvailable ? 'Click to Book' : 'Reserved'}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Booking Modal */}
      {bookingSlot && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm p-4">
          <div className="bg-white rounded-xl shadow-2xl max-w-md w-full overflow-hidden border border-[#e9edef]">
            <div className="px-5 py-3.5 border-b border-[#e9edef] flex items-center justify-between bg-[#f0f2f5]">
              <div className="flex items-center gap-2">
                <CalendarIcon className="w-4 h-4 text-[#008069]" />
                <h2 className="text-[15px] font-semibold text-[#111b21]">Book Appointment</h2>
              </div>
              <button
                onClick={() => setBookingSlot(null)}
                className="w-7 h-7 rounded-full flex items-center justify-center text-[#54656f] hover:bg-[#e9edef] transition"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleConfirmBooking} className="p-5 space-y-4">
              {bookingError && (
                <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-700 flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 text-red-600" />
                  <span>{bookingError}</span>
                </div>
              )}

              {bookingSuccess && (
                <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-lg text-xs text-emerald-700 flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
                  <span>{bookingSuccess}</span>
                </div>
              )}

              <div className="p-3 bg-[#f0f2f5] rounded-lg border border-[#e9edef] text-xs flex justify-between items-center">
                <div>
                  <span className="text-[#54656f]">Selected Time:</span>
                  <div className="font-bold text-[#111b21] font-mono text-sm">
                    {bookingSlot.formattedTime} ({selectedDate})
                  </div>
                </div>
                <div className="text-right">
                  <span className="text-[#54656f]">Duration:</span>
                  <div className="font-bold text-[#111b21]">{slotDuration} mins</div>
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-[#54656f] uppercase mb-1">
                  Customer / Patient Name
                </label>
                <input
                  type="text"
                  value={custName}
                  onChange={(e) => setCustName(e.target.value)}
                  className="w-full px-3 py-1.5 text-xs border border-[#d1d7db] rounded-lg focus:outline-none focus:border-[#008069]"
                  required
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-[#54656f] uppercase mb-1">
                  Customer WhatsApp Phone
                </label>
                <input
                  type="text"
                  value={custPhone}
                  onChange={(e) => setCustPhone(e.target.value)}
                  className="w-full px-3 py-1.5 text-xs border border-[#d1d7db] rounded-lg focus:outline-none focus:border-[#008069]"
                  required
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-[#54656f] uppercase mb-1">
                  Service / Purpose of Visit
                </label>
                <input
                  type="text"
                  value={serviceName}
                  onChange={(e) => setServiceName(e.target.value)}
                  className="w-full px-3 py-1.5 text-xs border border-[#d1d7db] rounded-lg focus:outline-none focus:border-[#008069]"
                  required
                />
              </div>

              <div className="pt-2 flex items-center justify-end gap-2 border-t border-[#e9edef]">
                <button
                  type="button"
                  onClick={() => setBookingSlot(null)}
                  disabled={isSubmitting}
                  className="px-3 py-1.5 text-xs text-[#54656f] hover:bg-[#e9edef] rounded-md transition"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="flex items-center gap-1 px-4 py-1.5 text-xs font-medium text-white bg-[#008069] hover:bg-[#00725c] rounded-md transition disabled:opacity-50"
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
