'use client';

import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { MotionConfig } from 'framer-motion';
import { SalonSelect } from '../shared/SalonSelect';
import { SalonDatePicker } from '../shared/SalonDatePicker';
import { SalonSegmentedControl } from '../shared/SalonSegmentedControl';
import {
  SalonAdaptiveFilterDrawer,
  SalonFilterDisclosureSection,
  SalonFiltersToggleButton,
  SalonListPagination,
  SalonToolbarBar,
  SalonToolbarOverflowMenu,
  SalonToolbarPrimaryButton,
  SalonToolbarSearch,
  SalonViewMode,
  paginateSalonItems,
  useSalonDynamicPageSize,
  useSalonFilterController,
} from '../shared/SalonToolbarPrimitives';
import {
  Users,
  UserCheck,
  Plus,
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
  Award,
  Table as TableIcon,
  LayoutGrid,
  PanelLeftClose,
} from 'lucide-react';
import { Trash2 as TrashIcon } from 'lucide-react';
import { apiClient } from '@/lib/api';
import { Tenant } from '@/types';
import { SalonStaff, SalonAttendance, SalonCommissionReport } from '@/types/salon';
import { SalonSplitInspector } from '../shared/SalonSplitInspector';
import { SalonKpiStrip, SalonKpiCard } from '../shared/SalonKpiStrip';
import { SalonPagedForm, SalonPagedFormBlock } from '../shared/SalonPagedForm';
import { SalonConfirmDialog } from '../shared/SalonConfirmPopover';

