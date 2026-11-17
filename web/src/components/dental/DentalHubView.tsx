'use client';

import React, { useState, useEffect, useCallback, useRef } from 'react';
import { MotionConfig, motion, AnimatePresence } from 'framer-motion';
import { Tenant } from '@/types';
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
  DentalInvoiceInstallment
} from '@/types/dental';
import { apiClient } from '@/lib/api';
import { useBranch } from '@/context/BranchContext';
import { shouldMaskPatientPii } from '@/lib/dentalMasking';
import { generateUpiUri, generateQrMatrix } from '@/lib/qrCode';
import { DentalDemoLinksModal } from './demo/DentalDemoLinksModal';
import { AuditTrailDrawer } from './audit/AuditTrailDrawer';
import { TallyZohoExportModal } from './accounting/TallyZohoExportModal';
import { FdiOdontogramInteractive } from './odontogram/FdiOdontogramInteractive';
import { FreeInvoiceGenerator } from './invoice/FreeInvoiceGenerator';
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
import {
  Calendar,
  Building,
  Users,
  CheckCircle2,
  Plus,
  RefreshCw,
  AlertCircle,
  FileText,
  CreditCard,
  Layers,
  Stethoscope,
  Sparkles,
  Truck,
  PackageCheck,
  LayoutDashboard,
  Star,
  Receipt,
  ShieldCheck,
  Pill,
  Trash2,
  X,
  Package,
  Banknote,
  UserCheck,
  FileSignature,
  Send,
  ExternalLink,
  Edit2,
  Link2,
  Wallet,
  Shield,
  FileSpreadsheet,
  Eye,
  EyeOff
} from 'lucide-react';

const SHEET_SPRING = { type: 'spring' as const, stiffness: 420, damping: 34, mass: 0.85 };

