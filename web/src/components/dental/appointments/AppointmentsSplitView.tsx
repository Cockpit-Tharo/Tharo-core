'use client';

import React, { useState, useMemo, useEffect } from 'react';
import { DentalAppointment, DentalAppointmentStatus, DentalService } from '@/types/dental';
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
  FileText,
  XCircle,
  ChevronLeft,
  ChevronRight,
  MessageCircle,
  X,
  User,
  Phone,
  Building,
  Activity,
  Layers,
  Edit2,
  Trash2,
  ArrowLeft,
  Star,
  Sun,
  Sunset,
  Moon,
  Send,
  Link2,
  ExternalLink,
  Check
} from 'lucide-react';

interface AppointmentsViewProps {
  appointments: DentalAppointment[];
  services?: DentalService[];
  onRefresh: () => void;
  onUpdateStatus: (
    id: string, 
    status: DentalAppointmentStatus,
    completionAction?: 'review_and_thank_you' | 'schedule_followup' | 'thank_you_only' | 'complete_only',
    customMessage?: string,
    followUpBooking?: { date: string; time?: string; reason?: string; doctorId?: string; doctorName?: string; chairId?: string }
  ) => Promise<void>;
  onSelectPatientChart?: (patient: { customerId: string; patientName: string; patientPhone: string; doctorName?: string }) => void;
  onNavigateToPrescriptions?: (patient: { customerId: string; patientName: string; patientPhone: string }) => void;
  onOpenWhatsApp?: (patient: { name: string; phone: string; customerId?: string }) => void;
  loading?: boolean;
  selectedBranch?: string;
  branches?: Array<{ id: string; name: string; address?: string }>;
  onBranchChange?: (branchId: string) => void;
}

const COMMON_SERVICES = [
  'Teeth Cleaning',
  'Root Canal Treatment',
  'Crown & Bridges',
  'Aligners & Braces',
  'Wisdom Tooth Removal',
  'Consultation & X-Ray',
  'Tooth Extraction',
  'Dental Implants',
  'Composite Filling'
];

const DENTAL_FOLLOWUP_REASONS = [
  'Routine Checkup & Prophylaxis',
  'Post-Op Healing Assessment & Suture Removal',
  'Crown / Bridge Polish & Occlusion Check',
  'Permanent Crown Cementation',
  'Orthodontic / Aligner Progress Review',
  'Root Canal Post-Obturation Review',
  'Dental Implant Osseointegration Check',
  'Periodontal Maintenance & Deep Cleaning',
  'Cavity Prevention & Fluoride Check',
  'Bite Adjustment & TMJ Evaluation',
  'General Follow-up Consultation'
];

const OPERATING_HOURS = [8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19];

const OPERATORY_CHAIRS = [
  { id: 'chair_1', name: 'Operatory 1', specialty: 'Surgical & RCT', doctor: 'Dr. Manoj', doctorId: 'doc_manoj' },
  { id: 'chair_2', name: 'Operatory 2', specialty: 'Hygiene & Scaling', doctor: 'Dr. Priya', doctorId: 'doc_priya' },
  { id: 'chair_3', name: 'Operatory 3', specialty: 'Aligners & Ortho', doctor: 'Dr. Suresh', doctorId: 'doc_suresh' },
];

