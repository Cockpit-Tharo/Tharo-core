'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { 
  Tenant 
} from '@/types';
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
  DentalService
} from '@/types/dental';
import { apiClient } from '@/lib/api';
import { useBranch } from '@/context/BranchContext';
import { generateUpiUri, generateQrMatrix } from '@/lib/qrCode';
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
import {
  Calendar,
  Clock,
  User,
  Users,
  Building,
  CheckCircle2,
  ChevronDown,
  Plus,
  RefreshCw,
  Search,
  DollarSign,
  AlertCircle,
  FileText,
  CreditCard,
  Layers,
  ArrowRight,
  Stethoscope,
  Smile,
  Shield,
  Activity,
  QrCode,
  Share2,
  Sparkles,
  Phone,
  Printer,
  MessageCircle,
  Truck,
  PackageCheck,
  LayoutDashboard,
  CalendarDays,
  Columns3,
  Star,
  Receipt,
  ShieldCheck,
  Pill,
  Trash2,
  X,
  Package,
  Banknote,
  UserCheck,
  FileSignature
} from 'lucide-react';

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
  | 'lab_tracker';

export const DentalHubView: React.FC<DentalHubViewProps> = ({
  tenant,
  isDarkMode,
  controlledSubTab,
  onSubTabChange,
  onSelectCustomer,
  onNavigateToChats
}) => {
  const [activeSubTab, setActiveSubTab] = useState<DentalSubTab>((controlledSubTab as DentalSubTab) || 'dashboard');
  const [apptViewMode, setApptViewMode] = useState<'chairs' | 'calendar'>('chairs');
  const [selectedBranch, setSelectedBranch] = useState<string>('branch_calicut');
  const { selectedBranchId, branches: contextBranches, switchBranch } = useBranch();

  useEffect(() => {
    if (selectedBranchId && selectedBranchId !== selectedBranch) {
      setSelectedBranch(selectedBranchId);
    }
  }, [selectedBranchId, selectedBranch]);
  const [selectedDate, setSelectedDate] = useState<string>(new Date().toISOString().split('T')[0]);
  const [isAddApptModalOpen, setIsAddApptModalOpen] = useState(false);
  const [isPaymentModalOpen, setIsPaymentModalOpen] = useState<DentalInvoice | null>(null);
  const [isAddLabOrderModalOpen, setIsAddLabOrderModalOpen] = useState(false);

  useEffect(() => {
    if (controlledSubTab && controlledSubTab !== activeSubTab) {
      setActiveSubTab(controlledSubTab as DentalSubTab);
    }
  }, [controlledSubTab]);

  const handleSetTab = (tab: DentalSubTab) => {
    setActiveSubTab(tab);
    onSubTabChange?.(tab);
  };

  // Core Data States
  const [loading, setLoading] = useState(true);
  const [metrics, setMetrics] = useState({
    appointments: { total: 15, cancelled: 2, active: 13 },
    checkIns: 2,
    billing: 2450,
    paymentsReceived: 5000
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
  const [activeChartPatient, setActiveChartPatient] = useState<{
    customerId: string;
    patientName: string;
    patientPhone: string;
    doctorName?: string;
  }>({
    customerId: '',
    patientName: 'Ajith Kumar P',
    patientPhone: '+919876543101',
    doctorName: 'Dr. Manoj'
  });
  const [unbilledTreatments, setUnbilledTreatments] = useState<Array<{
    id: string;
    customerId: string;
    patientName: string;
    patientPhone: string;
    doctorName: string;
    procedureCode: string;
    description: string;
    toothNumbers: number[];
    price: number;
    createdAt: string;
  }>>([]);
  const [isMultiBranch, setIsMultiBranch] = useState(true);
  const [branches, setBranches] = useState<DentalBranch[]>([
    { id: 'branch_calicut', name: 'ABC Clinic Calicut', address: 'Mavoor Road, Calicut, Kerala', chairsCount: 3, isPrimary: true },
    { id: 'branch_kochi', name: 'ABC Clinic Kochi', address: 'Panampilly Nagar, Kochi, Kerala', chairsCount: 4, isPrimary: false },
    { id: 'branch_bangalore', name: 'ABC Clinic Bangalore', address: 'Indiranagar 100ft Rd, Bangalore', chairsCount: 3, isPrimary: false }
  ]);

  // Dental Lab Orders Mock & State
  const [labOrders, setLabOrders] = useState<DentalLabOrder[]>([
    {
      id: 'LAB-101',
      patientName: 'Ajith Kumar P',
      toothNumbers: [36],
      itemType: 'Zirconia Crown',
      shade: 'A2',
      labName: 'DentCare Dental Lab (Kochi)',
      cost: 2200,
      sentDate: '2026-10-22',
      expectedDate: '2026-10-25',
      status: 'received_at_clinic'
    },
    {
      id: 'LAB-102',
      patientName: 'Rahul Menon',
      toothNumbers: [16],
      itemType: 'PFM Crown',
      shade: 'A3',
      labName: 'DentCare Dental Lab (Kochi)',
      cost: 1400,
      sentDate: '2026-10-24',
      expectedDate: '2026-10-27',
      status: 'in_fabrication'
    },
    {
      id: 'LAB-103',
      patientName: 'Mohammed Irfan',
      toothNumbers: [11, 21],
      itemType: 'Clear Aligner Set',
      shade: 'Bleach',
      labName: 'Illusion Aligners (Mumbai)',
      cost: 18500,
      sentDate: '2026-10-20',
      expectedDate: '2026-10-28',
      status: 'in_fabrication'
    }
  ]);

  // New Lab Order Form State
  const [newLabOrderData, setNewLabOrderData] = useState({
    patientName: 'Ajith Kumar P',
    patientPhone: '+919876543101',
    customerId: '',
    toothNumbers: '36',
    itemType: 'Zirconia Crown' as any,
    shade: 'A2' as any,
    labName: 'DentCare Dental Lab Pvt Ltd',
    cost: 2200,
    expectedDate: new Date(Date.now() + 4 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
    notes: 'Multilayered translucent zirconia'
  });

  // New Appointment Form State
  const [newApptData, setNewApptData] = useState({
    patientName: '',
    patientPhone: '+91 ',
    patientAge: 28,
    patientGender: 'male' as 'male' | 'female' | 'other',
    doctorId: 'doc_manoj',
    doctorName: 'Dr. Manoj',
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

  // ── Fetch Dashboard & Dental Core State ──
  const fetchDashboardData = useCallback(async () => {
    setLoading(true);
    try {
      // 1. Fetch branches
      try {
        const branchRes = await apiClient('/api/dental/branches');
        if (branchRes?.branches) {
          setBranches(branchRes.branches);
          setIsMultiBranch(branchRes.isMultiBranch);
        }
      } catch (e) {
        console.warn('Could not load branches from backend:', e);
      }

      // 2. Fetch dashboard metrics & live queue
      let dashRes: any = null;
      try {
        dashRes = await apiClient(`/api/dental/dashboard?branchId=${selectedBranch}`);
      } catch (e) {
        console.warn('Could not load dashboard data from backend:', e);
      }

      // If backend has no data, trigger auto-seed once
      if (!dashRes || !dashRes.liveQueue || dashRes.liveQueue.length === 0) {
        try {
          await apiClient('/api/dental/seed-mock', { method: 'POST' });
          dashRes = await apiClient(`/api/dental/dashboard?branchId=${selectedBranch}`);
        } catch (seedErr) {
          console.warn('Could not auto-seed dental data:', seedErr);
        }
      }

      if (dashRes) {
        if (dashRes.metrics) setMetrics(dashRes.metrics);
        if (dashRes.liveQueue) setLiveQueue(dashRes.liveQueue);
        if (dashRes.doctorsActivity) setDoctorsActivity(dashRes.doctorsActivity);
        if (dashRes.latestTransactions) setLatestTransactions(dashRes.latestTransactions);
      }

      // 2.5. Fetch All Appointments (for multi-day scheduling & operatory room conflict detection)
      try {
        const apptRes = await apiClient(`/api/dental/appointments?branchId=${selectedBranch}`);
        if (apptRes?.appointments) {
          setAllAppointments(apptRes.appointments);
        }
      } catch (e) {
        console.warn('Could not load all appointments from backend:', e);
      }

      // 3. Fetch Invoices
      try {
        const invRes = await apiClient(`/api/dental/invoices?branchId=${selectedBranch}`);
        if (invRes?.invoices) setAllInvoices(invRes.invoices);
      } catch (e) {
        console.warn('Could not load invoices from backend:', e);
      }

      // 4. Fetch Insurance Claims
      try {
        const claimsRes = await apiClient('/api/dental/insurance-claims');
        if (claimsRes?.claims) setInsuranceClaims(claimsRes.claims);
      } catch (e) {
        console.warn('Could not load claims from backend:', e);
      }

      // 5. Fetch Patients EMR
      try {
        const patRes = await apiClient(`/api/dental/patients?branchId=${selectedBranch}`);
        if (patRes?.patients) setPatients(patRes.patients);
      } catch (e) {
        console.warn('Could not load patients from backend:', e);
      }

      // 6. Fetch Prescriptions
      try {
        const rxRes = await apiClient('/api/dental/prescriptions');
        if (rxRes?.prescriptions) setPrescriptions(rxRes.prescriptions);
      } catch (e) {
        console.warn('Could not load prescriptions from backend:', e);
      }

      // 7. Fetch Lab Orders
      try {
        const labRes = await apiClient('/api/dental/lab-orders');
        if (labRes?.labOrders && labRes.labOrders.length > 0) {
          setLabOrders(labRes.labOrders);
        }
      } catch (e) {
        console.warn('Could not load lab orders from backend:', e);
      }

      // 8. Fetch Vendors
      try {
        const venRes = await apiClient('/api/dental/vendors');
        if (venRes?.vendors) setVendors(venRes.vendors);
      } catch (e) {
        console.warn('Could not load vendors from backend:', e);
      }

      // 8.5. Fetch Dental Services
      try {
        const srvRes = await apiClient('/api/dental/services');
        if (srvRes?.services) setDentalServices(srvRes.services);
      } catch (e) {
        console.warn('Could not load dental services from backend:', e);
      }

      // 9. Fetch Odontogram Records for current active patient
      try {
        const firstCust = dashRes?.liveQueue?.[0];
        const targetCustomerId = activeChartPatient.customerId || firstCust?.customerId;
        if (targetCustomerId) {
          if (!activeChartPatient.customerId && firstCust) {
            setActiveChartPatient({
              customerId: firstCust.customerId,
              patientName: firstCust.patientName,
              patientPhone: firstCust.patientPhone,
              doctorName: firstCust.doctorName
            });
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
  }, [selectedBranch, activeChartPatient.customerId]);

  useEffect(() => {
    fetchDashboardData();
  }, [fetchDashboardData]);

  // Load unbilled treatments from localStorage
  useEffect(() => {
    try {
      const stored = localStorage.getItem('tharo_unbilled_dental_treatments');
      if (stored) {
        setUnbilledTreatments(JSON.parse(stored));
      }
    } catch (e) {
      console.warn('Could not load unbilled treatments:', e);
    }
  }, []);

  const saveUnbilledTreatments = (items: typeof unbilledTreatments) => {
    setUnbilledTreatments(items);
    try {
      localStorage.setItem('tharo_unbilled_dental_treatments', JSON.stringify(items));
    } catch (e) {
      console.warn('Could not save unbilled treatments:', e);
    }
  };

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

  const handleAddToTreatmentTray = (procedure: { code: string; description: string; toothNumbers: number[]; price: number }) => {
    const newItem = {
      id: `UNBILLED-${Date.now()}`,
      customerId: activeChartPatient.customerId || 'cust_default',
      patientName: activeChartPatient.patientName,
      patientPhone: activeChartPatient.patientPhone,
      doctorName: activeChartPatient.doctorName || 'Dr. Manoj',
      procedureCode: procedure.code,
      description: procedure.description,
      toothNumbers: procedure.toothNumbers,
      price: procedure.price,
      createdAt: new Date().toISOString()
    };
    const updated = [...unbilledTreatments, newItem];
    saveUnbilledTreatments(updated);
    setActiveSubTab('invoices');
  };

  const handleGenerateInvoiceFromTray = async (customerId?: string) => {
    const itemsToBill = customerId
      ? unbilledTreatments.filter(t => t.customerId === customerId)
      : unbilledTreatments;
    if (itemsToBill.length === 0) return;

    const patient = itemsToBill[0];
    const lineItems = itemsToBill.map(t => ({
      procedureCode: t.procedureCode,
      description: t.description,
      toothNumbers: t.toothNumbers,
      unitPrice: t.price,
      discount: 0,
      labCost: 0,
      netAmount: t.price
    }));

    try {
      await apiClient('/api/dental/invoices', {
        method: 'POST',
        body: JSON.stringify({
          branchId: selectedBranch,
          customerId: patient.customerId,
          patientName: patient.patientName,
          patientPhone: patient.patientPhone,
          doctorId: 'doc_manoj',
          doctorName: patient.doctorName || 'Dr. Manoj',
          lineItems
        })
      });

      const remaining = unbilledTreatments.filter(t => !itemsToBill.some(b => b.id === t.id));
      saveUnbilledTreatments(remaining);
      fetchDashboardData();
    } catch (err: any) {
      alert(`Could not generate invoice: ${err.message}`);
    }
  };

  // ── 1-Click Status Transitions in Live Queue ──
  const handleUpdateStatus = async (
    apptId: string, 
    nextStatus: DentalAppointmentStatus,
    completionAction?: 'review_and_thank_you' | 'schedule_followup' | 'thank_you_only' | 'complete_only',
    customMessage?: string,
    followUpBooking?: { date: string; time?: string; reason?: string; doctorId?: string; doctorName?: string; chairId?: string }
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
      // Optimistic local state update
      setLiveQueue(prev => prev.map(a => a._id === apptId ? { 
        ...a, 
        status: nextStatus, 
        slotAssigned: (nextStatus === 'confirmed' || nextStatus === 'booked') ? true : a.slotAssigned 
      } : a));
      setAllAppointments(prev => prev.map(a => a._id === apptId ? { 
        ...a, 
        status: nextStatus, 
        slotAssigned: (nextStatus === 'confirmed' || nextStatus === 'booked') ? true : a.slotAssigned 
      } : a));
      fetchDashboardData();
    } catch (err: any) {
      alert(`Error updating queue status: ${err.message}`);
    }
  };

  // ── Create Appointment ──
  const handleCreateAppointment = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const scheduledTime = new Date(`${selectedDate}T${newApptData.time}:00`);
      const toothNums = newApptData.toothNumber 
        ? newApptData.toothNumber.split(',').map(s => parseInt(s.trim(), 10)).filter(n => !isNaN(n))
        : [];

      await apiClient('/api/dental/appointments', {
        method: 'POST',
        body: JSON.stringify({
          branchId: selectedBranch,
          patientName: newApptData.patientName,
          patientPhone: newApptData.patientPhone,
          patientAge: newApptData.patientAge,
          patientGender: newApptData.patientGender,
          doctorId: newApptData.doctorId,
          doctorName: newApptData.doctorName,
          chairId: newApptData.chairId,
          scheduledTime,
          durationMinutes: newApptData.durationMinutes,
          reasonForVisit: newApptData.reasonForVisit,
          toothNumbers: toothNums
        })
      });

      setIsAddApptModalOpen(false);
      fetchDashboardData();
    } catch (err: any) {
      alert(`Could not create appointment: ${err.message}`);
    }
  };

  // ── Record Payment on Invoice ──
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
      setIsPaymentModalOpen(null);
      setPaymentAmount(0);
      setPaymentRef('');
      fetchDashboardData();
    } catch (err: any) {
      alert(`Could not record payment: ${err.message}`);
    }
  };

  // ── Update Tooth Record on Odontogram ──
  const handleUpdateTooth = async (toothNumber: number, data: Partial<DentalToothRecord>) => {
    const custId = activeChartPatient.customerId || 'cust_default';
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

    try {
      await apiClient(`/api/dental/chart/${custId}/tooth/${toothNumber}`, {
        method: 'PUT',
        body: JSON.stringify({ ...data, doctorId: 'doc_manoj' })
      });
    } catch (err) {
      console.warn('Could not sync tooth update to backend:', err);
    }
  };

  // ── Create E-Prescription ──
  const handleCreatePrescription = async (payload: any): Promise<boolean> => {
    try {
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
    } catch (err: any) {
      throw err;
    }
  };

  // ── Create Commercial Dental Lab Order ──
  const handleCreateLabOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const toothNums = typeof newLabOrderData.toothNumbers === 'string'
        ? (newLabOrderData.toothNumbers as string).split(',').map(s => parseInt(s.trim(), 10)).filter(n => !isNaN(n))
        : [36];

      const res = await apiClient('/api/dental/lab-orders', {
        method: 'POST',
        body: JSON.stringify({
          branchId: selectedBranch,
          customerId: newLabOrderData.customerId || activeChartPatient.customerId || 'cust_default',
          patientName: newLabOrderData.patientName,
          patientPhone: newLabOrderData.patientPhone,
          toothNumbers: toothNums,
          itemType: newLabOrderData.itemType,
          shade: newLabOrderData.shade,
          labName: newLabOrderData.labName,
          cost: Number(newLabOrderData.cost),
          expectedDate: newLabOrderData.expectedDate,
          notes: newLabOrderData.notes
        })
      });

      if (res?.labOrder) {
        setLabOrders(prev => [res.labOrder, ...prev]);
        setIsAddLabOrderModalOpen(false);
      }
    } catch (err: any) {
      alert(`Could not create lab order: ${err.message}`);
    }
  };

  // ── Update Lab Order Status Stepper ──
  const handleUpdateLabOrderStatus = async (orderId: string, nextStatus: string) => {
    try {
      await apiClient(`/api/dental/lab-orders/${orderId}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status: nextStatus })
      });
      setLabOrders(prev =>
        prev.map(o => (o.id === orderId || (o as any)._id === orderId ? { ...o, status: nextStatus as any } : o))
      );
    } catch (err: any) {
      alert(`Could not update lab order status: ${err.message}`);
    }
  };

  // ── Invoice Multi-Select & Batch Delete State ──
  const [selectedInvoiceIds, setSelectedInvoiceIds] = useState<string[]>([]);
  const [isBatchDeleteInvoiceModalOpen, setIsBatchDeleteInvoiceModalOpen] = useState(false);
  const [isSubmittingBatchDeleteInvoice, setIsSubmittingBatchDeleteInvoice] = useState(false);

  const toggleSelectInvoice = (id: string) => {
    setSelectedInvoiceIds(prev =>
      prev.includes(id) ? prev.filter(item => item !== id) : [...prev, id]
    );
  };

  const isAllInvoicesSelected = allInvoices.length > 0 && allInvoices.every(inv => selectedInvoiceIds.includes(inv._id));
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
    if (!confirm(`Delete invoice ${inv.invoiceNumber} for ${inv.patientName}?`)) return;
    try {
      await apiClient(`/api/dental/invoices/${inv._id}`, { method: 'DELETE' });
      setAllInvoices(prev => prev.filter(i => i._id !== inv._id));
      setSelectedInvoiceIds(prev => prev.filter(id => id !== inv._id));
    } catch (err: any) {
      alert(`Could not delete invoice: ${err.message || 'Error'}`);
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
      setSelectedInvoiceIds([]);
      setIsBatchDeleteInvoiceModalOpen(false);
    } catch (err: any) {
      alert(`Could not delete invoices: ${err.message || 'Error'}`);
    } finally {
      setIsSubmittingBatchDeleteInvoice(false);
    }
  };

  // ── Lab Orders Multi-Select & Batch Delete State ──
  const [selectedLabOrderIds, setSelectedLabOrderIds] = useState<string[]>([]);
  const [isBatchDeleteLabModalOpen, setIsBatchDeleteLabModalOpen] = useState(false);
  const [isSubmittingBatchDeleteLab, setIsSubmittingBatchDeleteLab] = useState(false);

  const toggleSelectLabOrder = (id: string) => {
    setSelectedLabOrderIds(prev =>
      prev.includes(id) ? prev.filter(item => item !== id) : [...prev, id]
    );
  };

  const isAllLabOrdersSelected = labOrders.length > 0 && labOrders.every(order => selectedLabOrderIds.includes(order.id || (order as any)._id));
  const isSomeLabOrdersSelected = selectedLabOrderIds.length > 0 && !isAllLabOrdersSelected;

  const toggleSelectAllLabOrders = () => {
    const allIds = labOrders.map(order => (order.id || (order as any)._id)).filter(Boolean) as string[];
    if (isAllLabOrdersSelected) {
      setSelectedLabOrderIds(prev => prev.filter(id => !allIds.includes(id)));
    } else {
      setSelectedLabOrderIds(prev => Array.from(new Set([...prev, ...allIds])));
    }
  };

  const handleDeleteSingleLabOrder = async (order: DentalLabOrder) => {
    const orderId = order.id || (order as any)._id;
    if (!orderId) return;
    if (!confirm(`Delete lab order ${orderId} for ${order.patientName}?`)) return;
    try {
      await apiClient(`/api/dental/lab-orders/${orderId}`, { method: 'DELETE' });
      setLabOrders(prev => prev.filter(o => (o.id || (o as any)._id) !== orderId));
      setSelectedLabOrderIds(prev => prev.filter(id => id !== orderId));
    } catch (err: any) {
      alert(`Could not delete lab order: ${err.message || 'Error'}`);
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
      setSelectedLabOrderIds([]);
      setIsBatchDeleteLabModalOpen(false);
    } catch (err: any) {
      alert(`Could not delete lab orders: ${err.message || 'Error'}`);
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

  // Status Badge Pill for Live Queue (Observational Only)
  const getQueueStatusPill = (status: DentalAppointmentStatus, appt: DentalAppointment) => {
    switch (status) {
      case 'in_process':
        return (
          <span className="px-2.5 py-1 rounded-full text-[10.5px] font-bold bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800 flex items-center gap-1.5 animate-pulse">
            <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
            <span>In Chair ({appt.chairId.replace('_', ' ')})</span>
          </span>
        );
      case 'checked_in':
        return (
          <span className="px-2.5 py-1 rounded-full text-[10.5px] font-bold bg-sky-50 dark:bg-sky-950/60 text-sky-700 dark:text-sky-300 border border-sky-200 dark:border-sky-800 flex items-center gap-1.5">
            <span className="w-1.5 h-1.5 rounded-full bg-sky-500" />
            <span>Checked In (Lobby)</span>
          </span>
        );
      case 'completed':
        return (
          <span className="px-2.5 py-1 rounded-full text-[10.5px] font-bold bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 flex items-center gap-1.5">
            <CheckCircle2 className="w-3 h-3" />
            <span>Completed</span>
          </span>
        );
      case 'cancelled':
        return (
          <span className="px-2.5 py-1 rounded-full text-[10.5px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-500">
            Cancelled
          </span>
        );
      case 'requested':
        return (
          <span className="px-2.5 py-1 rounded-full text-[10.5px] font-bold bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800 flex items-center gap-1.5">
            <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
            <span>Slot Requested ({appt.preferredSlot || 'Any'})</span>
          </span>
        );
      case 'confirmed':
      case 'booked':
        return (
          <span className="px-2.5 py-1 rounded-full text-[10.5px] font-bold bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800 flex items-center gap-1.5">
            <span className="w-1.5 h-1.5 rounded-full bg-blue-500" />
            <span>{status === 'confirmed' ? 'Confirmed' : 'Booked'}</span>
          </span>
        );
      case 'pending':
      default:
        return (
          <span className="px-2.5 py-1 rounded-full text-[10.5px] font-bold bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800">
            Pending
          </span>
        );
    }
  };

  const currentBranchName = branches.find(b => b.id === selectedBranch)?.name || 'ABC Clinic Calicut';

  // When viewing Appointments, render the dedicated clean minimalist Split View (Appointments List + Month Calendar)
  if (activeSubTab === 'appointments') {
    return (
      <div className="flex-1 flex flex-col h-full overflow-hidden bg-slate-50/60 dark:bg-[#090d16] text-slate-900 dark:text-slate-100 font-sans">
        <AppointmentsSplitView
          appointments={allAppointments.length > 0 ? allAppointments : liveQueue}
          services={dentalServices}
          onRefresh={fetchDashboardData}
          onUpdateStatus={handleUpdateStatus}
          onSelectPatientChart={(patient) => {
            handleSelectChartPatient(patient);
            handleSetTab('odontogram');
          }}
          onNavigateToPrescriptions={(patient) => {
            handleSelectChartPatient(patient);
            handleSetTab('prescriptions');
          }}
          onOpenWhatsApp={handleOpenInAppChat}
          loading={loading}
          selectedBranch={selectedBranch}
          branches={branches}
          onBranchChange={setSelectedBranch}
        />
      </div>
    );
  }

  return (
    <div className="flex-1 flex flex-col h-full overflow-hidden bg-slate-50/60 dark:bg-[#090d16] text-slate-900 dark:text-slate-100 font-sans">
      {/* ── UNIFIED DENTAL CLINIC ACTION BAR (Sleek, contextual, zero duplicate tabs) ── */}
      <header className="px-4 sm:px-6 py-2.5 bg-white/95 dark:bg-[#0f172a]/95 border-b border-slate-200/80 dark:border-slate-800 flex items-center justify-between gap-3 shrink-0">
        {/* Left: Active Module Identity */}
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-xl bg-teal-50 dark:bg-teal-950/60 border border-teal-200/80 dark:border-teal-800/80 text-teal-600 dark:text-teal-400 flex items-center justify-center shrink-0 shadow-2xs">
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
          </div>
          <div className="min-w-0">
            <h1 className="font-bold text-sm tracking-tight text-slate-900 dark:text-white leading-tight truncate">
              {activeSubTab === 'dashboard' && 'Dashboard'}
              {activeSubTab === 'patients' && 'Patients'}
              {activeSubTab === 'services' && 'Services & Treatment Catalog'}
              {activeSubTab === 'odontogram' && 'Odontogram'}
              {activeSubTab === 'prescriptions' && 'Prescriptions'}
              {activeSubTab === 'pos' && 'Point of Sale'}
              {activeSubTab === 'invoices' && 'Invoices'}
              {activeSubTab === 'inventory' && 'Dental Inventory & Stock'}
              {activeSubTab === 'expenses' && 'Clinic Expenses & Outflows'}
              {activeSubTab === 'staff' && 'Staff & Attendance Timecards'}
              {activeSubTab === 'payroll' && 'Staff Payroll & Commissions'}
              {activeSubTab === 'forms' && 'Digital Consent Forms & Intake'}
              {activeSubTab === 'free_invoice' && 'Invoice Generator'}
              {activeSubTab === 'insurance' && 'Insurance Claims'}
              {activeSubTab === 'lab_tracker' && 'Lab Orders'}
            </h1>
          </div>
        </div>

        {/* Right: Branch Selector, Date, Refresh & Contextual Action CTA (Desktop/Tablet) */}
        <div className="hidden md:flex items-center gap-2">
          {/* Active Branch Indicator (Read-only badge; branch switching is centralized in Profile Avatar) */}
          <div className="text-xs font-semibold text-slate-700 dark:text-slate-300 px-2.5 py-1.5 rounded-xl bg-slate-100/90 dark:bg-slate-800/90 border border-slate-200/60 dark:border-slate-700/60 flex items-center gap-1.5 shadow-2xs">
            <Building className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
            <span className="hidden sm:inline font-bold">{currentBranchName}</span>
          </div>

          {/* Date Selector */}
          <div className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-700 dark:text-slate-300">
            <Calendar className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400 shrink-0" />
            <input
              type="date"
              value={selectedDate}
              onChange={e => setSelectedDate(e.target.value)}
              className="bg-transparent focus:outline-none font-mono text-xs text-slate-800 dark:text-slate-200 cursor-pointer"
            />
          </div>

          {/* Refresh Button */}
          <button
            type="button"
            onClick={fetchDashboardData}
            className="p-2 rounded-xl border border-slate-200 dark:border-slate-800 text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition cursor-pointer"
            title="Refresh Live Data"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>

          {activeSubTab === 'invoices' && (
            <button
              type="button"
              onClick={() => handleSetTab('free_invoice')}
              className="px-3 py-1.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-bold text-xs flex items-center gap-1.5 shadow-xs transition cursor-pointer shrink-0"
            >
              <Receipt className="w-4 h-4" />
              <span>Free Invoice Generator</span>
            </button>
          )}

          {activeSubTab === 'lab_tracker' && (
            <button
              type="button"
              onClick={() => setIsAddLabOrderModalOpen(true)}
              className="px-3 py-1.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-bold text-xs flex items-center gap-1.5 shadow-xs transition cursor-pointer shrink-0"
            >
              <Plus className="w-4 h-4" />
              <span>New Lab Order</span>
            </button>
          )}
        </div>
      </header>

      {/* ── MAIN BODY CONTENT ── */}
      <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-5">
        {/* ========================================================================= */}
        {/* TAB 1: DENTOBEES DASHBOARD COCKPIT */}
        {/* ========================================================================= */}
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



        {/* ========================================================================= */}
        {/* TAB 3: PATIENTS EMR DIRECTORY */}
        {/* ========================================================================= */}
        {activeSubTab === 'patients' && (
          <PatientDirectoryView
            patients={patients}
            loading={loading}
            onRefresh={fetchDashboardData}
            onSelectPatientChart={(p) => {
              handleSelectChartPatient({
                customerId: p.customerId,
                patientName: p.patientName,
                patientPhone: p.patientPhone
              });
              setActiveSubTab('odontogram');
            }}
            onNewPrescription={(p) => {
              handleSelectChartPatient({
                customerId: p.customerId,
                patientName: p.name,
                patientPhone: p.phone
              });
              setActiveSubTab('prescriptions');
            }}
            onBookAppointment={(p) => {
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
          />
        )}

        {/* ========================================================================= */}
        {/* TAB 4: INTERACTIVE FDI ODONTOGRAM */}
        {/* ========================================================================= */}
        {activeSubTab === 'odontogram' && (
          <FdiOdontogramInteractive
            records={toothRecords}
            onUpdateTooth={handleUpdateTooth}
            onAddToTreatmentTray={handleAddToTreatmentTray}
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

        {/* ========================================================================= */}
        {/* TAB 5: DENTAL E-PRESCRIPTIONS (Rx) */}
        {/* ========================================================================= */}
        {activeSubTab === 'prescriptions' && (
          <PrescriptionManagerView
            prescriptions={prescriptions}
            patients={patients}
            clinicName={tenant?.name || 'ABC Dental Clinic & Implant Centre'}
            loading={loading}
            onRefresh={fetchDashboardData}
            onCreatePrescription={handleCreatePrescription}
          />
        )}

        {/* ========================================================================= */}
        {/* TAB 4: INVOICES & BILLING LEDGER */}
        {/* ========================================================================= */}
        {activeSubTab === 'invoices' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="font-bold text-sm text-slate-900 dark:text-white">
                  Dental Clinical Invoicing & Ledger
                </h3>
                <p className="text-xs text-slate-400">
                  Treatment-to-billing ledger, partial payments, lab cost margins, and pending patient dues.
                </p>
              </div>

              <button
                type="button"
                onClick={() => setActiveSubTab('free_invoice')}
                className="px-3 py-1.5 rounded-xl bg-teal-600 text-white font-bold text-xs flex items-center gap-1.5 cursor-pointer shadow-xs"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>+ Create New Invoice</span>
              </button>
            </div>

            {/* Unbilled Treatments Tray Card (Zero-Revenue Leakage) */}
            {unbilledTreatments.length > 0 && (
              <div className="p-4 rounded-2xl bg-teal-50/70 dark:bg-teal-950/40 border border-teal-200 dark:border-teal-800 shadow-2xs space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="p-1.5 rounded-lg bg-teal-600 text-white shadow-2xs">
                      <Sparkles className="w-3.5 h-3.5" />
                    </span>
                    <div>
                      <h4 className="font-bold text-xs text-slate-900 dark:text-white flex items-center gap-2">
                        <span>Unbilled Clinical Procedures Tray</span>
                        <span className="px-2 py-0.2 rounded-full text-[10px] font-bold bg-teal-100 dark:bg-teal-900 text-teal-800 dark:text-teal-200">
                          {unbilledTreatments.length} Pending
                        </span>
                      </h4>
                      <p className="text-[10.5px] text-slate-500 dark:text-slate-400">
                        Procedures completed or charted on the Odontogram. Ready for zero-leakage invoicing.
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <div className="text-right">
                      <div className="text-[10px] text-slate-400 font-semibold uppercase">Tray Total</div>
                      <div className="text-sm font-mono font-black text-teal-700 dark:text-teal-300">
                        ₹{unbilledTreatments.reduce((sum, t) => sum + t.price, 0).toLocaleString('en-IN')}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleGenerateInvoiceFromTray()}
                      className="px-3 py-1.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-bold text-xs flex items-center gap-1.5 shadow-xs transition cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Convert All to Invoice</span>
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 pt-1">
                  {unbilledTreatments.map((item) => (
                    <div
                      key={item.id}
                      className="p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 flex flex-col justify-between space-y-2 shadow-2xs"
                    >
                      <div>
                        <div className="flex items-center justify-between text-xs font-bold text-slate-900 dark:text-white">
                          <span>{item.patientName}</span>
                          <span className="font-mono text-teal-600 font-bold">₹{item.price.toLocaleString('en-IN')}</span>
                        </div>
                        <div className="text-[11px] text-slate-600 dark:text-slate-300 mt-0.5">{item.description}</div>
                        {item.toothNumbers.length > 0 && (
                          <div className="text-[10px] font-mono text-slate-400 mt-0.5">
                            FDI Tooth #{item.toothNumbers.join(', #')}
                          </div>
                        )}
                      </div>

                      <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-slate-800">
                        <span className="text-[10px] text-slate-400">{item.doctorName}</span>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => saveUnbilledTreatments(unbilledTreatments.filter(t => t.id !== item.id))}
                            className="text-slate-400 hover:text-rose-500 text-[10px] p-1 cursor-pointer"
                            title="Discard"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleGenerateInvoiceFromTray(item.customerId)}
                            className="px-2 py-0.5 rounded-lg bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-300 hover:bg-teal-100 text-[10.5px] font-bold border border-teal-200 dark:border-teal-800 cursor-pointer"
                          >
                            Bill Patient
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Batch Selection Action Bar */}
            {selectedInvoiceIds.length > 0 && (
              <div className="p-3 bg-slate-900 dark:bg-slate-800 text-white rounded-2xl shadow-lg border border-slate-800 dark:border-slate-700 flex flex-wrap items-center justify-between gap-3 animate-in fade-in slide-in-from-top-1">
                <div className="flex items-center gap-3">
                  <span className="px-2.5 py-1 rounded-lg bg-teal-500/20 text-teal-300 font-bold text-xs">
                    {selectedInvoiceIds.length} Selected
                  </span>
                  <span className="text-xs text-slate-300 hidden sm:inline">
                    {selectedInvoiceIds.length} of {allInvoices.length} invoices selected
                  </span>
                  <button
                    type="button"
                    onClick={toggleSelectAllInvoices}
                    className="text-xs font-bold text-teal-400 hover:text-teal-300 underline cursor-pointer"
                  >
                    {isAllInvoicesSelected ? 'Deselect All' : `Select All (${allInvoices.length})`}
                  </button>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setSelectedInvoiceIds([])}
                    className="px-3 py-1.5 rounded-xl border border-slate-700 hover:bg-slate-800 text-xs text-slate-300 font-medium transition cursor-pointer"
                  >
                    Clear Selection
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsBatchDeleteInvoiceModalOpen(true)}
                    className="px-4 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold transition shadow-xs flex items-center gap-1.5 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Delete Selected ({selectedInvoiceIds.length})</span>
                  </button>
                </div>
              </div>
            )}

            {/* Invoices Table */}
            <div className="bg-white dark:bg-[#0f172a] rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-2xs overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="bg-slate-50 dark:bg-slate-900/80 text-[11px] font-bold text-slate-500 dark:text-slate-400 border-b border-slate-200/80 dark:border-slate-800">
                      <th className="py-3 pl-4 pr-1 w-10">
                        <input
                          type="checkbox"
                          checked={isAllInvoicesSelected}
                          ref={el => {
                            if (el) el.indeterminate = isSomeInvoicesSelected;
                          }}
                          onChange={toggleSelectAllInvoices}
                          className="w-4 h-4 rounded border-slate-300 dark:border-slate-600 text-teal-600 focus:ring-teal-500 cursor-pointer"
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
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-4 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {allInvoices.length === 0 ? (
                      <tr>
                        <td colSpan={10} className="py-8 text-center text-slate-400">
                          No invoices recorded yet.
                        </td>
                      </tr>
                    ) : (
                      allInvoices.map(inv => {
                        const isSelected = selectedInvoiceIds.includes(inv._id);
                        return (
                          <tr
                            key={inv._id}
                            className={`transition ${
                              isSelected
                                ? 'bg-teal-50/60 dark:bg-teal-950/30'
                                : 'hover:bg-slate-50/60 dark:hover:bg-slate-900/40'
                            }`}
                          >
                            <td className="py-3 pl-4 pr-1 w-10" onClick={e => e.stopPropagation()}>
                              <input
                                type="checkbox"
                                checked={isSelected}
                                onChange={() => toggleSelectInvoice(inv._id)}
                                className="w-4 h-4 rounded border-slate-300 dark:border-slate-600 text-teal-600 focus:ring-teal-500 cursor-pointer"
                              />
                            </td>
                            <td className="py-3 px-4 font-mono font-bold text-slate-900 dark:text-white">
                              {inv.invoiceNumber}
                            </td>
                            <td className="py-3 px-4">
                              <div className="font-semibold text-slate-900 dark:text-white">{inv.patientName}</div>
                              <div className="text-[10px] text-slate-400 font-mono">{inv.patientPhone}</div>
                            </td>
                            <td className="py-3 px-4 text-slate-600 dark:text-slate-400">{inv.doctorName}</td>
                            <td className="py-3 px-4">
                              <span className="font-medium text-slate-800 dark:text-slate-200">
                                {inv.lineItems?.[0]?.description || 'Consultation'}
                              </span>
                            </td>
                            <td className="py-3 px-4 text-right font-mono font-bold text-slate-900 dark:text-white">
                              ₹{inv.grandTotal.toLocaleString('en-IN')}
                            </td>
                            <td className="py-3 px-4 text-right font-mono text-emerald-600 dark:text-emerald-400 font-semibold">
                              ₹{inv.paidAmount.toLocaleString('en-IN')}
                            </td>
                            <td className="py-3 px-4 text-right font-mono font-bold text-rose-600 dark:text-rose-400">
                              ₹{inv.pendingDue.toLocaleString('en-IN')}
                            </td>
                            <td className="py-3 px-4">
                              <span
                                className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                  inv.status === 'paid'
                                    ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                    : inv.status === 'partial'
                                    ? 'bg-amber-50 text-amber-700 border border-amber-200'
                                    : 'bg-rose-50 text-rose-700 border border-rose-200'
                                }`}
                              >
                                {inv.status}
                              </span>
                            </td>
                            <td className="py-3 px-4 text-right">
                              <div className="flex items-center justify-end gap-1.5">
                                {inv.pendingDue > 0 && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setIsPaymentModalOpen(inv);
                                      setPaymentAmount(inv.pendingDue);
                                    }}
                                    className="px-2.5 py-1 rounded-lg bg-teal-600 hover:bg-teal-700 text-white font-bold text-[11px] cursor-pointer transition shadow-2xs"
                                  >
                                    Collect Due
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => handleDeleteSingleInvoice(inv)}
                                  className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition cursor-pointer"
                                  title="Delete Invoice"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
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

        {/* ========================================================================= */}
        {/* TAB: POINT OF SALE (POS) & CHECKOUT TERMINAL */}
        {/* ========================================================================= */}
        {activeSubTab === 'pos' && (
          <PointOfSaleView
            tenant={tenant}
            patients={patients}
            onInvoiceCreated={(newInvoice) => {
              setAllInvoices(prev => [newInvoice, ...prev]);
              setLatestTransactions(prev => [newInvoice, ...prev.slice(0, 4)]);
            }}
            onNavigateToInvoices={() => handleSetTab('invoices')}
          />
        )}

        {/* ========================================================================= */}
        {/* TAB 5: FREE IN-BROWSER ZERO-FRICTION INVOICE GENERATOR */}
        {/* ========================================================================= */}
        {activeSubTab === 'free_invoice' && (
          <FreeInvoiceGenerator />
        )}

        {/* ========================================================================= */}
        {/* TAB 6: INSURANCE CLAIMS (TPA) */}
        {/* ========================================================================= */}
        {activeSubTab === 'insurance' && (
          <InsuranceClaimTracker
            claims={insuranceClaims}
            onUpdateStatus={async (invoiceId, status, refNo) => {
              await apiClient(`/api/dental/insurance-claims/${invoiceId}/status`, {
                method: 'PATCH',
                body: JSON.stringify({ status, claimReferenceNumber: refNo })
              });
              fetchDashboardData();
            }}
            onRefresh={fetchDashboardData}
          />
        )}

        {/* ========================================================================= */}
        {/* TAB 9: DENTAL LAB TRACKER & VENDORS */}
        {/* ========================================================================= */}
        {activeSubTab === 'lab_tracker' && (
          <div className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="font-bold text-sm text-slate-900 dark:text-white flex items-center gap-2">
                  <Truck className="w-4 h-4 text-teal-600" />
                  <span>Dental Lab Orders & Prosthetics Logistics</span>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                    {labOrders.length} Orders
                  </span>
                </h3>
                <p className="text-xs text-slate-400">
                  Zirconia crowns, PFM, aligners, Vita shade verification, and lab vendor payables.
                </p>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={fetchDashboardData}
                  className="p-2 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#0f172a] text-slate-600 hover:text-slate-900 transition cursor-pointer"
                  title="Refresh Lab Orders"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
                </button>
                <button
                  type="button"
                  onClick={() => setIsAddLabOrderModalOpen(true)}
                  className="px-3 py-1.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-bold text-xs flex items-center gap-1.5 shadow-xs transition cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>+ New Lab Order</span>
                </button>
              </div>
            </div>

            {/* Dental Lab Partners Strip */}
            {vendors.length > 0 && (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                {vendors.map(ven => (
                  <div
                    key={ven.id}
                    className="p-3.5 rounded-2xl bg-white dark:bg-[#0f172a] border border-slate-200/80 dark:border-slate-800 shadow-2xs space-y-1.5"
                  >
                    <div className="flex items-center justify-between text-xs font-bold text-slate-900 dark:text-white">
                      <span className="truncate max-w-[170px]">{ven.name}</span>
                      <span className="text-[10px] text-amber-500 font-bold flex items-center gap-0.5">
                        <Star className="w-3 h-3 fill-amber-500" />
                        <span>{ven.rating}</span>
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      {ven.contactPerson} • {ven.city}
                    </div>
                    <div className="flex items-center justify-between pt-1 border-t border-slate-100 dark:border-slate-800 text-[10.5px]">
                      <span className="text-slate-400 font-mono">{ven.phone}</span>
                      <span className="font-mono font-bold text-rose-600 dark:text-rose-400">
                        Due: ₹{ven.outstandingPayables.toLocaleString('en-IN')}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Batch Selection Action Bar */}
            {selectedLabOrderIds.length > 0 && (
              <div className="p-3 bg-slate-900 dark:bg-slate-800 text-white rounded-2xl shadow-lg border border-slate-800 dark:border-slate-700 flex flex-wrap items-center justify-between gap-3 animate-in fade-in slide-in-from-top-1">
                <div className="flex items-center gap-3">
                  <span className="px-2.5 py-1 rounded-lg bg-teal-500/20 text-teal-300 font-bold text-xs">
                    {selectedLabOrderIds.length} Selected
                  </span>
                  <span className="text-xs text-slate-300 hidden sm:inline">
                    {selectedLabOrderIds.length} of {labOrders.length} lab orders selected
                  </span>
                  <button
                    type="button"
                    onClick={toggleSelectAllLabOrders}
                    className="text-xs font-bold text-teal-400 hover:text-teal-300 underline cursor-pointer"
                  >
                    {isAllLabOrdersSelected ? 'Deselect All' : `Select All (${labOrders.length})`}
                  </button>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setSelectedLabOrderIds([])}
                    className="px-3 py-1.5 rounded-xl border border-slate-700 hover:bg-slate-800 text-xs text-slate-300 font-medium transition cursor-pointer"
                  >
                    Clear Selection
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsBatchDeleteLabModalOpen(true)}
                    className="px-4 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold transition shadow-xs flex items-center gap-1.5 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Delete Selected ({selectedLabOrderIds.length})</span>
                  </button>
                </div>
              </div>
            )}

            {/* Orders Table */}
            <div className="bg-white dark:bg-[#0f172a] rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-2xs overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="bg-slate-50 dark:bg-slate-900/80 text-[11px] font-bold text-slate-500 dark:text-slate-400 border-b border-slate-200/80 dark:border-slate-800">
                      <th className="py-3 pl-4 pr-1 w-10">
                        <input
                          type="checkbox"
                          checked={isAllLabOrdersSelected}
                          ref={el => {
                            if (el) el.indeterminate = isSomeLabOrdersSelected;
                          }}
                          onChange={toggleSelectAllLabOrders}
                          className="w-4 h-4 rounded border-slate-300 dark:border-slate-600 text-teal-600 focus:ring-teal-500 cursor-pointer"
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
                      <th className="py-3 px-4 text-center">Status & Logistics Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {labOrders.length === 0 ? (
                      <tr>
                        <td colSpan={9} className="py-8 text-center text-slate-400">
                          No active lab orders found.
                        </td>
                      </tr>
                    ) : (
                      labOrders.map(order => {
                        const orderId = order.id || (order as any)._id;
                        const isSelected = !!orderId && selectedLabOrderIds.includes(orderId);
                        return (
                          <tr
                            key={orderId}
                            className={`transition ${
                              isSelected
                                ? 'bg-teal-50/60 dark:bg-teal-950/30'
                                : 'hover:bg-slate-50/60 dark:hover:bg-slate-900/40'
                            }`}
                          >
                            <td className="py-3 pl-4 pr-1 w-10" onClick={e => e.stopPropagation()}>
                              <input
                                type="checkbox"
                                disabled={!orderId}
                                checked={isSelected}
                                onChange={() => orderId && toggleSelectLabOrder(orderId)}
                                className="w-4 h-4 rounded border-slate-300 dark:border-slate-600 text-teal-600 focus:ring-teal-500 cursor-pointer"
                              />
                            </td>
                            <td className="py-3 px-4 font-mono font-bold text-slate-900 dark:text-white">
                              {orderId}
                            </td>
                            <td className="py-3 px-4 font-medium text-slate-800 dark:text-slate-200">
                              {order.patientName}
                            </td>
                            <td className="py-3 px-4 font-mono text-teal-600 font-bold">
                              #{order.toothNumbers.join(', #')}
                            </td>
                            <td className="py-3 px-4">
                              <span className="font-semibold text-slate-800 dark:text-slate-200">{order.itemType}</span>
                              <span className="ml-1.5 px-1.5 py-0.2 rounded text-[10px] font-bold bg-amber-50 text-amber-700 border border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-900">
                                Shade {order.shade}
                              </span>
                            </td>
                            <td className="py-3 px-4 text-slate-600 dark:text-slate-400">{order.labName}</td>
                            <td className="py-3 px-4 text-right font-mono font-bold text-slate-900 dark:text-white">
                              ₹{order.cost.toLocaleString('en-IN')}
                            </td>
                            <td className="py-3 px-4 font-mono text-slate-500">
                              {typeof order.expectedDate === 'string'
                                ? order.expectedDate.split('T')[0]
                                : new Date(order.expectedDate).toISOString().split('T')[0]}
                            </td>
                            <td className="py-3 px-4">
                              <div className="flex items-center justify-center gap-1.5">
                                {order.status === 'sent_to_lab' && (
                                  <>
                                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-50 text-blue-700 border border-blue-200">
                                      Sent to Lab
                                    </span>
                                    <button
                                      type="button"
                                      onClick={() => handleUpdateLabOrderStatus(orderId, 'in_fabrication')}
                                      className="px-2 py-0.5 rounded-md bg-amber-600 hover:bg-amber-700 text-white text-[10px] font-bold transition cursor-pointer"
                                    >
                                      Start Fab
                                    </button>
                                  </>
                                )}
                                {order.status === 'in_fabrication' && (
                                  <>
                                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 text-amber-700 border border-amber-200 animate-pulse">
                                      In Fabrication
                                    </span>
                                    <button
                                      type="button"
                                      onClick={() => handleUpdateLabOrderStatus(orderId, 'received_at_clinic')}
                                      className="px-2 py-0.5 rounded-md bg-teal-600 hover:bg-teal-700 text-white text-[10px] font-bold transition cursor-pointer flex items-center gap-1"
                                    >
                                      <PackageCheck className="w-3 h-3" />
                                      <span>Received</span>
                                    </button>
                                  </>
                                )}
                                {order.status === 'received_at_clinic' && (
                                  <>
                                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                                      Ready for Trial
                                    </span>
                                    <button
                                      type="button"
                                      onClick={() => handleUpdateLabOrderStatus(orderId, 'cemented_fitted')}
                                      className="px-2 py-0.5 rounded-md bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-[10px] font-bold transition cursor-pointer"
                                    >
                                      Fitted & Cemented
                                    </button>
                                  </>
                                )}
                                {order.status === 'cemented_fitted' && (
                                  <span className="px-2.5 py-0.5 rounded-full text-[10.5px] font-bold bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300 flex items-center gap-1">
                                    <CheckCircle2 className="w-3 h-3" />
                                    <span>Fitted to Patient</span>
                                  </span>
                                )}
                                <button
                                  type="button"
                                  onClick={() => handleDeleteSingleLabOrder(order)}
                                  className="p-1 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition cursor-pointer"
                                  title="Delete Lab Order"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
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

        {/* ========================================================================= */}
        {/* TAB 10: SERVICES & PROCEDURES CATALOG */}
        {/* ========================================================================= */}
        {activeSubTab === 'services' && (
          <DentalServicesView
            tenant={tenant}
            isDarkMode={isDarkMode}
            onServicesChanged={setDentalServices}
          />
        )}

        {/* ========================================================================= */}
        {/* TAB 11: DENTAL INVENTORY & CONSUMABLES */}
        {/* ========================================================================= */}
        {activeSubTab === 'inventory' && (
          <DentalInventoryView
            tenant={tenant}
            isDarkMode={isDarkMode}
          />
        )}

        {/* ========================================================================= */}
        {/* TAB 12: EXPENSES & CLINIC OVERHEADS */}
        {/* ========================================================================= */}
        {activeSubTab === 'expenses' && (
          <DentalExpensesView
            tenant={tenant}
            isDarkMode={isDarkMode}
          />
        )}

        {/* ========================================================================= */}
        {/* TAB 13: STAFF & ATTENDANCE ROSTER */}
        {/* ========================================================================= */}
        {activeSubTab === 'staff' && (
          <DentalStaffAttendanceView
            tenant={tenant}
            isDarkMode={isDarkMode}
          />
        )}

        {/* ========================================================================= */}
        {/* TAB 14: PAYROLL & DOCTOR COMMISSIONS */}
        {/* ========================================================================= */}
        {activeSubTab === 'payroll' && (
          <DentalPayrollView
            tenant={tenant}
            isDarkMode={isDarkMode}
          />
        )}

        {/* ========================================================================= */}
        {/* TAB 15: DIGITAL CONSENT FORMS & E-SIGNATURES */}
        {/* ========================================================================= */}
        {activeSubTab === 'forms' && (
          <DentalDigitalFormsView
            tenant={tenant}
            isDarkMode={isDarkMode}
          />
        )}
      </div>

      {/* ── MODAL 1: ADD APPOINTMENT MODAL ── */}
      {isAddApptModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-[#0f172a] rounded-2xl border border-slate-200 dark:border-slate-800 max-w-lg w-full p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <Stethoscope className="w-5 h-5 text-teal-600" />
                <h3 className="font-bold text-sm text-slate-900 dark:text-white">
                  Schedule Patient Consultation / Chair
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsAddApptModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 font-bold p-1 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateAppointment} className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">Patient Name</label>
                  <input
                    type="text"
                    required
                    value={newApptData.patientName}
                    onChange={e => setNewApptData({ ...newApptData, patientName: e.target.value })}
                    placeholder="Full Name"
                    className="w-full px-3 py-2 border border-slate-200 dark:border-slate-800 rounded-xl bg-transparent focus:outline-none focus:border-teal-500"
                  />
                </div>
                <div>
                  <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">Phone Number</label>
                  <input
                    type="text"
                    required
                    value={newApptData.patientPhone}
                    onChange={e => setNewApptData({ ...newApptData, patientPhone: e.target.value })}
                    placeholder="+91 Phone"
                    className="w-full px-3 py-2 border border-slate-200 dark:border-slate-800 rounded-xl bg-transparent focus:outline-none focus:border-teal-500 font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">Doctor</label>
                  <select
                    value={newApptData.doctorId}
                    onChange={e => {
                      const docName = e.target.value === 'doc_manoj' ? 'Dr. Manoj' :
                                      e.target.value === 'doc_priya' ? 'Dr. Priya' : 'Dr. Suresh';
                      setNewApptData({ ...newApptData, doctorId: e.target.value, doctorName: docName });
                    }}
                    className="w-full px-2.5 py-2 border border-slate-200 dark:border-slate-800 rounded-xl bg-transparent focus:outline-none focus:border-teal-500"
                  >
                    <option value="doc_manoj">Dr. Manoj (RCT)</option>
                    <option value="doc_priya">Dr. Priya (Implants)</option>
                    <option value="doc_suresh">Dr. Suresh (Aligners)</option>
                  </select>
                </div>

                <div>
                  <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">Operatory Chair</label>
                  <select
                    value={newApptData.chairId}
                    onChange={e => setNewApptData({ ...newApptData, chairId: e.target.value })}
                    className="w-full px-2.5 py-2 border border-slate-200 dark:border-slate-800 rounded-xl bg-transparent focus:outline-none focus:border-teal-500"
                  >
                    <option value="chair_1">Operatory 1 (Surgical)</option>
                    <option value="chair_2">Operatory 2 (Hygiene)</option>
                    <option value="chair_3">Operatory 3 (Pediatric)</option>
                  </select>
                </div>

                <div>
                  <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">Time Slot</label>
                  <input
                    type="time"
                    required
                    value={newApptData.time}
                    onChange={e => setNewApptData({ ...newApptData, time: e.target.value })}
                    className="w-full px-2.5 py-2 border border-slate-200 dark:border-slate-800 rounded-xl bg-transparent focus:outline-none focus:border-teal-500 font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">Treatment Reason</label>
                  <input
                    type="text"
                    required
                    value={newApptData.reasonForVisit}
                    onChange={e => setNewApptData({ ...newApptData, reasonForVisit: e.target.value })}
                    placeholder="e.g. Toothache, Scaling, RCT"
                    className="w-full px-3 py-2 border border-slate-200 dark:border-slate-800 rounded-xl bg-transparent focus:outline-none focus:border-teal-500"
                  />
                </div>

                <div>
                  <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">Tooth # (FDI)</label>
                  <input
                    type="text"
                    value={newApptData.toothNumber}
                    onChange={e => setNewApptData({ ...newApptData, toothNumber: e.target.value })}
                    placeholder="e.g. 16, 21, 36"
                    className="w-full px-3 py-2 border border-slate-200 dark:border-slate-800 rounded-xl bg-transparent focus:outline-none focus:border-teal-500 font-mono"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsAddApptModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-slate-500 hover:bg-slate-100 text-xs font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-bold text-xs shadow-xs"
                >
                  Confirm Chair Booking
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── MODAL 2: RECORD PAYMENT MODAL ── */}
      {isPaymentModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-[#0f172a] rounded-2xl border border-slate-200 dark:border-slate-800 max-w-sm w-full p-5 space-y-4 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <div>
                <h3 className="font-bold text-sm text-slate-900 dark:text-white">
                  Collect Payment: {isPaymentModalOpen.invoiceNumber}
                </h3>
                <p className="text-xs text-slate-400">Patient: {isPaymentModalOpen.patientName}</p>
              </div>
              <button
                type="button"
                onClick={() => setIsPaymentModalOpen(null)}
                className="text-slate-400 hover:text-slate-600 font-bold p-1 cursor-pointer"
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
                  className="w-full px-3 py-2 border border-slate-200 dark:border-slate-800 rounded-xl bg-transparent focus:outline-none focus:border-teal-500 font-mono text-base font-bold text-teal-600"
                />
                <span className="text-[10px] text-slate-400">
                  Total Pending: ₹{isPaymentModalOpen.pendingDue.toLocaleString('en-IN')}
                </span>
              </div>

              <div>
                <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">Payment Mode</label>
                <select
                  value={paymentMode}
                  onChange={e => setPaymentMode(e.target.value as any)}
                  className="w-full px-3 py-2 border border-slate-200 dark:border-slate-800 rounded-xl bg-transparent focus:outline-none focus:border-teal-500"
                >
                  <option value="upi">NPCI Dynamic UPI (GPay/PhonePe/Paytm)</option>
                  <option value="cash">Cash at Reception</option>
                  <option value="card">Card POS Terminal</option>
                  <option value="insurance">TPA / Corporate Insurance</option>
                </select>
              </div>

              {paymentMode === 'upi' && paymentAmount > 0 && (() => {
                const upiUri = generateUpiUri({
                  pa: 'clinic@okicici',
                  pn: tenant?.name || 'ABC Dental Clinic',
                  am: paymentAmount,
                  tn: `${isPaymentModalOpen.invoiceNumber} - ${isPaymentModalOpen.patientName}`
                });
                const qrMatrix = generateQrMatrix(upiUri);
                return (
                  <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 flex flex-col items-center gap-2">
                    <div className="w-32 h-32 bg-white p-2 rounded-xl shadow-xs border border-slate-200 flex items-center justify-center">
                      <svg viewBox={`0 0 ${qrMatrix.length} ${qrMatrix.length}`} className="w-full h-full">
                        {qrMatrix.map((row, r) =>
                          row.map((isDark, c) =>
                            isDark ? <rect key={`${r}-${c}`} x={c} y={r} width={1} height={1} fill="#111827" /> : null
                          )
                        )}
                      </svg>
                    </div>
                    <div className="text-center">
                      <div className="text-[10px] font-bold text-slate-800 dark:text-slate-200">
                        Scan with GPay / PhonePe / Paytm / BHIM
                      </div>
                      <div className="text-[9px] text-teal-600 font-mono font-semibold">
                        Dynamic UPI: ₹{paymentAmount.toLocaleString('en-IN')}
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
                  placeholder="e.g. UPI-984920481"
                  className="w-full px-3 py-2 border border-slate-200 dark:border-slate-800 rounded-xl bg-transparent focus:outline-none focus:border-teal-500 font-mono"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsPaymentModalOpen(null)}
                  className="px-3 py-1.5 rounded-xl text-slate-500 hover:bg-slate-100 text-xs font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-bold text-xs shadow-xs"
                >
                  Record Payment
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── MODAL 3: NEW LAB ORDER MODAL ── */}
      {isAddLabOrderModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white dark:bg-[#0f172a] rounded-2xl border border-slate-200 dark:border-slate-800 max-w-lg w-full p-6 space-y-4 shadow-2xl my-8">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <Truck className="w-5 h-5 text-teal-600" />
                <h3 className="font-bold text-sm text-slate-900 dark:text-white">
                  Send Work to Dental Lab Partner
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsAddLabOrderModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 font-bold p-1 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateLabOrder} className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">Patient</label>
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
                    className="w-full px-2.5 py-2 border border-slate-200 dark:border-slate-800 rounded-xl bg-transparent focus:outline-none focus:border-teal-500"
                  >
                    {patients.map(p => (
                      <option key={p.customerId} value={p.customerId}>
                        {p.name} ({p.phone})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">FDI Tooth #</label>
                  <input
                    type="text"
                    required
                    value={newLabOrderData.toothNumbers}
                    onChange={e => setNewLabOrderData({ ...newLabOrderData, toothNumbers: e.target.value })}
                    placeholder="e.g. 16, 21, 36"
                    className="w-full px-3 py-2 border border-slate-200 dark:border-slate-800 rounded-xl bg-transparent focus:outline-none focus:border-teal-500 font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">Prosthetic Type</label>
                  <select
                    value={newLabOrderData.itemType}
                    onChange={e => setNewLabOrderData({ ...newLabOrderData, itemType: e.target.value as any })}
                    className="w-full px-2.5 py-2 border border-slate-200 dark:border-slate-800 rounded-xl bg-transparent focus:outline-none focus:border-teal-500"
                  >
                    <option value="Zirconia Crown">Zirconia Crown (Monolithic / Layered)</option>
                    <option value="PFM Crown">PFM Crown (Porcelain Fused to Metal)</option>
                    <option value="Implant Abutment">Custom CAD-CAM Implant Abutment</option>
                    <option value="Clear Aligner Set">Clear Aligner Treatment Trays</option>
                    <option value="Complete Denture">BPS / Complete Acrylic Denture</option>
                  </select>
                </div>

                <div>
                  <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">Vita Shade Match</label>
                  <select
                    value={newLabOrderData.shade}
                    onChange={e => setNewLabOrderData({ ...newLabOrderData, shade: e.target.value as any })}
                    className="w-full px-2.5 py-2 border border-slate-200 dark:border-slate-800 rounded-xl bg-transparent focus:outline-none focus:border-teal-500"
                  >
                    <option value="A1">A1 (Light Natural)</option>
                    <option value="A2">A2 (Universal Natural)</option>
                    <option value="A3">A3 (Medium Natural)</option>
                    <option value="A3.5">A3.5 (Dark Natural)</option>
                    <option value="B1">B1 (Bright Youthful)</option>
                    <option value="B2">B2 (Warm Yellow)</option>
                    <option value="Bleach">Bleach Shade (Hollywood White)</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">Dental Lab Partner</label>
                  <select
                    value={newLabOrderData.labName}
                    onChange={e => setNewLabOrderData({ ...newLabOrderData, labName: e.target.value })}
                    className="w-full px-2.5 py-2 border border-slate-200 dark:border-slate-800 rounded-xl bg-transparent focus:outline-none focus:border-teal-500"
                  >
                    <option value="DentCare Dental Lab Pvt Ltd">DentCare Dental Lab Pvt Ltd (Kochi)</option>
                    <option value="Laxmi Dental Exports">Laxmi Dental Exports (Mumbai)</option>
                    <option value="Illusion Aligners & CAD-CAM">Illusion Aligners & CAD-CAM (Mumbai)</option>
                    <option value="DentalKart Supplies & Materials">DentalKart Supplies (Delhi)</option>
                  </select>
                </div>

                <div>
                  <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">Lab Cost (₹)</label>
                  <input
                    type="number"
                    required
                    value={newLabOrderData.cost}
                    onChange={e => setNewLabOrderData({ ...newLabOrderData, cost: parseFloat(e.target.value) || 0 })}
                    className="w-full px-3 py-2 border border-slate-200 dark:border-slate-800 rounded-xl bg-transparent focus:outline-none focus:border-teal-500 font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">Expected Delivery Date</label>
                <input
                  type="date"
                  required
                  value={newLabOrderData.expectedDate}
                  onChange={e => setNewLabOrderData({ ...newLabOrderData, expectedDate: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 dark:border-slate-800 rounded-xl bg-transparent focus:outline-none focus:border-teal-500 font-mono"
                />
              </div>

              <div>
                <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">Technician Notes</label>
                <textarea
                  rows={2}
                  value={newLabOrderData.notes}
                  onChange={e => setNewLabOrderData({ ...newLabOrderData, notes: e.target.value })}
                  placeholder="e.g. Lingual relief, high polish margins, contact tight distal"
                  className="w-full px-3 py-2 border border-slate-200 dark:border-slate-800 rounded-xl bg-transparent focus:outline-none focus:border-teal-500"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsAddLabOrderModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-slate-500 hover:bg-slate-100 text-xs font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-bold text-xs shadow-xs"
                >
                  Send Work to Lab
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Batch Delete Invoices Confirmation Modal */}
      {isBatchDeleteInvoiceModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in">
          <div className="bg-white dark:bg-[#0f172a] rounded-2xl max-w-md w-full border border-slate-200 dark:border-slate-800 shadow-2xl p-6 space-y-4">
            <div className="flex items-center gap-3">
              <div className="p-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400">
                <Trash2 className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-bold text-slate-900 dark:text-white text-base">
                  Delete {selectedInvoiceIds.length} Selected Invoices?
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Are you sure you want to permanently delete these dental invoices and ledger records? This action cannot be undone.
                </p>
              </div>
            </div>

            <div className="p-3 rounded-xl bg-rose-50/50 dark:bg-rose-950/20 border border-rose-100 dark:border-rose-900/50 text-xs text-rose-700 dark:text-rose-300">
              <p className="font-semibold">Selected Invoices: {selectedInvoiceIds.length}</p>
              <p className="text-[11px] text-rose-600/80 dark:text-rose-400/80 mt-0.5">
                Deleted invoices will be removed from clinic revenue calculations and accounting statements.
              </p>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={isSubmittingBatchDeleteInvoice}
                onClick={() => setIsBatchDeleteInvoiceModalOpen(false)}
                className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 font-semibold text-xs cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isSubmittingBatchDeleteInvoice}
                onClick={handleBatchDeleteInvoices}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white font-bold text-xs shadow-xs flex items-center gap-1.5 cursor-pointer"
              >
                {isSubmittingBatchDeleteInvoice ? (
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Trash2 className="w-3.5 h-3.5" />
                )}
                <span>{isSubmittingBatchDeleteInvoice ? 'Deleting...' : `Confirm Delete (${selectedInvoiceIds.length})`}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Batch Delete Lab Orders Confirmation Modal */}
      {isBatchDeleteLabModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in">
          <div className="bg-white dark:bg-[#0f172a] rounded-2xl max-w-md w-full border border-slate-200 dark:border-slate-800 shadow-2xl p-6 space-y-4">
            <div className="flex items-center gap-3">
              <div className="p-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400">
                <Trash2 className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-bold text-slate-900 dark:text-white text-base">
                  Delete {selectedLabOrderIds.length} Selected Lab Orders?
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Are you sure you want to permanently delete these commercial lab and prosthetics orders? This action cannot be undone.
                </p>
              </div>
            </div>

            <div className="p-3 rounded-xl bg-rose-50/50 dark:bg-rose-950/20 border border-rose-100 dark:border-rose-900/50 text-xs text-rose-700 dark:text-rose-300">
              <p className="font-semibold">Selected Lab Orders: {selectedLabOrderIds.length}</p>
              <p className="text-[11px] text-rose-600/80 dark:text-rose-400/80 mt-0.5">
                Deleted orders will be purged from fabrication tracking and technician dispatch logs.
              </p>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={isSubmittingBatchDeleteLab}
                onClick={() => setIsBatchDeleteLabModalOpen(false)}
                className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 font-semibold text-xs cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isSubmittingBatchDeleteLab}
                onClick={handleBatchDeleteLabOrders}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white font-bold text-xs shadow-xs flex items-center gap-1.5 cursor-pointer"
              >
                {isSubmittingBatchDeleteLab ? (
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Trash2 className="w-3.5 h-3.5" />
                )}
                <span>{isSubmittingBatchDeleteLab ? 'Deleting...' : `Confirm Delete (${selectedLabOrderIds.length})`}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default DentalHubView;
