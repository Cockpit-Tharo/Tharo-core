'use client';

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { MotionConfig, motion, AnimatePresence } from 'framer-motion';
import { Tenant } from '@/types';
import { DentalAttendanceRecord } from '@/types/dental';
import { useBranch } from '@/context/BranchContext';
import { apiClient } from '@/lib/api';
import { BulkCsvImporterModal } from '../migration/BulkCsvImporterModal';
import { DENTAL_INPUT_CLASS, downloadCsvFile } from '../shared/DentalMotionAndUI';
import { DentalSplitInspector } from '../shared/DentalInspectorContext';
import { DentalActionMenu } from '../shared/DentalActionPopover';
import { DentalSelect } from '../shared/DentalSelect';
import {
  Search,
  Calendar,
  CheckCircle2,
  X,
  RefreshCw,
  User,
  Download,
  AlertCircle,
  Plus,
  UserPlus,
  Copy,
  Check,
  Upload,
  LogOut,
  Edit2
} from 'lucide-react';

interface DentalStaffAttendanceViewProps {
  tenant?: Tenant | null;
  isDarkMode?: boolean;
  branchId?: string;
}

const FALLBACK_DENTAL_ROLES = [
  { roleId: 'role_super_admin', name: 'Super Admin' },
  { roleId: 'role_clinic_admin', name: 'Clinic Admin' },
  { roleId: 'role_dentist', name: 'Dentist / Doctor' },
  { roleId: 'role_receptionist', name: 'Receptionist' },
  { roleId: 'role_accountant', name: 'Accountant' }
];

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

