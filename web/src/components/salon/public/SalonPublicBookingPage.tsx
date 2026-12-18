'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { SalonDatePicker } from '../shared/SalonDatePicker';
import { SalonSelect } from '../shared/SalonSelect';
import { useMobileKeyboardViewport } from '@/hooks/useMobileKeyboardViewport';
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
import {
  QUARTER_OFFSETS,
  formatMinutesToHHMM,
  formatTimeRangeFromMinutes,
  parseHHMMToMinutes,
} from '@/lib/scheduleGrid';
import {
  SalonHoliday,
  evaluateSalonHolidayOnDate,
  isIntervalBlockedByHoliday,
} from '@/lib/salonHolidays';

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

const DEFAULT_OPERATING_HOURS = [9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19];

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
  useMobileKeyboardViewport();
  const [salonName, setSalonName] = useState('Tharo Salon & Spa');
  const [workingHours, setWorkingHours] = useState('09:00 - 20:00 (Asia/Kolkata)');
  const [businessHours, setBusinessHours] = useState<{ start: string; end: string; timezone?: string }>({
    start: '09:00',
    end: '20:00',
    timezone: 'Asia/Kolkata',
  });
  const [holidays, setHolidays] = useState<SalonHoliday[]>([]);
  const [weeklyOffDays, setWeeklyOffDays] = useState<number[]>([]);
  const [holidayWorkOverrides, setHolidayWorkOverrides] = useState<string[]>([]);
  const [services, setServices] = useState<PublicSalonService[]>([]);
  const [stylists, setStylists] = useState<PublicSalonStylist[]>([]);
  const [bookedSlots, setBookedSlots] = useState<BookedSlot[]>([]);
  const [loading, setLoading] = useState(true);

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
  const [selectedDate, setSelectedDate] = useState(() => toLocalIsoDate(new Date()));
  const didAutoAdvanceDateRef = useRef(false);
  const [selectedServiceId, setSelectedServiceId] = useState('');
  const [selectedStylist, setSelectedStylist] = useState('');
  const [selectedTimeStr, setSelectedTimeStr] = useState('10:00');
  const [clientName, setClientName] = useState('');
  const [clientPhone, setClientPhone] = useState('+91 ');
  const [notes, setNotes] = useState('');
  const [waitlistId, setWaitlistId] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [joiningWaitlist, setJoiningWaitlist] = useState(false);
  const [showWaitlistForm, setShowWaitlistForm] = useState(false);
  const [waitlistPreferredTime, setWaitlistPreferredTime] = useState('Morning (10:00 AM - 1:00 PM)');
  const [waitlistConfirmation, setWaitlistConfirmation] = useState<{
    clientName: string;
    serviceName: string;
    stylistName: string;
    requestedDate: string;
    preferredTime: string;
    alreadyQueued?: boolean;
  } | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isClosedDate, setIsClosedDate] = useState(false);
  const [closedReason, setClosedReason] = useState<string | null>(null);
  const [closedWindow, setClosedWindow] = useState<{ name: string; closedFrom: string; closedTo: string } | null>(null);
  const [validationIssue, setValidationIssue] = useState<SalonValidationError | null>(null);
  const bookingFormRef = useRef<HTMLFormElement | null>(null);
  const [confirmedAppt, setConfirmedAppt] = useState<{
    clientName: string;
    serviceName: string;
    stylistName: string;
    date: string;
    timeStr: string;
    price: number;
    waitlistUpdated?: boolean;
  } | null>(null);

  // Read URL pre-selections once on mount (?waitlistId=...&serviceId=...&service=...&stylist=...&date=...&name=...&phone=...)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const paramDate = params.get('date');
    const paramServiceId = params.get('serviceId');
    const paramStylist = params.get('stylist');
    const paramName = params.get('name');
    const paramPhone = params.get('phone');
    const paramWaitlistId = params.get('waitlistId');
    queueMicrotask(() => {
      if (paramDate && /^\d{4}-\d{2}-\d{2}$/.test(paramDate)) setSelectedDate(paramDate);
      if (paramServiceId) setSelectedServiceId(paramServiceId);
      if (paramStylist && !paramStylist.toLowerCase().includes('any')) setSelectedStylist(paramStylist);
      if (paramName) setClientName(paramName);
      if (paramPhone) setClientPhone(paramPhone);
      if (paramWaitlistId) setWaitlistId(paramWaitlistId);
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
          const loadedHours = data.salon.businessHours || {
            start: '09:00',
            end: '20:00',
            timezone: 'Asia/Kolkata',
          };
          if (data.salon.businessHours) {
            setBusinessHours(data.salon.businessHours);
          }
          setWorkingHours(data.salon.workingHours || '09:00 - 20:00 (Asia/Kolkata)');
          const loadedHolidays: SalonHoliday[] = Array.isArray(data.salon.holidays) ? data.salon.holidays : [];
          const loadedWeeklyOffs: number[] = Array.isArray(data.salon.weeklyOffDays) ? data.salon.weeklyOffDays : [];
          const loadedOverrides: string[] = Array.isArray(data.salon.holidayWorkOverrides) ? data.salon.holidayWorkOverrides : [];
          setHolidays(loadedHolidays);
          setWeeklyOffDays(loadedWeeklyOffs);
          setHolidayWorkOverrides(loadedOverrides);
          const closedFlag = Boolean(
            data.salon.isClosedDate ?? data.salon.isClosedToday ?? data.salon.isClosed
          );
          setIsClosedDate(closedFlag);
          setClosedReason(closedFlag ? (data.salon.closedReason || 'Scheduled Salon Holiday / Weekly Off') : null);
          setClosedWindow(data.salon.closedWindow || null);

          if (!didAutoAdvanceDateRef.current) {
            didAutoAdvanceDateRef.current = true;
            const now = new Date();
            const currentTodayIso = toLocalIsoDate(now);
            const currentNowMin = now.getHours() * 60 + now.getMinutes();
            const endMin = parseHHMMToMinutes(loadedHours.end || '20:00');
            const startMin = parseHHMMToMinutes(loadedHours.start || '09:00');
            const startH = Math.max(0, Math.min(23, Math.floor(startMin / 60)));
            const lastH = Math.max(startH, Math.min(23, Math.ceil(endMin / 60) - 1));
            const todayClosure = evaluateSalonHolidayOnDate(
              currentTodayIso,
              loadedHolidays,
              loadedWeeklyOffs,
              loadedOverrides
            );
            let todayOpen = !todayClosure?.isFullDay;
            if (todayOpen) {
              todayOpen = false;
              for (let h = startH; h <= lastH && !todayOpen; h++) {
                for (const q of QUARTER_OFFSETS) {
                  const m = h * 60 + q;
                  if (
                    m >= currentNowMin &&
                    m + 15 <= endMin &&
                    !isIntervalBlockedByHoliday(m, 15, todayClosure)
                  ) {
                    todayOpen = true;
                    break;
                  }
                }
              }
            }
            const nextDay = new Date(now);
            nextDay.setDate(nextDay.getDate() + 1);
            const minAllowed = todayOpen ? currentTodayIso : toLocalIsoDate(nextDay);
            const currentClosure = evaluateSalonHolidayOnDate(
              selectedDate,
              loadedHolidays,
              loadedWeeklyOffs,
              loadedOverrides
            );
            if (selectedDate < minAllowed || Boolean(currentClosure?.isFullDay || closedFlag)) {
              const startIso = selectedDate >= minAllowed ? selectedDate : minAllowed;
              const [y, mo, da] = startIso.split('-').map(Number);
              const cursor = new Date(y, mo - 1, da);
              let resolved = startIso;
              for (let i = 0; i < 60; i++) {
                const iso = toLocalIsoDate(cursor);
                const cl = evaluateSalonHolidayOnDate(iso, loadedHolidays, loadedWeeklyOffs, loadedOverrides);
                if (!cl?.isFullDay) {
                  resolved = iso;
                  break;
                }
                cursor.setDate(cursor.getDate() + 1);
              }
              if (resolved !== selectedDate) {
                setSelectedDate(resolved);
              }
            }
          }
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
          const paramServiceName = params?.get('service') || '';
          const paramStylist = params?.get('stylist') || '';

          if (loadedServices.length > 0) {
            const matchedByName = paramServiceName
              ? loadedServices.find(
                  s => s.name.trim().toLowerCase() === paramServiceName.trim().toLowerCase()
                )
              : undefined;
            const resolvedParamSvcId =
              (paramServiceId &&
              loadedServices.some(s => (s._id || s.id || s.name) === paramServiceId)
                ? paramServiceId
                : matchedByName?._id || matchedByName?.id || matchedByName?.name) || '';
            const firstId = loadedServices[0]._id || loadedServices[0].id || loadedServices[0].name;
            setSelectedServiceId(prev => prev || resolvedParamSvcId || firstId);
          }
          if (loadedStylists.length > 0) {
            const firstAvail = loadedStylists.find(s => s.status !== 'off_duty') || loadedStylists[0];
            const matchedStylist =
              paramStylist && !paramStylist.toLowerCase().includes('any')
                ? loadedStylists.find(
                    s => s.name.trim().toLowerCase() === paramStylist.trim().toLowerCase()
                  )?.name
                : undefined;
            setSelectedStylist(prev => {
              if (prev && loadedStylists.some(s => s.name === prev)) return prev;
              return matchedStylist || firstAvail.name;
            });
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

  const activeDateClosure = useMemo(
    () => evaluateSalonHolidayOnDate(selectedDate, holidays, weeklyOffDays, holidayWorkOverrides),
    [selectedDate, holidays, weeklyOffDays, holidayWorkOverrides]
  );

  const operatingHours = useMemo(() => {
    const startMin = parseHHMMToMinutes(businessHours.start || '09:00');
    const endMin = parseHHMMToMinutes(businessHours.end || '20:00');
    const startHour = Math.max(0, Math.min(23, Math.floor(startMin / 60)));
    const lastStartHour = Math.max(startHour, Math.min(23, Math.ceil(endMin / 60) - 1));
    const list: number[] = [];
    for (let h = startHour; h <= lastStartHour; h++) {
      list.push(h);
    }
    return list.length > 0 ? list : DEFAULT_OPERATING_HOURS;
  }, [businessHours]);

  const closingMinutes = useMemo(
    () => parseHHMMToMinutes(businessHours.end || '20:00'),
    [businessHours.end]
  );

  const activeDuration = Math.max(10, Number(activeService?.durationMinutes) || 30);

  const hasAnyOpenSlotToday = useMemo(() => {
    const todayClosure = evaluateSalonHolidayOnDate(
      todayIso,
      holidays,
      weeklyOffDays,
      holidayWorkOverrides
    );
    if (todayClosure?.isFullDay) return false;
    for (const h of operatingHours) {
      for (const q of QUARTER_OFFSETS) {
        const startMin = h * 60 + q;
        if (
          startMin >= nowMinutes &&
          startMin + 15 <= closingMinutes &&
          !isIntervalBlockedByHoliday(startMin, 15, todayClosure)
        ) {
          return true;
        }
      }
    }
    return false;
  }, [todayIso, holidays, weeklyOffDays, holidayWorkOverrides, operatingHours, nowMinutes, closingMinutes]);

  const minBookingDate = hasAnyOpenSlotToday ? todayIso : tomorrowIso;

  const selectedStylistBusyIntervals = useMemo(() => {
    if (!selectedStylist) return [];
    const intervals: Array<{ start: number; end: number }> = [];
    for (const b of bookedSlots) {
      if (b.stylistName !== selectedStylist || b.status === 'cancelled') continue;
      const d = new Date(b.scheduledTime);
      const bStart = d.getHours() * 60 + d.getMinutes();
      const bEnd = bStart + (Number(b.durationMinutes) || 45);
      intervals.push({ start: bStart, end: bEnd });
    }
    return intervals;
  }, [bookedSlots, selectedStylist]);

  const isPublicIntervalBlocked = (startMin: number, durationMin: number = activeDuration) => {
    if (isClosedDate) return true;
    if (selectedDate < todayIso) return true;
    if (selectedDate === todayIso && startMin < nowMinutes) return true;
    const endMin = startMin + durationMin;
    if (endMin > closingMinutes) return true;
    if (isIntervalBlockedByHoliday(startMin, durationMin, activeDateClosure)) return true;
    if (closedWindow) {
      const wStart = parseHHMMToMinutes(closedWindow.closedFrom);
      const wEnd = parseHHMMToMinutes(closedWindow.closedTo);
      if (wEnd > wStart && startMin < wEnd && endMin > wStart) return true;
    }
    if (!selectedStylist) return false;
    return selectedStylistBusyIntervals.some(
      (b) => startMin < b.end && endMin > b.start
    );
  };

  const checkHourBusy = (hour: number) =>
    QUARTER_OFFSETS.every(q => isPublicIntervalBlocked(hour * 60 + q, activeDuration));

  const getFirstOpenQuarterInHour = (hour: number): string | null => {
    for (const q of QUARTER_OFFSETS) {
      const m = hour * 60 + q;
      if (!isPublicIntervalBlocked(m, activeDuration)) {
        return formatMinutesToHHMM(m);
      }
    }
    return null;
  };

  const getPublicPickerDateStatus = (dateIso: string) => {
    if (!dateIso || dateIso < todayIso) return null;
    const h = evaluateSalonHolidayOnDate(dateIso, holidays, weeklyOffDays, holidayWorkOverrides);
    if (!h) return null;
    if (!h.isFullDay) {
      return { isHalfDay: true, label: `${h.name} (Closed ${h.closedFrom}–${h.closedTo})` };
    }
    return { isClosed: true, label: h.name };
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
    if (selectedDate < todayIso) {
      setErrorMsg('Please select today or a future date to book.');
      return;
    }
    if (selectedDate === todayIso && parseHHMMToMinutes(selectedTimeStr) < nowMinutes) {
      setErrorMsg('That time slot has already passed. Please choose an upcoming time.');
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
          notes,
          ...(waitlistId ? { waitlistId } : {}),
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
        price: activeService.price,
        waitlistUpdated: Boolean(data?.waitlistUpdated || waitlistId),
      });
    } catch {
      setErrorMsg('Network error while booking. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleJoinPublicWaitlist = async () => {
    setErrorMsg(null);
    setValidationIssue(null);
    const issue = bookingFormRef.current
      ? validateSalonFormContainer(bookingFormRef.current)
      : null;
    if (issue) {
      setValidationIssue(issue);
      return;
    }
    if (!activeService) {
      setErrorMsg('Please select a salon service before joining the waitlist.');
      return;
    }
    if (selectedDate < todayIso) {
      setErrorMsg('Please select today or a future date to join the waitlist.');
      return;
    }

    setJoiningWaitlist(true);
    try {
      const res = await fetch('/api/salon/public/waitlist', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          slug: salonSlug,
          clientName: clientName.trim(),
          clientPhone: clientPhone.trim(),
          serviceId: activeService._id || activeService.id,
          serviceName: activeService.name,
          stylistId: activeStylistObj?._id || activeStylistObj?.id,
          stylistName: selectedStylist || 'Any Available Stylist',
          requestedDate: selectedDate,
          preferredTime: waitlistPreferredTime,
          notes: notes.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok || !data?.success) {
        setErrorMsg(data?.error || 'Could not add you to the waitlist. Please try again.');
        return;
      }
      setWaitlistConfirmation({
        clientName: clientName.trim(),
        serviceName: activeService.name,
        stylistName: selectedStylist || 'Any Available Stylist',
        requestedDate: selectedDate,
        preferredTime: waitlistPreferredTime,
        alreadyQueued: Boolean(data?.alreadyQueued),
      });
    } catch {
      setErrorMsg('Network error while joining waitlist. Please try again.');
    } finally {
      setJoiningWaitlist(false);
    }
  };

  const hasAnyOpenSlotForSelection = !isClosedDate && !isSelectedStylistAbsent && operatingHours.some(h => !checkHourBusy(h));

  return (
    <div className="public-scroll-page min-h-[100dvh] bg-slate-50 text-slate-900 pt-[max(1.25rem,env(safe-area-inset-top))] pb-[calc(max(1.5rem,env(safe-area-inset-bottom))+var(--keyboard-inset,0px))] pl-[max(0.75rem,env(safe-area-inset-left))] pr-[max(0.75rem,env(safe-area-inset-right))] sm:py-8 sm:px-4">
      <div className="max-w-xl mx-auto space-y-4">
        {/* Salon Header */}
        <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-2xs flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-slate-900 text-white flex items-center justify-center shrink-0">
              <Scissors className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h1 className="text-base sm:text-lg font-bold text-slate-900 break-words leading-snug">{salonName}</h1>
              <p className="text-xs text-slate-500 break-words">{workingHours}</p>
            </div>
          </div>
          {loading && <RefreshCw className="w-4 h-4 text-slate-400 animate-spin shrink-0" />}
        </div>

        {waitlistConfirmation ? (
          <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 shadow-2xs space-y-4 text-center">
            <div className="w-12 h-12 rounded-full bg-amber-50 border border-amber-200 text-amber-700 flex items-center justify-center mx-auto">
              <Clock className="w-6 h-6" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">
                {waitlistConfirmation.alreadyQueued ? 'Waitlist Request Updated' : 'Added to Standby Waitlist'}
              </h2>
              <p className="text-xs text-slate-500 mt-1">
                We&apos;ll send your personal booking link on WhatsApp as soon as a chair opens up.
              </p>
            </div>
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-left text-xs space-y-2">
              <div className="flex items-start justify-between gap-3"><span className="text-slate-500 shrink-0">Client</span><span className="font-bold text-right min-w-0 break-words">{waitlistConfirmation.clientName}</span></div>
              <div className="flex items-start justify-between gap-3"><span className="text-slate-500 shrink-0">Service</span><span className="font-bold text-right min-w-0 break-words">{waitlistConfirmation.serviceName}</span></div>
              <div className="flex items-start justify-between gap-3"><span className="text-slate-500 shrink-0">Preferred Stylist</span><span className="font-bold text-right min-w-0 break-words">{waitlistConfirmation.stylistName}</span></div>
              <div className="flex items-start justify-between gap-3"><span className="text-slate-500 shrink-0">Requested Date</span><span className="tabular-nums font-bold text-right">{waitlistConfirmation.requestedDate}</span></div>
              <div className="flex items-start justify-between gap-3"><span className="text-slate-500 shrink-0">Time Window</span><span className="font-bold text-right min-w-0 break-words">{waitlistConfirmation.preferredTime}</span></div>
            </div>
            <button
              type="button"
              onClick={() => {
                setWaitlistConfirmation(null);
                setShowWaitlistForm(false);
              }}
              className="tahoe-touch-target relative min-h-[44px] px-5 py-2.5 rounded-xl bg-slate-900 text-white text-xs font-bold cursor-pointer"
            >
              Back to Slot Availability
            </button>
          </div>
        ) : confirmedAppt ? (
          <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 shadow-2xs space-y-4 text-center">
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
              <div className="flex items-start justify-between gap-3"><span className="text-slate-500 shrink-0">Client</span><span className="font-bold text-right min-w-0 break-words">{confirmedAppt.clientName}</span></div>
              <div className="flex items-start justify-between gap-3"><span className="text-slate-500 shrink-0">Service</span><span className="font-bold text-right min-w-0 break-words">{confirmedAppt.serviceName}</span></div>
              <div className="flex items-start justify-between gap-3"><span className="text-slate-500 shrink-0">Stylist</span><span className="font-bold text-right min-w-0 break-words">{confirmedAppt.stylistName}</span></div>
              <div className="flex items-start justify-between gap-3"><span className="text-slate-500 shrink-0">Date & Time</span><span className="tabular-nums font-bold text-right">{confirmedAppt.date} · {confirmedAppt.timeStr}</span></div>
              <div className="flex items-start justify-between gap-3"><span className="text-slate-500 shrink-0">Total</span><span className="tabular-nums font-bold text-right">₹{confirmedAppt.price}</span></div>
            </div>
            <button
              type="button"
              onClick={() => setConfirmedAppt(null)}
              className="tahoe-touch-target relative min-h-[44px] px-5 py-2.5 rounded-xl bg-slate-900 text-white text-xs font-bold cursor-pointer"
            >
              Book Another Appointment
            </button>
          </div>
        ) : (
          <form
            ref={bookingFormRef}
            noValidate
            onSubmit={handleSubmit}
            className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-2xs space-y-4 text-xs"
          >
            {waitlistId && (
              <div className="p-3 rounded-xl bg-teal-50/80 border border-teal-200 text-teal-900 flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-teal-700 shrink-0" />
                <span>
                  Priority Waitlist Link — your details are pre-filled. Pick an open slot below to lock in your booking.
                </span>
              </div>
            )}
            {isClosedDate && (
              <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-amber-700 shrink-0" />
                <span>
                  Closed on {selectedDate} ({closedReason || 'Salon Holiday / Weekly Off'}). Please pick another date to book.
                </span>
              </div>
            )}
            {!isClosedDate && closedWindow && (
              <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-amber-700 shrink-0" />
                <span>
                  Half Day on {selectedDate}: {closedWindow.name} (Closed {closedWindow.closedFrom}–{closedWindow.closedTo}). Remaining hours are open.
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
              <div className="flex flex-col justify-end min-w-0">
                <label className="text-[11px] font-semibold text-slate-700 block mb-1">
                  <User className="w-3 h-3 inline mr-1" />Your Name *
                </label>
                <input
                  type="text"
                  required
                  placeholder="Priya Sharma"
                  value={clientName}
                  onChange={e => setClientName(e.target.value)}
                  className="w-full min-w-0 px-3 py-2 rounded-xl border border-slate-200 bg-white text-base sm:text-xs focus:outline-none focus:ring-1 focus:ring-slate-400"
                />
              </div>
              <div className="flex flex-col justify-end min-w-0">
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
                  className="w-full min-w-0 px-3 py-2 rounded-xl border border-slate-200 bg-white text-base sm:text-xs tabular-nums focus:outline-none focus:ring-1 focus:ring-slate-400"
                />
              </div>
            </div>

            <div className="min-w-0">
              <label className="text-[11px] font-semibold text-slate-700 block mb-1">
                Select Service *
              </label>
              <SalonSelect
                searchable
                searchPlaceholder="Select service — type name"
                value={selectedServiceId}
                onChange={e => setSelectedServiceId(e.target.value)}
                required
                className="w-full min-w-0 px-3 py-2 rounded-xl border border-slate-200 bg-white text-base sm:text-xs text-slate-900"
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
              <div className="flex flex-col justify-end min-w-0">
                <label className="text-[11px] font-semibold text-slate-700 block mb-1">
                  Select Stylist *
                </label>
                <SalonSelect
                  searchable
                  searchPlaceholder="Select stylist — type name"
                  value={selectedStylist}
                  onChange={e => setSelectedStylist(e.target.value)}
                  required
                  className="w-full min-w-0 px-3 py-2 rounded-xl border border-slate-200 bg-white text-base sm:text-xs text-slate-900"
                >
                  {stylists.map(st => (
                    <option key={st._id || st.id || st.name} value={st.name} disabled={st.status === 'off_duty'}>
                      {st.name} {st.status === 'off_duty' ? '(Absent Today)' : `(${st.role})`}
                    </option>
                  ))}
                </SalonSelect>
              </div>
              <div className="flex flex-col justify-end min-w-0">
                <label className="text-[11px] font-semibold text-slate-700 block mb-1">
                  <Calendar className="w-3 h-3 inline mr-1" />Preferred Date *
                </label>
                <SalonDatePicker
                  min={minBookingDate}
                  disableClosedDates
                  value={selectedDate}
                  onChange={e => setSelectedDate(e.target.value)}
                  getDateStatus={getPublicPickerDateStatus}
                  align="right"
                  className="w-full min-w-0 px-3 py-2 rounded-xl border border-slate-200 bg-white text-base sm:text-xs tabular-nums focus:outline-none cursor-pointer"
                />
              </div>
            </div>

            <div>
              <div className="flex flex-wrap items-center justify-between gap-1.5 mb-1.5">
                <label className="text-[11px] font-semibold text-slate-700">
                  <Clock className="w-3 h-3 inline mr-1" />Available Time Slots *
                </label>
                <span className="text-[10px] text-slate-400">Crossed slots are full or closed</span>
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
                <div className="space-y-2.5">
                  <div className="grid grid-cols-2 min-[340px]:grid-cols-3 sm:grid-cols-6 gap-1.5">
                    {operatingHours.map(hour => {
                      const defaultStr = `${String(hour).padStart(2, '0')}:00`;
                      const busy = checkHourBusy(hour);
                      const firstOpen = getFirstOpenQuarterInHour(hour);
                      const hasSomeBooking = QUARTER_OFFSETS.some(q => isPublicIntervalBlocked(hour * 60 + q, 15));
                      const activeHour = Math.floor(parseHHMMToMinutes(selectedTimeStr) / 60);
                      const isSelected = activeHour === hour && !busy;
                      if (busy) {
                        return (
                          <div
                            key={hour}
                            className="min-h-[44px] sm:min-h-[34px] py-1.5 px-2 rounded-lg flex items-center justify-center text-center text-[11px] sm:text-[10.5px] tabular-nums bg-slate-100 text-slate-400 line-through select-none cursor-not-allowed border border-slate-200/60"
                          >
                            {defaultStr}
                          </div>
                        );
                      }
                      return (
                        <button
                          key={hour}
                          type="button"
                          onClick={() => setSelectedTimeStr(firstOpen || defaultStr)}
                          className={`tahoe-touch-target relative min-h-[44px] sm:min-h-[34px] py-1.5 px-2 rounded-lg text-center text-[11px] sm:text-[10.5px] tabular-nums font-semibold border cursor-pointer transition ${
                            isSelected
                              ? 'bg-slate-900 text-white border-slate-900'
                              : hasSomeBooking
                              ? 'bg-teal-50/70 text-teal-800 border-teal-300/80 hover:border-teal-500'
                              : 'bg-white text-slate-800 border-slate-200 hover:border-slate-400'
                          }`}
                        >
                          {defaultStr}
                        </button>
                      );
                    })}
                  </div>

                  {(() => {
                    const startMin = parseHHMMToMinutes(selectedTimeStr);
                    const activeHour = Math.floor(startMin / 60);
                    return (
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center justify-between gap-1.5 text-[11px]">
                          <span className="font-semibold text-slate-600">Select Start Interval</span>
                          <span className="font-semibold text-teal-700 tabular-nums">
                            {formatTimeRangeFromMinutes(startMin, activeDuration)} ({activeDuration}m)
                          </span>
                        </div>
                        <div className="grid grid-cols-2 min-[340px]:grid-cols-4 gap-1.5">
                          {QUARTER_OFFSETS.map(qMin => {
                            const candMin = activeHour * 60 + qMin;
                            const candStr = formatMinutesToHHMM(candMin);
                            const qBlocked = isPublicIntervalBlocked(candMin, activeDuration);
                            const qSelected = selectedTimeStr === candStr && !qBlocked;
                            return (
                              <button
                                key={qMin}
                                type="button"
                                disabled={qBlocked}
                                onClick={() => setSelectedTimeStr(candStr)}
                                className={`tahoe-touch-target relative min-h-[44px] sm:min-h-0 sm:h-8 rounded-lg text-[11px] font-semibold tabular-nums border transition ${
                                  qBlocked
                                    ? 'bg-slate-100 border-slate-200/60 text-slate-400 line-through cursor-not-allowed'
                                    : qSelected
                                    ? 'bg-teal-600 text-white border-teal-600 cursor-pointer'
                                    : 'bg-white border-slate-200 text-slate-800 hover:border-teal-500 cursor-pointer'
                                }`}
                              >
                                {candStr}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })()}
                </div>
              )}

              {!waitlistId && (
                <div className={`mt-3 rounded-xl border p-3 transition ${
                  !hasAnyOpenSlotForSelection || showWaitlistForm
                    ? 'bg-amber-50/75 border-amber-200/90'
                    : 'bg-slate-50/80 border-slate-200/80'
                }`}>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-[11px] font-semibold text-slate-900">
                        {!hasAnyOpenSlotForSelection
                          ? 'No open slots match right now'
                          : 'Preferred time unavailable?'}
                      </p>
                      <p className="text-[10.5px] text-slate-600">
                        Join our standby waitlist to receive a WhatsApp booking link if a slot opens.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowWaitlistForm(prev => !prev)}
                      className="tahoe-touch-target relative min-h-[44px] sm:min-h-0 px-3 py-1.5 rounded-lg bg-white border border-slate-200 hover:border-slate-400 text-[11px] font-semibold text-slate-800 cursor-pointer shrink-0"
                    >
                      {showWaitlistForm ? 'Hide Waitlist' : 'Join Standby Waitlist'}
                    </button>
                  </div>

                  {showWaitlistForm && (
                    <div className="mt-3 pt-3 border-t border-slate-200/70 flex flex-col sm:flex-row sm:items-end gap-2">
                      <div className="flex-1 min-w-0">
                        <label className="block text-[10.5px] font-semibold text-slate-700 mb-1">
                          Preferred Time Window
                        </label>
                        <SalonSelect
                          value={waitlistPreferredTime}
                          onChange={e => setWaitlistPreferredTime(e.target.value)}
                          className="w-full min-w-0 px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-base sm:text-xs text-slate-900"
                        >
                          <option value="Morning (10:00 AM - 1:00 PM)">Morning (10:00 AM - 1:00 PM)</option>
                          <option value="Afternoon (1:00 PM - 5:00 PM)">Afternoon (1:00 PM - 5:00 PM)</option>
                          <option value="Evening (5:00 PM - 8:30 PM)">Evening (5:00 PM - 8:30 PM)</option>
                          <option value="Any Available Slot">Any Available Slot</option>
                        </SalonSelect>
                      </div>
                      <button
                        type="button"
                        disabled={joiningWaitlist}
                        onClick={handleJoinPublicWaitlist}
                        className="tahoe-touch-target relative min-h-[44px] sm:min-h-0 px-4 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold cursor-pointer disabled:opacity-50 shrink-0"
                      >
                        {joiningWaitlist ? 'Joining' : 'Notify Me When Open'}
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="min-w-0">
              <label className="text-[11px] font-semibold text-slate-700 block mb-1">Notes (Optional)</label>
              <input
                type="text"
                placeholder="Style preference or scalp sensitivity..."
                value={notes}
                onChange={e => setNotes(e.target.value)}
                className="w-full min-w-0 px-3 py-2 rounded-xl border border-slate-200 bg-white text-base sm:text-xs focus:outline-none"
              />
            </div>

            <div className="pt-3 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3">
              <div>
                <span className="text-slate-500">Total: </span>
                <span className="tabular-nums font-bold text-slate-900">
                  {activeService ? `₹${activeService.price}` : '—'}
                </span>
              </div>
              <button
                type="submit"
                disabled={
                  submitting ||
                  isClosedDate ||
                  isSelectedStylistAbsent ||
                  !activeService ||
                  isPublicIntervalBlocked(parseHHMMToMinutes(selectedTimeStr), activeDuration)
                }
                className="tahoe-touch-target relative min-h-[44px] w-full min-[360px]:w-auto px-5 py-2 rounded-xl bg-slate-900 hover:bg-black text-white font-bold text-xs transition cursor-pointer disabled:opacity-50"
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

