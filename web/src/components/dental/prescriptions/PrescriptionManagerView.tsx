'use client';

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { MotionConfig, motion, AnimatePresence } from 'framer-motion';
import { DentalPrescription, DentalPrescriptionItem, DentalPatientEMR } from '@/types/dental';
import { useBranch } from '@/context/BranchContext';
import { apiClient } from '@/lib/api';
import {
  DENTAL_INPUT_CLASS,
  DENTAL_CHECKBOX_CLASS,
  DENTAL_ROW_CTA_CLASS,
  downloadCsvFile,
  printDentalDocument
} from '@/components/dental/shared/DentalMotionAndUI';
import { DentalSelect } from '@/components/dental/shared/DentalSelect';
import { DentalSplitInspector } from '@/components/dental/shared/DentalInspectorContext';
import {
  DentalActionMenu,
  DentalActionMenuItem
} from '@/components/dental/shared/DentalActionPopover';
import { DentalKpiCard, DentalKpiStrip } from '@/components/dental/shared/DentalKpiStrip';
import { DentalPagedForm, DentalPagedFormBlock } from '@/components/dental/shared/DentalPagedForm';
import { DentalConfirmDialog } from '@/components/dental/shared/DentalConfirmPopover';
import {
  DentalAdaptiveFilterDrawer,
  DentalFilterDisclosureSection,
  DentalFiltersToggleButton,
  DentalListPagination,
  DentalToolbarBar,
  DentalToolbarOverflowMenu,
  DentalToolbarPrimaryButton,
  DentalToolbarSearch,
  DentalViewMode,
  paginateDentalItems,
  useDentalDynamicPageSize,
  useDentalFilterController
} from '@/components/dental/shared/DentalToolbarPrimitives';
import {
  Plus,
  Printer,
  Share2,
  AlertTriangle,
  CheckCircle2,
  Trash2,
  RefreshCw,
  Pill,
  X,
  Send,
  ExternalLink,
  AlertCircle,
  Copy,
  Download,
  MessageCircle,
  Eye,
  PanelLeftClose,
  Table as TableIcon,
  LayoutGrid,
} from 'lucide-react';

interface PrescriptionManagerViewProps {
  prescriptions: DentalPrescription[];
  patients: DentalPatientEMR[];
  clinicName?: string;
  branchId?: string;
  loading?: boolean;
  showKpiWidgets?: boolean;
  onRefresh?: () => void;
  onCreatePrescription: (payload: Record<string, unknown>) => Promise<boolean>;
  activePatient?: {
    customerId: string;
    patientName: string;
    patientPhone: string;
    doctorName?: string;
  } | null;
  onOpenWhatsApp?: (patient: {
    customerId?: string;
    name: string;
    phone: string;
  }) => void;
}

interface StaffMemberLike {
  _id?: string;
  id?: string;
  staffId?: string;
  name?: string;
  role?: string;
  registrationNumber?: string;
  regNo?: string;
  licenseNumber?: string;
  specialization?: string;
}

function mapStaffToDoctorOption(s: StaffMemberLike): DoctorOption {
  return {
    id: s._id || s.id || s.staffId || s.name || 'attending_doctor',
    name: s.name || 'Attending Dentist',
    regNo: s.registrationNumber || s.regNo || s.licenseNumber || 'Registered Dental Practitioner',
    specialization: s.specialization || ''
  };
}

function getRxErrorInfo(err: unknown, fallback: string): { code?: string; message: string } {
  if (err && typeof err === 'object') {
    const obj = err as { code?: unknown; message?: unknown };
    return {
      code: typeof obj.code === 'string' ? obj.code : undefined,
      message: typeof obj.message === 'string' && obj.message ? obj.message : fallback
    };
  }
  return { message: fallback };
}

interface DoctorOption {
  id: string;
  name: string;
  regNo: string;
  specialization?: string;
}

// Common Indian Dental Drug Presets
const DENTAL_DRUG_PRESETS: Array<{
  label: string;
  item: DentalPrescriptionItem;
  isPenicillin: boolean;
}> = [
  {
    label: 'Augmentin 625mg',
    item: {
      medicineName: 'Augmentin 625mg Tab',
      genericComposition: 'Amoxicillin 500mg + Clavulanic Acid 125mg',
      dosage: '1 Tab TID (Every 8h)',
      duration: '5 Days',
      instructions: 'Take after meals and complete full 5-day course'
    },
    isPenicillin: true
  },
  {
    label: 'Zerodol-SP',
    item: {
      medicineName: 'Zerodol-SP Tab',
      genericComposition: 'Aceclofenac 100mg + Paracetamol 325mg + Serratiopeptidase 15mg',
      dosage: '1 Tab BID (Morning & Night)',
      duration: '3 Days',
      instructions: 'Take strictly after food for pain and anti-inflammatory relief'
    },
    isPenicillin: false
  },
  {
    label: 'Pantocid 40mg',
    item: {
      medicineName: 'Pantocid 40mg Cap',
      genericComposition: 'Pantoprazole 40mg',
      dosage: '1 Cap OD (Morning)',
      duration: '5 Days',
      instructions: 'Take 30 minutes before breakfast on an empty stomach'
    },
    isPenicillin: false
  },
  {
    label: 'Clohex Plus Mouthwash',
    item: {
      medicineName: 'Clohex Plus 0.2% Oral Rinse',
      genericComposition: 'Chlorhexidine Gluconate 0.2%',
      dosage: '10ml Rinse BID',
      duration: '14 Days',
      instructions:
        'Swish vigorously for 60 seconds after brushing and avoid rinsing with water for 30 mins'
    },
    isPenicillin: false
  },
  {
    label: 'Dalacin C 300mg (Penicillin Safe)',
    item: {
      medicineName: 'Dalacin C 300mg Cap',
      genericComposition: 'Clindamycin Hydrochloride 300mg',
      dosage: '1 Cap TID (Every 8h)',
      duration: '5 Days',
      instructions: 'Safe alternative for penicillin-allergic patients, take with a full glass of water'
    },
    isPenicillin: false
  },
  {
    label: 'Flagyl 400mg',
    item: {
      medicineName: 'Flagyl 400mg Tab',
      genericComposition: 'Metronidazole 400mg',
      dosage: '1 Tab TID',
      duration: '5 Days',
      instructions: 'For deep periodontal or anaerobic infection, strictly avoid alcohol'
    },
    isPenicillin: false
  }
];