function getCurrentTimeHHMM(): string {
  const now = new Date();
  return `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
}

export const DentalStaffAttendanceView: React.FC<DentalStaffAttendanceViewProps> = ({
  branchId: propBranchId
}) => {
  const { selectedBranchId, branches, staff, roles, inviteStaff, refreshStaff } = useBranch();
  const activeBranchId = propBranchId || selectedBranchId || 'branch_calicut';

  const [selectedDate, setSelectedDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [records, setRecords] = useState<DentalAttendanceRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');

  // Inspector & CSV Import Modal State
  const [inspectorMode, setInspectorMode] = useState<'clock' | 'invite' | null>(null);
  const [isImportModalOpen, setIsImportModalOpen] = useState(false);

  const inviteRoleOptions = useMemo(() => {
    if (roles && roles.length > 0) {
      return roles.map(r => ({ roleId: r.roleId || r.id, name: r.name }));
    }
    return FALLBACK_DENTAL_ROLES;
  }, [roles]);

  // Invite Staff State
  const [inviteForm, setInviteForm] = useState({
    name: '',
    email: '',
    mobile: '+91 ',
    designation: '',
    roleId: 'role_dentist',
    roleName: 'Dentist / Doctor',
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

  // Clock / Shift State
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

  const handleOpenClockInspector = (rec: DentalAttendanceRecord) => {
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
    setInspectorMode('clock');
  };

  const handleOpenNewShiftInspector = () => {
    setSelectedStaffRecord(null);
    const branchStaff = staff.filter(
      s => activeBranchId === 'all' || s.branchId === activeBranchId || s.branchId === 'all'
    );
    const first = branchStaff[0];
    setClockForm({
      staffId: first?.staffId || first?.id || '',
      staffName: first?.name || '',
      role: first?.designation || first?.roleName || 'Clinical Staff',
      checkInTime: '09:00',
      checkOutTime: '18:00',
      status: 'present',
      notes: ''
    });
    setInspectorMode('clock');
  };

  const handleOpenInviteInspector = () => {
    const defaultRole =
      inviteRoleOptions.find(r => r.roleId === 'role_dentist') || inviteRoleOptions[0];
    setInviteResultUrl(null);
    setCopiedInvite(false);
    setInviteForm({
      name: '',
      email: '',
      mobile: '+91 ',
      designation: '',
      roleId: defaultRole?.roleId || 'role_dentist',
      roleName: defaultRole?.name || 'Dentist / Doctor',
      branchId: activeBranchId === 'all' ? 'branch_calicut' : activeBranchId
    });
    setInspectorMode('invite');
  };

  const handleSelectRosterMember = (memberId: string) => {
    const member = staff.find(s => (s.staffId || s.id) === memberId);
    if (!member) return;
    setClockForm(prev => ({
      ...prev,
      staffId: member.staffId || member.id,
      staffName: member.name,
      role: member.designation || member.roleName || 'Clinical Staff'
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

    const isNonWorkingStatus =
      clockForm.status === 'on_leave' || clockForm.status === 'absent';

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
          checkInTime: isNonWorkingStatus ? '' : clockForm.checkInTime,
          checkOutTime: isNonWorkingStatus ? '' : clockForm.checkOutTime,
          status: clockForm.status,
          notes: clockForm.notes
        })
      });
      setInspectorMode(null);
      showNotice('success', `Saved timecard for ${targetStaffName}`);
      fetchAttendance();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Could not record attendance';
      showNotice('error', msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleQuickClockAction = async (
    rec: DentalAttendanceRecord,
    action: 'mark_present' | 'clock_out'
  ) => {
    const writeBranchId =
      rec.branchId ||
      (activeBranchId !== 'all'
        ? activeBranchId
        : branches[0]?.id || branches[0]?.branchId || 'branch_calicut');
    const nowHHMM = getCurrentTimeHHMM();

    try {
      await apiClient('/api/dental/attendance/clock', {
        method: 'POST',
        body: JSON.stringify({
          branchId: writeBranchId,
          staffId: rec.staffId,
          staffName: rec.staffName,
          role: rec.role,
          date: selectedDate,
          checkInTime:
            action === 'mark_present'
              ? rec.checkInTime || nowHHMM
              : rec.checkInTime || '09:00',
          checkOutTime: action === 'clock_out' ? nowHHMM : rec.checkOutTime || '',
          status:
            action === 'mark_present'
              ? 'present'
              : rec.status === 'on_leave' || rec.status === 'absent'
              ? 'present'
              : rec.status,
          notes: rec.notes || ''
        })
      });
      showNotice(
        'success',
        action === 'mark_present'
          ? `${rec.staffName} marked present`
          : `Clocked out ${rec.staffName} at ${nowHHMM}`
      );
      fetchAttendance();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Could not update attendance';
      showNotice('error', msg);
    }
  };

  const handleInviteSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inviteForm.name.trim() || !inviteForm.email.trim()) {
      showNotice('error', 'Name and email are required');
      return;
    }
    setIsInviting(true);
    try {
      const matchedRole = inviteRoleOptions.find(
        r => r.roleId === inviteForm.roleId || r.name === inviteForm.roleName
      );
      const branchObj = branches.find(
        b => b.id === inviteForm.branchId || b.branchId === inviteForm.branchId
      );
      const roleName = matchedRole?.name || inviteForm.roleName;
      const roleId = matchedRole?.roleId || inviteForm.roleId;

      const res = await inviteStaff({
        name: inviteForm.name.trim(),
        email: inviteForm.email.trim(),
        mobile: inviteForm.mobile.trim(),
        designation: inviteForm.designation.trim() || roleName,
        roleId,
        roleName,
        branchId: inviteForm.branchId,
        branchName: branchObj?.name || 'Active Branch'
      });
      if (!res.success) {
        showNotice('error', res.error || 'Could not dispatch invite');
      } else {
        const origin = typeof window !== 'undefined' ? window.location.origin : '';
        const finalUrl =
          res.inviteUrl ||
          (res.staff?.inviteToken ? `${origin}/accept-invite?token=${res.staff.inviteToken}` : '');
        setInviteResultUrl(finalUrl);
        showNotice('success', `Invitation created for ${inviteForm.name.trim()}`);
      }
    } finally {
      setIsInviting(false);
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
      r.staffName || '',
      r.role || '',
      r.date || selectedDate,
      r.checkInTime || '',
      r.checkOutTime || '',
      r.totalHours || 0,
      formatAttendanceStatus(r.status || 'present'),
      r.notes || ''
    ]);
    downloadCsvFile(`clinic_attendance_${selectedDate}.csv`, headers, rows);
    showNotice('success', `Exported ${records.length} attendance records to CSV`);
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

  const isOffStatus = clockForm.status === 'on_leave' || clockForm.status === 'absent';

  const inputClass = DENTAL_INPUT_CLASS;

  return (
    <MotionConfig reducedMotion="user">
      <div className="flex items-start">
        <div className="flex-1 min-w-0">
          <div className="@container w-full min-w-0 space-y-4">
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
          <div className="grid grid-cols-2 @[560px]:grid-cols-4 gap-3">
            <div className="p-3.5 rounded-2xl bg-white dark:bg-[#1C1C22] border border-slate-200/80 dark:border-white/[0.08]">
              <span className="text-xs font-medium text-slate-500 dark:text-zinc-400 block">
                Total Staff
              </span>
              <div className="text-xl font-semibold tabular-nums text-slate-900 dark:text-zinc-100 mt-1">
                {totalCount}
              </div>
            </div>

            <div className="p-3.5 rounded-2xl bg-white dark:bg-[#1C1C22] border border-slate-200/80 dark:border-white/[0.08]">
              <span className="text-xs font-medium text-emerald-600 dark:text-emerald-400 block">
                Present in Clinic
              </span>
              <div className="text-xl font-semibold tabular-nums text-emerald-600 dark:text-emerald-400 mt-1">
                {presentCount}
              </div>
            </div>

            <div className="p-3.5 rounded-2xl bg-white dark:bg-[#1C1C22] border border-slate-200/80 dark:border-white/[0.08]">
              <span className="text-xs font-medium text-amber-600 dark:text-amber-400 block">
                Late Arrivals
              </span>
              <div className="text-xl font-semibold tabular-nums text-amber-600 dark:text-amber-400 mt-1">
                {lateCount}
              </div>
            </div>

            <div className="p-3.5 rounded-2xl bg-white dark:bg-[#1C1C22] border border-slate-200/80 dark:border-white/[0.08]">
              <span className="text-xs font-medium text-rose-600 dark:text-rose-400 block">
                On Leave or Absent
              </span>
              <div className="text-xl font-semibold tabular-nums text-rose-600 dark:text-rose-400 mt-1">
                {leaveCount}
              </div>
            </div>
          </div>

          {/* Date, Search & Action Toolbar */}
          <div className="flex flex-col @[940px]:flex-row @[940px]:items-center justify-between gap-3 bg-white dark:bg-[#1C1C22] p-3.5 rounded-2xl border border-slate-200/80 dark:border-white/[0.08]">
            <div className="flex flex-col @[560px]:flex-row @[560px]:items-center gap-2.5 flex-1 min-w-0">
              <div className="relative flex-1 min-w-[160px] @[560px]:max-w-sm">
                <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={e => setSearchQuery(e.target.value)}
                  placeholder="Search by doctor or staff name"
                  className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200/90 dark:border-white/12 bg-slate-50/90 dark:bg-[#24242B] text-xs text-slate-900 dark:text-zinc-100 placeholder:text-slate-400 dark:placeholder:text-zinc-500 focus:outline-none transition-[border-color,box-shadow]"
                />
              </div>

              <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200/90 dark:border-white/12 bg-slate-50/90 dark:bg-[#24242B] text-xs shrink-0 self-start @[560px]:self-auto">
                <Calendar className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400 shrink-0" />
                <input
                  type="date"
                  value={selectedDate}
                  onChange={e => setSelectedDate(e.target.value)}
                  className="bg-transparent text-slate-900 dark:text-zinc-100 focus:outline-none cursor-pointer tabular-nums"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 shrink-0">
              <button
                type="button"
                onClick={handleExportCSV}
                disabled={records.length === 0}
                className="hidden @[840px]:inline-flex px-3 py-2 rounded-xl border border-slate-200 dark:border-white/[0.1] hover:bg-slate-50 dark:hover:bg-[#24242B] text-slate-700 dark:text-zinc-200 text-xs font-semibold items-center gap-1.5 transition cursor-pointer disabled:opacity-40 whitespace-nowrap shrink-0"
              >
                <Download className="w-3.5 h-3.5 text-slate-500 dark:text-zinc-400" />
                <span>Export Attendance CSV</span>
              </button>

              <button
                type="button"
                onClick={() => setIsImportModalOpen(true)}
                className="hidden @[840px]:inline-flex px-3 py-2 rounded-xl border border-slate-200 dark:border-white/[0.1] hover:bg-slate-50 dark:hover:bg-[#24242B] text-slate-700 dark:text-zinc-200 text-xs font-semibold items-center gap-1.5 transition cursor-pointer whitespace-nowrap shrink-0"
              >
                <Upload className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                <span>Import Staff CSV</span>
              </button>

              <button
                type="button"
                onClick={fetchAttendance}
                className="p-2 rounded-xl border border-slate-200 dark:border-white/[0.1] hover:bg-slate-50 dark:hover:bg-[#24242B] text-slate-600 dark:text-zinc-300 transition cursor-pointer shrink-0"
                title="Refresh Attendance"
              >
                <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
              </button>

              <button
                type="button"
                onClick={handleOpenInviteInspector}
                className="hidden @[840px]:inline-flex px-3.5 py-2 rounded-xl border border-slate-200/90 dark:border-white/12 hover:bg-slate-50 dark:hover:bg-[#2C2C35] bg-white dark:bg-[#24242B] text-slate-700 dark:text-zinc-100 font-semibold text-xs items-center gap-1.5 transition cursor-pointer whitespace-nowrap shrink-0"
              >
                <UserPlus className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                <span>Invite Staff</span>
              </button>

              <div className="@[840px]:hidden shrink-0">
                <DentalActionMenu
                  ariaLabel="Staff and attendance tools"
                  buttonClassName="w-8 h-8 rounded-xl bg-white dark:bg-[#1C1C22]"
                  items={[
                    {
                      id: 'invite-staff',
                      label: 'Invite Staff',
                      icon: <UserPlus className="w-3.5 h-3.5" />,
                      onClick: handleOpenInviteInspector
                    },
                    {
                      id: 'import-staff',
                      label: 'Import Staff CSV',
                      icon: <Upload className="w-3.5 h-3.5" />,
                      onClick: () => setIsImportModalOpen(true)
                    },
                    {
                      id: 'export-attendance',
                      label: 'Export Attendance CSV',
                      icon: <Download className="w-3.5 h-3.5" />,
                      disabled: records.length === 0,
                      onClick: handleExportCSV
                    }
                  ]}
                />
              </div>

              <button
                type="button"
                onClick={handleOpenNewShiftInspector}
                className="px-3.5 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-semibold text-xs inline-flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap shrink-0"
              >
                <Plus className="w-4 h-4 shrink-0" />
                <span>Clock Staff Shift</span>
              </button>
            </div>
          </div>

          {/* Desktop Attendance Table */}
          <div className="hidden @[560px]:block bg-white dark:bg-[#1C1C22] rounded-2xl border border-slate-200/80 dark:border-white/[0.08] overflow-hidden">
            <div className="overflow-x-hidden">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 dark:bg-[#24242B] border-b border-slate-100 dark:border-white/[0.06] text-slate-500 dark:text-zinc-400 text-xs font-semibold">
                  <tr>
                    <th className="py-3 px-3 @[760px]:px-4 font-semibold">Staff Member</th>
                    <th className="py-3 px-3 @[760px]:px-4 font-semibold whitespace-nowrap">Shift In</th>
                    <th className="hidden @[680px]:table-cell py-3 px-3 @[780px]:px-4 font-semibold whitespace-nowrap">Shift Out</th>
                    <th className="hidden @[780px]:table-cell py-3 px-3 @[860px]:px-4 font-semibold whitespace-nowrap">Total Hours</th>
                    <th className="py-3 px-3 @[760px]:px-4 font-semibold whitespace-nowrap">Status</th>
                    <th className="hidden @[860px]:table-cell py-3 px-4 font-semibold">Clinical Notes</th>
                    <th className="py-3 pr-4 pl-2 text-right font-semibold whitespace-nowrap">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-white/[0.06] text-slate-700 dark:text-zinc-300">
                  {loading ? (
                    Array.from({ length: 4 }).map((_, i) => (
                      <tr key={i} className="animate-pulse">
                        <td className="py-3 px-3 @[760px]:px-4">
                          <div className="h-3.5 bg-slate-200 dark:bg-[#24242B] rounded w-28 mb-1" />
                          <div className="h-2.5 bg-slate-100 dark:bg-[#24242B] rounded w-16" />
                        </td>
                        <td className="py-3 px-3 @[760px]:px-4">
                          <div className="h-3 bg-slate-200 dark:bg-[#24242B] rounded w-12" />
                        </td>
                        <td className="hidden @[680px]:table-cell py-3 px-3 @[780px]:px-4">
                          <div className="h-3 bg-slate-200 dark:bg-[#24242B] rounded w-12" />
                        </td>
                        <td className="hidden @[780px]:table-cell py-3 px-3 @[860px]:px-4">
                          <div className="h-3 bg-slate-200 dark:bg-[#24242B] rounded w-10" />
                        </td>
                        <td className="py-3 px-3 @[760px]:px-4">
                          <div className="h-4 bg-slate-200 dark:bg-[#24242B] rounded w-16" />
                        </td>
                        <td className="hidden @[860px]:table-cell py-3 px-4">
                          <div className="h-3 bg-slate-200 dark:bg-[#24242B] rounded w-32" />
                        </td>
                        <td className="py-3 pr-4 pl-2 text-right">
                          <div className="h-6 bg-slate-200 dark:bg-[#24242B] rounded w-8 ml-auto" />
                        </td>
                      </tr>
                    ))
                  ) : filteredRecords.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-10 text-center text-slate-500 dark:text-zinc-400">
                        No attendance records logged for {selectedDate}
                      </td>
                    </tr>
                  ) : (
                    filteredRecords.map(rec => {
                      const isSelected =
                        inspectorMode === 'clock' && selectedStaffRecord?._id === rec._id;

                      return (
                        <tr
                          key={rec._id || rec.staffId}
                          onClick={() => handleOpenClockInspector(rec)}
                          className={`transition cursor-pointer ${
                            isSelected
                              ? 'bg-teal-50/50 dark:bg-teal-950/20'
                              : 'hover:bg-slate-50/60 dark:hover:bg-[#24242B]/60'
                          }`}
                        >
                          <td className="py-3 px-3 @[760px]:px-4 min-w-0 max-w-[200px] @[860px]:max-w-none">
                            <div className="font-semibold text-slate-900 dark:text-zinc-100 flex items-center gap-1.5">
                              <User className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400 shrink-0" />
                              <span className="truncate">{rec.staffName}</span>
                            </div>
                            <div className="text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5 truncate">
                              {rec.role}
                            </div>
                            {rec.notes && (
                              <div className="@[860px]:hidden text-[11px] text-slate-400 dark:text-zinc-500 mt-0.5 truncate">
                                {rec.notes}
                              </div>
                            )}
                          </td>

                          <td className="py-3 px-3 @[760px]:px-4 tabular-nums font-medium text-slate-800 dark:text-zinc-200 whitespace-nowrap">
                            <div>
                              <span>{rec.checkInTime || '--:--'}</span>
                              <span className="@[680px]:hidden text-slate-400 dark:text-zinc-500 font-normal">
                                {' '}
                                → {rec.checkOutTime || '--:--'}
                              </span>
                            </div>
                            {rec.totalHours ? (
                              <div className="@[780px]:hidden text-[11px] text-slate-400 dark:text-zinc-500 font-normal mt-0.5">
                                {rec.totalHours} hrs
                              </div>
                            ) : null}
                          </td>

                          <td className="hidden @[680px]:table-cell py-3 px-3 @[780px]:px-4 tabular-nums font-medium text-slate-800 dark:text-zinc-200 whitespace-nowrap">
                            {rec.checkOutTime || '--:--'}
                          </td>

                          <td className="hidden @[780px]:table-cell py-3 px-3 @[860px]:px-4 tabular-nums text-slate-600 dark:text-zinc-300 whitespace-nowrap">
                            {rec.totalHours ? `${rec.totalHours} hrs` : '--'}
                          </td>

                          <td className="py-3 px-3 @[760px]:px-4 whitespace-nowrap">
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

                          <td className="hidden @[860px]:table-cell py-3 px-4 text-slate-500 dark:text-zinc-400 truncate max-w-xs text-[11px]">
                            {rec.notes || 'No notes'}
                          </td>

                          <td
                            className="py-3 pr-4 pl-2 text-right whitespace-nowrap"
                            onClick={e => e.stopPropagation()}
                          >
                            <div className="inline-flex justify-end">
                              <DentalActionMenu
                                ariaLabel={`Actions for ${rec.staffName}`}
                                items={[
                                  {
                                    id: 'mark_present',
                                    label: 'Mark Present',
                                    icon: <CheckCircle2 className="w-3.5 h-3.5" />,
                                    hidden: rec.status === 'present',
                                    onClick: () => handleQuickClockAction(rec, 'mark_present')
                                  },
                                  {
                                    id: 'clock_out',
                                    label: 'Clock Out',
                                    icon: <LogOut className="w-3.5 h-3.5" />,
                                    onClick: () => handleQuickClockAction(rec, 'clock_out')
                                  },
                                  {
                                    id: 'update',
                                    label: 'Update Timecard',
                                    icon: <Edit2 className="w-3.5 h-3.5" />,
                                    onClick: () => handleOpenClockInspector(rec)
                                  }
                                ]}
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

          {/* Mobile Attendance Cards */}
          <div className="@[560px]:hidden space-y-2.5">
            {loading ? (
              Array.from({ length: 3 }).map((_, i) => (
                <div
                  key={i}
                  className="p-3.5 rounded-2xl bg-white dark:bg-[#1C1C22] border border-slate-200/80 dark:border-white/[0.08] space-y-2 animate-pulse"
                >
                  <div className="h-3.5 bg-slate-200 dark:bg-[#24242B] rounded w-1/2" />
                  <div className="h-3 bg-slate-100 dark:bg-[#24242B] rounded w-1/3" />
                </div>
              ))
            ) : filteredRecords.length === 0 ? (
              <div className="p-8 rounded-2xl bg-white dark:bg-[#1C1C22] border border-slate-200/80 dark:border-white/[0.08] text-center text-xs text-slate-500 dark:text-zinc-400">
                No attendance records logged for {selectedDate}
              </div>
            ) : (
              filteredRecords.map(rec => {
                const isSelected =
                  inspectorMode === 'clock' && selectedStaffRecord?._id === rec._id;

                return (
                  <div
                    key={rec._id || rec.staffId}
                    onClick={() => handleOpenClockInspector(rec)}
                    className={`p-3.5 rounded-2xl bg-white dark:bg-[#1C1C22] border space-y-2 cursor-pointer ${
                      isSelected
                        ? 'border-slate-400 dark:border-white/30 bg-slate-50/70 dark:bg-white/[0.04]'
                        : 'border-slate-200/80 dark:border-white/[0.08]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <div className="font-semibold text-xs text-slate-900 dark:text-zinc-100 flex items-center gap-1.5">
                          <User className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400 shrink-0" />
                          <span className="truncate">{rec.staffName}</span>
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5 truncate">
                          {rec.role}
                        </div>
                      </div>

                      <div
                        className="flex items-center gap-2 shrink-0"
                        onClick={e => e.stopPropagation()}
                      >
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

                        <DentalActionMenu
                          ariaLabel={`Actions for ${rec.staffName}`}
                          items={[
                            {
                              id: 'mark_present',
                              label: 'Mark Present',
                              icon: <CheckCircle2 className="w-3.5 h-3.5" />,
                              hidden: rec.status === 'present',
                              onClick: () => handleQuickClockAction(rec, 'mark_present')
                            },
                            {
                              id: 'clock_out',
                              label: 'Clock Out',
                              icon: <LogOut className="w-3.5 h-3.5" />,
                              onClick: () => handleQuickClockAction(rec, 'clock_out')
                            },
                            {
                              id: 'update',
                              label: 'Update Timecard',
                              icon: <Edit2 className="w-3.5 h-3.5" />,
                              onClick: () => handleOpenClockInspector(rec)
                            }
                          ]}
                        />
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600 dark:text-zinc-300 tabular-nums pt-0.5">
                      <span>
                        In {rec.checkInTime || '--:--'} · Out {rec.checkOutTime || '--:--'}
                      </span>
                      <span className="font-medium text-slate-500 dark:text-zinc-400">
                        {rec.totalHours ? `${rec.totalHours} hrs` : '--'}
                      </span>
                    </div>

                    {rec.notes && (
                      <div className="text-[11px] text-slate-500 dark:text-zinc-400 truncate">
                        {rec.notes}
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
          </div>
        </div>

        {/* Non-blocking Split Inspector for Clock / Update Shift & Invite Staff */}
        <DentalSplitInspector
          isOpen={inspectorMode !== null}
          onClose={() => setInspectorMode(null)}
          title={
            inspectorMode === 'invite'
              ? 'Invite Staff Member'
              : selectedStaffRecord
              ? `Update Timecard: ${selectedStaffRecord.staffName}`
              : 'Clock Staff Shift'
          }
          subtitle={
            inspectorMode === 'invite'
              ? 'Generate an onboarding invite link bound to branch and role'
              : `Attendance Date ${selectedDate}`
          }
          panelKey={
            inspectorMode === 'invite'
              ? 'staff-invite'
              : selectedStaffRecord
              ? `clock-${selectedStaffRecord._id}`
              : 'clock-new'
          }
          footer={
            inspectorMode === 'invite' ? (
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setInspectorMode(null)}
                  className="px-4 py-2 rounded-xl border border-slate-200 dark:border-white/[0.1] text-xs font-medium text-slate-600 dark:text-zinc-300 cursor-pointer"
                >
                  Close
                </button>
                <button
                  type="submit"
                  form="staff-invite-form"
                  disabled={isInviting}
                  className="px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                >
                  {isInviting ? 'Sending Invite...' : 'Create Invite Link'}
                </button>
              </div>
            ) : (
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setInspectorMode(null)}
                  className="px-4 py-2 rounded-xl border border-slate-200 dark:border-white/[0.1] text-xs text-slate-600 dark:text-zinc-300 font-medium cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  form="staff-clock-form"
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
            )
          }
        >
          {inspectorMode === 'clock' && (
            <form id="staff-clock-form" onSubmit={handleClockSubmit} className="space-y-3.5">
              {!selectedStaffRecord && (
                <>
                  {branchStaff.length > 0 && (
                    <div>
                      <label className="text-xs font-medium text-slate-700 dark:text-zinc-300 block mb-1">
                        Select Staff Member
                      </label>
                      <DentalSelect
                        value={clockForm.staffId}
                        onChange={handleSelectRosterMember}
                        searchable
                        searchPlaceholder="Search staff member"
                        placeholder="Select staff member"
                        className="w-full"
                        options={branchStaff.map(member => {
                          const id = member.staffId || member.id;
                          return {
                            value: id,
                            label: member.name,
                            sublabel: member.designation || member.roleName || undefined
                          };
                        })}
                      />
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

              <div>
                <label className="text-xs font-medium text-slate-700 dark:text-zinc-300 block mb-1">
                  Status
                </label>
                <DentalSelect
                  value={clockForm.status}
                  onChange={val =>
                    setClockForm({
                      ...clockForm,
                      status: val as DentalAttendanceRecord['status']
                    })
                  }
                  searchable={false}
                  className="w-full"
                  options={[
                    { value: 'present', label: 'Present (Full Day)' },
                    { value: 'late', label: 'Late Arrival' },
                    { value: 'half_day', label: 'Half Day' },
                    { value: 'on_leave', label: 'Approved Leave' },
                    { value: 'absent', label: 'Absent' }
                  ]}
                />
              </div>

              {!isOffStatus && (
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
              )}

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
            </form>
          )}

          {inspectorMode === 'invite' && (
            <form id="staff-invite-form" onSubmit={handleInviteSubmit} className="space-y-3.5">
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

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Designation
                </label>
                <input
                  type="text"
                  placeholder="e.g. Endodontist, Front Desk Executive"
                  value={inviteForm.designation}
                  onChange={e => setInviteForm({ ...inviteForm, designation: e.target.value })}
                  className={inputClass}
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Role
                  </label>
                  <DentalSelect
                    value={inviteForm.roleId}
                    onChange={nextRoleId => {
                      const matched = inviteRoleOptions.find(r => r.roleId === nextRoleId);
                      setInviteForm({
                        ...inviteForm,
                        roleId: nextRoleId,
                        roleName: matched?.name || inviteForm.roleName
                      });
                    }}
                    searchable={false}
                    className="w-full"
                    options={inviteRoleOptions.map(role => ({
                      value: role.roleId,
                      label: role.name
                    }))}
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Branch
                  </label>
                  <DentalSelect
                    value={inviteForm.branchId}
                    onChange={val => setInviteForm({ ...inviteForm, branchId: val })}
                    searchable={branches.length > 6}
                    className="w-full"
                    options={
                      branches.length === 0
                        ? [{ value: 'branch_calicut', label: 'Primary Clinic Branch' }]
                        : branches.map(b => ({
                            value: b.id,
                            label: b.name
                          }))
                    }
                  />
                </div>
              </div>

              {inviteResultUrl && (
                <div className="p-3 rounded-xl bg-teal-50 dark:bg-teal-950/30 border border-teal-200 dark:border-teal-500/30 space-y-2 text-xs">
                  <div className="font-semibold text-teal-800 dark:text-teal-200">
                    Onboarding Link Ready
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-teal-700 dark:text-teal-300">
                      {inviteResultUrl}
                    </span>
                    <button
                      type="button"
                      onClick={async () => {
                        await navigator.clipboard.writeText(inviteResultUrl);
                        setCopiedInvite(true);
                        setTimeout(() => setCopiedInvite(false), 2000);
                      }}
                      className="px-2.5 py-1 rounded-lg bg-teal-600 text-white font-semibold flex items-center gap-1 shrink-0 cursor-pointer"
                    >
                      {copiedInvite ? (
                        <Check className="w-3 h-3" />
                      ) : (
                        <Copy className="w-3 h-3" />
                      )}
                      <span>{copiedInvite ? 'Copied' : 'Copy'}</span>
                    </button>
                  </div>
                </div>
              )}
            </form>
          )}
        </DentalSplitInspector>

        {/* Bulk CSV Importer Modal for Staff */}
        <BulkCsvImporterModal
          isOpen={isImportModalOpen}
          onClose={() => setIsImportModalOpen(false)}
          entityType="staff"
          branchId={activeBranchId}
          onImported={() => {
            refreshStaff();
            fetchAttendance();
          }}
        />
      </div>
    </MotionConfig>
  );
};
