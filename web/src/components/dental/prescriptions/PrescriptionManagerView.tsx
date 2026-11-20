'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { MotionConfig, motion, AnimatePresence } from 'framer-motion';
import { DentalPrescription, DentalPrescriptionItem, DentalPatientEMR } from '@/types/dental';
import { useBranch } from '@/context/BranchContext';
import { apiClient } from '@/lib/api';
import {
  SHEET_SPRING,
  DENTAL_INPUT_CLASS,
  DENTAL_CHECKBOX_CLASS,
  DENTAL_ROW_CTA_CLASS,
  downloadCsvFile,
  useEscapeKey,
  printDentalDocument
} from '@/components/dental/shared/DentalMotionAndUI';
import { DentalSelect } from '@/components/dental/shared/DentalSelect';
import { DentalSplitInspector } from '@/components/dental/shared/DentalInspectorContext';
import {
  DentalActionMenu,
  DentalActionMenuItem
} from '@/components/dental/shared/DentalActionPopover';
import {
  Plus,
  Printer,
  Share2,
  AlertTriangle,
  CheckCircle2,
  Trash2,
  RefreshCw,
  Search,
  Pill,
  X,
  Send,
  ExternalLink,
  AlertCircle,
  Copy,
  Download,
  MessageCircle,
  Eye
} from 'lucide-react';

interface PrescriptionManagerViewProps {
  prescriptions: DentalPrescription[];
  patients: DentalPatientEMR[];
  clinicName?: string;
  branchId?: string;
  loading?: boolean;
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
  const [isSubmittingBatchDelete, setIsSubmittingBatchDelete] = useState(false);

  useEscapeKey(() => {
    if (!isSubmittingBatchDelete) {
      setIsBatchDeleteModalOpen(false);
    }
  }, isBatchDeleteModalOpen);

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

  const filteredPrescriptions = prescriptions.filter(
    p =>
      p.patientName.toLowerCase().includes(searchQuery.toLowerCase()) ||
      p.diagnosis.toLowerCase().includes(searchQuery.toLowerCase()) ||
      p.patientPhone.includes(searchQuery)
  );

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

  const isInspectorOpen = isComposerOpen || Boolean(viewingRx);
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

