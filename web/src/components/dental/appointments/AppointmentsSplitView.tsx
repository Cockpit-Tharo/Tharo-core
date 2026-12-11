'use client';

import React, { useState, useMemo, useEffect, useCallback, useRef } from 'react';
import { createPortal } from 'react-dom';
import { MotionConfig, motion, AnimatePresence } from 'framer-motion';
import { TahoeSwitch } from '@/components/shared/TahoeSwitch';
import {
  DentalAppointment,
  DentalAppointmentStatus,
  DentalService,
  DentalClinicRecall,
  DentalChair,
  DentalHoliday,
  PosPrefillPayload
} from '@/types/dental';
import { useBranch } from '@/context/BranchContext';
import { apiClient } from '@/lib/api';
import { formatPatientPhone } from '@/lib/dentalMasking';
import {
  HOUR_ROW_HEIGHT_PX,
  computeSmartSlotDuration,
  formatMinutesToHHMM,
  formatTimeRangeFromIso,
  parseLocalTimeMinutes,
  toLocalIsoDate
} from '@/lib/scheduleGrid';
import {
  CalendarMonthGrid,
  CalendarProportionalColumn,
  CalendarTimeAxis,
  DurationPresetPicker,
  QuarterHourIntervalPicker,
  SubHourScheduleControls
} from '@/components/shared/calendar/CalendarGridPrimitives';
import { ChairsHolidaysModal } from './ChairsHolidaysModal';
import {
  SHEET_SPRING,
  POPOVER_SPRING,
  DENTAL_INPUT_CLASS,
  DENTAL_CHECKBOX_CLASS,
  DENTAL_ROW_CTA_CLASS,
  downloadCsvFile,
  useEscapeKey
} from '@/components/dental/shared/DentalMotionAndUI';
import { DentalSelect } from '@/components/dental/shared/DentalSelect';
import { DentalDatePicker } from '@/components/dental/shared/DentalDatePicker';
import { DentalSplitInspector } from '@/components/dental/shared/DentalInspectorContext';
import {
  DentalActionMenu,
  DentalActionMenuItem
} from '@/components/dental/shared/DentalActionPopover';
import { DentalSegmentedControl } from '@/components/dental/shared/DentalSegmentedControl';
import { DentalConfirmDialog } from '@/components/dental/shared/DentalConfirmPopover';
import { DentalPagedForm, DentalPagedFormBlock } from '@/components/dental/shared/DentalPagedForm';
import {
  DentalAdaptiveFilterDrawer,
  DentalFilterDisclosureSection,
  DentalFiltersToggleButton,
  DentalListPagination,
  DentalToolbarBar,
  DentalToolbarOverflowMenu,
  DentalToolbarSearch,
  DentalViewMode,
  paginateDentalItems,
  useDentalDynamicPageSize,
  useDentalFilterController
} from '@/components/dental/shared/DentalToolbarPrimitives';
import {
  Table as TableIcon,
  Calendar as CalendarIcon,
  CalendarDays,
  Clock,
  RefreshCw,
  Plus,
  CheckCircle2,
  Circle,
  FileText,
  XCircle,
  ChevronLeft,
  ChevronRight,
  MessageCircle,
  X,
  Phone,
  Building,
  Layers,
  Edit2,
  Trash2,
  Star,
  Send,
  Copy,
  BellRing,
  Play,
  AlertCircle,
  Armchair,
  CalendarOff,
  CreditCard,
  Pill,
  Download,
  LayoutGrid,
  PanelLeftClose
} from 'lucide-react';

interface AppointmentsViewProps {
  appointments: DentalAppointment[];
  services?: DentalService[];
  clinicSlug?: string;
  onRefresh: () => void;
  onUpdateStatus: (
    id: string,
    status: DentalAppointmentStatus,
    completionAction?:
      | 'review_and_thank_you'
      | 'schedule_followup'
      | 'thank_you_only'
      | 'complete_only',
    customMessage?: string,
    followUpBooking?: {
      date: string;
      time?: string;
      reason?: string;
      doctorId?: string;
      doctorName?: string;
      chairId?: string;
    }
  ) => Promise<void>;
  onSelectPatientChart?: (patient: {
    customerId: string;
    patientName: string;
    patientPhone: string;
    doctorName?: string;
  }) => void;
  onNavigateToPrescriptions?: (patient: {
    customerId: string;
    patientName: string;
    patientPhone: string;
  }) => void;
  onOpenWhatsApp?: (patient: { name: string; phone: string; customerId?: string }) => void;
  onOpenPos?: (payload: PosPrefillPayload) => void;
  loading?: boolean;
  selectedBranch?: string;
  branches?: Array<{ id: string; name: string; address?: string; chairsCount?: number }>;
  onBranchChange?: (branchId: string) => void;
  bookingPrefill?: {
    customerId: string;
    patientName: string;
    patientPhone: string;
    serviceName: string;
    toothNumbers?: number[];
    doctorName?: string;
  } | null;
  onClearBookingPrefill?: () => void;
  maskPatientPii?: boolean;
}

interface StaffDoctorOption {
  id: string;
  name: string;
  specialty: string;
}

interface StaffApiRecord {
  _id?: string;
  id?: string;
  staffId?: string;
  name?: string;
  role?: string;
  specialization?: string;
}

const getErrorMessage = (err: unknown, fallback: string): string =>
  err instanceof Error && err.message ? err.message : fallback;

type ApptInspectorMode = 'details' | 'new_booking' | 'edit' | 'assign_slot' | 'complete_visit' | null;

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

const getStatusPresentation = (appt: DentalAppointment) => {
  const isSlotRequest = appt.status === 'requested' || !appt.slotAssigned;
  if (isSlotRequest) {
    const slotText = appt.preferredSlot
      ? appt.preferredSlot.charAt(0).toUpperCase() + appt.preferredSlot.slice(1)
      : 'Any';
    return {
      label: `Slot Requested (${slotText})`,
      textClass: 'text-amber-600 dark:text-amber-400'
    };
  }
  switch (appt.status) {
    case 'completed':
      return { label: 'Completed', textClass: 'text-emerald-600 dark:text-emerald-400' };
    case 'cancelled':
      return { label: 'Cancelled', textClass: 'text-rose-600 dark:text-rose-400' };
    case 'no_show':
      return { label: 'No Show', textClass: 'text-rose-600 dark:text-rose-400' };
    case 'confirmed':
      return { label: 'Confirmed', textClass: 'text-blue-600 dark:text-blue-400' };
    case 'in_process':
      return { label: 'In Chair', textClass: 'text-amber-600 dark:text-amber-400' };
    case 'checked_in':
      return { label: 'Checked In', textClass: 'text-sky-600 dark:text-sky-400' };
    default:
      return { label: 'Booked', textClass: 'text-slate-600 dark:text-slate-300' };
  }
};

