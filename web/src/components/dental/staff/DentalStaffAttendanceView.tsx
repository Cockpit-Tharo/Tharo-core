'use client';

import React, { useState, useEffect } from 'react';
import { Tenant } from '@/types';
import { DentalAttendanceRecord } from '@/types/dental';
import { apiClient } from '@/lib/api';
import {
  UserCheck,
  Search,
  Calendar,
  Clock,
  CheckCircle2,
  X,
  RefreshCw,
  User,
  Shield,
  AlertCircle,
  FileText,
  Download
} from 'lucide-react';

interface DentalStaffAttendanceViewProps {
  tenant: Tenant | null;
  isDarkMode?: boolean;
}

export const DentalStaffAttendanceView: React.FC<DentalStaffAttendanceViewProps> = ({
  tenant,
  isDarkMode
}) => {
  const [selectedDate, setSelectedDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [records, setRecords] = useState<DentalAttendanceRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');

  // Clock Modal State
  const [isClockModalOpen, setIsClockModalOpen] = useState(false);
  const [selectedStaffRecord, setSelectedStaffRecord] = useState<DentalAttendanceRecord | null>(null);
  const [clockForm, setClockForm] = useState({
    checkInTime: '09:00',
    checkOutTime: '18:00',
    status: 'present' as any,
    notes: ''
  });
  const [isSubmitting, setIsSubmitting] = useState(false);

  const fetchAttendance = async () => {
    setLoading(true);
    try {
      const res = await apiClient(`/api/dental/attendance?date=${selectedDate}`);
      if (res && res.records) {
        setRecords(res.records);
      }
    } catch (err: any) {
      console.warn('Could not fetch attendance:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAttendance();
  }, [selectedDate]);

  const handleOpenClockModal = (rec: DentalAttendanceRecord) => {
    setSelectedStaffRecord(rec);
    setClockForm({
      checkInTime: rec.checkInTime || '09:00',
      checkOutTime: rec.checkOutTime || '18:00',
      status: rec.status || 'present',
      notes: rec.notes || ''
    });
    setIsClockModalOpen(true);
  };

  const handleClockSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedStaffRecord) return;

    setIsSubmitting(true);
    try {
      await apiClient('/api/dental/attendance/clock', {
        method: 'POST',
        body: JSON.stringify({
          staffId: selectedStaffRecord.staffId,
          staffName: selectedStaffRecord.staffName,
          role: selectedStaffRecord.role,
          date: selectedDate,
          checkInTime: clockForm.checkInTime,
          checkOutTime: clockForm.checkOutTime,
          status: clockForm.status,
          notes: clockForm.notes
        })
      });
      setIsClockModalOpen(false);
      fetchAttendance();
    } catch (err: any) {
      alert(`Could not record attendance: ${err.message || 'Error'}`);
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
    const headers = ['Staff Name', 'Role', 'Date', 'Shift In', 'Shift Out', 'Total Hours', 'Status', 'Notes'];
    const rows = records.map(r => [
      `"${r.staffName || ''}"`,
      `"${r.role || ''}"`,
      `"${r.date || selectedDate}"`,
      `"${r.checkInTime || ''}"`,
      `"${r.checkOutTime || ''}"`,
      r.totalHours || 0,
      `"${r.status || 'present'}"`,
      `"${(r.notes || '').replace(/"/g, '""')}"`
    ]);
    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map(e => e.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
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

  return (
    <div className="space-y-4">
      {/* Metrics Row */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="p-3.5 rounded-2xl bg-white dark:bg-[#0f172a] border border-slate-200/80 dark:border-slate-800 shadow-xs">
          <span className="text-xs font-medium text-slate-500 dark:text-slate-400 block">
            Total Staff
          </span>
          <div className="text-xl font-bold text-slate-900 dark:text-white mt-1">
            {totalCount} Staff
          </div>
        </div>

        <div className="p-3.5 rounded-2xl bg-white dark:bg-[#0f172a] border border-slate-200/80 dark:border-slate-800 shadow-xs">
          <span className="text-xs font-medium text-emerald-600 dark:text-emerald-400 block">
            Present in Clinic
          </span>
          <div className="text-xl font-bold text-emerald-600 dark:text-emerald-400 mt-1">
            {presentCount} Active
          </div>
        </div>

        <div className="p-3.5 rounded-2xl bg-white dark:bg-[#0f172a] border border-slate-200/80 dark:border-slate-800 shadow-xs">
          <span className="text-xs font-medium text-amber-600 dark:text-amber-400 block">
            Late Arrivals
          </span>
          <div className="text-xl font-bold text-amber-600 dark:text-amber-400 mt-1">
            {lateCount} Shift
          </div>
        </div>

        <div className="p-3.5 rounded-2xl bg-white dark:bg-[#0f172a] border border-slate-200/80 dark:border-slate-800 shadow-xs">
          <span className="text-xs font-medium text-rose-600 dark:text-rose-400 block">
            On Leave or Absent
          </span>
          <div className="text-xl font-bold text-rose-600 dark:text-rose-400 mt-1">
            {leaveCount} Personnel
          </div>
        </div>
      </div>

      {/* Date & Filter Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white dark:bg-[#0f172a] p-4 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            placeholder="Search by doctor or staff name..."
            className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-teal-500"
          />
        </div>

        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0f172a] text-xs">
            <Calendar className="w-3.5 h-3.5 text-teal-600" />
            <input
              type="date"
              value={selectedDate}
              onChange={e => setSelectedDate(e.target.value)}
              className="bg-transparent text-slate-900 dark:text-white focus:outline-none cursor-pointer"
            />
          </div>

          <button
            type="button"
            onClick={handleExportCSV}
            disabled={records.length === 0}
            className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-400 transition cursor-pointer disabled:opacity-40"
            title="Export CSV Report"
          >
            <Download className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={fetchAttendance}
            className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-400 transition cursor-pointer"
            title="Refresh Attendance"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Attendance Table */}
      <div className="bg-white dark:bg-[#0f172a] rounded-2xl border border-slate-200/80 dark:border-slate-800 overflow-hidden shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 dark:bg-slate-900/60 border-b border-slate-100 dark:border-slate-800 text-slate-500 dark:text-slate-400 text-xs font-semibold">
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
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-slate-700 dark:text-slate-300">
              {loading ? (
                Array.from({ length: 4 }).map((_, i) => (
                  <tr key={i} className="animate-pulse">
                    <td className="py-3 px-4">
                      <div className="h-3.5 bg-slate-200 dark:bg-slate-800 rounded w-28 mb-1" />
                      <div className="h-2.5 bg-slate-100 dark:bg-slate-850 rounded w-16" />
                    </td>
                    <td className="py-3 px-4"><div className="h-3 bg-slate-200 dark:bg-slate-800 rounded w-12" /></td>
                    <td className="py-3 px-4"><div className="h-3 bg-slate-200 dark:bg-slate-800 rounded w-12" /></td>
                    <td className="py-3 px-4"><div className="h-3 bg-slate-200 dark:bg-slate-800 rounded w-10" /></td>
                    <td className="py-3 px-4"><div className="h-4 bg-slate-200 dark:bg-slate-800 rounded w-16" /></td>
                    <td className="py-3 px-4"><div className="h-3 bg-slate-200 dark:bg-slate-800 rounded w-32" /></td>
                    <td className="py-3 px-4 text-right"><div className="h-6 bg-slate-200 dark:bg-slate-800 rounded w-20 ml-auto" /></td>
                  </tr>
                ))
              ) : filteredRecords.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-slate-400">
                    No attendance records logged for {selectedDate}.
                  </td>
                </tr>
              ) : (
                filteredRecords.map(rec => (
                  <tr
                    key={rec._id || rec.staffId}
                    className="hover:bg-slate-50/60 dark:hover:bg-slate-800/40 transition"
                  >
                    <td className="py-3 px-4">
                      <div className="font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                        <User className="w-3.5 h-3.5 text-teal-600" />
                        <span>{rec.staffName}</span>
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                        {rec.role}
                      </div>
                    </td>

                    <td className="py-3 px-4 font-mono font-medium text-slate-800 dark:text-slate-200">
                      {rec.checkInTime || '--:--'}
                    </td>

                    <td className="py-3 px-4 font-mono font-medium text-slate-800 dark:text-slate-200">
                      {rec.checkOutTime || '--:--'}
                    </td>

                    <td className="py-3 px-4 font-mono text-slate-600 dark:text-slate-300">
                      {rec.totalHours ? `${rec.totalHours} hrs` : '--'}
                    </td>

                    <td className="py-3 px-4">
                      <span
                        className={`px-2 py-0.5 rounded-md text-xs font-medium capitalize ${
                          rec.status === 'present'
                            ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                            : rec.status === 'late'
                            ? 'bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300'
                            : rec.status === 'half_day'
                            ? 'bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300'
                            : 'bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300'
                        }`}
                      >
                        {rec.status.replace('_', ' ')}
                      </span>
                    </td>

                    <td className="py-3 px-4 text-slate-500 dark:text-slate-400 truncate max-w-xs text-[11px]">
                      {rec.notes || 'Normal clinic roster'}
                    </td>

                    <td className="py-3 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => handleOpenClockModal(rec)}
                        className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-teal-700 dark:text-teal-300 font-semibold text-[11px] cursor-pointer"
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

      {/* ── UPDATE TIMECARD MODAL ── */}
      {isClockModalOpen && selectedStaffRecord && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in">
          <div className="bg-white dark:bg-[#0f172a] rounded-3xl border border-slate-200 dark:border-slate-800 max-w-md w-full p-5 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-teal-50 dark:bg-teal-950 text-teal-600 flex items-center justify-center">
                  <Clock className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-bold text-sm text-slate-900 dark:text-white">
                    Update Timecard: {selectedStaffRecord.staffName}
                  </h3>
                  <p className="text-[11px] text-slate-400">Date: {selectedDate}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsClockModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleClockSubmit} className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block mb-1">
                    Clock In Time
                  </label>
                  <input
                    type="time"
                    value={clockForm.checkInTime}
                    onChange={e => setClockForm({ ...clockForm, checkInTime: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs font-mono text-slate-900 dark:text-white focus:outline-none focus:border-teal-500"
                  />
                </div>

                <div>
                  <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block mb-1">
                    Clock Out Time
                  </label>
                  <input
                    type="time"
                    value={clockForm.checkOutTime}
                    onChange={e => setClockForm({ ...clockForm, checkOutTime: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs font-mono text-slate-900 dark:text-white focus:outline-none focus:border-teal-500"
                  />
                </div>
              </div>

              <div>
                <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block mb-1">
                  Status
                </label>
                <select
                  value={clockForm.status}
                  onChange={e => setClockForm({ ...clockForm, status: e.target.value as any })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-teal-500 cursor-pointer"
                >
                  <option value="present">Present (Full Day)</option>
                  <option value="late">Late Arrival</option>
                  <option value="half_day">Half Day</option>
                  <option value="on_leave">Approved Leave</option>
                  <option value="absent">Absent</option>
                </select>
              </div>

              <div>
                <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block mb-1">
                  Notes
                </label>
                <textarea
                  rows={2}
                  value={clockForm.notes}
                  onChange={e => setClockForm({ ...clockForm, notes: e.target.value })}
                  placeholder="e.g. Overtime for emergency extraction..."
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-teal-500 resize-none"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsClockModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs text-slate-600 font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="px-5 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-bold text-xs shadow-xs transition cursor-pointer flex items-center gap-1.5 disabled:opacity-40"
                >
                  {isSubmitting ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
                  <span>Save Attendance</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

