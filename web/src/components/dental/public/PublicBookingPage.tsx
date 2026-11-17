'use client';

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  Calendar,
  Clock,
  User,
  Phone,
  MapPin,
  ShieldCheck,
  CheckCircle2,
  Sun,
  Sunset,
  Moon,
  Stethoscope,
  Sparkles,
  AlertCircle,
  MessageSquare,
  ArrowRight,
  RotateCcw,
  Check,
  Building2,
  RefreshCw
} from 'lucide-react';

interface ClinicDoctor {
  id?: string;
  staffId?: string;
  name: string;
  specialty?: string;
  designation?: string;
  room?: string;
  chairId?: string;
}

interface ClinicBranchOption {
  id: string;
  branchId?: string;
  name: string;
  address?: string;
  phone?: string;
  workingHours?: string;
  isPrimary?: boolean;
}

interface SlotDefinition {
  id: 'morning' | 'afternoon' | 'evening';
  label: string;
  window: string;
  description: string;
}

interface ClinicServiceOption {
  _id?: string;
  name: string;
  category?: string;
  price: number;
  durationMinutes?: number;
  description?: string;
}

interface AvailabilitySlot {
  time: string;
  label?: string;
  available: boolean;
  chairId?: string;
  doctorId?: string;
  doctorName?: string;
  period?: 'morning' | 'afternoon' | 'evening';
}

interface ClinicInfo {
  slug: string;
  branchId?: string;
  name: string;
  tagline: string;
  address: string;
  phone: string;
  workingHours: string;
  branches?: ClinicBranchOption[];
  doctors: ClinicDoctor[];
  availableSlots: SlotDefinition[];
  commonServices: string[];
  services?: ClinicServiceOption[];
}

const DEFAULT_WINDOWS: SlotDefinition[] = [
  { id: 'morning', label: 'Morning', window: '09:00 AM - 12:00 PM', description: 'Routine cleanings, x-rays & checkups' },
  { id: 'afternoon', label: 'Afternoon', window: '12:00 PM - 04:00 PM', description: 'Restorative procedures & aligner scans' },
  { id: 'evening', label: 'Evening', window: '04:00 PM - 08:00 PM', description: 'After-work dental consultations' }
];

const toLocalIsoDate = (d: Date) => {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
};

const getSlotPeriodFromTime = (timeStr: string): 'morning' | 'afternoon' | 'evening' => {
  const hour = parseInt(timeStr.split(':')[0] || '10', 10);
  if (hour < 12) return 'morning';
  if (hour < 16) return 'afternoon';
  return 'evening';
};

const formatSlotLabel = (timeStr: string): string => {
  const [hStr, mStr] = timeStr.split(':');
  const h = parseInt(hStr || '0', 10);
  const m = parseInt(mStr || '0', 10);
  if (isNaN(h)) return timeStr;
  const suffix = h >= 12 ? 'PM' : 'AM';
  const displayH = h % 12 === 0 ? 12 : h % 12;
  return `${String(displayH).padStart(2, '0')}:${String(isNaN(m) ? 0 : m).padStart(2, '0')} ${suffix}`;
};

interface PublicBookingPageProps {
  clinicSlug?: string;
}

