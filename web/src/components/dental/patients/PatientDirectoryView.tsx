'use client';

import React, { useState, useMemo } from 'react';
import { DentalPatientEMR } from '@/types/dental';
import { apiClient } from '@/lib/api';
import {
  Users,
  Search,
  AlertTriangle,
  FileText,
  Calendar,
  Phone,
  ArrowRight,
  ShieldAlert,
  Activity,
  HeartPulse,
  Plus,
  RefreshCw,
  ExternalLink,
  MessageCircle,
  Eye,
  CheckCircle2,
  Stethoscope,
  Edit2,
  Trash2,
  Receipt,
  Pill,
  Truck,
  ChevronDown,
  X
} from 'lucide-react';

interface PatientDirectoryViewProps {
  patients: DentalPatientEMR[];
  loading?: boolean;
  onRefresh?: () => void;
  onSelectPatientChart: (patient: { customerId: string; patientName: string; patientPhone: string }) => void;
  onNewPrescription: (patient: DentalPatientEMR) => void;
  onBookAppointment: (patient: DentalPatientEMR) => void;
  onOpenWhatsApp: (patient: DentalPatientEMR) => void;
}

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
  loading = false,
  onRefresh,
  onSelectPatientChart,
  onNewPrescription,
  onBookAppointment,
  onOpenWhatsApp
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedFilter, setSelectedFilter] = useState<'all' | 'allergies' | 'active_treatment' | 'dues'>('all');
  const [selectedPatientModal, setSelectedPatientModal] = useState<DentalPatientEMR | null>(null);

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
      setIsAddPatientOpen(false);
      setNewPatient({
        name: '',
        phone: '+91 ',
        age: '',
        gender: 'female',
        medicalAlerts: [],
        notes: ''
      });
      onRefresh?.();
    } catch (err: any) {
      alert(`Could not save patient: ${err.message}`);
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
      setEditingPatient(null);
      onRefresh?.();
    } catch (err: any) {
      alert(`Could not update patient: ${err.message}`);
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

  // Filtered patients
  const filteredPatients = useMemo(() => {
    return patients.filter(p => {
      const matchSearch =
        p.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        p.phone.includes(searchQuery) ||
        p.teethSummary.toLowerCase().includes(searchQuery.toLowerCase());

      if (!matchSearch) return false;

      if (selectedFilter === 'allergies') {
        return p.medicalAlerts.some(a => a.toLowerCase().includes('allergy') || a.toLowerCase().includes('sensitive'));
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

  const isAllPatientsSelected = filteredPatients.length > 0 && filteredPatients.every(p => selectedPatientIds.includes(p._id || p.customerId));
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
    const selected = filteredPatients.filter(p => selectedPatientIds.includes(p._id || p.customerId));
    if (selected.length === 0) return;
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
      if (selectedPatientModal && ids.includes(selectedPatientModal._id || selectedPatientModal.customerId)) {
        setSelectedPatientModal(null);
      }
      if (editingPatient && ids.includes(editingPatient._id || editingPatient.customerId)) {
        setEditingPatient(null);
      }
      setIsDeleteModalOpen(false);
      setPatientsToDelete([]);
      onRefresh?.();
    } catch (err: any) {
      alert(`Could not delete patient data: ${err.message || 'Error'}`);
    } finally {
      setIsSubmittingDelete(false);
    }
  };

  // Aggregate stats
  const stats = useMemo(() => {
    const total = patients.length;
    const withAllergies = patients.filter(p =>
      p.medicalAlerts.some(a => a.toLowerCase().includes('penicillin') || a.toLowerCase().includes('allergy'))
    ).length;
    const totalDues = patients.reduce((sum, p) => sum + (p.pendingDue || 0), 0);
    const activeTreatments = patients.reduce((sum, p) => sum + (p.activeTreatmentsCount || 0), 0);
    return { total, withAllergies, totalDues, activeTreatments };
  }, [patients]);

  return (
    <div className="space-y-3.5">
      {/* ── TOOLBAR: FILTERS, SEARCH & ACTIONS (Minimal, no duplicate headers) ── */}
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
                  ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900 shadow-2xs'
                  : 'bg-white dark:bg-[#0f172a] text-slate-600 dark:text-slate-400 border border-slate-200/80 dark:border-slate-800 hover:border-slate-300'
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
              className="p-1.5 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#0f172a] text-slate-500 hover:text-slate-900 dark:hover:text-slate-200 transition cursor-pointer"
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
              placeholder="Search patients..."
              className="pl-8 pr-3 py-1.5 text-xs bg-white dark:bg-[#0f172a] border border-slate-200/80 dark:border-slate-800 rounded-xl focus:outline-none focus:border-teal-500 w-full sm:w-56 text-slate-800 dark:text-slate-200"
            />
          </div>

          <button
            type="button"
            onClick={() => setIsAddPatientOpen(true)}
            className="px-3 py-1.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-bold text-xs flex items-center gap-1.5 shadow-2xs transition cursor-pointer shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Patient</span>
          </button>
        </div>
      </div>

      {/* ── 4 KPI CARDS (Minimal, numbers-first) ── */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="p-3.5 rounded-2xl bg-white dark:bg-[#0f172a] border border-slate-200/80 dark:border-slate-800 shadow-2xs">
          <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">Total Patients</div>
          <div className="text-xl font-black text-slate-900 dark:text-white mt-0.5">
            {stats.total}
          </div>
        </div>

        <div className="p-3.5 rounded-2xl bg-white dark:bg-[#0f172a] border border-slate-200/80 dark:border-slate-800 shadow-2xs">
          <div className="text-[11px] font-semibold text-rose-500 flex items-center gap-1">
            <ShieldAlert className="w-3.5 h-3.5" />
            <span>Medical Alerts</span>
          </div>
          <div className="text-xl font-black text-rose-600 dark:text-rose-400 mt-0.5">
            {stats.withAllergies}
          </div>
        </div>

        <div className="p-3.5 rounded-2xl bg-white dark:bg-[#0f172a] border border-slate-200/80 dark:border-slate-800 shadow-2xs">
          <div className="text-[11px] font-semibold text-teal-600 dark:text-teal-400 flex items-center gap-1">
            <Activity className="w-3.5 h-3.5" />
            <span>Active RCTs</span>
          </div>
          <div className="text-xl font-black text-teal-600 dark:text-teal-400 mt-0.5">
            {stats.activeTreatments}
          </div>
        </div>

        <div className="p-3.5 rounded-2xl bg-white dark:bg-[#0f172a] border border-slate-200/80 dark:border-slate-800 shadow-2xs">
          <div className="text-[11px] font-semibold text-amber-600 dark:text-amber-400">Pending Dues</div>
          <div className="text-xl font-black text-amber-600 dark:text-amber-400 mt-0.5 font-mono">
            ₹{stats.totalDues.toLocaleString('en-IN')}
          </div>
        </div>
      </div>

      {/* Batch Selection Action Bar */}
      {selectedPatientIds.length > 0 && (
        <div className="p-3 bg-slate-900 dark:bg-slate-800 text-white rounded-2xl shadow-lg border border-slate-800 dark:border-slate-700 flex flex-wrap items-center justify-between gap-3 animate-in fade-in slide-in-from-top-1">
          <div className="flex items-center gap-3">
            <span className="px-2.5 py-1 rounded-lg bg-teal-500/20 text-teal-300 font-bold text-xs">
              {selectedPatientIds.length} Selected
            </span>
            <span className="text-xs text-slate-300 hidden sm:inline">
              {selectedPatientIds.length} of {filteredPatients.length} visible patients selected
            </span>
            <button
              type="button"
              onClick={toggleSelectAllPatients}
              className="text-xs font-bold text-teal-400 hover:text-teal-300 underline cursor-pointer"
            >
              {isAllPatientsSelected ? 'Deselect All' : `Select All (${filteredPatients.length})`}
            </button>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setSelectedPatientIds([])}
              className="px-3 py-1.5 rounded-xl border border-slate-700 hover:bg-slate-800 text-xs text-slate-300 font-medium transition cursor-pointer"
            >
              Clear Selection
            </button>
            <button
              type="button"
              onClick={handleOpenDeleteBatch}
              className="px-4 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold transition shadow-xs flex items-center gap-1.5 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Delete Selected ({selectedPatientIds.length})</span>
            </button>
          </div>
        </div>
      )}

      {/* ── PATIENTS LISTING (Zero horizontal scroll, 100% viewport fit) ── */}
      <div className="bg-white dark:bg-[#0f172a] rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-2xs overflow-hidden">
        {/* Desktop Fixed Table (Strictly 100% width, no horizontal scroll) */}
        <div className="hidden md:block w-full overflow-hidden">
          <table className="w-full table-fixed text-left text-xs border-collapse">
            <colgroup>
              <col className="w-[4%]" />
              <col className="w-[20%]" />
              <col className="w-[13%]" />
              <col className="w-[19%]" />
              <col className="w-[17%]" />
              <col className="w-[9%]" />
              <col className="w-[18%]" />
            </colgroup>
            <thead>
              <tr className="bg-slate-50 dark:bg-slate-900/80 text-[11px] font-semibold text-slate-500 dark:text-slate-400 border-b border-slate-200/80 dark:border-slate-800">
                <th className="py-2.5 pl-3 pr-1 w-8">
                  <input
                    type="checkbox"
                    checked={isAllPatientsSelected}
                    ref={el => {
                      if (el) el.indeterminate = isSomePatientsSelected;
                    }}
                    onChange={toggleSelectAllPatients}
                    className="w-4 h-4 rounded border-slate-300 dark:border-slate-600 text-teal-600 focus:ring-teal-500 cursor-pointer"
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
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {filteredPatients.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-slate-400">
                    No matching patients found.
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
                          ? 'bg-teal-50/60 dark:bg-teal-950/30'
                          : 'hover:bg-slate-50/70 dark:hover:bg-slate-900/40'
                      }`}
                    >
                      {/* Checkbox */}
                      <td className="py-2.5 pl-3 pr-1 w-8" onClick={e => e.stopPropagation()}>
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => toggleSelectPatient(patientId)}
                          className="w-4 h-4 rounded border-slate-300 dark:border-slate-600 text-teal-600 focus:ring-teal-500 cursor-pointer"
                        />
                      </td>

                      {/* Patient Name */}
                      <td className="py-2.5 px-3 truncate">
                      <button
                        type="button"
                        onClick={() => setSelectedPatientModal(patient)}
                        className="font-bold text-slate-900 dark:text-white hover:text-teal-600 transition text-left cursor-pointer truncate max-w-full block"
                      >
                        {patient.name}
                      </button>
                      <div className="text-[11px] text-slate-400 truncate mt-0.5">
                        {patient.gender && <span>{patient.gender.toLowerCase() === 'female' ? 'F' : 'M'}</span>}
                        {patient.gender && patient.age && <span> • </span>}
                        {patient.age && <span>{patient.age}y</span>}
                        <span> • {patient.totalVisits || 1} {patient.totalVisits === 1 ? 'visit' : 'visits'}</span>
                      </div>
                    </td>

                    {/* Phone */}
                    <td className="py-2.5 px-3 font-mono text-slate-600 dark:text-slate-300 text-xs truncate">
                      {patient.phone}
                    </td>

                    {/* Alerts */}
                    <td className="py-2.5 px-3">
                      {patient.medicalAlerts && patient.medicalAlerts.length > 0 ? (
                        <div className="flex flex-wrap items-center gap-1">
                          {patient.medicalAlerts.map(alert => {
                            const isPenicillin = alert.toLowerCase().includes('penicillin');
                            const isDiabetic = alert.toLowerCase().includes('diabetic');
                            const label = cleanAlertLabel(alert);
                            return (
                              <span
                                key={alert}
                                className={`px-1.5 py-0.5 rounded text-[10.5px] font-semibold whitespace-nowrap inline-flex items-center gap-1 shrink-0 ${
                                  isPenicillin
                                    ? 'bg-rose-50 text-rose-700 border border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-900'
                                    : isDiabetic
                                    ? 'bg-amber-50 text-amber-700 border border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-900'
                                    : 'bg-purple-50 text-purple-700 border border-purple-200 dark:bg-purple-950/60 dark:text-purple-300 dark:border-purple-900'
                                }`}
                                title={alert}
                              >
                                {isPenicillin && <AlertTriangle className="w-2.5 h-2.5 shrink-0" />}
                                <span>{label}</span>
                              </span>
                            );
                          })}
                        </div>
                      ) : (
                        <span className="text-slate-300 dark:text-slate-600 select-none">—</span>
                      )}
                    </td>

                    {/* Teeth Summary */}
                    <td className="py-2.5 px-3 truncate text-[11px] text-slate-600 dark:text-slate-300 font-mono">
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
                        <span className="text-slate-300 dark:text-slate-600 select-none">—</span>
                      )}
                    </td>

                    {/* Balance Due */}
                    <td className="py-2.5 px-3 text-right font-mono text-xs truncate">
                      {patient.pendingDue > 0 ? (
                        <span className="font-bold text-amber-600 dark:text-amber-400">
                          ₹{patient.pendingDue.toLocaleString('en-IN')}
                        </span>
                      ) : (
                        <span className="text-emerald-600 dark:text-emerald-400 font-medium">
                          Cleared
                        </span>
                      )}
                    </td>

                    {/* Actions */}
                    <td className="py-2.5 px-2.5 text-right">
                      <div className="flex items-center justify-end gap-1">
                        <button
                          type="button"
                          onClick={() =>
                            onSelectPatientChart({
                              customerId: patient.customerId,
                              patientName: patient.name,
                              patientPhone: patient.phone
                            })
                          }
                          className="px-2 py-0.5 rounded-md bg-teal-50 hover:bg-teal-100 dark:bg-teal-950/60 dark:hover:bg-teal-900 text-teal-700 dark:text-teal-300 font-semibold text-[11px] border border-teal-200/80 dark:border-teal-800 transition cursor-pointer"
                          title="Open Chart"
                        >
                          Chart
                        </button>

                        <button
                          type="button"
                          onClick={() => onNewPrescription(patient)}
                          className="px-1.5 py-0.5 rounded-md bg-blue-50 hover:bg-blue-100 dark:bg-blue-950/60 dark:hover:bg-blue-900 text-blue-700 dark:text-blue-300 font-semibold text-[11px] border border-blue-200/80 dark:border-blue-800 transition cursor-pointer"
                          title="Write Prescription"
                        >
                          Rx
                        </button>

                        <button
                          type="button"
                          onClick={() => onBookAppointment(patient)}
                          className="px-2 py-0.5 rounded-md bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 font-semibold text-[11px] transition cursor-pointer"
                          title="Book Appointment"
                        >
                          Book
                        </button>

                        <button
                          type="button"
                          onClick={() => handleOpenEdit(patient)}
                          className="p-1 rounded-md hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 hover:text-teal-600 dark:hover:text-teal-400 transition cursor-pointer"
                          title="Edit Patient"
                        >
                          <Edit2 className="w-3 h-3" />
                        </button>

                        <button
                          type="button"
                          onClick={() => handleOpenDeleteSingle(patient)}
                          className="p-1 rounded-md hover:bg-rose-50 dark:hover:bg-rose-950/40 text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 transition cursor-pointer"
                          title="Delete Patient"
                        >
                          <Trash2 className="w-3 h-3" />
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

        {/* Mobile View: Single Compact Card Blocks (Zero Horizontal Scroll) */}
        <div className="block md:hidden divide-y divide-slate-100 dark:divide-slate-800">
          {filteredPatients.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-400">No matching patients found.</div>
          ) : (
            filteredPatients.map(patient => {
              const patientId = patient._id || patient.customerId;
              const isSelected = selectedPatientIds.includes(patientId);
              return (
                <div
                  key={patientId}
                  className={`p-3.5 space-y-2 transition ${
                    isSelected ? 'bg-teal-50/60 dark:bg-teal-950/30' : 'hover:bg-slate-50/50 dark:hover:bg-slate-900/30'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-start gap-2.5 min-w-0">
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={() => toggleSelectPatient(patientId)}
                        className="w-4 h-4 mt-0.5 rounded border-slate-300 dark:border-slate-600 text-teal-600 focus:ring-teal-500 cursor-pointer shrink-0"
                      />
                      <div className="min-w-0">
                        <button
                          type="button"
                          onClick={() => setSelectedPatientModal(patient)}
                          className="font-bold text-sm text-slate-900 dark:text-white hover:text-teal-600 transition text-left cursor-pointer truncate max-w-full block"
                        >
                          {patient.name}
                        </button>
                        <div className="text-xs text-slate-400 mt-0.5 font-mono">
                          {patient.phone}
                          {(patient.gender || patient.age) && (
                            <span> • {patient.gender ? patient.gender.toUpperCase().charAt(0) : ''}{patient.age ? `${patient.age}y` : ''}</span>
                          )}
                        </div>
                      </div>
                    </div>
                  <div className="shrink-0">
                    {patient.pendingDue > 0 ? (
                      <span className="font-mono font-bold text-xs text-amber-600 dark:text-amber-400 px-2 py-0.5 rounded-lg bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800">
                        ₹{patient.pendingDue.toLocaleString('en-IN')}
                      </span>
                    ) : (
                      <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 px-2 py-0.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800">
                        Cleared
                      </span>
                    )}
                  </div>
                </div>

                {/* Alerts & Pathology summary */}
                {((patient.medicalAlerts && patient.medicalAlerts.length > 0) ||
                  (patient.teethSummary &&
                    patient.teethSummary !== 'No charted pathology' &&
                    patient.teethSummary !== 'No charted teeth' &&
                    patient.teethSummary.trim().length > 0)) && (
                  <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                    {patient.medicalAlerts?.map(alert => (
                      <span
                        key={alert}
                        className="px-2 py-0.5 rounded-md text-[10px] font-semibold bg-rose-50 text-rose-700 border border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-900"
                      >
                        {cleanAlertLabel(alert)}
                      </span>
                    ))}
                    {patient.teethSummary &&
                      patient.teethSummary !== 'No charted pathology' &&
                      patient.teethSummary !== 'No charted teeth' &&
                      patient.teethSummary.trim().length > 0 && (
                        <span className="text-[11px] font-mono text-slate-600 dark:text-slate-300 truncate max-w-full">
                          {patient.teethSummary
                            .replace(/RCT_ACTIVE/g, 'RCT')
                            .replace(/CROWN/g, 'Crown')
                            .replace(/MISSING/g, 'Missing')}
                        </span>
                      )}
                  </div>
                )}

                {/* Actions Bar */}
                <div className="flex items-center gap-1.5 pt-1">
                  <button
                    type="button"
                    onClick={() =>
                      onSelectPatientChart({
                        customerId: patient.customerId,
                        patientName: patient.name,
                        patientPhone: patient.phone
                      })
                    }
                    className="flex-1 py-1.5 rounded-lg bg-teal-50 hover:bg-teal-100 dark:bg-teal-950/60 text-teal-700 dark:text-teal-300 font-semibold text-xs border border-teal-200/80 dark:border-teal-800 flex items-center justify-center gap-1 transition cursor-pointer"
                  >
                    <Activity className="w-3.5 h-3.5" />
                    <span>Chart</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onNewPrescription(patient)}
                    className="flex-1 py-1.5 rounded-lg bg-blue-50 hover:bg-blue-100 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 font-semibold text-xs border border-blue-200/80 dark:border-blue-800 flex items-center justify-center gap-1 transition cursor-pointer"
                  >
                    <FileText className="w-3.5 h-3.5" />
                    <span>Rx</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onBookAppointment(patient)}
                    className="flex-1 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-semibold text-xs flex items-center justify-center gap-1 transition cursor-pointer"
                  >
                    <Calendar className="w-3.5 h-3.5" />
                    <span>Book</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleOpenEdit(patient)}
                    className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-teal-600 transition cursor-pointer"
                    title="Edit Patient"
                  >
                    <Edit2 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleOpenDeleteSingle(patient)}
                    className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-400 hover:text-rose-600 transition cursor-pointer"
                    title="Delete Patient"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenWhatsApp(patient)}
                    className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-emerald-600 transition cursor-pointer"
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

      {/* ── PATIENT DETAIL MODAL ── */}
      {selectedPatientModal && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-[#0f172a] rounded-2xl border border-slate-200 dark:border-slate-800 max-w-lg w-full p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-teal-50 dark:bg-teal-950/60 text-teal-600 border border-teal-200 dark:border-teal-800">
                  <Stethoscope className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-sm text-slate-900 dark:text-white">
                    {selectedPatientModal.name}
                  </h3>
                  <p className="text-xs text-slate-400 font-mono">
                    {selectedPatientModal.phone} • {selectedPatientModal.gender?.toUpperCase() || 'PATIENT'} •{' '}
                    {selectedPatientModal.age ? `${selectedPatientModal.age} yrs` : 'Age N/A'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedPatientModal(null)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-1 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Medical Alerts Banner */}
            {selectedPatientModal.medicalAlerts.length > 0 && (
              <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 space-y-1">
                <div className="text-[11px] font-bold text-rose-800 dark:text-rose-300 flex items-center gap-1.5">
                  <ShieldAlert className="w-4 h-4 text-rose-600" />
                  <span>Clinical Contraindication & Medical Alerts</span>
                </div>
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {selectedPatientModal.medicalAlerts.map(alert => (
                    <span
                      key={alert}
                      className="px-2 py-0.5 rounded-md text-[10.5px] font-bold bg-white dark:bg-slate-900 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800 flex items-center gap-1"
                    >
                      <AlertTriangle className="w-2.5 h-2.5 text-rose-500" />
                      <span>{alert}</span>
                    </span>
                  ))}
                </div>
              </div>
            )}

            {/* Clinical Overview Grid */}
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200/80 dark:border-slate-800 space-y-1">
                <div className="text-slate-400 text-[10.5px] font-semibold uppercase">Total Invoiced</div>
                <div className="text-base font-mono font-bold text-slate-900 dark:text-white">
                  ₹{selectedPatientModal.totalBilled.toLocaleString('en-IN')}
                </div>
              </div>

              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200/80 dark:border-slate-800 space-y-1">
                <div className="text-slate-400 text-[10.5px] font-semibold uppercase">Pending Due</div>
                <div className="text-base font-mono font-bold text-amber-600 dark:text-amber-400">
                  ₹{selectedPatientModal.pendingDue.toLocaleString('en-IN')}
                </div>
              </div>
            </div>

            {/* Charted Pathology */}
            <div className="space-y-1.5">
              <div className="text-[11px] font-bold text-slate-700 dark:text-slate-300">
                Charted Tooth Pathology & Interventions
              </div>
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200/80 dark:border-slate-800 font-mono text-xs text-slate-700 dark:text-slate-300">
                {selectedPatientModal.teethSummary || 'No active pathology recorded in chart.'}
              </div>
            </div>

            {/* Action Buttons */}
            <div className="flex items-center justify-between pt-3 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={() => handleOpenDeleteSingle(selectedPatientModal)}
                className="px-3 py-1.5 rounded-xl border border-rose-200 dark:border-rose-900 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 font-semibold text-xs cursor-pointer flex items-center gap-1.5 transition"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Delete</span>
              </button>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleOpenEdit(selectedPatientModal)}
                  className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 font-semibold text-xs cursor-pointer flex items-center gap-1.5 transition"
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
                  className="px-3.5 py-1.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-bold text-xs shadow-xs cursor-pointer flex items-center gap-1.5"
                >
                  <span>Open Chart</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── ADD NEW PATIENT MODAL (Syncs to MongoDB Customer, WhatsApp Chats, Segments & Automation) ── */}
      {isAddPatientOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in">
          <div className="bg-white dark:bg-[#0f172a] rounded-3xl border border-slate-200 dark:border-slate-800 max-w-lg w-full p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-teal-600 text-white flex items-center justify-center shadow-xs">
                  <Users className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-extrabold text-sm text-slate-900 dark:text-white">
                    Register New Dental Patient
                  </h3>
                  <p className="text-[11px] text-teal-600 dark:text-teal-400 font-medium">
                    Auto-syncs to WhatsApp Line, Broadcast Segments & Bots
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsAddPatientOpen(false)}
                className="text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 p-1 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSavePatient} className="space-y-3.5 text-xs">
              {/* Name & Phone */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="font-bold text-slate-700 dark:text-slate-300">
                    Patient Full Name <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Priya Nair"
                    value={newPatient.name}
                    onChange={e => setNewPatient({ ...newPatient, name: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-white focus:outline-none focus:border-teal-500"
                  />
                </div>

                <div className="space-y-1">
                  <label className="font-bold text-slate-700 dark:text-slate-300">
                    WhatsApp Phone <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="+91 98765 43210"
                    value={newPatient.phone}
                    onChange={e => setNewPatient({ ...newPatient, phone: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-white font-mono focus:outline-none focus:border-teal-500"
                  />
                </div>
              </div>

              {/* Age & Gender */}
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="font-bold text-slate-700 dark:text-slate-300">Age</label>
                  <input
                    type="number"
                    min="1"
                    max="120"
                    placeholder="e.g. 29"
                    value={newPatient.age}
                    onChange={e => setNewPatient({ ...newPatient, age: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-white font-mono focus:outline-none focus:border-teal-500"
                  />
                </div>

                <div className="space-y-1">
                  <label className="font-bold text-slate-700 dark:text-slate-300">Gender</label>
                  <select
                    value={newPatient.gender}
                    onChange={e => setNewPatient({ ...newPatient, gender: e.target.value as any })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-white focus:outline-none focus:border-teal-500"
                  >
                    <option value="female">Female</option>
                    <option value="male">Male</option>
                    <option value="other">Other</option>
                  </select>
                </div>
              </div>

              {/* Medical Alerts Toggle Chips */}
              <div className="space-y-1.5">
                <label className="font-bold text-slate-700 dark:text-slate-300 block">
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
                              ? 'bg-rose-600 text-white shadow-2xs'
                              : 'bg-teal-600 text-white shadow-2xs'
                            : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-200'
                        }`}
                      >
                        {isPenicillin && <AlertTriangle className="w-3 h-3" />}
                        <span>{alertItem}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Clinical Notes */}
              <div className="space-y-1">
                <label className="font-bold text-slate-700 dark:text-slate-300">Chief Complaint & Notes</label>
                <textarea
                  rows={2}
                  placeholder="e.g. Bleeding gums, sensitivity on quadrant 3, desires aligners assessment"
                  value={newPatient.notes}
                  onChange={e => setNewPatient({ ...newPatient, notes: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-white focus:outline-none focus:border-teal-500 text-xs"
                />
              </div>

              {/* Actions */}
              <div className="flex items-center justify-between pt-3 border-t border-slate-100 dark:border-slate-800">
                <div className="text-[10.5px] text-slate-400 flex items-center gap-1">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
                  <span>Syncs to Meta WhatsApp Line</span>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setIsAddPatientOpen(false)}
                    className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-600 font-semibold cursor-pointer"
                  >
                    Cancel
                  </button>

                  <button
                    type="submit"
                    disabled={isSubmittingPatient}
                    className="px-4 py-1.5 rounded-xl bg-teal-600 hover:bg-teal-700 disabled:opacity-50 text-white font-bold shadow-xs transition cursor-pointer flex items-center gap-1.5"
                  >
                    {isSubmittingPatient ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />}
                    <span>{isSubmittingPatient ? 'Registering...' : 'Save & Sync Patient'}</span>
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── EDIT PATIENT MODAL (CRUD: Update & Delete) ── */}
      {editingPatient && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in">
          <div className="bg-white dark:bg-[#0f172a] rounded-3xl border border-slate-200 dark:border-slate-800 max-w-lg w-full p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-teal-600 text-white flex items-center justify-center shadow-xs">
                  <Edit2 className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-extrabold text-sm text-slate-900 dark:text-white">
                    Edit Patient Record
                  </h3>
                  <p className="text-[11px] text-teal-600 dark:text-teal-400 font-medium font-mono">
                    {editingPatient.phone}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setEditingPatient(null)}
                className="text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 p-1 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveEdit} className="space-y-3.5 text-xs">
              {/* Name & Phone */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="font-bold text-slate-700 dark:text-slate-300">
                    Patient Name <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={editForm.name}
                    onChange={e => setEditForm({ ...editForm, name: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-white focus:outline-none focus:border-teal-500"
                  />
                </div>

                <div className="space-y-1">
                  <label className="font-bold text-slate-700 dark:text-slate-300">
                    Phone <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={editForm.phone}
                    onChange={e => setEditForm({ ...editForm, phone: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-white font-mono focus:outline-none focus:border-teal-500"
                  />
                </div>
              </div>

              {/* Age & Gender */}
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="font-bold text-slate-700 dark:text-slate-300">Age</label>
                  <input
                    type="number"
                    min="1"
                    max="120"
                    placeholder="e.g. 29"
                    value={editForm.age}
                    onChange={e => setEditForm({ ...editForm, age: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-white font-mono focus:outline-none focus:border-teal-500"
                  />
                </div>

                <div className="space-y-1">
                  <label className="font-bold text-slate-700 dark:text-slate-300">Gender</label>
                  <select
                    value={editForm.gender}
                    onChange={e => setEditForm({ ...editForm, gender: e.target.value as any })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-white focus:outline-none focus:border-teal-500"
                  >
                    <option value="female">Female</option>
                    <option value="male">Male</option>
                    <option value="other">Other</option>
                  </select>
                </div>
              </div>

              {/* Medical Alerts Toggle Chips */}
              <div className="space-y-1.5">
                <label className="font-bold text-slate-700 dark:text-slate-300 block">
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
                              ? 'bg-rose-600 text-white shadow-2xs'
                              : 'bg-teal-600 text-white shadow-2xs'
                            : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-200'
                        }`}
                      >
                        {isPenicillin && <AlertTriangle className="w-3 h-3" />}
                        <span>{alertItem}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Clinical Notes */}
              <div className="space-y-1">
                <label className="font-bold text-slate-700 dark:text-slate-300">Notes & History</label>
                <textarea
                  rows={2}
                  placeholder="Clinical notes..."
                  value={editForm.notes}
                  onChange={e => setEditForm({ ...editForm, notes: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-white focus:outline-none focus:border-teal-500 text-xs"
                />
              </div>

              {/* Actions */}
              <div className="flex items-center justify-between pt-3 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => handleOpenDeleteSingle(editingPatient)}
                  className="px-3 py-1.5 rounded-xl border border-rose-200 dark:border-rose-900 text-rose-600 hover:bg-rose-50 font-semibold text-xs cursor-pointer flex items-center gap-1.5"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Delete</span>
                </button>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setEditingPatient(null)}
                    className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-600 font-semibold cursor-pointer"
                  >
                    Cancel
                  </button>

                  <button
                    type="submit"
                    disabled={isSubmittingEdit}
                    className="px-4 py-1.5 rounded-xl bg-teal-600 hover:bg-teal-700 disabled:opacity-50 text-white font-bold shadow-xs transition cursor-pointer flex items-center gap-1.5"
                  >
                    {isSubmittingEdit ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
                    <span>{isSubmittingEdit ? 'Saving...' : 'Update Patient'}</span>
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── GRANULAR PATIENT DELETION MODAL WITH SCOPE DROPDOWN & CHECKBOXES ── */}
      {isDeleteModalOpen && patientsToDelete.length > 0 && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/60 backdrop-blur-xs animate-in fade-in">
          <div className="bg-white dark:bg-[#0f172a] rounded-2xl max-w-lg w-full max-h-[90vh] sm:max-h-[85vh] flex flex-col border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden">
            {/* Modal Header (Fixed Top) */}
            <div className="p-4 sm:p-5 border-b border-slate-100 dark:border-slate-800 shrink-0 flex items-center justify-between bg-white dark:bg-[#0f172a]">
              <div className="flex items-center gap-3 min-w-0">
                <div className="p-2 rounded-xl bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400 shrink-0">
                  <Trash2 className="w-4 h-4 sm:w-5 sm:h-5" />
                </div>
                <div className="min-w-0">
                  <h3 className="font-bold text-slate-900 dark:text-white text-sm sm:text-base truncate">
                    {patientsToDelete.length === 1
                      ? `Delete Patient: ${patientsToDelete[0].name}`
                      : `Delete ${patientsToDelete.length} Selected Patients`}
                  </h3>
                  <p className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 truncate">
                    Select which patient-related records you wish to purge.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsDeleteModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer shrink-0 ml-2"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Modal Scrollable Body */}
            <div className="p-4 sm:p-5 overflow-y-auto space-y-3.5 flex-1">
              {/* Target Info */}
              <div className="p-2.5 sm:p-3 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200/80 dark:border-slate-800 text-xs space-y-1">
                <div className="flex items-center justify-between font-semibold text-slate-800 dark:text-slate-200">
                  <span>Target:</span>
                  <span className="font-mono text-slate-500">
                    {patientsToDelete.length === 1
                      ? `${patientsToDelete[0].phone} • Due: ₹${patientsToDelete[0].pendingDue.toLocaleString('en-IN')}`
                      : `${patientsToDelete.length} patients selected`}
                  </span>
                </div>
                {patientsToDelete.length > 1 && (
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                    {patientsToDelete.slice(0, 4).map(p => p.name).join(', ')}
                    {patientsToDelete.length > 4 ? ` and ${patientsToDelete.length - 4} others` : ''}
                  </div>
                )}
              </div>

              {/* Scope Selection Dropdown */}
              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-700 dark:text-slate-300 flex items-center justify-between">
                  <span>Deletion Scope Preset</span>
                  <span className="text-[10px] text-slate-400 font-normal">Choose preset or customize below</span>
                </label>
                <div className="relative">
                  <select
                    value={deletePreset}
                    onChange={e => handlePresetChange(e.target.value as DeletePreset)}
                    className="w-full pl-3 pr-8 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0f172a] text-slate-900 dark:text-white font-medium focus:outline-none focus:border-teal-500 cursor-pointer appearance-none"
                  >
                    <option value="profile_only">Directory Profile Only (Retain Billing, Charting & Appointments)</option>
                    <option value="profile_and_clinical">Profile + Clinical Data (Conditions, Odontogram & Rx)</option>
                    <option value="profile_and_financial">Profile + Financial Data (Invoices, Receipts & Dues)</option>
                    <option value="full_wipeout">Full Wipeout (Permanently Delete EVERYTHING)</option>
                    <option value="custom">Custom Selection (Manual Checkboxes)</option>
                  </select>
                  <ChevronDown className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                </div>
              </div>

              {/* Granular Selection Checkboxes */}
              <div className="space-y-2 pt-0.5">
                <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block">
                  Select Patient-Related Information to Delete:
                </label>

                {/* Option 1: Profile (Mandatory) */}
                <div className="p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/40 flex items-start gap-3">
                  <input
                    type="checkbox"
                    checked={true}
                    disabled={true}
                    className="w-4 h-4 mt-0.5 rounded border-slate-300 text-teal-600 opacity-60 cursor-not-allowed"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                      <Users className="w-3.5 h-3.5 text-teal-600 shrink-0" />
                      <span>Patient Profile & Directory Listing</span>
                      <span className="text-[10px] font-bold px-1.5 py-0.2 rounded bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300">
                        Required
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                      Removes contact from active patient directory, roster, and search index.
                    </p>
                  </div>
                </div>

                {/* Option 2: Billing & Invoices */}
                <div
                  onClick={() => handleToggleOption('deleteBilling')}
                  className={`p-2.5 rounded-xl border transition cursor-pointer flex items-start gap-3 ${
                    deleteOptions.deleteBilling
                      ? 'border-rose-300 dark:border-rose-900 bg-rose-50/50 dark:bg-rose-950/20'
                      : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50/50 dark:hover:bg-slate-900/30'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={deleteOptions.deleteBilling}
                    onChange={() => {}}
                    className="w-4 h-4 mt-0.5 rounded border-slate-300 dark:border-slate-600 text-rose-600 focus:ring-rose-500 cursor-pointer"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                      <Receipt className="w-3.5 h-3.5 text-rose-600 shrink-0" />
                      <span>Billing, Invoices & Ledger</span>
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                      Permanently deletes invoices, outstanding treatment dues, and payment records.
                    </p>
                  </div>
                </div>

                {/* Option 3: Conditions & Odontogram */}
                <div
                  onClick={() => handleToggleOption('deleteConditions')}
                  className={`p-2.5 rounded-xl border transition cursor-pointer flex items-start gap-3 ${
                    deleteOptions.deleteConditions
                      ? 'border-rose-300 dark:border-rose-900 bg-rose-50/50 dark:bg-rose-950/20'
                      : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50/50 dark:hover:bg-slate-900/30'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={deleteOptions.deleteConditions}
                    onChange={() => {}}
                    className="w-4 h-4 mt-0.5 rounded border-slate-300 dark:border-slate-600 text-rose-600 focus:ring-rose-500 cursor-pointer"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                      <Activity className="w-3.5 h-3.5 text-rose-600 shrink-0" />
                      <span>Medical Conditions & Tooth Chart (Odontogram)</span>
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                      Clears charted FDI tooth pathology, caries, restorations, and active medical alerts.
                    </p>
                  </div>
                </div>

                {/* Option 4: Appointments */}
                <div
                  onClick={() => handleToggleOption('deleteAppointments')}
                  className={`p-2.5 rounded-xl border transition cursor-pointer flex items-start gap-3 ${
                    deleteOptions.deleteAppointments
                      ? 'border-rose-300 dark:border-rose-900 bg-rose-50/50 dark:bg-rose-950/20'
                      : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50/50 dark:hover:bg-slate-900/30'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={deleteOptions.deleteAppointments}
                    onChange={() => {}}
                    className="w-4 h-4 mt-0.5 rounded border-slate-300 dark:border-slate-600 text-rose-600 focus:ring-rose-500 cursor-pointer"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                      <Calendar className="w-3.5 h-3.5 text-rose-600 shrink-0" />
                      <span>Appointments & Clinic Visits</span>
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                      Permanently cancels upcoming slots and purges past consultation history.
                    </p>
                  </div>
                </div>

                {/* Option 5: Prescriptions */}
                <div
                  onClick={() => handleToggleOption('deletePrescriptions')}
                  className={`p-2.5 rounded-xl border transition cursor-pointer flex items-start gap-3 ${
                    deleteOptions.deletePrescriptions
                      ? 'border-rose-300 dark:border-rose-900 bg-rose-50/50 dark:bg-rose-950/20'
                      : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50/50 dark:hover:bg-slate-900/30'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={deleteOptions.deletePrescriptions}
                    onChange={() => {}}
                    className="w-4 h-4 mt-0.5 rounded border-slate-300 dark:border-slate-600 text-rose-600 focus:ring-rose-500 cursor-pointer"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                      <Pill className="w-3.5 h-3.5 text-rose-600 shrink-0" />
                      <span>Dental Prescriptions (Rx)</span>
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                      Purges digital prescription slips, pharmacopeia orders, and printable archives.
                    </p>
                  </div>
                </div>

                {/* Option 6: Dental Lab Orders */}
                <div
                  onClick={() => handleToggleOption('deleteLabOrders')}
                  className={`p-2.5 rounded-xl border transition cursor-pointer flex items-start gap-3 ${
                    deleteOptions.deleteLabOrders
                      ? 'border-rose-300 dark:border-rose-900 bg-rose-50/50 dark:bg-rose-950/20'
                      : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50/50 dark:hover:bg-slate-900/30'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={deleteOptions.deleteLabOrders}
                    onChange={() => {}}
                    className="w-4 h-4 mt-0.5 rounded border-slate-300 dark:border-slate-600 text-rose-600 focus:ring-rose-500 cursor-pointer"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                      <Truck className="w-3.5 h-3.5 text-rose-600 shrink-0" />
                      <span>Dental Lab & Prosthetics Orders</span>
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                      Removes custom crown, aligner, and bridge fabrication records from tracker.
                    </p>
                  </div>
                </div>
              </div>

              {/* Warning Info */}
              <div className="p-3 rounded-xl bg-amber-50/60 dark:bg-amber-950/20 border border-amber-200/80 dark:border-amber-900/50 text-xs text-amber-800 dark:text-amber-300 flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                <div className="text-[11px] leading-relaxed">
                  {deleteOptions.deleteBilling || deleteOptions.deleteConditions || deleteOptions.deleteAppointments || deleteOptions.deletePrescriptions || deleteOptions.deleteLabOrders ? (
                    <span>Selected clinical or billing records will be permanently erased. Make sure you do not require these for accounting or statutory patient history.</span>
                  ) : (
                    <span>Standard directory archiving selected. Financial ledgers, past visits, and prescription history will be safely preserved in your clinic database.</span>
                  )}
                </div>
              </div>
            </div>

            {/* Modal Actions (Fixed Bottom) */}
            <div className="p-3.5 sm:p-4 border-t border-slate-100 dark:border-slate-800 shrink-0 bg-slate-50/60 dark:bg-slate-900/60 flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={isSubmittingDelete}
                onClick={() => setIsDeleteModalOpen(false)}
                className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 font-semibold text-xs cursor-pointer transition"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isSubmittingDelete}
                onClick={handleConfirmDelete}
                className="px-5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white font-bold text-xs shadow-xs flex items-center gap-1.5 cursor-pointer transition"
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
          </div>
        </div>
      )}
    </div>
  );
};

export default PatientDirectoryView;