  const inspectorFooter = isComposerOpen ? (
    <div className="flex items-center justify-end gap-2">
      <button
        type="button"
        disabled={submitting}
        onClick={() => {
          setIsComposerOpen(false);
          setRefillSourceId(null);
        }}
        className="px-4 py-2 rounded-xl border border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/5 text-xs font-semibold cursor-pointer"
      >
        Cancel
      </button>
      <button
        type="submit"
        form="rx-compose-form"
        disabled={submitting || (showAllergyWarning && !overrideAllergy)}
        className={`px-5 py-2 rounded-xl font-semibold text-xs text-white transition ${
          showAllergyWarning && !overrideAllergy
            ? 'bg-slate-400 dark:bg-[#24242B] cursor-not-allowed'
            : 'bg-teal-600 hover:bg-teal-700 cursor-pointer'
        }`}
      >
        {submitting ? 'Saving Rx' : 'Sign & Issue Prescription'}
      </button>
    </div>
  ) : viewingRx ? (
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

  return (
    <MotionConfig reducedMotion="user">
      <div className="flex items-start gap-4">
        <div className="flex-1 min-w-0">
          <div className="@container w-full min-w-0 space-y-4">
          {/* Inline Dispatch / Status Banner */}
          <AnimatePresence>
            {banner && (
              <motion.div
                initial={{ opacity: 0, y: -8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                className={`p-3 rounded-xl border flex flex-wrap items-center justify-between gap-3 text-xs ${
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

          {/* Header Strip */}
          <div className="flex flex-col @[920px]:flex-row @[920px]:items-center justify-between gap-3">
            <div className="min-w-0">
              <h3 className="font-bold text-sm text-slate-900 dark:text-white flex items-center gap-2">
                <Pill className="w-4 h-4 text-teal-600 shrink-0" />
                <span className="truncate">Dental Electronic Prescriptions & Clinical Rx</span>
                <span className="text-xs font-medium text-slate-500 dark:text-slate-400 tabular-nums shrink-0">
                  ({filteredPrescriptions.length})
                </span>
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Penicillin allergy cross-checks, Indian dental pharmacopeia, and printable or WhatsApp Rx slips
              </p>
            </div>

            <div className="flex flex-wrap @[920px]:flex-nowrap items-center gap-2 min-w-0 shrink-0">
              {onRefresh && (
                <button
                  type="button"
                  onClick={onRefresh}
                  className="p-2 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#1C1C22] text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white transition cursor-pointer shrink-0"
                  title="Refresh Prescriptions"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
                </button>
              )}

              <div className="relative flex-1 min-w-[160px] @[920px]:flex-none @[920px]:w-60">
                <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={e => setSearchQuery(e.target.value)}
                  placeholder="Search Rx by patient or diagnosis"
                  className={`${DENTAL_INPUT_CLASS} pl-8 pr-3 py-1.5 bg-white dark:bg-[#1C1C22]`}
                />
              </div>

              <button
                type="button"
                onClick={handleExportRxCsv}
                disabled={filteredPrescriptions.length === 0}
                className="hidden @[820px]:inline-flex px-3 py-1.5 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#1C1C22] hover:bg-slate-50 dark:hover:bg-[#24242B] disabled:opacity-45 text-slate-700 dark:text-zinc-200 font-semibold text-xs items-center gap-1.5 transition cursor-pointer whitespace-nowrap shrink-0"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Export Rx CSV</span>
              </button>

              <div className="@[820px]:hidden shrink-0">
                <DentalActionMenu
                  ariaLabel="Prescription utilities"
                  buttonClassName="w-8 h-8 rounded-xl bg-white dark:bg-[#1C1C22]"
                  items={[
                    {
                      id: 'export-rx-csv',
                      label: 'Export Rx CSV',
                      icon: <Download className="w-3.5 h-3.5" />,
                      disabled: filteredPrescriptions.length === 0,
                      onClick: handleExportRxCsv
                    }
                  ]}
                />
              </div>

              <button
                type="button"
                onClick={handleOpenBlankComposer}
                className="px-3 py-1.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-semibold text-xs inline-flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap shrink-0"
              >
                <Plus className="w-4 h-4" />
                <span>Write New Rx</span>
              </button>
            </div>
          </div>

          {/* Batch Selection Action Bar */}
          {selectedRxIds.length > 0 && (
            <div className="p-3 bg-slate-100 dark:bg-[#24242B] text-slate-900 dark:text-white rounded-2xl border border-slate-200 dark:border-white/10 flex flex-wrap items-center justify-between gap-3">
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
                  onClick={() => setIsBatchDeleteModalOpen(true)}
                  className="px-4 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold transition flex items-center gap-1.5 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Delete Selected ({selectedRxIds.length})</span>
                </button>
              </div>
            </div>
          )}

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
            ) : filteredPrescriptions.length === 0 ? (
              <div className="p-8 rounded-2xl bg-white dark:bg-[#1C1C22] border border-slate-200/80 dark:border-white/10 text-center text-xs text-slate-500 dark:text-zinc-400">
                No prescriptions found. Use Write New Rx to issue a clinical prescription
              </div>
            ) : (
              filteredPrescriptions.map(rx => {
                const rxId = rx._id || '';
                const isSelected = Boolean(rxId && selectedRxIds.includes(rxId));
                const isActive = Boolean(viewingRx && viewingRx._id && viewingRx._id === rx._id);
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
                        {rx.items.map(i => `${i.medicineName.split(' ')[0]} (${i.dosage})`).join(', ')}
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
            <div className="overflow-x-hidden">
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
                    <th className="hidden @[720px]:table-cell py-3 px-3 font-semibold whitespace-nowrap">Date</th>
                    <th className="py-3 px-3 font-semibold">Patient & Phone</th>
                    <th className="hidden @[820px]:table-cell py-3 px-3 font-semibold">Consultant Doctor</th>
                    <th className="py-3 px-3 font-semibold">Diagnosis & Findings</th>
                    <th className="hidden @[820px]:table-cell py-3 px-3 font-semibold">Prescribed Medicines</th>
                    <th className="py-3 px-3 text-right font-semibold whitespace-nowrap">Actions</th>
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
                  ) : filteredPrescriptions.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-10 text-center text-slate-500 dark:text-zinc-400">
                        No prescriptions found. Use Write New Rx to issue a clinical prescription
                      </td>
                    </tr>
                  ) : (
                    filteredPrescriptions.map(rx => {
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
                          <td className="py-3 pl-4 pr-1 w-9" onClick={e => e.stopPropagation()}>
                            <input
                              type="checkbox"
                              disabled={!rxId}
                              checked={isSelected}
                              onChange={() => rxId && toggleSelectRx(rxId)}
                              className={`${DENTAL_CHECKBOX_CLASS} disabled:opacity-30`}
                            />
                          </td>
                          <td className="hidden @[720px]:table-cell py-3 px-3 text-slate-500 dark:text-slate-400 text-[11px] tabular-nums whitespace-nowrap">
                            {dateLabel}
                          </td>
                          <td className="py-3 px-3 min-w-0 max-w-[180px]">
                            <div className="font-semibold text-slate-900 dark:text-white truncate">
                              {rx.patientName}
                            </div>
                            <div className="text-[11px] text-slate-400 tabular-nums truncate">
                              {rx.patientPhone}
                              <span className="@[720px]:hidden"> · {dateLabel}</span>
                            </div>
                          </td>
                          <td className="hidden @[820px]:table-cell py-3 px-3">
                            <div className="font-medium text-slate-800 dark:text-slate-200">
                              {rx.doctorName}
                            </div>
                            <div className="text-[11px] text-teal-600 dark:text-teal-400 tabular-nums">
                              Reg: {rx.doctorRegNo}
                            </div>
                          </td>
                          <td className="py-3 px-3 min-w-0 max-w-[240px]">
                            <div className="font-medium text-slate-900 dark:text-white truncate">
                              {rx.diagnosis}
                            </div>
                            {rx.clinicalFindings && (
                              <div className="text-[11px] text-slate-400 truncate">
                                {rx.clinicalFindings}
                              </div>
                            )}
                            <div className="@[820px]:hidden text-[11px] text-slate-400 truncate mt-0.5">
                              {rx.doctorName} · {rx.items.map(i => i.medicineName.split(' ')[0]).join(', ')}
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
                          <td className="py-3 px-3 whitespace-nowrap">
                            <div className="flex items-center justify-end gap-1.5">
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
          panelKey={inspectorPanelKey}
          footer={inspectorFooter}
        >
          {isComposerOpen ? (
            <form
              id="rx-compose-form"
              onSubmit={handleSavePrescription}
              className="space-y-4 text-xs"
            >
              {formError && (
                <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-600 dark:text-rose-300 text-xs font-medium">
                  {formError}
                </div>
              )}

              {/* Patient & Doctor Selectors */}
              <div className="space-y-3">
                <div>
                  <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                    Select Patient
                  </label>
                  <DentalSelect
                    value={selectedCustomerId}
                    onChange={setSelectedCustomerId}
                    searchable
                    searchPlaceholder="Search patient by name or phone"
                    placeholder={
                      composerPatients.length === 0
                        ? 'No registered patients available'
                        : 'Select a registered patient'
                    }
                    ariaLabel="Select registered patient"
                    disabled={composerPatients.length === 0}
                    triggerClassName="w-full bg-white dark:bg-[#24242B]"
                    options={composerPatients.map(p => ({
                      value: p.customerId,
                      label: p.name,
                      sublabel: p.phone || 'No phone',
                      badgeText:
                        p.medicalAlerts.length > 0 ? `Alert: ${p.medicalAlerts[0]}` : undefined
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

              {/* Patient Medical Alerts Banner */}
              {selectedPatient && selectedPatient.medicalAlerts.length > 0 && (
                <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/30 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                    <span className="font-semibold text-amber-900 dark:text-amber-200 text-xs">
                      Medical Alerts: {selectedPatient.medicalAlerts.join(', ')}
                    </span>
                  </div>
                  {hasPenicillinAllergy && (
                    <span className="text-[11px] font-semibold text-rose-600 dark:text-rose-400 shrink-0">
                      Penicillin Allergy
                    </span>
                  )}
                </div>
              )}

              {/* Diagnosis & Findings */}
              <div className="space-y-3">
                <div>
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

                <div>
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
              </div>

              {/* 1-Click Optional Quick Regimen Buttons & Formulary Selector */}
              <div className="space-y-2">
                <div className="text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                  Optional Quick Regimen Presets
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
                    <span>Add Broad-Spectrum Antibiotic</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleAddQuickRegimen('rinse')}
                    className="px-2.5 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-[#24242B] dark:hover:bg-[#2c2c35] text-slate-700 dark:text-slate-200 font-medium text-[11px] border border-slate-200 dark:border-white/10 transition cursor-pointer flex items-center gap-1"
                  >
                    <Plus className="w-3 h-3 text-teal-600 dark:text-teal-400" />
                    <span>Add Chlorhexidine Rinse</span>
                  </button>
                </div>

                <DentalSelect
                  value=""
                  onChange={val => {
                    const preset = DENTAL_DRUG_PRESETS.find(p => p.label === val);
                    if (preset) handleAddPreset(preset);
                  }}
                  searchable
                  searchPlaceholder="Search formulary medications"
                  placeholder="Add another formulary medication"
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

              {/* Custom Medication Builder */}
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-[#121216] border border-slate-200 dark:border-white/10 space-y-2">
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

              {/* Prescribed Items List */}
              <div className="space-y-2">
                <label className="font-semibold text-slate-700 dark:text-slate-300 block">
                  Prescription Items ({rxItems.length})
                </label>
                {rxItems.length === 0 ? (
                  <div className="p-3 rounded-xl bg-slate-50 dark:bg-[#121216] border border-slate-200 dark:border-white/10 text-[11px] text-slate-500 dark:text-zinc-400">
                    No medications added yet. Select a quick regimen above or add a custom medication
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

              {/* Penicillin Allergy Contraindication Alert Guard */}
              {showAllergyWarning && (
                <div className="p-3.5 rounded-2xl bg-rose-500/10 border border-rose-500/40 space-y-2">
                  <div className="flex items-start gap-2">
                    <AlertTriangle className="w-5 h-5 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
                    <div>
                      <div className="font-bold text-rose-700 dark:text-rose-300 text-xs">
                        Severe Clinical Contraindication Detected
                      </div>
                      <p className="text-[11px] text-rose-600 dark:text-rose-200 mt-0.5">
                        Patient has a recorded <strong>Penicillin Allergy</strong>. Prescribing Augmentin or Amoxicillin risks acute anaphylaxis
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
              )}

              {contraindicationError && (
                <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/40 text-rose-700 dark:text-rose-200 text-xs font-semibold">
                  {contraindicationError}
                </div>
              )}
            </form>
          ) : viewingRx ? (
            <div className="bg-white text-slate-900 rounded-2xl border border-slate-200 p-5 space-y-5 dental-print-sheet">
              {/* Printable Letterhead Header */}
              <div className="border-b-2 border-teal-700 pb-3 text-center space-y-1">
                <h2 className="text-lg font-bold text-teal-800">{displayClinicName}</h2>
                <div className="text-[11px] text-slate-600 font-medium">
                  Comprehensive Dental Care · Implantology · Orthodontics · Aesthetic Dentistry
                </div>
                {branchContactLine && (
                  <div className="text-[11px] text-slate-500 tabular-nums">{branchContactLine}</div>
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

        {/* Batch Delete Confirmation Modal */}
        <AnimatePresence>
          {isBatchDeleteModalOpen && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.16 }}
              className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/25 backdrop-blur-xs"
              onClick={() => !isSubmittingBatchDelete && setIsBatchDeleteModalOpen(false)}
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
                      Delete {selectedRxIds.length} Selected Prescriptions
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      Permanently remove these prescription records from the clinical archive
                    </p>
                  </div>
                </div>

                <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/20 text-xs text-rose-700 dark:text-rose-300">
                  <p className="font-semibold tabular-nums">
                    Selected Prescriptions: {selectedRxIds.length}
                  </p>
                  <p className="text-[11px] text-rose-600/80 dark:text-rose-300/80 mt-0.5">
                    Deleted Rx slips cannot be recovered once removed
                  </p>
                </div>

                <div className="flex items-center justify-end gap-2 pt-2">
                  <button
                    type="button"
                    disabled={isSubmittingBatchDelete}
                    onClick={() => setIsBatchDeleteModalOpen(false)}
                    className="px-4 py-2 rounded-xl border border-slate-200 dark:border-white/10 hover:bg-slate-50 dark:hover:bg-white/5 text-slate-600 dark:text-slate-300 font-semibold text-xs cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={isSubmittingBatchDelete}
                    onClick={handleBatchDeleteRx}
                    className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white font-semibold text-xs flex items-center gap-1.5 cursor-pointer"
                  >
                    {isSubmittingBatchDelete ? (
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Trash2 className="w-3.5 h-3.5" />
                    )}
                    <span>
                      {isSubmittingBatchDelete
                        ? 'Deleting'
                        : `Confirm Delete (${selectedRxIds.length})`}
                    </span>
                  </button>
                </div>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </MotionConfig>
  );
};

export default PrescriptionManagerView;
