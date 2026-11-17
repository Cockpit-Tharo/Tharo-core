'use client';

import React, { useState, useMemo, useEffect, useCallback } from 'react';
import { MotionConfig, motion, AnimatePresence } from 'framer-motion';
import {
  DentalPatientEMR,
  DentalClinicalMedia,
  DentalClinicalMediaCategory
} from '@/types/dental';
import { useBranch } from '@/context/BranchContext';
import { apiClient, getAuthToken, getStoredTenantId } from '@/lib/api';
import { formatPatientPhone } from '@/lib/dentalMasking';
import { BulkCsvImporterModal } from '../migration/BulkCsvImporterModal';
import {
  Users,
  Search,
  AlertTriangle,
  FileText,
  Calendar,
  ArrowRight,
  ShieldAlert,
  Activity,
  Plus,
  RefreshCw,
  MessageCircle,
  CheckCircle2,
  Stethoscope,
  Edit2,
  Trash2,
  Receipt,
  Pill,
  Truck,
  ChevronDown,
  X,
  Image as ImageIcon,
  Upload,
  Maximize2,
  ExternalLink,
  AlertCircle
} from 'lucide-react';

interface PatientDirectoryViewProps {
  patients: DentalPatientEMR[];
  branchId?: string;
  loading?: boolean;
  onRefresh?: () => void;
  onSelectPatientChart: (patient: {
    customerId: string;
    patientName: string;
    patientPhone: string;
  }) => void;
  onNewPrescription: (patient: DentalPatientEMR) => void;
  onBookAppointment: (patient: DentalPatientEMR) => void;
  onOpenWhatsApp: (patient: DentalPatientEMR) => void;
  maskPatientPii?: boolean;
}

const SHEET_SPRING = { type: 'spring' as const, stiffness: 420, damping: 34, mass: 0.85 };

const IMAGING_CATEGORIES: Array<{ id: 'all' | DentalClinicalMediaCategory; label: string }> = [
  { id: 'all', label: 'All Scans' },
  { id: 'iopa', label: 'IOPA' },
  { id: 'opg', label: 'OPG' },
  { id: 'cbct', label: 'CBCT' },
  { id: 'intraoral', label: 'Intraoral' },
  { id: 'document', label: 'Document' }
];

const formatCategoryLabel = (cat: string) => {
  switch (cat) {
    case 'iopa':
      return 'IOPA X-Ray';
    case 'opg':
      return 'OPG Panoramic';
    case 'cbct':
      return 'CBCT 3D';
    case 'intraoral':
      return 'Intraoral Cam';
    case 'document':
      return 'Clinical Doc';
    default:
      return cat;
  }
};

const formatGenderLabel = (gender?: string) => {
  if (!gender) return 'Patient';
  const g = gender.toLowerCase();
  if (g === 'female') return 'Female';
  if (g === 'male') return 'Male';
  return 'Other';
};

const cleanAlertLabel = (alert: string) => {
  return alert
    .replace(/\s*Allergy/gi, '')
    .replace(/\s*Sensitive/gi, '')
    .replace(/\s*Type\s*2/gi, '')
    .replace(/\s*Type\s*1/gi, '')
    .trim();
};

