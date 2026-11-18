'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { MotionConfig, motion, AnimatePresence } from 'framer-motion';
import { Tenant } from '@/types';
import { DentalAttendanceRecord } from '@/types/dental';
import { useBranch } from '@/context/BranchContext';
import { apiClient } from '@/lib/api';
import {
  Search,
  Calendar,
  Clock,
  CheckCircle2,
  X,
  RefreshCw,
  User,
  Download,
  AlertCircle,
  Plus,
  UserPlus,
  Copy,
  Check
} from 'lucide-react';

interface DentalStaffAttendanceViewProps {
  tenant?: Tenant | null;
  isDarkMode?: boolean;
  branchId?: string;
}

const SHEET_SPRING = { type: 'spring' as const, stiffness: 420, damping: 34, mass: 0.85 };

function formatAttendanceStatus(status: string): string {
  switch (status) {
    case 'present':
      return 'Present';
    case 'late':
      return 'Late';
    case 'half_day':
      return 'Half Day';
    case 'on_leave':
      return 'On Leave';
    case 'absent':
      return 'Absent';
    default:
      return status;
  }
}

export const DentalStaffAttendanceView: React.FC<DentalStaffAttendanceViewProps> = ({
  branchId: propBranchId
}) => {
  const { selectedBranchId, branches, staff, roles, inviteStaff } = useBranch();
  const activeBranchId = propBranchId || selectedBranchId || 'branch_calicut';

  const [selectedDate, setSelectedDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [records, setRecords] = useState<DentalAttendanceRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');

  // Invite Staff Modal State
  const [isInviteModalOpen, setIsInviteModalOpen] = useState(false);
  const [inviteForm, setInviteForm] = useState({
    name: '',
    email: '',
    mobile: '+91 ',
    designation: 'Dental Surgeon',
    roleName: 'Doctor',
    branchId: activeBranchId === 'all' ? 'branch_calicut' : activeBranchId
  });
  const [isInviting, setIsInviting] = useState(false);
  const [inviteResultUrl, setInviteResultUrl] = useState<string | null>(null);
  const [copiedInvite, setCopiedInvite] = useState(false);

  // Inline notice banner
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const showNotice = useCallback((type: 'success' | 'error', text: string) => {
    setNotice({ type, text });
    setTimeout(() => {
      setNotice(prev => (prev?.text === text ? null : prev));
    }, 3600);
  }, []);

  // Clock Modal State
  const [isClockModalOpen, setIsClockModalOpen] = useState(false);
  const [selectedStaffRecord, setSelectedStaffRecord] = useState<DentalAttendanceRecord | null>(
    null
  );
  const [clockForm, setClockForm] = useState({
    staffId: '',
    staffName: '',
    role: '',
    checkInTime: '09:00',
    checkOutTime: '18:00',
    status: 'present' as DentalAttendanceRecord['status'],
    notes: ''
  });
  const [isSubmitting, setIsSubmitting] = useState(false);

  const fetchAttendance = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiClient(
        `/api/dental/attendance?date=${encodeURIComponent(selectedDate)}&branchId=${encodeURIComponent(activeBranchId)}`
      );
      if (res && Array.isArray(res.records)) {
        setRecords(res.records);
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Could not fetch attendance';
      showNotice('error', msg);
    } finally {
      setLoading(false);
    }
  }, [selectedDate, activeBranchId, showNotice]);

  useEffect(() => {
    let active = true;
    apiClient(
      `/api/dental/attendance?date=${encodeURIComponent(selectedDate)}&branchId=${encodeURIComponent(activeBranchId)}`
    )
      .then(res => {
        if (active && res && Array.isArray(res.records)) {
          setRecords(res.records);
        }
      })
      .catch((err: unknown) => {
        if (active) {
          const msg = err instanceof Error ? err.message : 'Could not fetch attendance';
          showNotice('error', msg);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [selectedDate, activeBranchId, showNotice]);

  useEffect(() => {
    if (!isClockModalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsClockModalOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isClockModalOpen]);

  const handleOpenClockModal = (rec: DentalAttendanceRecord) => {
    setSelectedStaffRecord(rec);
    setClockForm({
      staffId: rec.staffId,
      staffName: rec.staffName,
      role: rec.role,
      checkInTime: rec.checkInTime || '09:00',
      checkOutTime: rec.checkOutTime || '18:00',
      status: rec.status || 'present',
      notes: rec.notes || ''
    });
    setIsClockModalOpen(true);
  };

  const handleOpenNewShiftModal = () => {
    setSelectedStaffRecord(null);
    const branchStaff = staff.filter(
      s => activeBranchId === 'all' || s.branchId === activeBranchId || s.branchId === 'all'
    );
    const first = branchStaff[0];
    setClockForm({
      staffId: first?.staffId || first?.id || '',
      staffName: first?.name || '',
      role: first?.designation || first?.roleName || 'Staff Member',
      checkInTime: '09:00',
      checkOutTime: '18:00',
      status: 'present',
      notes: ''
    });
    setIsClockModalOpen(true);
  };

  const handleSelectRosterMember = (memberId: string) => {
    const member = staff.find(s => (s.staffId || s.id) === memberId);
    if (!member) return;
    setClockForm(prev => ({
      ...prev,
      staffId: member.staffId || member.id,
      staffName: member.name,
      role: member.designation || member.roleName || 'Staff Member'
    }));
  };

  const handleClockSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetStaffId = selectedStaffRecord?.staffId || clockForm.staffId.trim();
    const targetStaffName = selectedStaffRecord?.staffName || clockForm.staffName.trim();
    if (!targetStaffId || !targetStaffName) {
      showNotice('error', 'Select or enter a staff member');
      return;
    }

    const writeBranchId =
      selectedStaffRecord?.branchId ||
      (activeBranchId !== 'all'
        ? activeBranchId
        : branches[0]?.id || branches[0]?.branchId || 'branch_calicut');

    setIsSubmitting(true);
    try {
      await apiClient('/api/dental/attendance/clock', {
        method: 'POST',
        body: JSON.stringify({
          branchId: writeBranchId,
          staffId: targetStaffId,
          staffName: targetStaffName,
          role: selectedStaffRecord?.role || clockForm.role || 'Clinical Staff',
          date: selectedDate,
          checkInTime: clockForm.checkInTime,
          checkOutTime: clockForm.checkOutTime,
          status: clockForm.status,
          notes: clockForm.notes
        })
      });
      setIsClockModalOpen(false);
      showNotice('success', `Saved timecard for ${targetStaffName}`);
      fetchAttendance();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Could not record attendance';
      showNotice('error', msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  // Metrics
  const totalCount = records.length;
  const presentCount = records.filter(r => r.status === 'present').length;
  const lateCount = records.filter(r => r.status === 'late').length;
  const leaveCount = records.filter(r => r.status === 'on_leave' || r.status === 'absent').length;

  const handleExportCSV = () => {
    if (records.length === 0) return;
    const headers = [
      'Staff Name',
      'Role',
      'Date',
      'Shift In',
      'Shift Out',
      'Total Hours',
      'Status',
      'Notes'
    ];
    const rows = records.map(r => [
      `"${r.staffName || ''}"`,
      `"${r.role || ''}"`,
      `"${r.date || selectedDate}"`,
      `"${r.checkInTime || ''}"`,
      `"${r.checkOutTime || ''}"`,
      r.totalHours || 0,
      `"${formatAttendanceStatus(r.status || 'present')}"`,
      `"${(r.notes || '').replace(/"/g, '""')}"`
    ]);
    const csvContent =
      'data:text/csv;charset=utf-8,' +
      [headers.join(','), ...rows.map(e => e.join(','))].join('\n');
    const link = document.createElement('a');
    link.setAttribute('href', encodeURI(csvContent));
    link.setAttribute('download', `clinic_attendance_${selectedDate}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const filteredRecords = records.filter(rec => {
    const q = searchQuery.toLowerCase().trim();
    return (
      !q ||
      rec.staffName.toLowerCase().includes(q) ||
      rec.role.toLowerCase().includes(q)
    );
  });

  const branchStaff = staff.filter(
    s => activeBranchId === 'all' || s.branchId === activeBranchId || s.branchId === 'all'
  );

  const inputClass =
    'w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-white/[0.12] bg-slate-50 dark:bg-[#24242B] text-xs text-slate-900 dark:text-zinc-100 focus:outline-none focus:border-teal-500';

  return (
    <MotionConfig reducedMotion="user">
      <div className="space-y-4">
        {/* Inline Notice Banner */}
        <AnimatePresence>
          {notice && (
            <motion.div
              initial={{ opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              className={`px-4 py-2.5 rounded-2xl border text-xs font-medium flex items-center justify-between gap-2 ${
                notice.type === 'success'
                  ? 'bg-emerald-50/90 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800/60 text-emerald-800 dark:text-emerald-200'
                  : 'bg-rose-50/90 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800/60 text-rose-800 dark:text-rose-200'
              }`}
            >
              <div className="flex items-center gap-2">
                {notice.type === 'success' ? (
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                ) : (
                  <AlertCircle className="w-4 h-4 shrink-0" />
                )}
                <span>{notice.text}</span>
              </div>
              <button
                type="button"
                onClick={() => setNotice(null)}
                className="p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer"
                aria-label="Dismiss message"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Metrics Row */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="p-3.5 rounded-2xl bg-white dark:bg-[#1C1C22] border border-slate-200/80 dark:border-white/[0.08]">
            <span className="text-xs font-medium text-slate-500 dark:text-zinc-400 block">
              Total Staff
            </span>
            <div className="text-xl font-semibold tabular-nums text-slate-900 dark:text-zinc-100 mt-1">
              {totalCount} Staff
            </div>
          </div>

          <div className="p-3.5 rounded-2xl bg-white dark:bg-[#1C1C22] border border-slate-200/80 dark:border-white/[0.08]">
            <span className="text-xs font-medium text-emerald-600 dark:text-emerald-400 block">
              Present in Clinic
            </span>
            <div className="text-xl font-semibold tabular-nums text-emerald-600 dark:text-emerald-400 mt-1">
              {presentCount} Active
            </div>
          </div>

          <div className="p-3.5 rounded-2xl bg-white dark:bg-[#1C1C22] border border-slate-200/80 dark:border-white/[0.08]">
            <span className="text-xs font-medium text-amber-600 dark:text-amber-400 block">
              Late Arrivals
            </span>
            <div className="text-xl font-semibold tabular-nums text-amber-600 dark:text-amber-400 mt-1">
              {lateCount} Shifts
            </div>
          </div>

          <div className="p-3.5 rounded-2xl bg-white dark:bg-[#1C1C22] border border-slate-200/80 dark:border-white/[0.08]">
            <span className="text-xs font-medium text-rose-600 dark:text-rose-400 block">
              On Leave or Absent
            </span>
            <div className="text-xl font-semibold tabular-nums text-rose-600 dark:text-rose-400 mt-1">
              {leaveCount} Personnel
            </div>
          </div>
        </div>

        {/* Date & Filter Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white dark:bg-[#1C1C22] p-4 rounded-2xl border border-slate-200/80 dark:border-white/[0.08]">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              placeholder="Search by doctor or staff name"
              className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 dark:border-white/[0.1] bg-slate-50 dark:bg-[#24242B] text-xs text-slate-900 dark:text-zinc-100 focus:outline-none focus:border-teal-500"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-white/[0.1] bg-slate-50 dark:bg-[#24242B] text-xs">
              <Calendar className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
              <input
                type="date"
                value={selectedDate}
                onChange={e => setSelectedDate(e.target.value)}
                className="bg-transparent text-slate-900 dark:text-zinc-100 focus:outline-none cursor-pointer tabular-nums"
              />
            </div>

            <button
              type="button"
              onClick={handleExportCSV}
              disabled={records.length === 0}
              className="p-2 rounded-xl border border-slate-200 dark:border-white/[0.1] hover:bg-slate-50 dark:hover:bg-[#24242B] text-slate-600 dark:text-zinc-300 transition cursor-pointer disabled:opacity-40"
              title="Export CSV Report"
            >
              <Download className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={fetchAttendance}
              className="p-2 rounded-xl border border-slate-200 dark:border-white/[0.1] hover:bg-slate-50 dark:hover:bg-[#24242B] text-slate-600 dark:text-zinc-300 transition cursor-pointer"
              title="Refresh Attendance"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </button>

            <button
              type="button"
              onClick={() => {
                setInviteResultUrl(null);
                setInviteForm({
                  name: '',
                  email: '',
                  mobile: '+91 ',
                  designation: 'Dental Surgeon',
                  roleName: 'Doctor',
                  branchId: activeBranchId === 'all' ? 'branch_calicut' : activeBranchId
                });
                setIsInviteModalOpen(true);
              }}
              className="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-white/[0.12] hover:border-teal-500 bg-white dark:bg-[#24242B] text-slate-700 dark:text-zinc-100 font-semibold text-xs flex items-center gap-1.5 transition cursor-pointer"
            >
              <UserPlus className="w-3.5 h-3.5 text-teal-600" />
              <span>Invite Staff</span>
            </button>

            <button
              type="button"
              onClick={handleOpenNewShiftModal}
              className="px-3.5 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-semibold text-xs flex items-center gap-1.5 transition cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Clock Staff Shift</span>
            </button>
          </div>
        </div>

        {/* Attendance Table */}
        <div className="bg-white dark:bg-[#1C1C22] rounded-2xl border border-slate-200/80 dark:border-white/[0.08] overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-[#24242B] border-b border-slate-100 dark:border-white/[0.06] text-slate-500 dark:text-zinc-400 text-xs font-semibold">
                <tr>
                  <th className="py-3 px-4 font-semibold">Staff Member</th>
                  <th className="py-3 px-4 font-semibold">Shift In</th>
                  <th className="py-3 px-4 font-semibold">Shift Out</th>
                  <th className="py-3 px-4 font-semibold">Total Hours</th>
                  <th className="py-3 px-4 font-semibold">Status</th>
                  <th className="py-3 px-4 font-semibold">Clinical Notes</th>
                  <th className="py-3 px-4 text-right font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-white/[0.06] text-slate-700 dark:text-zinc-300">
                {loading ? (
                  Array.from({ length: 4 }).map((_, i) => (
                    <tr key={i} className="animate-pulse">
                      <td className="py-3 px-4">
                        <div className="h-3.5 bg-slate-200 dark:bg-[#24242B] rounded w-28 mb-1" />
                        <div className="h-2.5 bg-slate-100 dark:bg-[#24242B] rounded w-16" />
                      </td>
                      <td className="py-3 px-4">
                        <div className="h-3 bg-slate-200 dark:bg-[#24242B] rounded w-12" />
                      </td>
                      <td className="py-3 px-4">
                        <div className="h-3 bg-slate-200 dark:bg-[#24242B] rounded w-12" />
                      </td>
                      <td className="py-3 px-4">
                        <div className="h-3 bg-slate-200 dark:bg-[#24242B] rounded w-10" />
                      </td>
                      <td className="py-3 px-4">
                        <div className="h-4 bg-slate-200 dark:bg-[#24242B] rounded w-16" />
                      </td>
                      <td className="py-3 px-4">
                        <div className="h-3 bg-slate-200 dark:bg-[#24242B] rounded w-32" />
                      </td>
                      <td className="py-3 px-4 text-right">
                        <div className="h-6 bg-slate-200 dark:bg-[#24242B] rounded w-20 ml-auto" />
                      </td>
                    </tr>
                  ))
                ) : filteredRecords.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-8 text-center text-slate-500 dark:text-zinc-400">
                      No attendance records logged for {selectedDate}.
                    </td>
                  </tr>
                ) : (
                  filteredRecords.map(rec => (
                    <tr
                      key={rec._id || rec.staffId}
                      className="hover:bg-slate-50/60 dark:hover:bg-[#24242B]/60 transition"
                    >
                      <td className="py-3 px-4">
                        <div className="font-semibold text-slate-900 dark:text-zinc-100 flex items-center gap-1.5">
                          <User className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400 shrink-0" />
                          <span>{rec.staffName}</span>
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5">
                          {rec.role}
                        </div>
                      </td>

                      <td className="py-3 px-4 tabular-nums font-medium text-slate-800 dark:text-zinc-200">
                        {rec.checkInTime || '--:--'}
                      </td>

                      <td className="py-3 px-4 tabular-nums font-medium text-slate-800 dark:text-zinc-200">
                        {rec.checkOutTime || '--:--'}
                      </td>

                      <td className="py-3 px-4 tabular-nums text-slate-600 dark:text-zinc-300">
                        {rec.totalHours ? `${rec.totalHours} hrs` : '--'}
                      </td>

                      <td className="py-3 px-4">
                        <span
                          className={`text-xs font-semibold ${
                            rec.status === 'present'
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : rec.status === 'late'
                              ? 'text-amber-600 dark:text-amber-400'
                              : rec.status === 'half_day'
                              ? 'text-sky-600 dark:text-sky-400'
                              : 'text-rose-600 dark:text-rose-400'
                          }`}
                        >
                          {formatAttendanceStatus(rec.status)}
                        </span>
                      </td>

                      <td className="py-3 px-4 text-slate-500 dark:text-zinc-400 truncate max-w-xs text-[11px]">
                        {rec.notes || 'Normal clinic roster'}
                      </td>

                      <td className="py-3 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => handleOpenClockModal(rec)}
                          className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-white/[0.1] hover:bg-slate-100 dark:hover:bg-[#24242B] text-teal-700 dark:text-teal-300 font-semibold text-[11px] cursor-pointer"
                        >
                          Update Timecard
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Update Timecard Liquid Glass Sheet (Zero Dark Scrim) */}
        <AnimatePresence>
          {isClockModalOpen && (
            <div
              className="fixed inset-0 z-50 flex items-center justify-center p-4"
              onMouseDown={e => {
                if (e.target === e.currentTarget) setIsClockModalOpen(false);
              }}
            >
              <motion.div
                initial={{ opacity: 0, scale: 0.97, y: 10 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.97, y: 10 }}
                transition={SHEET_SPRING}
                className="bg-white/92 dark:bg-[#1C1C22]/92 backdrop-blur-2xl rounded-3xl border border-slate-200/90 dark:border-white/[0.12] max-w-md w-full p-5 space-y-4 shadow-[0_24px_60px_-12px_rgba(15,23,42,0.25)] dark:shadow-[0_24px_60px_-12px_rgba(0,0,0,0.75)]"
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-xl bg-teal-600 text-white flex items-center justify-center">
                      <Clock className="w-4 h-4" />
                    </div>
                    <div>
                      <h3 className="font-semibold text-sm text-slate-900 dark:text-zinc-100">
                        {selectedStaffRecord
                          ? `Update Timecard: ${selectedStaffRecord.staffName}`
                          : 'Log Staff Shift Timecard'}
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-zinc-400 tabular-nums">
                        Date {selectedDate}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setIsClockModalOpen(false)}
                    className="w-7 h-7 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-zinc-100 hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <form onSubmit={handleClockSubmit} className="space-y-3">
                  {!selectedStaffRecord && (
                    <>
                      {branchStaff.length > 0 && (
                        <div>
                          <label className="text-xs font-medium text-slate-700 dark:text-zinc-300 block mb-1">
                            Select Staff Member
                          </label>
                          <select
                            value={clockForm.staffId}
                            onChange={e => handleSelectRosterMember(e.target.value)}
                            className={`${inputClass} cursor-pointer`}
                          >
                            {branchStaff.map(member => {
                              const id = member.staffId || member.id;
                              return (
                                <option key={id} value={id}>
                                  {member.name} ({member.designation || member.roleName})
                                </option>
                              );
                            })}
                          </select>
                        </div>
                      )}
                      <div>
                        <label className="text-xs font-medium text-slate-700 dark:text-zinc-300 block mb-1">
                          Staff Name *
                        </label>
                        <input
                          type="text"
                          required
                          value={clockForm.staffName}
                          onChange={e =>
                            setClockForm({ ...clockForm, staffName: e.target.value })
                          }
                          placeholder="Staff full name"
                          className={inputClass}
                        />
                      </div>
                    </>
                  )}

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="text-xs font-medium text-slate-700 dark:text-zinc-300 block mb-1">
                        Clock In Time
                      </label>
                      <input
                        type="time"
                        value={clockForm.checkInTime}
                        onChange={e =>
                          setClockForm({ ...clockForm, checkInTime: e.target.value })
                        }
                        className={`${inputClass} tabular-nums`}
                      />
                    </div>

                    <div>
                      <label className="text-xs font-medium text-slate-700 dark:text-zinc-300 block mb-1">
                        Clock Out Time
                      </label>
                      <input
                        type="time"
                        value={clockForm.checkOutTime}
                        onChange={e =>
                          setClockForm({ ...clockForm, checkOutTime: e.target.value })
                        }
                        className={`${inputClass} tabular-nums`}
                      />
                    </div>
                  </div>

                  <div>
                    <label className="text-xs font-medium text-slate-700 dark:text-zinc-300 block mb-1">
                      Status
                    </label>
                    <select
                      value={clockForm.status}
                      onChange={e =>
                        setClockForm({
                          ...clockForm,
                          status: e.target.value as DentalAttendanceRecord['status']
                        })
                      }
                      className={`${inputClass} cursor-pointer`}
                    >
                      <option value="present">Present (Full Day)</option>
                      <option value="late">Late Arrival</option>
                      <option value="half_day">Half Day</option>
                      <option value="on_leave">Approved Leave</option>
                      <option value="absent">Absent</option>
                    </select>
                  </div>

                  <div>
                    <label className="text-xs font-medium text-slate-700 dark:text-zinc-300 block mb-1">
                      Notes
                    </label>
                    <textarea
                      rows={2}
                      value={clockForm.notes}
                      onChange={e => setClockForm({ ...clockForm, notes: e.target.value })}
                      placeholder="e.g. Overtime for emergency procedure"
                      className={`${inputClass} resize-none`}
                    />
                  </div>

                  <div className="flex items-center justify-end gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => setIsClockModalOpen(false)}
                      className="px-4 py-2 rounded-xl border border-slate-200 dark:border-white/[0.1] text-xs text-slate-600 dark:text-zinc-300 font-medium cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={isSubmitting}
                      className="px-5 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-semibold text-xs transition cursor-pointer flex items-center gap-1.5 disabled:opacity-40"
                    >
                      {isSubmitting ? (
                        <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <CheckCircle2 className="w-3.5 h-3.5" />
                      )}
                      <span>Save Attendance</span>
                    </button>
                  </div>
                </form>
              </motion.div>
            </div>
          )}
        </AnimatePresence>

        {/* Invite Doctor / Staff Modal */}
        <AnimatePresence>
          {isInviteModalOpen && (
            <div
              className="fixed inset-0 z-50 flex items-center justify-center p-4 backdrop-blur-md bg-slate-900/15 dark:bg-black/35"
              onClick={() => setIsInviteModalOpen(false)}
            >
              <motion.div
                initial={{ opacity: 0, scale: 0.96, y: 12 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.96, y: 12 }}
                transition={SHEET_SPRING}
                onClick={e => e.stopPropagation()}
                className="w-full max-w-md rounded-2xl bg-white/95 dark:bg-[#1C1C22]/95 border border-slate-200/80 dark:border-white/10 shadow-2xl p-5 space-y-4"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h3 className="text-base font-bold text-slate-900 dark:text-white">
                      Invite Doctor or Clinic Staff
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Generate an onboarding invite link bound to branch and role
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setIsInviteModalOpen(false)}
                    className="p-1.5 rounded-xl border border-slate-200 dark:border-white/10 text-slate-500 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <form
                  onSubmit={async e => {
                    e.preventDefault();
                    if (!inviteForm.name.trim() || !inviteForm.email.trim()) {
                      showNotice('error', 'Name and email are required');
                      return;
                    }
                    setIsInviting(true);
                    try {
                      const matchedRole = roles.find(r => r.name === inviteForm.roleName);
                      const branchObj = branches.find(b => b.id === inviteForm.branchId || b.branchId === inviteForm.branchId);
                      const res = await inviteStaff({
                        name: inviteForm.name.trim(),
                        email: inviteForm.email.trim(),
                        mobile: inviteForm.mobile.trim(),
                        designation: inviteForm.designation.trim(),
                        roleId: matchedRole?.roleId || 'role_doctor',
                        roleName: inviteForm.roleName,
                        branchId: inviteForm.branchId,
                        branchName: branchObj?.name || 'Active Branch'
                      });
                      if (!res.success) {
                        showNotice('error', res.error || 'Could not dispatch invite');
                      } else {
                        const origin = typeof window !== 'undefined' ? window.location.origin : '';
                        const finalUrl = res.inviteUrl || (res.staff?.inviteToken ? `${origin}/accept-invite?token=${res.staff.inviteToken}` : '');
                        setInviteResultUrl(finalUrl);
                        showNotice('success', `Invitation created for ${inviteForm.name.trim()}`);
                      }
                    } finally {
                      setIsInviting(false);
                    }
                  }}
                  className="space-y-3"
                >
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Full Name *
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="Dr. Kavya Menon"
                      value={inviteForm.name}
                      onChange={e => setInviteForm({ ...inviteForm, name: e.target.value })}
                      className={inputClass}
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        Email Address *
                      </label>
                      <input
                        type="email"
                        required
                        placeholder="kavya@clinic.in"
                        value={inviteForm.email}
                        onChange={e => setInviteForm({ ...inviteForm, email: e.target.value })}
                        className={inputClass}
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        WhatsApp Phone
                      </label>
                      <input
                        type="tel"
                        value={inviteForm.mobile}
                        onChange={e => setInviteForm({ ...inviteForm, mobile: e.target.value })}
                        className={inputClass}
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        Role
                      </label>
                      <select
                        value={inviteForm.roleName}
                        onChange={e => setInviteForm({ ...inviteForm, roleName: e.target.value })}
                        className={inputClass}
                      >
                        <option value="Doctor">Doctor</option>
                        <option value="Receptionist">Receptionist</option>
                        <option value="Branch Admin">Branch Admin</option>
                        <option value="Accountant">Accountant</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        Branch
                      </label>
                      <select
                        value={inviteForm.branchId}
                        onChange={e => setInviteForm({ ...inviteForm, branchId: e.target.value })}
                        className={inputClass}
                      >
                        {branches.length === 0 ? (
                          <option value="branch_calicut">Primary Clinic Branch</option>
                        ) : (
                          branches.map(b => (
                            <option key={b.id} value={b.id}>
                              {b.name}
                            </option>
                          ))
                        )}
                      </select>
                    </div>
                  </div>

                  {inviteResultUrl && (
                    <div className="p-3 rounded-xl bg-teal-50 dark:bg-teal-950/30 border border-teal-200 dark:border-teal-500/30 space-y-2 text-xs">
                      <div className="font-semibold text-teal-800 dark:text-teal-200">
                        Onboarding Link Ready
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate text-teal-700 dark:text-teal-300">{inviteResultUrl}</span>
                        <button
                          type="button"
                          onClick={async () => {
                            await navigator.clipboard.writeText(inviteResultUrl);
                            setCopiedInvite(true);
                            setTimeout(() => setCopiedInvite(false), 2000);
                          }}
                          className="px-2.5 py-1 rounded-lg bg-teal-600 text-white font-semibold flex items-center gap-1 shrink-0 cursor-pointer"
                        >
                          {copiedInvite ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                          <span>{copiedInvite ? 'Copied' : 'Copy'}</span>
                        </button>
                      </div>
                    </div>
                  )}

                  <div className="flex items-center justify-end gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => setIsInviteModalOpen(false)}
                      className="px-4 py-2 rounded-xl border border-slate-200 dark:border-white/[0.1] text-xs font-medium cursor-pointer"
                    >
                      Close
                    </button>
                    <button
                      type="submit"
                      disabled={isInviting}
                      className="px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                    >
                      {isInviting ? 'Sending Invite...' : 'Create Invite Link'}
                    </button>
                  </div>
                </form>
              </motion.div>
            </div>
          )}
        </AnimatePresence>
      </div>
    </MotionConfig>
  );
};
