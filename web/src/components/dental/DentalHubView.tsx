'use client';

import React, {
  useState,
  useEffect,
  useCallback,
  useRef,
  useMemo,
  useSyncExternalStore
} from 'react';
import { MotionConfig, motion, AnimatePresence } from 'framer-motion';
import { Tenant, Customer } from '@/types';
import {
  DentalAppointment,
  DentalToothRecord,
  DentalInvoice,
  DoctorActivity,
  DentalBranch,
  DentalLabOrder,
  DentalAppointmentStatus,
  DentalPatientEMR,
  DentalPrescription,
  DentalVendor,
  DentalService,
  DentalTreatmentPlan,
  DentalTreatmentPhaseStatus,
  DentalInventoryItem,
  PosPrefillPayload
} from '@/types/dental';
import { apiClient } from '@/lib/api';
import { useBranch, getBranchDoctors, isDoctorDutyActive } from '@/context/BranchContext';
import { shouldMaskPatientPii } from '@/lib/dentalMasking';
import { FdiOdontogramInteractive } from './odontogram/FdiOdontogramInteractive';
import { InsuranceClaimTracker, ClaimRecord } from './insurance/InsuranceClaimTracker';
import { PatientDirectoryView } from './patients/PatientDirectoryView';
import { PrescriptionManagerView } from './prescriptions/PrescriptionManagerView';
import { AppointmentsSplitView } from './appointments/AppointmentsSplitView';
import { PointOfSaleView } from './pos/PointOfSaleView';
import { DentalDashboardView } from './dashboard/DentalDashboardView';
import { DentalServicesView } from './services/DentalServicesView';
import { DentalInventoryView } from './inventory/DentalInventoryView';
import { DentalExpensesView } from './expenses/DentalExpensesView';
import { DentalStaffAttendanceView } from './staff/DentalStaffAttendanceView';
import { DentalPayrollView } from './payroll/DentalPayrollView';
import { DentalDigitalFormsView } from './forms/DentalDigitalFormsView';
import { SterilizationLogView } from './sterilization/SterilizationLogView';
import { BillingInvoicesView } from './billing/BillingInvoicesView';
import { DentalLabTrackerView, DentalLabOrderPrefill } from './lab/DentalLabTrackerView';
import { SHEET_SPRING } from './shared/DentalMotionAndUI';
import { DentalSelect } from './shared/DentalSelect';
import { DentalSegmentedControl } from './shared/DentalSegmentedControl';
import { TahoeDelegatedTooltips } from '@/components/shared/TahoeHoverPill';
import { useAdaptiveWorkspaceLayout } from '@/hooks/useAdaptiveWorkspaceLayout';
import {
  Building,
  CalendarDays,
  Users,
  CheckCircle2,
  RefreshCw,
  AlertCircle,
  FileText,
  CreditCard,
  Layers,
  Sparkles,
  Truck,
  LayoutDashboard,
  Receipt,
  ShieldCheck,
  Pill,
  X,
  Package,
  Banknote,
  UserCheck,
  FileSignature,
  ExternalLink,
  Stethoscope,
  PanelTopClose,
  PanelTopOpen
} from 'lucide-react';

interface DentalHubViewProps {
  tenant: Tenant | null;
  isDarkMode?: boolean;
  controlledSubTab?: string;
  onSubTabChange?: (subTab: string) => void;
  onSelectCustomer?: (customer: Customer | null) => void;
  onNavigateToChats?: () => void;
}

type DentalSubTab =
  | 'dashboard'
  | 'appointments'
  | 'patients'
  | 'services'
  | 'odontogram'
  | 'prescriptions'
  | 'pos'
  | 'invoices'
  | 'inventory'
  | 'expenses'
  | 'staff'
  | 'payroll'
  | 'forms'
  | 'insurance'
  | 'lab_tracker'
  | 'sterilization';

const VALID_DENTAL_SUB_TABS: readonly DentalSubTab[] = [
  'dashboard',
  'appointments',
  'patients',
  'services',
  'odontogram',
  'prescriptions',
  'pos',
  'invoices',
  'inventory',
  'expenses',
  'staff',
  'payroll',
  'forms',
  'insurance',
  'lab_tracker',
  'sterilization'
];

function resolveSubTab(tab?: string): DentalSubTab {
  if (!tab) return 'dashboard';
  if (VALID_DENTAL_SUB_TABS.includes(tab as DentalSubTab)) {
    return tab as DentalSubTab;
  }
  return 'pos';
}

const DENTAL_WIDGETS_VISIBLE_STORAGE_KEY = 'tharo_dental_widgets_visible';
const DENTAL_WIDGETS_STORAGE_EVENT = 'tharo-dental-widgets-storage';
const subscribeDentalWidgetsStorage = (callback: () => void) => {
  if (typeof window === 'undefined') return () => {};
  window.addEventListener('storage', callback);
  window.addEventListener(DENTAL_WIDGETS_STORAGE_EVENT, callback);
  return () => {
    window.removeEventListener('storage', callback);
    window.removeEventListener(DENTAL_WIDGETS_STORAGE_EVENT, callback);
  };
};

interface SegmentedSubNavProps<T extends string> {
  layoutId: string;
  value: T;
  options: Array<{ id: T; label: string }>;
  onChange: (next: T) => void;
  compact?: boolean;
}

function SegmentedSubNav<T extends string>({
  layoutId,
  value,
  options,
  onChange,
  compact = false
}: SegmentedSubNavProps<T>) {
  return (
    <DentalSegmentedControl<T>
      layoutId={layoutId}
      ariaLabel="Section navigation"
      compact={compact}
      equalWidth={false}
      className="w-fit max-w-full overflow-x-auto scrollbar-none shrink-0 self-start"
      value={value}
      onChange={onChange}
      options={options.map(opt => ({ value: opt.id, label: opt.label }))}
    />
  );
}

interface StaffApiRecord {
  _id?: string;
  id?: string;
  name?: string;
  role?: string;
  specialization?: string;
}

interface HeaderMeta {
  title: string;
  description: string;
  icon: React.ReactNode;
}

interface ClinicalShortcut {
  tab: DentalSubTab;
  label: string;
  isPrimary?: boolean;
}

const SHORTCUTS_BY_TAB: Record<DentalSubTab, ClinicalShortcut[]> = {
  dashboard: [],
  appointments: [
    { tab: 'odontogram', label: 'Chart' },
    { tab: 'prescriptions', label: 'Rx & Consent' },
    { tab: 'pos', label: 'POS Checkout', isPrimary: true }
  ],
  patients: [
    { tab: 'odontogram', label: 'Chart' },
    { tab: 'prescriptions', label: 'Rx & Consent' },
    { tab: 'appointments', label: 'Book Visit', isPrimary: true }
  ],
  odontogram: [
    { tab: 'prescriptions', label: 'Rx & Consent' },
    { tab: 'lab_tracker', label: 'Lab Order' },
    { tab: 'pos', label: 'POS Checkout', isPrimary: true }
  ],
  prescriptions: [
    { tab: 'odontogram', label: 'Chart' },
    { tab: 'appointments', label: 'Appointments' },
    { tab: 'pos', label: 'POS Checkout', isPrimary: true }
  ],
  forms: [
    { tab: 'odontogram', label: 'Chart' },
    { tab: 'appointments', label: 'Appointments' },
    { tab: 'pos', label: 'POS Checkout', isPrimary: true }
  ],
  pos: [
    { tab: 'odontogram', label: 'Chart' },
    { tab: 'prescriptions', label: 'Rx & Consent' },
    { tab: 'invoices', label: 'Invoices', isPrimary: true }
  ],
  invoices: [
    { tab: 'patients', label: 'Patients' },
    { tab: 'pos', label: 'POS Checkout', isPrimary: true }
  ],
  insurance: [
    { tab: 'patients', label: 'Patients' },
    { tab: 'pos', label: 'POS Checkout', isPrimary: true }
  ],
  expenses: [
    { tab: 'patients', label: 'Patients' },
    { tab: 'pos', label: 'POS Checkout', isPrimary: true }
  ],
  lab_tracker: [
    { tab: 'odontogram', label: 'Chart' },
    { tab: 'appointments', label: 'Appointments' },
    { tab: 'pos', label: 'POS Checkout', isPrimary: true }
  ],
  services: [
    { tab: 'odontogram', label: 'Chart' },
    { tab: 'pos', label: 'POS Checkout', isPrimary: true }
  ],
  inventory: [
    { tab: 'services', label: 'Services' },
    { tab: 'appointments', label: 'Appointments' }
  ],
  sterilization: [
    { tab: 'odontogram', label: 'Chart' },
    { tab: 'appointments', label: 'Appointments' }
  ],
  staff: [
    { tab: 'appointments', label: 'Appointments' },
    { tab: 'invoices', label: 'Billing' }
  ],
  payroll: [
    { tab: 'appointments', label: 'Appointments' },
    { tab: 'invoices', label: 'Billing' }
  ]
};

