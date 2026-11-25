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
import { DentalDatePicker } from '../shared/DentalDatePicker';
import { DentalKpiCard, DentalKpiStrip } from '../shared/DentalKpiStrip';
import { DentalPagedForm, DentalPagedFormBlock } from '../shared/DentalPagedForm';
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
} from '../shared/DentalToolbarPrimitives';
import {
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
  Edit2,
  PanelLeftClose,
  Table as TableIcon,
  LayoutGrid,
} from 'lucide-react';

interface DentalStaffAttendanceViewProps {
  tenant?: Tenant | null;
  isDarkMode?: boolean;
  branchId?: string;
  showKpiWidgets?: boolean;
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
  branchId: propBranchId,
  showKpiWidgets = true
}) => {
  const { selectedBranchId, branches, staff, roles, inviteStaff, refreshStaff } = useBranch();
  const activeBranchId = propBranchId || selectedBranchId || 'branch_calicut';

  const [selectedDate, setSelectedDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [records, setRecords] = useState<DentalAttendanceRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<
    'all' | 'present' | 'late' | 'half_day' | 'off'
  >('all');
  const [sortBy, setSortBy] = useState<'name_az' | 'checkin_asc' | 'hours_desc'>('name_az');
  const [viewMode, setViewMode] = useState<DentalViewMode>('table');
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [openSections, setOpenSections] = useState({
    date: true,
    status: true,
    sort: true
  });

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
  const halfDayCount = records.filter(r => r.status === 'half_day').length;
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

  const filteredRecords = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    const list = records.filter(rec => {
      const matchesSearch =
        !q ||
        rec.staffName.toLowerCase().includes(q) ||
        rec.role.toLowerCase().includes(q);
      const matchesStatus =
        statusFilter === 'all' ||
        (statusFilter === 'off'
          ? rec.status === 'on_leave' || rec.status === 'absent'
          : rec.status === statusFilter);
      return matchesSearch && matchesStatus;
    });
    return [...list].sort((a, b) => {
      if (sortBy === 'checkin_asc') {
        return (a.checkInTime || '99:99').localeCompare(b.checkInTime || '99:99');
      }
      if (sortBy === 'hours_desc') {
        return Number(b.totalHours || 0) - Number(a.totalHours || 0);
      }
      return a.staffName.localeCompare(b.staffName);
    });
  }, [records, searchQuery, statusFilter, sortBy]);

  const filterController = useDentalFilterController(
    'tharo_dental_staff_rail_open',
    true,
    inspectorMode !== null
  );
  const dynamicPageSize = useDentalDynamicPageSize({
    viewMode,
    isFilterRailDocked: filterController.isInlineDocked,
    isRightInspectorOpen: inspectorMode !== null,
    hasKpiRow: showKpiWidgets
  });
  const { pagedItems: pagedRecords, safePage: safeStaffPage } = paginateDentalItems(
    filteredRecords,
    currentPage,
    dynamicPageSize
  );

  const activeFilterCount =
    (statusFilter !== 'all' ? 1 : 0) + (sortBy !== 'name_az' ? 1 : 0);

  const handleResetFilters = () => {
    setSearchQuery('');
    setStatusFilter('all');
    setSortBy('name_az');
    setCurrentPage(1);
  };

  const branchStaff = staff.filter(
    s => activeBranchId === 'all' || s.branchId === activeBranchId || s.branchId === 'all'
  );

  const isOffStatus = clockForm.status === 'on_leave' || clockForm.status === 'absent';

  const inputClass = DENTAL_INPUT_CLASS;

  const clockFormBlocks: DentalPagedFormBlock[] = [
    ...(!selectedStaffRecord && branchStaff.length > 0
      ? [
          {
            id: 'clock-roster',
            content: (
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
            )
          }
        ]
      : []),
    ...(!selectedStaffRecord
      ? [
          {
            id: 'clock-name-status',
            content: (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-medium text-slate-700 dark:text-zinc-300 block mb-1">
                    Staff Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={clockForm.staffName}
                    onChange={e => setClockForm({ ...clockForm, staffName: e.target.value })}
                    placeholder="Staff full name"
                    className={inputClass}
                  />
                </div>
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
              </div>
            )
          }
        ]
      : [
          {
            id: 'clock-status',
            content: (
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
            )
          }
        ]),
    ...(!isOffStatus
      ? [
          {
            id: 'clock-times',
            content: (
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
            )
          }
        ]
      : []),
    {
      id: 'clock-notes',
      content: (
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
      )
    }
  ];

  const inviteFormBlocks: DentalPagedFormBlock[] = [
    {
      id: 'invite-name-designation',
      content: (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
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
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Designation
            </label>
            <input
              type="text"
              placeholder="e.g. Endodontist, Front Desk"
              value={inviteForm.designation}
              onChange={e => setInviteForm({ ...inviteForm, designation: e.target.value })}
              className={inputClass}
            />
          </div>
        </div>
      )
    },
    {
      id: 'invite-contact',
      content: (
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
      )
    },
    {
      id: 'invite-role-branch',
      content: (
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
      )
    }
  ];

  return (
    <MotionConfig reducedMotion="user">
      <div className="@container w-full min-w-0 flex-1 min-h-0 flex flex-col">
        {/* Inline Notice Banner */}
        <AnimatePresence>
          {notice && (
            <motion.div
              initial={{ opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              className={`mb-3 px-4 py-2.5 rounded-2xl border text-xs font-medium flex items-center justify-between gap-2 shrink-0 ${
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

        {/* Collapsible Executive KPI Strip */}
        <DentalKpiStrip visible={showKpiWidgets}>
          <DentalKpiCard
            label="Total Staff"
            value={totalCount}
            subtext={`Roster date ${selectedDate}`}
            onClick={() => {
              setStatusFilter('all');
              setCurrentPage(1);
            }}
            isActive={false}
          />
          <DentalKpiCard
            label="Present in Clinic"
            value={presentCount}
            labelClassName="text-emerald-600 dark:text-emerald-400"
            valueClassName="text-emerald-600 dark:text-emerald-400"
            onClick={() => {
              setStatusFilter(prev => (prev === 'present' ? 'all' : 'present'));
              setCurrentPage(1);
            }}
            isActive={statusFilter === 'present'}
          />
          <DentalKpiCard
            label="Late Arrivals"
            value={lateCount}
            labelClassName="text-amber-600 dark:text-amber-400"
            valueClassName="text-amber-600 dark:text-amber-400"
            onClick={() => {
              setStatusFilter(prev => (prev === 'late' ? 'all' : 'late'));
              setCurrentPage(1);
            }}
            isActive={statusFilter === 'late'}
          />
          <DentalKpiCard
            label="On Leave or Absent"
            value={leaveCount}
            labelClassName="text-rose-600 dark:text-rose-400"
            valueClassName="text-rose-600 dark:text-rose-400"
            onClick={() => {
              setStatusFilter(prev => (prev === 'off' ? 'all' : 'off'));
              setCurrentPage(1);
            }}
            isActive={statusFilter === 'off'}
          />
        </DentalKpiStrip>

        {/* Split Workspace: Adaptive Left Filter Rail + Toolbar/List + Right Split Inspector */}
        <div className="relative flex items-start lg:items-stretch lg:flex-1 lg:min-h-0 lg:overflow-hidden min-w-0">
          <DentalAdaptiveFilterDrawer
            mode={filterController.mode}
            isDockedOpen={filterController.isDockedOpen}
            isOverlayOpen={filterController.isOverlayOpen}
            onCloseOverlay={filterController.closeOverlay}
            ariaLabel="Staff & Attendance Filters"
          >
            <div className="flex flex-col h-full min-h-0 overflow-hidden">
              <div className="p-3 pb-2.5 space-y-2.5 shrink-0">
                <div className="flex items-center justify-between gap-2 px-0.5">
                  <h3 className="text-[13.5px] font-semibold tracking-tight text-slate-900 dark:text-white truncate">
                    Filters
                  </h3>
                  <div className="flex items-center gap-1 shrink-0">
                    {(activeFilterCount > 0 || searchQuery.trim() !== '') && (
                      <button
                        type="button"
                        onClick={handleResetFilters}
                        className="text-[11px] font-medium text-teal-700 dark:text-teal-400 hover:underline px-1.5 py-0.5 rounded-lg cursor-pointer"
                      >
                        Reset
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={
                        filterController.mode === 'docked'
                          ? filterController.toggleFilters
                          : filterController.closeOverlay
                      }
                      title="Close Filters Sidebar"
                      aria-label="Close Filters Sidebar"
                      className="w-7 h-7 rounded-xl inline-flex items-center justify-center text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-white hover:bg-white/70 dark:hover:bg-white/[0.08] transition cursor-pointer"
                    >
                      {filterController.mode === 'docked' ? (
                        <PanelLeftClose className="w-3.5 h-3.5" />
                      ) : (
                        <X className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>
                </div>

                <DentalToolbarSearch
                  value={searchQuery}
                  onChange={val => {
                    setSearchQuery(val);
                    setCurrentPage(1);
                  }}
                  placeholder="Search doctor or staff..."
                  enableSlashShortcut={
                    filterController.isFilterVisible && filterController.mode !== 'mobile'
                  }
                  className="w-full"
                />
              </div>

              <div className="px-3 pt-1 pb-3 space-y-2.5 min-h-0 overflow-y-auto overscroll-contain scrollbar-none">
                <DentalFilterDisclosureSection
                  title="Attendance Date"
                  summary={selectedDate}
                  isOpen={openSections.date}
                  onToggle={() => setOpenSections(prev => ({ ...prev, date: !prev.date }))}
                >
                  <div className="px-1 py-1">
                    <DentalDatePicker
                      value={selectedDate}
                      onChange={e => {
                        setSelectedDate(e.target.value);
                        setCurrentPage(1);
                      }}
                      showIcon={false}
                      leadingIcon={
                        <Calendar className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400 shrink-0 pointer-events-none" />
                      }
                      aria-label="Select attendance date"
                      className="w-full px-2.5 py-1.5 rounded-xl border border-slate-200/90 dark:border-white/12 bg-white/90 dark:bg-[#24242B] text-xs text-slate-900 dark:text-zinc-100 cursor-pointer tabular-nums"
                    />
                  </div>
                </DentalFilterDisclosureSection>

                <DentalFilterDisclosureSection
                  title="Attendance Status"
                  summary={
                    statusFilter === 'off'
                      ? 'Leave / Absent'
                      : statusFilter !== 'all'
                      ? formatAttendanceStatus(statusFilter)
                      : undefined
                  }
                  isOpen={openSections.status}
                  onToggle={() => setOpenSections(prev => ({ ...prev, status: !prev.status }))}
                >
                  <div className="space-y-0.5">
                    {(
                      [
                        { value: 'all', label: 'All Staff', count: totalCount },
                        { value: 'present', label: 'Present', count: presentCount },
                        { value: 'late', label: 'Late Arrivals', count: lateCount },
                        { value: 'half_day', label: 'Half Day', count: halfDayCount },
                        { value: 'off', label: 'On Leave or Absent', count: leaveCount }
                      ] as const
                    ).map(opt => {
                      const active = statusFilter === opt.value;
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          onClick={() => {
                            setStatusFilter(opt.value);
                            setCurrentPage(1);
                          }}
                          className={`w-full min-h-[30px] px-2.5 py-1.5 rounded-xl flex items-center justify-between text-left text-[12.5px] transition cursor-pointer ${
                            active
                              ? 'bg-white/88 dark:bg-white/[0.11] text-[#0f766e] dark:text-teal-300 font-semibold shadow-[0_1px_3px_rgba(15,23,42,0.06),inset_0_1px_0_rgba(255,255,255,0.95)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.14)]'
                              : 'text-slate-700 dark:text-slate-300 hover:bg-white/55 dark:hover:bg-white/[0.06]'
                          }`}
                        >
                          <span className="truncate">{opt.label}</span>
                          <span className="text-[11px] tabular-nums opacity-70">{opt.count}</span>
                        </button>
                      );
                    })}
                  </div>
                </DentalFilterDisclosureSection>

                <DentalFilterDisclosureSection
                  title="Sort"
                  summary={
                    sortBy === 'checkin_asc'
                      ? 'Clock-In'
                      : sortBy === 'hours_desc'
                      ? 'Hours'
                      : undefined
                  }
                  isOpen={openSections.sort}
                  onToggle={() => setOpenSections(prev => ({ ...prev, sort: !prev.sort }))}
                >
                  <div className="space-y-0.5">
                    {(
                      [
                        { value: 'name_az', label: 'Staff Name (A–Z)' },
                        { value: 'checkin_asc', label: 'Earliest Clock-In' },
                        { value: 'hours_desc', label: 'Most Hours Worked' }
                      ] as const
                    ).map(opt => {
                      const active = sortBy === opt.value;
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          onClick={() => setSortBy(opt.value)}
                          className={`w-full min-h-[30px] px-2.5 py-1.5 rounded-xl flex items-center justify-between text-left text-[12.5px] transition cursor-pointer ${
                            active
                              ? 'bg-white/88 dark:bg-white/[0.11] text-[#0f766e] dark:text-teal-300 font-semibold shadow-[0_1px_3px_rgba(15,23,42,0.06),inset_0_1px_0_rgba(255,255,255,0.95)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.14)]'
                              : 'text-slate-700 dark:text-slate-300 hover:bg-white/55 dark:hover:bg-white/[0.06]'
                          }`}
                        >
                          <span className="truncate">{opt.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </DentalFilterDisclosureSection>
              </div>
            </div>
          </DentalAdaptiveFilterDrawer>

          {/* Center Main List Column */}
          <div className="flex-1 min-w-0 space-y-3 lg:space-y-0 lg:flex lg:flex-col lg:min-h-0 lg:overflow-hidden lg:gap-3">
            <DentalToolbarBar className="shrink-0">
              <div className="flex items-center gap-2 min-w-0 flex-1">
                {!filterController.isInlineDocked && (
                  <DentalFiltersToggleButton
                    isOpen={filterController.isFilterVisible}
                    compact={filterController.isToolbarCompact}
                    onClick={filterController.toggleFilters}
                    activeCount={activeFilterCount}
                  />
                )}

                {!filterController.isFilterVisible && (
                  <DentalToolbarSearch
                    value={searchQuery}
                    onChange={val => {
                      setSearchQuery(val);
                      setCurrentPage(1);
                    }}
                    placeholder="Search doctor or staff..."
                    compact={filterController.isToolbarCompact}
                    enableSlashShortcut={false}
                    className="w-32 @[520px]:w-44 @[760px]:w-52 min-w-[110px] max-w-full shrink"
                  />
                )}

                {(activeFilterCount > 0 || searchQuery.trim() !== '') && (
                  <button
                    type="button"
                    onClick={handleResetFilters}
                    className="text-xs font-medium text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer shrink-0"
                  >
                    Clear
                  </button>
                )}
              </div>

              <div className="flex items-center gap-1.5 shrink-0 ml-auto">
                <DentalListPagination
                  totalItems={filteredRecords.length}
                  currentPage={safeStaffPage}
                  pageSize={dynamicPageSize}
                  onPageChange={setCurrentPage}
                />

                <DentalToolbarOverflowMenu
                  items={[
                    {
                      id: 'refresh-attendance',
                      label: 'Refresh Attendance',
                      title: 'Refresh Attendance',
                      icon: (
                        <RefreshCw
                          className={`w-4 h-4 shrink-0 ${loading ? 'animate-spin text-teal-700 dark:text-teal-400' : ''}`}
                        />
                      ),
                      onClick: fetchAttendance,
                    },
                    {
                      id: 'invite-staff',
                      label: 'Invite Staff Member',
                      title: 'Invite Staff Member',
                      icon: <UserPlus className="w-3.5 h-3.5" />,
                      onClick: handleOpenInviteInspector,
                    },
                    {
                      id: 'import-staff',
                      label: 'Import Staff CSV',
                      title: 'Import Staff CSV',
                      icon: <Upload className="w-3.5 h-3.5" />,
                      onClick: () => setIsImportModalOpen(true),
                    },
                    {
                      id: 'export-attendance',
                      label: 'Export Attendance CSV',
                      title: 'Export Attendance CSV',
                      icon: <Download className="w-3.5 h-3.5" />,
                      disabled: records.length === 0,
                      onClick: handleExportCSV,
                    },
                  ]}
                  viewToggle={{
                    layoutId: 'dental-staff-view-mode',
                    ariaLabel: 'Attendance view mode',
                    value: viewMode,
                    onChange: (next) => setViewMode(next as DentalViewMode),
                    options: [
                      { value: 'table', label: 'Table View', icon: <TableIcon className="w-3.5 h-3.5 shrink-0" /> },
                      { value: 'grid', label: 'Grid View', icon: <LayoutGrid className="w-3.5 h-3.5 shrink-0" /> },
                    ],
                  }}
                />

                <DentalToolbarPrimaryButton
                  icon={<Plus className="w-3.5 h-3.5" />}
                  label="Clock Staff Shift"
                  mobileLabel="Clock"
                  compact={filterController.isToolbarCompact || inspectorMode !== null}
                  onClick={handleOpenNewShiftInspector}
                  isActive={inspectorMode === 'clock' && !selectedStaffRecord}
                />
              </div>
            </DentalToolbarBar>

            {/* Scrollable List / Grid Body */}
            <div className="flex-1 min-w-0 lg:min-h-0 lg:overflow-y-auto overscroll-contain scrollbar-none pb-2 @container">
              {loading ? (
                <div className="grid grid-cols-1 @[560px]:grid-cols-2 @[880px]:grid-cols-3 gap-3">
                  {Array.from({ length: 6 }).map((_, i) => (
                    <div
                      key={i}
                      className="p-4 rounded-2xl bg-white dark:bg-[#1C1C22] border border-slate-200/80 dark:border-white/[0.08] space-y-2.5 animate-pulse"
                    >
                      <div className="h-4 w-36 bg-slate-200 dark:bg-[#24242B] rounded" />
                      <div className="h-3 w-28 bg-slate-100 dark:bg-[#24242B] rounded" />
                      <div className="h-6 w-20 bg-slate-100 dark:bg-[#24242B] rounded" />
                    </div>
                  ))}
                </div>
              ) : pagedRecords.length === 0 ? (
                <div className="p-10 rounded-2xl bg-white dark:bg-[#1C1C22] border border-slate-200/80 dark:border-white/[0.08] text-center space-y-2">
                  <p className="text-xs text-slate-500 dark:text-zinc-400">
                    No attendance records logged for {selectedDate}
                  </p>
                  {(activeFilterCount > 0 || searchQuery.trim() !== '') && (
                    <button
                      type="button"
                      onClick={handleResetFilters}
                      className="text-xs font-semibold text-teal-700 dark:text-teal-400 hover:underline cursor-pointer"
                    >
                      Reset Filters
                    </button>
                  )}
                </div>
              ) : viewMode === 'grid' ? (
                <div className="grid grid-cols-1 @[540px]:grid-cols-2 @[860px]:grid-cols-3 gap-3">
                  {pagedRecords.map(rec => {
                    const isSelected =
                      inspectorMode === 'clock' && selectedStaffRecord?._id === rec._id;
                    return (
                      <div
                        key={rec._id || rec.staffId}
                        onClick={() => handleOpenClockInspector(rec)}
                        className={`p-3.5 rounded-2xl border flex flex-col justify-between gap-2.5 cursor-pointer transition ${
                          isSelected
                            ? 'bg-teal-50/70 dark:bg-teal-950/30 border-[#0f766e]/70 dark:border-teal-500/70 ring-1 ring-[#0f766e]/20'
                            : 'bg-white dark:bg-[#1C1C22] border-slate-200/80 dark:border-white/[0.08] hover:border-slate-300 dark:hover:border-white/20'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0 flex-1">
                            <div className="font-semibold text-xs text-slate-900 dark:text-white flex items-center gap-1.5">
                              <User className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400 shrink-0" />
                              <span className="truncate">{rec.staffName}</span>
                            </div>
                            <div className="text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5 truncate">
                              {rec.role}
                            </div>
                          </div>
                          <span
                            className={`text-xs font-semibold shrink-0 ${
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
                        </div>

                        {rec.notes && (
                          <div className="text-[11px] text-slate-500 dark:text-zinc-400 truncate">
                            {rec.notes}
                          </div>
                        )}

                        <div
                          className="flex items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-zinc-400 pt-2 border-t border-slate-100 dark:border-white/[0.06]"
                          onClick={e => e.stopPropagation()}
                        >
                          <span className="tabular-nums truncate">
                            In {rec.checkInTime || '--:--'} · Out {rec.checkOutTime || '--:--'}
                            {rec.totalHours ? ` (${rec.totalHours}h)` : ''}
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
                    );
                  })}
                </div>
              ) : (
                <>
                  {/* Desktop Attendance Table */}
                  <div className="hidden @[560px]:block bg-white dark:bg-[#1C1C22] rounded-2xl border border-slate-200/80 dark:border-white/[0.08] overflow-hidden">
                    <div className="overflow-x-auto scrollbar-none">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-slate-50 dark:bg-[#24242B] border-b border-slate-100 dark:border-white/[0.06] text-slate-500 dark:text-zinc-400 text-xs font-semibold">
                          <tr>
                            <th className="py-3 px-3 @[760px]:px-4 font-semibold">Staff Member</th>
                            <th className="py-3 px-3 @[760px]:px-4 font-semibold">
                              Shift In
                            </th>
                            <th className="hidden @[680px]:table-cell py-3 px-3 @[780px]:px-4 font-semibold">
                              Shift Out
                            </th>
                            <th className="hidden @[780px]:table-cell py-3 px-3 @[860px]:px-4 font-semibold">
                              Total Hours
                            </th>
                            <th className="py-3 px-3 @[760px]:px-4 font-semibold">
                              Status
                            </th>
                            <th className="hidden @[860px]:table-cell py-3 px-4 font-semibold">
                              Clinical Notes
                            </th>
                            <th className="py-3 pr-4 pl-2 text-right font-semibold">
                              Actions
                            </th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-white/[0.06] text-slate-700 dark:text-zinc-300">
                          {pagedRecords.map(rec => {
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
                                <td className="py-3 px-3 @[760px]:px-4 min-w-0">
                                  <div className="font-semibold text-slate-900 dark:text-zinc-100 flex items-start gap-1.5 min-w-0">
                                    <User className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400 shrink-0 mt-0.5" />
                                    <span className="break-words leading-snug min-w-0">{rec.staffName}</span>
                                  </div>
                                  <div className="text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5 break-words leading-snug">
                                    {rec.role}
                                  </div>
                                  {rec.notes && (
                                    <div className="@[860px]:hidden text-[11px] text-slate-400 dark:text-zinc-500 mt-0.5 break-words leading-snug">
                                      {rec.notes}
                                    </div>
                                  )}
                                </td>

                                <td className="py-3 px-3 @[760px]:px-4 tabular-nums font-medium text-slate-800 dark:text-zinc-200">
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

                                <td className="hidden @[680px]:table-cell py-3 px-3 @[780px]:px-4 tabular-nums font-medium text-slate-800 dark:text-zinc-200">
                                  {rec.checkOutTime || '--:--'}
                                </td>

                                <td className="hidden @[780px]:table-cell py-3 px-3 @[860px]:px-4 tabular-nums text-slate-600 dark:text-zinc-300">
                                  {rec.totalHours ? `${rec.totalHours} hrs` : '--'}
                                </td>

                                <td className="py-3 px-3 @[760px]:px-4">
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

                                <td className="hidden @[860px]:table-cell py-3 px-4 text-slate-500 dark:text-zinc-400 break-words leading-snug text-[11px]">
                                  {rec.notes || 'No notes'}
                                </td>

                                <td
                                  className="py-3 pr-4 pl-2 text-right"
                                  onClick={e => e.stopPropagation()}
                                >
                                  <div className="inline-flex flex-wrap justify-end">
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
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  {/* Mobile Attendance Cards */}
                  <div className="@[560px]:hidden space-y-2.5">
                    {pagedRecords.map(rec => {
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
                    })}
                  </div>
                </>
              )}
            </div>
          </div>

          {/* Non-blocking Split Inspector for Paged Clock / Update Shift & Invite Staff */}
          <DentalSplitInspector
            isOpen={inspectorMode !== null}
            onClose={() => setInspectorMode(null)}
            flushBody
            heightClassName="max-h-full"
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
          >
            {inspectorMode === 'clock' && (
              <DentalPagedForm
                blocks={clockFormBlocks}
                onSubmit={handleClockSubmit}
                onCancel={() => setInspectorMode(null)}
                resetKey={
                  selectedStaffRecord ? `clock-${selectedStaffRecord._id}` : 'clock-new'
                }
                submitLabel="Save Attendance"
                submittingLabel="Saving..."
                isSubmitting={isSubmitting}
              />
            )}

            {inspectorMode === 'invite' && (
              <DentalPagedForm
                blocks={inviteFormBlocks}
                onSubmit={handleInviteSubmit}
                onCancel={() => setInspectorMode(null)}
                resetKey="staff-invite"
                submitLabel="Create Invite Link"
                submittingLabel="Sending Invite..."
                isSubmitting={isInviting}
                topBanner={
                  inviteResultUrl ? (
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
                  ) : undefined
                }
              />
            )}
          </DentalSplitInspector>
        </div>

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
