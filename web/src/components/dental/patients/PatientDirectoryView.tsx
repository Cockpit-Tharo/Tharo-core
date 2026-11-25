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
  SHEET_SPRING,
  DENTAL_INPUT_CLASS,
  DENTAL_CHECKBOX_CLASS,
  downloadCsvFile,
  useEscapeKey
} from '@/components/dental/shared/DentalMotionAndUI';
import { DentalSelect } from '@/components/dental/shared/DentalSelect';
import { DentalSplitInspector } from '@/components/dental/shared/DentalInspectorContext';
import {
  DentalActionMenu,
  DentalActionMenuItem
} from '@/components/dental/shared/DentalActionPopover';
import { DentalKpiCard, DentalKpiStrip } from '@/components/dental/shared/DentalKpiStrip';
import { DentalPagedForm, DentalPagedFormBlock } from '@/components/dental/shared/DentalPagedForm';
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
  Users,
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
  Edit2,
  Trash2,
  Receipt,
  Pill,
  Truck,
  X,
  Image as ImageIcon,
  Upload,
  Download,
  Maximize2,
  ExternalLink,
  AlertCircle,
  CreditCard,
  PanelLeftClose,
  Table as TableIcon,
  LayoutGrid,
} from 'lucide-react';

interface PatientDirectoryViewProps {
  patients: DentalPatientEMR[];
  branchId?: string;
  loading?: boolean;
  showKpiWidgets?: boolean;
  onRefresh?: () => void;
  onSelectPatientChart: (patient: {
    customerId: string;
    patientName: string;
    patientPhone: string;
  }) => void;
  onNewPrescription: (patient: DentalPatientEMR) => void;
  onBookAppointment: (patient: DentalPatientEMR) => void;
  onOpenWhatsApp: (patient: DentalPatientEMR) => void;
  onOpenPos?: (patient: DentalPatientEMR) => void;
  maskPatientPii?: boolean;
}

type PatientInspectorMode = 'view' | 'add' | 'edit' | null;
type PatientFilterTab = 'all' | 'allergies' | 'active_treatment' | 'dues';
type PatientWithNotes = DentalPatientEMR & { notes?: string };

const PATIENT_FILTER_TABS: Array<{ id: PatientFilterTab; label: string }> = [
  { id: 'all', label: 'All Patients' },
  { id: 'allergies', label: 'Alerts' },
  { id: 'active_treatment', label: 'Active RCT' },
  { id: 'dues', label: 'Pending Dues' }
];

const getErrorMessage = (err: unknown, fallback: string): string =>
  err instanceof Error && err.message ? err.message : fallback;

type DeletePreset =
  | 'profile_only'
  | 'profile_and_clinical'
  | 'profile_and_financial'
  | 'full_wipeout'
  | 'custom';

interface PatientFormState {
  name: string;
  phone: string;
  age: string;
  gender: 'male' | 'female' | 'other';
  medicalAlerts: string[];
  notes: string;
}

const CLINICAL_ALERT_OPTIONS = [
  'Penicillin Allergy',
  'Diabetic',
  'Hypertension',
  'Latex Sensitive',
  'Cardiac Condition',
  'Bleeding Disorder'
];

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

const formatTeethSummary = (summary?: string) => {
  if (
    !summary ||
    summary === 'No charted pathology' ||
    summary === 'No charted teeth' ||
    summary.trim().length === 0
  ) {
    return '';
  }
  return summary
    .replace(/RCT_ACTIVE/g, 'RCT')
    .replace(/CROWN/g, 'Crown')
    .replace(/MISSING/g, 'Missing');
};

const EMPTY_PATIENT_FORM = (): PatientFormState => ({
  name: '',
  phone: '+91 ',
  age: '',
  gender: 'female',
  medicalAlerts: [],
  notes: ''
});