export const AppointmentsSplitView: React.FC<AppointmentsViewProps> = ({
  appointments,
  services = [],
  onRefresh,
  onUpdateStatus,
  onSelectPatientChart,
  onNavigateToPrescriptions,
  onOpenWhatsApp,
  loading = false,
  selectedBranch = 'branch_calicut',
  branches = [],
  onBranchChange
}) => {
  const [clinicServices, setClinicServices] = useState<DentalService[]>(services);

  useEffect(() => {
    if (services && services.length > 0) {
      setClinicServices(services);
    } else {
      apiClient('/api/dental/services')
        .then(res => {
          if (res?.services && res.services.length > 0) {
            setClinicServices(res.services);
          }
        })
        .catch(() => {});
    }
  }, [services]);

  // Main View Mode Toggle: 'table' (default) vs 'calendar', retained across browser refreshes
  const [viewMode, setViewMode] = useState<'table' | 'calendar'>('table');

  // Calendar Scale: 'day' (default) vs 'week' vs 'month'
  const [calendarScale, setCalendarScale] = useState<'day' | 'week' | 'month'>('day');

  // Retain view mode & calendar scale across browser refreshes
  useEffect(() => {
    try {
      const savedMode = localStorage.getItem('tharo_appointments_view_mode');
      if (savedMode === 'calendar' || savedMode === 'table') {
        setViewMode(savedMode);
      }
      const savedScale = localStorage.getItem('tharo_appointments_calendar_scale');
      if (savedScale === 'day' || savedScale === 'week' || savedScale === 'month') {
        setCalendarScale(savedScale);
      }
    } catch (e) {
      // Ignore localStorage access restrictions
    }
  }, []);

  const handleViewModeChange = (mode: 'table' | 'calendar') => {
    setViewMode(mode);
    try {
      localStorage.setItem('tharo_appointments_view_mode', mode);
    } catch (e) {}
  };

  const handleCalendarScaleChange = (scale: 'day' | 'week' | 'month') => {
    setCalendarScale(scale);
    try {
      localStorage.setItem('tharo_appointments_calendar_scale', scale);
    } catch (e) {}
  };

  // Filters (for Table & Calendar)
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [selectedDateFilter, setSelectedDateFilter] = useState<string>('');
  const [doctorFilter, setDoctorFilter] = useState<string>('all');

  // Mobile UI Customization & Filtering States
  const [mobileCardDensity, setMobileCardDensity] = useState<'detailed' | 'compact'>('detailed');
  const [mobileDayChairFilter, setMobileDayChairFilter] = useState<string>('all');
  const [mobileWeekSelectedDate, setMobileWeekSelectedDate] = useState<string>(() => new Date().toISOString().split('T')[0]);
  const [mobileMonthSelectedDate, setMobileMonthSelectedDate] = useState<string>(() => new Date().toISOString().split('T')[0]);

  // Calendar Base Date (for navigating days / weeks / months)
  const [currentCalendarDate, setCurrentCalendarDate] = useState(() => new Date());

  // Selected Appointment Flyout / Modal
  const [selectedAppointment, setSelectedAppointment] = useState<DentalAppointment | null>(null);

  // Reload / Reseed Complete Week Appointments State
  const [isReloadingWeek, setIsReloadingWeek] = useState(false);
  const [reloadBanner, setReloadBanner] = useState<string | null>(null);

  const handleReloadWeekData = async () => {
    if (isReloadingWeek) return;
    setIsReloadingWeek(true);
    setReloadBanner(null);
    try {
      const res = await apiClient('/api/dental/seed-mock?reset=true', { method: 'POST' });
      onRefresh();
      const count = res?.appointmentsCount || 40;
      setReloadBanner(`Complete week schedule reloaded successfully (${count} appointments across Mon-Sun).`);
      setTimeout(() => setReloadBanner(null), 6000);
    } catch (err: any) {
      alert(`Could not reload week appointments: ${err.message || 'Unknown error'}`);
    } finally {
      setIsReloadingWeek(false);
    }
  };

  // Floating Notification Toast State
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 4500);
  };

  // Assign Slot Modal State (For WhatsApp & External Slot Inquiries)
  const [assigningSlotAppointment, setAssigningSlotAppointment] = useState<DentalAppointment | null>(null);
  const [isSubmittingAssignSlot, setIsSubmittingAssignSlot] = useState(false);
  const [assignSlotForm, setAssignSlotForm] = useState({
    date: new Date().toISOString().split('T')[0],
    time: '10:00',
    durationMinutes: 30,
    doctorId: 'doc_manoj',
    doctorName: 'Dr. Manoj',
    chairId: 'chair_1',
    sendWhatsAppConfirmation: true
  });

  const getSuggestedSlotChips = (slot?: 'morning' | 'afternoon' | 'evening') => {
    if (slot === 'morning') return ['09:30', '10:00', '10:30', '11:00', '11:30'];
    if (slot === 'afternoon') return ['12:30', '13:00', '14:00', '14:30', '15:30'];
    if (slot === 'evening') return ['16:30', '17:00', '17:30', '18:00', '18:30'];
    return ['10:00', '11:30', '14:00', '16:00', '17:30'];
  };

  const handleOpenAssignSlot = (appt: DentalAppointment) => {
    try {
      const d = appt.scheduledTime ? new Date(appt.scheduledTime) : new Date();
      const dateStr = d.toISOString().split('T')[0];
      const slot = appt.preferredSlot || (d.getHours() < 12 ? 'morning' : d.getHours() < 17 ? 'afternoon' : 'evening');
      const defaultTime = slot === 'morning' ? '10:00' : slot === 'afternoon' ? '14:00' : '17:30';
      setAssignSlotForm({
        date: dateStr,
        time: defaultTime,
        durationMinutes: appt.durationMinutes || 30,
        doctorId: appt.doctorId || 'doc_manoj',
        doctorName: appt.doctorName || 'Dr. Manoj',
        chairId: appt.chairId || 'chair_1',
        sendWhatsAppConfirmation: true
      });
      setAssigningSlotAppointment(appt);
      if (selectedAppointment?._id === appt._id) {
        setSelectedAppointment(null);
      }
    } catch (e) {
      console.error('Error opening assign slot modal:', e);
    }
  };

  const handleAssignSlotSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!assigningSlotAppointment) return;
    setIsSubmittingAssignSlot(true);
    try {
      const scheduledDateTime = new Date(`${assignSlotForm.date}T${assignSlotForm.time}:00`);
      await apiClient(`/api/dental/appointments/${assigningSlotAppointment._id}`, {
        method: 'PUT',
        body: JSON.stringify({
          scheduledTime: scheduledDateTime.toISOString(),
          durationMinutes: Number(assignSlotForm.durationMinutes),
          doctorId: assignSlotForm.doctorId,
          doctorName: assignSlotForm.doctorName,
          chairId: assignSlotForm.chairId,
          status: 'confirmed',
          slotAssigned: true,
          sendWhatsAppConfirmation: assignSlotForm.sendWhatsAppConfirmation
        })
      });
      showToast(`Slot assigned! Booking confirmed and WhatsApp notification sent to ${assigningSlotAppointment.patientName}.`);
      setAssigningSlotAppointment(null);
      onRefresh();
    } catch (err: any) {
      alert(`Could not assign slot: ${err.message}`);
    } finally {
      setIsSubmittingAssignSlot(false);
    }
  };

  // Complete Dental Visit Modal State (4-Option Post Visit Action)
  const [completingAppointment, setCompletingAppointment] = useState<DentalAppointment | null>(null);
  const [completionOption, setCompletionOption] = useState<'review_and_thank_you' | 'schedule_followup' | 'thank_you_only' | 'complete_only'>('review_and_thank_you');
  const [customCompletionMessage, setCustomCompletionMessage] = useState('');
  const [isSubmittingCompletion, setIsSubmittingCompletion] = useState(false);

  // Follow-up Scheduling Sub-State
  const [followUpPreset, setFollowUpPreset] = useState<'1m' | '3m' | '6m' | 'custom'>('1m');
  const [followUpDate, setFollowUpDate] = useState<string>('');
  const [followUpTime, setFollowUpTime] = useState<string>('11:00');
  const [followUpReason, setFollowUpReason] = useState<string>('Routine Checkup & Prophylaxis');
  const [isCustomReason, setIsCustomReason] = useState<boolean>(false);

  const getPresetDate = (preset: '1m' | '3m' | '6m') => {
    const d = new Date();
    if (preset === '1m') d.setMonth(d.getMonth() + 1);
    else if (preset === '3m') d.setMonth(d.getMonth() + 3);
    else if (preset === '6m') d.setMonth(d.getMonth() + 6);
    return d.toISOString().split('T')[0];
  };

  const updateFollowUpMessage = (appt: DentalAppointment, dateStr: string, timeStr: string, reasonStr: string) => {
    const docName = appt.doctorName || 'Dr. Manoj';
    const docLabel = docName.startsWith('Dr.') ? docName : `Dr. ${docName}`;
    let formattedDate = dateStr;
    try {
      const parts = dateStr.split('-');
      if (parts.length === 3) {
        const d = new Date(parseInt(parts[0], 10), parseInt(parts[1], 10) - 1, parseInt(parts[2], 10));
        formattedDate = d.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
      }
    } catch {}

    setCustomCompletionMessage(
      `Dear ${appt.patientName}, thank you for visiting our dental clinic today! We have scheduled your follow-up visit on ${formattedDate} at ${timeStr} with ${docLabel} for ${reasonStr}. If you need to adjust this date, feel free to reply here. Keep smiling!`
    );
  };

  const handleOpenCompleteVisit = (appt: DentalAppointment) => {
    const docName = appt.doctorName || 'Dr. Manoj';
    const docLabel = docName.startsWith('Dr.') ? docName : `Dr. ${docName}`;
    const defaultDate = getPresetDate('1m');
    const defaultReason = appt.reasonForVisit ? `Follow-up: ${appt.reasonForVisit}` : 'Routine Checkup & Prophylaxis';

    setCompletingAppointment(appt);
    setCompletionOption('review_and_thank_you');
    setFollowUpPreset('1m');
    setFollowUpDate(defaultDate);
    setFollowUpTime('11:00');
    setFollowUpReason(defaultReason);
    setIsCustomReason(false);
    setCustomCompletionMessage(
      `Dear ${appt.patientName}, thank you for visiting our dental clinic today! ${docLabel} was pleased to care for you. If you had a comfortable visit, we would deeply appreciate your 5-star review: https://g.page/r/dental-review?tharo. Keep smiling!`
    );
    if (selectedAppointment?._id === appt._id) {
      setSelectedAppointment(null);
    }
  };

  const handleSelectFollowUpPreset = (preset: '1m' | '3m' | '6m') => {
    setFollowUpPreset(preset);
    const newDate = getPresetDate(preset);
    setFollowUpDate(newDate);
    if (completingAppointment) {
      updateFollowUpMessage(completingAppointment, newDate, followUpTime, followUpReason);
    }
  };

  const handleCustomFollowUpDateChange = (dateVal: string) => {
    setFollowUpPreset('custom');
    setFollowUpDate(dateVal);
    if (completingAppointment) {
      updateFollowUpMessage(completingAppointment, dateVal, followUpTime, followUpReason);
    }
  };

  const handleFollowUpTimeChange = (timeVal: string) => {
    setFollowUpTime(timeVal);
    if (completingAppointment) {
      updateFollowUpMessage(completingAppointment, followUpDate, timeVal, followUpReason);
    }
  };

  const handleFollowUpReasonChange = (reasonVal: string) => {
    setFollowUpReason(reasonVal);
    if (completingAppointment) {
      updateFollowUpMessage(completingAppointment, followUpDate, followUpTime, reasonVal);
    }
  };

  const handleCompleteVisitSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!completingAppointment) return;
    setIsSubmittingCompletion(true);
    try {
      const isFollowUp = completionOption === 'schedule_followup';
      const followUpPayload = isFollowUp && followUpDate ? {
        date: followUpDate,
        time: followUpTime,
        reason: followUpReason,
        doctorId: completingAppointment.doctorId,
        doctorName: completingAppointment.doctorName,
        chairId: completingAppointment.chairId
      } : undefined;

      await onUpdateStatus(
        completingAppointment._id,
        'completed',
        completionOption,
        completionOption !== 'complete_only' ? customCompletionMessage : undefined,
        followUpPayload
      );

      const successText = completionOption === 'review_and_thank_you'
        ? `Visit completed! WhatsApp review request sent to ${completingAppointment.patientName}.`
        : completionOption === 'schedule_followup'
        ? `Visit completed and follow-up scheduled for ${completingAppointment.patientName} on ${followUpDate}!`
        : completionOption === 'thank_you_only'
        ? `Visit completed! WhatsApp thank you sent to ${completingAppointment.patientName}.`
        : `Visit marked as completed for ${completingAppointment.patientName}.`;

      showToast(successText);
      setCompletingAppointment(null);
      onRefresh();
    } catch (err: any) {
      alert(`Could not complete visit: ${err.message}`);
    } finally {
      setIsSubmittingCompletion(false);
    }
  };

  // Confirm Booking (Blue Tick Action)
  const handleConfirmBooking = async (appt: DentalAppointment) => {
    try {
      await onUpdateStatus(appt._id, 'confirmed');
      showToast(`Booking confirmed! WhatsApp confirmation sent to ${appt.patientName}.`);
    } catch (err: any) {
      alert(`Could not confirm booking: ${err.message}`);
    }
  };

  // Cancel Appointment (Red X Action)
  const handleCancelAppointment = async (appt: DentalAppointment) => {
    const confirmed = window.confirm(`Are you sure you want to cancel the appointment for ${appt.patientName}?`);
    if (!confirmed) return;
    try {
      await onUpdateStatus(appt._id, 'cancelled');
      showToast(`Appointment for ${appt.patientName} was cancelled.`);
      if (selectedAppointment?._id === appt._id) {
        setSelectedAppointment(null);
      }
      onRefresh();
    } catch (err: any) {
      alert(`Could not cancel appointment: ${err.message}`);
    }
  };

  // Receptionist Quick Dispatch Bar State (Send Link to Patient)
  const [quickPatientName, setQuickPatientName] = useState('');
  const [quickPatientPhone, setQuickPatientPhone] = useState('');
  const [isSendingLink, setIsSendingLink] = useState(false);

  const handleSendBookingLink = async () => {
    const origin = typeof window !== 'undefined' ? window.location.origin : 'http://localhost:3000';
    const bookingUrl = `${origin}/book/calicut-dental`;

    if (quickPatientPhone.trim()) {
      setIsSendingLink(true);
      try {
        await apiClient('/api/dental/appointments/send-booking-link', {
          method: 'POST',
          body: JSON.stringify({
            patientName: quickPatientName.trim(),
            patientPhone: quickPatientPhone.trim(),
            clinicSlug: 'calicut-dental'
          })
        });
        showToast(`Booking link sent to ${quickPatientName.trim() || 'Patient'} (${quickPatientPhone.trim()}) via WhatsApp!`);
        if (typeof navigator !== 'undefined' && navigator.clipboard) {
          navigator.clipboard.writeText(bookingUrl);
        }
        setQuickPatientName('');
        setQuickPatientPhone('');
      } catch (err: any) {
        showToast(`Could not send WhatsApp link: ${err.message || 'Error'}`);
      } finally {
        setIsSendingLink(false);
      }
    } else {
      if (typeof navigator !== 'undefined' && navigator.clipboard) {
        navigator.clipboard.writeText(bookingUrl);
      }
      showToast('Booking link copied to clipboard! (Or add phone to send via WhatsApp)');
    }
  };

  // New Booking Modal State
  const [isNewBookingOpen, setIsNewBookingOpen] = useState(false);
  const [isSubmittingBooking, setIsSubmittingBooking] = useState(false);
  const [bookingForm, setBookingForm] = useState<{
    patientName: string;
    patientPhone: string;
    patientAge: number;
    patientGender: 'male' | 'female' | 'other';
    service: string;
    doctorName: string;
    doctorId: string;
    chairId: string;
    date: string;
    time: string;
    durationMinutes: number;
    notes: string;
  }>({
    patientName: '',
    patientPhone: '+91 ',
    patientAge: 28,
    patientGender: 'female',
    service: 'Teeth Cleaning',
    doctorName: 'Dr. Manoj',
    doctorId: 'doc_manoj',
    chairId: 'chair_1',
    date: new Date().toISOString().split('T')[0],
    time: '11:00',
    durationMinutes: 30,
    notes: ''
  });

  // Edit Appointment Modal State (Full CRUD Update)
  const [editingAppointment, setEditingAppointment] = useState<DentalAppointment | null>(null);
  const [isSubmittingEdit, setIsSubmittingEdit] = useState(false);
  const [editForm, setEditForm] = useState({
    patientName: '',
    patientPhone: '',
    patientAge: 28,
    patientGender: 'female' as 'male' | 'female' | 'other',
    service: '',
    doctorName: 'Dr. Manoj',
    doctorId: 'doc_manoj',
    chairId: 'chair_1',
    date: '',
    time: '',
    durationMinutes: 30,
    status: 'pending' as DentalAppointmentStatus,
    notes: ''
  });

  const handleOpenEdit = (appt: DentalAppointment) => {
    try {
      const d = new Date(appt.scheduledTime);
      const dateStr = d.toISOString().split('T')[0];
      const hours = String(d.getHours()).padStart(2, '0');
      const minutes = String(d.getMinutes()).padStart(2, '0');
      const timeStr = `${hours}:${minutes}`;
      setEditForm({
        patientName: appt.patientName,
        patientPhone: appt.patientPhone,
        patientAge: appt.patientAge || 28,
        patientGender: (appt.patientGender as any) || 'female',
        service: appt.reasonForVisit || 'General Consultation',
        doctorName: appt.doctorName,
        doctorId: appt.doctorId,
        chairId: appt.chairId || 'chair_1',
        date: dateStr,
        time: timeStr,
        durationMinutes: appt.durationMinutes || 30,
        status: appt.status,
        notes: appt.notes || ''
      });
      setEditingAppointment(appt);
      if (selectedAppointment?._id === appt._id) {
        setSelectedAppointment(null);
      }
    } catch (e) {
      console.error('Error opening edit modal:', e);
    }
  };

  const handleUpdateAppointment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingAppointment) return;
    setIsSubmittingEdit(true);
    try {
      const scheduledDateTime = new Date(`${editForm.date}T${editForm.time}:00`);
      await apiClient(`/api/dental/appointments/${editingAppointment._id}`, {
        method: 'PUT',
        body: JSON.stringify({
          patientName: editForm.patientName.trim(),
          patientPhone: editForm.patientPhone.trim(),
          patientAge: Number(editForm.patientAge),
          patientGender: editForm.patientGender,
          doctorId: editForm.doctorId,
          doctorName: editForm.doctorName,
          chairId: editForm.chairId,
          scheduledTime: scheduledDateTime.toISOString(),
          durationMinutes: Number(editForm.durationMinutes),
          reasonForVisit: editForm.service,
          status: editForm.status,
          notes: editForm.notes
        })
      });
      setEditingAppointment(null);
      onRefresh();
    } catch (err: any) {
      alert(`Could not update appointment: ${err.message}`);
    } finally {
      setIsSubmittingEdit(false);
    }
  };

  const handleDeleteAppointment = async (appt: DentalAppointment) => {
    const confirmed = window.confirm(`Are you sure you want to delete appointment for ${appt.patientName}? This action cannot be undone.`);
    if (!confirmed) return;
    try {
      await apiClient(`/api/dental/appointments/${appt._id}`, {
        method: 'DELETE'
      });
      if (selectedAppointment?._id === appt._id) {
        setSelectedAppointment(null);
      }
      setSelectedApptIds(prev => prev.filter(id => id !== appt._id));
      onRefresh();
    } catch (err: any) {
      alert(`Could not delete appointment: ${err.message}`);
    }
  };

  // Batch Multi-Select & Delete State
  const [selectedApptIds, setSelectedApptIds] = useState<string[]>([]);
  const [isBatchDeleteModalOpen, setIsBatchDeleteModalOpen] = useState(false);
  const [isSubmittingBatchDelete, setIsSubmittingBatchDelete] = useState(false);

  const toggleSelectAppt = (id: string) => {
    setSelectedApptIds(prev =>
      prev.includes(id) ? prev.filter(item => item !== id) : [...prev, id]
    );
  };

  const handleBatchDeleteSubmit = async () => {
    if (selectedApptIds.length === 0) return;
    setIsSubmittingBatchDelete(true);
    try {
      await apiClient('/api/dental/appointments/batch-delete', {
        method: 'POST',
        body: JSON.stringify({ ids: selectedApptIds })
      });
      showToast(`Successfully deleted ${selectedApptIds.length} appointment${selectedApptIds.length > 1 ? 's' : ''}.`);
      if (selectedAppointment && selectedApptIds.includes(selectedAppointment._id)) {
        setSelectedAppointment(null);
      }
      setSelectedApptIds([]);
      setIsBatchDeleteModalOpen(false);
      onRefresh();
    } catch (err: any) {
      alert(`Could not delete appointments: ${err.message || 'Error'}`);
    } finally {
      setIsSubmittingBatchDelete(false);
    }
  };

  const selectedDayIso = useMemo(() => {
    return currentCalendarDate.toISOString().split('T')[0];
  }, [currentCalendarDate]);

  // Keep mobile agenda date selections in sync when navigating calendar
  useEffect(() => {
    setMobileWeekSelectedDate(selectedDayIso);
    setMobileMonthSelectedDate(selectedDayIso);
  }, [selectedDayIso]);

  // Calculate day slot (Morning / Afternoon / Evening)
  const getSlotLabel = (dateStr: string | Date) => {
    try {
      const d = new Date(dateStr);
      const hour = d.getHours();
      if (hour < 12) return 'Morning';
      if (hour < 17) return 'Afternoon';
      return 'Evening';
    } catch {
      return 'Morning';
    }
  };

  // Format date helper: DD/MM/YYYY
  const formatDateDisplay = (dateStr: string | Date) => {
    try {
      const d = new Date(dateStr);
      const day = String(d.getDate()).padStart(2, '0');
      const month = String(d.getMonth() + 1).padStart(2, '0');
      const year = d.getFullYear();
      return `${day}/${month}/${year}`;
    } catch {
      return String(dateStr);
    }
  };

  // Format time helper: HH:MM
  const formatTimeDisplay = (dateStr: string | Date) => {
    try {
      const d = new Date(dateStr);
      return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false });
    } catch {
      return '00:00';
    }
  };

  const isStandardChair = (chairId?: string) => {
    return chairId === 'chair_1' || chairId === 'chair_2' || chairId === 'chair_3';
  };

  // Deduplicate appointments by unique signature to prevent any duplicate rendering
  const uniqueAppointments = useMemo(() => {
    const seen = new Set<string>();
    return appointments.filter(appt => {
      const timeMs = new Date(appt.scheduledTime).getTime();
      const patientKey = (appt.patientName || '').trim().toLowerCase();
      const chairKey = appt.chairId || 'chair_1';
      const key = appt._id ? String(appt._id) : `${patientKey}_${timeMs}_${chairKey}`;
      const patientTimeKey = `${patientKey}_${timeMs}_${chairKey}`;
      if (seen.has(key) || seen.has(patientTimeKey)) return false;
      seen.add(key);
      seen.add(patientTimeKey);
      return true;
    });
  }, [appointments]);

  // Helper to compute available operatory rooms for any date, time, and duration
  // If an operatory room is occupied/filled during the requested time window, it is NOT shown!
  const getAvailableRoomsForSlot = (
    dateStr: string,
    timeStr: string,
    durationMinutes: number = 30,
    excludeApptId?: string
  ) => {
    if (!dateStr || !timeStr) return OPERATORY_CHAIRS;
    try {
      const slotStart = new Date(`${dateStr}T${timeStr}:00`).getTime();
      if (isNaN(slotStart)) return OPERATORY_CHAIRS;
      const durationMs = (Number(durationMinutes) || 30) * 60 * 1000;
      const slotEnd = slotStart + durationMs;

      return OPERATORY_CHAIRS.filter(chair => {
        // Check if an active appointment is occupying this chair during the slot
        const isFilled = uniqueAppointments.some(appt => {
          if (excludeApptId && appt._id === excludeApptId) return false;
          // Cancelled and no-show appointments do not block the room
          if (appt.status === 'cancelled' || appt.status === 'no_show') return false;

          const chairMatches = appt.chairId === chair.id || (!isStandardChair(appt.chairId) && chair.id === 'chair_1');
          if (!chairMatches) return false;

          const apptStart = new Date(appt.scheduledTime).getTime();
          if (isNaN(apptStart)) return false;
          const apptDurationMs = (Number(appt.durationMinutes) || 30) * 60 * 1000;
          const apptEnd = apptStart + apptDurationMs;

          // Standard interval overlap check
          return apptStart < slotEnd && apptEnd > slotStart;
        });

        // "if one is filled i shouldnt be seeing that" -> filter out filled rooms
        return !isFilled;
      });
    } catch {
      return OPERATORY_CHAIRS;
    }
  };

  // Dynamically reactive available operatory rooms for the active booking form
  const availableOperatoryRooms = useMemo(() => {
    return getAvailableRoomsForSlot(bookingForm.date, bookingForm.time, bookingForm.durationMinutes);
  }, [bookingForm.date, bookingForm.time, bookingForm.durationMinutes, uniqueAppointments]);

  // Dynamically reactive available operatory rooms for the edit form
  const availableOperatoryRoomsForEdit = useMemo(() => {
    if (!editingAppointment) return OPERATORY_CHAIRS;
    return getAvailableRoomsForSlot(editForm.date, editForm.time, editForm.durationMinutes, editingAppointment._id);
  }, [editForm.date, editForm.time, editForm.durationMinutes, editingAppointment, uniqueAppointments]);

  // Keep selected operatory chair synced with available rooms when date/time changes
  useEffect(() => {
    if (availableOperatoryRooms.length > 0) {
      const isCurrentChairAvailable = availableOperatoryRooms.some(c => c.id === bookingForm.chairId);
      if (!isCurrentChairAvailable) {
        const firstAvailable = availableOperatoryRooms[0];
        setBookingForm(prev => ({
          ...prev,
          chairId: firstAvailable.id,
          doctorId: firstAvailable.doctorId,
          doctorName: firstAvailable.doctor
        }));
      }
    }
  }, [availableOperatoryRooms, bookingForm.chairId]);

  // Filtered appointments
  const filteredAppointments = useMemo(() => {
    return uniqueAppointments.filter(appt => {
      // 1. Search term
      if (searchTerm.trim()) {
        const query = searchTerm.toLowerCase().trim();
        const matchesName = appt.patientName.toLowerCase().includes(query);
        const matchesPhone = appt.patientPhone.includes(query);
        const matchesService = (appt.reasonForVisit || '').toLowerCase().includes(query);
        if (!matchesName && !matchesPhone && !matchesService) return false;
      }

      // 2. Status filter
      if (statusFilter !== 'all') {
        if (statusFilter === 'booked' && appt.status !== 'pending' && appt.status !== 'booked') return false;
        else if (statusFilter === 'requested' && appt.status !== 'requested') return false;
        else if (statusFilter !== 'booked' && statusFilter !== 'requested' && appt.status !== statusFilter) return false;
      }

      // 3. Date filter (for Table View)
      if (selectedDateFilter && viewMode === 'table') {
        const apptDateIso = new Date(appt.scheduledTime).toISOString().split('T')[0];
        if (apptDateIso !== selectedDateFilter) return false;
      }

      // 4. Doctor filter
      if (doctorFilter !== 'all') {
        if (appt.doctorId !== doctorFilter && appt.doctorName !== doctorFilter) return false;
      }

      return true;
    });
  }, [uniqueAppointments, searchTerm, statusFilter, selectedDateFilter, doctorFilter, viewMode]);

  // Multi-Select Computed Helpers
  const isAllFilteredSelected = filteredAppointments.length > 0 && filteredAppointments.every(a => selectedApptIds.includes(a._id));
  const isSomeFilteredSelected = selectedApptIds.length > 0 && !isAllFilteredSelected;

  const toggleSelectAllFiltered = () => {
    const allFilteredIds = filteredAppointments.map(a => a._id);
    if (isAllFilteredSelected) {
      setSelectedApptIds(prev => prev.filter(id => !allFilteredIds.includes(id)));
    } else {
      setSelectedApptIds(prev => Array.from(new Set([...prev, ...allFilteredIds])));
    }
  };

  // Calendar Helpers (Day View)
  const dayHeadingLabel = useMemo(() => {
    const todayIso = new Date().toISOString().split('T')[0];
    const isToday = selectedDayIso === todayIso;
    const formatted = currentCalendarDate.toLocaleDateString('en-US', {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
      year: 'numeric'
    });
    return isToday ? `${formatted} (Today)` : formatted;
  }, [currentCalendarDate, selectedDayIso]);

  // Calendar Helpers (Week View)
  const weekDays = useMemo(() => {
    const d = new Date(currentCalendarDate);
    const day = d.getDay(); // 0 is Sun, 1 is Mon...
    const diff = d.getDate() - day + (day === 0 ? -6 : 1);
    const monday = new Date(d.setDate(diff));

    const days: Date[] = [];
    for (let i = 0; i < 7; i++) {
      const nextD = new Date(monday);
      nextD.setDate(monday.getDate() + i);
      days.push(nextD);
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

  // Calendar Helpers (Month View)
  const calendarYear = currentCalendarDate.getFullYear();
  const calendarMonth = currentCalendarDate.getMonth();

  const monthGridDays = useMemo(() => {
    const firstDayIndex = new Date(calendarYear, calendarMonth, 1).getDay(); // 0 is Sun
    const adjustedFirstDay = firstDayIndex === 0 ? 6 : firstDayIndex - 1; // Mon=0, Sun=6
    const daysInCurrentMonth = new Date(calendarYear, calendarMonth + 1, 0).getDate();
    const daysInPrevMonth = new Date(calendarYear, calendarMonth, 0).getDate();

    const days: Array<{
      dateNumber: number;
      fullIso: string;
      isCurrentMonth: boolean;
      isToday: boolean;
      dateObj: Date;
    }> = [];

    const todayIso = new Date().toISOString().split('T')[0];

    // Prev month padding
    for (let i = adjustedFirstDay - 1; i >= 0; i--) {
      const dNum = daysInPrevMonth - i;
      const prevDate = new Date(calendarYear, calendarMonth - 1, dNum);
      const iso = prevDate.toISOString().split('T')[0];
      days.push({
        dateNumber: dNum,
        fullIso: iso,
        isCurrentMonth: false,
        isToday: iso === todayIso,
        dateObj: prevDate
      });
    }

    // Current month
    for (let i = 1; i <= daysInCurrentMonth; i++) {
      const currDate = new Date(calendarYear, calendarMonth, i);
      const iso = currDate.toISOString().split('T')[0];
      days.push({
        dateNumber: i,
        fullIso: iso,
        isCurrentMonth: true,
        isToday: iso === todayIso,
        dateObj: currDate
      });
    }

    // Next month padding
    const remaining = 35 - days.length >= 0 ? 35 - days.length : 42 - days.length;
    for (let i = 1; i <= remaining; i++) {
      const nextDate = new Date(calendarYear, calendarMonth + 1, i);
      const iso = nextDate.toISOString().split('T')[0];
      days.push({
        dateNumber: i,
        fullIso: iso,
        isCurrentMonth: false,
        isToday: iso === todayIso,
        dateObj: nextDate
      });
    }

    return days;
  }, [calendarYear, calendarMonth]);

  // Shifts calendar date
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

  // Event Styling
  const getEventCardStyles = (status: DentalAppointmentStatus) => {
    switch (status) {
      case 'completed':
        return 'bg-emerald-50/90 dark:bg-emerald-950/60 border-l-4 border-l-emerald-500 border-emerald-200/80 dark:border-emerald-800 text-emerald-950 dark:text-emerald-100';
      case 'in_process':
        return 'bg-amber-50/90 dark:bg-amber-950/60 border-l-4 border-l-amber-500 border-amber-200/80 dark:border-amber-800 text-amber-950 dark:text-amber-100 animate-pulse';
      case 'checked_in':
        return 'bg-sky-50/90 dark:bg-sky-950/60 border-l-4 border-l-sky-500 border-sky-200/80 dark:border-sky-800 text-sky-950 dark:text-sky-100';
      case 'cancelled':
        return 'bg-slate-100/90 dark:bg-slate-800/60 border-l-4 border-l-slate-400 border-slate-200 dark:border-slate-700 text-slate-500 line-through';
      default:
        return 'bg-teal-50/90 dark:bg-teal-950/60 border-l-4 border-l-teal-600 border-teal-200/80 dark:border-teal-800 text-teal-950 dark:text-teal-100';
    }
  };

  const getStatusDotColor = (status: DentalAppointmentStatus) => {
    switch (status) {
      case 'completed': return 'bg-emerald-500';
      case 'in_process': return 'bg-amber-500';
      case 'checked_in': return 'bg-sky-500';
      case 'cancelled': return 'bg-rose-500';
      case 'requested': return 'bg-amber-500';
      case 'confirmed': return 'bg-blue-600';
      default: return 'bg-slate-400';
    }
  };

  // Render responsive, self-contained single block for an appointment on mobile (fits 100% on phone, zero horizontal scroll)
  const renderAppointmentBlock = (appt: DentalAppointment, isCompact: boolean = false) => {
    const slot = getSlotLabel(appt.scheduledTime);
    const isCompleted = appt.status === 'completed';
    const isCancelled = appt.status === 'cancelled';
    const isInProcess = appt.status === 'in_process';
    const isCheckedIn = appt.status === 'checked_in';
    const isSlotRequest = appt.status === 'requested' || !appt.slotAssigned;
    const isConfirmed = appt.status === 'confirmed';

    const isSelected = selectedApptIds.includes(appt._id);

    if (isCompact) {
      return (
        <div
          key={appt._id}
          onClick={() => setSelectedAppointment(appt)}
          className={`rounded-xl border p-3 flex items-center justify-between gap-2 shadow-2xs transition active:bg-slate-50 dark:active:bg-slate-800 cursor-pointer ${
            isSelected
              ? 'border-teal-500 bg-teal-50/60 dark:bg-teal-950/30 ring-1 ring-teal-500'
              : 'bg-white dark:bg-[#0f172a] border-slate-200/80 dark:border-slate-800'
          }`}
        >
          <div className="flex items-center gap-2.5 min-w-0 flex-1">
            <div onClick={e => e.stopPropagation()} className="shrink-0 flex items-center">
              <input
                type="checkbox"
                checked={isSelected}
                onChange={() => toggleSelectAppt(appt._id)}
                className="w-4 h-4 rounded border-slate-300 dark:border-slate-600 text-teal-600 focus:ring-teal-500 cursor-pointer"
              />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5">
                <span className={`w-2 h-2 rounded-full shrink-0 ${getStatusDotColor(appt.status)}`} />
                <span className="font-bold text-slate-900 dark:text-white text-xs truncate">
                  {appt.patientName}
                </span>
                <span className="text-[10px] font-mono font-medium text-slate-500 bg-slate-100 dark:bg-slate-800 px-1.5 py-0.2 rounded shrink-0">
                  {isSlotRequest && appt.preferredSlot ? (appt.preferredSlot.charAt(0).toUpperCase() + appt.preferredSlot.slice(1)) : formatTimeDisplay(appt.scheduledTime)}
                </span>
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-1">
                {appt.reasonForVisit || 'Consultation'} • {appt.doctorName || 'Dr. Manoj'}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0" onClick={e => e.stopPropagation()}>
            {isSlotRequest ? (
              <button
                type="button"
                onClick={() => handleOpenAssignSlot(appt)}
                className="px-2.5 py-1 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-[11px] font-bold shadow-2xs transition cursor-pointer flex items-center gap-1"
                title="Assign Slot & Confirm Booking"
              >
                <Clock className="w-3 h-3" />
                <span>Assign</span>
              </button>
            ) : (
              <>
                {!isCompleted && !isCancelled && (
                  <>
                    <button
                      type="button"
                      onClick={() => handleConfirmBooking(appt)}
                      className="p-1 rounded-lg transition cursor-pointer"
                      title="Confirm Booking"
                    >
                      <CheckCircle2 className="w-4 h-4 text-blue-500 hover:text-blue-600 transition" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleOpenCompleteVisit(appt)}
                      className="p-1 rounded-lg transition cursor-pointer"
                      title="Complete Visit (Review & Thank You)"
                    >
                      <FileText className="w-4 h-4 text-emerald-500 hover:text-emerald-600 transition" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleCancelAppointment(appt)}
                      className="p-1 rounded-lg transition cursor-pointer"
                      title="Cancel Appointment"
                    >
                      <XCircle className="w-4 h-4 text-rose-500 hover:text-rose-600 transition" />
                    </button>
                  </>
                )}
              </>
            )}
            <button
              type="button"
              onClick={() => handleOpenEdit(appt)}
              className="p-1 rounded-lg transition cursor-pointer"
              title="Edit Appointment"
            >
              <Edit2 className="w-4 h-4 text-slate-400 hover:text-slate-600 transition" />
            </button>
            <button
              type="button"
              onClick={() => handleDeleteAppointment(appt)}
              className="p-1 rounded-lg transition cursor-pointer"
              title="Delete Appointment"
            >
              <Trash2 className="w-4 h-4 text-rose-400 hover:text-rose-600 transition" />
            </button>
          </div>
        </div>
      );
    }

    return (
      <div
        key={appt._id}
        className={`rounded-2xl border shadow-2xs p-3.5 space-y-2.5 transition ${
          isSelected
            ? 'border-teal-500 bg-teal-50/60 dark:bg-teal-950/30 ring-1 ring-teal-500'
            : 'bg-white dark:bg-[#0f172a] border-slate-200/80 dark:border-slate-800'
        }`}
      >
        {/* Top: Checkbox + Patient & Status Pill */}
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-start gap-2.5 min-w-0">
            <div className="pt-0.5 shrink-0" onClick={e => e.stopPropagation()}>
              <input
                type="checkbox"
                checked={isSelected}
                onChange={() => toggleSelectAppt(appt._id)}
                className="w-4 h-4 rounded border-slate-300 dark:border-slate-600 text-teal-600 focus:ring-teal-500 cursor-pointer"
              />
            </div>
            <div className="min-w-0">
              <div
                onClick={() => setSelectedAppointment(appt)}
                className="font-bold text-slate-900 dark:text-white text-sm truncate cursor-pointer hover:text-teal-600 transition"
              >
                {appt.patientName}
              </div>
              <div className="text-[11px] text-slate-400 font-mono mt-0.5 flex items-center gap-1">
                <Phone className="w-3 h-3 text-slate-400 shrink-0" />
                <span>{appt.patientPhone}</span>
              </div>
            </div>
          </div>

          {/* Status badge */}
          <div className="shrink-0">
            {isCompleted && (
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300">
                <span className="w-2 h-2 rounded-full bg-emerald-500" />
                <span>Completed</span>
              </span>
            )}
            {isCancelled && (
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300">
                <span className="w-2 h-2 rounded-full bg-rose-500" />
                <span>Cancelled</span>
              </span>
            )}
            {isSlotRequest && (
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium border border-amber-300 dark:border-amber-700/60 bg-amber-50/70 dark:bg-amber-950/40 text-amber-800 dark:text-amber-200">
                <span className="w-2 h-2 rounded-full bg-amber-500" />
                <span>Slot Requested ({appt.preferredSlot ? (appt.preferredSlot.charAt(0).toUpperCase() + appt.preferredSlot.slice(1)) : 'Any'})</span>
              </span>
            )}
            {isConfirmed && !isCompleted && !isCancelled && !isSlotRequest && (
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300">
                <span className="w-2 h-2 rounded-full bg-blue-500" />
                <span>Confirmed</span>
              </span>
            )}
            {isInProcess && (
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium border border-amber-300 dark:border-amber-700/60 bg-amber-50/70 dark:bg-amber-950/40 text-amber-800 dark:text-amber-200 animate-pulse">
                <span className="w-2 h-2 rounded-full bg-amber-500" />
                <span>In Chair</span>
              </span>
            )}
            {isCheckedIn && (
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium border border-sky-300 dark:border-sky-700/60 bg-sky-50/70 dark:bg-sky-950/40 text-sky-800 dark:text-sky-200">
                <span className="w-2 h-2 rounded-full bg-sky-500" />
                <span>Checked In</span>
              </span>
            )}
            {!isCompleted && !isCancelled && !isSlotRequest && !isConfirmed && !isInProcess && !isCheckedIn && (
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300">
                <span className="w-2 h-2 rounded-full bg-slate-500" />
                <span>Booked</span>
              </span>
            )}
          </div>
        </div>

        {/* Middle: Details Grid */}
        <div className="grid grid-cols-2 gap-2 text-xs pt-1.5 border-t border-slate-100 dark:border-slate-800/80">
          <div className="space-y-0.5">
            <div className="text-[10px] uppercase font-bold text-slate-400 tracking-wider">Date & Time</div>
            <div className="flex items-center gap-1 text-slate-800 dark:text-slate-200 font-semibold text-xs">
              <CalendarIcon className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              <span>{formatDateDisplay(appt.scheduledTime)}</span>
            </div>
            <div className="text-[11px] font-mono text-slate-500 flex items-center gap-1">
              <Clock className="w-3 h-3 text-slate-400 shrink-0" />
              <span>{isSlotRequest ? (appt.preferredSlot ? `${appt.preferredSlot.toUpperCase()} SLOT` : 'SLOT REQUEST') : `${formatTimeDisplay(appt.scheduledTime)} (${slot})`}</span>
            </div>
          </div>

          <div className="space-y-0.5">
            <div className="text-[10px] uppercase font-bold text-slate-400 tracking-wider">Service & Room</div>
            <div className="font-semibold text-teal-700 dark:text-teal-300 text-xs truncate">
              {appt.reasonForVisit || 'Consultation'}
            </div>
            <div className="text-[11px] text-slate-500 truncate flex items-center gap-1">
              <Building className="w-3 h-3 text-slate-400 shrink-0" />
              <span>{appt.chairId?.replace('_', ' ')?.replace('chair', 'Op') || 'Op 1'} • {appt.doctorName || 'Dr. Manoj'}</span>
            </div>
          </div>
        </div>

        {/* Bottom: Touch Actions */}
        <div className="flex items-center justify-between gap-1.5 pt-2 border-t border-slate-100 dark:border-slate-800/80">
          <div className="flex flex-wrap items-center gap-2">
            {isSlotRequest ? (
              <button
                type="button"
                onClick={() => handleOpenAssignSlot(appt)}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold bg-teal-600 hover:bg-teal-700 text-white shadow-2xs transition cursor-pointer"
              >
                <Clock className="w-3.5 h-3.5" />
                <span>Assign Slot</span>
              </button>
            ) : (
              <>
                {!isCompleted && !isCancelled && (
                  <>
                    {/* 1. Blue Tick: Confirm Booking */}
                    <button
                      type="button"
                      onClick={() => handleConfirmBooking(appt)}
                      className="p-1 rounded-lg transition cursor-pointer"
                      title="Confirm Booking (Send WhatsApp Confirmation)"
                    >
                      <CheckCircle2 className="w-5 h-5 text-blue-500 hover:text-blue-600 transition" />
                    </button>

                    {/* 2. Green Page: Complete Visit */}
                    <button
                      type="button"
                      onClick={() => handleOpenCompleteVisit(appt)}
                      className="p-1 rounded-lg transition cursor-pointer"
                      title="Complete Visit (Review Request & Thank You)"
                    >
                      <FileText className="w-5 h-5 text-emerald-500 hover:text-emerald-600 transition" />
                    </button>

                    {/* 3. Red X: Cancel */}
                    <button
                      type="button"
                      onClick={() => handleCancelAppointment(appt)}
                      className="p-1 rounded-lg transition cursor-pointer"
                      title="Cancel Appointment"
                    >
                      <XCircle className="w-5 h-5 text-red-500 hover:text-red-600 transition" />
                    </button>
                  </>
                )}
              </>
            )}

            {/* 4. Gray Pencil: Edit */}
            <button
              type="button"
              onClick={() => handleOpenEdit(appt)}
              className="p-1 rounded-lg transition cursor-pointer"
              title="Edit Appointment"
            >
              <Edit2 className="w-5 h-5 text-slate-400 hover:text-slate-600 transition" />
            </button>

            {/* 5. Red Trash: Delete */}
            <button
              type="button"
              onClick={() => handleDeleteAppointment(appt)}
              className="p-1 rounded-lg transition cursor-pointer"
              title="Delete Appointment"
            >
              <Trash2 className="w-5 h-5 text-red-400 hover:text-red-600 transition" />
            </button>
          </div>

          <div className="flex items-center gap-1.5">
            {/* Chart Button */}
            <button
              type="button"
              onClick={() => {
                onSelectPatientChart?.({
                  customerId: appt.customerId,
                  patientName: appt.patientName,
                  patientPhone: appt.patientPhone,
                  doctorName: appt.doctorName
                });
              }}
              className="p-1.5 rounded-lg text-teal-600 hover:bg-teal-50 dark:hover:bg-teal-950/40 transition cursor-pointer"
              title="Odontogram Chart"
            >
              <Layers className="w-4 h-4" />
            </button>

            {/* WhatsApp Button */}
            <button
              type="button"
              onClick={() => onOpenWhatsApp?.({ name: appt.patientName, phone: appt.patientPhone, customerId: appt.customerId })}
              className="p-1.5 rounded-lg text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 transition cursor-pointer"
              title="WhatsApp Chat"
            >
              <MessageCircle className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    );
  };

  // Submit appointment creation (with WhatsApp confirmation & 2h reminder)
  const handleCreateBooking = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bookingForm.patientName.trim() || !bookingForm.patientPhone.trim()) return;

    setIsSubmittingBooking(true);
    try {
      const scheduledDateTime = new Date(`${bookingForm.date}T${bookingForm.time}:00`);

      await apiClient('/api/dental/appointments', {
        method: 'POST',
        body: JSON.stringify({
          branchId: selectedBranch || 'branch_calicut',
          patientName: bookingForm.patientName.trim(),
          patientPhone: bookingForm.patientPhone.trim(),
          patientAge: Number(bookingForm.patientAge),
          patientGender: bookingForm.patientGender,
          doctorId: bookingForm.doctorId,
          doctorName: bookingForm.doctorName,
          chairId: bookingForm.chairId,
          scheduledTime: scheduledDateTime.toISOString(),
          durationMinutes: Number(bookingForm.durationMinutes),
          reasonForVisit: bookingForm.service,
          status: 'confirmed',
          slotAssigned: true,
          source: 'walkin',
          notes: bookingForm.notes
        })
      });

      setIsNewBookingOpen(false);
      showToast(`Appointment confirmed and WhatsApp notification dispatched to ${bookingForm.patientName}.`);
      setBookingForm({
        patientName: '',
        patientPhone: '+91 ',
        patientAge: 28,
        patientGender: 'female',
        service: 'Teeth Cleaning',
        doctorName: 'Dr. Manoj',
        doctorId: 'doc_manoj',
        chairId: 'chair_1',
        date: new Date().toISOString().split('T')[0],
        time: '11:00',
        durationMinutes: 30,
        notes: ''
      });
      onRefresh();
    } catch (err: any) {
      alert(`Could not book appointment: ${err.message}`);
    } finally {
      setIsSubmittingBooking(false);
    }
  };

  return (
    <div className="flex-1 flex flex-col h-full overflow-hidden bg-[#fafafa] dark:bg-[#090d16] font-sans">
      {/* ── TOP UNIFIED APPOINTMENTS HEADER ── */}
      <div className="px-3 sm:px-6 py-3 bg-white dark:bg-[#0f172a] border-b border-slate-200/80 dark:border-slate-800 flex flex-col gap-2.5 shrink-0">
        {/* Row 1: Title + View Switcher + New Booking Button */}
        <div className="flex items-center justify-between gap-2 w-full">
          <div>
            <h1 className="text-lg sm:text-xl font-bold tracking-tight text-slate-900 dark:text-white leading-tight">Appointments</h1>
            <p className="text-[10.5px] sm:text-[11px] text-slate-500 dark:text-slate-400 hidden sm:block">Schedule and manage clinic visits.</p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {/* View Mode Segmented Control: Table View | Calendar View */}
            <div className="flex items-center p-0.5 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700/80 shadow-2xs">
              <button
                type="button"
                onClick={() => handleViewModeChange('table')}
                className={`px-2 sm:px-2.5 py-1 rounded-lg text-xs font-bold transition flex items-center gap-1.5 cursor-pointer ${
                  viewMode === 'table'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-2xs'
                    : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                }`}
              >
                <TableIcon className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Table</span>
              </button>
              <button
                type="button"
                onClick={() => handleViewModeChange('calendar')}
                className={`px-2 sm:px-2.5 py-1 rounded-lg text-xs font-bold transition flex items-center gap-1.5 cursor-pointer ${
                  viewMode === 'calendar'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-2xs'
                    : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                }`}
              >
                <CalendarDays className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Calendar</span>
              </button>
            </div>

            {/* + NEW BOOKING Button (Manual Booking) */}
            <button
              type="button"
              onClick={() => {
                const defaultDate = selectedDayIso || new Date().toISOString().split('T')[0];
                const defaultTime = '11:00';
                const available = getAvailableRoomsForSlot(defaultDate, defaultTime, 30);
                const initialRoom = available.length > 0 ? available[0] : OPERATORY_CHAIRS[0];

                setBookingForm({
                  patientName: '',
                  patientPhone: '+91 ',
                  patientAge: 28,
                  patientGender: 'female',
                  service: 'Teeth Cleaning',
                  doctorName: initialRoom.doctor,
                  doctorId: initialRoom.doctorId,
                  chairId: initialRoom.id,
                  date: defaultDate,
                  time: defaultTime,
                  durationMinutes: 30,
                  notes: ''
                });
                setIsNewBookingOpen(true);
              }}
              className="flex items-center gap-1.5 px-3 sm:px-3.5 py-1.5 bg-[#111827] dark:bg-white text-white dark:text-slate-900 hover:bg-black dark:hover:bg-slate-100 rounded-lg text-xs font-bold transition shadow-xs cursor-pointer tracking-wider shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Booking</span>
            </button>
          </div>
        </div>

        {/* Reload Week Confirmation Banner */}
        {reloadBanner && (
          <div className="flex items-center justify-between px-3 py-2 bg-teal-50 dark:bg-teal-950/40 border border-teal-200 dark:border-teal-800/80 rounded-xl text-xs text-teal-800 dark:text-teal-200">
            <span className="font-semibold">{reloadBanner}</span>
            <button
              type="button"
              onClick={() => setReloadBanner(null)}
              className="text-teal-600 dark:text-teal-400 hover:text-teal-900 text-xs font-bold ml-2 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Row 2: Mode-Specific Filters & Navigation */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-100 dark:border-slate-800/80">
          {viewMode === 'table' && (
            <>
              <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
              {/* 1. Search name or phone */}
              <div className="relative flex-1 sm:w-48 min-w-[130px]">
                <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  placeholder="Search name/phone"
                  value={searchTerm}
                  onChange={e => setSearchTerm(e.target.value)}
                  className="w-full pl-8 pr-3 py-1.5 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-slate-400 dark:focus:border-slate-600"
                />
              </div>

              {/* 2. Date picker */}
              <div className="flex items-center gap-1 px-2 py-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg text-xs text-slate-700 dark:text-slate-300">
                <input
                  type="date"
                  value={selectedDateFilter}
                  onChange={e => setSelectedDateFilter(e.target.value)}
                  className="bg-transparent focus:outline-none text-xs text-slate-700 dark:text-slate-200 cursor-pointer font-mono max-w-[120px]"
                />
                {selectedDateFilter && (
                  <button
                    type="button"
                    onClick={() => setSelectedDateFilter('')}
                    className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-0.5 cursor-pointer"
                    title="Clear date filter"
                  >
                    <X className="w-3 h-3" />
                  </button>
                )}
              </div>

              {/* 3. Status Dropdown */}
              <select
                value={statusFilter}
                onChange={e => setStatusFilter(e.target.value)}
                className="px-2 py-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg text-xs font-medium text-slate-700 dark:text-slate-200 focus:outline-none cursor-pointer"
              >
                <option value="all">All Status</option>
                <option value="requested">Slot Requested</option>
                <option value="booked">Booked</option>
                <option value="confirmed">Confirmed</option>
                <option value="in_process">In Chair</option>
                <option value="checked_in">Checked In</option>
                <option value="completed">Completed</option>
                <option value="cancelled">Cancelled</option>
              </select>

              {/* Reload Week Data Button (Compact) */}
              <button
                type="button"
                onClick={handleReloadWeekData}
                disabled={isReloadingWeek}
                className="flex items-center gap-1 px-2 py-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/80 rounded-lg text-xs font-medium text-teal-700 dark:text-teal-400 transition cursor-pointer shrink-0 disabled:opacity-50"
                title="Reload Complete Week (Mon - Sun)"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isReloadingWeek ? 'animate-spin' : ''}`} />
                <span className="hidden sm:inline">Reload Week</span>
              </button>

              {/* Refresh Button */}
              <button
                type="button"
                onClick={onRefresh}
                className="p-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/80 rounded-lg text-xs font-medium text-slate-700 dark:text-slate-300 transition cursor-pointer shrink-0"
                title="Refresh Appointments"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              </button>
            </div>

            {/* Receptionist Quick Dispatch Bar: Name + Number + 1 Button */}
            <div className="flex items-center gap-1.5 p-1 rounded-xl bg-slate-100 dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700/80 shadow-2xs shrink-0 ml-auto">
              <input
                type="text"
                placeholder="Patient Name"
                value={quickPatientName}
                onChange={(e) => setQuickPatientName(e.target.value)}
                className="w-24 sm:w-28 px-2 py-1 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-1 focus:ring-teal-500"
              />
              <input
                type="tel"
                placeholder="WhatsApp Phone"
                value={quickPatientPhone}
                onChange={(e) => setQuickPatientPhone(e.target.value)}
                className="w-28 sm:w-32 px-2 py-1 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-1 focus:ring-teal-500"
              />
              <button
                type="button"
                onClick={handleSendBookingLink}
                disabled={isSendingLink}
                className="flex items-center gap-1.5 px-2.5 py-1 bg-teal-600 hover:bg-teal-700 text-white rounded-lg text-xs font-bold transition shadow-2xs cursor-pointer tracking-wider shrink-0 disabled:opacity-50"
                title="Send booking link to patient via WhatsApp and copy link to clipboard"
              >
                {isSendingLink ? (
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Send className="w-3.5 h-3.5" />
                )}
                <span>Send Link</span>
              </button>
            </div>
          </>
          )}

          {viewMode === 'calendar' && (
            <>
              {/* Desktop Calendar Subheader */}
              <div className="hidden md:flex items-center justify-between gap-2 w-full">
                {/* Left group: Today button + Prev/Next + Dynamic Date Label */}
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={handleJumpToToday}
                    className="px-2 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer transition shadow-2xs"
                  >
                    Today
                  </button>

                  <div className="flex items-center gap-0.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-0.5 shadow-2xs">
                    <button
                      type="button"
                      onClick={() => handleShiftCalendar('prev')}
                      className="p-1 rounded text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
                      title="Previous"
                    >
                      <ChevronLeft className="w-3.5 h-3.5" />
                    </button>
                    <span className="px-1.5 font-bold text-slate-900 dark:text-white whitespace-nowrap min-w-24 sm:min-w-32 text-center text-[11px] sm:text-xs">
                      {calendarScale === 'day' ? dayHeadingLabel : calendarScale === 'week' ? weekHeadingLabel : monthHeadingLabel}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleShiftCalendar('next')}
                      className="p-1 rounded text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
                      title="Next"
                    >
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* Right group: Quick Dispatch + Scale (Day/Week/Month) + Doctor Filter + Refresh */}
                <div className="flex items-center gap-1.5">
                  <div className="hidden xl:flex items-center gap-1.5 p-1 rounded-xl bg-slate-100 dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700/80 shadow-2xs mr-1">
                    <input
                      type="text"
                      placeholder="Patient Name"
                      value={quickPatientName}
                      onChange={(e) => setQuickPatientName(e.target.value)}
                      className="w-24 sm:w-28 px-2 py-1 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-1 focus:ring-teal-500"
                    />
                    <input
                      type="tel"
                      placeholder="WhatsApp Phone"
                      value={quickPatientPhone}
                      onChange={(e) => setQuickPatientPhone(e.target.value)}
                      className="w-28 sm:w-32 px-2 py-1 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-1 focus:ring-teal-500"
                    />
                    <button
                      type="button"
                      onClick={handleSendBookingLink}
                      disabled={isSendingLink}
                      className="flex items-center gap-1.5 px-2.5 py-1 bg-teal-600 hover:bg-teal-700 text-white rounded-lg text-xs font-bold transition shadow-2xs cursor-pointer tracking-wider shrink-0 disabled:opacity-50"
                      title="Send booking link to patient via WhatsApp"
                    >
                      {isSendingLink ? (
                        <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Send className="w-3.5 h-3.5" />
                      )}
                      <span>Send Link</span>
                    </button>
                  </div>

                  <div className="flex items-center p-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                    <button
                      type="button"
                      onClick={() => handleCalendarScaleChange('day')}
                      className={`px-2 py-1 text-xs font-semibold rounded-md transition cursor-pointer ${
                        calendarScale === 'day'
                          ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-2xs font-bold'
                          : 'text-slate-500 hover:text-slate-900 dark:text-slate-400'
                      }`}
                    >
                      Day
                    </button>
                    <button
                      type="button"
                      onClick={() => handleCalendarScaleChange('week')}
                      className={`px-2 py-1 text-xs font-semibold rounded-md transition cursor-pointer ${
                        calendarScale === 'week'
                          ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-2xs font-bold'
                          : 'text-slate-500 hover:text-slate-900 dark:text-slate-400'
                      }`}
                    >
                      Week
                    </button>
                    <button
                      type="button"
                      onClick={() => handleCalendarScaleChange('month')}
                      className={`px-2 py-1 text-xs font-semibold rounded-md transition cursor-pointer ${
                        calendarScale === 'month'
                          ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-2xs font-bold'
                          : 'text-slate-500 hover:text-slate-900 dark:text-slate-400'
                      }`}
                    >
                      Month
                    </button>
                  </div>

                  <select
                    value={doctorFilter}
                    onChange={e => setDoctorFilter(e.target.value)}
                    className="hidden sm:block px-2 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-200 focus:outline-none cursor-pointer"
                  >
                    <option value="all">All Doctors</option>
                    <option value="doc_manoj">Dr. Manoj</option>
                    <option value="doc_priya">Dr. Priya</option>
                    <option value="doc_suresh">Dr. Suresh</option>
                  </select>

                  <button
                    type="button"
                    onClick={handleReloadWeekData}
                    disabled={isReloadingWeek}
                    className="flex items-center gap-1 px-2 py-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/80 rounded-lg text-xs font-medium text-teal-700 dark:text-teal-400 transition cursor-pointer shrink-0 disabled:opacity-50"
                    title="Reload Complete Week (Mon - Sun)"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${isReloadingWeek ? 'animate-spin' : ''}`} />
                    <span className="hidden lg:inline">Reload Week</span>
                  </button>

                  <button
                    type="button"
                    onClick={onRefresh}
                    className="p-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/80 rounded-lg text-xs font-medium text-slate-700 dark:text-slate-300 transition cursor-pointer"
                    title="Refresh Appointments"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
                  </button>
                </div>
              </div>

              {/* Mobile Dedicated Calendar Subheader (Clean, Centered, Touch-Friendly) */}
              <div className="md:hidden flex flex-col gap-2 w-full">
                {/* Row 1: Full-Width Scale Switcher + Refresh */}
                <div className="flex items-center gap-2">
                  <div className="flex-1 grid grid-cols-3 p-1 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700/80">
                    <button
                      type="button"
                      onClick={() => handleCalendarScaleChange('day')}
                      className={`py-1 text-xs font-bold rounded-lg transition text-center cursor-pointer ${
                        calendarScale === 'day'
                          ? 'bg-white dark:bg-slate-900 text-teal-700 dark:text-teal-300 shadow-2xs'
                          : 'text-slate-500 hover:text-slate-900 dark:text-slate-400'
                      }`}
                    >
                      Day
                    </button>
                    <button
                      type="button"
                      onClick={() => handleCalendarScaleChange('week')}
                      className={`py-1 text-xs font-bold rounded-lg transition text-center cursor-pointer ${
                        calendarScale === 'week'
                          ? 'bg-white dark:bg-slate-900 text-teal-700 dark:text-teal-300 shadow-2xs'
                          : 'text-slate-500 hover:text-slate-900 dark:text-slate-400'
                      }`}
                    >
                      Week
                    </button>
                    <button
                      type="button"
                      onClick={() => handleCalendarScaleChange('month')}
                      className={`py-1 text-xs font-bold rounded-lg transition text-center cursor-pointer ${
                        calendarScale === 'month'
                          ? 'bg-white dark:bg-slate-900 text-teal-700 dark:text-teal-300 shadow-2xs'
                          : 'text-slate-500 hover:text-slate-900 dark:text-slate-400'
                      }`}
                    >
                      Month
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={onRefresh}
                    className="p-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:bg-slate-50 rounded-xl text-slate-700 dark:text-slate-300 transition cursor-pointer shrink-0"
                    title="Refresh Appointments"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
                  </button>
                </div>

                {/* Row 2: Date Navigator (< Today Date >) */}
                <div className="flex items-center justify-between bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-xl p-1 shadow-2xs">
                  <button
                    type="button"
                    onClick={() => handleShiftCalendar('prev')}
                    className="p-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
                    title="Previous"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>

                  <div className="flex items-center gap-2">
                    <span className="font-bold text-slate-900 dark:text-white text-xs truncate max-w-[180px]">
                      {calendarScale === 'day' ? dayHeadingLabel : calendarScale === 'week' ? weekHeadingLabel : monthHeadingLabel}
                    </span>
                    <button
                      type="button"
                      onClick={handleJumpToToday}
                      className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-300 border border-teal-200/70 dark:border-teal-800/70 cursor-pointer"
                    >
                      Today
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleShiftCalendar('next')}
                    className="p-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
                    title="Next"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </>
          )}
        </div>
      </div>

      {/* ── WORKSPACE VIEW 1: NORMAL FULL-WIDTH TABLE OR MOBILE SINGLE BLOCKS ── */}
      {viewMode === 'table' && (
        <div className="flex-1 overflow-y-auto overflow-x-hidden p-3 sm:p-6">
          {/* Batch Selection Action Bar */}
          {selectedApptIds.length > 0 && (
            <div className="mb-3.5 p-3 bg-slate-900 dark:bg-slate-800 text-white rounded-2xl shadow-lg border border-slate-800 dark:border-slate-700 flex flex-wrap items-center justify-between gap-3 animate-in fade-in slide-in-from-top-1">
              <div className="flex items-center gap-3">
                <span className="px-2.5 py-1 rounded-lg bg-teal-500/20 text-teal-300 font-bold text-xs">
                  {selectedApptIds.length} Selected
                </span>
                <span className="text-xs text-slate-300 hidden sm:inline">
                  {selectedApptIds.length} of {filteredAppointments.length} visible appointments selected
                </span>
                <button
                  type="button"
                  onClick={toggleSelectAllFiltered}
                  className="text-xs font-bold text-teal-400 hover:text-teal-300 underline cursor-pointer"
                >
                  {isAllFilteredSelected ? 'Deselect All' : `Select All (${filteredAppointments.length})`}
                </button>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setSelectedApptIds([])}
                  className="px-3 py-1.5 rounded-xl border border-slate-700 hover:bg-slate-800 text-xs text-slate-300 font-medium transition cursor-pointer"
                >
                  Clear Selection
                </button>
                <button
                  type="button"
                  onClick={() => setIsBatchDeleteModalOpen(true)}
                  className="px-4 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold transition shadow-xs flex items-center gap-1.5 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Delete Selected ({selectedApptIds.length})</span>
                </button>
              </div>
            </div>
          )}

          {/* Desktop Table View (Hidden on mobile) */}
          <div className="hidden md:block bg-white dark:bg-[#0f172a] rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-slate-100 dark:border-slate-800/80 text-[10.5px] uppercase tracking-wider text-slate-400 font-bold bg-slate-50/50 dark:bg-slate-900/40">
                    <th className="py-3.5 pl-6 pr-2 w-10">
                      <input
                        type="checkbox"
                        checked={isAllFilteredSelected}
                        ref={el => {
                          if (el) el.indeterminate = isSomeFilteredSelected;
                        }}
                        onChange={toggleSelectAllFiltered}
                        className="w-4 h-4 rounded border-slate-300 dark:border-slate-600 text-teal-600 focus:ring-teal-500 cursor-pointer"
                        title={isAllFilteredSelected ? 'Deselect all' : 'Select all'}
                      />
                    </th>
                    <th className="py-3.5 px-4">PATIENT</th>
                    <th className="py-3.5 px-4">DATE & TIME</th>
                    <th className="py-3.5 px-4">SLOT</th>
                    <th className="py-3.5 px-4">SERVICE</th>
                    <th className="py-3.5 px-4">STATUS</th>
                    <th className="py-3.5 px-6 text-right">ACTIONS</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
                  {filteredAppointments.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-14 text-center text-slate-400">
                        <div className="flex flex-col items-center justify-center gap-2">
                          <CalendarIcon className="w-8 h-8 text-slate-300 dark:text-slate-700 stroke-1" />
                          <span className="font-medium text-xs">No clinic appointments match your filter criteria.</span>
                          {selectedDateFilter && (
                            <button
                              type="button"
                              onClick={() => setSelectedDateFilter('')}
                              className="text-xs text-teal-600 font-bold hover:underline mt-1 cursor-pointer"
                            >
                              Show all dates
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ) : (
                    filteredAppointments.map(appt => {
                      const slot = getSlotLabel(appt.scheduledTime);
                      const isCompleted = appt.status === 'completed';
                      const isCancelled = appt.status === 'cancelled';
                      const isInProcess = appt.status === 'in_process';
                      const isCheckedIn = appt.status === 'checked_in';
                      const isSlotRequest = appt.status === 'requested' || !appt.slotAssigned;
                      const isConfirmed = appt.status === 'confirmed';
                      const isSelected = selectedApptIds.includes(appt._id);

                      return (
                        <tr
                          key={appt._id}
                          className={`transition group ${
                            isSelected
                              ? 'bg-teal-50/60 dark:bg-teal-950/30'
                              : 'hover:bg-slate-50/70 dark:hover:bg-slate-800/40'
                          }`}
                        >
                          {/* Selection Checkbox */}
                          <td className="py-3.5 pl-6 pr-2 w-10" onClick={e => e.stopPropagation()}>
                            <input
                              type="checkbox"
                              checked={isSelected}
                              onChange={() => toggleSelectAppt(appt._id)}
                              className="w-4 h-4 rounded border-slate-300 dark:border-slate-600 text-teal-600 focus:ring-teal-500 cursor-pointer"
                            />
                          </td>

                          {/* 1. PATIENT */}
                          <td className="py-3.5 px-4">
                            <div 
                              onClick={() => setSelectedAppointment(appt)}
                              className="font-bold text-slate-900 dark:text-white text-xs cursor-pointer hover:text-teal-600 transition"
                            >
                              {appt.patientName}
                            </div>
                            <div className="text-[11px] text-slate-400 font-mono mt-0.5">
                              {appt.patientPhone}
                            </div>
                          </td>

                          {/* 2. DATE & TIME */}
                          <td className="py-3.5 px-4">
                            <div className="flex items-center gap-1.5 text-slate-700 dark:text-slate-300 font-medium">
                              <CalendarIcon className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                              <span>{formatDateDisplay(appt.scheduledTime)}</span>
                            </div>
                            <div className="flex items-center gap-1.5 text-slate-400 font-mono text-[11px] mt-0.5">
                              <Clock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                              <span>{isSlotRequest ? (appt.preferredSlot ? `${appt.preferredSlot.toUpperCase()} SLOT` : 'SLOT REQUEST') : formatTimeDisplay(appt.scheduledTime)}</span>
                            </div>
                          </td>

                          {/* 3. SLOT */}
                          <td className="py-3.5 px-4 text-slate-600 dark:text-slate-400 font-medium">
                            {isSlotRequest && appt.preferredSlot 
                              ? `${appt.preferredSlot.charAt(0).toUpperCase() + appt.preferredSlot.slice(1)}`
                              : slot}
                          </td>

                          {/* 4. SERVICE */}
                          <td className="py-3.5 px-4">
                            <span className="inline-block px-2.5 py-1 rounded-md text-[11px] font-medium text-slate-700 dark:text-slate-300 bg-slate-50 dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700/80">
                              {appt.reasonForVisit || 'Consultation'}
                            </span>
                          </td>

                          {/* 5. STATUS */}
                          <td className="py-3.5 px-4">
                            {isCompleted && (
                              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300">
                                <span className="w-2 h-2 rounded-full bg-emerald-500" />
                                <span>Completed</span>
                              </span>
                            )}
                            {isCancelled && (
                              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300">
                                <span className="w-2 h-2 rounded-full bg-rose-500" />
                                <span>Cancelled</span>
                              </span>
                            )}
                            {isSlotRequest && (
                              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium border border-amber-300 dark:border-amber-700/60 bg-amber-50/70 dark:bg-amber-950/40 text-amber-800 dark:text-amber-200">
                                <span className="w-2 h-2 rounded-full bg-amber-500" />
                                <span>Slot Requested ({appt.preferredSlot ? (appt.preferredSlot.charAt(0).toUpperCase() + appt.preferredSlot.slice(1)) : 'Any'})</span>
                              </span>
                            )}
                            {isConfirmed && !isCompleted && !isCancelled && !isSlotRequest && (
                              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300">
                                <span className="w-2 h-2 rounded-full bg-blue-500" />
                                <span>Confirmed</span>
                              </span>
                            )}
                            {isInProcess && (
                              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium border border-amber-300 dark:border-amber-700/60 bg-amber-50/70 dark:bg-amber-950/40 text-amber-800 dark:text-amber-200 animate-pulse">
                                <span className="w-2 h-2 rounded-full bg-amber-500" />
                                <span>In Chair</span>
                              </span>
                            )}
                            {isCheckedIn && (
                              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium border border-sky-300 dark:border-sky-700/60 bg-sky-50/70 dark:bg-sky-950/40 text-sky-800 dark:text-sky-200">
                                <span className="w-2 h-2 rounded-full bg-sky-500" />
                                <span>Checked In</span>
                              </span>
                            )}
                            {!isCompleted && !isCancelled && !isSlotRequest && !isConfirmed && !isInProcess && !isCheckedIn && (
                              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300">
                                <span className="w-2 h-2 rounded-full bg-slate-500" />
                                <span>Booked</span>
                              </span>
                            )}
                          </td>

                          {/* 6. ACTIONS (Matches exact UI layout & order) */}
                          <td className="py-3.5 px-6 text-right">
                            {isSlotRequest ? (
                              <div className="flex items-center justify-end gap-3">
                                {/* Assign Slot Button */}
                                <button
                                  type="button"
                                  onClick={() => handleOpenAssignSlot(appt)}
                                  className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-teal-600 hover:bg-teal-700 text-white font-bold text-xs shadow-xs transition cursor-pointer"
                                  title="Assign Slot & Confirm Booking"
                                >
                                  <Clock className="w-3.5 h-3.5" />
                                  <span>Assign Slot</span>
                                </button>

                                {/* Red X: Decline Request */}
                                <button
                                  type="button"
                                  onClick={() => handleCancelAppointment(appt)}
                                  className="p-1 rounded-lg transition cursor-pointer"
                                  title="Decline / Cancel Request"
                                >
                                  <XCircle className="w-5 h-5 text-red-500 hover:text-red-600 transition" />
                                </button>

                                {/* Gray Pencil: Edit */}
                                <button
                                  type="button"
                                  onClick={() => handleOpenEdit(appt)}
                                  className="p-1 rounded-lg transition cursor-pointer"
                                  title="Edit Appointment"
                                >
                                  <Edit2 className="w-5 h-5 text-slate-400 hover:text-slate-600 transition" />
                                </button>

                                {/* Red Trash: Delete */}
                                <button
                                  type="button"
                                  onClick={() => handleDeleteAppointment(appt)}
                                  className="p-1 rounded-lg transition cursor-pointer"
                                  title="Delete Appointment"
                                >
                                  <Trash2 className="w-5 h-5 text-red-400 hover:text-red-600 transition" />
                                </button>
                              </div>
                            ) : !isCompleted && !isCancelled ? (
                              <div className="flex items-center justify-end gap-3.5">
                                {/* 1. Blue Tick Icon: Confirm Booking */}
                                <button
                                  type="button"
                                  onClick={() => handleConfirmBooking(appt)}
                                  className="p-1 rounded-lg transition cursor-pointer"
                                  title="Confirm Booking (Send WhatsApp Confirmation)"
                                >
                                  <CheckCircle2 className="w-5 h-5 text-blue-500 hover:text-blue-600 transition" />
                                </button>

                                {/* 2. Green Page Icon: Complete Visit */}
                                <button
                                  type="button"
                                  onClick={() => handleOpenCompleteVisit(appt)}
                                  className="p-1 rounded-lg transition cursor-pointer"
                                  title="Complete Visit (Review Request & Thank You)"
                                >
                                  <FileText className="w-5 h-5 text-emerald-500 hover:text-emerald-600 transition" />
                                </button>

                                {/* 3. Red X Icon: Cancel Appointment */}
                                <button
                                  type="button"
                                  onClick={() => handleCancelAppointment(appt)}
                                  className="p-1 rounded-lg transition cursor-pointer"
                                  title="Cancel Appointment"
                                >
                                  <XCircle className="w-5 h-5 text-red-500 hover:text-red-600 transition" />
                                </button>

                                {/* 4. Gray Pencil Icon: Edit Appointment */}
                                <button
                                  type="button"
                                  onClick={() => handleOpenEdit(appt)}
                                  className="p-1 rounded-lg transition cursor-pointer"
                                  title="Edit Appointment"
                                >
                                  <Edit2 className="w-5 h-5 text-slate-400 hover:text-slate-600 transition" />
                                </button>

                                {/* 5. Red Trash Icon: Delete Appointment */}
                                <button
                                  type="button"
                                  onClick={() => handleDeleteAppointment(appt)}
                                  className="p-1 rounded-lg transition cursor-pointer"
                                  title="Delete Appointment"
                                >
                                  <Trash2 className="w-5 h-5 text-red-400 hover:text-red-600 transition" />
                                </button>
                              </div>
                            ) : isCompleted ? (
                              <div className="flex items-center justify-end gap-3">
                                <span className="text-[11px] font-semibold text-emerald-600 bg-emerald-50 dark:bg-emerald-950/40 px-2 py-0.5 rounded-md">
                                  Completed
                                </span>
                                <button
                                  type="button"
                                  onClick={() => handleOpenEdit(appt)}
                                  className="p-1 rounded-lg transition cursor-pointer"
                                  title="Edit Appointment"
                                >
                                  <Edit2 className="w-5 h-5 text-slate-400 hover:text-slate-600 transition" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteAppointment(appt)}
                                  className="p-1 rounded-lg transition cursor-pointer"
                                  title="Delete Appointment"
                                >
                                  <Trash2 className="w-5 h-5 text-red-400 hover:text-red-600 transition" />
                                </button>
                              </div>
                            ) : (
                              <div className="flex items-center justify-end gap-3">
                                <span className="text-[11px] font-semibold text-rose-600 bg-rose-50 dark:bg-rose-950/40 px-2 py-0.5 rounded-md">
                                  Cancelled
                                </span>
                                <button
                                  type="button"
                                  onClick={() => handleOpenEdit(appt)}
                                  className="p-1 rounded-lg transition cursor-pointer"
                                  title="Edit Appointment"
                                >
                                  <Edit2 className="w-5 h-5 text-slate-400 hover:text-slate-600 transition" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteAppointment(appt)}
                                  className="p-1 rounded-lg transition cursor-pointer"
                                  title="Delete Appointment"
                                >
                                  <Trash2 className="w-5 h-5 text-red-400 hover:text-red-600 transition" />
                                </button>
                              </div>
                            )}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Mobile Single Blocks View (Customizable density, zero horizontal scrolling) */}
          <div className="md:hidden space-y-3">
            {/* Customization Bar: Total count + Detailed vs Compact Density Toggle */}
            <div className="flex items-center justify-between pb-1">
              <span className="font-bold text-slate-500 dark:text-slate-400 text-xs">
                {filteredAppointments.length} Appointments
              </span>

              <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-800 p-0.5 rounded-lg border border-slate-200/80 dark:border-slate-700/80 shadow-2xs">
                <button
                  type="button"
                  onClick={() => setMobileCardDensity('detailed')}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition cursor-pointer ${
                    mobileCardDensity === 'detailed'
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-2xs'
                      : 'text-slate-500 hover:text-slate-900 dark:text-slate-400'
                  }`}
                >
                  Detailed
                </button>
                <button
                  type="button"
                  onClick={() => setMobileCardDensity('compact')}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition cursor-pointer ${
                    mobileCardDensity === 'compact'
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-2xs'
                      : 'text-slate-500 hover:text-slate-900 dark:text-slate-400'
                  }`}
                >
                  Compact
                </button>
              </div>
            </div>

            {/* Blocks List */}
            {filteredAppointments.length === 0 ? (
              <div className="py-12 text-center text-slate-400 bg-white dark:bg-[#0f172a] rounded-2xl border border-slate-200/80 dark:border-slate-800 p-6 flex flex-col items-center justify-center gap-2">
                <CalendarIcon className="w-8 h-8 text-slate-300 dark:text-slate-700 stroke-1" />
                <span className="font-medium text-xs">No clinic appointments match your filter criteria.</span>
                {selectedDateFilter && (
                  <button
                    type="button"
                    onClick={() => setSelectedDateFilter('')}
                    className="text-xs text-teal-600 font-bold hover:underline cursor-pointer"
                  >
                    Show all dates
                  </button>
                )}
              </div>
            ) : (
              filteredAppointments.map(appt => renderAppointmentBlock(appt, mobileCardDensity === 'compact'))
            )}
          </div>
        </div>
      )}

      {/* ── WORKSPACE VIEW 2: GOOGLE CALENDAR SCHEDULE VIEW ── */}
      {viewMode === 'calendar' && (
        <div className="flex-1 flex flex-col overflow-hidden bg-white dark:bg-[#0f172a]">
          {/* ========================================================================= */}
          {/* SCALE 1: DAY VIEW (Operatory Matrix on Desktop / Agenda on Mobile) */}
          {/* ========================================================================= */}
          {calendarScale === 'day' && (
            <>
              {/* Desktop Day Operatories Matrix (Hidden on mobile) */}
              <div className="hidden md:flex flex-1 flex-col overflow-hidden">
                {/* Day Operatories Header Row (Pinned) */}
                <div className="grid grid-cols-4 border-b border-slate-200/80 dark:border-slate-800 bg-slate-50/90 dark:bg-slate-900/80 shrink-0 select-none shadow-2xs">
                {/* Time column header */}
                <div className="p-3.5 text-[10.5px] font-mono font-bold text-slate-400 border-r border-slate-200/80 dark:border-slate-800 flex items-center justify-center">
                  Time (IST)
                </div>

                {/* 3 Operatory Chairs Headers */}
                {OPERATORY_CHAIRS.map(chair => {
                  const chairApptsCount = filteredAppointments.filter(a => {
                    const aIso = new Date(a.scheduledTime).toISOString().split('T')[0];
                    return aIso === selectedDayIso && a.chairId === chair.id;
                  }).length;

                  return (
                    <div
                      key={chair.id}
                      className="p-3 text-center border-r border-slate-200/80 dark:border-slate-800 last:border-r-0 flex flex-col items-center justify-center"
                    >
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold text-slate-900 dark:text-white">
                          {chair.name}
                        </span>
                        <span className="px-2 py-0.5 rounded-full text-[9.5px] font-mono font-bold bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-300 border border-teal-200/70 dark:border-teal-800/70">
                          {chairApptsCount} Booked
                        </span>
                      </div>
                      <span className="text-[11px] text-slate-400 mt-0.5">
                        {chair.specialty} • {chair.doctor}
                      </span>
                    </div>
                  );
                })}
              </div>

              {/* Scrollable Hourly Day Grid (Aligned Row-By-Row Grid) */}
              <div className="flex-1 overflow-y-auto divide-y divide-slate-150 dark:divide-slate-800">
                {OPERATING_HOURS.map(hour => {
                  return (
                    <div
                      key={hour}
                      className="grid grid-cols-4 min-h-[105px] items-stretch group hover:bg-slate-50/30 dark:hover:bg-slate-900/10 transition"
                    >
                      {/* Column 1: Time Label */}
                      <div className="p-3 border-r border-slate-200/80 dark:border-slate-800 bg-slate-50/40 dark:bg-slate-900/20 text-right select-none flex items-start justify-end">
                        <span className="text-[11px] font-mono font-bold text-slate-400">
                          {String(hour).padStart(2, '0')}:00
                        </span>
                      </div>

                      {/* Columns 2-4: The 3 Operatory Chairs */}
                      {OPERATORY_CHAIRS.map(chair => {
                        const cellAppts = filteredAppointments.filter(appt => {
                          try {
                            const apptDate = new Date(appt.scheduledTime);
                            const apptIso = apptDate.toISOString().split('T')[0];
                            return (
                              apptIso === selectedDayIso &&
                              apptDate.getHours() === hour &&
                              (appt.chairId === chair.id || (!isStandardChair(appt.chairId) && chair.id === 'chair_1'))
                            );
                          } catch {
                            return false;
                          }
                        });

                        return (
                          <div
                            key={chair.id}
                            className="p-2 border-r border-slate-200/80 dark:border-slate-800 last:border-r-0 flex flex-col justify-center gap-2"
                          >
                            {cellAppts.length === 0 ? (
                              <button
                                type="button"
                                onClick={() => {
                                  setBookingForm({
                                    patientName: '',
                                    patientPhone: '+91 ',
                                    patientAge: 28,
                                    patientGender: 'female',
                                    service: 'Teeth Cleaning',
                                    doctorName: chair.doctor,
                                    doctorId: chair.doctorId,
                                    chairId: chair.id,
                                    date: selectedDayIso,
                                    time: `${String(hour).padStart(2, '0')}:00`,
                                    durationMinutes: 30,
                                    notes: ''
                                  });
                                  setIsNewBookingOpen(true);
                                }}
                                className="w-full h-full min-h-[70px] rounded-xl border border-dashed border-slate-200 dark:border-slate-800 hover:border-teal-400 dark:hover:border-teal-600 bg-slate-50/40 dark:bg-slate-900/20 hover:bg-teal-50/40 dark:hover:bg-teal-950/20 text-slate-400 hover:text-teal-600 text-xs font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer"
                                title={`Book ${chair.name} at ${hour}:00`}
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
                                  {/* Row 1: Patient Name & Time Badge */}
                                  <div className="flex items-center justify-between gap-2">
                                    <span className="font-bold text-xs text-slate-900 dark:text-white truncate">
                                      {appt.patientName}
                                    </span>
                                    <span className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded bg-white/80 dark:bg-slate-900/80 border border-slate-200/60 dark:border-slate-700/60 text-slate-700 dark:text-slate-300 shrink-0">
                                      {formatTimeDisplay(appt.scheduledTime)}
                                    </span>
                                  </div>

                                  {/* Row 2: Procedure & Patient Phone */}
                                  <div className="mt-1 flex items-center justify-between text-[11px] gap-2">
                                    <span className="truncate font-medium text-slate-600 dark:text-slate-300">
                                      {appt.reasonForVisit || 'General Consultation'}
                                    </span>
                                    <span className="text-[10px] font-mono text-slate-400 shrink-0">
                                      {appt.patientPhone}
                                    </span>
                                  </div>

                                  {/* Row 3: Doctor & Status Badge */}
                                  <div className="mt-2 pt-1.5 border-t border-slate-200/60 dark:border-slate-800 flex items-center justify-between text-[10.5px]">
                                    <span className="text-slate-500 font-medium truncate">
                                      {appt.doctorName}
                                    </span>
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

            {/* Mobile Day Agenda Schedule (Clean, high-density, touch-friendly, zero clutter) */}
            <div className="md:hidden flex-1 flex flex-col overflow-hidden bg-[#fafafa] dark:bg-[#090d16]">
              {/* Operatory Room Filter Tabs */}
              <div className="p-2.5 bg-white dark:bg-[#0f172a] border-b border-slate-200/80 dark:border-slate-800 flex items-center gap-1.5 overflow-x-auto scrollbar-none shrink-0">
                <button
                  type="button"
                  onClick={() => setMobileDayChairFilter('all')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition whitespace-nowrap cursor-pointer shrink-0 ${
                    mobileDayChairFilter === 'all'
                      ? 'bg-teal-600 text-white shadow-xs'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:text-slate-900'
                  }`}
                >
                  All Rooms ({filteredAppointments.filter(a => {
                    const aIso = new Date(a.scheduledTime).toISOString().split('T')[0];
                    return aIso === selectedDayIso;
                  }).length})
                </button>
                {OPERATORY_CHAIRS.map(chair => {
                  const roomCount = filteredAppointments.filter(a => {
                    const aIso = new Date(a.scheduledTime).toISOString().split('T')[0];
                    return aIso === selectedDayIso && a.chairId === chair.id;
                  }).length;

                  return (
                    <button
                      key={chair.id}
                      type="button"
                      onClick={() => setMobileDayChairFilter(chair.id)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold transition whitespace-nowrap cursor-pointer shrink-0 ${
                        mobileDayChairFilter === chair.id
                          ? 'bg-teal-600 text-white shadow-xs'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:text-slate-900'
                      }`}
                    >
                      {chair.name} ({roomCount})
                    </button>
                  );
                })}
              </div>

              {/* Day Appointments List / Agenda */}
              <div className="flex-1 overflow-y-auto overflow-x-hidden p-3 space-y-3">
                {/* Day Summary & Quick Add Slot Header */}
                <div className="flex items-center justify-between pb-1">
                  <div>
                    <span className="text-xs font-bold text-slate-800 dark:text-slate-200 block">
                      {new Date(selectedDayIso + 'T00:00:00').toLocaleDateString('en-US', {
                        weekday: 'short',
                        month: 'short',
                        day: 'numeric'
                      })}
                    </span>
                    <span className="text-[11px] text-slate-400 font-medium">
                      {mobileDayChairFilter === 'all' ? 'All Operatories' : OPERATORY_CHAIRS.find(c => c.id === mobileDayChairFilter)?.name}
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      const defaultChair = mobileDayChairFilter !== 'all'
                        ? OPERATORY_CHAIRS.find(c => c.id === mobileDayChairFilter) || OPERATORY_CHAIRS[0]
                        : OPERATORY_CHAIRS[0];
                      setBookingForm({
                        patientName: '',
                        patientPhone: '+91 ',
                        patientAge: 28,
                        patientGender: 'female',
                        service: 'Teeth Cleaning',
                        doctorName: defaultChair.doctor,
                        doctorId: defaultChair.doctorId,
                        chairId: defaultChair.id,
                        date: selectedDayIso,
                        time: '10:00',
                        durationMinutes: 30,
                        notes: ''
                      });
                      setIsNewBookingOpen(true);
                    }}
                    className="px-3 py-1.5 rounded-lg bg-teal-600 text-white text-xs font-bold flex items-center gap-1 shadow-2xs hover:bg-teal-700 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>+ Book Slot</span>
                  </button>
                </div>

                {(() => {
                  const dayAppts = filteredAppointments.filter(appt => {
                    try {
                      const apptDate = new Date(appt.scheduledTime);
                      const apptIso = apptDate.toISOString().split('T')[0];
                      const chairMatches = mobileDayChairFilter === 'all' || appt.chairId === mobileDayChairFilter;
                      return apptIso === selectedDayIso && chairMatches;
                    } catch {
                      return false;
                    }
                  }).sort((a, b) => new Date(a.scheduledTime).getTime() - new Date(b.scheduledTime).getTime());

                  if (dayAppts.length === 0) {
                    return (
                      <div className="py-14 text-center border border-dashed border-slate-200 dark:border-slate-800 rounded-2xl bg-white dark:bg-[#0f172a] p-6 space-y-3">
                        <div className="w-12 h-12 rounded-2xl bg-teal-50 dark:bg-teal-950/50 text-teal-600 dark:text-teal-400 flex items-center justify-center mx-auto">
                          <CalendarDays className="w-6 h-6" />
                        </div>
                        <div>
                          <p className="text-sm font-bold text-slate-800 dark:text-slate-200">No appointments scheduled</p>
                          <p className="text-xs text-slate-400 mt-0.5">
                            No visits booked for this date in {mobileDayChairFilter === 'all' ? 'any room' : 'this room'}.
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            const defaultChair = mobileDayChairFilter !== 'all'
                              ? OPERATORY_CHAIRS.find(c => c.id === mobileDayChairFilter) || OPERATORY_CHAIRS[0]
                              : OPERATORY_CHAIRS[0];
                            setBookingForm({
                              patientName: '',
                              patientPhone: '+91 ',
                              patientAge: 28,
                              patientGender: 'female',
                              service: 'Teeth Cleaning',
                              doctorName: defaultChair.doctor,
                              doctorId: defaultChair.doctorId,
                              chairId: defaultChair.id,
                              date: selectedDayIso,
                              time: '10:00',
                              durationMinutes: 30,
                              notes: ''
                            });
                            setIsNewBookingOpen(true);
                          }}
                          className="px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-2xs transition cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>Book First Appointment</span>
                        </button>
                      </div>
                    );
                  }

                  return (
                    <div className="space-y-3">
                      {dayAppts.map(appt => renderAppointmentBlock(appt, mobileCardDensity === 'compact'))}

                      <button
                        type="button"
                        onClick={() => {
                          const defaultChair = mobileDayChairFilter !== 'all'
                            ? OPERATORY_CHAIRS.find(c => c.id === mobileDayChairFilter) || OPERATORY_CHAIRS[0]
                            : OPERATORY_CHAIRS[0];
                          setBookingForm({
                            patientName: '',
                            patientPhone: '+91 ',
                            patientAge: 28,
                            patientGender: 'female',
                            service: 'Teeth Cleaning',
                            doctorName: defaultChair.doctor,
                            doctorId: defaultChair.doctorId,
                            chairId: defaultChair.id,
                            date: selectedDayIso,
                            time: '14:00',
                            durationMinutes: 30,
                            notes: ''
                          });
                          setIsNewBookingOpen(true);
                        }}
                        className="w-full py-3 rounded-xl border border-dashed border-slate-200 dark:border-slate-800 hover:border-teal-400 dark:hover:border-teal-600 bg-white/70 dark:bg-slate-900/40 text-slate-500 hover:text-teal-600 text-xs font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>+ Book Another Slot</span>
                      </button>
                    </div>
                  );
                })()}
              </div>
            </div>
          </>
        )}

          {/* ========================================================================= */}
          {/* SCALE 2: WEEK TIME-GRID (Aligned Row-By-Row Schedule View) */}
          {/* ========================================================================= */}
          {calendarScale === 'week' && (
            <>
              {/* Desktop Week Grid (Hidden on Mobile) */}
              <div className="hidden md:flex flex-1 flex-col overflow-hidden">
                {/* Day Headers Row */}
                <div className="grid grid-cols-8 border-b border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/40 shrink-0 select-none">
                  {/* Time zone corner column */}
                  <div className="p-3 text-[10px] font-mono text-slate-400 border-r border-slate-200/80 dark:border-slate-800 flex items-center justify-center">
                    IST (UTC+5:30)
                  </div>

                  {/* 7 Week Day Headers (Click to jump to that day!) */}
                  {weekDays.map(d => {
                    const dayName = d.toLocaleDateString('en-US', { weekday: 'short' });
                    const dayNum = d.getDate();
                    const isToday = d.toISOString().split('T')[0] === new Date().toISOString().split('T')[0];

                    return (
                      <div
                        key={d.toISOString()}
                        onClick={() => {
                          setCurrentCalendarDate(d);
                          handleCalendarScaleChange('day');
                        }}
                        className={`p-3 text-center border-r border-slate-200/80 dark:border-slate-800 last:border-r-0 cursor-pointer hover:bg-slate-100/70 dark:hover:bg-slate-800/50 transition ${
                          isToday ? 'bg-teal-50/40 dark:bg-teal-950/20' : ''
                        }`}
                        title="Click to view day schedule"
                      >
                        <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 block">
                          {dayName}
                        </span>
                        <div className="mt-1 flex justify-center">
                          <span
                            className={`w-7 h-7 flex items-center justify-center rounded-full text-xs font-bold ${
                              isToday
                                ? 'bg-teal-600 text-white font-extrabold shadow-xs'
                                : 'text-slate-800 dark:text-slate-200'
                            }`}
                          >
                            {dayNum}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Scrollable Hourly Time Rows (Aligned Row Grid) */}
                <div className="flex-1 overflow-y-auto divide-y divide-slate-150 dark:divide-slate-800">
                  {OPERATING_HOURS.map(hour => {
                    return (
                      <div
                        key={hour}
                        className="grid grid-cols-8 min-h-[85px] items-stretch group hover:bg-slate-50/20 dark:hover:bg-slate-900/10 transition"
                      >
                        {/* Column 1: Time Label */}
                        <div className="p-2 border-r border-slate-200/80 dark:border-slate-800 bg-slate-50/30 dark:bg-slate-900/20 text-right select-none flex items-start justify-end">
                          <span className="text-[10.5px] font-mono font-medium text-slate-400">
                            {String(hour).padStart(2, '0')}:00
                          </span>
                        </div>

                        {/* Columns 2-8: 7 Day Columns */}
                        {weekDays.map(dayDate => {
                          const dayIso = dayDate.toISOString().split('T')[0];
                          const isToday = dayIso === new Date().toISOString().split('T')[0];
                          const cellAppts = filteredAppointments.filter(appt => {
                            try {
                              const apptDate = new Date(appt.scheduledTime);
                              const apptIso = apptDate.toISOString().split('T')[0];
                              return apptIso === dayIso && apptDate.getHours() === hour;
                            } catch {
                              return false;
                            }
                          });

                          return (
                            <div
                              key={dayIso}
                              className={`p-1.5 border-r border-slate-200/80 dark:border-slate-800 last:border-r-0 flex flex-col justify-center gap-1 relative ${
                                isToday ? 'bg-teal-50/10 dark:bg-teal-950/10' : ''
                              }`}
                            >
                              {cellAppts.length === 0 ? (
                                <button
                                  type="button"
                                  onClick={() => {
                                    const clickedTime = `${String(hour).padStart(2, '0')}:00`;
                                    const available = getAvailableRoomsForSlot(dayIso, clickedTime, 30);
                                    const initialRoom = available.length > 0 ? available[0] : OPERATORY_CHAIRS[0];
                                    setBookingForm({
                                      patientName: '',
                                      patientPhone: '+91 ',
                                      patientAge: 28,
                                      patientGender: 'female',
                                      service: 'Teeth Cleaning',
                                      doctorName: initialRoom.doctor,
                                      doctorId: initialRoom.doctorId,
                                      chairId: initialRoom.id,
                                      date: dayIso,
                                      time: clickedTime,
                                      durationMinutes: 30,
                                      notes: ''
                                    });
                                    setIsNewBookingOpen(true);
                                  }}
                                  className="w-full h-full min-h-[50px] rounded opacity-0 hover:opacity-100 border border-dashed border-teal-300 dark:border-teal-700/80 bg-teal-50/50 dark:bg-teal-950/30 text-teal-700 dark:text-teal-300 text-[10px] font-bold flex items-center justify-center gap-1 transition cursor-pointer"
                                  title={`Book slot on ${dayIso} at ${hour}:00`}
                                >
                                  <Plus className="w-3 h-3" />
                                  <span>Book</span>
                                </button>
                              ) : (
                                cellAppts.map(appt => (
                                  <div
                                    key={appt._id}
                                    onClick={() => setSelectedAppointment(appt)}
                                    className={`p-1.5 rounded-lg border text-left cursor-pointer transition shadow-2xs hover:shadow-xs hover:scale-[1.01] ${getEventCardStyles(appt.status)}`}
                                  >
                                    <div className="flex items-center justify-between gap-1">
                                      <span className="font-bold text-[11px] truncate leading-tight">
                                        {appt.patientName}
                                      </span>
                                      <span className="text-[9.5px] font-mono opacity-80 shrink-0">
                                        {formatTimeDisplay(appt.scheduledTime)}
                                      </span>
                                    </div>
                                    <div className="text-[10px] truncate opacity-90 mt-0.5 leading-tight">
                                      {appt.reasonForVisit || 'Consultation'}
                                    </div>
                                    <div className="text-[9.5px] opacity-75 truncate mt-0.5 flex items-center justify-between leading-tight">
                                      <span>{appt.doctorName}</span>
                                      <span className={`inline-block w-1.5 h-1.5 rounded-full ${getStatusDotColor(appt.status)}`} />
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

              {/* Mobile Week View: 7-Day Pill Strip + Agenda (100% full width, zero horizontal scroll) */}
              <div className="md:hidden flex-1 flex flex-col overflow-hidden bg-[#fafafa] dark:bg-[#090d16]">
                {/* 7-Day Pill Strip */}
                <div className="p-2.5 bg-white dark:bg-[#0f172a] border-b border-slate-200/80 dark:border-slate-800 flex items-center justify-between gap-1 shrink-0">
                  {weekDays.map(d => {
                    const dayIso = d.toISOString().split('T')[0];
                    const isSelected = (mobileWeekSelectedDate || selectedDayIso) === dayIso;
                    const isToday = dayIso === new Date().toISOString().split('T')[0];
                    const dayApptsCount = filteredAppointments.filter(a => {
                      const aIso = new Date(a.scheduledTime).toISOString().split('T')[0];
                      return aIso === dayIso;
                    }).length;
                    const dayShort = d.toLocaleDateString('en-US', { weekday: 'narrow' });
                    const dayNum = d.getDate();

                    return (
                      <button
                        key={dayIso}
                        type="button"
                        onClick={() => {
                          setMobileWeekSelectedDate(dayIso);
                          setCurrentCalendarDate(d);
                        }}
                        className={`flex-1 py-2 rounded-xl flex flex-col items-center justify-center transition cursor-pointer relative ${
                          isSelected
                            ? 'bg-teal-600 text-white shadow-xs font-bold'
                            : isToday
                            ? 'bg-teal-50 dark:bg-teal-950/40 text-teal-700 dark:text-teal-300 border border-teal-200/60 dark:border-teal-800/60 font-semibold'
                            : 'bg-slate-50 dark:bg-slate-900/50 text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                        }`}
                      >
                        <span className="text-[10px] font-bold uppercase tracking-wider opacity-80">{dayShort}</span>
                        <span className="text-sm font-extrabold mt-0.5">{dayNum}</span>
                        {dayApptsCount > 0 && (
                          <span
                            className={`w-1.5 h-1.5 rounded-full mt-1 ${
                              isSelected ? 'bg-white' : 'bg-teal-600 dark:bg-teal-400'
                            }`}
                          />
                        )}
                      </button>
                    );
                  })}
                </div>

                {/* Selected Day Agenda Cards */}
                <div className="flex-1 overflow-y-auto overflow-x-hidden p-3 space-y-3">
                  {/* Selected Day Subheader */}
                  <div className="flex items-center justify-between pb-1">
                    <span className="text-xs font-bold text-slate-700 dark:text-slate-300">
                      {new Date((mobileWeekSelectedDate || selectedDayIso) + 'T00:00:00').toLocaleDateString('en-US', {
                        weekday: 'short',
                        month: 'short',
                        day: 'numeric'
                      })}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        const targetDate = mobileWeekSelectedDate || selectedDayIso;
                        const available = getAvailableRoomsForSlot(targetDate, '10:00', 30);
                        const initialRoom = available.length > 0 ? available[0] : OPERATORY_CHAIRS[0];
                        setBookingForm({
                          patientName: '',
                          patientPhone: '+91 ',
                          patientAge: 28,
                          patientGender: 'female',
                          service: 'Teeth Cleaning',
                          doctorName: initialRoom.doctor,
                          doctorId: initialRoom.doctorId,
                          chairId: initialRoom.id,
                          date: targetDate,
                          time: '10:00',
                          durationMinutes: 30,
                          notes: ''
                        });
                        setIsNewBookingOpen(true);
                      }}
                      className="px-2.5 py-1 rounded-lg bg-teal-600 text-white text-[11px] font-bold flex items-center gap-1 shadow-2xs hover:bg-teal-700 cursor-pointer"
                    >
                      <Plus className="w-3 h-3" />
                      <span>Book Slot</span>
                    </button>
                  </div>

                  {(() => {
                    const targetDate = mobileWeekSelectedDate || selectedDayIso;
                    const dayAppts = filteredAppointments.filter(a => {
                      const aIso = new Date(a.scheduledTime).toISOString().split('T')[0];
                      return aIso === targetDate;
                    }).sort((a, b) => new Date(a.scheduledTime).getTime() - new Date(b.scheduledTime).getTime());

                    if (dayAppts.length === 0) {
                      return (
                        <div className="py-12 text-center border border-dashed border-slate-200 dark:border-slate-800 rounded-2xl bg-white dark:bg-[#0f172a]">
                          <CalendarIcon className="w-8 h-8 mx-auto text-slate-300 dark:text-slate-600" />
                          <p className="mt-2 text-xs font-semibold text-slate-500">No appointments scheduled</p>
                          <p className="text-[11px] text-slate-400 mt-0.5">Tap + Book Slot above to create an appointment</p>
                        </div>
                      );
                    }

                    return dayAppts.map(appt => renderAppointmentBlock(appt, mobileCardDensity === 'compact'));
                  })()}
                </div>
              </div>
            </>
          )}

          {/* ========================================================================= */}
          {/* SCALE 3: MONTH VIEW (Google Calendar Month Grid with appointment pills) */}
          {/* ========================================================================= */}
          {calendarScale === 'month' && (
            <>
              {/* Desktop Month Grid (Hidden on Mobile) */}
              <div className="hidden md:flex flex-1 flex-col overflow-hidden">
                {/* Day of Week Labels (Mon to Sun) */}
                <div className="grid grid-cols-7 border-b border-slate-200/80 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900/60 shrink-0 select-none">
                  {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map(day => (
                    <div key={day} className="py-2.5 text-center text-[11px] font-bold uppercase tracking-wider text-slate-400">
                      {day}
                    </div>
                  ))}
                </div>

                {/* Month Grid Cells */}
                <div className="flex-1 grid grid-cols-7 grid-rows-5 sm:grid-rows-6 border-b border-slate-200 dark:border-slate-800 divide-x divide-y divide-slate-100 dark:divide-slate-800/80 overflow-y-auto">
                  {monthGridDays.map(day => {
                    const dayAppts = filteredAppointments.filter(appt => {
                      try {
                        const apptIso = new Date(appt.scheduledTime).toISOString().split('T')[0];
                        return apptIso === day.fullIso;
                      } catch {
                        return false;
                      }
                    });

                    return (
                      <div
                        key={day.fullIso}
                        onClick={() => {
                          setCurrentCalendarDate(day.dateObj);
                          setCalendarScale('day');
                        }}
                        className={`min-h-24 p-1.5 transition flex flex-col cursor-pointer group hover:bg-slate-50/60 dark:hover:bg-slate-800/30 ${
                          !day.isCurrentMonth ? 'bg-slate-50/30 dark:bg-slate-900/20 text-slate-300 dark:text-slate-700' : ''
                        } ${day.isToday ? 'bg-teal-50/20 dark:bg-teal-950/20' : ''}`}
                        title="Click to view day schedule"
                      >
                        {/* Date Header */}
                        <div className="flex items-center justify-between mb-1">
                          <span
                            className={`w-6 h-6 flex items-center justify-center rounded-full text-xs font-bold ${
                              day.isToday
                                ? 'bg-teal-600 text-white shadow-2xs font-extrabold'
                                : day.isCurrentMonth
                                ? 'text-slate-800 dark:text-slate-200'
                                : 'text-slate-400 dark:text-slate-600'
                            }`}
                          >
                            {day.dateNumber}
                          </span>

                          <span className="opacity-0 group-hover:opacity-100 text-[10px] text-teal-600 font-bold transition">
                            View Day →
                          </span>
                        </div>

                        {/* Google Calendar-Style Event Chips */}
                        <div className="flex-1 space-y-1 overflow-hidden">
                          {dayAppts.slice(0, 3).map(appt => (
                            <div
                              key={appt._id}
                              onClick={(e) => {
                                e.stopPropagation();
                                setSelectedAppointment(appt);
                              }}
                              className={`px-1.5 py-0.5 rounded text-[10px] font-semibold truncate cursor-pointer transition border flex items-center gap-1 ${getEventCardStyles(appt.status)}`}
                              title={`${appt.patientName} • ${appt.reasonForVisit}`}
                            >
                              <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${getStatusDotColor(appt.status)}`} />
                              <span className="font-mono text-[9px] opacity-80 shrink-0">
                                {formatTimeDisplay(appt.scheduledTime)}
                              </span>
                              <span className="truncate">{appt.patientName}</span>
                            </div>
                          ))}

                          {dayAppts.length > 3 && (
                            <div className="text-[9.5px] font-bold text-slate-400 pl-1">
                              +{dayAppts.length - 3} more
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Mobile Month View: Compact Date Grid + Selected Day Agenda (100% full width, zero horizontal scroll) */}
              <div className="md:hidden flex-1 flex flex-col overflow-hidden bg-[#fafafa] dark:bg-[#090d16]">
                {/* Compact Month Date Picker */}
                <div className="p-3 bg-white dark:bg-[#0f172a] border-b border-slate-200/80 dark:border-slate-800 shrink-0">
                  <div className="grid grid-cols-7 mb-1.5 text-center">
                    {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((dayInitial, idx) => (
                      <span key={idx} className="text-[10px] font-bold text-slate-400">
                        {dayInitial}
                      </span>
                    ))}
                  </div>

                  <div className="grid grid-cols-7 gap-1 text-center">
                    {monthGridDays.map(day => {
                      const isSelected = (mobileMonthSelectedDate || selectedDayIso) === day.fullIso;
                      const dayApptsCount = filteredAppointments.filter(a => {
                        const aIso = new Date(a.scheduledTime).toISOString().split('T')[0];
                        return aIso === day.fullIso;
                      }).length;

                      return (
                        <button
                          key={day.fullIso}
                          type="button"
                          onClick={() => {
                            setMobileMonthSelectedDate(day.fullIso);
                            setCurrentCalendarDate(day.dateObj);
                          }}
                          className={`h-9 rounded-xl flex flex-col items-center justify-center relative transition cursor-pointer ${
                            isSelected
                              ? 'bg-teal-600 text-white font-extrabold shadow-xs'
                              : day.isToday
                              ? 'bg-teal-50 dark:bg-teal-950/50 text-teal-700 dark:text-teal-300 border border-teal-200/60 dark:border-teal-800/60 font-bold'
                              : day.isCurrentMonth
                              ? 'text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 font-medium'
                              : 'text-slate-300 dark:text-slate-600 hover:bg-slate-50'
                          }`}
                        >
                          <span className="text-xs leading-none">{day.dateNumber}</span>
                          {dayApptsCount > 0 && (
                            <span
                              className={`w-1 h-1 rounded-full mt-0.5 ${
                                isSelected ? 'bg-white' : 'bg-teal-600 dark:bg-teal-400'
                              }`}
                            />
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Selected Day Agenda Cards */}
                <div className="flex-1 overflow-y-auto overflow-x-hidden p-3 space-y-3">
                  {/* Selected Day Subheader */}
                  <div className="flex items-center justify-between pb-1">
                    <span className="text-xs font-bold text-slate-700 dark:text-slate-300">
                      {new Date((mobileMonthSelectedDate || selectedDayIso) + 'T00:00:00').toLocaleDateString('en-US', {
                        weekday: 'short',
                        month: 'short',
                        day: 'numeric'
                      })}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        const targetDate = mobileMonthSelectedDate || selectedDayIso;
                        const available = getAvailableRoomsForSlot(targetDate, '10:00', 30);
                        const initialRoom = available.length > 0 ? available[0] : OPERATORY_CHAIRS[0];
                        setBookingForm({
                          patientName: '',
                          patientPhone: '+91 ',
                          patientAge: 28,
                          patientGender: 'female',
                          service: 'Teeth Cleaning',
                          doctorName: initialRoom.doctor,
                          doctorId: initialRoom.doctorId,
                          chairId: initialRoom.id,
                          date: targetDate,
                          time: '10:00',
                          durationMinutes: 30,
                          notes: ''
                        });
                        setIsNewBookingOpen(true);
                      }}
                      className="px-2.5 py-1 rounded-lg bg-teal-600 text-white text-[11px] font-bold flex items-center gap-1 shadow-2xs hover:bg-teal-700 cursor-pointer"
                    >
                      <Plus className="w-3 h-3" />
                      <span>Book Slot</span>
                    </button>
                  </div>

                  {(() => {
                    const targetDate = mobileMonthSelectedDate || selectedDayIso;
                    const dayAppts = filteredAppointments.filter(a => {
                      const aIso = new Date(a.scheduledTime).toISOString().split('T')[0];
                      return aIso === targetDate;
                    }).sort((a, b) => new Date(a.scheduledTime).getTime() - new Date(b.scheduledTime).getTime());

                    if (dayAppts.length === 0) {
                      return (
                        <div className="py-12 text-center border border-dashed border-slate-200 dark:border-slate-800 rounded-2xl bg-white dark:bg-[#0f172a]">
                          <CalendarIcon className="w-8 h-8 mx-auto text-slate-300 dark:text-slate-600" />
                          <p className="mt-2 text-xs font-semibold text-slate-500">No appointments scheduled</p>
                          <p className="text-[11px] text-slate-400 mt-0.5">Tap + Book Slot above to create an appointment</p>
                        </div>
                      );
                    }

                    return dayAppts.map(appt => renderAppointmentBlock(appt, mobileCardDensity === 'compact'));
                  })()}
                </div>
              </div>
            </>
          )}
        </div>
      )}

      {/* ── APPOINTMENT DETAILS FLYOUT / MODAL ── */}
      {selectedAppointment && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in">
          <div className="bg-white dark:bg-[#0f172a] rounded-3xl border border-slate-200 dark:border-slate-800 max-w-md w-full p-6 space-y-5 shadow-2xl">
            {/* Header */}
            <div className="flex items-start justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <div>
                <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                  {selectedAppointment.patientName}
                </h3>
                <p className="text-xs text-slate-500 font-mono mt-0.5">{selectedAppointment.patientPhone}</p>
              </div>

              <button
                type="button"
                onClick={() => setSelectedAppointment(null)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-1 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Information Grid */}
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 space-y-0.5">
                <span className="text-[10px] text-slate-400 uppercase font-bold">Date & Time</span>
                <div className="font-bold text-slate-800 dark:text-slate-200">
                  {formatDateDisplay(selectedAppointment.scheduledTime)}
                </div>
                <div className="text-[11px] font-mono text-teal-600">
                  {formatTimeDisplay(selectedAppointment.scheduledTime)} ({selectedAppointment.durationMinutes} mins)
                </div>
              </div>

              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 space-y-0.5">
                <span className="text-[10px] text-slate-400 uppercase font-bold">Doctor & Operatory</span>
                <div className="font-bold text-slate-800 dark:text-slate-200">
                  {selectedAppointment.doctorName}
                </div>
                <div className="text-[11px] font-mono text-slate-500">
                  {selectedAppointment.chairId.replace('_', ' ').toUpperCase()}
                </div>
              </div>

              <div className="col-span-2 p-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 space-y-0.5">
                <span className="text-[10px] text-slate-400 uppercase font-bold">Procedure / Service</span>
                <div className="font-bold text-slate-800 dark:text-slate-200">
                  {selectedAppointment.reasonForVisit || 'General Consultation'}
                </div>
                {selectedAppointment.notes && (
                  <div className="text-[11px] text-slate-500 italic mt-1">
                    "{selectedAppointment.notes}"
                  </div>
                )}
              </div>
            </div>

            {/* Actions Bar */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
              <div className="flex flex-wrap items-center gap-1.5">
                {/* Edit Button */}
                <button
                  type="button"
                  onClick={() => handleOpenEdit(selectedAppointment)}
                  className="px-3 py-1.5 rounded-xl border border-blue-200 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer"
                >
                  <Edit2 className="w-3.5 h-3.5" />
                  <span>Edit</span>
                </button>

                {/* FDI Odontogram Chart */}
                <button
                  type="button"
                  onClick={() => {
                    onSelectPatientChart?.({
                      customerId: selectedAppointment.customerId,
                      patientName: selectedAppointment.patientName,
                      patientPhone: selectedAppointment.patientPhone,
                      doctorName: selectedAppointment.doctorName
                    });
                    setSelectedAppointment(null);
                  }}
                  className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5 transition cursor-pointer"
                >
                  <FileText className="w-3.5 h-3.5 text-teal-600" />
                  <span>Chart</span>
                </button>

                {/* WhatsApp Chat */}
                <button
                  type="button"
                  onClick={() => {
                    onOpenWhatsApp?.({
                      name: selectedAppointment.patientName,
                      phone: selectedAppointment.patientPhone,
                      customerId: selectedAppointment.customerId
                    });
                    setSelectedAppointment(null);
                  }}
                  className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold text-emerald-700 dark:text-emerald-400 flex items-center gap-1.5 transition cursor-pointer"
                >
                  <MessageCircle className="w-3.5 h-3.5" />
                  <span>WhatsApp</span>
                </button>

                {/* Delete Button */}
                <button
                  type="button"
                  onClick={() => handleDeleteAppointment(selectedAppointment)}
                  className="px-3 py-1.5 rounded-xl border border-rose-200 dark:border-rose-800 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer"
                  title="Delete Appointment"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Delete</span>
                </button>
              </div>

              <div className="flex items-center gap-2">
                {/* Cancel Visit */}
                {selectedAppointment.status !== 'cancelled' && selectedAppointment.status !== 'completed' && (
                  <button
                    type="button"
                    onClick={() => handleCancelAppointment(selectedAppointment)}
                    className="px-3 py-1.5 rounded-xl text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-xs font-bold transition cursor-pointer"
                  >
                    Cancel
                  </button>
                )}

                {/* If Slot Request: Assign Slot */}
                {(selectedAppointment.status === 'requested' || !selectedAppointment.slotAssigned) ? (
                  <button
                    type="button"
                    onClick={() => {
                      const a = selectedAppointment;
                      setSelectedAppointment(null);
                      handleOpenAssignSlot(a);
                    }}
                    className="px-4 py-1.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold transition shadow-2xs cursor-pointer flex items-center gap-1.5"
                  >
                    <Clock className="w-3.5 h-3.5" />
                    <span>Assign Slot</span>
                  </button>
                ) : (
                  <>
                    {/* Confirm Booking */}
                    {selectedAppointment.status !== 'completed' && selectedAppointment.status !== 'cancelled' && (
                      <button
                        type="button"
                        onClick={() => handleConfirmBooking(selectedAppointment)}
                        className="px-3 py-1.5 rounded-xl bg-blue-50 hover:bg-blue-100 text-blue-700 dark:bg-blue-950/50 dark:text-blue-300 text-xs font-bold transition cursor-pointer flex items-center gap-1.5"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Confirm</span>
                      </button>
                    )}

                    {/* Complete Visit */}
                    {selectedAppointment.status !== 'completed' && selectedAppointment.status !== 'cancelled' && (
                      <button
                        type="button"
                        onClick={() => handleOpenCompleteVisit(selectedAppointment)}
                        className="px-4 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition shadow-2xs cursor-pointer flex items-center gap-1.5"
                      >
                        <FileText className="w-3.5 h-3.5" />
                        <span>Complete Visit</span>
                      </button>
                    )}
                  </>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── NEW BOOKING MODAL (Clean, Minimal, Connected to WhatsApp confirmation & 2h reminder) ── */}
      {isNewBookingOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in">
          <div className="bg-white dark:bg-[#0f172a] rounded-3xl border border-slate-200 dark:border-slate-800 max-w-lg w-full p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <div>
                <h3 className="font-bold text-base text-slate-900 dark:text-white">New Appointment Booking</h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 font-medium">Schedule confirmed visit with attending doctor and operatory chair</p>
              </div>
              <button
                type="button"
                onClick={() => setIsNewBookingOpen(false)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-1 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateBooking} className="space-y-3.5 text-xs">
              {/* Patient Name & Phone */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="font-bold text-slate-700 dark:text-slate-300">Patient Name *</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Ayesha Khan"
                    value={bookingForm.patientName}
                    onChange={e => setBookingForm({ ...bookingForm, patientName: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-white focus:outline-none focus:border-slate-400"
                  />
                </div>

                <div className="space-y-1">
                  <label className="font-bold text-slate-700 dark:text-slate-300">WhatsApp Phone *</label>
                  <input
                    type="text"
                    required
                    placeholder="+91 97693 74464"
                    value={bookingForm.patientPhone}
                    onChange={e => setBookingForm({ ...bookingForm, patientPhone: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-white font-mono focus:outline-none focus:border-slate-400"
                  />
                </div>
              </div>

              {/* Service / Procedure Selection */}
              <div className="space-y-1">
                <label className="font-bold text-slate-700 dark:text-slate-300">Service / Treatment *</label>
                <div className="flex flex-wrap gap-1.5 mb-2">
                  {(clinicServices && clinicServices.length > 0
                    ? clinicServices.filter(s => s.isActive).map(s => s.name)
                    : COMMON_SERVICES
                  ).slice(0, 8).map(s => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => {
                        const matched = clinicServices.find(srv => srv.name === s);
                        setBookingForm({
                          ...bookingForm,
                          service: s,
                          durationMinutes: matched?.durationMinutes || bookingForm.durationMinutes || 30
                        });
                      }}
                      className={`px-2 py-0.5 rounded-md text-[10.5px] font-medium transition cursor-pointer ${
                        bookingForm.service === s
                          ? 'bg-[#111827] text-white'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-200'
                      }`}
                    >
                      {s}
                    </button>
                  ))}
                </div>
                <input
                  type="text"
                  required
                  placeholder="Or enter custom service..."
                  value={bookingForm.service}
                  onChange={e => setBookingForm({ ...bookingForm, service: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-white focus:outline-none focus:border-slate-400"
                />
              </div>

              {/* Confirmed Booking: Date, Time, Duration & Room */}
                  <div className="grid grid-cols-3 gap-2.5">
                    <div className="space-y-1">
                      <label className="text-xs font-bold text-slate-700 dark:text-slate-300">Date</label>
                      <input
                        type="date"
                        required
                        value={bookingForm.date}
                        onChange={e => setBookingForm({ ...bookingForm, date: e.target.value })}
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-white font-mono text-xs focus:outline-none focus:border-teal-500"
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="text-xs font-bold text-slate-700 dark:text-slate-300">Time</label>
                      <input
                        type="time"
                        required
                        value={bookingForm.time}
                        onChange={e => setBookingForm({ ...bookingForm, time: e.target.value })}
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-white font-mono text-xs focus:outline-none focus:border-teal-500"
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="text-xs font-bold text-slate-700 dark:text-slate-300">Duration</label>
                      <select
                        value={bookingForm.durationMinutes}
                        onChange={e => setBookingForm({ ...bookingForm, durationMinutes: Number(e.target.value) })}
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-white text-xs focus:outline-none focus:border-teal-500"
                      >
                        <option value={15}>15 mins</option>
                        <option value={30}>30 mins</option>
                        <option value={45}>45 mins</option>
                        <option value={60}>60 mins</option>
                        <option value={90}>90 mins</option>
                      </select>
                    </div>
                  </div>

                  {/* Operatory Rooms Selection - Shows 3 rooms, hides filled rooms */}
                  <div className="space-y-2 pt-1">
                    <div className="flex items-center justify-between">
                      <label className="text-xs font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                        <Building className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                        <span>Operatory Room</span>
                      </label>
                      <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                        {availableOperatoryRooms.length} of 3 rooms available
                      </span>
                    </div>

                    {availableOperatoryRooms.length > 0 ? (
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        {availableOperatoryRooms.map(room => {
                          const isSelected = bookingForm.chairId === room.id;
                          return (
                            <button
                              key={room.id}
                              type="button"
                              onClick={() => {
                                setBookingForm({
                                  ...bookingForm,
                                  chairId: room.id,
                                  doctorId: room.doctorId,
                                  doctorName: room.doctor
                                });
                              }}
                              className={`p-3 rounded-xl border text-left transition cursor-pointer flex flex-col justify-between gap-1.5 ${
                                isSelected
                                  ? 'border-teal-600 bg-teal-50/70 dark:bg-teal-950/40 shadow-2xs ring-1 ring-teal-600'
                                  : 'border-slate-200 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-600 bg-white dark:bg-slate-900'
                              }`}
                            >
                              <div className="flex items-center justify-between">
                                <span className={`text-xs font-bold ${isSelected ? 'text-teal-900 dark:text-teal-200' : 'text-slate-800 dark:text-slate-200'}`}>
                                  {room.name}
                                </span>
                                <span className="w-2 h-2 rounded-full bg-emerald-500" title="Available" />
                              </div>
                              <div>
                                <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                                  {room.specialty}
                                </div>
                                <div className="text-[10.5px] font-semibold text-slate-700 dark:text-slate-300 truncate mt-0.5">
                                  {room.doctor}
                                </div>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    ) : (
                      <div className="p-3 rounded-xl border border-rose-200 dark:border-rose-900/60 bg-rose-50/60 dark:bg-rose-950/20 text-rose-700 dark:text-rose-300 text-xs flex items-center gap-2">
                        <XCircle className="w-4 h-4 shrink-0 text-rose-500" />
                        <span>All 3 operatory rooms are occupied at this time ({bookingForm.time}). Please select another time or date.</span>
                      </div>
                    )}
                  </div>

                  {/* Attending Doctor */}
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-slate-700 dark:text-slate-300">Attending Doctor</label>
                    <select
                      value={bookingForm.doctorId}
                      onChange={e => {
                        const id = e.target.value;
                        const name = id === 'doc_manoj' ? 'Dr. Manoj' : id === 'doc_priya' ? 'Dr. Priya' : 'Dr. Suresh';
                        setBookingForm({ ...bookingForm, doctorId: id, doctorName: name });
                      }}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-white text-xs focus:outline-none focus:border-teal-500"
                    >
                      <option value="doc_manoj">Dr. Manoj (Oral Surgery / RCT)</option>
                      <option value="doc_priya">Dr. Priya (Prosthodontics / Hygiene)</option>
                      <option value="doc_suresh">Dr. Suresh (Orthodontics / Aligners)</option>
                    </select>
                  </div>

              {/* Buttons */}
              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsNewBookingOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-600 font-semibold cursor-pointer text-xs"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingBooking || availableOperatoryRooms.length === 0}
                  className="px-5 py-2 rounded-xl bg-[#111827] dark:bg-white text-white dark:text-slate-900 hover:bg-black font-bold transition shadow-xs cursor-pointer flex items-center gap-1.5 text-xs disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  {isSubmittingBooking ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />}
                  <span>{isSubmittingBooking ? 'Booking...' : 'Confirm & Send WhatsApp'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── EDIT APPOINTMENT MODAL (Full CRUD Update & Reschedule) ── */}
      {editingAppointment && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in">
          <div className="bg-white dark:bg-[#0f172a] rounded-3xl border border-slate-200 dark:border-slate-800 max-w-lg w-full p-6 space-y-4 shadow-2xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <div>
                <h3 className="font-bold text-base text-slate-900 dark:text-white">Edit Appointment</h3>
                <p className="text-xs text-blue-600 font-medium">Update patient details, room, doctor, or reschedule visit</p>
              </div>
              <button
                type="button"
                onClick={() => setEditingAppointment(null)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-1 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleUpdateAppointment} className="space-y-3.5 text-xs">
              {/* Patient Name & Phone */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="font-bold text-slate-700 dark:text-slate-300">Patient Name *</label>
                  <input
                    type="text"
                    required
                    value={editForm.patientName}
                    onChange={e => setEditForm({ ...editForm, patientName: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-white focus:outline-none focus:border-blue-500"
                  />
                </div>

                <div className="space-y-1">
                  <label className="font-bold text-slate-700 dark:text-slate-300">WhatsApp Phone *</label>
                  <input
                    type="text"
                    required
                    value={editForm.patientPhone}
                    onChange={e => setEditForm({ ...editForm, patientPhone: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-white font-mono focus:outline-none focus:border-blue-500"
                  />
                </div>
              </div>

              {/* Service / Procedure Selection */}
              <div className="space-y-1">
                <label className="font-bold text-slate-700 dark:text-slate-300">Service / Treatment *</label>
                <div className="flex flex-wrap gap-1.5 mb-2">
                  {(clinicServices && clinicServices.length > 0
                    ? clinicServices.filter(s => s.isActive).map(s => s.name)
                    : COMMON_SERVICES
                  ).slice(0, 8).map(s => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => {
                        const matched = clinicServices.find(srv => srv.name === s);
                        setEditForm({
                          ...editForm,
                          service: s,
                          durationMinutes: matched?.durationMinutes || editForm.durationMinutes || 30
                        });
                      }}
                      className={`px-2 py-0.5 rounded-md text-[10.5px] font-medium transition cursor-pointer ${
                        editForm.service === s
                          ? 'bg-[#111827] text-white'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-200'
                      }`}
                    >
                      {s}
                    </button>
                  ))}
                </div>
                <input
                  type="text"
                  required
                  placeholder="Or enter custom service..."
                  value={editForm.service}
                  onChange={e => setEditForm({ ...editForm, service: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-white focus:outline-none focus:border-blue-500"
                />
              </div>

              {/* Date, Time & Duration */}
              <div className="grid grid-cols-3 gap-2.5">
                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-700 dark:text-slate-300">Date</label>
                  <input
                    type="date"
                    required
                    value={editForm.date}
                    onChange={e => setEditForm({ ...editForm, date: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-white font-mono text-xs focus:outline-none focus:border-blue-500"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-700 dark:text-slate-300">Time</label>
                  <input
                    type="time"
                    required
                    value={editForm.time}
                    onChange={e => setEditForm({ ...editForm, time: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-white font-mono text-xs focus:outline-none focus:border-blue-500"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-700 dark:text-slate-300">Duration</label>
                  <select
                    value={editForm.durationMinutes}
                    onChange={e => setEditForm({ ...editForm, durationMinutes: Number(e.target.value) })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-white text-xs focus:outline-none focus:border-blue-500"
                  >
                    <option value={15}>15 mins</option>
                    <option value={30}>30 mins</option>
                    <option value={45}>45 mins</option>
                    <option value={60}>60 mins</option>
                    <option value={90}>90 mins</option>
                  </select>
                </div>
              </div>

              {/* Status & Doctor */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-700 dark:text-slate-300">Status</label>
                  <select
                    value={editForm.status}
                    onChange={e => setEditForm({ ...editForm, status: e.target.value as DentalAppointmentStatus })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-white text-xs focus:outline-none focus:border-blue-500"
                  >
                    <option value="pending">Booked (Pending)</option>
                    <option value="checked_in">Checked In (Lobby)</option>
                    <option value="in_process">In Chair (Active Treatment)</option>
                    <option value="completed">Completed</option>
                    <option value="cancelled">Cancelled</option>
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-700 dark:text-slate-300">Attending Doctor</label>
                  <select
                    value={editForm.doctorId}
                    onChange={e => {
                      const id = e.target.value;
                      const name = id === 'doc_manoj' ? 'Dr. Manoj' : id === 'doc_priya' ? 'Dr. Priya' : 'Dr. Suresh';
                      setEditForm({ ...editForm, doctorId: id, doctorName: name });
                    }}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-white text-xs focus:outline-none focus:border-blue-500"
                  >
                    <option value="doc_manoj">Dr. Manoj (Oral Surgery / RCT)</option>
                    <option value="doc_priya">Dr. Priya (Prosthodontics / Hygiene)</option>
                    <option value="doc_suresh">Dr. Suresh (Orthodontics / Aligners)</option>
                  </select>
                </div>
              </div>

              {/* Operatory Rooms Selection - Shows 3 rooms, hides filled rooms */}
              <div className="space-y-2 pt-1">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                    <Building className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                    <span>Operatory Room</span>
                  </label>
                  <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    {availableOperatoryRoomsForEdit.length} of 3 rooms available
                  </span>
                </div>

                {availableOperatoryRoomsForEdit.length > 0 ? (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    {OPERATORY_CHAIRS.map(room => {
                      const isAvailable = availableOperatoryRoomsForEdit.some(r => r.id === room.id);
                      const isSelected = editForm.chairId === room.id;

                      if (!isAvailable && !isSelected) return null;

                      return (
                        <button
                          key={room.id}
                          type="button"
                          onClick={() => setEditForm({
                            ...editForm,
                            chairId: room.id,
                            doctorId: room.doctorId,
                            doctorName: room.doctor
                          })}
                          className={`p-3 rounded-2xl border text-left transition cursor-pointer relative ${
                            isSelected
                              ? 'border-blue-600 bg-blue-50/70 dark:bg-blue-950/40 shadow-xs ring-1 ring-blue-500'
                              : 'border-slate-200 dark:border-slate-700/80 bg-slate-50/40 dark:bg-slate-900/20 hover:border-slate-300'
                          }`}
                        >
                          <div className="flex items-center justify-between">
                            <span className="font-bold text-xs text-slate-900 dark:text-white">
                              {room.name}
                            </span>
                            <span className="w-2 h-2 rounded-full bg-emerald-500" />
                          </div>
                          <div className="mt-1">
                            <div className="text-[10px] text-slate-400">
                              {room.specialty}
                            </div>
                            <div className="text-[10.5px] font-semibold text-slate-700 dark:text-slate-300 truncate mt-0.5">
                              {room.doctor}
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <div className="p-3 rounded-xl border border-rose-200 dark:border-rose-900/60 bg-rose-50/60 dark:bg-rose-950/20 text-rose-700 dark:text-rose-300 text-xs flex items-center gap-2">
                    <XCircle className="w-4 h-4 shrink-0 text-rose-500" />
                    <span>All 3 operatory rooms are occupied at this time ({editForm.time}). Please select another time or date.</span>
                  </div>
                )}
              </div>

              {/* Notes */}
              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-700 dark:text-slate-300">Notes / Clinical Instructions</label>
                <textarea
                  rows={2}
                  value={editForm.notes}
                  onChange={e => setEditForm({ ...editForm, notes: e.target.value })}
                  placeholder="Patient requests local anesthesia, allergies, etc."
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-white text-xs focus:outline-none focus:border-blue-500"
                />
              </div>

              {/* Buttons: Delete on left, Cancel + Save on right */}
              <div className="flex items-center justify-between gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => {
                    const toDelete = editingAppointment;
                    setEditingAppointment(null);
                    handleDeleteAppointment(toDelete);
                  }}
                  className="px-3 py-2 rounded-xl text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-xs font-bold transition cursor-pointer flex items-center gap-1.5"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Delete</span>
                </button>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setEditingAppointment(null)}
                    className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-600 font-semibold cursor-pointer text-xs"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isSubmittingEdit || availableOperatoryRoomsForEdit.length === 0}
                    className="px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold transition shadow-xs cursor-pointer flex items-center gap-1.5 text-xs disabled:opacity-40 disabled:cursor-not-allowed"
                  >
                    {isSubmittingEdit ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Edit2 className="w-3.5 h-3.5" />}
                    <span>{isSubmittingEdit ? 'Saving...' : 'Save Changes'}</span>
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── ASSIGN SLOT MODAL (Inbound WhatsApp / External Slot Request) ── */}
      {assigningSlotAppointment && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in">
          <div className="bg-white dark:bg-[#0f172a] rounded-3xl border border-slate-200 dark:border-slate-800 max-w-lg w-full p-6 space-y-4 shadow-2xl max-h-[90vh] overflow-y-auto">
            {/* Header */}
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <div>
                <h3 className="font-bold text-base text-slate-900 dark:text-white flex items-center gap-2">
                  <Clock className="w-4 h-4 text-teal-600" />
                  <span>Assign Slot & Confirm Booking</span>
                </h3>
                <p className="text-xs text-teal-600 font-medium">Allot exact timing & room for inbound request</p>
              </div>
              <button
                type="button"
                onClick={() => setAssigningSlotAppointment(null)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-1 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Patient & Request Banner */}
            <div className="p-3.5 rounded-2xl bg-teal-50/70 dark:bg-teal-950/40 border border-teal-200/80 dark:border-teal-800/80 space-y-2">
              <div className="flex items-center justify-between">
                <div>
                  <div className="font-bold text-slate-900 dark:text-white text-sm">
                    {assigningSlotAppointment.patientName}
                  </div>
                  <div className="text-xs text-slate-500 font-mono flex items-center gap-1.5 mt-0.5">
                    <Phone className="w-3 h-3 text-slate-400" />
                    <span>{assigningSlotAppointment.patientPhone}</span>
                    {assigningSlotAppointment.source && (
                      <span className="ml-1.5 px-2 py-0.5 rounded-md bg-white/80 dark:bg-slate-900/80 text-[10px] uppercase font-bold text-teal-700 dark:text-teal-300 border border-teal-200 dark:border-teal-800">
                        Via {assigningSlotAppointment.source}
                      </span>
                    )}
                  </div>
                </div>
                <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-amber-100 dark:bg-amber-900/60 text-amber-800 dark:text-amber-200 border border-amber-300 dark:border-amber-700">
                  {assigningSlotAppointment.preferredSlot 
                    ? `${assigningSlotAppointment.preferredSlot.charAt(0).toUpperCase() + assigningSlotAppointment.preferredSlot.slice(1)} Slot`
                    : 'Slot Request'}
                </span>
              </div>

              <div className="text-xs text-slate-700 dark:text-slate-300 pt-1 border-t border-teal-200/50 dark:border-teal-900/50 flex items-center justify-between">
                <span className="font-medium text-slate-500 dark:text-slate-400">Treatment:</span>
                <span className="font-semibold">{assigningSlotAppointment.reasonForVisit || 'General Consultation'}</span>
              </div>
            </div>

            {/* Quick Slot Suggestions */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                  Recommended Timings ({assigningSlotAppointment.preferredSlot || 'Preferred'})
                </label>
                <span className="text-[10px] text-slate-400">Click to fill</span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {getSuggestedSlotChips(assigningSlotAppointment.preferredSlot).map(slotTime => (
                  <button
                    key={slotTime}
                    type="button"
                    onClick={() => setAssignSlotForm({ ...assignSlotForm, time: slotTime })}
                    className={`px-2.5 py-1 rounded-lg text-xs font-mono font-semibold transition cursor-pointer border ${
                      assignSlotForm.time === slotTime
                        ? 'bg-teal-600 text-white border-teal-600 shadow-2xs'
                        : 'bg-slate-50 dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    {slotTime}
                  </button>
                ))}
              </div>
            </div>

            <form onSubmit={handleAssignSlotSubmit} className="space-y-3.5 text-xs">
              {/* Date, Time & Duration */}
              <div className="grid grid-cols-3 gap-2.5">
                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-700 dark:text-slate-300">Date</label>
                  <input
                    type="date"
                    required
                    value={assignSlotForm.date}
                    onChange={e => setAssignSlotForm({ ...assignSlotForm, date: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-white font-mono text-xs focus:outline-none focus:border-teal-500"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-700 dark:text-slate-300">Exact Time</label>
                  <input
                    type="time"
                    required
                    value={assignSlotForm.time}
                    onChange={e => setAssignSlotForm({ ...assignSlotForm, time: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-white font-mono text-xs focus:outline-none focus:border-teal-500"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-700 dark:text-slate-300">Duration</label>
                  <select
                    value={assignSlotForm.durationMinutes}
                    onChange={e => setAssignSlotForm({ ...assignSlotForm, durationMinutes: Number(e.target.value) })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-white text-xs focus:outline-none focus:border-teal-500"
                  >
                    <option value={15}>15 mins</option>
                    <option value={30}>30 mins</option>
                    <option value={45}>45 mins</option>
                    <option value={60}>60 mins</option>
                  </select>
                </div>
              </div>

              {/* Doctor Selection */}
              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-700 dark:text-slate-300">Attending Doctor</label>
                <select
                  value={assignSlotForm.doctorId}
                  onChange={e => {
                    const id = e.target.value;
                    const name = id === 'doc_manoj' ? 'Dr. Manoj' : id === 'doc_priya' ? 'Dr. Priya' : 'Dr. Suresh';
                    setAssignSlotForm({ ...assignSlotForm, doctorId: id, doctorName: name });
                  }}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-white text-xs focus:outline-none focus:border-teal-500"
                >
                  <option value="doc_manoj">Dr. Manoj (Oral Surgery / RCT)</option>
                  <option value="doc_priya">Dr. Priya (Prosthodontics / Hygiene)</option>
                  <option value="doc_suresh">Dr. Suresh (Orthodontics / Aligners)</option>
                </select>
              </div>

              {/* Operatory Room Selection */}
              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-700 dark:text-slate-300">Operatory Room</label>
                <div className="grid grid-cols-3 gap-2">
                  {OPERATORY_CHAIRS.map(room => {
                    const isSelected = assignSlotForm.chairId === room.id;
                    return (
                      <button
                        key={room.id}
                        type="button"
                        onClick={() => setAssignSlotForm({
                          ...assignSlotForm,
                          chairId: room.id,
                          doctorId: room.doctorId,
                          doctorName: room.doctor
                        })}
                        className={`p-2.5 rounded-xl border text-left transition cursor-pointer ${
                          isSelected
                            ? 'border-teal-600 bg-teal-50/80 dark:bg-teal-950/40 ring-1 ring-teal-600 shadow-2xs'
                            : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-slate-300'
                        }`}
                      >
                        <div className="font-bold text-xs text-slate-900 dark:text-white">{room.name}</div>
                        <div className="text-[10px] text-slate-400 truncate mt-0.5">{room.doctor}</div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Send WhatsApp Confirmation Toggle */}
              <label className="flex items-center gap-2.5 p-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={assignSlotForm.sendWhatsAppConfirmation}
                  onChange={e => setAssignSlotForm({ ...assignSlotForm, sendWhatsAppConfirmation: e.target.checked })}
                  className="w-4 h-4 rounded text-teal-600 focus:ring-teal-500"
                />
                <div className="min-w-0">
                  <span className="font-semibold text-slate-900 dark:text-white text-xs block">
                    Send instant WhatsApp confirmation
                  </span>
                  <span className="text-[11px] text-slate-400 block">
                    Dispatches confirmed slot details & directions to {assigningSlotAppointment.patientPhone}
                  </span>
                </div>
              </label>

              {/* Action Buttons */}
              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setAssigningSlotAppointment(null)}
                  className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-600 font-semibold cursor-pointer text-xs"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingAssignSlot}
                  className="px-5 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-bold transition shadow-xs cursor-pointer flex items-center gap-1.5 text-xs disabled:opacity-40"
                >
                  {isSubmittingAssignSlot ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
                  <span>{isSubmittingAssignSlot ? 'Assigning...' : 'Assign Slot & Confirm Booking'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── COMPLETE DENTAL VISIT MODAL (Mobile-Optimized Clean Design) ── */}
      {completingAppointment && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 animate-in fade-in">
          <div className="bg-white dark:bg-[#0f172a] rounded-2xl border border-slate-200 dark:border-slate-800 max-w-md w-full max-h-[90vh] sm:max-h-[85vh] flex flex-col shadow-2xl overflow-hidden">
            {/* Header with integrated patient & doctor info */}
            <div className="px-4 py-3 border-b border-slate-100 dark:border-slate-800 shrink-0 flex items-center justify-between bg-white dark:bg-[#0f172a]">
              <div className="min-w-0 pr-2">
                <div className="flex items-center gap-1.5">
                  <FileText className="w-4 h-4 text-emerald-600 shrink-0" />
                  <h3 className="font-bold text-sm text-slate-900 dark:text-white truncate">
                    {completingAppointment.patientName}
                  </h3>
                  <span className="text-[10.5px] text-slate-400 font-mono shrink-0">
                    • {completingAppointment.patientPhone}
                  </span>
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                  <span>{completingAppointment.doctorName || 'Dr. Manoj'}</span>
                  <span className="mx-1.5 text-slate-300 dark:text-slate-600">|</span>
                  <span className="text-teal-600 dark:text-teal-400 font-medium">
                    {completingAppointment.reasonForVisit || 'General Consultation'}
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setCompletingAppointment(null)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Scrollable Modal Body */}
            <div className="p-3.5 overflow-y-auto space-y-3 flex-1">
              {/* Selectable Post-Visit Options (Grouped List without clutter) */}
              <div className="space-y-1.5">
                <label className="text-[11px] font-bold text-slate-700 dark:text-slate-300 block">
                  Select Completion Action:
                </label>

                <div className="rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden divide-y divide-slate-100 dark:divide-slate-800 bg-white dark:bg-[#0f172a]">
                  {/* Option 1: Send Review Request & Thank You */}
                  <div
                    onClick={() => {
                      setCompletionOption('review_and_thank_you');
                      const doc = completingAppointment.doctorName || 'Dr. Manoj';
                      const docLabel = doc.startsWith('Dr.') ? doc : `Dr. ${doc}`;
                      setCustomCompletionMessage(
                        `Dear ${completingAppointment.patientName}, thank you for visiting our dental clinic today! ${docLabel} was pleased to care for you. If you had a comfortable visit, we would deeply appreciate your 5-star review: https://g.page/r/dental-review?tharo. Keep smiling!`
                      );
                    }}
                    className={`p-2.5 flex items-center justify-between transition cursor-pointer select-none ${
                      completionOption === 'review_and_thank_you'
                        ? 'bg-emerald-50/80 dark:bg-emerald-950/40 text-emerald-950 dark:text-emerald-100'
                        : 'hover:bg-slate-50 dark:hover:bg-slate-800/50 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0 pr-1">
                      <div
                        className={`w-4 h-4 rounded-full border flex items-center justify-center shrink-0 ${
                          completionOption === 'review_and_thank_you'
                            ? 'border-emerald-600 bg-emerald-600 text-white'
                            : 'border-slate-300 dark:border-slate-600'
                        }`}
                      >
                        {completionOption === 'review_and_thank_you' && (
                          <span className="w-1.5 h-1.5 rounded-full bg-white" />
                        )}
                      </div>
                      <div className="flex items-center gap-1.5 min-w-0">
                        <Star className="w-3.5 h-3.5 fill-amber-500 text-amber-500 shrink-0" />
                        <span className="text-xs font-semibold truncate">
                          Review Request & Thank You
                        </span>
                      </div>
                    </div>
                    <span className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-amber-100 text-amber-800 dark:bg-amber-900/50 dark:text-amber-300 border border-amber-200 dark:border-amber-700 shrink-0">
                      Recommended
                    </span>
                  </div>

                  {/* Option 2: Schedule Follow-up Appointment */}
                  <div
                    onClick={() => {
                      setCompletionOption('schedule_followup');
                      updateFollowUpMessage(completingAppointment, followUpDate, followUpTime, followUpReason);
                    }}
                    className={`p-2.5 flex items-center justify-between transition cursor-pointer select-none ${
                      completionOption === 'schedule_followup'
                        ? 'bg-teal-50/80 dark:bg-teal-950/40 text-teal-950 dark:text-teal-100'
                        : 'hover:bg-slate-50 dark:hover:bg-slate-800/50 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0 pr-1">
                      <div
                        className={`w-4 h-4 rounded-full border flex items-center justify-center shrink-0 ${
                          completionOption === 'schedule_followup'
                            ? 'border-teal-600 bg-teal-600 text-white'
                            : 'border-slate-300 dark:border-slate-600'
                        }`}
                      >
                        {completionOption === 'schedule_followup' && (
                          <span className="w-1.5 h-1.5 rounded-full bg-white" />
                        )}
                      </div>
                      <div className="flex items-center gap-1.5 min-w-0">
                        <CalendarDays className="w-3.5 h-3.5 text-teal-600 shrink-0" />
                        <span className="text-xs font-semibold truncate">
                          Schedule Follow-Up Visit
                        </span>
                      </div>
                    </div>
                    <span className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-teal-100 text-teal-800 dark:bg-teal-900/50 dark:text-teal-300 border border-teal-200 dark:border-teal-700 shrink-0">
                      1M / 3M / 6M
                    </span>
                  </div>

                  {/* Option 3: Send Thank You Only */}
                  <div
                    onClick={() => {
                      setCompletionOption('thank_you_only');
                      const doc = completingAppointment.doctorName || 'Dr. Manoj';
                      const docLabel = doc.startsWith('Dr.') ? doc : `Dr. ${doc}`;
                      setCustomCompletionMessage(
                        `Dear ${completingAppointment.patientName}, thank you for choosing our clinic today! Please follow any post-treatment care instructions given by ${docLabel}. Feel free to message us here if you have any questions or sensitivity. Have a great day!`
                      );
                    }}
                    className={`p-2.5 flex items-center justify-between transition cursor-pointer select-none ${
                      completionOption === 'thank_you_only'
                        ? 'bg-emerald-50/80 dark:bg-emerald-950/40 text-emerald-950 dark:text-emerald-100'
                        : 'hover:bg-slate-50 dark:hover:bg-slate-800/50 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0 pr-1">
                      <div
                        className={`w-4 h-4 rounded-full border flex items-center justify-center shrink-0 ${
                          completionOption === 'thank_you_only'
                            ? 'border-emerald-600 bg-emerald-600 text-white'
                            : 'border-slate-300 dark:border-slate-600'
                        }`}
                      >
                        {completionOption === 'thank_you_only' && (
                          <span className="w-1.5 h-1.5 rounded-full bg-white" />
                        )}
                      </div>
                      <div className="flex items-center gap-1.5 min-w-0">
                        <MessageCircle className="w-3.5 h-3.5 text-teal-600 shrink-0" />
                        <span className="text-xs font-semibold truncate">
                          Send Thank You Only
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Option 4: Complete Only (No Message) */}
                  <div
                    onClick={() => setCompletionOption('complete_only')}
                    className={`p-2.5 flex items-center justify-between transition cursor-pointer select-none ${
                      completionOption === 'complete_only'
                        ? 'bg-emerald-50/80 dark:bg-emerald-950/40 text-emerald-950 dark:text-emerald-100'
                        : 'hover:bg-slate-50 dark:hover:bg-slate-800/50 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0 pr-1">
                      <div
                        className={`w-4 h-4 rounded-full border flex items-center justify-center shrink-0 ${
                          completionOption === 'complete_only'
                            ? 'border-emerald-600 bg-emerald-600 text-white'
                            : 'border-slate-300 dark:border-slate-600'
                        }`}
                      >
                        {completionOption === 'complete_only' && (
                          <span className="w-1.5 h-1.5 rounded-full bg-white" />
                        )}
                      </div>
                      <div className="flex items-center gap-1.5 min-w-0">
                        <CheckCircle2 className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        <span className="text-xs font-semibold truncate">
                          Complete Only (No Message)
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Follow-up Scheduler Configuration Card (Clean & Responsive) */}
              {completionOption === 'schedule_followup' && (
                <div className="p-2.5 rounded-xl bg-teal-50/70 dark:bg-teal-950/40 border border-teal-200 dark:border-teal-800/80 space-y-2 animate-in fade-in">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold text-teal-950 dark:text-teal-200 flex items-center gap-1.5">
                      <CalendarDays className="w-3 h-3 text-teal-600" />
                      <span>Select Follow-Up Window</span>
                    </span>
                    <span className="text-[9.5px] font-mono font-bold text-teal-700 dark:text-teal-300 bg-teal-100 dark:bg-teal-900/60 px-2 py-0.5 rounded-md">
                      Date: {followUpDate}
                    </span>
                  </div>

                  {/* Quick Presets: 1 Month, 3 Month, 6 Month */}
                  <div className="grid grid-cols-3 gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleSelectFollowUpPreset('1m')}
                      className={`py-1 px-2 rounded-lg text-xs font-bold border transition cursor-pointer text-center ${
                        followUpPreset === '1m'
                          ? 'bg-teal-600 text-white border-teal-600 shadow-2xs'
                          : 'bg-white dark:bg-[#0f172a] text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-teal-300'
                      }`}
                    >
                      1 Month
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSelectFollowUpPreset('3m')}
                      className={`py-1 px-2 rounded-lg text-xs font-bold border transition cursor-pointer text-center ${
                        followUpPreset === '3m'
                          ? 'bg-teal-600 text-white border-teal-600 shadow-2xs'
                          : 'bg-white dark:bg-[#0f172a] text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-teal-300'
                      }`}
                    >
                      3 Months
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSelectFollowUpPreset('6m')}
                      className={`py-1 px-2 rounded-lg text-xs font-bold border transition cursor-pointer text-center ${
                        followUpPreset === '6m'
                          ? 'bg-teal-600 text-white border-teal-600 shadow-2xs'
                          : 'bg-white dark:bg-[#0f172a] text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-teal-300'
                      }`}
                    >
                      6 Months
                    </button>
                  </div>

                  {/* Follow-up Date, Time, and Service Form */}
                  <div className="grid grid-cols-2 gap-2 pt-0.5">
                    <div>
                      <label className="text-[10px] font-semibold text-slate-700 dark:text-slate-300 block mb-0.5">
                        Follow-up Date
                      </label>
                      <input
                        type="date"
                        value={followUpDate}
                        onChange={e => handleCustomFollowUpDateChange(e.target.value)}
                        className="w-full px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0f172a] text-slate-900 dark:text-white text-xs font-mono focus:outline-none focus:border-teal-500"
                      />
                    </div>

                    <div>
                      <label className="text-[10px] font-semibold text-slate-700 dark:text-slate-300 block mb-0.5">
                        Preferred Time
                      </label>
                      <input
                        type="time"
                        value={followUpTime}
                        onChange={e => handleFollowUpTimeChange(e.target.value)}
                        className="w-full px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0f172a] text-slate-900 dark:text-white text-xs font-mono focus:outline-none focus:border-teal-500"
                      />
                    </div>

                    <div className="col-span-2">
                      <label className="text-[10px] font-semibold text-slate-700 dark:text-slate-300 block mb-0.5">
                        Reason / Procedure
                      </label>
                      <select
                        value={isCustomReason ? '__custom__' : followUpReason}
                        onChange={e => {
                          const val = e.target.value;
                          if (val === '__custom__') {
                            setIsCustomReason(true);
                            handleFollowUpReasonChange('');
                          } else {
                            setIsCustomReason(false);
                            handleFollowUpReasonChange(val);
                          }
                        }}
                        className="w-full px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0f172a] text-slate-900 dark:text-white text-xs focus:outline-none focus:border-teal-500 cursor-pointer"
                      >
                        {completingAppointment.reasonForVisit && (
                          <option value={`Follow-up: ${completingAppointment.reasonForVisit}`}>
                            Follow-up: {completingAppointment.reasonForVisit}
                          </option>
                        )}
                        {DENTAL_FOLLOWUP_REASONS.filter(
                          r => r !== `Follow-up: ${completingAppointment.reasonForVisit}`
                        ).map(reason => (
                          <option key={reason} value={reason}>
                            {reason}
                          </option>
                        ))}
                        <option value="__custom__">Other (Enter custom reason...)</option>
                      </select>

                      {isCustomReason && (
                        <input
                          type="text"
                          value={followUpReason}
                          onChange={e => handleFollowUpReasonChange(e.target.value)}
                          placeholder="Type custom follow-up procedure..."
                          className="w-full mt-1.5 px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0f172a] text-slate-900 dark:text-white text-xs focus:outline-none focus:border-teal-500 animate-in fade-in"
                          autoFocus
                        />
                      )}
                    </div>
                  </div>
                </div>
              )}

              {/* Message Preview & Customization (for Options 1, 2, and 3) */}
              {completionOption !== 'complete_only' && (
                <div className="space-y-1">
                  <div className="flex items-center justify-between">
                    <label className="text-[11px] font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                      <MessageCircle className="w-3 h-3 text-emerald-600" />
                      <span>WhatsApp Message Preview</span>
                    </label>
                    <span className="text-[9.5px] text-slate-400">Editable</span>
                  </div>
                  <textarea
                    rows={2}
                    value={customCompletionMessage}
                    onChange={e => setCustomCompletionMessage(e.target.value)}
                    className="w-full px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-white text-xs focus:outline-none focus:border-emerald-500 leading-relaxed font-sans resize-none"
                  />
                </div>
              )}
            </div>

            {/* Action Buttons (Fixed Footer with Mobile Safe Area) */}
            <form onSubmit={handleCompleteVisitSubmit} className="p-3 pb-6 sm:pb-3 border-t border-slate-100 dark:border-slate-800 shrink-0 bg-slate-50/80 dark:bg-slate-900/80 flex items-center gap-2">
              <button
                type="button"
                onClick={() => setCompletingAppointment(null)}
                className="w-1/3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-400 font-semibold cursor-pointer text-xs transition text-center"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSubmittingCompletion}
                className="w-2/3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold transition shadow-xs cursor-pointer flex items-center justify-center gap-1.5 text-xs disabled:opacity-40 text-center"
              >
                {isSubmittingCompletion ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
                <span>
                  {isSubmittingCompletion
                    ? 'Processing...'
                    : completionOption === 'schedule_followup'
                    ? 'Confirm & Schedule'
                    : 'Confirm & Complete'}
                </span>
              </button>
            </form>
          </div>
        </div>
      )}

      {/* ── BATCH DELETE APPOINTMENTS CONFIRMATION MODAL ── */}
      {isBatchDeleteModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in">
          <div className="bg-white dark:bg-[#0f172a] rounded-3xl border border-slate-200 dark:border-slate-800 max-w-md w-full p-6 space-y-4 shadow-2xl">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-rose-100 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
                <Trash2 className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-bold text-base text-slate-900 dark:text-white">
                  Delete {selectedApptIds.length} Appointment{selectedApptIds.length > 1 ? 's' : ''}?
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  This action permanently removes the selected records and cancels pending reminders.
                </p>
              </div>
            </div>

            <div className="p-3 bg-slate-50 dark:bg-slate-900/60 rounded-xl border border-slate-200/80 dark:border-slate-800 text-xs space-y-1.5 max-h-40 overflow-y-auto">
              {filteredAppointments
                .filter(a => selectedApptIds.includes(a._id))
                .slice(0, 5)
                .map(a => (
                  <div key={a._id} className="flex items-center justify-between text-slate-700 dark:text-slate-300">
                    <span className="font-medium truncate">{a.patientName}</span>
                    <span className="text-[11px] text-slate-400 font-mono shrink-0 ml-2">
                      {formatDateDisplay(a.scheduledTime)}
                    </span>
                  </div>
                ))}
              {selectedApptIds.length > 5 && (
                <div className="text-[11px] text-slate-400 text-center pt-1 italic">
                  + {selectedApptIds.length - 5} more appointment{selectedApptIds.length - 5 > 1 ? 's' : ''}
                </div>
              )}
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setIsBatchDeleteModalOpen(false)}
                disabled={isSubmittingBatchDelete}
                className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 font-semibold cursor-pointer text-xs"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleBatchDeleteSubmit}
                disabled={isSubmittingBatchDelete}
                className="px-5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold transition shadow-xs cursor-pointer flex items-center gap-1.5 text-xs disabled:opacity-40"
              >
                {isSubmittingBatchDelete ? (
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Trash2 className="w-3.5 h-3.5" />
                )}
                <span>{isSubmittingBatchDelete ? 'Deleting...' : `Delete ${selectedApptIds.length} Appointments`}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Floating Toast Notification */}
      {toastMessage && (
        <div className="fixed bottom-6 right-6 z-50 animate-in fade-in slide-in-from-bottom-2 duration-200">
          <div className="bg-[#111827] dark:bg-white text-white dark:text-slate-900 px-4 py-2.5 rounded-2xl shadow-xl flex items-center gap-2 text-xs font-semibold border border-slate-700 dark:border-slate-200">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 dark:text-emerald-600 shrink-0" />
            <span>{toastMessage}</span>
          </div>
        </div>
      )}
    </div>
  );
};

export default AppointmentsSplitView;
