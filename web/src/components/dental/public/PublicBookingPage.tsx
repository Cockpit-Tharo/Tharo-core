'use client';

import React, { useState, useEffect } from 'react';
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
  Star,
  ChevronRight,
  HeartPulse,
  ExternalLink
} from 'lucide-react';

interface ClinicDoctor {
  name: string;
  specialty: string;
  room?: string;
}

interface SlotDefinition {
  id: 'morning' | 'afternoon' | 'evening';
  label: string;
  window: string;
  description: string;
}

interface ClinicInfo {
  slug: string;
  name: string;
  tagline: string;
  address: string;
  phone: string;
  workingHours: string;
  doctors: ClinicDoctor[];
  availableSlots: SlotDefinition[];
  commonServices: string[];
  services?: Array<{
    _id?: string;
    name: string;
    category?: string;
    price: number;
    durationMinutes?: number;
    description?: string;
  }>;
}

const DEFAULT_CLINIC_INFO: ClinicInfo = {
  slug: 'calicut-dental',
  name: 'ABC Dental Clinic & Implant Center',
  tagline: 'Painless Dentistry & Digital Smile Design',
  address: 'Mavoor Road, Near Central Mall, Calicut, Kerala - 673004',
  phone: '+91 98765 43210',
  workingHours: 'Mon - Sat: 09:00 AM - 08:00 PM (Sun: On Call)',
  doctors: [
    { name: 'Dr. Manoj', specialty: 'Oral Surgery & Implants', room: 'Operatory 1' },
    { name: 'Dr. Saachi', specialty: 'Cosmetic & Restorative Dentistry', room: 'Operatory 2' },
    { name: 'Dr. Saara', specialty: 'Aligners & Orthodontics', room: 'Operatory 3' }
  ],
  availableSlots: [
    { id: 'morning', label: 'Morning Slot', window: '09:00 AM - 12:00 PM', description: 'Cleanings, diagnostic checkups, x-rays' },
    { id: 'afternoon', label: 'Afternoon Slot', window: '12:00 PM - 04:00 PM', description: 'Restorative treatments, crown preps & aligner scans' },
    { id: 'evening', label: 'Evening Slot', window: '04:00 PM - 08:00 PM', description: 'Convenient after-work hours for working professionals' }
  ],
  commonServices: [
    'Routine Teeth Cleaning & Scaling',
    'Severe Toothache & Pain Relief',
    'Root Canal Treatment (Single-Sitting RCT)',
    'Clear Aligners & Invisible Braces',
    'Dental Implants Assessment',
    'Wisdom Tooth Removal & Extraction',
    'Zirconia Crowns & Ceramic Bridges',
    'Composite Aesthetic Fillings',
    'General Dental Consultation & X-Ray'
  ]
};

interface PublicBookingPageProps {
  clinicSlug?: string;
}

