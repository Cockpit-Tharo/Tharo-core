'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { SalonDatePicker } from '../shared/SalonDatePicker';
import { SalonSelect } from '../shared/SalonSelect';
import {
  SalonValidationPopover,
  SalonValidationError,
  validateSalonFormContainer,
} from '../shared/SalonValidationPopover';
import {
  Calendar,
  CheckCircle2,
  Clock,
  Phone,
  Scissors,
  User,
  AlertCircle,
  RefreshCw
} from 'lucide-react';

interface PublicSalonService {
  _id?: string;
  id?: string;
  name: string;
  category: string;
  price: number;
  durationMinutes: number;
}

interface PublicSalonStylist {
  _id?: string;
  id?: string;
  name: string;
  role: string;
  specialties?: string[];
  chairNumber?: string;
  status?: 'available' | 'in_chair' | 'break' | 'off_duty';
}

interface BookedSlot {
  stylistName: string;
  scheduledTime: string;
  durationMinutes: number;
  status: string;
}

const OPERATING_HOURS = [8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20];

const toLocalIsoDate = (d: Date) => {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
};

interface SalonPublicBookingPageProps {
  salonSlug?: string;
}

export default function SalonPublicBookingPage({ salonSlug = 'tharo-salon' }: SalonPublicBookingPageProps) {
  const [salonName, setSalonName] = useState('Tharo Salon & Spa');
  const [workingHours, setWorkingHours] = useState('Mon - Sun: 08:00 AM - 08:00 PM');
  const [services, setServices] = useState<PublicSalonService[]>([]);
  const [stylists, setStylists] = useState<PublicSalonStylist[]>([]);
  const [bookedSlots, setBookedSlots] = useState<BookedSlot[]>([]);
  const [loading, setLoading] = useState(true);

  const [selectedDate, setSelectedDate] = useState(() => toLocalIsoDate(new Date()));
  const [selectedServiceId, setSelectedServiceId] = useState('');
  const [selectedStylist, setSelectedStylist] = useState('');
  const [selectedTimeStr, setSelectedTimeStr] = useState('10:00');
  const [clientName, setClientName] = useState('');
  const [clientPhone, setClientPhone] = useState('+91 ');
  const [notes, setNotes] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isClosedDate, setIsClosedDate] = useState(false);
  const [closedReason, setClosedReason] = useState<string | null>(null);
  const [validationIssue, setValidationIssue] = useState<SalonValidationError | null>(null);
  const bookingFormRef = useRef<HTMLFormElement | null>(null);
  const [confirmedAppt, setConfirmedAppt] = useState<{
    clientName: string;
    serviceName: string;
    stylistName: string;
    date: string;
    timeStr: string;
    price: number;
  } | null>(null);

  // Read URL pre-selections once on mount (?serviceId=...&service=...&stylist=...&date=...)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const paramDate = params.get('date');
    const paramServiceId = params.get('serviceId');
    const paramStylist = params.get('stylist');
    queueMicrotask(() => {
      if (paramDate && /^\d{4}-\d{2}-\d{2}$/.test(paramDate)) setSelectedDate(paramDate);
      if (paramServiceId) setSelectedServiceId(paramServiceId);
      if (paramStylist) setSelectedStylist(paramStylist);
    });
  }, []);

  useEffect(() => {
    let active = true;
    const loadInfo = async () => {
      setLoading(true);
      try {
        const res = await fetch(
          `/api/salon/public/info?slug=${encodeURIComponent(salonSlug)}&date=${encodeURIComponent(selectedDate)}`
        );
        const data = await res.json();
        if (!active) return;
        if (data?.success && data.salon) {
          setSalonName(data.salon.name || 'Salon & Spa');
          setWorkingHours(data.salon.workingHours || 'Mon - Sun: 08:00 AM - 08:00 PM');
          const closedFlag = Boolean(
            data.salon.isClosedDate ?? data.salon.isClosedToday ?? data.salon.isClosed
          );
          setIsClosedDate(closedFlag);
          setClosedReason(closedFlag ? (data.salon.closedReason || 'Scheduled Salon Holiday / Weekly Off') : null);
          const loadedServices: PublicSalonService[] =
            (Array.isArray(data.services) ? data.services : data.salon.services) || [];
          const loadedStylists: PublicSalonStylist[] =
            (Array.isArray(data.stylists) ? data.stylists : data.salon.stylists) || [];
          const loadedBookedSlots: BookedSlot[] =
            (Array.isArray(data.bookedSlots) ? data.bookedSlots : data.salon.bookedSlots) || [];
          setServices(loadedServices);
          setStylists(loadedStylists);
          setBookedSlots(loadedBookedSlots);

          const params = typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : null;
          const paramServiceId = params?.get('serviceId') || '';
          const paramStylist = params?.get('stylist') || '';

          if (loadedServices.length > 0) {
            const firstId = loadedServices[0]._id || loadedServices[0].id || loadedServices[0].name;
            setSelectedServiceId(prev => prev || paramServiceId || firstId);
          }
          if (loadedStylists.length > 0) {
            const firstAvail = loadedStylists.find(s => s.status !== 'off_duty') || loadedStylists[0];
            setSelectedStylist(prev => prev || paramStylist || firstAvail.name);
          }
        } else {
          setErrorMsg(data?.error || 'Could not load salon schedule for the selected date.');
        }
      } catch {
        // Ignore network transient failure
      } finally {
        if (active) setLoading(false);
      }
    };
    loadInfo();
    return () => {
      active = false;
    };
  }, [salonSlug, selectedDate]);

  const activeService = useMemo(() => {
    return (
      services.find(s => (s._id || s.id || s.name) === selectedServiceId) ||
      services[0] ||
      null
    );
  }, [services, selectedServiceId]);

  const activeStylistObj = useMemo(() => {
    return stylists.find(s => s.name === selectedStylist);
  }, [stylists, selectedStylist]);

  const isSelectedStylistAbsent = activeStylistObj?.status === 'off_duty';

  const checkHourBusy = (hour: number) => {
    if (!selectedStylist) return false;
    const slotStartMin = hour * 60;
    const slotEndMin = (hour + 1) * 60;
    return bookedSlots.some(b => {
      if (b.stylistName !== selectedStylist || b.status === 'cancelled') return false;
      const d = new Date(b.scheduledTime);
      const bStart = d.getHours() * 60 + d.getMinutes();
      const bEnd = bStart + (b.durationMinutes || 45);
      return slotStartMin < bEnd && slotEndMin > bStart;
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setValidationIssue(null);
    const issue = bookingFormRef.current
      ? validateSalonFormContainer(bookingFormRef.current)
      : null;
    if (issue) {
      setValidationIssue(issue);
      return;
    }
    if (isClosedDate) {
      setErrorMsg(closedReason ? `Salon closed: ${closedReason}. Choose another date.` : 'Salon is closed on this date. Please pick another day.');
      return;
    }
    if (!activeService) {
      setErrorMsg('Please select an available salon service.');
      return;
    }
    if (isSelectedStylistAbsent) {
      setErrorMsg(`${selectedStylist} is currently absent. Please select an available stylist.`);
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/salon/public/book', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          slug: salonSlug,
          clientName: clientName.trim(),
          clientPhone: clientPhone.trim(),
          serviceId: activeService._id || activeService.id,
          serviceName: activeService.name,
          stylistId: activeStylistObj?._id || activeStylistObj?.id,
          stylistName: selectedStylist,
          price: activeService.price,
          durationMinutes: activeService.durationMinutes,
          date: selectedDate,
          timeSlot: selectedTimeStr,
          timeStr: selectedTimeStr,
          notes
        })
      });
      const data = await res.json();
      if (!res.ok || !data?.success) {
        setErrorMsg(data?.error || 'Could not confirm booking. Please pick another slot.');
        return;
      }
      setConfirmedAppt({
        clientName: clientName.trim(),
        serviceName: activeService.name,
        stylistName: selectedStylist,
        date: selectedDate,
        timeStr: selectedTimeStr,
        price: activeService.price
      });
    } catch {
      setErrorMsg('Network error while booking. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 py-8 px-4">
      <div className="max-w-xl mx-auto space-y-4">
        {/* Salon Header */}
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-slate-900 text-white flex items-center justify-center shrink-0">
              <Scissors className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-base sm:text-lg font-bold text-slate-900">{salonName}</h1>
              <p className="text-xs text-slate-500">{workingHours}</p>
            </div>
          </div>
          {loading && <RefreshCw className="w-4 h-4 text-slate-400 animate-spin shrink-0" />}
        </div>

        {confirmedAppt ? (
          <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-2xs space-y-4 text-center">
            <div className="w-12 h-12 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 flex items-center justify-center mx-auto">
              <CheckCircle2 className="w-6 h-6" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">Appointment Confirmed</h2>
              <p className="text-xs text-slate-500 mt-1">
                We have reserved your chair and logged it directly in the salon schedule.
              </p>
            </div>
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-left text-xs space-y-2">
              <div className="flex justify-between"><span className="text-slate-500">Client</span><span className="font-bold">{confirmedAppt.clientName}</span></div>
              <div className="flex justify-between"><span className="text-slate-500">Service</span><span className="font-bold">{confirmedAppt.serviceName}</span></div>
              <div className="flex justify-between"><span className="text-slate-500">Stylist</span><span className="font-bold">{confirmedAppt.stylistName}</span></div>
              <div className="flex justify-between"><span className="text-slate-500">Date & Time</span><span className="tabular-nums font-bold">{confirmedAppt.date} · {confirmedAppt.timeStr}</span></div>
              <div className="flex justify-between"><span className="text-slate-500">Total</span><span className="tabular-nums font-bold">₹{confirmedAppt.price}</span></div>
            </div>
            <button
              type="button"
              onClick={() => setConfirmedAppt(null)}
              className="px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold cursor-pointer"
            >
              Book Another Appointment
            </button>
          </div>
        ) : (
          <form
            ref={bookingFormRef}
            noValidate
            onSubmit={handleSubmit}
            className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs space-y-4 text-xs"
          >
            {isClosedDate && (
              <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-amber-700 shrink-0" />
                <span>
                  Closed on {selectedDate} ({closedReason || 'Salon Holiday / Weekly Off'}). Please pick another date to book.
                </span>
              </div>
            )}
            {errorMsg && (
              <div className="p-3 rounded-xl bg-slate-100 border border-slate-300 text-slate-800 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-slate-700 shrink-0" />
                <span>{errorMsg}</span>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
              <div className="flex flex-col justify-end">
                <label className="text-[11px] font-semibold text-slate-700 block mb-1">
                  <User className="w-3 h-3 inline mr-1" />Your Name *
                </label>
                <input
                  type="text"
                  required
                  placeholder="Priya Sharma"
                  value={clientName}
                  onChange={e => setClientName(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs focus:outline-none focus:ring-1 focus:ring-slate-400"
                />
              </div>
              <div className="flex flex-col justify-end">
                <label className="text-[11px] font-semibold text-slate-700 block mb-1">
                  <Phone className="w-3 h-3 inline mr-1" />WhatsApp Phone *
                </label>
                <input
                  type="tel"
                  required
                  data-salon-phone="true"
                  placeholder="+91 98765 43210"
                  value={clientPhone}
                  onChange={e => setClientPhone(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs tabular-nums focus:outline-none focus:ring-1 focus:ring-slate-400"
                />
              </div>
            </div>

            <div>
              <label className="text-[11px] font-semibold text-slate-700 block mb-1">
                Select Service *
              </label>
              <SalonSelect
                value={selectedServiceId}
                onChange={e => setSelectedServiceId(e.target.value)}
                required
                className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs text-slate-900"
              >
                {services.map(srv => {
                  const id = srv._id || srv.id || srv.name;
                  return (
                    <option key={id} value={id}>
                      {srv.name} — ₹{srv.price} ({srv.durationMinutes} mins)
                    </option>
                  );
                })}
              </SalonSelect>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
              <div className="flex flex-col justify-end">
                <label className="text-[11px] font-semibold text-slate-700 block mb-1">
                  Select Stylist *
                </label>
                <SalonSelect
                  value={selectedStylist}
                  onChange={e => setSelectedStylist(e.target.value)}
                  required
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs text-slate-900"
                >
                  {stylists.map(st => (
                    <option key={st._id || st.id || st.name} value={st.name} disabled={st.status === 'off_duty'}>
                      {st.name} {st.status === 'off_duty' ? '(Absent Today)' : `(${st.role})`}
                    </option>
                  ))}
                </SalonSelect>
              </div>
              <div className="flex flex-col justify-end">
                <label className="text-[11px] font-semibold text-slate-700 block mb-1">
                  <Calendar className="w-3 h-3 inline mr-1" />Preferred Date *
                </label>
                <SalonDatePicker
                  value={selectedDate}
                  onChange={e => setSelectedDate(e.target.value)}
                  align="right"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs tabular-nums focus:outline-none cursor-pointer"
                />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-[11px] font-semibold text-slate-700">
                  <Clock className="w-3 h-3 inline mr-1" />Available Time Slots *
                </label>
                <span className="text-[10px] text-slate-400">Crossed slots are already booked</span>
              </div>
              {isClosedDate ? (
                <div className="p-3 rounded-xl bg-amber-50/70 border border-amber-200 text-xs text-amber-800 text-center">
                  Online slots are paused on {selectedDate}. Select an open date above.
                </div>
              ) : isSelectedStylistAbsent ? (
                <div className="p-3 rounded-xl bg-slate-100 border border-slate-200 text-xs text-slate-600 text-center">
                  {selectedStylist} is marked Absent today. Please choose another stylist.
                </div>
              ) : (
                <div className="grid grid-cols-4 sm:grid-cols-6 gap-1.5">
                  {OPERATING_HOURS.map(hour => {
                    const timeStr = `${String(hour).padStart(2, '0')}:00`;
                    const busy = checkHourBusy(hour);
                    const isSelected = selectedTimeStr === timeStr;
                    if (busy) {
                      return (
                        <div
                          key={hour}
                          className="py-1.5 px-2 rounded-lg text-center text-[10.5px] tabular-nums bg-slate-100 text-slate-400 line-through select-none cursor-not-allowed border border-slate-200/60"
                        >
                          {timeStr}
                        </div>
                      );
                    }
                    return (
                      <button
                        key={hour}
                        type="button"
                        onClick={() => setSelectedTimeStr(timeStr)}
                        className={`py-1.5 px-2 rounded-lg text-center text-[10.5px] tabular-nums font-semibold border cursor-pointer transition ${
                          isSelected
                            ? 'bg-slate-900 text-white border-slate-900'
                            : 'bg-white text-slate-800 border-slate-200 hover:border-slate-400'
                        }`}
                      >
                        {timeStr}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <div>
              <label className="text-[11px] font-semibold text-slate-700 block mb-1">Notes (Optional)</label>
              <input
                type="text"
                placeholder="Style preference or scalp sensitivity..."
                value={notes}
                onChange={e => setNotes(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs focus:outline-none"
              />
            </div>

            <div className="pt-3 border-t border-slate-200 flex items-center justify-between">
              <div>
                <span className="text-slate-500">Total: </span>
                <span className="tabular-nums font-bold text-slate-900">
                  {activeService ? `₹${activeService.price}` : '—'}
                </span>
              </div>
              <button
                type="submit"
                disabled={submitting || isClosedDate || isSelectedStylistAbsent || !activeService}
                className="px-5 py-2 rounded-xl bg-slate-900 hover:bg-black text-white font-bold text-xs transition cursor-pointer disabled:opacity-50"
              >
                {submitting ? 'Booking...' : 'Confirm Appointment'}
              </button>
            </div>
          </form>
        )}

        <SalonValidationPopover
          error={validationIssue}
          onDismiss={() => setValidationIssue(null)}
        />
      </div>
    </div>
  );
}