export default function PublicBookingPage({ clinicSlug = 'dental-clinic' }: PublicBookingPageProps) {
  const [clinic, setClinic] = useState<ClinicInfo | null>(null);
  const [loadingClinic, setLoadingClinic] = useState(true);
  const [clinicError, setClinicError] = useState<string | null>(null);

  // Branch & Doctor Selection
  const [selectedBranchId, setSelectedBranchId] = useState<string>('');
  const [selectedDoctorId, setSelectedDoctorId] = useState<string>('any');

  // Form State
  const [patientName, setPatientName] = useState('');
  const [patientPhone, setPatientPhone] = useState('');
  const [patientAge, setPatientAge] = useState<number | string>(28);
  const [patientGender, setPatientGender] = useState<'female' | 'male' | 'other'>('female');
  const [selectedService, setSelectedService] = useState('');
  const [customService, setCustomService] = useState('');
  const [isOtherService, setIsOtherService] = useState(false);

  // Date & 30-min Availability Slots
  const [preferredDate, setPreferredDate] = useState(() => {
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    return toLocalIsoDate(tomorrow);
  });
  const [preferredSlot, setPreferredSlot] = useState<'morning' | 'afternoon' | 'evening'>('morning');
  const [availabilitySlots, setAvailabilitySlots] = useState<AvailabilitySlot[]>([]);
  const [holidayInfo, setHolidayInfo] = useState<{ isHoliday: boolean; holidayName?: string }>({ isHoliday: false });
  const [loadingSlots, setLoadingSlots] = useState(false);
  const [selectedTime, setSelectedTime] = useState<string>('');
  const [selectedChairId, setSelectedChairId] = useState<string>('');
  const [notes, setNotes] = useState('');

  // Submission State
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submittedData, setSubmittedData] = useState<{
    appointmentId?: string;
    patientName: string;
    patientPhone: string;
    service: string;
    preferredDate: string;
    preferredTime?: string;
    preferredSlot: 'morning' | 'afternoon' | 'evening';
    doctorName?: string;
    branchName?: string;
  } | null>(null);

  const loadClinicInfo = useCallback(async () => {
    setLoadingClinic(true);
    setClinicError(null);
    try {
      const res = await fetch(`/api/dental/public/clinic-info?slug=${encodeURIComponent(clinicSlug)}`);
      const data = await res.json();
      if (!res.ok || !data?.clinic) {
        throw new Error(data?.error || 'Could not load clinic details.');
      }
      const loaded: ClinicInfo = {
        ...data.clinic,
        availableSlots:
          Array.isArray(data.clinic.availableSlots) && data.clinic.availableSlots.length > 0
            ? data.clinic.availableSlots
            : DEFAULT_WINDOWS,
        doctors: Array.isArray(data.clinic.doctors) ? data.clinic.doctors : [],
        commonServices: Array.isArray(data.clinic.commonServices) ? data.clinic.commonServices : []
      };
      setClinic(loaded);

      const branches: ClinicBranchOption[] = loaded.branches || [];
      if (branches.length > 0) {
        const primary = branches.find(b => b.isPrimary) || branches[0];
        setSelectedBranchId(prev => prev || primary.id || primary.branchId || '');
      } else if (loaded.branchId) {
        setSelectedBranchId(prev => prev || loaded.branchId || '');
      }

      if (loaded.commonServices.length > 0) {
        setSelectedService(prev => prev || loaded.commonServices[0]);
      } else if (loaded.services && loaded.services.length > 0) {
        setSelectedService(prev => prev || loaded.services![0].name);
      }
    } catch (err: unknown) {
      setClinicError(err instanceof Error ? err.message : 'Unable to reach clinic booking server.');
    } finally {
      setLoadingClinic(false);
    }
  }, [clinicSlug]);

  useEffect(() => {
    loadClinicInfo();
  }, [loadClinicInfo]);

  const loadAvailability = useCallback(async () => {
    if (!clinic || !preferredDate) return;
    setLoadingSlots(true);
    try {
      const params = new URLSearchParams({
        slug: clinic.slug || clinicSlug,
        date: preferredDate
      });
      if (selectedBranchId) params.set('branchId', selectedBranchId);
      if (selectedDoctorId && selectedDoctorId !== 'any') params.set('doctorId', selectedDoctorId);

      const res = await fetch(`/api/dental/public/availability?${params.toString()}`);
      if (!res.ok) {
        setAvailabilitySlots([]);
        return;
      }
      const data = await res.json();
      setHolidayInfo({
        isHoliday: Boolean(data?.isHoliday),
        holidayName: data?.holidayName
      });
      const rawSlots: AvailabilitySlot[] = Array.isArray(data?.slots)
        ? data.slots
        : Array.isArray(data?.availability)
        ? data.availability
        : [];
      setAvailabilitySlots(rawSlots);

      // Keep selectedTime only if still available
      setSelectedTime(prev => {
        if (prev && rawSlots.some(s => s.time === prev && s.available)) return prev;
        const firstInWindow = rawSlots.find(
          s => s.available && (s.period || getSlotPeriodFromTime(s.time)) === preferredSlot
        );
        const firstAny = firstInWindow || rawSlots.find(s => s.available);
        if (firstAny) {
          setSelectedChairId(firstAny.chairId || '');
          return firstAny.time;
        }
        return '';
      });
    } catch {
      setAvailabilitySlots([]);
    } finally {
      setLoadingSlots(false);
    }
  }, [clinic, clinicSlug, preferredDate, selectedBranchId, selectedDoctorId, preferredSlot]);

  useEffect(() => {
    loadAvailability();
  }, [loadAvailability]);

  const activeBranch = useMemo(() => {
    if (!clinic?.branches || clinic.branches.length === 0) return null;
    return clinic.branches.find(b => (b.id || b.branchId) === selectedBranchId) || clinic.branches[0];
  }, [clinic, selectedBranchId]);

  const activeDoctor = useMemo(() => {
    if (!clinic || selectedDoctorId === 'any') return null;
    return clinic.doctors.find(d => (d.id || d.staffId || d.name) === selectedDoctorId) || null;
  }, [clinic, selectedDoctorId]);

  const displayedClinicName = activeBranch?.name || clinic?.name || 'Dental Clinic';
  const displayedAddress = activeBranch?.address || clinic?.address || '';
  const displayedPhone = activeBranch?.phone || clinic?.phone || '';
  const displayedHours = activeBranch?.workingHours || clinic?.workingHours || '';

  const slotsForWindow = useMemo(() => {
    return availabilitySlots.filter(
      s => (s.period || getSlotPeriodFromTime(s.time)) === preferredSlot
    );
  }, [availabilitySlots, preferredSlot]);

  const todayStr = toLocalIsoDate(new Date());

  const getDateOffset = (days: number) => {
    const d = new Date();
    d.setDate(d.getDate() + days);
    return toLocalIsoDate(d);
  };

  const quickDates = [
    { label: 'Today', value: getDateOffset(0) },
    { label: 'Tomorrow', value: getDateOffset(1) },
    { label: '+2 Days', value: getDateOffset(2) },
    { label: '+3 Days', value: getDateOffset(3) }
  ];

  const formatDateDisplay = (dateIso: string) => {
    try {
      const [year, month, day] = dateIso.split('-');
      const d = new Date(Number(year), Number(month) - 1, Number(day));
      return d.toLocaleDateString('en-IN', {
        weekday: 'short',
        month: 'short',
        day: 'numeric'
      });
    } catch {
      return dateIso;
    }
  };

  const slotMeta = {
    morning: { label: 'Morning', window: '09:00 AM - 12:00 PM', icon: Sun, color: 'text-amber-500' },
    afternoon: { label: 'Afternoon', window: '12:00 PM - 04:00 PM', icon: Sunset, color: 'text-orange-500' },
    evening: { label: 'Evening', window: '04:00 PM - 08:00 PM', icon: Moon, color: 'text-sky-500' }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!clinic) return;
    setSubmitError(null);

    const trimmedName = patientName.trim();
    if (!trimmedName || trimmedName.length < 2) {
      setSubmitError('Please enter your full name.');
      return;
    }

    const cleanDigits = patientPhone.replace(/\D/g, '');
    if (cleanDigits.length < 10) {
      setSubmitError('Please enter a valid 10-digit WhatsApp phone number.');
      return;
    }

    const finalService = isOtherService && customService.trim() ? customService.trim() : selectedService;
    if (!finalService) {
      setSubmitError('Please select or describe the reason for your visit.');
      return;
    }

    if (holidayInfo.isHoliday) {
      setSubmitError(`Clinic is closed on ${preferredDate}: ${holidayInfo.holidayName || 'Scheduled Holiday'}. Please pick another date.`);
      return;
    }

    if (availabilitySlots.length > 0 && !selectedTime) {
      setSubmitError('Please select an available 30-minute time slot.');
      return;
    }

    setSubmitting(true);

    try {
      const payload = {
        tenantSlug: clinic.slug || clinicSlug,
        branchId: selectedBranchId || clinic.branchId || undefined,
        patientName: trimmedName,
        patientPhone: patientPhone.trim(),
        patientAge: Number(patientAge) || 28,
        patientGender,
        preferredDate,
        preferredTime: selectedTime || undefined,
        scheduledTime: selectedTime ? `${preferredDate}T${selectedTime}:00` : undefined,
        preferredSlot,
        doctorId: activeDoctor?.id || activeDoctor?.staffId || undefined,
        doctorName: activeDoctor?.name || undefined,
        chairId: selectedChairId || activeDoctor?.chairId || undefined,
        service: finalService,
        notes: notes.trim(),
        source: 'website'
      };

      const res = await fetch('/api/dental/public/slot-request', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });

      const data = await res.json().catch(() => ({}));

      if (res.status === 409 || data?.code === 'SLOT_UNAVAILABLE') {
        setSubmitError(
          data?.error ||
            'The selected 30-minute slot was just reserved. Available slots have been refreshed—please select another time.'
        );
        setSelectedTime('');
        await loadAvailability();
        return;
      }

      if (!res.ok) {
        const errMsg =
          typeof data?.error === 'string'
            ? data.error
            : data?.details || 'Failed to submit appointment request.';
        throw new Error(errMsg);
      }

      setSubmittedData({
        appointmentId: data.appointmentId || data.appointment?.id,
        patientName: trimmedName,
        patientPhone: patientPhone.trim(),
        service: finalService,
        preferredDate,
        preferredTime: selectedTime || undefined,
        preferredSlot,
        doctorName: activeDoctor?.name,
        branchName: displayedClinicName
      });

      if (typeof window !== 'undefined') {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    } catch (err: unknown) {
      setSubmitError(err instanceof Error ? err.message : 'An error occurred. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleResetForm = () => {
    setSubmittedData(null);
    setSubmitError(null);
    setPatientName('');
    setPatientPhone('');
    setNotes('');
    loadAvailability();
  };

  if (loadingClinic) {
    return (
      <div className="public-scroll-page w-full min-h-screen bg-slate-50 dark:bg-[#121216] flex items-center justify-center p-6">
        <div className="bg-white dark:bg-[#1C1C22] border border-slate-200 dark:border-white/10 rounded-2xl p-6 flex items-center gap-3 text-sm text-slate-700 dark:text-zinc-200">
          <RefreshCw className="w-4 h-4 animate-spin text-teal-600" />
          <span>Loading clinic schedule and available specialists...</span>
        </div>
      </div>
    );
  }

  if (clinicError || !clinic) {
    return (
      <div className="public-scroll-page w-full min-h-screen bg-slate-50 dark:bg-[#121216] flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white dark:bg-[#1C1C22] border border-slate-200 dark:border-white/10 rounded-2xl p-6 space-y-4 text-center">
          <AlertCircle className="w-8 h-8 text-rose-500 mx-auto" />
          <div>
            <h1 className="text-base font-bold text-slate-900 dark:text-white">
              Clinic Booking Page Unavailable
            </h1>
            <p className="text-xs text-slate-500 dark:text-zinc-400 mt-1">
              {clinicError || 'Could not locate clinic configuration for this booking link.'}
            </p>
          </div>
          <button
            type="button"
            onClick={loadClinicInfo}
            className="px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold cursor-pointer"
          >
            Retry Loading Clinic
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="public-scroll-page w-full min-h-screen bg-slate-50 dark:bg-[#121216] text-slate-900 dark:text-zinc-100 font-sans antialiased selection:bg-teal-500 selection:text-white pb-24 lg:pb-16 overflow-y-auto">
      {/* Desktop Top Header */}
      <header className="hidden lg:block border-b border-slate-200/80 dark:border-white/10 bg-white/95 dark:bg-[#1C1C22]/95 backdrop-blur-md sticky top-0 z-30">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-teal-600 text-white flex items-center justify-center font-bold shadow-sm shrink-0">
              <Stethoscope className="w-5 h-5" />
            </div>
            <div>
              <div className="font-bold text-sm sm:text-base text-slate-900 dark:text-white leading-tight">
                {displayedClinicName}
              </div>
              {clinic.tagline && (
                <div className="text-xs text-slate-500 dark:text-zinc-400">{clinic.tagline}</div>
              )}
            </div>
          </div>

          <div className="flex items-center gap-4">
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-300">
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>Live Appointment Desk</span>
            </span>
            {displayedPhone && (
              <a
                href={`tel:${displayedPhone.replace(/\s+/g, '')}`}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-slate-100 hover:bg-slate-200 dark:bg-[#24242B] dark:hover:bg-white/15 text-slate-700 dark:text-zinc-200 transition tabular-nums"
              >
                <Phone className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                <span>{displayedPhone}</span>
              </a>
            )}
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-3 sm:px-6 lg:px-8 pt-3 sm:pt-6 lg:pt-8">
        {/* Mobile Clinic Identity Bar */}
        <div className="lg:hidden bg-white dark:bg-[#1C1C22] rounded-2xl border border-slate-200/80 dark:border-white/10 p-3.5 shadow-sm mb-3">
          <div className="flex items-center justify-between gap-2.5">
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <div className="w-7 h-7 rounded-lg bg-teal-600 text-white flex items-center justify-center shrink-0">
                  <Stethoscope className="w-3.5 h-3.5" />
                </div>
                <h1 className="font-semibold text-sm text-slate-900 dark:text-white leading-tight truncate">
                  {displayedClinicName}
                </h1>
              </div>
              {displayedAddress && (
                <p className="text-[11px] text-slate-500 dark:text-zinc-400 truncate mt-1">
                  {displayedAddress}
                </p>
              )}
            </div>

            {displayedPhone && (
              <a
                href={`tel:${displayedPhone.replace(/\s+/g, '')}`}
                className="px-2.5 py-1.5 rounded-xl bg-teal-50 dark:bg-[#24242B] border border-teal-200/80 dark:border-white/10 text-teal-700 dark:text-teal-300 text-xs font-bold flex items-center gap-1 shrink-0"
              >
                <Phone className="w-3 h-3" />
                <span>Call</span>
              </a>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Left Column: Live Clinic Details & Specialists */}
          <aside className="hidden lg:block lg:col-span-5 space-y-5 lg:sticky lg:top-24">
            <div className="bg-white dark:bg-[#1C1C22] rounded-2xl border border-slate-200/80 dark:border-white/10 p-5 sm:p-6 shadow-sm">
              <h2 className="text-xl font-bold text-slate-900 dark:text-white">{displayedClinicName}</h2>
              {clinic.tagline && (
                <p className="text-xs text-slate-500 dark:text-zinc-400 mt-1 leading-relaxed">
                  {clinic.tagline}
                </p>
              )}

              <div className="mt-4 pt-4 border-t border-slate-100 dark:border-white/10 space-y-2.5 text-xs text-slate-600 dark:text-zinc-300">
                {displayedAddress && (
                  <div className="flex items-start gap-2.5">
                    <MapPin className="w-4 h-4 text-teal-600 dark:text-teal-400 shrink-0 mt-0.5" />
                    <span>{displayedAddress}</span>
                  </div>
                )}
                {displayedHours && (
                  <div className="flex items-start gap-2.5">
                    <Clock className="w-4 h-4 text-teal-600 dark:text-teal-400 shrink-0 mt-0.5" />
                    <span>{displayedHours}</span>
                  </div>
                )}
              </div>
            </div>

            {clinic.doctors.length > 0 && (
              <div className="bg-white dark:bg-[#1C1C22] rounded-2xl border border-slate-200/80 dark:border-white/10 p-5 shadow-sm">
                <h3 className="text-xs font-semibold text-slate-700 dark:text-zinc-200 mb-3">
                  Attending Specialists
                </h3>
                <div className="space-y-2.5">
                  {clinic.doctors.map((doc, idx) => {
                    const docKey = doc.id || doc.staffId || doc.name;
                    const isPicked = selectedDoctorId === docKey;
                    return (
                      <button
                        key={docKey || idx}
                        type="button"
                        onClick={() => setSelectedDoctorId(isPicked ? 'any' : docKey)}
                        className={`w-full text-left flex items-center gap-3 p-2.5 rounded-xl border transition cursor-pointer ${
                          isPicked
                            ? 'bg-teal-50/70 dark:bg-teal-950/30 border-teal-500'
                            : 'bg-slate-50 dark:bg-[#121216] border-slate-100 dark:border-white/10 hover:border-slate-300 dark:hover:border-white/20'
                        }`}
                      >
                        <div className="w-9 h-9 rounded-full bg-teal-100 dark:bg-teal-900/50 text-teal-800 dark:text-teal-200 flex items-center justify-center font-bold text-xs shrink-0">
                          {doc.name.replace('Dr. ', '').charAt(0)}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="text-xs font-bold text-slate-900 dark:text-white truncate">
                            {doc.name}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-zinc-400 truncate">
                            {doc.specialty || doc.designation || 'Dental Specialist'}
                          </div>
                        </div>
                        {doc.room && (
                          <span className="text-[10px] font-semibold text-slate-500 dark:text-zinc-400 shrink-0">
                            {doc.room}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="bg-teal-50/70 dark:bg-[#1C1C22] rounded-2xl border border-teal-200/70 dark:border-white/10 p-5">
              <div className="flex items-center gap-2 font-bold text-xs text-teal-900 dark:text-teal-300 mb-2">
                <Sparkles className="w-4 h-4 text-teal-600 dark:text-teal-400" />
                <span>How Live Slot Booking Works</span>
              </div>
              <p className="text-xs text-teal-800/90 dark:text-zinc-300 leading-relaxed mb-3">
                1. Choose your preferred branch, specialist, treatment, and date.
                <br />
                2. Pick an open 30-minute operatory slot from live clinic availability.
                <br />
                3. Receive confirmation and location details directly on WhatsApp.
              </p>
              <div className="text-[11px] font-semibold text-teal-700 dark:text-teal-400">
                Zero advance payment required
              </div>
            </div>
          </aside>

          {/* Right Column: Booking Form or Confirmation */}
          <div className="lg:col-span-7">
            {submittedData ? (
              <div className="bg-white dark:bg-[#1C1C22] rounded-2xl border border-emerald-200 dark:border-emerald-800/50 p-6 sm:p-8 shadow-sm">
                <div className="flex flex-col items-center text-center">
                  <div className="w-16 h-16 rounded-2xl bg-emerald-100 dark:bg-emerald-950/70 text-emerald-600 dark:text-emerald-400 flex items-center justify-center mb-4">
                    <CheckCircle2 className="w-8 h-8" />
                  </div>

                  <h2 className="text-2xl font-bold text-slate-900 dark:text-white">
                    Slot Request Received
                  </h2>
                  <p className="text-sm text-slate-500 dark:text-zinc-400 mt-1 max-w-md">
                    Thank you, <strong className="text-slate-800 dark:text-white">{submittedData.patientName}</strong>. Your dental visit request is logged with {submittedData.branchName || displayedClinicName}.
                  </p>

                  <div className="w-full bg-slate-50 dark:bg-[#121216] border border-slate-200/80 dark:border-white/10 rounded-xl p-4 sm:p-5 mt-6 text-left text-xs sm:text-sm">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <span className="text-xs text-slate-400 dark:text-zinc-500 font-medium block">Patient Name</span>
                        <span className="font-semibold text-slate-900 dark:text-white">{submittedData.patientName}</span>
                      </div>
                      <div>
                        <span className="text-xs text-slate-400 dark:text-zinc-500 font-medium block">WhatsApp Contact</span>
                        <span className="font-semibold tabular-nums text-slate-900 dark:text-white">{submittedData.patientPhone}</span>
                      </div>
                      <div>
                        <span className="text-xs text-slate-400 dark:text-zinc-500 font-medium block">Procedure Requested</span>
                        <span className="font-semibold text-teal-600 dark:text-teal-400">{submittedData.service}</span>
                      </div>
                      <div>
                        <span className="text-xs text-slate-400 dark:text-zinc-500 font-medium block">Date and Time</span>
                        <span className="font-semibold text-slate-900 dark:text-white tabular-nums">
                          {formatDateDisplay(submittedData.preferredDate)}
                          {submittedData.preferredTime
                            ? ` • ${formatSlotLabel(submittedData.preferredTime)}`
                            : ` • ${slotMeta[submittedData.preferredSlot].label}`}
                        </span>
                      </div>
                      {submittedData.doctorName && (
                        <div>
                          <span className="text-xs text-slate-400 dark:text-zinc-500 font-medium block">Doctor</span>
                          <span className="font-semibold text-slate-900 dark:text-white">{submittedData.doctorName}</span>
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-col sm:flex-row items-center gap-3 w-full mt-8">
                    {displayedPhone && (
                      <a
                        href={`https://wa.me/${displayedPhone.replace(/\D/g, '')}?text=${encodeURIComponent(
                          `Hello, I submitted an appointment request for ${submittedData.service} on ${submittedData.preferredDate}${submittedData.preferredTime ? ` at ${submittedData.preferredTime}` : ` (${submittedData.preferredSlot} slot)`}. Name: ${submittedData.patientName}`
                        )}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="w-full sm:flex-1 py-3 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs sm:text-sm flex items-center justify-center gap-2 shadow-sm transition"
                      >
                        <MessageSquare className="w-4 h-4" />
                        <span>Chat with Clinic on WhatsApp</span>
                      </a>
                    )}

                    <button
                      type="button"
                      onClick={handleResetForm}
                      className="w-full sm:w-auto py-3 px-4 rounded-xl border border-slate-200 dark:border-white/10 hover:bg-slate-100 dark:hover:bg-[#24242B] text-slate-700 dark:text-zinc-200 font-bold text-xs sm:text-sm flex items-center justify-center gap-2 transition cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Book Another Visit</span>
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <form
                onSubmit={handleSubmit}
                className="bg-white dark:bg-[#1C1C22] rounded-2xl border border-slate-200/80 dark:border-white/10 p-4 sm:p-6 lg:p-8 shadow-sm space-y-5"
              >
                <div>
                  <h2 className="text-base sm:text-xl font-bold text-slate-900 dark:text-white leading-tight">
                    Request an Appointment Slot
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
                    Select branch, specialist, date, and an open 30-minute time slot
                  </p>
                </div>

                {submitError && (
                  <div className="bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/60 rounded-xl p-3 text-xs text-rose-700 dark:text-rose-200 flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>{submitError}</span>
                  </div>
                )}

                {/* Branch & Doctor Selectors */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                  {clinic.branches && clinic.branches.length > 0 && (
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-zinc-200 mb-1">
                        Clinic Branch
                      </label>
                      <div className="relative">
                        <Building2 className="w-4 h-4 text-slate-400 absolute left-3 top-2.5 pointer-events-none" />
                        <select
                          value={selectedBranchId}
                          onChange={e => setSelectedBranchId(e.target.value)}
                          className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50/50 dark:bg-[#121216] text-xs text-slate-900 dark:text-white focus:outline-none focus:border-teal-500 cursor-pointer"
                        >
                          {clinic.branches.map(b => {
                            const bId = b.id || b.branchId || b.name;
                            return (
                              <option key={bId} value={bId} className="dark:bg-[#1C1C22]">
                                {b.name}
                              </option>
                            );
                          })}
                        </select>
                      </div>
                    </div>
                  )}

                  {clinic.doctors.length > 0 && (
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-zinc-200 mb-1">
                        Preferred Specialist
                      </label>
                      <div className="relative">
                        <Stethoscope className="w-4 h-4 text-slate-400 absolute left-3 top-2.5 pointer-events-none" />
                        <select
                          value={selectedDoctorId}
                          onChange={e => setSelectedDoctorId(e.target.value)}
                          className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50/50 dark:bg-[#121216] text-xs text-slate-900 dark:text-white focus:outline-none focus:border-teal-500 cursor-pointer"
                        >
                          <option value="any" className="dark:bg-[#1C1C22]">
                            Any Available Specialist
                          </option>
                          {clinic.doctors.map((d, idx) => {
                            const key = d.id || d.staffId || d.name || String(idx);
                            return (
                              <option key={key} value={key} className="dark:bg-[#1C1C22]">
                                {d.name}{d.specialty ? ` (${d.specialty})` : ''}
                              </option>
                            );
                          })}
                        </select>
                      </div>
                    </div>
                  )}
                </div>

                {/* 1. Patient Information */}
                <div className="space-y-3 pt-3 border-t border-slate-100 dark:border-white/10">
                  <h3 className="text-xs font-semibold text-slate-800 dark:text-zinc-200">
                    Patient Details
                  </h3>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-zinc-300 mb-1">
                        Full Name *
                      </label>
                      <div className="relative">
                        <User className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                        <input
                          type="text"
                          required
                          placeholder="Full name"
                          value={patientName}
                          onChange={e => setPatientName(e.target.value)}
                          className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50/50 dark:bg-[#121216] text-xs sm:text-sm text-slate-900 dark:text-white focus:outline-none focus:border-teal-500 transition"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-zinc-300 mb-1">
                        WhatsApp Phone Number *
                      </label>
                      <div className="relative">
                        <span className="absolute left-3 top-2.5 text-xs font-bold text-slate-400">+91</span>
                        <input
                          type="tel"
                          required
                          placeholder="98765 43210"
                          value={patientPhone}
                          onChange={e => setPatientPhone(e.target.value)}
                          className="w-full pl-11 pr-3 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50/50 dark:bg-[#121216] text-xs sm:text-sm tabular-nums text-slate-900 dark:text-white focus:outline-none focus:border-teal-500 transition"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-zinc-300 mb-1">
                        Age
                      </label>
                      <input
                        type="number"
                        min="1"
                        max="110"
                        value={patientAge}
                        onChange={e => setPatientAge(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50/50 dark:bg-[#121216] text-xs sm:text-sm tabular-nums text-slate-900 dark:text-white focus:outline-none focus:border-teal-500 transition"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-zinc-300 mb-1">
                        Gender
                      </label>
                      <div className="grid grid-cols-3 gap-1.5 sm:gap-2">
                        {(['female', 'male', 'other'] as const).map(g => (
                          <button
                            key={g}
                            type="button"
                            onClick={() => setPatientGender(g)}
                            className={`py-2 px-1.5 rounded-xl text-xs font-semibold capitalize border transition text-center cursor-pointer ${
                              patientGender === g
                                ? 'bg-teal-600 text-white border-teal-600 shadow-sm'
                                : 'border-slate-200 dark:border-white/10 text-slate-600 dark:text-zinc-400 hover:bg-slate-100 dark:hover:bg-[#24242B]'
                            }`}
                          >
                            {g}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>

                {/* 2. Reason for Visit / Treatment */}
                <div className="space-y-2.5 pt-3 border-t border-slate-100 dark:border-white/10">
                  <div className="flex items-center justify-between">
                    <h3 className="text-xs font-semibold text-slate-800 dark:text-zinc-200">
                      Reason for Visit and Treatment
                    </h3>
                    <span className="text-[11px] text-slate-400">Select one</span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {clinic.commonServices.map(srv => {
                      const isSelected = !isOtherService && selectedService === srv;
                      const srvDetail = clinic.services?.find(s => s.name === srv);
                      return (
                        <button
                          key={srv}
                          type="button"
                          onClick={() => {
                            setSelectedService(srv);
                            setIsOtherService(false);
                          }}
                          className={`text-left p-2.5 rounded-xl border text-xs transition flex items-center justify-between cursor-pointer ${
                            isSelected
                              ? 'bg-teal-50 dark:bg-teal-950/40 border-teal-500 text-teal-900 dark:text-teal-100 font-semibold ring-1 ring-teal-500'
                              : 'border-slate-200/80 dark:border-white/10 text-slate-700 dark:text-zinc-200 hover:bg-slate-50 dark:hover:bg-[#24242B]'
                          }`}
                        >
                          <div className="min-w-0 pr-2">
                            <span className="truncate block font-medium">{srv}</span>
                            {srvDetail && srvDetail.price > 0 && (
                              <span className="text-[11px] text-teal-600 dark:text-teal-400 tabular-nums block mt-0.5">
                                From ₹{srvDetail.price.toLocaleString('en-IN')}
                              </span>
                            )}
                          </div>
                          {isSelected ? (
                            <div className="w-4 h-4 rounded-full bg-teal-600 text-white flex items-center justify-center shrink-0">
                              <Check className="w-2.5 h-2.5" />
                            </div>
                          ) : (
                            <div className="w-4 h-4 rounded-full border border-slate-300 dark:border-white/20 shrink-0" />
                          )}
                        </button>
                      );
                    })}

                    <button
                      type="button"
                      onClick={() => setIsOtherService(true)}
                      className={`text-left p-2.5 rounded-xl border text-xs transition flex items-center justify-between cursor-pointer sm:col-span-2 ${
                        isOtherService
                          ? 'bg-teal-50 dark:bg-teal-950/40 border-teal-500 text-teal-900 dark:text-teal-100 font-semibold ring-1 ring-teal-500'
                          : 'border-slate-200/80 dark:border-white/10 text-slate-700 dark:text-zinc-200 hover:bg-slate-50 dark:hover:bg-[#24242B]'
                      }`}
                    >
                      <span>Other Specific Treatment or Checkup</span>
                      {isOtherService ? (
                        <div className="w-4 h-4 rounded-full bg-teal-600 text-white flex items-center justify-center shrink-0">
                          <Check className="w-2.5 h-2.5" />
                        </div>
                      ) : (
                        <div className="w-4 h-4 rounded-full border border-slate-300 dark:border-white/20 shrink-0" />
                      )}
                    </button>
                  </div>

                  {isOtherService && (
                    <input
                      type="text"
                      required={isOtherService}
                      placeholder="Describe your dental symptom..."
                      value={customService}
                      onChange={e => setCustomService(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50/50 dark:bg-[#121216] text-xs text-slate-900 dark:text-white focus:outline-none focus:border-teal-500 transition"
                    />
                  )}
                </div>

                {/* 3. Date, Window & Live 30-Min Time Slots */}
                <div className="space-y-3 pt-3 border-t border-slate-100 dark:border-white/10">
                  <h3 className="text-xs font-semibold text-slate-800 dark:text-zinc-200">
                    Date and Live 30-Minute Slot Availability
                  </h3>

                  <div className="grid grid-cols-4 gap-1.5 sm:gap-2">
                    {quickDates.map(qd => {
                      const isDateSelected = preferredDate === qd.value;
                      return (
                        <button
                          key={qd.value}
                          type="button"
                          onClick={() => setPreferredDate(qd.value)}
                          className={`py-2 px-1 rounded-xl text-xs font-semibold border transition text-center cursor-pointer ${
                            isDateSelected
                              ? 'bg-teal-600 text-white border-teal-600 shadow-sm'
                              : 'border-slate-200 dark:border-white/10 text-slate-700 dark:text-zinc-300 hover:bg-slate-50 dark:hover:bg-[#24242B]'
                          }`}
                        >
                          <div className="font-bold text-[11px] sm:text-xs">{qd.label}</div>
                          <div className={`text-[10px] ${isDateSelected ? 'text-teal-100' : 'text-slate-400'}`}>
                            {formatDateDisplay(qd.value).split(',')[0]}
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  <div className="relative">
                    <Calendar className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                    <input
                      type="date"
                      min={todayStr}
                      value={preferredDate}
                      onChange={e => setPreferredDate(e.target.value)}
                      className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50/50 dark:bg-[#121216] text-xs tabular-nums text-slate-900 dark:text-white focus:outline-none focus:border-teal-500 transition"
                    />
                  </div>

                  {/* Period Selector */}
                  <div className="grid grid-cols-3 gap-1.5 sm:gap-3">
                    {clinic.availableSlots.map(slot => {
                      const isSelected = preferredSlot === slot.id;
                      const meta = slotMeta[slot.id];
                      const IconComponent = meta.icon;
                      return (
                        <button
                          key={slot.id}
                          type="button"
                          onClick={() => setPreferredSlot(slot.id)}
                          className={`p-2.5 sm:p-3 rounded-xl border transition cursor-pointer text-left ${
                            isSelected
                              ? 'bg-teal-50/80 dark:bg-teal-950/40 border-teal-500 ring-1 ring-teal-500'
                              : 'border-slate-200 dark:border-white/10 hover:bg-slate-50 dark:hover:bg-[#24242B]'
                          }`}
                        >
                          <div className="flex items-center gap-1 font-bold text-xs text-slate-900 dark:text-white">
                            <IconComponent className={`w-3.5 h-3.5 ${meta.color} shrink-0`} />
                            <span>{meta.label}</span>
                          </div>
                          <div className="text-[10px] sm:text-[11px] font-medium text-teal-700 dark:text-teal-300 mt-0.5 tabular-nums">
                            {slot.window}
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  {/* Live 30-Minute Selectable Slots */}
                  <div className="space-y-2 pt-1">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-slate-700 dark:text-zinc-200">
                        Available 30-Min Slots ({slotMeta[preferredSlot].label})
                      </span>
                      <button
                        type="button"
                        onClick={loadAvailability}
                        className="text-[11px] text-teal-600 dark:text-teal-400 hover:underline flex items-center gap-1 cursor-pointer"
                      >
                        <RefreshCw className={`w-3 h-3 ${loadingSlots ? 'animate-spin' : ''}`} />
                        <span>Refresh Slots</span>
                      </button>
                    </div>

                    {loadingSlots ? (
                      <div className="py-4 text-center text-xs text-slate-400 dark:text-zinc-500">
                        Checking live operatory and doctor availability...
                      </div>
                    ) : holidayInfo.isHoliday ? (
                      <div className="p-3.5 rounded-xl bg-amber-50/90 dark:bg-amber-950/30 border border-amber-300/80 dark:border-amber-500/30 text-xs text-amber-800 dark:text-amber-200 flex items-start gap-2.5">
                        <AlertCircle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                        <div>
                          <div className="font-bold">Clinic Closed on Selected Date</div>
                          <p className="mt-0.5 text-[11px]">
                            {holidayInfo.holidayName || 'Scheduled Clinic Holiday'}. Please pick an alternate date for your visit.
                          </p>
                        </div>
                      </div>
                    ) : slotsForWindow.length > 0 ? (
                      <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
                        {slotsForWindow.map(slot => {
                          const isChosen = selectedTime === slot.time;
                          return (
                            <button
                              key={`${slot.time}-${slot.chairId || 'any'}`}
                              type="button"
                              disabled={!slot.available}
                              onClick={() => {
                                setSelectedTime(slot.time);
                                setSelectedChairId(slot.chairId || '');
                                setSubmitError(null);
                              }}
                              className={`py-2 px-2 rounded-xl border text-xs font-semibold tabular-nums transition ${
                                !slot.available
                                  ? 'border-slate-100 dark:border-white/[0.05] bg-slate-100/60 dark:bg-[#121216]/60 text-slate-400 dark:text-zinc-600 line-through cursor-not-allowed'
                                  : isChosen
                                  ? 'bg-teal-600 text-white border-teal-600 shadow-xs cursor-pointer'
                                  : 'border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#121216] text-slate-800 dark:text-zinc-200 hover:border-teal-500 cursor-pointer'
                              }`}
                            >
                              {slot.label || formatSlotLabel(slot.time)}
                            </button>
                          );
                        })}
                      </div>
                    ) : (
                      <div className="p-3 rounded-xl bg-slate-50 dark:bg-[#121216] border border-slate-200/80 dark:border-white/10 text-xs text-slate-500 dark:text-zinc-400">
                        {availabilitySlots.length > 0
                          ? `No open slots left in the ${slotMeta[preferredSlot].label.toLowerCase()} window. Choose another period or submit a general request.`
                          : 'No fixed 30-min slots returned for this date; your preferred window request will be assigned by reception.'}
                      </div>
                    )}
                  </div>
                </div>

                {/* 4. Notes */}
                <div className="space-y-1.5 pt-3 border-t border-slate-100 dark:border-white/10">
                  <label className="block text-xs font-semibold text-slate-700 dark:text-zinc-300">
                    Symptoms or Medical Notes (Optional)
                  </label>
                  <textarea
                    rows={2}
                    placeholder="Toothache duration, allergies, or preferred care notes..."
                    value={notes}
                    onChange={e => setNotes(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50/50 dark:bg-[#121216] text-xs text-slate-900 dark:text-white focus:outline-none focus:border-teal-500 transition"
                  />
                </div>

                {/* Submit CTA */}
                <div className="pt-1">
                  <button
                    type="submit"
                    disabled={submitting || holidayInfo.isHoliday}
                    className="w-full py-3 sm:py-3.5 px-4 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-bold text-xs sm:text-sm flex items-center justify-center gap-2 shadow-sm transition disabled:opacity-50 cursor-pointer"
                  >
                    {submitting ? (
                      <span>Submitting Request...</span>
                    ) : (
                      <>
                        <span>
                          {selectedTime
                            ? `Request ${formatSlotLabel(selectedTime)} Appointment`
                            : `Request ${slotMeta[preferredSlot].label} Slot`}
                        </span>
                        <ArrowRight className="w-4 h-4" />
                      </>
                    )}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      </main>

      {/* Mobile Sticky Bottom Action Bar */}
      {!submittedData && (
        <div className="lg:hidden fixed bottom-0 left-0 right-0 p-3 bg-white/95 dark:bg-[#1C1C22]/95 border-t border-slate-200/80 dark:border-white/10 backdrop-blur-md z-40">
          <div className="max-w-md mx-auto flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="text-[11px] font-bold text-teal-700 dark:text-teal-300 truncate tabular-nums">
                {formatDateDisplay(preferredDate)} • {selectedTime ? formatSlotLabel(selectedTime) : slotMeta[preferredSlot].label}
              </div>
              <div className="text-[10px] text-slate-500 dark:text-zinc-400 truncate">
                {isOtherService ? customService || 'Custom' : selectedService}
              </div>
            </div>
            <button
              type="button"
              onClick={handleSubmit}
              disabled={submitting}
              className="py-2.5 px-4 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-bold text-xs shrink-0 flex items-center gap-1.5 shadow-sm cursor-pointer disabled:opacity-50"
            >
              <span>{submitting ? 'Submitting...' : 'Request Slot'}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