function getHeaderMeta(tab: DentalSubTab): HeaderMeta {
  switch (tab) {
    case 'dashboard':
      return {
        title: 'Dashboard',
        description: 'Daily clinical pulse, operatory utilization and practice revenue',
        icon: <LayoutDashboard className="w-4 h-4" />
      };
    case 'appointments':
      return {
        title: 'Appointments',
        description: 'Schedule visits, monitor operatory chairs and manage recalls',
        icon: <CalendarDays className="w-4 h-4" />
      };
    case 'patients':
      return {
        title: 'Patients',
        description: 'Clinical EMR directory, medical history and treatment records',
        icon: <Users className="w-4 h-4" />
      };
    case 'services':
      return {
        title: 'Services & Pricing',
        description: 'Standardized dental procedures, clinical codes and fee schedule',
        icon: <Sparkles className="w-4 h-4" />
      };
    case 'odontogram':
      return {
        title: 'FDI Odontogram',
        description: 'Interactive tooth charting and multi-visit treatment planning',
        icon: <Layers className="w-4 h-4" />
      };
    case 'prescriptions':
      return {
        title: 'Rx & Digital Consent',
        description: 'Chairside e-prescriptions, dosage templates and patient consent',
        icon: <Pill className="w-4 h-4" />
      };
    case 'forms':
      return {
        title: 'Rx & Digital Consent',
        description: 'Chairside e-prescriptions, dosage templates and patient consent',
        icon: <FileSignature className="w-4 h-4" />
      };
    case 'pos':
      return {
        title: 'Point of Sale',
        description: 'Chairside checkout, split tenders and instant receipt generation',
        icon: <CreditCard className="w-4 h-4" />
      };
    case 'invoices':
      return {
        title: 'Billing & Finance',
        description: 'Patient invoices, installment ledgers, TPA claims and expenses',
        icon: <FileText className="w-4 h-4" />
      };
    case 'insurance':
      return {
        title: 'Billing & Finance',
        description: 'Patient invoices, installment ledgers, TPA claims and expenses',
        icon: <ShieldCheck className="w-4 h-4" />
      };
    case 'expenses':
      return {
        title: 'Billing & Finance',
        description: 'Patient invoices, installment ledgers, TPA claims and expenses',
        icon: <Receipt className="w-4 h-4" />
      };
    case 'inventory':
      return {
        title: 'Inventory',
        description: 'Clinical consumables, reorder thresholds and branch stock transfers',
        icon: <Package className="w-4 h-4" />
      };
    case 'sterilization':
      return {
        title: 'Sterilization',
        description: 'Autoclave cycles, biological spore tests and NABH compliance logs',
        icon: <ShieldCheck className="w-4 h-4" />
      };
    case 'staff':
      return {
        title: 'Staff & Payroll',
        description: 'Doctor roster, shift attendance and associate commission payouts',
        icon: <UserCheck className="w-4 h-4" />
      };
    case 'payroll':
      return {
        title: 'Staff & Payroll',
        description: 'Doctor roster, shift attendance and associate commission payouts',
        icon: <Banknote className="w-4 h-4" />
      };
    case 'lab_tracker':
      return {
        title: 'Dental Lab',
        description: 'Prosthetic crown, aligner and vendor case dispatch tracking',
        icon: <Truck className="w-4 h-4" />
      };
  }
}