interface SalonStaffViewProps {
  tenant: Tenant | null;
  isDarkMode: boolean;
  onBack?: () => void;
  showKpiWidgets?: boolean;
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

const STAFF_LEFT_RAIL_STORAGE_KEY = 'salon_staff_left_rail_open';

export const SalonStaffView: React.FC<SalonStaffViewProps> = ({
  tenant,
  isDarkMode,
  onBack,
  showKpiWidgets = true,
}) => {
  const [activeTab, setActiveTab] = useState<StaffViewTab>('roster');
  const [staffList, setStaffList] = useState<SalonStaff[]>([]);
  const [attendanceRecords, setAttendanceRecords] = useState<SalonAttendance[]>([]);
  const [commissionReport, setCommissionReport] = useState<SalonCommissionReport | null>(null);

  const [isLoading, setIsLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedRole, setSelectedRole] = useState('All');
  const [selectedDate, setSelectedDate] = useState(() => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  });
  const [attendanceDateFilterMode, setAttendanceDateFilterMode] = useState<'all' | 'specific' | 'range' | 'fy'>('all');
  const [rangeStartIso, setRangeStartIso] = useState<string>(() => {
    const d = new Date();
    d.setDate(d.getDate() - 29);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  });
  const [rangeEndIso, setRangeEndIso] = useState<string>(() => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  });
  const [selectedFyStartYear, setSelectedFyStartYear] = useState<number>(() => {
    const now = new Date();
    return now.getMonth() >= 3 ? now.getFullYear() : now.getFullYear() - 1;
  });
  const [selectedFyQuarter, setSelectedFyQuarter] = useState<'full' | 'Q1' | 'Q2' | 'Q3' | 'Q4'>('full');
  const [selectedMonth, setSelectedMonth] = useState(() => new Date().toISOString().slice(0, 7));
  const [rosterViewMode, setRosterViewMode] = useState<SalonViewMode>('grid');
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [attendancePage, setAttendancePage] = useState<number>(1);
  const [commissionPage, setCommissionPage] = useState<number>(1);
  const [openFilterSections, setOpenFilterSections] = useState({
    role: true,
    date: true,
    month: true,
    operations: true,
  });

  useEffect(() => {
    setCurrentPage(1);
    setAttendancePage(1);
    setCommissionPage(1);
  }, [searchQuery, selectedRole, selectedDate, selectedMonth]);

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
      const data = await apiClient<{ success: boolean; staff: SalonStaff[] }>('/api/salon/staff');
      if (data?.success && data.staff) {
        setStaffList(data.staff);
      }
    } catch (err) {
      console.error('Failed to fetch salon staff:', err);
    }
  };

  // Fetch Attendance (fetches all branch records while ensuring target dateStr is seeded)
  const fetchAttendance = async (dateStr: string) => {
    try {
      const data = await apiClient<{ success: boolean; records: SalonAttendance[] }>(
        `/api/salon/attendance?date=${encodeURIComponent(dateStr)}&includeAll=true`
      );
      if (data?.success && data.records) {
        setAttendanceRecords(data.records);
      }
    } catch (err) {
      console.error('Failed to fetch attendance:', err);
    }
  };

  // Fetch Commissions
  const fetchCommissions = async (monthStr: string) => {
    try {
      const data = await apiClient<{ success: boolean; report: SalonCommissionReport }>(
        `/api/salon/staff/commissions?month=${encodeURIComponent(monthStr)}`
      );
      if (data?.success && data.report) {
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
    const onStaffUpdated = () => {
      loadAllData();
    };
    window.addEventListener('salon-staff-updated', onStaffUpdated);
    window.addEventListener('salon-data-updated', onStaffUpdated);
    return () => {
      window.removeEventListener('salon-staff-updated', onStaffUpdated);
      window.removeEventListener('salon-data-updated', onStaffUpdated);
    };
  }, []);

  useEffect(() => {
    fetchAttendance(selectedDate);
  }, [selectedDate]);

  useEffect(() => {
    fetchCommissions(selectedMonth);
  }, [selectedMonth]);

  const [staffToDelete, setStaffToDelete] = useState<{ staff: SalonStaff; anchorEl: HTMLElement | null } | null>(null);
  const [isDeletingStaff, setIsDeletingStaff] = useState(false);

  const showNotification = (msg: string) => {
    setActionSuccessMsg(msg);
    setTimeout(() => setActionSuccessMsg(null), 3500);
  };

  const handleDeleteStaff = async () => {
    if (!staffToDelete) return;
    const target = staffToDelete.staff;
    setIsDeletingStaff(true);
    try {
      const res = await apiClient<{ success: boolean; message?: string }>(
        `/api/salon/staff/${target._id}`,
        { method: 'DELETE' }
      );
      if (res?.success) {
        setStaffList(prev => prev.filter(s => s._id !== target._id));
        if (editingStaff?._id === target._id) {
          setIsStaffModalOpen(false);
          setEditingStaff(null);
        }
        showNotification(`${target.name} removed from active roster`);
        window.dispatchEvent(new CustomEvent('salon-staff-updated'));
        window.dispatchEvent(new CustomEvent('salon-data-updated'));
      }
    } catch (err: any) {
      showNotification(err?.message || 'Failed to delete stylist');
    } finally {
      setIsDeletingStaff(false);
      setStaffToDelete(null);
    }
  };

  const handleExportPayrollCsv = () => {
    const items = commissionReport?.items || [];
    if (items.length === 0) {
      showNotification(`No finalized commission items for ${selectedMonth} yet`);
      return;
    }
    const headers = [
      'Month',
      'Stylist',
      'Role',
      'Base Salary (INR)',
      'Service Revenue (INR)',
      'Product Revenue (INR)',
      'Gross Revenue (INR)',
      'Commission Rate (%)',
      'Commission Earned (INR)',
      'Total Payout (INR)',
    ];
    const rows = items.map((item: any) => [
      selectedMonth,
      `"${String(item.staffName || '').replace(/"/g, '""')}"`,
      `"${String(item.role || '').replace(/"/g, '""')}"`,
      item.salaryBase ?? 0,
      item.serviceRevenue ?? 0,
      item.productRevenue ?? 0,
      item.grossRevenue ?? 0,
      item.commissionRate ?? 0,
      item.commissionEarned ?? 0,
      item.totalPayout ?? ((item.salaryBase ?? 0) + (item.commissionEarned ?? 0)),
    ]);
    const csv = [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `salon_payroll_${selectedMonth}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    showNotification(`Exported ${selectedMonth} payroll CSV (${items.length} stylists)`);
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
        const data = await apiClient<{ success: boolean; message?: string }>(
          `/api/salon/staff/${editingStaff._id}`,
          {
            method: 'PUT',
            body: JSON.stringify(payload)
          }
        );
        if (data?.success) {
          showNotification(`Updated profile for ${formData.name}`);
        }
      } else {
        const data = await apiClient<{ success: boolean; message?: string }>('/api/salon/staff', {
          method: 'POST',
          body: JSON.stringify(payload)
        });
        if (data?.success) {
          showNotification(`Added new stylist ${formData.name}`);
        }
      }

      setIsStaffModalOpen(false);
      await fetchStaff();
      await fetchCommissions(selectedMonth);
      window.dispatchEvent(new CustomEvent('salon-staff-updated'));
      window.dispatchEvent(new CustomEvent('salon-data-updated'));
    } catch (err: any) {
      console.error('Save staff error:', err);
      showNotification(err?.message || 'Failed to save stylist profile');
    } finally {
      setIsSubmitting(false);
    }
  };

  // Clock In Staff
  const handleClockIn = async (staffId: string, staffName: string, targetDate?: string) => {
    const effectiveDate = targetDate || selectedDate;
    try {
      const data = await apiClient<{ success: boolean }>('/api/salon/attendance/clock-in', {
        method: 'POST',
        body: JSON.stringify({ staffId, staffName, date: effectiveDate })
      });
      if (data?.success) {
        showNotification(`${staffName} clocked in successfully.`);
        await fetchAttendance(selectedDate);
        await fetchStaff();
        window.dispatchEvent(new CustomEvent('salon-data-updated'));
      }
    } catch (err: any) {
      console.error('Clock in error:', err);
      showNotification(err?.message || 'Clock-in failed');
    }
  };

  // Clock Out Staff
  const handleClockOut = async (staffId: string, staffName: string, targetDate?: string) => {
    const effectiveDate = targetDate || selectedDate;
    try {
      const data = await apiClient<{ success: boolean }>('/api/salon/attendance/clock-out', {
        method: 'POST',
        body: JSON.stringify({ staffId, staffName, date: effectiveDate })
      });
      if (data?.success) {
        showNotification(`${staffName} clocked out.`);
        await fetchAttendance(selectedDate);
        await fetchStaff();
        window.dispatchEvent(new CustomEvent('salon-data-updated'));
      }
    } catch (err: any) {
      console.error('Clock out error:', err);
      showNotification(err?.message || 'Clock-out failed');
    }
  };

  // Quick Attendance Status Override
  const handleUpdateAttendanceStatus = async (rec: SalonAttendance, newStatus: string) => {
    try {
      const data = await apiClient<{ success: boolean }>(`/api/salon/attendance/${rec._id}`, {
        method: 'PUT',
        body: JSON.stringify({
          status: newStatus,
          staffId: rec.staffId,
          staffName: rec.staffName,
          date: rec.date || selectedDate
        })
      });
      if (data?.success) {
        showNotification('Attendance status updated.');
        await fetchAttendance(selectedDate);
        await fetchStaff();
        window.dispatchEvent(new CustomEvent('salon-data-updated'));
      }
    } catch (err: any) {
      console.error('Update attendance status error:', err);
      showNotification(err?.message || 'Failed to update attendance status');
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

  const currentFyBaseYear = useMemo(() => {
    const now = new Date();
    return now.getMonth() >= 3 ? now.getFullYear() : now.getFullYear() - 1;
  }, []);

  const financialYearOptions = useMemo(() => {
    return [0, 1, 2, 3].map((offset) => {
      const startYr = currentFyBaseYear - offset;
      const endYrShort = String((startYr + 1) % 100).padStart(2, '0');
      return {
        startYear: startYr,
        label: `FY ${startYr}–${endYrShort}`,
        isCurrent: offset === 0,
      };
    });
  }, [currentFyBaseYear]);

  const toLocalIsoDateString = useCallback((raw?: string | Date | null): string | null => {
    if (!raw) return null;
    if (typeof raw === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(raw.trim())) {
      return raw.trim();
    }
    const parsed = raw instanceof Date ? raw : new Date(raw);
    if (Number.isNaN(parsed.getTime())) return null;
    return `${parsed.getFullYear()}-${String(parsed.getMonth() + 1).padStart(2, '0')}-${String(parsed.getDate()).padStart(2, '0')}`;
  }, []);

  const resolveFyDateWindow = useCallback(
    (fyStartYear: number, quarter: 'full' | 'Q1' | 'Q2' | 'Q3' | 'Q4'): { startIso: string; endIso: string; label: string } => {
      const endYear = fyStartYear + 1;
      const fyShort = `FY ${fyStartYear}–${String(endYear % 100).padStart(2, '0')}`;
      if (quarter === 'Q1') {
        return { startIso: `${fyStartYear}-04-01`, endIso: `${fyStartYear}-06-30`, label: `${fyShort} · Q1` };
      }
      if (quarter === 'Q2') {
        return { startIso: `${fyStartYear}-07-01`, endIso: `${fyStartYear}-09-30`, label: `${fyShort} · Q2` };
      }
      if (quarter === 'Q3') {
        return { startIso: `${fyStartYear}-10-01`, endIso: `${fyStartYear}-12-31`, label: `${fyShort} · Q3` };
      }
      if (quarter === 'Q4') {
        return { startIso: `${endYear}-01-01`, endIso: `${endYear}-03-31`, label: `${fyShort} · Q4` };
      }
      return { startIso: `${fyStartYear}-04-01`, endIso: `${endYear}-03-31`, label: fyShort };
    },
    []
  );

  const activeAttendanceDateWindow = useMemo((): { startIso: string; endIso: string; summaryLabel: string } | null => {
    if (attendanceDateFilterMode === 'all') return null;
    if (attendanceDateFilterMode === 'specific') {
      const target = selectedDate || toLocalIsoDateString(new Date()) || '';
      const parsed = target ? new Date(`${target}T00:00:00`) : null;
      const pretty =
        parsed && !Number.isNaN(parsed.getTime())
          ? parsed.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
          : target;
      return { startIso: target, endIso: target, summaryLabel: pretty };
    }
    if (attendanceDateFilterMode === 'range') {
      const a = rangeStartIso || rangeEndIso;
      const b = rangeEndIso || rangeStartIso;
      const startIso = a <= b ? a : b;
      const endIso = a <= b ? b : a;
      const fmtShort = (iso: string) => {
        const d = new Date(`${iso}T00:00:00`);
        return Number.isNaN(d.getTime())
          ? iso
          : d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' });
      };
      return {
        startIso,
        endIso,
        summaryLabel: startIso === endIso ? fmtShort(startIso) : `${fmtShort(startIso)} – ${fmtShort(endIso)}`,
      };
    }
    const fyWin = resolveFyDateWindow(selectedFyStartYear, selectedFyQuarter);
    return {
      startIso: fyWin.startIso,
      endIso: fyWin.endIso,
      summaryLabel: fyWin.label,
    };
  }, [
    attendanceDateFilterMode,
    selectedDate,
    rangeStartIso,
    rangeEndIso,
    selectedFyStartYear,
    selectedFyQuarter,
    resolveFyDateWindow,
    toLocalIsoDateString,
  ]);

  const matchesAttendanceDateWindow = useCallback(
    (rec: SalonAttendance, windowBounds: { startIso: string; endIso: string } | null): boolean => {
      if (!windowBounds || !windowBounds.startIso || !windowBounds.endIso) return true;
      const recIso = toLocalIsoDateString(rec.date || rec.checkInTime || rec.createdAt);
      if (!recIso) return false;
      return recIso >= windowBounds.startIso && recIso <= windowBounds.endIso;
    },
    [toLocalIsoDateString]
  );

  const filteredAttendance = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return attendanceRecords.filter(rec => {
      if (activeAttendanceDateWindow && !matchesAttendanceDateWindow(rec, activeAttendanceDateWindow)) {
        return false;
      }
      if (!q) return true;
      return (
        rec.staffName.toLowerCase().includes(q) ||
        (rec.staffRole || '').toLowerCase().includes(q) ||
        (rec.status || '').toLowerCase().includes(q) ||
        (rec.notes || '').toLowerCase().includes(q)
      );
    });
  }, [attendanceRecords, searchQuery, activeAttendanceDateWindow, matchesAttendanceDateWindow]);

  const commissionItems = useMemo(() => {
    const base = commissionReport?.items || [];
    const q = searchQuery.trim().toLowerCase();
    if (!q) return base;
    return base.filter(
      item =>
        item.staffName.toLowerCase().includes(q) ||
        item.role.toLowerCase().includes(q) ||
        (item.chairNumber || '').toLowerCase().includes(q)
    );
  }, [commissionReport?.items, searchQuery]);

  // Attendance metrics
  const attendanceSummary = useMemo(() => {
    const present = filteredAttendance.filter(r => r.status === 'Present').length;
    const late = filteredAttendance.filter(r => r.status === 'Late').length;
    const halfDay = filteredAttendance.filter(r => r.status === 'Half_Day').length;
    const onLeave = filteredAttendance.filter(r => r.status === 'On_Leave').length;
    const absent = filteredAttendance.filter(r => r.status === 'Absent').length;
    const totalHours =
      Math.round(
        filteredAttendance.reduce((sum, r) => sum + (Number(r.workingHours) || 0), 0) * 10
      ) / 10;
    return {
      present,
      late,
      halfDay,
      onLeave,
      absent: absent + onLeave,
      rawAbsent: absent,
      total: filteredAttendance.length,
      totalHours,
    };
  }, [filteredAttendance]);

  const staffRoleCounts = useMemo(() => {
    const map: Record<string, number> = { All: staffList.length };
    staffList.forEach(st => {
      map[st.role] = (map[st.role] || 0) + 1;
    });
    return map;
  }, [staffList]);

  const activeStaffFilterCount =
    activeTab === 'roster'
      ? (selectedRole !== 'All' ? 1 : 0)
      : activeTab === 'attendance'
      ? (attendanceDateFilterMode !== 'all' ? 1 : 0)
      : 0;

  const filterController = useSalonFilterController(
    STAFF_LEFT_RAIL_STORAGE_KEY,
    true,
    isStaffModalOpen
  );
  const dynamicPageSize = useSalonDynamicPageSize({
    viewMode: activeTab === 'roster' ? rosterViewMode : 'table',
    isFilterRailDocked: filterController.isInlineDocked,
    isRightInspectorOpen: isStaffModalOpen,
    hasKpiRow: showKpiWidgets,
    tableRowHeight: 58,
    gridCardHeight: 210,
    maxGridCols: 3,
  });

  const { pagedItems: paginatedStaff } = useMemo(
    () => paginateSalonItems(filteredStaff, currentPage, dynamicPageSize),
    [filteredStaff, currentPage, dynamicPageSize]
  );

  const { pagedItems: paginatedAttendance } = useMemo(
    () => paginateSalonItems(filteredAttendance, attendancePage, dynamicPageSize),
    [filteredAttendance, attendancePage, dynamicPageSize]
  );

  const { pagedItems: paginatedCommissions } = useMemo(
    () => paginateSalonItems(commissionItems, commissionPage, dynamicPageSize),
    [commissionItems, commissionPage, dynamicPageSize]
  );

  const handleCloseStaffDrawer = () => {
    if (filterController.mode === 'docked') {
      filterController.toggleFilters();
    } else {
      filterController.closeOverlay();
    }
  };

  const handleResetStaffFilters = () => {
    setSelectedRole('All');
    setSearchQuery('');
    setAttendanceDateFilterMode('all');
    setSelectedFyQuarter('full');
    const now = new Date();
    setSelectedDate(`${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`);
  };

  // Overall KPI metrics
  const totalStaffCount = staffList.length;
  const onDutyCount = staffList.filter(s => s.status === 'available' || s.status === 'in_chair').length;
  const estCommissionPool = commissionReport?.totalCommissionsPayable ?? 0;
  const avgUtilization = totalStaffCount > 0 ? Math.round((onDutyCount / totalStaffCount) * 100) : 0;

  return (
    <div className="space-y-3 lg:space-y-0 lg:flex-1 lg:h-full lg:min-h-0 lg:flex lg:flex-col lg:overflow-hidden @container">
      {/* Toast Notification */}
      {actionSuccessMsg && (
        <div className="fixed top-5 right-5 z-50 bg-emerald-600 text-white px-4 py-2.5 rounded-xl text-xs font-semibold shadow-lg flex items-center gap-2 animate-in fade-in slide-in-from-top-2">
          <CheckCircle2 className="w-4 h-4" />
          <span>{actionSuccessMsg}</span>
        </div>
      )}

      {/* Symmetrical KPI Cards Row (Stationary Full-Width Above Split Workspace) */}
      <SalonKpiStrip visible={showKpiWidgets}>
        <SalonKpiCard
          label="Total Team"
          value={totalStaffCount}
          subtext="View full staff roster"
          icon={<Users className="w-4 h-4 text-teal-600 dark:text-teal-400" />}
          onClick={() => {
            setActiveTab('roster');
            setSelectedRole('All');
            setCurrentPage(1);
          }}
        />
        <SalonKpiCard
          label="On Duty Today"
          value={
            <span className="inline-flex items-baseline gap-1.5">
              <span>{onDutyCount}</span>
              <span className="text-xs font-normal text-slate-500">/ {totalStaffCount}</span>
            </span>
          }
          subtext="Open daily attendance log"
          subtextClassName="text-emerald-600 dark:text-emerald-400"
          icon={<UserCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />}
          onClick={() => {
            setActiveTab('attendance');
            setAttendancePage(1);
          }}
          isActive={activeTab === 'attendance'}
        />
        <SalonKpiCard
          label="Daily Stylist Punch & Roster"
          value={
            <span className="inline-flex items-baseline gap-1.5 flex-wrap text-sm sm:text-[15px] font-bold tabular-nums">
              <span className="text-emerald-700 dark:text-emerald-300">
                {attendanceSummary.present} Present
              </span>
              <span className="text-slate-300 dark:text-slate-600 font-normal">·</span>
              <span className="text-amber-600 dark:text-amber-400">
                {attendanceSummary.late} Late
              </span>
              <span className="text-slate-300 dark:text-slate-600 font-normal">·</span>
              <span className="text-slate-500 dark:text-slate-400">
                {attendanceSummary.absent} Absent
              </span>
            </span>
          }
          subtext={`Check-ins, punctuality & shifts (${
            activeAttendanceDateWindow ? activeAttendanceDateWindow.summaryLabel : selectedDate
          })`}
          icon={<Clock className="w-4 h-4 text-teal-600 dark:text-teal-400" />}
          onClick={() => {
            setActiveTab('attendance');
            setAttendancePage(1);
          }}
          isActive={activeTab === 'attendance'}
        />
        <SalonKpiCard
          label="Team Utilization"
          value={`${avgUtilization}%`}
          subtext="Inspect attendance breakdown"
          icon={<TrendingUp className="w-4 h-4 text-amber-600 dark:text-amber-400" />}
          onClick={() => {
            setActiveTab('attendance');
            setAttendancePage(1);
          }}
        />
      </SalonKpiStrip>

      {/* ── ADAPTIVE LEFT FILTERS DRAWER + STAFF WORKSPACE ── */}
      <MotionConfig reducedMotion="user">
        <div className="relative flex items-start lg:items-stretch lg:flex-1 lg:min-h-0 lg:overflow-hidden min-w-0">
          <SalonAdaptiveFilterDrawer
            mode={filterController.mode}
            isDockedOpen={filterController.isDockedOpen}
            isOverlayOpen={filterController.isOverlayOpen}
            onCloseOverlay={filterController.closeOverlay}
            ariaLabel="Staff Filters and Operations"
          >
            <div className="flex flex-col h-full min-h-0 overflow-hidden">
                  {/* Pinned Header + Search */}
                  <div className="p-3 pb-2.5 space-y-2.5 shrink-0">
                    <div className="flex items-center justify-between gap-2 px-0.5">
                      <h3 className="text-[13.5px] font-semibold tracking-tight text-slate-900 dark:text-white truncate">
                        Filters
                      </h3>
                      <div className="flex items-center gap-1 shrink-0">
                        {(activeStaffFilterCount > 0 || searchQuery.trim() !== '') && (
                          <button
                            type="button"
                            onClick={handleResetStaffFilters}
                            className="text-[11px] font-medium text-teal-700 dark:text-teal-400 hover:underline px-1.5 py-0.5 rounded-lg cursor-pointer"
                          >
                            Reset
                          </button>
                        )}
                        {filterController.mode !== 'overlay' && (
                          <button
                            type="button"
                            onClick={handleCloseStaffDrawer}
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
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Scrollable Disclosure Sections (all ON by default) */}
                  <div className="px-3 pt-1 pb-3 space-y-2.5 min-h-0 overflow-y-auto overscroll-contain scrollbar-none">
                    {activeTab === 'roster' && (
                      <SalonFilterDisclosureSection
                        title="Role & Specialization"
                        summary={!openFilterSections.role && selectedRole !== 'All' ? selectedRole : undefined}
                        isOpen={openFilterSections.role}
                        onToggle={() => setOpenFilterSections(prev => ({ ...prev, role: !prev.role }))}
                      >
                        <div className="space-y-0.5">
                          {ROLE_OPTIONS.map(role => {
                            const active = selectedRole === role;
                            return (
                              <button
                                key={role}
                                type="button"
                                onClick={() => setSelectedRole(role)}
                                className={`w-full min-h-[30px] px-2.5 py-1.5 rounded-xl flex items-center justify-between gap-2 text-left text-[12.5px] transition cursor-pointer ${
                                  active
                                    ? 'bg-white/88 dark:bg-white/[0.11] text-[#0f766e] dark:text-teal-300 font-semibold shadow-[0_1px_3px_rgba(15,23,42,0.06),inset_0_1px_0_rgba(255,255,255,0.95)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.14)]'
                                    : 'text-slate-700 dark:text-slate-300 hover:bg-white/55 dark:hover:bg-white/[0.06]'
                                }`}
                              >
                                <span className="truncate">{role === 'All' ? 'All Roles' : role}</span>
                                <span className="text-[11px] tabular-nums opacity-70 shrink-0">
                                  {staffRoleCounts[role] || 0}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      </SalonFilterDisclosureSection>
                    )}

                    {activeTab === 'attendance' && (
                      <SalonFilterDisclosureSection
                        title="Date & Financial Year"
                        summary={activeAttendanceDateWindow ? activeAttendanceDateWindow.summaryLabel : 'All Dates'}
                        isOpen={openFilterSections.date}
                        onToggle={() => setOpenFilterSections(prev => ({ ...prev, date: !prev.date }))}
                      >
                        <div className="space-y-0.5">
                          {[
                            {
                              id: 'all' as const,
                              label: 'All Dates',
                              count: attendanceRecords.length,
                            },
                            {
                              id: 'specific' as const,
                              label: 'Specific Date',
                              count: attendanceRecords.filter(rec =>
                                matchesAttendanceDateWindow(rec, {
                                  startIso: selectedDate,
                                  endIso: selectedDate,
                                })
                              ).length,
                            },
                            {
                              id: 'range' as const,
                              label: 'Date Range',
                              count: attendanceRecords.filter(rec => {
                                const s = rangeStartIso <= rangeEndIso ? rangeStartIso : rangeEndIso;
                                const e = rangeStartIso <= rangeEndIso ? rangeEndIso : rangeStartIso;
                                return matchesAttendanceDateWindow(rec, { startIso: s, endIso: e });
                              }).length,
                            },
                            {
                              id: 'fy' as const,
                              label: 'Financial Year',
                              count: attendanceRecords.filter(rec => {
                                const fyWin = resolveFyDateWindow(selectedFyStartYear, selectedFyQuarter);
                                return matchesAttendanceDateWindow(rec, fyWin);
                              }).length,
                            },
                          ].map(opt => {
                            const active = attendanceDateFilterMode === opt.id;
                            return (
                              <button
                                key={opt.id}
                                type="button"
                                onClick={() => {
                                  setAttendanceDateFilterMode(opt.id);
                                  setAttendancePage(1);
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

                          {attendanceDateFilterMode === 'specific' && (
                            <div className="mt-1.5 pt-2 px-1 space-y-2 border-t border-slate-200/70 dark:border-white/10">
                              <div className="grid grid-cols-2 gap-1">
                                {[
                                  {
                                    label: 'Today',
                                    getIso: () => toLocalIsoDateString(new Date()) || selectedDate,
                                  },
                                  {
                                    label: 'Yesterday',
                                    getIso: () => {
                                      const d = new Date();
                                      d.setDate(d.getDate() - 1);
                                      return toLocalIsoDateString(d) || selectedDate;
                                    },
                                  },
                                ].map(preset => {
                                  const targetIso = preset.getIso();
                                  const isSelected = selectedDate === targetIso;
                                  return (
                                    <button
                                      key={preset.label}
                                      type="button"
                                      onClick={() => {
                                        setSelectedDate(targetIso);
                                        setAttendancePage(1);
                                      }}
                                      className={`h-7 px-2 rounded-lg text-[11.5px] font-medium transition cursor-pointer ${
                                        isSelected
                                          ? 'bg-white dark:bg-white/[0.14] text-[#0f766e] dark:text-teal-300 font-semibold shadow-2xs'
                                          : 'text-slate-600 dark:text-slate-400 hover:bg-white/60 dark:hover:bg-white/[0.06]'
                                      }`}
                                    >
                                      {preset.label}
                                    </button>
                                  );
                                })}
                              </div>
                              <div className="space-y-1">
                                <span className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 px-0.5">
                                  Select Date
                                </span>
                                <SalonDatePicker
                                  value={selectedDate}
                                  onValueChange={val => {
                                    if (val) {
                                      setSelectedDate(val);
                                      setAttendancePage(1);
                                    }
                                  }}
                                  aria-label="Filter specific attendance date"
                                  className="w-full h-8 px-2.5 rounded-xl border border-slate-200/80 dark:border-white/10 bg-white/90 dark:bg-slate-900/75 text-[12px] font-medium text-slate-800 dark:text-slate-200 shadow-2xs"
                                />
                              </div>
                            </div>
                          )}

                          {attendanceDateFilterMode === 'range' && (
                            <div className="mt-1.5 pt-2 px-1 space-y-2 border-t border-slate-200/70 dark:border-white/10">
                              <div className="grid grid-cols-3 gap-1">
                                {[
                                  { label: '7 Days', days: 7 },
                                  { label: '30 Days', days: 30 },
                                  { label: '90 Days', days: 90 },
                                ].map(preset => {
                                  const endIso = toLocalIsoDateString(new Date()) || rangeEndIso;
                                  const startD = new Date();
                                  startD.setDate(startD.getDate() - (preset.days - 1));
                                  const startIso = toLocalIsoDateString(startD) || rangeStartIso;
                                  const isSelected = rangeStartIso === startIso && rangeEndIso === endIso;
                                  return (
                                    <button
                                      key={preset.label}
                                      type="button"
                                      onClick={() => {
                                        setRangeStartIso(startIso);
                                        setRangeEndIso(endIso);
                                        setAttendancePage(1);
                                      }}
                                      className={`h-7 px-1.5 rounded-lg text-[11px] font-medium transition cursor-pointer ${
                                        isSelected
                                          ? 'bg-white dark:bg-white/[0.14] text-[#0f766e] dark:text-teal-300 font-semibold shadow-2xs'
                                          : 'text-slate-600 dark:text-slate-400 hover:bg-white/60 dark:hover:bg-white/[0.06]'
                                      }`}
                                    >
                                      {preset.label}
                                    </button>
                                  );
                                })}
                              </div>
                              <div className="space-y-1.5">
                                <div className="space-y-1">
                                  <span className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 px-0.5">
                                    From Date
                                  </span>
                                  <SalonDatePicker
                                    value={rangeStartIso}
                                    max={rangeEndIso || undefined}
                                    onValueChange={val => {
                                      if (val) {
                                        setRangeStartIso(val);
                                        if (rangeEndIso && val > rangeEndIso) {
                                          setRangeEndIso(val);
                                        }
                                        setAttendancePage(1);
                                      }
                                    }}
                                    aria-label="Filter attendance range start date"
                                    className="w-full h-8 px-2.5 rounded-xl border border-slate-200/80 dark:border-white/10 bg-white/90 dark:bg-slate-900/75 text-[12px] font-medium text-slate-800 dark:text-slate-200 shadow-2xs"
                                  />
                                </div>
                                <div className="space-y-1">
                                  <span className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 px-0.5">
                                    To Date
                                  </span>
                                  <SalonDatePicker
                                    value={rangeEndIso}
                                    min={rangeStartIso || undefined}
                                    onValueChange={val => {
                                      if (val) {
                                        setRangeEndIso(val);
                                        if (rangeStartIso && val < rangeStartIso) {
                                          setRangeStartIso(val);
                                        }
                                        setAttendancePage(1);
                                      }
                                    }}
                                    aria-label="Filter attendance range end date"
                                    className="w-full h-8 px-2.5 rounded-xl border border-slate-200/80 dark:border-white/10 bg-white/90 dark:bg-slate-900/75 text-[12px] font-medium text-slate-800 dark:text-slate-200 shadow-2xs"
                                  />
                                </div>
                              </div>
                            </div>
                          )}

                          {attendanceDateFilterMode === 'fy' && (
                            <div className="mt-1.5 pt-2 px-1 space-y-2 border-t border-slate-200/70 dark:border-white/10">
                              <div className="space-y-1">
                                <span className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 px-0.5">
                                  Fiscal Year (Apr – Mar)
                                </span>
                                <div className="space-y-1">
                                  {financialYearOptions.map(fy => {
                                    const isSelected = selectedFyStartYear === fy.startYear;
                                    const fyWin = resolveFyDateWindow(fy.startYear, selectedFyQuarter);
                                    const fyCount = attendanceRecords.filter(rec =>
                                      matchesAttendanceDateWindow(rec, fyWin)
                                    ).length;
                                    return (
                                      <button
                                        key={fy.startYear}
                                        type="button"
                                        onClick={() => {
                                          setSelectedFyStartYear(fy.startYear);
                                          setAttendancePage(1);
                                        }}
                                        className={`w-full min-h-[30px] px-2.5 py-1.5 rounded-xl flex items-center justify-between text-left text-[12.5px] transition cursor-pointer ${
                                          isSelected
                                            ? 'bg-white/88 dark:bg-white/[0.11] text-[#0f766e] dark:text-teal-300 font-semibold shadow-[0_1px_3px_rgba(15,23,42,0.06),inset_0_1px_0_rgba(255,255,255,0.95)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.14)]'
                                            : 'text-slate-700 dark:text-slate-300 hover:bg-white/55 dark:hover:bg-white/[0.06]'
                                        }`}
                                      >
                                        <span className="truncate">
                                          {fy.label}
                                          {fy.isCurrent ? ' (Current)' : ''}
                                        </span>
                                        <span className="text-[11px] tabular-nums opacity-70">{fyCount}</span>
                                      </button>
                                    );
                                  })}
                                </div>
                              </div>

                              <div className="space-y-1 pt-1">
                                <span className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 px-0.5">
                                  Quarter Scope
                                </span>
                                <div className="grid grid-cols-5 gap-1">
                                  {(
                                    [
                                      { id: 'full', label: 'Full' },
                                      { id: 'Q1', label: 'Q1' },
                                      { id: 'Q2', label: 'Q2' },
                                      { id: 'Q3', label: 'Q3' },
                                      { id: 'Q4', label: 'Q4' },
                                    ] as const
                                  ).map(qOpt => {
                                    const isSelected = selectedFyQuarter === qOpt.id;
                                    return (
                                      <button
                                        key={qOpt.id}
                                        type="button"
                                        onClick={() => {
                                          setSelectedFyQuarter(qOpt.id);
                                          setAttendancePage(1);
                                        }}
                                        className={`h-7 rounded-lg text-[11px] font-medium transition cursor-pointer ${
                                          isSelected
                                            ? 'bg-white dark:bg-white/[0.14] text-[#0f766e] dark:text-teal-300 font-semibold shadow-2xs'
                                            : 'text-slate-600 dark:text-slate-400 hover:bg-white/60 dark:hover:bg-white/[0.06]'
                                        }`}
                                        title={
                                          qOpt.id === 'full'
                                            ? 'Full Financial Year (1 Apr – 31 Mar)'
                                            : qOpt.id === 'Q1'
                                            ? 'Q1 (Apr – Jun)'
                                            : qOpt.id === 'Q2'
                                            ? 'Q2 (Jul – Sep)'
                                            : qOpt.id === 'Q3'
                                            ? 'Q3 (Oct – Dec)'
                                            : 'Q4 (Jan – Mar)'
                                        }
                                      >
                                        {qOpt.label}
                                      </button>
                                    );
                                  })}
                                </div>
                              </div>
                            </div>
                          )}
                        </div>
                      </SalonFilterDisclosureSection>
                    )}

                    {activeTab === 'commissions' && (
                      <SalonFilterDisclosureSection
                        title="Commission Month"
                        summary={!openFilterSections.month ? selectedMonth : undefined}
                        isOpen={openFilterSections.month}
                        onToggle={() => setOpenFilterSections(prev => ({ ...prev, month: !prev.month }))}
                      >
                        <div className="flex items-center gap-1.5 h-8 px-2.5 rounded-xl bg-white/85 dark:bg-white/[0.06] border border-slate-200/80 dark:border-white/10 text-xs font-medium tabular-nums">
                          <CalendarDays className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400 shrink-0" />
                          <input
                            type="month"
                            aria-label="Select commission month"
                            value={selectedMonth}
                            onChange={e => setSelectedMonth(e.target.value)}
                            className="bg-transparent focus:outline-none text-xs text-slate-800 dark:text-slate-200 cursor-pointer tabular-nums w-full"
                          />
                        </div>
                      </SalonFilterDisclosureSection>
                    )}
                  </div>
            </div>
          </SalonAdaptiveFilterDrawer>

          <div className="flex-1 min-w-0 space-y-3 lg:space-y-0 lg:flex lg:flex-col lg:min-h-0 lg:overflow-hidden lg:gap-3 @container">
            {/* Unified Responsive Staff Toolbar */}
            <SalonToolbarBar className="shrink-0">
              <div className="flex items-center gap-2 min-w-0 flex-1">
                {!filterController.isInlineDocked && (
                  <SalonFiltersToggleButton
                    isOpen={filterController.isFilterVisible}
                    onClick={filterController.toggleFilters}
                    activeCount={activeStaffFilterCount}
                    compact={filterController.isToolbarCompact}
                  />
                )}

                <SalonSegmentedControl
                  layoutId="salon-staff-view-tabs"
                  ariaLabel="Staff workspace views"
                  equalWidth={false}
                  className="w-fit self-start max-w-full shrink-0"
                  buttonClassName="whitespace-nowrap px-2.5 sm:px-3"
                  value={activeTab}
                  onChange={setActiveTab}
                  options={[
                    { value: 'roster', label: 'Roster' },
                    { value: 'attendance', label: 'Attendance' },
                    { value: 'commissions', label: 'Commissions' },
                  ]}
                />

                {filterController.showToolbarSearch && (
                  <SalonToolbarSearch
                    value={searchQuery}
                    onChange={setSearchQuery}
                    placeholder={
                      activeTab === 'roster'
                        ? 'Search stylists, chair'
                        : activeTab === 'attendance'
                        ? 'Search attendance'
                        : 'Search commissions'
                    }
                    enableSlashShortcut={false}
                    compact={filterController.isSearchCompact}
                    className="flex-1 min-w-[135px] @[520px]:min-w-[175px] @[760px]:min-w-[210px] max-w-[320px]"
                  />
                )}

                {!filterController.isInlineDocked && activeTab === 'attendance' && (
                  <div className="flex items-center gap-2 shrink-0">
                    <SalonDatePicker
                      value={selectedDate}
                      onChange={e => setSelectedDate(e.target.value)}
                      showIcon={false}
                      align="right"
                      leadingIcon={
                        <CalendarDays className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400 shrink-0 pointer-events-none" />
                      }
                      className="h-8 px-2.5 rounded-xl bg-slate-50/70 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-700 text-xs font-medium tabular-nums text-slate-800 dark:text-slate-200 cursor-pointer"
                    />
                  </div>
                )}

                {!filterController.isInlineDocked && activeTab === 'commissions' && (
                  <div className="flex items-center gap-1.5 h-8 px-2.5 rounded-xl bg-slate-50/70 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-700 text-xs font-medium tabular-nums shrink-0">
                    <CalendarDays className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400 shrink-0" />
                    <input
                      type="month"
                      aria-label="Select commission month inline"
                      value={selectedMonth}
                      onChange={e => setSelectedMonth(e.target.value)}
                      className="bg-transparent focus:outline-none text-xs text-slate-800 dark:text-slate-200 cursor-pointer tabular-nums"
                    />
                  </div>
                )}
              </div>

              <div className="flex items-center gap-1.5 shrink-0 ml-auto">
                <SalonListPagination
                  totalItems={
                    activeTab === 'roster'
                      ? filteredStaff.length
                      : activeTab === 'attendance'
                      ? filteredAttendance.length
                      : commissionItems.length
                  }
                  currentPage={
                    activeTab === 'roster'
                      ? currentPage
                      : activeTab === 'attendance'
                      ? attendancePage
                      : commissionPage
                  }
                  pageSize={dynamicPageSize}
                  onPageChange={(next) => {
                    if (activeTab === 'roster') setCurrentPage(next);
                    else if (activeTab === 'attendance') setAttendancePage(next);
                    else setCommissionPage(next);
                  }}
                />
                <SalonToolbarOverflowMenu
                  items={[
                    {
                      id: 'export-monthly-payroll',
                      label: 'Export Monthly Payroll CSV',
                      title: 'Export Monthly Payroll CSV',
                      icon: <Download className="w-4 h-4 shrink-0" />,
                      onClick: handleExportPayrollCsv,
                      hidden: activeTab !== 'commissions',
                    },
                    {
                      id: 'refresh-staff',
                      label: 'Refresh Staff Data',
                      title: 'Refresh Staff Data',
                      icon: (
                        <RefreshCw
                          className={`w-4 h-4 shrink-0 ${isLoading ? 'animate-spin text-teal-700 dark:text-teal-400' : ''}`}
                        />
                      ),
                      onClick: loadAllData,
                    },
                  ]}
                  viewToggle={
                    activeTab === 'roster'
                      ? {
                          layoutId: 'salon-staff-roster-view-mode',
                          ariaLabel: 'Staff roster view mode',
                          value: rosterViewMode,
                          onChange: (next) => setRosterViewMode(next as SalonViewMode),
                          options: [
                            { value: 'table', label: 'Table View', icon: <TableIcon className="w-3.5 h-3.5 shrink-0" /> },
                            { value: 'grid', label: 'Grid View', icon: <LayoutGrid className="w-3.5 h-3.5 shrink-0" /> },
                          ],
                        }
                      : undefined
                  }
                />
                {!(isStaffModalOpen && !editingStaff) && (
                  <SalonToolbarPrimaryButton
                    icon={<Plus className="w-3.5 h-3.5" />}
                    label="Add Stylist"
                    mobileLabel="Add"
                    compact={filterController.isToolbarCompact}
                    onClick={handleOpenAdd}
                    isActive={isStaffModalOpen}
                  />
                )}
              </div>
            </SalonToolbarBar>

      {/* ─────────────────────────────────────────────────────────────────────────────
          TAB 1: STAFF DIRECTORY & ROSTER GRID
          ───────────────────────────────────────────────────────────────────────────── */}
      {activeTab === 'roster' && (
        <div className="space-y-3.5 lg:space-y-0 lg:flex-1 lg:min-h-0 lg:flex lg:flex-col lg:overflow-hidden">

          {/* Stylist Cards Grid or Table View */}
          {isLoading ? (
            <div className="p-12 text-center text-xs text-slate-400">
              <span className="salon-active-shimmer">Loading staff roster...</span>
            </div>
          ) : filteredStaff.length === 0 ? (
            <div className="p-12 text-center bg-white dark:bg-[#0f172a] rounded-2xl border border-slate-200/80 dark:border-slate-800">
              <Users className="w-8 h-8 mx-auto text-slate-300 dark:text-slate-600 mb-2" />
              <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">No stylists found</p>
              <p className="text-[11px] text-slate-400 mt-0.5">Try adjusting your search query or role filter.</p>
            </div>
          ) : rosterViewMode === 'table' ? (
            <div className="h-fit max-h-full lg:min-h-0 flex flex-col rounded-2xl bg-white dark:bg-[#0f172a] border border-slate-200/80 dark:border-slate-800 shadow-2xs overflow-hidden">
              <div className="overflow-x-auto lg:flex-1 lg:min-h-0 lg:overflow-y-auto overscroll-contain scrollbar-none">
                <table className="w-full text-left text-xs border-collapse">
                  <thead className="sticky top-0 z-10 bg-slate-50/95 dark:bg-slate-900/95 backdrop-blur-sm">
                    <tr className="bg-slate-50/70 dark:bg-slate-900/60 border-b border-slate-100 dark:border-slate-800/80 text-slate-500 dark:text-slate-400 font-semibold text-[11px]">
                      <th className="px-3 @[960px]:px-4 py-2.5 text-center align-middle whitespace-nowrap">Stylist</th>
                      <th className="hidden @[620px]:table-cell px-2.5 @[960px]:px-4 py-2.5 text-center align-middle whitespace-nowrap">Role &amp; Specialties</th>
                      <th className="hidden @[840px]:table-cell px-2.5 @[960px]:px-4 py-2.5 text-center align-middle whitespace-nowrap">Assigned Chair</th>
                      <th className="hidden @[920px]:table-cell px-2.5 @[960px]:px-4 py-2.5 text-center align-middle whitespace-nowrap">Shift Timing</th>
                      <th className="hidden @[720px]:table-cell px-2.5 @[960px]:px-4 py-2.5 text-center align-middle whitespace-nowrap">Commission</th>
                      <th className="px-2.5 @[960px]:px-4 py-2.5 text-center align-middle whitespace-nowrap">Status</th>
                      <th className="pl-2 pr-3 @[960px]:px-4 py-2.5 text-center align-middle whitespace-nowrap">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                    {paginatedStaff.map(st => {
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
                        <tr key={`tbl_${st._id}`} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/40 transition">
                          <td className="px-3 @[960px]:px-4 py-2.5 text-left align-middle">
                            <div className="flex items-start gap-2.5 min-w-0">
                              <div
                                className={`w-8 h-8 rounded-lg ${avatarBg} text-white font-bold text-[11px] flex items-center justify-center shrink-0`}
                              >
                                {st.name
                                  .split(' ')
                                  .map(p => p[0])
                                  .join('')
                                  .slice(0, 2)}
                              </div>
                              <div className="min-w-0">
                                <div className="font-bold text-slate-900 dark:text-white break-words leading-snug">{st.name}</div>
                                <div className="text-[11px] text-slate-400 tabular-nums mt-0.5 break-words">{st.phone}</div>
                                <div className="text-[10.5px] text-slate-500 dark:text-slate-400 break-words leading-snug mt-0.5 @[620px]:hidden">
                                  <span className="font-semibold text-slate-600 dark:text-slate-300">Role &amp; Specialties:</span> {st.role}
                                  {st.specialties && st.specialties.length > 0 ? ` · ${st.specialties.slice(0, 3).join(', ')}` : ''}
                                </div>
                                <div className="text-[10.5px] text-slate-500 dark:text-slate-400 break-words leading-snug mt-0.5 @[840px]:hidden">
                                  <span className="font-semibold text-slate-600 dark:text-slate-300">Assigned Chair:</span> {st.chairNumber}
                                </div>
                                <div className="text-[10.5px] text-slate-500 dark:text-slate-400 tabular-nums leading-snug mt-0.5 @[920px]:hidden">
                                  <span className="font-semibold text-slate-600 dark:text-slate-300">Shift Timing:</span> {st.shiftHours?.start || '09:30'} - {st.shiftHours?.end || '19:30'}
                                </div>
                                <div className="text-[10.5px] text-slate-500 dark:text-slate-400 tabular-nums leading-snug mt-0.5 @[720px]:hidden">
                                  <span className="font-semibold text-slate-600 dark:text-slate-300">Commission:</span> {st.commissionRate}%
                                </div>
                              </div>
                            </div>
                          </td>
                          <td className="hidden @[620px]:table-cell px-2.5 @[960px]:px-4 py-2.5 text-center align-middle">
                            <div className="font-medium text-teal-700 dark:text-teal-400 break-words leading-snug">{st.role}</div>
                            {st.specialties && st.specialties.length > 0 && (
                              <div className="text-[11px] text-slate-500 dark:text-slate-400 break-words leading-snug mt-0.5">
                                {st.specialties.slice(0, 3).join(', ')}
                              </div>
                            )}
                          </td>
                          <td className="hidden @[840px]:table-cell px-2.5 @[960px]:px-4 py-2.5 text-center align-middle font-medium text-slate-800 dark:text-slate-200 break-words">
                            {st.chairNumber}
                          </td>
                          <td className="hidden @[920px]:table-cell px-2.5 @[960px]:px-4 py-2.5 text-center align-middle tabular-nums text-[11px] text-slate-600 dark:text-slate-300">
                            {st.shiftHours?.start || '09:30'} - {st.shiftHours?.end || '19:30'}
                          </td>
                          <td className="hidden @[720px]:table-cell px-2.5 @[960px]:px-4 py-2.5 text-center align-middle font-semibold text-teal-700 dark:text-teal-300 tabular-nums">
                            {st.commissionRate}%
                          </td>
                          <td className="px-2.5 @[960px]:px-4 py-2.5 text-center align-middle">
                            <span
                              className={`inline-flex items-center justify-center text-[10.5px] font-semibold px-2 py-0.5 rounded-lg border ${
                                st.status === 'in_chair'
                                  ? 'bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border-amber-200/80 dark:border-amber-800/80'
                                  : st.status === 'available'
                                  ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-200/80 dark:border-emerald-800/80'
                                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-700'
                              }`}
                            >
                              {st.status === 'in_chair' ? (
                                <span className="salon-active-shimmer-amber">On Chair</span>
                              ) : st.status === 'available' ? (
                                'Available'
                              ) : st.status === 'break' ? (
                                'Break'
                              ) : (
                                'Absent'
                              )}
                            </span>
                          </td>
                          <td className="pl-2 pr-3 @[960px]:px-4 py-2.5 text-center align-middle whitespace-nowrap">
                            <div className="inline-flex flex-nowrap items-center justify-center gap-1.5 whitespace-nowrap">
                              {isPresent ? (
                                <button
                                  type="button"
                                  onClick={() => handleClockOut(st._id, st.name)}
                                  className="px-2 py-1 rounded-lg text-[11px] font-semibold bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 border border-rose-200/60 dark:border-rose-800/60 hover:bg-rose-100 transition cursor-pointer"
                                >
                                  Clock Out
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => handleClockIn(st._id, st.name)}
                                  className="px-2 py-1 rounded-lg text-[11px] font-semibold bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200/60 dark:border-emerald-800/60 hover:bg-emerald-100 transition cursor-pointer"
                                >
                                  Clock In
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => handleOpenEdit(st)}
                                className="p-1.5 rounded-lg text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
                                title="Edit stylist profile"
                              >
                                <Edit2 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={(e) => setStaffToDelete({ staff: st, anchorEl: e.currentTarget })}
                                className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/50 transition cursor-pointer"
                                title="Delete stylist"
                              >
                                <TrashIcon className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          ) : (
            <div className="lg:flex-1 lg:min-h-0 lg:overflow-y-auto overscroll-contain scrollbar-none pb-2">
            <div className="grid grid-cols-1 @[540px]:grid-cols-2 @[860px]:grid-cols-3 @[1180px]:grid-cols-4 gap-3.5">
              {paginatedStaff.map(st => {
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
                            <h3 className="text-xs font-bold text-slate-900 dark:text-white whitespace-normal break-words leading-snug">
                              {st.name}
                            </h3>
                            <div className="text-[11px] font-medium text-teal-600 dark:text-teal-400 whitespace-normal break-words leading-snug">
                              {st.role}
                            </div>
                          </div>
                        </div>

                        {/* Status Badge */}
                        <span
                          className={`text-[10px] font-semibold px-2 py-0.5 rounded-md shrink-0 ${
                            st.status === 'in_chair'
                              ? 'bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border border-amber-200/80 dark:border-amber-800/80'
                              : st.status === 'available'
                              ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200/80 dark:border-emerald-800/80'
                              : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 border border-slate-200 dark:border-slate-700'
                          }`}
                        >
                          {st.status === 'in_chair' ? (
                            <span className="salon-active-shimmer-amber">On Chair</span>
                          ) : st.status === 'available' ? (
                            'Available'
                          ) : st.status === 'break' ? (
                            'Break'
                          ) : (
                            'Absent'
                          )}
                        </span>
                      </div>

                      {/* Station, Phone & Shift */}
                      <div className="mt-3 grid grid-cols-2 gap-2 text-[11px] bg-slate-50/70 dark:bg-slate-900/60 p-2.5 rounded-xl border border-slate-200/60 dark:border-slate-800">
                        <div>
                          <span className="text-slate-400 block text-[10.5px] font-semibold">Assigned Chair</span>
                          <span className="font-semibold text-slate-800 dark:text-slate-200 whitespace-normal break-words leading-snug block">
                            {st.chairNumber}
                          </span>
                        </div>
                        <div>
                          <span className="text-slate-400 block text-[10.5px] font-semibold">Shift Timing</span>
                          <span className="tabular-nums text-slate-700 dark:text-slate-300 text-[10.5px]">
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
                        <button
                          type="button"
                          onClick={(e) => setStaffToDelete({ staff: st, anchorEl: e.currentTarget })}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/50 transition cursor-pointer"
                          title="Delete stylist"
                        >
                          <TrashIcon className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
              );
            })}
            </div>
            </div>
          )}
        </div>
      )}

      {/* ─────────────────────────────────────────────────────────────────────────────
          TAB 2: LIVE ATTENDANCE & SHIFTS BOARD
          ───────────────────────────────────────────────────────────────────────────── */}
      {activeTab === 'attendance' && (
        <div className="space-y-4 lg:space-y-0 lg:flex-1 lg:min-h-0 lg:flex lg:flex-col lg:overflow-hidden lg:gap-4">
          {/* Attendance Table */}
          <div className="h-fit max-h-full lg:min-h-0 flex flex-col rounded-2xl bg-white dark:bg-[#0f172a] border border-slate-200/80 dark:border-slate-800 shadow-2xs overflow-hidden">
            <div className="overflow-x-auto lg:flex-1 lg:min-h-0 lg:overflow-y-auto overscroll-contain scrollbar-none">
              <table className="w-full text-left text-xs border-collapse">
                <thead className="sticky top-0 z-10 bg-slate-50/95 dark:bg-slate-900/95 backdrop-blur-sm">
                  <tr className="border-b border-slate-100 dark:border-slate-800/80 bg-slate-50/70 dark:bg-slate-900/60 text-slate-500 dark:text-slate-400 text-[11px] font-semibold">
                    <th className="px-3 @[960px]:px-4 py-2.5 text-center align-middle whitespace-nowrap">Stylist / Staff</th>
                    <th className="hidden @[720px]:table-cell px-2.5 @[960px]:px-4 py-2.5 text-center align-middle whitespace-nowrap">Role</th>
                    <th className="hidden @[580px]:table-cell px-2.5 @[960px]:px-4 py-2.5 text-center align-middle whitespace-nowrap">Check-In</th>
                    <th className="hidden @[840px]:table-cell px-2.5 @[960px]:px-4 py-2.5 text-center align-middle whitespace-nowrap">Check-Out</th>
                    <th className="hidden @[940px]:table-cell px-2.5 @[960px]:px-4 py-2.5 text-center align-middle whitespace-nowrap">Logged Hours</th>
                    <th className="px-2.5 @[960px]:px-4 py-2.5 text-center align-middle whitespace-nowrap">Status</th>
                    <th className="pl-2 pr-3 @[960px]:px-4 py-2.5 text-center align-middle whitespace-nowrap">Quick Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-slate-700 dark:text-slate-300">
                  {filteredAttendance.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="px-4 py-8 text-center text-xs text-slate-400">
                        No matching attendance records for {selectedDate}
                      </td>
                    </tr>
                  ) : (
                    paginatedAttendance.map(rec => {
                      const checkInFormatted = rec.checkInTime
                        ? new Date(rec.checkInTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
                        : '-';

                      const checkOutFormatted = rec.checkOutTime
                        ? new Date(rec.checkOutTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
                        : 'In Progress';

                      return (
                        <tr key={rec._id} className="hover:bg-slate-50/60 dark:hover:bg-slate-900/40 transition">
                          <td className="px-3 @[960px]:px-4 py-2.5 text-left align-middle">
                            <div className="font-bold text-slate-900 dark:text-white break-words leading-snug">
                              {rec.staffName}
                            </div>
                            <div className="text-[10.5px] text-slate-500 dark:text-slate-400 break-words leading-snug mt-0.5 @[720px]:hidden">
                              <span className="font-semibold text-slate-600 dark:text-slate-300">Role:</span> {rec.staffRole || 'Stylist'}
                            </div>
                            <div className="text-[10.5px] text-slate-500 dark:text-slate-400 tabular-nums leading-snug mt-0.5 @[580px]:hidden">
                              <span className="font-semibold text-slate-600 dark:text-slate-300">Check-In:</span> {checkInFormatted}
                            </div>
                            <div className="text-[10.5px] text-slate-500 dark:text-slate-400 tabular-nums leading-snug mt-0.5 @[840px]:hidden">
                              <span className="font-semibold text-slate-600 dark:text-slate-300">Check-Out:</span> {checkOutFormatted}
                            </div>
                            <div className="text-[10.5px] text-slate-500 dark:text-slate-400 tabular-nums leading-snug mt-0.5 @[940px]:hidden">
                              <span className="font-semibold text-slate-600 dark:text-slate-300">Logged Hours:</span> {rec.workingHours ? `${rec.workingHours} hrs` : '8.0 hrs'}
                            </div>
                          </td>
                          <td className="hidden @[720px]:table-cell px-2.5 @[960px]:px-4 py-2.5 text-center align-middle text-slate-500 dark:text-slate-400 break-words leading-snug">
                            {rec.staffRole || 'Stylist'}
                          </td>
                          <td className="hidden @[580px]:table-cell px-2.5 @[960px]:px-4 py-2.5 text-center align-middle tabular-nums text-[11px] text-slate-800 dark:text-slate-200">
                            {checkInFormatted}
                          </td>
                          <td className="hidden @[840px]:table-cell px-2.5 @[960px]:px-4 py-2.5 text-center align-middle tabular-nums text-[11px] text-slate-800 dark:text-slate-200">
                            {checkOutFormatted}
                          </td>
                          <td className="hidden @[940px]:table-cell px-2.5 @[960px]:px-4 py-2.5 text-center align-middle tabular-nums text-slate-600 dark:text-slate-300 font-semibold">
                            {rec.workingHours ? `${rec.workingHours} hrs` : '8.0 hrs'}
                          </td>
                          <td className="px-2.5 @[960px]:px-4 py-2.5 text-center align-middle">
                            <SalonSelect
                              value={rec.status}
                              onChange={e => handleUpdateAttendanceStatus(rec, e.target.value)}
                              className={`text-[10px] font-bold px-2 py-1 rounded-lg border focus:outline-none cursor-pointer mx-auto ${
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
                            </SalonSelect>
                          </td>
                          <td className="pl-2 pr-3 @[960px]:px-4 py-2.5 text-center align-middle whitespace-nowrap">
                            {rec.status === 'Absent' ||
                            rec.status === 'On_Leave' ||
                            !rec.checkInTime ||
                            Boolean(rec.checkOutTime) ? (
                              <button
                                type="button"
                                onClick={() => handleClockIn(rec.staffId, rec.staffName, rec.date)}
                                className="px-2.5 py-1 rounded-lg text-[10.5px] font-semibold bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200/60 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800/60 transition cursor-pointer"
                              >
                                {rec.checkOutTime ? 'Re-Clock In' : 'Clock In'}
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => handleClockOut(rec.staffId, rec.staffName, rec.date)}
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
        <div className="space-y-4 lg:space-y-0 lg:flex-1 lg:min-h-0 lg:flex lg:flex-col lg:overflow-hidden lg:gap-4">
          {/* Commission KPI Banner */}
          <div className="p-4 rounded-2xl bg-slate-900 dark:bg-[#121318] text-white shadow-sm flex flex-col md:flex-row items-stretch md:items-center justify-between gap-4 border border-slate-800 shrink-0">
            <div>
              <div className="flex items-center gap-2 text-teal-300 text-xs font-semibold">
                <Award className="w-4 h-4" />
                <span>Monthly Stylist Earnings & Commission Report ({selectedMonth})</span>
              </div>
              <p className="text-xs text-slate-300 mt-1 max-w-xl">
                Dynamic tiered revenue commission splits calculated automatically from completed treatment appointments
              </p>
            </div>

            <div className="flex items-center gap-4 border-t md:border-t-0 md:border-l border-white/10 pt-3 md:pt-0 md:pl-5">
              <div>
                <span className="text-[11px] text-teal-200 font-semibold block">Gross Sales Billed</span>
                <span className="text-lg font-bold tabular-nums text-white">
                  ₹{(commissionReport?.totalGrossRevenue ?? 0).toLocaleString('en-IN')}
                </span>
              </div>

              <div>
                <span className="text-[11px] text-amber-200 font-semibold block">Total Payable Pool</span>
                <span className="text-lg font-bold tabular-nums text-amber-300">
                  ₹{(commissionReport?.totalPayoutPool ?? 0).toLocaleString('en-IN')}
                </span>
              </div>
            </div>
          </div>

          {/* Detailed Commission Table */}
          <div className="h-fit max-h-full lg:min-h-0 flex flex-col rounded-2xl bg-white dark:bg-[#0f172a] border border-slate-200/80 dark:border-slate-800 shadow-2xs overflow-hidden">
            <div className="p-4 border-b border-slate-100 dark:border-slate-800/80 flex items-center justify-between shrink-0">
              <div>
                <h3 className="text-xs font-bold text-slate-900 dark:text-white">Stylist Earnings Breakdown</h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  Base retainer plus revenue-share commission per team member.
                </p>
              </div>

              <button
                type="button"
                onClick={handleExportPayrollCsv}
                className="px-3 py-1.5 rounded-xl border border-slate-200/80 dark:border-slate-800 text-slate-700 dark:text-slate-300 text-xs font-semibold flex items-center gap-1.5 hover:bg-slate-50 dark:hover:bg-slate-800 transition cursor-pointer"
              >
                <Download className="w-3.5 h-3.5 text-teal-600" />
                <span>Export Payroll</span>
              </button>
            </div>

            <div className="overflow-x-auto lg:flex-1 lg:min-h-0 lg:overflow-y-auto overscroll-contain scrollbar-none">
              <table className="w-full text-left text-xs border-collapse">
                <thead className="sticky top-0 z-10 bg-slate-50/95 dark:bg-slate-900/95 backdrop-blur-sm">
                  <tr className="border-b border-slate-100 dark:border-slate-800/80 bg-slate-50/70 dark:bg-slate-900/60 text-slate-500 dark:text-slate-400 text-[11px] font-semibold">
                    <th className="px-3 @[960px]:px-4 py-2.5 text-center align-middle whitespace-nowrap">Stylist</th>
                    <th className="hidden @[920px]:table-cell px-2.5 @[960px]:px-4 py-2.5 text-center align-middle whitespace-nowrap">Station</th>
                    <th className="hidden @[720px]:table-cell px-2.5 @[960px]:px-4 py-2.5 text-center align-middle whitespace-nowrap">Commission</th>
                    <th className="hidden @[820px]:table-cell px-2.5 @[960px]:px-4 py-2.5 text-center align-middle whitespace-nowrap">Services</th>
                    <th className="px-2.5 @[960px]:px-4 py-2.5 text-center align-middle whitespace-nowrap">Service Sales</th>
                    <th className="hidden @[620px]:table-cell px-2.5 @[960px]:px-4 py-2.5 text-center align-middle whitespace-nowrap">Commission Earned</th>
                    <th className="hidden @[980px]:table-cell px-2.5 @[960px]:px-4 py-2.5 text-center align-middle whitespace-nowrap">Base Salary</th>
                    <th className="pl-2 pr-3 @[960px]:px-4 py-2.5 text-center align-middle whitespace-nowrap">Net Payout</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-slate-700 dark:text-slate-300">
                  {commissionItems.length > 0 ? (
                    paginatedCommissions.map(item => (
                      <tr key={item.staffId} className="hover:bg-slate-50/60 dark:hover:bg-slate-900/40 transition">
                        <td className="px-3 @[960px]:px-4 py-2.5 text-left align-middle">
                          <div className="font-bold text-slate-900 dark:text-white break-words leading-snug">{item.staffName}</div>
                          <div className="text-[10px] text-slate-400 break-words leading-snug mt-0.5">{item.role}</div>
                          <div className="text-[10.5px] text-slate-500 dark:text-slate-400 tabular-nums leading-snug mt-0.5 @[920px]:hidden">
                            <span className="font-semibold text-slate-600 dark:text-slate-300">Station:</span> {item.chairNumber}
                          </div>
                          <div className="text-[10.5px] text-slate-500 dark:text-slate-400 tabular-nums leading-snug mt-0.5 @[720px]:hidden">
                            <span className="font-semibold text-slate-600 dark:text-slate-300">Commission:</span> {item.commissionRate}%
                          </div>
                          <div className="text-[10.5px] text-slate-500 dark:text-slate-400 tabular-nums leading-snug mt-0.5 @[820px]:hidden">
                            <span className="font-semibold text-slate-600 dark:text-slate-300">Services:</span> {item.totalServices}
                          </div>
                        </td>
                        <td className="hidden @[920px]:table-cell px-2.5 @[960px]:px-4 py-2.5 text-center align-middle text-slate-500 tabular-nums text-[11px]">
                          {item.chairNumber}
                        </td>
                        <td className="hidden @[720px]:table-cell px-2.5 @[960px]:px-4 py-2.5 text-center align-middle">
                          <span className="font-bold text-teal-700 dark:text-teal-300 tabular-nums">
                            {item.commissionRate}%
                          </span>
                        </td>
                        <td className="hidden @[820px]:table-cell px-2.5 @[960px]:px-4 py-2.5 text-center align-middle tabular-nums font-semibold">
                          {item.totalServices}
                        </td>
                        <td className="px-2.5 @[960px]:px-4 py-2.5 text-center align-middle tabular-nums font-medium text-slate-900 dark:text-white">
                          ₹{item.totalRevenue.toLocaleString('en-IN')}
                        </td>
                        <td className="hidden @[620px]:table-cell px-2.5 @[960px]:px-4 py-2.5 text-center align-middle tabular-nums font-bold text-teal-600 dark:text-teal-400">
                          ₹{item.commissionEarned.toLocaleString('en-IN')}
                        </td>
                        <td className="hidden @[980px]:table-cell px-2.5 @[960px]:px-4 py-2.5 text-center align-middle tabular-nums text-slate-500">
                          ₹{item.salaryBase.toLocaleString('en-IN')}
                        </td>
                        <td className="pl-2 pr-3 @[960px]:px-4 py-2.5 text-center align-middle tabular-nums font-bold text-slate-900 dark:text-white">
                          <div>₹{item.totalPayout.toLocaleString('en-IN')}</div>
                          <div className="text-[10.5px] font-semibold text-teal-600 dark:text-teal-400 mt-0.5 @[620px]:hidden">
                            <span className="font-semibold text-slate-500 dark:text-slate-400">Commission Earned:</span> ₹{item.commissionEarned.toLocaleString('en-IN')}
                          </div>
                          <div className="text-[10.5px] font-normal text-slate-500 dark:text-slate-400 mt-0.5 @[980px]:hidden">
                            <span className="font-semibold text-slate-600 dark:text-slate-300">Base Salary:</span> ₹{item.salaryBase.toLocaleString('en-IN')}
                          </div>
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan={8} className="px-4 py-8 text-center text-xs text-slate-400">
                        <span className="salon-active-shimmer">Loading commission calculations...</span>
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
      </div>

      {/* ─────────────────────────────────────────────────────────────────────────────
          ADD / EDIT STAFF INSPECTOR / MOBILE BOTTOM SHEET (Opens Below KPIs)
          ───────────────────────────────────────────────────────────────────────────── */}
      <SalonSplitInspector
        isOpen={isStaffModalOpen}
        panelKey={`staff-form-${editingStaff?._id || 'new'}`}
        onClose={() => setIsStaffModalOpen(false)}
        surface="slate"
        size="standard"
        ariaLabel="Stylist Profile Form"
      >
          <div className="flex flex-col flex-initial min-h-0 max-h-full overflow-hidden">
            {/* Modal Header */}
            <div className="p-4 flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2 min-w-0">
                <div className="w-8 h-8 rounded-xl bg-teal-50 dark:bg-teal-950/60 text-teal-600 dark:text-teal-400 flex items-center justify-center shrink-0">
                  <Scissors className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-xs font-bold text-slate-900 dark:text-white whitespace-normal break-words leading-snug">
                    {editingStaff ? 'Edit Stylist Profile' : 'Add New Stylist'}
                  </h3>
                  <p className="text-[10px] text-slate-500 dark:text-slate-400 whitespace-normal break-words leading-snug">
                    Staff details, chair assignment, shift &amp; commission
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsStaffModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-white/70 dark:hover:bg-white/[0.08] transition shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Paged Zero-Scroll Body */}
            <SalonPagedForm
              resetKey={`${isStaffModalOpen}-${editingStaff?._id || 'new'}`}
              onSubmit={handleSaveStaff}
              onCancel={() => setIsStaffModalOpen(false)}
              submitLabel={editingStaff ? 'Update Profile' : 'Save Stylist'}
              submittingLabel="Saving..."
              isSubmitting={isSubmitting}
              footerClassName="!bg-transparent !border-t-0"
              blocks={[
                {
                  id: 'staff-identity',
                  content: (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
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
                          className="w-full px-3 py-1.5 rounded-xl text-xs bg-white/82 focus:bg-white dark:bg-white/[0.06] dark:focus:bg-white/[0.1] border border-slate-200/85 dark:border-white/10 focus:outline-none focus:ring-1 focus:ring-slate-400 text-slate-900 dark:text-white"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                          Phone Number *
                        </label>
                        <input
                          type="tel"
                          required
                          data-salon-phone="true"
                          placeholder="+91 98111 22334"
                          value={formData.phone}
                          onChange={e => setFormData({ ...formData, phone: e.target.value })}
                          className="w-full px-3 py-1.5 rounded-xl text-xs bg-white/82 focus:bg-white dark:bg-white/[0.06] dark:focus:bg-white/[0.1] border border-slate-200/85 dark:border-white/10 focus:outline-none focus:ring-1 focus:ring-slate-400 text-slate-900 dark:text-white tabular-nums"
                        />
                      </div>
                    </div>
                  ),
                },
                {
                  id: 'staff-email-role',
                  content: (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 items-end">
                      <div className="flex flex-col justify-end">
                        <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                          Email Address
                        </label>
                        <input
                          type="email"
                          placeholder="rahul@salon.com"
                          value={formData.email}
                          onChange={e => setFormData({ ...formData, email: e.target.value })}
                          className="w-full px-3 py-1.5 rounded-xl text-xs bg-white/82 focus:bg-white dark:bg-white/[0.06] dark:focus:bg-white/[0.1] border border-slate-200/85 dark:border-white/10 focus:outline-none focus:ring-1 focus:ring-slate-400 text-slate-900 dark:text-white"
                        />
                      </div>
                      <div className="flex flex-col justify-end">
                        <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                          Role / Specialty *
                        </label>
                        <SalonSelect
                          value={formData.role}
                          onChange={e => setFormData({ ...formData, role: e.target.value })}
                          className="w-full px-3 py-1.5 rounded-xl text-xs bg-white/82 focus:bg-white dark:bg-white/[0.06] dark:focus:bg-white/[0.1] border border-slate-200/85 dark:border-white/10 focus:outline-none focus:ring-1 focus:ring-slate-400 text-slate-900 dark:text-white cursor-pointer"
                        >
                          {ROLE_OPTIONS.filter(r => r !== 'All').map(r => (
                            <option key={r} value={r}>
                              {r}
                            </option>
                          ))}
                        </SalonSelect>
                      </div>
                    </div>
                  ),
                },
                {
                  id: 'staff-chair',
                  content: (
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
                        className="w-full px-3 py-1.5 rounded-xl text-xs bg-white/82 focus:bg-white dark:bg-white/[0.06] dark:focus:bg-white/[0.1] border border-slate-200/85 dark:border-white/10 focus:outline-none focus:ring-1 focus:ring-slate-400 text-slate-900 dark:text-white"
                      />
                    </div>
                  ),
                },
                {
                  id: 'staff-pay',
                  content: (
                    <div className="grid grid-cols-2 gap-2.5">
                      <div>
                        <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                          Commission (%) *
                        </label>
                        <input
                          type="number"
                          min="0"
                          max="100"
                          required
                          value={formData.commissionRate}
                          onChange={e => setFormData({ ...formData, commissionRate: Number(e.target.value) })}
                          className="w-full px-3 py-1.5 rounded-xl text-xs bg-white/82 focus:bg-white dark:bg-white/[0.06] dark:focus:bg-white/[0.1] border border-slate-200/85 dark:border-white/10 focus:outline-none focus:ring-1 focus:ring-slate-400 text-slate-900 dark:text-white tabular-nums"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                          Base Salary (₹)
                        </label>
                        <input
                          type="number"
                          min="0"
                          step="1000"
                          value={formData.salaryBase}
                          onChange={e => setFormData({ ...formData, salaryBase: Number(e.target.value) })}
                          className="w-full px-3 py-1.5 rounded-xl text-xs bg-white/82 focus:bg-white dark:bg-white/[0.06] dark:focus:bg-white/[0.1] border border-slate-200/85 dark:border-white/10 focus:outline-none focus:ring-1 focus:ring-slate-400 text-slate-900 dark:text-white tabular-nums"
                        />
                      </div>
                    </div>
                  ),
                },
                {
                  id: 'staff-shift',
                  content: (
                    <div className="grid grid-cols-2 gap-2.5">
                      <div>
                        <label className="block text-[10px] font-bold text-slate-500 mb-1">Shift Start</label>
                        <input
                          type="time"
                          value={formData.shiftStart}
                          onChange={e => setFormData({ ...formData, shiftStart: e.target.value })}
                          className="w-full px-2 py-1 rounded-xl text-xs bg-white/82 focus:bg-white dark:bg-white/[0.06] dark:focus:bg-white/[0.1] border border-slate-200/85 dark:border-white/10 tabular-nums text-slate-800 dark:text-slate-200"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-bold text-slate-500 mb-1">Shift End</label>
                        <input
                          type="time"
                          value={formData.shiftEnd}
                          onChange={e => setFormData({ ...formData, shiftEnd: e.target.value })}
                          className="w-full px-2 py-1 rounded-xl text-xs bg-white/82 focus:bg-white dark:bg-white/[0.06] dark:focus:bg-white/[0.1] border border-slate-200/85 dark:border-white/10 tabular-nums text-slate-800 dark:text-slate-200"
                        />
                      </div>
                    </div>
                  ),
                },
                {
                  id: 'staff-specialties',
                  content: (
                    <div>
                      <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                        Specialties (Comma Separated)
                      </label>
                      <input
                        type="text"
                        placeholder="e.g. French Balayage, Layer Cut, Keratin, Beard Styling"
                        value={formData.specialties}
                        onChange={e => setFormData({ ...formData, specialties: e.target.value })}
                        className="w-full px-3 py-1.5 rounded-xl text-xs bg-white/82 focus:bg-white dark:bg-white/[0.06] dark:focus:bg-white/[0.1] border border-slate-200/85 dark:border-white/10 focus:outline-none focus:ring-1 focus:ring-slate-400 text-slate-900 dark:text-white"
                      />
                    </div>
                  ),
                },
              ] satisfies SalonPagedFormBlock[]}
            />
          </div>
      </SalonSplitInspector>

      <SalonConfirmDialog
        open={Boolean(staffToDelete)}
        title="Remove Stylist From Roster"
        description={
          staffToDelete
            ? `Archive ${staffToDelete.staff.name} (${staffToDelete.staff.role}) from the active schedule and roster? Existing historical invoices stay intact.`
            : ''
        }
        confirmLabel="Remove Stylist"
        tone="danger"
        isBusy={isDeletingStaff}
        anchorEl={staffToDelete?.anchorEl ?? null}
        onCancel={() => setStaffToDelete(null)}
        onConfirm={handleDeleteStaff}
      />
        </div>
      </MotionConfig>
    </div>
  );
};

export default SalonStaffView;
