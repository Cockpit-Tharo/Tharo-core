'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { MotionConfig, motion, AnimatePresence } from 'framer-motion';
import { TahoeSwitch } from '@/components/shared/TahoeSwitch';
import {
  X,
  Plus,
  Trash2,
  Edit2,
  CalendarOff,
  Armchair,
  CheckCircle2,
  AlertCircle
} from 'lucide-react';
import { apiClient } from '@/lib/api';
import {
  SHEET_SPRING,
  DENTAL_INPUT_CLASS,
  DENTAL_CHECKBOX_CLASS,
  useEscapeKey
} from '@/components/dental/shared/DentalMotionAndUI';
import { DentalSelect } from '@/components/dental/shared/DentalSelect';
import { DentalDatePicker } from '@/components/dental/shared/DentalDatePicker';
import {
  DentalChair,
  DentalChairStatus,
  DentalChairType,
  DentalHoliday,
  DentalHolidayType
} from '@/types/dental';

interface ChairsHolidaysModalProps {
  isOpen: boolean;
  initialTab?: 'chairs' | 'holidays';
  onClose: () => void;
  branchId: string;
  doctors: Array<{ id: string; name: string }>;
  onUpdated: () => void;
}

const CHAIR_TYPES: Array<{ value: DentalChairType; label: string }> = [
  { value: 'general', label: 'General & Restorative' },
  { value: 'surgical', label: 'Surgical & Implant Suite' },
  { value: 'hygiene', label: 'Hygiene & Prophylaxis' },
  { value: 'pediatric', label: 'Pediatric Suite' },
  { value: 'ortho', label: 'Orthodontics & Aligners' }
];

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

const DEFAULT_CHAIR_FORM = (nextNumber: number) => ({
  name: '',
  operatoryNumber: nextNumber,
  chairType: 'general' as DentalChairType,
  status: 'active' as DentalChairStatus,
  assignedDoctorId: '',
  notes: ''
});

const DEFAULT_HOLIDAY_FORM = () => ({
  date: new Date().toISOString().split('T')[0],
  name: '',
  type: 'clinic_holiday' as DentalHolidayType,
  doctorId: '',
  isRecurringAnnual: false,
  notes: ''
});

