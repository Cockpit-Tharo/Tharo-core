'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { MotionConfig, motion, AnimatePresence } from 'framer-motion';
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
import { DentalChair, DentalChairStatus, DentalChairType, DentalHoliday, DentalHolidayType } from '@/types/dental';

const SHEET_SPRING = { type: 'spring' as const, stiffness: 420, damping: 34, mass: 0.85 };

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

  // Chair Form
  const [editingChairId, setEditingChairId] = useState<string | null>(null);
  const [chairForm, setChairForm] = useState<{
    name: string;
    operatoryNumber: number;
    chairType: DentalChairType;
    status: DentalChairStatus;
    assignedDoctorId: string;
    notes: string;
  }>({
    name: '',
    operatoryNumber: 1,
    chairType: 'general',
    status: 'active',
    assignedDoctorId: '',
    notes: ''
  });

  // Holiday Form
  const [holidayForm, setHolidayForm] = useState<{
    date: string;
    name: string;
    type: DentalHolidayType;
    doctorId: string;
    isRecurringAnnual: boolean;
    notes: string;
  }>({
    date: new Date().toISOString().split('T')[0],
    name: '',
    type: 'clinic_holiday',
    doctorId: '',
    isRecurringAnnual: false,
    notes: ''
  });

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab, isOpen]);

  const effectiveBranch = branchId === 'all' ? 'branch_calicut' : branchId;

  const loadConfig = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const [cRes, hRes] = await Promise.all([
        apiClient<{ chairs: DentalChair[] }>(`/api/dental/chairs?branchId=${encodeURIComponent(effectiveBranch)}`),
        apiClient<{
          holidays: DentalHoliday[];
          branchWeeklyOffs?: Array<{ branchId: string; weeklyHolidays?: string }>;
        }>(`/api/dental/holidays?branchId=${encodeURIComponent(effectiveBranch)}`)
      ]);
      const loadedChairs = cRes?.chairs || [];
      setChairs(loadedChairs);
      setChairForm(prev => ({
        ...prev,
        operatoryNumber: loadedChairs.length + 1
      }));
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
    if (isOpen) loadConfig();
  }, [isOpen, loadConfig]);

  const showNotice = (msg: string) => {
    setNoticeMsg(msg);
    setTimeout(() => setNoticeMsg(prev => (prev === msg ? null : prev)), 3000);
  };

  const handleSaveChair = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!chairForm.name.trim()) {
      setErrorMsg('Enter an operatory chair name.');
      return;
    }
    setErrorMsg(null);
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
      setEditingChairId(null);
      setChairForm({
        name: '',
        operatoryNumber: chairs.length + 2,
        chairType: 'general',
        status: 'active',
        assignedDoctorId: '',
        notes: ''
      });
      await loadConfig();
      onUpdated();
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save chair');
    }
  };

  const handleDeleteChair = async (chairId: string) => {
    try {
      await apiClient(`/api/dental/chairs/${chairId}`, { method: 'DELETE' });
      showNotice('Operatory chair removed');
      await loadConfig();
      onUpdated();
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to delete chair');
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

  const handleSaveHoliday = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!holidayForm.date || !holidayForm.name.trim()) {
      setErrorMsg('Enter both a date and closure title.');
      return;
    }
    setErrorMsg(null);
    const doc = doctors.find(d => d.id === holidayForm.doctorId);
    try {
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
      setHolidayForm({
        date: new Date().toISOString().split('T')[0],
        name: '',
        type: 'clinic_holiday',
        doctorId: '',
        isRecurringAnnual: false,
        notes: ''
      });
      showNotice('Holiday saved and synced to public booking');
      await loadConfig();
      onUpdated();
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save holiday');
    }
  };

  const handleDeleteHoliday = async (id: string) => {
    try {
      await apiClient(`/api/dental/holidays/${id}`, { method: 'DELETE' });
      showNotice('Holiday removed');
      await loadConfig();
      onUpdated();
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to remove holiday');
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
            className="fixed inset-0 z-50 flex items-center justify-center p-4 backdrop-blur-md bg-slate-900/15 dark:bg-black/35"
            onClick={onClose}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.97, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.97, y: 12 }}
              transition={SHEET_SPRING}
              onClick={e => e.stopPropagation()}
              className="w-full max-w-2xl max-h-[88vh] overflow-y-auto rounded-2xl bg-white/95 dark:bg-[#1C1C22]/95 border border-slate-200/80 dark:border-white/10 shadow-2xl p-5 space-y-4"
            >
              <div className="flex items-start justify-between gap-4">
                <div>
                  <h2 className="text-base font-bold text-slate-900 dark:text-white">
                    Branch Operatory Chairs & Holidays Configuration
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Configure clinic chairs, maintenance downtime, weekly offs, and public booking holidays
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onClose}
                  className="p-1.5 rounded-xl border border-slate-200 dark:border-white/10 text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Switcher */}
              <div className="flex items-center gap-2 p-1 rounded-xl bg-slate-100 dark:bg-[#121216] border border-slate-200/70 dark:border-white/10 w-fit">
                <button
                  type="button"
                  onClick={() => setActiveTab('chairs')}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer ${
                    activeTab === 'chairs'
                      ? 'bg-white dark:bg-[#24242B] text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  <Armchair className="w-3.5 h-3.5 text-teal-600" />
                  <span>Operatory Chairs ({chairs.length})</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('holidays')}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer ${
                    activeTab === 'holidays'
                      ? 'bg-white dark:bg-[#24242B] text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  <CalendarOff className="w-3.5 h-3.5 text-teal-600" />
                  <span>Holidays & Leaves ({holidays.length})</span>
                </button>
              </div>

              {errorMsg && (
                <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-500/30 text-xs text-rose-700 dark:text-rose-300 flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{errorMsg}</span>
                </div>
              )}

              {noticeMsg && (
                <div className="p-3 rounded-xl bg-teal-50 dark:bg-teal-950/30 border border-teal-200 dark:border-teal-500/30 text-xs text-teal-700 dark:text-teal-300 flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>{noticeMsg}</span>
                </div>
              )}

              {loading ? (
                <div className="py-10 text-center text-xs text-slate-400">Loading branch settings...</div>
              ) : activeTab === 'chairs' ? (
                <div className="space-y-4">
                  {/* Add / Edit Chair Form */}
                  <form
                    onSubmit={handleSaveChair}
                    className="p-4 rounded-xl bg-slate-50 dark:bg-[#121216] border border-slate-200/80 dark:border-white/10 space-y-3"
                  >
                    <div className="text-xs font-bold text-slate-900 dark:text-white">
                      {editingChairId ? 'Edit Operatory Chair' : 'Add New Operatory Chair'}
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <input
                        type="text"
                        placeholder="Chair Name (e.g. Operatory 4 - Ortho)"
                        value={chairForm.name}
                        onChange={e => setChairForm({ ...chairForm, name: e.target.value })}
                        className="px-3 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#1C1C22] text-xs text-slate-900 dark:text-white"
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
                          className="px-3 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#1C1C22] text-xs text-slate-900 dark:text-white"
                        />
                        <select
                          value={chairForm.chairType}
                          onChange={e =>
                            setChairForm({ ...chairForm, chairType: e.target.value as DentalChairType })
                          }
                          className="px-3 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#1C1C22] text-xs text-slate-900 dark:text-white"
                        >
                          {CHAIR_TYPES.map(ct => (
                            <option key={ct.value} value={ct.value}>
                              {ct.label}
                            </option>
                          ))}
                        </select>
                      </div>
                      <select
                        value={chairForm.assignedDoctorId}
                        onChange={e => setChairForm({ ...chairForm, assignedDoctorId: e.target.value })}
                        className="px-3 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#1C1C22] text-xs text-slate-900 dark:text-white"
                      >
                        <option value="">Any Attending Doctor</option>
                        {doctors.map(d => (
                          <option key={d.id} value={d.id}>
                            Primary: {d.name}
                          </option>
                        ))}
                      </select>
                      <select
                        value={chairForm.status}
                        onChange={e =>
                          setChairForm({ ...chairForm, status: e.target.value as DentalChairStatus })
                        }
                        className="px-3 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#1C1C22] text-xs text-slate-900 dark:text-white"
                      >
                        <option value="active">Active (Bookable Online & In-Clinic)</option>
                        <option value="maintenance">Under Maintenance (Blocked)</option>
                        <option value="inactive">Inactive / Retired</option>
                      </select>
                    </div>
                    <div className="flex items-center justify-end gap-2">
                      {editingChairId && (
                        <button
                          type="button"
                          onClick={() => {
                            setEditingChairId(null);
                            setChairForm({
                              name: '',
                              operatoryNumber: chairs.length + 1,
                              chairType: 'general',
                              status: 'active',
                              assignedDoctorId: '',
                              notes: ''
                            });
                          }}
                          className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-white/10 text-xs font-medium cursor-pointer"
                        >
                          Cancel Edit
                        </button>
                      )}
                      <button
                        type="submit"
                        className="px-3.5 py-1.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>{editingChairId ? 'Save Changes' : 'Add Operatory Chair'}</span>
                      </button>
                    </div>
                  </form>

                  {/* Chairs List */}
                  <div className="space-y-2">
                    {chairs.map(c => (
                      <div
                        key={c._id}
                        className="flex items-center justify-between gap-3 p-3 rounded-xl bg-white dark:bg-[#121216] border border-slate-200/80 dark:border-white/10 text-xs"
                      >
                        <div className="min-w-0">
                          <div className="font-bold text-slate-900 dark:text-white flex items-center gap-2">
                            <span>#{c.operatoryNumber} · {c.name}</span>
                            <span
                              className={`text-[11px] font-semibold ${
                                c.status === 'active'
                                  ? 'text-teal-600 dark:text-teal-400'
                                  : c.status === 'maintenance'
                                  ? 'text-amber-600 dark:text-amber-400'
                                  : 'text-slate-400'
                              }`}
                            >
                              {c.status === 'active' ? 'Active' : c.status === 'maintenance' ? 'Maintenance' : 'Inactive'}
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                            Type: {CHAIR_TYPES.find(t => t.value === c.chairType)?.label || c.chairType}
                            {c.assignedDoctorName ? ` · Assigned: ${c.assignedDoctorName}` : ''}
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleToggleChairMaintenance(c)}
                            className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-white/10 text-[11px] font-medium text-slate-700 dark:text-slate-200 hover:border-amber-500 cursor-pointer"
                          >
                            {c.status === 'active' ? 'Set Maintenance' : 'Activate'}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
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
                            className="p-1.5 rounded-lg border border-slate-200 dark:border-white/10 text-slate-500 hover:text-teal-600 cursor-pointer"
                            title="Edit Chair"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteChair(c._id)}
                            className="p-1.5 rounded-lg border border-slate-200 dark:border-white/10 text-slate-500 hover:text-rose-500 cursor-pointer"
                            title="Delete Chair"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="space-y-4">
                  {/* Branch Weekly Offs */}
                  <div className="p-4 rounded-xl bg-slate-50 dark:bg-[#121216] border border-slate-200/80 dark:border-white/10 space-y-2.5">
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

                  {/* Add Specific Holiday / Leave */}
                  <form
                    onSubmit={handleSaveHoliday}
                    className="p-4 rounded-xl bg-slate-50 dark:bg-[#121216] border border-slate-200/80 dark:border-white/10 space-y-3"
                  >
                    <div className="text-xs font-bold text-slate-900 dark:text-white">
                      Mark Specific Clinic Holiday or Doctor Leave
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <input
                        type="date"
                        value={holidayForm.date}
                        onChange={e => setHolidayForm({ ...holidayForm, date: e.target.value })}
                        className="px-3 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#1C1C22] text-xs text-slate-900 dark:text-white"
                      />
                      <input
                        type="text"
                        placeholder="Title (e.g. Diwali Closure / Autoclave Service)"
                        value={holidayForm.name}
                        onChange={e => setHolidayForm({ ...holidayForm, name: e.target.value })}
                        className="px-3 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#1C1C22] text-xs text-slate-900 dark:text-white"
                      />
                      <select
                        value={holidayForm.type}
                        onChange={e =>
                          setHolidayForm({ ...holidayForm, type: e.target.value as DentalHolidayType })
                        }
                        className="px-3 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#1C1C22] text-xs text-slate-900 dark:text-white"
                      >
                        <option value="clinic_holiday">Full Clinic Holiday (Closed)</option>
                        <option value="emergency_closure">Maintenance / Emergency Closure</option>
                        <option value="doctor_leave">Single Doctor Leave (Clinic Open)</option>
                      </select>
                      {holidayForm.type === 'doctor_leave' ? (
                        <select
                          value={holidayForm.doctorId}
                          onChange={e => setHolidayForm({ ...holidayForm, doctorId: e.target.value })}
                          className="px-3 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#1C1C22] text-xs text-slate-900 dark:text-white"
                        >
                          <option value="">Select Doctor on Leave</option>
                          {doctors.map(d => (
                            <option key={d.id} value={d.id}>
                              {d.name}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <label className="flex items-center gap-2 px-3 py-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={holidayForm.isRecurringAnnual}
                            onChange={e =>
                              setHolidayForm({ ...holidayForm, isRecurringAnnual: e.target.checked })
                            }
                            className="rounded text-teal-600"
                          />
                          <span>Repeat annually on this date</span>
                        </label>
                      )}
                    </div>
                    <div className="flex justify-end">
                      <button
                        type="submit"
                        className="px-3.5 py-1.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Mark Holiday</span>
                      </button>
                    </div>
                  </form>

                  {/* Holidays List */}
                  <div className="space-y-2">
                    {holidays.length === 0 ? (
                      <p className="text-center py-6 text-xs text-slate-500 dark:text-slate-400">
                        No upcoming specific holidays or doctor leaves marked.
                      </p>
                    ) : (
                      holidays.map(h => (
                        <div
                          key={h._id}
                          className="flex items-center justify-between gap-3 p-3 rounded-xl bg-white dark:bg-[#121216] border border-slate-200/80 dark:border-white/10 text-xs"
                        >
                          <div>
                            <div className="font-bold text-slate-900 dark:text-white">
                              {h.date} · {h.name}
                            </div>
                            <div className="text-[11px] text-slate-500 dark:text-slate-400">
                              {h.type === 'doctor_leave'
                                ? `Doctor Leave: ${h.doctorName || h.doctorId}`
                                : h.type === 'emergency_closure'
                                ? 'Clinic Maintenance Closure'
                                : 'Full Clinic Holiday'}
                              {h.isRecurringAnnual ? ' · Annual Recurring' : ''}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleDeleteHoliday(h._id)}
                            className="p-1.5 rounded-lg border border-slate-200 dark:border-white/10 text-slate-500 hover:text-rose-500 cursor-pointer"
                            title="Delete Holiday"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))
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
