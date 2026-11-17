'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { MotionConfig, motion, AnimatePresence } from 'framer-motion';
import { DentalPrescription, DentalPrescriptionItem, DentalPatientEMR } from '@/types/dental';
import { useBranch } from '@/context/BranchContext';
import { apiClient } from '@/lib/api';
import {
  FileText,
  Plus,
  Printer,
  Share2,
  AlertTriangle,
  CheckCircle2,
  Trash2,
  RefreshCw,
  Search,
  Pill,
  Sparkles,
  X,
  Send,
  ExternalLink,
  AlertCircle
} from 'lucide-react';

interface PrescriptionManagerViewProps {
  prescriptions: DentalPrescription[];
  patients: DentalPatientEMR[];
  clinicName?: string;
  branchId?: string;
  loading?: boolean;
  onRefresh?: () => void;
  onCreatePrescription: (payload: any) => Promise<boolean>;
}

interface DoctorOption {
  id: string;
  name: string;
  regNo: string;
  specialization?: string;
}

const SHEET_SPRING = { type: 'spring' as const, stiffness: 420, damping: 34, mass: 0.85 };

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
      instructions: 'Take after meals. Complete full 5-day course.'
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
      instructions: 'Take strictly after food for pain and anti-inflammatory relief.'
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
      instructions: 'Take 30 minutes before breakfast on an empty stomach.'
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
      instructions: 'Swish vigorously for 60 seconds after brushing, do not swallow or rinse with water for 30 mins.'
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
      instructions: 'Safe alternative for penicillin-allergic patients. Take with a full glass of water.'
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
      instructions: 'For deep periodontal or anaerobic infection. Strictly avoid alcohol.'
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
  onCreatePrescription
}) => {
  const { branches, currentBranch, selectedBranchId, staff: branchStaff } = useBranch();
  const activeBranchId = propBranchId || selectedBranchId || currentBranch?.id || '';
  const activeBranch =
    branches.find(b => b.id === activeBranchId || (b as any)._id === activeBranchId) || currentBranch;

  const [isComposerOpen, setIsComposerOpen] = useState(false);
  const [viewingRx, setViewingRx] = useState<DentalPrescription | null>(null);
  const [searchQuery, setSearchQuery] = useState('');

  // Inline notices & two-step delete confirmations
  const [banner, setBanner] = useState<{
    type: 'success' | 'error';
    text: string;
    url?: string;
  } | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [confirmingDeleteId, setConfirmingDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [sendingRxId, setSendingRxId] = useState<string | null>(null);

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
        const query = activeBranchId && activeBranchId !== 'all' ? `?branchId=${encodeURIComponent(activeBranchId)}` : '';
        const res = await apiClient(`/api/dental/staff${query}`);
        const list: any[] = res?.staff || [];
        const docList: DoctorOption[] = list
          .filter(s => !s.role || ['doctor', 'dentist', 'specialist', 'admin'].includes(String(s.role).toLowerCase()) || String(s.name || '').toLowerCase().startsWith('dr'))
          .map(s => ({
            id: s._id || s.id || s.staffId || s.name,
            name: s.name || 'Attending Dentist',
            regNo: s.registrationNumber || s.regNo || s.licenseNumber || 'Registered Dental Practitioner',
            specialization: s.specialization || ''
          }));

        if (mounted && docList.length > 0) {
          setDoctors(docList);
          setSelectedDoctor(prev => (prev.id && docList.some(d => d.id === prev.id) ? prev : docList[0]));
        } else if (mounted && branchStaff && branchStaff.length > 0) {
          const fallbackDocs: DoctorOption[] = branchStaff.map((s: any) => ({
            id: s._id || s.id || s.name,
            name: s.name,
            regNo: s.registrationNumber || s.regNo || 'Registered Dental Practitioner',
            specialization: s.specialization || ''
          }));
          setDoctors(fallbackDocs);
          setSelectedDoctor(prev => (prev.id ? prev : fallbackDocs[0]));
        }
      } catch {
        if (mounted && branchStaff && branchStaff.length > 0) {
          const fallbackDocs: DoctorOption[] = branchStaff.map((s: any) => ({
            id: s._id || s.id || s.name,
            name: s.name,
            regNo: s.registrationNumber || s.regNo || 'Registered Dental Practitioner',
            specialization: s.specialization || ''
          }));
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

  // Form State
  const [selectedCustomerId, setSelectedCustomerId] = useState<string>(patients[0]?.customerId || '');
  useEffect(() => {
    if (!selectedCustomerId && patients.length > 0) {
      setSelectedCustomerId(patients[0].customerId);
    }
  }, [patients, selectedCustomerId]);

  const [diagnosis, setDiagnosis] = useState('Acute Irreversible Pulpitis');
  const [clinicalFindings, setClinicalFindings] = useState(
    'Deep occlusal caries with severe lingering thermal sensitivity.'
  );
  const [rxItems, setRxItems] = useState<DentalPrescriptionItem[]>([
    { ...DENTAL_DRUG_PRESETS[0].item },
    { ...DENTAL_DRUG_PRESETS[1].item },
    { ...DENTAL_DRUG_PRESETS[2].item }
  ]);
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

  // Escape key closes open overlays cleanly
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (isBatchDeleteModalOpen && !isSubmittingBatchDelete) {
          setIsBatchDeleteModalOpen(false);
        } else if (viewingRx) {
          setViewingRx(null);
        } else if (isComposerOpen && !submitting) {
          setIsComposerOpen(false);
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isBatchDeleteModalOpen, isSubmittingBatchDelete, viewingRx, isComposerOpen, submitting]);

  // Selected Patient Details
  const selectedPatient = patients.find(p => p.customerId === selectedCustomerId) || patients[0];
  const hasPenicillinAllergy =
    selectedPatient?.medicalAlerts?.some(a => a.toLowerCase().includes('penicillin')) || false;

  const hasPenicillinItem = rxItems.some(i => {
    const med = i.medicineName.toLowerCase();
    const gen = (i.genericComposition || '').toLowerCase();
    return med.includes('amox') || med.includes('augmentin') || gen.includes('amoxicillin');
  });

  const showAllergyWarning = hasPenicillinAllergy && hasPenicillinItem;

  const handleAddPreset = (preset: (typeof DENTAL_DRUG_PRESETS)[0]) => {
    if (!rxItems.some(i => i.medicineName === preset.item.medicineName)) {
      setRxItems([...rxItems, { ...preset.item }]);
    }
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
    setRxItems(rxItems.filter((_, idx) => idx !== index));
  };

  const handleSavePrescription = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setContraindicationError(null);

    if (!selectedPatient) {
      setFormError('Select a patient from the directory before issuing a prescription');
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
        diagnosis,
        clinicalFindings,
        items: rxItems,
        allergiesNoted: selectedPatient.medicalAlerts || [],
        overrideAllergyWarning: overrideAllergy
      };

      const success = await onCreatePrescription(payload);
      if (success) {
        setIsComposerOpen(false);
        setOverrideAllergy(false);
        showBanner('success', `Prescription issued for ${selectedPatient.name}`);
      }
    } catch (err: any) {
      if (err?.code === 'PENICILLIN_ALLERGY_WARNING' || err?.message?.includes('Penicillin')) {
        setContraindicationError(
          err.message || 'Contraindication detected: Patient has a documented Penicillin allergy.'
        );
      } else {
        setFormError(err?.message || 'Failed to save prescription');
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
    } catch (err: any) {
      showBanner('error', err?.message || 'Failed to send Rx PDF via WhatsApp');
    } finally {
      setSendingRxId(null);
    }
  };

  const filteredPrescriptions = prescriptions.filter(
    p =>
      p.patientName.toLowerCase().includes(searchQuery.toLowerCase()) ||
      p.diagnosis.toLowerCase().includes(searchQuery.toLowerCase()) ||
      p.patientPhone.includes(searchQuery)
  );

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
      setConfirmingDeleteId(null);
      showBanner('success', `Deleted prescription for ${rx.patientName}`);
      onRefresh?.();
    } catch (err: any) {
      showBanner('error', err?.message || 'Could not delete prescription');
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
    } catch (err: any) {
      showBanner('error', err?.message || 'Could not delete selected prescriptions');
    } finally {
      setIsSubmittingBatchDelete(false);
    }
  };

  const displayClinicName = activeBranch?.name ? `${clinicName} — ${activeBranch.name}` : clinicName;
  const branchContactLine = [activeBranch?.address || activeBranch?.city, activeBranch?.phone ? `Ph: ${activeBranch.phone}` : '']
    .filter(Boolean)
    .join(' | ');

  return (
    <MotionConfig reducedMotion="user">
      <div className="space-y-4">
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
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="font-bold text-sm text-slate-900 dark:text-white flex items-center gap-2">
              <Pill className="w-4 h-4 text-teal-600" />
              <span>Dental Electronic Prescriptions and Clinical Rx</span>
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400 tabular-nums">
                ({filteredPrescriptions.length})
              </span>
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Penicillin allergy cross-checks, standard Indian dental pharmacopeia, and printable or WhatsApp Rx slips
            </p>
          </div>

          <div className="flex items-center gap-2">
            {onRefresh && (
              <button
                type="button"
                onClick={onRefresh}
                className="p-2 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#1C1C22] text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white transition cursor-pointer"
                title="Refresh Prescriptions"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              </button>
            )}

            <div className="relative">
              <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                placeholder="Search Rx by patient or diagnosis"
                className="pl-8 pr-3 py-1.5 text-xs bg-white dark:bg-[#1C1C22] border border-slate-200 dark:border-white/10 rounded-xl text-slate-900 dark:text-white focus:outline-none focus:border-teal-500 w-52 sm:w-60"
              />
            </div>

            <button
              type="button"
              onClick={() => {
                setFormError(null);
                setContraindicationError(null);
                setIsComposerOpen(true);
              }}
              className="px-3 py-1.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-semibold text-xs flex items-center gap-1.5 transition cursor-pointer"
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
              <span className="text-xs text-slate-500 dark:text-slate-400 hidden sm:inline tabular-nums">
                {selectedRxIds.length} of {filteredPrescriptions.length} prescriptions
              </span>
              <button
                type="button"
                onClick={toggleSelectAllRx}
                className="text-xs font-semibold text-teal-600 dark:text-teal-400 hover:underline cursor-pointer"
              >
                {isAllRxSelected ? 'Deselect All' : `Select All (${filteredPrescriptions.length})`}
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

        {/* Prescriptions Table */}
        <div className="bg-white dark:bg-[#1C1C22] rounded-2xl border border-slate-200/80 dark:border-white/10 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-slate-50 dark:bg-[#121216] text-xs font-semibold text-slate-500 dark:text-slate-400 border-b border-slate-200/80 dark:border-white/10">
                  <th className="py-3 pl-4 pr-1 w-10">
                    <input
                      type="checkbox"
                      checked={isAllRxSelected}
                      ref={el => {
                        if (el) el.indeterminate = isSomeRxSelected;
                      }}
                      onChange={toggleSelectAllRx}
                      className="w-4 h-4 rounded border-slate-300 dark:border-white/20 text-teal-600 focus:ring-teal-500 cursor-pointer"
                      title={isAllRxSelected ? 'Deselect all' : 'Select all'}
                    />
                  </th>
                  <th className="py-3 px-3 font-semibold">Date and Time</th>
                  <th className="py-3 px-3 font-semibold">Patient Name and Phone</th>
                  <th className="py-3 px-3 font-semibold">Consultant Doctor</th>
                  <th className="py-3 px-3 font-semibold">Diagnosis and Complaint</th>
                  <th className="py-3 px-3 font-semibold">Prescribed Medicines</th>
                  <th className="py-3 px-3 text-center font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-white/10">
                {loading ? (
                  Array.from({ length: 4 }).map((_, i) => (
                    <tr key={i}>
                      <td className="py-3 pl-4 pr-1 w-10">
                        <div className="w-4 h-4 bg-slate-200 dark:bg-[#24242B] rounded" />
                      </td>
                      <td className="py-3 px-3">
                        <div className="h-3 bg-slate-200 dark:bg-[#24242B] rounded w-20" />
                      </td>
                      <td className="py-3 px-3">
                        <div className="h-3.5 bg-slate-200 dark:bg-[#24242B] rounded w-28 mb-1" />
                        <div className="h-2.5 bg-slate-100 dark:bg-[#24242B]/70 rounded w-20" />
                      </td>
                      <td className="py-3 px-3">
                        <div className="h-3.5 bg-slate-200 dark:bg-[#24242B] rounded w-24 mb-1" />
                        <div className="h-2.5 bg-slate-100 dark:bg-[#24242B]/70 rounded w-16" />
                      </td>
                      <td className="py-3 px-3">
                        <div className="h-3.5 bg-slate-200 dark:bg-[#24242B] rounded w-32" />
                      </td>
                      <td className="py-3 px-3">
                        <div className="h-4 bg-slate-200 dark:bg-[#24242B] rounded w-36" />
                      </td>
                      <td className="py-3 px-3 text-center">
                        <div className="h-6 bg-slate-200 dark:bg-[#24242B] rounded w-14 mx-auto" />
                      </td>
                    </tr>
                  ))
                ) : filteredPrescriptions.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-10 text-center text-slate-400">
                      No prescriptions found. Use Write New Rx to issue a clinical prescription.
                    </td>
                  </tr>
                ) : (
                  filteredPrescriptions.map(rx => {
                    const rxId = rx._id || '';
                    const isSelected = !!rxId && selectedRxIds.includes(rxId);
                    const isConfirming = !!rxId && confirmingDeleteId === rxId;
                    const isSending = !!rxId && sendingRxId === rxId;
                    return (
                      <tr
                        key={rxId || `${rx.customerId}-${rx.date}`}
                        className={`transition ${
                          isSelected
                            ? 'bg-teal-50/60 dark:bg-teal-950/20'
                            : 'hover:bg-slate-50/70 dark:hover:bg-[#24242B]/50'
                        }`}
                      >
                        <td className="py-3 pl-4 pr-1 w-10" onClick={e => e.stopPropagation()}>
                          <input
                            type="checkbox"
                            disabled={!rxId}
                            checked={isSelected}
                            onChange={() => rxId && toggleSelectRx(rxId)}
                            className="w-4 h-4 rounded border-slate-300 dark:border-white/20 text-teal-600 focus:ring-teal-500 cursor-pointer disabled:opacity-30"
                          />
                        </td>
                        <td className="py-3 px-3 text-slate-500 dark:text-slate-400 text-[11px] tabular-nums whitespace-nowrap">
                          {new Date(rx.date).toLocaleDateString('en-IN', {
                            day: '2-digit',
                            month: 'short',
                            year: 'numeric'
                          })}
                        </td>
                        <td className="py-3 px-3">
                          <div className="font-semibold text-slate-900 dark:text-white">{rx.patientName}</div>
                          <div className="text-[11px] text-slate-400 tabular-nums">{rx.patientPhone}</div>
                        </td>
                        <td className="py-3 px-3">
                          <div className="font-medium text-slate-800 dark:text-slate-200">{rx.doctorName}</div>
                          <div className="text-[11px] text-teal-600 dark:text-teal-400 tabular-nums">
                            Reg: {rx.doctorRegNo}
                          </div>
                        </td>
                        <td className="py-3 px-3">
                          <div className="font-medium text-slate-900 dark:text-white">{rx.diagnosis}</div>
                          {rx.clinicalFindings && (
                            <div className="text-[11px] text-slate-400 truncate max-w-xs">{rx.clinicalFindings}</div>
                          )}
                        </td>
                        <td className="py-3 px-3">
                          <div className="text-[11px] text-slate-700 dark:text-slate-300 space-y-0.5">
                            {rx.items.map((item, idx) => (
                              <div key={idx}>
                                {item.medicineName.split(' ')[0]} ({item.dosage})
                              </div>
                            ))}
                          </div>
                        </td>
                        <td className="py-3 px-3">
                          <div className="flex items-center justify-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => setViewingRx(rx)}
                              className="px-2.5 py-1 rounded-lg bg-teal-50 hover:bg-teal-100 dark:bg-teal-500/10 dark:hover:bg-teal-500/20 text-teal-700 dark:text-teal-300 font-semibold text-[11px] border border-teal-200 dark:border-teal-500/30 flex items-center gap-1 cursor-pointer"
                            >
                              <Printer className="w-3 h-3" />
                              <span>View</span>
                            </button>
                            {rx._id && (
                              <button
                                type="button"
                                disabled={isSending}
                                onClick={() => handleSendRxWhatsApp(rx)}
                                className="px-2.5 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-500/10 dark:hover:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 font-semibold text-[11px] border border-emerald-200 dark:border-emerald-500/30 flex items-center gap-1 cursor-pointer disabled:opacity-50"
                                title="Send Rx PDF via WhatsApp"
                              >
                                <Send className="w-3 h-3" />
                                <span>{isSending ? 'Sending' : 'WhatsApp'}</span>
                              </button>
                            )}
                            {rx._id &&
                              (isConfirming ? (
                                <div className="flex items-center gap-1">
                                  <button
                                    type="button"
                                    disabled={deletingId === rx._id}
                                    onClick={() => handleDeleteSingleRx(rx)}
                                    className="px-2 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-semibold cursor-pointer"
                                  >
                                    {deletingId === rx._id ? 'Deleting' : 'Confirm'}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmingDeleteId(null)}
                                    className="px-2 py-1 rounded-lg border border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-300 text-[11px] cursor-pointer"
                                  >
                                    Cancel
                                  </button>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setConfirmingDeleteId(rx._id!)}
                                  className="p-1.5 rounded-lg border border-slate-200 dark:border-white/10 text-slate-400 hover:text-rose-500 hover:bg-rose-500/10 transition cursor-pointer"
                                  title="Delete Prescription"
                                >
                                  <Trash2 className="w-3 h-3" />
                                </button>
                              ))}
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

        {/* Modal 1: Compose Prescription */}
        <AnimatePresence>
          {isComposerOpen && (
            <div
              className="fixed inset-0 z-50 bg-transparent flex items-center justify-center p-4 overflow-y-auto"
              onClick={() => !submitting && setIsComposerOpen(false)}
            >
              <motion.div
                initial={{ opacity: 0, scale: 0.96, y: 12 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.96, y: 12 }}
                transition={SHEET_SPRING}
                onClick={e => e.stopPropagation()}
                className="bg-white/95 dark:bg-[#1C1C22]/95 backdrop-blur-2xl rounded-2xl border border-slate-200 dark:border-white/10 max-w-2xl w-full p-6 space-y-4 shadow-2xl my-8"
              >
                <div className="flex items-center justify-between border-b border-slate-100 dark:border-white/10 pb-3">
                  <div className="flex items-center gap-2">
                    <div className="p-2 rounded-xl bg-teal-50 dark:bg-teal-500/10 text-teal-600 dark:text-teal-400 border border-teal-200 dark:border-teal-500/30">
                      <Pill className="w-5 h-5" />
                    </div>
                    <div>
                      <h3 className="font-bold text-sm text-slate-900 dark:text-white">
                        Compose Dental E-Prescription
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Indian dental pharmacopeia with automatic allergy cross-check guard
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setIsComposerOpen(false)}
                    className="text-slate-400 hover:text-slate-600 dark:hover:text-white p-1 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                {formError && (
                  <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-600 dark:text-rose-300 text-xs font-medium">
                    {formError}
                  </div>
                )}

                <form onSubmit={handleSavePrescription} className="space-y-4 text-xs">
                  {/* Patient & Doctor Selectors */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                        Select Patient
                      </label>
                      <select
                        value={selectedCustomerId}
                        onChange={e => setSelectedCustomerId(e.target.value)}
                        className="w-full px-3 py-2 border border-slate-200 dark:border-white/10 rounded-xl bg-white dark:bg-[#24242B] text-slate-900 dark:text-white focus:outline-none focus:border-teal-500"
                      >
                        {patients.length === 0 ? (
                          <option value="">No patients loaded</option>
                        ) : (
                          patients.map(p => (
                            <option key={p.customerId} value={p.customerId}>
                              {p.name} ({p.phone})
                              {p.medicalAlerts.length > 0 ? ` — Alert: ${p.medicalAlerts.join(', ')}` : ''}
                            </option>
                          ))
                        )}
                      </select>
                    </div>

                    <div>
                      <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                        Consultant Dentist
                      </label>
                      <select
                        value={selectedDoctor.id}
                        onChange={e => {
                          const found = doctors.find(d => d.id === e.target.value);
                          if (found) setSelectedDoctor(found);
                        }}
                        className="w-full px-3 py-2 border border-slate-200 dark:border-white/10 rounded-xl bg-white dark:bg-[#24242B] text-slate-900 dark:text-white focus:outline-none focus:border-teal-500"
                      >
                        {doctors.length === 0 ? (
                          <option value="">No active staff configured</option>
                        ) : (
                          doctors.map(doc => (
                            <option key={doc.id} value={doc.id}>
                              {doc.name} {doc.regNo ? `(Reg: ${doc.regNo})` : ''}
                            </option>
                          ))
                        )}
                      </select>
                    </div>
                  </div>

                  {/* Patient Medical Alerts Banner */}
                  {selectedPatient && selectedPatient.medicalAlerts.length > 0 && (
                    <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/30 flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                        <span className="font-semibold text-amber-900 dark:text-amber-200 text-xs">
                          Documented Medical Alerts: {selectedPatient.medicalAlerts.join(', ')}
                        </span>
                      </div>
                      {hasPenicillinAllergy && (
                        <span className="text-xs font-semibold text-rose-600 dark:text-rose-400 shrink-0">
                          Penicillin Allergy
                        </span>
                      )}
                    </div>
                  )}

                  {/* Diagnosis & Findings */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                        Diagnosis or Clinical Indication
                      </label>
                      <input
                        type="text"
                        required
                        value={diagnosis}
                        onChange={e => setDiagnosis(e.target.value)}
                        placeholder="e.g. Acute Irreversible Pulpitis #36"
                        className="w-full px-3 py-2 border border-slate-200 dark:border-white/10 rounded-xl bg-white dark:bg-[#24242B] text-slate-900 dark:text-white focus:outline-none focus:border-teal-500"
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
                        className="w-full px-3 py-2 border border-slate-200 dark:border-white/10 rounded-xl bg-white dark:bg-[#24242B] text-slate-900 dark:text-white focus:outline-none focus:border-teal-500"
                      />
                    </div>
                  </div>

                  {/* Quick Drug Preset Buttons */}
                  <div className="space-y-1.5">
                    <div className="text-[11px] font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                      <span>Standard Indian Dental Drug Presets</span>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {DENTAL_DRUG_PRESETS.map((preset, idx) => (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => handleAddPreset(preset)}
                          className="px-2.5 py-1 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-[#24242B] dark:hover:bg-[#2c2c35] text-slate-700 dark:text-slate-200 font-medium text-[11px] border border-slate-200 dark:border-white/10 transition cursor-pointer flex items-center gap-1"
                        >
                          <Plus className="w-3 h-3 text-teal-600 dark:text-teal-400" />
                          <span>{preset.label}</span>
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Custom Medication Builder */}
                  <div className="p-3 rounded-xl bg-slate-50 dark:bg-[#121216] border border-slate-200 dark:border-white/10 space-y-2">
                    <div className="text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                      Add Custom Medication
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                      <input
                        type="text"
                        value={customMed.medicineName}
                        onChange={e => setCustomMed({ ...customMed, medicineName: e.target.value })}
                        placeholder="Medicine name"
                        className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-[#24242B] text-slate-900 dark:text-white"
                      />
                      <input
                        type="text"
                        value={customMed.dosage}
                        onChange={e => setCustomMed({ ...customMed, dosage: e.target.value })}
                        placeholder="Dosage (e.g. 1 Tab BID)"
                        className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-[#24242B] text-slate-900 dark:text-white"
                      />
                      <input
                        type="text"
                        value={customMed.duration}
                        onChange={e => setCustomMed({ ...customMed, duration: e.target.value })}
                        placeholder="Duration"
                        className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-[#24242B] text-slate-900 dark:text-white"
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
                    <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                      {rxItems.map((item, idx) => {
                        const isPenItem =
                          item.medicineName.toLowerCase().includes('amox') ||
                          item.medicineName.toLowerCase().includes('augmentin') ||
                          (item.genericComposition || '').toLowerCase().includes('amoxicillin');
                        return (
                          <div
                            key={idx}
                            className={`p-3 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-2 ${
                              isPenItem && hasPenicillinAllergy
                                ? 'bg-rose-500/10 border-rose-500/40'
                                : 'bg-slate-50 dark:bg-[#24242B] border-slate-200 dark:border-white/10'
                            }`}
                          >
                            <div className="space-y-0.5">
                              <div className="font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                                <span>{item.medicineName}</span>
                                {isPenItem && hasPenicillinAllergy && (
                                  <span className="text-[11px] font-semibold text-rose-600 dark:text-rose-400 flex items-center gap-1">
                                    <AlertTriangle className="w-3 h-3" />
                                    Contraindicated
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
                              className="text-slate-400 hover:text-rose-500 p-1 self-end sm:self-center cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        );
                      })}
                    </div>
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
                            Patient has a recorded <strong>Penicillin Allergy</strong>. Prescribing Augmentin or
                            Amoxicillin risks acute anaphylaxis.
                          </p>
                          <div className="text-[11px] font-semibold text-teal-700 dark:text-teal-300 mt-1">
                            Recommended safe alternative: <strong>Dalacin C 300mg (Clindamycin)</strong> or{' '}
                            <strong>Erythromycin 500mg</strong>.
                          </div>
                        </div>
                      </div>

                      <label className="flex items-center gap-2 pt-1.5 border-t border-rose-500/20 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={overrideAllergy}
                          onChange={e => setOverrideAllergy(e.target.checked)}
                          className="rounded text-rose-600 focus:ring-rose-500"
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

                  {/* Form Buttons */}
                  <div className="flex justify-end gap-2 pt-3 border-t border-slate-100 dark:border-white/10">
                    <button
                      type="button"
                      onClick={() => setIsComposerOpen(false)}
                      className="px-4 py-2 rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/5 text-xs font-semibold cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={submitting || (showAllergyWarning && !overrideAllergy)}
                      className={`px-5 py-2 rounded-xl font-semibold text-xs text-white ${
                        showAllergyWarning && !overrideAllergy
                          ? 'bg-slate-400 dark:bg-[#24242B] cursor-not-allowed'
                          : 'bg-teal-600 hover:bg-teal-700 cursor-pointer'
                      }`}
                    >
                      {submitting ? 'Saving Rx...' : 'Sign & Issue Prescription'}
                    </button>
                  </div>
                </form>
              </motion.div>
            </div>
          )}
        </AnimatePresence>

        {/* Modal 2: View, Print & Dispatch Official Rx Slip */}
        <AnimatePresence>
          {viewingRx && (
            <div
              className="fixed inset-0 z-50 bg-transparent flex items-center justify-center p-4 overflow-y-auto"
              onClick={() => setViewingRx(null)}
            >
              <motion.div
                initial={{ opacity: 0, scale: 0.96, y: 12 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.96, y: 12 }}
                transition={SHEET_SPRING}
                onClick={e => e.stopPropagation()}
                className="bg-white rounded-2xl border border-slate-200 max-w-xl w-full p-8 space-y-6 shadow-2xl text-slate-900 print:p-0 print:border-0 my-8"
              >
                {/* Action Bar */}
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3 print:hidden">
                  <span className="font-bold text-xs text-slate-600">Official Clinical Rx Slip</span>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => window.print()}
                      className="px-3 py-1.5 rounded-xl bg-[#1C1C22] hover:bg-[#24242B] text-white font-semibold text-xs flex items-center gap-1.5 cursor-pointer"
                    >
                      <Printer className="w-3.5 h-3.5" />
                      <span>Print Rx</span>
                    </button>
                    {viewingRx._id && (
                      <button
                        type="button"
                        disabled={sendingRxId === viewingRx._id}
                        onClick={() => handleSendRxWhatsApp(viewingRx)}
                        className="px-3 py-1.5 rounded-xl bg-teal-600 hover:bg-teal-700 disabled:opacity-50 text-white font-semibold text-xs flex items-center gap-1.5 cursor-pointer"
                      >
                        <Send className="w-3.5 h-3.5" />
                        <span>
                          {sendingRxId === viewingRx._id ? 'Sending PDF...' : 'Send Rx PDF on WhatsApp'}
                        </span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={async () => {
                        const text = `*${displayClinicName}*\n*Prescription for ${viewingRx.patientName}*\nDoctor: ${viewingRx.doctorName}\nDiagnosis: ${viewingRx.diagnosis}\n\n*Medications:*\n${viewingRx.items
                          .map(
                            (i, idx) =>
                              `${idx + 1}. ${i.medicineName} - ${i.dosage} x ${i.duration}${i.instructions ? ` (${i.instructions})` : ''}`
                          )
                          .join('\n')}`;
                        try {
                          await navigator.clipboard.writeText(text);
                          showBanner('success', 'Copied Rx summary to clipboard');
                        } catch {
                          showBanner('error', 'Clipboard write permission unavailable');
                        }
                      }}
                      className="px-3 py-1.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 font-semibold text-xs flex items-center gap-1.5 cursor-pointer"
                    >
                      <Share2 className="w-3.5 h-3.5" />
                      <span>Copy Text</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setViewingRx(null)}
                      className="text-slate-400 hover:text-slate-600 p-1 cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Printable Letterhead Header */}
                <div className="border-b-2 border-teal-700 pb-4 text-center space-y-1">
                  <h2 className="text-xl font-bold text-teal-800">{displayClinicName}</h2>
                  <div className="text-xs text-slate-600 font-medium">
                    Comprehensive Dental Care · Implantology · Orthodontics · Aesthetic Dentistry
                  </div>
                  {branchContactLine && (
                    <div className="text-[11px] text-slate-500 tabular-nums">{branchContactLine}</div>
                  )}
                </div>

                {/* Doctor & Patient Info Strip */}
                <div className="grid grid-cols-2 gap-4 text-xs border-b border-slate-200 pb-3">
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
                      Patient: {viewingRx.patientName} ({viewingRx.patientPhone})
                    </div>
                  </div>
                </div>

                {/* Diagnosis */}
                <div className="text-xs">
                  <span className="font-bold text-slate-700">Diagnosis: </span>
                  <span className="font-semibold text-slate-900">{viewingRx.diagnosis}</span>
                  {viewingRx.clinicalFindings && (
                    <div className="text-[11px] text-slate-500 mt-0.5">
                      Clinical Findings: {viewingRx.clinicalFindings}
                    </div>
                  )}
                </div>

                {/* Rx Symbol & Medication Table */}
                <div className="space-y-2">
                  <div className="text-2xl font-bold text-teal-800">Rx</div>
                  <table className="w-full text-left text-xs border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200 text-[11px] font-bold text-slate-500">
                        <th className="py-2">#</th>
                        <th className="py-2">Medicine Name & Formulation</th>
                        <th className="py-2">Dosage</th>
                        <th className="py-2">Duration</th>
                        <th className="py-2">Instructions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {viewingRx.items.map((item, idx) => (
                        <tr key={idx}>
                          <td className="py-2.5 font-bold text-slate-400 tabular-nums">{idx + 1}</td>
                          <td className="py-2.5">
                            <div className="font-bold text-slate-900">{item.medicineName}</div>
                            {item.genericComposition && (
                              <div className="text-[10px] text-slate-500">{item.genericComposition}</div>
                            )}
                          </td>
                          <td className="py-2.5 font-semibold text-teal-700 tabular-nums">{item.dosage}</td>
                          <td className="py-2.5 tabular-nums">{item.duration}</td>
                          <td className="py-2.5 text-slate-600 text-[11px]">{item.instructions || 'As advised'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Signature Block */}
                <div className="pt-10 flex justify-between items-end text-xs">
                  <div className="text-[10px] text-slate-400">
                    Computer-generated digital clinical prescription valid across licensed pharmacies
                  </div>
                  <div className="text-center">
                    <div className="w-36 border-b border-slate-400 mb-1" />
                    <div className="font-bold text-slate-800">{viewingRx.doctorName}</div>
                    <div className="text-[10px] text-slate-500">Authorized Signature & Seal</div>
                  </div>
                </div>
              </motion.div>
            </div>
          )}
        </AnimatePresence>

        {/* Modal 3: Batch Delete Confirmation */}
        <AnimatePresence>
          {isBatchDeleteModalOpen && (
            <div
              className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-transparent"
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
                  <p className="font-semibold tabular-nums">Selected Prescriptions: {selectedRxIds.length}</p>
                  <p className="text-[11px] text-rose-600/80 dark:text-rose-300/80 mt-0.5">
                    Deleted Rx slips cannot be recovered once removed.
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
                      {isSubmittingBatchDelete ? 'Deleting...' : `Confirm Delete (${selectedRxIds.length})`}
                    </span>
                  </button>
                </div>
              </motion.div>
            </div>
          )}
        </AnimatePresence>
      </div>
    </MotionConfig>
  );
};

export default PrescriptionManagerView;