export const PrescriptionManagerView: React.FC<PrescriptionManagerViewProps> = ({
  prescriptions,
  patients,
  clinicName = 'Dental Clinic',
  branchId: propBranchId,
  loading = false,
  showKpiWidgets = true,
  onRefresh,
  onCreatePrescription,
  activePatient,
  onOpenWhatsApp
}) => {
  const { branches, currentBranch, selectedBranchId, staff: branchStaff } = useBranch();
  const activeBranchId = propBranchId || selectedBranchId || currentBranch?.id || '';
  const activeBranch =
    branches.find(b => b.id === activeBranchId || (b as { _id?: string })._id === activeBranchId) ||
    currentBranch;

  const [isComposerOpen, setIsComposerOpen] = useState(false);
  const [viewingRx, setViewingRx] = useState<DentalPrescription | null>(null);
  const [refillSourceId, setRefillSourceId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [allergyFilter, setAllergyFilter] = useState<'all' | 'penicillin'>('all');
  const [doctorFilter, setDoctorFilter] = useState<string>('All');
  const [sortBy, setSortBy] = useState<'recent' | 'patient_az'>('recent');
  const [viewMode, setViewMode] = useState<DentalViewMode>('table');
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [openFilterSections, setOpenFilterSections] = useState({
    safety: true,
    doctor: true,
    sort: true
  });

  const [banner, setBanner] = useState<{
    type: 'success' | 'error';
    text: string;
    url?: string;
  } | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [sendingRxId, setSendingRxId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const showBanner = useCallback(
    (type: 'success' | 'error', text: string, url?: string) => {
      setBanner({ type, text, url });
      setTimeout(() => {
        setBanner(prev => (prev?.text === text ? null : prev));
      }, 4500);
    },
    []
  );

  // Doctors loaded from live /api/dental/staff
  const [doctors, setDoctors] = useState<DoctorOption[]>([]);
  const [selectedDoctor, setSelectedDoctor] = useState<DoctorOption>({
    id: '',
    name: '',
    regNo: ''
  });

  useEffect(() => {
    let mounted = true;
    const loadDoctors = async () => {
      try {
        const query =
          activeBranchId && activeBranchId !== 'all'
            ? `?branchId=${encodeURIComponent(activeBranchId)}`
            : '';
        const res = await apiClient(`/api/dental/staff${query}`);
        const list: StaffMemberLike[] = Array.isArray(res?.staff) ? res.staff : [];
        const docList: DoctorOption[] = list
          .filter(
            s =>
              !s.role ||
              ['doctor', 'dentist', 'specialist', 'admin'].includes(String(s.role).toLowerCase()) ||
              String(s.name || '').toLowerCase().startsWith('dr')
          )
          .map(mapStaffToDoctorOption);

        if (mounted && docList.length > 0) {
          setDoctors(docList);
          setSelectedDoctor(prev =>
            prev.id && docList.some(d => d.id === prev.id) ? prev : docList[0]
          );
        } else if (mounted && branchStaff && branchStaff.length > 0) {
          const fallbackDocs: DoctorOption[] = (branchStaff as StaffMemberLike[]).map(
            mapStaffToDoctorOption
          );
          setDoctors(fallbackDocs);
          setSelectedDoctor(prev => (prev.id ? prev : fallbackDocs[0]));
        }
      } catch {
        if (mounted && branchStaff && branchStaff.length > 0) {
          const fallbackDocs: DoctorOption[] = (branchStaff as StaffMemberLike[]).map(
            mapStaffToDoctorOption
          );
          setDoctors(fallbackDocs);
          setSelectedDoctor(prev => (prev.id ? prev : fallbackDocs[0]));
        }
      }
    };
    loadDoctors();
    return () => {
      mounted = false;
    };
  }, [activeBranchId, branchStaff]);

  // Composer State (intentionally initialized empty, no silent clinical defaults)
  const activePatientId = activePatient?.customerId || '';
  const [customerSelection, setCustomerSelection] = useState<{
    forActiveId: string;
    customerId: string;
  }>({
    forActiveId: activePatientId,
    customerId: activePatientId
  });

  const selectedCustomerId =
    customerSelection.forActiveId === activePatientId
      ? customerSelection.customerId
      : activePatientId;

  const setSelectedCustomerId = useCallback(
    (customerId: string) => {
      setCustomerSelection({
        forActiveId: activePatientId,
        customerId
      });
    },
    [activePatientId]
  );

  const [diagnosis, setDiagnosis] = useState('');
  const [clinicalFindings, setClinicalFindings] = useState('');
  const [rxItems, setRxItems] = useState<DentalPrescriptionItem[]>([]);
  const [customMed, setCustomMed] = useState<DentalPrescriptionItem>({
    medicineName: '',
    genericComposition: '',
    dosage: '1 Tab BID',
    duration: '5 Days',
    instructions: 'After food'
  });
  const [overrideAllergy, setOverrideAllergy] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [contraindicationError, setContraindicationError] = useState<string | null>(null);

  // Batch Multi-Select & Delete State
  const [selectedRxIds, setSelectedRxIds] = useState<string[]>([]);
  const [isBatchDeleteModalOpen, setIsBatchDeleteModalOpen] = useState(false);
  const [batchDeleteAnchorEl, setBatchDeleteAnchorEl] = useState<HTMLElement | null>(null);
  const [isSubmittingBatchDelete, setIsSubmittingBatchDelete] = useState(false);

  // Selected Patient Details (never fall back silently to patients[0])
  const selectedPatient =
    patients.find(p => p.customerId === selectedCustomerId) ||
    (activePatient && activePatient.customerId === selectedCustomerId
      ? ({
          _id: activePatient.customerId,
          customerId: activePatient.customerId,
          name: activePatient.patientName,
          phone: activePatient.patientPhone,
          medicalAlerts: [],
          totalVisits: 0,
          totalBilled: 0,
          pendingDue: 0,
          activeTreatmentsCount: 0,
          teethSummary: ''
        } as DentalPatientEMR)
      : undefined);

  const hasPenicillinAllergy =
    selectedPatient?.medicalAlerts?.some(a => a.toLowerCase().includes('penicillin')) || false;

  const hasPenicillinItem = rxItems.some(i => {
    const med = i.medicineName.toLowerCase();
    const gen = (i.genericComposition || '').toLowerCase();
    return med.includes('amox') || med.includes('augmentin') || gen.includes('amoxicillin');
  });

  const showAllergyWarning = hasPenicillinAllergy && hasPenicillinItem;

  const handleOpenBlankComposer = () => {
    setViewingRx(null);
    setRefillSourceId(null);
    setFormError(null);
    setContraindicationError(null);
    setOverrideAllergy(false);
    setDiagnosis('');
    setClinicalFindings('');
    setRxItems([]);
    setSelectedCustomerId(activePatient?.customerId || '');
    if (activePatient?.doctorName && doctors.length > 0) {
      const matchedDoc = doctors.find(d => d.name === activePatient.doctorName);
      if (matchedDoc) setSelectedDoctor(matchedDoc);
    }
    setIsComposerOpen(true);
  };

  const handleDuplicateRx = (rx: DentalPrescription) => {
    setViewingRx(null);
    setFormError(null);
    setContraindicationError(null);
    setOverrideAllergy(false);
    setRefillSourceId(rx._id || rx.customerId || 'refill');
    setSelectedCustomerId(rx.customerId || '');
    const matchedDoc = doctors.find(d => d.id === rx.doctorId || d.name === rx.doctorName);
    if (matchedDoc) setSelectedDoctor(matchedDoc);
    setDiagnosis(rx.diagnosis || '');
    setClinicalFindings(rx.clinicalFindings || '');
    setRxItems((rx.items || []).map(item => ({ ...item })));
    setIsComposerOpen(true);
  };

  const handleAddPreset = (preset: (typeof DENTAL_DRUG_PRESETS)[0]) => {
    setRxItems(prev => {
      if (prev.some(i => i.medicineName === preset.item.medicineName)) return prev;
      return [...prev, { ...preset.item }];
    });
  };

  const handleAddQuickRegimen = (kind: 'analgesic' | 'antibiotic' | 'rinse') => {
    if (kind === 'analgesic') {
      const analgesic = DENTAL_DRUG_PRESETS.find(p => p.label.includes('Zerodol'));
      if (analgesic) handleAddPreset(analgesic);
      return;
    }
    if (kind === 'rinse') {
      const rinse = DENTAL_DRUG_PRESETS.find(p => p.label.includes('Clohex'));
      if (rinse) handleAddPreset(rinse);
      return;
    }
    const antibiotic = hasPenicillinAllergy
      ? DENTAL_DRUG_PRESETS.find(p => p.label.includes('Dalacin'))
      : DENTAL_DRUG_PRESETS.find(p => p.label.includes('Augmentin'));
    if (antibiotic) handleAddPreset(antibiotic);
  };

  const handleAddCustomMedicine = () => {
    if (!customMed.medicineName.trim()) {
      setFormError('Enter a medicine name before adding a custom entry');
      return;
    }
    setFormError(null);
    setRxItems(prev => [...prev, { ...customMed, medicineName: customMed.medicineName.trim() }]);
    setCustomMed({
      medicineName: '',
      genericComposition: '',
      dosage: '1 Tab BID',
      duration: '5 Days',
      instructions: 'After food'
    });
  };

  const handleRemoveItem = (index: number) => {
    setRxItems(prev => prev.filter((_, idx) => idx !== index));
  };

  const handleSavePrescription = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setContraindicationError(null);

    if (!selectedPatient) {
      setFormError('Select a patient from the directory before issuing a prescription');
      return;
    }
    if (!diagnosis.trim()) {
      setFormError('Enter a clinical diagnosis before issuing a prescription');
      return;
    }
    if (rxItems.length === 0) {
      setFormError('Add at least one medication to the prescription');
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        branchId: activeBranchId && activeBranchId !== 'all' ? activeBranchId : 'branch_calicut',
        customerId: selectedPatient.customerId,
        patientName: selectedPatient.name,
        patientPhone: selectedPatient.phone,
        patientAge: selectedPatient.age,
        patientGender: selectedPatient.gender,
        doctorId: selectedDoctor.id || 'attending_doctor',
        doctorName: selectedDoctor.name || 'Attending Dentist',
        doctorRegNo: selectedDoctor.regNo || 'Registered',
        diagnosis: diagnosis.trim(),
        clinicalFindings: clinicalFindings.trim(),
        items: rxItems,
        allergiesNoted: selectedPatient.medicalAlerts || [],
        overrideAllergyWarning: overrideAllergy
      };

      const success = await onCreatePrescription(payload);
      if (success) {
        setIsComposerOpen(false);
        setRefillSourceId(null);
        setOverrideAllergy(false);
        showBanner('success', `Prescription issued for ${selectedPatient.name}`);
      }
    } catch (err: unknown) {
      const info = getRxErrorInfo(err, 'Failed to save prescription');
      if (info.code === 'PENICILLIN_ALLERGY_WARNING' || info.message.includes('Penicillin')) {
        setContraindicationError(
          info.message || 'Contraindication detected: Patient has a documented Penicillin allergy'
        );
      } else {
        setFormError(info.message);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleSendRxWhatsApp = async (rx: DentalPrescription) => {
    if (!rx._id) return;
    setSendingRxId(rx._id);
    try {
      const res = await apiClient(`/api/dental/prescriptions/${rx._id}/send-whatsapp`, {
        method: 'POST',
        body: JSON.stringify({})
      });
      const dispatchNote = res?.dispatchedLive
        ? `Rx PDF dispatched via WhatsApp to ${rx.patientName}`
        : `Rx PDF generated and queued for ${rx.patientName}`;
      showBanner('success', dispatchNote, res?.pdfUrl);
    } catch (err: unknown) {
      showBanner('error', getRxErrorInfo(err, 'Failed to send Rx PDF via WhatsApp').message);
    } finally {
      setSendingRxId(null);
    }
  };

  const handleCopyRxText = async (rx: DentalPrescription) => {
    const text = `*${displayClinicName}*\n*Prescription for ${rx.patientName}*\nDoctor: ${rx.doctorName}\nDiagnosis: ${rx.diagnosis}\n\n*Medications:*\n${rx.items
      .map(
        (i, idx) =>
          `${idx + 1}. ${i.medicineName} - ${i.dosage} x ${i.duration}${
            i.instructions ? ` (${i.instructions})` : ''
          }`
      )
      .join('\n')}`;
    try {
      await navigator.clipboard.writeText(text);
      showBanner('success', 'Copied Rx summary to clipboard');
    } catch {
      showBanner('error', 'Clipboard write permission unavailable');
    }
  };

  const doctorFilterOptions = useMemo(() => {
    const names = new Set<string>();
    prescriptions.forEach(p => {
      if (p.doctorName) names.add(p.doctorName);
    });
    return ['All', ...Array.from(names)];
  }, [prescriptions]);

  const rxStats = useMemo(() => {
    const penicillinCount = prescriptions.filter(p =>
      (p.allergiesNoted || []).some(a => a.toLowerCase().includes('penicillin'))
    ).length;
    const totalMedications = prescriptions.reduce((sum, p) => sum + (p.items?.length || 0), 0);
    const uniquePatients = new Set(prescriptions.map(p => p.customerId || p.patientName)).size;
    return { penicillinCount, totalMedications, uniquePatients };
  }, [prescriptions]);

  const filteredPrescriptions = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    const list = prescriptions.filter(p => {
      if (
        allergyFilter === 'penicillin' &&
        !(p.allergiesNoted || []).some(a => a.toLowerCase().includes('penicillin'))
      ) {
        return false;
      }
      if (doctorFilter !== 'All' && p.doctorName !== doctorFilter) {
        return false;
      }
      if (!q) return true;
      return (
        p.patientName.toLowerCase().includes(q) ||
        p.diagnosis.toLowerCase().includes(q) ||
        p.patientPhone.includes(q) ||
        (p.doctorName || '').toLowerCase().includes(q)
      );
    });

    return [...list].sort((a, b) => {
      if (sortBy === 'patient_az') return (a.patientName || '').localeCompare(b.patientName || '');
      return new Date(b.date || 0).getTime() - new Date(a.date || 0).getTime();
    });
  }, [prescriptions, allergyFilter, doctorFilter, searchQuery, sortBy]);

  const isInspectorOpen = isComposerOpen || Boolean(viewingRx);

  const filterController = useDentalFilterController(
    'tharo_dental_rx_rail_open',
    true,
    isInspectorOpen
  );
  const dynamicPageSize = useDentalDynamicPageSize({
    viewMode,
    isFilterRailDocked: filterController.isInlineDocked,
    isRightInspectorOpen: isInspectorOpen,
    hasKpiRow: showKpiWidgets,
    gridCardHeight: 205
  });
  const { pagedItems: pagedPrescriptions, safePage: safeRxPage } = paginateDentalItems(
    filteredPrescriptions,
    currentPage,
    dynamicPageSize
  );
  const activeRxFilterCount =
    (allergyFilter !== 'all' ? 1 : 0) +
    (doctorFilter !== 'All' ? 1 : 0) +
    (sortBy !== 'recent' ? 1 : 0);

  const handleResetRxFilters = () => {
    setSearchQuery('');
    setAllergyFilter('all');
    setDoctorFilter('All');
    setSortBy('recent');
    setCurrentPage(1);
  };

  const handleExportRxCsv = () => {
    const headers = [
      'Date',
      'Patient Name',
      'Patient Phone',
      'Doctor',
      'Reg No',
      'Diagnosis',
      'Clinical Findings',
      'Medications',
      'Allergies Noted'
    ];
    const rows = filteredPrescriptions.map(rx => [
      new Date(rx.date).toLocaleDateString('en-IN'),
      rx.patientName,
      rx.patientPhone,
      rx.doctorName,
      rx.doctorRegNo,
      rx.diagnosis,
      rx.clinicalFindings || '',
      rx.items.map(i => `${i.medicineName} (${i.dosage}, ${i.duration})`).join(' | '),
      (rx.allergiesNoted || []).join('; ')
    ]);
    downloadCsvFile('dental-prescriptions', headers, rows);
    showBanner('success', `Exported ${filteredPrescriptions.length} prescription records to CSV`);
  };

  const toggleSelectRx = (id: string) => {
    setSelectedRxIds(prev => (prev.includes(id) ? prev.filter(item => item !== id) : [...prev, id]));
  };

  const isAllRxSelected =
    filteredPrescriptions.length > 0 &&
    filteredPrescriptions.every(rx => rx._id && selectedRxIds.includes(rx._id));
  const isSomeRxSelected = selectedRxIds.length > 0 && !isAllRxSelected;

  const toggleSelectAllRx = () => {
    const allIds = filteredPrescriptions.map(rx => rx._id).filter(Boolean) as string[];
    if (isAllRxSelected) {
      setSelectedRxIds(prev => prev.filter(id => !allIds.includes(id)));
    } else {
      setSelectedRxIds(prev => Array.from(new Set([...prev, ...allIds])));
    }
  };

  const handleDeleteSingleRx = async (rx: DentalPrescription) => {
    if (!rx._id) return;
    setDeletingId(rx._id);
    try {
      await apiClient(`/api/dental/prescriptions/${rx._id}`, { method: 'DELETE' });
      setSelectedRxIds(prev => prev.filter(id => id !== rx._id));
      if (viewingRx?._id === rx._id) setViewingRx(null);
      showBanner('success', `Deleted prescription for ${rx.patientName}`);
      onRefresh?.();
    } catch (err: unknown) {
      showBanner('error', getRxErrorInfo(err, 'Could not delete prescription').message);
    } finally {
      setDeletingId(null);
    }
  };

  const handleBatchDeleteRx = async () => {
    if (selectedRxIds.length === 0) return;
    setIsSubmittingBatchDelete(true);
    try {
      await apiClient('/api/dental/prescriptions/batch-delete', {
        method: 'POST',
        body: JSON.stringify({ ids: selectedRxIds })
      });
      if (viewingRx && viewingRx._id && selectedRxIds.includes(viewingRx._id)) {
        setViewingRx(null);
      }
      const deletedCount = selectedRxIds.length;
      setSelectedRxIds([]);
      setIsBatchDeleteModalOpen(false);
      showBanner('success', `Deleted ${deletedCount} prescription records`);
      onRefresh?.();
    } catch (err: unknown) {
      showBanner('error', getRxErrorInfo(err, 'Could not delete selected prescriptions').message);
    } finally {
      setIsSubmittingBatchDelete(false);
    }
  };

  const displayClinicName = activeBranch?.name
    ? `${clinicName} · ${activeBranch.name}`
    : clinicName;
  const branchContactLine = [
    activeBranch?.address || activeBranch?.city,
    activeBranch?.phone ? `Ph: ${activeBranch.phone}` : ''
  ]
    .filter(Boolean)
    .join(' | ');

  const buildRowActionMenu = (rx: DentalPrescription): DentalActionMenuItem[] => {
    const isSending = Boolean(rx._id && sendingRxId === rx._id);
    return [
      {
        id: 'send-wa-pdf',
        label: isSending ? 'Sending PDF' : 'Send WhatsApp',
        icon: <Send className="w-3.5 h-3.5" />,
        hidden: !rx._id,
        disabled: isSending,
        onClick: () => handleSendRxWhatsApp(rx)
      },
      {
        id: 'open-wa-chat',
        label: 'Open Patient Chat',
        icon: <MessageCircle className="w-3.5 h-3.5" />,
        hidden: !onOpenWhatsApp,
        onClick: () =>
          onOpenWhatsApp?.({
            customerId: rx.customerId,
            name: rx.patientName,
            phone: rx.patientPhone
          })
      },
      {
        id: 'duplicate-refill',
        label: 'Duplicate / Refill',
        icon: <Copy className="w-3.5 h-3.5" />,
        onClick: () => handleDuplicateRx(rx)
      },
      {
        id: 'print-rx',
        label: 'Print Rx',
        icon: <Printer className="w-3.5 h-3.5" />,
        onClick: () => {
          setIsComposerOpen(false);
          setViewingRx(rx);
          setTimeout(() => {
            printDentalDocument();
          }, 180);
        }
      },
      {
        id: 'delete-rx',
        label: 'Delete',
        icon: <Trash2 className="w-3.5 h-3.5" />,
        variant: 'danger',
        requireConfirm: true,
        confirmLabel: 'Confirm Delete',
        hidden: !rx._id,
        disabled: deletingId === rx._id,
        onClick: () => handleDeleteSingleRx(rx)
      }
    ];
  };

  const inspectorPanelKey = isComposerOpen
    ? refillSourceId
      ? `compose-refill-${refillSourceId}`
      : 'compose'
    : viewingRx
    ? `view-${viewingRx._id || viewingRx.customerId}-${viewingRx.date}`
    : 'closed';

  const inspectorTitle = isComposerOpen
    ? refillSourceId
      ? 'Duplicate / Refill Rx'
      : 'Write New Prescription'
    : viewingRx
    ? `Rx · ${viewingRx.patientName}`
    : '';

  const inspectorSubtitle = isComposerOpen
    ? 'Indian dental pharmacopeia with automatic allergy cross-check'
    : viewingRx
    ? `${viewingRx.doctorName} · ${new Date(viewingRx.date).toLocaleDateString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric'
      })}`
    : undefined;

  const inspectorFooter =
    !isComposerOpen && viewingRx ? (
      <div className="space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => printDentalDocument()}
            className="flex-1 px-3 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-semibold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Print Rx</span>
          </button>
          {viewingRx._id && (
            <button
              type="button"
              disabled={sendingRxId === viewingRx._id}
              onClick={() => handleSendRxWhatsApp(viewingRx)}
              className="flex-1 px-3 py-2 rounded-xl bg-[#1C1C22] dark:bg-white text-white dark:text-slate-900 hover:bg-black dark:hover:bg-zinc-200 disabled:opacity-50 font-semibold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Send className="w-3.5 h-3.5" />
              <span>{sendingRxId === viewingRx._id ? 'Sending' : 'Send via WhatsApp'}</span>
            </button>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => handleCopyRxText(viewingRx)}
            className="flex-1 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-white/10 hover:bg-slate-100 dark:hover:bg-white/5 text-slate-700 dark:text-zinc-200 font-semibold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Share2 className="w-3.5 h-3.5" />
            <span>Copy Text</span>
          </button>
          <button
            type="button"
            onClick={() => handleDuplicateRx(viewingRx)}
            className="flex-1 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-white/10 hover:bg-slate-100 dark:hover:bg-white/5 text-slate-700 dark:text-zinc-200 font-semibold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Copy className="w-3.5 h-3.5" />
            <span>Duplicate / Refill</span>
          </button>
          {onOpenWhatsApp && (
            <button
              type="button"
              onClick={() =>
                onOpenWhatsApp({
                  customerId: viewingRx.customerId,
                  name: viewingRx.patientName,
                  phone: viewingRx.patientPhone
                })
              }
              className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-white/10 hover:bg-slate-100 dark:hover:bg-white/5 text-emerald-700 dark:text-emerald-300 font-semibold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <MessageCircle className="w-3.5 h-3.5" />
              <span>Chat</span>
            </button>
          )}
        </div>
      </div>
    ) : undefined;

  // Ensure activePatient appears in patient dropdown even if not yet in patients prop
  const composerPatients: DentalPatientEMR[] =
    activePatient?.customerId && !patients.some(p => p.customerId === activePatient.customerId)
      ? [
          {
            _id: activePatient.customerId,
            customerId: activePatient.customerId,
            name: activePatient.patientName,
            phone: activePatient.patientPhone,
            medicalAlerts: [],
            totalVisits: 0,
            totalBilled: 0,
            pendingDue: 0,
            activeTreatmentsCount: 0,
            teethSummary: ''
          },
          ...patients
        ]
      : patients;

  const composerFormBlocks: DentalPagedFormBlock[] = [
    {
      id: 'rx-patient-doctor-row',
      content: (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <div>
            <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
              Select Patient *
            </label>
            <DentalSelect
              value={selectedCustomerId}
              required
              onChange={setSelectedCustomerId}
              searchable
              searchPlaceholder="Search patient by name or phone"
              placeholder={
                composerPatients.length === 0
                  ? 'No registered patients available'
                  : 'Select patient'
              }
              ariaLabel="Select registered patient"
              disabled={composerPatients.length === 0}
              triggerClassName="w-full bg-white dark:bg-[#24242B]"
              options={composerPatients.map(p => ({
                value: p.customerId,
                label: p.name,
                sublabel: p.phone || 'No phone',
                badgeText: p.medicalAlerts.length > 0 ? `Alert: ${p.medicalAlerts[0]}` : undefined
              }))}
            />
          </div>

          <div>
            <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
              Consultant Dentist
            </label>
            <DentalSelect
              value={selectedDoctor.id}
              onChange={val => {
                const found = doctors.find(d => d.id === val);
                if (found) setSelectedDoctor(found);
              }}
              searchable={doctors.length > 5}
              searchPlaceholder="Search doctors"
              placeholder="No active staff configured"
              ariaLabel="Consultant dentist"
              disabled={doctors.length === 0}
              triggerClassName="w-full bg-white dark:bg-[#24242B]"
              options={doctors.map(doc => ({
                value: doc.id,
                label: doc.name,
                sublabel: doc.regNo ? `Reg: ${doc.regNo}` : undefined
              }))}
            />
          </div>
        </div>
      )
    },
    ...(selectedPatient && selectedPatient.medicalAlerts.length > 0
      ? [
          {
            id: 'rx-allergy-banner',
            content: (
              <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/30 flex items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                  <span className="font-semibold text-amber-900 dark:text-amber-200">
                    Medical Alerts: {selectedPatient.medicalAlerts.join(', ')}
                  </span>
                </div>
                {hasPenicillinAllergy && (
                  <span className="text-[11px] font-semibold text-rose-600 dark:text-rose-400 shrink-0">
                    Penicillin Allergy
                  </span>
                )}
              </div>
            )
          }
        ]
      : []),
    {
      id: 'rx-diagnosis-indication',
      content: (
        <div className="text-xs">
          <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
            Diagnosis or Clinical Indication *
          </label>
          <input
            type="text"
            required
            value={diagnosis}
            onChange={e => setDiagnosis(e.target.value)}
            placeholder="e.g. Acute Irreversible Pulpitis #36"
            className={`${DENTAL_INPUT_CLASS} bg-white dark:bg-[#24242B]`}
          />
        </div>
      )
    },
    {
      id: 'rx-clinical-findings',
      content: (
        <div className="text-xs">
          <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
            Clinical Examination Findings
          </label>
          <input
            type="text"
            value={clinicalFindings}
            onChange={e => setClinicalFindings(e.target.value)}
            placeholder="e.g. Tenderness on percussion, disto-occlusal cavity"
            className={`${DENTAL_INPUT_CLASS} bg-white dark:bg-[#24242B]`}
          />
        </div>
      )
    },
    {
      id: 'rx-quick-regimens',
      content: (
        <div className="space-y-1.5 text-xs">
          <div className="text-[11px] font-semibold text-slate-700 dark:text-slate-300">
            Quick Regimen Presets
          </div>
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => handleAddQuickRegimen('analgesic')}
              className="px-2.5 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-[#24242B] dark:hover:bg-[#2c2c35] text-slate-700 dark:text-slate-200 font-medium text-[11px] border border-slate-200 dark:border-white/10 transition cursor-pointer flex items-center gap-1"
            >
              <Plus className="w-3 h-3 text-teal-600 dark:text-teal-400" />
              <span>Add Analgesic</span>
            </button>
            <button
              type="button"
              onClick={() => handleAddQuickRegimen('antibiotic')}
              className="px-2.5 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-[#24242B] dark:hover:bg-[#2c2c35] text-slate-700 dark:text-slate-200 font-medium text-[11px] border border-slate-200 dark:border-white/10 transition cursor-pointer flex items-center gap-1"
            >
              <Plus className="w-3 h-3 text-teal-600 dark:text-teal-400" />
              <span>Add Antibiotic</span>
            </button>
            <button
              type="button"
              onClick={() => handleAddQuickRegimen('rinse')}
              className="px-2.5 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-[#24242B] dark:hover:bg-[#2c2c35] text-slate-700 dark:text-slate-200 font-medium text-[11px] border border-slate-200 dark:border-white/10 transition cursor-pointer flex items-center gap-1"
            >
              <Plus className="w-3 h-3 text-teal-600 dark:text-teal-400" />
              <span>Add Rinse</span>
            </button>
          </div>
        </div>
      )
    },
    {
      id: 'rx-formulary-picker',
      content: (
        <div className="text-xs">
          <DentalSelect
            value=""
            onChange={val => {
              const preset = DENTAL_DRUG_PRESETS.find(p => p.label === val);
              if (preset) handleAddPreset(preset);
            }}
            searchable
            searchPlaceholder="Search formulary medications"
            placeholder="Add formulary medication"
            ariaLabel="Add formulary medication"
            size="sm"
            triggerClassName="w-full bg-white dark:bg-[#24242B]"
            options={DENTAL_DRUG_PRESETS.map(preset => ({
              value: preset.label,
              label: preset.label,
              sublabel: `${preset.item.dosage} · ${preset.item.duration}`
            }))}
          />
        </div>
      )
    },
    {
      id: 'rx-custom-med',
      content: (
        <div className="p-3 rounded-xl bg-slate-50 dark:bg-[#121216] border border-slate-200 dark:border-white/10 space-y-2 text-xs">
          <div className="text-[11px] font-semibold text-slate-700 dark:text-slate-300">
            Add Custom Medication
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <input
              type="text"
              value={customMed.medicineName}
              onChange={e => setCustomMed({ ...customMed, medicineName: e.target.value })}
              placeholder="Medicine name"
              className={`${DENTAL_INPUT_CLASS} px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#24242B]`}
            />
            <input
              type="text"
              value={customMed.dosage}
              onChange={e => setCustomMed({ ...customMed, dosage: e.target.value })}
              placeholder="Dosage (e.g. 1 Tab BID)"
              className={`${DENTAL_INPUT_CLASS} px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#24242B]`}
            />
            <input
              type="text"
              value={customMed.duration}
              onChange={e => setCustomMed({ ...customMed, duration: e.target.value })}
              placeholder="Duration"
              className={`${DENTAL_INPUT_CLASS} px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#24242B]`}
            />
            <button
              type="button"
              onClick={handleAddCustomMedicine}
              className="px-3 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-700 text-white font-semibold cursor-pointer"
            >
              Add Medicine
            </button>
          </div>
        </div>
      )
    },
    {
      id: 'rx-medication-list',
      content: (
        <div className="space-y-2 text-xs">
          <label className="font-semibold text-slate-700 dark:text-slate-300 block">
            Prescription Items ({rxItems.length})
          </label>
          {rxItems.length === 0 ? (
            <div className="p-3 rounded-xl bg-slate-50 dark:bg-[#121216] border border-slate-200 dark:border-white/10 text-[11px] text-slate-500 dark:text-zinc-400">
              No medications added yet. Select a quick regimen or add a custom medication
            </div>
          ) : (
            <div className="space-y-2">
              {rxItems.map((item, idx) => {
                const isPenItem =
                  item.medicineName.toLowerCase().includes('amox') ||
                  item.medicineName.toLowerCase().includes('augmentin') ||
                  (item.genericComposition || '').toLowerCase().includes('amoxicillin');
                return (
                  <div
                    key={idx}
                    className={`p-3 rounded-xl border flex items-start justify-between gap-2 ${
                      isPenItem && hasPenicillinAllergy
                        ? 'bg-rose-500/10 border-rose-500/40'
                        : 'bg-slate-50 dark:bg-[#24242B] border-slate-200 dark:border-white/10'
                    }`}
                  >
                    <div className="space-y-0.5 min-w-0">
                      <div className="font-semibold text-slate-900 dark:text-white flex items-center gap-2 flex-wrap">
                        <span>{item.medicineName}</span>
                        {isPenItem && hasPenicillinAllergy && (
                          <span className="text-[11px] font-semibold text-rose-600 dark:text-rose-400 flex items-center gap-1">
                            <AlertTriangle className="w-3 h-3" />
                            <span>Contraindicated</span>
                          </span>
                        )}
                      </div>
                      {item.genericComposition && (
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                          {item.genericComposition}
                        </div>
                      )}
                      <div className="text-[11px] text-teal-700 dark:text-teal-300 tabular-nums">
                        {item.dosage} · {item.duration}
                        {item.instructions ? ` · ${item.instructions}` : ''}
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleRemoveItem(idx)}
                      className="text-slate-400 hover:text-rose-500 p-1 shrink-0 cursor-pointer"
                      aria-label={`Remove ${item.medicineName}`}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )
    },
    ...(showAllergyWarning
      ? [
          {
            id: 'rx-allergy-override',
            content: (
              <div className="p-3.5 rounded-2xl bg-rose-500/10 border border-rose-500/40 space-y-2 text-xs">
                <div className="flex items-start gap-2">
                  <AlertTriangle className="w-5 h-5 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
                  <div>
                    <div className="font-bold text-rose-700 dark:text-rose-300 text-xs">
                      Severe Clinical Contraindication Detected
                    </div>
                    <p className="text-[11px] text-rose-600 dark:text-rose-200 mt-0.5">
                      Patient has a recorded <strong>Penicillin Allergy</strong>. Prescribing Augmentin
                      or Amoxicillin risks acute anaphylaxis
                    </p>
                    <div className="text-[11px] font-semibold text-teal-700 dark:text-teal-300 mt-1">
                      Safe alternative: <strong>Dalacin C 300mg (Clindamycin)</strong> or{' '}
                      <strong>Erythromycin 500mg</strong>
                    </div>
                  </div>
                </div>

                <label className="flex items-center gap-2 pt-1.5 border-t border-rose-500/20 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={overrideAllergy}
                    onChange={e => setOverrideAllergy(e.target.checked)}
                    className={DENTAL_CHECKBOX_CLASS}
                  />
                  <span className="text-[11px] font-semibold text-rose-700 dark:text-rose-200">
                    I acknowledge the allergy risk and authorize clinical override under my registration
                  </span>
                </label>
              </div>
            )
          }
        ]
      : [])
  ];

  return (
    <MotionConfig reducedMotion="user">
      <div className="@container w-full min-w-0 flex-1 min-h-0 flex flex-col gap-3.5">
        {/* Inline Dispatch / Status Banner */}
        <AnimatePresence>
          {banner && (
            <motion.div
              initial={{ opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              className={`shrink-0 p-3 rounded-xl border flex flex-wrap items-center justify-between gap-3 text-xs ${
                banner.type === 'success'
                  ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
                  : 'bg-rose-500/10 border-rose-500/30 text-rose-700 dark:text-rose-300'
              }`}
            >
              <div className="flex items-center gap-2 font-medium">
                {banner.type === 'success' ? (
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                ) : (
                  <AlertCircle className="w-4 h-4 shrink-0" />
                )}
                <span>{banner.text}</span>
                {banner.url && (
                  <a
                    href={banner.url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 underline font-semibold ml-1"
                  >
                    <span>Open PDF</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                )}
              </div>
              <button
                type="button"
                onClick={() => setBanner(null)}
                className="p-1 rounded-lg hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
                aria-label="Dismiss notice"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Collapsible Executive Rx KPI Strip */}
        <DentalKpiStrip visible={showKpiWidgets} columns={4}>
          <DentalKpiCard
            label="Total Prescriptions"
            value={prescriptions.length}
            icon={<Pill className="w-4 h-4 text-teal-600 dark:text-teal-400" />}
            subtext="Electronic Rx records"
            onClick={handleResetRxFilters}
            isActive={false}
          />
          <DentalKpiCard
            label="Penicillin Allergy Cases"
            value={rxStats.penicillinCount}
            icon={<AlertTriangle className="w-4 h-4 text-rose-500" />}
            labelClassName="text-rose-600 dark:text-rose-400"
            valueClassName="text-rose-600 dark:text-rose-400"
            subtext="Cross-checked safety flags"
            onClick={() => {
              setAllergyFilter(prev => (prev === 'penicillin' ? 'all' : 'penicillin'));
              setCurrentPage(1);
            }}
            isActive={allergyFilter === 'penicillin'}
          />
          <DentalKpiCard
            label="Regimens Prescribed"
            value={rxStats.totalMedications}
            labelClassName="text-teal-700 dark:text-teal-400"
            valueClassName="text-teal-700 dark:text-teal-300"
            subtext="Write new prescription"
            onClick={handleOpenBlankComposer}
          />
          <DentalKpiCard
            label="Unique Patients"
            value={rxStats.uniquePatients}
            subtext={`${Math.max(0, doctorFilterOptions.length - 1)} prescribing doctors`}
            onClick={filterController.toggleFilters}
            isActive={doctorFilter !== 'All'}
          />
        </DentalKpiStrip>

        {/* Split Workspace: Adaptive Filter Drawer + Rx List/Grid + Right Split Inspector */}
        <div className="relative flex items-stretch flex-1 min-h-0 min-w-0">
          <DentalAdaptiveFilterDrawer
            mode={filterController.mode}
            isDockedOpen={filterController.isDockedOpen}
            isOverlayOpen={filterController.isOverlayOpen}
            onCloseOverlay={filterController.closeOverlay}
            ariaLabel="Prescription filters"
          >
            <div className="px-3.5 py-2.5 border-b border-slate-200/75 dark:border-white/10 flex items-center justify-between gap-2 shrink-0">
              <span className="text-xs font-semibold text-slate-900 dark:text-zinc-100">
                Filters
              </span>
              <button
                type="button"
                onClick={
                  filterController.mode === 'docked'
                    ? filterController.toggleFilters
                    : filterController.closeOverlay
                }
                aria-label="Close filters panel"
                className="w-7 h-7 rounded-lg flex items-center justify-center text-slate-500 dark:text-zinc-400 hover:bg-white/70 dark:hover:bg-white/10 hover:text-slate-900 dark:hover:text-white transition cursor-pointer"
              >
                {filterController.mode === 'docked' ? (
                  <PanelLeftClose className="w-3.5 h-3.5" />
                ) : (
                  <X className="w-3.5 h-3.5" />
                )}
              </button>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto px-3 py-2.5 space-y-3">
              <DentalToolbarSearch
                value={searchQuery}
                onChange={val => {
                  setSearchQuery(val);
                  setCurrentPage(1);
                }}
                placeholder="Search Rx patient, diagnosis..."
              />

              <DentalFilterDisclosureSection
                title="Allergy Safety"
                isOpen={openFilterSections.safety}
                onToggle={() =>
                  setOpenFilterSections(prev => ({ ...prev, safety: !prev.safety }))
                }
                summary={allergyFilter === 'penicillin' ? 'Penicillin Alerts' : 'All Patients'}
                headerAction={
                  activeRxFilterCount > 0 ? (
                    <button
                      type="button"
                      onClick={handleResetRxFilters}
                      className="text-[11px] font-semibold text-teal-700 dark:text-teal-300 hover:underline cursor-pointer"
                    >
                      Reset
                    </button>
                  ) : undefined
                }
              >
                {(
                  [
                    { id: 'all', label: 'All Prescriptions', count: prescriptions.length },
                    {
                      id: 'penicillin',
                      label: 'Penicillin Allergy',
                      count: rxStats.penicillinCount
                    }
                  ] as const
                ).map(opt => {
                  const active = allergyFilter === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        setAllergyFilter(opt.id);
                        setCurrentPage(1);
                      }}
                      className={`w-full px-2.5 py-1.5 rounded-xl text-xs font-medium flex items-center justify-between transition cursor-pointer ${
                        active
                          ? 'bg-white dark:bg-[#24242B] text-teal-700 dark:text-teal-300 font-semibold shadow-2xs'
                          : 'text-slate-600 dark:text-zinc-300 hover:bg-white/60 dark:hover:bg-white/[0.05]'
                      }`}
                    >
                      <span className="truncate">{opt.label}</span>
                      <span className="text-[11px] text-slate-400 dark:text-zinc-500 tabular-nums">
                        {opt.count}
                      </span>
                    </button>
                  );
                })}
              </DentalFilterDisclosureSection>

              <DentalFilterDisclosureSection
                title="Prescribing Doctor"
                isOpen={openFilterSections.doctor}
                onToggle={() =>
                  setOpenFilterSections(prev => ({ ...prev, doctor: !prev.doctor }))
                }
                summary={doctorFilter === 'All' ? 'All Doctors' : doctorFilter}
              >
                {doctorFilterOptions.map(doc => {
                  const active = doctorFilter === doc;
                  const count =
                    doc === 'All'
                      ? prescriptions.length
                      : prescriptions.filter(p => p.doctorName === doc).length;
                  return (
                    <button
                      key={doc}
                      type="button"
                      onClick={() => {
                        setDoctorFilter(doc);
                        setCurrentPage(1);
                      }}
                      className={`w-full px-2.5 py-1.5 rounded-xl text-xs font-medium flex items-center justify-between transition cursor-pointer ${
                        active
                          ? 'bg-white dark:bg-[#24242B] text-teal-700 dark:text-teal-300 font-semibold shadow-2xs'
                          : 'text-slate-600 dark:text-zinc-300 hover:bg-white/60 dark:hover:bg-white/[0.05]'
                      }`}
                    >
                      <span className="truncate">{doc === 'All' ? 'All Doctors' : doc}</span>
                      <span className="text-[11px] text-slate-400 dark:text-zinc-500 tabular-nums">
                        {count}
                      </span>
                    </button>
                  );
                })}
              </DentalFilterDisclosureSection>

              <DentalFilterDisclosureSection
                title="Sort"
                isOpen={openFilterSections.sort}
                onToggle={() => setOpenFilterSections(prev => ({ ...prev, sort: !prev.sort }))}
                summary={sortBy === 'patient_az' ? 'Patient (A-Z)' : 'Newest First'}
              >
                {(
                  [
                    { id: 'recent', label: 'Newest First' },
                    { id: 'patient_az', label: 'Patient (A-Z)' }
                  ] as const
                ).map(opt => {
                  const active = sortBy === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        setSortBy(opt.id);
                        setCurrentPage(1);
                      }}
                      className={`w-full px-2.5 py-1.5 rounded-xl text-xs font-medium text-left transition cursor-pointer ${
                        active
                          ? 'bg-white dark:bg-[#24242B] text-teal-700 dark:text-teal-300 font-semibold shadow-2xs'
                          : 'text-slate-600 dark:text-zinc-300 hover:bg-white/60 dark:hover:bg-white/[0.05]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </DentalFilterDisclosureSection>
            </div>
          </DentalAdaptiveFilterDrawer>

          {/* Main Rx Area */}
          <div className="flex-1 min-w-0 flex flex-col gap-3 min-h-0">
            <DentalToolbarBar className="shrink-0">
              <div className="flex items-center gap-2 min-w-0 flex-1">
                {!filterController.isInlineDocked && (
                  <DentalFiltersToggleButton
                    isOpen={filterController.isFilterVisible}
                    onClick={filterController.toggleFilters}
                    activeCount={activeRxFilterCount}
                    compact={filterController.isToolbarCompact}
                  />
                )}

                {!filterController.isFilterVisible && (
                  <DentalToolbarSearch
                    compact={filterController.isToolbarCompact}
                    value={searchQuery}
                    onChange={val => {
                      setSearchQuery(val);
                      setCurrentPage(1);
                    }}
                    placeholder="Search Rx..."
                    className="w-40 @[640px]:w-52"
                  />
                )}
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <DentalListPagination
                  totalItems={filteredPrescriptions.length}
                  currentPage={safeRxPage}
                  pageSize={dynamicPageSize}
                  onPageChange={setCurrentPage}
                />

                <DentalToolbarOverflowMenu
                  items={[
                    {
                      id: 'refresh-rx',
                      label: 'Refresh Prescriptions',
                      title: 'Refresh Prescriptions',
                      icon: <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />,
                      onClick: () => onRefresh?.(),
                      hidden: !onRefresh,
                    },
                    {
                      id: 'export-rx-csv',
                      label: 'Export Rx CSV',
                      title: 'Export Rx CSV',
                      icon: <Download className="w-3.5 h-3.5" />,
                      disabled: filteredPrescriptions.length === 0,
                      onClick: handleExportRxCsv,
                    },
                  ]}
                  viewToggle={{
                    layoutId: 'dental-rx-view-mode',
                    ariaLabel: 'Prescriptions view mode',
                    value: viewMode,
                    onChange: (next) => {
                      setViewMode(next as DentalViewMode);
                      setCurrentPage(1);
                    },
                    options: [
                      { value: 'table', label: 'Table View', icon: <TableIcon className="w-3.5 h-3.5 shrink-0" /> },
                      { value: 'grid', label: 'Grid View', icon: <LayoutGrid className="w-3.5 h-3.5 shrink-0" /> },
                    ],
                  }}
                />

                <DentalToolbarPrimaryButton
                  icon={<Plus className="w-3.5 h-3.5" />}
                  label="Write New Rx"
                  compact={filterController.isToolbarCompact}
                  onClick={handleOpenBlankComposer}
                />
              </div>
            </DentalToolbarBar>

            {/* Batch Selection Action Bar */}
            {selectedRxIds.length > 0 && (
              <div className="shrink-0 p-3 bg-slate-100 dark:bg-[#24242B] text-slate-900 dark:text-white rounded-2xl border border-slate-200 dark:border-white/10 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <span className="text-xs font-semibold text-teal-600 dark:text-teal-400 tabular-nums">
                    {selectedRxIds.length} Selected
                  </span>
                  <span className="text-xs text-slate-500 dark:text-slate-400 hidden @[560px]:inline tabular-nums">
                    {selectedRxIds.length} of {filteredPrescriptions.length} prescriptions
                  </span>
                  <button
                    type="button"
                    onClick={toggleSelectAllRx}
                    className="text-xs font-semibold text-teal-600 dark:text-teal-400 hover:underline cursor-pointer"
                  >
                    {isAllRxSelected
                      ? 'Deselect All'
                      : `Select All (${filteredPrescriptions.length})`}
                  </button>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setSelectedRxIds([])}
                    className="px-3 py-1.5 rounded-xl border border-slate-300 dark:border-white/10 hover:bg-slate-200 dark:hover:bg-white/5 text-xs text-slate-600 dark:text-slate-300 font-medium transition cursor-pointer"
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
                    <span>Delete Selected ({selectedRxIds.length})</span>
                  </button>
                </div>
              </div>
            )}

            {/* Scrollable Body (Grid or Table + Mobile) */}
            <div className="flex-1 min-h-0 overflow-y-auto pr-0.5">
              {viewMode === 'grid' ? (
                loading ? (
                  <div className="grid grid-cols-1 @[520px]:grid-cols-2 @[860px]:grid-cols-3 gap-3 pb-2">
                    {Array.from({ length: 4 }).map((_, idx) => (
                      <div
                        key={idx}
                        className="p-4 rounded-2xl bg-white dark:bg-[#1C1C22] border border-slate-200/80 dark:border-white/10 space-y-2 animate-pulse"
                      >
                        <div className="h-4 bg-slate-200 dark:bg-[#24242B] rounded w-1/2" />
                        <div className="h-3 bg-slate-100 dark:bg-[#24242B] rounded w-2/3" />
                      </div>
                    ))}
                  </div>
                ) : pagedPrescriptions.length === 0 ? (
                  <div className="p-10 rounded-2xl bg-white dark:bg-[#1C1C22] border border-slate-200/80 dark:border-white/10 text-center text-xs text-slate-500 dark:text-zinc-400">
                    No prescriptions found. Use Write New Rx to issue a clinical prescription
                  </div>
                ) : (
                  <div className="grid grid-cols-1 @[520px]:grid-cols-2 @[860px]:grid-cols-3 gap-3 pb-2">
                    {pagedPrescriptions.map(rx => {
                      const rxId = rx._id || '';
                      const isSelected = Boolean(rxId && selectedRxIds.includes(rxId));
                      const isActive = Boolean(
                        viewingRx && viewingRx._id && viewingRx._id === rx._id
                      );
                      return (
                        <div
                          key={rxId || `${rx.customerId}-${rx.date}`}
                          onClick={() => {
                            setIsComposerOpen(false);
                            setViewingRx(rx);
                          }}
                          className={`p-3.5 rounded-2xl border transition flex flex-col justify-between gap-2.5 cursor-pointer shadow-2xs ${
                            isActive
                              ? 'bg-teal-50/40 dark:bg-teal-950/20 border-teal-600 dark:border-teal-500 ring-1 ring-teal-500/20'
                              : isSelected
                              ? 'bg-teal-50/30 dark:bg-teal-950/15 border-teal-400/60'
                              : 'bg-white dark:bg-[#1C1C22] border-slate-200/80 dark:border-white/10 hover:border-slate-300 dark:hover:border-white/20'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex items-start gap-2.5 min-w-0">
                              <input
                                type="checkbox"
                                disabled={!rxId}
                                checked={isSelected}
                                onClick={e => e.stopPropagation()}
                                onChange={() => rxId && toggleSelectRx(rxId)}
                                className={`${DENTAL_CHECKBOX_CLASS} mt-0.5 disabled:opacity-30 shrink-0`}
                              />
                              <div className="min-w-0">
                                <div className="font-semibold text-xs text-slate-900 dark:text-white truncate">
                                  {rx.patientName}
                                </div>
                                <div className="text-[11px] text-slate-500 dark:text-zinc-400 tabular-nums">
                                  {rx.patientPhone}
                                </div>
                              </div>
                            </div>
                            <span className="text-[11px] text-slate-500 dark:text-zinc-400 tabular-nums shrink-0">
                              {new Date(rx.date).toLocaleDateString('en-IN', {
                                day: '2-digit',
                                month: 'short',
                                year: 'numeric'
                              })}
                            </span>
                          </div>

                          <div className="text-xs space-y-1">
                            <div className="font-medium text-slate-800 dark:text-zinc-200 truncate">
                              {rx.diagnosis}
                            </div>
                            <div className="text-[11px] text-teal-700 dark:text-teal-400 truncate">
                              {rx.doctorName} · Reg: {rx.doctorRegNo}
                            </div>
                            <div className="text-[11px] text-slate-600 dark:text-zinc-300 line-clamp-2">
                              {rx.items
                                .map(i => `${i.medicineName.split(' ')[0]} (${i.dosage})`)
                                .join(', ')}
                            </div>
                          </div>

                          <div
                            className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-white/[0.06]"
                            onClick={e => e.stopPropagation()}
                          >
                            <button
                              type="button"
                              onClick={() => {
                                setIsComposerOpen(false);
                                setViewingRx(rx);
                              }}
                              className={DENTAL_ROW_CTA_CLASS}
                            >
                              <Eye className="w-3 h-3" />
                              <span>View Rx</span>
                            </button>

                            <DentalActionMenu
                              items={buildRowActionMenu(rx)}
                              ariaLabel={`Actions for ${rx.patientName} prescription`}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )
              ) : (
                <>
                  {/* Mobile Cards List (@[560px]:hidden) */}
                  <div className="@[560px]:hidden space-y-2.5">
                    {loading ? (
                      Array.from({ length: 3 }).map((_, idx) => (
                        <div
                          key={idx}
                          className="p-4 rounded-2xl bg-white dark:bg-[#1C1C22] border border-slate-200/80 dark:border-white/10 space-y-2 animate-pulse"
                        >
                          <div className="h-4 bg-slate-200 dark:bg-[#24242B] rounded w-1/2" />
                          <div className="h-3 bg-slate-100 dark:bg-[#24242B] rounded w-2/3" />
                          <div className="h-3 bg-slate-100 dark:bg-[#24242B] rounded w-full" />
                        </div>
                      ))
                    ) : pagedPrescriptions.length === 0 ? (
                      <div className="p-8 rounded-2xl bg-white dark:bg-[#1C1C22] border border-slate-200/80 dark:border-white/10 text-center text-xs text-slate-500 dark:text-zinc-400">
                        No prescriptions found. Use Write New Rx to issue a clinical prescription
                      </div>
                    ) : (
                      pagedPrescriptions.map(rx => {
                        const rxId = rx._id || '';
                        const isSelected = Boolean(rxId && selectedRxIds.includes(rxId));
                        const isActive = Boolean(
                          viewingRx && viewingRx._id && viewingRx._id === rx._id
                        );
                        return (
                          <div
                            key={rxId || `${rx.customerId}-${rx.date}`}
                            className={`p-3.5 rounded-2xl border transition space-y-2.5 ${
                              isActive
                                ? 'bg-teal-50/50 dark:bg-teal-950/20 border-teal-500/50'
                                : isSelected
                                ? 'bg-teal-50/40 dark:bg-teal-950/15 border-teal-400/50'
                                : 'bg-white dark:bg-[#1C1C22] border-slate-200/80 dark:border-white/10'
                            }`}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="flex items-start gap-2.5 min-w-0">
                                <input
                                  type="checkbox"
                                  disabled={!rxId}
                                  checked={isSelected}
                                  onChange={() => rxId && toggleSelectRx(rxId)}
                                  className={`${DENTAL_CHECKBOX_CLASS} mt-0.5 disabled:opacity-30 shrink-0`}
                                />
                                <div className="min-w-0">
                                  <div className="font-semibold text-xs text-slate-900 dark:text-white truncate">
                                    {rx.patientName}
                                  </div>
                                  <div className="text-[11px] text-slate-500 dark:text-zinc-400 tabular-nums">
                                    {rx.patientPhone}
                                  </div>
                                </div>
                              </div>
                              <span className="text-[11px] text-slate-500 dark:text-zinc-400 tabular-nums shrink-0">
                                {new Date(rx.date).toLocaleDateString('en-IN', {
                                  day: '2-digit',
                                  month: 'short',
                                  year: 'numeric'
                                })}
                              </span>
                            </div>

                            <div className="text-xs space-y-1">
                              <div className="font-medium text-slate-800 dark:text-zinc-200">
                                {rx.diagnosis}
                              </div>
                              <div className="text-[11px] text-teal-700 dark:text-teal-400">
                                {rx.doctorName} · Reg: {rx.doctorRegNo}
                              </div>
                              <div className="text-[11px] text-slate-600 dark:text-zinc-300">
                                {rx.items
                                  .map(i => `${i.medicineName.split(' ')[0]} (${i.dosage})`)
                                  .join(', ')}
                              </div>
                            </div>

                            <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-white/10">
                              <button
                                type="button"
                                onClick={() => {
                                  setIsComposerOpen(false);
                                  setViewingRx(rx);
                                }}
                                className="px-3 py-1.5 rounded-xl bg-teal-50 hover:bg-teal-100 dark:bg-teal-500/10 dark:hover:bg-teal-500/20 text-teal-700 dark:text-teal-300 font-semibold text-xs border border-teal-200 dark:border-teal-500/30 flex items-center gap-1.5 cursor-pointer"
                              >
                                <Eye className="w-3.5 h-3.5" />
                                <span>View</span>
                              </button>

                              <DentalActionMenu
                                items={buildRowActionMenu(rx)}
                                ariaLabel={`Actions for ${rx.patientName} prescription`}
                              />
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>

                  {/* Prescriptions Desktop Table (hidden @[560px]:block) */}
                  <div className="hidden @[560px]:block bg-white dark:bg-[#1C1C22] rounded-2xl border border-slate-200/80 dark:border-white/10 overflow-hidden">
                    <div className="overflow-x-auto scrollbar-none">
                      <table className="w-full text-left text-xs border-collapse">
                        <thead>
                          <tr className="bg-slate-50 dark:bg-[#121216] text-xs font-semibold text-slate-500 dark:text-slate-400 border-b border-slate-200/80 dark:border-white/10">
                            <th className="py-3 pl-4 pr-1 w-9">
                              <input
                                type="checkbox"
                                checked={isAllRxSelected}
                                ref={el => {
                                  if (el) el.indeterminate = isSomeRxSelected;
                                }}
                                onChange={toggleSelectAllRx}
                                className={DENTAL_CHECKBOX_CLASS}
                                title={isAllRxSelected ? 'Deselect all' : 'Select all'}
                              />
                            </th>
                            <th className="hidden @[720px]:table-cell py-3 px-3 font-semibold">
                              Date
                            </th>
                            <th className="py-3 px-3 font-semibold">Patient &amp; Phone</th>
                            <th className="hidden @[820px]:table-cell py-3 px-3 font-semibold">
                              Consultant Doctor
                            </th>
                            <th className="py-3 px-3 font-semibold">Diagnosis &amp; Findings</th>
                            <th className="hidden @[820px]:table-cell py-3 px-3 font-semibold">
                              Prescribed Medicines
                            </th>
                            <th className="py-3 px-3 text-right font-semibold">
                              Actions
                            </th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-white/10">
                          {loading ? (
                            Array.from({ length: 4 }).map((_, i) => (
                              <tr key={i} className="animate-pulse">
                                <td className="py-3 pl-4 pr-1 w-9">
                                  <div className="w-4 h-4 bg-slate-200 dark:bg-[#24242B] rounded" />
                                </td>
                                <td className="hidden @[720px]:table-cell py-3 px-3">
                                  <div className="h-3 bg-slate-200 dark:bg-[#24242B] rounded w-20" />
                                </td>
                                <td className="py-3 px-3">
                                  <div className="h-3.5 bg-slate-200 dark:bg-[#24242B] rounded w-28 mb-1" />
                                  <div className="h-2.5 bg-slate-100 dark:bg-[#24242B]/70 rounded w-20" />
                                </td>
                                <td className="hidden @[820px]:table-cell py-3 px-3">
                                  <div className="h-3.5 bg-slate-200 dark:bg-[#24242B] rounded w-24 mb-1" />
                                  <div className="h-2.5 bg-slate-100 dark:bg-[#24242B]/70 rounded w-16" />
                                </td>
                                <td className="py-3 px-3">
                                  <div className="h-3.5 bg-slate-200 dark:bg-[#24242B] rounded w-32" />
                                </td>
                                <td className="hidden @[820px]:table-cell py-3 px-3">
                                  <div className="h-4 bg-slate-200 dark:bg-[#24242B] rounded w-36" />
                                </td>
                                <td className="py-3 px-3 text-right">
                                  <div className="h-6 bg-slate-200 dark:bg-[#24242B] rounded w-16 ml-auto" />
                                </td>
                              </tr>
                            ))
                          ) : pagedPrescriptions.length === 0 ? (
                            <tr>
                              <td
                                colSpan={7}
                                className="py-10 text-center text-slate-500 dark:text-zinc-400"
                              >
                                No prescriptions found. Use Write New Rx to issue a clinical
                                prescription
                              </td>
                            </tr>
                          ) : (
                            pagedPrescriptions.map(rx => {
                              const rxId = rx._id || '';
                              const isSelected = Boolean(rxId && selectedRxIds.includes(rxId));
                              const isActive = Boolean(
                                viewingRx && viewingRx._id && viewingRx._id === rx._id
                              );
                              const dateLabel = new Date(rx.date).toLocaleDateString('en-IN', {
                                day: '2-digit',
                                month: 'short',
                                year: 'numeric'
                              });
                              return (
                                <tr
                                  key={rxId || `${rx.customerId}-${rx.date}`}
                                  className={`transition ${
                                    isActive
                                      ? 'bg-teal-50/70 dark:bg-teal-950/25'
                                      : isSelected
                                      ? 'bg-teal-50/50 dark:bg-teal-950/15'
                                      : 'hover:bg-slate-50/70 dark:hover:bg-[#24242B]/50'
                                  }`}
                                >
                                  <td
                                    className="py-3 pl-4 pr-1 w-9"
                                    onClick={e => e.stopPropagation()}
                                  >
                                    <input
                                      type="checkbox"
                                      disabled={!rxId}
                                      checked={isSelected}
                                      onChange={() => rxId && toggleSelectRx(rxId)}
                                      className={`${DENTAL_CHECKBOX_CLASS} disabled:opacity-30`}
                                    />
                                  </td>
                                  <td className="hidden @[720px]:table-cell py-3 px-3 text-slate-500 dark:text-slate-400 text-[11px] tabular-nums">
                                    {dateLabel}
                                  </td>
                                  <td className="py-3 px-3 min-w-0">
                                    <div className="font-semibold text-slate-900 dark:text-white break-words leading-snug">
                                      {rx.patientName}
                                    </div>
                                    <div className="text-[11px] text-slate-400 tabular-nums break-words leading-snug mt-0.5">
                                      {rx.patientPhone}
                                      <span className="@[720px]:hidden"> · {dateLabel}</span>
                                    </div>
                                  </td>
                                  <td className="hidden @[820px]:table-cell py-3 px-3">
                                    <div className="font-medium text-slate-800 dark:text-slate-200 break-words leading-snug">
                                      {rx.doctorName}
                                    </div>
                                    <div className="text-[11px] text-teal-600 dark:text-teal-400 tabular-nums mt-0.5">
                                      Reg: {rx.doctorRegNo}
                                    </div>
                                  </td>
                                  <td className="py-3 px-3 min-w-0">
                                    <div className="font-medium text-slate-900 dark:text-white break-words leading-snug">
                                      {rx.diagnosis}
                                    </div>
                                    {rx.clinicalFindings && (
                                      <div className="text-[11px] text-slate-400 break-words leading-snug mt-0.5">
                                        {rx.clinicalFindings}
                                      </div>
                                    )}
                                    <div className="@[820px]:hidden text-[11px] text-slate-400 break-words leading-snug mt-0.5">
                                      {rx.doctorName} ·{' '}
                                      {rx.items.map(i => i.medicineName.split(' ')[0]).join(', ')}
                                    </div>
                                  </td>
                                  <td className="hidden @[820px]:table-cell py-3 px-3">
                                    <div className="text-[11px] text-slate-700 dark:text-slate-300 space-y-0.5">
                                      {rx.items.map((item, idx) => (
                                        <div key={idx}>
                                          {item.medicineName.split(' ')[0]} ({item.dosage})
                                        </div>
                                      ))}
                                    </div>
                                  </td>
                                  <td className="py-3 px-3">
                                    <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setIsComposerOpen(false);
                                          setViewingRx(rx);
                                        }}
                                        className={DENTAL_ROW_CTA_CLASS}
                                      >
                                        <Eye className="w-3 h-3" />
                                        <span>View</span>
                                      </button>
                                      <DentalActionMenu
                                        items={buildRowActionMenu(rx)}
                                        ariaLabel={`Actions for ${rx.patientName} prescription`}
                                      />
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
                </>
              )}
            </div>
          </div>

          {/* Non-blocking Split Inspector (Compose / Refill & View / Print Rx) */}
          <DentalSplitInspector
            isOpen={isInspectorOpen}
            onClose={() => {
              if (!submitting) {
                setIsComposerOpen(false);
                setViewingRx(null);
                setRefillSourceId(null);
              }
            }}
            title={inspectorTitle}
            subtitle={inspectorSubtitle}
            flushBody={isComposerOpen}
            heightClassName="max-h-full"
            panelKey={inspectorPanelKey}
            footer={inspectorFooter}
          >
            {isComposerOpen ? (
              <DentalPagedForm
                blocks={composerFormBlocks}
                resetKey={inspectorPanelKey}
                onSubmit={handleSavePrescription}
                onCancel={() => {
                  setIsComposerOpen(false);
                  setRefillSourceId(null);
                }}
                topBanner={
                  formError || contraindicationError ? (
                    <div className="p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-600 dark:text-rose-300 text-xs font-medium">
                      {contraindicationError || formError}
                    </div>
                  ) : undefined
                }
                submitLabel="Sign & Issue Prescription"
                submittingLabel="Saving Rx..."
                isSubmitting={submitting}
                submitDisabled={showAllergyWarning && !overrideAllergy}
                submitIcon={<CheckCircle2 className="w-3.5 h-3.5" />}
              />
            ) : viewingRx ? (
              <div className="bg-white text-slate-900 rounded-2xl border border-slate-200 p-5 space-y-5 dental-print-sheet">
                {/* Printable Letterhead Header */}
                <div className="border-b-2 border-teal-700 pb-3 text-center space-y-1">
                  <h2 className="text-lg font-bold text-teal-800">{displayClinicName}</h2>
                  <div className="text-[11px] text-slate-600 font-medium">
                    Comprehensive Dental Care · Implantology · Orthodontics · Aesthetic Dentistry
                  </div>
                  {branchContactLine && (
                    <div className="text-[11px] text-slate-500 tabular-nums">
                      {branchContactLine}
                    </div>
                  )}
                </div>

                {/* Doctor & Patient Info Strip */}
                <div className="grid grid-cols-2 gap-3 text-xs border-b border-slate-200 pb-3">
                  <div>
                    <div className="font-bold text-slate-800">{viewingRx.doctorName}</div>
                    <div className="text-[11px] text-teal-700 font-semibold tabular-nums">
                      Reg No: {viewingRx.doctorRegNo}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="font-bold text-slate-800 tabular-nums">
                      Date:{' '}
                      {new Date(viewingRx.date).toLocaleDateString('en-IN', {
                        day: '2-digit',
                        month: 'short',
                        year: 'numeric'
                      })}
                    </div>
                    <div className="text-[11px] text-slate-500 tabular-nums">
                      {viewingRx.patientName} ({viewingRx.patientPhone})
                    </div>
                  </div>
                </div>

                {/* Diagnosis */}
                <div className="text-xs space-y-1">
                  <div>
                    <span className="font-bold text-slate-700">Diagnosis: </span>
                    <span className="font-semibold text-slate-900">{viewingRx.diagnosis}</span>
                  </div>
                  {viewingRx.clinicalFindings && (
                    <div className="text-[11px] text-slate-500">
                      Findings: {viewingRx.clinicalFindings}
                    </div>
                  )}
                </div>

                {/* Rx Symbol & Medication List */}
                <div className="space-y-2">
                  <div className="text-xl font-bold text-teal-800">Rx</div>
                  <table className="w-full text-left text-xs border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200 text-[11px] font-bold text-slate-500">
                        <th className="py-1.5 pr-2">#</th>
                        <th className="py-1.5 pr-2">Medicine</th>
                        <th className="py-1.5 pr-2">Dosage</th>
                        <th className="py-1.5">Duration</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {viewingRx.items.map((item, idx) => (
                        <tr key={idx}>
                          <td className="py-2 pr-2 font-bold text-slate-400 tabular-nums align-top">
                            {idx + 1}
                          </td>
                          <td className="py-2 pr-2 align-top">
                            <div className="font-bold text-slate-900">{item.medicineName}</div>
                            {item.genericComposition && (
                              <div className="text-[11px] text-slate-500">
                                {item.genericComposition}
                              </div>
                            )}
                            {item.instructions && (
                              <div className="text-[11px] text-slate-600 mt-0.5">
                                {item.instructions}
                              </div>
                            )}
                          </td>
                          <td className="py-2 pr-2 font-semibold text-teal-700 tabular-nums align-top">
                            {item.dosage}
                          </td>
                          <td className="py-2 tabular-nums align-top">{item.duration}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Signature Block */}
                <div className="pt-8 flex justify-between items-end gap-4 text-xs">
                  <div className="text-[11px] text-slate-400">
                    Digital clinical prescription valid across licensed pharmacies
                  </div>
                  <div className="text-center shrink-0">
                    <div className="w-32 border-b border-slate-400 mb-1" />
                    <div className="font-bold text-slate-800">{viewingRx.doctorName}</div>
                    <div className="text-[11px] text-slate-500">Authorized Signature</div>
                  </div>
                </div>
              </div>
            ) : null}
          </DentalSplitInspector>
        </div>

        {/* Unified Tahoe Batch Delete Confirmation Dialog */}
        <DentalConfirmDialog
          open={isBatchDeleteModalOpen}
          title={`Delete ${selectedRxIds.length} Selected Prescriptions`}
          description="Permanently remove these prescription records from the clinical archive"
          confirmLabel={`Confirm Delete (${selectedRxIds.length})`}
          tone="danger"
          isBusy={isSubmittingBatchDelete}
          anchorEl={batchDeleteAnchorEl}
          onConfirm={handleBatchDeleteRx}
          onCancel={() => !isSubmittingBatchDelete && setIsBatchDeleteModalOpen(false)}
        />
      </div>
    </MotionConfig>
  );
};

export default PrescriptionManagerView;
