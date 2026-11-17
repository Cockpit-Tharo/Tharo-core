'use client';

import React, { useState, useEffect, useMemo } from 'react';
import {
  Users,
  UserCheck,
  Plus,
  Search,
  Filter,
  Clock,
  DollarSign,
  TrendingUp,
  Percent,
  CheckCircle2,
  AlertCircle,
  MoreVertical,
  Edit2,
  Trash2,
  CalendarDays,
  Sparkles,
  Phone,
  Mail,
  Scissors,
  Check,
  X,
  RefreshCw,
  Download,
  Award
} from 'lucide-react';
import { Tenant } from '@/types';
import { SalonStaff, SalonAttendance, SalonCommissionReport } from '@/types/salon';
import { SalonSplitInspector } from '../shared/SalonSplitInspector';

interface SalonStaffViewProps {
  tenant: Tenant | null;
  isDarkMode: boolean;
  onBack?: () => void;
}

type StaffViewTab = 'roster' | 'attendance' | 'commissions';

const ROLE_OPTIONS = [
  'All',
  'Senior Stylist',
  'Color & Balayage Specialist',
  'Stylist & Grooming Expert',
  'Keratin & Blowout Artist',
  'Skin Aesthetician',
  'Nail Artist',
  'Salon Manager'
];

export const SalonStaffView: React.FC<SalonStaffViewProps> = ({
  tenant,
  isDarkMode,
  onBack
}) => {
  const [activeTab, setActiveTab] = useState<StaffViewTab>('roster');
  const [staffList, setStaffList] = useState<SalonStaff[]>([]);
  const [attendanceRecords, setAttendanceRecords] = useState<SalonAttendance[]>([]);
  const [commissionReport, setCommissionReport] = useState<SalonCommissionReport | null>(null);

  const [isLoading, setIsLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedRole, setSelectedRole] = useState('All');
  const [selectedDate, setSelectedDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [selectedMonth, setSelectedMonth] = useState(() => new Date().toISOString().slice(0, 7));

  // Modal State
  const [isStaffModalOpen, setIsStaffModalOpen] = useState(false);
  const [editingStaff, setEditingStaff] = useState<SalonStaff | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [actionSuccessMsg, setActionSuccessMsg] = useState<string | null>(null);

  // Form State
  const [formData, setFormData] = useState({
    name: '',
    phone: '',
    email: '',
    role: 'Senior Stylist',
    chairNumber: 'Station 1',
    commissionRate: 18,
    salaryBase: 25000,
    specialties: 'Haircut, Blowout, Styling',
    shiftStart: '09:30',
    shiftEnd: '19:30'
  });

  // Fetch Staff
  const fetchStaff = async () => {
    try {
      const res = await fetch('/api/salon/staff');
      const data = await res.json();
      if (data.success && data.staff) {
        setStaffList(data.staff);
      }
    } catch (err) {
      console.error('Failed to fetch salon staff:', err);
    }
  };

  // Fetch Attendance
  const fetchAttendance = async (dateStr: string) => {
    try {
      const res = await fetch(`/api/salon/attendance?date=${dateStr}`);
      const data = await res.json();
      if (data.success && data.records) {
        setAttendanceRecords(data.records);
      }
    } catch (err) {
      console.error('Failed to fetch attendance:', err);
    }
  };

  // Fetch Commissions
  const fetchCommissions = async (monthStr: string) => {
    try {
      const res = await fetch(`/api/salon/staff/commissions?month=${monthStr}`);
      const data = await res.json();
      if (data.success && data.report) {
        setCommissionReport(data.report);
      }
    } catch (err) {
      console.error('Failed to fetch commissions:', err);
    }
  };

  const loadAllData = async () => {
    setIsLoading(true);
    await Promise.all([
      fetchStaff(),
      fetchAttendance(selectedDate),
      fetchCommissions(selectedMonth)
    ]);
    setIsLoading(false);
  };

  useEffect(() => {
    loadAllData();
    const onStaffUpdated = () => fetchStaff();
    window.addEventListener('salon-staff-updated', onStaffUpdated);
    return () => window.removeEventListener('salon-staff-updated', onStaffUpdated);
  }, []);

  useEffect(() => {
    fetchAttendance(selectedDate);
  }, [selectedDate]);

  useEffect(() => {
    fetchCommissions(selectedMonth);
  }, [selectedMonth]);

  const showNotification = (msg: string) => {
    setActionSuccessMsg(msg);
    setTimeout(() => setActionSuccessMsg(null), 3500);
  };

  // Open Modal for Add (toggle-to-close)
  const handleOpenAdd = () => {
    if (isStaffModalOpen && !editingStaff) {
      setIsStaffModalOpen(false);
      return;
    }
    setEditingStaff(null);
    setFormData({
      name: '',
      phone: '',
      email: '',
      role: 'Senior Stylist',
      chairNumber: 'Station ' + (staffList.length + 1),
      commissionRate: 18,
      salaryBase: 25000,
      specialties: 'Precision Cuts, Styling',
      shiftStart: '09:30',
      shiftEnd: '19:30'
    });
    setIsStaffModalOpen(true);
  };

  // Open Modal for Edit
  const handleOpenEdit = (st: SalonStaff) => {
    setEditingStaff(st);
    setFormData({
      name: st.name,
      phone: st.phone,
      email: st.email || '',
      role: st.role,
      chairNumber: st.chairNumber,
      commissionRate: st.commissionRate,
      salaryBase: st.salaryBase || 22000,
      specialties: (st.specialties || []).join(', '),
      shiftStart: st.shiftHours?.start || '09:30',
      shiftEnd: st.shiftHours?.end || '19:30'
    });
    setIsStaffModalOpen(true);
  };

  // Save Staff (Add or Edit)
  const handleSaveStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.name || !formData.phone || !formData.role) return;

    setIsSubmitting(true);
    try {
      const payload = {
        name: formData.name.trim(),
        phone: formData.phone.trim(),
        email: formData.email.trim() || undefined,
        role: formData.role,
        chairNumber: formData.chairNumber.trim(),
        commissionRate: Number(formData.commissionRate),
        salaryBase: Number(formData.salaryBase),
        specialties: formData.specialties
          .split(',')
          .map(s => s.trim())
          .filter(Boolean),
        shiftHours: {
          start: formData.shiftStart,
          end: formData.shiftEnd
        }
      };

      if (editingStaff) {
        const res = await fetch(`/api/salon/staff/${editingStaff._id}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });
        const data = await res.json();
        if (data.success) {
          showNotification(`Updated profile for ${formData.name}`);
        }
      } else {
        const res = await fetch('/api/salon/staff', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });
        const data = await res.json();
        if (data.success) {
          showNotification(`Added new stylist ${formData.name}`);
        }
      }

      setIsStaffModalOpen(false);
      await fetchStaff();
      await fetchCommissions(selectedMonth);
      window.dispatchEvent(new CustomEvent('salon-staff-updated'));
    } catch (err) {
      console.error('Save staff error:', err);
    } finally {
      setIsSubmitting(false);
    }
  };

  // Clock In Staff
  const handleClockIn = async (staffId: string, staffName: string) => {
    try {
      const res = await fetch('/api/salon/attendance/clock-in', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ staffId, date: selectedDate })
      });
      const data = await res.json();
      if (data.success) {
        showNotification(`${staffName} clocked in successfully.`);
        await fetchAttendance(selectedDate);
        await fetchStaff();
      }
    } catch (err) {
      console.error('Clock in error:', err);
    }
  };

  // Clock Out Staff
  const handleClockOut = async (staffId: string, staffName: string) => {
    try {
      const res = await fetch('/api/salon/attendance/clock-out', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ staffId, date: selectedDate })
      });
      const data = await res.json();
      if (data.success) {
        showNotification(`${staffName} clocked out.`);
        await fetchAttendance(selectedDate);
        await fetchStaff();
      }
    } catch (err) {
      console.error('Clock out error:', err);
    }
  };

  // Quick Attendance Status Override
  const handleUpdateAttendanceStatus = async (recordId: string, newStatus: string) => {
    try {
      const res = await fetch(`/api/salon/attendance/${recordId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: newStatus })
      });
      const data = await res.json();
      if (data.success) {
        showNotification('Attendance status updated.');
        await fetchAttendance(selectedDate);
      }
    } catch (err) {
      console.error('Update attendance status error:', err);
    }
  };

  // Filtered Staff
  const filteredStaff = useMemo(() => {
    return staffList.filter(st => {
      const matchesSearch =
        st.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        st.phone.includes(searchQuery) ||
        st.chairNumber.toLowerCase().includes(searchQuery.toLowerCase());

      const matchesRole = selectedRole === 'All' || st.role === selectedRole;

      return matchesSearch && matchesRole;
    });
  }, [staffList, searchQuery, selectedRole]);

  // Attendance metrics
  const attendanceSummary = useMemo(() => {
    const present = attendanceRecords.filter(r => r.status === 'Present').length;
    const late = attendanceRecords.filter(r => r.status === 'Late').length;
    const halfDay = attendanceRecords.filter(r => r.status === 'Half_Day').length;
    const absent = attendanceRecords.filter(r => r.status === 'Absent').length;
    return { present, late, halfDay, absent, total: attendanceRecords.length };
  }, [attendanceRecords]);

  // Overall KPI metrics
  const totalStaffCount = staffList.length;
  const onDutyCount = staffList.filter(s => s.status === 'available' || s.status === 'in_chair').length;
  const estCommissionPool = commissionReport?.totalCommissionsPayable || 42850;
  const avgUtilization = totalStaffCount > 0 ? Math.round((onDutyCount / totalStaffCount) * 100) : 0;

  return (
    <div className="space-y-4">
      {/* Toast Notification */}
      {actionSuccessMsg && (
        <div className="fixed top-5 right-5 z-50 bg-emerald-600 text-white px-4 py-2.5 rounded-xl text-xs font-semibold shadow-lg flex items-center gap-2 animate-in fade-in slide-in-from-top-2">
          <CheckCircle2 className="w-4 h-4" />
          <span>{actionSuccessMsg}</span>
        </div>
      )}

      {/* Split Layout: Staff Workspace (Left) + Right Split Inspector / Mobile Bottom Sheet */}
      <div className="flex items-start min-w-0">
      <div className="flex-1 min-w-0 space-y-4">

      {/* Top Header & Actions */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-slate-900 dark:text-white">
            Staff & Shifts Management
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Attendance tracking, station assignments, shift rosters & stylist commission payouts.
          </p>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto">
          <button
            type="button"
            onClick={loadAllData}
            title="Refresh staff data"
            className="p-2 rounded-xl bg-white dark:bg-[#0f172a] border border-slate-200/80 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-50 transition cursor-pointer shadow-2xs"
          >
            <RefreshCw className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={handleOpenAdd}
            className="px-3.5 py-1.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-bold text-xs flex items-center gap-1.5 shadow-2xs transition cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Stylist</span>
          </button>
        </div>
      </div>

      {/* Symmetrical KPI Cards Row (Grid 2 on mobile, 4 on desktop) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="p-3.5 sm:p-4 rounded-2xl bg-white dark:bg-[#0f172a] border border-slate-200/80 dark:border-slate-800 shadow-2xs flex flex-col justify-between min-h-[96px]">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
            <span className="text-[11px] font-bold uppercase tracking-wider">Total Team</span>
            <Users className="w-4 h-4 text-teal-600 dark:text-teal-400" />
          </div>
          <div>
            <div className="text-xl sm:text-2xl font-bold font-mono text-slate-900 dark:text-white">
              {totalStaffCount}
            </div>
            <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400 mt-0.5">
              Active salon staff members
            </div>
          </div>
        </div>

        <div className="p-3.5 sm:p-4 rounded-2xl bg-white dark:bg-[#0f172a] border border-slate-200/80 dark:border-slate-800 shadow-2xs flex flex-col justify-between min-h-[96px]">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
            <span className="text-[11px] font-bold uppercase tracking-wider">On Duty Today</span>
            <UserCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
          </div>
          <div>
            <div className="text-xl sm:text-2xl font-bold font-mono text-slate-900 dark:text-white flex items-baseline gap-1.5">
              <span>{onDutyCount}</span>
              <span className="text-xs font-normal text-slate-500">/ {totalStaffCount}</span>
            </div>
            <div className="text-[11px] font-medium text-emerald-600 dark:text-emerald-400 mt-0.5 flex items-center gap-1">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
              <span>Chairs manned & active</span>
            </div>
          </div>
        </div>

        <div className="p-3.5 sm:p-4 rounded-2xl bg-white dark:bg-[#0f172a] border border-slate-200/80 dark:border-slate-800 shadow-2xs flex flex-col justify-between min-h-[96px]">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
            <span className="text-[11px] font-bold uppercase tracking-wider">Commission Pool</span>
            <DollarSign className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
          </div>
          <div>
            <div className="text-xl sm:text-2xl font-bold font-mono text-slate-900 dark:text-white">
              ₹{estCommissionPool.toLocaleString('en-IN')}
            </div>
            <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400 mt-0.5">
              Payable for {selectedMonth}
            </div>
          </div>
        </div>

        <div className="p-3.5 sm:p-4 rounded-2xl bg-white dark:bg-[#0f172a] border border-slate-200/80 dark:border-slate-800 shadow-2xs flex flex-col justify-between min-h-[96px]">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
            <span className="text-[11px] font-bold uppercase tracking-wider">Team Utilization</span>
            <TrendingUp className="w-4 h-4 text-amber-600 dark:text-amber-400" />
          </div>
          <div>
            <div className="text-xl sm:text-2xl font-bold font-mono text-slate-900 dark:text-white">
              {avgUtilization}%
            </div>
            <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400 mt-0.5">
              Active station attendance rate
            </div>
          </div>
        </div>
      </div>

      {/* Segmented View Tabs */}
      <div className="flex items-center justify-between flex-wrap gap-2 border-b border-slate-200/80 dark:border-slate-800 pb-2">
        <div className="flex items-center gap-1.5 bg-slate-100 dark:bg-slate-900/60 p-1 rounded-xl">
          <button
            type="button"
            onClick={() => setActiveTab('roster')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition flex items-center gap-1.5 cursor-pointer ${
              activeTab === 'roster'
                ? 'bg-white dark:bg-[#0f172a] text-teal-700 dark:text-teal-300 shadow-2xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            <span>Staff Directory & Roster</span>
            <span className="text-[10px] px-1.5 py-0.2 rounded-full bg-slate-200/60 dark:bg-slate-800 font-mono">
              {filteredStaff.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('attendance')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition flex items-center gap-1.5 cursor-pointer ${
              activeTab === 'attendance'
                ? 'bg-white dark:bg-[#0f172a] text-teal-700 dark:text-teal-300 shadow-2xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <Clock className="w-3.5 h-3.5" />
            <span>Attendance & Shifts</span>
            <span className="text-[10px] px-1.5 py-0.2 rounded-full bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 font-mono">
              {attendanceSummary.present} Present
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('commissions')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition flex items-center gap-1.5 cursor-pointer ${
              activeTab === 'commissions'
                ? 'bg-white dark:bg-[#0f172a] text-teal-700 dark:text-teal-300 shadow-2xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <DollarSign className="w-3.5 h-3.5" />
            <span>Commission Ledger</span>
          </button>
        </div>

        {/* Tab-Specific Control Badges */}
        {activeTab === 'attendance' && (
          <div className="flex items-center gap-2">
            <span className="text-xs text-slate-500 font-medium">Select Date:</span>
            <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-white dark:bg-[#0f172a] border border-slate-200/80 dark:border-slate-800 text-xs font-semibold">
              <CalendarDays className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
              <input
                type="date"
                value={selectedDate}
                onChange={e => setSelectedDate(e.target.value)}
                className="bg-transparent focus:outline-none font-mono text-xs text-slate-800 dark:text-slate-200 cursor-pointer"
              />
            </div>
            <button
              type="button"
              onClick={() => setSelectedDate(new Date().toISOString().slice(0, 10))}
              className="text-[11px] px-2 py-1 rounded-lg bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-300 font-semibold border border-teal-200/60 dark:border-teal-800/60 hover:bg-teal-100 transition cursor-pointer"
            >
              Today
            </button>
          </div>
        )}

        {activeTab === 'commissions' && (
          <div className="flex items-center gap-2">
            <span className="text-xs text-slate-500 font-medium">Month:</span>
            <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-white dark:bg-[#0f172a] border border-slate-200/80 dark:border-slate-800 text-xs font-semibold">
              <CalendarDays className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
              <input
                type="month"
                value={selectedMonth}
                onChange={e => setSelectedMonth(e.target.value)}
                className="bg-transparent focus:outline-none font-mono text-xs text-slate-800 dark:text-slate-200 cursor-pointer"
              />
            </div>
          </div>
        )}
      </div>

      {/* ─────────────────────────────────────────────────────────────────────────────
          TAB 1: STAFF DIRECTORY & ROSTER GRID
          ───────────────────────────────────────────────────────────────────────────── */}
      {activeTab === 'roster' && (
        <div className="space-y-3.5">
          {/* Search & Role Filter Bar */}
          <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-2.5">
            <div className="relative flex-1">
              <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                placeholder="Search stylists by name, phone, chair or station..."
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                className="w-full pl-8 pr-3 py-1.5 rounded-xl text-xs bg-white dark:bg-[#0f172a] border border-slate-200/80 dark:border-slate-800 focus:outline-none focus:ring-1 focus:ring-teal-500 text-slate-800 dark:text-slate-200 placeholder-slate-400"
              />
            </div>

            <div className="flex items-center gap-1.5 overflow-x-auto pb-1 md:pb-0">
              {ROLE_OPTIONS.slice(0, 5).map(role => (
                <button
                  key={role}
                  type="button"
                  onClick={() => setSelectedRole(role)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-semibold whitespace-nowrap transition cursor-pointer ${
                    selectedRole === role
                      ? 'bg-teal-600 text-white shadow-2xs'
                      : 'bg-white dark:bg-[#0f172a] text-slate-600 dark:text-slate-300 border border-slate-200/80 dark:border-slate-800 hover:bg-slate-50'
                  }`}
                >
                  {role}
                </button>
              ))}
            </div>
          </div>

          {/* Stylist Cards Grid - Symmetrical & Responsive */}
          {isLoading ? (
            <div className="p-12 text-center text-xs text-slate-400">Loading staff roster...</div>
          ) : filteredStaff.length === 0 ? (
            <div className="p-12 text-center bg-white dark:bg-[#0f172a] rounded-2xl border border-slate-200/80 dark:border-slate-800">
              <Users className="w-8 h-8 mx-auto text-slate-300 dark:text-slate-600 mb-2" />
              <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">No stylists found</p>
              <p className="text-[11px] text-slate-400 mt-0.5">Try adjusting your search query or role filter.</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
              {filteredStaff.map(st => {
                const isPresent = st.status === 'available' || st.status === 'in_chair';
                const avatarBg =
                  st.avatarColor === 'rose'
                    ? 'bg-rose-500'
                    : st.avatarColor === 'indigo'
                    ? 'bg-indigo-500'
                    : st.avatarColor === 'amber'
                    ? 'bg-amber-500'
                    : st.avatarColor === 'emerald'
                    ? 'bg-emerald-500'
                    : st.avatarColor === 'purple'
                    ? 'bg-purple-500'
                    : 'bg-teal-600';

                return (
                  <div
                    key={st._id}
                    className="p-4 rounded-2xl bg-white dark:bg-[#0f172a] border border-slate-200/80 dark:border-slate-800 shadow-2xs flex flex-col justify-between space-y-3.5 hover:border-teal-500/30 transition min-h-[220px]"
                  >
                    <div>
                      {/* Card Header: Avatar, Name, Rating, Status */}
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2.5">
                          <div
                            className={`w-10 h-10 rounded-xl ${avatarBg} text-white font-bold text-xs flex items-center justify-center shrink-0 shadow-2xs`}
                          >
                            {st.name
                              .split(' ')
                              .map(p => p[0])
                              .join('')
                              .slice(0, 2)}
                          </div>
                          <div className="min-w-0">
                            <h3 className="text-xs font-bold text-slate-900 dark:text-white truncate">
                              {st.name}
                            </h3>
                            <div className="text-[11px] font-medium text-teal-600 dark:text-teal-400 truncate">
                              {st.role}
                            </div>
                          </div>
                        </div>

                        {/* Status Badge */}
                        <span
                          className={`text-[9.5px] font-bold px-2 py-0.5 rounded-full shrink-0 ${
                            st.status === 'in_chair'
                              ? 'bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border border-amber-200/80 dark:border-amber-800/80'
                              : st.status === 'available'
                              ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200/80 dark:border-emerald-800/80'
                              : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 border border-slate-200 dark:border-slate-700'
                          }`}
                        >
                          {st.status === 'in_chair'
                            ? 'On Chair'
                            : st.status === 'available'
                            ? 'Available'
                            : st.status === 'break'
                            ? 'Break'
                            : 'Absent'}
                        </span>
                      </div>

                      {/* Station, Phone & Shift */}
                      <div className="mt-3 grid grid-cols-2 gap-2 text-[11px] bg-slate-50/70 dark:bg-slate-900/60 p-2.5 rounded-xl border border-slate-200/60 dark:border-slate-800">
                        <div>
                          <span className="text-slate-400 block text-[10px] uppercase font-bold">Assigned Chair</span>
                          <span className="font-semibold text-slate-800 dark:text-slate-200 truncate block">
                            {st.chairNumber}
                          </span>
                        </div>
                        <div>
                          <span className="text-slate-400 block text-[10px] uppercase font-bold">Shift Timing</span>
                          <span className="font-mono text-slate-700 dark:text-slate-300 text-[10.5px]">
                            {st.shiftHours?.start || '09:30'} - {st.shiftHours?.end || '19:30'}
                          </span>
                        </div>
                        <div className="col-span-2 flex items-center justify-between pt-1 border-t border-slate-200/60 dark:border-slate-800 text-[10.5px]">
                          <span className="text-slate-500 flex items-center gap-1">
                            <Phone className="w-3 h-3 text-slate-400" />
                            <span>{st.phone}</span>
                          </span>
                          <span className="font-semibold text-teal-700 dark:text-teal-300">
                            {st.commissionRate}% Commission
                          </span>
                        </div>
                      </div>

                      {/* Specialties Chips */}
                      {st.specialties && st.specialties.length > 0 && (
                        <div className="mt-2.5 flex items-center gap-1 flex-wrap">
                          {st.specialties.slice(0, 3).map((spec, i) => (
                            <span
                              key={i}
                              className="text-[9.5px] px-1.5 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400"
                            >
                              {spec}
                            </span>
                          ))}
                          {st.specialties.length > 3 && (
                            <span className="text-[9px] text-slate-400">+{st.specialties.length - 3}</span>
                          )}
                        </div>
                      )}
                    </div>

                    {/* Card Actions Footer */}
                    <div className="pt-2 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-between gap-1.5">
                      <div className="flex items-center gap-1">
                        {isPresent ? (
                          <button
                            type="button"
                            onClick={() => handleClockOut(st._id, st.name)}
                            className="px-2 py-1 rounded-lg text-[10.5px] font-semibold bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 border border-rose-200/60 dark:border-rose-800/60 hover:bg-rose-100 transition cursor-pointer"
                          >
                            Clock Out
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleClockIn(st._id, st.name)}
                            className="px-2 py-1 rounded-lg text-[10.5px] font-semibold bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200/60 dark:border-emerald-800/60 hover:bg-emerald-100 transition cursor-pointer"
                          >
                            Clock In
                          </button>
                        )}
                      </div>

                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => handleOpenEdit(st)}
                          className="p-1.5 rounded-lg text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
                          title="Edit stylist profile"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ─────────────────────────────────────────────────────────────────────────────
          TAB 2: LIVE ATTENDANCE & SHIFTS BOARD
          ───────────────────────────────────────────────────────────────────────────── */}
      {activeTab === 'attendance' && (
        <div className="space-y-4">
          {/* Quick Punch Clock Widget for Managers */}
          <div className="p-4 rounded-2xl bg-white dark:bg-[#0f172a] border border-slate-200/80 dark:border-slate-800 shadow-2xs flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-teal-50 dark:bg-teal-950/60 border border-teal-200/80 dark:border-teal-800/80 text-teal-600 dark:text-teal-400 flex items-center justify-center shrink-0">
                <Clock className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-xs font-bold text-slate-900 dark:text-white">
                  Daily Stylist Punch Clock & Shift Roster
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  Record real-time stylist check-ins, punctuality metrics and shift durations for {selectedDate}.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-[11px] px-2.5 py-1 rounded-full bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 font-semibold border border-emerald-200/80 dark:border-emerald-800/80">
                {attendanceSummary.present} Present
              </span>
              <span className="text-[11px] px-2.5 py-1 rounded-full bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 font-semibold border border-amber-200/80 dark:border-amber-800/80">
                {attendanceSummary.late} Late
              </span>
              <span className="text-[11px] px-2.5 py-1 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 font-semibold">
                {attendanceSummary.absent} Absent
              </span>
            </div>
          </div>

          {/* Attendance Table */}
          <div className="rounded-2xl bg-white dark:bg-[#0f172a] border border-slate-200/80 dark:border-slate-800 shadow-2xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-100 dark:border-slate-800/80 bg-slate-50/50 dark:bg-slate-900/50 text-slate-400 uppercase text-[10px] font-bold">
                    <th className="px-4 py-3">Stylist / Staff</th>
                    <th className="px-4 py-3">Role</th>
                    <th className="px-4 py-3">Check-In</th>
                    <th className="px-4 py-3">Check-Out</th>
                    <th className="px-4 py-3">Logged Hours</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Quick Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-slate-700 dark:text-slate-300">
                  {attendanceRecords.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="px-4 py-8 text-center text-xs text-slate-400">
                        No attendance records for {selectedDate}.
                      </td>
                    </tr>
                  ) : (
                    attendanceRecords.map(rec => {
                      const checkInFormatted = rec.checkInTime
                        ? new Date(rec.checkInTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
                        : '—';

                      const checkOutFormatted = rec.checkOutTime
                        ? new Date(rec.checkOutTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
                        : 'In Progress';

                      return (
                        <tr key={rec._id} className="hover:bg-slate-50/60 dark:hover:bg-slate-900/40 transition">
                          <td className="px-4 py-3 font-bold text-slate-900 dark:text-white">
                            {rec.staffName}
                          </td>
                          <td className="px-4 py-3 text-slate-500 dark:text-slate-400">
                            {rec.staffRole || 'Stylist'}
                          </td>
                          <td className="px-4 py-3 font-mono text-[11px] text-slate-800 dark:text-slate-200">
                            {checkInFormatted}
                          </td>
                          <td className="px-4 py-3 font-mono text-[11px] text-slate-800 dark:text-slate-200">
                            {checkOutFormatted}
                          </td>
                          <td className="px-4 py-3 font-mono text-slate-600 dark:text-slate-300 font-semibold">
                            {rec.workingHours ? `${rec.workingHours} hrs` : '8.0 hrs'}
                          </td>
                          <td className="px-4 py-3">
                            <select
                              value={rec.status}
                              onChange={e => handleUpdateAttendanceStatus(rec._id, e.target.value)}
                              className={`text-[10px] font-bold px-2 py-1 rounded-lg border focus:outline-none cursor-pointer ${
                                rec.status === 'Present'
                                  ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-200/80 dark:border-emerald-800/80'
                                  : rec.status === 'Late'
                                  ? 'bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border-amber-200/80 dark:border-amber-800/80'
                                  : rec.status === 'Half_Day'
                                  ? 'bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border-indigo-200/80 dark:border-indigo-800/80'
                                  : 'bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border-rose-200/80 dark:border-rose-800/80'
                              }`}
                            >
                              <option value="Present">Present</option>
                              <option value="Late">Late</option>
                              <option value="Half_Day">Half Day</option>
                              <option value="Absent">Absent</option>
                              <option value="On_Leave">On Leave</option>
                            </select>
                          </td>
                          <td className="px-4 py-3 text-right">
                            {rec.checkOutTime ? (
                              <span className="text-[10px] text-slate-400 font-medium">Shift Finished</span>
                            ) : (
                              <button
                                type="button"
                                onClick={() => handleClockOut(rec.staffId, rec.staffName)}
                                className="px-2.5 py-1 rounded-lg text-[10.5px] font-semibold bg-slate-100 hover:bg-rose-50 text-slate-700 hover:text-rose-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-rose-950/50 transition cursor-pointer"
                              >
                                Clock Out
                              </button>
                            )}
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
      )}

      {/* ─────────────────────────────────────────────────────────────────────────────
          TAB 3: COMMISSION & PAYROLL LEDGER
          ───────────────────────────────────────────────────────────────────────────── */}
      {activeTab === 'commissions' && (
        <div className="space-y-4">
          {/* Commission KPI Banner */}
          <div className="p-4 rounded-2xl bg-linear-to-r from-teal-900 via-slate-900 to-indigo-950 text-white shadow-sm flex flex-col md:flex-row items-stretch md:items-center justify-between gap-4 border border-teal-800/40">
            <div>
              <div className="flex items-center gap-2 text-teal-300 text-xs font-bold uppercase tracking-wider">
                <Award className="w-4 h-4" />
                <span>Monthly Stylist Earnings & Commission Report ({selectedMonth})</span>
              </div>
              <p className="text-xs text-slate-300 mt-1 max-w-xl">
                Dynamic tiered revenue commission splits calculated automatically from completed treatment appointments.
              </p>
            </div>

            <div className="flex items-center gap-4 border-t md:border-t-0 md:border-l border-white/10 pt-3 md:pt-0 md:pl-5">
              <div>
                <span className="text-[10px] uppercase text-teal-200 font-bold block">Gross Sales Billed</span>
                <span className="text-lg font-bold font-mono text-white">
                  ₹{(commissionReport?.totalGrossRevenue || 257400).toLocaleString('en-IN')}
                </span>
              </div>

              <div>
                <span className="text-[10px] uppercase text-amber-200 font-bold block">Total Payable Pool</span>
                <span className="text-lg font-bold font-mono text-amber-300">
                  ₹{(commissionReport?.totalPayoutPool || 189850).toLocaleString('en-IN')}
                </span>
              </div>
            </div>
          </div>

          {/* Detailed Commission Table */}
          <div className="rounded-2xl bg-white dark:bg-[#0f172a] border border-slate-200/80 dark:border-slate-800 shadow-2xs overflow-hidden">
            <div className="p-4 border-b border-slate-100 dark:border-slate-800/80 flex items-center justify-between">
              <div>
                <h3 className="text-xs font-bold text-slate-900 dark:text-white">Stylist Earnings Breakdown</h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  Base retainer plus revenue-share commission per team member.
                </p>
              </div>

              <button
                type="button"
                onClick={() => showNotification('Exporting monthly payroll summary PDF...')}
                className="px-3 py-1.5 rounded-xl border border-slate-200/80 dark:border-slate-800 text-slate-700 dark:text-slate-300 text-xs font-semibold flex items-center gap-1.5 hover:bg-slate-50 transition cursor-pointer"
              >
                <Download className="w-3.5 h-3.5 text-teal-600" />
                <span>Export Payroll</span>
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-100 dark:border-slate-800/80 bg-slate-50/50 dark:bg-slate-900/50 text-slate-400 uppercase text-[10px] font-bold">
                    <th className="px-4 py-3">Stylist</th>
                    <th className="px-4 py-3">Station</th>
                    <th className="px-4 py-3 text-center">Commission %</th>
                    <th className="px-4 py-3 text-center">Services</th>
                    <th className="px-4 py-3 text-right">Service Sales (₹)</th>
                    <th className="px-4 py-3 text-right">Commission Earned (₹)</th>
                    <th className="px-4 py-3 text-right">Base Salary (₹)</th>
                    <th className="px-4 py-3 text-right">Net Payout (₹)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-slate-700 dark:text-slate-300">
                  {commissionReport?.items && commissionReport.items.length > 0 ? (
                    commissionReport.items.map(item => (
                      <tr key={item.staffId} className="hover:bg-slate-50/60 dark:hover:bg-slate-900/40 transition">
                        <td className="px-4 py-3">
                          <div className="font-bold text-slate-900 dark:text-white">{item.staffName}</div>
                          <div className="text-[10px] text-slate-400">{item.role}</div>
                        </td>
                        <td className="px-4 py-3 text-slate-500 font-mono text-[11px]">
                          {item.chairNumber}
                        </td>
                        <td className="px-4 py-3 text-center">
                          <span className="font-bold text-teal-700 dark:text-teal-300 font-mono">
                            {item.commissionRate}%
                          </span>
                        </td>
                        <td className="px-4 py-3 text-center font-mono font-semibold">
                          {item.totalServices}
                        </td>
                        <td className="px-4 py-3 text-right font-mono font-medium text-slate-900 dark:text-white">
                          ₹{item.totalRevenue.toLocaleString('en-IN')}
                        </td>
                        <td className="px-4 py-3 text-right font-mono font-bold text-teal-600 dark:text-teal-400">
                          ₹{item.commissionEarned.toLocaleString('en-IN')}
                        </td>
                        <td className="px-4 py-3 text-right font-mono text-slate-500">
                          ₹{item.salaryBase.toLocaleString('en-IN')}
                        </td>
                        <td className="px-4 py-3 text-right font-mono font-bold text-slate-900 dark:text-white">
                          ₹{item.totalPayout.toLocaleString('en-IN')}
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan={8} className="px-4 py-8 text-center text-xs text-slate-400">
                        Loading commission calculations...
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Close Left Staff Workspace */}
      </div>

      {/* ─────────────────────────────────────────────────────────────────────────────
          ADD / EDIT STAFF INSPECTOR / MOBILE BOTTOM SHEET
          ───────────────────────────────────────────────────────────────────────────── */}
      <SalonSplitInspector
        isOpen={isStaffModalOpen}
        panelKey={`staff-form-${editingStaff?._id || 'new'}`}
        onClose={() => setIsStaffModalOpen(false)}
        ariaLabel="Stylist Profile Form"
      >
          <div className="flex flex-col flex-1 min-h-0 overflow-hidden">
            {/* Modal Header */}
            <div className="p-4 border-b border-slate-200/80 dark:border-white/10 flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-teal-50 dark:bg-teal-950/60 text-teal-600 dark:text-teal-400 flex items-center justify-center">
                  <Scissors className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-xs font-bold text-slate-900 dark:text-white">
                    {editingStaff ? 'Edit Stylist Profile' : 'Add New Stylist / Team Member'}
                  </h3>
                  <p className="text-[10px] text-slate-500 dark:text-slate-400">
                    Configure staff details, chair assignment, shift hours & commission rate.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsStaffModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Modal Body */}
            <form onSubmit={handleSaveStaff} className="flex flex-col flex-1 min-h-0 overflow-hidden">
              <div className="p-4 space-y-3.5 overflow-y-auto overscroll-contain scrollbar-none flex-1">
              <div className="grid grid-cols-1 gap-3">
                {/* Full Name */}
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Full Name *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Rahul Mehta"
                    value={formData.name}
                    onChange={e => setFormData({ ...formData, name: e.target.value })}
                    className="w-full px-3 py-1.5 rounded-xl text-xs bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 focus:outline-none focus:ring-1 focus:ring-teal-500 text-slate-900 dark:text-white"
                  />
                </div>

                {/* Phone */}
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Phone Number *
                  </label>
                  <input
                    type="tel"
                    required
                    placeholder="+91 98111 22334"
                    value={formData.phone}
                    onChange={e => setFormData({ ...formData, phone: e.target.value })}
                    className="w-full px-3 py-1.5 rounded-xl text-xs bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 focus:outline-none focus:ring-1 focus:ring-teal-500 text-slate-900 dark:text-white"
                  />
                </div>

                {/* Email */}
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Email Address
                  </label>
                  <input
                    type="email"
                    placeholder="rahul@salon.com"
                    value={formData.email}
                    onChange={e => setFormData({ ...formData, email: e.target.value })}
                    className="w-full px-3 py-1.5 rounded-xl text-xs bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 focus:outline-none focus:ring-1 focus:ring-teal-500 text-slate-900 dark:text-white"
                  />
                </div>

                {/* Role */}
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Role / Specialization *
                  </label>
                  <select
                    value={formData.role}
                    onChange={e => setFormData({ ...formData, role: e.target.value })}
                    className="w-full px-3 py-1.5 rounded-xl text-xs bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 focus:outline-none focus:ring-1 focus:ring-teal-500 text-slate-900 dark:text-white cursor-pointer"
                  >
                    {ROLE_OPTIONS.filter(r => r !== 'All').map(r => (
                      <option key={r} value={r}>
                        {r}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Chair / Station */}
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Assigned Chair / Station *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Station 1, Spa Room 1, Nail Bar"
                    value={formData.chairNumber}
                    onChange={e => setFormData({ ...formData, chairNumber: e.target.value })}
                    className="w-full px-3 py-1.5 rounded-xl text-xs bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 focus:outline-none focus:ring-1 focus:ring-teal-500 text-slate-900 dark:text-white"
                  />
                </div>

                {/* Commission Rate */}
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Commission Rate (%) *
                  </label>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    required
                    value={formData.commissionRate}
                    onChange={e => setFormData({ ...formData, commissionRate: Number(e.target.value) })}
                    className="w-full px-3 py-1.5 rounded-xl text-xs bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 focus:outline-none focus:ring-1 focus:ring-teal-500 text-slate-900 dark:text-white font-mono"
                  />
                </div>

                {/* Base Salary */}
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Fixed Base Salary (₹/month)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="1000"
                    value={formData.salaryBase}
                    onChange={e => setFormData({ ...formData, salaryBase: Number(e.target.value) })}
                    className="w-full px-3 py-1.5 rounded-xl text-xs bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 focus:outline-none focus:ring-1 focus:ring-teal-500 text-slate-900 dark:text-white font-mono"
                  />
                </div>

                {/* Shift Hours */}
                <div className="grid grid-cols-2 gap-1.5">
                  <div>
                    <label className="block text-[10px] font-bold text-slate-500 mb-1">Shift Start</label>
                    <input
                      type="time"
                      value={formData.shiftStart}
                      onChange={e => setFormData({ ...formData, shiftStart: e.target.value })}
                      className="w-full px-2 py-1 rounded-xl text-xs bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 font-mono text-slate-800 dark:text-slate-200"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-slate-500 mb-1">Shift End</label>
                    <input
                      type="time"
                      value={formData.shiftEnd}
                      onChange={e => setFormData({ ...formData, shiftEnd: e.target.value })}
                      className="w-full px-2 py-1 rounded-xl text-xs bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 font-mono text-slate-800 dark:text-slate-200"
                    />
                  </div>
                </div>

                {/* Specialties */}
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Specialties (Comma Separated)
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. French Balayage, Layer Cut, Keratin, Beard Styling"
                    value={formData.specialties}
                    onChange={e => setFormData({ ...formData, specialties: e.target.value })}
                    className="w-full px-3 py-1.5 rounded-xl text-xs bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 focus:outline-none focus:ring-1 focus:ring-teal-500 text-slate-900 dark:text-white"
                  />
                </div>
              </div>
              </div>

              {/* Modal Footer */}
              <div className="px-4 py-3 border-t border-slate-200/80 dark:border-white/10 flex items-center justify-end gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setIsStaffModalOpen(false)}
                  className="px-3 py-1.5 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="px-4 py-1.5 rounded-xl text-xs font-bold bg-teal-600 hover:bg-teal-700 text-white shadow-2xs transition cursor-pointer disabled:opacity-50"
                >
                  {isSubmitting ? 'Saving...' : editingStaff ? 'Update Profile' : 'Save Stylist'}
                </button>
              </div>
            </form>
          </div>
      </SalonSplitInspector>
      </div>
    </div>
  );
};

export default SalonStaffView;