export default function PublicBookingPage({ clinicSlug = 'calicut-dental' }: PublicBookingPageProps) {
  const [clinic, setClinic] = useState<ClinicInfo>(DEFAULT_CLINIC_INFO);
  const [loadingClinic, setLoadingClinic] = useState(true);

  // Form State
  const [patientName, setPatientName] = useState('');
  const [patientPhone, setPatientPhone] = useState('');
  const [patientAge, setPatientAge] = useState<number | string>(28);
  const [patientGender, setPatientGender] = useState<'female' | 'male' | 'other'>('female');
  const [selectedService, setSelectedService] = useState('Routine Teeth Cleaning & Scaling');
  const [customService, setCustomService] = useState('');
  const [isOtherService, setIsOtherService] = useState(false);
  
  // Preferred Date: default tomorrow
  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);
  const defaultDateStr = tomorrow.toISOString().split('T')[0];
  const [preferredDate, setPreferredDate] = useState(defaultDateStr);

  // Preferred Slot Window
  const [preferredSlot, setPreferredSlot] = useState<'morning' | 'afternoon' | 'evening'>('morning');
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
    preferredSlot: 'morning' | 'afternoon' | 'evening';
  } | null>(null);

  // Fetch Clinic Info on mount
  useEffect(() => {
    let isMounted = true;
    async function loadClinic() {
      try {
        const res = await fetch(`/api/dental/public/clinic-info?slug=${encodeURIComponent(clinicSlug)}`);
        if (res.ok) {
          const data = await res.json();
          if (isMounted && data.clinic) {
            setClinic(data.clinic);
            if (data.clinic.commonServices && data.clinic.commonServices.length > 0) {
              setSelectedService(data.clinic.commonServices[0]);
            }
          }
        }
      } catch (err) {
        console.warn('Could not load dynamic clinic info, using defaults:', err);
      } finally {
        if (isMounted) setLoadingClinic(false);
      }
    }
    loadClinic();
    return () => {
      isMounted = false;
    };
  }, [clinicSlug]);

  const todayStr = new Date().toISOString().split('T')[0];

  const getDateOffset = (days: number) => {
    const d = new Date();
    d.setDate(d.getDate() + days);
    return d.toISOString().split('T')[0];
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
    morning: { label: 'Morning Slot', window: '09:00 AM – 12:00 PM', icon: Sun, color: 'text-amber-500' },
    afternoon: { label: 'Afternoon Slot', window: '12:00 PM – 04:00 PM', icon: Sunset, color: 'text-orange-500' },
    evening: { label: 'Evening Slot', window: '04:00 PM – 08:00 PM', icon: Moon, color: 'text-indigo-500' }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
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

    setSubmitting(true);

    try {
      const payload = {
        tenantSlug: clinic.slug,
        branchId: 'branch_calicut',
        patientName: trimmedName,
        patientPhone: patientPhone.trim(),
        patientAge: Number(patientAge) || 28,
        patientGender,
        preferredDate,
        preferredSlot,
        service: finalService,
        notes: notes.trim(),
        source: 'website'
      };

      const res = await fetch('/api/dental/public/slot-request', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || data.details || 'Failed to submit appointment request.');
      }

      setSubmittedData({
        appointmentId: data.appointmentId || data.appointment?.id,
        patientName: trimmedName,
        patientPhone: patientPhone.trim(),
        service: finalService,
        preferredDate,
        preferredSlot
      });

      // Scroll smoothly to top on submit
      if (typeof window !== 'undefined') {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    } catch (err: any) {
      setSubmitError(err.message || 'An error occurred. Please try again.');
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
  };

  return (
    <div className="public-scroll-page w-full min-h-screen bg-slate-50 dark:bg-[#070b14] text-slate-900 dark:text-slate-100 font-sans antialiased selection:bg-teal-500 selection:text-white pb-24 lg:pb-16 overflow-y-auto">
      {/* ── TOP UTILITY NAVIGATION BAR (DESKTOP ONLY) ── */}
      <header className="hidden lg:block border-b border-slate-200/80 dark:border-slate-800 bg-white/95 dark:bg-[#0d1322]/95 backdrop-blur-md sticky top-0 z-30">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-teal-600 dark:bg-teal-500 text-white flex items-center justify-center font-bold shadow-sm shrink-0">
              <Stethoscope className="w-5 h-5" />
            </div>
            <div>
              <div className="font-bold text-sm sm:text-base text-slate-900 dark:text-white leading-tight">
                {clinic.name}
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400">
                {clinic.tagline}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-4">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/80">
              <ShieldCheck className="w-3.5 h-3.5" />
              Verified Clinic
            </span>
            <a
              href={`tel:${clinic.phone.replace(/\s+/g, '')}`}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 transition"
            >
              <Phone className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
              <span>{clinic.phone}</span>
            </a>
          </div>
        </div>
      </header>

      {/* ── MAIN CONTENT: RESPONSIVE WORKSPACE ── */}
      <main className="max-w-6xl mx-auto px-3 sm:px-6 lg:px-8 pt-3 sm:pt-6 lg:pt-8">
        
        {/* ── MOBILE COMPACT CLINIC TRUST CARD (DIRECT & SMALL ON PHONES) ── */}
        <div className="lg:hidden bg-white dark:bg-[#0f172a] rounded-2xl border border-slate-200/80 dark:border-slate-800 p-3.5 sm:p-4 shadow-sm mb-3">
          <div className="flex items-center justify-between gap-2.5">
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5">
                <div className="w-7 h-7 rounded-lg bg-teal-600 dark:bg-teal-500 text-white flex items-center justify-center font-bold shadow-2xs shrink-0">
                  <Stethoscope className="w-3.5 h-3.5" />
                </div>
                <h1 className="font-bold text-sm text-slate-900 dark:text-white leading-tight truncate">
                  {clinic.name}
                </h1>
                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[9.5px] font-semibold bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 shrink-0">
                  <ShieldCheck className="w-2.5 h-2.5" />
                  Verified
                </span>
              </div>

              {/* Stars & Reviews */}
              <div className="flex items-center gap-1.5 mt-1 text-[11px]">
                <div className="flex text-amber-400 shrink-0">
                  <Star className="w-3 h-3 fill-amber-400 text-amber-400" />
                  <Star className="w-3 h-3 fill-amber-400 text-amber-400" />
                  <Star className="w-3 h-3 fill-amber-400 text-amber-400" />
                  <Star className="w-3 h-3 fill-amber-400 text-amber-400" />
                  <Star className="w-3 h-3 fill-amber-400 text-amber-400" />
                </div>
                <span className="font-bold text-slate-800 dark:text-slate-200">4.9</span>
                <span className="text-slate-400">(280+ Reviews)</span>
                <span className="text-slate-300 dark:text-slate-600">•</span>
                <span className="text-slate-500 dark:text-slate-400 truncate">Mavoor Rd, Calicut</span>
              </div>
            </div>

            <a
              href={`tel:${clinic.phone.replace(/\s+/g, '')}`}
              className="px-2.5 py-1.5 rounded-xl bg-teal-50 dark:bg-teal-950/60 border border-teal-200/80 dark:border-teal-800 text-teal-700 dark:text-teal-300 text-xs font-bold flex items-center gap-1 shrink-0 active:scale-95 transition"
            >
              <Phone className="w-3 h-3 text-teal-600 dark:text-teal-400" />
              <span>Call</span>
            </a>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          
          {/* ── LEFT COLUMN: CLINIC AUTHORITY, DOCTORS & TRUST (DESKTOP ONLY) ── */}
          <aside className="hidden lg:block lg:col-span-5 space-y-5 lg:sticky lg:top-24">
            {/* Primary Clinic Identity Card */}
            <div className="bg-white dark:bg-[#0f172a] rounded-2xl border border-slate-200/80 dark:border-slate-800 p-5 sm:p-6 shadow-sm">
              <div className="flex items-center gap-1.5 mb-2">
                <div className="flex text-amber-400">
                  <Star className="w-4 h-4 fill-amber-400 text-amber-400" />
                  <Star className="w-4 h-4 fill-amber-400 text-amber-400" />
                  <Star className="w-4 h-4 fill-amber-400 text-amber-400" />
                  <Star className="w-4 h-4 fill-amber-400 text-amber-400" />
                  <Star className="w-4 h-4 fill-amber-400 text-amber-400" />
                </div>
                <span className="text-xs font-bold text-slate-800 dark:text-slate-200">4.9 / 5.0</span>
                <span className="text-[11px] text-slate-400">(280+ Patient Reviews)</span>
              </div>

              <h2 className="text-xl font-bold text-slate-900 dark:text-white tracking-tight">
                {clinic.name}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
                Full-spectrum digital dental surgery, painless rotary RCT, and 3D digital clear aligners in Calicut.
              </p>

              <div className="mt-4 pt-4 border-t border-slate-100 dark:border-slate-800/80 space-y-2.5 text-xs text-slate-600 dark:text-slate-300">
                <div className="flex items-start gap-2.5">
                  <MapPin className="w-4 h-4 text-teal-600 dark:text-teal-400 shrink-0 mt-0.5" />
                  <span>{clinic.address}</span>
                </div>
                <div className="flex items-start gap-2.5">
                  <Clock className="w-4 h-4 text-teal-600 dark:text-teal-400 shrink-0 mt-0.5" />
                  <div>
                    <span className="font-semibold text-slate-800 dark:text-slate-200">Open Mon – Sat</span>: 09:00 AM – 08:00 PM
                    <span className="block text-[11px] text-slate-400">Sunday on emergency call</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Attending Doctors Card */}
            <div className="bg-white dark:bg-[#0f172a] rounded-2xl border border-slate-200/80 dark:border-slate-800 p-5 shadow-sm">
              <h3 className="text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-3">
                Attending Specialists
              </h3>
              <div className="space-y-2.5">
                {clinic.doctors.map((doc, idx) => (
                  <div
                    key={idx}
                    className="flex items-center gap-3 p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-800"
                  >
                    <div className="w-9 h-9 rounded-full bg-teal-100 dark:bg-teal-900/60 text-teal-800 dark:text-teal-200 flex items-center justify-center font-bold text-xs shrink-0">
                      {doc.name.replace('Dr. ', '').charAt(0)}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-bold text-slate-900 dark:text-white truncate">
                        {doc.name}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                        {doc.specialty}
                      </div>
                    </div>
                    {doc.room && (
                      <span className="text-[10px] font-semibold text-slate-400 bg-white dark:bg-slate-900 px-2 py-0.5 rounded-md border border-slate-200/60 dark:border-slate-700/60 shrink-0">
                        {doc.room}
                      </span>
                    )}
                  </div>
                ))}
              </div>
            </div>

            {/* How It Works Guarantee */}
            <div className="bg-teal-50/70 dark:bg-teal-950/30 rounded-2xl border border-teal-200/70 dark:border-teal-800/50 p-5">
              <div className="flex items-center gap-2 font-bold text-xs text-teal-900 dark:text-teal-200 mb-2">
                <Sparkles className="w-4 h-4 text-teal-600 dark:text-teal-400" />
                <span>How Slot Request Works</span>
              </div>
              <p className="text-xs text-teal-800/90 dark:text-teal-300/90 leading-relaxed mb-3">
                1. Select your preferred date, timing window (Morning, Afternoon, or Evening), and treatment.
                <br />
                2. Our reception verifies operatory chair availability and allots your exact time slot.
                <br />
                3. You receive confirmed timing and doctor details immediately on WhatsApp.
              </p>
              <div className="text-[11px] font-semibold text-teal-700 dark:text-teal-400">
                Zero advance payment required.
              </div>
            </div>
          </aside>

          {/* ── RIGHT COLUMN: BOOKING INTAKE OR CONFIRMATION (SPAN 7) ── */}
          <div className="lg:col-span-7">
            {submittedData ? (
              /* ── CONFIRMATION CARD (ON SUCCESS) ── */
              <div className="bg-white dark:bg-[#0f172a] rounded-2xl border border-emerald-200 dark:border-emerald-800/60 p-6 sm:p-8 shadow-sm animate-in fade-in duration-300">
                <div className="flex flex-col items-center text-center">
                  <div className="w-16 h-16 rounded-2xl bg-emerald-100 dark:bg-emerald-950/80 text-emerald-600 dark:text-emerald-400 flex items-center justify-center mb-4 ring-8 ring-emerald-50 dark:ring-emerald-950/40">
                    <CheckCircle2 className="w-8 h-8" />
                  </div>

                  <h2 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
                    Slot Request Received
                  </h2>
                  <p className="text-sm text-slate-500 dark:text-slate-400 mt-1 max-w-md">
                    Thank you, <strong className="text-slate-800 dark:text-slate-200">{submittedData.patientName}</strong>. Your dental visit request is now with our reception desk.
                  </p>

                  {/* Status Pill */}
                  <div className="inline-flex items-center gap-2 px-3.5 py-1.5 mt-4 rounded-full text-xs font-semibold bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800">
                    <span className="w-2 h-2 rounded-full bg-amber-500 animate-pulse"></span>
                    <span>Slot Requested • Pending Receptionist Timing Assignment</span>
                  </div>

                  {/* Request Breakdown Card */}
                  <div className="w-full bg-slate-50 dark:bg-slate-800/40 border border-slate-200/80 dark:border-slate-800 rounded-xl p-4 sm:p-5 mt-6 text-left text-xs sm:text-sm">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <span className="text-[11px] text-slate-400 dark:text-slate-500 uppercase font-bold block">Patient Name</span>
                        <span className="font-semibold text-slate-900 dark:text-slate-100">{submittedData.patientName}</span>
                      </div>
                      <div>
                        <span className="text-[11px] text-slate-400 dark:text-slate-500 uppercase font-bold block">WhatsApp Contact</span>
                        <span className="font-semibold text-slate-900 dark:text-slate-100">{submittedData.patientPhone}</span>
                      </div>
                      <div>
                        <span className="text-[11px] text-slate-400 dark:text-slate-500 uppercase font-bold block">Procedure Requested</span>
                        <span className="font-semibold text-teal-600 dark:text-teal-400">{submittedData.service}</span>
                      </div>
                      <div>
                        <span className="text-[11px] text-slate-400 dark:text-slate-500 uppercase font-bold block">Preferred Date & Window</span>
                        <span className="font-semibold text-slate-900 dark:text-slate-100">
                          {formatDateDisplay(submittedData.preferredDate)} • {slotMeta[submittedData.preferredSlot].label}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* What Happens Next Steps */}
                  <div className="w-full mt-6 text-left">
                    <h3 className="text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-3">
                      What Happens Next?
                    </h3>
                    <div className="space-y-3 text-xs text-slate-600 dark:text-slate-300">
                      <div className="flex items-start gap-3">
                        <div className="w-6 h-6 rounded-full bg-teal-100 dark:bg-teal-900/60 text-teal-700 dark:text-teal-300 font-bold text-xs flex items-center justify-center shrink-0 mt-0.5">
                          1
                        </div>
                        <div>
                          <strong className="text-slate-900 dark:text-white block">Reception Assigns Exact Operatory Time</strong>
                          Our front desk verifies chair schedules and allots your exact appointment time within your preferred slot.
                        </div>
                      </div>

                      <div className="flex items-start gap-3">
                        <div className="w-6 h-6 rounded-full bg-teal-100 dark:bg-teal-900/60 text-teal-700 dark:text-teal-300 font-bold text-xs flex items-center justify-center shrink-0 mt-0.5">
                          2
                        </div>
                        <div>
                          <strong className="text-slate-900 dark:text-white block">Instant WhatsApp Notification</strong>
                          You will receive a confirmation message on WhatsApp with your exact time, doctor name, and clinic location pin.
                        </div>
                      </div>

                      <div className="flex items-start gap-3">
                        <div className="w-6 h-6 rounded-full bg-teal-100 dark:bg-teal-900/60 text-teal-700 dark:text-teal-300 font-bold text-xs flex items-center justify-center shrink-0 mt-0.5">
                          3
                        </div>
                        <div>
                          <strong className="text-slate-900 dark:text-white block">Visit Clinic</strong>
                          Simply show your WhatsApp confirmation on arrival. No waiting queue.
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Actions */}
                  <div className="flex flex-col sm:flex-row items-center gap-3 w-full mt-8">
                    <a
                      href={`https://wa.me/${clinic.phone.replace(/\D/g, '')}?text=${encodeURIComponent(`Hello, I have submitted an appointment request for ${submittedData.service} on ${submittedData.preferredDate} (${submittedData.preferredSlot} slot). Name: ${submittedData.patientName}`)}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="w-full sm:flex-1 py-3 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs sm:text-sm flex items-center justify-center gap-2 shadow-sm transition"
                    >
                      <MessageSquare className="w-4 h-4" />
                      Chat with Clinic on WhatsApp
                    </a>

                    <button
                      type="button"
                      onClick={handleResetForm}
                      className="w-full sm:w-auto py-3 px-4 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 font-bold text-xs sm:text-sm flex items-center justify-center gap-2 transition"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      Book Another Visit
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              /* ── HIGH-CONVERSION INTAKE FORM ── */
              <form onSubmit={handleSubmit} className="bg-white dark:bg-[#0f172a] rounded-2xl border border-slate-200/80 dark:border-slate-800 p-4 sm:p-6 lg:p-8 shadow-sm space-y-4 sm:space-y-6">
                
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h2 className="text-base sm:text-xl font-bold tracking-tight text-slate-900 dark:text-white leading-tight">
                      Request an Appointment Slot
                    </h2>
                    <p className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      Select your preferred date, timing window, and reason for visit.
                    </p>
                  </div>
                  <span className="hidden sm:inline-block text-[11px] font-semibold text-teal-700 dark:text-teal-400 bg-teal-50 dark:bg-teal-950/60 px-2.5 py-1 rounded-full border border-teal-200 dark:border-teal-800 shrink-0">
                    No Prepayment
                  </span>
                </div>

                {submitError && (
                  <div className="bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 rounded-xl p-3 text-xs text-rose-700 dark:text-rose-300 flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>{submitError}</span>
                  </div>
                )}

                {/* ── 1. PATIENT INFORMATION ── */}
                <div className="space-y-3">
                  <h3 className="text-xs font-bold text-slate-800 dark:text-slate-200 uppercase tracking-wider">
                    Patient Details
                  </h3>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        Full Name <span className="text-rose-500">*</span>
                      </label>
                      <div className="relative">
                        <User className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                        <input
                          type="text"
                          required
                          placeholder="e.g. Ramesh Kumar"
                          value={patientName}
                          onChange={(e) => setPatientName(e.target.value)}
                          className="w-full pl-9 pr-3 py-2 sm:py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-900/60 text-xs sm:text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-500 transition"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        WhatsApp Phone Number <span className="text-rose-500">*</span>
                      </label>
                      <div className="relative">
                        <div className="absolute left-3 top-2 text-xs font-bold text-slate-400">
                          +91
                        </div>
                        <input
                          type="tel"
                          required
                          placeholder="98765 43210"
                          value={patientPhone}
                          onChange={(e) => setPatientPhone(e.target.value)}
                          className="w-full pl-11 pr-3 py-2 sm:py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-900/60 text-xs sm:text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-500 transition"
                        />
                      </div>
                      <span className="text-[10px] text-slate-400 dark:text-slate-500 mt-0.5 block">
                        We send your confirmed time slot to this WhatsApp number.
                      </span>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        Age
                      </label>
                      <input
                        type="number"
                        min="1"
                        max="110"
                        placeholder="28"
                        value={patientAge}
                        onChange={(e) => setPatientAge(e.target.value)}
                        className="w-full px-3 py-2 sm:py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-900/60 text-xs sm:text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-500 transition"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        Gender
                      </label>
                      <div className="grid grid-cols-3 gap-1.5 sm:gap-2">
                        {(['female', 'male', 'other'] as const).map((g) => (
                          <button
                            key={g}
                            type="button"
                            onClick={() => setPatientGender(g)}
                            className={`py-1.5 sm:py-2 px-1.5 rounded-xl text-xs font-semibold capitalize border transition text-center cursor-pointer ${
                              patientGender === g
                                ? 'bg-teal-600 text-white border-teal-600 shadow-sm'
                                : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                            }`}
                          >
                            {g}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>

                {/* ── 2. REASON FOR VISIT / TREATMENT ── */}
                <div className="space-y-2.5 pt-3 border-t border-slate-100 dark:border-slate-800/80">
                  <div className="flex items-center justify-between">
                    <h3 className="text-xs font-bold text-slate-800 dark:text-slate-200 uppercase tracking-wider">
                      Reason for Visit / Treatment
                    </h3>
                    <span className="text-[10.5px] text-slate-400">Select one</span>
                  </div>

                  <div className="grid grid-cols-2 gap-1.5 sm:gap-2.5">
                    {clinic.commonServices.map((srv) => {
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
                          className={`text-left p-2 sm:p-3 rounded-xl border text-[11px] sm:text-xs transition flex items-center justify-between cursor-pointer ${
                            isSelected
                              ? 'bg-teal-50 dark:bg-teal-950/60 border-teal-500 text-teal-900 dark:text-teal-100 font-semibold ring-1 ring-teal-500'
                              : 'border-slate-200/80 dark:border-slate-700/80 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/60'
                          }`}
                        >
                          <div className="min-w-0 pr-1">
                            <span className="truncate block font-medium">{srv}</span>
                            {srvDetail && srvDetail.price > 0 && (
                              <span className="text-[10px] text-teal-600 dark:text-teal-400 font-mono block mt-0.5">
                                From ₹{srvDetail.price.toLocaleString('en-IN')}
                              </span>
                            )}
                          </div>
                          {isSelected ? (
                            <div className="w-4 h-4 rounded-full bg-teal-600 text-white flex items-center justify-center shrink-0 ml-1">
                              <Check className="w-2.5 h-2.5" />
                            </div>
                          ) : (
                            <div className="w-4 h-4 rounded-full border border-slate-300 dark:border-slate-600 shrink-0 ml-1" />
                          )}
                        </button>
                      );
                    })}

                    <button
                      type="button"
                      onClick={() => setIsOtherService(true)}
                      className={`text-left p-2 sm:p-3 rounded-xl border text-[11px] sm:text-xs transition flex items-center justify-between cursor-pointer col-span-2 ${
                        isOtherService
                          ? 'bg-teal-50 dark:bg-teal-950/60 border-teal-500 text-teal-900 dark:text-teal-100 font-semibold ring-1 ring-teal-500'
                          : 'border-slate-200/80 dark:border-slate-700/80 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/60'
                      }`}
                    >
                      <span>Other Specific Treatment / Checkup</span>
                      {isOtherService ? (
                        <div className="w-4 h-4 rounded-full bg-teal-600 text-white flex items-center justify-center shrink-0 ml-1">
                          <Check className="w-2.5 h-2.5" />
                        </div>
                      ) : (
                        <div className="w-4 h-4 rounded-full border border-slate-300 dark:border-slate-600 shrink-0 ml-1" />
                      )}
                    </button>
                  </div>

                  {isOtherService && (
                    <div className="mt-2">
                      <input
                        type="text"
                        required={isOtherService}
                        placeholder="Describe your dental symptom (e.g. Broken filling, Gum bleeding, Jaw pain)"
                        value={customService}
                        onChange={(e) => setCustomService(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-900/60 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-500 transition"
                      />
                    </div>
                  )}
                </div>

                {/* ── 3. PREFERRED DATE & PREFERRED SLOT WINDOW ── */}
                <div className="space-y-3 pt-3 border-t border-slate-100 dark:border-slate-800/80">
                  <h3 className="text-xs font-bold text-slate-800 dark:text-slate-200 uppercase tracking-wider">
                    Preferred Date & Timing Window
                  </h3>

                  {/* Date Selector */}
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                      Choose Date
                    </label>
                    <div className="grid grid-cols-4 gap-1.5 sm:gap-2 mb-2">
                      {quickDates.map((qd) => {
                        const isDateSelected = preferredDate === qd.value;
                        return (
                          <button
                            key={qd.value}
                            type="button"
                            onClick={() => setPreferredDate(qd.value)}
                            className={`py-1.5 sm:py-2 px-1 rounded-xl text-xs font-semibold border transition text-center cursor-pointer ${
                              isDateSelected
                                ? 'bg-teal-600 text-white border-teal-600 shadow-sm'
                                : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                            }`}
                          >
                            <div className="font-bold text-[11px] sm:text-xs">{qd.label}</div>
                            <div className={`text-[9.5px] sm:text-[10px] ${isDateSelected ? 'text-teal-100' : 'text-slate-400'}`}>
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
                        onChange={(e) => setPreferredDate(e.target.value)}
                        className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-900/60 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-500 transition"
                      />
                    </div>
                  </div>

                  {/* Preferred Slot (Morning / Afternoon / Evening) */}
                  <div className="pt-1">
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                      Preferred Slot Window
                    </label>

                    <div className="grid grid-cols-3 gap-1.5 sm:gap-3">
                      {clinic.availableSlots.map((slot) => {
                        const isSelected = preferredSlot === slot.id;
                        const meta = slotMeta[slot.id];
                        const IconComponent = meta.icon;

                        return (
                          <div
                            key={slot.id}
                            onClick={() => setPreferredSlot(slot.id)}
                            className={`p-2.5 sm:p-3.5 rounded-xl border transition cursor-pointer flex flex-col justify-between ${
                              isSelected
                                ? 'bg-teal-50/80 dark:bg-teal-950/60 border-teal-500 ring-2 ring-teal-500/30 shadow-xs'
                                : 'border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800/60'
                            }`}
                          >
                            <div>
                              <div className="flex items-center justify-between mb-1">
                                <span className="flex items-center gap-1 font-bold text-[11px] sm:text-xs text-slate-900 dark:text-white">
                                  <IconComponent className={`w-3.5 h-3.5 ${meta.color} shrink-0`} />
                                  <span className="truncate">{slot.label.replace(' Slot', '')}</span>
                                </span>
                                <div className={`w-3.5 h-3.5 rounded-full border flex items-center justify-center shrink-0 ${
                                  isSelected ? 'border-teal-600 bg-teal-600 text-white' : 'border-slate-300 dark:border-slate-600'
                                }`}>
                                  {isSelected && <Check className="w-2 h-2" />}
                                </div>
                              </div>
                              <div className="text-[10px] sm:text-xs font-bold text-teal-700 dark:text-teal-300">
                                {slot.window}
                              </div>
                              <p className="text-[9.5px] sm:text-[11px] text-slate-500 dark:text-slate-400 leading-tight mt-1 hidden sm:block">
                                {slot.description}
                              </p>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>

                {/* ── 4. CLINICAL NOTES (OPTIONAL) ── */}
                <div className="space-y-1.5 pt-3 border-t border-slate-100 dark:border-slate-800/80">
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Specific Symptoms or Medical History (Optional)
                  </label>
                  <textarea
                    rows={2}
                    placeholder="E.g. Throbbing pain since 2 days, diabetic, allergic to penicillin..."
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-900/60 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-500 transition"
                  />
                </div>

                {/* ── SUBMIT CTA ── */}
                <div className="pt-1">
                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full py-3 sm:py-3.5 px-4 rounded-xl bg-teal-600 hover:bg-teal-700 active:bg-teal-800 text-white font-bold text-xs sm:text-sm flex items-center justify-center gap-2 shadow-sm transition disabled:opacity-50 cursor-pointer"
                  >
                    {submitting ? (
                      <>
                        <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin"></div>
                        <span>Submitting Slot Request...</span>
                      </>
                    ) : (
                      <>
                        <span>Request Appointment Slot ({slotMeta[preferredSlot].label})</span>
                        <ArrowRight className="w-4 h-4" />
                      </>
                    )}
                  </button>
                  <p className="text-center text-[10.5px] sm:text-[11px] text-slate-400 dark:text-slate-500 mt-2">
                    Zero advance payment. Our receptionist allots your exact time and attending doctor.
                  </p>
                </div>
              </form>
            )}
          </div>
        </div>
      </main>

      {/* ── MOBILE STICKY BOTTOM ACTION BAR (ONLY WHEN FORM NOT SUBMITTED) ── */}
      {!submittedData && (
        <div className="lg:hidden fixed bottom-0 left-0 right-0 p-3 bg-white/95 dark:bg-[#0d1322]/95 border-t border-slate-200/80 dark:border-slate-800 backdrop-blur-md z-40">
          <div className="max-w-md mx-auto flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="text-[11px] font-bold text-teal-700 dark:text-teal-300 truncate">
                {formatDateDisplay(preferredDate)} • {slotMeta[preferredSlot].label}
              </div>
              <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                {isOtherService ? (customService || 'Custom') : selectedService}
              </div>
            </div>
            <button
              type="button"
              onClick={handleSubmit}
              disabled={submitting}
              className="py-2.5 px-4 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-bold text-xs shrink-0 flex items-center gap-1.5 shadow-sm cursor-pointer disabled:opacity-50"
            >
              {submitting ? 'Submitting...' : 'Request Slot'}
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