export const AppointmentsSplitView: React.FC<AppointmentsViewProps> = ({
  appointments,
  services = [],
  clinicSlug = 'calicut-dental',
  onRefresh,
  onUpdateStatus,
  onSelectPatientChart,
  onNavigateToPrescriptions,
  onOpenWhatsApp,
  onOpenPos,
  loading = false,
  selectedBranch = 'branch_calicut',
  branches = [],
  bookingPrefill,
  onClearBookingPrefill,
  maskPatientPii = false
}) => {
  const { branches: ctxBranches, staff: ctxStaff } = useBranch();
  const [fetchedServices, setFetchedServices] = useState<DentalService[]>([]);
  const clinicServices = useMemo(
    () => (services && services.length > 0 ? services : fetchedServices),
    [services, fetchedServices]
  );
  const [liveDoctors, setLiveDoctors] = useState<StaffDoctorOption[]>([]);
  const [configuredChairs, setConfiguredChairs] = useState<DentalChair[]>([]);
  const [configuredHolidays, setConfiguredHolidays] = useState<DentalHoliday[]>([]);
  const [branchWeeklyOffs, setBranchWeeklyOffs] = useState<string>('Sunday');
  const [isConfigModalOpen, setIsConfigModalOpen] = useState(false);
  const [configModalTab, setConfigModalTab] = useState<'chairs' | 'holidays'>('chairs');

  const loadScheduleConfig = useCallback(async () => {
    const bId = selectedBranch && selectedBranch !== 'all' ? selectedBranch : 'branch_calicut';
    try {
      const [cRes, hRes] = await Promise.all([
        apiClient<{ chairs: DentalChair[] }>(
          `/api/dental/chairs?branchId=${encodeURIComponent(selectedBranch || 'branch_calicut')}`
        ).catch(() => null),
        apiClient<{
          holidays: DentalHoliday[];
          branchWeeklyOffs?: Array<{ branchId: string; weeklyHolidays?: string }>;
        }>(`/api/dental/holidays?branchId=${encodeURIComponent(bId)}`).catch(() => null)
      ]);
      if (cRes?.chairs) setConfiguredChairs(cRes.chairs);
      if (hRes?.holidays) setConfiguredHolidays(hRes.holidays);
      const bMeta = (hRes?.branchWeeklyOffs || []).find(b => b.branchId === bId);
      if (bMeta?.weeklyHolidays !== undefined) {
        setBranchWeeklyOffs(bMeta.weeklyHolidays);
      }
    } catch {
      // Fallback safely to branch defaults
    }
  }, [selectedBranch]);

  useEffect(() => {
    const rafId = window.requestAnimationFrame(() => {
      void loadScheduleConfig();
    });
    return () => window.cancelAnimationFrame(rafId);
  }, [loadScheduleConfig]);

  useEffect(() => {
    if (services && services.length > 0) return;
    apiClient('/api/dental/services')
      .then(res => {
        if (res?.services && res.services.length > 0) {
          setFetchedServices(res.services);
        }
      })
      .catch(() => {});
  }, [services]);

  useEffect(() => {
    let mounted = true;
    const mapStaffOption = (s: StaffApiRecord): StaffDoctorOption => ({
      id: s._id || s.id || s.staffId || s.name || 'attending_doc',
      name: s.name || 'Attending Dentist',
      specialty: s.specialization || 'General & Clinical Dentistry'
    });
    const loadDoctors = async () => {
      try {
        const q =
          selectedBranch && selectedBranch !== 'all'
            ? `?branchId=${encodeURIComponent(selectedBranch)}`
            : '';
        const res = await apiClient(`/api/dental/staff${q}`);
        const list: StaffApiRecord[] = res?.staff || [];
        const docs: StaffDoctorOption[] = list
          .filter(
            s =>
              !s.role ||
              ['doctor', 'dentist', 'specialist', 'admin'].includes(String(s.role).toLowerCase()) ||
              String(s.name || '').toLowerCase().startsWith('dr')
          )
          .map(mapStaffOption);
        if (mounted && docs.length > 0) {
          setLiveDoctors(docs);
        } else if (mounted && ctxStaff && ctxStaff.length > 0) {
          setLiveDoctors((ctxStaff as StaffApiRecord[]).map(mapStaffOption));
        }
      } catch {
        if (mounted && ctxStaff && ctxStaff.length > 0) {
          setLiveDoctors((ctxStaff as StaffApiRecord[]).map(mapStaffOption));
        }
      }
    };
    void loadDoctors();
    return () => {
      mounted = false;
    };
  }, [selectedBranch, ctxStaff]);

  const dayGridChairs = useMemo(() => {
    const activeConfigured = configuredChairs.filter(c => c.status !== 'inactive');
    if (activeConfigured.length > 0) {
      return activeConfigured.map((c, idx) => {
        const assignedDoc =
          liveDoctors.find(d => d.id === c.assignedDoctorId) ||
          (liveDoctors.length > 0
            ? liveDoctors[idx % liveDoctors.length]
            : { id: 'attending_doc', name: 'Attending Dentist', specialty: 'Clinical Care' });
        return {
          id: c.chairId,
          name: c.name,
          specialty:
            c.status === 'maintenance'
              ? 'Under Maintenance'
              : c.chairType || assignedDoc.specialty,
          doctor: c.assignedDoctorName || assignedDoc.name,
          doctorId: c.assignedDoctorId || assignedDoc.id,
          status: c.status
        };
      });
    }

    const mergedBranches = branches.length > 0 ? branches : ctxBranches;
    const activeBranch = mergedBranches.find(b => b.id === selectedBranch);
    const chairCount = Math.max(activeBranch?.chairsCount || 3, 1);

    return Array.from({ length: chairCount }, (_, idx) => {
      const assignedDoc =
        liveDoctors.length > 0
          ? liveDoctors[idx % liveDoctors.length]
          : { id: 'attending_doc', name: 'Attending Dentist', specialty: 'Clinical Care' };
      return {
        id: `chair_${idx + 1}`,
        name: `Operatory ${idx + 1}`,
        specialty: assignedDoc.specialty,
        doctor: assignedDoc.name,
        doctorId: assignedDoc.id,
        status: 'active' as const
      };
    });
  }, [configuredChairs, branches, ctxBranches, selectedBranch, liveDoctors]);

  const isKnownChair = useCallback(
    (chairId?: string) => Boolean(chairId && dayGridChairs.some(c => c.id === chairId)),
    [dayGridChairs]
  );

  const getChairDisplayName = useCallback(
    (chairId?: string) => {
      const matched = dayGridChairs.find(c => c.id === chairId);
      if (matched) return matched.name;
      if (!chairId) return dayGridChairs[0]?.name || 'Op 1';
      return chairId.replace('_', ' ').replace('chair', 'Op');
    },
    [dayGridChairs]
  );

  const defaultDoctor = useMemo(
    () =>
      liveDoctors[0] || {
        id: 'attending_doc',
        name: 'Attending Dentist',
        specialty: 'Clinical Dentistry'
      },
    [liveDoctors]
  );

  // Main View Mode Toggle: 'table' (default) vs 'calendar' vs 'recalls'
  const [viewMode, setViewMode] = useState<'table' | 'calendar' | 'recalls'>('table');

  // 6-Month Recalls & Clinic Automation Sweeps State
  const [recalls, setRecalls] = useState<DentalClinicRecall[]>([]);
  const [recallsTotalDue, setRecallsTotalDue] = useState(0);
  const [recallsLoading, setRecallsLoading] = useState(false);
  const [sendingRecallId, setSendingRecallId] = useState<string | null>(null);
  const [runningSweeps, setRunningSweeps] = useState(false);
  const [pendingConfirmAction, setPendingConfirmAction] = useState<{
    type: 'cancel' | 'delete';
    appt: DentalAppointment;
    anchorEl?: HTMLElement | null;
    anchorRect?: DOMRect | null;
  } | null>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);
  const [batchDeleteAnchorEl, setBatchDeleteAnchorEl] = useState<HTMLElement | null>(null);

  const loadRecalls = useCallback(async () => {
    setRecallsLoading(true);
    try {
      const q =
        selectedBranch && selectedBranch !== 'all'
          ? `?branchId=${encodeURIComponent(selectedBranch)}`
          : '';
      const res = await apiClient(`/api/dental/recalls${q}`);
      setRecalls(res?.recalls || []);
      setRecallsTotalDue(Number(res?.totalDue || 0));
    } catch {
      setRecalls([]);
    } finally {
      setRecallsLoading(false);
    }
  }, [selectedBranch]);

  useEffect(() => {
    if (viewMode !== 'recalls') return;
    const rafId = window.requestAnimationFrame(() => {
      void loadRecalls();
    });
    return () => window.cancelAnimationFrame(rafId);
  }, [viewMode, loadRecalls]);

  // Calendar Scale: 'day' (default) vs 'week' vs 'month'
  const [calendarScale, setCalendarScale] = useState<'day' | 'week' | 'month'>('day');

  useEffect(() => {
    const rafId = window.requestAnimationFrame(() => {
      try {
        const overrideMode = window.sessionStorage.getItem('tharo_dental_appts_target_tab');
        if (overrideMode === 'recalls' || overrideMode === 'calendar' || overrideMode === 'table') {
          window.sessionStorage.removeItem('tharo_dental_appts_target_tab');
          setViewMode(overrideMode);
        } else {
          const savedMode = localStorage.getItem('tharo_appointments_view_mode');
          if (savedMode === 'calendar' || savedMode === 'table' || savedMode === 'recalls') {
            setViewMode(savedMode);
          }
        }
        const savedScale = localStorage.getItem('tharo_appointments_calendar_scale');
        if (savedScale === 'day' || savedScale === 'week' || savedScale === 'month') {
          setCalendarScale(savedScale);
        }
      } catch {
        // Ignore localStorage access restrictions
      }
    });
    return () => window.cancelAnimationFrame(rafId);
  }, []);

  const handleViewModeChange = (mode: 'table' | 'calendar' | 'recalls') => {
    setViewMode(mode);
    try {
      localStorage.setItem('tharo_appointments_view_mode', mode);
    } catch {}
  };

  // Floating Notification Toast State
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(prev => (prev === msg ? null : prev)), 4500);
  }, []);

  // Reload / Reseed Complete Week Appointments State
  const [isReloadingWeek, setIsReloadingWeek] = useState(false);
  const [reloadBanner, setReloadBanner] = useState<string | null>(null);

  const handleRunSweeps = async () => {
    if (runningSweeps) return;
    setRunningSweeps(true);
    try {
      const res = await apiClient('/api/dental/sweeps/run', {
        method: 'POST',
        body: JSON.stringify({
          branchId: selectedBranch && selectedBranch !== 'all' ? selectedBranch : 'branch_calicut'
        })
      });
      const sum = res?.summary;
      const summaryNote = sum
        ? `Automation sweeps completed (${Object.values(sum).filter(v => typeof v === 'number').length > 0 ? JSON.stringify(sum) : 'all rules checked'})`
        : 'Clinic automation sweeps executed across reminders, recalls, and inventory';
      setReloadBanner(summaryNote);
      setTimeout(() => setReloadBanner(null), 5500);
      if (viewMode === 'recalls') loadRecalls();
      onRefresh();
    } catch (err: unknown) {
      showToast(getErrorMessage(err, 'Could not trigger clinic automation sweeps'));
    } finally {
      setRunningSweeps(false);
    }
  };

  const handleSendRecallMessage = async (customerIds: string[]) => {
    if (customerIds.length === 0) return;
    const key = customerIds.length === 1 ? customerIds[0] : 'bulk';
    setSendingRecallId(key);
    try {
      const res = await apiClient('/api/dental/recalls/send', {
        method: 'POST',
        body: JSON.stringify({ customerIds })
      });
      showToast(
        `Sent 6-month recall reminders to ${res?.sentCount ?? customerIds.length} patient(s)`
      );
      await loadRecalls();
    } catch (err: unknown) {
      showToast(getErrorMessage(err, 'Failed to dispatch recall message'));
    } finally {
      setSendingRecallId(null);
    }
  };

  const handleCalendarScaleChange = (scale: 'day' | 'week' | 'month') => {
    setCalendarScale(scale);
    try {
      localStorage.setItem('tharo_appointments_calendar_scale', scale);
    } catch {}
  };

  // Filters (for Table & Calendar)
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [selectedDateFilter, setSelectedDateFilter] = useState<string>('');
  const [doctorFilter, setDoctorFilter] = useState<string>('all');
  const [tableViewMode, setTableViewMode] = useState<DentalViewMode>('table');
  const [tablePage, setTablePage] = useState<number>(1);
  const [recallsPage, setRecallsPage] = useState<number>(1);
  const [openFilterSections, setOpenFilterSections] = useState({
    date: true,
    status: true,
    doctor: true
  });

  // Mobile UI Customization & Filtering States
  const [mobileCardDensity, setMobileCardDensity] = useState<'detailed' | 'compact'>('detailed');
  const [mobileDayChairFilter, setMobileDayChairFilter] = useState<string>('all');
  const [mobileWeekSelectedDate, setMobileWeekSelectedDate] = useState<string>(
    () => toLocalIsoDate(new Date())
  );
  const [mobileMonthSelectedDate, setMobileMonthSelectedDate] = useState<string>(
    () => toLocalIsoDate(new Date())
  );

  // Calendar Base Date
  const [currentCalendarDate, setCurrentCalendarDate] = useState(() => new Date());

  // Single Unified Right-Side Inspector States
  const [selectedAppointment, setSelectedAppointment] = useState<DentalAppointment | null>(null);
  const [isNewBookingOpen, setIsNewBookingOpen] = useState(false);
  const [bookingSubmitError, setBookingSubmitError] = useState<string | null>(null);
  const [editingAppointment, setEditingAppointment] = useState<DentalAppointment | null>(null);
  const [assigningSlotAppointment, setAssigningSlotAppointment] =
    useState<DentalAppointment | null>(null);
  const [completingAppointment, setCompletingAppointment] = useState<DentalAppointment | null>(null);

  const activeInspectorMode: ApptInspectorMode = completingAppointment
    ? 'complete_visit'
    : assigningSlotAppointment
    ? 'assign_slot'
    : editingAppointment
    ? 'edit'
    : isNewBookingOpen
    ? 'new_booking'
    : selectedAppointment
    ? 'details'
    : null;

  const closeAllInspectors = useCallback(() => {
    setSelectedAppointment(null);
    setIsNewBookingOpen(false);
    setBookingSubmitError(null);
    setEditingAppointment(null);
    setAssigningSlotAppointment(null);
    setCompletingAppointment(null);
  }, []);

  const openDetailsInspector = useCallback((appt: DentalAppointment) => {
    setIsNewBookingOpen(false);
    setEditingAppointment(null);
    setAssigningSlotAppointment(null);
    setCompletingAppointment(null);
    setSelectedAppointment(appt);
  }, []);

  const handleReloadWeekData = async () => {
    if (isReloadingWeek) return;
    setIsReloadingWeek(true);
    setReloadBanner(null);
    try {
      const res = await apiClient('/api/dental/seed-mock?reset=true', { method: 'POST' });
      onRefresh();
      const count = res?.appointmentsCount || 40;
      setReloadBanner(`Complete week schedule reloaded (${count} appointments across Mon-Sun)`);
      setTimeout(() => setReloadBanner(null), 6000);
    } catch (err: unknown) {
      showToast(`Could not reload week appointments: ${getErrorMessage(err, 'Unknown error')}`);
    } finally {
      setIsReloadingWeek(false);
    }
  };

  // Assign Slot State
  const [isSubmittingAssignSlot, setIsSubmittingAssignSlot] = useState(false);
  const [assignSlotForm, setAssignSlotForm] = useState({
    date: toLocalIsoDate(new Date()),
    time: '10:00',
    durationMinutes: 30,
    doctorId: 'attending_doc',
    doctorName: 'Attending Dentist',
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
      const dateStr = toLocalIsoDate(d);
      const slot =
        appt.preferredSlot ||
        (d.getHours() < 12 ? 'morning' : d.getHours() < 17 ? 'afternoon' : 'evening');
      const defaultTime = slot === 'morning' ? '10:00' : slot === 'afternoon' ? '14:00' : '17:30';
      closeAllInspectors();
      setAssignSlotForm({
        date: dateStr,
        time: defaultTime,
        durationMinutes: appt.durationMinutes || 30,
        doctorId: appt.doctorId || defaultDoctor.id,
        doctorName: appt.doctorName || defaultDoctor.name,
        chairId: appt.chairId || dayGridChairs[0]?.id || 'chair_1',
        sendWhatsAppConfirmation: true
      });
      setAssigningSlotAppointment(appt);
    } catch (e) {
      console.error('Error opening assign slot inspector:', e);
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
      showToast(
        `Slot assigned and WhatsApp confirmation sent to ${assigningSlotAppointment.patientName}`
      );
      setAssigningSlotAppointment(null);
      onRefresh();
    } catch (err: unknown) {
      showToast(`Could not assign slot: ${getErrorMessage(err, 'Request failed')}`);
    } finally {
      setIsSubmittingAssignSlot(false);
    }
  };

  // Complete Dental Visit State
  const [completionOption, setCompletionOption] = useState<
    'review_and_thank_you' | 'schedule_followup' | 'thank_you_only' | 'complete_only'
  >('review_and_thank_you');
  const [customCompletionMessage, setCustomCompletionMessage] = useState('');
  const [isSubmittingCompletion, setIsSubmittingCompletion] = useState(false);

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
    return toLocalIsoDate(d);
  };

  const updateFollowUpMessage = (
    appt: DentalAppointment,
    dateStr: string,
    timeStr: string,
    reasonStr: string
  ) => {
    const docName = appt.doctorName || defaultDoctor.name;
    const docLabel = docName.startsWith('Dr.') ? docName : `Dr. ${docName}`;
    let formattedDate = dateStr;
    try {
      const parts = dateStr.split('-');
      if (parts.length === 3) {
        const d = new Date(
          parseInt(parts[0], 10),
          parseInt(parts[1], 10) - 1,
          parseInt(parts[2], 10)
        );
        formattedDate = d.toLocaleDateString('en-IN', {
          weekday: 'short',
          day: 'numeric',
          month: 'short',
          year: 'numeric'
        });
      }
    } catch {}

    setCustomCompletionMessage(
      `Dear ${appt.patientName}, thank you for visiting our dental clinic today! We have scheduled your follow-up visit on ${formattedDate} at ${timeStr} with ${docLabel} for ${reasonStr}. If you need to adjust this date, feel free to reply here. Keep smiling!`
    );
  };

  const handleOpenCompleteVisit = (appt: DentalAppointment) => {
    const docName = appt.doctorName || defaultDoctor.name;
    const docLabel = docName.startsWith('Dr.') ? docName : `Dr. ${docName}`;
    const defaultDate = getPresetDate('1m');
    const defaultReason = appt.reasonForVisit
      ? `Follow-up: ${appt.reasonForVisit}`
      : 'Routine Checkup & Prophylaxis';

    closeAllInspectors();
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
      const followUpPayload =
        isFollowUp && followUpDate
          ? {
              date: followUpDate,
              time: followUpTime,
              reason: followUpReason,
              doctorId: completingAppointment.doctorId,
              doctorName: completingAppointment.doctorName,
              chairId: completingAppointment.chairId
            }
          : undefined;

      await onUpdateStatus(
        completingAppointment._id,
        'completed',
        completionOption,
        completionOption !== 'complete_only' ? customCompletionMessage : undefined,
        followUpPayload
      );

      const successText =
        completionOption === 'review_and_thank_you'
          ? `Visit completed and WhatsApp review request sent to ${completingAppointment.patientName}`
          : completionOption === 'schedule_followup'
          ? `Visit completed and follow-up scheduled for ${completingAppointment.patientName} on ${followUpDate}`
          : completionOption === 'thank_you_only'
          ? `Visit completed and WhatsApp thank you sent to ${completingAppointment.patientName}`
          : `Visit marked as completed for ${completingAppointment.patientName}`;

      showToast(successText);
      setCompletingAppointment(null);
      onRefresh();
    } catch (err: unknown) {
      showToast(`Could not complete visit: ${getErrorMessage(err, 'Request failed')}`);
    } finally {
      setIsSubmittingCompletion(false);
    }
  };

  // Confirm Booking / Check In Actions
  const handleConfirmBooking = async (appt: DentalAppointment) => {
    try {
      await onUpdateStatus(appt._id, 'confirmed');
      showToast(`Booking confirmed and WhatsApp notification sent to ${appt.patientName}`);
    } catch (err: unknown) {
      showToast(`Could not confirm booking: ${getErrorMessage(err, 'Request failed')}`);
    }
  };

  const handleCheckInAppointment = async (appt: DentalAppointment) => {
    try {
      await onUpdateStatus(appt._id, 'checked_in');
      showToast(`${appt.patientName} checked in`);
    } catch (err: unknown) {
      showToast(`Could not check in patient: ${getErrorMessage(err, 'Request failed')}`);
    }
  };

  // Cancel / Delete Confirmation
  const handleCancelAppointment = (
    appt: DentalAppointment,
    e?: React.MouseEvent<HTMLElement>
  ) => {
    const clicked = e?.currentTarget ?? null;
    const anchorRect = clicked ? clicked.getBoundingClientRect() : null;
    closeAllInspectors();
    setPendingConfirmAction({ type: 'cancel', appt, anchorEl: clicked, anchorRect });
  };

  const handleDeleteAppointment = (
    appt: DentalAppointment,
    e?: React.MouseEvent<HTMLElement>
  ) => {
    const clicked = e?.currentTarget ?? null;
    const anchorRect = clicked ? clicked.getBoundingClientRect() : null;
    closeAllInspectors();
    setPendingConfirmAction({ type: 'delete', appt, anchorEl: clicked, anchorRect });
  };

  const executePendingConfirmAction = async () => {
    if (!pendingConfirmAction) return;
    const { type, appt } = pendingConfirmAction;
    setConfirmBusy(true);
    try {
      if (type === 'cancel') {
        await onUpdateStatus(appt._id, 'cancelled');
        showToast(`Appointment for ${appt.patientName} was cancelled`);
        if (selectedAppointment?._id === appt._id) {
          setSelectedAppointment(null);
        }
        onRefresh();
      } else {
        await apiClient(`/api/dental/appointments/${appt._id}`, {
          method: 'DELETE'
        });
        if (selectedAppointment?._id === appt._id) {
          setSelectedAppointment(null);
        }
        setSelectedApptIds(prev => prev.filter(id => id !== appt._id));
        showToast(`Deleted appointment for ${appt.patientName}`);
        onRefresh();
      }
      setPendingConfirmAction(null);
    } catch (err: unknown) {
      showToast(`Action failed: ${getErrorMessage(err, 'Error')}`);
    } finally {
      setConfirmBusy(false);
    }
  };

  // Send Booking Link Popover State (Single Unified Trigger)
  const [isBookingLinkPopoverOpen, setIsBookingLinkPopoverOpen] = useState(false);
  const [isPopoverDark, setIsPopoverDark] = useState(false);
  const [bookingPopoverPos, setBookingPopoverPos] = useState<{
    top: number;
    left: number;
    width: number;
  } | null>(null);
  const [quickPatientName, setQuickPatientName] = useState('');
  const [quickPatientPhone, setQuickPatientPhone] = useState('');
  const [isSendingLink, setIsSendingLink] = useState(false);
  const bookingLinkTriggerRef = useRef<HTMLButtonElement>(null);
  const bookingLinkPopoverRef = useRef<HTMLDivElement>(null);

  const publicBookingUrl = useMemo(() => {
    const origin = typeof window !== 'undefined' ? window.location.origin : 'https://app.tharo.tech';
    return `${origin}/book/${clinicSlug}`;
  }, [clinicSlug]);

  const computeBookingPopoverPos = useCallback(() => {
    const rect = bookingLinkTriggerRef.current?.getBoundingClientRect();
    if (!rect || (rect.width === 0 && rect.height === 0)) return null;
    const width = Math.min(320, window.innerWidth - 24);
    const rawLeft = rect.right - width;
    const left = Math.max(12, Math.min(rawLeft, window.innerWidth - width - 12));
    return {
      top: rect.bottom + 4,
      left,
      width
    };
  }, []);

  useEscapeKey(() => setIsBookingLinkPopoverOpen(false), isBookingLinkPopoverOpen);

  useEffect(() => {
    if (!isBookingLinkPopoverOpen) return;
    const handleOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        bookingLinkPopoverRef.current &&
        !bookingLinkPopoverRef.current.contains(target) &&
        bookingLinkTriggerRef.current &&
        !bookingLinkTriggerRef.current.contains(target)
      ) {
        setIsBookingLinkPopoverOpen(false);
      }
    };
    const handleReposition = (e: Event) => {
      if (
        e.type === 'scroll' &&
        bookingLinkPopoverRef.current &&
        bookingLinkPopoverRef.current.contains(e.target as Node)
      ) {
        return;
      }
      const next = computeBookingPopoverPos();
      if (!next) {
        setIsBookingLinkPopoverOpen(false);
      } else {
        setBookingPopoverPos(next);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('scroll', handleReposition, true);
    window.addEventListener('resize', handleReposition);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('scroll', handleReposition, true);
      window.removeEventListener('resize', handleReposition);
    };
  }, [isBookingLinkPopoverOpen, computeBookingPopoverPos]);

  const handleCopyBookingLink = () => {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(publicBookingUrl);
    }
    showToast('Booking link copied to clipboard');
  };

  const handleSendBookingLink = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (quickPatientPhone.trim()) {
      setIsSendingLink(true);
      try {
        await apiClient('/api/dental/appointments/send-booking-link', {
          method: 'POST',
          body: JSON.stringify({
            patientName: quickPatientName.trim(),
            patientPhone: quickPatientPhone.trim(),
            clinicSlug
          })
        });
        showToast(
          `Booking link sent to ${quickPatientName.trim() || 'Patient'} (${quickPatientPhone.trim()}) via WhatsApp`
        );
        if (typeof navigator !== 'undefined' && navigator.clipboard) {
          navigator.clipboard.writeText(publicBookingUrl);
        }
        setQuickPatientName('');
        setQuickPatientPhone('');
        setIsBookingLinkPopoverOpen(false);
      } catch (err: unknown) {
        showToast(`Could not send WhatsApp link: ${getErrorMessage(err, 'Error')}`);
      } finally {
        setIsSendingLink(false);
      }
    } else {
      handleCopyBookingLink();
      setIsBookingLinkPopoverOpen(false);
    }
  };

  // New Booking Form State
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
    doctorName: 'Attending Dentist',
    doctorId: 'attending_doc',
    chairId: 'chair_1',
    date: toLocalIsoDate(new Date()),
    time: '11:00',
    durationMinutes: 30,
    notes: ''
  });

  // Edit Appointment Form State
  const [isSubmittingEdit, setIsSubmittingEdit] = useState(false);
  const [editForm, setEditForm] = useState({
    patientName: '',
    patientPhone: '',
    patientAge: 28,
    patientGender: 'female' as 'male' | 'female' | 'other',
    service: '',
    doctorName: 'Attending Dentist',
    doctorId: 'attending_doc',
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
      const dateStr = toLocalIsoDate(d);
      const hours = String(d.getHours()).padStart(2, '0');
      const minutes = String(d.getMinutes()).padStart(2, '0');
      const timeStr = `${hours}:${minutes}`;
      closeAllInspectors();
      setEditForm({
        patientName: appt.patientName,
        patientPhone: appt.patientPhone,
        patientAge: appt.patientAge || 28,
        patientGender: appt.patientGender || 'female',
        service: appt.reasonForVisit || 'General Consultation',
        doctorName: appt.doctorName,
        doctorId: appt.doctorId,
        chairId: appt.chairId || dayGridChairs[0]?.id || 'chair_1',
        date: dateStr,
        time: timeStr,
        durationMinutes: appt.durationMinutes || 30,
        status: appt.status,
        notes: appt.notes || ''
      });
      setEditingAppointment(appt);
    } catch (e) {
      console.error('Error opening edit inspector:', e);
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
      showToast(`Updated appointment for ${editForm.patientName.trim()}`);
      setEditingAppointment(null);
      onRefresh();
    } catch (err: unknown) {
      showToast(`Could not update appointment: ${getErrorMessage(err, 'Request failed')}`);
    } finally {
      setIsSubmittingEdit(false);
    }
  };

  // Batch Multi-Select & Delete State
  const [selectedApptIds, setSelectedApptIds] = useState<string[]>([]);
  const [isBatchDeleteModalOpen, setIsBatchDeleteModalOpen] = useState(false);
  const [isSubmittingBatchDelete, setIsSubmittingBatchDelete] = useState(false);

  useEscapeKey(() => {
    if (!confirmBusy) setPendingConfirmAction(null);
  }, Boolean(pendingConfirmAction));

  useEscapeKey(() => {
    if (!isSubmittingBatchDelete) setIsBatchDeleteModalOpen(false);
  }, isBatchDeleteModalOpen && !pendingConfirmAction);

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
      showToast(
        `Deleted ${selectedApptIds.length} appointment${selectedApptIds.length > 1 ? 's' : ''}`
      );
      if (selectedAppointment && selectedApptIds.includes(selectedAppointment._id)) {
        setSelectedAppointment(null);
      }
      setSelectedApptIds([]);
      setIsBatchDeleteModalOpen(false);
      onRefresh();
    } catch (err: unknown) {
      showToast(`Could not delete appointments: ${getErrorMessage(err, 'Error')}`);
    } finally {
      setIsSubmittingBatchDelete(false);
    }
  };

  const selectedDayIso = useMemo(() => {
    return toLocalIsoDate(currentCalendarDate);
  }, [currentCalendarDate]);

  const activeDayHoliday = useMemo(() => {
    const checkDate =
      viewMode === 'table' && selectedDateFilter ? selectedDateFilter : selectedDayIso;
    if (!checkDate) return null;
    const mmdd = checkDate.slice(5);
    const matched = configuredHolidays.find(
      h =>
        h.type !== 'doctor_leave' &&
        (h.date === checkDate || (h.isRecurringAnnual && h.date.slice(5) === mmdd))
    );
    if (matched) return { name: matched.name, type: matched.type };

    if (branchWeeklyOffs && branchWeeklyOffs.trim()) {
      const parsedDate = new Date(`${checkDate}T12:00:00`);
      if (!Number.isNaN(parsedDate.getTime())) {
        const weekdays = [
          'sunday',
          'monday',
          'tuesday',
          'wednesday',
          'thursday',
          'friday',
          'saturday'
        ];
        const dayName = weekdays[parsedDate.getDay()];
        const offTokens = branchWeeklyOffs
          .toLowerCase()
          .split(/[,/|]+/)
          .map(s => s.trim())
          .filter(Boolean);
        if (offTokens.some(tok => dayName.startsWith(tok) || tok.startsWith(dayName))) {
          return {
            name: `Weekly Off (${dayName.charAt(0).toUpperCase() + dayName.slice(1)})`,
            type: 'weekly_off'
          };
        }
      }
    }
    return null;
  }, [viewMode, selectedDateFilter, selectedDayIso, configuredHolidays, branchWeeklyOffs]);

  useEffect(() => {
    const rafId = window.requestAnimationFrame(() => {
      setMobileWeekSelectedDate(selectedDayIso);
      setMobileMonthSelectedDate(selectedDayIso);
    });
    return () => window.cancelAnimationFrame(rafId);
  }, [selectedDayIso]);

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

  const formatTimeDisplay = (dateStr: string | Date) => {
    try {
      const d = new Date(dateStr);
      return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false });
    } catch {
      return '00:00';
    }
  };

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

  const liveSelectedAppointment = useMemo(() => {
    if (!selectedAppointment) return null;
    return uniqueAppointments.find(a => a._id === selectedAppointment._id) || selectedAppointment;
  }, [uniqueAppointments, selectedAppointment]);

  const getAvailableRoomsForSlot = useCallback(
    (
      dateStr: string,
      timeStr: string,
      durationMinutes: number = 30,
      excludeApptId?: string
    ) => {
      if (!dateStr || !timeStr) return dayGridChairs;
      try {
        const slotStart = new Date(`${dateStr}T${timeStr}:00`).getTime();
        if (Number.isNaN(slotStart)) return dayGridChairs;
        const durationMs = (Number(durationMinutes) || 30) * 60 * 1000;
        const slotEnd = slotStart + durationMs;
        const fallbackChairId = dayGridChairs[0]?.id || 'chair_1';

        return dayGridChairs.filter(chair => {
          const isFilled = uniqueAppointments.some(appt => {
            if (excludeApptId && appt._id === excludeApptId) return false;
            if (appt.status === 'cancelled' || appt.status === 'no_show') return false;

            const chairMatches =
              appt.chairId === chair.id ||
              (!isKnownChair(appt.chairId) && chair.id === fallbackChairId);
            if (!chairMatches) return false;

            const apptStart = new Date(appt.scheduledTime).getTime();
            if (Number.isNaN(apptStart)) return false;
            const apptDurationMs = (Number(appt.durationMinutes) || 30) * 60 * 1000;
            const apptEnd = apptStart + apptDurationMs;

            return apptStart < slotEnd && apptEnd > slotStart;
          });

          return !isFilled;
        });
      } catch {
        return dayGridChairs;
      }
    },
    [dayGridChairs, isKnownChair, uniqueAppointments]
  );

  const getFirstOpenDentalSlot = useCallback(
    (dateStr: string, durationMinutes: number = 30, preferredDoctorId?: string) => {
      for (let mins = 9 * 60; mins <= 19 * 60; mins += 30) {
        const hh = String(Math.floor(mins / 60)).padStart(2, '0');
        const mm = String(mins % 60).padStart(2, '0');
        const candidateTime = `${hh}:${mm}`;
        const openRooms = getAvailableRoomsForSlot(dateStr, candidateTime, durationMinutes);
        if (openRooms.length > 0) {
          const matchingRoom =
            (preferredDoctorId && openRooms.find(r => r.doctorId === preferredDoctorId)) || openRooms[0];
          return { time: candidateTime, room: matchingRoom };
        }
      }
      return null;
    },
    [getAvailableRoomsForSlot]
  );

  useEffect(() => {
    if (!bookingPrefill) return;
    const rafId = window.requestAnimationFrame(() => {
      const defaultDate = selectedDayIso || toLocalIsoDate(new Date());
      const matchedDoc = liveDoctors.find(d => d.name === bookingPrefill.doctorName) || defaultDoctor;
      const openSlot = getFirstOpenDentalSlot(defaultDate, 45, matchedDoc.id);
      const fallbackChair =
        dayGridChairs.find(c => c.status !== 'maintenance') || dayGridChairs[0];
      const activeChair = openSlot?.room || fallbackChair;
      closeAllInspectors();
      setBookingForm({
        patientName: bookingPrefill.patientName || '',
        patientPhone: bookingPrefill.patientPhone || '+91 ',
        patientAge: 28,
        patientGender: 'female',
        service: bookingPrefill.serviceName || 'Teeth Cleaning',
        doctorName: activeChair?.doctor || matchedDoc.name,
        doctorId: activeChair?.doctorId || matchedDoc.id,
        chairId: activeChair?.id || 'chair_1',
        date: defaultDate,
        time: openSlot?.time || '11:00',
        durationMinutes: 45,
        notes:
          bookingPrefill.toothNumbers && bookingPrefill.toothNumbers.length > 0
            ? `Scheduled from Treatment Plan (Tooth ${bookingPrefill.toothNumbers.join(', ')})`
            : 'Scheduled from Treatment Plan'
      });
      setBookingSubmitError(null);
      setIsNewBookingOpen(true);
      onClearBookingPrefill?.();
    });
    return () => window.cancelAnimationFrame(rafId);
  }, [
    bookingPrefill,
    selectedDayIso,
    liveDoctors,
    defaultDoctor,
    dayGridChairs,
    getFirstOpenDentalSlot,
    onClearBookingPrefill,
    closeAllInspectors
  ]);

  const availableOperatoryRooms = useMemo(() => {
    return getAvailableRoomsForSlot(
      bookingForm.date,
      bookingForm.time,
      bookingForm.durationMinutes
    );
  }, [bookingForm.date, bookingForm.time, bookingForm.durationMinutes, getAvailableRoomsForSlot]);

  const availableOperatoryRoomsForEdit = useMemo(() => {
    if (!editingAppointment) return dayGridChairs;
    return getAvailableRoomsForSlot(
      editForm.date,
      editForm.time,
      editForm.durationMinutes,
      editingAppointment._id
    );
  }, [
    editForm.date,
    editForm.time,
    editForm.durationMinutes,
    editingAppointment,
    dayGridChairs,
    getAvailableRoomsForSlot
  ]);

  useEffect(() => {
    if (availableOperatoryRooms.length === 0) return;
    const isCurrentChairAvailable = availableOperatoryRooms.some(
      c => c.id === bookingForm.chairId
    );
    if (isCurrentChairAvailable) return;
    const firstAvailable = availableOperatoryRooms[0];
    const rafId = window.requestAnimationFrame(() => {
      setBookingForm(prev => ({
        ...prev,
        chairId: firstAvailable.id,
        doctorId: firstAvailable.doctorId,
        doctorName: firstAvailable.doctor
      }));
    });
    return () => window.cancelAnimationFrame(rafId);
  }, [availableOperatoryRooms, bookingForm.chairId]);

  // Filtered appointments
  const filteredAppointments = useMemo(() => {
    return uniqueAppointments.filter(appt => {
      if (searchTerm.trim()) {
        const query = searchTerm.toLowerCase().trim();
        const matchesName = appt.patientName.toLowerCase().includes(query);
        const matchesPhone = appt.patientPhone.includes(query);
        const matchesService = (appt.reasonForVisit || '').toLowerCase().includes(query);
        if (!matchesName && !matchesPhone && !matchesService) return false;
      }

      if (statusFilter !== 'all') {
        if (
          statusFilter === 'booked' &&
          appt.status !== 'pending' &&
          appt.status !== 'booked'
        )
          return false;
        else if (statusFilter === 'requested' && appt.status !== 'requested') return false;
        else if (
          statusFilter !== 'booked' &&
          statusFilter !== 'requested' &&
          appt.status !== statusFilter
        )
          return false;
      }

      if (selectedDateFilter && viewMode === 'table') {
        const apptDateIso = toLocalIsoDate(appt.scheduledTime);
        if (apptDateIso !== selectedDateFilter) return false;
      }

      if (doctorFilter !== 'all') {
        if (appt.doctorId !== doctorFilter && appt.doctorName !== doctorFilter) return false;
      }

      return true;
    });
  }, [uniqueAppointments, searchTerm, statusFilter, selectedDateFilter, doctorFilter, viewMode]);

  const isAllFilteredSelected =
    filteredAppointments.length > 0 &&
    filteredAppointments.every(a => selectedApptIds.includes(a._id));
  const isSomeFilteredSelected = selectedApptIds.length > 0 && !isAllFilteredSelected;

  const toggleSelectAllFiltered = () => {
    const allFilteredIds = filteredAppointments.map(a => a._id);
    if (isAllFilteredSelected) {
      setSelectedApptIds(prev => prev.filter(id => !allFilteredIds.includes(id)));
    } else {
      setSelectedApptIds(prev => Array.from(new Set([...prev, ...allFilteredIds])));
    }
  };

  const filterController = useDentalFilterController(
    'tharo_dental_appointments_rail_open',
    true,
    activeInspectorMode !== null
  );
  const appointmentsPageSize = useDentalDynamicPageSize({
    viewMode: tableViewMode,
    isFilterRailDocked: filterController.isInlineDocked,
    isRightInspectorOpen: activeInspectorMode !== null,
    hasKpiRow: false,
    extraTopOffset: 96
  });
  const recallsPageSize = useDentalDynamicPageSize({
    viewMode: 'table',
    isFilterRailDocked: false,
    isRightInspectorOpen: activeInspectorMode !== null,
    hasKpiRow: false,
    extraTopOffset: 120
  });
  const { pagedItems: pagedAppointments, safePage: safeAppointmentsPage } = paginateDentalItems(
    filteredAppointments,
    tablePage,
    appointmentsPageSize
  );
  const { pagedItems: pagedRecalls, safePage: safeRecallsPage } = paginateDentalItems(
    recalls,
    recallsPage,
    recallsPageSize
  );
  const activeTableFilterCount =
    (statusFilter !== 'all' ? 1 : 0) +
    (selectedDateFilter !== '' ? 1 : 0) +
    (doctorFilter !== 'all' ? 1 : 0);

  const handleResetTableFilters = () => {
    setSearchTerm('');
    setStatusFilter('all');
    setSelectedDateFilter('');
    setDoctorFilter('all');
    setTablePage(1);
  };

  // Calendar Helpers (Day View)
  const dayHeadingLabel = useMemo(() => {
    const todayIso = toLocalIsoDate(new Date());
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
    const day = d.getDay();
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

  const calendarYear = currentCalendarDate.getFullYear();
  const calendarMonth = currentCalendarDate.getMonth();

  const monthGridDays = useMemo(() => {
    const firstDayIndex = new Date(calendarYear, calendarMonth, 1).getDay();
    const adjustedFirstDay = firstDayIndex === 0 ? 6 : firstDayIndex - 1;
    const daysInCurrentMonth = new Date(calendarYear, calendarMonth + 1, 0).getDate();
    const daysInPrevMonth = new Date(calendarYear, calendarMonth, 0).getDate();

    const days: Array<{
      dateNumber: number;
      fullIso: string;
      isCurrentMonth: boolean;
      isToday: boolean;
      dateObj: Date;
    }> = [];

    const todayIso = toLocalIsoDate(new Date());

    for (let i = adjustedFirstDay - 1; i >= 0; i--) {
      const dNum = daysInPrevMonth - i;
      const prevDate = new Date(calendarYear, calendarMonth - 1, dNum);
      const iso = toLocalIsoDate(prevDate);
      days.push({
        dateNumber: dNum,
        fullIso: iso,
        isCurrentMonth: false,
        isToday: iso === todayIso,
        dateObj: prevDate
      });
    }

    for (let i = 1; i <= daysInCurrentMonth; i++) {
      const currDate = new Date(calendarYear, calendarMonth, i);
      const iso = toLocalIsoDate(currDate);
      days.push({
        dateNumber: i,
        fullIso: iso,
        isCurrentMonth: true,
        isToday: iso === todayIso,
        dateObj: currDate
      });
    }

    const remaining = 35 - days.length >= 0 ? 35 - days.length : 42 - days.length;
    for (let i = 1; i <= remaining; i++) {
      const nextDate = new Date(calendarYear, calendarMonth + 1, i);
      const iso = toLocalIsoDate(nextDate);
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

  const getEventCardStyles = (status: DentalAppointmentStatus) => {
    switch (status) {
      case 'completed':
        return 'bg-emerald-50/90 dark:bg-emerald-950/60 border-l-4 border-l-emerald-500 border-emerald-200/80 dark:border-emerald-800 text-emerald-950 dark:text-emerald-100';
      case 'in_process':
        return 'bg-amber-50/90 dark:bg-amber-950/60 border-l-4 border-l-amber-500 border-amber-200/80 dark:border-amber-800 text-amber-950 dark:text-amber-100';
      case 'checked_in':
        return 'bg-sky-50/90 dark:bg-sky-950/60 border-l-4 border-l-sky-500 border-sky-200/80 dark:border-sky-800 text-sky-950 dark:text-sky-100';
      case 'cancelled':
        return 'bg-slate-100/90 dark:bg-[#24242B] border-l-4 border-l-slate-400 border-slate-200 dark:border-white/15 text-slate-500 line-through';
      default:
        return 'bg-teal-50/90 dark:bg-teal-950/60 border-l-4 border-l-teal-600 border-teal-200/80 dark:border-teal-800 text-teal-950 dark:text-teal-100';
    }
  };

  const triggerAppointmentPos = (appt: DentalAppointment) => {
    if (!onOpenPos) return;
    const reason = (appt.reasonForVisit || 'Dental Consultation').trim();
    const matchedSvc = clinicServices.find(
      s =>
        s.name.toLowerCase() === reason.toLowerCase() ||
        reason.toLowerCase().includes(s.name.toLowerCase()) ||
        s.name.toLowerCase().includes(reason.toLowerCase())
    );
    onOpenPos({
      customerId: appt.customerId,
      patientName: appt.patientName,
      patientPhone: appt.patientPhone,
      doctorId: appt.doctorId,
      doctorName: appt.doctorName,
      appointmentId: appt._id,
      notes: appt.notes,
      items: [
        {
          procedureCode: matchedSvc?.code || 'VISIT',
          procedureName: matchedSvc?.name || reason,
          toothNumbers: appt.toothNumbers || [],
          unitPrice: matchedSvc?.price || 500,
          labCost: matchedSvc?.costPrice || 0,
          quantity: 1
        }
      ]
    });
  };

  const handleExportScheduleCsv = () => {
    if (filteredAppointments.length === 0) {
      showToast('No appointments match the current filter to export');
      return;
    }
    const dateStamp = selectedDateFilter || selectedDayIso || toLocalIsoDate(new Date());
    downloadCsvFile(
      `dental_appointments_${dateStamp}.csv`,
      [
        'Patient Name',
        'Phone',
        'Date',
        'Time',
        'Slot',
        'Service / Procedure',
        'Doctor',
        'Operatory Chair',
        'Duration (min)',
        'Status',
        'Source',
        'Notes'
      ],
      filteredAppointments.map(appt => [
        appt.patientName,
        formatPatientPhone(appt.patientPhone, maskPatientPii),
        formatDateDisplay(appt.scheduledTime),
        formatTimeDisplay(appt.scheduledTime),
        appt.preferredSlot || getSlotLabel(appt.scheduledTime),
        appt.reasonForVisit || 'Consultation',
        appt.doctorName || defaultDoctor.name,
        getChairDisplayName(appt.chairId),
        appt.durationMinutes || 30,
        getStatusPresentation(appt).label,
        appt.source || 'clinic',
        appt.notes || ''
      ])
    );
    showToast(`Exported ${filteredAppointments.length} appointment records to CSV`);
  };

  const buildAppointmentMenuItems = (appt: DentalAppointment): DentalActionMenuItem[] => {
    const isCompleted = appt.status === 'completed';
    const isCancelled = appt.status === 'cancelled';
    const isSlotRequest = appt.status === 'requested' || !appt.slotAssigned;

    return [
      {
        id: 'complete',
        label: 'Complete Visit',
        icon: <FileText className="w-3.5 h-3.5" />,
        hidden: isCompleted || isCancelled || isSlotRequest,
        onClick: () => handleOpenCompleteVisit(appt)
      },
      {
        id: 'pos',
        label: appt.invoiceId ? 'Billed in POS' : 'Bill in POS',
        icon: <CreditCard className="w-3.5 h-3.5" />,
        hidden: !onOpenPos || isCancelled || Boolean(appt.invoiceId),
        onClick: () => triggerAppointmentPos(appt)
      },
      {
        id: 'chart',
        label: 'Open Chart',
        icon: <Layers className="w-3.5 h-3.5" />,
        hidden: !onSelectPatientChart,
        onClick: () =>
          onSelectPatientChart?.({
            customerId: appt.customerId,
            patientName: appt.patientName,
            patientPhone: appt.patientPhone,
            doctorName: appt.doctorName
          })
      },
      {
        id: 'prescriptions',
        label: 'Write Prescription',
        icon: <Pill className="w-3.5 h-3.5" />,
        hidden: !onNavigateToPrescriptions,
        onClick: () =>
          onNavigateToPrescriptions?.({
            customerId: appt.customerId,
            patientName: appt.patientName,
            patientPhone: appt.patientPhone
          })
      },
      {
        id: 'whatsapp',
        label: 'WhatsApp Chat',
        icon: <MessageCircle className="w-3.5 h-3.5" />,
        hidden: !onOpenWhatsApp,
        onClick: () =>
          onOpenWhatsApp?.({
            name: appt.patientName,
            phone: appt.patientPhone,
            customerId: appt.customerId
          })
      },
      {
        id: 'edit',
        label: 'Edit / Reschedule',
        icon: <Edit2 className="w-3.5 h-3.5" />,
        onClick: () => handleOpenEdit(appt)
      },
      {
        id: 'cancel',
        label: 'Cancel Appointment',
        icon: <XCircle className="w-3.5 h-3.5" />,
        variant: 'danger',
        hidden: isCompleted || isCancelled,
        onClick: () => handleCancelAppointment(appt)
      },
      {
        id: 'delete',
        label: 'Delete Appointment',
        icon: <Trash2 className="w-3.5 h-3.5" />,
        variant: 'danger',
        onClick: () => handleDeleteAppointment(appt)
      }
    ];
  };

  const renderPrimaryAppointmentCta = (appt: DentalAppointment) => {
    const isSlotRequest = appt.status === 'requested' || !appt.slotAssigned;
    if (isSlotRequest) {
      return (
        <button
          type="button"
          onClick={() => handleOpenAssignSlot(appt)}
          className={DENTAL_ROW_CTA_CLASS}
        >
          Assign Slot
        </button>
      );
    }

    if (appt.status === 'pending' || appt.status === 'booked') {
      return (
        <button
          type="button"
          onClick={() => handleConfirmBooking(appt)}
          className={DENTAL_ROW_CTA_CLASS}
        >
          Confirm
        </button>
      );
    }

    if (appt.status === 'confirmed') {
      return (
        <button
          type="button"
          onClick={() => handleCheckInAppointment(appt)}
          className={DENTAL_ROW_CTA_CLASS}
        >
          Check In
        </button>
      );
    }

    if (appt.status === 'checked_in') {
      return (
        <button
          type="button"
          onClick={async () => {
            try {
              await onUpdateStatus(appt._id, 'in_process');
              showToast(`${appt.patientName} is now In Chair`);
            } catch (err: unknown) {
              showToast(`Could not move to chair: ${getErrorMessage(err, 'Request failed')}`);
            }
          }}
          className={DENTAL_ROW_CTA_CLASS}
        >
          In Chair
        </button>
      );
    }

    if (appt.status === 'in_process') {
      return (
        <button
          type="button"
          onClick={() => handleOpenCompleteVisit(appt)}
          className={DENTAL_ROW_CTA_CLASS}
        >
          Complete
        </button>
      );
    }

    return null;
  };

  const renderAppointmentBlock = (appt: DentalAppointment, isCompact: boolean = false) => {
    const slot = getSlotLabel(appt.scheduledTime);
    const isSlotRequest = appt.status === 'requested' || !appt.slotAssigned;
    const isSelected = selectedApptIds.includes(appt._id);
    const statusInfo = getStatusPresentation(appt);

    if (isCompact) {
      return (
        <div
          key={appt._id}
          onClick={() => openDetailsInspector(appt)}
          className={`rounded-xl border p-3 flex items-center justify-between gap-2 transition cursor-pointer ${
            isSelected
              ? 'border-slate-400 dark:border-white/35 bg-slate-100/80 dark:bg-white/[0.08]'
              : 'bg-white dark:bg-[#1C1C22] border-slate-200/80 dark:border-white/10'
          }`}
        >
          <div className="flex items-center gap-2.5 min-w-0 flex-1">
            <div onClick={e => e.stopPropagation()} className="shrink-0 flex items-center">
              <input
                type="checkbox"
                checked={isSelected}
                onChange={() => toggleSelectAppt(appt._id)}
                className={DENTAL_CHECKBOX_CLASS}
              />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <span className="font-semibold text-slate-900 dark:text-white text-xs truncate">
                  {appt.patientName}
                </span>
                <span className="text-[11px] tabular-nums font-medium text-slate-500 shrink-0">
                  {isSlotRequest && appt.preferredSlot
                    ? appt.preferredSlot.charAt(0).toUpperCase() + appt.preferredSlot.slice(1)
                    : formatTimeDisplay(appt.scheduledTime)}
                </span>
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                {appt.reasonForVisit || 'Consultation'} · {appt.doctorName || defaultDoctor.name}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0" onClick={e => e.stopPropagation()}>
            {renderPrimaryAppointmentCta(appt)}
            <DentalActionMenu
              ariaLabel={`Actions for ${appt.patientName}`}
              items={buildAppointmentMenuItems(appt)}
            />
          </div>
        </div>
      );
    }

    return (
      <div
        key={appt._id}
        onClick={() => openDetailsInspector(appt)}
        className={`rounded-2xl border p-3.5 space-y-2.5 transition cursor-pointer ${
          isSelected
            ? 'border-slate-400 dark:border-white/35 bg-slate-100/80 dark:bg-white/[0.08]'
            : 'bg-white dark:bg-[#1C1C22] border-slate-200/80 dark:border-white/10'
        }`}
      >
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-start gap-2.5 min-w-0">
            <div className="pt-0.5 shrink-0" onClick={e => e.stopPropagation()}>
              <input
                type="checkbox"
                checked={isSelected}
                onChange={() => toggleSelectAppt(appt._id)}
                className={DENTAL_CHECKBOX_CLASS}
              />
            </div>
            <div className="min-w-0">
              <div className="font-bold text-slate-900 dark:text-white text-sm truncate">
                {appt.patientName}
              </div>
              <div className="text-[11px] text-slate-400 tabular-nums mt-0.5 flex items-center gap-1">
                <Phone className="w-3 h-3 text-slate-400 shrink-0" />
                <span>{formatPatientPhone(appt.patientPhone, maskPatientPii)}</span>
              </div>
            </div>
          </div>

          <span className={`text-xs font-semibold shrink-0 ${statusInfo.textClass}`}>
            {statusInfo.label}
          </span>
        </div>

        <div className="grid grid-cols-2 gap-2 text-xs pt-1">
          <div className="space-y-0.5">
            <div className="text-[11px] font-medium text-slate-500">Date & Time</div>
            <div className="flex items-center gap-1 text-slate-800 dark:text-slate-200 font-semibold text-xs tabular-nums">
              <CalendarIcon className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              <span>{formatDateDisplay(appt.scheduledTime)}</span>
            </div>
            <div className="text-[11px] tabular-nums text-slate-500 flex items-center gap-1">
              <Clock className="w-3 h-3 text-slate-400 shrink-0" />
              <span>
                {isSlotRequest
                  ? appt.preferredSlot
                    ? `${appt.preferredSlot} Slot`
                    : 'Slot Request'
                  : `${formatTimeDisplay(appt.scheduledTime)} (${slot})`}
              </span>
            </div>
          </div>

          <div className="space-y-0.5">
            <div className="text-[11px] font-medium text-slate-500">Service & Room</div>
            <div className="font-semibold text-teal-700 dark:text-teal-300 text-xs truncate">
              {appt.reasonForVisit || 'Consultation'}
            </div>
            <div className="text-[11px] text-slate-500 truncate flex items-center gap-1">
              <Building className="w-3 h-3 text-slate-400 shrink-0" />
              <span>
                {getChairDisplayName(appt.chairId)} · {appt.doctorName || defaultDoctor.name}
              </span>
            </div>
          </div>
        </div>

        <div
          className="flex items-center justify-between gap-2 pt-1"
          onClick={e => e.stopPropagation()}
        >
          <div className="text-[11px] font-medium text-slate-500">
            {appt.invoiceId ? (
              <span className="text-emerald-600 dark:text-emerald-400 font-semibold">Billed</span>
            ) : (
              <span>Tap card for details</span>
            )}
          </div>
          <div className="flex items-center gap-1.5">
            {renderPrimaryAppointmentCta(appt)}
            <DentalActionMenu
              ariaLabel={`Actions for ${appt.patientName}`}
              items={buildAppointmentMenuItems(appt)}
            />
          </div>
        </div>
      </div>
    );
  };

  const openNewBookingInspector = (prefill?: Partial<typeof bookingForm>) => {
    const defaultDate = prefill?.date || selectedDayIso || toLocalIsoDate(new Date());
    const defaultDuration = prefill?.durationMinutes ?? 30;
    const autoSlot = prefill?.time
      ? null
      : getFirstOpenDentalSlot(defaultDate, defaultDuration, prefill?.doctorId);
    const defaultTime = prefill?.time || autoSlot?.time || '11:00';
    const available = getAvailableRoomsForSlot(defaultDate, defaultTime, defaultDuration);
    const initialRoom = autoSlot?.room || (available.length > 0 ? available[0] : dayGridChairs[0]);

    closeAllInspectors();
    setBookingSubmitError(null);
    setBookingForm({
      patientName: prefill?.patientName || '',
      patientPhone: prefill?.patientPhone || '+91 ',
      patientAge: prefill?.patientAge ?? 28,
      patientGender: prefill?.patientGender || 'female',
      service: prefill?.service || 'Teeth Cleaning',
      doctorName: prefill?.doctorName || initialRoom?.doctor || defaultDoctor.name,
      doctorId: prefill?.doctorId || initialRoom?.doctorId || defaultDoctor.id,
      chairId: prefill?.chairId || initialRoom?.id || 'chair_1',
      date: defaultDate,
      time: defaultTime,
      durationMinutes: defaultDuration,
      notes: prefill?.notes || ''
    });
    setIsNewBookingOpen(true);
  };

  const handleCreateBooking = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmittingBooking) return;
    if (!bookingForm.patientName.trim() || !bookingForm.patientPhone.trim()) return;

    setIsSubmittingBooking(true);
    setBookingSubmitError(null);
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
      setBookingSubmitError(null);
      showToast(
        `Appointment confirmed and WhatsApp notification dispatched to ${bookingForm.patientName}`
      );
      setBookingForm({
        patientName: '',
        patientPhone: '+91 ',
        patientAge: 28,
        patientGender: 'female',
        service: 'Teeth Cleaning',
        doctorName: defaultDoctor.name,
        doctorId: defaultDoctor.id,
        chairId: dayGridChairs[0]?.id || 'chair_1',
        date: toLocalIsoDate(new Date()),
        time: '11:00',
        durationMinutes: 30,
        notes: ''
      });
      onRefresh();
    } catch (err: unknown) {
      const msg = getErrorMessage(err, 'Request failed');
      setBookingSubmitError(msg);
      showToast(`Could not book appointment: ${msg}`);
    } finally {
      setIsSubmittingBooking(false);
    }
  };

  const toolbarToolsMenuItems: DentalActionMenuItem[] = [
    {
      id: 'export_csv',
      label: 'Export Schedule CSV',
      icon: <Download className="w-3.5 h-3.5" />,
      onClick: handleExportScheduleCsv
    },
    {
      id: 'chairs',
      label: 'Operatory Chairs',
      icon: <Armchair className="w-3.5 h-3.5" />,
      onClick: () => {
        setConfigModalTab('chairs');
        setIsConfigModalOpen(true);
      }
    },
    {
      id: 'holidays',
      label: 'Holidays & Leaves',
      icon: <CalendarOff className="w-3.5 h-3.5" />,
      onClick: () => {
        setConfigModalTab('holidays');
        setIsConfigModalOpen(true);
      }
    },
    {
      id: 'sweeps',
      label: runningSweeps ? 'Running Sweeps...' : 'Run Clinic Sweeps',
      icon: <Play className="w-3.5 h-3.5" />,
      disabled: runningSweeps,
      onClick: handleRunSweeps
    },
    {
      id: 'reload_week',
      label: isReloadingWeek ? 'Reloading Week...' : 'Reload Week Schedule',
      icon: <RefreshCw className="w-3.5 h-3.5" />,
      disabled: isReloadingWeek,
      onClick: handleReloadWeekData
    }
  ];

  const renderMobileDayAgenda = (targetDate: string) => {
    const dayAppts = filteredAppointments
      .filter(a => {
        const aIso = toLocalIsoDate(a.scheduledTime);
        return aIso === targetDate;
      })
      .sort(
        (a, b) => new Date(a.scheduledTime).getTime() - new Date(b.scheduledTime).getTime()
      );

    return (
      <div className="flex-1 overflow-y-auto overflow-x-hidden p-3 space-y-3">
        <div className="flex items-center justify-between pb-1">
          <span className="text-xs font-bold text-slate-700 dark:text-slate-300">
            {new Date(`${targetDate}T00:00:00`).toLocaleDateString('en-US', {
              weekday: 'short',
              month: 'short',
              day: 'numeric'
            })}
          </span>
          <button
            type="button"
            onClick={() => {
              const available = getAvailableRoomsForSlot(targetDate, '10:00', 30);
              const initialRoom = available.length > 0 ? available[0] : dayGridChairs[0];
              openNewBookingInspector({
                doctorName: initialRoom?.doctor,
                doctorId: initialRoom?.doctorId,
                chairId: initialRoom?.id,
                date: targetDate,
                time: '10:00'
              });
            }}
            className="px-2.5 py-1 rounded-lg bg-teal-600 text-white text-[11px] font-semibold flex items-center gap-1 hover:bg-teal-700 cursor-pointer"
          >
            <Plus className="w-3 h-3" />
            <span>Book Slot</span>
          </button>
        </div>

        {dayAppts.length === 0 ? (
          <div className="py-12 text-center border border-dashed border-slate-200 dark:border-white/10 rounded-2xl bg-white dark:bg-[#1C1C22]">
            <CalendarIcon className="w-8 h-8 mx-auto text-slate-300 dark:text-slate-600" />
            <p className="mt-2 text-xs font-semibold text-slate-500">
              No appointments scheduled
            </p>
            <p className="text-[11px] text-slate-400 mt-0.5">
              Tap Book Slot above to create an appointment
            </p>
          </div>
        ) : (
          dayAppts.map(appt => renderAppointmentBlock(appt, mobileCardDensity === 'compact'))
        )}
      </div>
    );
  };

  const renderAppointmentScheduleForm = (mode: 'new' | 'edit') => {
    const isEdit = mode === 'edit';
    const formState = isEdit ? editForm : bookingForm;
    const availableRooms = isEdit ? availableOperatoryRoomsForEdit : availableOperatoryRooms;
    const updateFields = (patch: Partial<typeof bookingForm> & { status?: DentalAppointmentStatus }) => {
      if (isEdit) {
        setEditForm(prev => ({ ...prev, ...patch }));
      } else {
        setBookingSubmitError(null);
        setBookingForm(prev => ({ ...prev, ...patch }));
      }
    };

    const formBlocks: DentalPagedFormBlock[] = [
      {
        id: 'appt-patient',
        content: (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div className="space-y-1">
              <label className="font-semibold text-slate-700 dark:text-slate-300">
                Patient Name *
              </label>
              <input
                type="text"
                required
                placeholder={isEdit ? undefined : 'e.g. Ayesha Khan'}
                value={formState.patientName}
                onChange={e => updateFields({ patientName: e.target.value })}
                className={DENTAL_INPUT_CLASS}
              />
            </div>

            <div className="space-y-1">
              <label className="font-semibold text-slate-700 dark:text-slate-300">
                WhatsApp Phone *
              </label>
              <input
                type="text"
                required
                placeholder={isEdit ? undefined : '+91 97693 74464'}
                value={formState.patientPhone}
                onChange={e => updateFields({ patientPhone: e.target.value })}
                className={`${DENTAL_INPUT_CLASS} tabular-nums`}
              />
            </div>
          </div>
        )
      },
      {
        id: 'appt-service',
        content: (
          <div className="space-y-1.5 text-xs">
            <label className="font-semibold text-slate-700 dark:text-slate-300">
              Service / Treatment *
            </label>
            <div className="grid grid-cols-2 gap-1.5">
              {(clinicServices && clinicServices.length > 0
                ? clinicServices.filter(s => s.isActive).map(s => s.name)
                : COMMON_SERVICES
              )
                .slice(0, 6)
                .map(s => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => {
                      const matched = clinicServices.find(srv => srv.name === s);
                      updateFields({
                        service: s,
                        durationMinutes: matched?.durationMinutes || formState.durationMinutes || 30
                      });
                    }}
                    className={`px-2.5 py-1.5 rounded-lg text-[11px] font-medium transition cursor-pointer text-left truncate ${
                      formState.service === s
                        ? 'bg-teal-600 text-white'
                        : 'bg-slate-100 dark:bg-[#24242B] text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-white/10'
                    }`}
                  >
                    {s}
                  </button>
                ))}
            </div>
            <input
              type="text"
              required
              placeholder="Or enter custom service"
              value={formState.service}
              onChange={e => updateFields({ service: e.target.value })}
              className={DENTAL_INPUT_CLASS}
            />
          </div>
        )
      },
      {
        id: 'appt-date-time',
        content: (
          <div className="grid grid-cols-2 gap-2.5 text-xs">
            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Date
              </label>
              <DentalDatePicker
                required
                value={formState.date}
                onChange={e => updateFields({ date: e.target.value })}
                className={`${DENTAL_INPUT_CLASS} px-2.5 tabular-nums`}
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Start Time
              </label>
              <input
                type="time"
                step={300}
                required
                value={formState.time}
                onChange={e => updateFields({ time: e.target.value })}
                className={`${DENTAL_INPUT_CLASS} px-2.5 tabular-nums`}
              />
            </div>
          </div>
        )
      },
      {
        id: 'appt-quarter-interval',
        content: (
          <QuarterHourIntervalPicker
            timeStr={formState.time}
            durationMinutes={Number(formState.durationMinutes) || 30}
            onChangeTime={nextTime => updateFields({ time: nextTime })}
            isQuarterBusy={(startMin, dur) => {
              const avail = getAvailableRoomsForSlot(
                formState.date,
                formatMinutesToHHMM(startMin),
                dur,
                isEdit ? editingAppointment?._id : undefined
              );
              return formState.chairId
                ? !avail.some(r => r.id === formState.chairId)
                : avail.length === 0;
            }}
          />
        )
      },
      {
        id: 'appt-duration',
        content: (
          <DurationPresetPicker
            durationMinutes={Number(formState.durationMinutes) || 30}
            onChangeDuration={nextDuration => updateFields({ durationMinutes: nextDuration })}
            inputClassName={`${DENTAL_INPUT_CLASS} px-2.5`}
          />
        )
      },
      {
        id: 'appt-doctor-status',
        content: (
          <div className={`grid grid-cols-1 ${isEdit ? 'sm:grid-cols-2' : ''} gap-3 text-xs`}>
            {isEdit && (
              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Status
                </label>
                <DentalSelect
                  value={editForm.status}
                  onChange={val =>
                    setEditForm(prev => ({
                      ...prev,
                      status: val as DentalAppointmentStatus
                    }))
                  }
                  searchable={false}
                  ariaLabel="Appointment status"
                  triggerClassName="w-full"
                  options={[
                    { value: 'requested', label: 'Slot Requested' },
                    { value: 'pending', label: 'Booked (Pending)' },
                    { value: 'confirmed', label: 'Confirmed' },
                    { value: 'checked_in', label: 'Checked In (Lobby)' },
                    { value: 'in_process', label: 'In Chair (Active Treatment)' },
                    { value: 'completed', label: 'Completed' },
                    { value: 'cancelled', label: 'Cancelled' }
                  ]}
                />
              </div>
            )}

            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Attending Doctor
              </label>
              <DentalSelect
                value={formState.doctorId}
                onChange={val => {
                  const doc = liveDoctors.find(d => d.id === val);
                  updateFields({
                    doctorId: val,
                    doctorName: doc?.name || formState.doctorName
                  });
                }}
                searchable={liveDoctors.length > 5}
                searchPlaceholder="Search doctors"
                ariaLabel="Attending doctor"
                triggerClassName="w-full"
                options={
                  liveDoctors.length === 0
                    ? [{ value: defaultDoctor.id, label: defaultDoctor.name }]
                    : liveDoctors.map(doc => ({
                        value: doc.id,
                        label: doc.name,
                        sublabel: doc.specialty
                      }))
                }
              />
            </div>
          </div>
        )
      },
      {
        id: 'appt-room',
        content: (
          <div className="space-y-2 pt-1 text-xs">
            <div className="flex items-center justify-between">
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                <Building className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                <span>Operatory Room</span>
              </label>
              <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                {availableRooms.length} of {dayGridChairs.length} available
              </span>
            </div>

            {availableRooms.length > 0 ? (
              <div className="grid grid-cols-2 gap-2">
                {dayGridChairs.map(room => {
                  const isAvailable = availableRooms.some(r => r.id === room.id);
                  const isSelected = formState.chairId === room.id;
                  if (!isAvailable && !(isEdit && isSelected)) return null;

                  return (
                    <button
                      key={room.id}
                      type="button"
                      onClick={() =>
                        updateFields({
                          chairId: room.id,
                          doctorId: room.doctorId,
                          doctorName: room.doctor
                        })
                      }
                      className={`p-2.5 rounded-xl border text-left transition cursor-pointer ${
                        isSelected
                          ? 'border-slate-900/40 dark:border-white/40 bg-slate-100/90 dark:bg-white/[0.08]'
                          : 'border-slate-200 dark:border-white/15 bg-slate-50/40 dark:bg-[#24242B]/40 hover:border-slate-300'
                      }`}
                    >
                      <div className="font-semibold text-xs text-slate-900 dark:text-white truncate">
                        {room.name}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                        {room.doctor}
                      </div>
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="p-3 rounded-xl bg-rose-500/10 text-rose-700 dark:text-rose-300 text-xs flex items-center gap-2">
                <XCircle className="w-4 h-4 shrink-0 text-rose-500" />
                <span>
                  All {dayGridChairs.length} operatory rooms are occupied at {formState.time}. Select
                  another time or date
                </span>
              </div>
            )}
          </div>
        )
      },
      {
        id: 'appt-notes',
        content: (
          <div className="space-y-1 text-xs">
            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              {isEdit ? 'Notes / Clinical Instructions' : 'Clinical Notes'}
            </label>
            <textarea
              rows={2}
              value={formState.notes}
              onChange={e => updateFields({ notes: e.target.value })}
              placeholder={
                isEdit
                  ? 'Patient requests local anesthesia, allergies, or prep notes'
                  : 'Chief complaint or prep instructions'
              }
              className={DENTAL_INPUT_CLASS}
            />
          </div>
        )
      }
    ];

    return (
      <DentalPagedForm
        blocks={formBlocks}
        onSubmit={isEdit ? handleUpdateAppointment : handleCreateBooking}
        onCancel={() => (isEdit ? setEditingAppointment(null) : setIsNewBookingOpen(false))}
        resetKey={isEdit && editingAppointment ? `edit-${editingAppointment._id}` : 'new-booking'}
        submitLabel={isEdit ? 'Save Changes' : 'Confirm & Send WhatsApp'}
        submittingLabel={isEdit ? 'Saving...' : 'Booking...'}
        isSubmitting={isEdit ? isSubmittingEdit : isSubmittingBooking}
        submitDisabled={availableRooms.length === 0}
        submitIcon={isEdit ? <Edit2 className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
        topBanner={
          !isEdit && bookingSubmitError ? (
            <div className="px-3 py-2 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-700 dark:text-rose-300 text-xs leading-snug">
              {bookingSubmitError}
            </div>
          ) : undefined
        }
      />
    );
  };

  // Build Contextual Right Split Inspector Content
  const inspectorConfig = (() => {
    if (activeInspectorMode === 'complete_visit' && completingAppointment) {
      const doc = completingAppointment.doctorName || defaultDoctor.name;
      const docLabel = doc.startsWith('Dr.') ? doc : `Dr. ${doc}`;

      return {
        panelKey: `complete-${completingAppointment._id}`,
        title: completingAppointment.patientName,
        subtitle: `${docLabel} · ${completingAppointment.reasonForVisit || 'Consultation'}`,
        headerActions: undefined,
        footer: (
          <form onSubmit={handleCompleteVisitSubmit} className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setCompletingAppointment(null)}
              className="w-1/3 py-2 rounded-xl border border-slate-200 dark:border-white/15 hover:bg-slate-100 dark:hover:bg-white/10 text-slate-600 dark:text-slate-300 font-semibold cursor-pointer text-xs transition text-center"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmittingCompletion}
              className="w-2/3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold transition cursor-pointer flex items-center justify-center gap-1.5 text-xs disabled:opacity-40 text-center"
            >
              {isSubmittingCompletion ? (
                <RefreshCw className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <CheckCircle2 className="w-3.5 h-3.5" />
              )}
              <span>
                {isSubmittingCompletion
                  ? 'Processing...'
                  : completionOption === 'schedule_followup'
                  ? 'Confirm & Schedule'
                  : 'Confirm & Complete'}
              </span>
            </button>
          </form>
        ),
        content: (
          <div className="space-y-3.5 text-xs">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block">
                Completion Action
              </label>

              <div className="rounded-xl bg-slate-50/90 dark:bg-white/[0.04] overflow-hidden divide-y divide-slate-200/70 dark:divide-white/10">
                <button
                  type="button"
                  onClick={() => {
                    setCompletionOption('review_and_thank_you');
                    setCustomCompletionMessage(
                      `Dear ${completingAppointment.patientName}, thank you for visiting our dental clinic today! ${docLabel} was pleased to care for you. If you had a comfortable visit, we would deeply appreciate your 5-star review: https://g.page/r/dental-review?tharo. Keep smiling!`
                    );
                  }}
                  className={`w-full p-2.5 flex items-center justify-between transition cursor-pointer text-left ${
                    completionOption === 'review_and_thank_you'
                      ? 'bg-emerald-500/12 text-emerald-950 dark:text-emerald-100'
                      : 'hover:bg-slate-100/70 dark:hover:bg-white/[0.04] text-slate-700 dark:text-slate-300'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    {completionOption === 'review_and_thank_you' ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                    ) : (
                      <Circle className="w-4 h-4 text-slate-300 dark:text-slate-600 shrink-0" />
                    )}
                    <Star className="w-3.5 h-3.5 fill-amber-500 text-amber-500 shrink-0" />
                    <span className="font-semibold truncate">Review Request & Thank You</span>
                  </div>
                  <span className="text-[11px] font-semibold text-amber-700 dark:text-amber-300 shrink-0 ml-2">
                    Recommended
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setCompletionOption('schedule_followup');
                    updateFollowUpMessage(
                      completingAppointment,
                      followUpDate,
                      followUpTime,
                      followUpReason
                    );
                  }}
                  className={`w-full p-2.5 flex items-center justify-between transition cursor-pointer text-left ${
                    completionOption === 'schedule_followup'
                      ? 'bg-teal-500/12 text-teal-950 dark:text-teal-100'
                      : 'hover:bg-slate-100/70 dark:hover:bg-white/[0.04] text-slate-700 dark:text-slate-300'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    {completionOption === 'schedule_followup' ? (
                      <CheckCircle2 className="w-4 h-4 text-teal-600 shrink-0" />
                    ) : (
                      <Circle className="w-4 h-4 text-slate-300 dark:text-slate-600 shrink-0" />
                    )}
                    <CalendarDays className="w-3.5 h-3.5 text-teal-600 shrink-0" />
                    <span className="font-semibold truncate">Schedule Follow-Up Visit</span>
                  </div>
                  <span className="text-[11px] font-medium text-teal-700 dark:text-teal-300 shrink-0 ml-2">
                    1M / 3M / 6M
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setCompletionOption('thank_you_only');
                    setCustomCompletionMessage(
                      `Dear ${completingAppointment.patientName}, thank you for choosing our clinic today! Please follow any post-treatment care instructions given by ${docLabel}. Feel free to message us here if you have any questions or sensitivity. Have a great day!`
                    );
                  }}
                  className={`w-full p-2.5 flex items-center gap-2.5 transition cursor-pointer text-left ${
                    completionOption === 'thank_you_only'
                      ? 'bg-emerald-500/12 text-emerald-950 dark:text-emerald-100'
                      : 'hover:bg-slate-100/70 dark:hover:bg-white/[0.04] text-slate-700 dark:text-slate-300'
                  }`}
                >
                  {completionOption === 'thank_you_only' ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  ) : (
                    <Circle className="w-4 h-4 text-slate-300 dark:text-slate-600 shrink-0" />
                  )}
                  <MessageCircle className="w-3.5 h-3.5 text-teal-600 shrink-0" />
                  <span className="font-semibold truncate">Send Thank You Only</span>
                </button>

                <button
                  type="button"
                  onClick={() => setCompletionOption('complete_only')}
                  className={`w-full p-2.5 flex items-center gap-2.5 transition cursor-pointer text-left ${
                    completionOption === 'complete_only'
                      ? 'bg-emerald-500/12 text-emerald-950 dark:text-emerald-100'
                      : 'hover:bg-slate-100/70 dark:hover:bg-white/[0.04] text-slate-700 dark:text-slate-300'
                  }`}
                >
                  {completionOption === 'complete_only' ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  ) : (
                    <Circle className="w-4 h-4 text-slate-300 dark:text-slate-600 shrink-0" />
                  )}
                  <CheckCircle2 className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  <span className="font-semibold truncate">Complete Only (No Message)</span>
                </button>
              </div>
            </div>

            {completionOption === 'schedule_followup' && (
              <div className="p-3 rounded-xl bg-teal-500/8 dark:bg-teal-500/10 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold text-teal-900 dark:text-teal-200 flex items-center gap-1.5">
                    <CalendarDays className="w-3.5 h-3.5 text-teal-600" />
                    <span>Follow-Up Window</span>
                  </span>
                  <span className="text-[11px] tabular-nums font-semibold text-teal-700 dark:text-teal-300">
                    {followUpDate}
                  </span>
                </div>

                <div className="grid grid-cols-3 p-1 rounded-xl bg-slate-100 dark:bg-[#121216] gap-1 max-w-full overflow-x-auto scrollbar-none">
                  {(
                    [
                      { id: '1m', label: '1 Month' },
                      { id: '3m', label: '3 Months' },
                      { id: '6m', label: '6 Months' }
                    ] as const
                  ).map(preset => (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => handleSelectFollowUpPreset(preset.id)}
                      className={`py-1 px-2 rounded-lg text-xs font-semibold transition cursor-pointer text-center whitespace-nowrap shrink-0 ${
                        followUpPreset === preset.id
                          ? 'bg-white dark:bg-[#24242B] text-slate-900 dark:text-white shadow-2xs'
                          : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="text-[11px] font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                      Follow-up Date
                    </label>
                    <DentalDatePicker
                      value={followUpDate}
                      onChange={e => handleCustomFollowUpDateChange(e.target.value)}
                      className={`${DENTAL_INPUT_CLASS} px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#1C1C22] tabular-nums`}
                    />
                  </div>

                  <div>
                    <label className="text-[11px] font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                      Preferred Time
                    </label>
                    <input
                      type="time"
                      value={followUpTime}
                      onChange={e => handleFollowUpTimeChange(e.target.value)}
                      className={`${DENTAL_INPUT_CLASS} px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#1C1C22] tabular-nums`}
                    />
                  </div>

                  <div className="col-span-2">
                    <label className="text-[11px] font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                      Reason / Procedure
                    </label>
                    <DentalSelect
                      value={isCustomReason ? '__custom__' : followUpReason}
                      onChange={val => {
                        if (val === '__custom__') {
                          setIsCustomReason(true);
                          handleFollowUpReasonChange('');
                        } else {
                          setIsCustomReason(false);
                          handleFollowUpReasonChange(val);
                        }
                      }}
                      searchable
                      searchPlaceholder="Search follow-up reason"
                      ariaLabel="Follow-up reason"
                      size="sm"
                      triggerClassName="w-full bg-white dark:bg-[#1C1C22]"
                      options={[
                        ...(completingAppointment.reasonForVisit
                          ? [
                              {
                                value: `Follow-up: ${completingAppointment.reasonForVisit}`,
                                label: `Follow-up: ${completingAppointment.reasonForVisit}`
                              }
                            ]
                          : []),
                        ...DENTAL_FOLLOWUP_REASONS.filter(
                          r => r !== `Follow-up: ${completingAppointment.reasonForVisit}`
                        ).map(reason => ({ value: reason, label: reason })),
                        { value: '__custom__', label: 'Other (Enter custom reason)' }
                      ]}
                    />

                    {isCustomReason && (
                      <input
                        type="text"
                        value={followUpReason}
                        onChange={e => handleFollowUpReasonChange(e.target.value)}
                        placeholder="Type custom follow-up procedure"
                        className={`${DENTAL_INPUT_CLASS} mt-1.5 px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#1C1C22]`}
                        autoFocus
                      />
                    )}
                  </div>
                </div>
              </div>
            )}

            {completionOption !== 'complete_only' && (
              <div className="space-y-1">
                <div className="flex items-center justify-between">
                  <label className="text-[11px] font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                    <MessageCircle className="w-3.5 h-3.5 text-emerald-600" />
                    <span>WhatsApp Message Preview</span>
                  </label>
                  <span className="text-[11px] text-slate-400">Editable</span>
                </div>
                <textarea
                  rows={3}
                  value={customCompletionMessage}
                  onChange={e => setCustomCompletionMessage(e.target.value)}
                  className={`${DENTAL_INPUT_CLASS} leading-relaxed resize-none`}
                />
              </div>
            )}
          </div>
        )
      };
    }

    if (activeInspectorMode === 'assign_slot' && assigningSlotAppointment) {
      return {
        panelKey: `assign-${assigningSlotAppointment._id}`,
        title: 'Assign Slot & Confirm Booking',
        subtitle: assigningSlotAppointment.patientName,
        headerActions: undefined,
        footer: (
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setAssigningSlotAppointment(null)}
              className="px-4 py-2 rounded-xl border border-slate-200 dark:border-white/15 hover:bg-slate-100 dark:hover:bg-white/10 text-slate-600 dark:text-slate-300 font-semibold cursor-pointer text-xs"
            >
              Cancel
            </button>
            <button
              type="submit"
              form="assign-slot-form"
              disabled={isSubmittingAssignSlot}
              className="px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-semibold transition cursor-pointer flex items-center gap-1.5 text-xs disabled:opacity-40"
            >
              {isSubmittingAssignSlot ? (
                <RefreshCw className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <CheckCircle2 className="w-3.5 h-3.5" />
              )}
              <span>{isSubmittingAssignSlot ? 'Assigning...' : 'Assign Slot & Confirm'}</span>
            </button>
          </div>
        ),
        content: (
          <div className="space-y-4 text-xs">
            <div className="p-3 rounded-xl bg-teal-500/8 dark:bg-teal-500/12 space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <div className="font-bold text-slate-900 dark:text-white text-sm truncate">
                  {assigningSlotAppointment.patientName}
                </div>
                <span className="text-[11px] font-semibold text-amber-700 dark:text-amber-300 shrink-0">
                  {assigningSlotAppointment.preferredSlot
                    ? `${assigningSlotAppointment.preferredSlot.charAt(0).toUpperCase() + assigningSlotAppointment.preferredSlot.slice(1)} Slot`
                    : 'Slot Request'}
                </span>
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums flex items-center gap-1.5">
                <Phone className="w-3 h-3 text-slate-400" />
                <span>{formatPatientPhone(assigningSlotAppointment.patientPhone, maskPatientPii)}</span>
                {assigningSlotAppointment.source && (
                  <span className="capitalize">· Via {assigningSlotAppointment.source}</span>
                )}
              </div>
              <div className="text-xs text-slate-700 dark:text-slate-300 pt-1 flex items-center justify-between">
                <span className="text-slate-500 dark:text-slate-400">Treatment</span>
                <span className="font-semibold">
                  {assigningSlotAppointment.reasonForVisit || 'General Consultation'}
                </span>
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Recommended Timings ({assigningSlotAppointment.preferredSlot || 'Preferred'})
                </label>
                <span className="text-[11px] text-slate-400">Click to fill</span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {getSuggestedSlotChips(assigningSlotAppointment.preferredSlot).map(slotTime => (
                  <button
                    key={slotTime}
                    type="button"
                    onClick={() => setAssignSlotForm({ ...assignSlotForm, time: slotTime })}
                    className={`px-2.5 py-1 rounded-lg text-xs tabular-nums font-semibold transition cursor-pointer ${
                      assignSlotForm.time === slotTime
                        ? 'bg-teal-600 text-white'
                        : 'bg-slate-100 dark:bg-[#24242B] hover:bg-slate-200 dark:hover:bg-white/10 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    {slotTime}
                  </button>
                ))}
              </div>
            </div>

            <form id="assign-slot-form" onSubmit={handleAssignSlotSubmit} className="space-y-3.5">
              <div className="grid grid-cols-2 gap-2.5">
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Date
                  </label>
                  <DentalDatePicker
                    required
                    value={assignSlotForm.date}
                    onChange={e => setAssignSlotForm({ ...assignSlotForm, date: e.target.value })}
                    className={`${DENTAL_INPUT_CLASS} px-2.5 tabular-nums`}
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Start Time
                  </label>
                  <input
                    type="time"
                    step={300}
                    required
                    value={assignSlotForm.time}
                    onChange={e => setAssignSlotForm({ ...assignSlotForm, time: e.target.value })}
                    className={`${DENTAL_INPUT_CLASS} px-2.5 tabular-nums`}
                  />
                </div>
              </div>

              <SubHourScheduleControls
                timeStr={assignSlotForm.time}
                durationMinutes={Number(assignSlotForm.durationMinutes) || 30}
                onChangeTime={nextTime => setAssignSlotForm({ ...assignSlotForm, time: nextTime })}
                onChangeDuration={nextDuration =>
                  setAssignSlotForm({ ...assignSlotForm, durationMinutes: nextDuration })
                }
                isQuarterBusy={(startMin, dur) => {
                  const avail = getAvailableRoomsForSlot(
                    assignSlotForm.date,
                    formatMinutesToHHMM(startMin),
                    dur,
                    assigningSlotAppointment._id
                  );
                  return assignSlotForm.chairId
                    ? !avail.some(r => r.id === assignSlotForm.chairId)
                    : avail.length === 0;
                }}
                inputClassName={`${DENTAL_INPUT_CLASS} px-2.5`}
              />

              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Attending Doctor
                </label>
                <DentalSelect
                  value={assignSlotForm.doctorId}
                  onChange={val => {
                    const doc = liveDoctors.find(d => d.id === val);
                    setAssignSlotForm({
                      ...assignSlotForm,
                      doctorId: val,
                      doctorName: doc?.name || assignSlotForm.doctorName
                    });
                  }}
                  searchable={liveDoctors.length > 5}
                  searchPlaceholder="Search doctors"
                  ariaLabel="Attending doctor for slot"
                  triggerClassName="w-full"
                  options={
                    liveDoctors.length === 0
                      ? [{ value: defaultDoctor.id, label: defaultDoctor.name }]
                      : liveDoctors.map(doc => ({
                          value: doc.id,
                          label: doc.name,
                          sublabel: doc.specialty
                        }))
                  }
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block">
                  Operatory Room
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {dayGridChairs.map(room => {
                    const isSelected = assignSlotForm.chairId === room.id;
                    return (
                      <button
                        key={room.id}
                        type="button"
                        onClick={() =>
                          setAssignSlotForm({
                            ...assignSlotForm,
                            chairId: room.id,
                            doctorId: room.doctorId,
                            doctorName: room.doctor
                          })
                        }
                        className={`p-2.5 rounded-xl border text-left transition cursor-pointer ${
                          isSelected
                            ? 'border-slate-900/40 dark:border-white/40 bg-slate-100/90 dark:bg-white/[0.08]'
                            : 'border-slate-200 dark:border-white/15 bg-white dark:bg-[#24242B] hover:border-slate-300'
                        }`}
                      >
                        <div className="font-semibold text-xs text-slate-900 dark:text-white truncate">
                          {room.name}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                          {room.doctor}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div
                onClick={() =>
                  setAssignSlotForm({
                    ...assignSlotForm,
                    sendWhatsAppConfirmation: !assignSlotForm.sendWhatsAppConfirmation
                  })
                }
                className="flex items-center justify-between gap-3 p-3 rounded-xl bg-slate-50 dark:bg-[#24242B] cursor-pointer select-none"
              >
                <div className="min-w-0">
                  <span className="font-semibold text-slate-900 dark:text-white text-xs block">
                    Send instant WhatsApp confirmation
                  </span>
                  <span className="text-[11px] text-slate-400 block truncate">
                    Dispatches slot details to{' '}
                    {formatPatientPhone(assigningSlotAppointment.patientPhone, maskPatientPii)}
                  </span>
                </div>
                <TahoeSwitch
                  checked={assignSlotForm.sendWhatsAppConfirmation}
                  onChange={(next) =>
                    setAssignSlotForm({
                      ...assignSlotForm,
                      sendWhatsAppConfirmation: next
                    })
                  }
                  label="Send instant WhatsApp confirmation"
                  size="mini"
                  accent="emerald"
                />
              </div>
            </form>
          </div>
        )
      };
    }

    if (activeInspectorMode === 'edit' && editingAppointment) {
      return {
        panelKey: `edit-${editingAppointment._id}`,
        title: 'Edit Appointment',
        subtitle: editingAppointment.patientName,
        headerActions: (
          <button
            type="button"
            onClick={(e) => handleDeleteAppointment(editingAppointment, e)}
            className="px-2.5 py-1 rounded-lg text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 text-xs font-semibold transition cursor-pointer inline-flex items-center gap-1"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Delete</span>
          </button>
        ),
        footer: undefined,
        content: renderAppointmentScheduleForm('edit')
      };
    }

    if (activeInspectorMode === 'new_booking') {
      return {
        panelKey: 'new-booking',
        title: 'New Appointment Booking',
        subtitle: 'Schedule confirmed visit with attending doctor & chair',
        headerActions: undefined,
        footer: undefined,
        content: renderAppointmentScheduleForm('new')
      };
    }

    if (activeInspectorMode === 'details' && liveSelectedAppointment) {
      const appt = liveSelectedAppointment;
      const statusInfo = getStatusPresentation(appt);
      const isCompleted = appt.status === 'completed';
      const isCancelled = appt.status === 'cancelled';
      const isSlotRequest = appt.status === 'requested' || !appt.slotAssigned;

      return {
        panelKey: `details-${appt._id}`,
        title: appt.patientName,
        subtitle: `${formatPatientPhone(appt.patientPhone, maskPatientPii)} · ${statusInfo.label}`,
        headerActions: (
          <button
            type="button"
            onClick={() => handleOpenEdit(appt)}
            className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-white/10 hover:bg-slate-100 dark:hover:bg-white/10 text-slate-700 dark:text-zinc-200 text-xs font-medium flex items-center gap-1 cursor-pointer transition"
          >
            <Edit2 className="w-3 h-3" />
            <span>Edit</span>
          </button>
        ),
        footer: (
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              {!isCompleted && !isCancelled && (
                <button
                  type="button"
                  onClick={(e) => handleCancelAppointment(appt, e)}
                  className="px-2.5 py-1.5 rounded-xl text-rose-600 hover:bg-rose-500/10 text-xs font-semibold transition cursor-pointer"
                >
                  Cancel
                </button>
              )}
              <button
                type="button"
                onClick={(e) => handleDeleteAppointment(appt, e)}
                className="px-2.5 py-1.5 rounded-xl text-rose-600 hover:bg-rose-500/10 text-xs font-semibold transition cursor-pointer flex items-center gap-1"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Delete</span>
              </button>
            </div>

            <div className="flex items-center gap-2">
              {isSlotRequest ? (
                <button
                  type="button"
                  onClick={() => handleOpenAssignSlot(appt)}
                  className="px-3.5 py-1.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold transition cursor-pointer flex items-center gap-1.5"
                >
                  <Clock className="w-3.5 h-3.5" />
                  <span>Assign Slot</span>
                </button>
              ) : (
                !isCompleted &&
                !isCancelled && (
                  <>
                    {(appt.status === 'pending' || appt.status === 'booked') && (
                      <button
                        type="button"
                        onClick={() => handleConfirmBooking(appt)}
                        className="px-3 py-1.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold transition cursor-pointer flex items-center gap-1.5"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Confirm</span>
                      </button>
                    )}
                    {appt.status === 'confirmed' && (
                      <button
                        type="button"
                        onClick={() => handleCheckInAppointment(appt)}
                        className="px-3 py-1.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold transition cursor-pointer"
                      >
                        Check In
                      </button>
                    )}
                    {appt.status === 'checked_in' && (
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            await onUpdateStatus(appt._id, 'in_process');
                            showToast(`${appt.patientName} moved to In Chair`);
                          } catch (err: unknown) {
                            showToast(`Could not start chair: ${getErrorMessage(err, 'Request failed')}`);
                          }
                        }}
                        className="px-3 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold transition cursor-pointer"
                      >
                        In Chair
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleOpenCompleteVisit(appt)}
                      className="px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold transition cursor-pointer flex items-center gap-1.5"
                    >
                      <FileText className="w-3.5 h-3.5" />
                      <span>Complete Visit</span>
                    </button>
                  </>
                )
              )}
            </div>
          </div>
        ),
        content: (
          <div className="space-y-4 text-xs">
            <div className="grid grid-cols-2 gap-2.5">
              <div className="p-3 rounded-xl bg-slate-50/90 dark:bg-white/[0.04] space-y-0.5">
                <span className="text-[11px] text-slate-500 font-medium">Date & Time</span>
                <div className="font-bold text-slate-800 dark:text-slate-100 tabular-nums">
                  {formatDateDisplay(appt.scheduledTime)}
                </div>
                <div className="text-[11px] tabular-nums text-teal-600 dark:text-teal-400">
                  {isSlotRequest && appt.preferredSlot
                    ? `${appt.preferredSlot.charAt(0).toUpperCase() + appt.preferredSlot.slice(1)} Slot`
                    : `${formatTimeDisplay(appt.scheduledTime)} (${appt.durationMinutes || 30} mins)`}
                </div>
              </div>

              <div className="p-3 rounded-xl bg-slate-50/90 dark:bg-white/[0.04] space-y-0.5">
                <span className="text-[11px] text-slate-500 font-medium">Doctor & Operatory</span>
                <div className="font-bold text-slate-800 dark:text-slate-100 truncate">
                  {appt.doctorName || defaultDoctor.name}
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                  {getChairDisplayName(appt.chairId)}
                </div>
              </div>

              <div className="col-span-2 p-3 rounded-xl bg-slate-50/90 dark:bg-white/[0.04] space-y-1">
                <span className="text-[11px] text-slate-500 font-medium">Procedure / Service</span>
                <div className="font-bold text-slate-800 dark:text-slate-100">
                  {appt.reasonForVisit || 'General Consultation'}
                </div>
                {appt.notes && (
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 pt-0.5 leading-relaxed">
                    {appt.notes}
                  </div>
                )}
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Clinical & Billing Actions
              </div>
              <div className="grid grid-cols-2 gap-2">
                {onSelectPatientChart && (
                  <button
                    type="button"
                    onClick={() => {
                      onSelectPatientChart({
                        customerId: appt.customerId,
                        patientName: appt.patientName,
                        patientPhone: appt.patientPhone,
                        doctorName: appt.doctorName
                      });
                      setSelectedAppointment(null);
                    }}
                    className="px-3 py-2 rounded-xl bg-slate-100 dark:bg-white/[0.06] hover:bg-slate-200 dark:hover:bg-white/10 font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-2 transition cursor-pointer"
                  >
                    <Layers className="w-3.5 h-3.5 text-teal-600 shrink-0" />
                    <span className="truncate">Open Chart</span>
                  </button>
                )}

                {onNavigateToPrescriptions && (
                  <button
                    type="button"
                    onClick={() => {
                      onNavigateToPrescriptions({
                        customerId: appt.customerId,
                        patientName: appt.patientName,
                        patientPhone: appt.patientPhone
                      });
                      setSelectedAppointment(null);
                    }}
                    className="px-3 py-2 rounded-xl bg-slate-100 dark:bg-white/[0.06] hover:bg-slate-200 dark:hover:bg-white/10 font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-2 transition cursor-pointer"
                  >
                    <Pill className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                    <span className="truncate">Write Prescription</span>
                  </button>
                )}

                {appt.invoiceId ? (
                  <div className="px-3 py-2 rounded-xl bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 font-semibold flex items-center gap-2">
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">Invoice Billed</span>
                  </div>
                ) : (
                  onOpenPos &&
                  !isCancelled && (
                    <button
                      type="button"
                      onClick={() => {
                        triggerAppointmentPos(appt);
                        setSelectedAppointment(null);
                      }}
                      className="px-3 py-2 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 hover:bg-black dark:hover:bg-zinc-200 font-semibold flex items-center gap-2 transition cursor-pointer"
                    >
                      <CreditCard className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">Bill in POS</span>
                    </button>
                  )
                )}

                {onOpenWhatsApp && (
                  <button
                    type="button"
                    onClick={() => {
                      onOpenWhatsApp({
                        name: appt.patientName,
                        phone: appt.patientPhone,
                        customerId: appt.customerId
                      });
                      setSelectedAppointment(null);
                    }}
                    className="px-3 py-2 rounded-xl bg-slate-100 dark:bg-white/[0.06] hover:bg-slate-200 dark:hover:bg-white/10 font-semibold text-emerald-700 dark:text-emerald-400 flex items-center gap-2 transition cursor-pointer"
                  >
                    <MessageCircle className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">WhatsApp Chat</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        )
      };
    }

    return null;
  })();

  return (
    <MotionConfig reducedMotion="user">
      <div className="flex-1 min-w-0 flex flex-col h-full overflow-hidden bg-[#fafafa] dark:bg-[#121216] font-sans">
        <div className="@container w-full min-w-0 flex-1 min-h-0 flex flex-col overflow-hidden">
        {/* Top Unified Appointments Header */}
        <div className="px-3 @[640px]:px-6 py-3 bg-white dark:bg-[#1C1C22] border-b border-slate-200/80 dark:border-white/10 flex flex-col gap-2.5 shrink-0">
          {activeDayHoliday && (
            <div className="px-3 py-2 rounded-xl bg-amber-50 dark:bg-amber-950/30 flex items-center justify-between gap-2 text-xs text-amber-800 dark:text-amber-200">
              <div className="flex items-center gap-2 font-semibold">
                <CalendarOff className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                <span>
                  Clinic Closed on Selected Date: {activeDayHoliday.name} (Public online booking is
                  blocked)
                </span>
              </div>
              <button
                type="button"
                onClick={() => {
                  setConfigModalTab('holidays');
                  setIsConfigModalOpen(true);
                }}
                className="text-[11px] font-bold underline cursor-pointer shrink-0"
              >
                Manage Holidays
              </button>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2.5 w-full min-w-0">
            {/* View Mode Segmented Control: Table | Calendar | Recalls */}
            <DentalSegmentedControl
              layoutId="dental-appointments-view-mode"
              ariaLabel="Appointments workspace view"
              compact={filterController.isToolbarCompact}
              value={viewMode}
              onChange={handleViewModeChange}
              options={[
                {
                  value: 'table',
                  ariaLabel: 'Table view',
                  label: (
                    <>
                      <TableIcon className="w-3.5 h-3.5 shrink-0" />
                      <span>Table</span>
                    </>
                  )
                },
                {
                  value: 'calendar',
                  ariaLabel: 'Calendar view',
                  label: (
                    <>
                      <CalendarDays className="w-3.5 h-3.5 shrink-0" />
                      <span>Calendar</span>
                    </>
                  )
                },
                {
                  value: 'recalls',
                  ariaLabel: 'Recalls view',
                  label: (
                    <>
                      <BellRing className="w-3.5 h-3.5 shrink-0" />
                      <span>Recalls</span>
                    </>
                  )
                }
              ]}
            />

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {/* Send Booking Link Button + Portal Anchored Popover */}
                <button
                  ref={bookingLinkTriggerRef}
                  type="button"
                  onClick={() => {
                    if (isBookingLinkPopoverOpen) {
                      setIsBookingLinkPopoverOpen(false);
                      return;
                    }
                    const darkDetected = Boolean(
                      bookingLinkTriggerRef.current?.closest('.dark') ||
                        (typeof document !== 'undefined' &&
                          document.documentElement.classList.contains('dark'))
                    );
                    setIsPopoverDark(darkDetected);
                    const pos = computeBookingPopoverPos();
                    if (!pos) return;
                    setBookingPopoverPos(pos);
                    setIsBookingLinkPopoverOpen(true);
                  }}
                  aria-expanded={isBookingLinkPopoverOpen}
                  className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-[#24242B] hover:border-slate-300 dark:hover:border-white/25 text-slate-700 dark:text-slate-200 text-xs font-semibold transition cursor-pointer whitespace-nowrap shrink-0"
                  title="Send or copy public booking link"
                >
                  <Send className="w-3.5 h-3.5 text-teal-600 shrink-0" />
                  <span className="hidden @[520px]:inline">Send Booking Link</span>
                  <span className="@[520px]:hidden">Link</span>
                </button>

              {typeof document !== 'undefined' &&
                createPortal(
                  <AnimatePresence>
                    {isBookingLinkPopoverOpen && bookingPopoverPos && (
                      <div className={isPopoverDark ? 'dark' : ''}>
                        <motion.div
                          ref={bookingLinkPopoverRef}
                          initial={{ opacity: 0, y: -4, scale: 0.98 }}
                          animate={{ opacity: 1, y: 0, scale: 1 }}
                          exit={{ opacity: 0, y: -3, scale: 0.98 }}
                          transition={POPOVER_SPRING}
                          style={{
                            top: `${bookingPopoverPos.top}px`,
                            left: `${bookingPopoverPos.left}px`,
                            width: `${bookingPopoverPos.width}px`
                          }}
                          className="dental-os-root fixed z-[140] p-3.5 rounded-2xl salon-liquid-glass space-y-3"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <div className="text-xs font-bold text-slate-900 dark:text-white">
                                Send Booking Link
                              </div>
                              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                                Dispatch via WhatsApp or copy clinic URL
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => setIsBookingLinkPopoverOpen(false)}
                              aria-label="Close popover"
                              className="p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>

                          <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl bg-slate-100 dark:bg-[#121216] text-[11px]">
                            <span className="text-slate-600 dark:text-slate-300 truncate">
                              {publicBookingUrl}
                            </span>
                            <button
                              type="button"
                              onClick={handleCopyBookingLink}
                              className="text-teal-600 dark:text-teal-400 font-semibold flex items-center gap-1 shrink-0 cursor-pointer hover:underline"
                            >
                              <Copy className="w-3 h-3" />
                              <span>Copy</span>
                            </button>
                          </div>

                          <form onSubmit={handleSendBookingLink} className="space-y-2 text-xs">
                            <input
                              type="text"
                              placeholder="Patient Name (optional)"
                              value={quickPatientName}
                              onChange={e => setQuickPatientName(e.target.value)}
                              className={`${DENTAL_INPUT_CLASS} py-1.5`}
                            />
                            <input
                              type="tel"
                              placeholder="WhatsApp Phone (leave empty to copy)"
                              value={quickPatientPhone}
                              onChange={e => setQuickPatientPhone(e.target.value)}
                              className={`${DENTAL_INPUT_CLASS} py-1.5 tabular-nums`}
                            />
                            <button
                              type="submit"
                              disabled={isSendingLink}
                              className="w-full py-2 rounded-xl bg-teal-600 hover:bg-teal-700 disabled:opacity-50 text-white font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition"
                            >
                              {isSendingLink ? (
                                <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                              ) : (
                                <Send className="w-3.5 h-3.5" />
                              )}
                              <span>
                                {isSendingLink
                                  ? 'Sending...'
                                  : quickPatientPhone.trim()
                                  ? 'Send via WhatsApp'
                                  : 'Copy Public Link'}
                              </span>
                            </button>
                          </form>
                        </motion.div>
                      </div>
                    )}
                  </AnimatePresence>,
                  document.body
                )}

              {/* Chairs & Holidays Config Button (Hidden below @[900px], available in Tools menu) */}
              <button
                type="button"
                onClick={() => {
                  setConfigModalTab('chairs');
                  setIsConfigModalOpen(true);
                }}
                className="hidden @[900px]:flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-[#24242B] hover:border-slate-300 dark:hover:border-white/25 text-slate-700 dark:text-slate-200 text-xs font-semibold transition cursor-pointer whitespace-nowrap shrink-0"
                title="Configure Operatory Chairs & Holidays"
              >
                <Armchair className="w-3.5 h-3.5 text-teal-600 shrink-0" />
                <span>Chairs & Holidays</span>
              </button>

              {/* Export Schedule CSV */}
              <button
                type="button"
                onClick={handleExportScheduleCsv}
                className="hidden @[900px]:flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-[#24242B] hover:border-slate-300 dark:hover:border-white/25 text-slate-700 dark:text-slate-200 text-xs font-semibold transition cursor-pointer whitespace-nowrap shrink-0"
                title="Export Schedule CSV"
              >
                <Download className="w-3.5 h-3.5 text-teal-600 shrink-0" />
                <span>Export CSV</span>
              </button>

              {/* Tools Menu (Sweeps, Reload Week, CSV, Chairs, Holidays) */}
              <DentalActionMenu
                ariaLabel="Schedule tools"
                buttonClassName="w-8 h-8 rounded-lg bg-white dark:bg-[#24242B]"
                items={toolbarToolsMenuItems}
              />

              {/* Primary CTA: + New Booking */}
              <button
                type="button"
                onClick={() => openNewBookingInspector()}
                className="flex items-center gap-1.5 px-3 @[640px]:px-3.5 py-1.5 bg-teal-600 hover:bg-teal-700 text-white rounded-lg text-xs font-semibold transition cursor-pointer whitespace-nowrap shrink-0"
              >
                <Plus className="w-3.5 h-3.5 shrink-0" />
                <span>New Booking</span>
              </button>
            </div>
          </div>

          {/* Reload Week / Automation Banner */}
          {reloadBanner && (
            <div className="flex items-center justify-between px-3 py-2 bg-teal-50 dark:bg-teal-950/40 rounded-xl text-xs text-teal-800 dark:text-teal-200">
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

          {/* Calendar-Specific Navigation & Controls */}
          {viewMode === 'calendar' && (
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <>
                {/* Desktop Calendar Subheader */}
                <div className="hidden @[760px]:flex items-center justify-between gap-2 w-full">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <button
                      type="button"
                      onClick={handleJumpToToday}
                      className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-[#24242B] hover:bg-slate-50 dark:hover:bg-white/10 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer transition whitespace-nowrap shrink-0"
                    >
                      Today
                    </button>

                    <div className="flex items-center gap-0.5 bg-white dark:bg-[#24242B] border border-slate-200 dark:border-white/10 rounded-lg p-0.5 min-w-0">
                      <button
                        type="button"
                        onClick={() => handleShiftCalendar('prev')}
                        className="p-1 rounded text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/10 transition cursor-pointer shrink-0"
                        title="Previous"
                      >
                        <ChevronLeft className="w-3.5 h-3.5" />
                      </button>
                      <span className="px-2 font-semibold text-slate-900 dark:text-white whitespace-nowrap min-w-32 text-center text-xs truncate">
                        {calendarScale === 'day'
                          ? dayHeadingLabel
                          : calendarScale === 'week'
                          ? weekHeadingLabel
                          : monthHeadingLabel}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleShiftCalendar('next')}
                        className="p-1 rounded text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/10 transition cursor-pointer shrink-0"
                        title="Next"
                      >
                        <ChevronRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <DentalSegmentedControl
                      layoutId="dental-calendar-scale-desktop"
                      ariaLabel="Calendar scale"
                      compact={filterController.isToolbarCompact}
                      value={calendarScale}
                      onChange={handleCalendarScaleChange}
                      options={[
                        { value: 'day', label: 'Day' },
                        { value: 'week', label: 'Week' },
                        { value: 'month', label: 'Month' }
                      ]}
                    />

                    <DentalSelect
                      value={doctorFilter}
                      onChange={setDoctorFilter}
                      searchable={liveDoctors.length > 6}
                      searchPlaceholder="Search doctors"
                      align="right"
                      size="sm"
                      ariaLabel="Filter calendar by doctor"
                      minMenuWidth={180}
                      triggerClassName="bg-white dark:bg-[#24242B] rounded-lg whitespace-nowrap max-w-[170px]"
                      options={[
                        { value: 'all', label: 'All Doctors' },
                        ...liveDoctors.map(doc => ({
                          value: doc.id,
                          label: doc.name,
                          sublabel: doc.specialty
                        }))
                      ]}
                    />

                    <button
                      type="button"
                      onClick={onRefresh}
                      className="p-1.5 bg-white dark:bg-[#24242B] border border-slate-200 dark:border-white/10 hover:bg-slate-50 dark:hover:bg-white/10 rounded-lg text-xs font-medium text-slate-700 dark:text-slate-300 transition cursor-pointer shrink-0"
                      title="Refresh Appointments"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
                    </button>
                  </div>
                </div>

                {/* Mobile Dedicated Calendar Subheader */}
                <div className="@[760px]:hidden flex flex-col gap-2 w-full">
                  <div className="flex items-center gap-2">
                    <div className="flex-1 min-w-0">
                      <DentalSegmentedControl
                        equalWidth
                        layoutId="dental-calendar-scale-mobile"
                        ariaLabel="Calendar scale"
                        value={calendarScale}
                        onChange={handleCalendarScaleChange}
                        options={[
                          { value: 'day', label: 'Day' },
                          { value: 'week', label: 'Week' },
                          { value: 'month', label: 'Month' }
                        ]}
                      />
                    </div>

                    <button
                      type="button"
                      onClick={onRefresh}
                      className="p-2 bg-white dark:bg-[#24242B] border border-slate-200 dark:border-white/10 hover:bg-slate-50 rounded-xl text-slate-700 dark:text-slate-300 transition cursor-pointer shrink-0"
                      title="Refresh Appointments"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
                    </button>
                  </div>

                  <div className="flex items-center justify-between bg-white dark:bg-[#24242B] border border-slate-200/80 dark:border-white/10 rounded-xl p-1">
                    <button
                      type="button"
                      onClick={() => handleShiftCalendar('prev')}
                      className="p-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/10 transition cursor-pointer"
                      title="Previous"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>

                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-slate-900 dark:text-white text-xs truncate max-w-[180px]">
                        {calendarScale === 'day'
                          ? dayHeadingLabel
                          : calendarScale === 'week'
                          ? weekHeadingLabel
                          : monthHeadingLabel}
                      </span>
                      <button
                        type="button"
                        onClick={handleJumpToToday}
                        className="px-2 py-0.5 rounded-md text-[11px] font-semibold bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-300 cursor-pointer"
                      >
                        Today
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleShiftCalendar('next')}
                      className="p-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/10 transition cursor-pointer"
                      title="Next"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </>
            </div>
          )}
        </div>

        {/* Main Workspace + Right Split Inspector Container */}
        <div
          className={`flex-1 min-h-0 flex items-stretch overflow-hidden ${
            activeInspectorMode ? 'lg:pr-5 lg:py-3' : ''
          }`}
        >
          <div className="flex-1 min-w-0 flex flex-col overflow-hidden">
            <div className="@container w-full min-w-0 flex-1 min-h-0 flex flex-col overflow-hidden">
            {/* WORKSPACE VIEW 1: TABLE / GRID / MOBILE AGENDA */}
            {viewMode === 'table' && (
              <div className="relative flex-1 min-h-0 flex items-stretch p-3 @[640px]:p-5 overflow-hidden">
                <DentalAdaptiveFilterDrawer
                  mode={filterController.mode}
                  isDockedOpen={filterController.isDockedOpen}
                  isOverlayOpen={filterController.isOverlayOpen}
                  onCloseOverlay={filterController.closeOverlay}
                  ariaLabel="Appointment Filters"
                >
                  <div className="flex flex-col h-full min-h-0 overflow-hidden">
                    <div className="p-3 pb-2.5 space-y-2.5 shrink-0">
                      <div className="flex items-center justify-between gap-2 px-0.5">
                        <h3 className="text-[13.5px] font-semibold tracking-tight text-slate-900 dark:text-white truncate">
                          Filters
                        </h3>
                        <div className="flex items-center gap-1 shrink-0">
                          {(activeTableFilterCount > 0 || searchTerm.trim() !== '') && (
                            <button
                              type="button"
                              onClick={handleResetTableFilters}
                              className="text-[11px] font-medium text-teal-700 dark:text-teal-400 hover:underline px-1.5 py-0.5 rounded-lg cursor-pointer"
                            >
                              Reset
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={
                              filterController.mode === 'docked'
                                ? filterController.toggleFilters
                                : filterController.closeOverlay
                            }
                            title="Close Filters Sidebar"
                            aria-label="Close Filters Sidebar"
                            className="w-7 h-7 rounded-xl inline-flex items-center justify-center text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-white hover:bg-white/70 dark:hover:bg-white/[0.08] transition cursor-pointer"
                          >
                            {filterController.mode === 'docked' ? (
                              <PanelLeftClose className="w-3.5 h-3.5" />
                            ) : (
                              <X className="w-3.5 h-3.5" />
                            )}
                          </button>
                        </div>
                      </div>

                      <DentalToolbarSearch
                        value={searchTerm}
                        onChange={val => {
                          setSearchTerm(val);
                          setTablePage(1);
                        }}
                        placeholder="Search name or phone..."
                        enableSlashShortcut={
                          filterController.isFilterVisible && filterController.mode !== 'mobile'
                        }
                        className="w-full"
                      />
                    </div>

                    <div className="px-3 pt-1 pb-3 space-y-2.5 min-h-0 overflow-y-auto overscroll-contain scrollbar-none">
                      <DentalFilterDisclosureSection
                        title="Visit Date"
                        summary={selectedDateFilter || undefined}
                        isOpen={openFilterSections.date}
                        onToggle={() =>
                          setOpenFilterSections(prev => ({ ...prev, date: !prev.date }))
                        }
                      >
                        <div className="px-1 py-1 space-y-1.5">
                          <DentalDatePicker
                            value={selectedDateFilter}
                            onChange={e => {
                              setSelectedDateFilter(e.target.value);
                              setTablePage(1);
                            }}
                            aria-label="Filter appointments by date"
                            className="w-full px-2.5 py-1.5 rounded-xl text-xs font-medium border border-slate-200/90 dark:border-white/12 bg-white/90 dark:bg-[#24242B] text-slate-700 dark:text-zinc-200 tabular-nums focus:outline-none"
                          />
                          {selectedDateFilter && (
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedDateFilter('');
                                setTablePage(1);
                              }}
                              className="text-[11px] font-medium text-teal-700 dark:text-teal-400 hover:underline cursor-pointer"
                            >
                              Show All Dates
                            </button>
                          )}
                        </div>
                      </DentalFilterDisclosureSection>

                      <DentalFilterDisclosureSection
                        title="Status"
                        summary={statusFilter !== 'all' ? statusFilter : undefined}
                        isOpen={openFilterSections.status}
                        onToggle={() =>
                          setOpenFilterSections(prev => ({ ...prev, status: !prev.status }))
                        }
                      >
                        <div className="space-y-0.5">
                          {[
                            { value: 'all', label: 'All Status' },
                            { value: 'requested', label: 'Slot Requested' },
                            { value: 'booked', label: 'Booked' },
                            { value: 'confirmed', label: 'Confirmed' },
                            { value: 'checked_in', label: 'Checked In' },
                            { value: 'in_process', label: 'In Chair' },
                            { value: 'completed', label: 'Completed' },
                            { value: 'cancelled', label: 'Cancelled' }
                          ].map(opt => {
                            const count = uniqueAppointments.filter(a => {
                              if (opt.value === 'all') return true;
                              if (opt.value === 'booked')
                                return a.status === 'pending' || a.status === 'booked';
                              return a.status === opt.value;
                            }).length;
                            const active = statusFilter === opt.value;
                            return (
                              <button
                                key={opt.value}
                                type="button"
                                onClick={() => {
                                  setStatusFilter(opt.value);
                                  setTablePage(1);
                                }}
                                className={`w-full min-h-[30px] px-2.5 py-1.5 rounded-xl flex items-center justify-between text-left text-[12.5px] transition cursor-pointer ${
                                  active
                                    ? 'bg-white/88 dark:bg-white/[0.11] text-[#0f766e] dark:text-teal-300 font-semibold shadow-[0_1px_3px_rgba(15,23,42,0.06),inset_0_1px_0_rgba(255,255,255,0.95)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.14)]'
                                    : 'text-slate-700 dark:text-slate-300 hover:bg-white/55 dark:hover:bg-white/[0.06]'
                                }`}
                              >
                                <span className="truncate">{opt.label}</span>
                                <span className="text-[11px] tabular-nums opacity-70">{count}</span>
                              </button>
                            );
                          })}
                        </div>
                      </DentalFilterDisclosureSection>

                      <DentalFilterDisclosureSection
                        title="Doctor"
                        summary={
                          doctorFilter !== 'all'
                            ? liveDoctors.find(d => d.id === doctorFilter)?.name || doctorFilter
                            : undefined
                        }
                        isOpen={openFilterSections.doctor}
                        onToggle={() =>
                          setOpenFilterSections(prev => ({ ...prev, doctor: !prev.doctor }))
                        }
                      >
                        <div className="space-y-0.5">
                          {[
                            { value: 'all', label: 'All Doctors' },
                            ...liveDoctors.map(doc => ({ value: doc.id, label: doc.name }))
                          ].map(opt => {
                            const count =
                              opt.value === 'all'
                                ? uniqueAppointments.length
                                : uniqueAppointments.filter(
                                    a => a.doctorId === opt.value || a.doctorName === opt.label
                                  ).length;
                            const active = doctorFilter === opt.value;
                            return (
                              <button
                                key={opt.value}
                                type="button"
                                onClick={() => {
                                  setDoctorFilter(opt.value);
                                  setTablePage(1);
                                }}
                                className={`w-full min-h-[30px] px-2.5 py-1.5 rounded-xl flex items-center justify-between text-left text-[12.5px] transition cursor-pointer ${
                                  active
                                    ? 'bg-white/88 dark:bg-white/[0.11] text-[#0f766e] dark:text-teal-300 font-semibold shadow-[0_1px_3px_rgba(15,23,42,0.06),inset_0_1px_0_rgba(255,255,255,0.95)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.14)]'
                                    : 'text-slate-700 dark:text-slate-300 hover:bg-white/55 dark:hover:bg-white/[0.06]'
                                }`}
                              >
                                <span className="truncate">{opt.label}</span>
                                <span className="text-[11px] tabular-nums opacity-70">{count}</span>
                              </button>
                            );
                          })}
                        </div>
                      </DentalFilterDisclosureSection>
                    </div>
                  </div>
                </DentalAdaptiveFilterDrawer>

                <div className="flex-1 min-w-0 flex flex-col min-h-0 overflow-hidden gap-3">
                  <DentalToolbarBar compact={activeInspectorMode !== null ? true : undefined} className="shrink-0">
                    <div className="flex items-center gap-2 min-w-0 flex-1">
                      {!filterController.isInlineDocked && (
                        <DentalFiltersToggleButton
                          isOpen={filterController.isFilterVisible}
                          compact={filterController.isToolbarCompact}
                          onClick={filterController.toggleFilters}
                          activeCount={activeTableFilterCount}
                        />
                      )}

                      {!filterController.isFilterVisible && (
                        <DentalToolbarSearch
                          value={searchTerm}
                          onChange={val => {
                            setSearchTerm(val);
                            setTablePage(1);
                          }}
                          placeholder="Search name or phone..."
                          compact={filterController.isToolbarCompact}
                          enableSlashShortcut={false}
                          className="w-32 @[520px]:w-44 @[760px]:w-52 min-w-[110px] max-w-full shrink"
                        />
                      )}

                      {(activeTableFilterCount > 0 || searchTerm.trim() !== '') && (
                        <button
                          type="button"
                          onClick={handleResetTableFilters}
                          className="text-xs font-medium text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer shrink-0"
                        >
                          Clear
                        </button>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0 ml-auto">
                      <DentalListPagination
                        totalItems={filteredAppointments.length}
                        currentPage={safeAppointmentsPage}
                        pageSize={appointmentsPageSize}
                        onPageChange={setTablePage}
                      />

                      <DentalToolbarOverflowMenu
                        compact={
                          filterController.isToolbarCompact || activeInspectorMode !== null
                            ? true
                            : undefined
                        }
                        items={[
                          {
                            id: 'refresh-appointments',
                            label: 'Refresh Appointments',
                            title: 'Refresh Appointments',
                            icon: (
                              <RefreshCw
                                className={`w-4 h-4 shrink-0 ${
                                  loading ? 'animate-spin text-teal-700 dark:text-teal-400' : ''
                                }`}
                              />
                            ),
                            onClick: onRefresh,
                          },
                        ]}
                        viewToggle={{
                          layoutId: 'dental-appointments-list-mode',
                          ariaLabel: 'Appointments table view mode',
                          value: tableViewMode,
                          onChange: (next) => setTableViewMode(next as DentalViewMode),
                          options: [
                            { value: 'table', label: 'Table View', icon: <TableIcon className="w-3.5 h-3.5 shrink-0" /> },
                            { value: 'grid', label: 'Grid View', icon: <LayoutGrid className="w-3.5 h-3.5 shrink-0" /> },
                          ],
                        }}
                      />
                    </div>
                  </DentalToolbarBar>

                  {selectedApptIds.length > 0 && (
                    <div className="p-3 bg-[#1C1C22] dark:bg-[#24242B] text-white rounded-2xl border border-slate-800 dark:border-white/15 flex flex-wrap items-center justify-between gap-3 shrink-0">
                      <div className="flex items-center gap-3">
                        <span className="text-teal-300 font-bold text-xs tabular-nums">
                          {selectedApptIds.length} Selected
                        </span>
                        <span className="text-xs text-slate-300 hidden @[560px]:inline">
                          {selectedApptIds.length} of {filteredAppointments.length} visible
                          appointments
                        </span>
                        <button
                          type="button"
                          onClick={toggleSelectAllFiltered}
                          className="text-xs font-semibold text-teal-400 hover:text-teal-300 underline cursor-pointer"
                        >
                          {isAllFilteredSelected
                            ? 'Deselect All'
                            : `Select All (${filteredAppointments.length})`}
                        </button>
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setSelectedApptIds([])}
                          className="px-3 py-1.5 rounded-xl border border-white/15 hover:bg-white/10 text-xs text-slate-300 font-medium transition cursor-pointer"
                        >
                          Clear Selection
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            setBatchDeleteAnchorEl(e.currentTarget);
                            setIsBatchDeleteModalOpen(true);
                          }}
                          className="px-4 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold transition flex items-center gap-1.5 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Delete Selected ({selectedApptIds.length})</span>
                        </button>
                      </div>
                    </div>
                  )}

                  <div className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden overscroll-contain scrollbar-none @container pb-2">
                    {pagedAppointments.length === 0 ? (
                      <div className="py-12 text-center text-slate-400 bg-white dark:bg-[#1C1C22] rounded-2xl border border-slate-200/80 dark:border-white/10 p-6 flex flex-col items-center justify-center gap-2">
                        <CalendarIcon className="w-8 h-8 text-slate-300 dark:text-slate-700 stroke-1" />
                        <span className="font-medium text-xs">
                          No clinic appointments match your filter criteria
                        </span>
                        {selectedDateFilter && (
                          <button
                            type="button"
                            onClick={() => setSelectedDateFilter('')}
                            className="text-xs text-teal-600 font-semibold hover:underline cursor-pointer"
                          >
                            Show all dates
                          </button>
                        )}
                      </div>
                    ) : tableViewMode === 'grid' ? (
                      <div className="grid grid-cols-1 @[540px]:grid-cols-2 @[860px]:grid-cols-3 gap-3">
                        {pagedAppointments.map(appt => renderAppointmentBlock(appt, false))}
                      </div>
                    ) : (
                      <>
                        {/* Desktop Table View */}
                        <div className="hidden @[560px]:block bg-white dark:bg-[#1C1C22] rounded-2xl border border-slate-200/80 dark:border-white/10 overflow-hidden">
                          <div className="overflow-x-auto scrollbar-none">
                            <table className="w-full text-left text-xs border-collapse">
                              <thead>
                                <tr className="border-b border-slate-100 dark:border-white/10 text-[11px] text-slate-500 dark:text-slate-400 font-semibold bg-slate-50/70 dark:bg-[#121216]">
                                  <th className="py-3 pl-4 pr-1.5 w-9">
                                    <input
                                      type="checkbox"
                                      checked={isAllFilteredSelected}
                                      ref={el => {
                                        if (el) el.indeterminate = isSomeFilteredSelected;
                                      }}
                                      onChange={toggleSelectAllFiltered}
                                      className={DENTAL_CHECKBOX_CLASS}
                                      title={isAllFilteredSelected ? 'Deselect all' : 'Select all'}
                                    />
                                  </th>
                                  <th className="py-3 px-2.5 @[780px]:px-4 font-semibold">
                                    Patient
                                  </th>
                                  <th className="py-3 px-2.5 @[780px]:px-4 font-semibold">
                                    Date & Time
                                  </th>
                                  <th className="hidden @[780px]:table-cell py-3 px-4 font-semibold">
                                    Slot
                                  </th>
                                  <th className="py-3 px-2.5 @[780px]:px-4 font-semibold">
                                    Service
                                  </th>
                                  <th className="py-3 px-2.5 @[780px]:px-4 font-semibold">
                                    Status
                                  </th>
                                  <th className="py-3 px-3 @[780px]:px-5 text-right font-semibold">
                                    Actions
                                  </th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-slate-100 dark:divide-white/10">
                                {pagedAppointments.map(appt => {
                                  const slot = getSlotLabel(appt.scheduledTime);
                                  const isSlotRequest =
                                    appt.status === 'requested' || !appt.slotAssigned;
                                  const isSelected = selectedApptIds.includes(appt._id);
                                  const isInspected = liveSelectedAppointment?._id === appt._id;
                                  const statusInfo = getStatusPresentation(appt);
                                  const slotLabel =
                                    isSlotRequest && appt.preferredSlot
                                      ? appt.preferredSlot.charAt(0).toUpperCase() +
                                        appt.preferredSlot.slice(1)
                                      : slot;

                                  return (
                                    <tr
                                      key={appt._id}
                                      onClick={() => openDetailsInspector(appt)}
                                      className={`transition cursor-pointer ${
                                        isInspected
                                          ? 'bg-teal-50/80 dark:bg-teal-950/30'
                                          : isSelected
                                          ? 'bg-teal-50/50 dark:bg-teal-950/20'
                                          : 'hover:bg-slate-50/70 dark:hover:bg-white/[0.03]'
                                      }`}
                                    >
                                      <td
                                        className="py-3 pl-4 pr-1.5 w-9"
                                        onClick={e => e.stopPropagation()}
                                      >
                                        <input
                                          type="checkbox"
                                          checked={isSelected}
                                          onChange={() => toggleSelectAppt(appt._id)}
                                          className={DENTAL_CHECKBOX_CLASS}
                                        />
                                      </td>

                                      <td className="py-3 px-2.5 @[780px]:px-4 min-w-0">
                                        <div className="font-semibold text-slate-900 dark:text-white text-xs break-words leading-snug">
                                          {appt.patientName}
                                        </div>
                                        <div className="text-[11px] text-slate-400 tabular-nums mt-0.5 break-words">
                                          {formatPatientPhone(appt.patientPhone, maskPatientPii)}
                                        </div>
                                      </td>

                                      <td className="py-3 px-2.5 @[780px]:px-4">
                                        <div className="flex items-center gap-1.5 text-slate-700 dark:text-slate-300 font-medium tabular-nums">
                                          <CalendarIcon className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                                          <span>{formatDateDisplay(appt.scheduledTime)}</span>
                                        </div>
                                        <div className="flex items-center gap-1.5 text-slate-400 tabular-nums text-[11px] mt-0.5">
                                          <Clock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                                          <span className="break-words">
                                            {isSlotRequest
                                              ? appt.preferredSlot
                                                ? `${appt.preferredSlot} Slot`
                                                : 'Slot Request'
                                              : formatTimeDisplay(appt.scheduledTime)}
                                            <span className="@[780px]:hidden"> · {slotLabel}</span>
                                          </span>
                                        </div>
                                      </td>

                                      <td className="hidden @[780px]:table-cell py-3 px-4 text-slate-600 dark:text-slate-400 font-medium break-words">
                                        {slotLabel}
                                      </td>

                                      <td className="py-3 px-2.5 @[780px]:px-4 text-slate-700 dark:text-slate-200 font-medium min-w-0">
                                        <div className="break-words leading-snug">
                                          {appt.reasonForVisit || 'Consultation'}
                                        </div>
                                        <div className="text-[11px] text-slate-400 break-words leading-snug mt-0.5">
                                          {getChairDisplayName(appt.chairId)} ·{' '}
                                          {appt.doctorName || defaultDoctor.name}
                                        </div>
                                      </td>

                                      <td className="py-3 px-2.5 @[780px]:px-4">
                                        <span className={`text-xs font-semibold ${statusInfo.textClass}`}>
                                          {statusInfo.label}
                                        </span>
                                      </td>

                                      <td
                                        className="py-3 px-3 @[780px]:px-5 text-right"
                                        onClick={e => e.stopPropagation()}
                                      >
                                        <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                                          {renderPrimaryAppointmentCta(appt)}
                                          <DentalActionMenu
                                            ariaLabel={`Actions for ${appt.patientName}`}
                                            items={buildAppointmentMenuItems(appt)}
                                          />
                                        </div>
                                      </td>
                                    </tr>
                                  );
                                })}
                              </tbody>
                            </table>
                          </div>
                        </div>

                        {/* Mobile Single Blocks View */}
                        <div className="@[560px]:hidden space-y-3">
                          <div className="flex items-center justify-between pb-1">
                            <span className="font-semibold text-slate-500 dark:text-slate-400 text-xs tabular-nums">
                              {filteredAppointments.length} Appointments
                            </span>

                            <DentalSegmentedControl
                              layoutId="dental-appointments-mobile-density"
                              ariaLabel="Card density"
                              value={mobileCardDensity}
                              onChange={setMobileCardDensity}
                              buttonClassName="px-2.5 py-1 text-[11px]"
                              options={[
                                { value: 'detailed', label: 'Detailed' },
                                { value: 'compact', label: 'Compact' }
                              ]}
                            />
                          </div>

                          {pagedAppointments.map(appt =>
                            renderAppointmentBlock(appt, mobileCardDensity === 'compact')
                          )}
                        </div>
                      </>
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* WORKSPACE VIEW 2: 6-MONTH HYGIENE RECALL QUEUE */}
            {viewMode === 'recalls' && (
              <div className="flex-1 overflow-y-auto p-4 @[640px]:p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3 bg-white dark:bg-[#1C1C22] rounded-2xl border border-slate-200/80 dark:border-white/10 p-4">
                  <div>
                    <h2 className="font-bold text-sm text-slate-900 dark:text-white flex items-center gap-2">
                      <BellRing className="w-4 h-4 text-teal-600 dark:text-teal-400" />
                      <span>6-Month Hygiene Recall Queue</span>
                      <span className="text-xs font-semibold text-teal-600 dark:text-teal-400 tabular-nums">
                        ({recallsTotalDue} Due)
                      </span>
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      Patients without a scaling or routine checkup visit in the past 180 days
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <DentalListPagination
                      totalItems={recalls.length}
                      currentPage={safeRecallsPage}
                      pageSize={recallsPageSize}
                      onPageChange={setRecallsPage}
                    />

                    <button
                      type="button"
                      onClick={loadRecalls}
                      disabled={recallsLoading}
                      className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#24242B] text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer flex items-center gap-1.5 whitespace-nowrap shrink-0"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${recallsLoading ? 'animate-spin' : ''}`} />
                      <span>Refresh Roster</span>
                    </button>

                    <button
                      type="button"
                      onClick={handleRunSweeps}
                      disabled={runningSweeps}
                      className="px-3 py-1.5 rounded-xl bg-teal-500/10 hover:bg-teal-500/20 text-xs font-semibold text-teal-700 dark:text-teal-300 cursor-pointer flex items-center gap-1.5 whitespace-nowrap shrink-0"
                    >
                      <Play className="w-3.5 h-3.5" />
                      <span>{runningSweeps ? 'Running Sweeps...' : 'Run Clinic Sweeps'}</span>
                    </button>

                    {recalls.some(r => r.recallStatus === 'due') && (
                      <button
                        type="button"
                        disabled={sendingRecallId === 'bulk'}
                        onClick={() =>
                          handleSendRecallMessage(
                            recalls.filter(r => r.recallStatus === 'due').map(r => r.customerId)
                          )
                        }
                        className="px-3.5 py-1.5 rounded-xl bg-teal-600 hover:bg-teal-700 disabled:opacity-50 text-white text-xs font-semibold cursor-pointer flex items-center gap-1.5 whitespace-nowrap shrink-0"
                      >
                        <Send className="w-3.5 h-3.5" />
                        <span>
                          {sendingRecallId === 'bulk'
                            ? 'Sending...'
                            : `Send All Due (${recalls.filter(r => r.recallStatus === 'due').length})`}
                        </span>
                      </button>
                    )}
                  </div>
                </div>

                <div className="bg-white dark:bg-[#1C1C22] rounded-2xl border border-slate-200/80 dark:border-white/10 overflow-hidden">
                  {recallsLoading ? (
                    <div className="py-12 text-center text-xs text-slate-400">
                      Checking 180-day recall history
                    </div>
                  ) : recalls.length === 0 ? (
                    <div className="py-12 text-center text-xs text-slate-400 space-y-1">
                      <CheckCircle2 className="w-6 h-6 mx-auto text-emerald-500" />
                      <p>No patients are overdue for 6-month recall checkups right now</p>
                    </div>
                  ) : (
                    <>
                    {/* Mobile Recall Cards (@[560px]:hidden) */}
                    <div className="@[560px]:hidden divide-y divide-slate-100 dark:divide-white/10">
                      {pagedRecalls.map(rec => {
                        const isSending = sendingRecallId === rec.customerId;
                        return (
                          <div key={rec.customerId} className="p-3.5 space-y-2 text-xs">
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <div className="font-semibold text-slate-900 dark:text-white truncate">
                                  {rec.patientName}
                                </div>
                                <div className="text-[11px] text-slate-400 tabular-nums">
                                  {formatPatientPhone(rec.patientPhone, maskPatientPii)}
                                </div>
                              </div>
                              <span
                                className={`text-xs font-semibold shrink-0 ${
                                  rec.recallStatus === 'messaged'
                                    ? 'text-emerald-600 dark:text-emerald-400'
                                    : 'text-amber-600 dark:text-amber-400'
                                }`}
                              >
                                {rec.recallStatus === 'messaged' ? 'Reminder Sent' : 'Due Now'}
                              </span>
                            </div>
                            <div className="text-[11px] text-slate-600 dark:text-slate-300">
                              {rec.lastProcedure || 'Routine Dental Care'} · {rec.doctorName || 'Clinic Doctor'} ·{' '}
                              <span className="font-semibold text-amber-600 dark:text-amber-400 tabular-nums">
                                {rec.daysSinceLastVisit} days
                              </span>
                            </div>
                            <div className="flex items-center gap-1.5 pt-1">
                              <button
                                type="button"
                                disabled={isSending}
                                onClick={() => handleSendRecallMessage([rec.customerId])}
                                className="px-2.5 py-1 rounded-lg bg-teal-600 hover:bg-teal-700 disabled:opacity-50 text-white font-semibold text-[11px] flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
                              >
                                <Send className="w-3 h-3" />
                                <span>{isSending ? 'Sending...' : 'Send Reminder'}</span>
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  openNewBookingInspector({
                                    patientName: rec.patientName,
                                    patientPhone: rec.patientPhone,
                                    service: 'Teeth Cleaning',
                                    notes: '6-month hygiene recall follow-up'
                                  })
                                }
                                className={DENTAL_ROW_CTA_CLASS}
                              >
                                Book Visit
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    <div className="hidden @[560px]:block overflow-x-auto scrollbar-none">
                      <table className="w-full text-left text-xs border-collapse">
                        <thead>
                          <tr className="bg-slate-50 dark:bg-[#121216] text-[11px] font-semibold text-slate-500 dark:text-slate-400 border-b border-slate-200/80 dark:border-white/10">
                            <th className="py-3 px-3 @[760px]:px-4">Patient</th>
                            <th className="hidden @[760px]:table-cell py-3 px-4">Last Visit</th>
                            <th className="py-3 px-3 @[760px]:px-4">Last Procedure</th>
                            <th className="hidden @[880px]:table-cell py-3 px-4">Doctor</th>
                            <th className="hidden @[680px]:table-cell py-3 px-4">Days Elapsed</th>
                            <th className="py-3 px-3 @[760px]:px-4">Recall Status</th>
                            <th className="py-3 px-3 @[760px]:px-4 text-right">Actions</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-white/10">
                          {pagedRecalls.map(rec => {
                            const isSending = sendingRecallId === rec.customerId;
                            return (
                              <tr
                                key={rec.customerId}
                                className="hover:bg-slate-50/70 dark:hover:bg-[#24242B]/40"
                              >
                                <td className="py-3 px-3 @[760px]:px-4 min-w-0">
                                  <div className="font-semibold text-slate-900 dark:text-white break-words leading-snug">
                                    {rec.patientName}
                                  </div>
                                  <div className="text-[11px] text-slate-400 tabular-nums break-words mt-0.5">
                                    {formatPatientPhone(rec.patientPhone, maskPatientPii)}
                                  </div>
                                </td>
                                <td className="hidden @[760px]:table-cell py-3 px-4 text-slate-600 dark:text-slate-300 tabular-nums">
                                  {rec.lastVisitDate
                                    ? new Date(rec.lastVisitDate).toLocaleDateString('en-IN', {
                                        day: '2-digit',
                                        month: 'short',
                                        year: 'numeric'
                                      })
                                    : '-'}
                                </td>
                                <td className="py-3 px-3 @[760px]:px-4 text-slate-700 dark:text-slate-300 min-w-0">
                                  <div className="break-words leading-snug">
                                    {rec.lastProcedure || 'Routine Dental Care'}
                                  </div>
                                  <div className="@[880px]:hidden text-[11px] text-slate-400 break-words leading-snug mt-0.5">
                                    {rec.doctorName || 'Clinic Doctor'}
                                    <span className="@[680px]:hidden"> · {rec.daysSinceLastVisit}d</span>
                                  </div>
                                </td>
                                <td className="hidden @[880px]:table-cell py-3 px-4 text-slate-600 dark:text-slate-300">
                                  {rec.doctorName || 'Clinic Doctor'}
                                </td>
                                <td className="hidden @[680px]:table-cell py-3 px-4 font-semibold text-amber-600 dark:text-amber-400 tabular-nums">
                                  {rec.daysSinceLastVisit} days
                                </td>
                                <td className="py-3 px-3 @[760px]:px-4 font-semibold">
                                  {rec.recallStatus === 'messaged' ? (
                                    <span className="text-emerald-600 dark:text-emerald-400">
                                      Reminder Sent
                                    </span>
                                  ) : (
                                    <span className="text-amber-600 dark:text-amber-400">
                                      Due Now
                                    </span>
                                  )}
                                </td>
                                <td className="py-3 px-3 @[760px]:px-4 text-right">
                                  <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                                    <button
                                      type="button"
                                      disabled={isSending}
                                      onClick={() => handleSendRecallMessage([rec.customerId])}
                                      className="px-2.5 py-1 rounded-lg bg-teal-600 hover:bg-teal-700 disabled:opacity-50 text-white font-semibold text-[11px] inline-flex items-center gap-1 cursor-pointer"
                                    >
                                      <Send className="w-3 h-3" />
                                      <span>{isSending ? 'Sending...' : 'Send Reminder'}</span>
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        openNewBookingInspector({
                                          patientName: rec.patientName,
                                          patientPhone: rec.patientPhone,
                                          service: 'Teeth Cleaning',
                                          notes: '6-month hygiene recall follow-up'
                                        })
                                      }
                                      className={DENTAL_ROW_CTA_CLASS}
                                    >
                                      Book Visit
                                    </button>
                                  </div>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                    </>
                  )}
                </div>
              </div>
            )}

            {/* WORKSPACE VIEW 3: SCHEDULE MATRIX CALENDAR */}
            {viewMode === 'calendar' && (
              <div className="flex-1 flex flex-col overflow-hidden bg-white dark:bg-[#1C1C22]">
                {/* SCALE 1: DAY VIEW (Google Calendar Proportional Multi-Chair Operatory Matrix) */}
                {calendarScale === 'day' && (
                  <>
                    <div className="hidden @[760px]:flex flex-1 flex-col overflow-hidden">
                      <div className="flex-1 overflow-auto overscroll-contain scrollbar-none">
                        <div
                          className="w-full"
                          style={{
                            minWidth: `${68 + Math.max(dayGridChairs.length, 1) * 190}px`
                          }}
                        >
                          {/* Sticky Operatory Headers Row */}
                          <div
                            className="grid sticky top-0 z-30 border-b border-slate-200/80 dark:border-white/10 bg-slate-50 dark:bg-[#121216] select-none"
                            style={{
                              gridTemplateColumns: `68px repeat(${Math.max(
                                dayGridChairs.length,
                                1
                              )}, minmax(190px, 1fr))`
                            }}
                          >
                            <div className="sticky left-0 top-0 z-40 bg-slate-50 dark:bg-[#121216] p-3 text-[11px] tabular-nums font-bold text-slate-400 border-r border-slate-200/80 dark:border-white/10 flex items-center justify-center">
                              IST
                            </div>

                            {dayGridChairs.map(chair => {
                              const fallbackChairId = dayGridChairs[0]?.id || 'chair_1';
                              const chairApptsCount = filteredAppointments.filter(a => {
                                const aIso = toLocalIsoDate(a.scheduledTime);
                                const chairMatch =
                                  a.chairId === chair.id ||
                                  (!isKnownChair(a.chairId) && chair.id === fallbackChairId);
                                return aIso === selectedDayIso && chairMatch;
                              }).length;

                              return (
                                <div
                                  key={chair.id}
                                  className="p-3 text-center border-r border-slate-200/80 dark:border-white/10 last:border-r-0 flex flex-col items-center justify-center min-w-0"
                                >
                                  <div className="flex items-center gap-2 max-w-full">
                                    <span className="text-xs font-bold text-slate-900 dark:text-white truncate">
                                      {chair.name}
                                    </span>
                                    <span className="text-[11px] font-semibold text-teal-600 dark:text-teal-400 tabular-nums shrink-0">
                                      {chairApptsCount} Booked
                                    </span>
                                  </div>
                                  <span className="text-[11px] text-slate-400 mt-0.5 truncate max-w-full">
                                    {chair.specialty} · {chair.doctor}
                                  </span>
                                </div>
                              );
                            })}
                          </div>

                          {/* Proportional 15-Min Operatory Grid Body */}
                          <div
                            className="grid items-stretch"
                            style={{
                              gridTemplateColumns: `68px repeat(${Math.max(
                                dayGridChairs.length,
                                1
                              )}, minmax(190px, 1fr))`
                            }}
                          >
                            <CalendarTimeAxis hours={OPERATING_HOURS} hourHeightPx={HOUR_ROW_HEIGHT_PX} />

                            {dayGridChairs.map(chair => {
                              const fallbackChairId = dayGridChairs[0]?.id || 'chair_1';
                              const chairDayAppts = filteredAppointments
                                .filter(appt => {
                                  const apptIso = toLocalIsoDate(appt.scheduledTime);
                                  const chairMatch =
                                    appt.chairId === chair.id ||
                                    (!isKnownChair(appt.chairId) && chair.id === fallbackChairId);
                                  return apptIso === selectedDayIso && chairMatch;
                                })
                                .sort(
                                  (a, b) =>
                                    new Date(a.scheduledTime).getTime() -
                                    new Date(b.scheduledTime).getTime()
                                );

                              const occupiedIntervals = chairDayAppts
                                .filter(a => a.status !== 'cancelled' && a.status !== 'no_show')
                                .map(a => {
                                  const startMin = parseLocalTimeMinutes(a.scheduledTime);
                                  return {
                                    startMin,
                                    endMin: startMin + (Number(a.durationMinutes) || 30)
                                  };
                                });

                              return (
                                <CalendarProportionalColumn<DentalAppointment>
                                  key={chair.id}
                                  hours={OPERATING_HOURS}
                                  hourHeightPx={HOUR_ROW_HEIGHT_PX}
                                  events={chairDayAppts}
                                  getId={appt => appt._id}
                                  getStartMin={appt => parseLocalTimeMinutes(appt.scheduledTime)}
                                  getDurationMin={appt => Number(appt.durationMinutes) || 30}
                                  isToday={selectedDayIso === toLocalIsoDate(new Date())}
                                  className="border-r border-slate-200/80 dark:border-white/10 last:border-r-0"
                                  getQuarterSlotState={(hour, minuteOffset) => {
                                    const slotMin = hour * 60 + minuteOffset;
                                    const timeStr = formatMinutesToHHMM(slotMin);
                                    const occupied = occupiedIntervals.some(
                                      iv => iv.startMin <= slotMin && iv.endMin > slotMin
                                    );
                                    return {
                                      label: occupied
                                        ? `${chair.name} already booked at ${timeStr} (click to add alongside)`
                                        : `Book ${chair.name} at ${timeStr}`
                                    };
                                  }}
                                  onSelectQuarterSlot={(hour, minuteOffset, timeStr) => {
                                    const slotMin = hour * 60 + minuteOffset;
                                    const smart = computeSmartSlotDuration(
                                      slotMin,
                                      occupiedIntervals,
                                      30,
                                      20 * 60
                                    );
                                    openNewBookingInspector({
                                      doctorName: chair.doctor,
                                      doctorId: chair.doctorId,
                                      chairId: chair.id,
                                      date: selectedDayIso,
                                      time: timeStr,
                                      durationMinutes: smart.suggestedDurationMinutes
                                    });
                                  }}
                                  renderEvent={layout => {
                                    const appt = layout.item;
                                    const dur = Number(appt.durationMinutes) || 30;
                                    const rangeLabel = formatTimeRangeFromIso(
                                      appt.scheduledTime,
                                      dur
                                    );
                                    const tooltip = `${rangeLabel} (${dur}m) · ${appt.patientName} · ${appt.reasonForVisit || 'General Consultation'} · ${appt.doctorName}`;

                                    return (
                                      <button
                                        type="button"
                                        onClick={e => {
                                          e.stopPropagation();
                                          openDetailsInspector(appt);
                                        }}
                                        title={tooltip}
                                        className={`h-full w-full rounded-lg border text-left cursor-pointer transition overflow-hidden flex flex-col justify-between shadow-2xs hover:brightness-95 dark:hover:brightness-110 ${getEventCardStyles(
                                          appt.status
                                        )} ${
                                          layout.density === 'micro'
                                            ? 'px-2 py-0.5'
                                            : layout.density === 'compact'
                                            ? 'px-2.5 py-1'
                                            : 'px-2.5 py-1.5'
                                        }`}
                                      >
                                        {layout.density === 'micro' ? (
                                          <div className="flex items-center justify-between gap-1.5 min-w-0 w-full my-auto">
                                            <span className="text-[11px] font-bold tabular-nums shrink-0 opacity-85">
                                              {formatTimeDisplay(appt.scheduledTime)}
                                            </span>
                                            <span className="text-[11px] font-semibold text-slate-900 dark:text-white truncate flex-1 min-w-0">
                                              {appt.patientName}
                                            </span>
                                            <span className="text-[10.5px] font-medium tabular-nums opacity-75 shrink-0">
                                              {dur}m
                                            </span>
                                          </div>
                                        ) : layout.density === 'compact' ? (
                                          <>
                                            <div className="flex items-center justify-between gap-1.5 min-w-0">
                                              <span className="font-bold text-xs text-slate-900 dark:text-white truncate min-w-0">
                                                {appt.patientName}
                                              </span>
                                              <span className="text-[11px] tabular-nums font-semibold opacity-85 shrink-0">
                                                {rangeLabel}
                                              </span>
                                            </div>
                                            <div className="flex items-center justify-between gap-1.5 text-[11px] min-w-0">
                                              <span className="truncate opacity-85">
                                                {appt.reasonForVisit || 'Consultation'}
                                              </span>
                                              <span className="text-[10.5px] font-semibold capitalize opacity-75 shrink-0">
                                                {appt.status.replace('_', ' ')}
                                              </span>
                                            </div>
                                          </>
                                        ) : (
                                          <>
                                            <div className="flex items-center justify-between gap-1.5 min-w-0">
                                              <span className="font-bold text-xs text-slate-900 dark:text-white truncate min-w-0">
                                                {appt.patientName}
                                              </span>
                                              <span className="text-[11px] tabular-nums font-bold px-1.5 py-0.5 rounded bg-white/80 dark:bg-[#121216] text-slate-700 dark:text-slate-300 shrink-0">
                                                {formatTimeDisplay(appt.scheduledTime)} · {dur}m
                                              </span>
                                            </div>
                                            <div className="flex items-center justify-between text-[11px] gap-2 min-w-0">
                                              <span className="truncate font-medium opacity-90">
                                                {appt.reasonForVisit || 'General Consultation'}
                                              </span>
                                              <span className="text-[11px] tabular-nums opacity-75 shrink-0">
                                                {formatPatientPhone(appt.patientPhone, maskPatientPii)}
                                              </span>
                                            </div>
                                            <div className="flex items-center justify-between text-[11px] min-w-0">
                                              <span className="opacity-75 font-medium truncate">
                                                {appt.doctorName}
                                              </span>
                                              <span className="font-semibold capitalize opacity-90 shrink-0">
                                                {appt.status.replace('_', ' ')}
                                              </span>
                                            </div>
                                          </>
                                        )}
                                      </button>
                                    );
                                  }}
                                />
                              );
                            })}
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Mobile Day Agenda Schedule */}
                    <div className="@[760px]:hidden flex-1 flex flex-col overflow-hidden bg-[#fafafa] dark:bg-[#121216]">
                      <div className="p-2.5 bg-white dark:bg-[#1C1C22] border-b border-slate-200/80 dark:border-white/10 flex items-center gap-1.5 overflow-x-auto scrollbar-none shrink-0">
                        <button
                          type="button"
                          onClick={() => setMobileDayChairFilter('all')}
                          className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition whitespace-nowrap cursor-pointer shrink-0 ${
                            mobileDayChairFilter === 'all'
                              ? 'bg-teal-600 text-white'
                              : 'bg-slate-100 dark:bg-[#24242B] text-slate-600 dark:text-slate-400 hover:text-slate-900'
                          }`}
                        >
                          All Rooms (
                          {
                            filteredAppointments.filter(a => {
                              const aIso = toLocalIsoDate(a.scheduledTime);
                              return aIso === selectedDayIso;
                            }).length
                          }
                          )
                        </button>
                        {dayGridChairs.map(chair => {
                          const fallbackChairId = dayGridChairs[0]?.id || 'chair_1';
                          const roomCount = filteredAppointments.filter(a => {
                            const aIso = toLocalIsoDate(a.scheduledTime);
                            const chairMatch =
                              a.chairId === chair.id ||
                              (!isKnownChair(a.chairId) && chair.id === fallbackChairId);
                            return aIso === selectedDayIso && chairMatch;
                          }).length;

                          return (
                            <button
                              key={chair.id}
                              type="button"
                              onClick={() => setMobileDayChairFilter(chair.id)}
                              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition whitespace-nowrap cursor-pointer shrink-0 ${
                                mobileDayChairFilter === chair.id
                                  ? 'bg-teal-600 text-white'
                                  : 'bg-slate-100 dark:bg-[#24242B] text-slate-600 dark:text-slate-400 hover:text-slate-900'
                              }`}
                            >
                              {chair.name} ({roomCount})
                            </button>
                          );
                        })}
                      </div>

                      <div className="flex-1 overflow-y-auto overflow-x-hidden p-3 space-y-3">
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
                              {mobileDayChairFilter === 'all'
                                ? 'All Operatories'
                                : dayGridChairs.find(c => c.id === mobileDayChairFilter)?.name}
                            </span>
                          </div>

                          <button
                            type="button"
                            onClick={() => {
                              const defaultChair =
                                mobileDayChairFilter !== 'all'
                                  ? dayGridChairs.find(c => c.id === mobileDayChairFilter) ||
                                    dayGridChairs[0]
                                  : dayGridChairs[0];
                              openNewBookingInspector({
                                doctorName: defaultChair?.doctor,
                                doctorId: defaultChair?.doctorId,
                                chairId: defaultChair?.id,
                                date: selectedDayIso,
                                time: '10:00'
                              });
                            }}
                            className="px-3 py-1.5 rounded-lg bg-teal-600 text-white text-xs font-semibold flex items-center gap-1 hover:bg-teal-700 cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            <span>Book Slot</span>
                          </button>
                        </div>

                        {(() => {
                          const fallbackChairId = dayGridChairs[0]?.id || 'chair_1';
                          const dayAppts = filteredAppointments
                            .filter(appt => {
                              try {
                                const apptIso = toLocalIsoDate(appt.scheduledTime);
                                const chairMatches =
                                  mobileDayChairFilter === 'all' ||
                                  appt.chairId === mobileDayChairFilter ||
                                  (!isKnownChair(appt.chairId) &&
                                    mobileDayChairFilter === fallbackChairId);
                                return apptIso === selectedDayIso && chairMatches;
                              } catch {
                                return false;
                              }
                            })
                            .sort(
                              (a, b) =>
                                new Date(a.scheduledTime).getTime() -
                                new Date(b.scheduledTime).getTime()
                            );

                          if (dayAppts.length === 0) {
                            return (
                              <div className="py-14 text-center border border-dashed border-slate-200 dark:border-white/10 rounded-2xl bg-white dark:bg-[#1C1C22] p-6 space-y-3">
                                <div className="w-12 h-12 rounded-2xl bg-teal-50 dark:bg-teal-950/50 text-teal-600 dark:text-teal-400 flex items-center justify-center mx-auto">
                                  <CalendarDays className="w-6 h-6" />
                                </div>
                                <div>
                                  <p className="text-sm font-bold text-slate-800 dark:text-slate-200">
                                    No appointments scheduled
                                  </p>
                                  <p className="text-xs text-slate-400 mt-0.5">
                                    No visits booked for this date in{' '}
                                    {mobileDayChairFilter === 'all' ? 'any room' : 'this room'}
                                  </p>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => {
                                    const defaultChair =
                                      mobileDayChairFilter !== 'all'
                                        ? dayGridChairs.find(c => c.id === mobileDayChairFilter) ||
                                          dayGridChairs[0]
                                        : dayGridChairs[0];
                                    openNewBookingInspector({
                                      doctorName: defaultChair?.doctor,
                                      doctorId: defaultChair?.doctorId,
                                      chairId: defaultChair?.id,
                                      date: selectedDayIso,
                                      time: '10:00'
                                    });
                                  }}
                                  className="px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition cursor-pointer"
                                >
                                  <Plus className="w-3.5 h-3.5" />
                                  <span>Book First Appointment</span>
                                </button>
                              </div>
                            );
                          }

                          return (
                            <div className="space-y-3">
                              {dayAppts.map(appt =>
                                renderAppointmentBlock(appt, mobileCardDensity === 'compact')
                              )}

                              <button
                                type="button"
                                onClick={() => {
                                  const defaultChair =
                                    mobileDayChairFilter !== 'all'
                                      ? dayGridChairs.find(c => c.id === mobileDayChairFilter) ||
                                        dayGridChairs[0]
                                      : dayGridChairs[0];
                                  openNewBookingInspector({
                                    doctorName: defaultChair?.doctor,
                                    doctorId: defaultChair?.doctorId,
                                    chairId: defaultChair?.id,
                                    date: selectedDayIso,
                                    time: '14:00'
                                  });
                                }}
                                className="w-full py-3 rounded-xl border border-dashed border-slate-200 dark:border-white/10 hover:border-slate-300 dark:hover:border-white/25 bg-white/70 dark:bg-[#121216] text-slate-500 hover:text-slate-700 dark:hover:text-zinc-200 text-xs font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer"
                              >
                                <Plus className="w-3.5 h-3.5" />
                                <span>Book Another Slot</span>
                              </button>
                            </div>
                          );
                        })()}
                      </div>
                    </div>
                  </>
                )}

                {/* SCALE 2: WEEK TIME-GRID (Google Calendar Proportional 15-min Grid) */}
                {calendarScale === 'week' && (
                  <>
                    <div className="hidden @[640px]:flex flex-1 flex-col overflow-hidden">
                      <div className="flex-1 overflow-auto overscroll-contain scrollbar-none">
                        <div className="min-w-[820px] w-full">
                          <div
                            style={{ gridTemplateColumns: '68px repeat(7, minmax(0, 1fr))' }}
                            className="grid sticky top-0 z-30 border-b border-slate-200/80 dark:border-white/10 bg-slate-50 dark:bg-[#121216] select-none"
                          >
                            <div className="sticky left-0 top-0 z-40 bg-slate-50 dark:bg-[#121216] p-3 text-[11px] tabular-nums font-bold text-slate-400 border-r border-slate-200/80 dark:border-white/10 flex items-center justify-center">
                              IST
                            </div>

                            {weekDays.map(d => {
                              const dayName = d.toLocaleDateString('en-US', { weekday: 'short' });
                              const dayNum = d.getDate();
                              const dayIso = toLocalIsoDate(d);
                              const isToday = dayIso === toLocalIsoDate(new Date());

                              return (
                                <div
                                  key={dayIso}
                                  onClick={() => {
                                    setCurrentCalendarDate(d);
                                    handleCalendarScaleChange('day');
                                  }}
                                  className={`p-2.5 text-center border-r border-slate-200/80 dark:border-white/10 last:border-r-0 cursor-pointer hover:bg-slate-100/70 dark:hover:bg-white/5 transition ${
                                    isToday ? 'bg-teal-500/[0.06] dark:bg-teal-400/[0.08]' : ''
                                  }`}
                                  title="Click to view day schedule"
                                >
                                  <span className="text-xs font-medium text-slate-500 block">
                                    {dayName}
                                  </span>
                                  <div className="mt-1 flex justify-center">
                                    <span
                                      className={`w-7 h-7 flex items-center justify-center rounded-lg text-xs font-bold tabular-nums ${
                                        isToday
                                          ? 'bg-teal-600 text-white font-extrabold'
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

                          <div
                            style={{ gridTemplateColumns: '68px repeat(7, minmax(0, 1fr))' }}
                            className="grid items-stretch"
                          >
                            <CalendarTimeAxis hours={OPERATING_HOURS} hourHeightPx={HOUR_ROW_HEIGHT_PX} />

                            {weekDays.map(dayDate => {
                              const dayIso = toLocalIsoDate(dayDate);
                              const isToday = dayIso === toLocalIsoDate(new Date());
                              const dayAppts = filteredAppointments
                                .filter(appt => toLocalIsoDate(appt.scheduledTime) === dayIso)
                                .sort(
                                  (a, b) =>
                                    new Date(a.scheduledTime).getTime() -
                                    new Date(b.scheduledTime).getTime()
                                );

                              return (
                                <CalendarProportionalColumn<DentalAppointment>
                                  key={dayIso}
                                  hours={OPERATING_HOURS}
                                  hourHeightPx={HOUR_ROW_HEIGHT_PX}
                                  events={dayAppts}
                                  getId={appt => appt._id}
                                  getStartMin={appt => parseLocalTimeMinutes(appt.scheduledTime)}
                                  getDurationMin={appt => Number(appt.durationMinutes) || 30}
                                  isToday={isToday}
                                  compactLabels
                                  className={`border-r border-slate-200/80 dark:border-white/10 last:border-r-0 ${
                                    isToday ? 'bg-teal-500/[0.02] dark:bg-teal-400/[0.02]' : ''
                                  }`}
                                  getQuarterSlotState={(hour, minuteOffset) => {
                                    const timeStr = `${String(hour).padStart(2, '0')}:${String(
                                      minuteOffset
                                    ).padStart(2, '0')}`;
                                    const avail = getAvailableRoomsForSlot(dayIso, timeStr, 15);
                                    return {
                                      availableCount: avail.length,
                                      label:
                                        avail.length > 0
                                          ? `${avail.length} chair(s) open at ${timeStr}`
                                          : `Book on ${dayIso} at ${timeStr}`
                                    };
                                  }}
                                  onSelectQuarterSlot={(_hour, _minuteOffset, timeStr) => {
                                    const available = getAvailableRoomsForSlot(dayIso, timeStr, 15);
                                    const initialRoom =
                                      available.length > 0 ? available[0] : dayGridChairs[0];
                                    openNewBookingInspector({
                                      doctorName: initialRoom?.doctor,
                                      doctorId: initialRoom?.doctorId,
                                      chairId: initialRoom?.id,
                                      date: dayIso,
                                      time: timeStr,
                                      durationMinutes: 30
                                    });
                                  }}
                                  renderEvent={layout => {
                                    const appt = layout.item;
                                    const dur = Number(appt.durationMinutes) || 30;
                                    const rangeLabel = formatTimeRangeFromIso(
                                      appt.scheduledTime,
                                      dur
                                    );
                                    return (
                                      <button
                                        type="button"
                                        onClick={e => {
                                          e.stopPropagation();
                                          openDetailsInspector(appt);
                                        }}
                                        title={`${rangeLabel} (${dur}m) · ${appt.patientName} · ${appt.reasonForVisit || 'Consultation'}`}
                                        className={`h-full w-full rounded-lg border text-left cursor-pointer transition overflow-hidden flex flex-col justify-between shadow-2xs hover:brightness-95 dark:hover:brightness-110 ${getEventCardStyles(
                                          appt.status
                                        )} ${layout.density === 'micro' ? 'px-1.5 py-0.5' : 'px-1.5 py-1'}`}
                                      >
                                        {layout.density === 'micro' ? (
                                          <div className="flex items-center justify-between gap-1 min-w-0 my-auto">
                                            <span className="text-[10.5px] font-bold tabular-nums opacity-85 shrink-0">
                                              {formatTimeDisplay(appt.scheduledTime)}
                                            </span>
                                            <span className="text-[10.5px] font-semibold truncate flex-1 min-w-0">
                                              {appt.patientName}
                                            </span>
                                          </div>
                                        ) : (
                                          <>
                                            <div className="flex items-center justify-between gap-1 min-w-0">
                                              <span className="font-bold text-[11px] truncate min-w-0 leading-tight">
                                                {appt.patientName}
                                              </span>
                                              <span className="text-[10.5px] tabular-nums opacity-85 shrink-0">
                                                {formatTimeDisplay(appt.scheduledTime)}
                                              </span>
                                            </div>
                                            <div className="text-[10.5px] truncate opacity-85 leading-tight">
                                              {appt.reasonForVisit || 'Consultation'} · {dur}m
                                            </div>
                                          </>
                                        )}
                                      </button>
                                    );
                                  }}
                                />
                              );
                            })}
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Mobile Week View */}
                    <div className="@[640px]:hidden flex-1 flex flex-col overflow-hidden bg-[#fafafa] dark:bg-[#121216]">
                      <div className="p-2.5 bg-white dark:bg-[#1C1C22] border-b border-slate-200/80 dark:border-white/10 flex items-center justify-between gap-1 shrink-0">
                        {weekDays.map(d => {
                          const dayIso = toLocalIsoDate(d);
                          const isSelected = (mobileWeekSelectedDate || selectedDayIso) === dayIso;
                          const isToday = dayIso === toLocalIsoDate(new Date());
                          const dayApptsCount = filteredAppointments.filter(a => {
                            const aIso = toLocalIsoDate(a.scheduledTime);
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
                                  ? 'bg-teal-600 text-white font-bold'
                                  : isToday
                                  ? 'bg-teal-50 dark:bg-teal-950/40 text-teal-700 dark:text-teal-300 font-semibold'
                                  : 'bg-slate-50 dark:bg-[#121216] text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-white/10'
                              }`}
                            >
                              <span className="text-xs font-semibold opacity-80">{dayShort}</span>
                              <span className="text-sm font-extrabold mt-0.5">{dayNum}</span>
                              {dayApptsCount > 0 && (
                                <span
                                  className={`w-3 h-0.5 rounded-xs mt-1 ${
                                    isSelected ? 'bg-white' : 'bg-teal-600 dark:bg-teal-400'
                                  }`}
                                />
                              )}
                            </button>
                          );
                        })}
                      </div>

                      {renderMobileDayAgenda(mobileWeekSelectedDate || selectedDayIso)}
                    </div>
                  </>
                )}

                {/* SCALE 3: MONTH VIEW (Contained Tahoe Grid + "+N more" Day Popover) */}
                {calendarScale === 'month' && (
                  <>
                    <div className="hidden @[640px]:flex flex-1 min-h-0 flex-col overflow-hidden">
                      <CalendarMonthGrid<DentalAppointment>
                        days={monthGridDays.map(day => ({
                          iso: day.fullIso,
                          dayNumber: day.dateNumber,
                          dateObj: day.dateObj,
                          isCurrentMonth: day.isCurrentMonth,
                          isToday: day.isToday,
                          events: filteredAppointments
                            .filter(appt => toLocalIsoDate(appt.scheduledTime) === day.fullIso)
                            .sort(
                              (a, b) =>
                                new Date(a.scheduledTime).getTime() -
                                new Date(b.scheduledTime).getTime()
                            )
                        }))}
                        getId={appt => appt._id}
                        getStartTimeLabel={appt => formatTimeDisplay(appt.scheduledTime)}
                        getDurationMinutes={appt => Number(appt.durationMinutes) || 30}
                        getTitle={appt => appt.patientName}
                        getSubtitle={appt =>
                          `${appt.reasonForVisit || 'Consultation'} · ${appt.doctorName}`
                        }
                        getStripToneClass={appt =>
                          getEventCardStyles(appt.status).replace('border-l-4', 'border-l-2')
                        }
                        onSelectDay={day => {
                          setCurrentCalendarDate(day.dateObj);
                          handleCalendarScaleChange('day');
                        }}
                        onQuickBookDay={day => {
                          const available = getAvailableRoomsForSlot(day.iso, '10:00', 30);
                          const initialRoom =
                            available.length > 0 ? available[0] : dayGridChairs[0];
                          openNewBookingInspector({
                            doctorName: initialRoom?.doctor,
                            doctorId: initialRoom?.doctorId,
                            chairId: initialRoom?.id,
                            date: day.iso,
                            time: '10:00',
                            durationMinutes: 30
                          });
                        }}
                        onSelectEvent={appt => openDetailsInspector(appt)}
                      />
                    </div>

                    {/* Mobile Month View */}
                    <div className="@[640px]:hidden flex-1 flex flex-col overflow-hidden bg-[#fafafa] dark:bg-[#121216]">
                      <div className="p-3 bg-white dark:bg-[#1C1C22] border-b border-slate-200/80 dark:border-white/10 shrink-0">
                        <div className="grid grid-cols-7 mb-1.5 text-center">
                          {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((dayInitial, idx) => (
                            <span key={idx} className="text-[11px] font-bold text-slate-400">
                              {dayInitial}
                            </span>
                          ))}
                        </div>

                        <div className="grid grid-cols-7 gap-1 text-center">
                          {monthGridDays.map(day => {
                            const isSelected =
                              (mobileMonthSelectedDate || selectedDayIso) === day.fullIso;
                            const dayApptsCount = filteredAppointments.filter(a => {
                              const aIso = toLocalIsoDate(a.scheduledTime);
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
                                    ? 'bg-teal-600 text-white font-extrabold'
                                    : day.isToday
                                    ? 'bg-teal-50 dark:bg-teal-950/50 text-teal-700 dark:text-teal-300 font-bold'
                                    : day.isCurrentMonth
                                    ? 'text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/10 font-medium'
                                    : 'text-slate-300 dark:text-slate-600 hover:bg-slate-50'
                                }`}
                              >
                                <span className="text-xs leading-none">{day.dateNumber}</span>
                                {dayApptsCount > 0 && (
                                  <span
                                    className={`w-2.5 h-0.5 rounded-xs mt-1 ${
                                      isSelected ? 'bg-white' : 'bg-teal-600 dark:bg-teal-400'
                                    }`}
                                  />
                                )}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      {renderMobileDayAgenda(mobileMonthSelectedDate || selectedDayIso)}
                    </div>
                  </>
                )}
              </div>
            )}
            </div>
          </div>

          {/* Unified Contextual Right Split Inspector */}
          <DentalSplitInspector
            isOpen={activeInspectorMode !== null && Boolean(inspectorConfig)}
            onClose={() => {
              if (pendingConfirmAction || isBatchDeleteModalOpen) return;
              closeAllInspectors();
            }}
            flushBody={activeInspectorMode === 'edit' || activeInspectorMode === 'new_booking'}
            heightClassName="max-h-full"
            title={inspectorConfig?.title || ''}
            subtitle={inspectorConfig?.subtitle}
            headerActions={inspectorConfig?.headerActions}
            footer={inspectorConfig?.footer}
            panelKey={inspectorConfig?.panelKey}
          >
            {inspectorConfig?.content}
          </DentalSplitInspector>
        </div>

        {/* Batch Delete Appointments Confirmation Dialog */}
        <DentalConfirmDialog
          open={isBatchDeleteModalOpen}
          title={`Delete ${selectedApptIds.length} Appointment${selectedApptIds.length > 1 ? 's' : ''}?`}
          description="This permanently removes the selected records and cancels pending reminders."
          confirmLabel={
            isSubmittingBatchDelete
              ? 'Deleting...'
              : `Delete ${selectedApptIds.length} Appointment${selectedApptIds.length > 1 ? 's' : ''}`
          }
          tone="danger"
          isBusy={isSubmittingBatchDelete}
          anchorEl={batchDeleteAnchorEl}
          onConfirm={handleBatchDeleteSubmit}
          onCancel={() => setIsBatchDeleteModalOpen(false)}
        >
          <div className="p-3 bg-slate-50 dark:bg-[#121216] rounded-xl text-xs space-y-1.5 max-h-40 overflow-y-auto">
            {filteredAppointments
              .filter(a => selectedApptIds.includes(a._id))
              .slice(0, 5)
              .map(a => (
                <div
                  key={a._id}
                  className="flex items-center justify-between text-slate-700 dark:text-slate-300"
                >
                  <span className="font-medium truncate">{a.patientName}</span>
                  <span className="text-[11px] text-slate-400 tabular-nums shrink-0 ml-2">
                    {formatDateDisplay(a.scheduledTime)}
                  </span>
                </div>
              ))}
            {selectedApptIds.length > 5 && (
              <div className="text-[11px] text-slate-400 text-center pt-1">
                + {selectedApptIds.length - 5} more appointment
                {selectedApptIds.length - 5 > 1 ? 's' : ''}
              </div>
            )}
          </div>
        </DentalConfirmDialog>

        {/* Single Appointment Cancel / Delete Confirmation Dialog */}
        <DentalConfirmDialog
          open={Boolean(pendingConfirmAction)}
          title={
            pendingConfirmAction?.type === 'cancel'
              ? `Cancel Appointment for ${pendingConfirmAction.appt.patientName}?`
              : `Delete Appointment for ${pendingConfirmAction?.appt.patientName || ''}?`
          }
          description={
            pendingConfirmAction?.type === 'cancel'
              ? 'The operatory slot will be released and marked as cancelled.'
              : 'This permanently deletes the appointment record and pending reminders.'
          }
          confirmLabel={
            confirmBusy
              ? 'Processing...'
              : pendingConfirmAction?.type === 'cancel'
              ? 'Confirm Cancel'
              : 'Confirm Delete'
          }
          cancelLabel="Keep Appointment"
          tone="danger"
          isBusy={confirmBusy}
          anchorEl={pendingConfirmAction?.anchorEl ?? null}
          anchorRect={pendingConfirmAction?.anchorRect ?? null}
          onConfirm={executePendingConfirmAction}
          onCancel={() => setPendingConfirmAction(null)}
        />

        {/* Floating Toast Notification */}
        {toastMessage && (
          <div className="fixed bottom-6 right-6 z-50">
            <div className="bg-[#1C1C22] text-white px-4 py-2.5 rounded-2xl shadow-xl flex items-center gap-2 text-xs font-semibold border border-white/15">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>{toastMessage}</span>
            </div>
          </div>
        )}

        {/* Chairs & Holidays Configuration Modal */}
        <ChairsHolidaysModal
          isOpen={isConfigModalOpen}
          initialTab={configModalTab}
          onClose={() => setIsConfigModalOpen(false)}
          branchId={selectedBranch}
          doctors={liveDoctors.map(d => ({ id: d.id, name: d.name }))}
          onUpdated={() => {
            loadScheduleConfig();
            onRefresh();
          }}
        />
        </div>
      </div>
    </MotionConfig>
  );
};

export default AppointmentsSplitView;