interface DentalHubViewProps {
  tenant: Tenant | null;
  isDarkMode?: boolean;
  controlledSubTab?: string;
  onSubTabChange?: (subTab: string) => void;
  onSelectCustomer?: (customer: any) => void;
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
  | 'free_invoice'
  | 'insurance'
  | 'lab_tracker'
  | 'sterilization';

export const DentalHubView: React.FC<DentalHubViewProps> = ({
  tenant,
  isDarkMode,
  controlledSubTab,
  onSubTabChange,
  onSelectCustomer,
  onNavigateToChats
}) => {
  const [activeSubTab, setActiveSubTab] = useState<DentalSubTab>(
    (controlledSubTab as DentalSubTab) || 'dashboard'
  );
  const {
    selectedBranchId,
    branches: contextBranches,
    currentBranch,
    isMultiBranch: ctxMultiBranch,
    staff: contextStaff
  } = useBranch();
  const [selectedBranch, setSelectedBranch] = useState<string>(selectedBranchId || 'branch_calicut');

  useEffect(() => {
    if (selectedBranchId && selectedBranchId !== selectedBranch) {
      setSelectedBranch(selectedBranchId);
    }
  }, [selectedBranchId, selectedBranch]);

  const [selectedDate, setSelectedDate] = useState<string>(new Date().toISOString().split('T')[0]);
  const [isAddApptModalOpen, setIsAddApptModalOpen] = useState(false);
  const [isPaymentModalOpen, setIsPaymentModalOpen] = useState<DentalInvoice | null>(null);
  const [isAddLabOrderModalOpen, setIsAddLabOrderModalOpen] = useState(false);
  const [isDemoLinksModalOpen, setIsDemoLinksModalOpen] = useState(false);
  const [isAuditDrawerOpen, setIsAuditDrawerOpen] = useState(false);
  const [isTallyExportOpen, setIsTallyExportOpen] = useState(false);
  const [bookingPrefill, setBookingPrefill] = useState<{
    customerId: string;
    patientName: string;
    patientPhone: string;
    serviceName: string;
    toothNumbers?: number[];
    doctorName?: string;
  } | null>(null);
  const [maskPiiMode, setMaskPiiMode] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return shouldMaskPatientPii(localStorage.getItem('tharo_user_role') || undefined);
  });

  // Inline Banner + Two-step Confirms
  const [hubBanner, setHubBanner] = useState<{
    type: 'success' | 'error';
    text: string;
    url?: string;
  } | null>(null);
  const showHubNotice = useCallback(
    (type: 'success' | 'error', text: string, url?: string) => {
      setHubBanner({ type, text, url });
      setTimeout(() => {
        setHubBanner(prev => (prev?.text === text ? null : prev));
      }, 4800);
    },
    []
  );
  const [confirmDeleteInvoiceId, setConfirmDeleteInvoiceId] = useState<string | null>(null);
  const [confirmDeleteLabId, setConfirmDeleteLabId] = useState<string | null>(null);
  const [confirmDeletePlanId, setConfirmDeletePlanId] = useState<string | null>(null);
  const [confirmDeleteVendorId, setConfirmDeleteVendorId] = useState<string | null>(null);

  // EMI Installments Modal & Busy States
  const [installmentModalInvoice, setInstallmentModalInvoice] = useState<DentalInvoice | null>(null);
  const [installmentDrafts, setInstallmentDrafts] = useState<DentalInvoiceInstallment[]>([]);
  const [savingInstallments, setSavingInstallments] = useState(false);
  const [invoiceBusyId, setInvoiceBusyId] = useState<string | null>(null);

  // Lab Order Edit Modal & Vendor Directory CRUD + Settle Payable Modal State
  const [editingLabOrder, setEditingLabOrder] = useState<DentalLabOrder | null>(null);
  const [savingLabOrder, setSavingLabOrder] = useState(false);
  const [vendorModalOpen, setVendorModalOpen] = useState(false);
  const [editingVendor, setEditingVendor] = useState<DentalVendor | null>(null);
  const [vendorForm, setVendorForm] = useState({
    name: '',
    category: 'dental_lab' as 'dental_lab' | 'dental_materials' | 'pharma' | 'equipment',
    contactPerson: '',
    phone: '',
    city: '',
    turnaroundDays: 3,
    specialties: '',
    outstandingPayables: 0
  });
  const [savingVendor, setSavingVendor] = useState(false);

  const [payingVendor, setPayingVendor] = useState<DentalVendor | null>(null);
  const [vendorPayForm, setVendorPayForm] = useState({
    amount: 0,
    mode: 'bank_transfer' as 'upi' | 'bank_transfer' | 'cash' | 'card',
    reference: '',
    notes: '',
    logExpense: true
  });
  const [submittingVendorPay, setSubmittingVendorPay] = useState(false);

  useEffect(() => {
    if (controlledSubTab && controlledSubTab !== activeSubTab) {
      setActiveSubTab(controlledSubTab as DentalSubTab);
    }
  }, [controlledSubTab]);

  const handleSetTab = (tab: DentalSubTab) => {
    setActiveSubTab(tab);
    onSubTabChange?.(tab);
  };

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
  const [latestTransactions, setLatestTransactions] = useState<DentalInvoice[]>([]);
  const [allInvoices, setAllInvoices] = useState<DentalInvoice[]>([]);
  const [toothRecords, setToothRecords] = useState<Record<number, DentalToothRecord>>({});
  const [insuranceClaims, setInsuranceClaims] = useState<ClaimRecord[]>([]);
  const [patients, setPatients] = useState<DentalPatientEMR[]>([]);
  const [prescriptions, setPrescriptions] = useState<DentalPrescription[]>([]);
  const [vendors, setVendors] = useState<DentalVendor[]>([]);
  const [dentalServices, setDentalServices] = useState<DentalService[]>([]);
  const [treatmentPlans, setTreatmentPlans] = useState<DentalTreatmentPlan[]>([]);
  const [planBusyId, setPlanBusyId] = useState<string | null>(null);
  const [staffDoctors, setStaffDoctors] = useState<Array<{ id: string; name: string; specialization?: string }>>([]);

  const [activeChartPatient, setActiveChartPatient] = useState<{
    customerId: string;
    patientName: string;
    patientPhone: string;
    doctorName?: string;
  }>({
    customerId: '',
    patientName: '',
    patientPhone: '',
    doctorName: ''
  });

  const [isMultiBranch, setIsMultiBranch] = useState<boolean>(ctxMultiBranch);
  const [branches, setBranches] = useState<DentalBranch[]>(() => (contextBranches as DentalBranch[]) || []);
  const [labOrders, setLabOrders] = useState<DentalLabOrder[]>([]);

  // New Lab Order Form State
  const [newLabOrderData, setNewLabOrderData] = useState(() => ({
    patientName: '',
    patientPhone: '',
    customerId: '',
    toothNumbers: '36',
    itemType: 'Zirconia Crown' as any,
    shade: 'A2' as any,
    labName: '',
    cost: 0,
    expectedDate: new Date(Date.now() + 4 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
    notes: ''
  }));

  // New Appointment Form State
  const [newApptData, setNewApptData] = useState({
    patientName: '',
    patientPhone: '+91 ',
    patientAge: 28,
    patientGender: 'male' as 'male' | 'female' | 'other',
    doctorId: '',
    doctorName: '',
    chairId: 'chair_1',
    time: '11:00',
    durationMinutes: 30,
    reasonForVisit: 'Consultation & X-Ray',
    toothNumber: '36'
  });

  // Payment Recording State
  const [paymentAmount, setPaymentAmount] = useState<number>(0);
  const [paymentMode, setPaymentMode] = useState<'upi' | 'cash' | 'card' | 'insurance'>('upi');
  const [paymentRef, setPaymentRef] = useState<string>('');

  // Sync context branches into state
  useEffect(() => {
    if (contextBranches && contextBranches.length > 0) {
      setBranches(contextBranches as DentalBranch[]);
      setIsMultiBranch(ctxMultiBranch);
    }
  }, [contextBranches, ctxMultiBranch]);

  const activeChartPatientRef = useRef(activeChartPatient);
  activeChartPatientRef.current = activeChartPatient;
  const contextStaffRef = useRef(contextStaff);
  contextStaffRef.current = contextStaff;

  // Fetch Dashboard & Dental Core State
  const fetchDashboardData = useCallback(async () => {
    setLoading(true);
    const branchParam =
      selectedBranch && selectedBranch !== 'all'
        ? `branchId=${encodeURIComponent(selectedBranch)}`
        : '';
    const withBranch = (base: string) => (branchParam ? `${base}?${branchParam}` : base);

    try {
      // 1. Fetch branches
      try {
        const branchRes = await apiClient('/api/dental/branches');
        if (branchRes?.branches) {
          setBranches(branchRes.branches);
          setIsMultiBranch(Boolean(branchRes.isMultiBranch));
        }
      } catch (e) {
        console.warn('Could not load branches from backend:', e);
      }

      // 2. Fetch dashboard metrics & live queue
      let dashRes: any = null;
      try {
        dashRes = await apiClient(withBranch('/api/dental/dashboard'));
      } catch (e) {
        console.warn('Could not load dashboard data from backend:', e);
      }

      if (dashRes) {
        if (dashRes.metrics) setMetrics(dashRes.metrics);
        if (dashRes.liveQueue) setLiveQueue(dashRes.liveQueue);
        if (dashRes.doctorsActivity) setDoctorsActivity(dashRes.doctorsActivity);
        if (dashRes.latestTransactions) setLatestTransactions(dashRes.latestTransactions);
      }

      // 3. Fetch All Appointments
      try {
        const apptRes = await apiClient(withBranch('/api/dental/appointments'));
        if (apptRes?.appointments) {
          setAllAppointments(apptRes.appointments);
        }
      } catch (e) {
        console.warn('Could not load all appointments from backend:', e);
      }

      // 4. Fetch Invoices
      try {
        const invRes = await apiClient(withBranch('/api/dental/invoices'));
        if (invRes?.invoices) setAllInvoices(invRes.invoices);
      } catch (e) {
        console.warn('Could not load invoices from backend:', e);
      }

      // 5. Fetch Insurance Claims
      try {
        const claimsRes = await apiClient(withBranch('/api/dental/insurance-claims'));
        if (claimsRes?.claims) setInsuranceClaims(claimsRes.claims);
      } catch (e) {
        console.warn('Could not load claims from backend:', e);
      }

      // 6. Fetch Patients EMR
      let loadedPatients: DentalPatientEMR[] = [];
      try {
        const patRes = await apiClient(withBranch('/api/dental/patients'));
        if (patRes?.patients) {
          loadedPatients = patRes.patients;
          setPatients(patRes.patients);
        }
      } catch (e) {
        console.warn('Could not load patients from backend:', e);
      }

      // 7. Fetch Prescriptions
      try {
        const rxRes = await apiClient(withBranch('/api/dental/prescriptions'));
        if (rxRes?.prescriptions) setPrescriptions(rxRes.prescriptions);
      } catch (e) {
        console.warn('Could not load prescriptions from backend:', e);
      }

      // 8. Fetch Lab Orders (strictly live, zero mock preservation)
      try {
        const labRes = await apiClient(withBranch('/api/dental/lab-orders'));
        setLabOrders(labRes?.labOrders || []);
      } catch (e) {
        console.warn('Could not load lab orders from backend:', e);
      }

      // 9. Fetch Vendors
      try {
        const venRes = await apiClient(withBranch('/api/dental/vendors'));
        if (venRes?.vendors) {
          setVendors(venRes.vendors);
          setNewLabOrderData(prev => ({
            ...prev,
            labName: prev.labName || venRes.vendors[0]?.name || ''
          }));
        }
      } catch (e) {
        console.warn('Could not load vendors from backend:', e);
      }

      // 10. Fetch Dental Services
      try {
        const srvRes = await apiClient(withBranch('/api/dental/services'));
        if (srvRes?.services) setDentalServices(srvRes.services);
      } catch (e) {
        console.warn('Could not load dental services from backend:', e);
      }

      // 11. Fetch Persisted Treatment Plans
      try {
        const tpRes = await apiClient(withBranch('/api/dental/treatment-plans'));
        setTreatmentPlans(tpRes?.plans || []);
      } catch (e) {
        console.warn('Could not load treatment plans from backend:', e);
      }

      // 12. Fetch Staff Doctors
      try {
        const staffRes = await apiClient(withBranch('/api/dental/staff'));
        const docs = (staffRes?.staff || [])
          .filter(
            (s: any) =>
              !s.role ||
              ['doctor', 'dentist', 'specialist', 'admin'].includes(String(s.role).toLowerCase()) ||
              String(s.name || '').toLowerCase().startsWith('dr')
          )
          .map((s: any) => ({
            id: s._id || s.id || s.name,
            name: s.name || 'Attending Dentist',
            specialization: s.specialization || ''
          }));
        if (docs.length > 0) {
          setStaffDoctors(docs);
          setNewApptData(prev => ({
            ...prev,
            doctorId: prev.doctorId || docs[0].id,
            doctorName: prev.doctorName || docs[0].name
          }));
        } else if (contextStaffRef.current && contextStaffRef.current.length > 0) {
          const fallbackDocs = contextStaffRef.current.map((s: any) => ({
            id: s._id || s.id || s.name,
            name: s.name,
            specialization: s.specialization || ''
          }));
          setStaffDoctors(fallbackDocs);
          setNewApptData(prev => ({
            ...prev,
            doctorId: prev.doctorId || fallbackDocs[0].id,
            doctorName: prev.doctorName || fallbackDocs[0].name
          }));
        }
      } catch {
        // Non-fatal
      }

      // 13. Fetch Odontogram Records for current active patient
      try {
        const firstQueued = dashRes?.liveQueue?.[0];
        const firstDirectoryPatient = loadedPatients[0];
        const currentChartPatient = activeChartPatientRef.current;
        const targetCustomerId =
          currentChartPatient.customerId ||
          firstQueued?.customerId ||
          firstDirectoryPatient?.customerId;

        if (targetCustomerId) {
          if (!currentChartPatient.customerId) {
            if (firstQueued) {
              setActiveChartPatient({
                customerId: firstQueued.customerId,
                patientName: firstQueued.patientName,
                patientPhone: firstQueued.patientPhone,
                doctorName: firstQueued.doctorName
              });
            } else if (firstDirectoryPatient) {
              setActiveChartPatient({
                customerId: firstDirectoryPatient.customerId,
                patientName: firstDirectoryPatient.name,
                patientPhone: firstDirectoryPatient.phone,
                doctorName: staffDoctors[0]?.name || ''
              });
            }
          }
          const chartRes = await apiClient(`/api/dental/chart/${targetCustomerId}`);
          if (chartRes?.records) {
            const map: Record<number, DentalToothRecord> = {};
            for (const r of chartRes.records) {
              map[r.toothNumber] = r;
            }
            setToothRecords(map);
          }
        }
      } catch (e) {
        console.warn('Could not load chart data from backend:', e);
      }
    } finally {
      setLoading(false);
    }
  }, [selectedBranch]);

  useEffect(() => {
    fetchDashboardData();
  }, [fetchDashboardData]);

  const handleSelectChartPatient = async (patient: typeof activeChartPatient) => {
    setActiveChartPatient(patient);
    if (!patient.customerId) return;
    try {
      const chartRes = await apiClient(`/api/dental/chart/${patient.customerId}`);
      if (chartRes?.records) {
        const map: Record<number, DentalToothRecord> = {};
        for (const r of chartRes.records) {
          map[r.toothNumber] = r;
        }
        setToothRecords(map);
      } else {
        setToothRecords({});
      }
    } catch (e) {
      console.warn('Could not load chart for patient:', e);
      setToothRecords({});
    }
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
        selectedBranch && selectedBranch !== 'all' ? selectedBranch : 'branch_calicut';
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
            doctorId: staffDoctors[0]?.id || 'attending_doc',
            doctorName: activeChartPatient.doctorName || staffDoctors[0]?.name || 'Attending Dentist',
            items: [itemPayload],
            status: 'proposed'
          })
        });
        if (res?.plan) {
          setTreatmentPlans(prev => [res.plan, ...prev]);
        }
      }
      showHubNotice('success', `Saved procedure to ${activeChartPatient.patientName}'s treatment plan`);
    } catch (err: any) {
      showHubNotice('error', err?.message || 'Failed to save treatment plan');
    }
  };

  // Treatment Plan Actions (Phase Transition / Send Estimate / Convert to Invoice / Delete)
  const handlePlanPhaseChange = async (
    planId: string,
    phaseStatus: DentalTreatmentPhaseStatus,
    itemIndex?: number
  ) => {
    setPlanBusyId(planId);
    try {
      const res = await apiClient(`/api/dental/treatment-plans/${planId}/phase`, {
        method: 'PATCH',
        body: JSON.stringify({
          phaseStatus,
          ...(itemIndex !== undefined ? { itemIndex } : {})
        })
      });
      if (res?.plan) {
        setTreatmentPlans(prev => prev.map(p => (p._id === planId ? res.plan : p)));
      }
    } catch (err: any) {
      showHubNotice('error', err?.message || 'Failed to update treatment phase');
    } finally {
      setPlanBusyId(null);
    }
  };

  const handleSendPlanEstimate = async (planId: string) => {
    setPlanBusyId(planId);
    try {
      const res = await apiClient(`/api/dental/treatment-plans/${planId}/send-estimate`, {
        method: 'POST',
        body: JSON.stringify({})
      });
      showHubNotice(
        'success',
        res?.dispatchedLive
          ? 'Treatment estimate PDF dispatched via WhatsApp'
          : 'Treatment estimate PDF generated and queued',
        res?.pdfUrl
      );
    } catch (err: any) {
      showHubNotice('error', err?.message || 'Could not dispatch estimate PDF');
    } finally {
      setPlanBusyId(null);
    }
  };

  const handleConvertPlanToInvoice = async (planId: string) => {
    setPlanBusyId(planId);
    try {
      const res = await apiClient(`/api/dental/treatment-plans/${planId}/convert-invoice`, {
        method: 'POST',
        body: JSON.stringify({
          branchId:
            selectedBranch && selectedBranch !== 'all' ? selectedBranch : 'branch_calicut'
        })
      });
      if (res?.plan) {
        setTreatmentPlans(prev => prev.map(p => (p._id === planId ? res.plan : p)));
      }
      if (res?.invoice) {
        setAllInvoices(prev => [res.invoice, ...prev]);
        showHubNotice(
          'success',
          `Converted treatment plan to Invoice ${res.invoice.invoiceNumber}`
        );
      }
      fetchDashboardData();
    } catch (err: any) {
      showHubNotice('error', err?.message || 'Could not convert treatment plan to invoice');
    } finally {
      setPlanBusyId(null);
    }
  };

  const handleDeletePlan = async (planId: string) => {
    setPlanBusyId(planId);
    try {
      await apiClient(`/api/dental/treatment-plans/${planId}`, { method: 'DELETE' });
      setConfirmDeletePlanId(null);
      setTreatmentPlans(prev => prev.filter(p => p._id !== planId));
      showHubNotice('success', 'Treatment plan deleted');
    } catch (err: any) {
      showHubNotice('error', err?.message || 'Could not delete treatment plan');
    } finally {
      setPlanBusyId(null);
    }
  };

  // 1-Click Status Transitions in Live Queue
  const handleUpdateStatus = async (
    apptId: string,
    nextStatus: DentalAppointmentStatus,
    completionAction?: 'review_and_thank_you' | 'schedule_followup' | 'thank_you_only' | 'complete_only',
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
                slotAssigned: nextStatus === 'confirmed' || nextStatus === 'booked' ? true : a.slotAssigned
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
                slotAssigned: nextStatus === 'confirmed' || nextStatus === 'booked' ? true : a.slotAssigned
              }
            : a
        )
      );
      fetchDashboardData();
    } catch (err: any) {
      showHubNotice('error', `Error updating queue status: ${err.message}`);
    }
  };

  // Create Appointment
  const handleCreateAppointment = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const scheduledTime = new Date(`${selectedDate}T${newApptData.time}:00`);
      const toothNums = newApptData.toothNumber
        ? newApptData.toothNumber
            .split(',')
            .map(s => parseInt(s.trim(), 10))
            .filter(n => !isNaN(n))
        : [];

      const docFallback = staffDoctors[0] || { id: 'attending_doc', name: 'Attending Dentist' };

      await apiClient('/api/dental/appointments', {
        method: 'POST',
        body: JSON.stringify({
          branchId: selectedBranch,
          patientName: newApptData.patientName,
          patientPhone: newApptData.patientPhone,
          patientAge: newApptData.patientAge,
          patientGender: newApptData.patientGender,
          doctorId: newApptData.doctorId || docFallback.id,
          doctorName: newApptData.doctorName || docFallback.name,
          chairId: newApptData.chairId,
          scheduledTime,
          durationMinutes: newApptData.durationMinutes,
          reasonForVisit: newApptData.reasonForVisit,
          toothNumbers: toothNums
        })
      });

      setIsAddApptModalOpen(false);
      showHubNotice('success', `Appointment booked for ${newApptData.patientName}`);
      fetchDashboardData();
    } catch (err: any) {
      showHubNotice('error', `Could not create appointment: ${err.message}`);
    }
  };

  // Record Payment on Invoice
  const handleRecordPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isPaymentModalOpen || paymentAmount <= 0) return;

    try {
      await apiClient(`/api/dental/invoices/${isPaymentModalOpen._id}/payment`, {
        method: 'POST',
        body: JSON.stringify({
          amount: paymentAmount,
          mode: paymentMode,
          transactionRef: paymentRef
        })
      });
      const paidInvNum = isPaymentModalOpen.invoiceNumber;
      setIsPaymentModalOpen(null);
      setPaymentAmount(0);
      setPaymentRef('');
      showHubNotice('success', `Recorded payment for ${paidInvNum}`);
      fetchDashboardData();
    } catch (err: any) {
      showHubNotice('error', `Could not record payment: ${err.message}`);
    }
  };

  // Invoice Payment Link, Demo Capture & EMI Installments
  const handleGeneratePaymentLink = async (inv: DentalInvoice, installmentIndex?: number) => {
    setInvoiceBusyId(inv._id);
    try {
      const res = await apiClient(`/api/dental/invoices/${inv._id}/payment-link`, {
        method: 'POST',
        body: JSON.stringify({
          ...(installmentIndex !== undefined ? { installmentIndex } : {}),
          sendWhatsApp: true
        })
      });
      if (res?.invoice) {
        setAllInvoices(prev => prev.map(i => (i._id === inv._id ? res.invoice : i)));
        if (installmentModalInvoice?._id === inv._id) {
          setInstallmentModalInvoice(res.invoice);
          setInstallmentDrafts(res.invoice.installments || []);
        }
      }
      showHubNotice(
        'success',
        `Payment link generated and sent for ${inv.invoiceNumber}`,
        res?.paymentLinkUrl
      );
    } catch (err: any) {
      showHubNotice('error', err?.message || 'Failed to generate payment link');
    } finally {
      setInvoiceBusyId(null);
    }
  };

  const handleDemoCaptureInvoice = async (inv: DentalInvoice, installmentIndex?: number) => {
    setInvoiceBusyId(inv._id);
    try {
      const res = await apiClient(`/api/dental/invoices/${inv._id}/demo-capture`, {
        method: 'POST',
        body: JSON.stringify({
          ...(installmentIndex !== undefined ? { installmentIndex } : {})
        })
      });
      if (res?.invoice) {
        setAllInvoices(prev => prev.map(i => (i._id === inv._id ? res.invoice : i)));
        if (installmentModalInvoice?._id === inv._id) {
          setInstallmentModalInvoice(res.invoice);
          setInstallmentDrafts(res.invoice.installments || []);
        }
      }
      showHubNotice('success', `Payment settled for ${inv.invoiceNumber}`);
      fetchDashboardData();
    } catch (err: any) {
      showHubNotice('error', err?.message || 'Failed to confirm payment capture');
    } finally {
      setInvoiceBusyId(null);
    }
  };

  const handleOpenInstallmentsModal = (inv: DentalInvoice) => {
    setInstallmentModalInvoice(inv);
    if (inv.installments && inv.installments.length > 0) {
      setInstallmentDrafts(inv.installments.map(item => ({ ...item })));
    } else {
      const due = inv.pendingDue > 0 ? inv.pendingDue : inv.grandTotal;
      const half = Math.round(due / 2);
      setInstallmentDrafts([
        {
          title: 'Milestone 1',
          amount: half,
          dueDate: new Date().toISOString().split('T')[0],
          status: 'pending'
        },
        {
          title: 'Milestone 2',
          amount: Math.max(0, due - half),
          dueDate: new Date(Date.now() + 30 * 86400000).toISOString().split('T')[0],
          status: 'pending'
        }
      ]);
    }
  };

  const handleSaveInstallments = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!installmentModalInvoice) return;
    setSavingInstallments(true);
    try {
      const res = await apiClient(
        `/api/dental/invoices/${installmentModalInvoice._id}/installments`,
        {
          method: 'PUT',
          body: JSON.stringify({ installments: installmentDrafts })
        }
      );
      if (res?.invoice) {
        setAllInvoices(prev => prev.map(i => (i._id === res.invoice._id ? res.invoice : i)));
        setInstallmentModalInvoice(res.invoice);
      }
      showHubNotice('success', `Saved EMI milestones for ${installmentModalInvoice.invoiceNumber}`);
    } catch (err: any) {
      showHubNotice('error', err?.message || 'Could not save EMI installments');
    } finally {
      setSavingInstallments(false);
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
          surfaces: { mesial: 'sound', distal: 'sound', occlusal: 'sound', buccal: 'sound', lingual: 'sound' },
          condition: 'healthy'
        }),
        ...data
      }
    }));

    if (!custId) return;
    try {
      await apiClient(`/api/dental/chart/${custId}/tooth/${toothNumber}`, {
        method: 'PUT',
        body: JSON.stringify({ ...data, doctorId: staffDoctors[0]?.id || 'attending_doc' })
      });
    } catch (err) {
      console.warn('Could not sync tooth update to backend:', err);
    }
  };

  // Create E-Prescription
  const handleCreatePrescription = async (payload: any): Promise<boolean> => {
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

  // Create Commercial Dental Lab Order
  const handleCreateLabOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const toothNums =
        typeof newLabOrderData.toothNumbers === 'string'
          ? newLabOrderData.toothNumbers
              .split(',')
              .map(s => parseInt(s.trim(), 10))
              .filter(n => !isNaN(n))
          : [36];

      const chosenPatient =
        patients.find(p => p.customerId === newLabOrderData.customerId) || patients[0];

      const res = await apiClient('/api/dental/lab-orders', {
        method: 'POST',
        body: JSON.stringify({
          branchId: selectedBranch,
          customerId: newLabOrderData.customerId || chosenPatient?.customerId || activeChartPatient.customerId,
          patientName: newLabOrderData.patientName || chosenPatient?.name || activeChartPatient.patientName,
          patientPhone: newLabOrderData.patientPhone || chosenPatient?.phone || activeChartPatient.patientPhone,
          toothNumbers: toothNums,
          itemType: newLabOrderData.itemType,
          shade: newLabOrderData.shade,
          labName: newLabOrderData.labName || vendors[0]?.name || 'Dental Lab Partner',
          cost: Number(newLabOrderData.cost),
          expectedDate: newLabOrderData.expectedDate,
          notes: newLabOrderData.notes
        })
      });

      if (res?.labOrder) {
        setLabOrders(prev => [res.labOrder, ...prev]);
        setIsAddLabOrderModalOpen(false);
        showHubNotice('success', 'Created dental lab order');
      }
    } catch (err: any) {
      showHubNotice('error', `Could not create lab order: ${err.message}`);
    }
  };

  const handleSaveLabOrderEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingLabOrder) return;
    const orderId = editingLabOrder.id || (editingLabOrder as any)._id;
    if (!orderId) return;
    setSavingLabOrder(true);
    try {
      const res = await apiClient(`/api/dental/lab-orders/${orderId}`, {
        method: 'PUT',
        body: JSON.stringify({
          itemType: editingLabOrder.itemType,
          shade: editingLabOrder.shade,
          labName: editingLabOrder.labName,
          cost: Number(editingLabOrder.cost),
          expectedDate:
            typeof editingLabOrder.expectedDate === 'string'
              ? editingLabOrder.expectedDate.split('T')[0]
              : new Date(editingLabOrder.expectedDate).toISOString().split('T')[0],
          status: editingLabOrder.status,
          notes: editingLabOrder.notes
        })
      });
      if (res?.labOrder) {
        setLabOrders(prev =>
          prev.map(o => ((o.id || (o as any)._id) === orderId ? res.labOrder : o))
        );
      }
      setEditingLabOrder(null);
      showHubNotice('success', 'Updated dental lab order');
    } catch (err: any) {
      showHubNotice('error', err?.message || 'Could not update lab order');
    } finally {
      setSavingLabOrder(false);
    }
  };

  // Vendor CRUD & Payable Settlement
  const handleOpenAddVendor = () => {
    setEditingVendor(null);
    setVendorForm({
      name: '',
      category: 'dental_lab',
      contactPerson: '',
      phone: '',
      city: '',
      turnaroundDays: 3,
      specialties: '',
      outstandingPayables: 0
    });
    setVendorModalOpen(true);
  };

  const handleOpenEditVendor = (ven: DentalVendor) => {
    setEditingVendor(ven);
    setVendorForm({
      name: ven.name || '',
      category: (ven.category as any) || 'dental_lab',
      contactPerson: ven.contactPerson || '',
      phone: ven.phone || '',
      city: ven.city || '',
      turnaroundDays: ven.turnaroundDays ?? 3,
      specialties: Array.isArray(ven.specialties) ? ven.specialties.join(', ') : '',
      outstandingPayables: Number(ven.outstandingPayables || 0)
    });
    setVendorModalOpen(true);
  };

  const handleSaveVendor = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!vendorForm.name.trim()) return;
    setSavingVendor(true);
    try {
      const payload = {
        name: vendorForm.name.trim(),
        category: vendorForm.category,
        contactPerson: vendorForm.contactPerson.trim(),
        phone: vendorForm.phone.trim(),
        city: vendorForm.city.trim(),
        turnaroundDays: Number(vendorForm.turnaroundDays || 0),
        specialties: vendorForm.specialties
          .split(',')
          .map(s => s.trim())
          .filter(Boolean),
        outstandingPayables: Number(vendorForm.outstandingPayables || 0)
      };

      const venId = editingVendor?._id || editingVendor?.id;
      if (venId) {
        const res = await apiClient(`/api/dental/vendors/${venId}`, {
          method: 'PUT',
          body: JSON.stringify(payload)
        });
        if (res?.vendor) {
          setVendors(prev => prev.map(v => ((v._id || v.id) === venId ? res.vendor : v)));
        }
        showHubNotice('success', `Updated partner ${payload.name}`);
      } else {
        const res = await apiClient('/api/dental/vendors', {
          method: 'POST',
          body: JSON.stringify(payload)
        });
        if (res?.vendor) {
          setVendors(prev => [...prev, res.vendor]);
        }
        showHubNotice('success', `Added vendor partner ${payload.name}`);
      }
      setVendorModalOpen(false);
    } catch (err: any) {
      showHubNotice('error', err?.message || 'Could not save vendor partner');
    } finally {
      setSavingVendor(false);
    }
  };

  const handleDeleteVendor = async (ven: DentalVendor) => {
    const venId = ven._id || ven.id;
    if (!venId) return;
    try {
      await apiClient(`/api/dental/vendors/${venId}`, { method: 'DELETE' });
      setVendors(prev => prev.filter(v => (v._id || v.id) !== venId));
      setConfirmDeleteVendorId(null);
      showHubNotice('success', `Removed vendor ${ven.name}`);
    } catch (err: any) {
      showHubNotice('error', err?.message || 'Could not delete vendor');
    }
  };

  const handleSettleVendorPayable = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payingVendor || vendorPayForm.amount <= 0) return;
    const venId = payingVendor._id || payingVendor.id;
    if (!venId) return;
    setSubmittingVendorPay(true);
    try {
      const res = await apiClient(`/api/dental/vendors/${venId}/pay`, {
        method: 'POST',
        body: JSON.stringify({
          amount: Number(vendorPayForm.amount),
          mode: vendorPayForm.mode,
          reference: vendorPayForm.reference.trim(),
          notes: vendorPayForm.notes.trim(),
          logExpense: vendorPayForm.logExpense,
          branchId:
            selectedBranch && selectedBranch !== 'all' ? selectedBranch : 'branch_calicut'
        })
      });
      if (res?.vendor) {
        setVendors(prev => prev.map(v => ((v._id || v.id) === venId ? res.vendor : v)));
      }
      setPayingVendor(null);
      showHubNotice('success', `Recorded payment of ₹${Number(vendorPayForm.amount).toLocaleString('en-IN')} to ${payingVendor.name}`);
    } catch (err: any) {
      showHubNotice('error', err?.message || 'Failed to settle vendor payable');
    } finally {
      setSubmittingVendorPay(false);
    }
  };

  // Update Lab Order Status Stepper
  const handleUpdateLabOrderStatus = async (orderId: string, nextStatus: string) => {
    try {
      await apiClient(`/api/dental/lab-orders/${orderId}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status: nextStatus })
      });
      setLabOrders(prev =>
        prev.map(o =>
          o.id === orderId || (o as any)._id === orderId ? { ...o, status: nextStatus as any } : o
        )
      );
    } catch (err: any) {
      showHubNotice('error', `Could not update lab order status: ${err.message}`);
    }
  };

  // Invoice Multi-Select & Batch Delete State
  const [selectedInvoiceIds, setSelectedInvoiceIds] = useState<string[]>([]);
  const [isBatchDeleteInvoiceModalOpen, setIsBatchDeleteInvoiceModalOpen] = useState(false);
  const [isSubmittingBatchDeleteInvoice, setIsSubmittingBatchDeleteInvoice] = useState(false);

  const toggleSelectInvoice = (id: string) => {
    setSelectedInvoiceIds(prev =>
      prev.includes(id) ? prev.filter(item => item !== id) : [...prev, id]
    );
  };

  const isAllInvoicesSelected =
    allInvoices.length > 0 && allInvoices.every(inv => selectedInvoiceIds.includes(inv._id));
  const isSomeInvoicesSelected = selectedInvoiceIds.length > 0 && !isAllInvoicesSelected;

  const toggleSelectAllInvoices = () => {
    const allIds = allInvoices.map(inv => inv._id);
    if (isAllInvoicesSelected) {
      setSelectedInvoiceIds(prev => prev.filter(id => !allIds.includes(id)));
    } else {
      setSelectedInvoiceIds(prev => Array.from(new Set([...prev, ...allIds])));
    }
  };

  const handleDeleteSingleInvoice = async (inv: DentalInvoice) => {
    if (!inv._id) return;
    try {
      await apiClient(`/api/dental/invoices/${inv._id}`, { method: 'DELETE' });
      setAllInvoices(prev => prev.filter(i => i._id !== inv._id));
      setSelectedInvoiceIds(prev => prev.filter(id => id !== inv._id));
      setConfirmDeleteInvoiceId(null);
      showHubNotice('success', `Deleted invoice ${inv.invoiceNumber}`);
    } catch (err: any) {
      showHubNotice('error', `Could not delete invoice: ${err.message || 'Error'}`);
    }
  };

  const handleBatchDeleteInvoices = async () => {
    if (selectedInvoiceIds.length === 0) return;
    setIsSubmittingBatchDeleteInvoice(true);
    try {
      await apiClient('/api/dental/invoices/batch-delete', {
        method: 'POST',
        body: JSON.stringify({ ids: selectedInvoiceIds })
      });
      setAllInvoices(prev => prev.filter(inv => !selectedInvoiceIds.includes(inv._id)));
      const deletedCount = selectedInvoiceIds.length;
      setSelectedInvoiceIds([]);
      setIsBatchDeleteInvoiceModalOpen(false);
      showHubNotice('success', `Deleted ${deletedCount} selected invoices`);
    } catch (err: any) {
      showHubNotice('error', `Could not delete invoices: ${err.message || 'Error'}`);
    } finally {
      setIsSubmittingBatchDeleteInvoice(false);
    }
  };

  // Lab Orders Multi-Select & Batch Delete State
  const [selectedLabOrderIds, setSelectedLabOrderIds] = useState<string[]>([]);
  const [isBatchDeleteLabModalOpen, setIsBatchDeleteLabModalOpen] = useState(false);
  const [isSubmittingBatchDeleteLab, setIsSubmittingBatchDeleteLab] = useState(false);

  // Escape key closes open Hub modals cleanly
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (payingVendor && !submittingVendorPay) setPayingVendor(null);
      else if (vendorModalOpen && !savingVendor) setVendorModalOpen(false);
      else if (editingLabOrder && !savingLabOrder) setEditingLabOrder(null);
      else if (installmentModalInvoice && !savingInstallments) setInstallmentModalInvoice(null);
      else if (isBatchDeleteLabModalOpen && !isSubmittingBatchDeleteLab) setIsBatchDeleteLabModalOpen(false);
      else if (isBatchDeleteInvoiceModalOpen && !isSubmittingBatchDeleteInvoice) setIsBatchDeleteInvoiceModalOpen(false);
      else if (isAddLabOrderModalOpen) setIsAddLabOrderModalOpen(false);
      else if (isPaymentModalOpen) setIsPaymentModalOpen(null);
      else if (isAddApptModalOpen) setIsAddApptModalOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    payingVendor,
    submittingVendorPay,
    vendorModalOpen,
    savingVendor,
    editingLabOrder,
    savingLabOrder,
    installmentModalInvoice,
    savingInstallments,
    isBatchDeleteLabModalOpen,
    isSubmittingBatchDeleteLab,
    isBatchDeleteInvoiceModalOpen,
    isSubmittingBatchDeleteInvoice,
    isAddLabOrderModalOpen,
    isPaymentModalOpen,
    isAddApptModalOpen
  ]);

  const toggleSelectLabOrder = (id: string) => {
    setSelectedLabOrderIds(prev =>
      prev.includes(id) ? prev.filter(item => item !== id) : [...prev, id]
    );
  };

  const isAllLabOrdersSelected =
    labOrders.length > 0 &&
    labOrders.every(order => selectedLabOrderIds.includes(order.id || (order as any)._id));
  const isSomeLabOrdersSelected = selectedLabOrderIds.length > 0 && !isAllLabOrdersSelected;

  const toggleSelectAllLabOrders = () => {
    const allIds = labOrders.map(order => order.id || (order as any)._id).filter(Boolean) as string[];
    if (isAllLabOrdersSelected) {
      setSelectedLabOrderIds(prev => prev.filter(id => !allIds.includes(id)));
    } else {
      setSelectedLabOrderIds(prev => Array.from(new Set([...prev, ...allIds])));
    }
  };

  const handleDeleteSingleLabOrder = async (order: DentalLabOrder) => {
    const orderId = order.id || (order as any)._id;
    if (!orderId) return;
    try {
      await apiClient(`/api/dental/lab-orders/${orderId}`, { method: 'DELETE' });
      setLabOrders(prev => prev.filter(o => (o.id || (o as any)._id) !== orderId));
      setSelectedLabOrderIds(prev => prev.filter(id => id !== orderId));
      setConfirmDeleteLabId(null);
      showHubNotice('success', `Deleted lab order for ${order.patientName}`);
    } catch (err: any) {
      showHubNotice('error', `Could not delete lab order: ${err.message || 'Error'}`);
    }
  };

  const handleBatchDeleteLabOrders = async () => {
    if (selectedLabOrderIds.length === 0) return;
    setIsSubmittingBatchDeleteLab(true);
    try {
      await apiClient('/api/dental/lab-orders/batch-delete', {
        method: 'POST',
        body: JSON.stringify({ ids: selectedLabOrderIds })
      });
      setLabOrders(prev => prev.filter(o => !selectedLabOrderIds.includes(o.id || (o as any)._id)));
      const deletedCount = selectedLabOrderIds.length;
      setSelectedLabOrderIds([]);
      setIsBatchDeleteLabModalOpen(false);
      showHubNotice('success', `Deleted ${deletedCount} selected lab orders`);
    } catch (err: any) {
      showHubNotice('error', `Could not delete lab orders: ${err.message || 'Error'}`);
    } finally {
      setIsSubmittingBatchDeleteLab(false);
    }
  };

  // ── Quick WhatsApp Dispatch Helper ──
  const handleOpenWhatsApp = (patient: { name: string; phone: string }) => {
    const cleanPhone = patient.phone.replace(/[^0-9]/g, '');
    const message = encodeURIComponent(
      `Hello ${patient.name}, greeting from ${tenant?.name || 'ABC Dental Clinic'}.\nWe are reaching out regarding your upcoming dental appointment and follow-up care. Let us know if you have any questions!`
    );
    window.open(`https://wa.me/${cleanPhone}?text=${message}`, '_blank');
  };

  // ── In-App WhatsApp Chats Navigator ──
  const handleOpenInAppChat = (patient: { customerId?: string; name: string; phone: string }) => {
    if (onSelectCustomer && onNavigateToChats) {
      onSelectCustomer({
        _id: patient.customerId || `cust_${patient.phone.replace(/[^0-9]/g, '')}`,
        name: patient.name,
        phone: patient.phone,
        chatStatus: 'open',
        tags: ['dental_patient'],
        leadStage: 'consultation_booked'
      });
      onNavigateToChats();
    } else {
      handleOpenWhatsApp(patient);
    }
  };

  // Status Badge for Live Queue (Observational Only)
  const getQueueStatusPill = (status: DentalAppointmentStatus, appt: DentalAppointment) => {
    switch (status) {
      case 'in_process':
        return (
          <span className="px-2 py-0.5 rounded-md text-xs font-medium bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300">
            In Chair ({appt.chairId.replace('_', ' ')})
          </span>
        );
      case 'checked_in':
        return (
          <span className="px-2 py-0.5 rounded-md text-xs font-medium bg-sky-50 dark:bg-sky-950/40 text-sky-700 dark:text-sky-300">
            Checked In
          </span>
        );
      case 'completed':
        return (
          <span className="px-2 py-0.5 rounded-md text-xs font-medium bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 flex items-center gap-1">
            <CheckCircle2 className="w-3 h-3" />
            <span>Completed</span>
          </span>
        );
      case 'cancelled':
        return (
          <span className="px-2 py-0.5 rounded-md text-xs font-medium bg-slate-100 dark:bg-[#24242B] text-slate-500">
            Cancelled
          </span>
        );
      case 'requested':
        return (
          <span className="px-2 py-0.5 rounded-md text-xs font-medium bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300">
            Slot Requested ({appt.preferredSlot || 'Any'})
          </span>
        );
      case 'confirmed':
      case 'booked':
        return (
          <span className="px-2 py-0.5 rounded-md text-xs font-medium bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300">
            {status === 'confirmed' ? 'Confirmed' : 'Booked'}
          </span>
        );
      case 'pending':
      default:
        return (
          <span className="px-2 py-0.5 rounded-md text-xs font-medium bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300">
            Pending
          </span>
        );
    }
  };

  const currentBranchName =
    branches.find(b => b.id === selectedBranch)?.name ||
    (selectedBranch === 'all' ? 'All Branches' : 'Active Branch');

  // When viewing Appointments, render dedicated clean minimalist Split View
  if (activeSubTab === 'appointments') {
    return (
      <div className="flex-1 flex flex-col h-full overflow-hidden bg-transparent text-slate-900 dark:text-zinc-100 font-sans">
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
          loading={loading}
          selectedBranch={selectedBranch}
          branches={branches}
          onBranchChange={setSelectedBranch}
          bookingPrefill={bookingPrefill}
          onClearBookingPrefill={() => setBookingPrefill(null)}
          maskPatientPii={maskPiiMode}
        />
      </div>
    );
  }

  return (
    <MotionConfig reducedMotion="user">
      <div className="flex-1 flex flex-col h-full overflow-hidden bg-transparent text-slate-900 dark:text-zinc-100 font-sans">
        {/* Unified Dental Clinic Action Bar */}
        <header className="px-4 sm:px-6 py-2.5 bg-white/75 dark:bg-[#121216]/85 backdrop-blur-xl border-b border-white/60 dark:border-white/10 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-teal-50 dark:bg-teal-500/10 border border-teal-200/80 dark:border-teal-500/30 text-teal-600 dark:text-teal-400 flex items-center justify-center shrink-0">
              {activeSubTab === 'dashboard' && <LayoutDashboard className="w-4 h-4" />}
              {activeSubTab === 'patients' && <Users className="w-4 h-4" />}
              {activeSubTab === 'services' && <Sparkles className="w-4 h-4" />}
              {activeSubTab === 'odontogram' && <Layers className="w-4 h-4" />}
              {activeSubTab === 'prescriptions' && <Pill className="w-4 h-4" />}
              {activeSubTab === 'pos' && <CreditCard className="w-4 h-4" />}
              {activeSubTab === 'invoices' && <FileText className="w-4 h-4" />}
              {activeSubTab === 'inventory' && <Package className="w-4 h-4" />}
              {activeSubTab === 'expenses' && <Receipt className="w-4 h-4" />}
              {activeSubTab === 'staff' && <UserCheck className="w-4 h-4" />}
              {activeSubTab === 'payroll' && <Banknote className="w-4 h-4" />}
              {activeSubTab === 'forms' && <FileSignature className="w-4 h-4" />}
              {activeSubTab === 'free_invoice' && <Receipt className="w-4 h-4" />}
              {activeSubTab === 'insurance' && <ShieldCheck className="w-4 h-4" />}
              {activeSubTab === 'lab_tracker' && <Truck className="w-4 h-4" />}
              {activeSubTab === 'sterilization' && <ShieldCheck className="w-4 h-4" />}
            </div>
            <div className="min-w-0">
              <h1 className="font-semibold text-sm text-slate-900 dark:text-white leading-tight truncate">
                {activeSubTab === 'dashboard' && 'Dashboard'}
                {activeSubTab === 'patients' && 'Patients'}
                {activeSubTab === 'services' && 'Services & Treatment Catalog'}
                {activeSubTab === 'odontogram' && 'Odontogram'}
                {activeSubTab === 'prescriptions' && 'Prescriptions'}
                {activeSubTab === 'pos' && 'Point of Sale'}
                {activeSubTab === 'invoices' && 'Invoices & Treatment Plans'}
                {activeSubTab === 'inventory' && 'Dental Inventory & Stock'}
                {activeSubTab === 'expenses' && 'Clinic Expenses & Outflows'}
                {activeSubTab === 'staff' && 'Staff & Attendance Timecards'}
                {activeSubTab === 'payroll' && 'Staff Payroll & Commissions'}
                {activeSubTab === 'forms' && 'Digital Consent Forms & Intake'}
                {activeSubTab === 'free_invoice' && 'Invoice Generator'}
                {activeSubTab === 'insurance' && 'Insurance Claims'}
                {activeSubTab === 'lab_tracker' && 'Lab Orders & Partners'}
                {activeSubTab === 'sterilization' && 'Sterilization & Autoclave Logs'}
              </h1>
            </div>
          </div>

          <div className="hidden md:flex items-center gap-2">
            <div className="text-xs font-semibold text-slate-700 dark:text-slate-300 px-2.5 py-1.5 rounded-xl bg-slate-100/90 dark:bg-[#24242B] border border-slate-200/60 dark:border-white/10 flex items-center gap-1.5">
              <Building className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
              <span className="hidden sm:inline font-bold">{currentBranchName}</span>
            </div>

            <div className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#1C1C22] text-xs font-semibold text-slate-700 dark:text-slate-300">
              <Calendar className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400 shrink-0" />
              <input
                type="date"
                value={selectedDate}
                onChange={e => setSelectedDate(e.target.value)}
                className="bg-transparent focus:outline-none tabular-nums text-xs text-slate-800 dark:text-slate-200 cursor-pointer"
              />
            </div>

            <button
              type="button"
              onClick={() => setMaskPiiMode(prev => !prev)}
              className={`px-2.5 py-1.5 rounded-xl border font-semibold text-xs flex items-center gap-1.5 transition cursor-pointer shrink-0 ${
                maskPiiMode
                  ? 'border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300'
                  : 'border-slate-200 dark:border-white/10 bg-white dark:bg-[#1C1C22] text-slate-700 dark:text-slate-200 hover:border-teal-500'
              }`}
              title="Toggle Role-Based PII Phone Masking Preview"
            >
              {maskPiiMode ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5 text-teal-600" />}
              <span>{maskPiiMode ? 'PII Masked' : 'PII Visible'}</span>
            </button>

            <button
              type="button"
              onClick={() => setIsDemoLinksModalOpen(true)}
              className="px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#1C1C22] hover:border-teal-500 text-slate-700 dark:text-slate-200 font-semibold text-xs flex items-center gap-1.5 transition cursor-pointer shrink-0"
              title="Share & Test Public Clinic Links"
            >
              <Link2 className="w-3.5 h-3.5 text-teal-600" />
              <span>Demo Links</span>
            </button>

            <button
              type="button"
              onClick={() => setIsAuditDrawerOpen(true)}
              className="px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#1C1C22] hover:border-teal-500 text-slate-700 dark:text-slate-200 font-semibold text-xs flex items-center gap-1.5 transition cursor-pointer shrink-0"
              title="Immutable Clinic Audit Trail"
            >
              <Shield className="w-3.5 h-3.5 text-teal-600" />
              <span>Audit</span>
            </button>

            <button
              type="button"
              onClick={fetchDashboardData}
              className="p-2 rounded-xl border border-slate-200 dark:border-white/10 text-slate-500 hover:text-slate-800 dark:hover:text-white hover:bg-slate-50 dark:hover:bg-[#24242B] transition cursor-pointer"
              title="Refresh Live Data"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            </button>

            {activeSubTab === 'invoices' && (
              <>
                <button
                  type="button"
                  onClick={() => setIsTallyExportOpen(true)}
                  className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#1C1C22] hover:border-teal-500 text-slate-700 dark:text-slate-200 font-semibold text-xs flex items-center gap-1.5 transition cursor-pointer shrink-0"
                  title="GST Export for Tally Prime / Zoho Books"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5 text-teal-600" />
                  <span>Tally / Zoho Export</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleSetTab('free_invoice')}
                  className="px-3 py-1.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-semibold text-xs flex items-center gap-1.5 transition cursor-pointer shrink-0"
                >
                  <Receipt className="w-4 h-4" />
                  <span>Free Invoice Generator</span>
                </button>
              </>
            )}

            {activeSubTab === 'lab_tracker' && (
              <button
                type="button"
                onClick={() => setIsAddLabOrderModalOpen(true)}
                className="px-3 py-1.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-semibold text-xs flex items-center gap-1.5 transition cursor-pointer shrink-0"
              >
                <Plus className="w-4 h-4" />
                <span>New Lab Order</span>
              </button>
            )}
          </div>
        </header>

        {/* Main Body Content */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-5">
          {/* Global Inline Status Banner */}
          <AnimatePresence>
            {hubBanner && (
              <motion.div
                initial={{ opacity: 0, y: -8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                className={`p-3 rounded-xl border flex flex-wrap items-center justify-between gap-2 text-xs ${
                  hubBanner.type === 'success'
                    ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
                    : 'bg-rose-500/10 border-rose-500/30 text-rose-700 dark:text-rose-300'
                }`}
              >
                <div className="flex items-center gap-2 font-medium">
                  {hubBanner.type === 'success' ? (
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                  ) : (
                    <AlertCircle className="w-4 h-4 shrink-0" />
                  )}
                  <span>{hubBanner.text}</span>
                  {hubBanner.url && (
                    <a
                      href={hubBanner.url}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 underline font-semibold ml-1"
                    >
                      <span>Open Link</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setHubBanner(null)}
                  className="p-1 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </motion.div>
            )}
          </AnimatePresence>

          {/* TAB 1: DASHBOARD */}
          {activeSubTab === 'dashboard' && (
            <DentalDashboardView
              tenant={tenant}
              selectedBranch={selectedBranch}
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
              onNavigateToTab={handleSetTab}
              onOpenInAppChat={handleOpenInAppChat}
              onRefresh={fetchDashboardData}
            />
          )}

          {/* TAB 3: PATIENTS EMR DIRECTORY */}
          {activeSubTab === 'patients' && (
            <PatientDirectoryView
              patients={patients}
              branchId={selectedBranch}
              loading={loading}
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
                setNewApptData({
                  ...newApptData,
                  patientName: p.name,
                  patientPhone: p.phone,
                  patientAge: p.age || 28,
                  patientGender: p.gender || 'male'
                });
                setIsAddApptModalOpen(true);
              }}
              onOpenWhatsApp={handleOpenInAppChat}
              maskPatientPii={maskPiiMode}
            />
          )}

          {/* TAB 4: INTERACTIVE FDI ODONTOGRAM */}
          {activeSubTab === 'odontogram' && (
            <FdiOdontogramInteractive
              records={toothRecords}
              onUpdateTooth={handleUpdateTooth}
              onAddToTreatmentTray={handleAddToTreatmentTray}
              branchId={selectedBranch}
              services={dentalServices}
              treatmentPlans={treatmentPlans}
              onRefreshTreatmentPlans={fetchDashboardData}
              onConvertedToInvoice={() => fetchDashboardData()}
              onSchedulePlanVisit={payload => {
                setBookingPrefill(payload);
                handleSetTab('appointments');
              }}
              activePatient={activeChartPatient}
              queuedPatients={liveQueue.map(a => ({
                customerId: a.customerId,
                patientName: a.patientName,
                patientPhone: a.patientPhone,
                doctorName: a.doctorName
              }))}
              onSelectPatient={handleSelectChartPatient}
            />
          )}

          {/* TAB 5: DENTAL E-PRESCRIPTIONS (Rx) */}
          {activeSubTab === 'prescriptions' && (
            <PrescriptionManagerView
              prescriptions={prescriptions}
              patients={patients}
              clinicName={tenant?.name || currentBranchName}
              branchId={selectedBranch}
              loading={loading}
              onRefresh={fetchDashboardData}
              onCreatePrescription={handleCreatePrescription}
            />
          )}

          {/* TAB: INVOICES, TREATMENT PLANS & BILLING LEDGER */}
          {activeSubTab === 'invoices' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="font-bold text-sm text-slate-900 dark:text-white">
                    Dental Clinical Invoicing & Ledger
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Treatment plans, payment links, EMI milestone schedules, and clinical invoices
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => handleSetTab('free_invoice')}
                  className="px-3 py-1.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-semibold text-xs flex items-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Create New Invoice</span>
                </button>
              </div>

              {/* Persisted Treatment Plans & Estimates Card */}
              {treatmentPlans.length > 0 && (
                <div className="p-4 rounded-2xl bg-white dark:bg-[#1C1C22] border border-teal-500/30 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="p-1.5 rounded-lg bg-teal-600 text-white">
                        <Sparkles className="w-3.5 h-3.5" />
                      </span>
                      <div>
                        <h4 className="font-semibold text-xs text-slate-900 dark:text-white flex items-center gap-2">
                          <span>Active Treatment Plans & Estimates</span>
                          <span className="text-teal-600 dark:text-teal-400 tabular-nums">
                            ({treatmentPlans.length})
                          </span>
                        </h4>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          Persisted procedures charted on the Odontogram. Update clinical phases, dispatch estimates, or convert to invoice.
                        </p>
                      </div>
                    </div>

                    <div className="text-right">
                      <div className="text-xs text-slate-500 dark:text-slate-400 font-medium">
                        Pipeline Total
                      </div>
                      <div className="text-sm tabular-nums font-bold text-teal-600 dark:text-teal-400">
                        ₹
                        {treatmentPlans
                          .reduce((sum, p) => sum + Number(p.totalEstimate || 0), 0)
                          .toLocaleString('en-IN')}
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 pt-1">
                    {treatmentPlans.map(plan => {
                      const isBusy = planBusyId === plan._id;
                      const isConfirmDel = confirmDeletePlanId === plan._id;
                      return (
                        <div
                          key={plan._id}
                          className="p-3.5 rounded-xl bg-slate-50 dark:bg-[#121216] border border-slate-200/80 dark:border-white/10 space-y-2.5"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                            <div>
                              <span className="font-bold text-slate-900 dark:text-white">
                                {plan.patientName}
                              </span>
                              <span className="ml-2 text-slate-400 tabular-nums">
                                {plan.patientPhone}
                              </span>
                            </div>
                            <span className="font-bold text-teal-600 dark:text-teal-400 tabular-nums">
                              ₹{Number(plan.totalEstimate || 0).toLocaleString('en-IN')}
                            </span>
                          </div>

                          <div className="flex flex-wrap items-center gap-1 text-[11px]">
                            {(
                              [
                                { id: 'proposed', label: 'Proposed' },
                                { id: 'approved', label: 'Approved' },
                                { id: 'in_progress', label: 'In Progress' },
                                { id: 'completed', label: 'Completed' }
                              ] as Array<{ id: DentalTreatmentPhaseStatus; label: string }>
                            ).map(step => (
                              <button
                                key={step.id}
                                type="button"
                                disabled={isBusy}
                                onClick={() => handlePlanPhaseChange(plan._id, step.id)}
                                className={`px-2 py-0.5 rounded-lg font-semibold border transition cursor-pointer ${
                                  plan.status === step.id
                                    ? 'bg-teal-600 border-teal-600 text-white'
                                    : 'bg-white dark:bg-[#24242B] border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-300'
                                }`}
                              >
                                {step.label}
                              </button>
                            ))}
                          </div>

                          <div className="space-y-1 text-[11px] text-slate-600 dark:text-slate-300">
                            {(plan.items || []).slice(0, 4).map((item, idx) => (
                              <div key={item._id || idx} className="flex items-center justify-between">
                                <span className="truncate pr-2">
                                  {item.description}
                                  {item.toothNumber ? ` (#${item.toothNumber})` : ''}
                                </span>
                                <span className="tabular-nums font-medium shrink-0">
                                  ₹
                                  {Math.max(
                                    0,
                                    Number(item.unitPrice || 0) - Number(item.discount || 0)
                                  ).toLocaleString('en-IN')}
                                </span>
                              </div>
                            ))}
                            {(plan.items || []).length > 4 && (
                              <div className="text-slate-400">
                                +{(plan.items || []).length - 4} more procedures
                              </div>
                            )}
                          </div>

                          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200/70 dark:border-white/10 text-[11px]">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => handleSendPlanEstimate(plan._id)}
                                className="px-2.5 py-1 rounded-lg border border-teal-500/30 bg-teal-500/10 hover:bg-teal-500/20 text-teal-700 dark:text-teal-300 font-semibold flex items-center gap-1 cursor-pointer"
                              >
                                <Send className="w-3 h-3" />
                                <span>Send Estimate PDF</span>
                              </button>

                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => handleConvertPlanToInvoice(plan._id)}
                                className="px-2.5 py-1 rounded-lg bg-teal-600 hover:bg-teal-700 text-white font-semibold flex items-center gap-1 cursor-pointer"
                              >
                                <Receipt className="w-3 h-3" />
                                <span>Convert to Invoice</span>
                              </button>
                            </div>

                            {isConfirmDel ? (
                              <div className="flex items-center gap-1">
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => handleDeletePlan(plan._id)}
                                  className="px-2 py-0.5 rounded bg-rose-600 text-white font-semibold cursor-pointer"
                                >
                                  Confirm
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeletePlanId(null)}
                                  className="px-2 py-0.5 rounded border border-slate-200 dark:border-white/10 text-slate-500 dark:text-slate-300 cursor-pointer"
                                >
                                  Cancel
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDeletePlanId(plan._id)}
                                className="p-1 text-slate-400 hover:text-rose-500 cursor-pointer"
                                title="Delete Treatment Plan"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Batch Selection Action Bar */}
              {selectedInvoiceIds.length > 0 && (
                <div className="p-3 bg-slate-100 dark:bg-[#24242B] text-slate-900 dark:text-white rounded-2xl border border-slate-200 dark:border-white/10 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <span className="text-teal-600 dark:text-teal-400 font-bold text-xs tabular-nums">
                      {selectedInvoiceIds.length} Selected
                    </span>
                    <span className="text-xs text-slate-500 dark:text-slate-400 hidden sm:inline tabular-nums">
                      {selectedInvoiceIds.length} of {allInvoices.length} invoices
                    </span>
                    <button
                      type="button"
                      onClick={toggleSelectAllInvoices}
                      className="text-xs font-semibold text-teal-600 dark:text-teal-400 hover:underline cursor-pointer"
                    >
                      {isAllInvoicesSelected ? 'Deselect All' : `Select All (${allInvoices.length})`}
                    </button>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setSelectedInvoiceIds([])}
                      className="px-3 py-1.5 rounded-xl border border-slate-300 dark:border-white/10 hover:bg-slate-200 dark:hover:bg-white/5 text-xs text-slate-600 dark:text-slate-300 font-medium transition cursor-pointer"
                    >
                      Clear Selection
                    </button>
                    <button
                      type="button"
                      onClick={() => setIsBatchDeleteInvoiceModalOpen(true)}
                      className="px-4 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold transition flex items-center gap-1.5 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Delete Selected ({selectedInvoiceIds.length})</span>
                    </button>
                  </div>
                </div>
              )}

              {/* Invoices Table */}
              <div className="bg-white dark:bg-[#1C1C22] rounded-2xl border border-slate-200/80 dark:border-white/10 overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead>
                      <tr className="bg-slate-50 dark:bg-[#121216] text-[11px] font-semibold text-slate-500 dark:text-slate-400 border-b border-slate-200/80 dark:border-white/10">
                        <th className="py-3 pl-4 pr-1 w-10">
                          <input
                            type="checkbox"
                            checked={isAllInvoicesSelected}
                            ref={el => {
                              if (el) el.indeterminate = isSomeInvoicesSelected;
                            }}
                            onChange={toggleSelectAllInvoices}
                            className="w-4 h-4 rounded border-slate-300 dark:border-white/20 text-teal-600 focus:ring-teal-500 cursor-pointer"
                            title={isAllInvoicesSelected ? 'Deselect all' : 'Select all'}
                          />
                        </th>
                        <th className="py-3 px-4">Invoice #</th>
                        <th className="py-3 px-4">Patient</th>
                        <th className="py-3 px-4">Doctor</th>
                        <th className="py-3 px-4">Procedure Details</th>
                        <th className="py-3 px-4 text-right">Fee (₹)</th>
                        <th className="py-3 px-4 text-right">Paid (₹)</th>
                        <th className="py-3 px-4 text-right">Pending Due (₹)</th>
                        <th className="py-3 px-4">Status & EMI</th>
                        <th className="py-3 px-4 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-white/10">
                      {allInvoices.length === 0 ? (
                        <tr>
                          <td colSpan={10} className="py-8 text-center text-slate-400">
                            No invoices recorded yet
                          </td>
                        </tr>
                      ) : (
                        allInvoices.map(inv => {
                          const isSelected = selectedInvoiceIds.includes(inv._id);
                          const isBusy = invoiceBusyId === inv._id;
                          const isConfirmDel = confirmDeleteInvoiceId === inv._id;
                          const instCount = inv.installments?.length || 0;
                          return (
                            <tr
                              key={inv._id}
                              className={`transition ${
                                isSelected
                                  ? 'bg-teal-50/60 dark:bg-teal-950/20'
                                  : 'hover:bg-slate-50/60 dark:hover:bg-[#24242B]/50'
                              }`}
                            >
                              <td className="py-3 pl-4 pr-1 w-10" onClick={e => e.stopPropagation()}>
                                <input
                                  type="checkbox"
                                  checked={isSelected}
                                  onChange={() => toggleSelectInvoice(inv._id)}
                                  className="w-4 h-4 rounded border-slate-300 dark:border-white/20 text-teal-600 focus:ring-teal-500 cursor-pointer"
                                />
                              </td>
                              <td className="py-3 px-4 tabular-nums font-bold text-slate-900 dark:text-white">
                                {inv.invoiceNumber}
                              </td>
                              <td className="py-3 px-4">
                                <div className="font-semibold text-slate-900 dark:text-white">
                                  {inv.patientName}
                                </div>
                                <div className="text-[11px] text-slate-400 tabular-nums">
                                  {inv.patientPhone}
                                </div>
                              </td>
                              <td className="py-3 px-4 text-slate-600 dark:text-slate-400">
                                {inv.doctorName}
                              </td>
                              <td className="py-3 px-4">
                                <span className="font-medium text-slate-800 dark:text-slate-200">
                                  {inv.lineItems?.[0]?.description || 'Consultation'}
                                </span>
                              </td>
                              <td className="py-3 px-4 text-right tabular-nums font-bold text-slate-900 dark:text-white">
                                ₹{inv.grandTotal.toLocaleString('en-IN')}
                              </td>
                              <td className="py-3 px-4 text-right tabular-nums text-emerald-600 dark:text-emerald-400 font-semibold">
                                ₹{inv.paidAmount.toLocaleString('en-IN')}
                              </td>
                              <td className="py-3 px-4 text-right tabular-nums font-bold text-rose-600 dark:text-rose-400">
                                ₹{inv.pendingDue.toLocaleString('en-IN')}
                              </td>
                              <td className="py-3 px-4">
                                <div className="space-y-0.5">
                                  <span
                                    className={`text-xs font-semibold ${
                                      inv.status === 'paid'
                                        ? 'text-emerald-600 dark:text-emerald-400'
                                        : inv.status === 'partial'
                                        ? 'text-amber-600 dark:text-amber-400'
                                        : 'text-rose-600 dark:text-rose-400'
                                    }`}
                                  >
                                    {inv.status === 'paid'
                                      ? 'Paid'
                                      : inv.status === 'partial'
                                      ? 'Partial'
                                      : 'Pending'}
                                  </span>
                                  {instCount > 0 && (
                                    <div className="text-[10.5px] text-slate-400 tabular-nums">
                                      {inv.installments!.filter(i => i.status === 'paid').length}/
                                      {instCount} EMI paid
                                    </div>
                                  )}
                                </div>
                              </td>
                              <td className="py-3 px-4 text-right">
                                <div className="flex flex-wrap items-center justify-end gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => handleOpenInstallmentsModal(inv)}
                                    className="px-2 py-1 rounded-lg border border-slate-200 dark:border-white/10 hover:bg-slate-100 dark:hover:bg-white/10 text-slate-700 dark:text-slate-200 font-semibold text-[11px] cursor-pointer"
                                    title="Configure EMI Installments"
                                  >
                                    EMI{instCount > 0 ? ` (${instCount})` : ''}
                                  </button>

                                  {inv.pendingDue > 0 && (
                                    <>
                                      <button
                                        type="button"
                                        disabled={isBusy}
                                        onClick={() => handleGeneratePaymentLink(inv)}
                                        className="px-2 py-1 rounded-lg border border-teal-500/30 bg-teal-500/10 hover:bg-teal-500/20 text-teal-700 dark:text-teal-300 font-semibold text-[11px] flex items-center gap-1 cursor-pointer disabled:opacity-50"
                                        title="Generate & send payment link"
                                      >
                                        <Link2 className="w-3 h-3" />
                                        <span>Pay Link</span>
                                      </button>

                                      <button
                                        type="button"
                                        disabled={isBusy}
                                        onClick={() => handleDemoCaptureInvoice(inv)}
                                        className="px-2 py-1 rounded-lg border border-emerald-500/30 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 font-semibold text-[11px] cursor-pointer disabled:opacity-50"
                                        title="Simulate or confirm full capture"
                                      >
                                        Capture
                                      </button>

                                      <button
                                        type="button"
                                        onClick={() => {
                                          setIsPaymentModalOpen(inv);
                                          setPaymentAmount(inv.pendingDue);
                                        }}
                                        className="px-2.5 py-1 rounded-lg bg-teal-600 hover:bg-teal-700 text-white font-semibold text-[11px] cursor-pointer transition"
                                      >
                                        Collect
                                      </button>
                                    </>
                                  )}

                                  {isConfirmDel ? (
                                    <div className="flex items-center gap-1">
                                      <button
                                        type="button"
                                        onClick={() => handleDeleteSingleInvoice(inv)}
                                        className="px-2 py-1 rounded bg-rose-600 text-white text-[11px] font-semibold cursor-pointer"
                                      >
                                        Confirm
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => setConfirmDeleteInvoiceId(null)}
                                        className="px-2 py-1 rounded border border-slate-200 dark:border-white/10 text-[11px] text-slate-500 dark:text-slate-300 cursor-pointer"
                                      >
                                        Cancel
                                      </button>
                                    </div>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() => setConfirmDeleteInvoiceId(inv._id)}
                                      className="p-1.5 rounded-lg border border-slate-200 dark:border-white/10 text-slate-400 hover:text-rose-500 hover:bg-rose-500/10 transition cursor-pointer"
                                      title="Delete Invoice"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  )}
                                </div>
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* TAB: POINT OF SALE (POS) */}
          {activeSubTab === 'pos' && (
            <PointOfSaleView
              tenant={tenant}
              branchId={selectedBranch}
              patients={patients}
              services={dentalServices}
              onInvoiceCreated={newInvoice => {
                setAllInvoices(prev => [newInvoice, ...prev]);
                setLatestTransactions(prev => [newInvoice, ...prev.slice(0, 4)]);
                fetchDashboardData();
              }}
              onNavigateToInvoices={() => handleSetTab('invoices')}
            />
          )}

          {/* TAB: FREE INVOICE GENERATOR */}
          {activeSubTab === 'free_invoice' && (
            <FreeInvoiceGenerator
              tenant={tenant}
              branchId={selectedBranch}
              patients={patients}
              services={dentalServices}
              onInvoiceSaved={newInvoice => {
                setAllInvoices(prev => [newInvoice, ...prev]);
                setLatestTransactions(prev => [newInvoice, ...prev.slice(0, 4)]);
                fetchDashboardData();
              }}
              onNavigateToInvoices={() => handleSetTab('invoices')}
            />
          )}

          {/* TAB: INSURANCE CLAIMS (TPA) */}
          {activeSubTab === 'insurance' && (
            <InsuranceClaimTracker
              claims={insuranceClaims}
              branchId={selectedBranch}
              invoices={allInvoices}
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

          {/* TAB: DENTAL LAB TRACKER & VENDOR PARTNERS */}
          {activeSubTab === 'lab_tracker' && (
            <div className="space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h3 className="font-bold text-sm text-slate-900 dark:text-white flex items-center gap-2">
                    <Truck className="w-4 h-4 text-teal-600" />
                    <span>Dental Lab Orders & Prosthetics Logistics</span>
                    <span className="text-xs font-medium text-slate-500 dark:text-slate-400 tabular-nums">
                      ({labOrders.length})
                    </span>
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Zirconia crowns, PFM, aligners, Vita shade verification, and lab vendor payables
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={fetchDashboardData}
                    className="p-2 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#1C1C22] text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white transition cursor-pointer"
                    title="Refresh Lab Orders"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
                  </button>
                  <button
                    type="button"
                    onClick={handleOpenAddVendor}
                    className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#1C1C22] hover:bg-slate-50 dark:hover:bg-[#24242B] text-slate-700 dark:text-slate-200 font-semibold text-xs flex items-center gap-1.5 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5 text-teal-600" />
                    <span>Add Lab Partner</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsAddLabOrderModalOpen(true)}
                    className="px-3 py-1.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-semibold text-xs flex items-center gap-1.5 transition cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    <span>New Lab Order</span>
                  </button>
                </div>
              </div>

              {/* Dental Lab Partners Strip with CRUD & Settle Payable */}
              {vendors.length > 0 && (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  {vendors.map(ven => {
                    const venId = ven._id || ven.id;
                    const isConfirmDel = !!venId && confirmDeleteVendorId === venId;
                    return (
                      <div
                        key={venId}
                        className="p-3.5 rounded-2xl bg-white dark:bg-[#1C1C22] border border-slate-200/80 dark:border-white/10 space-y-2"
                      >
                        <div className="flex items-start justify-between gap-2 text-xs font-bold text-slate-900 dark:text-white">
                          <span className="truncate">{ven.name}</span>
                          <span className="text-[11px] text-amber-500 font-semibold flex items-center gap-0.5 shrink-0 tabular-nums">
                            <Star className="w-3 h-3 fill-amber-500" />
                            <span>{ven.rating ?? 4.8}</span>
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                          {ven.contactPerson || 'Operations Desk'} · {ven.city || 'Clinic Partner'}
                          {ven.turnaroundDays ? ` · ${ven.turnaroundDays}d TAT` : ''}
                        </div>
                        {ven.specialties && ven.specialties.length > 0 && (
                          <div className="text-[10.5px] text-slate-400 truncate">
                            {ven.specialties.join(', ')}
                          </div>
                        )}
                        <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-white/10 text-[11px]">
                          <span className="text-slate-400 tabular-nums">{ven.phone}</span>
                          <span className="tabular-nums font-bold text-rose-600 dark:text-rose-400">
                            Due ₹{Number(ven.outstandingPayables || 0).toLocaleString('en-IN')}
                          </span>
                        </div>

                        <div className="flex items-center justify-between gap-1.5 pt-1 text-[11px]">
                          <button
                            type="button"
                            onClick={() => {
                              setPayingVendor(ven);
                              setVendorPayForm({
                                amount: Number(ven.outstandingPayables || 0),
                                mode: 'bank_transfer',
                                reference: '',
                                notes: '',
                                logExpense: true
                              });
                            }}
                            className="px-2 py-1 rounded-lg bg-teal-500/10 hover:bg-teal-500/20 border border-teal-500/30 text-teal-700 dark:text-teal-300 font-semibold flex items-center gap-1 cursor-pointer"
                          >
                            <Wallet className="w-3 h-3" />
                            <span>Settle Payable</span>
                          </button>

                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => handleOpenEditVendor(ven)}
                              className="p-1 rounded-lg border border-slate-200 dark:border-white/10 text-slate-400 hover:text-teal-600 cursor-pointer"
                              title="Edit Vendor"
                            >
                              <Edit2 className="w-3 h-3" />
                            </button>
                            {venId &&
                              (isConfirmDel ? (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteVendor(ven)}
                                    className="px-1.5 py-0.5 rounded bg-rose-600 text-white font-semibold cursor-pointer"
                                  >
                                    Confirm
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteVendorId(null)}
                                    className="px-1.5 py-0.5 rounded border border-slate-200 dark:border-white/10 text-slate-500 cursor-pointer"
                                  >
                                    Cancel
                                  </button>
                                </>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteVendorId(venId)}
                                  className="p-1 rounded-lg border border-slate-200 dark:border-white/10 text-slate-400 hover:text-rose-500 cursor-pointer"
                                  title="Delete Vendor"
                                >
                                  <Trash2 className="w-3 h-3" />
                                </button>
                              ))}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Batch Selection Action Bar */}
              {selectedLabOrderIds.length > 0 && (
                <div className="p-3 bg-slate-100 dark:bg-[#24242B] text-slate-900 dark:text-white rounded-2xl border border-slate-200 dark:border-white/10 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <span className="text-teal-600 dark:text-teal-400 font-bold text-xs tabular-nums">
                      {selectedLabOrderIds.length} Selected
                    </span>
                    <span className="text-xs text-slate-500 dark:text-slate-400 hidden sm:inline tabular-nums">
                      {selectedLabOrderIds.length} of {labOrders.length} lab orders
                    </span>
                    <button
                      type="button"
                      onClick={toggleSelectAllLabOrders}
                      className="text-xs font-semibold text-teal-600 dark:text-teal-400 hover:underline cursor-pointer"
                    >
                      {isAllLabOrdersSelected ? 'Deselect All' : `Select All (${labOrders.length})`}
                    </button>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setSelectedLabOrderIds([])}
                      className="px-3 py-1.5 rounded-xl border border-slate-300 dark:border-white/10 hover:bg-slate-200 dark:hover:bg-white/5 text-xs text-slate-600 dark:text-slate-300 font-medium transition cursor-pointer"
                    >
                      Clear Selection
                    </button>
                    <button
                      type="button"
                      onClick={() => setIsBatchDeleteLabModalOpen(true)}
                      className="px-4 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold transition flex items-center gap-1.5 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Delete Selected ({selectedLabOrderIds.length})</span>
                    </button>
                  </div>
                </div>
              )}

              {/* Orders Table */}
              <div className="bg-white dark:bg-[#1C1C22] rounded-2xl border border-slate-200/80 dark:border-white/10 overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead>
                      <tr className="bg-slate-50 dark:bg-[#121216] text-[11px] font-semibold text-slate-500 dark:text-slate-400 border-b border-slate-200/80 dark:border-white/10">
                        <th className="py-3 pl-4 pr-1 w-10">
                          <input
                            type="checkbox"
                            checked={isAllLabOrdersSelected}
                            ref={el => {
                              if (el) el.indeterminate = isSomeLabOrdersSelected;
                            }}
                            onChange={toggleSelectAllLabOrders}
                            className="w-4 h-4 rounded border-slate-300 dark:border-white/20 text-teal-600 focus:ring-teal-500 cursor-pointer"
                            title={isAllLabOrdersSelected ? 'Deselect all' : 'Select all'}
                          />
                        </th>
                        <th className="py-3 px-4">Order ID</th>
                        <th className="py-3 px-4">Patient Name</th>
                        <th className="py-3 px-4">FDI Tooth #</th>
                        <th className="py-3 px-4">Prosthetic Type & Shade</th>
                        <th className="py-3 px-4">Dental Lab Partner</th>
                        <th className="py-3 px-4 text-right">Lab Cost (₹)</th>
                        <th className="py-3 px-4">Expected Date</th>
                        <th className="py-3 px-4 text-center">Status & Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-white/10">
                      {labOrders.length === 0 ? (
                        <tr>
                          <td colSpan={9} className="py-8 text-center text-slate-400">
                            No active lab orders found for this branch
                          </td>
                        </tr>
                      ) : (
                        labOrders.map(order => {
                          const orderId = order.id || (order as any)._id;
                          const isSelected = !!orderId && selectedLabOrderIds.includes(orderId);
                          const isConfirmDel = !!orderId && confirmDeleteLabId === orderId;
                          return (
                            <tr
                              key={orderId}
                              className={`transition ${
                                isSelected
                                  ? 'bg-teal-50/60 dark:bg-teal-950/20'
                                  : 'hover:bg-slate-50/60 dark:hover:bg-[#24242B]/50'
                              }`}
                            >
                              <td className="py-3 pl-4 pr-1 w-10" onClick={e => e.stopPropagation()}>
                                <input
                                  type="checkbox"
                                  disabled={!orderId}
                                  checked={isSelected}
                                  onChange={() => orderId && toggleSelectLabOrder(orderId)}
                                  className="w-4 h-4 rounded border-slate-300 dark:border-white/20 text-teal-600 focus:ring-teal-500 cursor-pointer"
                                />
                              </td>
                              <td className="py-3 px-4 tabular-nums font-semibold text-slate-900 dark:text-white">
                                {String(orderId || '').slice(-8)}
                              </td>
                              <td className="py-3 px-4 font-medium text-slate-800 dark:text-slate-200">
                                {order.patientName}
                              </td>
                              <td className="py-3 px-4 tabular-nums text-teal-600 dark:text-teal-400 font-semibold">
                                #{order.toothNumbers.join(', #')}
                              </td>
                              <td className="py-3 px-4">
                                <span className="font-semibold text-slate-800 dark:text-slate-200">
                                  {order.itemType}
                                </span>
                                <span className="ml-2 text-[11px] font-semibold text-amber-600 dark:text-amber-400">
                                  Shade {order.shade}
                                </span>
                              </td>
                              <td className="py-3 px-4 text-slate-600 dark:text-slate-400">
                                {order.labName}
                              </td>
                              <td className="py-3 px-4 text-right tabular-nums font-bold text-slate-900 dark:text-white">
                                ₹{order.cost.toLocaleString('en-IN')}
                              </td>
                              <td className="py-3 px-4 tabular-nums text-slate-500 dark:text-slate-400">
                                {typeof order.expectedDate === 'string'
                                  ? order.expectedDate.split('T')[0]
                                  : new Date(order.expectedDate).toISOString().split('T')[0]}
                              </td>
                              <td className="py-3 px-4">
                                <div className="flex flex-wrap items-center justify-center gap-1.5">
                                  {order.status === 'sent_to_lab' && (
                                    <>
                                      <span className="text-xs font-medium text-blue-600 dark:text-blue-400">
                                        Sent
                                      </span>
                                      <button
                                        type="button"
                                        onClick={() =>
                                          handleUpdateLabOrderStatus(orderId, 'in_fabrication')
                                        }
                                        className="px-2 py-0.5 rounded-md bg-amber-600 hover:bg-amber-700 text-white text-xs font-medium transition cursor-pointer"
                                      >
                                        Start Fab
                                      </button>
                                    </>
                                  )}
                                  {order.status === 'in_fabrication' && (
                                    <>
                                      <span className="text-xs font-medium text-amber-600 dark:text-amber-400">
                                        Fabricating
                                      </span>
                                      <button
                                        type="button"
                                        onClick={() =>
                                          handleUpdateLabOrderStatus(orderId, 'received_at_clinic')
                                        }
                                        className="px-2 py-0.5 rounded-md bg-teal-600 hover:bg-teal-700 text-white text-xs font-medium transition cursor-pointer flex items-center gap-1"
                                      >
                                        <PackageCheck className="w-3 h-3" />
                                        <span>Received</span>
                                      </button>
                                    </>
                                  )}
                                  {order.status === 'received_at_clinic' && (
                                    <>
                                      <span className="text-xs font-medium text-emerald-600 dark:text-emerald-400">
                                        Ready
                                      </span>
                                      <button
                                        type="button"
                                        onClick={() =>
                                          handleUpdateLabOrderStatus(orderId, 'cemented_fitted')
                                        }
                                        className="px-2 py-0.5 rounded-md bg-teal-600 hover:bg-teal-700 text-white text-xs font-medium transition cursor-pointer"
                                      >
                                        Fitted
                                      </button>
                                    </>
                                  )}
                                  {order.status === 'cemented_fitted' && (
                                    <span className="text-xs font-medium text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                                      <CheckCircle2 className="w-3 h-3" />
                                      <span>Fitted</span>
                                    </span>
                                  )}

                                  <button
                                    type="button"
                                    onClick={() => setEditingLabOrder({ ...order })}
                                    className="p-1 rounded-lg border border-slate-200 dark:border-white/10 text-slate-400 hover:text-teal-600 cursor-pointer"
                                    title="Edit Lab Order"
                                  >
                                    <Edit2 className="w-3.5 h-3.5" />
                                  </button>

                                  {isConfirmDel ? (
                                    <div className="flex items-center gap-1">
                                      <button
                                        type="button"
                                        onClick={() => handleDeleteSingleLabOrder(order)}
                                        className="px-2 py-0.5 rounded bg-rose-600 text-white text-[11px] font-semibold cursor-pointer"
                                      >
                                        Confirm
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => setConfirmDeleteLabId(null)}
                                        className="px-1.5 py-0.5 rounded border border-slate-200 dark:border-white/10 text-[11px] text-slate-500 dark:text-slate-300 cursor-pointer"
                                      >
                                        Cancel
                                      </button>
                                    </div>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() => setConfirmDeleteLabId(orderId)}
                                      className="p-1 rounded-lg border border-slate-200 dark:border-white/10 text-slate-400 hover:text-rose-500 cursor-pointer"
                                      title="Delete Lab Order"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  )}
                                </div>
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* TAB: SERVICES & PROCEDURES CATALOG */}
          {activeSubTab === 'services' && (
            <DentalServicesView
              tenant={tenant}
              isDarkMode={isDarkMode}
              services={dentalServices}
              selectedBranch={selectedBranch}
              onServicesChanged={setDentalServices}
              onRefresh={fetchDashboardData}
            />
          )}

          {/* TAB: DENTAL INVENTORY & STOCK TRANSFERS */}
          {activeSubTab === 'inventory' && (
            <DentalInventoryView
              tenant={tenant}
              isDarkMode={isDarkMode}
              branchId={selectedBranch}
              branches={branches}
            />
          )}

          {/* TAB: EXPENSES & CLINIC OVERHEADS */}
          {activeSubTab === 'expenses' && (
            <DentalExpensesView
              tenant={tenant}
              isDarkMode={isDarkMode}
              branchId={selectedBranch}
            />
          )}

          {/* TAB: STAFF & ATTENDANCE ROSTER */}
          {activeSubTab === 'staff' && (
            <DentalStaffAttendanceView
              tenant={tenant}
              isDarkMode={isDarkMode}
              branchId={selectedBranch}
            />
          )}

          {/* TAB: PAYROLL & DOCTOR COMMISSIONS */}
          {activeSubTab === 'payroll' && (
            <DentalPayrollView
              tenant={tenant}
              isDarkMode={isDarkMode}
              branchId={selectedBranch}
            />
          )}

          {/* TAB: DIGITAL CONSENT FORMS & E-SIGNATURES */}
          {activeSubTab === 'forms' && (
            <DentalDigitalFormsView tenant={tenant} isDarkMode={isDarkMode} />
          )}

          {/* TAB: STERILIZATION & AUTOCLAVE LOGS */}
          {activeSubTab === 'sterilization' && (
            <SterilizationLogView branchId={selectedBranch} branches={branches} />
          )}
        </div>

        {/* Modal 1: Add Appointment */}
        <AnimatePresence>
          {isAddApptModalOpen && (
            <div
              className="fixed inset-0 z-50 bg-transparent flex items-center justify-center p-4"
              onClick={() => setIsAddApptModalOpen(false)}
            >
              <motion.div
                initial={{ opacity: 0, scale: 0.96, y: 12 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.96, y: 12 }}
                transition={SHEET_SPRING}
                onClick={e => e.stopPropagation()}
                className="bg-white/95 dark:bg-[#1C1C22]/95 backdrop-blur-2xl rounded-2xl border border-slate-200 dark:border-white/10 max-w-lg w-full p-6 space-y-4 shadow-2xl"
              >
                <div className="flex items-center justify-between border-b border-slate-100 dark:border-white/10 pb-3">
                  <div className="flex items-center gap-2">
                    <Stethoscope className="w-5 h-5 text-teal-600" />
                    <h3 className="font-bold text-sm text-slate-900 dark:text-white">
                      Schedule Patient Consultation & Chair
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => setIsAddApptModalOpen(false)}
                    className="text-slate-400 hover:text-slate-600 dark:hover:text-white p-1 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <form onSubmit={handleCreateAppointment} className="space-y-3 text-xs">
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                        Patient Name
                      </label>
                      <input
                        type="text"
                        required
                        value={newApptData.patientName}
                        onChange={e => setNewApptData({ ...newApptData, patientName: e.target.value })}
                        placeholder="Full Name"
                        className="w-full px-3 py-2 border border-slate-200 dark:border-white/10 rounded-xl bg-white dark:bg-[#24242B] text-slate-900 dark:text-white focus:outline-none focus:border-teal-500"
                      />
                    </div>
                    <div>
                      <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                        Phone Number
                      </label>
                      <input
                        type="text"
                        required
                        value={newApptData.patientPhone}
                        onChange={e => setNewApptData({ ...newApptData, patientPhone: e.target.value })}
                        placeholder="+91 Phone"
                        className="w-full px-3 py-2 border border-slate-200 dark:border-white/10 rounded-xl bg-white dark:bg-[#24242B] text-slate-900 dark:text-white focus:outline-none focus:border-teal-500 tabular-nums"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-3">
                    <div>
                      <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                        Doctor
                      </label>
                      <select
                        value={newApptData.doctorId}
                        onChange={e => {
                          const found = staffDoctors.find(d => d.id === e.target.value);
                          setNewApptData({
                            ...newApptData,
                            doctorId: e.target.value,
                            doctorName: found?.name || newApptData.doctorName
                          });
                        }}
                        className="w-full px-2.5 py-2 border border-slate-200 dark:border-white/10 rounded-xl bg-white dark:bg-[#24242B] text-slate-900 dark:text-white focus:outline-none focus:border-teal-500"
                      >
                        {staffDoctors.length === 0 ? (
                          <option value="">Attending Dentist</option>
                        ) : (
                          staffDoctors.map(d => (
                            <option key={d.id} value={d.id}>
                              {d.name}
                            </option>
                          ))
                        )}
                      </select>
                    </div>

                    <div>
                      <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                        Operatory Chair
                      </label>
                      <select
                        value={newApptData.chairId}
                        onChange={e => setNewApptData({ ...newApptData, chairId: e.target.value })}
                        className="w-full px-2.5 py-2 border border-slate-200 dark:border-white/10 rounded-xl bg-white dark:bg-[#24242B] text-slate-900 dark:text-white focus:outline-none focus:border-teal-500"
                      >
                        {Array.from(
                          { length: Math.min(Math.max(currentBranch?.chairsCount || 3, 1), 6) },
                          (_, i) => (
                            <option key={`chair_${i + 1}`} value={`chair_${i + 1}`}>
                              Operatory {i + 1}
                            </option>
                          )
                        )}
                      </select>
                    </div>

                    <div>
                      <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                        Time Slot
                      </label>
                      <input
                        type="time"
                        required
                        value={newApptData.time}
                        onChange={e => setNewApptData({ ...newApptData, time: e.target.value })}
                        className="w-full px-2.5 py-2 border border-slate-200 dark:border-white/10 rounded-xl bg-white dark:bg-[#24242B] text-slate-900 dark:text-white focus:outline-none focus:border-teal-500 tabular-nums"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                        Treatment Reason
                      </label>
                      <input
                        type="text"
                        required
                        value={newApptData.reasonForVisit}
                        onChange={e =>
                          setNewApptData({ ...newApptData, reasonForVisit: e.target.value })
                        }
                        placeholder="e.g. Toothache, Scaling, RCT"
                        className="w-full px-3 py-2 border border-slate-200 dark:border-white/10 rounded-xl bg-white dark:bg-[#24242B] text-slate-900 dark:text-white focus:outline-none focus:border-teal-500"
                      />
                    </div>

                    <div>
                      <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                        Tooth # (FDI)
                      </label>
                      <input
                        type="text"
                        value={newApptData.toothNumber}
                        onChange={e => setNewApptData({ ...newApptData, toothNumber: e.target.value })}
                        placeholder="e.g. 16, 21, 36"
                        className="w-full px-3 py-2 border border-slate-200 dark:border-white/10 rounded-xl bg-white dark:bg-[#24242B] text-slate-900 dark:text-white focus:outline-none focus:border-teal-500 tabular-nums"
                      />
                    </div>
                  </div>

                  <div className="flex justify-end gap-2 pt-3 border-t border-slate-100 dark:border-white/10">
                    <button
                      type="button"
                      onClick={() => setIsAddApptModalOpen(false)}
                      className="px-4 py-2 rounded-xl text-slate-500 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/5 text-xs font-semibold cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      className="px-5 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-semibold text-xs cursor-pointer"
                    >
                      Confirm Chair Booking
                    </button>
                  </div>
                </form>
              </motion.div>
            </div>
          )}
        </AnimatePresence>

        {/* Modal 2: Record Payment */}
        <AnimatePresence>
          {isPaymentModalOpen && (
            <div
              className="fixed inset-0 z-50 bg-transparent flex items-center justify-center p-4"
              onClick={() => setIsPaymentModalOpen(null)}
            >
              <motion.div
                initial={{ opacity: 0, scale: 0.96, y: 12 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.96, y: 12 }}
                transition={SHEET_SPRING}
                onClick={e => e.stopPropagation()}
                className="bg-white/95 dark:bg-[#1C1C22]/95 backdrop-blur-2xl rounded-2xl border border-slate-200 dark:border-white/10 max-w-sm w-full p-5 space-y-4 shadow-xl"
              >
                <div className="flex items-center justify-between border-b border-slate-100 dark:border-white/10 pb-3">
                  <div>
                    <h3 className="font-bold text-sm text-slate-900 dark:text-white">
                      Collect Payment: {isPaymentModalOpen.invoiceNumber}
                    </h3>
                    <p className="text-xs text-slate-400">
                      Patient: {isPaymentModalOpen.patientName}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setIsPaymentModalOpen(null)}
                    className="text-slate-400 hover:text-slate-600 dark:hover:text-white p-1 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <form onSubmit={handleRecordPayment} className="space-y-3 text-xs">
                  <div>
                    <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                      Amount to Collect (₹)
                    </label>
                    <input
                      type="number"
                      required
                      value={paymentAmount}
                      onChange={e => setPaymentAmount(parseFloat(e.target.value) || 0)}
                      max={isPaymentModalOpen.pendingDue}
                      className="w-full px-3 py-2 border border-slate-200 dark:border-white/10 rounded-xl bg-white dark:bg-[#24242B] focus:outline-none focus:border-teal-500 tabular-nums text-base font-bold text-teal-600 dark:text-teal-400"
                    />
                    <span className="text-[11px] text-slate-400 tabular-nums">
                      Total Pending: ₹{isPaymentModalOpen.pendingDue.toLocaleString('en-IN')}
                    </span>
                  </div>

                  <div>
                    <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                      Payment Mode
                    </label>
                    <select
                      value={paymentMode}
                      onChange={e => setPaymentMode(e.target.value as any)}
                      className="w-full px-3 py-2 border border-slate-200 dark:border-white/10 rounded-xl bg-white dark:bg-[#24242B] text-slate-900 dark:text-white focus:outline-none focus:border-teal-500"
                    >
                      <option value="upi">NPCI Dynamic UPI</option>
                      <option value="cash">Cash at Reception</option>
                      <option value="card">Card POS Terminal</option>
                      <option value="insurance">TPA / Corporate Insurance</option>
                    </select>
                  </div>

                  {paymentMode === 'upi' &&
                    paymentAmount > 0 &&
                    (currentBranch?.upiVpa || (tenant as any)?.paymentGateways?.upiDirect?.vpa) &&
                    (() => {
                      const vpa =
                        currentBranch?.upiVpa ||
                        (tenant as any)?.paymentGateways?.upiDirect?.vpa ||
                        '';
                      const upiUri = generateUpiUri({
                        pa: vpa,
                        pn: tenant?.name || currentBranchName,
                        am: paymentAmount,
                        tn: `${isPaymentModalOpen.invoiceNumber} - ${isPaymentModalOpen.patientName}`
                      });
                      const qrMatrix = generateQrMatrix(upiUri);
                      return (
                        <div className="p-3 rounded-xl bg-slate-50 dark:bg-[#121216] border border-slate-200 dark:border-white/10 flex flex-col items-center gap-2">
                          <div className="w-32 h-32 bg-white p-2 rounded-xl border border-slate-200 flex items-center justify-center">
                            <svg
                              viewBox={`0 0 ${qrMatrix.length} ${qrMatrix.length}`}
                              className="w-full h-full"
                            >
                              {qrMatrix.map((row, r) =>
                                row.map((isDark, c) =>
                                  isDark ? (
                                    <rect
                                      key={`${r}-${c}`}
                                      x={c}
                                      y={r}
                                      width={1}
                                      height={1}
                                      fill="#111827"
                                    />
                                  ) : null
                                )
                              )}
                            </svg>
                          </div>
                          <div className="text-center">
                            <div className="text-[11px] font-semibold text-slate-800 dark:text-slate-200">
                              Scan UPI QR ({vpa})
                            </div>
                            <div className="text-[11px] text-teal-600 dark:text-teal-400 tabular-nums font-semibold">
                              ₹{paymentAmount.toLocaleString('en-IN')}
                            </div>
                          </div>
                        </div>
                      );
                    })()}

                  <div>
                    <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                      Reference / UTR Number
                    </label>
                    <input
                      type="text"
                      value={paymentRef}
                      onChange={e => setPaymentRef(e.target.value)}
                      placeholder="Enter transaction reference"
                      className="w-full px-3 py-2 border border-slate-200 dark:border-white/10 rounded-xl bg-white dark:bg-[#24242B] text-slate-900 dark:text-white focus:outline-none focus:border-teal-500 tabular-nums"
                    />
                  </div>

                  <div className="flex justify-end gap-2 pt-2 border-t border-slate-100 dark:border-white/10">
                    <button
                      type="button"
                      onClick={() => setIsPaymentModalOpen(null)}
                      className="px-3 py-1.5 rounded-xl text-slate-500 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/5 text-xs font-semibold cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      className="px-4 py-1.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-semibold text-xs cursor-pointer"
                    >
                      Record Payment
                    </button>
                  </div>
                </form>
              </motion.div>
            </div>
          )}
        </AnimatePresence>

        {/* Modal 3: EMI Installments Builder Modal */}
        <AnimatePresence>
          {installmentModalInvoice && (
            <div
              className="fixed inset-0 z-50 bg-transparent flex items-center justify-center p-4 overflow-y-auto"
              onClick={() => !savingInstallments && setInstallmentModalInvoice(null)}
            >
              <motion.div
                initial={{ opacity: 0, scale: 0.96, y: 12 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.96, y: 12 }}
                transition={SHEET_SPRING}
                onClick={e => e.stopPropagation()}
                className="bg-white/95 dark:bg-[#1C1C22]/95 backdrop-blur-2xl rounded-2xl border border-slate-200 dark:border-white/10 max-w-xl w-full p-6 space-y-4 shadow-2xl my-8"
              >
                <div className="flex items-center justify-between border-b border-slate-100 dark:border-white/10 pb-3">
                  <div>
                    <h3 className="font-bold text-sm text-slate-900 dark:text-white">
                      EMI Milestones — {installmentModalInvoice.invoiceNumber}
                    </h3>
                    <p className="text-xs text-slate-400 tabular-nums">
                      {installmentModalInvoice.patientName} · Grand Total ₹
                      {installmentModalInvoice.grandTotal.toLocaleString('en-IN')} · Due ₹
                      {installmentModalInvoice.pendingDue.toLocaleString('en-IN')}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setInstallmentModalInvoice(null)}
                    className="text-slate-400 hover:text-slate-600 dark:hover:text-white p-1 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <form onSubmit={handleSaveInstallments} className="space-y-3 text-xs">
                  <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                    {installmentDrafts.map((inst, idx) => (
                      <div
                        key={idx}
                        className="p-2.5 rounded-xl bg-slate-50 dark:bg-[#24242B] border border-slate-200 dark:border-white/10 space-y-2"
                      >
                        <div className="grid grid-cols-1 sm:grid-cols-4 gap-2 items-center">
                          <input
                            type="text"
                            required
                            value={inst.title}
                            onChange={e =>
                              setInstallmentDrafts(prev =>
                                prev.map((row, i) =>
                                  i === idx ? { ...row, title: e.target.value } : row
                                )
                              )
                            }
                            placeholder="Milestone title"
                            className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-[#1C1C22] text-slate-900 dark:text-white"
                          />
                          <input
                            type="number"
                            min="1"
                            required
                            value={inst.amount}
                            onChange={e =>
                              setInstallmentDrafts(prev =>
                                prev.map((row, i) =>
                                  i === idx ? { ...row, amount: Number(e.target.value || 0) } : row
                                )
                              )
                            }
                            className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-[#1C1C22] text-slate-900 dark:text-white tabular-nums"
                          />
                          <input
                            type="date"
                            required
                            value={
                              typeof inst.dueDate === 'string'
                                ? inst.dueDate.split('T')[0]
                                : new Date(inst.dueDate).toISOString().split('T')[0]
                            }
                            onChange={e =>
                              setInstallmentDrafts(prev =>
                                prev.map((row, i) =>
                                  i === idx ? { ...row, dueDate: e.target.value } : row
                                )
                              )
                            }
                            className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-[#1C1C22] text-slate-900 dark:text-white tabular-nums"
                          />
                          <div className="flex items-center justify-between gap-1">
                            <span
                              className={`font-semibold ${
                                inst.status === 'paid'
                                  ? 'text-emerald-600 dark:text-emerald-400'
                                  : 'text-amber-600 dark:text-amber-400'
                              }`}
                            >
                              {inst.status === 'paid' ? 'Paid' : 'Pending'}
                            </span>
                            {installmentDrafts.length > 1 && inst.status !== 'paid' && (
                              <button
                                type="button"
                                onClick={() =>
                                  setInstallmentDrafts(prev => prev.filter((_, i) => i !== idx))
                                }
                                className="p-1 text-slate-400 hover:text-rose-500 cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </div>

                        {inst.status !== 'paid' &&
                          installmentModalInvoice.installments?.[idx] && (
                            <div className="flex items-center gap-2 pt-1 border-t border-slate-200/60 dark:border-white/10">
                              <button
                                type="button"
                                disabled={invoiceBusyId === installmentModalInvoice._id}
                                onClick={() =>
                                  handleGeneratePaymentLink(installmentModalInvoice, idx)
                                }
                                className="px-2 py-1 rounded-lg border border-teal-500/30 bg-teal-500/10 text-teal-700 dark:text-teal-300 font-semibold text-[11px] cursor-pointer"
                              >
                                Send Milestone Link
                              </button>
                              <button
                                type="button"
                                disabled={invoiceBusyId === installmentModalInvoice._id}
                                onClick={() =>
                                  handleDemoCaptureInvoice(installmentModalInvoice, idx)
                                }
                                className="px-2 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-[11px] cursor-pointer"
                              >
                                Capture Milestone
                              </button>
                            </div>
                          )}
                      </div>
                    ))}
                  </div>

                  <div className="flex items-center justify-between pt-2">
                    <button
                      type="button"
                      onClick={() =>
                        setInstallmentDrafts(prev => [
                          ...prev,
                          {
                            title: `Milestone ${prev.length + 1}`,
                            amount: 0,
                            dueDate: new Date().toISOString().split('T')[0],
                            status: 'pending'
                          }
                        ])
                      }
                      className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-white/10 hover:bg-slate-50 dark:hover:bg-white/5 text-slate-700 dark:text-slate-200 font-semibold cursor-pointer"
                    >
                      + Add Milestone
                    </button>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setInstallmentModalInvoice(null)}
                        className="px-3 py-1.5 rounded-xl text-slate-500 dark:text-slate-300 font-semibold cursor-pointer"
                      >
                        Close
                      </button>
                      <button
                        type="submit"
                        disabled={savingInstallments}
                        className="px-4 py-1.5 rounded-xl bg-teal-600 hover:bg-teal-700 disabled:opacity-50 text-white font-semibold cursor-pointer"
                      >
                        {savingInstallments ? 'Saving...' : 'Save EMI Schedule'}
                      </button>
                    </div>
                  </div>
                </form>
              </motion.div>
            </div>
          )}
        </AnimatePresence>

        {/* Modal 4: New Lab Order */}
        <AnimatePresence>
          {isAddLabOrderModalOpen && (
            <div
              className="fixed inset-0 z-50 bg-transparent flex items-center justify-center p-4 overflow-y-auto"
              onClick={() => setIsAddLabOrderModalOpen(false)}
            >
              <motion.div
                initial={{ opacity: 0, scale: 0.96, y: 12 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.96, y: 12 }}
                transition={SHEET_SPRING}
                onClick={e => e.stopPropagation()}
                className="bg-white/95 dark:bg-[#1C1C22]/95 backdrop-blur-2xl rounded-2xl border border-slate-200 dark:border-white/10 max-w-lg w-full p-6 space-y-4 shadow-2xl my-8"
              >
                <div className="flex items-center justify-between border-b border-slate-100 dark:border-white/10 pb-3">
                  <div className="flex items-center gap-2">
                    <Truck className="w-5 h-5 text-teal-600" />
                    <h3 className="font-bold text-sm text-slate-900 dark:text-white">
                      Send Work to Dental Lab Partner
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => setIsAddLabOrderModalOpen(false)}
                    className="text-slate-400 hover:text-slate-600 dark:hover:text-white p-1 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <form onSubmit={handleCreateLabOrder} className="space-y-3 text-xs">
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                        Patient
                      </label>
                      <select
                        value={newLabOrderData.customerId}
                        onChange={e => {
                          const cust = patients.find(p => p.customerId === e.target.value);
                          if (cust) {
                            setNewLabOrderData({
                              ...newLabOrderData,
                              customerId: cust.customerId,
                              patientName: cust.name,
                              patientPhone: cust.phone
                            });
                          }
                        }}
                        className="w-full px-2.5 py-2 border border-slate-200 dark:border-white/10 rounded-xl bg-white dark:bg-[#24242B] text-slate-900 dark:text-white focus:outline-none focus:border-teal-500"
                      >
                        <option value="">Select patient</option>
                        {patients.map(p => (
                          <option key={p.customerId} value={p.customerId}>
                            {p.name} ({p.phone})
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                        FDI Tooth #
                      </label>
                      <input
                        type="text"
                        required
                        value={newLabOrderData.toothNumbers}
                        onChange={e =>
                          setNewLabOrderData({ ...newLabOrderData, toothNumbers: e.target.value })
                        }
                        placeholder="e.g. 16, 21, 36"
                        className="w-full px-3 py-2 border border-slate-200 dark:border-white/10 rounded-xl bg-white dark:bg-[#24242B] text-slate-900 dark:text-white focus:outline-none focus:border-teal-500 tabular-nums"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                        Prosthetic Type
                      </label>
                      <select
                        value={newLabOrderData.itemType}
                        onChange={e =>
                          setNewLabOrderData({ ...newLabOrderData, itemType: e.target.value as any })
                        }
                        className="w-full px-2.5 py-2 border border-slate-200 dark:border-white/10 rounded-xl bg-white dark:bg-[#24242B] text-slate-900 dark:text-white focus:outline-none focus:border-teal-500"
                      >
                        <option value="Zirconia Crown">Zirconia Crown (Monolithic / Layered)</option>
                        <option value="PFM Crown">PFM Crown (Porcelain Fused to Metal)</option>
                        <option value="Implant Abutment">Custom CAD-CAM Implant Abutment</option>
                        <option value="Clear Aligner Set">Clear Aligner Treatment Trays</option>
                        <option value="Complete Denture">BPS / Complete Acrylic Denture</option>
                      </select>
                    </div>

                    <div>
                      <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                        Vita Shade Match
                      </label>
                      <select
                        value={newLabOrderData.shade}
                        onChange={e =>
                          setNewLabOrderData({ ...newLabOrderData, shade: e.target.value as any })
                        }
                        className="w-full px-2.5 py-2 border border-slate-200 dark:border-white/10 rounded-xl bg-white dark:bg-[#24242B] text-slate-900 dark:text-white focus:outline-none focus:border-teal-500"
                      >
                        <option value="A1">A1 (Light Natural)</option>
                        <option value="A2">A2 (Universal Natural)</option>
                        <option value="A3">A3 (Medium Natural)</option>
                        <option value="A3.5">A3.5 (Dark Natural)</option>
                        <option value="B1">B1 (Bright Youthful)</option>
                        <option value="B2">B2 (Warm Yellow)</option>
                        <option value="Bleach">Bleach Shade</option>
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                        Dental Lab Partner
                      </label>
                      <select
                        value={newLabOrderData.labName}
                        onChange={e =>
                          setNewLabOrderData({ ...newLabOrderData, labName: e.target.value })
                        }
                        className="w-full px-2.5 py-2 border border-slate-200 dark:border-white/10 rounded-xl bg-white dark:bg-[#24242B] text-slate-900 dark:text-white focus:outline-none focus:border-teal-500"
                      >
                        {vendors.length === 0 ? (
                          <option value="Dental Lab Partner">Add a partner in Vendor Directory</option>
                        ) : (
                          vendors.map(v => (
                            <option key={v._id || v.id} value={v.name}>
                              {v.name} {v.city ? `(${v.city})` : ''}
                            </option>
                          ))
                        )}
                      </select>
                    </div>

                    <div>
                      <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                        Lab Cost (₹)
                      </label>
                      <input
                        type="number"
                        required
                        value={newLabOrderData.cost}
                        onChange={e =>
                          setNewLabOrderData({
                            ...newLabOrderData,
                            cost: parseFloat(e.target.value) || 0
                          })
                        }
                        className="w-full px-3 py-2 border border-slate-200 dark:border-white/10 rounded-xl bg-white dark:bg-[#24242B] text-slate-900 dark:text-white focus:outline-none focus:border-teal-500 tabular-nums"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                      Expected Delivery Date
                    </label>
                    <input
                      type="date"
                      required
                      value={newLabOrderData.expectedDate}
                      onChange={e =>
                        setNewLabOrderData({ ...newLabOrderData, expectedDate: e.target.value })
                      }
                      className="w-full px-3 py-2 border border-slate-200 dark:border-white/10 rounded-xl bg-white dark:bg-[#24242B] text-slate-900 dark:text-white focus:outline-none focus:border-teal-500 tabular-nums"
                    />
                  </div>

                  <div>
                    <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                      Technician Notes
                    </label>
                    <textarea
                      rows={2}
                      value={newLabOrderData.notes}
                      onChange={e => setNewLabOrderData({ ...newLabOrderData, notes: e.target.value })}
                      placeholder="e.g. Lingual relief, high polish margins"
                      className="w-full px-3 py-2 border border-slate-200 dark:border-white/10 rounded-xl bg-white dark:bg-[#24242B] text-slate-900 dark:text-white focus:outline-none focus:border-teal-500"
                    />
                  </div>

                  <div className="flex justify-end gap-2 pt-3 border-t border-slate-100 dark:border-white/10">
                    <button
                      type="button"
                      onClick={() => setIsAddLabOrderModalOpen(false)}
                      className="px-4 py-2 rounded-xl text-slate-500 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/5 text-xs font-semibold cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      className="px-5 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-semibold text-xs cursor-pointer"
                    >
                      Send Work to Lab
                    </button>
                  </div>
                </form>
              </motion.div>
            </div>
          )}
        </AnimatePresence>

        {/* Modal 5: Edit Lab Order */}
        <AnimatePresence>
          {editingLabOrder && (
            <div
              className="fixed inset-0 z-50 bg-transparent flex items-center justify-center p-4"
              onClick={() => !savingLabOrder && setEditingLabOrder(null)}
            >
              <motion.div
                initial={{ opacity: 0, scale: 0.96, y: 12 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.96, y: 12 }}
                transition={SHEET_SPRING}
                onClick={e => e.stopPropagation()}
                className="bg-white/95 dark:bg-[#1C1C22]/95 backdrop-blur-2xl rounded-2xl border border-slate-200 dark:border-white/10 max-w-md w-full p-6 space-y-4 shadow-2xl"
              >
                <div className="flex items-center justify-between border-b border-slate-100 dark:border-white/10 pb-3">
                  <h3 className="font-bold text-sm text-slate-900 dark:text-white">
                    Edit Lab Order — {editingLabOrder.patientName}
                  </h3>
                  <button
                    type="button"
                    onClick={() => setEditingLabOrder(null)}
                    className="text-slate-400 hover:text-slate-600 dark:hover:text-white p-1 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <form onSubmit={handleSaveLabOrderEdit} className="space-y-3 text-xs">
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                        Prosthetic Type
                      </label>
                      <input
                        type="text"
                        required
                        value={editingLabOrder.itemType}
                        onChange={e =>
                          setEditingLabOrder({ ...editingLabOrder, itemType: e.target.value })
                        }
                        className="w-full px-3 py-2 border border-slate-200 dark:border-white/10 rounded-xl bg-white dark:bg-[#24242B] text-slate-900 dark:text-white"
                      />
                    </div>
                    <div>
                      <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                        Vita Shade
                      </label>
                      <input
                        type="text"
                        value={editingLabOrder.shade}
                        onChange={e =>
                          setEditingLabOrder({ ...editingLabOrder, shade: e.target.value })
                        }
                        className="w-full px-3 py-2 border border-slate-200 dark:border-white/10 rounded-xl bg-white dark:bg-[#24242B] text-slate-900 dark:text-white"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                        Lab Partner
                      </label>
                      <input
                        type="text"
                        required
                        value={editingLabOrder.labName}
                        onChange={e =>
                          setEditingLabOrder({ ...editingLabOrder, labName: e.target.value })
                        }
                        className="w-full px-3 py-2 border border-slate-200 dark:border-white/10 rounded-xl bg-white dark:bg-[#24242B] text-slate-900 dark:text-white"
                      />
                    </div>
                    <div>
                      <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                        Lab Cost (₹)
                      </label>
                      <input
                        type="number"
                        required
                        value={editingLabOrder.cost}
                        onChange={e =>
                          setEditingLabOrder({
                            ...editingLabOrder,
                            cost: Number(e.target.value || 0)
                          })
                        }
                        className="w-full px-3 py-2 border border-slate-200 dark:border-white/10 rounded-xl bg-white dark:bg-[#24242B] text-slate-900 dark:text-white tabular-nums"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                        Expected Date
                      </label>
                      <input
                        type="date"
                        required
                        value={
                          typeof editingLabOrder.expectedDate === 'string'
                            ? editingLabOrder.expectedDate.split('T')[0]
                            : new Date(editingLabOrder.expectedDate).toISOString().split('T')[0]
                        }
                        onChange={e =>
                          setEditingLabOrder({ ...editingLabOrder, expectedDate: e.target.value })
                        }
                        className="w-full px-3 py-2 border border-slate-200 dark:border-white/10 rounded-xl bg-white dark:bg-[#24242B] text-slate-900 dark:text-white tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                        Stage
                      </label>
                      <select
                        value={editingLabOrder.status}
                        onChange={e =>
                          setEditingLabOrder({
                            ...editingLabOrder,
                            status: e.target.value as any
                          })
                        }
                        className="w-full px-3 py-2 border border-slate-200 dark:border-white/10 rounded-xl bg-white dark:bg-[#24242B] text-slate-900 dark:text-white"
                      >
                        <option value="sent_to_lab">Sent to Lab</option>
                        <option value="in_fabrication">In Fabrication</option>
                        <option value="received_at_clinic">Received at Clinic</option>
                        <option value="cemented_fitted">Fitted & Cemented</option>
                      </select>
                    </div>
                  </div>

                  <div className="flex justify-end gap-2 pt-3 border-t border-slate-100 dark:border-white/10">
                    <button
                      type="button"
                      onClick={() => setEditingLabOrder(null)}
                      className="px-4 py-2 rounded-xl text-slate-500 dark:text-slate-300 text-xs font-semibold cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={savingLabOrder}
                      className="px-5 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 disabled:opacity-50 text-white font-semibold text-xs cursor-pointer"
                    >
                      {savingLabOrder ? 'Saving...' : 'Update Lab Order'}
                    </button>
                  </div>
                </form>
              </motion.div>
            </div>
          )}
        </AnimatePresence>

        {/* Modal 6: Add / Edit Vendor Partner */}
        <AnimatePresence>
          {vendorModalOpen && (
            <div
              className="fixed inset-0 z-50 bg-transparent flex items-center justify-center p-4"
              onClick={() => !savingVendor && setVendorModalOpen(false)}
            >
              <motion.div
                initial={{ opacity: 0, scale: 0.96, y: 12 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.96, y: 12 }}
                transition={SHEET_SPRING}
                onClick={e => e.stopPropagation()}
                className="bg-white/95 dark:bg-[#1C1C22]/95 backdrop-blur-2xl rounded-2xl border border-slate-200 dark:border-white/10 max-w-md w-full p-6 space-y-4 shadow-2xl"
              >
                <div className="flex items-center justify-between border-b border-slate-100 dark:border-white/10 pb-3">
                  <h3 className="font-bold text-sm text-slate-900 dark:text-white">
                    {editingVendor ? 'Edit Dental Lab / Vendor Partner' : 'Add Dental Lab / Vendor Partner'}
                  </h3>
                  <button
                    type="button"
                    onClick={() => setVendorModalOpen(false)}
                    className="text-slate-400 hover:text-slate-600 dark:hover:text-white p-1 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <form onSubmit={handleSaveVendor} className="space-y-3 text-xs">
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                        Partner Name
                      </label>
                      <input
                        type="text"
                        required
                        value={vendorForm.name}
                        onChange={e => setVendorForm({ ...vendorForm, name: e.target.value })}
                        className="w-full px-3 py-2 border border-slate-200 dark:border-white/10 rounded-xl bg-white dark:bg-[#24242B] text-slate-900 dark:text-white"
                      />
                    </div>
                    <div>
                      <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                        Category
                      </label>
                      <select
                        value={vendorForm.category}
                        onChange={e =>
                          setVendorForm({ ...vendorForm, category: e.target.value as any })
                        }
                        className="w-full px-3 py-2 border border-slate-200 dark:border-white/10 rounded-xl bg-white dark:bg-[#24242B] text-slate-900 dark:text-white"
                      >
                        <option value="dental_lab">Dental Lab</option>
                        <option value="dental_materials">Dental Materials</option>
                        <option value="pharma">Pharma</option>
                        <option value="equipment">Equipment</option>
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                        Contact Person
                      </label>
                      <input
                        type="text"
                        value={vendorForm.contactPerson}
                        onChange={e =>
                          setVendorForm({ ...vendorForm, contactPerson: e.target.value })
                        }
                        className="w-full px-3 py-2 border border-slate-200 dark:border-white/10 rounded-xl bg-white dark:bg-[#24242B] text-slate-900 dark:text-white"
                      />
                    </div>
                    <div>
                      <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                        Phone
                      </label>
                      <input
                        type="text"
                        value={vendorForm.phone}
                        onChange={e => setVendorForm({ ...vendorForm, phone: e.target.value })}
                        className="w-full px-3 py-2 border border-slate-200 dark:border-white/10 rounded-xl bg-white dark:bg-[#24242B] text-slate-900 dark:text-white tabular-nums"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-3">
                    <div>
                      <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                        City
                      </label>
                      <input
                        type="text"
                        value={vendorForm.city}
                        onChange={e => setVendorForm({ ...vendorForm, city: e.target.value })}
                        className="w-full px-3 py-2 border border-slate-200 dark:border-white/10 rounded-xl bg-white dark:bg-[#24242B] text-slate-900 dark:text-white"
                      />
                    </div>
                    <div>
                      <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                        TAT (Days)
                      </label>
                      <input
                        type="number"
                        min="0"
                        value={vendorForm.turnaroundDays}
                        onChange={e =>
                          setVendorForm({
                            ...vendorForm,
                            turnaroundDays: Number(e.target.value || 0)
                          })
                        }
                        className="w-full px-3 py-2 border border-slate-200 dark:border-white/10 rounded-xl bg-white dark:bg-[#24242B] text-slate-900 dark:text-white tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                        Payable (₹)
                      </label>
                      <input
                        type="number"
                        min="0"
                        value={vendorForm.outstandingPayables}
                        onChange={e =>
                          setVendorForm({
                            ...vendorForm,
                            outstandingPayables: Number(e.target.value || 0)
                          })
                        }
                        className="w-full px-3 py-2 border border-slate-200 dark:border-white/10 rounded-xl bg-white dark:bg-[#24242B] text-slate-900 dark:text-white tabular-nums"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                      Specialties (comma-separated)
                    </label>
                    <input
                      type="text"
                      value={vendorForm.specialties}
                      onChange={e => setVendorForm({ ...vendorForm, specialties: e.target.value })}
                      placeholder="Zirconia Crowns, Aligners, Implant Prosthetics"
                      className="w-full px-3 py-2 border border-slate-200 dark:border-white/10 rounded-xl bg-white dark:bg-[#24242B] text-slate-900 dark:text-white"
                    />
                  </div>

                  <div className="flex justify-end gap-2 pt-3 border-t border-slate-100 dark:border-white/10">
                    <button
                      type="button"
                      onClick={() => setVendorModalOpen(false)}
                      className="px-4 py-2 rounded-xl text-slate-500 dark:text-slate-300 text-xs font-semibold cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={savingVendor}
                      className="px-5 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 disabled:opacity-50 text-white font-semibold text-xs cursor-pointer"
                    >
                      {savingVendor ? 'Saving...' : editingVendor ? 'Update Vendor' : 'Add Vendor'}
                    </button>
                  </div>
                </form>
              </motion.div>
            </div>
          )}
        </AnimatePresence>

        {/* Modal 7: Settle Vendor Payable */}
        <AnimatePresence>
          {payingVendor && (
            <div
              className="fixed inset-0 z-50 bg-transparent flex items-center justify-center p-4"
              onClick={() => !submittingVendorPay && setPayingVendor(null)}
            >
              <motion.div
                initial={{ opacity: 0, scale: 0.96, y: 12 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.96, y: 12 }}
                transition={SHEET_SPRING}
                onClick={e => e.stopPropagation()}
                className="bg-white/95 dark:bg-[#1C1C22]/95 backdrop-blur-2xl rounded-2xl border border-slate-200 dark:border-white/10 max-w-sm w-full p-5 space-y-4 shadow-2xl"
              >
                <div className="flex items-center justify-between border-b border-slate-100 dark:border-white/10 pb-3">
                  <div>
                    <h3 className="font-bold text-sm text-slate-900 dark:text-white">
                      Settle Vendor Payable
                    </h3>
                    <p className="text-xs text-slate-400">
                      {payingVendor.name} · Outstanding ₹
                      {Number(payingVendor.outstandingPayables || 0).toLocaleString('en-IN')}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setPayingVendor(null)}
                    className="text-slate-400 hover:text-slate-600 dark:hover:text-white p-1 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <form onSubmit={handleSettleVendorPayable} className="space-y-3 text-xs">
                  <div>
                    <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                      Settlement Amount (₹)
                    </label>
                    <input
                      type="number"
                      min="1"
                      required
                      value={vendorPayForm.amount}
                      onChange={e =>
                        setVendorPayForm({
                          ...vendorPayForm,
                          amount: Number(e.target.value || 0)
                        })
                      }
                      className="w-full px-3 py-2 border border-slate-200 dark:border-white/10 rounded-xl bg-white dark:bg-[#24242B] text-slate-900 dark:text-white tabular-nums font-bold"
                    />
                  </div>

                  <div>
                    <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                      Payment Mode
                    </label>
                    <select
                      value={vendorPayForm.mode}
                      onChange={e =>
                        setVendorPayForm({ ...vendorPayForm, mode: e.target.value as any })
                      }
                      className="w-full px-3 py-2 border border-slate-200 dark:border-white/10 rounded-xl bg-white dark:bg-[#24242B] text-slate-900 dark:text-white"
                    >
                      <option value="bank_transfer">NEFT / Bank Transfer</option>
                      <option value="upi">UPI</option>
                      <option value="card">Card</option>
                      <option value="cash">Cash</option>
                    </select>
                  </div>

                  <div>
                    <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                      Transaction Reference
                    </label>
                    <input
                      type="text"
                      value={vendorPayForm.reference}
                      onChange={e =>
                        setVendorPayForm({ ...vendorPayForm, reference: e.target.value })
                      }
                      placeholder="UTR / Reference ID"
                      className="w-full px-3 py-2 border border-slate-200 dark:border-white/10 rounded-xl bg-white dark:bg-[#24242B] text-slate-900 dark:text-white tabular-nums"
                    />
                  </div>

                  <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={vendorPayForm.logExpense}
                      onChange={e =>
                        setVendorPayForm({ ...vendorPayForm, logExpense: e.target.checked })
                      }
                      className="rounded text-teal-600"
                    />
                    <span>Also record in Clinic Expenses ledger</span>
                  </label>

                  <div className="flex justify-end gap-2 pt-2 border-t border-slate-100 dark:border-white/10">
                    <button
                      type="button"
                      onClick={() => setPayingVendor(null)}
                      className="px-3 py-1.5 rounded-xl text-slate-500 dark:text-slate-300 font-semibold cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={submittingVendorPay}
                      className="px-4 py-1.5 rounded-xl bg-teal-600 hover:bg-teal-700 disabled:opacity-50 text-white font-semibold cursor-pointer"
                    >
                      {submittingVendorPay ? 'Recording...' : 'Record Settlement'}
                    </button>
                  </div>
                </form>
              </motion.div>
            </div>
          )}
        </AnimatePresence>

        {/* Batch Delete Invoices Confirmation Modal */}
        <AnimatePresence>
          {isBatchDeleteInvoiceModalOpen && (
            <div
              className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-transparent"
              onClick={() =>
                !isSubmittingBatchDeleteInvoice && setIsBatchDeleteInvoiceModalOpen(false)
              }
            >
              <motion.div
                initial={{ opacity: 0, scale: 0.96, y: 12 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.96, y: 12 }}
                transition={SHEET_SPRING}
                onClick={e => e.stopPropagation()}
                className="bg-white/95 dark:bg-[#1C1C22]/95 backdrop-blur-2xl rounded-2xl max-w-md w-full border border-slate-200 dark:border-white/10 shadow-2xl p-6 space-y-4"
              >
                <div className="flex items-center gap-3">
                  <div className="p-2.5 rounded-xl bg-rose-500/10 text-rose-600 dark:text-rose-400">
                    <Trash2 className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="font-bold text-slate-900 dark:text-white text-base">
                      Delete {selectedInvoiceIds.length} Selected Invoices
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      Permanently remove these invoices and ledger entries
                    </p>
                  </div>
                </div>

                <div className="flex items-center justify-end gap-2 pt-2">
                  <button
                    type="button"
                    disabled={isSubmittingBatchDeleteInvoice}
                    onClick={() => setIsBatchDeleteInvoiceModalOpen(false)}
                    className="px-4 py-2 rounded-xl border border-slate-200 dark:border-white/10 hover:bg-slate-50 dark:hover:bg-white/5 text-slate-600 dark:text-slate-300 font-semibold text-xs cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={isSubmittingBatchDeleteInvoice}
                    onClick={handleBatchDeleteInvoices}
                    className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white font-semibold text-xs flex items-center gap-1.5 cursor-pointer"
                  >
                    {isSubmittingBatchDeleteInvoice ? (
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Trash2 className="w-3.5 h-3.5" />
                    )}
                    <span>
                      {isSubmittingBatchDeleteInvoice
                        ? 'Deleting...'
                        : `Confirm Delete (${selectedInvoiceIds.length})`}
                    </span>
                  </button>
                </div>
              </motion.div>
            </div>
          )}
        </AnimatePresence>

        {/* Batch Delete Lab Orders Confirmation Modal */}
        <AnimatePresence>
          {isBatchDeleteLabModalOpen && (
            <div
              className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-transparent"
              onClick={() => !isSubmittingBatchDeleteLab && setIsBatchDeleteLabModalOpen(false)}
            >
              <motion.div
                initial={{ opacity: 0, scale: 0.96, y: 12 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.96, y: 12 }}
                transition={SHEET_SPRING}
                onClick={e => e.stopPropagation()}
                className="bg-white/95 dark:bg-[#1C1C22]/95 backdrop-blur-2xl rounded-2xl max-w-md w-full border border-slate-200 dark:border-white/10 shadow-2xl p-6 space-y-4"
              >
                <div className="flex items-center gap-3">
                  <div className="p-2.5 rounded-xl bg-rose-500/10 text-rose-600 dark:text-rose-400">
                    <Trash2 className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="font-bold text-slate-900 dark:text-white text-base">
                      Delete {selectedLabOrderIds.length} Selected Lab Orders
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      Permanently remove these commercial lab and prosthetics records
                    </p>
                  </div>
                </div>

                <div className="flex items-center justify-end gap-2 pt-2">
                  <button
                    type="button"
                    disabled={isSubmittingBatchDeleteLab}
                    onClick={() => setIsBatchDeleteLabModalOpen(false)}
                    className="px-4 py-2 rounded-xl border border-slate-200 dark:border-white/10 hover:bg-slate-50 dark:hover:bg-white/5 text-slate-600 dark:text-slate-300 font-semibold text-xs cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={isSubmittingBatchDeleteLab}
                    onClick={handleBatchDeleteLabOrders}
                    className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white font-semibold text-xs flex items-center gap-1.5 cursor-pointer"
                  >
                    {isSubmittingBatchDeleteLab ? (
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Trash2 className="w-3.5 h-3.5" />
                    )}
                    <span>
                      {isSubmittingBatchDeleteLab
                        ? 'Deleting...'
                        : `Confirm Delete (${selectedLabOrderIds.length})`}
                    </span>
                  </button>
                </div>
              </motion.div>
            </div>
          )}
        </AnimatePresence>

        {/* Demo & Public Links Hub */}
        <DentalDemoLinksModal
          isOpen={isDemoLinksModalOpen}
          onClose={() => setIsDemoLinksModalOpen(false)}
          clinicSlug={tenant?.slug || 'calicut-dental'}
          clinicName={tenant?.name || currentBranchName}
          branchId={selectedBranch}
          patients={patients}
          invoices={allInvoices}
          onRefresh={fetchDashboardData}
        />

        {/* Immutable Audit Trail Drawer */}
        <AuditTrailDrawer
          isOpen={isAuditDrawerOpen}
          onClose={() => setIsAuditDrawerOpen(false)}
          branchId={selectedBranch}
        />

        {/* Tally / Zoho Books GST Accounting Export */}
        <TallyZohoExportModal
          isOpen={isTallyExportOpen}
          onClose={() => setIsTallyExportOpen(false)}
          branchId={selectedBranch}
        />
      </div>
    </MotionConfig>
  );
};

export default DentalHubView;
