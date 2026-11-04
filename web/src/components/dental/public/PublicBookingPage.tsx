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
  ChevronRight,
  HeartPulse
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
    'General Consultation & X-Ray'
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

  // Today string for min date
  const todayStr = new Date().toISOString().split('T')[0];

  // Quick date chips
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

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);

    // Validation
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
      setSubmitError('Please select or specify the reason for your visit.');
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

  // Helper for date formatting
  const formatDateDisplay = (dateIso: string) => {
    try {
      const [year, month, day] = dateIso.split('-');
      const d = new Date(Number(year), Number(month) - 1, Number(day));
      return d.toLocaleDateString('en-IN', {
        weekday: 'short',
        month: 'short',
        day: 'numeric',
        year: 'numeric'
      });
    } catch {
      return dateIso;
    }
  };

  const slotDetails = {
    morning: { label: 'Morning Slot', window: '09:00 AM - 12:00 PM', icon: Sun, color: 'text-amber-500' },
    afternoon: { label: 'Afternoon Slot', window: '12:00 PM - 04:00 PM', icon: Sunset, color: 'text-orange-500' },
    evening: { label: 'Evening Slot', window: '04:00 PM - 08:00 PM', icon: Moon, color: 'text-indigo-500' }
  };

  return (
    <div className="min-h-screen bg-gradient-to-b from-slate-50 via-slate-100 to-slate-200 dark:from-[#070b14] dark:via-[#090d16] dark:to-[#0f172a] text-slate-900 dark:text-slate-100 py-6 px-3 sm:px-6 lg:px-8 font-sans">
      <div className="max-w-2xl mx-auto">
        
        {/* ── CLINIC BRANDING HEADER ── */}
        <div className="bg-white dark:bg-[#111827] rounded-2xl shadow-sm border border-slate-200/80 dark:border-slate-800 p-5 sm:p-6 mb-5">
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
            <div className="flex items-start gap-3.5">
              <div className="w-12 h-12 rounded-xl bg-teal-600 dark:bg-teal-500 flex items-center justify-center text-white shadow-sm shrink-0">
                <Stethoscope className="w-6 h-6" />
              </div>
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <h1 className="text-lg sm:text-xl font-bold tracking-tight text-slate-900 dark:text-white leading-snug">
                    {clinic.name}
                  </h1>
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10.5px] font-semibold bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                    <ShieldCheck className="w-3 h-3" />
                    Verified Practice
                  </span>
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  {clinic.tagline}
                </p>
                <div className="flex flex-col gap-1 mt-2 text-xs text-slate-600 dark:text-slate-300">
                  <div className="flex items-center gap-1.5">
                    <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    <span>{clinic.address}</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    <span>{clinic.workingHours}</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Phone className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    <span>{clinic.phone}</span>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Doctors On Duty */}
          <div className="mt-4 pt-3.5 border-t border-slate-100 dark:border-slate-800/80">
            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500 mb-2">
              Attending Dental Specialists
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {clinic.doctors.map((doc, idx) => (
                <div key={idx} className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-800/50 border border-slate-200/60 dark:border-slate-700/60 text-xs">
                  <div className="w-6 h-6 rounded-full bg-teal-100 dark:bg-teal-900/60 text-teal-700 dark:text-teal-300 flex items-center justify-center font-bold text-[10px] shrink-0">
                    {doc.name.replace('Dr. ', '').charAt(0)}
                  </div>
                  <div className="truncate">
                    <div className="font-semibold text-slate-800 dark:text-slate-200 truncate">{doc.name}</div>
                    <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate">{doc.specialty}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* ── CONFIRMATION SCREEN (ON SUCCESS) ── */}
        {submittedData ? (
          <div className="bg-white dark:bg-[#111827] rounded-2xl shadow-sm border border-emerald-200 dark:border-emerald-900/60 p-6 sm:p-8 animate-in fade-in duration-300">
            <div className="flex flex-col items-center text-center">
              <div className="w-16 h-16 rounded-full bg-emerald-100 dark:bg-emerald-950/80 text-emerald-600 dark:text-emerald-400 flex items-center justify-center mb-4 ring-8 ring-emerald-50 dark:ring-emerald-950/40">
                <CheckCircle2 className="w-8 h-8" />
              </div>

              <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
                Appointment Request Received
              </h2>
              <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1 max-w-md">
                Thank you, <span className="font-semibold text-slate-700 dark:text-slate-200">{submittedData.patientName}</span>. Your request has been sent to our clinic reception.
              </p>

              {/* Status Pill */}
              <div className="inline-flex items-center gap-2 px-3 py-1.5 mt-3 rounded-full text-xs font-semibold bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800">
                <span className="w-2 h-2 rounded-full bg-amber-500 animate-pulse"></span>
                <span>Slot Requested • Pending Receptionist Timing Assignment</span>
              </div>

              {/* Summary Card */}
              <div className="w-full bg-slate-50 dark:bg-slate-800/40 border border-slate-200/80 dark:border-slate-800 rounded-xl p-4 mt-5 text-left text-xs sm:text-sm">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <span className="text-[11px] text-slate-400 dark:text-slate-500 uppercase font-bold block">Patient Name</span>
                    <span className="font-semibold text-slate-800 dark:text-slate-200">{submittedData.patientName}</span>
                  </div>
                  <div>
                    <span className="text-[11px] text-slate-400 dark:text-slate-500 uppercase font-bold block">WhatsApp Number</span>
                    <span className="font-semibold text-slate-800 dark:text-slate-200">{submittedData.patientPhone}</span>
                  </div>
                  <div>
                    <span className="text-[11px] text-slate-400 dark:text-slate-500 uppercase font-bold block">Treatment Requested</span>
                    <span className="font-semibold text-teal-600 dark:text-teal-400">{submittedData.service}</span>
                  </div>
                  <div>
                    <span className="text-[11px] text-slate-400 dark:text-slate-500 uppercase font-bold block">Preferred Date & Slot</span>
                    <span className="font-semibold text-slate-800 dark:text-slate-200">
                      {formatDateDisplay(submittedData.preferredDate)} • {slotDetails[submittedData.preferredSlot].label} ({slotDetails[submittedData.preferredSlot].window})
                    </span>
                  </div>
                </div>
              </div>

              {/* What Happens Next Timeline */}
              <div className="w-full mt-6 text-left">
                <div className="text-xs font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500 mb-3">
                  What Happens Next?
                </div>
                <div className="space-y-3">
                  <div className="flex items-start gap-3">
                    <div className="w-6 h-6 rounded-full bg-teal-100 dark:bg-teal-900/60 text-teal-700 dark:text-teal-300 font-bold text-xs flex items-center justify-center shrink-0 mt-0.5">
                      1
                    </div>
                    <div className="text-xs text-slate-600 dark:text-slate-300">
                      <strong className="text-slate-900 dark:text-white block">Reception Reviews Real-Time Availability</strong>
                      The receptionist checks chair occupancy and allots your exact time slot within your requested window.
                    </div>
                  </div>

                  <div className="flex items-start gap-3">
                    <div className="w-6 h-6 rounded-full bg-teal-100 dark:bg-teal-900/60 text-teal-700 dark:text-teal-300 font-bold text-xs flex items-center justify-center shrink-0 mt-0.5">
                      2
                    </div>
                    <div className="text-xs text-slate-600 dark:text-slate-300">
                      <strong className="text-slate-900 dark:text-white block">WhatsApp Confirmation Dispatched</strong>
                      You will receive an official WhatsApp message confirming your exact appointment timing and attending doctor.
                    </div>
                  </div>

                  <div className="flex items-start gap-3">
                    <div className="w-6 h-6 rounded-full bg-teal-100 dark:bg-teal-900/60 text-teal-700 dark:text-teal-300 font-bold text-xs flex items-center justify-center shrink-0 mt-0.5">
                      3
                    </div>
                    <div className="text-xs text-slate-600 dark:text-slate-300">
                      <strong className="text-slate-900 dark:text-white block">Visit & Consult</strong>
                      Arrive at the clinic 5 minutes prior to your assigned timing for a hassle-free consultation.
                    </div>
                  </div>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex flex-col sm:flex-row items-center gap-3 w-full mt-8">
                <a
                  href={`https://wa.me/${clinic.phone.replace(/\D/g, '')}?text=${encodeURIComponent(`Hello, I have requested an appointment for ${submittedData.service} on ${submittedData.preferredDate} (${submittedData.preferredSlot} slot). Name: ${submittedData.patientName}`)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full sm:flex-1 py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs flex items-center justify-center gap-2 shadow-sm transition"
                >
                  <MessageSquare className="w-4 h-4" />
                  Chat with Clinic on WhatsApp
                </a>

                <button
                  type="button"
                  onClick={handleResetForm}
                  className="w-full sm:w-auto py-2.5 px-4 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 font-bold text-xs flex items-center justify-center gap-2 transition"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Book Another Appointment
                </button>
              </div>
            </div>
          </div>
        ) : (
          /* ── INTAKE BOOKING FORM ── */
          <form onSubmit={handleSubmit} className="bg-white dark:bg-[#111827] rounded-2xl shadow-sm border border-slate-200/80 dark:border-slate-800 p-5 sm:p-7">
            
            {/* Header Notice */}
            <div className="bg-teal-50 dark:bg-teal-950/40 border border-teal-200/80 dark:border-teal-800/80 rounded-xl p-3.5 mb-6 text-xs text-teal-800 dark:text-teal-200 flex items-start gap-2.5">
              <Sparkles className="w-4 h-4 text-teal-600 dark:text-teal-400 shrink-0 mt-0.5" />
              <div>
                <strong className="block font-bold mb-0.5">Direct Clinic Slot Request</strong>
                Select your preferred date, timing window, and treatment. The receptionist reviews real-time operatory chair availability and confirms your exact timing directly on WhatsApp.
              </div>
            </div>

            {submitError && (
              <div className="bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 rounded-xl p-3 mb-5 text-xs text-rose-700 dark:text-rose-300 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{submitError}</span>
              </div>
            )}

            {/* ── SECTION 1: PATIENT INFORMATION ── */}
            <div className="mb-6">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-3">
                <span className="w-5 h-5 rounded-full bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-[10.5px] text-slate-700 dark:text-slate-300 font-bold">1</span>
                <span>Patient Information</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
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
                      className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-500 transition"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    WhatsApp Phone Number <span className="text-rose-500">*</span>
                  </label>
                  <div className="relative">
                    <div className="absolute left-3 top-2.5 text-xs font-bold text-slate-400">
                      +91
                    </div>
                    <input
                      type="tel"
                      required
                      placeholder="9876543210"
                      value={patientPhone}
                      onChange={(e) => setPatientPhone(e.target.value)}
                      className="w-full pl-12 pr-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-500 transition"
                    />
                  </div>
                  <span className="text-[10px] text-slate-400 dark:text-slate-500 mt-1 block">
                    Confirmed appointment timing will be messaged to this WhatsApp number.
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
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-500 transition"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Gender
                  </label>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(['female', 'male', 'other'] as const).map((g) => (
                      <button
                        key={g}
                        type="button"
                        onClick={() => setPatientGender(g)}
                        className={`py-2 px-2 rounded-xl text-xs font-semibold capitalize border transition text-center cursor-pointer ${
                          patientGender === g
                            ? 'bg-teal-50 dark:bg-teal-950/50 border-teal-500 text-teal-700 dark:text-teal-300'
                            : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800'
                        }`}
                      >
                        {g}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            {/* ── SECTION 2: DESIRED TREATMENT / SERVICE ── */}
            <div className="mb-6">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-3">
                <span className="w-5 h-5 rounded-full bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-[10.5px] text-slate-700 dark:text-slate-300 font-bold">2</span>
                <span>Reason for Visit / Treatment</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 mb-2.5">
                {clinic.commonServices.map((srv) => {
                  const isSelected = !isOtherService && selectedService === srv;
                  return (
                    <button
                      key={srv}
                      type="button"
                      onClick={() => {
                        setSelectedService(srv);
                        setIsOtherService(false);
                      }}
                      className={`text-left p-2.5 rounded-xl border text-xs font-medium transition flex items-center justify-between cursor-pointer ${
                        isSelected
                          ? 'bg-teal-50 dark:bg-teal-950/50 border-teal-500 text-teal-800 dark:text-teal-200 font-semibold'
                          : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                      }`}
                    >
                      <span>{srv}</span>
                      {isSelected && <Check className="w-4 h-4 text-teal-600 dark:text-teal-400 shrink-0" />}
                    </button>
                  );
                })}

                <button
                  type="button"
                  onClick={() => setIsOtherService(true)}
                  className={`text-left p-2.5 rounded-xl border text-xs font-medium transition flex items-center justify-between cursor-pointer ${
                    isOtherService
                      ? 'bg-teal-50 dark:bg-teal-950/50 border-teal-500 text-teal-800 dark:text-teal-200 font-semibold'
                      : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                  }`}
                >
                  <span>Other Specific Complaint / Checkup</span>
                  {isOtherService && <Check className="w-4 h-4 text-teal-600 dark:text-teal-400 shrink-0" />}
                </button>
              </div>

              {isOtherService && (
                <div className="mt-2">
                  <input
                    type="text"
                    required={isOtherService}
                    placeholder="Describe your dental concern (e.g. Sensitivity, Broken Cap, Bleeding Gums)"
                    value={customService}
                    onChange={(e) => setCustomService(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-500 transition"
                  />
                </div>
              )}
            </div>

            {/* ── SECTION 3: PREFERRED DATE & PREFERRED SLOT ── */}
            <div className="mb-6">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-3">
                <span className="w-5 h-5 rounded-full bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-[10.5px] text-slate-700 dark:text-slate-300 font-bold">3</span>
                <span>Preferred Date & Timing Window</span>
              </div>

              {/* Date Selection */}
              <div className="mb-4">
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  Select Date
                </label>
                
                {/* Quick Date Chips */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mb-2">
                  {quickDates.map((qd) => (
                    <button
                      key={qd.value}
                      type="button"
                      onClick={() => setPreferredDate(qd.value)}
                      className={`py-2 px-2.5 rounded-xl text-xs font-semibold border transition text-center cursor-pointer ${
                        preferredDate === qd.value
                          ? 'bg-teal-50 dark:bg-teal-950/50 border-teal-500 text-teal-700 dark:text-teal-300'
                          : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800'
                      }`}
                    >
                      <div>{qd.label}</div>
                      <div className="text-[10px] text-slate-400 font-normal">{formatDateDisplay(qd.value).split(',')[0]}</div>
                    </button>
                  ))}
                </div>

                {/* Native Date Input */}
                <div className="relative">
                  <Calendar className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                  <input
                    type="date"
                    min={todayStr}
                    value={preferredDate}
                    onChange={(e) => setPreferredDate(e.target.value)}
                    className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-500 transition"
                  />
                </div>
              </div>

              {/* Preferred Slot Window (Morning / Afternoon / Evening) */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  Select Timing Window
                </label>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  {clinic.availableSlots.map((slot) => {
                    const isSelected = preferredSlot === slot.id;
                    const meta = slotDetails[slot.id];
                    const IconComponent = meta.icon;

                    return (
                      <div
                        key={slot.id}
                        onClick={() => setPreferredSlot(slot.id)}
                        className={`p-3.5 rounded-xl border transition cursor-pointer flex flex-col justify-between ${
                          isSelected
                            ? 'bg-teal-50/70 dark:bg-teal-950/40 border-teal-500 ring-2 ring-teal-500/20 shadow-xs'
                            : 'border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800/60'
                        }`}
                      >
                        <div>
                          <div className="flex items-center justify-between mb-1.5">
                            <span className="flex items-center gap-1.5 font-bold text-xs text-slate-900 dark:text-white">
                              <IconComponent className={`w-4 h-4 ${meta.color}`} />
                              {slot.label}
                            </span>
                            <div className={`w-4 h-4 rounded-full border flex items-center justify-center ${
                              isSelected ? 'border-teal-600 bg-teal-600 text-white' : 'border-slate-300 dark:border-slate-600'
                            }`}>
                              {isSelected && <Check className="w-2.5 h-2.5" />}
                            </div>
                          </div>
                          <div className="text-xs font-bold text-teal-700 dark:text-teal-400 mb-1">
                            {slot.window}
                          </div>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                            {slot.description}
                          </p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* ── SECTION 4: CLINICAL NOTES & SYMPTOMS (OPTIONAL) ── */}
            <div className="mb-6">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-3">
                <span className="w-5 h-5 rounded-full bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-[10.5px] text-slate-700 dark:text-slate-300 font-bold">4</span>
                <span>Medical History or Symptoms (Optional)</span>
              </div>

              <textarea
                rows={2}
                placeholder="Mention tooth pain duration, medical conditions (e.g. diabetic, hypertension), or drug allergies (e.g. penicillin)..."
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-500 transition"
              />
            </div>

            {/* ── SUBMIT BUTTON ── */}
            <button
              type="submit"
              disabled={submitting}
              className="w-full py-3 px-4 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-bold text-xs sm:text-sm flex items-center justify-center gap-2 shadow-sm transition disabled:opacity-50 cursor-pointer"
            >
              {submitting ? (
                <>
                  <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin"></div>
                  <span>Submitting Slot Request...</span>
                </>
              ) : (
                <>
                  <span>Request Appointment Slot</span>
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>

            <div className="text-center mt-3 text-[11px] text-slate-400 dark:text-slate-500">
              No prepayment required. Clinic receptionist allots exact operatory timing.
            </div>
          </form>
        )}

        {/* ── FOOTER TRUST BADGE ── */}
        <div className="text-center mt-6 text-xs text-slate-400 dark:text-slate-500">
          Powered by Tharo Dental Clinic Operating System • Mavoor Road, Calicut
        </div>
      </div>
    </div>
  );
}