export const PatientDirectoryView: React.FC<PatientDirectoryViewProps> = ({
  patients,
  branchId: propBranchId,
  loading = false,
  onRefresh,
  onSelectPatientChart,
  onNewPrescription,
  onBookAppointment,
  onOpenWhatsApp,
  maskPatientPii = false
}) => {
  const { selectedBranchId, currentBranch } = useBranch();
  const activeBranchId = propBranchId || selectedBranchId || currentBranch?.id || 'branch_calicut';
  const [isImportModalOpen, setIsImportModalOpen] = useState(false);

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedFilter, setSelectedFilter] = useState<
    'all' | 'allergies' | 'active_treatment' | 'dues'
  >('all');
  const [selectedPatientModal, setSelectedPatientModal] = useState<DentalPatientEMR | null>(null);
  const [profileSection, setProfileSection] = useState<'overview' | 'imaging'>('overview');

  // Inline Notification Banner & Modal Form Errors
  const [statusBanner, setStatusBanner] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const showNotice = useCallback((type: 'success' | 'error', text: string) => {
    setStatusBanner({ type, text });
    setTimeout(() => {
      setStatusBanner(prev => (prev?.text === text ? null : prev));
    }, 4200);
  }, []);

  // Clinical Imaging & X-Ray Vault State for selectedPatientModal
  const [imagingList, setImagingList] = useState<DentalClinicalMedia[]>([]);
  const [imagingLoading, setImagingLoading] = useState(false);
  const [imagingCategoryFilter, setImagingCategoryFilter] = useState<
    'all' | DentalClinicalMediaCategory
  >('all');
  const [imagingToothFilter, setImagingToothFilter] = useState('');
  const [uploadingMedia, setUploadingMedia] = useState(false);
  const [mediaFile, setMediaFile] = useState<File | null>(null);
  const [mediaCategory, setMediaCategory] = useState<DentalClinicalMediaCategory>('iopa');
  const [mediaToothInput, setMediaToothInput] = useState('');
  const [mediaCaption, setMediaCaption] = useState('');
  const [mediaExternalUrl, setMediaExternalUrl] = useState('');
  const [mediaFormError, setMediaFormError] = useState<string | null>(null);
  const [confirmDeleteMediaId, setConfirmDeleteMediaId] = useState<string | null>(null);
  const [deletingMediaId, setDeletingMediaId] = useState<string | null>(null);
  const [lightboxMedia, setLightboxMedia] = useState<DentalClinicalMedia | null>(null);

  const loadPatientImaging = useCallback(
    async (
      customerId: string,
      category: 'all' | DentalClinicalMediaCategory = imagingCategoryFilter,
      toothQuery: string = imagingToothFilter
    ) => {
      if (!customerId) return;
      setImagingLoading(true);
      try {
        const params = new URLSearchParams({ customerId });
        if (category !== 'all') params.set('category', category);
        const cleanTooth = toothQuery.trim();
        if (cleanTooth && !Number.isNaN(Number(cleanTooth))) {
          params.set('toothNumber', cleanTooth);
        }
        const res = await apiClient(`/api/dental/imaging?${params.toString()}`);
        setImagingList(res?.media || []);
      } catch (err: any) {
        setMediaFormError(err?.message || 'Unable to load clinical imaging');
      } finally {
        setImagingLoading(false);
      }
    },
    [imagingCategoryFilter, imagingToothFilter]
  );

  useEffect(() => {
    if (selectedPatientModal?.customerId) {
      loadPatientImaging(selectedPatientModal.customerId, imagingCategoryFilter, imagingToothFilter);
    } else {
      setImagingList([]);
      setConfirmDeleteMediaId(null);
      setMediaFormError(null);
    }
  }, [
    selectedPatientModal?.customerId,
    imagingCategoryFilter,
    imagingToothFilter,
    loadPatientImaging
  ]);

  const handleOpenPatientProfile = (
    patient: DentalPatientEMR,
    initialTab: 'overview' | 'imaging' = 'overview'
  ) => {
    setProfileSection(initialTab);
    setImagingCategoryFilter('all');
    setImagingToothFilter('');
    setMediaFile(null);
    setMediaToothInput('');
    setMediaCaption('');
    setMediaExternalUrl('');
    setMediaFormError(null);
    setSelectedPatientModal(patient);
  };

  const handleUploadImaging = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPatientModal) return;
    setMediaFormError(null);

    if (!mediaFile && !mediaExternalUrl.trim()) {
      setMediaFormError('Select an X-Ray or clinical photo file, or enter a media URL');
      return;
    }

    setUploadingMedia(true);
    try {
      const targetBranch =
        activeBranchId && activeBranchId !== 'all' ? activeBranchId : 'branch_calicut';

      if (mediaFile) {
        const formData = new FormData();
        formData.append('file', mediaFile);
        formData.append('customerId', selectedPatientModal.customerId);
        formData.append('patientName', selectedPatientModal.name);
        formData.append('branchId', targetBranch);
        formData.append('category', mediaCategory);
        if (mediaToothInput.trim()) formData.append('toothNumbers', mediaToothInput.trim());
        if (mediaCaption.trim()) formData.append('caption', mediaCaption.trim());

        let token = await getAuthToken();
        const tenantId = getStoredTenantId();
        let res = await fetch('/api/dental/imaging', {
          method: 'POST',
          headers: {
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
            ...(tenantId ? { 'x-tenant-id': tenantId } : {})
          },
          body: formData
        });
        if (res.status === 401) {
          token = await getAuthToken(true);
          res = await fetch('/api/dental/imaging', {
            method: 'POST',
            headers: {
              ...(token ? { Authorization: `Bearer ${token}` } : {}),
              ...(tenantId ? { 'x-tenant-id': tenantId } : {})
            },
            body: formData
          });
        }
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(data?.error || 'Upload failed');
        }
      } else {
        await apiClient('/api/dental/imaging', {
          method: 'POST',
          body: JSON.stringify({
            customerId: selectedPatientModal.customerId,
            patientName: selectedPatientModal.name,
            branchId: targetBranch,
            category: mediaCategory,
            toothNumbers: mediaToothInput.trim(),
            caption: mediaCaption.trim(),
            url: mediaExternalUrl.trim()
          })
        });
      }

      setMediaFile(null);
      setMediaToothInput('');
      setMediaCaption('');
      setMediaExternalUrl('');
      showNotice('success', `Saved scan to ${selectedPatientModal.name}'s Imaging Vault`);
      await loadPatientImaging(
        selectedPatientModal.customerId,
        imagingCategoryFilter,
        imagingToothFilter
      );
    } catch (err: any) {
      setMediaFormError(err?.message || 'Failed to upload clinical scan');
    } finally {
      setUploadingMedia(false);
    }
  };

  const handleDeleteImaging = async (mediaId: string) => {
    if (!selectedPatientModal) return;
    setDeletingMediaId(mediaId);
    try {
      await apiClient(`/api/dental/imaging/${mediaId}`, { method: 'DELETE' });
      setConfirmDeleteMediaId(null);
      setImagingList(prev => prev.filter(m => m._id !== mediaId));
      if (lightboxMedia?._id === mediaId) setLightboxMedia(null);
      showNotice('success', 'Clinical scan removed from vault');
    } catch (err: any) {
      setMediaFormError(err?.message || 'Failed to delete scan');
    } finally {
      setDeletingMediaId(null);
    }
  };

  // Add Patient Modal State
  const [isAddPatientOpen, setIsAddPatientOpen] = useState(false);
  const [isSubmittingPatient, setIsSubmittingPatient] = useState(false);
  const [newPatient, setNewPatient] = useState({
    name: '',
    phone: '+91 ',
    age: '',
    gender: 'female' as 'male' | 'female' | 'other',
    medicalAlerts: [] as string[],
    notes: ''
  });

  const toggleAlert = (alertName: string) => {
    setNewPatient(prev => ({
      ...prev,
      medicalAlerts: prev.medicalAlerts.includes(alertName)
        ? prev.medicalAlerts.filter(a => a !== alertName)
        : [...prev.medicalAlerts, alertName]
    }));
  };

  const handleSavePatient = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!newPatient.name.trim() || !newPatient.phone.trim()) return;
    setIsSubmittingPatient(true);
    try {
      await apiClient('/api/dental/patients', {
        method: 'POST',
        body: JSON.stringify({
          name: newPatient.name.trim(),
          phone: newPatient.phone.trim(),
          age: newPatient.age ? parseInt(newPatient.age, 10) : undefined,
          gender: newPatient.gender,
          medicalAlerts: newPatient.medicalAlerts,
          notes: newPatient.notes.trim()
        })
      });
      const savedName = newPatient.name.trim();
      setIsAddPatientOpen(false);
      setNewPatient({
        name: '',
        phone: '+91 ',
        age: '',
        gender: 'female',
        medicalAlerts: [],
        notes: ''
      });
      showNotice('success', `Patient ${savedName} added to directory`);
      onRefresh?.();
    } catch (err: any) {
      setFormError(err?.message || 'Could not save patient');
    } finally {
      setIsSubmittingPatient(false);
    }
  };

  // Edit Patient State
  const [editingPatient, setEditingPatient] = useState<DentalPatientEMR | null>(null);
  const [isSubmittingEdit, setIsSubmittingEdit] = useState(false);
  const [editForm, setEditForm] = useState({
    name: '',
    phone: '',
    age: '',
    gender: 'female' as 'male' | 'female' | 'other',
    medicalAlerts: [] as string[],
    notes: ''
  });

  const handleOpenEdit = (p: DentalPatientEMR) => {
    setFormError(null);
    setEditingPatient(p);
    setEditForm({
      name: p.name || '',
      phone: p.phone || '',
      age: p.age ? String(p.age) : '',
      gender: p.gender || 'female',
      medicalAlerts: p.medicalAlerts ? [...p.medicalAlerts] : [],
      notes: ''
    });
    if (selectedPatientModal) setSelectedPatientModal(null);
  };

  const toggleEditAlert = (alertName: string) => {
    setEditForm(prev => ({
      ...prev,
      medicalAlerts: prev.medicalAlerts.includes(alertName)
        ? prev.medicalAlerts.filter(a => a !== alertName)
        : [...prev.medicalAlerts, alertName]
    }));
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!editingPatient || !editForm.name.trim() || !editForm.phone.trim()) return;
    setIsSubmittingEdit(true);
    try {
      await apiClient(`/api/dental/patients/${editingPatient._id || editingPatient.customerId}`, {
        method: 'PUT',
        body: JSON.stringify({
          name: editForm.name.trim(),
          phone: editForm.phone.trim(),
          age: editForm.age ? parseInt(editForm.age, 10) : undefined,
          gender: editForm.gender,
          medicalAlerts: editForm.medicalAlerts,
          notes: editForm.notes.trim()
        })
      });
      const updatedName = editForm.name.trim();
      setEditingPatient(null);
      showNotice('success', `Updated record for ${updatedName}`);
      onRefresh?.();
    } catch (err: any) {
      setFormError(err?.message || 'Could not update patient');
    } finally {
      setIsSubmittingEdit(false);
    }
  };

  // Granular Patient Deletion State (Single & Batch)
  type DeletePreset =
    | 'profile_only'
    | 'profile_and_clinical'
    | 'profile_and_financial'
    | 'full_wipeout'
    | 'custom';

  const [patientsToDelete, setPatientsToDelete] = useState<DentalPatientEMR[]>([]);
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [isSubmittingDelete, setIsSubmittingDelete] = useState(false);
  const [deletePreset, setDeletePreset] = useState<DeletePreset>('profile_only');
  const [deleteOptions, setDeleteOptions] = useState({
    deleteBilling: false,
    deleteConditions: false,
    deleteAppointments: false,
    deletePrescriptions: false,
    deleteLabOrders: false
  });

  const handleOpenDeleteSingle = (p: DentalPatientEMR) => {
    setFormError(null);
    setPatientsToDelete([p]);
    setDeletePreset('profile_only');
    setDeleteOptions({
      deleteBilling: false,
      deleteConditions: false,
      deleteAppointments: false,
      deletePrescriptions: false,
      deleteLabOrders: false
    });
    setIsDeleteModalOpen(true);
  };

  // Escape key closes topmost open overlay cleanly
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (lightboxMedia) {
        setLightboxMedia(null);
      } else if (isDeleteModalOpen && !isSubmittingDelete) {
        setIsDeleteModalOpen(false);
      } else if (editingPatient && !isSubmittingEdit) {
        setEditingPatient(null);
      } else if (isAddPatientOpen && !isSubmittingPatient) {
        setIsAddPatientOpen(false);
      } else if (selectedPatientModal) {
        setSelectedPatientModal(null);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    lightboxMedia,
    isDeleteModalOpen,
    isSubmittingDelete,
    editingPatient,
    isSubmittingEdit,
    isAddPatientOpen,
    isSubmittingPatient,
    selectedPatientModal
  ]);

  // Filtered patients
  const filteredPatients = useMemo(() => {
    return patients.filter(p => {
      const matchSearch =
        p.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        p.phone.includes(searchQuery) ||
        p.teethSummary.toLowerCase().includes(searchQuery.toLowerCase());

      if (!matchSearch) return false;

      if (selectedFilter === 'allergies') {
        return p.medicalAlerts.some(
          a => a.toLowerCase().includes('allergy') || a.toLowerCase().includes('sensitive')
        );
      }
      if (selectedFilter === 'active_treatment') {
        return p.activeTreatmentsCount > 0;
      }
      if (selectedFilter === 'dues') {
        return p.pendingDue > 0;
      }
      return true;
    });
  }, [patients, searchQuery, selectedFilter]);

  // Batch Multi-Select & Delete State
  const [selectedPatientIds, setSelectedPatientIds] = useState<string[]>([]);

  const toggleSelectPatient = (id: string) => {
    setSelectedPatientIds(prev =>
      prev.includes(id) ? prev.filter(item => item !== id) : [...prev, id]
    );
  };

  const isAllPatientsSelected =
    filteredPatients.length > 0 &&
    filteredPatients.every(p => selectedPatientIds.includes(p._id || p.customerId));
  const isSomePatientsSelected = selectedPatientIds.length > 0 && !isAllPatientsSelected;

  const toggleSelectAllPatients = () => {
    const allIds = filteredPatients.map(p => p._id || p.customerId);
    if (isAllPatientsSelected) {
      setSelectedPatientIds(prev => prev.filter(id => !allIds.includes(id)));
    } else {
      setSelectedPatientIds(prev => Array.from(new Set([...prev, ...allIds])));
    }
  };

  const handleOpenDeleteBatch = () => {
    const selected = filteredPatients.filter(p =>
      selectedPatientIds.includes(p._id || p.customerId)
    );
    if (selected.length === 0) return;
    setFormError(null);
    setPatientsToDelete(selected);
    setDeletePreset('profile_only');
    setDeleteOptions({
      deleteBilling: false,
      deleteConditions: false,
      deleteAppointments: false,
      deletePrescriptions: false,
      deleteLabOrders: false
    });
    setIsDeleteModalOpen(true);
  };

  const handlePresetChange = (preset: DeletePreset) => {
    setDeletePreset(preset);
    if (preset === 'profile_only') {
      setDeleteOptions({
        deleteBilling: false,
        deleteConditions: false,
        deleteAppointments: false,
        deletePrescriptions: false,
        deleteLabOrders: false
      });
    } else if (preset === 'profile_and_clinical') {
      setDeleteOptions({
        deleteBilling: false,
        deleteConditions: true,
        deleteAppointments: false,
        deletePrescriptions: true,
        deleteLabOrders: false
      });
    } else if (preset === 'profile_and_financial') {
      setDeleteOptions({
        deleteBilling: true,
        deleteConditions: false,
        deleteAppointments: false,
        deletePrescriptions: false,
        deleteLabOrders: false
      });
    } else if (preset === 'full_wipeout') {
      setDeleteOptions({
        deleteBilling: true,
        deleteConditions: true,
        deleteAppointments: true,
        deletePrescriptions: true,
        deleteLabOrders: true
      });
    }
  };

  const handleToggleOption = (key: keyof typeof deleteOptions) => {
    setDeletePreset('custom');
    setDeleteOptions(prev => ({
      ...prev,
      [key]: !prev[key]
    }));
  };

  const handleConfirmDelete = async () => {
    if (!patientsToDelete || patientsToDelete.length === 0) return;
    setIsSubmittingDelete(true);
    setFormError(null);
    try {
      const ids = patientsToDelete.map(p => p._id || p.customerId).filter(Boolean) as string[];
      await apiClient('/api/dental/patients/batch-delete', {
        method: 'POST',
        body: JSON.stringify({
          ids,
          ...deleteOptions
        })
      });

      setSelectedPatientIds(prev => prev.filter(id => !ids.includes(id)));
      if (
        selectedPatientModal &&
        ids.includes(selectedPatientModal._id || selectedPatientModal.customerId)
      ) {
        setSelectedPatientModal(null);
      }
      if (editingPatient && ids.includes(editingPatient._id || editingPatient.customerId)) {
        setEditingPatient(null);
      }
      const deletedCount = ids.length;
      setIsDeleteModalOpen(false);
      setPatientsToDelete([]);
      showNotice(
        'success',
        `Removed ${deletedCount} patient ${deletedCount === 1 ? 'record' : 'records'}`
      );
      onRefresh?.();
    } catch (err: any) {
      setFormError(err?.message || 'Could not delete patient data');
    } finally {
      setIsSubmittingDelete(false);
    }
  };

  // Aggregate stats
  const stats = useMemo(() => {
    const total = patients.length;
    const withAllergies = patients.filter(p =>
      p.medicalAlerts.some(
        a => a.toLowerCase().includes('allergy') || a.toLowerCase().includes('sensitive')
      )
    ).length;
    const totalDues = patients.reduce((sum, p) => sum + (p.pendingDue || 0), 0);
    const activeTreatments = patients.reduce((sum, p) => sum + (p.activeTreatmentsCount || 0), 0);
    return { total, withAllergies, totalDues, activeTreatments };
  }, [patients]);

  return (
    <MotionConfig reducedMotion="user">
      <div className="space-y-3.5">
        {/* Inline Status Banner */}
        <AnimatePresence>
          {statusBanner && (
            <motion.div
              initial={{ opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              className={`p-3 rounded-xl border flex items-center justify-between gap-3 text-xs ${
                statusBanner.type === 'success'
                  ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
                  : 'bg-rose-500/10 border-rose-500/30 text-rose-700 dark:text-rose-300'
              }`}
            >
              <div className="flex items-center gap-2 font-medium">
                {statusBanner.type === 'success' ? (
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                ) : (
                  <AlertCircle className="w-4 h-4 shrink-0" />
                )}
                <span>{statusBanner.text}</span>
              </div>
              <button
                type="button"
                onClick={() => setStatusBanner(null)}
                className="p-1 rounded-lg hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Toolbar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="flex items-center gap-1.5 overflow-x-auto text-xs scrollbar-none pb-0.5">
            {[
              { id: 'all', label: 'All' },
              { id: 'allergies', label: 'Alerts' },
              { id: 'active_treatment', label: 'Active RCT' },
              { id: 'dues', label: 'Pending Dues' }
            ].map(filter => (
              <button
                key={filter.id}
                type="button"
                onClick={() => setSelectedFilter(filter.id as any)}
                className={`px-3 py-1 rounded-xl text-xs font-semibold transition cursor-pointer whitespace-nowrap ${
                  selectedFilter === filter.id
                    ? 'bg-teal-600 text-white'
                    : 'bg-white dark:bg-[#1C1C22] text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-white/10 hover:border-slate-300 dark:hover:border-white/20'
                }`}
              >
                {filter.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            {onRefresh && (
              <button
                type="button"
                onClick={onRefresh}
                className="p-1.5 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#1C1C22] text-slate-500 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white transition cursor-pointer"
                title="Refresh"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              </button>
            )}

            <div className="relative flex-1 sm:flex-initial">
              <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                placeholder="Search patients"
                className="pl-8 pr-3 py-1.5 text-xs bg-white dark:bg-[#1C1C22] border border-slate-200 dark:border-white/10 rounded-xl focus:outline-none focus:border-teal-500 w-full sm:w-56 text-slate-800 dark:text-white"
              />
            </div>

            <button
              type="button"
              onClick={() => setIsImportModalOpen(true)}
              className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#1C1C22] hover:border-teal-500 text-slate-700 dark:text-slate-200 font-semibold text-xs flex items-center gap-1.5 transition cursor-pointer shrink-0"
              title="Import Patients from CSV"
            >
              <Upload className="w-3.5 h-3.5 text-teal-600" />
              <span>Import CSV</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setFormError(null);
                setIsAddPatientOpen(true);
              }}
              className="px-3 py-1.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-semibold text-xs flex items-center gap-1.5 transition cursor-pointer shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Patient</span>
            </button>
          </div>
        </div>

        {/* 4 KPI Cards */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="p-3.5 rounded-2xl bg-white dark:bg-[#1C1C22] border border-slate-200/80 dark:border-white/10">
            <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
              Total Patients
            </div>
            <div className="text-xl font-bold text-slate-900 dark:text-white mt-0.5 tabular-nums">
              {stats.total}
            </div>
          </div>

          <div className="p-3.5 rounded-2xl bg-white dark:bg-[#1C1C22] border border-slate-200/80 dark:border-white/10">
            <div className="text-[11px] font-semibold text-rose-500 flex items-center gap-1">
              <ShieldAlert className="w-3.5 h-3.5" />
              <span>Medical Alerts</span>
            </div>
            <div className="text-xl font-bold text-rose-600 dark:text-rose-400 mt-0.5 tabular-nums">
              {stats.withAllergies}
            </div>
          </div>

          <div className="p-3.5 rounded-2xl bg-white dark:bg-[#1C1C22] border border-slate-200/80 dark:border-white/10">
            <div className="text-[11px] font-semibold text-teal-600 dark:text-teal-400 flex items-center gap-1">
              <Activity className="w-3.5 h-3.5" />
              <span>Active RCTs</span>
            </div>
            <div className="text-xl font-bold text-teal-600 dark:text-teal-400 mt-0.5 tabular-nums">
              {stats.activeTreatments}
            </div>
          </div>

          <div className="p-3.5 rounded-2xl bg-white dark:bg-[#1C1C22] border border-slate-200/80 dark:border-white/10">
            <div className="text-[11px] font-semibold text-amber-600 dark:text-amber-400">
              Pending Dues
            </div>
            <div className="text-xl font-bold text-amber-600 dark:text-amber-400 mt-0.5 tabular-nums">
              ₹{stats.totalDues.toLocaleString('en-IN')}
            </div>
          </div>
        </div>

        {/* Batch Selection Action Bar */}
        {selectedPatientIds.length > 0 && (
          <div className="p-3 bg-slate-100 dark:bg-[#24242B] text-slate-900 dark:text-white rounded-2xl border border-slate-200 dark:border-white/10 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <span className="text-teal-600 dark:text-teal-400 font-bold text-xs tabular-nums">
                {selectedPatientIds.length} Selected
              </span>
              <span className="text-xs text-slate-500 dark:text-slate-400 hidden sm:inline tabular-nums">
                {selectedPatientIds.length} of {filteredPatients.length} visible patients
              </span>
              <button
                type="button"
                onClick={toggleSelectAllPatients}
                className="text-xs font-semibold text-teal-600 dark:text-teal-400 hover:underline cursor-pointer"
              >
                {isAllPatientsSelected ? 'Deselect All' : `Select All (${filteredPatients.length})`}
              </button>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setSelectedPatientIds([])}
                className="px-3 py-1.5 rounded-xl border border-slate-300 dark:border-white/10 hover:bg-slate-200 dark:hover:bg-white/5 text-xs text-slate-600 dark:text-slate-300 font-medium transition cursor-pointer"
              >
                Clear Selection
              </button>
              <button
                type="button"
                onClick={handleOpenDeleteBatch}
                className="px-4 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold transition flex items-center gap-1.5 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Delete Selected ({selectedPatientIds.length})</span>
              </button>
            </div>
          </div>
        )}

        {/* Patients Listing */}
        <div className="bg-white dark:bg-[#1C1C22] rounded-2xl border border-slate-200/80 dark:border-white/10 overflow-hidden">
          <div className="hidden md:block w-full overflow-hidden">
            <table className="w-full table-fixed text-left text-xs border-collapse">
              <colgroup>
                <col className="w-[4%]" />
                <col className="w-[19%]" />
                <col className="w-[13%]" />
                <col className="w-[18%]" />
                <col className="w-[16%]" />
                <col className="w-[9%]" />
                <col className="w-[21%]" />
              </colgroup>
              <thead>
                <tr className="bg-slate-50 dark:bg-[#121216] text-[11px] font-semibold text-slate-500 dark:text-slate-400 border-b border-slate-200/80 dark:border-white/10">
                  <th className="py-2.5 pl-3 pr-1 w-8">
                    <input
                      type="checkbox"
                      checked={isAllPatientsSelected}
                      ref={el => {
                        if (el) el.indeterminate = isSomePatientsSelected;
                      }}
                      onChange={toggleSelectAllPatients}
                      className="w-4 h-4 rounded border-slate-300 dark:border-white/20 text-teal-600 focus:ring-teal-500 cursor-pointer"
                      title={isAllPatientsSelected ? 'Deselect all' : 'Select all'}
                    />
                  </th>
                  <th className="py-2.5 px-3">Patient</th>
                  <th className="py-2.5 px-3">Phone</th>
                  <th className="py-2.5 px-3">Alerts</th>
                  <th className="py-2.5 px-3">Summary</th>
                  <th className="py-2.5 px-3 text-right">Due</th>
                  <th className="py-2.5 px-3 text-right pr-3">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-white/10">
                {filteredPatients.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-8 text-center text-slate-400">
                      No matching patients found
                    </td>
                  </tr>
                ) : (
                  filteredPatients.map(patient => {
                    const patientId = patient._id || patient.customerId;
                    const isSelected = selectedPatientIds.includes(patientId);
                    return (
                      <tr
                        key={patientId}
                        className={`transition ${
                          isSelected
                            ? 'bg-teal-50/60 dark:bg-teal-950/20'
                            : 'hover:bg-slate-50/70 dark:hover:bg-[#24242B]/50'
                        }`}
                      >
                        <td className="py-2.5 pl-3 pr-1 w-8" onClick={e => e.stopPropagation()}>
                          <input
                            type="checkbox"
                            checked={isSelected}
                            onChange={() => toggleSelectPatient(patientId)}
                            className="w-4 h-4 rounded border-slate-300 dark:border-white/20 text-teal-600 focus:ring-teal-500 cursor-pointer"
                          />
                        </td>

                        <td className="py-2.5 px-3 truncate">
                          <button
                            type="button"
                            onClick={() => handleOpenPatientProfile(patient, 'overview')}
                            className="font-semibold text-slate-900 dark:text-white hover:text-teal-600 dark:hover:text-teal-400 transition text-left cursor-pointer truncate max-w-full block"
                          >
                            {patient.name}
                          </button>
                          <div className="text-[11px] text-slate-400 truncate mt-0.5 tabular-nums">
                            {patient.gender && (
                              <span>{patient.gender.toLowerCase() === 'female' ? 'F' : 'M'}</span>
                            )}
                            {patient.gender && patient.age && <span> · </span>}
                            {patient.age && <span>{patient.age}y</span>}
                            <span>
                              {' '}
                              · {patient.totalVisits || 1}{' '}
                              {patient.totalVisits === 1 ? 'visit' : 'visits'}
                            </span>
                            {(patient.activeTreatmentsCount || 0) > 0 && (
                              <span className="text-teal-600 dark:text-teal-400 font-semibold">
                                {' '}
                                · {patient.activeTreatmentsCount} active {patient.activeTreatmentsCount === 1 ? 'plan' : 'plans'}
                              </span>
                            )}
                          </div>
                        </td>

                        <td className="py-2.5 px-3 text-slate-600 dark:text-slate-300 text-xs truncate tabular-nums">
                          {formatPatientPhone(patient.phone, maskPatientPii)}
                        </td>

                        <td className="py-2.5 px-3">
                          {patient.medicalAlerts && patient.medicalAlerts.length > 0 ? (
                            <div className="flex flex-wrap items-center gap-1.5">
                              {patient.medicalAlerts.map(alert => {
                                const isPenicillin = alert.toLowerCase().includes('penicillin');
                                const isDiabetic = alert.toLowerCase().includes('diabetic');
                                const label = cleanAlertLabel(alert);
                                return (
                                  <span
                                    key={alert}
                                    className={`text-[11px] font-semibold inline-flex items-center gap-1 shrink-0 ${
                                      isPenicillin
                                        ? 'text-rose-600 dark:text-rose-400'
                                        : isDiabetic
                                        ? 'text-amber-600 dark:text-amber-400'
                                        : 'text-indigo-600 dark:text-indigo-400'
                                    }`}
                                    title={alert}
                                  >
                                    {isPenicillin && <AlertTriangle className="w-3 h-3 shrink-0" />}
                                    <span>{label}</span>
                                  </span>
                                );
                              })}
                            </div>
                          ) : (
                            <span className="text-slate-300 dark:text-slate-600 select-none">-</span>
                          )}
                        </td>

                        <td className="py-2.5 px-3 truncate text-[11px] text-slate-600 dark:text-slate-300">
                          {patient.teethSummary &&
                          patient.teethSummary !== 'No charted pathology' &&
                          patient.teethSummary !== 'No charted teeth' &&
                          patient.teethSummary.trim().length > 0 ? (
                            <span className="truncate block" title={patient.teethSummary}>
                              {patient.teethSummary
                                .replace(/RCT_ACTIVE/g, 'RCT')
                                .replace(/CROWN/g, 'Crown')
                                .replace(/MISSING/g, 'Missing')}
                            </span>
                          ) : (
                            <span className="text-slate-300 dark:text-slate-600 select-none">-</span>
                          )}
                        </td>

                        <td className="py-2.5 px-3 text-right text-xs truncate tabular-nums">
                          {patient.pendingDue > 0 ? (
                            <span className="font-semibold text-amber-600 dark:text-amber-400">
                              ₹{patient.pendingDue.toLocaleString('en-IN')}
                            </span>
                          ) : (
                            <span className="text-emerald-600 dark:text-emerald-400 font-medium">
                              Cleared
                            </span>
                          )}
                        </td>

                        <td className="py-2.5 px-2.5 text-right">
                          <div className="flex items-center justify-end gap-1">
                            <button
                              type="button"
                              onClick={() => handleOpenPatientProfile(patient, 'imaging')}
                              className="p-1.5 rounded-md bg-slate-100 hover:bg-slate-200 dark:bg-[#24242B] dark:hover:bg-white/10 text-slate-600 dark:text-slate-300 transition cursor-pointer"
                              title="X-Rays & Imaging Vault"
                            >
                              <ImageIcon className="w-3.5 h-3.5" />
                            </button>

                            <button
                              type="button"
                              onClick={() =>
                                onSelectPatientChart({
                                  customerId: patient.customerId,
                                  patientName: patient.name,
                                  patientPhone: patient.phone
                                })
                              }
                              className="px-2 py-1 rounded-md bg-teal-50 hover:bg-teal-100 dark:bg-teal-500/10 dark:hover:bg-teal-500/20 text-teal-700 dark:text-teal-300 font-semibold text-[11px] border border-teal-200/80 dark:border-teal-500/30 transition cursor-pointer"
                              title="Open Chart"
                            >
                              Chart
                            </button>

                            <button
                              type="button"
                              onClick={() => onNewPrescription(patient)}
                              className="px-1.5 py-1 rounded-md bg-blue-50 hover:bg-blue-100 dark:bg-blue-500/10 dark:hover:bg-blue-500/20 text-blue-700 dark:text-blue-300 font-semibold text-[11px] border border-blue-200/80 dark:border-blue-500/30 transition cursor-pointer"
                              title="Write Prescription"
                            >
                              Rx
                            </button>

                            <button
                              type="button"
                              onClick={() => onBookAppointment(patient)}
                              className="px-2 py-1 rounded-md bg-slate-100 hover:bg-slate-200 dark:bg-[#24242B] dark:hover:bg-white/10 text-slate-700 dark:text-slate-200 font-semibold text-[11px] transition cursor-pointer"
                              title="Book Appointment"
                            >
                              Book
                            </button>

                            <button
                              type="button"
                              onClick={() => handleOpenEdit(patient)}
                              className="p-1 rounded-md hover:bg-slate-100 dark:hover:bg-[#24242B] text-slate-400 hover:text-teal-600 dark:hover:text-teal-400 transition cursor-pointer"
                              title="Edit Patient"
                            >
                              <Edit2 className="w-3.5 h-3.5" />
                            </button>

                            <button
                              type="button"
                              onClick={() => handleOpenDeleteSingle(patient)}
                              className="p-1 rounded-md hover:bg-rose-50 dark:hover:bg-rose-500/10 text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 transition cursor-pointer"
                              title="Delete Patient"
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

          {/* Mobile View */}
          <div className="block md:hidden divide-y divide-slate-100 dark:divide-white/10">
            {filteredPatients.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-400">No matching patients found</div>
            ) : (
              filteredPatients.map(patient => {
                const patientId = patient._id || patient.customerId;
                const isSelected = selectedPatientIds.includes(patientId);
                return (
                  <div
                    key={patientId}
                    className={`p-3.5 space-y-2 transition ${
                      isSelected ? 'bg-teal-50/60 dark:bg-teal-950/20' : 'hover:bg-slate-50/50 dark:hover:bg-[#24242B]/40'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-start gap-2.5 min-w-0">
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => toggleSelectPatient(patientId)}
                          className="w-4 h-4 mt-0.5 rounded border-slate-300 dark:border-white/20 text-teal-600 focus:ring-teal-500 cursor-pointer shrink-0"
                        />
                        <div className="min-w-0">
                          <button
                            type="button"
                            onClick={() => handleOpenPatientProfile(patient, 'overview')}
                            className="font-bold text-sm text-slate-900 dark:text-white hover:text-teal-600 transition text-left cursor-pointer truncate max-w-full block"
                          >
                            {patient.name}
                          </button>
                          <div className="text-xs text-slate-400 mt-0.5 tabular-nums">
                            {formatPatientPhone(patient.phone, maskPatientPii)}
                            {(patient.gender || patient.age) && (
                              <span>
                                {' '}
                                · {formatGenderLabel(patient.gender)}
                                {patient.age ? `, ${patient.age}y` : ''}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                      <div className="shrink-0 text-xs font-semibold tabular-nums">
                        {patient.pendingDue > 0 ? (
                          <span className="text-amber-600 dark:text-amber-400">
                            ₹{patient.pendingDue.toLocaleString('en-IN')}
                          </span>
                        ) : (
                          <span className="text-emerald-600 dark:text-emerald-400">Cleared</span>
                        )}
                      </div>
                    </div>

                    {((patient.medicalAlerts && patient.medicalAlerts.length > 0) ||
                      (patient.teethSummary &&
                        patient.teethSummary !== 'No charted pathology' &&
                        patient.teethSummary !== 'No charted teeth' &&
                        patient.teethSummary.trim().length > 0)) && (
                      <div className="flex flex-wrap items-center gap-2 pt-0.5 text-[11px]">
                        {patient.medicalAlerts?.map(alert => (
                          <span key={alert} className="font-semibold text-rose-600 dark:text-rose-400">
                            {cleanAlertLabel(alert)}
                          </span>
                        ))}
                        {patient.teethSummary &&
                          patient.teethSummary !== 'No charted pathology' &&
                          patient.teethSummary !== 'No charted teeth' &&
                          patient.teethSummary.trim().length > 0 && (
                            <span className="text-slate-600 dark:text-slate-300 truncate max-w-full">
                              {patient.teethSummary
                                .replace(/RCT_ACTIVE/g, 'RCT')
                                .replace(/CROWN/g, 'Crown')
                                .replace(/MISSING/g, 'Missing')}
                            </span>
                          )}
                      </div>
                    )}

                    <div className="flex items-center gap-1.5 pt-1">
                      <button
                        type="button"
                        onClick={() => handleOpenPatientProfile(patient, 'imaging')}
                        className="p-1.5 rounded-lg border border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-300 cursor-pointer"
                        title="X-Ray Vault"
                      >
                        <ImageIcon className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onSelectPatientChart({
                            customerId: patient.customerId,
                            patientName: patient.name,
                            patientPhone: patient.phone
                          })
                        }
                        className="flex-1 py-1.5 rounded-lg bg-teal-50 dark:bg-teal-500/10 text-teal-700 dark:text-teal-300 font-semibold text-xs border border-teal-200/80 dark:border-teal-500/30 flex items-center justify-center gap-1 cursor-pointer"
                      >
                        <Activity className="w-3.5 h-3.5" />
                        <span>Chart</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onNewPrescription(patient)}
                        className="flex-1 py-1.5 rounded-lg bg-blue-50 dark:bg-blue-500/10 text-blue-700 dark:text-blue-300 font-semibold text-xs border border-blue-200/80 dark:border-blue-500/30 flex items-center justify-center gap-1 cursor-pointer"
                      >
                        <FileText className="w-3.5 h-3.5" />
                        <span>Rx</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onBookAppointment(patient)}
                        className="flex-1 py-1.5 rounded-lg bg-slate-100 dark:bg-[#24242B] text-slate-700 dark:text-slate-200 font-semibold text-xs flex items-center justify-center gap-1 cursor-pointer"
                      >
                        <Calendar className="w-3.5 h-3.5" />
                        <span>Book</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleOpenEdit(patient)}
                        className="p-1.5 rounded-lg border border-slate-200 dark:border-white/10 text-slate-500 hover:text-teal-600 cursor-pointer"
                        title="Edit Patient"
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleOpenDeleteSingle(patient)}
                        className="p-1.5 rounded-lg border border-slate-200 dark:border-white/10 text-slate-400 hover:text-rose-600 cursor-pointer"
                        title="Delete Patient"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onOpenWhatsApp(patient)}
                        className="p-1.5 rounded-lg border border-slate-200 dark:border-white/10 text-slate-500 hover:text-emerald-600 cursor-pointer"
                        title="WhatsApp"
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Patient EMR Profile & Clinical Imaging / X-Ray Vault Modal */}
        <AnimatePresence>
          {selectedPatientModal && (
            <div
              className="fixed inset-0 z-50 bg-transparent flex items-center justify-center p-4 overflow-y-auto"
              onClick={() => setSelectedPatientModal(null)}
            >
              <motion.div
                initial={{ opacity: 0, scale: 0.96, y: 12 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.96, y: 12 }}
                transition={SHEET_SPRING}
                onClick={e => e.stopPropagation()}
                className="bg-white/95 dark:bg-[#1C1C22]/95 backdrop-blur-2xl rounded-2xl border border-slate-200 dark:border-white/10 max-w-3xl w-full max-h-[88vh] flex flex-col shadow-2xl overflow-hidden"
              >
                {/* Header */}
                <div className="px-6 py-4 border-b border-slate-100 dark:border-white/10 flex flex-wrap items-center justify-between gap-3 shrink-0">
                  <div className="flex items-center gap-3">
                    <div className="p-2 rounded-xl bg-teal-50 dark:bg-teal-500/10 text-teal-600 dark:text-teal-400 border border-teal-200 dark:border-teal-500/30">
                      <Stethoscope className="w-5 h-5" />
                    </div>
                    <div>
                      <h3 className="font-bold text-base text-slate-900 dark:text-white">
                        {selectedPatientModal.name}
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                        {selectedPatientModal.phone} · {formatGenderLabel(selectedPatientModal.gender)} ·{' '}
                        {selectedPatientModal.age ? `${selectedPatientModal.age} yrs` : 'Age not recorded'}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <div className="flex items-center p-1 rounded-xl bg-slate-100 dark:bg-[#121216] border border-slate-200/80 dark:border-white/10 text-xs">
                      <button
                        type="button"
                        onClick={() => setProfileSection('overview')}
                        className={`px-3 py-1 rounded-lg font-semibold transition cursor-pointer ${
                          profileSection === 'overview'
                            ? 'bg-white dark:bg-[#24242B] text-slate-900 dark:text-white shadow-2xs'
                            : 'text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        EMR Summary
                      </button>
                      <button
                        type="button"
                        onClick={() => setProfileSection('imaging')}
                        className={`px-3 py-1 rounded-lg font-semibold transition cursor-pointer flex items-center gap-1.5 ${
                          profileSection === 'imaging'
                            ? 'bg-white dark:bg-[#24242B] text-slate-900 dark:text-white shadow-2xs'
                            : 'text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        <ImageIcon className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                        <span>Imaging Vault ({imagingList.length})</span>
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={() => setSelectedPatientModal(null)}
                      className="text-slate-400 hover:text-slate-600 dark:hover:text-white p-1.5 cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Scrollable Body */}
                <div className="p-6 overflow-y-auto space-y-5 flex-1">
                  {profileSection === 'overview' ? (
                    <>
                      {/* Medical Alerts Banner */}
                      {selectedPatientModal.medicalAlerts.length > 0 && (
                        <div className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/30 space-y-1.5">
                          <div className="text-xs font-bold text-rose-700 dark:text-rose-300 flex items-center gap-1.5">
                            <ShieldAlert className="w-4 h-4 text-rose-600 dark:text-rose-400" />
                            <span>Clinical Contraindication & Medical Alerts</span>
                          </div>
                          <div className="flex flex-wrap gap-2 pt-0.5 text-xs font-semibold text-rose-700 dark:text-rose-200">
                            {selectedPatientModal.medicalAlerts.map((alert, i) => (
                              <span key={alert} className="inline-flex items-center gap-1">
                                <AlertTriangle className="w-3 h-3 text-rose-500" />
                                <span>
                                  {alert}
                                  {i < selectedPatientModal.medicalAlerts.length - 1 ? ',' : ''}
                                </span>
                              </span>
                            ))}
                          </div>
                        </div>
                      )}

                      {/* Clinical Overview Grid */}
                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
                        <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-[#24242B] border border-slate-200/80 dark:border-white/10 space-y-1">
                          <div className="text-slate-500 dark:text-slate-400 font-medium">
                            Total Invoiced
                          </div>
                          <div className="text-base font-bold text-slate-900 dark:text-white tabular-nums">
                            ₹{selectedPatientModal.totalBilled.toLocaleString('en-IN')}
                          </div>
                        </div>

                        <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-[#24242B] border border-slate-200/80 dark:border-white/10 space-y-1">
                          <div className="text-slate-500 dark:text-slate-400 font-medium">
                            Pending Due
                          </div>
                          <div className="text-base font-bold text-amber-600 dark:text-amber-400 tabular-nums">
                            ₹{selectedPatientModal.pendingDue.toLocaleString('en-IN')}
                          </div>
                        </div>

                        <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-[#24242B] border border-slate-200/80 dark:border-white/10 space-y-1 col-span-2 sm:col-span-1">
                          <div className="text-slate-500 dark:text-slate-400 font-medium">
                            Imaging Records
                          </div>
                          <div className="flex items-center justify-between">
                            <span className="text-base font-bold text-teal-600 dark:text-teal-400 tabular-nums">
                              {imagingLoading ? '...' : imagingList.length}
                            </span>
                            <button
                              type="button"
                              onClick={() => setProfileSection('imaging')}
                              className="text-[11px] font-semibold text-teal-600 dark:text-teal-400 hover:underline cursor-pointer"
                            >
                              Open Vault
                            </button>
                          </div>
                        </div>
                      </div>

                      {/* Charted Pathology */}
                      <div className="space-y-1.5">
                        <div className="text-xs font-bold text-slate-700 dark:text-slate-300">
                          Charted Tooth Pathology & Interventions
                        </div>
                        <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-[#24242B] border border-slate-200/80 dark:border-white/10 text-xs text-slate-700 dark:text-slate-200">
                          {selectedPatientModal.teethSummary ||
                            'No active pathology recorded in chart'}
                        </div>
                      </div>
                    </>
                  ) : (
                    /* Clinical Imaging & X-Ray Vault */
                    <div className="space-y-4">
                      {/* Upload Scan Card */}
                      <form
                        onSubmit={handleUploadImaging}
                        className="p-4 rounded-2xl bg-slate-50 dark:bg-[#121216] border border-slate-200 dark:border-white/10 space-y-3 text-xs"
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                            <Upload className="w-4 h-4 text-teal-600 dark:text-teal-400" />
                            <span>Upload X-Ray, CBCT or Intraoral Image</span>
                          </span>
                          <span className="text-[11px] text-slate-400">JPG, PNG, WEBP, PDF</span>
                        </div>

                        {mediaFormError && (
                          <div className="p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-600 dark:text-rose-300 font-medium">
                            {mediaFormError}
                          </div>
                        )}

                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                          <div>
                            <label className="block font-semibold text-slate-600 dark:text-slate-300 mb-1">
                              Scan Category
                            </label>
                            <select
                              value={mediaCategory}
                              onChange={e =>
                                setMediaCategory(e.target.value as DentalClinicalMediaCategory)
                              }
                              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#24242B] text-slate-900 dark:text-white focus:outline-none focus:border-teal-500"
                            >
                              <option value="iopa">IOPA X-Ray</option>
                              <option value="opg">OPG Panoramic</option>
                              <option value="cbct">CBCT 3D</option>
                              <option value="intraoral">Intraoral Photo</option>
                              <option value="document">External Lab / Report PDF</option>
                            </select>
                          </div>

                          <div>
                            <label className="block font-semibold text-slate-600 dark:text-slate-300 mb-1">
                              FDI Tooth Number(s)
                            </label>
                            <input
                              type="text"
                              value={mediaToothInput}
                              onChange={e => setMediaToothInput(e.target.value)}
                              placeholder="e.g. 36 or 11, 21"
                              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#24242B] text-slate-900 dark:text-white focus:outline-none focus:border-teal-500 tabular-nums"
                            />
                          </div>

                          <div>
                            <label className="block font-semibold text-slate-600 dark:text-slate-300 mb-1">
                              Clinical Caption
                            </label>
                            <input
                              type="text"
                              value={mediaCaption}
                              onChange={e => setMediaCaption(e.target.value)}
                              placeholder="e.g. Working length IOPA"
                              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#24242B] text-slate-900 dark:text-white focus:outline-none focus:border-teal-500"
                            />
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 items-end">
                          <div>
                            <label className="block font-semibold text-slate-600 dark:text-slate-300 mb-1">
                              Select File from Computer
                            </label>
                            <input
                              type="file"
                              accept="image/*,.pdf"
                              onChange={e => setMediaFile(e.target.files?.[0] || null)}
                              className="w-full text-xs text-slate-600 dark:text-slate-300 file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-teal-600 file:text-white hover:file:bg-teal-700 cursor-pointer"
                            />
                          </div>

                          <div className="flex items-center gap-2">
                            <input
                              type="url"
                              value={mediaExternalUrl}
                              onChange={e => setMediaExternalUrl(e.target.value)}
                              placeholder="Or paste DICOM/image URL"
                              className="flex-1 px-3 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#24242B] text-slate-900 dark:text-white focus:outline-none focus:border-teal-500"
                            />
                            <button
                              type="submit"
                              disabled={uploadingMedia}
                              className="px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 disabled:opacity-50 text-white font-semibold flex items-center gap-1.5 cursor-pointer shrink-0"
                            >
                              {uploadingMedia ? (
                                <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                              ) : (
                                <Upload className="w-3.5 h-3.5" />
                              )}
                              <span>{uploadingMedia ? 'Uploading...' : 'Upload Scan'}</span>
                            </button>
                          </div>
                        </div>
                      </form>

                      {/* Imaging Filters */}
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <div className="flex flex-wrap items-center gap-1.5">
                          {IMAGING_CATEGORIES.map(cat => (
                            <button
                              key={cat.id}
                              type="button"
                              onClick={() => setImagingCategoryFilter(cat.id)}
                              className={`px-2.5 py-1 rounded-xl font-semibold transition cursor-pointer ${
                                imagingCategoryFilter === cat.id
                                  ? 'bg-teal-600 text-white'
                                  : 'bg-slate-100 dark:bg-[#24242B] text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-white/10'
                              }`}
                            >
                              {cat.label}
                            </button>
                          ))}
                        </div>

                        <div className="flex items-center gap-2">
                          <input
                            type="text"
                            value={imagingToothFilter}
                            onChange={e => setImagingToothFilter(e.target.value)}
                            placeholder="Filter FDI tooth #"
                            className="w-32 px-2.5 py-1 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#24242B] text-slate-900 dark:text-white focus:outline-none focus:border-teal-500 tabular-nums"
                          />
                        </div>
                      </div>

                      {/* Thumbnails Grid */}
                      {imagingLoading ? (
                        <div className="py-10 text-center text-xs text-slate-400">
                          Loading diagnostic imaging...
                        </div>
                      ) : imagingList.length === 0 ? (
                        <div className="py-10 rounded-2xl border border-dashed border-slate-200 dark:border-white/10 text-center text-xs text-slate-400 space-y-1">
                          <ImageIcon className="w-6 h-6 mx-auto text-slate-300 dark:text-slate-600" />
                          <p>No imaging scans match this filter for {selectedPatientModal.name}</p>
                        </div>
                      ) : (
                        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                          {imagingList.map(media => {
                            const srcUrl = media.url || media.fileUrl || '';
                            const isPdf =
                              media.mimeType?.includes('pdf') || srcUrl.toLowerCase().endsWith('.pdf');
                            const teeth =
                              media.toothNumbers && media.toothNumbers.length > 0
                                ? media.toothNumbers
                                : media.toothNumber
                                ? [media.toothNumber]
                                : [];
                            const isConfirming = confirmDeleteMediaId === media._id;

                            return (
                              <div
                                key={media._id}
                                className="rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#24242B] overflow-hidden flex flex-col"
                              >
                                <div
                                  onClick={() => !isPdf && setLightboxMedia(media)}
                                  className="h-36 bg-[#121216] relative flex items-center justify-center overflow-hidden cursor-pointer group"
                                >
                                  {isPdf ? (
                                    <a
                                      href={srcUrl}
                                      target="_blank"
                                      rel="noreferrer"
                                      onClick={e => e.stopPropagation()}
                                      className="flex flex-col items-center gap-1.5 text-slate-300 hover:text-teal-400 text-xs font-semibold"
                                    >
                                      <FileText className="w-8 h-8" />
                                      <span>Open PDF Document</span>
                                    </a>
                                  ) : (
                                    <>
                                      <img
                                        src={srcUrl}
                                        alt={media.caption || formatCategoryLabel(media.category)}
                                        className="w-full h-full object-cover group-hover:scale-105 transition duration-200"
                                      />
                                      <span className="absolute right-2 bottom-2 p-1.5 rounded-lg bg-[#121216]/80 text-white opacity-0 group-hover:opacity-100 transition">
                                        <Maximize2 className="w-3.5 h-3.5" />
                                      </span>
                                    </>
                                  )}
                                </div>

                                <div className="p-2.5 space-y-1.5 text-xs flex-1 flex flex-col justify-between">
                                  <div className="space-y-0.5">
                                    <div className="flex items-center justify-between gap-1 font-semibold text-slate-900 dark:text-white">
                                      <span>{formatCategoryLabel(media.category)}</span>
                                      {teeth.length > 0 && (
                                        <span className="text-[11px] text-teal-600 dark:text-teal-400 tabular-nums">
                                          {teeth.map(t => `#${t}`).join(', ')}
                                        </span>
                                      )}
                                    </div>
                                    {media.caption && (
                                      <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                                        {media.caption}
                                      </div>
                                    )}
                                    <div className="text-[10px] text-slate-400 tabular-nums">
                                      {media.capturedAt || media.createdAt
                                        ? new Date(media.capturedAt || media.createdAt || '').toLocaleDateString('en-IN', {
                                            day: '2-digit',
                                            month: 'short',
                                            year: 'numeric'
                                          })
                                        : 'Recent'}
                                    </div>
                                  </div>

                                  <div className="pt-1.5 border-t border-slate-200/80 dark:border-white/10 flex items-center justify-between gap-2">
                                    <a
                                      href={srcUrl}
                                      target="_blank"
                                      rel="noreferrer"
                                      className="text-[11px] font-semibold text-teal-600 dark:text-teal-400 hover:underline inline-flex items-center gap-1"
                                    >
                                      <span>Open</span>
                                      <ExternalLink className="w-3 h-3" />
                                    </a>

                                    {isConfirming ? (
                                      <div className="flex items-center gap-1">
                                        <button
                                          type="button"
                                          disabled={deletingMediaId === media._id}
                                          onClick={() => handleDeleteImaging(media._id)}
                                          className="px-2 py-0.5 rounded bg-rose-600 hover:bg-rose-700 text-white text-[10.5px] font-semibold cursor-pointer"
                                        >
                                          {deletingMediaId === media._id ? '...' : 'Confirm'}
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => setConfirmDeleteMediaId(null)}
                                          className="px-1.5 py-0.5 rounded border border-slate-200 dark:border-white/10 text-[10.5px] text-slate-500 dark:text-slate-300 cursor-pointer"
                                        >
                                          Cancel
                                        </button>
                                      </div>
                                    ) : (
                                      <button
                                        type="button"
                                        onClick={() => setConfirmDeleteMediaId(media._id)}
                                        className="text-slate-400 hover:text-rose-500 p-1 cursor-pointer"
                                        title="Delete Scan"
                                      >
                                        <Trash2 className="w-3.5 h-3.5" />
                                      </button>
                                    )}
                                  </div>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {/* Footer Actions */}
                <div className="px-6 py-3.5 border-t border-slate-100 dark:border-white/10 flex items-center justify-between shrink-0">
                  <button
                    type="button"
                    onClick={() => handleOpenDeleteSingle(selectedPatientModal)}
                    className="px-3 py-1.5 rounded-xl border border-rose-200 dark:border-rose-500/30 text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 font-semibold text-xs cursor-pointer flex items-center gap-1.5 transition"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Delete</span>
                  </button>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleOpenEdit(selectedPatientModal)}
                      className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-white/10 hover:bg-slate-50 dark:hover:bg-white/5 text-slate-700 dark:text-slate-200 font-semibold text-xs cursor-pointer flex items-center gap-1.5 transition"
                    >
                      <Edit2 className="w-3.5 h-3.5" />
                      <span>Edit</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        onSelectPatientChart({
                          customerId: selectedPatientModal.customerId,
                          patientName: selectedPatientModal.name,
                          patientPhone: selectedPatientModal.phone
                        });
                        setSelectedPatientModal(null);
                      }}
                      className="px-3.5 py-1.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-semibold text-xs cursor-pointer flex items-center gap-1.5"
                    >
                      <span>Open Chart</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </motion.div>
            </div>
          )}
        </AnimatePresence>

        {/* Fullscreen Scan Lightbox Preview */}
        <AnimatePresence>
          {lightboxMedia && (
            <div
              className="fixed inset-0 z-[60] bg-transparent flex items-center justify-center p-4"
              onClick={() => setLightboxMedia(null)}
            >
              <motion.div
                initial={{ opacity: 0, scale: 0.96 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.96 }}
                transition={SHEET_SPRING}
                onClick={e => e.stopPropagation()}
                className="bg-[#121216]/95 backdrop-blur-2xl rounded-2xl border border-white/15 max-w-3xl w-full p-4 space-y-3 shadow-2xl text-white"
              >
                <div className="flex items-center justify-between gap-3 text-xs">
                  <div>
                    <div className="font-bold text-sm">
                      {formatCategoryLabel(lightboxMedia.category)}
                      {lightboxMedia.toothNumbers && lightboxMedia.toothNumbers.length > 0
                        ? ` · Teeth ${lightboxMedia.toothNumbers.map(t => `#${t}`).join(', ')}`
                        : ''}
                    </div>
                    {lightboxMedia.caption && (
                      <div className="text-slate-400 text-xs">{lightboxMedia.caption}</div>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <a
                      href={lightboxMedia.url || lightboxMedia.fileUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="px-2.5 py-1 rounded-lg border border-white/15 hover:bg-white/10 text-xs font-semibold inline-flex items-center gap-1"
                    >
                      <span>Original</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                    <button
                      type="button"
                      onClick={() => setLightboxMedia(null)}
                      className="p-1.5 rounded-lg hover:bg-white/10 cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <div className="max-h-[70vh] overflow-hidden rounded-xl bg-black flex items-center justify-center">
                  <img
                    src={lightboxMedia.url || lightboxMedia.fileUrl}
                    alt={lightboxMedia.caption || 'Clinical Scan'}
                    className="max-h-[68vh] w-auto object-contain"
                  />
                </div>
              </motion.div>
            </div>
          )}
        </AnimatePresence>

        {/* Add New Patient Modal */}
        <AnimatePresence>
          {isAddPatientOpen && (
            <div
              className="fixed inset-0 z-50 bg-transparent flex items-center justify-center p-4"
              onClick={() => !isSubmittingPatient && setIsAddPatientOpen(false)}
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
                  <div className="flex items-center gap-2.5">
                    <div className="w-9 h-9 rounded-xl bg-teal-600 text-white flex items-center justify-center">
                      <Users className="w-5 h-5" />
                    </div>
                    <div>
                      <h3 className="font-bold text-sm text-slate-900 dark:text-white">
                        Register New Dental Patient
                      </h3>
                      <p className="text-[11px] text-teal-600 dark:text-teal-400 font-medium">
                        Auto-syncs to WhatsApp Line & Contacts
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setIsAddPatientOpen(false)}
                    className="text-slate-400 hover:text-slate-700 dark:hover:text-white p-1 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                {formError && (
                  <div className="p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-600 dark:text-rose-300 text-xs font-medium">
                    {formError}
                  </div>
                )}

                <form onSubmit={handleSavePatient} className="space-y-3.5 text-xs">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <label className="font-semibold text-slate-700 dark:text-slate-300">
                        Patient Full Name <span className="text-rose-500">*</span>
                      </label>
                      <input
                        type="text"
                        required
                        placeholder="e.g. Priya Nair"
                        value={newPatient.name}
                        onChange={e => setNewPatient({ ...newPatient, name: e.target.value })}
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#24242B] text-slate-900 dark:text-white focus:outline-none focus:border-teal-500"
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="font-semibold text-slate-700 dark:text-slate-300">
                        WhatsApp Phone <span className="text-rose-500">*</span>
                      </label>
                      <input
                        type="text"
                        required
                        placeholder="+91 98765 43210"
                        value={newPatient.phone}
                        onChange={e => setNewPatient({ ...newPatient, phone: e.target.value })}
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#24242B] text-slate-900 dark:text-white tabular-nums focus:outline-none focus:border-teal-500"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <label className="font-semibold text-slate-700 dark:text-slate-300">Age</label>
                      <input
                        type="number"
                        min="1"
                        max="120"
                        placeholder="e.g. 29"
                        value={newPatient.age}
                        onChange={e => setNewPatient({ ...newPatient, age: e.target.value })}
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#24242B] text-slate-900 dark:text-white tabular-nums focus:outline-none focus:border-teal-500"
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="font-semibold text-slate-700 dark:text-slate-300">Gender</label>
                      <select
                        value={newPatient.gender}
                        onChange={e =>
                          setNewPatient({ ...newPatient, gender: e.target.value as any })
                        }
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#24242B] text-slate-900 dark:text-white focus:outline-none focus:border-teal-500"
                      >
                        <option value="female">Female</option>
                        <option value="male">Male</option>
                        <option value="other">Other</option>
                      </select>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label className="font-semibold text-slate-700 dark:text-slate-300 block">
                      Clinical Alerts & Drug Allergies
                    </label>
                    <div className="flex flex-wrap gap-1.5">
                      {[
                        'Penicillin Allergy',
                        'Diabetic',
                        'Hypertension',
                        'Latex Sensitive',
                        'Cardiac Condition',
                        'Bleeding Disorder'
                      ].map(alertItem => {
                        const isSelected = newPatient.medicalAlerts.includes(alertItem);
                        const isPenicillin = alertItem === 'Penicillin Allergy';
                        return (
                          <button
                            key={alertItem}
                            type="button"
                            onClick={() => toggleAlert(alertItem)}
                            className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition cursor-pointer flex items-center gap-1.5 ${
                              isSelected
                                ? isPenicillin
                                  ? 'bg-rose-600 text-white'
                                  : 'bg-teal-600 text-white'
                                : 'bg-slate-100 dark:bg-[#24242B] text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-white/10'
                            }`}
                          >
                            {isPenicillin && <AlertTriangle className="w-3 h-3" />}
                            <span>{alertItem}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="space-y-1">
                    <label className="font-semibold text-slate-700 dark:text-slate-300">
                      Chief Complaint & Notes
                    </label>
                    <textarea
                      rows={2}
                      placeholder="e.g. Sensitivity on quadrant 3, aligners assessment"
                      value={newPatient.notes}
                      onChange={e => setNewPatient({ ...newPatient, notes: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#24242B] text-slate-900 dark:text-white focus:outline-none focus:border-teal-500 text-xs"
                    />
                  </div>

                  <div className="flex items-center justify-between pt-3 border-t border-slate-100 dark:border-white/10">
                    <div className="text-[11px] text-slate-400 flex items-center gap-1">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
                      <span>Syncs to Meta WhatsApp Line</span>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setIsAddPatientOpen(false)}
                        className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-white/10 hover:bg-slate-50 dark:hover:bg-white/5 text-slate-600 dark:text-slate-300 font-semibold cursor-pointer"
                      >
                        Cancel
                      </button>

                      <button
                        type="submit"
                        disabled={isSubmittingPatient}
                        className="px-4 py-1.5 rounded-xl bg-teal-600 hover:bg-teal-700 disabled:opacity-50 text-white font-semibold transition cursor-pointer flex items-center gap-1.5"
                      >
                        {isSubmittingPatient ? (
                          <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Plus className="w-3.5 h-3.5" />
                        )}
                        <span>{isSubmittingPatient ? 'Registering...' : 'Save & Sync Patient'}</span>
                      </button>
                    </div>
                  </div>
                </form>
              </motion.div>
            </div>
          )}
        </AnimatePresence>

        {/* Edit Patient Modal */}
        <AnimatePresence>
          {editingPatient && (
            <div
              className="fixed inset-0 z-50 bg-transparent flex items-center justify-center p-4"
              onClick={() => !isSubmittingEdit && setEditingPatient(null)}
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
                  <div className="flex items-center gap-2.5">
                    <div className="w-9 h-9 rounded-xl bg-teal-600 text-white flex items-center justify-center">
                      <Edit2 className="w-4 h-4" />
                    </div>
                    <div>
                      <h3 className="font-bold text-sm text-slate-900 dark:text-white">
                        Edit Patient Record
                      </h3>
                      <p className="text-[11px] text-teal-600 dark:text-teal-400 font-medium tabular-nums">
                        {editingPatient.phone}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setEditingPatient(null)}
                    className="text-slate-400 hover:text-slate-700 dark:hover:text-white p-1 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                {formError && (
                  <div className="p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-600 dark:text-rose-300 text-xs font-medium">
                    {formError}
                  </div>
                )}

                <form onSubmit={handleSaveEdit} className="space-y-3.5 text-xs">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <label className="font-semibold text-slate-700 dark:text-slate-300">
                        Patient Name <span className="text-rose-500">*</span>
                      </label>
                      <input
                        type="text"
                        required
                        value={editForm.name}
                        onChange={e => setEditForm({ ...editForm, name: e.target.value })}
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#24242B] text-slate-900 dark:text-white focus:outline-none focus:border-teal-500"
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="font-semibold text-slate-700 dark:text-slate-300">
                        Phone <span className="text-rose-500">*</span>
                      </label>
                      <input
                        type="text"
                        required
                        value={editForm.phone}
                        onChange={e => setEditForm({ ...editForm, phone: e.target.value })}
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#24242B] text-slate-900 dark:text-white tabular-nums focus:outline-none focus:border-teal-500"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <label className="font-semibold text-slate-700 dark:text-slate-300">Age</label>
                      <input
                        type="number"
                        min="1"
                        max="120"
                        placeholder="e.g. 29"
                        value={editForm.age}
                        onChange={e => setEditForm({ ...editForm, age: e.target.value })}
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#24242B] text-slate-900 dark:text-white tabular-nums focus:outline-none focus:border-teal-500"
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="font-semibold text-slate-700 dark:text-slate-300">Gender</label>
                      <select
                        value={editForm.gender}
                        onChange={e =>
                          setEditForm({ ...editForm, gender: e.target.value as any })
                        }
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#24242B] text-slate-900 dark:text-white focus:outline-none focus:border-teal-500"
                      >
                        <option value="female">Female</option>
                        <option value="male">Male</option>
                        <option value="other">Other</option>
                      </select>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label className="font-semibold text-slate-700 dark:text-slate-300 block">
                      Clinical Alerts & Drug Allergies
                    </label>
                    <div className="flex flex-wrap gap-1.5">
                      {[
                        'Penicillin Allergy',
                        'Diabetic',
                        'Hypertension',
                        'Latex Sensitive',
                        'Cardiac Condition',
                        'Bleeding Disorder'
                      ].map(alertItem => {
                        const isSelected = editForm.medicalAlerts.includes(alertItem);
                        const isPenicillin = alertItem === 'Penicillin Allergy';
                        return (
                          <button
                            key={alertItem}
                            type="button"
                            onClick={() => toggleEditAlert(alertItem)}
                            className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition cursor-pointer flex items-center gap-1.5 ${
                              isSelected
                                ? isPenicillin
                                  ? 'bg-rose-600 text-white'
                                  : 'bg-teal-600 text-white'
                                : 'bg-slate-100 dark:bg-[#24242B] text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-white/10'
                            }`}
                          >
                            {isPenicillin && <AlertTriangle className="w-3 h-3" />}
                            <span>{alertItem}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="space-y-1">
                    <label className="font-semibold text-slate-700 dark:text-slate-300">
                      Notes & History
                    </label>
                    <textarea
                      rows={2}
                      placeholder="Clinical notes"
                      value={editForm.notes}
                      onChange={e => setEditForm({ ...editForm, notes: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#24242B] text-slate-900 dark:text-white focus:outline-none focus:border-teal-500 text-xs"
                    />
                  </div>

                  <div className="flex items-center justify-between pt-3 border-t border-slate-100 dark:border-white/10">
                    <button
                      type="button"
                      onClick={() => handleOpenDeleteSingle(editingPatient)}
                      className="px-3 py-1.5 rounded-xl border border-rose-200 dark:border-rose-500/30 text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 font-semibold text-xs cursor-pointer flex items-center gap-1.5"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Delete</span>
                    </button>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setEditingPatient(null)}
                        className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-white/10 hover:bg-slate-50 dark:hover:bg-white/5 text-slate-600 dark:text-slate-300 font-semibold cursor-pointer"
                      >
                        Cancel
                      </button>

                      <button
                        type="submit"
                        disabled={isSubmittingEdit}
                        className="px-4 py-1.5 rounded-xl bg-teal-600 hover:bg-teal-700 disabled:opacity-50 text-white font-semibold transition cursor-pointer flex items-center gap-1.5"
                      >
                        {isSubmittingEdit ? (
                          <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <CheckCircle2 className="w-3.5 h-3.5" />
                        )}
                        <span>{isSubmittingEdit ? 'Saving...' : 'Update Patient'}</span>
                      </button>
                    </div>
                  </div>
                </form>
              </motion.div>
            </div>
          )}
        </AnimatePresence>

        {/* Granular Patient Deletion Modal */}
        <AnimatePresence>
          {isDeleteModalOpen && patientsToDelete.length > 0 && (
            <div
              className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-transparent"
              onClick={() => !isSubmittingDelete && setIsDeleteModalOpen(false)}
            >
              <motion.div
                initial={{ opacity: 0, scale: 0.96, y: 12 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.96, y: 12 }}
                transition={SHEET_SPRING}
                onClick={e => e.stopPropagation()}
                className="bg-white/95 dark:bg-[#1C1C22]/95 backdrop-blur-2xl rounded-2xl max-w-lg w-full max-h-[90vh] sm:max-h-[85vh] flex flex-col border border-slate-200 dark:border-white/10 shadow-2xl overflow-hidden"
              >
                <div className="p-4 sm:p-5 border-b border-slate-100 dark:border-white/10 shrink-0 flex items-center justify-between">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="p-2 rounded-xl bg-rose-500/10 text-rose-600 dark:text-rose-400 shrink-0">
                      <Trash2 className="w-4 h-4 sm:w-5 sm:h-5" />
                    </div>
                    <div className="min-w-0">
                      <h3 className="font-bold text-slate-900 dark:text-white text-sm sm:text-base truncate">
                        {patientsToDelete.length === 1
                          ? `Delete Patient: ${patientsToDelete[0].name}`
                          : `Delete ${patientsToDelete.length} Selected Patients`}
                      </h3>
                      <p className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 truncate">
                        Select which patient-related records to purge
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setIsDeleteModalOpen(false)}
                    className="text-slate-400 hover:text-slate-600 dark:hover:text-white p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-white/5 transition cursor-pointer shrink-0 ml-2"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="p-4 sm:p-5 overflow-y-auto space-y-3.5 flex-1">
                  {formError && (
                    <div className="p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-600 dark:text-rose-300 text-xs font-medium">
                      {formError}
                    </div>
                  )}

                  <div className="p-2.5 sm:p-3 rounded-xl bg-slate-50 dark:bg-[#24242B] border border-slate-200/80 dark:border-white/10 text-xs space-y-1">
                    <div className="flex items-center justify-between font-semibold text-slate-800 dark:text-slate-200">
                      <span>Target</span>
                      <span className="text-slate-500 dark:text-slate-400 tabular-nums">
                        {patientsToDelete.length === 1
                          ? `${patientsToDelete[0].phone} · Due ₹${patientsToDelete[0].pendingDue.toLocaleString('en-IN')}`
                          : `${patientsToDelete.length} patients selected`}
                      </span>
                    </div>
                    {patientsToDelete.length > 1 && (
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                        {patientsToDelete
                          .slice(0, 4)
                          .map(p => p.name)
                          .join(', ')}
                        {patientsToDelete.length > 4
                          ? ` and ${patientsToDelete.length - 4} others`
                          : ''}
                      </div>
                    )}
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-bold text-slate-700 dark:text-slate-300 flex items-center justify-between">
                      <span>Deletion Scope Preset</span>
                      <span className="text-[11px] text-slate-400 font-normal">
                        Choose preset or customize below
                      </span>
                    </label>
                    <div className="relative">
                      <select
                        value={deletePreset}
                        onChange={e => handlePresetChange(e.target.value as DeletePreset)}
                        className="w-full pl-3 pr-8 py-2 text-xs rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#24242B] text-slate-900 dark:text-white font-medium focus:outline-none focus:border-teal-500 cursor-pointer appearance-none"
                      >
                        <option value="profile_only">
                          Directory Profile Only (Retain Billing, Charting & Appointments)
                        </option>
                        <option value="profile_and_clinical">
                          Profile + Clinical Data (Conditions, Odontogram & Rx)
                        </option>
                        <option value="profile_and_financial">
                          Profile + Financial Data (Invoices, Receipts & Dues)
                        </option>
                        <option value="full_wipeout">
                          Full Wipeout (Permanently Delete All Linked Records)
                        </option>
                        <option value="custom">Custom Selection (Manual Checkboxes)</option>
                      </select>
                      <ChevronDown className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    </div>
                  </div>

                  <div className="space-y-2 pt-0.5">
                    <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block">
                      Select Patient-Related Information to Delete
                    </label>

                    <div className="p-2.5 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50/70 dark:bg-[#24242B]/70 flex items-start gap-3">
                      <input
                        type="checkbox"
                        checked={true}
                        disabled={true}
                        className="w-4 h-4 mt-0.5 rounded border-slate-300 text-teal-600 opacity-60 cursor-not-allowed"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                          <Users className="w-3.5 h-3.5 text-teal-600 shrink-0" />
                          <span>Patient Profile & Directory Listing (Required)</span>
                        </div>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                          Removes contact from active patient directory and search index.
                        </p>
                      </div>
                    </div>

                    {[
                      {
                        key: 'deleteBilling' as const,
                        icon: Receipt,
                        title: 'Billing, Invoices & Ledger',
                        desc: 'Permanently deletes invoices, outstanding dues, and payment records.'
                      },
                      {
                        key: 'deleteConditions' as const,
                        icon: Activity,
                        title: 'Medical Conditions & Odontogram',
                        desc: 'Clears charted FDI tooth pathology, restorations, and active alerts.'
                      },
                      {
                        key: 'deleteAppointments' as const,
                        icon: Calendar,
                        title: 'Appointments & Clinic Visits',
                        desc: 'Cancels upcoming slots and purges past consultation history.'
                      },
                      {
                        key: 'deletePrescriptions' as const,
                        icon: Pill,
                        title: 'Dental Prescriptions (Rx)',
                        desc: 'Purges digital prescription slips and printable archives.'
                      },
                      {
                        key: 'deleteLabOrders' as const,
                        icon: Truck,
                        title: 'Dental Lab & Prosthetics Orders',
                        desc: 'Removes custom crown, aligner, and bridge records from tracker.'
                      }
                    ].map(opt => {
                      const Icon = opt.icon;
                      const active = deleteOptions[opt.key];
                      return (
                        <div
                          key={opt.key}
                          onClick={() => handleToggleOption(opt.key)}
                          className={`p-2.5 rounded-xl border transition cursor-pointer flex items-start gap-3 ${
                            active
                              ? 'border-rose-500/40 bg-rose-500/10'
                              : 'border-slate-200 dark:border-white/10 hover:bg-slate-50 dark:hover:bg-white/5'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={active}
                            onChange={() => {}}
                            className="w-4 h-4 mt-0.5 rounded border-slate-300 dark:border-white/20 text-rose-600 focus:ring-rose-500 cursor-pointer"
                          />
                          <div className="min-w-0 flex-1">
                            <div className="text-xs font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                              <Icon className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                              <span>{opt.title}</span>
                            </div>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                              {opt.desc}
                            </p>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-xs text-amber-800 dark:text-amber-300 flex items-start gap-2">
                    <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                    <div className="text-[11px] leading-relaxed">
                      {deleteOptions.deleteBilling ||
                      deleteOptions.deleteConditions ||
                      deleteOptions.deleteAppointments ||
                      deleteOptions.deletePrescriptions ||
                      deleteOptions.deleteLabOrders
                        ? 'Selected clinical or billing records will be permanently erased.'
                        : 'Directory archiving selected. Ledgers, visits, and prescriptions remain preserved.'}
                    </div>
                  </div>
                </div>

                <div className="p-3.5 sm:p-4 border-t border-slate-100 dark:border-white/10 shrink-0 flex items-center justify-end gap-2">
                  <button
                    type="button"
                    disabled={isSubmittingDelete}
                    onClick={() => setIsDeleteModalOpen(false)}
                    className="px-4 py-2 rounded-xl border border-slate-200 dark:border-white/10 hover:bg-slate-100 dark:hover:bg-white/5 text-slate-600 dark:text-slate-300 font-semibold text-xs cursor-pointer transition"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={isSubmittingDelete}
                    onClick={handleConfirmDelete}
                    className="px-5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white font-semibold text-xs flex items-center gap-1.5 cursor-pointer transition"
                  >
                    {isSubmittingDelete ? (
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Trash2 className="w-3.5 h-3.5" />
                    )}
                    <span>
                      {isSubmittingDelete
                        ? 'Deleting...'
                        : `Confirm Delete (${patientsToDelete.length})`}
                    </span>
                  </button>
                </div>
              </motion.div>
            </div>
          )}
        </AnimatePresence>

        {/* Bulk CSV Importer Modal */}
        <BulkCsvImporterModal
          isOpen={isImportModalOpen}
          onClose={() => setIsImportModalOpen(false)}
          entityType="patients"
          branchId={activeBranchId}
          onImported={() => {
            onRefresh?.();
          }}
        />
      </div>
    </MotionConfig>
  );
};

export default PatientDirectoryView;