export const ChairsHolidaysModal: React.FC<ChairsHolidaysModalProps> = ({
  isOpen,
  initialTab = 'chairs',
  onClose,
  branchId,
  doctors,
  onUpdated
}) => {
  const [activeTab, setActiveTab] = useState<'chairs' | 'holidays'>(initialTab);
  const [chairs, setChairs] = useState<DentalChair[]>([]);
  const [holidays, setHolidays] = useState<DentalHoliday[]>([]);
  const [weeklyOffs, setWeeklyOffs] = useState<string[]>(['Sunday']);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [noticeMsg, setNoticeMsg] = useState<string | null>(null);

  // Chair Form & Confirm State
  const [editingChairId, setEditingChairId] = useState<string | null>(null);
  const [savingChair, setSavingChair] = useState(false);
  const [confirmDeleteChairId, setConfirmDeleteChairId] = useState<string | null>(null);
  const [deletingChairId, setDeletingChairId] = useState<string | null>(null);
  const [chairForm, setChairForm] = useState(() => DEFAULT_CHAIR_FORM(1));

  // Holiday Form & Confirm State
  const [editingHolidayId, setEditingHolidayId] = useState<string | null>(null);
  const [savingHoliday, setSavingHoliday] = useState(false);
  const [confirmDeleteHolidayId, setConfirmDeleteHolidayId] = useState<string | null>(null);
  const [deletingHolidayId, setDeletingHolidayId] = useState<string | null>(null);
  const [holidayForm, setHolidayForm] = useState(() => DEFAULT_HOLIDAY_FORM());

  useEscapeKey(() => {
    if (confirmDeleteChairId) {
      setConfirmDeleteChairId(null);
    } else if (confirmDeleteHolidayId) {
      setConfirmDeleteHolidayId(null);
    } else {
      onClose();
    }
  }, isOpen);

  useEffect(() => {
    const rafId = window.requestAnimationFrame(() => {
      setActiveTab(initialTab);
      if (!isOpen) {
        setConfirmDeleteChairId(null);
        setConfirmDeleteHolidayId(null);
        setEditingChairId(null);
        setEditingHolidayId(null);
        setErrorMsg(null);
      }
    });
    return () => window.cancelAnimationFrame(rafId);
  }, [initialTab, isOpen]);

  const effectiveBranch = branchId === 'all' ? 'branch_calicut' : branchId;

  const loadConfig = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const [cRes, hRes] = await Promise.all([
        apiClient<{ chairs: DentalChair[] }>(
          `/api/dental/chairs?branchId=${encodeURIComponent(effectiveBranch)}`
        ),
        apiClient<{
          holidays: DentalHoliday[];
          branchWeeklyOffs?: Array<{ branchId: string; weeklyHolidays?: string }>;
        }>(`/api/dental/holidays?branchId=${encodeURIComponent(effectiveBranch)}`)
      ]);
      const loadedChairs = cRes?.chairs || [];
      setChairs(loadedChairs);
      setChairForm(prev =>
        prev.name.trim()
          ? prev
          : {
              ...prev,
              operatoryNumber: loadedChairs.length + 1
            }
      );
      setHolidays(hRes?.holidays || []);

      const branchMeta = (hRes?.branchWeeklyOffs || []).find(b => b.branchId === effectiveBranch);
      if (branchMeta?.weeklyHolidays) {
        const parsed = branchMeta.weeklyHolidays
          .split(/[,/|]+/)
          .map(s => s.trim())
          .filter(Boolean);
        if (parsed.length > 0) setWeeklyOffs(parsed);
      }
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to load configuration');
    } finally {
      setLoading(false);
    }
  }, [effectiveBranch]);

  useEffect(() => {
    if (!isOpen) return;
    const rafId = window.requestAnimationFrame(() => {
      void loadConfig();
    });
    return () => window.cancelAnimationFrame(rafId);
  }, [isOpen, loadConfig]);

  const showNotice = (msg: string) => {
    setNoticeMsg(msg);
    setTimeout(() => setNoticeMsg(prev => (prev === msg ? null : prev)), 3000);
  };

  const resetChairEditor = (nextCount: number) => {
    setEditingChairId(null);
    setChairForm(DEFAULT_CHAIR_FORM(nextCount));
  };

  const resetHolidayEditor = () => {
    setEditingHolidayId(null);
    setHolidayForm(DEFAULT_HOLIDAY_FORM());
  };

  const handleSaveChair = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!chairForm.name.trim()) {
      setErrorMsg('Enter an operatory chair name');
      return;
    }
    setErrorMsg(null);
    setSavingChair(true);
    const assignedDoc = doctors.find(d => d.id === chairForm.assignedDoctorId);
    const payload = {
      branchId: effectiveBranch,
      name: chairForm.name.trim(),
      operatoryNumber: Number(chairForm.operatoryNumber) || 1,
      chairType: chairForm.chairType,
      status: chairForm.status,
      assignedDoctorId: chairForm.assignedDoctorId || undefined,
      assignedDoctorName: assignedDoc?.name || undefined,
      notes: chairForm.notes.trim() || undefined
    };

    try {
      if (editingChairId) {
        await apiClient(`/api/dental/chairs/${editingChairId}`, {
          method: 'PUT',
          body: JSON.stringify(payload)
        });
        showNotice('Operatory chair updated');
      } else {
        await apiClient('/api/dental/chairs', {
          method: 'POST',
          body: JSON.stringify(payload)
        });
        showNotice('Operatory chair added');
      }
      resetChairEditor(chairs.length + (editingChairId ? 1 : 2));
      await loadConfig();
      onUpdated();
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save chair');
    } finally {
      setSavingChair(false);
    }
  };

  const handleDeleteChair = async (chairId: string) => {
    setDeletingChairId(chairId);
    setErrorMsg(null);
    try {
      await apiClient(`/api/dental/chairs/${chairId}`, { method: 'DELETE' });
      setConfirmDeleteChairId(null);
      if (editingChairId === chairId) {
        resetChairEditor(Math.max(chairs.length, 1));
      }
      showNotice('Operatory chair removed');
      await loadConfig();
      onUpdated();
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to delete chair');
    } finally {
      setDeletingChairId(null);
    }
  };

  const handleToggleChairMaintenance = async (chair: DentalChair) => {
    const nextStatus: DentalChairStatus = chair.status === 'active' ? 'maintenance' : 'active';
    try {
      await apiClient(`/api/dental/chairs/${chair._id}`, {
        method: 'PUT',
        body: JSON.stringify({ status: nextStatus })
      });
      showNotice(`${chair.name} marked ${nextStatus === 'active' ? 'Active' : 'Under Maintenance'}`);
      await loadConfig();
      onUpdated();
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to update chair status');
    }
  };

  const handleEditHoliday = (holiday: DentalHoliday) => {
    setErrorMsg(null);
    setConfirmDeleteHolidayId(null);
    setEditingHolidayId(holiday._id);
    setHolidayForm({
      date: holiday.date,
      name: holiday.name,
      type: holiday.type,
      doctorId: holiday.doctorId || '',
      isRecurringAnnual: Boolean(holiday.isRecurringAnnual),
      notes: holiday.notes || ''
    });
  };

  const handleSaveHoliday = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!holidayForm.date || !holidayForm.name.trim()) {
      setErrorMsg('Enter both a date and closure title');
      return;
    }
    if (holidayForm.name.trim().length < 2) {
      setErrorMsg('Closure title must be at least 2 characters');
      return;
    }
    setErrorMsg(null);
    setSavingHoliday(true);
    const doc = doctors.find(d => d.id === holidayForm.doctorId);

    try {
      if (editingHolidayId) {
        await apiClient(`/api/dental/holidays/${editingHolidayId}`, {
          method: 'PUT',
          body: JSON.stringify({
            branchId: effectiveBranch,
            date: holidayForm.date,
            name: holidayForm.name.trim(),
            type: holidayForm.type,
            doctorId: holidayForm.type === 'doctor_leave' ? holidayForm.doctorId : '',
            doctorName: holidayForm.type === 'doctor_leave' ? doc?.name || '' : '',
            isRecurringAnnual: holidayForm.isRecurringAnnual,
            notes: holidayForm.notes.trim() || ''
          })
        });
        showNotice('Holiday updated and synced to public booking');
      } else {
        await apiClient('/api/dental/holidays', {
          method: 'POST',
          body: JSON.stringify({
            branchId: effectiveBranch,
            date: holidayForm.date,
            name: holidayForm.name.trim(),
            type: holidayForm.type,
            doctorId: holidayForm.type === 'doctor_leave' ? holidayForm.doctorId : undefined,
            doctorName: holidayForm.type === 'doctor_leave' ? doc?.name : undefined,
            isRecurringAnnual: holidayForm.isRecurringAnnual,
            notes: holidayForm.notes.trim() || undefined
          })
        });
        showNotice('Holiday saved and synced to public booking');
      }
      resetHolidayEditor();
      await loadConfig();
      onUpdated();
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save holiday');
    } finally {
      setSavingHoliday(false);
    }
  };

  const handleDeleteHoliday = async (id: string) => {
    setDeletingHolidayId(id);
    setErrorMsg(null);
    try {
      await apiClient(`/api/dental/holidays/${id}`, { method: 'DELETE' });
      setConfirmDeleteHolidayId(null);
      if (editingHolidayId === id) {
        resetHolidayEditor();
      }
      showNotice('Holiday removed');
      await loadConfig();
      onUpdated();
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to remove holiday');
    } finally {
      setDeletingHolidayId(null);
    }
  };

  const handleToggleWeeklyOff = async (day: string) => {
    const next = weeklyOffs.includes(day) ? weeklyOffs.filter(d => d !== day) : [...weeklyOffs, day];
    setWeeklyOffs(next);
    try {
      await apiClient(`/api/dental/branches/${effectiveBranch}/weekly-offs`, {
        method: 'PUT',
        body: JSON.stringify({ weeklyHolidays: next.join(',') })
      });
      showNotice('Branch weekly off-days updated');
      onUpdated();
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to update weekly offs');
    }
  };

  return (
    <MotionConfig reducedMotion="user">
      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/[0.08]"
            onClick={onClose}
          >
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-label="Branch Operatory Chairs and Holidays Configuration"
              initial={{ opacity: 0, scale: 0.97, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.97, y: 12 }}
              transition={SHEET_SPRING}
              onClick={e => e.stopPropagation()}
              className="w-full max-w-2xl max-h-[88vh] overflow-y-auto rounded-2xl bg-white/95 dark:bg-[#1C1C22]/95 border border-slate-200/90 dark:border-white/12 shadow-2xl p-5 space-y-4"
            >
              <div className="flex items-start justify-between gap-4">
                <div>
                  <h2 className="text-base font-bold text-slate-900 dark:text-white">
                    Operatory Chairs & Holidays
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Configure clinic chairs, maintenance downtime, weekly offs, and public booking closures
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close modal"
                  className="p-1.5 rounded-xl text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/10 transition-colors cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Switcher */}
              <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-[#121216] max-w-full overflow-x-auto scrollbar-none">
                <button
                  type="button"
                  onClick={() => {
                    setActiveTab('chairs');
                    setConfirmDeleteHolidayId(null);
                  }}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap shrink-0 ${
                    activeTab === 'chairs'
                      ? 'bg-white dark:bg-[#24242B] text-slate-900 dark:text-white shadow-2xs'
                      : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <Armchair className="w-3.5 h-3.5 text-teal-600 shrink-0" />
                  <span>Operatory Chairs ({chairs.length})</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setActiveTab('holidays');
                    setConfirmDeleteChairId(null);
                  }}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap shrink-0 ${
                    activeTab === 'holidays'
                      ? 'bg-white dark:bg-[#24242B] text-slate-900 dark:text-white shadow-2xs'
                      : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <CalendarOff className="w-3.5 h-3.5 text-teal-600 shrink-0" />
                  <span>Holidays & Leaves ({holidays.length})</span>
                </button>
              </div>

              {errorMsg && (
                <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/30 text-xs text-rose-700 dark:text-rose-300 flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{errorMsg}</span>
                </div>
              )}

              {noticeMsg && (
                <div className="p-3 rounded-xl bg-teal-50 dark:bg-teal-950/30 text-xs text-teal-700 dark:text-teal-300 flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>{noticeMsg}</span>
                </div>
              )}

              {loading ? (
                <div className="py-10 text-center text-xs text-slate-400">
                  Loading branch settings
                </div>
              ) : activeTab === 'chairs' ? (
                <div className="space-y-4">
                  {/* Add / Edit Chair Form */}
                  <form
                    onSubmit={handleSaveChair}
                    className="p-4 rounded-xl bg-slate-50/90 dark:bg-[#121216]/80 space-y-3"
                  >
                    <div className="text-xs font-bold text-slate-900 dark:text-white">
                      {editingChairId ? 'Edit Operatory Chair' : 'Add Operatory Chair'}
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <input
                        type="text"
                        placeholder="Chair Name (e.g. Operatory 4 - Ortho)"
                        value={chairForm.name}
                        onChange={e => setChairForm({ ...chairForm, name: e.target.value })}
                        className={`${DENTAL_INPUT_CLASS} bg-white dark:bg-[#1C1C22]`}
                      />
                      <div className="grid grid-cols-2 gap-2">
                        <input
                          type="number"
                          min={1}
                          placeholder="Chair #"
                          value={chairForm.operatoryNumber}
                          onChange={e =>
                            setChairForm({ ...chairForm, operatoryNumber: Number(e.target.value) || 1 })
                          }
                          className={`${DENTAL_INPUT_CLASS} bg-white dark:bg-[#1C1C22] tabular-nums`}
                        />
                        <DentalSelect
                          value={chairForm.chairType}
                          onChange={val =>
                            setChairForm({ ...chairForm, chairType: val as DentalChairType })
                          }
                          ariaLabel="Chair specialty type"
                          searchable={false}
                          triggerClassName="w-full bg-white dark:bg-[#1C1C22]"
                          options={CHAIR_TYPES.map(ct => ({
                            value: ct.value,
                            label: ct.label
                          }))}
                        />
                      </div>
                      <DentalSelect
                        value={chairForm.assignedDoctorId}
                        onChange={val => setChairForm({ ...chairForm, assignedDoctorId: val })}
                        ariaLabel="Assigned primary doctor"
                        searchable={doctors.length > 6}
                        searchPlaceholder="Search doctors"
                        triggerClassName="w-full bg-white dark:bg-[#1C1C22]"
                        options={[
                          { value: '', label: 'Any Attending Doctor' },
                          ...doctors.map(d => ({
                            value: d.id,
                            label: `Primary: ${d.name}`
                          }))
                        ]}
                      />
                      <DentalSelect
                        value={chairForm.status}
                        onChange={val =>
                          setChairForm({ ...chairForm, status: val as DentalChairStatus })
                        }
                        ariaLabel="Chair booking status"
                        searchable={false}
                        triggerClassName="w-full bg-white dark:bg-[#1C1C22]"
                        options={[
                          { value: 'active', label: 'Active (Bookable Online & In-Clinic)' },
                          { value: 'maintenance', label: 'Under Maintenance (Blocked)' },
                          { value: 'inactive', label: 'Inactive / Retired' }
                        ]}
                      />
                    </div>
                    <div className="flex items-center justify-end gap-2">
                      {editingChairId && (
                        <button
                          type="button"
                          onClick={() => resetChairEditor(chairs.length + 1)}
                          className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-white/10 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer"
                        >
                          Cancel Edit
                        </button>
                      )}
                      <button
                        type="submit"
                        disabled={savingChair}
                        className="px-3.5 py-1.5 rounded-xl bg-teal-600 hover:bg-teal-700 disabled:opacity-50 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>
                          {savingChair
                            ? 'Saving...'
                            : editingChairId
                            ? 'Save Changes'
                            : 'Add Operatory Chair'}
                        </span>
                      </button>
                    </div>
                  </form>

                  {/* Chairs List */}
                  <div className="space-y-2">
                    {chairs.length === 0 ? (
                      <p className="text-center py-6 text-xs text-slate-500 dark:text-slate-400">
                        No operatory chairs configured for this branch
                      </p>
                    ) : (
                      chairs.map(c => {
                        const isConfirmingDelete = confirmDeleteChairId === c._id;
                        return (
                          <div
                            key={c._id}
                            className="flex flex-wrap items-center justify-between gap-3 p-3 rounded-xl bg-slate-50/70 dark:bg-white/[0.04] text-xs"
                          >
                            <div className="min-w-0">
                              <div className="font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                                <span>
                                  #{c.operatoryNumber} · {c.name}
                                </span>
                                <span
                                  className={`text-[11px] font-semibold ${
                                    c.status === 'active'
                                      ? 'text-teal-600 dark:text-teal-400'
                                      : c.status === 'maintenance'
                                      ? 'text-amber-600 dark:text-amber-400'
                                      : 'text-slate-400'
                                  }`}
                                >
                                  {c.status === 'active'
                                    ? 'Active'
                                    : c.status === 'maintenance'
                                    ? 'Maintenance'
                                    : 'Inactive'}
                                </span>
                              </div>
                              <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                                {CHAIR_TYPES.find(t => t.value === c.chairType)?.label || c.chairType}
                                {c.assignedDoctorName ? ` · Assigned: ${c.assignedDoctorName}` : ''}
                              </div>
                            </div>

                            {isConfirmingDelete ? (
                              <div className="flex items-center gap-1.5 shrink-0">
                                <button
                                  type="button"
                                  disabled={deletingChairId === c._id}
                                  onClick={() => handleDeleteChair(c._id)}
                                  className="px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white text-[11px] font-semibold cursor-pointer"
                                >
                                  {deletingChairId === c._id ? 'Removing...' : 'Confirm'}
                                </button>
                                <button
                                  type="button"
                                  disabled={deletingChairId === c._id}
                                  onClick={() => setConfirmDeleteChairId(null)}
                                  className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-white/10 text-[11px] font-medium text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-white/10 cursor-pointer"
                                >
                                  Cancel
                                </button>
                              </div>
                            ) : (
                              <div className="flex items-center gap-1.5 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => handleToggleChairMaintenance(c)}
                                  className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-[#1C1C22] text-[11px] font-medium text-slate-700 dark:text-slate-200 hover:border-amber-500 cursor-pointer"
                                >
                                  {c.status === 'active' ? 'Set Maintenance' : 'Activate'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setConfirmDeleteChairId(null);
                                    setEditingChairId(c._id);
                                    setChairForm({
                                      name: c.name,
                                      operatoryNumber: c.operatoryNumber,
                                      chairType: c.chairType,
                                      status: c.status,
                                      assignedDoctorId: c.assignedDoctorId || '',
                                      notes: c.notes || ''
                                    });
                                  }}
                                  className="p-1.5 rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-[#1C1C22] text-slate-500 hover:text-teal-600 cursor-pointer"
                                  title="Edit Chair"
                                >
                                  <Edit2 className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteChairId(c._id)}
                                  className="p-1.5 rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-[#1C1C22] text-slate-500 hover:text-rose-500 cursor-pointer"
                                  title="Delete Chair"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            )}
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              ) : (
                <div className="space-y-4">
                  {/* Branch Weekly Offs */}
                  <div className="p-4 rounded-xl bg-slate-50/90 dark:bg-[#121216]/80 space-y-2.5">
                    <div className="text-xs font-bold text-slate-900 dark:text-white">
                      Recurring Branch Weekly Off-Days
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {WEEKDAYS.map(day => {
                        const isOff = weeklyOffs.some(w => w.toLowerCase() === day.toLowerCase());
                        return (
                          <button
                            key={day}
                            type="button"
                            onClick={() => handleToggleWeeklyOff(day)}
                            className={`px-3 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer transition ${
                              isOff
                                ? 'bg-teal-600 text-white border-teal-600'
                                : 'bg-white dark:bg-[#1C1C22] border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-300'
                            }`}
                          >
                            {day}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Add / Edit Specific Holiday / Leave */}
                  <form
                    onSubmit={handleSaveHoliday}
                    className="p-4 rounded-xl bg-slate-50/90 dark:bg-[#121216]/80 space-y-3"
                  >
                    <div className="text-xs font-bold text-slate-900 dark:text-white">
                      {editingHolidayId
                        ? 'Edit Clinic Holiday or Doctor Leave'
                        : 'Mark Clinic Holiday or Doctor Leave'}
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <DentalDatePicker
                        value={holidayForm.date}
                        onChange={e => setHolidayForm({ ...holidayForm, date: e.target.value })}
                        className={`${DENTAL_INPUT_CLASS} bg-white dark:bg-[#1C1C22] tabular-nums`}
                      />
                      <input
                        type="text"
                        placeholder="Title (e.g. Diwali Closure / Autoclave Service)"
                        value={holidayForm.name}
                        onChange={e => setHolidayForm({ ...holidayForm, name: e.target.value })}
                        className={`${DENTAL_INPUT_CLASS} bg-white dark:bg-[#1C1C22]`}
                      />
                      <DentalSelect
                        value={holidayForm.type}
                        onChange={val =>
                          setHolidayForm({ ...holidayForm, type: val as DentalHolidayType })
                        }
                        ariaLabel="Closure or holiday type"
                        searchable={false}
                        triggerClassName="w-full bg-white dark:bg-[#1C1C22]"
                        options={[
                          { value: 'clinic_holiday', label: 'Full Clinic Holiday (Closed)' },
                          { value: 'emergency_closure', label: 'Maintenance / Emergency Closure' },
                          { value: 'doctor_leave', label: 'Single Doctor Leave (Clinic Open)' }
                        ]}
                      />
                      {holidayForm.type === 'doctor_leave' ? (
                        <DentalSelect
                          value={holidayForm.doctorId}
                          onChange={val => setHolidayForm({ ...holidayForm, doctorId: val })}
                          ariaLabel="Doctor on leave"
                          placeholder="Select Doctor on Leave"
                          searchable={doctors.length > 6}
                          searchPlaceholder="Search doctors"
                          triggerClassName="w-full bg-white dark:bg-[#1C1C22]"
                          options={[
                            { value: '', label: 'Select Doctor on Leave' },
                            ...doctors.map(d => ({ value: d.id, label: d.name }))
                          ]}
                        />
                      ) : (
                        <div
                          onClick={() =>
                            setHolidayForm({ ...holidayForm, isRecurringAnnual: !holidayForm.isRecurringAnnual })
                          }
                          className="flex items-center justify-between gap-2 px-3 py-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer select-none"
                        >
                          <span>Repeat annually on this date</span>
                          <TahoeSwitch
                            checked={holidayForm.isRecurringAnnual}
                            onChange={(next) =>
                              setHolidayForm({ ...holidayForm, isRecurringAnnual: next })
                            }
                            label="Repeat annually on this date"
                            size="mini"
                          />
                        </div>
                      )}
                    </div>
                    <div className="flex items-center justify-end gap-2">
                      {editingHolidayId && (
                        <button
                          type="button"
                          onClick={resetHolidayEditor}
                          className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-white/10 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer"
                        >
                          Cancel Edit
                        </button>
                      )}
                      <button
                        type="submit"
                        disabled={savingHoliday}
                        className="px-3.5 py-1.5 rounded-xl bg-teal-600 hover:bg-teal-700 disabled:opacity-50 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>
                          {savingHoliday
                            ? 'Saving...'
                            : editingHolidayId
                            ? 'Save Holiday Changes'
                            : 'Mark Holiday'}
                        </span>
                      </button>
                    </div>
                  </form>

                  {/* Holidays List */}
                  <div className="space-y-2">
                    {holidays.length === 0 ? (
                      <p className="text-center py-6 text-xs text-slate-500 dark:text-slate-400">
                        No upcoming specific holidays or doctor leaves marked
                      </p>
                    ) : (
                      holidays.map(h => {
                        const isConfirmingDelete = confirmDeleteHolidayId === h._id;
                        return (
                          <div
                            key={h._id}
                            className="flex flex-wrap items-center justify-between gap-3 p-3 rounded-xl bg-slate-50/70 dark:bg-white/[0.04] text-xs"
                          >
                            <div className="min-w-0">
                              <div className="font-semibold text-slate-900 dark:text-white tabular-nums">
                                {h.date} · {h.name}
                              </div>
                              <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                                {h.type === 'doctor_leave'
                                  ? `Doctor Leave: ${h.doctorName || h.doctorId}`
                                  : h.type === 'emergency_closure'
                                  ? 'Clinic Maintenance Closure'
                                  : 'Full Clinic Holiday'}
                                {h.isRecurringAnnual ? ' · Annual Recurring' : ''}
                              </div>
                            </div>

                            {isConfirmingDelete ? (
                              <div className="flex items-center gap-1.5 shrink-0">
                                <button
                                  type="button"
                                  disabled={deletingHolidayId === h._id}
                                  onClick={() => handleDeleteHoliday(h._id)}
                                  className="px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white text-[11px] font-semibold cursor-pointer"
                                >
                                  {deletingHolidayId === h._id ? 'Removing...' : 'Confirm'}
                                </button>
                                <button
                                  type="button"
                                  disabled={deletingHolidayId === h._id}
                                  onClick={() => setConfirmDeleteHolidayId(null)}
                                  className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-white/10 text-[11px] font-medium text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-white/10 cursor-pointer"
                                >
                                  Cancel
                                </button>
                              </div>
                            ) : (
                              <div className="flex items-center gap-1.5 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => handleEditHoliday(h)}
                                  className="p-1.5 rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-[#1C1C22] text-slate-500 hover:text-teal-600 cursor-pointer"
                                  title="Edit Holiday"
                                >
                                  <Edit2 className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteHolidayId(h._id)}
                                  className="p-1.5 rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-[#1C1C22] text-slate-500 hover:text-rose-500 cursor-pointer"
                                  title="Delete Holiday"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            )}
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </MotionConfig>
  );
};
