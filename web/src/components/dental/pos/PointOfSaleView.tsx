'use client';

import React, { useState, useEffect, useMemo, useRef, useCallback, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import { TahoeAnchoredPopover } from '@/components/shared/TahoeAnchoredPopover';
import { MotionConfig, motion, AnimatePresence } from 'framer-motion';
import {
  CreditCard,
  CheckCircle2,
  Printer,
  Plus,
  Trash2,
  Search,
  ArrowRight,
  ArrowLeft,
  ShoppingBag,
  User,
  FileText,
  Send,
  Copy,
  RotateCcw,
  Check,
  Receipt,
  AlertCircle,
  Calendar,
  Link2,
  X,
  Truck,
  ChevronDown,
  Stethoscope,
  QrCode,
  Settings2
} from 'lucide-react';
import { Tenant } from '@/types';
import {
  DentalPatientEMR,
  DentalInvoice,
  DentalService,
  DentalStaff,
  DentalInvoiceInstallment,
  DentalInventoryItem,
  DentalTreatmentPlan,
  DentalAppointment,
  PosPrefillPayload
} from '@/types/dental';
import { generateUpiUri, generateQrMatrix } from '@/lib/qrCode';
import { apiClient } from '@/lib/api';
import { useBranch } from '@/context/BranchContext';
import {
  SHEET_SPRING,
  DENTAL_CHECKBOX_CLASS,
  printDentalDocument
} from '@/components/dental/shared/DentalMotionAndUI';
import { DentalSelect } from '@/components/dental/shared/DentalSelect';
import { DentalDatePicker } from '@/components/dental/shared/DentalDatePicker';
import { DentalSegmentedControl } from '@/components/dental/shared/DentalSegmentedControl';

interface PointOfSaleViewProps {
  tenant: Tenant | null;
  patients?: DentalPatientEMR[];
  services?: DentalService[];
  inventoryItems?: DentalInventoryItem[];
  existingInvoices?: DentalInvoice[];
  treatmentPlans?: DentalTreatmentPlan[];
  appointments?: DentalAppointment[];
  activePatient?: {
    customerId: string;
    patientName: string;
    patientPhone: string;
    doctorName?: string;
  } | null;
  onActivePatientChange?: (patient: {
    customerId: string;
    patientName: string;
    patientPhone: string;
    doctorName?: string;
  }) => void;
  prefill?: PosPrefillPayload | null;
  onClearPrefill?: () => void;
  branchId?: string;
  onInvoiceCreated?: (invoice: DentalInvoice) => void;
  onNavigateToInvoices?: () => void;
  onBookFollowUp?: (prefill: { patientName: string; patientPhone: string; doctorId?: string; doctorName?: string }) => void;
  onCreateLabOrder?: (payload: {
    customerId?: string;
    patientName: string;
    patientPhone: string;
    doctorName?: string;
    itemType?: string;
    toothNumbers?: number[];
  }) => void;
  hideHeader?: boolean;
}

interface CartItem {
  id: string;
  procedureCode: string;
  procedureName: string;
  toothNumbers: number[];
  unitPrice: number;
  quantity: number;
  discount: number;
  labCost: number;
  netAmount: number;
  inventoryItemId?: string;
}

let posIdSequence = 0;
function nextPosItemId(prefix: string): string {
  posIdSequence += 1;
  return `${prefix}-${posIdSequence}`;
}

export const PointOfSaleView: React.FC<PointOfSaleViewProps> = ({
  tenant,
  patients: propPatients = [],
  services: propServices = [],
  inventoryItems: propInventoryItems = [],
  existingInvoices = [],
  treatmentPlans: propTreatmentPlans = [],
  appointments: propAppointments = [],
  activePatient = null,
  onActivePatientChange,
  prefill = null,
  onClearPrefill,
  branchId: propBranchId,
  onInvoiceCreated,
  onNavigateToInvoices,
  onBookFollowUp,
  onCreateLabOrder,
  hideHeader = false
}) => {
  const { currentBranch, branches, selectedBranchId, updateBranch } = useBranch();
  const activeBranchId = propBranchId || selectedBranchId || currentBranch?.id || currentBranch?.branchId || '';
  const activeBranch = useMemo(
    () => branches.find(b => (b.id || b.branchId) === activeBranchId) || currentBranch || null,
    [branches, activeBranchId, currentBranch]
  );

  // Live Catalog, Staff, Inventory, Plans, Appointments & Patients
  const [fetchedPatients, setFetchedPatients] = useState<DentalPatientEMR[]>([]);
  const [fetchedServices, setFetchedServices] = useState<DentalService[]>([]);
  const [fetchedInventoryItems, setFetchedInventoryItems] = useState<DentalInventoryItem[]>([]);
  const [fetchedTreatmentPlans, setFetchedTreatmentPlans] = useState<DentalTreatmentPlan[]>([]);
  const [overrideTreatmentPlans, setOverrideTreatmentPlans] = useState<DentalTreatmentPlan[] | null>(null);
  const [fetchedAppointments, setFetchedAppointments] = useState<DentalAppointment[]>([]);
  const [doctors, setDoctors] = useState<DentalStaff[]>([]);
  const [loadingCatalog, setLoadingCatalog] = useState(false);

  const patients = propPatients.length > 0 ? propPatients : fetchedPatients;
  const services = propServices.length > 0 ? propServices : fetchedServices;
  const inventoryItems = propInventoryItems.length > 0 ? propInventoryItems : fetchedInventoryItems;
  const treatmentPlans =
    overrideTreatmentPlans ??
    (propTreatmentPlans.length > 0 ? propTreatmentPlans : fetchedTreatmentPlans);
  const appointments = propAppointments.length > 0 ? propAppointments : fetchedAppointments;

  const lastAutoFilledKeyRef = useRef<string>('');
  const posSearchBoxRef = useRef<HTMLDivElement>(null);

  // Patient & Doctor Selection (empty by default, no dummy patient)
  const [patientSearch, setPatientSearch] = useState('');
  const [selectedPatientId, setSelectedPatientId] = useState<string>('');
  const [patientName, setPatientName] = useState('');
  const [patientPhone, setPatientPhone] = useState('');
  const [doctorId, setDoctorId] = useState('');
  const [doctorName, setDoctorName] = useState('');

  // Mobile Segmented POS Step
  const [mobileStep, setMobileStep] = useState<'cart' | 'pay'>('cart');

  // Empty Cart by default
  const [cartItems, setCartItems] = useState<CartItem[]>([]);

  // Billing discounts & notes
  const [discountTotal, setDiscountTotal] = useState<number>(0);
  const [clinicalNotes, setClinicalNotes] = useState('');

  // Payment Method
  const [paymentMode, setPaymentMode] = useState<'upi_qr' | 'gateway' | 'card' | 'cash'>('upi_qr');
  const [upiVpaOverride, setUpiVpaOverride] = useState<string | null>(null);
  const defaultBranchVpa =
    activeBranch?.upiVpa ||
    (tenant as unknown as { upiVpa?: string; paymentGateways?: { upiDirect?: { vpa?: string } }; paymentConnectors?: { upiDirect?: { vpa?: string } } })?.upiVpa ||
    (tenant as unknown as { paymentGateways?: { upiDirect?: { vpa?: string } } })?.paymentGateways?.upiDirect?.vpa ||
    (tenant as unknown as { paymentConnectors?: { upiDirect?: { vpa?: string } } })?.paymentConnectors?.upiDirect?.vpa ||
    '';
  const upiVpa = upiVpaOverride ?? defaultBranchVpa;

  // Verification & Settlement State (no fake UTR prefill)
  const [transactionRef, setTransactionRef] = useState('');
  const [isVerified, setIsVerified] = useState(false);
  const [verifiedAt, setVerifiedAt] = useState<string | null>(null);
  const [collectNowAmount, setCollectNowAmount] = useState<number | null>(null);

  // Split Payment Tender State
  const [useSplitTender, setUseSplitTender] = useState(false);
  const [primaryTenderAmount, setPrimaryTenderAmount] = useState<number | null>(null);
  const [secondaryMode, setSecondaryMode] = useState<'upi' | 'cash' | 'card'>('cash');
  const [secondaryRef, setSecondaryRef] = useState('');

  // Clinic Legal / GST Header Override for A4 Receipt
  const isClient = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false
  );
  const [showLegalHeaderOverride, setShowLegalHeaderOverride] = useState(false);
  const [savingBranchDefaults, setSavingBranchDefaults] = useState(false);
  const [legalHeaderOverrides, setLegalHeaderOverrides] = useState<{
    name?: string;
    regNo?: string;
    gstin?: string;
    address?: string;
    phone?: string;
  }>({});

  // Cash Tender Calculator
  const [cashReceived, setCashReceived] = useState<number>(0);

  // EMI Installment Milestone Builder
  const [useInstallments, setUseInstallments] = useState(false);
  const [installments, setInstallments] = useState<Array<{
    title: string;
    amount: number;
    dueDate: string;
    status: 'pending' | 'paid' | 'overdue';
  }>>([]);

  // Payment Link & Capture State
  const [generatedPaymentLink, setGeneratedPaymentLink] = useState<string | null>(null);
  const [isGeneratingLink, setIsGeneratingLink] = useState(false);
  const [isCapturingDemo, setIsCapturingDemo] = useState(false);

  // Cross-Module Link State (Appointment, Treatment Plan, Insurance TPA)
  const [linkedAppointmentId, setLinkedAppointmentId] = useState<string>('');
  const [linkedTreatmentPlanId, setLinkedTreatmentPlanId] = useState<string>('');
  const [linkedTreatmentPlanItemIds, setLinkedTreatmentPlanItemIds] = useState<string[]>([]);
  const [useInsuranceClaim, setUseInsuranceClaim] = useState(false);
  const [tpaName, setTpaName] = useState('');
  const [policyNumber, setPolicyNumber] = useState('');
  const [claimAmount, setClaimAmount] = useState<number>(0);
  const [patientCoPay, setPatientCoPay] = useState<number>(0);
  const [claimStatus, setClaimStatus] = useState<'submitted' | 'pre_authorized'>('submitted');

  // Completed / Active Invoice & Notices
  const [createdInvoice, setCreatedInvoice] = useState<DentalInvoice | null>(null);
  const [isCollectionMode, setIsCollectionMode] = useState(false);
  const [balancePayAmount, setBalancePayAmount] = useState<number>(0);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSendingWhatsApp, setIsSendingWhatsApp] = useState(false);
  const [statusNotice, setStatusNotice] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [copyFeedback, setCopyFeedback] = useState<string | null>(null);

  // Category filter & minimal disclosure states
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [serviceSearch, setServiceSearch] = useState('');
  const [showAllRetailStock, setShowAllRetailStock] = useState(false);
  const [showPatientEditor, setShowPatientEditor] = useState(false);
  const [showCustomItemRow, setShowCustomItemRow] = useState(false);
  const [editingCartItemId, setEditingCartItemId] = useState<string | null>(null);
  const [toothDrafts, setToothDrafts] = useState<Record<string, string>>({});
  const [showNotesInput, setShowNotesInput] = useState(false);
  const [showRefInput, setShowRefInput] = useState(false);
  const [customProcedureName, setCustomProcedureName] = useState('');
  const [customProcedurePrice, setCustomProcedurePrice] = useState<number>(0);
  const [customToothNum, setCustomToothNum] = useState<string>('');

  const hasPropServices = propServices.length > 0;
  const hasPropInventory = propInventoryItems.length > 0;
  const hasPropPatients = propPatients.length > 0;
  const hasPropPlans = propTreatmentPlans.length > 0;
  const hasPropAppointments = propAppointments.length > 0;

  // Load live services, doctors, inventory, patients, plans & appointments
  useEffect(() => {
    let mounted = true;
    const loadPosDependencies = async () => {
      setLoadingCatalog(true);
      try {
        const qs = activeBranchId ? `?branchId=${encodeURIComponent(activeBranchId)}` : '';
        const [srvRes, staffRes, invRes, patRes, planRes, apptRes] = await Promise.all([
          !hasPropServices ? apiClient(`/api/dental/services${qs}`).catch(() => null) : Promise.resolve(null),
          apiClient(`/api/dental/staff${qs}`).catch(() => null),
          !hasPropInventory ? apiClient(`/api/dental/inventory${qs}`).catch(() => null) : Promise.resolve(null),
          !hasPropPatients ? apiClient(`/api/dental/patients${qs}`).catch(() => null) : Promise.resolve(null),
          !hasPropPlans ? apiClient(`/api/dental/treatment-plans${qs}`).catch(() => null) : Promise.resolve(null),
          !hasPropAppointments ? apiClient(`/api/dental/appointments${qs}`).catch(() => null) : Promise.resolve(null)
        ]);

        if (!mounted) return;

        if (srvRes?.services && Array.isArray(srvRes.services)) {
          setFetchedServices(srvRes.services.filter((s: DentalService) => s.isActive !== false));
        }

        if (staffRes?.staff && Array.isArray(staffRes.staff)) {
          const activeStaff: DentalStaff[] = staffRes.staff.filter(
            (s: DentalStaff) => s.accountStatus === 'Active'
          );
          const doctorList = activeStaff.filter((s) =>
            /doctor|dentist|surgeon|endodontist|orthodontist|prosthodontist|implant/i.test(
              `${s.roleName || ''} ${s.designation || ''} ${s.name || ''}`
            )
          );
          const listToUse = doctorList.length > 0 ? doctorList : activeStaff;
          setDoctors(listToUse);
          if (listToUse.length > 0) {
            setDoctorId(prev => prev || listToUse[0].staffId || listToUse[0].id);
            setDoctorName(prev => prev || listToUse[0].name);
          }
        }

        if (invRes?.items && Array.isArray(invRes.items)) {
          setFetchedInventoryItems(invRes.items);
        }

        if (patRes?.patients && Array.isArray(patRes.patients)) {
          setFetchedPatients(patRes.patients);
        }

        if (planRes?.plans && Array.isArray(planRes.plans)) {
          setFetchedTreatmentPlans(planRes.plans);
        }

        if (apptRes?.appointments && Array.isArray(apptRes.appointments)) {
          setFetchedAppointments(apptRes.appointments);
        }
      } finally {
        if (mounted) setLoadingCatalog(false);
      }
    };

    loadPosDependencies();
    return () => {
      mounted = false;
    };
  }, [activeBranchId, hasPropServices, hasPropInventory, hasPropPatients, hasPropPlans, hasPropAppointments]);

  // Auto-load unbilled Treatment Plan phases & active visit into POS cart for any matched customer
  const autoPopulateForCustomer = useCallback(
    async (target: { customerId?: string; name?: string; phone?: string; doctorName?: string }) => {
      const targetKey = target.customerId || target.phone || target.name || '';
      if (!targetKey) return;

      const normPhone = (target.phone || '').replace(/\D/g, '').slice(-10);
      const normName = (target.name || '').trim().toLowerCase();

      // Always merge fresh customer plans if customerId is available so newly added chart items appear immediately
      let candidatePlans = treatmentPlans;
      if (target.customerId) {
        try {
          const liveRes = await apiClient<{ plans?: DentalTreatmentPlan[] }>(
            `/api/dental/treatment-plans?customerId=${encodeURIComponent(target.customerId)}`
          );
          if (liveRes?.plans && Array.isArray(liveRes.plans)) {
            const otherPlans = treatmentPlans.filter(p => p.customerId !== target.customerId);
            candidatePlans = [...liveRes.plans, ...otherPlans];
            setOverrideTreatmentPlans(candidatePlans);
          }
        } catch {
          // Fallback cleanly to local plans cache
        }
      }

      const matchingPlans = candidatePlans.filter(p => {
        if (p.status === 'completed') return false;
        if (target.customerId && p.customerId === target.customerId) return true;
        const pPhone = (p.patientPhone || '').replace(/\D/g, '').slice(-10);
        if (normPhone.length >= 6 && pPhone && pPhone === normPhone) return true;
        if (normName && (p.patientName || '').trim().toLowerCase() === normName) return true;
        return false;
      });

      const unbilledPlanItems: Array<{
        plan: DentalTreatmentPlan;
        item: DentalTreatmentPlan['items'][number];
      }> = [];
      for (const plan of matchingPlans) {
        for (const item of plan.items || []) {
          if (item.phaseStatus !== 'completed' && !item.invoiceId) {
            unbilledPlanItems.push({ plan, item });
          }
        }
      }

      // Check unbilled non-cancelled appointment for this customer
      const matchingAppt = appointments.find(a => {
        if (a.invoiceId || a.status === 'cancelled' || a.status === 'no_show') return false;
        if (target.customerId && a.customerId === target.customerId) return true;
        const aPhone = (a.patientPhone || '').replace(/\D/g, '').slice(-10);
        if (normPhone.length >= 6 && aPhone && aPhone === normPhone) return true;
        if (normName && (a.patientName || '').trim().toLowerCase() === normName) return true;
        return false;
      });

      const nextCart: CartItem[] = unbilledPlanItems.map(({ item }, idx) => {
        const matchedSvc = services.find(
          s =>
            (item.procedureCode && s.code?.toLowerCase() === item.procedureCode.toLowerCase()) ||
            s.name.toLowerCase() === (item.description || '').toLowerCase()
        );
        const unitPrice = Number(item.unitPrice || matchedSvc?.price || 0);
        const discount = Number(item.discount || 0);
        const teeth =
          item.toothNumbers && item.toothNumbers.length > 0
            ? item.toothNumbers
            : item.toothNumber
            ? [item.toothNumber]
            : [];
        return {
          id: `plan-${item._id || item.id || idx}-${Date.now()}`,
          procedureCode: item.procedureCode || matchedSvc?.code || 'PLAN',
          procedureName: item.description,
          toothNumbers: teeth,
          unitPrice,
          quantity: 1,
          discount,
          labCost: matchedSvc?.costPrice || 0,
          netAmount: Math.max(0, unitPrice - discount)
        };
      });

      if (matchingAppt) {
        const apptReason = (matchingAppt.reasonForVisit || '').trim();
        const alreadyInPlan = nextCart.some(
          c =>
            apptReason &&
            (c.procedureName.toLowerCase().includes(apptReason.toLowerCase()) ||
              apptReason.toLowerCase().includes(c.procedureName.toLowerCase()))
        );
        if (!alreadyInPlan && apptReason) {
          const matchedSvc = services.find(
            s =>
              s.name.toLowerCase() === apptReason.toLowerCase() ||
              apptReason.toLowerCase().includes(s.name.toLowerCase()) ||
              s.name.toLowerCase().includes(apptReason.toLowerCase())
          );
          const unitPrice = matchedSvc?.price || 500;
          nextCart.push({
            id: `appt-${matchingAppt._id}-${Date.now()}`,
            procedureCode: matchedSvc?.code || 'VISIT',
            procedureName: matchedSvc?.name || apptReason,
            toothNumbers: matchingAppt.toothNumbers || [],
            unitPrice,
            quantity: 1,
            discount: 0,
            labCost: matchedSvc?.costPrice || 0,
            netAmount: unitPrice
          });
        }
        setLinkedAppointmentId(matchingAppt._id);
      } else {
        setLinkedAppointmentId('');
      }

      if (unbilledPlanItems.length > 0) {
        const primaryPlan = unbilledPlanItems[0].plan;
        setLinkedTreatmentPlanId(primaryPlan._id);
        setLinkedTreatmentPlanItemIds(
          unbilledPlanItems.map(x => x.item._id || x.item.id || '').filter(Boolean)
        );
      } else {
        setLinkedTreatmentPlanId('');
        setLinkedTreatmentPlanItemIds([]);
      }

      const preferredDocName =
        target.doctorName || unbilledPlanItems[0]?.plan.doctorName || matchingAppt?.doctorName;
      const preferredDocId =
        unbilledPlanItems[0]?.plan.doctorId || matchingAppt?.doctorId;
      if (preferredDocId) {
        setDoctorId(preferredDocId);
      }
      if (preferredDocName) {
        setDoctorName(preferredDocName);
        const docMatch = doctors.find(d => d.name.toLowerCase() === preferredDocName.toLowerCase());
        if (docMatch) setDoctorId(docMatch.staffId || docMatch.id);
      }

      if (nextCart.length > 0) {
        setCartItems(nextCart);
        setCreatedInvoice(null);
        setIsCollectionMode(false);
        setIsVerified(false);
        setStatusNotice({
          type: 'success',
          message: `Auto-loaded ${nextCart.length} unbilled ${nextCart.length === 1 ? 'procedure' : 'procedures'} for ${target.name || 'patient'}.`
        });
      }
    },
    [treatmentPlans, appointments, services, doctors]
  );

  const openExistingInvoiceForCollection = useCallback((inv: DentalInvoice) => {
    setCreatedInvoice(inv);
    setIsCollectionMode(true);
    setSelectedPatientId(inv.customerId || '');
    setPatientName(inv.patientName || '');
    setPatientPhone(inv.patientPhone || '');
    if (inv.doctorId) setDoctorId(inv.doctorId);
    if (inv.doctorName) setDoctorName(inv.doctorName);
    setGeneratedPaymentLink(inv.paymentLinkUrl || null);
    const nextUnpaidInst = inv.installments?.find(i => i.status !== 'paid');
    const suggestedAmt = nextUnpaidInst ? Math.min(inv.pendingDue, nextUnpaidInst.amount) : inv.pendingDue;
    setBalancePayAmount(suggestedAmt);
    setCollectNowAmount(suggestedAmt);
    setIsVerified(inv.status === 'paid');
    setCartItems(
      (inv.lineItems || []).map((li, idx) => ({
        id: `existing-${inv._id}-${idx}`,
        procedureCode: li.procedureCode,
        procedureName: li.description,
        toothNumbers: li.toothNumbers || [],
        unitPrice: li.unitPrice,
        quantity: li.quantity || 1,
        discount: li.discount || 0,
        labCost: li.labCost || 0,
        netAmount: li.netAmount,
        inventoryItemId: li.inventoryItemId
      }))
    );
    setDiscountTotal(inv.discountTotal || 0);
    setStatusNotice({
      type: 'success',
      message: `Loaded invoice ${inv.invoiceNumber} (₹${(inv.pendingDue || 0).toLocaleString('en-IN')} due). Ready to collect balance.`
    });
  }, []);

  // Consume external prefill from Appointments, FDI Treatment Plans, Patients, or Invoices Ledger
  useEffect(() => {
    if (!prefill) return;

    if (prefill.existingInvoiceId) {
      const targetId = prefill.existingInvoiceId;
      const match = existingInvoices.find(inv => inv._id === targetId);
      if (match) {
        const raf = window.requestAnimationFrame(() => {
          openExistingInvoiceForCollection(match);
          onClearPrefill?.();
        });
        return () => window.cancelAnimationFrame(raf);
      }
      apiClient<{ invoices?: DentalInvoice[] }>(`/api/dental/invoices?branchId=${encodeURIComponent(activeBranchId || 'all')}`)
        .then(res => {
          const found = res.invoices?.find(inv => inv._id === targetId);
          if (found) openExistingInvoiceForCollection(found);
        })
        .catch(() => {})
        .finally(() => onClearPrefill?.());
      return;
    }

    const raf = window.requestAnimationFrame(() => {
      setCreatedInvoice(null);
      setIsCollectionMode(false);
      setIsVerified(false);
      setGeneratedPaymentLink(null);
      if (prefill.customerId) setSelectedPatientId(prefill.customerId);
      if (prefill.patientName) setPatientName(prefill.patientName);
      if (prefill.patientPhone) setPatientPhone(prefill.patientPhone);
      if (prefill.doctorId) setDoctorId(prefill.doctorId);
      if (prefill.doctorName) setDoctorName(prefill.doctorName);
      setLinkedAppointmentId(prefill.appointmentId || '');
      setLinkedTreatmentPlanId(prefill.treatmentPlanId || '');
      setLinkedTreatmentPlanItemIds(prefill.treatmentPlanItemIds || []);
      if (prefill.notes) setClinicalNotes(prefill.notes);

      if (prefill.items && prefill.items.length > 0) {
        setCartItems(
          prefill.items.map(item => {
            const qty = Math.max(1, item.quantity || 1);
            const disc = Math.max(0, item.discount || 0);
            const matchedSvc = services.find(
              s =>
                (item.procedureCode && s.code?.toLowerCase() === item.procedureCode.toLowerCase()) ||
                s.name.toLowerCase() === item.procedureName.toLowerCase()
            );
            const resolvedPrice = item.unitPrice > 0 ? item.unitPrice : matchedSvc?.price || 0;
            const resolvedLab = item.labCost !== undefined ? item.labCost : matchedSvc?.costPrice || 0;
            return {
              id: nextPosItemId('prefill'),
              procedureCode: item.procedureCode || matchedSvc?.code || 'PROC',
              procedureName: item.procedureName,
              toothNumbers: item.toothNumbers || [],
              unitPrice: resolvedPrice,
              quantity: qty,
              discount: disc,
              labCost: resolvedLab,
              netAmount: Math.max(0, resolvedPrice * qty - disc),
              inventoryItemId: item.inventoryItemId
            };
          })
        );
        lastAutoFilledKeyRef.current =
          prefill.customerId || prefill.patientPhone || prefill.patientName || 'prefill';
        setStatusNotice({
          type: 'success',
          message: prefill.appointmentId
            ? `Visit prefilled for ${prefill.patientName || 'patient'}. Review cart and settle invoice.`
            : prefill.treatmentPlanId
            ? `Treatment plan phases loaded for ${prefill.patientName || 'patient'}.`
            : `Patient ${prefill.patientName || ''} loaded into POS.`
        });
      } else {
        const key = prefill.customerId || prefill.patientPhone || prefill.patientName || '';
        if (key) {
          lastAutoFilledKeyRef.current = key;
          autoPopulateForCustomer({
            customerId: prefill.customerId,
            name: prefill.patientName,
            phone: prefill.patientPhone,
            doctorName: prefill.doctorName
          });
        }
      }
      onClearPrefill?.();
    });
    return () => window.cancelAnimationFrame(raf);
  }, [prefill, activeBranchId, autoPopulateForCustomer, existingInvoices, onClearPrefill, openExistingInvoiceForCollection, services]);

  // Auto-populate POS when opening POS while a patient is already active in Dental Hub
  useEffect(() => {
    if (prefill) return;
    if (!activePatient?.patientName && !activePatient?.customerId) return;
    if (selectedPatientId || patientName.trim() || cartItems.length > 0) return;

    const activeKey =
      activePatient.customerId || activePatient.patientPhone || activePatient.patientName || '';
    if (!activeKey || lastAutoFilledKeyRef.current === '__cleared__' || lastAutoFilledKeyRef.current === activeKey) {
      return;
    }

    const raf = window.requestAnimationFrame(() => {
      lastAutoFilledKeyRef.current = activeKey;
      if (activePatient.customerId) setSelectedPatientId(activePatient.customerId);
      if (activePatient.patientName) setPatientName(activePatient.patientName);
      if (activePatient.patientPhone) setPatientPhone(activePatient.patientPhone);
      autoPopulateForCustomer({
        customerId: activePatient.customerId,
        name: activePatient.patientName,
        phone: activePatient.patientPhone,
        doctorName: activePatient.doctorName
      });
    });
    return () => window.cancelAnimationFrame(raf);
  }, [activePatient, prefill, selectedPatientId, patientName, cartItems.length, autoPopulateForCustomer]);

  // Auto-fill when typing an exact registered customer name or 10-digit phone directly in POS fields
  useEffect(() => {
    if (isCollectionMode || createdInvoice) return;
    const normTypedName = patientName.trim().toLowerCase();
    const normTypedPhone = patientPhone.replace(/\D/g, '').slice(-10);
    if (normTypedName.length < 3 && normTypedPhone.length < 10) return;

    const timer = setTimeout(() => {
      const matchedPat = patients.find(p => {
        const pPhone = (p.phone || '').replace(/\D/g, '').slice(-10);
        if (normTypedPhone.length === 10 && pPhone === normTypedPhone) return true;
        if (normTypedName.length >= 3 && (p.name || '').trim().toLowerCase() === normTypedName) return true;
        return false;
      });

      const matchedPlan = !matchedPat
        ? treatmentPlans.find(pl => {
            if (pl.status === 'completed') return false;
            const pPhone = (pl.patientPhone || '').replace(/\D/g, '').slice(-10);
            if (normTypedPhone.length === 10 && pPhone === normTypedPhone) return true;
            if (normTypedName.length >= 3 && (pl.patientName || '').trim().toLowerCase() === normTypedName) return true;
            return false;
          })
        : null;

      const resolvedId = matchedPat ? matchedPat.customerId || matchedPat._id : matchedPlan?.customerId || '';
      const resolvedName = matchedPat?.name || matchedPlan?.patientName || '';
      const resolvedPhone = matchedPat?.phone || matchedPlan?.patientPhone || '';
      if (!resolvedName && !resolvedId) return;

      const matchKey = resolvedId || resolvedPhone || resolvedName;
      if (lastAutoFilledKeyRef.current === matchKey || lastAutoFilledKeyRef.current === '__cleared__') return;

      lastAutoFilledKeyRef.current = matchKey;
      if (resolvedId && !selectedPatientId) setSelectedPatientId(resolvedId);
      if (resolvedName && !patientName.trim()) setPatientName(resolvedName);
      if (resolvedPhone && !patientPhone.trim()) setPatientPhone(resolvedPhone);
      if (resolvedId || resolvedName) {
        onActivePatientChange?.({
          customerId: resolvedId,
          patientName: resolvedName || patientName.trim(),
          patientPhone: resolvedPhone || patientPhone.trim()
        });
        autoPopulateForCustomer({
          customerId: resolvedId,
          name: resolvedName || patientName.trim(),
          phone: resolvedPhone || patientPhone.trim()
        });
      }
    }, 280);

    return () => clearTimeout(timer);
  }, [
    patientName,
    patientPhone,
    patients,
    treatmentPlans,
    selectedPatientId,
    isCollectionMode,
    createdInvoice,
    onActivePatientChange,
    autoPopulateForCustomer
  ]);

  // Calculations
  const subtotal = useMemo(() => {
    return cartItems.reduce((acc, item) => acc + item.netAmount, 0);
  }, [cartItems]);

  const grandTotal = useMemo(() => {
    if (createdInvoice && isCollectionMode) return createdInvoice.grandTotal;
    return Math.max(0, subtotal - (discountTotal || 0));
  }, [subtotal, discountTotal, createdInvoice, isCollectionMode]);

  const effectiveCollectAmount = useMemo(() => {
    if (createdInvoice && createdInvoice.pendingDue > 0) {
      return Math.min(createdInvoice.pendingDue, Math.max(0, balancePayAmount || createdInvoice.pendingDue));
    }
    if (collectNowAmount === null) return grandTotal;
    return Math.min(grandTotal, Math.max(0, collectNowAmount));
  }, [collectNowAmount, grandTotal, createdInvoice, balancePayAmount]);

  const primaryCollectAmount = useMemo(() => {
    if (!useSplitTender || createdInvoice) return effectiveCollectAmount;
    if (primaryTenderAmount === null) return Math.round(effectiveCollectAmount / 2);
    return Math.min(effectiveCollectAmount, Math.max(0, primaryTenderAmount));
  }, [useSplitTender, createdInvoice, primaryTenderAmount, effectiveCollectAmount]);

  const secondaryCollectAmount = useMemo(() => {
    if (!useSplitTender || createdInvoice) return 0;
    return Math.max(0, effectiveCollectAmount - primaryCollectAmount);
  }, [useSplitTender, createdInvoice, effectiveCollectAmount, primaryCollectAmount]);

  const cashTargetAmount = useMemo(() => {
    if (useSplitTender && !createdInvoice) {
      if (paymentMode === 'cash') return primaryCollectAmount;
      if (secondaryMode === 'cash') return secondaryCollectAmount;
      return 0;
    }
    return effectiveCollectAmount;
  }, [useSplitTender, createdInvoice, paymentMode, secondaryMode, primaryCollectAmount, secondaryCollectAmount, effectiveCollectAmount]);

  const changeDue = useMemo(() => {
    return Math.max(0, cashReceived - cashTargetAmount);
  }, [cashReceived, cashTargetAmount]);

  const patientPendingInvoices = useMemo(() => {
    const normPhone = patientPhone.replace(/\D/g, '').slice(-10);
    if (!selectedPatientId && normPhone.length < 6) return [];
    return existingInvoices.filter(inv => {
      if (inv.status === 'paid' || (inv.pendingDue || 0) <= 0) return false;
      if (selectedPatientId && inv.customerId === selectedPatientId) return true;
      if (normPhone.length >= 6 && (inv.patientPhone || '').replace(/\D/g, '').endsWith(normPhone)) return true;
      return false;
    });
  }, [existingInvoices, selectedPatientId, patientPhone]);

  const clinicTitle = activeBranch?.name || tenant?.name || 'Dental Clinic';
  const clinicHeaderName =
    legalHeaderOverrides.name ??
    (activeBranch?.legalEntityName || activeBranch?.name || tenant?.name || 'Dental Clinic');
  const clinicRegNo =
    legalHeaderOverrides.regNo ??
    (activeBranch?.clinicRegNumber || activeBranch?.stateLicenceNumber || '');
  const clinicGstin = legalHeaderOverrides.gstin ?? (activeBranch?.gstin || '');
  const clinicAddress =
    legalHeaderOverrides.address ??
    [activeBranch?.address, activeBranch?.city, activeBranch?.state, activeBranch?.pincode]
      .filter(Boolean)
      .join(', ');
  const clinicPhone = legalHeaderOverrides.phone ?? (activeBranch?.phone || '');

  const upiQrAmount = useMemo(() => {
    if (createdInvoice) return createdInvoice.pendingDue > 0 ? effectiveCollectAmount : 0;
    if (useSplitTender) {
      if (paymentMode === 'upi_qr') return primaryCollectAmount;
      if (secondaryMode === 'upi') return secondaryCollectAmount;
    }
    return effectiveCollectAmount || grandTotal;
  }, [createdInvoice, effectiveCollectAmount, useSplitTender, paymentMode, secondaryMode, primaryCollectAmount, secondaryCollectAmount, grandTotal]);

  const upiUri = useMemo(() => {
    if (!upiVpa.trim()) return '';
    return generateUpiUri({
      pa: upiVpa.trim(),
      pn: clinicHeaderName || clinicTitle,
      am: upiQrAmount || grandTotal,
      tn: createdInvoice
        ? `${createdInvoice.invoiceNumber} - ${createdInvoice.patientName}`
        : `POS-${(patientName || 'Patient').replace(/\s+/g, '')}`
    });
  }, [upiVpa, clinicHeaderName, clinicTitle, upiQrAmount, grandTotal, createdInvoice, patientName]);

  const printBalanceUpiUri = useMemo(() => {
    const due = createdInvoice ? createdInvoice.pendingDue : Math.max(0, grandTotal - effectiveCollectAmount);
    if (!upiVpa.trim() || due <= 0) return '';
    return generateUpiUri({
      pa: upiVpa.trim(),
      pn: clinicHeaderName || clinicTitle,
      am: due,
      tn: `${createdInvoice?.invoiceNumber || 'Invoice'} - ${createdInvoice?.patientName || patientName || 'Patient'}`
    });
  }, [upiVpa, createdInvoice, grandTotal, effectiveCollectAmount, clinicHeaderName, clinicTitle, patientName]);

  const printBalanceQrMatrix = useMemo(
    () => (printBalanceUpiUri ? generateQrMatrix(printBalanceUpiUri) : []),
    [printBalanceUpiUri]
  );

  const qrMatrix = useMemo(() => {
    return upiUri ? generateQrMatrix(upiUri) : [];
  }, [upiUri]);

  const filteredPatients = useMemo(() => {
    if (!patientSearch.trim()) return patients.slice(0, 6);
    const q = patientSearch.toLowerCase();
    return patients
      .filter(p => p.name.toLowerCase().includes(q) || p.phone.includes(q))
      .slice(0, 8);
  }, [patients, patientSearch]);

  const categories = useMemo(() => {
    const unique = Array.from(new Set(services.map(s => s.category).filter(Boolean)));
    if (inventoryItems.length > 0) {
      return ['All', ...unique, 'Products'];
    }
    return ['All', ...unique];
  }, [services, inventoryItems.length]);

  const visibleServices = useMemo(() => {
    if (selectedCategory === 'Products') return [];
    return services.filter(s => {
      const catMatch = selectedCategory === 'All' || s.category === selectedCategory;
      const searchMatch =
        !serviceSearch.trim() ||
        s.name.toLowerCase().includes(serviceSearch.toLowerCase()) ||
        (s.code || '').toLowerCase().includes(serviceSearch.toLowerCase());
      return catMatch && searchMatch;
    });
  }, [services, selectedCategory, serviceSearch]);

  const visibleProducts = useMemo(() => {
    if (selectedCategory !== 'Products') return [];
    const sellable = inventoryItems.filter(it => it.isSellable || (it.sellingPrice && it.sellingPrice > 0));
    const pool = showAllRetailStock || sellable.length === 0 ? inventoryItems : sellable;
    return pool.filter(it => {
      if (!serviceSearch.trim()) return true;
      const q = serviceSearch.toLowerCase();
      return it.name.toLowerCase().includes(q) || (it.sku || '').toLowerCase().includes(q);
    });
  }, [inventoryItems, selectedCategory, serviceSearch, showAllRetailStock]);

  const handleSelectPatient = (p: DentalPatientEMR) => {
    const custId = p.customerId || p._id;
    lastAutoFilledKeyRef.current = custId || p.phone || p.name;
    setSelectedPatientId(custId);
    setPatientName(p.name);
    setPatientPhone(p.phone);
    setPatientSearch('');
    setShowPatientEditor(false);
    setStatusNotice(null);
    onActivePatientChange?.({
      customerId: custId,
      patientName: p.name,
      patientPhone: p.phone
    });
    autoPopulateForCustomer({
      customerId: custId,
      name: p.name,
      phone: p.phone
    });
  };

  const parseToothInput = (raw: string): number[] => {
    return raw
      .split(',')
      .map(s => parseInt(s.trim(), 10))
      .filter(n => !isNaN(n) && n >= 11 && n <= 85);
  };

  const handleAddServiceItem = (srv: DentalService) => {
    const newItem: CartItem = {
      id: nextPosItemId('item'),
      procedureCode: srv.code || srv._id.slice(-6),
      procedureName: srv.name,
      toothNumbers: parseToothInput(customToothNum),
      unitPrice: srv.price,
      quantity: 1,
      discount: 0,
      labCost: srv.costPrice || 0,
      netAmount: srv.price
    };
    setCartItems(prev => [...prev, newItem]);
    setStatusNotice(null);
  };

  const handleAddProductItem = (prod: DentalInventoryItem) => {
    if ((prod.currentStock || 0) <= 0) {
      setStatusNotice({ type: 'error', message: `${prod.name} is currently out of stock.` });
      return;
    }
    const existing = cartItems.find(c => c.inventoryItemId === prod._id);
    if (existing) {
      handleUpdateItemQuantity(existing.id, existing.quantity + 1);
      return;
    }
    const unitPrice = prod.sellingPrice && prod.sellingPrice > 0 ? prod.sellingPrice : prod.costPerUnit || 0;
    const newItem: CartItem = {
      id: nextPosItemId('prod'),
      procedureCode: prod.sku || 'RETAIL',
      procedureName: prod.name,
      toothNumbers: [],
      unitPrice,
      quantity: 1,
      discount: 0,
      labCost: prod.costPerUnit || 0,
      netAmount: unitPrice,
      inventoryItemId: prod._id
    };
    setCartItems(prev => [...prev, newItem]);
    setStatusNotice(null);
  };

  const handleAddCustomProcedure = () => {
    if (!customProcedureName.trim() || customProcedurePrice <= 0) {
      setStatusNotice({ type: 'error', message: 'Enter a valid procedure name and fee greater than zero.' });
      return;
    }
    const newItem: CartItem = {
      id: nextPosItemId('custom'),
      procedureCode: 'CUSTOM',
      procedureName: customProcedureName.trim(),
      toothNumbers: parseToothInput(customToothNum),
      unitPrice: customProcedurePrice,
      quantity: 1,
      discount: 0,
      labCost: 0,
      netAmount: customProcedurePrice
    };
    setCartItems(prev => [...prev, newItem]);
    setCustomProcedureName('');
    setCustomProcedurePrice(0);
    setStatusNotice(null);
  };

  const handleRemoveCartItem = (id: string) => {
    setCartItems(prev => prev.filter(i => i.id !== id));
  };

  const handleUpdateItemQuantity = (id: string, nextQty: number) => {
    setCartItems(prev =>
      prev.map(item => {
        if (item.id !== id) return item;
        const safeQty = Math.max(1, Math.round(nextQty || 1));
        const gross = item.unitPrice * safeQty;
        const safeDisc = Math.min(gross, item.discount);
        return {
          ...item,
          quantity: safeQty,
          discount: safeDisc,
          netAmount: Math.max(0, gross - safeDisc)
        };
      })
    );
  };

  const handleUpdateItemPrice = (id: string, nextPrice: number) => {
    setCartItems(prev =>
      prev.map(item => {
        if (item.id !== id) return item;
        const safePrice = Math.max(0, Number(nextPrice) || 0);
        const gross = safePrice * item.quantity;
        const safeDisc = Math.min(gross, item.discount);
        return {
          ...item,
          unitPrice: safePrice,
          discount: safeDisc,
          netAmount: Math.max(0, gross - safeDisc)
        };
      })
    );
  };

  const handleUpdateItemTeeth = (id: string, rawTeeth: string) => {
    setToothDrafts(prev => ({ ...prev, [id]: rawTeeth }));
    const parsed = parseToothInput(rawTeeth);
    setCartItems(prev =>
      prev.map(item => (item.id === id ? { ...item, toothNumbers: parsed } : item))
    );
  };

  const handleUpdateItemLabCost = (id: string, labCost: number) => {
    setCartItems(prev =>
      prev.map(item => (item.id === id ? { ...item, labCost: Math.max(0, labCost || 0) } : item))
    );
  };

  const handleUpdateItemDiscount = (id: string, discount: number) => {
    setCartItems(prev =>
      prev.map(item => {
        if (item.id !== id) return item;
        const gross = item.unitPrice * item.quantity;
        const safeDiscount = Math.min(gross, Math.max(0, discount || 0));
        return {
          ...item,
          discount: safeDiscount,
          netAmount: Math.max(0, gross - safeDiscount)
        };
      })
    );
  };

  // EMI Installment Milestone Builders
  const handleGenerateInstallmentPreset = (count: number) => {
    if (grandTotal <= 0) {
      setStatusNotice({ type: 'error', message: 'Add procedures to the cart before building an EMI schedule.' });
      return;
    }
    const perPart = Math.floor(grandTotal / count);
    const remainder = grandTotal - perPart * count;
    const rows = Array.from({ length: count }).map((_, idx) => {
      const due = new Date();
      due.setMonth(due.getMonth() + idx);
      return {
        title: idx === 0 ? 'Milestone 1 - Down Payment' : `EMI Installment ${idx + 1}`,
        amount: idx === 0 ? perPart + remainder : perPart,
        dueDate: due.toISOString().split('T')[0],
        status: 'pending' as const
      };
    });
    setUseInstallments(true);
    setInstallments(rows);
    setCollectNowAmount(rows[0].amount);
  };

  const handleAddInstallmentRow = () => {
    const due = new Date();
    due.setMonth(due.getMonth() + installments.length);
    setInstallments(prev => [
      ...prev,
      {
        title: `EMI Installment ${prev.length + 1}`,
        amount: 0,
        dueDate: due.toISOString().split('T')[0],
        status: 'pending'
      }
    ]);
  };

  const handleUpdateInstallment = (
    idx: number,
    field: 'title' | 'amount' | 'dueDate' | 'status',
    value: string | number
  ) => {
    setInstallments(prev =>
      prev.map((row, i) => (i === idx ? { ...row, [field]: value } : row))
    );
  };

  const handleRemoveInstallment = (idx: number) => {
    setInstallments(prev => prev.filter((_, i) => i !== idx));
  };

  const buildInvoicePayload = (collectedAmount: number) => {
    const mappedMode: 'upi' | 'cash' | 'card' | 'emi' =
      paymentMode === 'upi_qr'
        ? 'upi'
        : paymentMode === 'gateway'
        ? useInstallments
          ? 'emi'
          : 'card'
        : paymentMode;

    const payments: Array<{ amount: number; mode: 'upi' | 'cash' | 'card' | 'emi'; transactionRef?: string }> = [];
    if (collectedAmount > 0) {
      if (useSplitTender) {
        const primaryAmt =
          primaryTenderAmount === null
            ? Math.round(collectedAmount / 2)
            : Math.min(collectedAmount, Math.max(0, primaryTenderAmount));
        const secondaryAmt = Math.max(0, collectedAmount - primaryAmt);
        if (primaryAmt > 0) {
          payments.push({
            amount: primaryAmt,
            mode: mappedMode,
            transactionRef: transactionRef.trim() || undefined
          });
        }
        if (secondaryAmt > 0) {
          payments.push({
            amount: secondaryAmt,
            mode: secondaryMode,
            transactionRef: secondaryRef.trim() || undefined
          });
        }
      } else {
        payments.push({
          amount: collectedAmount,
          mode: mappedMode,
          transactionRef: transactionRef.trim() || undefined
        });
      }
    }

    const mappedInstallments: DentalInvoiceInstallment[] | undefined =
      useInstallments && installments.length > 0
        ? installments.map((inst, idx) => ({
            title: inst.title || `Installment ${idx + 1}`,
            amount: Number(inst.amount) || 0,
            dueDate: inst.dueDate,
            status: idx === 0 && collectedAmount >= inst.amount && inst.amount > 0 ? 'paid' : inst.status,
            paidAt: idx === 0 && collectedAmount >= inst.amount && inst.amount > 0 ? new Date().toISOString() : undefined,
            transactionRef:
              idx === 0 && collectedAmount >= inst.amount && transactionRef.trim()
                ? transactionRef.trim()
                : undefined
          }))
        : undefined;

    const insurancePayload =
      useInsuranceClaim && tpaName.trim() && policyNumber.trim()
        ? {
            tpaName: tpaName.trim(),
            policyNumber: policyNumber.trim(),
            claimAmount: Math.max(0, Number(claimAmount || grandTotal)),
            patientCoPay: Math.max(0, Number(patientCoPay || 0)),
            status: claimStatus
          }
        : undefined;

    return {
      branchId: activeBranchId || undefined,
      customerId: selectedPatientId || undefined,
      patientName: patientName.trim(),
      patientPhone: patientPhone.trim(),
      doctorId: doctorId || doctors[0]?.staffId || doctors[0]?.id || undefined,
      doctorName: doctorName || doctors[0]?.name || 'Attending Dentist',
      appointmentId: linkedAppointmentId || undefined,
      treatmentPlanId: linkedTreatmentPlanId || undefined,
      treatmentPlanItemIds: linkedTreatmentPlanItemIds.length > 0 ? linkedTreatmentPlanItemIds : undefined,
      lineItems: cartItems.map(c => ({
        procedureCode: c.procedureCode,
        description: c.procedureName,
        toothNumbers: c.toothNumbers,
        unitPrice: c.unitPrice,
        quantity: c.quantity,
        discount: c.discount,
        labCost: c.labCost || 0,
        netAmount: c.netAmount,
        ...(c.inventoryItemId ? { inventoryItemId: c.inventoryItemId } : {})
      })),
      discountTotal,
      payments,
      installments: mappedInstallments,
      insuranceClaim: insurancePayload,
      notes: clinicalNotes.trim() || undefined
    };
  };

  // Collect balance payment on an existing partial/pending invoice
  const handleCollectExistingBalance = async () => {
    if (!createdInvoice || createdInvoice.pendingDue <= 0) return;
    const payAmt = Math.min(createdInvoice.pendingDue, Math.max(0, Number(balancePayAmount || createdInvoice.pendingDue)));
    if (payAmt <= 0) {
      setStatusNotice({ type: 'error', message: 'Enter a collection amount greater than zero.' });
      return;
    }

    setIsSubmitting(true);
    setStatusNotice(null);
    const mappedMode =
      paymentMode === 'upi_qr'
        ? 'upi'
        : paymentMode === 'gateway'
        ? 'card'
        : paymentMode;

    try {
      const data = await apiClient<{ invoice: DentalInvoice }>(
        `/api/dental/invoices/${createdInvoice._id}/payment`,
        {
          method: 'POST',
          body: JSON.stringify({
            amount: payAmt,
            mode: mappedMode,
            transactionRef: transactionRef.trim() || undefined
          })
        }
      );
      const updated = data.invoice;
      setCreatedInvoice(updated);
      setBalancePayAmount(updated.pendingDue || 0);
      setIsVerified(updated.status === 'paid' || updated.paidAmount > 0);
      setVerifiedAt(new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }));
      setStatusNotice({
        type: 'success',
        message: `Collected ₹${payAmt.toLocaleString('en-IN')} against ${updated.invoiceNumber}${updated.pendingDue > 0 ? ` (₹${updated.pendingDue.toLocaleString('en-IN')} remaining)` : ', settled in full'}`
      });
      onInvoiceCreated?.(updated);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Unable to record balance payment.';
      setStatusNotice({ type: 'error', message });
    } finally {
      setIsSubmitting(false);
    }
  };

  // Persist invoice and settle
  const handleVerifyAndSettle = async () => {
    if (!patientName.trim() || !patientPhone.trim()) {
      setStatusNotice({ type: 'error', message: 'Please select or enter a patient name and WhatsApp phone number.' });
      return;
    }

    if (cartItems.length === 0) {
      setStatusNotice({ type: 'error', message: 'Cart is empty. Add at least one procedure before checkout.' });
      return;
    }

    setIsSubmitting(true);
    setStatusNotice(null);

    try {
      const payload = buildInvoicePayload(effectiveCollectAmount);
      const data = await apiClient<{ invoice: DentalInvoice }>('/api/dental/invoices', {
        method: 'POST',
        body: JSON.stringify(payload)
      });

      const saved = data.invoice;
      setCreatedInvoice(saved);
      if (saved.paymentLinkUrl) {
        setGeneratedPaymentLink(saved.paymentLinkUrl);
      }
      setIsVerified(saved.status === 'paid' || saved.paidAmount > 0);
      setVerifiedAt(new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }));
      setMobileStep('pay');
      setStatusNotice({
        type: 'success',
        message: `Invoice ${saved.invoiceNumber} saved to database (${saved.status === 'paid' ? 'Paid in full' : `Collected ₹${saved.paidAmount.toLocaleString('en-IN')}`}).`
      });
      onInvoiceCreated?.(saved);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Unable to save invoice. Please check connection and retry.';
      setStatusNotice({ type: 'error', message });
    } finally {
      setIsSubmitting(false);
    }
  };

  // Generate Payment Link via backend
  const handleGeneratePaymentLink = async () => {
    if (!createdInvoice && (!patientName.trim() || !patientPhone.trim() || cartItems.length === 0)) {
      setStatusNotice({ type: 'error', message: 'Select a patient and add procedures before generating a payment link.' });
      return;
    }

    setIsGeneratingLink(true);
    setStatusNotice(null);

    try {
      let targetInvoice = createdInvoice;
      if (!targetInvoice) {
        const createRes = await apiClient<{ invoice: DentalInvoice }>('/api/dental/invoices', {
          method: 'POST',
          body: JSON.stringify(buildInvoicePayload(0))
        });
        targetInvoice = createRes.invoice;
        setCreatedInvoice(targetInvoice);
        onInvoiceCreated?.(targetInvoice);
      }

      const linkRes = await apiClient<{
        paymentLinkUrl?: string;
        shortUrl?: string;
        url?: string;
        invoice?: DentalInvoice;
      }>(`/api/dental/invoices/${targetInvoice._id}/payment-link`, {
        method: 'POST',
        body: JSON.stringify({
          amount: targetInvoice.pendingDue || grandTotal,
          upiVpa: upiVpa.trim() || undefined
        })
      });

      const url = linkRes.paymentLinkUrl || linkRes.shortUrl || linkRes.url || linkRes.invoice?.paymentLinkUrl || null;
      if (linkRes.invoice) {
        setCreatedInvoice(linkRes.invoice);
      }
      if (url) {
        setGeneratedPaymentLink(url);
        setStatusNotice({ type: 'success', message: `Payment link generated for ${targetInvoice.invoiceNumber}.` });
      } else {
        setStatusNotice({ type: 'error', message: 'Payment link endpoint responded without a URL.' });
      }
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Could not generate payment link.';
      setStatusNotice({ type: 'error', message });
    } finally {
      setIsGeneratingLink(false);
    }
  };

  // Simulate / Confirm Capture via backend
  const handleDemoCapture = async () => {
    if (!createdInvoice) {
      setStatusNotice({ type: 'error', message: 'Create or generate a payment link for the invoice first.' });
      return;
    }

    setIsCapturingDemo(true);
    setStatusNotice(null);

    try {
      const res = await apiClient<{ invoice?: DentalInvoice; message?: string }>(
        `/api/dental/invoices/${createdInvoice._id}/demo-capture`,
        {
          method: 'POST',
          body: JSON.stringify({
            amount: createdInvoice.pendingDue || grandTotal,
            mode: paymentMode === 'upi_qr' ? 'upi' : paymentMode === 'gateway' ? 'card' : paymentMode,
            transactionRef: transactionRef.trim() || undefined
          })
        }
      );

      if (res.invoice) {
        setCreatedInvoice(res.invoice);
        onInvoiceCreated?.(res.invoice);
      }
      setIsVerified(true);
      setVerifiedAt(new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }));
      setStatusNotice({
        type: 'success',
        message: res.message || `Payment captured and ${createdInvoice.invoiceNumber} marked settled.`
      });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Could not confirm payment capture.';
      setStatusNotice({ type: 'error', message });
    } finally {
      setIsCapturingDemo(false);
    }
  };

  // 1-Click WhatsApp Invoice Dispatch via apiClient
  const handleSendWhatsAppInvoice = async () => {
    if (!createdInvoice) return;
    setIsSendingWhatsApp(true);
    setStatusNotice(null);

    try {
      const res = await apiClient<{ invoiceNumber?: string; pdfUrl?: string }>(
        `/api/dental/invoices/${createdInvoice._id}/send-whatsapp`,
        { method: 'POST' }
      );
      setStatusNotice({
        type: 'success',
        message: `Invoice ${res.invoiceNumber || createdInvoice.invoiceNumber} dispatched to ${createdInvoice.patientPhone} on WhatsApp.`
      });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Failed to send invoice over WhatsApp.';
      setStatusNotice({ type: 'error', message });
    } finally {
      setIsSendingWhatsApp(false);
    }
  };

  const handleCopyLink = (text: string, label: string) => {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(text);
    }
    setCopyFeedback(label);
    setTimeout(() => setCopyFeedback(null), 2000);
  };

  const handleResetForNewSale = () => {
    lastAutoFilledKeyRef.current = '__cleared__';
    onClearPrefill?.();
    setShowPatientEditor(false);
    setEditingCartItemId(null);
    setShowCustomItemRow(false);
    setShowNotesInput(false);
    setShowRefInput(false);
    setIsVerified(false);
    setCreatedInvoice(null);
    setIsCollectionMode(false);
    setBalancePayAmount(0);
    setVerifiedAt(null);
    setGeneratedPaymentLink(null);
    setStatusNotice(null);
    setMobileStep('cart');
    setTransactionRef('');
    setUseSplitTender(false);
    setPrimaryTenderAmount(null);
    setSecondaryMode('cash');
    setSecondaryRef('');
    setToothDrafts({});
    setSelectedPatientId('');
    setPatientName('');
    setPatientPhone('');
    setLinkedAppointmentId('');
    setLinkedTreatmentPlanId('');
    setLinkedTreatmentPlanItemIds([]);
    setUseInsuranceClaim(false);
    setTpaName('');
    setPolicyNumber('');
    setClaimAmount(0);
    setPatientCoPay(0);
    setClinicalNotes('');
    setDiscountTotal(0);
    setCashReceived(0);
    setCollectNowAmount(null);
    setUseInstallments(false);
    setInstallments([]);
    setCartItems([]);
  };

  const renderPatientSection = () => {
    const hasSelectedPatient = Boolean(patientName.trim()) && !showPatientEditor;

    return (
      <div className="p-3.5 rounded-2xl bg-white dark:bg-[#1C1C22] border border-slate-200/80 dark:border-white/10 shadow-2xs space-y-2.5">
        {hasSelectedPatient ? (
          <div className="flex flex-col @[460px]:flex-row @[460px]:items-center justify-between gap-2.5 text-xs">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-7 h-7 rounded-lg bg-teal-50 dark:bg-teal-500/10 text-teal-700 dark:text-teal-300 flex items-center justify-center shrink-0">
                <User className="w-3.5 h-3.5" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="font-semibold text-slate-900 dark:text-white truncate">
                    {patientName}
                  </span>
                  {patientPhone && (
                    <span className="text-[11px] text-slate-500 dark:text-zinc-400 tabular-nums shrink-0">
                      {patientPhone}
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-2.5 text-[11px]">
                  {linkedTreatmentPlanId && (
                    <span className="text-teal-600 dark:text-teal-400 font-medium">
                      Treatment Plan Linked
                    </span>
                  )}
                  {linkedAppointmentId && (
                    <span className="text-teal-600 dark:text-teal-400 font-medium">
                      Visit Linked
                    </span>
                  )}
                  {!isCollectionMode && (
                    <button
                      type="button"
                      onClick={() => setShowPatientEditor(true)}
                      className="text-slate-500 hover:text-slate-800 dark:text-zinc-400 dark:hover:text-white font-medium cursor-pointer"
                    >
                      Change / Edit
                    </button>
                  )}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <span className="text-[11px] text-slate-400 dark:text-zinc-500">Doctor</span>
              {doctors.length > 0 ? (
                <DentalSelect
                  value={doctorId}
                  onChange={val => {
                    setDoctorId(val);
                    const doc = doctors.find(d => (d.staffId || d.id) === val);
                    if (doc) setDoctorName(doc.name);
                  }}
                  ariaLabel="Treating doctor"
                  searchable={doctors.length > 5}
                  searchPlaceholder="Search doctor"
                  size="sm"
                  align="right"
                  triggerClassName="max-w-[180px] bg-slate-50 dark:bg-[#121216] border-slate-200/90 dark:border-white/12"
                  options={doctors.map(doc => ({
                    value: doc.staffId || doc.id,
                    label: doc.name,
                    sublabel: doc.designation || doc.roleName || undefined
                  }))}
                />
              ) : (
                <input
                  type="text"
                  value={doctorName}
                  onChange={e => setDoctorName(e.target.value)}
                  placeholder="Doctor name"
                  className="w-36 px-2.5 py-1.5 rounded-xl border border-slate-200/90 dark:border-white/12 bg-slate-50 dark:bg-[#121216] text-slate-900 dark:text-white text-xs font-medium focus:outline-none"
                />
              )}
            </div>
          </div>
        ) : (
          <div className="space-y-2.5">
            <div className="flex items-center justify-between text-xs font-semibold text-slate-700 dark:text-zinc-200">
              <span className="flex items-center gap-1.5">
                <User className="w-3.5 h-3.5 text-slate-500 dark:text-zinc-400" />
                <span>Patient & Doctor</span>
              </span>
              {patientName.trim() && (
                <button
                  type="button"
                  onClick={() => setShowPatientEditor(false)}
                  className="text-[11px] text-teal-600 dark:text-teal-400 font-medium cursor-pointer"
                >
                  Done
                </button>
              )}
            </div>

            {/* Patient Autocomplete Search */}
            <div className="relative min-w-0">
              <div
                ref={posSearchBoxRef}
                className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-50 dark:bg-[#121216] border border-slate-200/90 dark:border-white/12 text-xs"
              >
                <Search className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                <input
                  type="text"
                  placeholder="Search patient by name or phone..."
                  value={patientSearch}
                  onChange={e => setPatientSearch(e.target.value)}
                  className="bg-transparent flex-1 min-w-0 focus:outline-none text-slate-900 dark:text-zinc-100 placeholder:text-slate-400 dark:placeholder:text-zinc-500"
                />
              </div>

              <TahoeAnchoredPopover
                open={patientSearch.trim().length > 0}
                onClose={() => setPatientSearch('')}
                anchorEl={posSearchBoxRef.current}
                preferredPlacement="bottom-start"
                width={posSearchBoxRef.current?.offsetWidth || 320}
                maxHeight={216}
                mobileMode="popover"
                showArrow={false}
                rootClassName="dental-os-root"
                ariaLabel="Matching Registered Patients"
              >
                <div className="p-1.5 space-y-0.5 text-xs">
                  {filteredPatients.length === 0 ? (
                    <div className="p-3 text-slate-400 dark:text-zinc-500 text-center">
                      No registered patients match search
                    </div>
                  ) : (
                    filteredPatients.map(p => (
                      <button
                        key={p._id}
                        type="button"
                        onClick={() => handleSelectPatient(p)}
                        className="w-full text-left px-2.5 py-2 rounded-xl hover:bg-slate-900/[0.06] dark:hover:bg-white/[0.09] transition-colors cursor-pointer flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <div className="font-semibold text-slate-900 dark:text-white truncate">{p.name}</div>
                          <div className="text-[11px] text-slate-400 dark:text-zinc-400 tabular-nums">{p.phone}</div>
                        </div>
                        <span className="text-[11px] text-slate-400 dark:text-zinc-400 shrink-0">
                          {p.age ? `${p.age}y` : ''} {p.gender || ''}
                        </span>
                      </button>
                    ))
                  )}
                </div>
              </TahoeAnchoredPopover>
            </div>

            <div className="grid grid-cols-1 @[460px]:grid-cols-3 gap-2 text-xs">
              <input
                type="text"
                value={patientName}
                onChange={e => {
                  if (lastAutoFilledKeyRef.current === '__cleared__') lastAutoFilledKeyRef.current = '';
                  setPatientName(e.target.value);
                }}
                className="w-full px-2.5 py-1.5 rounded-xl border border-slate-200/90 dark:border-white/12 bg-slate-50 dark:bg-[#121216] text-slate-900 dark:text-white font-medium focus:outline-none"
                placeholder="Walk-in Patient Name"
              />
              <input
                type="text"
                value={patientPhone}
                onChange={e => {
                  if (lastAutoFilledKeyRef.current === '__cleared__') lastAutoFilledKeyRef.current = '';
                  setPatientPhone(e.target.value);
                }}
                className="w-full px-2.5 py-1.5 rounded-xl border border-slate-200/90 dark:border-white/12 bg-slate-50 dark:bg-[#121216] text-slate-900 dark:text-white tabular-nums font-medium focus:outline-none"
                placeholder="WhatsApp Phone"
              />
              {doctors.length > 0 ? (
                <DentalSelect
                  value={doctorId}
                  onChange={val => {
                    setDoctorId(val);
                    const doc = doctors.find(d => (d.staffId || d.id) === val);
                    if (doc) setDoctorName(doc.name);
                  }}
                  ariaLabel="Treating doctor"
                  searchable={doctors.length > 5}
                  searchPlaceholder="Search doctor"
                  size="sm"
                  className="w-full"
                  triggerClassName="bg-slate-50 dark:bg-[#121216] border-slate-200/90 dark:border-white/12"
                  options={doctors.map(doc => ({
                    value: doc.staffId || doc.id,
                    label: doc.name,
                    sublabel: doc.designation || doc.roleName || undefined
                  }))}
                />
              ) : (
                <input
                  type="text"
                  value={doctorName}
                  onChange={e => setDoctorName(e.target.value)}
                  placeholder="Treating Doctor"
                  className="w-full px-2.5 py-1.5 rounded-xl border border-slate-200/90 dark:border-white/12 bg-slate-50 dark:bg-[#121216] text-slate-900 dark:text-white font-medium focus:outline-none"
                />
              )}
            </div>
          </div>
        )}

        {/* Existing Unpaid / EMI Invoices Banner */}
        {patientPendingInvoices.length > 0 && !isCollectionMode && (
          <div className="pt-2 border-t border-slate-100 dark:border-white/[0.06] space-y-1 text-xs">
            <div className="flex items-center justify-between text-amber-700 dark:text-amber-300 font-semibold text-[11px]">
              <span>Pending Balances ({patientPendingInvoices.length})</span>
            </div>
            <div className="max-h-36 overflow-y-auto space-y-1 pr-0.5">
              {patientPendingInvoices.map(inv => (
                <div
                  key={inv._id}
                  className="flex items-center justify-between gap-2 text-[11px] text-slate-700 dark:text-zinc-200"
                >
                  <span className="truncate">
                    {inv.invoiceNumber} · Due{' '}
                    <strong className="tabular-nums text-amber-700 dark:text-amber-300">
                      ₹{(inv.pendingDue || 0).toLocaleString('en-IN')}
                    </strong>
                  </span>
                  <button
                    type="button"
                    onClick={() => openExistingInvoiceForCollection(inv)}
                    className="px-2 py-0.5 rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900 font-semibold hover:bg-black dark:hover:bg-zinc-200 transition cursor-pointer shrink-0"
                  >
                    Collect
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {isCollectionMode && createdInvoice && (
          <div className="pt-2 border-t border-slate-100 dark:border-white/[0.06] flex items-center justify-between text-xs">
            <span className="text-teal-700 dark:text-teal-300 font-medium">
              Collecting balance on <strong>{createdInvoice.invoiceNumber}</strong>
            </span>
            <button
              type="button"
              onClick={handleResetForNewSale}
              className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300 hover:underline cursor-pointer"
            >
              Switch to New Bill
            </button>
          </div>
        )}
      </div>
    );
  };

  const renderCatalogSection = () => (
    <div className="p-4 rounded-2xl bg-white dark:bg-[#1C1C22] border border-slate-200/80 dark:border-white/10 shadow-2xs space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="text-xs font-semibold text-slate-800 dark:text-zinc-200">
          Catalog <span className="font-normal text-slate-400">({services.length})</span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 min-w-0">
          <div className="relative">
            <Search className="w-3 h-3 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={serviceSearch}
              onChange={e => setServiceSearch(e.target.value)}
              placeholder={selectedCategory === 'Products' ? 'Search products...' : 'Search procedures...'}
              className="pl-7 pr-2.5 py-1 rounded-lg border border-slate-200/90 dark:border-white/12 bg-slate-50 dark:bg-[#121216] text-[11px] text-slate-800 dark:text-zinc-200 focus:outline-none w-32 @[440px]:w-40 max-w-full"
            />
          </div>
          <input
            type="text"
            value={customToothNum}
            onChange={e => setCustomToothNum(e.target.value)}
            placeholder="FDI #"
            className="w-16 px-2 py-1 rounded-lg border border-slate-200/90 dark:border-white/12 bg-slate-50 dark:bg-[#121216] text-[11px] tabular-nums text-slate-800 dark:text-zinc-200 focus:outline-none"
            title="Optional FDI tooth numbers applied to added procedures"
          />
          <button
            type="button"
            onClick={() => setShowCustomItemRow(prev => !prev)}
            className={`px-2 py-1 rounded-lg text-[11px] font-medium border transition cursor-pointer whitespace-nowrap shrink-0 ${
              showCustomItemRow
                ? 'border-teal-600 dark:border-teal-400 bg-teal-50/70 dark:bg-teal-950/40 text-teal-700 dark:text-teal-300'
                : 'border-slate-200/90 dark:border-white/12 text-slate-600 dark:text-zinc-300 hover:bg-slate-50 dark:hover:bg-[#24242B]'
            }`}
          >
            + Custom
          </button>
        </div>
      </div>

      {/* Collapsible Custom Item Inset */}
      {showCustomItemRow && (
        <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-[#121216] border border-slate-200/80 dark:border-white/10 flex flex-wrap @[460px]:flex-nowrap items-center gap-2">
          <input
            type="text"
            placeholder="Custom procedure or fee description..."
            value={customProcedureName}
            onChange={e => setCustomProcedureName(e.target.value)}
            className="flex-1 min-w-[140px] px-2.5 py-1.5 rounded-lg border border-slate-200/90 dark:border-white/12 bg-white dark:bg-[#1C1C22] text-xs text-slate-900 dark:text-white focus:outline-none"
          />
          <input
            type="number"
            placeholder="₹ Fee"
            value={customProcedurePrice || ''}
            onChange={e => setCustomProcedurePrice(Number(e.target.value))}
            className="w-24 px-2.5 py-1.5 rounded-lg border border-slate-200/90 dark:border-white/12 bg-white dark:bg-[#1C1C22] text-xs tabular-nums text-slate-900 dark:text-white focus:outline-none"
          />
          <button
            type="button"
            onClick={() => {
              handleAddCustomProcedure();
              setShowCustomItemRow(false);
            }}
            className="px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-semibold hover:bg-black dark:hover:bg-zinc-200 transition cursor-pointer whitespace-nowrap shrink-0"
          >
            Add
          </button>
        </div>
      )}

      {/* Category Switcher */}
      <div className="flex items-center justify-between gap-2 min-w-0">
        <div className="flex items-center gap-1 max-w-full overflow-x-auto scrollbar-none pb-0.5">
          {categories.map(cat => (
            <button
              key={cat}
              type="button"
              onClick={() => setSelectedCategory(cat)}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-medium transition cursor-pointer whitespace-nowrap shrink-0 ${
                selectedCategory === cat
                  ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 font-semibold shadow-2xs'
                  : 'text-slate-500 hover:text-slate-800 dark:text-zinc-400 hover:bg-slate-100 dark:hover:bg-[#24242B]'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        {selectedCategory === 'Products' && (
          <label className="flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-zinc-400 cursor-pointer shrink-0">
            <input
              type="checkbox"
              checked={showAllRetailStock}
              onChange={e => setShowAllRetailStock(e.target.checked)}
              className={`${DENTAL_CHECKBOX_CLASS} w-3.5 h-3.5`}
            />
            <span className="whitespace-nowrap">All stock</span>
          </label>
        )}
      </div>

      {/* Procedure or Retail Product Tap Buttons Grid */}
      {selectedCategory === 'Products' ? (
        visibleProducts.length === 0 ? (
          <div className="py-8 text-center text-xs text-slate-400 dark:text-zinc-500">
            No retail products available. Mark items sellable in Inventory or enable All stock
          </div>
        ) : (
          <div className="grid grid-cols-1 @[400px]:grid-cols-2 @[640px]:grid-cols-3 gap-2 max-h-[380px] overflow-y-auto pr-0.5">
            {visibleProducts.map(prod => {
              const displayPrice = prod.sellingPrice && prod.sellingPrice > 0 ? prod.sellingPrice : prod.costPerUnit;
              return (
                <button
                  key={prod._id}
                  type="button"
                  onClick={() => handleAddProductItem(prod)}
                  disabled={(prod.currentStock || 0) <= 0}
                  className="p-2.5 rounded-xl border border-slate-200/80 dark:border-white/10 bg-slate-50/40 dark:bg-[#121216] hover:border-slate-300 dark:hover:border-white/25 hover:bg-slate-100/70 dark:hover:bg-[#24242B] text-left transition cursor-pointer group flex flex-col justify-between disabled:opacity-45"
                >
                  <div className="text-xs font-semibold text-slate-900 dark:text-white line-clamp-2 leading-tight">
                    {prod.name}
                  </div>
                  <div className="mt-2 flex items-center justify-between text-[11px]">
                    <span className="tabular-nums font-bold text-slate-800 dark:text-zinc-200">
                      ₹{(displayPrice || 0).toLocaleString('en-IN')}
                    </span>
                    <span className="text-[11px] text-slate-400 tabular-nums">
                      Stock {prod.currentStock}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        )
      ) : visibleServices.length === 0 ? (
        <div className="py-8 text-center text-xs text-slate-400 dark:text-zinc-500">
          {loadingCatalog ? 'Loading procedures...' : 'No procedures match filter'}
        </div>
      ) : (
        <div className="grid grid-cols-1 @[400px]:grid-cols-2 @[640px]:grid-cols-3 gap-2 max-h-[380px] overflow-y-auto pr-0.5">
          {visibleServices.map(item => (
            <button
              key={item._id}
              type="button"
              onClick={() => handleAddServiceItem(item)}
              className="p-2.5 rounded-xl border border-slate-200/80 dark:border-white/10 bg-slate-50/40 dark:bg-[#121216] hover:border-slate-300 dark:hover:border-white/25 hover:bg-slate-100/70 dark:hover:bg-[#24242B] text-left transition cursor-pointer group flex flex-col justify-between"
            >
              <div className="text-xs font-semibold text-slate-900 dark:text-white line-clamp-2 leading-tight group-hover:text-teal-700 dark:group-hover:text-teal-300">
                {item.name}
              </div>
              <div className="mt-2 text-[11px] tabular-nums font-bold text-slate-800 dark:text-zinc-200">
                ₹{(item.price || 0).toLocaleString('en-IN')}
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  );

  const renderCartSection = () => {
    const labCartItem = cartItems.find(c =>
      /crown|bridge|implant|aligner|denture|veneer|zirconia|cap|inlay|prostho/i.test(c.procedureName)
    );
    return (
      <div className="p-4 rounded-2xl bg-white dark:bg-[#1C1C22] border border-slate-200/80 dark:border-white/10 shadow-2xs space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold text-slate-800 dark:text-zinc-200">
          <span>
            Bill Items <span className="text-slate-400 font-normal">({cartItems.length})</span>
          </span>
          <div className="flex flex-wrap items-center gap-2.5">
            {onCreateLabOrder && labCartItem && patientName.trim() && (
              <button
                type="button"
                onClick={() =>
                  onCreateLabOrder({
                    customerId: selectedPatientId || undefined,
                    patientName: patientName.trim(),
                    patientPhone: patientPhone.trim(),
                    doctorName: doctorName || undefined,
                    itemType: labCartItem.procedureName,
                    toothNumbers: labCartItem.toothNumbers
                  })
                }
                className="text-[11px] font-medium text-teal-600 dark:text-teal-400 hover:underline flex items-center gap-1 cursor-pointer"
              >
                <Truck className="w-3 h-3" />
                <span>Lab Order</span>
              </button>
            )}
            {!isCollectionMode && (
              <button
                type="button"
                onClick={() => setShowNotesInput(prev => !prev)}
                className={`text-[11px] font-medium flex items-center gap-1 cursor-pointer ${
                  showNotesInput || clinicalNotes
                    ? 'text-teal-600 dark:text-teal-400'
                    : 'text-slate-500 hover:text-slate-800 dark:text-zinc-400 dark:hover:text-white'
                }`}
              >
                <Stethoscope className="w-3 h-3" />
                <span>{showNotesInput || clinicalNotes ? 'Post-Op Care' : '+ Post-Op Care'}</span>
              </button>
            )}
            {cartItems.length > 0 && !isCollectionMode && (
              <button
                type="button"
                onClick={() => {
                  setCartItems([]);
                  setToothDrafts({});
                  setLinkedTreatmentPlanId('');
                  setLinkedTreatmentPlanItemIds([]);
                  setLinkedAppointmentId('');
                }}
                className="text-[11px] font-medium text-slate-400 hover:text-rose-500 cursor-pointer"
              >
                Clear
              </button>
            )}
            <button
              type="button"
              onClick={handleResetForNewSale}
              className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#121216] hover:border-slate-300 dark:hover:border-white/25 text-slate-700 dark:text-zinc-200 text-[11px] font-semibold flex items-center gap-1 transition cursor-pointer shrink-0 whitespace-nowrap"
              title="Reset bill and start a new sale"
            >
              <RotateCcw className="w-3 h-3 text-slate-500 dark:text-zinc-400" />
              <span>New Sale</span>
            </button>
          </div>
        </div>

        {cartItems.length === 0 ? (
          <div className="py-5 text-center text-slate-400 dark:text-zinc-500 text-xs">
            Select procedures or products on the left to add items
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-white/[0.06] max-h-64 overflow-y-auto pr-0.5">
            {cartItems.map(item => {
              const isEditingRow = editingCartItemId === item.id;
              const toothDraft = toothDrafts[item.id] ?? item.toothNumbers.join(', ');
              return (
                <div key={item.id} className="py-2 space-y-2 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <div className="font-medium text-slate-900 dark:text-white truncate">
                        {item.procedureName}
                      </div>
                      <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-400 tabular-nums">
                        {item.toothNumbers.length > 0 && (
                          <span className="text-teal-600 dark:text-teal-400 font-medium">
                            #{item.toothNumbers.join(', #')}
                          </span>
                        )}
                        <span>
                          {item.quantity > 1
                            ? `${item.quantity} × ₹${item.unitPrice.toLocaleString('en-IN')}`
                            : `₹${item.unitPrice.toLocaleString('en-IN')}`}
                        </span>
                        {item.discount > 0 && <span>Disc -₹{item.discount.toLocaleString('en-IN')}</span>}
                        {item.labCost > 0 && <span>Lab ₹{item.labCost.toLocaleString('en-IN')}</span>}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {!isCollectionMode && !createdInvoice && (
                        <button
                          type="button"
                          onClick={() => {
                            if (isEditingRow) {
                              setEditingCartItemId(null);
                            } else {
                              setToothDrafts(prev => ({
                                ...prev,
                                [item.id]: prev[item.id] ?? item.toothNumbers.join(', ')
                              }));
                              setEditingCartItemId(item.id);
                            }
                          }}
                          className={`text-[11px] font-medium cursor-pointer px-1.5 py-0.5 rounded-md transition ${
                            isEditingRow
                              ? 'bg-teal-50 dark:bg-teal-950/40 text-teal-700 dark:text-teal-300'
                              : 'text-slate-400 hover:text-teal-600 dark:hover:text-teal-400'
                          }`}
                        >
                          {isEditingRow ? 'Done' : 'Adjust'}
                        </button>
                      )}
                      <span className="tabular-nums font-semibold text-slate-900 dark:text-white w-16 text-right">
                        ₹{item.netAmount.toLocaleString('en-IN')}
                      </span>
                      {!isCollectionMode && !createdInvoice && (
                        <button
                          type="button"
                          onClick={() => handleRemoveCartItem(item.id)}
                          className="p-0.5 text-slate-400 hover:text-rose-600 transition cursor-pointer"
                          title="Remove item"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>

                  <AnimatePresence initial={false}>
                    {isEditingRow && !isCollectionMode && !createdInvoice && (
                      <motion.div
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: 'auto' }}
                        exit={{ opacity: 0, height: 0 }}
                        transition={{ duration: 0.14 }}
                        className="overflow-hidden"
                      >
                        <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-[#121216] border border-slate-200/80 dark:border-white/10 grid grid-cols-2 @[440px]:grid-cols-4 gap-2 text-[11px]">
                          <div>
                            <label className="text-slate-500 dark:text-zinc-400 block mb-0.5">
                              Fee (₹)
                            </label>
                            <input
                              type="number"
                              min={0}
                              value={item.unitPrice}
                              onChange={e => handleUpdateItemPrice(item.id, Number(e.target.value))}
                              className="w-full px-2 py-1 text-right tabular-nums rounded-lg border border-slate-200/90 dark:border-white/12 bg-white dark:bg-[#1C1C22] text-slate-900 dark:text-white focus:outline-none"
                            />
                          </div>

                          <div>
                            <label className="text-slate-500 dark:text-zinc-400 block mb-0.5">
                              Qty
                            </label>
                            <div className="flex items-center justify-between border border-slate-200/90 dark:border-white/12 rounded-lg bg-white dark:bg-[#1C1C22] px-1 py-0.5">
                              <button
                                type="button"
                                onClick={() => handleUpdateItemQuantity(item.id, item.quantity - 1)}
                                className="px-1.5 py-0.5 text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                              >
                                -
                              </button>
                              <span className="tabular-nums font-semibold text-slate-800 dark:text-zinc-200">
                                {item.quantity}
                              </span>
                              <button
                                type="button"
                                onClick={() => handleUpdateItemQuantity(item.id, item.quantity + 1)}
                                className="px-1.5 py-0.5 text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                              >
                                +
                              </button>
                            </div>
                          </div>

                          <div>
                            <label className="text-slate-500 dark:text-zinc-400 block mb-0.5">
                              Disc (₹)
                            </label>
                            <input
                              type="number"
                              min={0}
                              value={item.discount || 0}
                              onChange={e => handleUpdateItemDiscount(item.id, Number(e.target.value))}
                              className="w-full px-2 py-1 text-right tabular-nums rounded-lg border border-slate-200/90 dark:border-white/12 bg-white dark:bg-[#1C1C22] text-slate-900 dark:text-white focus:outline-none"
                            />
                          </div>

                          {!item.inventoryItemId && (
                            <div>
                              <label className="text-slate-500 dark:text-zinc-400 block mb-0.5">
                                Lab (₹)
                              </label>
                              <input
                                type="number"
                                min={0}
                                value={item.labCost || 0}
                                onChange={e => handleUpdateItemLabCost(item.id, Number(e.target.value))}
                                className="w-full px-2 py-1 text-right tabular-nums rounded-lg border border-slate-200/90 dark:border-white/12 bg-white dark:bg-[#1C1C22] text-slate-900 dark:text-white focus:outline-none"
                              />
                            </div>
                          )}

                          <div className={!item.inventoryItemId ? 'col-span-2 @[440px]:col-span-4' : 'col-span-1'}>
                            <label className="text-slate-500 dark:text-zinc-400 block mb-0.5">
                              FDI Tooth Numbers (11 to 85, comma separated)
                            </label>
                            <input
                              type="text"
                              value={toothDraft}
                              onChange={e => handleUpdateItemTeeth(item.id, e.target.value)}
                              placeholder="e.g. 16, 21, 36"
                              className="w-full px-2 py-1 tabular-nums rounded-lg border border-slate-200/90 dark:border-white/12 bg-white dark:bg-[#1C1C22] text-slate-900 dark:text-white focus:outline-none"
                            />
                          </div>
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              );
            })}
          </div>
        )}

        <AnimatePresence initial={false}>
          {(showNotesInput || Boolean(clinicalNotes.trim())) && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: 0.14 }}
              className="overflow-hidden space-y-1 pt-1"
            >
              <label className="text-[11px] font-medium text-slate-600 dark:text-zinc-300 flex items-center gap-1.5">
                <Stethoscope className="w-3 h-3 text-teal-600 dark:text-teal-400" />
                <span>Post-Op Care and Instructions</span>
              </label>
              <textarea
                rows={2}
                placeholder="Bite on gauze for 30 mins, avoid hot food for 24 hrs, take prescribed medication after meals"
                value={clinicalNotes}
                onChange={e => setClinicalNotes(e.target.value)}
                disabled={isCollectionMode || Boolean(createdInvoice)}
                className="w-full px-2.5 py-2 rounded-xl border border-slate-200/90 dark:border-white/12 bg-slate-50 dark:bg-[#121216] text-xs text-slate-900 dark:text-white focus:outline-none resize-none disabled:opacity-60"
              />
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    );
  };

  const renderPaymentAndVerificationSection = () => {
    const milestoneSum = installments.reduce((sum, r) => sum + (Number(r.amount) || 0), 0);
    const isSettledFull = Boolean(createdInvoice && createdInvoice.pendingDue <= 0);
    const showPaymentControls = !createdInvoice || createdInvoice.pendingDue > 0;
    const primaryModeLabel =
      paymentMode === 'upi_qr'
        ? 'UPI'
        : paymentMode === 'gateway'
        ? 'Pay Link'
        : paymentMode === 'card'
        ? 'Card'
        : 'Cash';

    return (
      <div className="p-4 rounded-2xl bg-white dark:bg-[#1C1C22] border border-slate-200/80 dark:border-white/10 shadow-2xs space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <span className="text-[11px] font-medium text-slate-500 dark:text-zinc-400 block">
              Total Payable
            </span>
            <div className="text-2xl font-bold tabular-nums text-slate-900 dark:text-white leading-tight">
              ₹{grandTotal.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
            </div>
          </div>

          <span
            className={`text-xs font-semibold ${
              isVerified
                ? 'text-emerald-600 dark:text-emerald-400'
                : 'text-amber-600 dark:text-amber-400'
            }`}
          >
            {createdInvoice
              ? createdInvoice.status === 'paid'
                ? 'Settled'
                : createdInvoice.status === 'partial'
                ? 'Partial Paid'
                : 'Pending'
              : 'Awaiting Payment'}
          </span>
        </div>

        {/* Minimal Breakdown + Discount + Clinic Legal / GST Disclosure */}
        <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-white/[0.06]">
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-zinc-400">
            <span className="tabular-nums">
              Subtotal ₹{subtotal.toLocaleString('en-IN')} · GST 0%
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setShowLegalHeaderOverride(prev => !prev)}
                className={`inline-flex items-center gap-1 text-[11px] font-medium cursor-pointer ${
                  showLegalHeaderOverride
                    ? 'text-teal-600 dark:text-teal-400 font-semibold'
                    : 'text-slate-500 hover:text-teal-600 dark:text-zinc-400 dark:hover:text-teal-400'
                }`}
              >
                <Settings2 className="w-3 h-3" />
                <span>Configure</span>
                <ChevronDown
                  className={`w-3 h-3 transition-transform ${showLegalHeaderOverride ? 'rotate-180' : ''}`}
                />
              </button>
              <div className="flex items-center gap-1">
                <span>Disc -₹</span>
                <input
                  type="number"
                  value={discountTotal}
                  disabled={isCollectionMode || Boolean(createdInvoice)}
                  onChange={e => setDiscountTotal(Math.max(0, Number(e.target.value) || 0))}
                  className="w-14 text-right px-1.5 py-0.5 rounded border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#121216] tabular-nums text-slate-800 dark:text-zinc-200 disabled:opacity-60"
                />
              </div>
            </div>
          </div>

          <AnimatePresence initial={false}>
            {showLegalHeaderOverride && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0 }}
                transition={{ duration: 0.14 }}
                className="overflow-hidden"
              >
                <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-[#121216] border border-slate-200/80 dark:border-white/10 space-y-2 text-[11px]">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-slate-700 dark:text-zinc-200">
                      Configure POS &amp; Receipt Defaults
                    </span>
                    <div className="flex items-center gap-2">
                      {activeBranchId && (
                        <button
                          type="button"
                          disabled={savingBranchDefaults}
                          onClick={async () => {
                            setSavingBranchDefaults(true);
                            const result = await updateBranch(activeBranchId, {
                              legalEntityName: clinicHeaderName.trim() || undefined,
                              clinicRegNumber: clinicRegNo.trim() || undefined,
                              gstin: clinicGstin.trim() || undefined,
                              ...(legalHeaderOverrides.address?.trim() ? { address: legalHeaderOverrides.address.trim() } : {}),
                              upiVpa: upiVpa.trim()
                            });
                            setSavingBranchDefaults(false);
                            if (result.success) {
                              setLegalHeaderOverrides({});
                              setUpiVpaOverride(null);
                              setStatusNotice({
                                type: 'success',
                                message: `Saved POS settings & UPI ID to ${activeBranch?.name || 'branch'}.`
                              });
                            } else {
                              setStatusNotice({
                                type: 'error',
                                message: result.error || 'Could not save branch billing defaults.'
                              });
                            }
                          }}
                          className="text-emerald-600 dark:text-emerald-400 font-semibold cursor-pointer disabled:opacity-50"
                        >
                          {savingBranchDefaults ? 'Saving...' : 'Save to Branch'}
                        </button>
                      )}
                      {(Object.keys(legalHeaderOverrides).length > 0 || upiVpaOverride !== null) && (
                        <button
                          type="button"
                          onClick={() => {
                            setLegalHeaderOverrides({});
                            setUpiVpaOverride(null);
                          }}
                          className="text-teal-600 dark:text-teal-400 font-medium cursor-pointer"
                        >
                          Reset
                        </button>
                      )}
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    <input
                      type="text"
                      value={upiVpa}
                      onChange={e => setUpiVpaOverride(e.target.value)}
                      placeholder="UPI ID / VPA (e.g. clinic@okaxis)"
                      className="col-span-2 px-2 py-1 rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-[#1C1C22] text-slate-900 dark:text-white outline-none"
                    />
                    <input
                      type="text"
                      value={clinicHeaderName}
                      onChange={e => setLegalHeaderOverrides(prev => ({ ...prev, name: e.target.value }))}
                      placeholder="Clinic Legal Name"
                      className="col-span-2 px-2 py-1 rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-[#1C1C22] text-slate-900 dark:text-white outline-none"
                    />
                    <input
                      type="text"
                      value={clinicRegNo}
                      onChange={e => setLegalHeaderOverrides(prev => ({ ...prev, regNo: e.target.value }))}
                      placeholder="Clinic / Dental Reg #"
                      className="px-2 py-1 rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-[#1C1C22] text-slate-900 dark:text-white tabular-nums outline-none"
                    />
                    <input
                      type="text"
                      value={clinicGstin}
                      onChange={e => setLegalHeaderOverrides(prev => ({ ...prev, gstin: e.target.value }))}
                      placeholder="GSTIN (Optional)"
                      className="px-2 py-1 rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-[#1C1C22] text-slate-900 dark:text-white tabular-nums outline-none"
                    />
                    <input
                      type="text"
                      value={clinicAddress}
                      onChange={e => setLegalHeaderOverrides(prev => ({ ...prev, address: e.target.value }))}
                      placeholder="Clinic Address"
                      className="col-span-2 px-2 py-1 rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-[#1C1C22] text-slate-900 dark:text-white outline-none"
                    />
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Direct Partial / Advance Deposit Input (unblocked whenever grandTotal > 0) */}
        {!createdInvoice && grandTotal > 0 && (
          <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-[#121216] border border-slate-200/80 dark:border-white/10 space-y-1.5 text-xs">
            <div className="flex items-center justify-between gap-2">
              <label className="text-[11px] font-semibold text-slate-700 dark:text-zinc-200">
                Collect Today (₹)
              </label>
              <div className="flex items-center gap-2">
                {effectiveCollectAmount < grandTotal && (
                  <button
                    type="button"
                    onClick={() => setCollectNowAmount(null)}
                    className="text-[11px] font-medium text-teal-600 dark:text-teal-400 hover:underline cursor-pointer"
                  >
                    Full
                  </button>
                )}
                <input
                  type="number"
                  min={0}
                  max={grandTotal}
                  value={collectNowAmount === null ? grandTotal : collectNowAmount}
                  onChange={e => {
                    const val = e.target.value === '' ? 0 : Number(e.target.value);
                    setCollectNowAmount(Math.min(grandTotal, Math.max(0, Number.isFinite(val) ? val : 0)));
                  }}
                  className="w-28 px-2.5 py-1 rounded-lg border border-slate-200/90 dark:border-white/12 bg-white dark:bg-[#1C1C22] text-right tabular-nums font-bold text-slate-900 dark:text-white focus:outline-none"
                />
              </div>
            </div>
            {effectiveCollectAmount < grandTotal && (
              <div className="flex items-center justify-between text-[11px] text-amber-600 dark:text-amber-400 tabular-nums">
                <span>Advance deposit mode</span>
                <span>Balance due later: ₹{(grandTotal - effectiveCollectAmount).toLocaleString('en-IN')}</span>
              </div>
            )}
          </div>
        )}

        {/* Compact Optional Controls (EMI / Insurance / Split Tender) */}
        {!createdInvoice && (
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
            <button
              type="button"
              onClick={() => {
                const next = !useInstallments;
                setUseInstallments(next);
                if (next && installments.length === 0 && grandTotal > 0) {
                  handleGenerateInstallmentPreset(2);
                } else if (!next) {
                  setCollectNowAmount(null);
                }
              }}
              className={`font-semibold cursor-pointer ${
                useInstallments
                  ? 'text-teal-600 dark:text-teal-400'
                  : 'text-slate-500 hover:text-slate-800 dark:text-zinc-400 dark:hover:text-white'
              }`}
            >
              {useInstallments ? 'Hide EMI Schedule' : '+ EMI Schedule'}
            </button>

            <button
              type="button"
              onClick={() => {
                const next = !useInsuranceClaim;
                setUseInsuranceClaim(next);
                if (next && claimAmount <= 0 && grandTotal > 0) {
                  setClaimAmount(grandTotal);
                  setPatientCoPay(0);
                }
              }}
              className={`font-semibold cursor-pointer ${
                useInsuranceClaim
                  ? 'text-teal-600 dark:text-teal-400'
                  : 'text-slate-500 hover:text-slate-800 dark:text-zinc-400 dark:hover:text-white'
              }`}
            >
              {useInsuranceClaim ? 'Hide Insurance Claim' : '+ Insurance Claim'}
            </button>

            {effectiveCollectAmount > 0 && (
              <button
                type="button"
                onClick={() => {
                  const next = !useSplitTender;
                  setUseSplitTender(next);
                  if (next && primaryTenderAmount === null) {
                    setPrimaryTenderAmount(Math.round(effectiveCollectAmount / 2));
                  }
                }}
                className={`font-semibold cursor-pointer ${
                  useSplitTender
                    ? 'text-teal-600 dark:text-teal-400'
                    : 'text-slate-500 hover:text-slate-800 dark:text-zinc-400 dark:hover:text-white'
                }`}
              >
                {useSplitTender ? 'Hide Split Tender' : '+ Split Tender'}
              </button>
            )}
          </div>
        )}

        {/* Expanded EMI Milestone Builder */}
        {useInstallments && !createdInvoice && (
          <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-[#121216] border border-slate-200/80 dark:border-white/10 space-y-2 text-xs">
            <div className="flex items-center justify-between text-[11px]">
              <span className="font-semibold text-slate-700 dark:text-zinc-200">Installment Schedule</span>
              <div className="flex items-center gap-1">
                {[2, 3, 4].map(n => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => handleGenerateInstallmentPreset(n)}
                    className="px-1.5 py-0.5 rounded bg-white dark:bg-[#1C1C22] border border-slate-200 dark:border-white/10 text-slate-700 dark:text-zinc-200 cursor-pointer"
                  >
                    {n}x
                  </button>
                ))}
                <button
                  type="button"
                  onClick={handleAddInstallmentRow}
                  className="px-1.5 py-0.5 rounded text-teal-600 dark:text-teal-400 font-semibold cursor-pointer"
                >
                  + Row
                </button>
              </div>
            </div>

            {installments.map((inst, idx) => (
              <div key={idx} className="grid grid-cols-12 gap-1.5 items-center">
                <input
                  type="text"
                  value={inst.title}
                  onChange={e => handleUpdateInstallment(idx, 'title', e.target.value)}
                  placeholder={`Part ${idx + 1}`}
                  className="col-span-12 @[440px]:col-span-5 px-2 py-1 rounded-lg border border-slate-200/90 dark:border-white/12 bg-white dark:bg-[#1C1C22] text-slate-900 dark:text-white text-[11px]"
                />
                <input
                  type="number"
                  value={inst.amount}
                  onChange={e => handleUpdateInstallment(idx, 'amount', Number(e.target.value) || 0)}
                  className="col-span-5 @[440px]:col-span-3 px-2 py-1 rounded-lg border border-slate-200/90 dark:border-white/12 bg-white dark:bg-[#1C1C22] text-slate-900 dark:text-white text-[11px] text-right tabular-nums"
                />
                <DentalDatePicker
                  value={inst.dueDate}
                  onChange={e => handleUpdateInstallment(idx, 'dueDate', e.target.value)}
                  className="col-span-6 @[440px]:col-span-3 px-2 py-1 rounded-lg border border-slate-200/90 dark:border-white/12 bg-white dark:bg-[#1C1C22] text-slate-900 dark:text-white text-[11px] tabular-nums"
                />
                <button
                  type="button"
                  onClick={() => handleRemoveInstallment(idx)}
                  className="col-span-1 flex justify-center text-slate-400 hover:text-rose-500 cursor-pointer"
                  title="Remove milestone"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}

            <div className="flex items-center justify-between pt-1 border-t border-slate-200/70 dark:border-white/[0.06] text-[11px]">
              <span className="text-slate-500 dark:text-zinc-400 tabular-nums">
                Schedule Sum: ₹{milestoneSum.toLocaleString('en-IN')}
                {Math.abs(milestoneSum - grandTotal) > 0 && (
                  <span className="text-amber-600 dark:text-amber-400 ml-1">
                    (Diff ₹{Math.abs(grandTotal - milestoneSum).toLocaleString('en-IN')})
                  </span>
                )}
              </span>
            </div>
          </div>
        )}

        {/* Expanded Insurance / TPA Claim */}
        {useInsuranceClaim && !createdInvoice && (
          <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-[#121216] border border-slate-200/80 dark:border-white/10 grid grid-cols-2 gap-2 text-xs">
            <input
              type="text"
              value={tpaName}
              onChange={e => setTpaName(e.target.value)}
              placeholder="TPA / Insurer"
              className="px-2 py-1 rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-[#1C1C22] text-slate-900 dark:text-white text-[11px]"
            />
            <input
              type="text"
              value={policyNumber}
              onChange={e => setPolicyNumber(e.target.value)}
              placeholder="Policy #"
              className="px-2 py-1 rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-[#1C1C22] text-slate-900 dark:text-white text-[11px] tabular-nums"
            />
            <input
              type="number"
              value={claimAmount || ''}
              onChange={e => {
                const val = Math.max(0, Number(e.target.value) || 0);
                setClaimAmount(val);
                setPatientCoPay(Math.max(0, grandTotal - val));
              }}
              placeholder="Claim ₹"
              className="px-2 py-1 rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-[#1C1C22] text-slate-900 dark:text-white text-[11px] tabular-nums"
            />
            <div className="flex gap-1.5 min-w-0">
              <input
                type="number"
                value={patientCoPay || 0}
                onChange={e => setPatientCoPay(Math.max(0, Number(e.target.value) || 0))}
                placeholder="Copay"
                className="w-16 shrink-0 px-1.5 py-1 rounded-lg border border-slate-200/90 dark:border-white/12 bg-white dark:bg-[#1C1C22] text-slate-900 dark:text-white text-[11px] text-right tabular-nums focus:outline-none"
              />
              <DentalSelect
                value={claimStatus}
                onChange={val => setClaimStatus(val as 'submitted' | 'pre_authorized')}
                ariaLabel="Insurance claim status"
                searchable={false}
                size="sm"
                align="right"
                className="flex-1 min-w-0"
                triggerClassName="bg-white dark:bg-[#1C1C22] border-slate-200/90 dark:border-white/12 rounded-lg py-1 px-2 text-[11px]"
                options={[
                  { value: 'submitted', label: 'Submitted' },
                  { value: 'pre_authorized', label: 'Preauthorized' }
                ]}
              />
            </div>
          </div>
        )}

        {/* Expanded Split Tender Builder */}
        {useSplitTender && !createdInvoice && effectiveCollectAmount > 0 && (
          <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-[#121216] border border-slate-200/80 dark:border-white/10 space-y-2 text-[11px]">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-slate-700 dark:text-zinc-200">
                Split Payment Tender
              </span>
              <span className="text-slate-400 tabular-nums">
                Total ₹{effectiveCollectAmount.toLocaleString('en-IN')}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="text-slate-500 dark:text-zinc-400 block mb-0.5">
                  Primary ({primaryModeLabel})
                </label>
                <input
                  type="number"
                  min={0}
                  max={effectiveCollectAmount}
                  value={primaryCollectAmount}
                  onChange={e =>
                    setPrimaryTenderAmount(
                      Math.min(effectiveCollectAmount, Math.max(0, Number(e.target.value) || 0))
                    )
                  }
                  className="w-full px-2 py-1 rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-[#1C1C22] text-right tabular-nums font-semibold text-slate-900 dark:text-white outline-none"
                />
              </div>

              <div>
                <label className="text-slate-500 dark:text-zinc-400 block mb-0.5">
                  Secondary Mode
                </label>
                <DentalSelect
                  value={secondaryMode}
                  onChange={val => setSecondaryMode(val as 'upi' | 'cash' | 'card')}
                  ariaLabel="Secondary payment mode"
                  searchable={false}
                  size="sm"
                  align="right"
                  className="w-full"
                  triggerClassName="bg-white dark:bg-[#1C1C22] border-slate-200/90 dark:border-white/12 rounded-lg py-1 px-2 text-[11px]"
                  options={[
                    { value: 'cash', label: `Cash (₹${secondaryCollectAmount.toLocaleString('en-IN')})` },
                    { value: 'upi', label: `UPI (₹${secondaryCollectAmount.toLocaleString('en-IN')})` },
                    { value: 'card', label: `Card (₹${secondaryCollectAmount.toLocaleString('en-IN')})` }
                  ]}
                />
              </div>
            </div>

            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-500 dark:text-zinc-400 tabular-nums shrink-0">
                Secondary: <strong>₹{secondaryCollectAmount.toLocaleString('en-IN')}</strong>
              </span>
              <input
                type="text"
                value={secondaryRef}
                onChange={e => setSecondaryRef(e.target.value)}
                placeholder="Secondary Ref / RRN (optional)"
                className="flex-1 px-2 py-1 rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-[#1C1C22] text-slate-900 dark:text-white tabular-nums outline-none"
              />
            </div>
          </div>
        )}

        {/* Collapsible Payment Method & Action Controls (collapses smoothly when invoice is settled in full) */}
        <AnimatePresence initial={false}>
          {showPaymentControls && (
            <motion.div
              key="pos-payment-controls"
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              transition={SHEET_SPRING}
              className="overflow-hidden space-y-3"
            >
              {/* Payment Mode Selector */}
              <div className="grid grid-cols-4 gap-1 p-1 rounded-xl bg-slate-100 dark:bg-[#121216] border border-slate-200/80 dark:border-white/10">
                {[
                  { id: 'upi_qr', label: 'UPI QR' },
                  { id: 'gateway', label: 'Pay Link' },
                  { id: 'card', label: 'Card' },
                  { id: 'cash', label: 'Cash' }
                ].map(tab => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setPaymentMode(tab.id as typeof paymentMode)}
                    className={`py-1.5 px-1 text-[11px] font-semibold rounded-lg transition cursor-pointer whitespace-nowrap truncate ${
                      paymentMode === tab.id
                        ? 'bg-white dark:bg-[#24242B] text-slate-900 dark:text-white shadow-2xs font-bold'
                        : 'text-slate-500 hover:text-slate-900 dark:text-zinc-400 dark:hover:text-white'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              {/* MODE 1: COMPACT DYNAMIC UPI QR */}
              {paymentMode === 'upi_qr' && (
                <div className="p-3 rounded-xl bg-slate-50 dark:bg-[#121216] border border-slate-200/80 dark:border-white/10 space-y-2.5">
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] text-slate-500 dark:text-zinc-400 shrink-0">UPI ID</span>
                    <input
                      type="text"
                      value={upiVpa}
                      onChange={e => setUpiVpaOverride(e.target.value)}
                      placeholder="Enter clinic VPA (e.g. clinic@icici)"
                      className="flex-1 min-w-0 px-2.5 py-1 rounded-lg border border-slate-200/90 dark:border-white/12 bg-white dark:bg-[#1C1C22] text-xs text-slate-900 dark:text-white focus:outline-none"
                    />
                    {upiVpaOverride !== null && activeBranchId && (
                      <button
                        type="button"
                        disabled={savingBranchDefaults}
                        onClick={async () => {
                          setSavingBranchDefaults(true);
                          const result = await updateBranch(activeBranchId, { upiVpa: upiVpa.trim() });
                          setSavingBranchDefaults(false);
                          if (result.success) {
                            setUpiVpaOverride(null);
                            setStatusNotice({
                              type: 'success',
                              message: `Saved UPI ID (${upiVpa.trim() || 'cleared'}) for ${activeBranch?.name || 'branch'}.`
                            });
                          } else {
                            setStatusNotice({
                              type: 'error',
                              message: result.error || 'Could not update branch UPI ID.'
                            });
                          }
                        }}
                        className="px-2 py-1 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-[11px] font-semibold cursor-pointer shrink-0 disabled:opacity-50"
                      >
                        Save VPA
                      </button>
                    )}
                  </div>

                  {upiUri && qrMatrix.length > 0 && (
                    <div className="flex items-center gap-3 pt-1">
                      <div className="p-2 bg-white rounded-xl border border-slate-200 shrink-0">
                        <svg
                          width="96"
                          height="96"
                          viewBox={`0 0 ${qrMatrix.length} ${qrMatrix.length}`}
                          className="shape-rendering-crispEdges"
                        >
                          {qrMatrix.map((row, rIdx) =>
                            row.map((cell, cIdx) =>
                              cell ? (
                                <rect key={`${rIdx}-${cIdx}`} x={cIdx} y={rIdx} width="1" height="1" fill="#111827" />
                              ) : null
                            )
                          )}
                        </svg>
                      </div>
                      <div className="text-[11px] space-y-1.5 min-w-0">
                        <div className="font-semibold text-slate-800 dark:text-zinc-200 truncate">
                          {upiVpa}
                        </div>
                        <div className="tabular-nums font-bold text-slate-900 dark:text-white">
                          ₹{upiQrAmount.toLocaleString('en-IN')}
                        </div>
                        <button
                          type="button"
                          onClick={() => handleCopyLink(upiUri, 'upi')}
                          className="text-teal-600 dark:text-teal-400 font-medium hover:underline flex items-center gap-1 cursor-pointer"
                        >
                          <Copy className="w-3 h-3" />
                          <span>{copyFeedback === 'upi' ? 'Copied URI' : 'Copy UPI URI'}</span>
                        </button>
                      </div>
                    </div>
                  )}
                  {!upiVpa.trim() && (
                    <p className="text-[11.5px] text-slate-500 dark:text-zinc-400">
                      Enter your clinic UPI ID above or in Configure to display checkout QRs
                    </p>
                  )}
                </div>
              )}

              {/* MODE 2: HOSTED PAYMENT LINK */}
              {paymentMode === 'gateway' && (
                <div className="p-3 rounded-xl bg-slate-50 dark:bg-[#121216] border border-slate-200/80 dark:border-white/10 space-y-2">
                  {generatedPaymentLink && (
                    <div className="p-2 rounded-lg bg-white dark:bg-[#1C1C22] border border-slate-200 dark:border-white/10 text-[11px] text-slate-700 dark:text-zinc-200 break-all select-all">
                      {generatedPaymentLink}
                    </div>
                  )}

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={handleGeneratePaymentLink}
                      disabled={isGeneratingLink || cartItems.length === 0}
                      className="flex-1 py-1.5 px-3 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-semibold hover:bg-black dark:hover:bg-zinc-200 transition cursor-pointer disabled:opacity-40 flex items-center justify-center gap-1.5"
                    >
                      <Link2 className="w-3.5 h-3.5" />
                      <span>{isGeneratingLink ? 'Generating...' : 'Generate Payment Link'}</span>
                    </button>

                    {generatedPaymentLink && (
                      <>
                        <button
                          type="button"
                          onClick={() => handleCopyLink(generatedPaymentLink, 'gateway')}
                          className="py-1.5 px-2.5 rounded-xl border border-slate-200 dark:border-white/10 text-xs font-medium text-slate-700 dark:text-zinc-200 hover:bg-slate-100 dark:hover:bg-[#24242B] cursor-pointer"
                        >
                          {copyFeedback === 'gateway' ? 'Copied' : 'Copy'}
                        </button>
                        <a
                          href={generatedPaymentLink}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="py-1.5 px-2.5 rounded-xl border border-slate-200 dark:border-white/10 text-xs font-medium text-slate-700 dark:text-zinc-200 hover:bg-slate-100 dark:hover:bg-[#24242B]"
                        >
                          Open
                        </a>
                      </>
                    )}
                  </div>

                  {createdInvoice && createdInvoice.pendingDue > 0 && (
                    <button
                      type="button"
                      onClick={handleDemoCapture}
                      disabled={isCapturingDemo}
                      className="w-full py-1.5 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition cursor-pointer disabled:opacity-50 flex items-center justify-center gap-1.5"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>{isCapturingDemo ? 'Confirming...' : 'Confirm Capture'}</span>
                    </button>
                  )}
                </div>
              )}

              {/* MODE 3: CARD TERMINAL (Single RRN Input, no duplicate field below) */}
              {paymentMode === 'card' && (
                <div className="p-3 rounded-xl bg-slate-50 dark:bg-[#121216] border border-slate-200/80 dark:border-white/10 text-xs">
                  <input
                    type="text"
                    placeholder="Card Terminal RRN / Auth Code (optional)"
                    value={transactionRef}
                    onChange={e => setTransactionRef(e.target.value)}
                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-[#1C1C22] text-slate-900 dark:text-white tabular-nums outline-none"
                  />
                </div>
              )}

              {/* MODE 4: CASH TENDER CALCULATOR */}
              {paymentMode === 'cash' && (
                <div className="p-3 rounded-xl bg-slate-50 dark:bg-[#121216] border border-slate-200/80 dark:border-white/10 grid grid-cols-2 gap-2 text-xs">
                  <div>
                    <label className="text-[11px] text-slate-400 block mb-1">Cash Received (₹)</label>
                    <input
                      type="number"
                      value={cashReceived || ''}
                      onChange={e => setCashReceived(Number(e.target.value) || 0)}
                      placeholder="0"
                      className="w-full px-2.5 py-1 rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-[#1C1C22] text-slate-900 dark:text-white tabular-nums font-bold outline-none"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] text-slate-400 block mb-1">Change Return</label>
                    <div className="px-2.5 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 tabular-nums font-bold">
                      ₹{changeDue.toFixed(2)}
                    </div>
                  </div>
                </div>
              )}

              {/* Optional Ref (hidden on Card mode since Card already renders RRN above) & Settlement Button */}
              <div className="space-y-2 pt-1">
                {paymentMode !== 'card' && (
                  <>
                    <div className="flex items-center justify-between text-[11px]">
                      <button
                        type="button"
                        onClick={() => setShowRefInput(prev => !prev)}
                        className="text-slate-400 hover:text-slate-700 dark:hover:text-zinc-200 font-medium cursor-pointer"
                      >
                        {showRefInput || transactionRef ? 'Hide Reference' : '+ UTR / Reference'}
                      </button>
                      {verifiedAt && (
                        <span className="text-emerald-600 dark:text-emerald-400 tabular-nums">
                          Recorded {verifiedAt}
                        </span>
                      )}
                    </div>

                    {(showRefInput || Boolean(transactionRef)) && (
                      <input
                        type="text"
                        value={transactionRef}
                        onChange={e => setTransactionRef(e.target.value)}
                        placeholder="UTR / Receipt Ref"
                        className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#121216] text-slate-900 dark:text-white tabular-nums text-xs outline-none"
                      />
                    )}
                  </>
                )}

                {!createdInvoice ? (
                  <button
                    type="button"
                    onClick={handleVerifyAndSettle}
                    disabled={isSubmitting}
                    className="w-full py-2.5 px-4 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold transition shadow-xs cursor-pointer flex items-center justify-center gap-1.5 disabled:opacity-50"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    <span>
                      {isSubmitting
                        ? 'Saving Invoice...'
                        : effectiveCollectAmount === 0 && grandTotal > 0
                        ? `Save Pending Invoice ₹${grandTotal.toLocaleString('en-IN')}`
                        : effectiveCollectAmount < grandTotal
                        ? `Save Invoice & Collect ₹${effectiveCollectAmount.toLocaleString('en-IN')}`
                        : `Verify & Settle ₹${grandTotal.toLocaleString('en-IN')}`}
                    </span>
                  </button>
                ) : (
                  <div className="flex items-center gap-2">
                    <div className="w-32 shrink-0">
                      <label className="text-[11px] text-slate-400 block mb-0.5">Collect Balance (₹)</label>
                      <input
                        type="number"
                        value={balancePayAmount || createdInvoice.pendingDue}
                        onChange={e => setBalancePayAmount(Math.max(0, Number(e.target.value) || 0))}
                        className="w-full px-2.5 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#121216] text-xs font-bold tabular-nums text-slate-900 dark:text-white outline-none"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={handleCollectExistingBalance}
                      disabled={isSubmitting}
                      className="flex-1 mt-4 py-2 px-4 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold transition shadow-xs cursor-pointer flex items-center justify-center gap-1.5 disabled:opacity-50"
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      <span>
                        {isSubmitting
                          ? 'Recording...'
                          : `Collect ₹${Math.min(createdInvoice.pendingDue, balancePayAmount || createdInvoice.pendingDue).toLocaleString('en-IN')}`}
                      </span>
                    </button>
                  </div>
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {isSettledFull && createdInvoice && (
          <div className="p-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200/80 dark:border-emerald-800/60 flex items-center justify-between text-xs text-emerald-800 dark:text-emerald-300">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span className="font-semibold">{createdInvoice.invoiceNumber} Settled in Full</span>
            </div>
            <span className="font-bold tabular-nums">
              ₹{(createdInvoice.paidAmount || 0).toLocaleString('en-IN')}
            </span>
          </div>
        )}
      </div>
    );
  };

  const renderInvoiceReceiptSection = () => {
    const labCartItem = cartItems.find(c =>
      /crown|bridge|implant|aligner|denture|veneer|zirconia|cap|inlay|prostho/i.test(c.procedureName)
    );
    return (
      <AnimatePresence>
        {createdInvoice && (
          <motion.div
            key={createdInvoice._id}
            initial={{ opacity: 0, y: 8, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.98 }}
            transition={SHEET_SPRING}
            className="p-5 rounded-2xl bg-white dark:bg-[#1C1C22] border border-slate-200/80 dark:border-white/10 shadow-2xs space-y-3.5"
          >
            <div className="flex items-center justify-between">
              <div className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                <Receipt className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                <span>
                  {createdInvoice.pendingDue <= 0 ? 'Settled Receipt Summary' : 'Invoice Receipt Summary'}
                </span>
              </div>
              <span className="tabular-nums text-xs font-bold text-slate-700 dark:text-zinc-200">
                {createdInvoice.invoiceNumber}
              </span>
            </div>

            <div className="p-3 rounded-xl bg-slate-50 dark:bg-[#121216] text-xs space-y-1.5">
              <div className="flex justify-between text-slate-600 dark:text-zinc-400">
                <span>Patient</span>
                <span className="text-slate-900 dark:text-white font-semibold">{createdInvoice.patientName}</span>
              </div>
              <div className="flex justify-between text-slate-600 dark:text-zinc-400">
                <span>Phone</span>
                <span className="tabular-nums">{createdInvoice.patientPhone}</span>
              </div>
              <div className="flex justify-between text-slate-600 dark:text-zinc-400">
                <span>Doctor</span>
                <span>{createdInvoice.doctorName}</span>
              </div>
              {createdInvoice.payments && createdInvoice.payments.length > 0 && (
                <div className="flex justify-between text-slate-600 dark:text-zinc-400">
                  <span>Tenders</span>
                  <span className="tabular-nums text-right text-slate-800 dark:text-zinc-200 font-medium">
                    {createdInvoice.payments
                      .map(p => `${String(p.mode).toUpperCase()} ₹${Number(p.amount || 0).toLocaleString('en-IN')}`)
                      .join(' + ')}
                  </span>
                </div>
              )}
              <div className="flex justify-between text-slate-600 dark:text-zinc-400 pt-1.5 border-t border-slate-200 dark:border-white/[0.08]">
                <span>Grand Total / Paid</span>
                <span className="font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
                  ₹{createdInvoice.grandTotal.toFixed(2)} / ₹{createdInvoice.paidAmount.toFixed(2)}
                </span>
              </div>
              {createdInvoice.pendingDue > 0 && (
                <div className="flex justify-between text-amber-600 dark:text-amber-400">
                  <span>Pending Due</span>
                  <span className="font-bold tabular-nums">₹{createdInvoice.pendingDue.toFixed(2)}</span>
                </div>
              )}
              {(createdInvoice.notes || clinicalNotes.trim()) && (
                <div className="pt-1.5 border-t border-slate-200 dark:border-white/[0.08] text-[11px] text-slate-600 dark:text-zinc-300">
                  <span className="font-semibold text-slate-700 dark:text-zinc-200">Post-Op Care: </span>
                  <span>{createdInvoice.notes || clinicalNotes}</span>
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 @[340px]:grid-cols-2 gap-2 text-xs">
              <button
                type="button"
                onClick={printDentalDocument}
                className="py-2 px-3 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 font-semibold hover:bg-black dark:hover:bg-zinc-200 transition cursor-pointer flex items-center justify-center gap-1.5 whitespace-nowrap"
              >
                <Printer className="w-3.5 h-3.5 shrink-0" />
                <span>Print A4 Receipt</span>
              </button>

              <button
                type="button"
                onClick={handleSendWhatsAppInvoice}
                disabled={isSendingWhatsApp}
                className="py-2 px-3 rounded-xl bg-[#008069] hover:bg-[#00725c] text-white font-semibold transition shadow-xs cursor-pointer flex items-center justify-center gap-1.5 disabled:opacity-50 whitespace-nowrap"
              >
                <Send className="w-3.5 h-3.5 shrink-0" />
                <span>{isSendingWhatsApp ? 'Sending...' : 'Send WhatsApp Receipt'}</span>
              </button>
            </div>

            <div className="grid grid-cols-1 @[340px]:grid-cols-2 gap-2 text-xs">
              {onBookFollowUp && (
                <button
                  type="button"
                  onClick={() =>
                    onBookFollowUp({
                      patientName: createdInvoice.patientName,
                      patientPhone: createdInvoice.patientPhone,
                      doctorId: createdInvoice.doctorId,
                      doctorName: createdInvoice.doctorName
                    })
                  }
                  className="py-1.5 px-3 rounded-xl border border-slate-200 dark:border-white/10 hover:bg-slate-50 dark:hover:bg-[#24242B] text-slate-700 dark:text-zinc-200 font-semibold transition cursor-pointer flex items-center justify-center gap-1.5"
                >
                  <Calendar className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                  <span>Book Follow-Up</span>
                </button>
              )}

              {onCreateLabOrder && (
                <button
                  type="button"
                  onClick={() =>
                    onCreateLabOrder({
                      customerId: createdInvoice.customerId || selectedPatientId || undefined,
                      patientName: createdInvoice.patientName,
                      patientPhone: createdInvoice.patientPhone,
                      doctorName: createdInvoice.doctorName,
                      itemType: labCartItem?.procedureName || createdInvoice.lineItems?.[0]?.description,
                      toothNumbers: labCartItem?.toothNumbers || createdInvoice.lineItems?.[0]?.toothNumbers
                    })
                  }
                  className="py-1.5 px-3 rounded-xl border border-slate-200 dark:border-white/10 hover:bg-slate-50 dark:hover:bg-[#24242B] text-slate-700 dark:text-zinc-200 font-semibold transition cursor-pointer flex items-center justify-center gap-1.5"
                >
                  <Truck className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                  <span>Create Lab Order</span>
                </button>
              )}

              {onNavigateToInvoices && (
                <button
                  type="button"
                  onClick={onNavigateToInvoices}
                  className="py-1.5 px-3 rounded-xl border border-slate-200 dark:border-white/10 hover:bg-slate-50 dark:hover:bg-[#24242B] text-slate-700 dark:text-zinc-200 font-semibold transition cursor-pointer flex items-center justify-center gap-1.5"
                >
                  <FileText className="w-3.5 h-3.5 text-slate-500 dark:text-zinc-400" />
                  <span>Invoices Ledger</span>
                </button>
              )}

              <button
                type="button"
                onClick={handleResetForNewSale}
                className="py-1.5 px-3 rounded-xl border border-teal-500/30 bg-teal-500/10 hover:bg-teal-500/20 text-teal-700 dark:text-teal-300 font-semibold transition cursor-pointer flex items-center justify-center gap-1.5"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Start New Sale</span>
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    );
  };

  const renderPrintableA4Sheet = () => {
    if (!isClient || typeof document === 'undefined') return null;

    const printItems = createdInvoice
      ? (createdInvoice.lineItems || []).map((li, idx) => ({
          key: `${li.procedureCode}-${idx}`,
          description: li.description || li.procedureCode,
          toothNumbers: li.toothNumbers || [],
          quantity: li.quantity || 1,
          unitPrice: li.unitPrice || 0,
          discount: li.discount || 0,
          netAmount: li.netAmount || 0
        }))
      : cartItems.map(item => ({
          key: item.id,
          description: item.procedureName,
          toothNumbers: item.toothNumbers,
          quantity: item.quantity,
          unitPrice: item.unitPrice,
          discount: item.discount,
          netAmount: item.netAmount
        }));

    const printSubtotal = createdInvoice ? createdInvoice.totalAmount || createdInvoice.grandTotal : subtotal;
    const printDiscount = createdInvoice ? createdInvoice.discountTotal || 0 : discountTotal;
    const printGrandTotal = createdInvoice ? createdInvoice.grandTotal : grandTotal;
    const printPaid = createdInvoice ? createdInvoice.paidAmount : effectiveCollectAmount;
    const printPending = createdInvoice
      ? createdInvoice.pendingDue
      : Math.max(0, grandTotal - effectiveCollectAmount);
    const printNotes = createdInvoice?.notes || clinicalNotes.trim();
    const printDate = createdInvoice?.date
      ? new Date(createdInvoice.date).toLocaleDateString('en-IN', {
          day: '2-digit',
          month: 'short',
          year: 'numeric'
        })
      : new Date().toLocaleDateString('en-IN', {
          day: '2-digit',
          month: 'short',
          year: 'numeric'
        });

    return createPortal(
      <div className="hidden print:block dental-print-sheet bg-white text-slate-900 p-8 font-sans text-xs">
        <div className="flex justify-between items-start gap-6 pb-5 border-b border-slate-300">
          <div className="space-y-1 max-w-md">
            <h1 className="text-xl font-bold text-slate-900">{clinicHeaderName}</h1>
            <p className="text-xs font-semibold text-teal-700">
              {createdInvoice?.doctorName || doctorName || 'Attending Dentist'}
            </p>
            {(clinicRegNo || clinicGstin) && (
              <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-600 tabular-nums">
                {clinicRegNo && <span>Reg No: {clinicRegNo}</span>}
                {clinicGstin && <span>GSTIN: {clinicGstin}</span>}
              </div>
            )}
            {clinicAddress && <p className="text-[11px] text-slate-600">{clinicAddress}</p>}
            {clinicPhone && <p className="text-[11px] text-slate-600 tabular-nums">Phone: {clinicPhone}</p>}
          </div>

          <div className="text-right space-y-1">
            <div className="text-sm font-bold text-slate-900">Clinical Tax Invoice and Receipt</div>
            <div className="text-xs text-slate-600 tabular-nums">
              Invoice No:{' '}
              <strong className="text-slate-900">
                {createdInvoice?.invoiceNumber || 'Proforma Draft'}
              </strong>
            </div>
            <div className="text-xs text-slate-600 tabular-nums">Date: {printDate}</div>
            <div className="text-xs font-semibold text-teal-700">
              {printPending <= 0 && printGrandTotal > 0 ? 'Status: Paid in Full' : printPaid > 0 ? 'Status: Partial Payment' : 'Status: Pending'}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-4 py-3.5 px-4 my-4 rounded-xl bg-slate-50 border border-slate-200">
          <div>
            <span className="text-[11px] text-slate-500 block">Patient Name</span>
            <span className="font-bold text-slate-900">
              {createdInvoice?.patientName || patientName || 'Walk-in Patient'}
            </span>
          </div>
          <div>
            <span className="text-[11px] text-slate-500 block">Contact Number</span>
            <span className="font-semibold text-slate-800 tabular-nums">
              {createdInvoice?.patientPhone || patientPhone || 'Not provided'}
            </span>
          </div>
          <div>
            <span className="text-[11px] text-slate-500 block">Treating Doctor</span>
            <span className="font-semibold text-slate-800">
              {createdInvoice?.doctorName || doctorName || 'Attending Dentist'}
            </span>
          </div>
        </div>

        <table className="w-full text-left border-collapse border border-slate-200">
          <thead>
            <tr className="bg-slate-100 text-[11px] font-semibold text-slate-700 border-b border-slate-200">
              <th className="py-2 px-3 w-8">#</th>
              <th className="py-2 px-3">Procedure / Item</th>
              <th className="py-2 px-3 w-28">FDI Tooth #</th>
              <th className="py-2 px-3 w-14 text-right">Qty</th>
              <th className="py-2 px-3 w-24 text-right">Unit Fee (₹)</th>
              <th className="py-2 px-3 w-20 text-right">Disc (₹)</th>
              <th className="py-2 px-3 w-24 text-right">Amount (₹)</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {printItems.length === 0 ? (
              <tr>
                <td colSpan={7} className="py-6 text-center text-slate-500">
                  No treatments recorded
                </td>
              </tr>
            ) : (
              printItems.map((item, idx) => (
                <tr key={item.key}>
                  <td className="py-2 px-3 tabular-nums text-slate-500">{idx + 1}</td>
                  <td className="py-2 px-3 font-medium text-slate-900">{item.description}</td>
                  <td className="py-2 px-3 tabular-nums text-slate-700">
                    {item.toothNumbers.length > 0 ? `#${item.toothNumbers.join(', #')}` : 'General'}
                  </td>
                  <td className="py-2 px-3 text-right tabular-nums">{item.quantity}</td>
                  <td className="py-2 px-3 text-right tabular-nums">
                    ₹{item.unitPrice.toLocaleString('en-IN')}
                  </td>
                  <td className="py-2 px-3 text-right tabular-nums text-rose-700">
                    {item.discount > 0 ? `-₹${item.discount.toLocaleString('en-IN')}` : '0'}
                  </td>
                  <td className="py-2 px-3 text-right tabular-nums font-bold text-slate-900">
                    ₹{item.netAmount.toLocaleString('en-IN')}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>

        <div className="flex justify-between items-start gap-6 mt-5 pt-4 border-t border-slate-200">
          <div className="flex items-center gap-3">
            {printPending > 0 && printBalanceQrMatrix.length > 0 ? (
              <div className="flex items-center gap-3 p-2.5 rounded-xl border border-slate-200 bg-slate-50">
                <div className="w-20 h-20 bg-white p-1 border border-slate-200 shrink-0">
                  <svg viewBox={`0 0 ${printBalanceQrMatrix.length} ${printBalanceQrMatrix.length}`} className="w-full h-full">
                    {printBalanceQrMatrix.map((row, r) =>
                      row.map((val, c) =>
                        val ? <rect key={`${r}-${c}`} x={c} y={r} width="1" height="1" fill="#0f172a" /> : null
                      )
                    )}
                  </svg>
                </div>
                <div className="space-y-1 text-[11px]">
                  <div className="font-bold text-slate-800 flex items-center gap-1">
                    <QrCode className="w-3.5 h-3.5" />
                    <span>Scan UPI for Balance Due</span>
                  </div>
                  <div className="text-slate-600">{upiVpa}</div>
                  <div className="font-bold tabular-nums text-slate-900">
                    ₹{printPending.toLocaleString('en-IN')}
                  </div>
                </div>
              </div>
            ) : (
              <div className="space-y-1 text-[11px] text-slate-600">
                <div className="font-semibold text-slate-800">Payment Summary</div>
                {createdInvoice?.payments && createdInvoice.payments.length > 0 ? (
                  createdInvoice.payments.map((p, idx) => (
                    <div key={idx} className="tabular-nums">
                      {String(p.mode).toUpperCase()}: ₹{Number(p.amount || 0).toLocaleString('en-IN')}
                      {p.transactionRef ? ` (Ref ${p.transactionRef})` : ''}
                    </div>
                  ))
                ) : (
                  <div>No payments collected yet</div>
                )}
              </div>
            )}
          </div>

          <div className="w-64 space-y-1.5 text-xs">
            <div className="flex justify-between text-slate-600">
              <span>Subtotal</span>
              <span className="tabular-nums font-medium">₹{printSubtotal.toLocaleString('en-IN')}</span>
            </div>
            <div className="flex justify-between text-slate-600">
              <span>Healthcare GST (Exempt 0%)</span>
              <span className="tabular-nums font-medium">₹0.00</span>
            </div>
            {printDiscount > 0 && (
              <div className="flex justify-between text-rose-700">
                <span>Bill Discount</span>
                <span className="tabular-nums font-medium">-₹{printDiscount.toLocaleString('en-IN')}</span>
              </div>
            )}
            <div className="flex justify-between pt-1.5 border-t border-slate-300 font-bold text-sm text-slate-900">
              <span>Grand Total</span>
              <span className="tabular-nums">₹{printGrandTotal.toLocaleString('en-IN')}</span>
            </div>
            <div className="flex justify-between text-emerald-700 font-semibold">
              <span>Amount Paid</span>
              <span className="tabular-nums">₹{printPaid.toLocaleString('en-IN')}</span>
            </div>
            {printPending > 0 && (
              <div className="flex justify-between text-amber-700 font-bold">
                <span>Balance Due</span>
                <span className="tabular-nums">₹{printPending.toLocaleString('en-IN')}</span>
              </div>
            )}
          </div>
        </div>

        {printNotes && (
          <div className="mt-5 p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
            <div className="font-bold text-slate-800">Post-Operative Care and Clinical Instructions</div>
            <p className="text-xs text-slate-700 whitespace-pre-line">{printNotes}</p>
          </div>
        )}

        <div className="mt-8 pt-6 border-t border-slate-200 flex justify-between items-end text-[11px] text-slate-500">
          <div>
            <p className="font-semibold text-slate-700">Thank you for visiting {clinicHeaderName}</p>
            {clinicPhone && <p className="tabular-nums">Clinic Desk: {clinicPhone}</p>}
          </div>
          <div className="text-right space-y-1">
            <div className="h-8 border-b border-dashed border-slate-400 w-44 ml-auto" />
            <p className="font-bold text-slate-800">{createdInvoice?.doctorName || doctorName || 'Attending Dentist'}</p>
            <p>Authorized Clinical Signatory</p>
          </div>
        </div>
      </div>,
      document.body
    );
  };

  return (
    <MotionConfig reducedMotion="user">
      <div className="@container w-full min-w-0 flex-1 flex flex-col h-full bg-transparent select-none overflow-hidden font-sans">
        {/* POS Header (omitted when mounted inside DentalHubView to avoid duplicate title) */}
        {!hideHeader && (
          <div className="pb-3 shrink-0 flex items-center justify-between gap-3 border-b border-slate-200/60 dark:border-white/10">
            <div>
              <h1 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white">
                Point of Sale
              </h1>
              <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
                {clinicTitle}
              </p>
            </div>

            <div className="flex items-center gap-2">
              {onNavigateToInvoices && (
                <button
                  type="button"
                  onClick={onNavigateToInvoices}
                  className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white dark:bg-[#1C1C22] border border-slate-200/80 dark:border-white/10 text-xs font-medium text-slate-700 dark:text-zinc-200 hover:bg-slate-50 dark:hover:bg-[#24242B] transition cursor-pointer"
                >
                  <FileText className="w-3.5 h-3.5 text-slate-500 dark:text-zinc-400" />
                  <span>Invoices</span>
                </button>
              )}

              <button
                type="button"
                onClick={handleResetForNewSale}
                className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white dark:bg-[#1C1C22] border border-slate-200/80 dark:border-white/10 text-xs font-medium text-slate-700 dark:text-zinc-200 hover:bg-slate-50 dark:hover:bg-[#24242B] transition cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5 text-slate-500 dark:text-zinc-400" />
                <span>New Sale</span>
              </button>
            </div>
          </div>
        )}

        {/* Inline Status / Error Notice */}
        {statusNotice && (
          <div className="pb-3 shrink-0">
            <div
              role={statusNotice.type === 'error' ? 'alert' : 'status'}
              className={`max-w-7xl mx-auto px-3 py-2 rounded-xl border text-xs flex items-center justify-between gap-3 ${
                statusNotice.type === 'error'
                  ? 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800/60 text-rose-800 dark:text-rose-200'
                  : 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800/60 text-emerald-800 dark:text-emerald-200'
              }`}
            >
              <div className="flex items-center gap-2 min-w-0">
                {statusNotice.type === 'error' ? (
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                ) : (
                  <Check className="w-3.5 h-3.5 shrink-0" />
                )}
                <span className="font-medium truncate">{statusNotice.message}</span>
              </div>
              <button
                type="button"
                onClick={() => setStatusNotice(null)}
                className="p-0.5 rounded-lg hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer shrink-0"
                aria-label="Dismiss notice"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}

        {/* RESPONSIVE CHECKOUT TERMINAL */}
        <div className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden">
          <div className="hidden @[840px]:grid @[840px]:grid-cols-12 gap-4 max-w-7xl mx-auto items-start">
            <div className="@[840px]:col-span-7 space-y-3.5 min-w-0">
              {renderPatientSection()}
              {renderCatalogSection()}
            </div>

            <div className="@[840px]:col-span-5 @[840px]:sticky @[840px]:top-4 space-y-3.5 min-w-0">
              {renderCartSection()}
              {renderPaymentAndVerificationSection()}
              {renderInvoiceReceiptSection()}
            </div>
          </div>

          {/* COMPACT / 2-STEP POS WORKFLOW (< 840px container width) */}
          <div className="@[840px]:hidden flex flex-col space-y-3.5 w-full max-w-2xl mx-auto pb-6 pt-1">
            <div className="sticky top-0 z-20">
              <DentalSegmentedControl
                equalWidth
                layoutId="dental-pos-mobile-step"
                ariaLabel="POS workflow step"
                value={mobileStep}
                onChange={setMobileStep}
                className="w-full shadow-xs"
                buttonClassName="py-2 text-xs font-bold"
                options={[
                  {
                    value: 'cart',
                    ariaLabel: `Catalog & Cart (${cartItems.length})`,
                    label: (
                      <>
                        <ShoppingBag className="w-3.5 h-3.5 shrink-0" />
                        <span>1. Catalog & Cart ({cartItems.length})</span>
                      </>
                    )
                  },
                  {
                    value: 'pay',
                    ariaLabel: `Collect ₹${grandTotal.toLocaleString('en-IN')}`,
                    label: (
                      <>
                        <CreditCard className="w-3.5 h-3.5 shrink-0" />
                        <span className="tabular-nums">
                          2. Collect (₹{grandTotal.toLocaleString('en-IN')})
                        </span>
                      </>
                    )
                  }
                ]}
              />
            </div>

            {mobileStep === 'cart' && (
              <div className="space-y-3.5">
                {renderPatientSection()}
                {renderCatalogSection()}
                {renderCartSection()}

                <div className="sticky bottom-2 z-20 @[840px]:hidden bg-white/95 dark:bg-[#1C1C22]/95 backdrop-blur-md p-3.5 rounded-2xl border border-slate-200/90 dark:border-white/10 shadow-lg flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-xs text-slate-500 dark:text-zinc-400 font-medium truncate">
                      Total Due ({cartItems.length} {cartItems.length === 1 ? 'item' : 'items'})
                    </div>
                    <div className="text-base font-bold tabular-nums text-slate-900 dark:text-white leading-tight">
                      ₹{grandTotal.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setMobileStep('pay')}
                    className="px-4 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold transition shadow-xs flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <span>Proceed to Pay</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            )}

            {mobileStep === 'pay' && (
              <div className="space-y-3.5">
                <div className="flex items-center justify-between px-1">
                  <button
                    type="button"
                    onClick={() => setMobileStep('cart')}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white dark:bg-[#1C1C22] border border-slate-200/80 dark:border-white/10 text-xs font-semibold text-slate-700 dark:text-zinc-200 hover:bg-slate-50 dark:hover:bg-[#24242B] transition cursor-pointer shadow-2xs whitespace-nowrap shrink-0"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    <span>Back to Cart ({cartItems.length})</span>
                  </button>
                  <span className="text-xs tabular-nums font-bold text-teal-600 dark:text-teal-400 whitespace-nowrap">
                    {cartItems.length} {cartItems.length === 1 ? 'item' : 'items'}
                  </span>
                </div>

                {renderPaymentAndVerificationSection()}
                {renderInvoiceReceiptSection()}
              </div>
            )}
          </div>
        </div>
      </div>
      {renderPrintableA4Sheet()}
    </MotionConfig>
  );
};

export default PointOfSaleView;