export const DentalHubView: React.FC<DentalHubViewProps> = ({
  tenant,
  isDarkMode,
  controlledSubTab,
  onSubTabChange,
  onSelectCustomer,
  onNavigateToChats
}) => {
  const [activeSubTab, setActiveSubTab] = useState<DentalSubTab>(() =>
    resolveSubTab(controlledSubTab)
  );
  const [prevControlledSubTab, setPrevControlledSubTab] = useState(controlledSubTab);
  if (controlledSubTab !== prevControlledSubTab) {
    setPrevControlledSubTab(controlledSubTab);
    if (controlledSubTab) {
      const normalized = resolveSubTab(controlledSubTab);
      if (normalized !== activeSubTab) {
        setActiveSubTab(normalized);
      }
    }
  }

  const {
    selectedBranchId,
    branches: contextBranches,
    currentBranch,
    isMultiBranch: ctxMultiBranch,
    isSuperAdmin,
    demoPlan,
    switchBranch,
    staff: contextStaff
  } = useBranch();
  const [selectedBranch, setSelectedBranch] = useState<string>(selectedBranchId || 'branch_calicut');
  const [prevSelectedBranchId, setPrevSelectedBranchId] = useState(selectedBranchId);
  if (selectedBranchId && selectedBranchId !== prevSelectedBranchId) {
    setPrevSelectedBranchId(selectedBranchId);
    if (selectedBranchId !== selectedBranch) {
      setSelectedBranch(selectedBranchId);
    }
  }

  const [bookingPrefill, setBookingPrefill] = useState<{
    customerId: string;
    patientName: string;
    patientPhone: string;
    serviceName: string;
    toothNumbers?: number[];
    doctorName?: string;
  } | null>(null);
  const [posPrefill, setPosPrefill] = useState<PosPrefillPayload | null>(null);
  const [labOrderPrefill, setLabOrderPrefill] = useState<DentalLabOrderPrefill | null>(null);

  const maskPiiMode =
    typeof window !== 'undefined'
      ? shouldMaskPatientPii(localStorage.getItem('tharo_user_role') || undefined)
      : false;

  const showKpiWidgets = useSyncExternalStore(
    subscribeDentalWidgetsStorage,
    () => {
      try {
        return window.localStorage.getItem(DENTAL_WIDGETS_VISIBLE_STORAGE_KEY) !== 'false';
      } catch {
        return true;
      }
    },
    () => true
  );
  const toggleKpiWidgets = () => {
    const next = !showKpiWidgets;
    try {
      window.localStorage.setItem(DENTAL_WIDGETS_VISIBLE_STORAGE_KEY, String(next));
      window.dispatchEvent(new Event(DENTAL_WIDGETS_STORAGE_EVENT));
    } catch {}
  };

  const [hubBanner, setHubBanner] = useState<{
    type: 'success' | 'error';
    text: string;
    url?: string;
  } | null>(null);
  const bannerTimerRef = useRef<number | null>(null);

  const showHubNotice = useCallback(
    (type: 'success' | 'error', text: string, url?: string) => {
      setHubBanner({ type, text, url });
      if (bannerTimerRef.current) {
        window.clearTimeout(bannerTimerRef.current);
      }
      bannerTimerRef.current = window.setTimeout(() => {
        setHubBanner(prev => (prev?.text === text ? null : prev));
      }, 4800);
    },
    []
  );

  useEffect(() => {
    return () => {
      if (bannerTimerRef.current) {
        window.clearTimeout(bannerTimerRef.current);
      }
    };
  }, []);

  const handleSetTab = (tab: DentalSubTab) => {
    setActiveSubTab(tab);
    onSubTabChange?.(tab);
  };

  useEffect(() => {
    const handleWidgetDrilldown = (event: Event) => {
      const detail = (
        event as CustomEvent<{
          vertical?: string;
          widgetId?: string;
          targetSubTab?: string;
        }>
      ).detail;
      if (!detail || (detail.vertical && detail.vertical !== 'dental')) return;

      if (detail.widgetId === 'clinic_hygiene_recalls') {
        try {
          window.sessionStorage.setItem('tharo_dental_appts_target_tab', 'recalls');
          window.dispatchEvent(
            new CustomEvent('tharo:dental-appts-mode', { detail: { mode: 'recalls' } })
          );
        } catch {}
        setActiveSubTab('appointments');
        onSubTabChange?.('appointments');
        return;
      }

      if (detail.targetSubTab) {
        const normalized = resolveSubTab(detail.targetSubTab);
        setActiveSubTab(normalized);
        onSubTabChange?.(normalized);
      }
    };

    window.addEventListener('tharo:widget-drilldown', handleWidgetDrilldown);
    return () => window.removeEventListener('tharo:widget-drilldown', handleWidgetDrilldown);
  }, [onSubTabChange]);

  // Core Data States (strictly live, zero mock defaults)
  const [loading, setLoading] = useState(true);
  const [metrics, setMetrics] = useState({
    appointments: { total: 0, cancelled: 0, active: 0 },
    checkIns: 0,
    billing: 0,
    paymentsReceived: 0
  });
  const [liveQueue, setLiveQueue] = useState<DentalAppointment[]>([]);
  const [allAppointments, setAllAppointments] = useState<DentalAppointment[]>([]);
  const [doctorsActivity, setDoctorsActivity] = useState<DoctorActivity[]>([]);
  const [allInvoices, setAllInvoices] = useState<DentalInvoice[]>([]);
  const [toothRecords, setToothRecords] = useState<Record<number, DentalToothRecord>>({});
  const [insuranceClaims, setInsuranceClaims] = useState<ClaimRecord[]>([]);
  const [patients, setPatients] = useState<DentalPatientEMR[]>([]);
  const [prescriptions, setPrescriptions] = useState<DentalPrescription[]>([]);
  const [vendors, setVendors] = useState<DentalVendor[]>([]);
  const [dentalServices, setDentalServices] = useState<DentalService[]>([]);
  const [inventoryItems, setInventoryItems] = useState<DentalInventoryItem[]>([]);
  const [treatmentPlans, setTreatmentPlans] = useState<DentalTreatmentPlan[]>([]);
  const [staffDoctors, setStaffDoctors] = useState<
    Array<{ id: string; name: string; specialization?: string }>
  >([]);
  const [labOrders, setLabOrders] = useState<DentalLabOrder[]>([]);

  interface ActivePatientContext {
    customerId: string;
    patientName: string;
    patientPhone: string;
    doctorName?: string;
  }

  const [selectedDoctorId, setSelectedDoctorId] = useState<string>('');
  const [doctorPatientOverrides, setDoctorPatientOverrides] = useState<
    Record<string, ActivePatientContext>
  >({});
  const [isClinicalContextOpen, setIsClinicalContextOpen] = useState<boolean>(true);

  const [fetchedMultiBranch, setFetchedMultiBranch] = useState<boolean | null>(null);
  const [fetchedBranches, setFetchedBranches] = useState<DentalBranch[]>([]);

  const branches =
    fetchedBranches.length > 0
      ? fetchedBranches
      : (contextBranches as DentalBranch[]) || [];
  const isMultiBranch = fetchedMultiBranch ?? ctxMultiBranch;
  const effectiveCanSwitchBranches =
    isSuperAdmin && demoPlan !== 'BASIC' && isMultiBranch && branches.length > 1;
  const activeBranchSelection =
    !effectiveCanSwitchBranches && selectedBranch === 'all'
      ? selectedBranchId || branches[0]?.id || 'branch_calicut'
      : selectedBranch;

  const activeWorkingDoctors = useMemo(() => {
    const normalizeName = (n?: string) =>
      (n || '').toLowerCase().replace(/^dr\.?\s*/i, '').trim();

    const branchDocs = getBranchDoctors(contextStaff, activeBranchSelection);
    const list: Array<{ id: string; name: string; specialization?: string }> = [];
    const seenNames = new Set<string>();

    for (const member of branchDocs) {
      if (!isDoctorDutyActive(member)) continue;
      const docId = member.staffId || member.id;
      const norm = normalizeName(member.name);
      if (norm) seenNames.add(norm);
      list.push({
        id: docId,
        name: member.name,
        specialization: member.designation || member.roleName
      });
    }

    const inactiveIds = new Set(
      branchDocs.filter(m => !isDoctorDutyActive(m)).map(m => m.staffId || m.id)
    );
    const inactiveNames = new Set(
      branchDocs.filter(m => !isDoctorDutyActive(m)).map(m => normalizeName(m.name))
    );

    for (const d of doctorsActivity) {
      const norm = normalizeName(d.name);
      if (d.status === 'unavailable' || d.dutyStatus === 'away' || d.dutyStatus === 'offline') {
        continue;
      }
      if (inactiveIds.has(d.id) || (norm && inactiveNames.has(norm))) continue;
      if (list.some(x => x.id === d.id) || (norm && seenNames.has(norm))) continue;
      if (norm) seenNames.add(norm);
      list.push({ id: d.id, name: d.name, specialization: d.specialization });
    }

    return list;
  }, [contextStaff, activeBranchSelection, doctorsActivity]);

  const resolvePatientForDoctor = useCallback(
    (
      doc: { id: string; name: string } | null,
      queueSource: DentalAppointment[],
      apptsSource: DentalAppointment[],
      activitySource: DoctorActivity[],
      overrides: Record<string, ActivePatientContext>
    ): ActivePatientContext => {
      if (!doc) {
        return { customerId: '', patientName: '', patientPhone: '', doctorName: '' };
      }
      const override = overrides[doc.id];
      if (override !== undefined) {
        return { ...override, doctorName: override.doctorName || doc.name };
      }

      const normDoc = doc.name.toLowerCase().replace(/^dr\.?\s*/i, '').trim();
      const matchesDoc = (dId?: string, dName?: string) =>
        Boolean(
          (dId && dId === doc.id) ||
            (dName && normDoc && dName.toLowerCase().includes(normDoc))
        );

      const combined = [...queueSource, ...apptsSource];
      const inChairAppt = combined.find(
        a => a.status === 'in_process' && matchesDoc(a.doctorId, a.doctorName)
      );
      if (inChairAppt) {
        return {
          customerId: inChairAppt.customerId || '',
          patientName: inChairAppt.patientName,
          patientPhone: inChairAppt.patientPhone || '',
          doctorName: doc.name
        };
      }

      const checkedInAppt = combined.find(
        a => a.status === 'checked_in' && matchesDoc(a.doctorId, a.doctorName)
      );
      if (checkedInAppt) {
        return {
          customerId: checkedInAppt.customerId || '',
          patientName: checkedInAppt.patientName,
          patientPhone: checkedInAppt.patientPhone || '',
          doctorName: doc.name
        };
      }

      const act = activitySource.find(
        d => d.id === doc.id || (d.name && normDoc && d.name.toLowerCase().includes(normDoc))
      );
      if (act?.activePatient?.name) {
        return {
          customerId: act.activePatient.customerId || '',
          patientName: act.activePatient.name,
          patientPhone: act.activePatient.patientPhone || '',
          doctorName: doc.name
        };
      }
      if (act?.nextPatient?.name) {
        return {
          customerId: act.nextPatient.customerId || '',
          patientName: act.nextPatient.name,
          patientPhone: act.nextPatient.patientPhone || '',
          doctorName: doc.name
        };
      }

      return { customerId: '', patientName: '', patientPhone: '', doctorName: doc.name };
    },
    []
  );

  const selectedActiveDoctor = useMemo(() => {
    if (activeWorkingDoctors.length === 0) return null;
    if (selectedDoctorId) {
      const exact = activeWorkingDoctors.find(d => d.id === selectedDoctorId);
      if (exact) return exact;
    }
    const doctorWithActivePatient = activeWorkingDoctors.find(d => {
      const resolved = resolvePatientForDoctor(
        d,
        liveQueue,
        allAppointments,
        doctorsActivity,
        doctorPatientOverrides
      );
      return Boolean(resolved.patientName);
    });
    return doctorWithActivePatient || activeWorkingDoctors[0];
  }, [
    activeWorkingDoctors,
    selectedDoctorId,
    liveQueue,
    allAppointments,
    doctorsActivity,
    doctorPatientOverrides,
    resolvePatientForDoctor
  ]);

  const activeChartPatient = useMemo(
    () =>
      resolvePatientForDoctor(
        selectedActiveDoctor,
        liveQueue,
        allAppointments,
        doctorsActivity,
        doctorPatientOverrides
      ),
    [
      selectedActiveDoctor,
      liveQueue,
      allAppointments,
      doctorsActivity,
      doctorPatientOverrides,
      resolvePatientForDoctor
    ]
  );

  const contextStaffRef = useRef(contextStaff);

  useEffect(() => {
    contextStaffRef.current = contextStaff;
  }, [contextStaff]);

  const handleOpenPosWithPrefill = (payload: PosPrefillPayload) => {
    if (payload.patientName) {
      const docKey = selectedActiveDoctor?.id || 'default';
      setDoctorPatientOverrides(prev => ({
        ...prev,
        [docKey]: {
          customerId: payload.customerId || '',
          patientName: payload.patientName || '',
          patientPhone: payload.patientPhone || '',
          doctorName: payload.doctorName || selectedActiveDoctor?.name
        }
      }));
    }
    setPosPrefill(payload);
    handleSetTab('pos');
  };

  const handleOpenLabOrderWithPrefill = (payload: {
    customerId?: string;
    patientName: string;
    patientPhone: string;
    doctorName?: string;
    itemType?: string;
    toothNumbers?: number[];
  }) => {
    setLabOrderPrefill({
      customerId: payload.customerId,
      patientName: payload.patientName,
      patientPhone: payload.patientPhone,
      doctorName: payload.doctorName,
      itemType: payload.itemType,
      toothNumbers: payload.toothNumbers
    });
    handleSetTab('lab_tracker');
  };

  // Concurrent Fetch for Dashboard & Dental Core State
  const fetchDashboardData = useCallback(async () => {
    setLoading(true);
    const branchParam =
      activeBranchSelection && activeBranchSelection !== 'all'
        ? `branchId=${encodeURIComponent(activeBranchSelection)}`
        : '';
    const withBranch = (base: string) => (branchParam ? `${base}?${branchParam}` : base);

    try {
      const results = await Promise.allSettled([
        apiClient('/api/dental/branches'),
        apiClient(withBranch('/api/dental/dashboard')),
        apiClient(withBranch('/api/dental/appointments')),
        apiClient(withBranch('/api/dental/invoices')),
        apiClient(withBranch('/api/dental/insurance-claims')),
        apiClient(withBranch('/api/dental/patients')),
        apiClient(withBranch('/api/dental/prescriptions')),
        apiClient(withBranch('/api/dental/lab-orders')),
        apiClient(withBranch('/api/dental/vendors')),
        apiClient(withBranch('/api/dental/services')),
        apiClient(withBranch('/api/dental/treatment-plans')),
        apiClient(withBranch('/api/dental/staff')),
        apiClient(withBranch('/api/dental/inventory'))
      ]);

      const [
        branchRes,
        dashSettled,
        apptSettled,
        invSettled,
        claimsSettled,
        patSettled,
        rxSettled,
        labSettled,
        venSettled,
        srvSettled,
        tpSettled,
        staffSettled,
        invItemsSettled
      ] = results;

      if (branchRes.status === 'fulfilled' && branchRes.value?.branches) {
        setFetchedBranches(branchRes.value.branches);
        setFetchedMultiBranch(Boolean(branchRes.value.isMultiBranch));
      }

      const dashRes = dashSettled.status === 'fulfilled' ? dashSettled.value : null;
      if (dashRes) {
        if (dashRes.metrics) setMetrics(dashRes.metrics);
        if (dashRes.liveQueue) setLiveQueue(dashRes.liveQueue);
        if (dashRes.doctorsActivity) setDoctorsActivity(dashRes.doctorsActivity);
      }

      if (apptSettled.status === 'fulfilled' && apptSettled.value?.appointments) {
        setAllAppointments(apptSettled.value.appointments);
      }

      if (invSettled.status === 'fulfilled' && invSettled.value?.invoices) {
        setAllInvoices(invSettled.value.invoices);
      }

      if (claimsSettled.status === 'fulfilled' && claimsSettled.value?.claims) {
        setInsuranceClaims(claimsSettled.value.claims);
      }

      if (patSettled.status === 'fulfilled' && patSettled.value?.patients) {
        setPatients(patSettled.value.patients);
      }

      if (rxSettled.status === 'fulfilled' && rxSettled.value?.prescriptions) {
        setPrescriptions(rxSettled.value.prescriptions);
      }

      if (labSettled.status === 'fulfilled') {
        setLabOrders(labSettled.value?.labOrders || []);
      }

      if (venSettled.status === 'fulfilled' && venSettled.value?.vendors) {
        setVendors(venSettled.value.vendors);
      }

      if (srvSettled.status === 'fulfilled' && srvSettled.value?.services) {
        setDentalServices(srvSettled.value.services);
      }

      if (tpSettled.status === 'fulfilled') {
        setTreatmentPlans(tpSettled.value?.plans || []);
      }

      let resolvedDoctors: Array<{ id: string; name: string; specialization?: string }> = [];
      if (staffSettled.status === 'fulfilled') {
        const staffList: StaffApiRecord[] = staffSettled.value?.staff || [];
        resolvedDoctors = staffList
          .filter(
            s =>
              !s.role ||
              ['doctor', 'dentist', 'specialist', 'admin'].includes(String(s.role).toLowerCase()) ||
              String(s.name || '').toLowerCase().startsWith('dr')
          )
          .map(s => ({
            id: s._id || s.id || s.name || 'attending_doc',
            name: s.name || 'Attending Dentist',
            specialization: s.specialization || ''
          }));
      }
      if (resolvedDoctors.length === 0 && contextStaffRef.current?.length > 0) {
        resolvedDoctors = (contextStaffRef.current as StaffApiRecord[]).map(s => ({
          id: s._id || s.id || s.name || 'attending_doc',
          name: s.name || 'Attending Dentist',
          specialization: s.specialization || ''
        }));
      }
      if (resolvedDoctors.length > 0) {
        setStaffDoctors(resolvedDoctors);
      }

      if (invItemsSettled.status === 'fulfilled') {
        setInventoryItems(invItemsSettled.value?.items || []);
      }
    } finally {
      setLoading(false);
    }
  }, [activeBranchSelection]);

  useEffect(() => {
    void Promise.resolve().then(() => {
      void fetchDashboardData();
    });
  }, [fetchDashboardData]);

  // Synchronize Odontogram tooth records whenever active doctor/patient changes
  useEffect(() => {
    const custId = activeChartPatient.customerId;
    let active = true;

    const loadPatientToothRecords = async () => {
      if (!custId) {
        if (active) setToothRecords({});
        return;
      }
      try {
        const chartRes = await apiClient(`/api/dental/chart/${custId}`);
        if (!active) return;
        if (chartRes?.records) {
          const map: Record<number, DentalToothRecord> = {};
          for (const r of chartRes.records) {
            map[r.toothNumber] = r;
          }
          setToothRecords(map);
        } else {
          setToothRecords({});
        }
      } catch (err) {
        console.warn('Could not load chart data from backend:', err);
        if (active) setToothRecords({});
      }
    };

    void loadPatientToothRecords();
    return () => {
      active = false;
    };
  }, [activeChartPatient.customerId]);

  const handleSelectChartPatient = async (patient: ActivePatientContext) => {
    const docKey = selectedActiveDoctor?.id || 'default';
    setDoctorPatientOverrides(prev => ({
      ...prev,
      [docKey]: {
        ...patient,
        doctorName: patient.doctorName || selectedActiveDoctor?.name || ''
      }
    }));
  };

  const handleSelectActiveDoctor = (nextDocId: string) => {
    setSelectedDoctorId(nextDocId);
  };

  // Persist procedure directly into MongoDB Treatment Plans
  const handleAddToTreatmentTray = async (procedure: {
    code: string;
    description: string;
    toothNumbers: number[];
    price: number;
  }) => {
    if (!activeChartPatient.customerId && !activeChartPatient.patientName) {
      showHubNotice('error', 'Select a patient first to save a treatment plan');
      return;
    }
    try {
      const targetBranch =
        activeBranchSelection && activeBranchSelection !== 'all'
          ? activeBranchSelection
          : 'branch_calicut';
      const existingPlan = treatmentPlans.find(
        p => p.customerId === activeChartPatient.customerId && p.status !== 'completed'
      );
      const itemPayload = {
        toothNumber: procedure.toothNumbers?.[0],
        procedureCode: procedure.code,
        description: procedure.description,
        unitPrice: Number(procedure.price || 0),
        discount: 0,
        phaseStatus: 'proposed' as DentalTreatmentPhaseStatus
      };

      if (existingPlan && existingPlan._id) {
        const res = await apiClient(`/api/dental/treatment-plans/${existingPlan._id}`, {
          method: 'PUT',
          body: JSON.stringify({
            items: [...(existingPlan.items || []), itemPayload]
          })
        });
        if (res?.plan) {
          setTreatmentPlans(prev => prev.map(p => (p._id === res.plan._id ? res.plan : p)));
        }
      } else {
        const res = await apiClient('/api/dental/treatment-plans', {
          method: 'POST',
          body: JSON.stringify({
            branchId: targetBranch,
            customerId: activeChartPatient.customerId || undefined,
            patientName: activeChartPatient.patientName,
            patientPhone: activeChartPatient.patientPhone || '+91 00000 00000',
            doctorId: selectedActiveDoctor?.id || staffDoctors[0]?.id || 'attending_doc',
            doctorName:
              activeChartPatient.doctorName ||
              selectedActiveDoctor?.name ||
              staffDoctors[0]?.name ||
              'Attending Dentist',
            items: [itemPayload],
            status: 'proposed'
          })
        });
        if (res?.plan) {
          setTreatmentPlans(prev => [res.plan, ...prev]);
        }
      }
      showHubNotice('success', `Saved procedure to ${activeChartPatient.patientName}'s treatment plan`);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to save treatment plan';
      showHubNotice('error', msg);
    }
  };

  // Status transitions in Live Queue & Appointments
  const handleUpdateStatus = async (
    apptId: string,
    nextStatus: DentalAppointmentStatus,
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
  ) => {
    try {
      await apiClient(`/api/dental/appointments/${apptId}/status`, {
        method: 'PATCH',
        body: JSON.stringify({
          status: nextStatus,
          completionAction,
          customMessage,
          followUpBooking
        })
      });
      setLiveQueue(prev =>
        prev.map(a =>
          a._id === apptId
            ? {
                ...a,
                status: nextStatus,
                slotAssigned:
                  nextStatus === 'confirmed' || nextStatus === 'booked' ? true : a.slotAssigned
              }
            : a
        )
      );
      setAllAppointments(prev =>
        prev.map(a =>
          a._id === apptId
            ? {
                ...a,
                status: nextStatus,
                slotAssigned:
                  nextStatus === 'confirmed' || nextStatus === 'booked' ? true : a.slotAssigned
              }
            : a
        )
      );
      fetchDashboardData();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Error';
      showHubNotice('error', `Error updating queue status: ${msg}`);
    }
  };

  // Update Tooth Record on Odontogram
  const handleUpdateTooth = async (toothNumber: number, data: Partial<DentalToothRecord>) => {
    const custId = activeChartPatient.customerId;
    setToothRecords(prev => ({
      ...prev,
      [toothNumber]: {
        ...(prev[toothNumber] || {
          tenantId: '',
          customerId: custId,
          toothNumber,
          surfaces: {
            mesial: 'sound',
            distal: 'sound',
            occlusal: 'sound',
            buccal: 'sound',
            lingual: 'sound'
          },
          condition: 'healthy'
        }),
        ...data
      }
    }));

    if (!custId) return;
    try {
      await apiClient(`/api/dental/chart/${custId}/tooth/${toothNumber}`, {
        method: 'PUT',
        body: JSON.stringify({
          ...data,
          doctorId: selectedActiveDoctor?.id || staffDoctors[0]?.id || 'attending_doc'
        })
      });
    } catch (err) {
      console.warn('Could not sync tooth update to backend:', err);
    }
  };

  // Create E-Prescription
  const handleCreatePrescription = async (payload: Record<string, unknown>): Promise<boolean> => {
    const res = await apiClient('/api/dental/prescriptions', {
      method: 'POST',
      body: JSON.stringify(payload)
    });
    if (res?.prescription) {
      setPrescriptions(prev => [res.prescription, ...prev]);
      fetchDashboardData();
      return true;
    }
    return false;
  };

  // Quick WhatsApp Dispatch Helper
  const handleOpenWhatsApp = (patient: { name: string; phone: string }) => {
    const cleanPhone = patient.phone.replace(/[^0-9]/g, '');
    const message = encodeURIComponent(
      `Hello ${patient.name}, greeting from ${tenant?.name || 'ABC Dental Clinic'}.\nWe are reaching out regarding your upcoming dental appointment and follow-up care. Let us know if you have any questions!`
    );
    window.open(`https://wa.me/${cleanPhone}?text=${message}`, '_blank');
  };

  // In-App WhatsApp Chats Navigator
  const handleOpenInAppChat = (patient: { customerId?: string; name: string; phone: string }) => {
    if (onSelectCustomer && onNavigateToChats) {
      onSelectCustomer({
        _id: patient.customerId || `cust_${patient.phone.replace(/[^0-9]/g, '')}`,
        name: patient.name,
        phone: patient.phone,
        chatStatus: 'open',
        tags: ['dental_patient'],
        leadStage: 'consultation_booked'
      } as unknown as Customer);
      onNavigateToChats();
    } else {
      handleOpenWhatsApp(patient);
    }
  };

  const activeBranchObj =
    branches.find(b => b.id === activeBranchSelection) || (currentBranch as DentalBranch | null) || null;
  const currentBranchName =
    activeBranchObj?.name || (activeBranchSelection === 'all' ? 'All Branches' : 'Active Branch');
  const headerMeta = getHeaderMeta(activeSubTab);
  const contextualShortcuts = SHORTCUTS_BY_TAB[activeSubTab] || [];
  const { isToolbarCompact: isDentalToolbarCompact } = useAdaptiveWorkspaceLayout(
    'dental-os-workspace'
  );

  return (
    <MotionConfig reducedMotion="user">
      <div
        data-tahoe-tooltip-scope="true"
        className="dental-os-root relative flex-1 flex flex-col h-full min-w-0 overflow-hidden bg-transparent text-slate-900 dark:text-zinc-100 font-sans"
      >
        <TahoeDelegatedTooltips />
        {/* Fixed Non-Scrolling Upper Section (Header + Collapsible Curved Clinical Context Box) */}
        <div className="shrink-0 bg-white/85 dark:bg-[#121216]/90 backdrop-blur-xl border-b border-slate-200/75 dark:border-white/10">
          <header className="px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-teal-50 dark:bg-teal-500/10 border border-teal-200/80 dark:border-teal-500/30 text-teal-600 dark:text-teal-400 flex items-center justify-center shrink-0">
                {headerMeta.icon}
              </div>
              <div className="min-w-0">
                <h1 className="font-semibold text-base sm:text-lg text-slate-900 dark:text-white leading-tight truncate">
                  {headerMeta.title}
                </h1>
                <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5 truncate">
                  {headerMeta.description}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {activeSubTab !== 'dashboard' && !isClinicalContextOpen && (
                <button
                  type="button"
                  onClick={() => setIsClinicalContextOpen(true)}
                  className="px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#1C1C22] hover:border-slate-300 dark:hover:border-white/25 text-slate-700 dark:text-zinc-200 text-xs font-medium flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap shrink-0"
                  title="Show active doctor and patient bar"
                >
                  <Stethoscope className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400 shrink-0" />
                  <span>Doctor & Patient</span>
                </button>
              )}

              {effectiveCanSwitchBranches ? (
                <DentalSelect
                  value={activeBranchSelection}
                  onChange={val => {
                    setSelectedBranch(val);
                    if (val !== 'all') {
                      void switchBranch(val);
                    }
                  }}
                  ariaLabel="Active clinic branch"
                  size="sm"
                  align="right"
                  searchable={false}
                  minMenuWidth={200}
                  icon={<Building className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />}
                  triggerClassName="bg-white dark:bg-[#1C1C22] border-slate-200/90 dark:border-white/12 font-semibold max-w-[200px]"
                  options={[
                    ...branches.map(b => ({ value: b.id, label: b.name })),
                    { value: 'all', label: 'All Branches' }
                  ]}
                />
              ) : (
                <div className="px-3 py-1.5 rounded-xl bg-white dark:bg-[#1C1C22] border border-slate-200/80 dark:border-white/10 text-xs font-semibold text-slate-700 dark:text-zinc-200 flex items-center gap-1.5 whitespace-nowrap">
                  <Building className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400 shrink-0" />
                  <span className="truncate max-w-[180px]">{currentBranchName}</span>
                </div>
              )}

              {activeSubTab !== 'dashboard' && (() => {
                const tabHasKpiWidgets =
                  activeSubTab !== 'appointments' &&
                  activeSubTab !== 'odontogram' &&
                  activeSubTab !== 'pos';
                return (
                  <button
                    type="button"
                    disabled={!tabHasKpiWidgets}
                    aria-disabled={!tabHasKpiWidgets || undefined}
                    onClick={() => {
                      if (tabHasKpiWidgets) toggleKpiWidgets();
                    }}
                    aria-pressed={tabHasKpiWidgets ? showKpiWidgets : undefined}
                    title={
                      !tabHasKpiWidgets
                        ? 'No summary widgets on this view'
                        : showKpiWidgets
                        ? 'Hide Summary Widgets'
                        : 'Show Summary Widgets'
                    }
                    aria-label={
                      !tabHasKpiWidgets
                        ? 'No summary widgets on this view'
                        : showKpiWidgets
                        ? 'Hide Summary Widgets'
                        : 'Show Summary Widgets'
                    }
                    className={`px-2.5 py-1.5 rounded-xl border text-xs font-semibold flex items-center gap-1.5 shadow-2xs transition shrink-0 whitespace-nowrap ${
                      !tabHasKpiWidgets
                        ? 'border-slate-200/75 dark:border-white/[0.07] bg-slate-100/75 dark:bg-white/[0.04] text-slate-400 dark:text-zinc-500 opacity-50 cursor-not-allowed'
                        : showKpiWidgets
                        ? 'border-slate-200 dark:border-white/10 bg-white dark:bg-[#1C1C22] hover:bg-slate-50 dark:hover:bg-[#24242B] text-slate-700 dark:text-zinc-200 cursor-pointer'
                        : 'border-slate-300 dark:border-white/20 bg-slate-100/90 dark:bg-white/[0.08] hover:bg-slate-200/70 dark:hover:bg-white/[0.12] text-slate-800 dark:text-zinc-100 cursor-pointer'
                    }`}
                  >
                    {tabHasKpiWidgets && showKpiWidgets ? (
                      <PanelTopClose className="w-3.5 h-3.5 text-slate-600 dark:text-zinc-300" />
                    ) : (
                      <PanelTopOpen
                        className={`w-3.5 h-3.5 ${
                          tabHasKpiWidgets
                            ? 'text-teal-600 dark:text-teal-400'
                            : 'text-slate-400 dark:text-zinc-500'
                        }`}
                      />
                    )}
                    <span className="hidden md:inline">
                      {!tabHasKpiWidgets || showKpiWidgets ? 'Hide Widgets' : 'Show Widgets'}
                    </span>
                  </button>
                );
              })()}

              <button
                type="button"
                onClick={fetchDashboardData}
                className="w-8 h-8 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#1C1C22] text-slate-500 hover:text-slate-800 dark:hover:text-white flex items-center justify-center transition cursor-pointer shrink-0"
                title="Refresh Live Data"
                aria-label="Refresh live data"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              </button>
            </div>
          </header>

          {/* Curved-Corner Clinical Context Box (Shown on all features except Dashboard; collapsible with X) */}
          <AnimatePresence initial={false}>
            {activeSubTab !== 'dashboard' && isClinicalContextOpen && (
              <motion.div
                key="clinical-context-bar"
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: 'auto', opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                className="overflow-hidden px-4 sm:px-6"
              >
                <div className="mb-3 px-3.5 py-2 rounded-2xl bg-white dark:bg-[#1C1C22] border border-slate-200/85 dark:border-white/12 flex flex-wrap items-center justify-between gap-3 text-xs">
                  {/* Left: Active Doctor Dropdown + Active Patient Name Only */}
                  <div className="flex flex-wrap items-center gap-3 min-w-0">
                    <div className="relative flex items-center gap-1.5 shrink-0">
                      <Stethoscope className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400 shrink-0" />
                      <span className="text-slate-500 dark:text-zinc-400 font-medium">
                        Doctor
                      </span>
                      {activeWorkingDoctors.length > 0 ? (
                        <DentalSelect
                          value={selectedActiveDoctor?.id || ''}
                          onChange={handleSelectActiveDoctor}
                          ariaLabel="Active working doctor"
                          size="sm"
                          align="left"
                          searchable={activeWorkingDoctors.length > 6}
                          minMenuWidth={190}
                          triggerClassName="bg-slate-50/90 dark:bg-[#24242B] border-slate-200/80 dark:border-white/10 font-semibold max-w-[200px] py-1"
                          options={activeWorkingDoctors.map(doc => ({
                            value: doc.id,
                            label: doc.name
                          }))}
                        />
                      ) : (
                        <span className="font-medium text-slate-400 dark:text-zinc-500 pl-1">
                          No active doctors
                        </span>
                      )}
                    </div>

                    <div className="h-4 w-px bg-slate-200/90 dark:bg-white/10 hidden sm:block shrink-0" />

                    <div className="flex items-center gap-2 min-w-0">
                      <span className="text-slate-500 dark:text-zinc-400 font-medium shrink-0">
                        Active Patient
                      </span>
                      <span
                        className={`truncate ${
                          activeChartPatient.patientName
                            ? 'font-semibold text-slate-900 dark:text-white'
                            : 'font-medium text-slate-400 dark:text-zinc-500'
                        }`}
                      >
                        {activeChartPatient.patientName || 'No active patient'}
                      </span>
                    </div>
                  </div>

                  {/* Right: Contextual Page Shortcuts + Close Icon */}
                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    {contextualShortcuts.map(shortcut => (
                      <button
                        key={shortcut.tab}
                        type="button"
                        onClick={() => handleSetTab(shortcut.tab)}
                        className={
                          shortcut.isPrimary
                            ? 'px-2.5 py-1 rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900 hover:bg-black dark:hover:bg-zinc-200 font-semibold cursor-pointer transition whitespace-nowrap shrink-0'
                            : 'px-2.5 py-1 rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-[#121216] hover:border-slate-300 dark:hover:border-white/25 text-slate-700 dark:text-zinc-200 font-medium cursor-pointer transition whitespace-nowrap shrink-0'
                        }
                      >
                        {shortcut.label}
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={() => setIsClinicalContextOpen(false)}
                      className="ml-0.5 w-7 h-7 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-900/5 dark:hover:bg-white/10 transition cursor-pointer shrink-0"
                      title="Hide active doctor and patient bar"
                      aria-label="Hide active doctor and patient bar"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Main Body Content */}
        <div
          id="dental-os-workspace"
          className="@container relative flex-1 min-h-0 flex flex-col overflow-hidden"
        >
        {activeSubTab === 'appointments' ? (
          <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
            <AppointmentsSplitView
              appointments={allAppointments.length > 0 ? allAppointments : liveQueue}
              services={dentalServices}
              clinicSlug={tenant?.slug || 'calicut-dental'}
              onRefresh={fetchDashboardData}
              onUpdateStatus={handleUpdateStatus}
              onSelectPatientChart={patient => {
                handleSelectChartPatient(patient);
                handleSetTab('odontogram');
              }}
              onNavigateToPrescriptions={patient => {
                handleSelectChartPatient(patient);
                handleSetTab('prescriptions');
              }}
              onOpenWhatsApp={handleOpenInAppChat}
              onOpenPos={handleOpenPosWithPrefill}
              loading={loading}
              selectedBranch={activeBranchSelection}
              branches={branches}
              onBranchChange={next => {
                if (effectiveCanSwitchBranches) setSelectedBranch(next);
              }}
              bookingPrefill={bookingPrefill}
              onClearBookingPrefill={() => setBookingPrefill(null)}
              maskPatientPii={maskPiiMode}
            />
          </div>
        ) : (
          <div
            className={
              activeSubTab === 'dashboard' || activeSubTab === 'odontogram' || activeSubTab === 'pos'
                ? 'flex-1 min-h-0 overflow-y-auto overflow-x-hidden p-4 sm:p-6 space-y-5 scrollbar-none'
                : 'flex-1 min-h-0 min-w-0 overflow-y-auto overflow-x-hidden lg:overflow-hidden lg:flex lg:flex-col p-3 sm:p-5 space-y-4 lg:space-y-0 scrollbar-none'
            }
          >
            {(activeSubTab === 'prescriptions' || activeSubTab === 'forms') && (
              <div className="mb-3 shrink-0">
                <SegmentedSubNav
                  layoutId="dental-subtab-clinical"
                  compact={isDentalToolbarCompact}
                  value={activeSubTab}
                  options={[
                    { id: 'prescriptions', label: 'Prescriptions (Rx)' },
                    { id: 'forms', label: 'Digital Consent Forms' }
                  ]}
                  onChange={handleSetTab}
                />
              </div>
            )}

            {(activeSubTab === 'invoices' ||
              activeSubTab === 'insurance' ||
              activeSubTab === 'expenses') && (
              <div className="mb-3 shrink-0">
                <SegmentedSubNav
                  layoutId="dental-subtab-billing"
                  compact={isDentalToolbarCompact}
                  value={activeSubTab}
                  options={[
                    { id: 'invoices', label: 'Invoices & Treatment Plans' },
                    { id: 'insurance', label: 'Insurance & TPA Claims' },
                    { id: 'expenses', label: 'Clinic Expenses' }
                  ]}
                  onChange={handleSetTab}
                />
              </div>
            )}

            {(activeSubTab === 'staff' || activeSubTab === 'payroll') && (
              <div className="mb-3 shrink-0">
                <SegmentedSubNav
                  layoutId="dental-subtab-staff"
                  compact={isDentalToolbarCompact}
                  value={activeSubTab}
                  options={[
                    { id: 'staff', label: 'Staff & Attendance' },
                    { id: 'payroll', label: 'Payroll & Commissions' }
                  ]}
                  onChange={handleSetTab}
                />
              </div>
            )}

            {activeSubTab === 'dashboard' && (
              <DentalDashboardView
                tenant={tenant}
                selectedBranch={activeBranchSelection}
                branches={branches}
                metrics={metrics}
                liveQueue={liveQueue}
                allAppointments={allAppointments}
                allInvoices={allInvoices}
                doctorsActivity={doctorsActivity}
                patients={patients}
                insuranceClaims={insuranceClaims}
                labOrders={labOrders}
                onSelectChartPatient={handleSelectChartPatient}
                onNavigateToTab={tab => handleSetTab(tab as DentalSubTab)}
                onOpenInAppChat={handleOpenInAppChat}
                onRefresh={fetchDashboardData}
              />
            )}

            {activeSubTab === 'patients' && (
              <PatientDirectoryView
                patients={patients}
                branchId={activeBranchSelection}
                loading={loading}
                showKpiWidgets={showKpiWidgets}
                onRefresh={fetchDashboardData}
                onSelectPatientChart={p => {
                  handleSelectChartPatient({
                    customerId: p.customerId,
                    patientName: p.patientName,
                    patientPhone: p.patientPhone
                  });
                  handleSetTab('odontogram');
                }}
                onNewPrescription={p => {
                  handleSelectChartPatient({
                    customerId: p.customerId,
                    patientName: p.name,
                    patientPhone: p.phone
                  });
                  handleSetTab('prescriptions');
                }}
                onBookAppointment={p => {
                  setBookingPrefill({
                    customerId: p.customerId,
                    patientName: p.name,
                    patientPhone: p.phone,
                    serviceName: 'Consultation & X-Ray'
                  });
                  handleSetTab('appointments');
                }}
                onOpenWhatsApp={handleOpenInAppChat}
                onOpenPos={p =>
                  handleOpenPosWithPrefill({
                    customerId: p.customerId,
                    patientName: p.name,
                    patientPhone: p.phone
                  })
                }
                maskPatientPii={maskPiiMode}
              />
            )}

            {activeSubTab === 'odontogram' && (
              <FdiOdontogramInteractive
                records={toothRecords}
                onUpdateTooth={handleUpdateTooth}
                onAddToTreatmentTray={handleAddToTreatmentTray}
                branchId={activeBranchSelection}
                services={dentalServices}
                treatmentPlans={treatmentPlans}
                onRefreshTreatmentPlans={fetchDashboardData}
                onConvertedToInvoice={() => fetchDashboardData()}
                onSchedulePlanVisit={payload => {
                  setBookingPrefill(payload);
                  handleSetTab('appointments');
                }}
                onSendPlanToPos={handleOpenPosWithPrefill}
                activePatient={activeChartPatient}
                queuedPatients={liveQueue.map(a => ({
                  customerId: a.customerId,
                  patientName: a.patientName,
                  patientPhone: a.patientPhone,
                  doctorName: a.doctorName
                }))}
                patients={patients}
                onSelectPatient={handleSelectChartPatient}
              />
            )}

            {activeSubTab === 'prescriptions' && (
              <PrescriptionManagerView
                prescriptions={prescriptions}
                patients={patients}
                clinicName={tenant?.name || currentBranchName}
                branchId={activeBranchSelection}
                loading={loading}
                showKpiWidgets={showKpiWidgets}
                onRefresh={fetchDashboardData}
                onCreatePrescription={handleCreatePrescription}
                activePatient={activeChartPatient}
                onOpenWhatsApp={handleOpenInAppChat}
              />
            )}

            {activeSubTab === 'forms' && (
              <DentalDigitalFormsView
                tenant={tenant}
                isDarkMode={isDarkMode}
                branchId={activeBranchSelection}
                patients={patients}
                activePatient={activeChartPatient}
                showKpiWidgets={showKpiWidgets}
                onOpenWhatsApp={handleOpenInAppChat}
              />
            )}

            {activeSubTab === 'pos' && (
              <PointOfSaleView
                tenant={tenant}
                branchId={activeBranchSelection}
                patients={patients}
                services={dentalServices}
                inventoryItems={inventoryItems}
                existingInvoices={allInvoices}
                treatmentPlans={treatmentPlans}
                appointments={allAppointments}
                activePatient={activeChartPatient}
                onActivePatientChange={handleSelectChartPatient}
                prefill={posPrefill}
                onClearPrefill={() => setPosPrefill(null)}
                hideHeader
                onInvoiceCreated={newInvoice => {
                  setAllInvoices(prev => {
                    const exists = prev.some(i => i._id === newInvoice._id);
                    return exists
                      ? prev.map(i => (i._id === newInvoice._id ? newInvoice : i))
                      : [newInvoice, ...prev];
                  });
                  fetchDashboardData();
                }}
                onNavigateToInvoices={() => handleSetTab('invoices')}
                onBookFollowUp={payload => {
                  const matched = patients.find(pt => pt.phone === payload.patientPhone);
                  setBookingPrefill({
                    customerId: matched?.customerId || activeChartPatient.customerId || '',
                    patientName: payload.patientName,
                    patientPhone: payload.patientPhone,
                    serviceName: 'Follow-up Consultation',
                    doctorName: payload.doctorName
                  });
                  handleSetTab('appointments');
                }}
                onCreateLabOrder={handleOpenLabOrderWithPrefill}
              />
            )}

            {activeSubTab === 'invoices' && (
              <BillingInvoicesView
                tenant={tenant}
                branchId={activeBranchSelection}
                currentBranch={activeBranchObj}
                invoices={allInvoices}
                treatmentPlans={treatmentPlans}
                loading={loading}
                showKpiWidgets={showKpiWidgets}
                onRefresh={fetchDashboardData}
                onOpenPosWithPrefill={handleOpenPosWithPrefill}
                onNavigateToPos={() => handleSetTab('pos')}
                onOpenWhatsApp={handleOpenInAppChat}
                onShowNotice={showHubNotice}
              />
            )}

            {activeSubTab === 'insurance' && (
              <InsuranceClaimTracker
                claims={insuranceClaims}
                branchId={activeBranchSelection}
                invoices={allInvoices}
                showKpiWidgets={showKpiWidgets}
                onUpdateStatus={async (claimId, status, refNo, extras) => {
                  await apiClient(`/api/dental/insurance-claims/${claimId}/status`, {
                    method: 'PATCH',
                    body: JSON.stringify({
                      status,
                      claimReferenceNumber: refNo,
                      ...(extras || {})
                    })
                  });
                  fetchDashboardData();
                }}
                onRefresh={fetchDashboardData}
              />
            )}

            {activeSubTab === 'expenses' && (
              <DentalExpensesView
                tenant={tenant}
                isDarkMode={isDarkMode}
                branchId={activeBranchSelection}
                showKpiWidgets={showKpiWidgets}
              />
            )}

            {activeSubTab === 'lab_tracker' && (
              <DentalLabTrackerView
                branchId={activeBranchSelection}
                labOrders={labOrders}
                vendors={vendors}
                patients={patients}
                loading={loading}
                showKpiWidgets={showKpiWidgets}
                prefillOrder={labOrderPrefill}
                onClearPrefill={() => setLabOrderPrefill(null)}
                onRefresh={fetchDashboardData}
                onShowNotice={showHubNotice}
              />
            )}

            {activeSubTab === 'services' && (
              <DentalServicesView
                tenant={tenant}
                isDarkMode={isDarkMode}
                services={dentalServices}
                selectedBranch={activeBranchSelection}
                showKpiWidgets={showKpiWidgets}
                onServicesChanged={setDentalServices}
                onRefresh={fetchDashboardData}
              />
            )}

            {activeSubTab === 'inventory' && (
              <DentalInventoryView
                tenant={tenant}
                isDarkMode={isDarkMode}
                branchId={activeBranchSelection}
                branches={branches}
                showKpiWidgets={showKpiWidgets}
              />
            )}

            {activeSubTab === 'sterilization' && (
              <SterilizationLogView
                branchId={activeBranchSelection}
                branches={branches}
                showKpiWidgets={showKpiWidgets}
              />
            )}

            {activeSubTab === 'staff' && (
              <DentalStaffAttendanceView
                tenant={tenant}
                isDarkMode={isDarkMode}
                branchId={activeBranchSelection}
                showKpiWidgets={showKpiWidgets}
              />
            )}

            {activeSubTab === 'payroll' && (
              <DentalPayrollView
                tenant={tenant}
                isDarkMode={isDarkMode}
                branchId={activeBranchSelection}
                showKpiWidgets={showKpiWidgets}
              />
            )}
          </div>
        )}
        </div>

        {/* Floating Notice Toast */}
        <AnimatePresence>
          {hubBanner && (
            <motion.div
              initial={{ opacity: 0, y: 12, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 10, scale: 0.98 }}
              transition={SHEET_SPRING}
              className={`fixed bottom-5 right-5 z-50 max-w-md px-3.5 py-2.5 rounded-2xl border backdrop-blur-2xl shadow-lg flex items-center justify-between gap-3 text-xs ${
                hubBanner.type === 'success'
                  ? 'bg-white/95 dark:bg-[#1C1C22]/95 border-emerald-500/35 text-emerald-700 dark:text-emerald-300'
                  : 'bg-white/95 dark:bg-[#1C1C22]/95 border-rose-500/35 text-rose-700 dark:text-rose-300'
              }`}
            >
              <div className="flex items-center gap-2 font-medium min-w-0">
                {hubBanner.type === 'success' ? (
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                ) : (
                  <AlertCircle className="w-4 h-4 shrink-0" />
                )}
                <span className="truncate">{hubBanner.text}</span>
                {hubBanner.url && (
                  <a
                    href={hubBanner.url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 underline font-semibold shrink-0"
                  >
                    <span>Open Link</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                )}
              </div>
              <button
                type="button"
                onClick={() => setHubBanner(null)}
                aria-label="Dismiss notification"
                className="p-1 rounded-lg hover:bg-slate-900/5 dark:hover:bg-white/10 cursor-pointer shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </MotionConfig>
  );
};

export default DentalHubView;