export const PatientDirectoryView: React.FC<PatientDirectoryViewProps> = ({
  patients,
  branchId: propBranchId,
  loading = false,
  showKpiWidgets = true,
  onRefresh,
  onSelectPatientChart,
  onNewPrescription,
  onBookAppointment,
  onOpenWhatsApp,
  onOpenPos,
  maskPatientPii = false
}) => {
  const { selectedBranchId, currentBranch } = useBranch();
  const activeBranchId = propBranchId || selectedBranchId || currentBranch?.id || 'branch_calicut';
  const [isImportModalOpen, setIsImportModalOpen] = useState(false);

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedFilter, setSelectedFilter] = useState<PatientFilterTab>('all');
  const [sortBy, setSortBy] = useState<'recent' | 'name' | 'dues' | 'visits'>('recent');
  const [viewMode, setViewMode] = useState<DentalViewMode>('table');
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [openFilterSections, setOpenFilterSections] = useState({
    segment: true,
    sort: true
  });

  // Unified Right Split Inspector State
  const [inspectorMode, setInspectorMode] = useState<PatientInspectorMode>(null);
  const [inspectedPatient, setInspectedPatient] = useState<DentalPatientEMR | null>(null);
  const [profileSection, setProfileSection] = useState<'overview' | 'imaging'>('overview');

  const activeInspectedPatient = useMemo(() => {
    if (!inspectedPatient) return null;
    const targetId = inspectedPatient._id || inspectedPatient.customerId;
    return patients.find(p => (p._id || p.customerId) === targetId) || inspectedPatient;
  }, [patients, inspectedPatient]);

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

  // Clinical Imaging & X-Ray Vault State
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
      } catch (err: unknown) {
        setMediaFormError(getErrorMessage(err, 'Unable to load clinical imaging'));
      } finally {
        setImagingLoading(false);
      }
    },
    [imagingCategoryFilter, imagingToothFilter]
  );

  useEffect(() => {
    const rafId = window.requestAnimationFrame(() => {
      if (inspectorMode === 'view' && activeInspectedPatient?.customerId) {
        void loadPatientImaging(
          activeInspectedPatient.customerId,
          imagingCategoryFilter,
          imagingToothFilter
        );
      } else if (inspectorMode !== 'view') {
        setImagingList([]);
        setConfirmDeleteMediaId(null);
        setMediaFormError(null);
      }
    });
    return () => window.cancelAnimationFrame(rafId);
  }, [
    inspectorMode,
    activeInspectedPatient?.customerId,
    imagingCategoryFilter,
    imagingToothFilter,
    loadPatientImaging
  ]);

  const handleOpenPatientProfile = (
    patient: DentalPatientEMR,
    initialTab: 'overview' | 'imaging' = 'overview'
  ) => {
    setFormError(null);
    setProfileSection(initialTab);
    setImagingCategoryFilter('all');
    setImagingToothFilter('');
    setMediaFile(null);
    setMediaToothInput('');
    setMediaCaption('');
    setMediaExternalUrl('');
    setMediaFormError(null);
    setConfirmDeleteMediaId(null);
    setInspectedPatient(patient);
    setInspectorMode('view');
  };

  const handleUploadImaging = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeInspectedPatient) return;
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
        formData.append('customerId', activeInspectedPatient.customerId);
        formData.append('patientName', activeInspectedPatient.name);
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
            customerId: activeInspectedPatient.customerId,
            patientName: activeInspectedPatient.name,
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
      showNotice('success', `Saved scan to ${activeInspectedPatient.name}'s Imaging Vault`);
      await loadPatientImaging(
        activeInspectedPatient.customerId,
        imagingCategoryFilter,
        imagingToothFilter
      );
    } catch (err: unknown) {
      setMediaFormError(getErrorMessage(err, 'Failed to upload clinical scan'));
    } finally {
      setUploadingMedia(false);
    }
  };

  const handleDeleteImaging = async (mediaId: string) => {
    if (!activeInspectedPatient) return;
    setDeletingMediaId(mediaId);
    try {
      await apiClient(`/api/dental/imaging/${mediaId}`, { method: 'DELETE' });
      setConfirmDeleteMediaId(null);
      setImagingList(prev => prev.filter(m => m._id !== mediaId));
      if (lightboxMedia?._id === mediaId) setLightboxMedia(null);
      showNotice('success', 'Clinical scan removed from vault');
    } catch (err: unknown) {
      setMediaFormError(getErrorMessage(err, 'Failed to delete scan'));
    } finally {
      setDeletingMediaId(null);
    }
  };

  // Add Patient Form State
  const [isSubmittingPatient, setIsSubmittingPatient] = useState(false);
  const [newPatient, setNewPatient] = useState<PatientFormState>(() => EMPTY_PATIENT_FORM());

  // Edit Patient Form State
  const [isSubmittingEdit, setIsSubmittingEdit] = useState(false);
  const [editForm, setEditForm] = useState<PatientFormState>(() => EMPTY_PATIENT_FORM());

  const handleOpenAddPatient = () => {
    setFormError(null);
    setNewPatient(EMPTY_PATIENT_FORM());
    setInspectedPatient(null);
    setInspectorMode('add');
  };

  const handleOpenEdit = (p: DentalPatientEMR) => {
    setFormError(null);
    setInspectedPatient(p);
    setEditForm({
      name: p.name || '',
      phone: p.phone || '',
      age: p.age ? String(p.age) : '',
      gender: p.gender || 'female',
      medicalAlerts: p.medicalAlerts ? [...p.medicalAlerts] : [],
      notes: (p as PatientWithNotes).notes || ''
    });
    setInspectorMode('edit');
  };

  const toggleFormAlert = (
    setter: React.Dispatch<React.SetStateAction<PatientFormState>>,
    alertName: string
  ) => {
    setter(prev => ({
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
      setInspectorMode(null);
      setInspectedPatient(null);
      setNewPatient(EMPTY_PATIENT_FORM());
      showNotice('success', `Patient ${savedName} added to directory`);
      onRefresh?.();
    } catch (err: unknown) {
      setFormError(getErrorMessage(err, 'Could not save patient'));
    } finally {
      setIsSubmittingPatient(false);
    }
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const targetPatient = activeInspectedPatient || inspectedPatient;
    if (!targetPatient || !editForm.name.trim() || !editForm.phone.trim()) return;
    setIsSubmittingEdit(true);
    try {
      await apiClient(`/api/dental/patients/${targetPatient._id || targetPatient.customerId}`, {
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
      setInspectorMode(null);
      setInspectedPatient(null);
      showNotice('success', `Updated record for ${updatedName}`);
      onRefresh?.();
    } catch (err: unknown) {
      setFormError(getErrorMessage(err, 'Could not update patient'));
    } finally {
      setIsSubmittingEdit(false);
    }
  };

  // Granular Patient Deletion State (Single & Batch)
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
    // Close active inspector before opening centered confirmation modal so overlays never collide
    setInspectorMode(null);
    setInspectedPatient(null);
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

  useEscapeKey(() => setLightboxMedia(null), Boolean(lightboxMedia));
  useEscapeKey(
    () => {
      if (!isSubmittingDelete) setIsDeleteModalOpen(false);
    },
    isDeleteModalOpen && !lightboxMedia
  );

  // Filtered & sorted patients
  const filteredPatients = useMemo(() => {
    const list = patients.filter(p => {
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

    return [...list].sort((a, b) => {
      if (sortBy === 'name') return a.name.localeCompare(b.name);
      if (sortBy === 'dues') return (b.pendingDue || 0) - (a.pendingDue || 0);
      if (sortBy === 'visits') return (b.totalVisits || 0) - (a.totalVisits || 0);
      const tA = a.lastVisitDate ? new Date(a.lastVisitDate).getTime() : 0;
      const tB = b.lastVisitDate ? new Date(b.lastVisitDate).getTime() : 0;
      return tB - tA;
    });
  }, [patients, searchQuery, selectedFilter, sortBy]);

  const filterController = useDentalFilterController(
    'tharo_dental_patients_rail_open',
    true,
    inspectorMode !== null
  );
  const dynamicPageSize = useDentalDynamicPageSize({
    viewMode,
    isFilterRailDocked: filterController.isInlineDocked,
    isRightInspectorOpen: inspectorMode !== null,
    hasKpiRow: showKpiWidgets,
    gridCardHeight: 205
  });
  const { pagedItems: pagedPatients, safePage: safePatientPage } = paginateDentalItems(
    filteredPatients,
    currentPage,
    dynamicPageSize
  );
  const activePatientFilterCount =
    (selectedFilter !== 'all' ? 1 : 0) + (sortBy !== 'recent' ? 1 : 0);

  const handleResetPatientFilters = () => {
    setSearchQuery('');
    setSelectedFilter('all');
    setSortBy('recent');
    setCurrentPage(1);
  };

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
    setInspectorMode(null);
    setInspectedPatient(null);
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
      const deletedCount = ids.length;
      setIsDeleteModalOpen(false);
      setPatientsToDelete([]);
      showNotice(
        'success',
        `Removed ${deletedCount} patient ${deletedCount === 1 ? 'record' : 'records'}`
      );
      onRefresh?.();
    } catch (err: unknown) {
      setFormError(getErrorMessage(err, 'Could not delete patient data'));
    } finally {
      setIsSubmittingDelete(false);
    }
  };

  const handleExportPatientsCsv = () => {
    if (filteredPatients.length === 0) {
      showNotice('error', 'No patients match the current filter to export');
      return;
    }
    const today = new Date().toISOString().split('T')[0];
    downloadCsvFile(
      `dental_patients_${today}.csv`,
      [
        'Patient Name',
        'Phone',
        'Age',
        'Gender',
        'Medical Alerts',
        'Total Visits',
        'Active Plans',
        'Total Billed',
        'Pending Due',
        'Last Visit',
        'Clinical Summary'
      ],
      filteredPatients.map(p => [
        p.name,
        formatPatientPhone(p.phone, maskPatientPii),
        p.age ?? '',
        formatGenderLabel(p.gender),
        (p.medicalAlerts || []).join('; '),
        p.totalVisits || 0,
        p.activeTreatmentsCount || 0,
        p.totalBilled || 0,
        p.pendingDue || 0,
        p.lastVisitDate ? new Date(p.lastVisitDate).toISOString().split('T')[0] : '',
        formatTeethSummary(p.teethSummary)
      ])
    );
    showNotice('success', `Exported ${filteredPatients.length} patient records to CSV`);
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

  const buildPatientMenuItems = (patient: DentalPatientEMR): DentalActionMenuItem[] => [
    {
      id: 'imaging',
      label: 'Imaging Vault',
      icon: <ImageIcon className="w-3.5 h-3.5" />,
      onClick: () => handleOpenPatientProfile(patient, 'imaging')
    },
    {
      id: 'rx',
      label: 'Write Prescription',
      icon: <Pill className="w-3.5 h-3.5" />,
      onClick: () => onNewPrescription(patient)
    },
    {
      id: 'book',
      label: 'Book Appointment',
      icon: <Calendar className="w-3.5 h-3.5" />,
      onClick: () => onBookAppointment(patient)
    },
    {
      id: 'pos',
      label: 'Bill in POS',
      icon: <CreditCard className="w-3.5 h-3.5" />,
      hidden: !onOpenPos,
      onClick: () => onOpenPos?.(patient)
    },
    {
      id: 'whatsapp',
      label: 'WhatsApp Chat',
      icon: <MessageCircle className="w-3.5 h-3.5" />,
      onClick: () => onOpenWhatsApp(patient)
    },
    {
      id: 'edit',
      label: 'Edit Profile',
      icon: <Edit2 className="w-3.5 h-3.5" />,
      onClick: () => handleOpenEdit(patient)
    },
    {
      id: 'delete',
      label: 'Delete Patient',
      icon: <Trash2 className="w-3.5 h-3.5" />,
      variant: 'danger',
      onClick: () => handleOpenDeleteSingle(patient)
    }
  ];

  const buildPatientFormBlocks = (
    formState: PatientFormState,
    setFormState: React.Dispatch<React.SetStateAction<PatientFormState>>,
    notesLabel: string,
    notesPlaceholder: string
  ): DentalPagedFormBlock[] => [
    {
      id: 'patient-identity',
      content: (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <div className="space-y-1">
            <label className="font-semibold text-slate-700 dark:text-slate-300 block">
              Patient Full Name *
            </label>
            <input
              type="text"
              required
              placeholder="e.g. Priya Nair"
              value={formState.name}
              onChange={e => setFormState(prev => ({ ...prev, name: e.target.value }))}
              className={DENTAL_INPUT_CLASS}
            />
          </div>

          <div className="space-y-1">
            <label className="font-semibold text-slate-700 dark:text-slate-300 block">
              WhatsApp Phone *
            </label>
            <input
              type="tel"
              data-dental-phone="true"
              required
              placeholder="+91 98765 43210"
              value={formState.phone}
              onChange={e => setFormState(prev => ({ ...prev, phone: e.target.value }))}
              className={`${DENTAL_INPUT_CLASS} tabular-nums`}
            />
          </div>
        </div>
      )
    },
    {
      id: 'patient-demographics',
      content: (
        <div className="grid grid-cols-2 gap-3 text-xs">
          <div className="space-y-1">
            <label className="font-semibold text-slate-700 dark:text-slate-300 block">Age</label>
            <input
              type="number"
              min="1"
              max="120"
              placeholder="e.g. 29"
              value={formState.age}
              onChange={e => setFormState(prev => ({ ...prev, age: e.target.value }))}
              className={`${DENTAL_INPUT_CLASS} tabular-nums`}
            />
          </div>

          <div className="space-y-1">
            <label className="font-semibold text-slate-700 dark:text-slate-300 block">Gender</label>
            <DentalSelect
              value={formState.gender}
              onChange={val =>
                setFormState(prev => ({ ...prev, gender: val as PatientFormState['gender'] }))
              }
              searchable={false}
              ariaLabel="Patient gender"
              triggerClassName="w-full"
              options={[
                { value: 'female', label: 'Female' },
                { value: 'male', label: 'Male' },
                { value: 'other', label: 'Other' }
              ]}
            />
          </div>
        </div>
      )
    },
    {
      id: 'patient-alerts',
      content: (
        <div className="space-y-1.5 text-xs">
          <label className="font-semibold text-slate-700 dark:text-slate-300 block">
            Clinical Alerts &amp; Drug Allergies
          </label>
          <div className="grid grid-cols-2 gap-1.5">
            {CLINICAL_ALERT_OPTIONS.map(alertItem => {
              const isSelected = formState.medicalAlerts.includes(alertItem);
              const isPenicillin = alertItem === 'Penicillin Allergy';
              return (
                <button
                  key={alertItem}
                  type="button"
                  onClick={() => toggleFormAlert(setFormState, alertItem)}
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-medium transition cursor-pointer flex items-center gap-1.5 text-left ${
                    isSelected
                      ? isPenicillin
                        ? 'bg-rose-600 text-white'
                        : 'bg-teal-600 text-white'
                      : 'bg-slate-100 dark:bg-[#24242B] text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-white/10'
                  }`}
                >
                  {isPenicillin && <AlertTriangle className="w-3.5 h-3.5 shrink-0" />}
                  <span className="truncate">{alertItem}</span>
                </button>
              );
            })}
          </div>
        </div>
      )
    },
    {
      id: 'patient-notes',
      content: (
        <div className="space-y-1 text-xs">
          <label className="font-semibold text-slate-700 dark:text-slate-300 block">
            {notesLabel}
          </label>
          <textarea
            rows={3}
            placeholder={notesPlaceholder}
            value={formState.notes}
            onChange={e => setFormState(prev => ({ ...prev, notes: e.target.value }))}
            className={DENTAL_INPUT_CLASS}
          />
        </div>
      )
    }
  ];

  const inspectorConfig = (() => {
    if (inspectorMode === 'add') {
      return {
        panelKey: 'add-patient',
        title: 'Register New Dental Patient',
        subtitle: 'Auto-syncs to WhatsApp Line & Contacts',
        headerActions: undefined,
        footer: undefined,
        content: (
          <DentalPagedForm
            blocks={buildPatientFormBlocks(
              newPatient,
              setNewPatient,
              'Chief Complaint & Notes',
              'e.g. Sensitivity on quadrant 3, aligners assessment'
            )}
            resetKey="patient-new"
            onSubmit={handleSavePatient}
            onCancel={() => {
              setInspectorMode(null);
              setInspectedPatient(null);
            }}
            topBanner={
              formError ? (
                <div className="p-2.5 rounded-xl bg-rose-500/10 text-rose-600 dark:text-rose-300 text-xs font-medium">
                  {formError}
                </div>
              ) : undefined
            }
            submitLabel="Save & Sync Patient"
            submittingLabel="Registering..."
            isSubmitting={isSubmittingPatient}
            submitIcon={<Plus className="w-3.5 h-3.5" />}
          />
        )
      };
    }

    if (inspectorMode === 'edit' && activeInspectedPatient) {
      return {
        panelKey: `edit-${activeInspectedPatient._id || activeInspectedPatient.customerId}`,
        title: 'Edit Patient Record',
        subtitle: formatPatientPhone(activeInspectedPatient.phone, maskPatientPii),
        headerActions: (
          <button
            type="button"
            onClick={() => handleOpenDeleteSingle(activeInspectedPatient)}
            title="Delete Patient"
            aria-label="Delete Patient"
            className="w-7 h-7 rounded-lg text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 flex items-center justify-center transition cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        ),
        footer: undefined,
        content: (
          <DentalPagedForm
            blocks={buildPatientFormBlocks(
              editForm,
              setEditForm,
              'Notes & History',
              'Clinical notes'
            )}
            resetKey={`patient-edit-${activeInspectedPatient._id || activeInspectedPatient.customerId}`}
            onSubmit={handleSaveEdit}
            onCancel={() => {
              setInspectorMode(null);
              setInspectedPatient(null);
            }}
            topBanner={
              formError ? (
                <div className="p-2.5 rounded-xl bg-rose-500/10 text-rose-600 dark:text-rose-300 text-xs font-medium">
                  {formError}
                </div>
              ) : undefined
            }
            submitLabel="Update Patient"
            submittingLabel="Saving..."
            isSubmitting={isSubmittingEdit}
            submitIcon={<CheckCircle2 className="w-3.5 h-3.5" />}
          />
        )
      };
    }

    if (inspectorMode === 'view' && activeInspectedPatient) {
      const patientNotes = (activeInspectedPatient as PatientWithNotes).notes;
      const summaryText = formatTeethSummary(activeInspectedPatient.teethSummary);

      return {
        panelKey: `view-${activeInspectedPatient._id || activeInspectedPatient.customerId}`,
        title: activeInspectedPatient.name,
        subtitle: `${formatPatientPhone(activeInspectedPatient.phone, maskPatientPii)} · ${formatGenderLabel(activeInspectedPatient.gender)} · ${activeInspectedPatient.age ? `${activeInspectedPatient.age} yrs` : 'Age not recorded'}`,
        headerActions: (
          <button
            type="button"
            onClick={() => handleOpenEdit(activeInspectedPatient)}
            className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-white/10 hover:bg-slate-100 dark:hover:bg-white/10 text-slate-700 dark:text-zinc-200 text-xs font-medium flex items-center gap-1 cursor-pointer transition"
          >
            <Edit2 className="w-3 h-3" />
            <span>Edit</span>
          </button>
        ),
        footer: (
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => handleOpenDeleteSingle(activeInspectedPatient)}
              className="px-3 py-1.5 rounded-xl text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 font-semibold text-xs cursor-pointer flex items-center gap-1.5 transition"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Delete</span>
            </button>
            <button
              type="button"
              onClick={() => {
                onSelectPatientChart({
                  customerId: activeInspectedPatient.customerId,
                  patientName: activeInspectedPatient.name,
                  patientPhone: activeInspectedPatient.phone
                });
                setInspectorMode(null);
                setInspectedPatient(null);
              }}
              className="px-4 py-1.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-semibold text-xs cursor-pointer flex items-center gap-1.5 transition"
            >
              <span>Open Chart</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        ),
        content: (
          <div className="space-y-4">
            {/* Quick Clinical & Front-Desk Actions */}
            <div className="grid grid-cols-3 gap-1.5 text-xs">
              <button
                type="button"
                onClick={() => {
                  onSelectPatientChart({
                    customerId: activeInspectedPatient.customerId,
                    patientName: activeInspectedPatient.name,
                    patientPhone: activeInspectedPatient.phone
                  });
                  setInspectorMode(null);
                  setInspectedPatient(null);
                }}
                className="px-2.5 py-2 rounded-xl bg-teal-50 dark:bg-teal-500/10 hover:bg-teal-100 dark:hover:bg-teal-500/20 text-teal-700 dark:text-teal-300 font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition"
              >
                <Activity className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">Open Chart</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  onNewPrescription(activeInspectedPatient);
                  setInspectorMode(null);
                  setInspectedPatient(null);
                }}
                className="px-2.5 py-2 rounded-xl bg-slate-100 dark:bg-white/[0.06] hover:bg-slate-200 dark:hover:bg-white/10 text-slate-700 dark:text-zinc-200 font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition"
              >
                <Pill className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
                <span className="truncate">Write Rx</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  onBookAppointment(activeInspectedPatient);
                  setInspectorMode(null);
                  setInspectedPatient(null);
                }}
                className="px-2.5 py-2 rounded-xl bg-slate-100 dark:bg-white/[0.06] hover:bg-slate-200 dark:hover:bg-white/10 text-slate-700 dark:text-zinc-200 font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition"
              >
                <Calendar className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400 shrink-0" />
                <span className="truncate">Book Chair</span>
              </button>

              {onOpenPos && (
                <button
                  type="button"
                  onClick={() => {
                    onOpenPos(activeInspectedPatient);
                    setInspectorMode(null);
                    setInspectedPatient(null);
                  }}
                  className="px-2.5 py-2 rounded-xl bg-slate-100 dark:bg-white/[0.06] hover:bg-slate-200 dark:hover:bg-white/10 text-slate-700 dark:text-zinc-200 font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition"
                >
                  <CreditCard className="w-3.5 h-3.5 text-slate-600 dark:text-zinc-300 shrink-0" />
                  <span className="truncate">Collect in POS</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  onOpenWhatsApp(activeInspectedPatient);
                  setInspectorMode(null);
                  setInspectedPatient(null);
                }}
                className="px-2.5 py-2 rounded-xl bg-slate-100 dark:bg-white/[0.06] hover:bg-slate-200 dark:hover:bg-white/10 text-slate-700 dark:text-zinc-200 font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition"
              >
                <MessageCircle className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                <span className="truncate">WhatsApp</span>
              </button>

              <button
                type="button"
                onClick={() => handleOpenEdit(activeInspectedPatient)}
                className="px-2.5 py-2 rounded-xl bg-slate-100 dark:bg-white/[0.06] hover:bg-slate-200 dark:hover:bg-white/10 text-slate-700 dark:text-zinc-200 font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition"
              >
                <Edit2 className="w-3.5 h-3.5 text-slate-500 dark:text-zinc-400 shrink-0" />
                <span className="truncate">Edit Profile</span>
              </button>
            </div>

            {/* EMR / Imaging Vault Segmented Switcher */}
            <div className="grid grid-cols-2 p-1 rounded-xl bg-slate-100 dark:bg-[#121216] text-xs max-w-full overflow-x-auto scrollbar-none">
              <button
                type="button"
                onClick={() => setProfileSection('overview')}
                className={`py-1.5 px-3 rounded-lg font-semibold transition cursor-pointer whitespace-nowrap shrink-0 ${
                  profileSection === 'overview'
                    ? 'bg-white dark:bg-[#24242B] text-slate-900 dark:text-white shadow-2xs'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                EMR Summary
              </button>
              <button
                type="button"
                onClick={() => setProfileSection('imaging')}
                className={`py-1.5 px-3 rounded-lg font-semibold transition cursor-pointer flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 ${
                  profileSection === 'imaging'
                    ? 'bg-white dark:bg-[#24242B] text-slate-900 dark:text-white shadow-2xs'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <ImageIcon className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400 shrink-0" />
                <span>Imaging Vault ({imagingList.length})</span>
              </button>
            </div>

            {profileSection === 'overview' ? (
              <div className="space-y-4">
                {activeInspectedPatient.medicalAlerts.length > 0 && (
                  <div className="p-3 rounded-xl bg-rose-500/8 dark:bg-rose-500/12 space-y-1.5">
                    <div className="text-xs font-bold text-rose-700 dark:text-rose-300 flex items-center gap-1.5">
                      <ShieldAlert className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />
                      <span>Clinical Contraindication & Medical Alerts</span>
                    </div>
                    <div className="flex flex-wrap gap-2 text-xs font-semibold text-rose-700 dark:text-rose-200">
                      {activeInspectedPatient.medicalAlerts.map((alert, i) => (
                        <span key={alert} className="inline-flex items-center gap-1">
                          <AlertTriangle className="w-3 h-3 text-rose-500 shrink-0" />
                          <span>
                            {alert}
                            {i < activeInspectedPatient.medicalAlerts.length - 1 ? ',' : ''}
                          </span>
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-3 gap-2 text-xs">
                  <div className="p-3 rounded-xl bg-slate-50/90 dark:bg-white/[0.04] space-y-1">
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 font-medium">
                      Total Invoiced
                    </div>
                    <div className="text-sm font-bold text-slate-900 dark:text-white tabular-nums">
                      ₹{activeInspectedPatient.totalBilled.toLocaleString('en-IN')}
                    </div>
                  </div>

                  <div className="p-3 rounded-xl bg-slate-50/90 dark:bg-white/[0.04] space-y-1">
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 font-medium">
                      Pending Due
                    </div>
                    <div className="text-sm font-bold text-amber-600 dark:text-amber-400 tabular-nums">
                      ₹{activeInspectedPatient.pendingDue.toLocaleString('en-IN')}
                    </div>
                  </div>

                  <div className="p-3 rounded-xl bg-slate-50/90 dark:bg-white/[0.04] space-y-1">
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 font-medium">
                      Imaging Scans
                    </div>
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-sm font-bold text-teal-600 dark:text-teal-400 tabular-nums">
                        {imagingLoading ? '...' : imagingList.length}
                      </span>
                      <button
                        type="button"
                        onClick={() => setProfileSection('imaging')}
                        className="text-[11px] font-semibold text-teal-600 dark:text-teal-400 hover:underline cursor-pointer"
                      >
                        Vault
                      </button>
                    </div>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Charted Tooth Pathology & Interventions
                  </div>
                  <div className="p-3 rounded-xl bg-slate-50/90 dark:bg-white/[0.04] text-xs text-slate-700 dark:text-slate-200 leading-relaxed">
                    {summaryText || 'No active pathology recorded in chart'}
                  </div>
                </div>

                {patientNotes && patientNotes.trim().length > 0 && (
                  <div className="space-y-1.5">
                    <div className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                      Clinical Notes
                    </div>
                    <div className="p-3 rounded-xl bg-slate-50/90 dark:bg-white/[0.04] text-xs text-slate-700 dark:text-slate-200 leading-relaxed">
                      {patientNotes}
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="space-y-4">
                <form
                  onSubmit={handleUploadImaging}
                  className="p-3.5 rounded-xl bg-slate-50/90 dark:bg-white/[0.04] space-y-3 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                      <Upload className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                      <span>Upload X-Ray, CBCT or Intraoral Photo</span>
                    </span>
                    <span className="text-[11px] text-slate-400">JPG, PNG, PDF</span>
                  </div>

                  {mediaFormError && (
                    <div className="p-2.5 rounded-xl bg-rose-500/10 text-rose-600 dark:text-rose-300 font-medium">
                      {mediaFormError}
                    </div>
                  )}

                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label className="block font-medium text-slate-600 dark:text-slate-300 mb-1">
                        Category
                      </label>
                      <DentalSelect
                        value={mediaCategory}
                        onChange={val => setMediaCategory(val as DentalClinicalMediaCategory)}
                        searchable={false}
                        ariaLabel="Imaging scan category"
                        triggerClassName="w-full bg-white dark:bg-[#24242B]"
                        options={[
                          { value: 'iopa', label: 'IOPA X-Ray' },
                          { value: 'opg', label: 'OPG Panoramic' },
                          { value: 'cbct', label: 'CBCT 3D' },
                          { value: 'intraoral', label: 'Intraoral Photo' },
                          { value: 'document', label: 'External Lab / Report PDF' }
                        ]}
                      />
                    </div>

                    <div>
                      <label className="block font-medium text-slate-600 dark:text-slate-300 mb-1">
                        FDI Tooth #
                      </label>
                      <input
                        type="text"
                        value={mediaToothInput}
                        onChange={e => setMediaToothInput(e.target.value)}
                        placeholder="e.g. 36 or 11, 21"
                        className={`${DENTAL_INPUT_CLASS} px-2.5 bg-white dark:bg-[#24242B] tabular-nums`}
                      />
                    </div>

                    <div className="col-span-2">
                      <label className="block font-medium text-slate-600 dark:text-slate-300 mb-1">
                        Clinical Caption
                      </label>
                      <input
                        type="text"
                        value={mediaCaption}
                        onChange={e => setMediaCaption(e.target.value)}
                        placeholder="e.g. Working length IOPA"
                        className={`${DENTAL_INPUT_CLASS} px-2.5 bg-white dark:bg-[#24242B]`}
                      />
                    </div>
                  </div>

                  <div className="space-y-2">
                    <input
                      type="file"
                      accept="image/*,.pdf"
                      onChange={e => setMediaFile(e.target.files?.[0] || null)}
                      className="w-full text-xs text-slate-600 dark:text-slate-300 file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-teal-600 file:text-white hover:file:bg-teal-700 cursor-pointer"
                    />

                    <div className="flex items-center gap-2">
                      <input
                        type="url"
                        value={mediaExternalUrl}
                        onChange={e => setMediaExternalUrl(e.target.value)}
                        placeholder="Or paste DICOM/image URL"
                        className={`${DENTAL_INPUT_CLASS} flex-1 px-2.5 bg-white dark:bg-[#24242B]`}
                      />
                      <button
                        type="submit"
                        disabled={uploadingMedia}
                        className="px-3.5 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 disabled:opacity-50 text-white font-semibold flex items-center gap-1.5 cursor-pointer shrink-0"
                      >
                        {uploadingMedia ? (
                          <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Upload className="w-3.5 h-3.5" />
                        )}
                        <span>{uploadingMedia ? 'Uploading...' : 'Upload'}</span>
                      </button>
                    </div>
                  </div>
                </form>

                {/* Imaging Filters */}
                <div className="space-y-2 text-xs">
                  <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-[#121216] max-w-full overflow-x-auto scrollbar-none">
                    {IMAGING_CATEGORIES.map(cat => (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => setImagingCategoryFilter(cat.id)}
                        className={`px-2 py-1 rounded-lg text-[11px] font-semibold transition cursor-pointer whitespace-nowrap shrink-0 ${
                          imagingCategoryFilter === cat.id
                            ? 'bg-white dark:bg-[#24242B] text-slate-900 dark:text-white shadow-2xs'
                            : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                        }`}
                      >
                        {cat.label}
                      </button>
                    ))}
                  </div>

                  <input
                    type="text"
                    value={imagingToothFilter}
                    onChange={e => setImagingToothFilter(e.target.value)}
                    placeholder="Filter by FDI tooth #"
                    className={`${DENTAL_INPUT_CLASS} py-1.5 bg-white dark:bg-[#24242B] tabular-nums`}
                  />
                </div>

                {/* Thumbnails Grid */}
                {imagingLoading ? (
                  <div className="py-8 text-center text-xs text-slate-400">
                    Loading diagnostic imaging
                  </div>
                ) : imagingList.length === 0 ? (
                  <div className="py-8 rounded-xl border border-dashed border-slate-200 dark:border-white/10 text-center text-xs text-slate-400 space-y-1">
                    <ImageIcon className="w-6 h-6 mx-auto text-slate-300 dark:text-slate-600" />
                    <p>No imaging scans match this filter for {activeInspectedPatient.name}</p>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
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
                          className="rounded-xl bg-slate-50/90 dark:bg-white/[0.04] overflow-hidden flex flex-col"
                        >
                          <div
                            onClick={() => !isPdf && setLightboxMedia(media)}
                            className="h-32 bg-[#121216] relative flex items-center justify-center overflow-hidden cursor-pointer group"
                          >
                            {isPdf ? (
                              <a
                                href={srcUrl}
                                target="_blank"
                                rel="noreferrer"
                                onClick={e => e.stopPropagation()}
                                className="flex flex-col items-center gap-1.5 text-slate-300 hover:text-teal-400 text-xs font-semibold"
                              >
                                <FileText className="w-7 h-7" />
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
                                <span className="truncate">
                                  {formatCategoryLabel(media.category)}
                                </span>
                                {teeth.length > 0 && (
                                  <span className="text-[11px] text-teal-600 dark:text-teal-400 tabular-nums shrink-0">
                                    {teeth.map(t => `#${t}`).join(', ')}
                                  </span>
                                )}
                              </div>
                              {media.caption && (
                                <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                                  {media.caption}
                                </div>
                              )}
                              <div className="text-[11px] text-slate-400 tabular-nums">
                                {media.capturedAt || media.createdAt
                                  ? new Date(media.capturedAt || media.createdAt || '').toLocaleDateString(
                                      'en-IN',
                                      {
                                        day: '2-digit',
                                        month: 'short',
                                        year: 'numeric'
                                      }
                                    )
                                  : 'Recent'}
                              </div>
                            </div>

                            <div className="pt-1.5 flex items-center justify-between gap-2">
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
                                    className="px-2 py-0.5 rounded bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-semibold cursor-pointer"
                                  >
                                    {deletingMediaId === media._id ? '...' : 'Confirm'}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteMediaId(null)}
                                    className="px-1.5 py-0.5 rounded border border-slate-200 dark:border-white/10 text-[11px] text-slate-500 dark:text-slate-300 cursor-pointer"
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
        )
      };
    }

    return null;
  })();

  return (
    <MotionConfig reducedMotion="user">
      <div className="@container w-full min-w-0 flex-1 min-h-0 flex flex-col gap-3.5">
        {/* Inline Status Banner */}
        <AnimatePresence>
          {statusBanner && (
            <motion.div
              initial={{ opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              className={`shrink-0 p-3 rounded-xl flex items-center justify-between gap-3 text-xs ${
                statusBanner.type === 'success'
                  ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                  : 'bg-rose-500/10 text-rose-700 dark:text-rose-300'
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

        {/* Collapsible Executive KPI Strip */}
        <DentalKpiStrip visible={showKpiWidgets} columns={4}>
          <DentalKpiCard
            label="Total Patients"
            value={stats.total}
            subtext={`${patients.length} registered charts`}
            onClick={() => {
              setSelectedFilter('all');
              setCurrentPage(1);
            }}
            isActive={false}
          />
          <DentalKpiCard
            label="Medical Alerts"
            value={stats.withAllergies}
            icon={<ShieldAlert className="w-4 h-4 text-rose-500" />}
            labelClassName="text-rose-600 dark:text-rose-400"
            valueClassName="text-rose-600 dark:text-rose-400"
            subtext="Allergy or sensitivity flagged"
            onClick={() => {
              setSelectedFilter(prev => (prev === 'allergies' ? 'all' : 'allergies'));
              setCurrentPage(1);
            }}
            isActive={selectedFilter === 'allergies'}
          />
          <DentalKpiCard
            label="Active RCTs"
            value={stats.activeTreatments}
            icon={<Activity className="w-4 h-4 text-teal-600 dark:text-teal-400" />}
            labelClassName="text-teal-700 dark:text-teal-400"
            valueClassName="text-teal-700 dark:text-teal-400"
            subtext="Ongoing treatment plans"
            onClick={() => {
              setSelectedFilter(prev =>
                prev === 'active_treatment' ? 'all' : 'active_treatment'
              );
              setCurrentPage(1);
            }}
            isActive={selectedFilter === 'active_treatment'}
          />
          <DentalKpiCard
            label="Pending Dues"
            value={`₹${stats.totalDues.toLocaleString('en-IN')}`}
            labelClassName="text-amber-700 dark:text-amber-400"
            valueClassName="text-amber-700 dark:text-amber-400"
            subtext="Click to filter open balances"
            onClick={() => {
              setSelectedFilter(prev => (prev === 'dues' ? 'all' : 'dues'));
              setCurrentPage(1);
            }}
            isActive={selectedFilter === 'dues'}
          />
        </DentalKpiStrip>

        {/* Split Workspace: Adaptive Filter Rail + Main Directory + Right Split Inspector */}
        <div className="relative flex items-stretch flex-1 min-h-0 min-w-0">
          <DentalAdaptiveFilterDrawer
            mode={filterController.mode}
            isDockedOpen={filterController.isDockedOpen}
            isOverlayOpen={filterController.isOverlayOpen}
            onCloseOverlay={filterController.closeOverlay}
            ariaLabel="Patient filters and sorting"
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
                placeholder="Search name, phone, tooth..."
              />

              <DentalFilterDisclosureSection
                title="Clinical Segment"
                isOpen={openFilterSections.segment}
                onToggle={() =>
                  setOpenFilterSections(prev => ({ ...prev, segment: !prev.segment }))
                }
                summary={
                  PATIENT_FILTER_TABS.find(t => t.id === selectedFilter)?.label || 'All Patients'
                }
                headerAction={
                  activePatientFilterCount > 0 ? (
                    <button
                      type="button"
                      onClick={handleResetPatientFilters}
                      className="text-[11px] font-semibold text-teal-700 dark:text-teal-300 hover:underline cursor-pointer"
                    >
                      Reset
                    </button>
                  ) : undefined
                }
              >
                {PATIENT_FILTER_TABS.map(tab => {
                  const count =
                    tab.id === 'all'
                      ? patients.length
                      : tab.id === 'allergies'
                      ? stats.withAllergies
                      : tab.id === 'active_treatment'
                      ? patients.filter(p => p.activeTreatmentsCount > 0).length
                      : patients.filter(p => p.pendingDue > 0).length;
                  const active = selectedFilter === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => {
                        setSelectedFilter(tab.id);
                        setCurrentPage(1);
                      }}
                      className={`w-full px-2.5 py-1.5 rounded-xl text-xs font-medium flex items-center justify-between transition cursor-pointer ${
                        active
                          ? 'bg-white dark:bg-[#24242B] text-teal-700 dark:text-teal-300 font-semibold shadow-2xs'
                          : 'text-slate-600 dark:text-zinc-300 hover:bg-white/60 dark:hover:bg-white/[0.05]'
                      }`}
                    >
                      <span className="truncate">{tab.label}</span>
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
                summary={
                  sortBy === 'recent'
                    ? 'Recent Visit'
                    : sortBy === 'dues'
                    ? 'Pending Dues'
                    : sortBy === 'visits'
                    ? 'Total Visits'
                    : 'Name (A-Z)'
                }
              >
                {(
                  [
                    { id: 'recent', label: 'Recent Visit' },
                    { id: 'dues', label: 'Pending Dues' },
                    { id: 'visits', label: 'Total Visits' },
                    { id: 'name', label: 'Name (A-Z)' }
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

          {/* Center Directory Content */}
          <div className="flex-1 min-w-0 flex flex-col gap-3 min-h-0">
            <DentalToolbarBar className="shrink-0">
              <div className="flex items-center gap-2 min-w-0 flex-1">
                {!filterController.isInlineDocked && (
                  <DentalFiltersToggleButton
                    isOpen={filterController.isFilterVisible}
                    onClick={filterController.toggleFilters}
                    activeCount={activePatientFilterCount}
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
                    placeholder="Search patients"
                    className="w-40 @[640px]:w-52"
                  />
                )}
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <DentalListPagination
                  totalItems={filteredPatients.length}
                  currentPage={safePatientPage}
                  pageSize={dynamicPageSize}
                  onPageChange={setCurrentPage}
                />
                <DentalToolbarOverflowMenu
                  items={[
                    {
                      id: 'refresh-patients',
                      label: 'Refresh Patients',
                      title: 'Refresh Patients',
                      icon: <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />,
                      onClick: () => onRefresh?.(),
                      hidden: !onRefresh,
                    },
                    {
                      id: 'export-patients-csv',
                      label: 'Export CSV',
                      title: 'Export CSV',
                      icon: <Download className="w-3.5 h-3.5" />,
                      onClick: handleExportPatientsCsv,
                    },
                    {
                      id: 'import-patients-csv',
                      label: 'Import CSV',
                      title: 'Import CSV',
                      icon: <Upload className="w-3.5 h-3.5" />,
                      onClick: () => setIsImportModalOpen(true),
                    },
                  ]}
                  viewToggle={{
                    layoutId: 'dental-patients-view-mode',
                    ariaLabel: 'Patients view mode',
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
                  label="Add Patient"
                  compact={filterController.isToolbarCompact}
                  onClick={handleOpenAddPatient}
                />
              </div>
            </DentalToolbarBar>

            {/* Batch Selection Action Bar */}
            {selectedPatientIds.length > 0 && (
              <div className="shrink-0 p-3 bg-slate-100 dark:bg-[#24242B] text-slate-900 dark:text-white rounded-2xl border border-slate-200 dark:border-white/10 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <span className="text-teal-600 dark:text-teal-400 font-bold text-xs tabular-nums">
                    {selectedPatientIds.length} Selected
                  </span>
                  <span className="text-xs text-slate-500 dark:text-slate-400 hidden @[560px]:inline tabular-nums">
                    {selectedPatientIds.length} of {filteredPatients.length} visible patients
                  </span>
                  <button
                    type="button"
                    onClick={toggleSelectAllPatients}
                    className="text-xs font-semibold text-teal-600 dark:text-teal-400 hover:underline cursor-pointer"
                  >
                    {isAllPatientsSelected
                      ? 'Deselect All'
                      : `Select All (${filteredPatients.length})`}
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

            {/* Scrollable Patients Listing (Table or Bento Grid) */}
            <div className="flex-1 min-h-0 overflow-y-auto pr-0.5">
              {viewMode === 'grid' ? (
                pagedPatients.length === 0 ? (
                  <div className="p-10 rounded-2xl bg-white dark:bg-[#1C1C22] border border-slate-200/80 dark:border-white/10 text-center text-xs text-slate-400">
                    No matching patients found
                  </div>
                ) : (
                  <div className="grid grid-cols-1 @[520px]:grid-cols-2 @[860px]:grid-cols-3 gap-3 pb-2">
                    {pagedPatients.map(patient => {
                      const patientId = patient._id || patient.customerId;
                      const isSelected = selectedPatientIds.includes(patientId);
                      const isInspected =
                        inspectorMode !== null &&
                        (activeInspectedPatient?._id || activeInspectedPatient?.customerId) ===
                          patientId;
                      const formattedSummary = formatTeethSummary(patient.teethSummary);
                      const maskedPhone = formatPatientPhone(patient.phone, maskPatientPii);

                      return (
                        <div
                          key={patientId}
                          onClick={() => handleOpenPatientProfile(patient, 'overview')}
                          className={`p-3.5 rounded-2xl bg-white dark:bg-[#1C1C22] border transition cursor-pointer flex flex-col justify-between gap-2.5 shadow-2xs ${
                            isInspected
                              ? 'border-teal-600 dark:border-teal-500 ring-1 ring-teal-500/20'
                              : isSelected
                              ? 'border-teal-500/70 bg-teal-50/30 dark:bg-teal-950/15'
                              : 'border-slate-200/80 dark:border-white/10 hover:border-slate-300 dark:hover:border-white/20'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex items-start gap-2.5 min-w-0">
                              <div
                                onClick={e => e.stopPropagation()}
                                className="pt-0.5 shrink-0"
                              >
                                <input
                                  type="checkbox"
                                  checked={isSelected}
                                  onChange={() => toggleSelectPatient(patientId)}
                                  className={DENTAL_CHECKBOX_CLASS}
                                />
                              </div>
                              <div className="min-w-0">
                                <div className="font-semibold text-sm text-slate-900 dark:text-white truncate">
                                  {patient.name}
                                </div>
                                <div className="text-[11px] text-slate-400 truncate mt-0.5 tabular-nums">
                                  {maskedPhone}
                                  {patient.gender ? ` · ${formatGenderLabel(patient.gender)}` : ''}
                                  {patient.age ? `, ${patient.age}y` : ''}
                                </div>
                              </div>
                            </div>

                            <span
                              className={`text-[11px] font-semibold shrink-0 tabular-nums ${
                                patient.pendingDue > 0
                                  ? 'text-amber-600 dark:text-amber-400'
                                  : 'text-emerald-600 dark:text-emerald-400'
                              }`}
                            >
                              {patient.pendingDue > 0
                                ? `Due ₹${patient.pendingDue.toLocaleString('en-IN')}`
                                : 'Cleared'}
                            </span>
                          </div>

                          {patient.medicalAlerts && patient.medicalAlerts.length > 0 && (
                            <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                              {patient.medicalAlerts.map(alert => {
                                const isPenicillin = alert.toLowerCase().includes('penicillin');
                                return (
                                  <span
                                    key={alert}
                                    className={`font-semibold inline-flex items-center gap-1 ${
                                      isPenicillin
                                        ? 'text-rose-600 dark:text-rose-400'
                                        : 'text-amber-600 dark:text-amber-400'
                                    }`}
                                  >
                                    {isPenicillin && <AlertTriangle className="w-3 h-3 shrink-0" />}
                                    <span>{cleanAlertLabel(alert)}</span>
                                  </span>
                                );
                              })}
                            </div>
                          )}

                          {formattedSummary && (
                            <div className="p-2 rounded-xl bg-slate-50 dark:bg-[#14151a] text-[11px] text-slate-600 dark:text-slate-300 truncate">
                              {formattedSummary}
                            </div>
                          )}

                          <div
                            className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-white/[0.07]"
                            onClick={e => e.stopPropagation()}
                          >
                            <span className="text-[11px] text-slate-400 tabular-nums truncate">
                              {patient.totalVisits || 1}{' '}
                              {patient.totalVisits === 1 ? 'visit' : 'visits'}
                              {(patient.activeTreatmentsCount || 0) > 0
                                ? ` · ${patient.activeTreatmentsCount} active`
                                : ''}
                            </span>
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                onClick={() =>
                                  onSelectPatientChart({
                                    customerId: patient.customerId,
                                    patientName: patient.name,
                                    patientPhone: patient.phone
                                  })
                                }
                                className="px-2.5 py-1 rounded-lg bg-teal-600 hover:bg-teal-700 text-white font-semibold text-[11px] transition cursor-pointer whitespace-nowrap"
                              >
                                Open Chart
                              </button>
                              <button
                                type="button"
                                onClick={() => handleOpenEdit(patient)}
                                title="Edit profile"
                                className="w-7 h-7 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-800 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/10 transition cursor-pointer"
                              >
                                <Edit2 className="w-3.5 h-3.5" />
                              </button>
                              <DentalActionMenu
                                ariaLabel={`Actions for ${patient.name}`}
                                items={buildPatientMenuItems(patient)}
                              />
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )
              ) : (
                <div className="bg-white dark:bg-[#1C1C22] rounded-2xl border border-slate-200/80 dark:border-white/10 overflow-hidden">
                  <div className="hidden @[560px]:block w-full overflow-x-auto scrollbar-none">
                    <table className="w-full text-left text-xs border-collapse">
                      <thead>
                        <tr className="bg-slate-50 dark:bg-[#121216] text-[11px] font-semibold text-slate-500 dark:text-slate-400 border-b border-slate-200/80 dark:border-white/10">
                          <th className="py-2.5 pl-3 pr-1 w-9">
                            <input
                              type="checkbox"
                              checked={isAllPatientsSelected}
                              ref={el => {
                                if (el) el.indeterminate = isSomePatientsSelected;
                              }}
                              onChange={toggleSelectAllPatients}
                              className={DENTAL_CHECKBOX_CLASS}
                              title={isAllPatientsSelected ? 'Deselect all' : 'Select all'}
                            />
                          </th>
                          <th className="py-2.5 px-2.5 @[960px]:px-3">Patient</th>
                          <th className="hidden @[780px]:table-cell py-2.5 px-2.5 @[960px]:px-3">
                            Phone
                          </th>
                          <th className="hidden @[660px]:table-cell py-2.5 px-2.5 @[960px]:px-3">Alerts</th>
                          <th className="hidden @[960px]:table-cell py-2.5 px-3">Summary</th>
                          <th className="py-2.5 px-2.5 text-right">Due</th>
                          <th className="py-2.5 pl-2 pr-3 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-white/10">
                        {pagedPatients.length === 0 ? (
                          <tr>
                            <td colSpan={7} className="py-8 text-center text-slate-400">
                              No matching patients found
                            </td>
                          </tr>
                        ) : (
                          pagedPatients.map(patient => {
                            const patientId = patient._id || patient.customerId;
                            const isSelected = selectedPatientIds.includes(patientId);
                            const isInspected =
                              inspectorMode !== null &&
                              (activeInspectedPatient?._id ||
                                activeInspectedPatient?.customerId) === patientId;
                            const formattedSummary = formatTeethSummary(patient.teethSummary);
                            const maskedPhone = formatPatientPhone(
                              patient.phone,
                              maskPatientPii
                            );

                            return (
                              <tr
                                key={patientId}
                                onClick={() => handleOpenPatientProfile(patient, 'overview')}
                                className={`transition cursor-pointer ${
                                  isInspected
                                    ? 'bg-teal-50/80 dark:bg-teal-950/30'
                                    : isSelected
                                    ? 'bg-teal-50/50 dark:bg-teal-950/20'
                                    : 'hover:bg-slate-50/70 dark:hover:bg-[#24242B]/50'
                                }`}
                              >
                                <td
                                  className="py-2.5 pl-3 pr-1 w-9"
                                  onClick={e => e.stopPropagation()}
                                >
                                  <input
                                    type="checkbox"
                                    checked={isSelected}
                                    onChange={() => toggleSelectPatient(patientId)}
                                    className={DENTAL_CHECKBOX_CLASS}
                                  />
                                </td>

                                <td className="py-2.5 px-2.5 @[960px]:px-3 min-w-0">
                                  <span className="font-semibold text-slate-900 dark:text-white hover:text-teal-600 dark:hover:text-teal-400 transition break-words leading-snug block">
                                    {patient.name}
                                  </span>
                                  <div className="text-[11px] text-slate-400 break-words leading-snug mt-0.5 tabular-nums">
                                    {patient.gender && (
                                      <span>
                                        {patient.gender.toLowerCase() === 'female' ? 'F' : 'M'}
                                      </span>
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
                                        · {patient.activeTreatmentsCount} active{' '}
                                        {patient.activeTreatmentsCount === 1 ? 'plan' : 'plans'}
                                      </span>
                                    )}
                                  </div>
                                  <div className="@[780px]:hidden text-[11px] text-slate-400 break-words tabular-nums mt-0.5">
                                    {maskedPhone}
                                  </div>
                                  {patient.medicalAlerts && patient.medicalAlerts.length > 0 && (
                                    <div className="@[660px]:hidden text-[11px] text-rose-600 dark:text-rose-400 font-medium break-words leading-snug mt-0.5">
                                      {patient.medicalAlerts.map(cleanAlertLabel).join(', ')}
                                    </div>
                                  )}
                                  {formattedSummary && (
                                    <div className="@[960px]:hidden text-[11px] text-slate-400 break-words leading-snug mt-0.5">
                                      {formattedSummary}
                                    </div>
                                  )}
                                </td>

                                <td className="hidden @[780px]:table-cell py-2.5 px-2.5 @[960px]:px-3 text-slate-600 dark:text-slate-300 text-xs tabular-nums">
                                  {maskedPhone}
                                </td>

                                <td className="hidden @[660px]:table-cell py-2.5 px-2.5 @[960px]:px-3">
                                  {patient.medicalAlerts && patient.medicalAlerts.length > 0 ? (
                                    <div className="flex flex-wrap items-center gap-1.5">
                                      {patient.medicalAlerts.map(alert => {
                                        const isPenicillin = alert
                                          .toLowerCase()
                                          .includes('penicillin');
                                        const isDiabetic = alert
                                          .toLowerCase()
                                          .includes('diabetic');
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
                                            {isPenicillin && (
                                              <AlertTriangle className="w-3 h-3 shrink-0" />
                                            )}
                                            <span>{label}</span>
                                          </span>
                                        );
                                      })}
                                    </div>
                                  ) : (
                                    <span className="text-slate-300 dark:text-slate-600 select-none">
                                      -
                                    </span>
                                  )}
                                </td>

                                <td className="hidden @[960px]:table-cell py-2.5 px-3 text-[11px] text-slate-600 dark:text-slate-300">
                                  {formattedSummary ? (
                                    <span className="break-words leading-snug block" title={patient.teethSummary}>
                                      {formattedSummary}
                                    </span>
                                  ) : (
                                    <span className="text-slate-300 dark:text-slate-600 select-none">
                                      -
                                    </span>
                                  )}
                                </td>

                                <td className="py-2.5 px-2.5 text-right text-xs tabular-nums">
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

                                <td
                                  className="py-2.5 pl-2 pr-3 text-right"
                                  onClick={e => e.stopPropagation()}
                                >
                                  <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                                    <button
                                      type="button"
                                      onClick={() =>
                                        onSelectPatientChart({
                                          customerId: patient.customerId,
                                          patientName: patient.name,
                                          patientPhone: patient.phone
                                        })
                                      }
                                      className="px-2.5 py-1 rounded-lg bg-teal-600 hover:bg-teal-700 text-white font-semibold text-[11px] transition cursor-pointer"
                                      title="Open Chart"
                                    >
                                      Open Chart
                                    </button>
                                    <DentalActionMenu
                                      ariaLabel={`Actions for ${patient.name}`}
                                      items={buildPatientMenuItems(patient)}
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

                  {/* Mobile View */}
                  <div className="block @[560px]:hidden divide-y divide-slate-100 dark:divide-white/10">
                    {pagedPatients.length === 0 ? (
                      <div className="p-8 text-center text-xs text-slate-400">
                        No matching patients found
                      </div>
                    ) : (
                      pagedPatients.map(patient => {
                        const patientId = patient._id || patient.customerId;
                        const isSelected = selectedPatientIds.includes(patientId);
                        const formattedSummary = formatTeethSummary(patient.teethSummary);

                        return (
                          <div
                            key={patientId}
                            onClick={() => handleOpenPatientProfile(patient, 'overview')}
                            className={`p-3.5 space-y-2.5 transition cursor-pointer ${
                              isSelected
                                ? 'bg-teal-50/60 dark:bg-teal-950/20'
                                : 'hover:bg-slate-50/50 dark:hover:bg-[#24242B]/40'
                            }`}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="flex items-start gap-2.5 min-w-0">
                                <div
                                  onClick={e => e.stopPropagation()}
                                  className="pt-0.5 shrink-0"
                                >
                                  <input
                                    type="checkbox"
                                    checked={isSelected}
                                    onChange={() => toggleSelectPatient(patientId)}
                                    className={DENTAL_CHECKBOX_CLASS}
                                  />
                                </div>
                                <div className="min-w-0">
                                  <div className="font-bold text-sm text-slate-900 dark:text-white truncate">
                                    {patient.name}
                                  </div>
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
                                  <span className="text-emerald-600 dark:text-emerald-400">
                                    Cleared
                                  </span>
                                )}
                              </div>
                            </div>

                            {((patient.medicalAlerts && patient.medicalAlerts.length > 0) ||
                              formattedSummary) && (
                              <div className="flex flex-wrap items-center gap-2 pt-0.5 text-[11px]">
                                {patient.medicalAlerts?.map(alert => (
                                  <span
                                    key={alert}
                                    className="font-semibold text-rose-600 dark:text-rose-400"
                                  >
                                    {cleanAlertLabel(alert)}
                                  </span>
                                ))}
                                {formattedSummary && (
                                  <span className="text-slate-600 dark:text-slate-300 truncate max-w-full">
                                    {formattedSummary}
                                  </span>
                                )}
                              </div>
                            )}

                            <div
                              className="flex items-center justify-between gap-2 pt-1"
                              onClick={e => e.stopPropagation()}
                            >
                              <button
                                type="button"
                                onClick={() =>
                                  onSelectPatientChart({
                                    customerId: patient.customerId,
                                    patientName: patient.name,
                                    patientPhone: patient.phone
                                  })
                                }
                                className="flex-1 py-1.5 px-3 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-semibold text-xs flex items-center justify-center gap-1.5 cursor-pointer transition"
                              >
                                <Activity className="w-3.5 h-3.5" />
                                <span>Open Chart</span>
                              </button>
                              <DentalActionMenu
                                ariaLabel={`Actions for ${patient.name}`}
                                items={buildPatientMenuItems(patient)}
                              />
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Right Split Inspector (View / Add / Edit Patient) */}
          <DentalSplitInspector
            isOpen={inspectorMode !== null && Boolean(inspectorConfig)}
            onClose={() => {
              if (lightboxMedia || isDeleteModalOpen) return;
              setInspectorMode(null);
              setInspectedPatient(null);
            }}
            title={inspectorConfig?.title || ''}
            subtitle={inspectorConfig?.subtitle}
            headerActions={inspectorConfig?.headerActions}
            footer={inspectorConfig?.footer}
            flushBody={inspectorMode !== 'view'}
            heightClassName="max-h-full"
            panelKey={inspectorConfig?.panelKey}
          >
            {inspectorConfig?.content}
          </DentalSplitInspector>
        </div>

        {/* Fullscreen Scan Lightbox Preview */}
        <AnimatePresence>
          {lightboxMedia && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 z-[110] bg-black/45 flex items-center justify-center p-4"
              onClick={() => setLightboxMedia(null)}
            >
              <motion.div
                role="dialog"
                aria-modal="true"
                aria-label="Clinical Scan Preview"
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
                      aria-label="Close scan preview"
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
            </motion.div>
          )}
        </AnimatePresence>

        {/* Granular Patient Deletion Modal */}
        <AnimatePresence>
          {isDeleteModalOpen && patientsToDelete.length > 0 && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/[0.08]"
              onClick={() => !isSubmittingDelete && setIsDeleteModalOpen(false)}
            >
              <motion.div
                role="dialog"
                aria-modal="true"
                aria-label="Delete Patient Confirmation"
                initial={{ opacity: 0, scale: 0.96, y: 12 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.96, y: 12 }}
                transition={SHEET_SPRING}
                onClick={e => e.stopPropagation()}
                className="bg-white/95 dark:bg-[#1C1C22]/95 backdrop-blur-2xl rounded-2xl max-w-lg w-full max-h-[90vh] sm:max-h-[85vh] flex flex-col border border-slate-200 dark:border-white/10 shadow-2xl overflow-hidden"
              >
                <div className="p-4 sm:p-5 shrink-0 flex items-center justify-between">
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
                    aria-label="Close modal"
                    className="text-slate-400 hover:text-slate-600 dark:hover:text-white p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-white/5 transition cursor-pointer shrink-0 ml-2"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="px-4 sm:px-5 pb-4 overflow-y-auto space-y-3.5 flex-1">
                  {formError && (
                    <div className="p-2.5 rounded-xl bg-rose-500/10 text-rose-600 dark:text-rose-300 text-xs font-medium">
                      {formError}
                    </div>
                  )}

                  <div className="p-3 rounded-xl bg-slate-50 dark:bg-[#24242B] text-xs space-y-1">
                    <div className="flex items-center justify-between font-semibold text-slate-800 dark:text-slate-200">
                      <span>Target</span>
                      <span className="text-slate-500 dark:text-slate-400 tabular-nums">
                        {patientsToDelete.length === 1
                          ? `${formatPatientPhone(patientsToDelete[0].phone, maskPatientPii)} · Due ₹${patientsToDelete[0].pendingDue.toLocaleString('en-IN')}`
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
                    <DentalSelect
                      value={deletePreset}
                      onChange={val => handlePresetChange(val as DeletePreset)}
                      searchable={false}
                      ariaLabel="Deletion scope preset"
                      triggerClassName="w-full bg-white dark:bg-[#24242B] font-medium"
                      options={[
                        {
                          value: 'profile_only',
                          label: 'Directory Profile Only (Retain Billing, Charting & Appointments)'
                        },
                        {
                          value: 'profile_and_clinical',
                          label: 'Profile + Clinical Data (Conditions, Odontogram & Rx)'
                        },
                        {
                          value: 'profile_and_financial',
                          label: 'Profile + Financial Data (Invoices, Receipts & Dues)'
                        },
                        {
                          value: 'full_wipeout',
                          label: 'Full Wipeout (Permanently Delete All Linked Records)'
                        },
                        {
                          value: 'custom',
                          label: 'Custom Selection (Manual Checkboxes)'
                        }
                      ]}
                    />
                  </div>

                  <div className="space-y-2 pt-0.5">
                    <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block">
                      Select Patient-Related Information to Delete
                    </label>

                    <div className="p-2.5 rounded-xl bg-slate-50/90 dark:bg-[#24242B]/80 flex items-start gap-3">
                      <input
                        type="checkbox"
                        checked={true}
                        disabled={true}
                        className={`${DENTAL_CHECKBOX_CLASS} mt-0.5 opacity-60 cursor-not-allowed`}
                      />
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                          <Users className="w-3.5 h-3.5 text-teal-600 shrink-0" />
                          <span>Patient Profile & Directory Listing (Required)</span>
                        </div>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                          Removes contact from active patient directory and search index
                        </p>
                      </div>
                    </div>

                    {[
                      {
                        key: 'deleteBilling' as const,
                        icon: Receipt,
                        title: 'Billing, Invoices & Ledger',
                        desc: 'Permanently deletes invoices, outstanding dues, and payment records'
                      },
                      {
                        key: 'deleteConditions' as const,
                        icon: Activity,
                        title: 'Medical Conditions & Odontogram',
                        desc: 'Clears charted FDI tooth pathology, restorations, and active alerts'
                      },
                      {
                        key: 'deleteAppointments' as const,
                        icon: Calendar,
                        title: 'Appointments & Clinic Visits',
                        desc: 'Cancels upcoming slots and purges past consultation history'
                      },
                      {
                        key: 'deletePrescriptions' as const,
                        icon: Pill,
                        title: 'Dental Prescriptions (Rx)',
                        desc: 'Purges digital prescription slips and printable archives'
                      },
                      {
                        key: 'deleteLabOrders' as const,
                        icon: Truck,
                        title: 'Dental Lab & Prosthetics Orders',
                        desc: 'Removes custom crown, aligner, and bridge records from tracker'
                      }
                    ].map(opt => {
                      const Icon = opt.icon;
                      const active = deleteOptions[opt.key];
                      return (
                        <div
                          key={opt.key}
                          onClick={() => handleToggleOption(opt.key)}
                          className={`p-2.5 rounded-xl transition cursor-pointer flex items-start gap-3 ${
                            active
                              ? 'bg-rose-500/12 ring-1 ring-rose-500/35'
                              : 'bg-slate-50/60 dark:bg-white/[0.03] hover:bg-slate-100/80 dark:hover:bg-white/[0.06]'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={active}
                            onChange={() => {}}
                            className={`${DENTAL_CHECKBOX_CLASS} mt-0.5`}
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

                  <div className="p-3 rounded-xl bg-amber-500/10 text-xs text-amber-800 dark:text-amber-300 flex items-start gap-2">
                    <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                    <div className="text-[11px] leading-relaxed">
                      {deleteOptions.deleteBilling ||
                      deleteOptions.deleteConditions ||
                      deleteOptions.deleteAppointments ||
                      deleteOptions.deletePrescriptions ||
                      deleteOptions.deleteLabOrders
                        ? 'Selected clinical or billing records will be permanently erased'
                        : 'Directory archiving selected. Ledgers, visits, and prescriptions remain preserved'}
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
            </motion.div>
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
