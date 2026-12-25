'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { MotionConfig } from 'framer-motion';
import { SalonSelect } from '../shared/SalonSelect';
import {
  buildSalonCacheKey,
  getSalonCached,
  setSalonCached,
} from '../shared/salonDataCache';
import {
  SalonDateFilterSection,
  SalonDateFilterState,
  createDefaultSalonDateFilterState,
  matchesSalonDateWindow,
  resolveActiveSalonDateWindow,
  toLocalIsoDateString,
} from '../shared/SalonDateFilterSection';
import { SalonSegmentedControl } from '../shared/SalonSegmentedControl';
import { SalonPhoneInline, formatSalonPhone } from '../shared/salonPhone';
import { SalonMobileListContainer, SalonMobileListRow } from '../shared/SalonMobileListRow';
import {
  SALON_MOBILE_CARD_GRID_CLASS,
  SALON_STANDARD_GRID_BREAKPOINTS,
  SALON_STANDARD_GRID_COLS_CLASS,
  SalonAdaptiveFilterDrawer,
  SalonEmptyState,
  SalonFilterDisclosureSection,
  SalonFilterSortSection,
  SalonFiltersToggleButton,
  SalonListPagination,
  SalonSortState,
  SalonSortableHeader,
  SalonToolbarBar,
  SalonToolbarOverflowMenu,
  SalonToolbarPrimaryButton,
  SalonToolbarSearch,
  SalonViewMode,
  paginateSalonItems,
  toggleSalonSortState,
  useSalonDynamicPageSize,
  useSalonFilterController,
} from '../shared/SalonToolbarPrimitives';
import {
  SalonAtlasFilterSection,
  SalonSemanticAtlas,
  SalonZoomCanvas,
  appendAtlasViewOption,
  useSalonAnchorPage,
  useSalonAtlasReturnPulse,
  useSalonGridZoomGesture,
  useSalonScrollSelectedIntoView,
} from '../shared/SalonSemanticAtlas';
import {
  ArrowLeft,
  Edit2,
  Eye,
  LayoutGrid,
  LogIn,
  LogOut,
  PanelLeftClose,
  Plus,
  RefreshCw,
  Scissors,
  List,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { apiClient } from '@/lib/api';
import { Tenant } from '@/types';
import { useBranch } from '@/context/BranchContext';
import {
  SalonAttendance,
  SalonAttendanceStatus,
  SalonLeaveType,
  SalonService,
  SalonStaff,
  SalonStaffDocumentAttachment,
} from '@/types/salon';
import { SalonSplitInspector } from '../shared/SalonSplitInspector';
import {
  SALON_TABLE_ACTION_GROUP_CLASS,
  SalonViewActionButton,
  getSalonTableIconBtnClass,
} from '../shared/SalonInspectorPrimitives';
import { SalonKpiCard, SalonKpiStrip } from '../shared/SalonKpiStrip';
import {
  MicroCapsuleBars,
  MicroGradientRing,
  MicroProportionalTrack,
  MicroStepDots,
} from '@/components/widgets/SalonBentoCharts';
import { SalonPagedForm } from '../shared/SalonPagedForm';
import { SalonConfirmDialog, SalonNoticeToast } from '../shared/SalonConfirmPopover';
import {
  STAFF_ROLE_OPTIONS,
  StaffFormState,
  createDefaultStaffFormState,
  formatIsoToDisplay,
  formatStaffCommissionSummary,
  formatShiftTime12h,
  getAttendanceStatusDisplay,
  getFloorStatusDisplay,
  isStaffKycVerified,
  mapStaffToFormState,
  readFileAsAttachment,
} from './salonStaffHelpers';
import { SalonStaffDossierPanel } from './SalonStaffDossierPanel';
import { buildSalonStaffFormBlocks } from './buildSalonStaffFormBlocks';
import { SalonAttendanceInspectorPanel } from './SalonAttendanceInspectorPanel';
import {
  SalonDocumentPreviewModal,
  StaffDocumentPreviewTarget,
} from './SalonDocumentPreviewModal';
import { SalonDrilldownPayload } from '../shared/salonDrilldown';
import { SalonDrilldownFilterPill } from '../shared/SalonDrilldownFilterPill';

interface SalonStaffViewProps {
  tenant: Tenant | null;
  isDarkMode: boolean;
  onBack?: () => void;
  showKpiWidgets?: boolean;
  onNavigateToPayroll?: (staff?: SalonStaff) => void;
  drilldown?: SalonDrilldownPayload<'staff'> | null;
  onConsumeDrilldown?: () => void;
}

type StaffViewTab = 'roster' | 'attendance';
type StaffPanelMode = 'dossier' | 'form' | 'attendance' | null;

const STAFF_LEFT_RAIL_STORAGE_KEY = 'salon_staff_left_rail_open';

export const SalonStaffView: React.FC<SalonStaffViewProps> = ({
  tenant,
  showKpiWidgets = true,
  onNavigateToPayroll,
  drilldown,
  onConsumeDrilldown,
}) => {
  const tenantCacheId = tenant?.id || tenant?.slug;
  const [todayIso] = useState<string>(() => toLocalIsoDateString(new Date()) || '');
  const staffCacheKey = buildSalonCacheKey(tenantCacheId, '/api/salon/staff');
  const attCacheKey = buildSalonCacheKey(tenantCacheId, `/api/salon/attendance?date=${todayIso}&includeAll=true`);
  const srvCacheKey = buildSalonCacheKey(tenantCacheId, '/api/salon/services');
  const [activeTab, setActiveTab] = useState<StaffViewTab>('roster');
  const [activeDrilldownLabel, setActiveDrilldownLabel] = useState<string | null>(null);
  const [staffList, setStaffList] = useState<SalonStaff[]>(() =>
    getSalonCached<SalonStaff[]>(staffCacheKey) || []
  );
  const [servicesCatalog, setServicesCatalog] = useState<SalonService[]>(() =>
    getSalonCached<SalonService[]>(srvCacheKey) || []
  );
  const [attendanceRecords, setAttendanceRecords] = useState<SalonAttendance[]>(() =>
    getSalonCached<SalonAttendance[]>(attCacheKey) || []
  );
  const [isLoading, setIsLoading] = useState(() => !getSalonCached<SalonStaff[]>(staffCacheKey));

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedRole, setSelectedRole] = useState('All');
  const [floorStatusFilter, setFloorStatusFilter] = useState<'all' | 'on_duty' | SalonStaff['status']>('all');
  const [employmentTypeFilter, setEmploymentTypeFilter] = useState<'all' | 'Full-Time' | 'Part-Time' | 'Consultant'>('all');
  const [kycFilter, setKycFilter] = useState<'all' | 'verified' | 'pending'>('all');

  const [attendanceDateFilter, setAttendanceDateFilter] = useState<SalonDateFilterState>(() =>
    createDefaultSalonDateFilterState()
  );
  const [attendanceStatusFilter, setAttendanceStatusFilter] = useState<'all' | 'unmarked' | SalonAttendanceStatus>('all');
  const [complianceFilter, setComplianceFilter] = useState<'all' | 'compliant' | 'overtime'>('all');

  const [rosterViewMode, setRosterViewMode] = useState<SalonViewMode>('table');
  const [rosterSort, setRosterSort] = useState<SalonSortState<'name' | 'role' | 'salary' | 'status'>>({
    field: 'name',
    direction: 'asc',
  });
  const [attendanceSort, setAttendanceSort] = useState<SalonSortState<'name' | 'date' | 'checkIn' | 'hours' | 'status'>>({
    field: 'date',
    direction: 'desc',
  });
  const [rosterPageState, setRosterPageState] = useState<{ key: string; page: number }>({ key: '', page: 1 });
  const [attendancePageState, setAttendancePageState] = useState<{ key: string; page: number }>({ key: '', page: 1 });
  const rosterFilterKey = `${searchQuery}|${selectedRole}|${floorStatusFilter}|${employmentTypeFilter}|${kycFilter}|${rosterSort.field}:${rosterSort.direction}`;
  const attendanceFilterKey = `${searchQuery}|${selectedRole}|${attendanceDateFilter.mode}|${attendanceDateFilter.specificDateIso}|${attendanceDateFilter.rangeStartIso}|${attendanceDateFilter.rangeEndIso}|${attendanceDateFilter.fyStartYear}|${attendanceDateFilter.fyQuarter}|${attendanceStatusFilter}|${complianceFilter}|${attendanceSort.field}:${attendanceSort.direction}`;
  const currentPage = rosterPageState.key === rosterFilterKey ? rosterPageState.page : 1;
  const attendancePage = attendancePageState.key === attendanceFilterKey ? attendancePageState.page : 1;
  const setCurrentPage = useCallback(
    (next: number) => setRosterPageState({ key: rosterFilterKey, page: next }),
    [rosterFilterKey]
  );
  const setAttendancePage = useCallback(
    (next: number) => setAttendancePageState({ key: attendanceFilterKey, page: next }),
    [attendanceFilterKey]
  );
  const [openFilterSections, setOpenFilterSections] = useState({
    role: false,
    floorStatus: true,
    kyc: false,
    date: true,
    attStatus: false,
    compliance: false,
    sort: true,
  });

  // Right Inspector State (Dossier | Form | Attendance Timecard)
  const { salonPersona, isExplicitSalonPersona } = useBranch();
  const [myCommissions, setMyCommissions] = useState<{
    month: string;
    totalCommissionEarned: number;
    serviceCommissionEarned: number;
    productCommissionEarned: number;
    serviceCount: number;
    productCount: number;
    status: string;
  } | null>(null);
  const [panelMode, setPanelMode] = useState<StaffPanelMode>(null);
  const [selectedStaff, setSelectedStaff] = useState<SalonStaff | null>(null);
  const [editingStaff, setEditingStaff] = useState<SalonStaff | null>(null);
  const [selectedAttendance, setSelectedAttendance] = useState<SalonAttendance | null>(null);
  const [attendanceInspectorMode, setAttendanceInspectorMode] = useState<'view' | 'edit'>('view');
  const [formData, setFormData] = useState<StaffFormState>(() => createDefaultStaffFormState(0));
  const [formError, setFormError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [notice, setNotice] = useState<{ id?: string; message: string; tone?: 'success' | 'error' } | null>(null);
  const [staffToDelete, setStaffToDelete] = useState<{ staff: SalonStaff; anchorRect: DOMRect | null } | null>(null);
  const [isDeletingStaff, setIsDeletingStaff] = useState(false);
  const [docPreviewState, setDocPreviewState] = useState<{
    source: 'form' | 'dossier';
    target: StaffDocumentPreviewTarget;
  } | null>(null);

  const showNotification = useCallback((message: string, tone: 'success' | 'error' = 'success') => {
    setNotice({ id: `${Date.now()}`, message, tone });
  }, []);

  const fetchStaff = useCallback(async () => {
    if (isExplicitSalonPersona && salonPersona === 'stylist') {
      return;
    }
    try {
      const data = await apiClient<{ success: boolean; staff: SalonStaff[] }>('/api/salon/staff');
      if (data?.success && data.staff) {
        setSalonCached(staffCacheKey, data.staff);
        setStaffList(data.staff);
        setSelectedStaff((prev) =>
          prev ? data.staff.find((s) => s._id === prev._id) || prev : null
        );
      }
    } catch (err) {
      console.error('Failed to fetch salon staff:', err);
    }
  }, [isExplicitSalonPersona, salonPersona, staffCacheKey]);

  const fetchAttendance = useCallback(async (dateStr: string) => {
    try {
      const data = await apiClient<{ success: boolean; records: SalonAttendance[] }>(
        `/api/salon/attendance?date=${encodeURIComponent(dateStr)}&includeAll=true`
      );
      if (data?.success && data.records) {
        setSalonCached(buildSalonCacheKey(tenantCacheId, `/api/salon/attendance?date=${dateStr}&includeAll=true`), data.records);
        setAttendanceRecords(data.records);
      }
    } catch (err) {
      console.error('Failed to fetch attendance:', err);
    }
  }, [tenantCacheId]);

  useEffect(() => {
    if (!isExplicitSalonPersona || salonPersona !== 'stylist') {
      return;
    }
    let active = true;
    apiClient<{ success: boolean; month: string; records: Array<Record<string, unknown>> }>('/api/salon/staff/my-commissions')
      .then((res) => {
        if (!active || !res?.success) return;
        const first = Array.isArray(res.records) ? res.records[0] : null;
        if (first) {
          setMyCommissions({
            month: res.month,
            totalCommissionEarned: Number(first.totalCommissionEarned || 0),
            serviceCommissionEarned: Number(first.serviceCommissionEarned || 0),
            productCommissionEarned: Number(first.productCommissionEarned || 0),
            serviceCount: Number(first.serviceCount || 0),
            productCount: Number(first.productCount || 0),
            status: String(first.status || 'draft'),
          });
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [isExplicitSalonPersona, salonPersona]);

  const loadAllData = useCallback(async (showSpinner = true) => {
    if (showSpinner) setIsLoading(true);
    await Promise.all([fetchStaff(), fetchAttendance(todayIso)]);
    setIsLoading(false);
  }, [fetchStaff, fetchAttendance, todayIso]);

  useEffect(() => {
    let active = true;
    const isRestrictedStylist = isExplicitSalonPersona && salonPersona === 'stylist';
    Promise.all([
      isRestrictedStylist
        ? Promise.resolve(null)
        : apiClient<{ success: boolean; staff: SalonStaff[] }>('/api/salon/staff'),
      apiClient<{ success: boolean; records: SalonAttendance[] }>(
        `/api/salon/attendance?date=${encodeURIComponent(todayIso)}&includeAll=true`
      ),
      apiClient<{ success: boolean; services: SalonService[] }>('/api/salon/services').catch(() => null),
    ])
      .then(([staffRes, attRes, srvRes]) => {
        if (!active) return;
        if (staffRes?.success && staffRes.staff) {
          setSalonCached(staffCacheKey, staffRes.staff);
          setStaffList(staffRes.staff);
        }
        if (attRes?.success && attRes.records) {
          setSalonCached(attCacheKey, attRes.records);
          setAttendanceRecords(attRes.records);
        }
        if (srvRes?.success && srvRes.services) {
          setSalonCached(srvCacheKey, srvRes.services);
          setServicesCatalog(srvRes.services);
        }
      })
      .catch((err) => console.error('Failed loading staff workspace:', err))
      .finally(() => {
        if (active) setIsLoading(false);
      });

    const onStaffUpdated = () => {
      void loadAllData(false);
    };
    window.addEventListener('salon-staff-updated', onStaffUpdated);
    window.addEventListener('salon-data-updated', onStaffUpdated);
    return () => {
      active = false;
      window.removeEventListener('salon-staff-updated', onStaffUpdated);
      window.removeEventListener('salon-data-updated', onStaffUpdated);
    };
  }, [todayIso, loadAllData, isExplicitSalonPersona, salonPersona]);

  const closeInspector = useCallback(() => {
    setPanelMode(null);
    setEditingStaff(null);
    setSelectedAttendance(null);
    setAttendanceInspectorMode('view');
    setFormError(null);
  }, []);

  const handleOpenAdd = () => {
    if (panelMode === 'form' && !editingStaff) {
      closeInspector();
      return;
    }
    setFormError(null);
    setEditingStaff(null);
    setFormData(createDefaultStaffFormState(staffList.length));
    setPanelMode('form');
  };

  const handleOpenEdit = (st: SalonStaff) => {
    if (panelMode === 'form' && editingStaff?._id === st._id) {
      closeInspector();
      return;
    }
    setFormError(null);
    setEditingStaff(st);
    setFormData(mapStaffToFormState(st));
    setPanelMode('form');
  };

  const handleOpenDossier = (st: SalonStaff) => {
    if (panelMode === 'dossier' && selectedStaff?._id === st._id) {
      closeInspector();
      return;
    }
    setSelectedStaff(st);
    setEditingStaff(null);
    setPanelMode('dossier');
  };

  const handleOpenAttendanceInspector = (rec: SalonAttendance, nextMode: 'view' | 'edit' = 'view') => {
    if (
      panelMode === 'attendance' &&
      selectedAttendance?._id === rec._id &&
      attendanceInspectorMode === nextMode
    ) {
      closeInspector();
      return;
    }
    setSelectedAttendance(rec);
    setAttendanceInspectorMode(nextMode);
    setPanelMode('attendance');
  };

  const handleSaveStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!formData.name.trim() || !formData.phone.trim() || !formData.role) {
      setFormError('Full name, mobile phone, and role are required.');
      return;
    }

    setIsSubmitting(true);
    try {
      const payload = {
        employeeCode: formData.employeeCode.trim() || undefined,
        name: formData.name.trim(),
        phone: formData.phone.trim(),
        email: formData.email.trim() || undefined,
        role: formData.role,
        chairNumber: formData.chairNumber.trim() || 'Station 1',
        employmentType: formData.employmentType,
        joiningDate: formData.joiningDate,
        weeklyOffDay: formData.weeklyOffDay,
        breakMinutesDefault: Number(formData.breakMinutesDefault || 60),
        shiftHours: {
          start: formData.shiftStart,
          end: formData.shiftEnd,
        },
        specialties: formData.specialties
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        fatherOrSpouseName: formData.fatherOrSpouseName.trim() || undefined,
        dateOfBirth: formData.dateOfBirth || undefined,
        gender: formData.gender,
        bloodGroup: formData.bloodGroup,
        maritalStatus: formData.maritalStatus,
        currentAddress: formData.currentAddress.trim() || undefined,
        permanentAddress:
          formData.permanentAddress.trim() || formData.currentAddress.trim() || undefined,
        emergencyContact: {
          name: formData.emergencyName.trim(),
          relation: formData.emergencyRelation.trim(),
          phone: formData.emergencyPhone.trim(),
        },
        aadhaarNumber: formData.aadhaarNumber.trim() || undefined,
        panNumber: formData.panNumber.trim().toUpperCase() || undefined,
        documents: formData.documents,
        education: {
          highestDegree: formData.highestDegree.trim(),
          passingYear: formData.passingYear.trim(),
          academyName: formData.academyName.trim(),
          certifications: formData.certifications.trim(),
          licenseNumber: formData.licenseNumber.trim(),
        },
        experience: {
          totalYears: Number(formData.totalYears || 0),
          previousSalonName: formData.previousSalonName.trim(),
          lastRole: formData.lastRole.trim(),
        },
        commissionRate:
          formData.commissionRate.trim() === ''
            ? null
            : Math.min(100, Math.max(0, Number(formData.commissionRate))),
        commissionRules: formData.commissionRules,
        salaryBase: Number(formData.salaryBase),
        leaveLedger: {
          earnedTotal: Number(formData.earnedTotal || 15),
          earnedUsed: editingStaff?.leaveLedger?.earnedUsed ?? 0,
          sickTotal: Number(formData.sickTotal || 12),
          sickUsed: editingStaff?.leaveLedger?.sickUsed ?? 0,
          casualTotal: Number(formData.casualTotal || 12),
          casualUsed: editingStaff?.leaveLedger?.casualUsed ?? 0,
          lopDays: editingStaff?.leaveLedger?.lopDays ?? 0,
        },
        bankDetails: {
          bankName: formData.bankName.trim(),
          accountNumber: formData.accountNumber.trim(),
          ifscCode: formData.ifscCode.trim().toUpperCase(),
          upiId: formData.upiId.trim(),
        },
        salaryStructure: {
          basicWage: formData.basicWage,
          hraAllowance: formData.hraAllowance,
          otherAllowance: formData.otherAllowance,
          professionalTax: Number(formData.professionalTax || 0),
          tdsRate: Number(formData.tdsRate || 0),
          epfEnabled: Boolean(formData.epfEnabled),
          esicEnabled: Boolean(formData.esicEnabled),
        },
      };

      if (editingStaff) {
        const data = await apiClient<{ success: boolean; staff?: SalonStaff }>(
          `/api/salon/staff/${editingStaff._id}`,
          { method: 'PUT', body: JSON.stringify(payload) }
        );
        if (data?.success) {
          showNotification(`Updated full profile for ${formData.name}`);
          if (data.staff) setSelectedStaff(data.staff);
        }
      } else {
        const data = await apiClient<{ success: boolean; staff?: SalonStaff }>('/api/salon/staff', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        if (data?.success) {
          showNotification(`Added stylist ${formData.name} with statutory profile`);
        }
      }

      closeInspector();
      await fetchStaff();
      window.dispatchEvent(new CustomEvent('salon-staff-updated'));
      window.dispatchEvent(new CustomEvent('salon-data-updated'));
    } catch (err: unknown) {
      setFormError(err instanceof Error ? err.message : 'Failed to save stylist profile');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleUploadStaffDocument = useCallback(
    async (
      st: SalonStaff,
      docKey: keyof NonNullable<SalonStaff['documents']>,
      attachment: SalonStaffDocumentAttachment
    ) => {
      try {
        const nextDocs = { ...(st.documents || {}), [docKey]: attachment };
        const res = await apiClient<{ success: boolean; staff?: SalonStaff }>(
          `/api/salon/staff/${st._id}`,
          {
            method: 'PUT',
            body: JSON.stringify({
              documents: nextDocs,
              ...(docKey === 'profilePhoto' && attachment.dataUrl
                ? { photoUrl: attachment.dataUrl }
                : {}),
            }),
          }
        );
        if (res?.success) {
          showNotification(`Uploaded ${attachment.fileName}`);
          await fetchStaff();
          window.dispatchEvent(new CustomEvent('salon-staff-updated'));
        }
      } catch (err: unknown) {
        showNotification(err instanceof Error ? err.message : 'Document upload failed', 'error');
      }
    },
    [fetchStaff, showNotification]
  );

  const handleDeleteStaff = async () => {
    if (!staffToDelete) return;
    const target = staffToDelete.staff;
    setIsDeletingStaff(true);
    try {
      const res = await apiClient<{ success: boolean }>(`/api/salon/staff/${target._id}`, {
        method: 'DELETE',
      });
      if (res?.success) {
        setStaffList((prev) => prev.filter((s) => s._id !== target._id));
        if (editingStaff?._id === target._id || selectedStaff?._id === target._id) {
          closeInspector();
        }
        showNotification(`${target.name} removed from active roster`);
        window.dispatchEvent(new CustomEvent('salon-staff-updated'));
        window.dispatchEvent(new CustomEvent('salon-data-updated'));
      }
    } catch (err: unknown) {
      showNotification(err instanceof Error ? err.message : 'Failed to remove stylist', 'error');
    } finally {
      setIsDeletingStaff(false);
      setStaffToDelete(null);
    }
  };

  const activePunchDate =
    attendanceDateFilter.mode === 'specific' && attendanceDateFilter.specificDateIso
      ? attendanceDateFilter.specificDateIso
      : todayIso;

  const handleClockIn = async (staffId: string, staffName: string, targetDate?: string) => {
    const effectiveDate = targetDate || activePunchDate;
    try {
      const data = await apiClient<{ success: boolean; record?: SalonAttendance }>(
        '/api/salon/attendance/clock-in',
        {
          method: 'POST',
          body: JSON.stringify({ staffId, staffName, date: effectiveDate }),
        }
      );
      if (data?.success) {
        showNotification(
          data.record?.status === 'Late'
            ? `${staffName} clocked in (Late vs shift start)`
            : `${staffName} clocked in successfully`
        );
        await Promise.all([fetchAttendance(todayIso), fetchStaff()]);
        window.dispatchEvent(new CustomEvent('salon-staff-updated'));
        window.dispatchEvent(new CustomEvent('salon-data-updated'));
      }
    } catch (err: unknown) {
      showNotification(err instanceof Error ? err.message : 'Clock-in failed', 'error');
    }
  };

  const handleClockOut = async (staffId: string, staffName: string, targetDate?: string) => {
    const effectiveDate = targetDate || activePunchDate;
    try {
      const data = await apiClient<{ success: boolean }>('/api/salon/attendance/clock-out', {
        method: 'POST',
        body: JSON.stringify({ staffId, staffName, date: effectiveDate }),
      });
      if (data?.success) {
        showNotification(`${staffName} clocked out`);
        await Promise.all([fetchAttendance(todayIso), fetchStaff()]);
        window.dispatchEvent(new CustomEvent('salon-staff-updated'));
        window.dispatchEvent(new CustomEvent('salon-data-updated'));
      }
    } catch (err: unknown) {
      showNotification(err instanceof Error ? err.message : 'Clock-out failed', 'error');
    }
  };

  const handleUpdateAttendanceStatus = async (rec: SalonAttendance, newStatus: SalonAttendanceStatus) => {
    try {
      const data = await apiClient<{ success: boolean }>(`/api/salon/attendance/${rec._id}`, {
        method: 'PUT',
        body: JSON.stringify({
          status: newStatus,
          leaveType: newStatus === 'On_Leave' ? rec.leaveType || 'CL' : '',
          staffId: rec.staffId,
          staffName: rec.staffName,
          date: rec.date || activePunchDate,
        }),
      });
      if (data?.success) {
        showNotification(`Attendance marked ${getAttendanceStatusDisplay(newStatus, newStatus === 'On_Leave' ? rec.leaveType || 'CL' : '').label}`);
        await Promise.all([fetchAttendance(todayIso), fetchStaff()]);
        window.dispatchEvent(new CustomEvent('salon-staff-updated'));
        window.dispatchEvent(new CustomEvent('salon-data-updated'));
      }
    } catch (err: unknown) {
      showNotification(err instanceof Error ? err.message : 'Failed to update attendance status', 'error');
    }
  };

  const handleSaveTimecard = async (payload: {
    id: string;
    staffId: string;
    staffName: string;
    date: string;
    status: SalonAttendanceStatus;
    leaveType: SalonLeaveType;
    checkInTime: string;
    checkOutTime: string;
    breakMinutes: number;
    notes: string;
  }) => {
    setIsSubmitting(true);
    try {
      const res = await apiClient<{ success: boolean }>(`/api/salon/attendance/${payload.id}`, {
        method: 'PUT',
        body: JSON.stringify(payload),
      });
      if (res?.success) {
        showNotification(`Saved timecard for ${payload.staffName}`);
        closeInspector();
        await Promise.all([fetchAttendance(todayIso), fetchStaff()]);
        window.dispatchEvent(new CustomEvent('salon-staff-updated'));
        window.dispatchEvent(new CustomEvent('salon-data-updated'));
      }
    } catch (err: unknown) {
      showNotification(err instanceof Error ? err.message : 'Failed to save timecard', 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  const activeAttendanceDateWindow = useMemo(
    () => resolveActiveSalonDateWindow(attendanceDateFilter),
    [attendanceDateFilter]
  );

  const matchesAttendanceDateWindow = useCallback(
    (rec: SalonAttendance, windowBounds: { startIso: string; endIso: string } | null): boolean =>
      matchesSalonDateWindow(rec.date || rec.checkInTime || rec.createdAt, windowBounds),
    []
  );

  const filteredStaff = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = staffList.filter((st) => {
      const matchesSearch =
        !q ||
        st.name.toLowerCase().includes(q) ||
        st.phone.toLowerCase().includes(q) ||
        st.chairNumber.toLowerCase().includes(q) ||
        (st.employeeCode || '').toLowerCase().includes(q) ||
        (st.panNumber || '').toLowerCase().includes(q) ||
        st.role.toLowerCase().includes(q);
      const matchesRole = selectedRole === 'All' || st.role === selectedRole;
      const matchesFloor =
        floorStatusFilter === 'all'
          ? true
          : floorStatusFilter === 'on_duty'
          ? st.status === 'available' || st.status === 'in_chair'
          : st.status === floorStatusFilter;
      const matchesEmp =
        employmentTypeFilter === 'all' || (st.employmentType || 'Full-Time') === employmentTypeFilter;
      const kycOk = isStaffKycVerified(st);
      const matchesKyc =
        kycFilter === 'all' ? true : kycFilter === 'verified' ? kycOk : !kycOk;
      return matchesSearch && matchesRole && matchesFloor && matchesEmp && matchesKyc;
    });
    const sorted = [...list];
    const dir = rosterSort.direction === 'asc' ? 1 : -1;
    if (rosterSort.field === 'salary') {
      sorted.sort((a, b) => (Number(a.salaryBase || 0) - Number(b.salaryBase || 0)) * dir || a.name.localeCompare(b.name));
    } else if (rosterSort.field === 'role') {
      sorted.sort((a, b) => (a.role || '').localeCompare(b.role || '') * dir || a.name.localeCompare(b.name));
    } else if (rosterSort.field === 'status') {
      sorted.sort((a, b) => (a.status || '').localeCompare(b.status || '') * dir || a.name.localeCompare(b.name));
    } else {
      sorted.sort((a, b) => a.name.localeCompare(b.name) * dir);
    }
    return sorted;
  }, [staffList, searchQuery, selectedRole, floorStatusFilter, employmentTypeFilter, kycFilter, rosterSort]);

  const staffByIdOrName = useMemo(() => {
    const map = new Map<string, SalonStaff>();
    staffList.forEach((s) => {
      map.set(s._id, s);
      map.set(s.name.trim().toLowerCase(), s);
    });
    return map;
  }, [staffList]);

  const weeklyHoursByStaff = useMemo(() => {
    const now = new Date();
    const d = new Date(now);
    const dayOffset = (d.getDay() + 6) % 7;
    d.setDate(d.getDate() - dayOffset);
    const weekStartIso = toLocalIsoDateString(d) || '';
    const map = new Map<string, number>();
    attendanceRecords.forEach((r) => {
      if (r.date >= weekStartIso) {
        const key = r.staffId || r.staffName;
        map.set(key, Math.round(((map.get(key) || 0) + Number(r.workingHours || 0)) * 10) / 10);
      }
    });
    return map;
  }, [attendanceRecords]);

  const getEffectiveAttendanceHours = useCallback((rec: SalonAttendance): number => {
    const isOff = rec.status === 'Absent' || rec.status === 'On_Leave' || rec.status === 'Weekly_Off';
    return isOff ? 0 : Number(rec.workingHours || 0);
  }, []);

  const filteredAttendance = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const targetIso =
      attendanceDateFilter.mode === 'specific' && attendanceDateFilter.specificDateIso
        ? attendanceDateFilter.specificDateIso
        : todayIso;

    let baseRecords: SalonAttendance[] = attendanceRecords;
    if (attendanceStatusFilter === 'unmarked') {
      const markedIds = new Set<string>();
      const markedNames = new Set<string>();
      attendanceRecords.forEach((rec) => {
        if (rec.date === targetIso) {
          if (rec.staffId) markedIds.add(String(rec.staffId));
          if (rec.staffName) markedNames.add(String(rec.staffName).toLowerCase());
        }
      });
      baseRecords = staffList
        .filter(
          (st) =>
            !markedIds.has(String(st._id)) &&
            !markedNames.has(String(st.name || '').toLowerCase())
        )
        .map((st) => ({
          _id: `unmarked_${st._id}_${targetIso}`,
          tenantId: st.tenantId || '',
          staffId: st._id,
          staffName: st.name,
          staffRole: st.role,
          date: targetIso,
          status: 'Absent' as SalonAttendanceStatus,
          leaveType: '',
          workingHours: 0,
          overtimeHours: 0,
          breakMinutes: st.breakMinutesDefault ?? 60,
          notes: 'Unmarked punch — mark status',
          branchId: st.branchId,
        }));
    }

    const list = baseRecords.filter((rec) => {
      if (attendanceStatusFilter !== 'unmarked' && activeAttendanceDateWindow && !matchesAttendanceDateWindow(rec, activeAttendanceDateWindow)) {
        return false;
      }
      if (selectedRole !== 'All' && (rec.staffRole || '') !== selectedRole) {
        return false;
      }
      if (attendanceStatusFilter !== 'all' && attendanceStatusFilter !== 'unmarked' && rec.status !== attendanceStatusFilter) {
        return false;
      }
      const effHrs = getEffectiveAttendanceHours(rec);
      const isOt = effHrs > 9 || Number(rec.overtimeHours || 0) > 0;
      if (complianceFilter === 'compliant' && isOt) return false;
      if (complianceFilter === 'overtime' && !isOt) return false;
      if (!q) return true;
      return (
        rec.staffName.toLowerCase().includes(q) ||
        (rec.staffRole || '').toLowerCase().includes(q) ||
        (rec.status || '').toLowerCase().includes(q) ||
        (rec.leaveType || '').toLowerCase().includes(q) ||
        (rec.notes || '').toLowerCase().includes(q)
      );
    });
    const dir = attendanceSort.direction === 'asc' ? 1 : -1;
    return [...list].sort((a, b) => {
      if (attendanceSort.field === 'name') {
        return (a.staffName || '').localeCompare(b.staffName || '') * dir;
      }
      if (attendanceSort.field === 'checkIn') {
        return (a.checkInTime || '').localeCompare(b.checkInTime || '') * dir || (a.date || '').localeCompare(b.date || '');
      }
      if (attendanceSort.field === 'hours') {
        return (getEffectiveAttendanceHours(a) - getEffectiveAttendanceHours(b)) * dir;
      }
      if (attendanceSort.field === 'status') {
        return (a.status || '').localeCompare(b.status || '') * dir;
      }
      return (a.date || '').localeCompare(b.date || '') * dir || (a.staffName || '').localeCompare(b.staffName || '');
    });
  }, [
    attendanceRecords,
    staffList,
    todayIso,
    attendanceDateFilter.mode,
    attendanceDateFilter.specificDateIso,
    activeAttendanceDateWindow,
    matchesAttendanceDateWindow,
    getEffectiveAttendanceHours,
    selectedRole,
    attendanceStatusFilter,
    complianceFilter,
    searchQuery,
    attendanceSort,
  ]);

  const attendanceSummary = useMemo(() => {
    const present = filteredAttendance.filter((r) => r.status === 'Present').length;
    const late = filteredAttendance.filter((r) => r.status === 'Late').length;
    const halfDay = filteredAttendance.filter((r) => r.status === 'Half_Day').length;
    const onLeave = filteredAttendance.filter((r) => r.status === 'On_Leave').length;
    const weeklyOff = filteredAttendance.filter((r) => r.status === 'Weekly_Off').length;
    const absent = filteredAttendance.filter((r) => r.status === 'Absent').length;
    const overtimeCount = filteredAttendance.filter((r) => Number(r.overtimeHours || 0) > 0).length;
    const totalOvertimeHours =
      Math.round(
        filteredAttendance.reduce((sum, r) => sum + Number(r.overtimeHours || 0), 0) * 10
      ) / 10;
    return {
      present,
      late,
      halfDay,
      onLeave,
      weeklyOff,
      absent,
      away: absent + onLeave,
      overtimeCount,
      totalOvertimeHours,
    };
  }, [filteredAttendance]);

  const staffRoleCounts = useMemo(() => {
    const map: Record<string, number> = { All: staffList.length };
    staffList.forEach((st) => {
      map[st.role] = (map[st.role] || 0) + 1;
    });
    return map;
  }, [staffList]);

  const attendanceRoleCounts = useMemo(() => {
    const map: Record<string, number> = { All: attendanceRecords.length };
    attendanceRecords.forEach((rec) => {
      const role = (rec.staffRole || '').trim();
      if (role) {
        map[role] = (map[role] || 0) + 1;
      }
    });
    return map;
  }, [attendanceRecords]);

  const activeRoleCounts = activeTab === 'attendance' ? attendanceRoleCounts : staffRoleCounts;
  const activeRoleOptions = useMemo(() => {
    const known = STAFF_ROLE_OPTIONS.filter((r) => r === 'All' || (activeRoleCounts[r] || 0) > 0);
    const knownSet = new Set<string>(STAFF_ROLE_OPTIONS);
    const dynamicExtras = Object.keys(activeRoleCounts)
      .filter((r) => r !== 'All' && !knownSet.has(r) && (activeRoleCounts[r] || 0) > 0)
      .sort((a, b) => a.localeCompare(b));
    return [...known, ...dynamicExtras];
  }, [activeRoleCounts]);

  const activeStaffFilterCount =
    activeTab === 'roster'
      ? (selectedRole !== 'All' ? 1 : 0) +
        (floorStatusFilter !== 'all' ? 1 : 0) +
        (employmentTypeFilter !== 'all' ? 1 : 0) +
        (kycFilter !== 'all' ? 1 : 0) +
        (rosterSort.field !== 'name' || rosterSort.direction !== 'asc' ? 1 : 0)
      : (attendanceDateFilter.mode !== 'all' ? 1 : 0) +
        (selectedRole !== 'All' ? 1 : 0) +
        (attendanceStatusFilter !== 'all' ? 1 : 0) +
        (complianceFilter !== 'all' ? 1 : 0) +
        (attendanceSort.field !== 'date' || attendanceSort.direction !== 'desc' ? 1 : 0);

  const isRightInspectorOpen = panelMode !== null;
  const [highlightedStaffId, triggerStaffPulse] = useSalonAtlasReturnPulse();
  const staffCanvasRef = useRef<HTMLDivElement>(null);
  const filterController = useSalonFilterController(
    STAFF_LEFT_RAIL_STORAGE_KEY,
    false,
    isRightInspectorOpen
  );
  useSalonGridZoomGesture({
    containerRef: staffCanvasRef,
    isGrid: activeTab === 'roster' && rosterViewMode === 'grid',
    isAtlas: activeTab === 'roster' && rosterViewMode === 'atlas',
    onZoomOut: () => setRosterViewMode('atlas'),
    onZoomIn: () => setRosterViewMode('grid'),
  });

  const dynamicPageSize = useSalonDynamicPageSize({
    viewMode: activeTab === 'roster' ? rosterViewMode : 'table',
    isFilterRailDocked: filterController.isInlineDocked,
    isRightInspectorOpen: filterController.isRightDocked,
    rightInspectorSize: 'wide',
    hasKpiRow: showKpiWidgets,
    tableRowHeight: 62,
    gridCardHeight: 242,
    mobileCardHeight: 116,
    maxGridCols: 4,
    rowFillTolerance: 0.75,
    tableFillTolerance: 0.85,
    deterministicTransition: true,
    containerRef: staffCanvasRef,
    gridBreakpoints: SALON_STANDARD_GRID_BREAKPOINTS,
    layoutKey: `${activeTab}-${rosterViewMode}`,
  });

  useSalonAnchorPage({
    items: filteredStaff,
    getItemId: (st) => st._id,
    activeId: panelMode !== null && selectedStaff ? selectedStaff._id : null,
    pageSize: dynamicPageSize,
    currentPage,
    onPageChange: setCurrentPage,
    isActive: activeTab === 'roster' && (rosterViewMode === 'table' || rosterViewMode === 'grid'),
  });

  useSalonAnchorPage({
    items: filteredAttendance,
    getItemId: (att) => att._id,
    activeId: panelMode !== null && selectedAttendance ? selectedAttendance._id : null,
    pageSize: dynamicPageSize,
    currentPage: attendancePage,
    onPageChange: setAttendancePage,
    isActive: activeTab === 'attendance',
  });

  useSalonScrollSelectedIntoView(
    staffCanvasRef,
    activeTab === 'roster' && panelMode !== null && selectedStaff ? selectedStaff._id : null,
    activeTab === 'roster' && rosterViewMode === 'grid'
  );

  const { pagedItems: paginatedStaff, safePage: safeRosterPage } = useMemo(
    () => paginateSalonItems(filteredStaff, currentPage, dynamicPageSize),
    [filteredStaff, currentPage, dynamicPageSize]
  );

  const { pagedItems: paginatedAttendance, safePage: safeAttendancePage } = useMemo(
    () => paginateSalonItems(filteredAttendance, attendancePage, dynamicPageSize),
    [filteredAttendance, attendancePage, dynamicPageSize]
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
    setFloorStatusFilter('all');
    setEmploymentTypeFilter('all');
    setKycFilter('all');
    setAttendanceDateFilter(createDefaultSalonDateFilterState());
    setAttendanceStatusFilter('all');
    setComplianceFilter('all');
    setSearchQuery('');
    setRosterSort({ field: 'name', direction: 'asc' });
    setAttendanceSort({ field: 'date', direction: 'desc' });
    setActiveDrilldownLabel(null);
  };

  const consumeDrilldownRef = useRef(onConsumeDrilldown);

  useEffect(() => {
    consumeDrilldownRef.current = onConsumeDrilldown;
  });

  useEffect(() => {
    if (!drilldown) return;
    const timer = window.setTimeout(() => {
      if (drilldown.subTab) setActiveTab(drilldown.subTab);
      if (drilldown.floorStatus) setFloorStatusFilter(drilldown.floorStatus);
      if (drilldown.kyc) setKycFilter(drilldown.kyc);
      if (drilldown.attendanceStatus) setAttendanceStatusFilter(drilldown.attendanceStatus);
      if (drilldown.date) {
        setAttendanceDateFilter({ ...createDefaultSalonDateFilterState(), mode: 'specific', specificDateIso: drilldown.date });
      }
      setActiveDrilldownLabel(drilldown.label || null);
      consumeDrilldownRef.current?.();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [drilldown]);

  // KPIs
  const totalStaffCount = staffList.length;
  const kycVerifiedCount = staffList.filter(isStaffKycVerified).length;
  const availableCount = staffList.filter((s) => s.status === 'available').length;
  const inChairCount = staffList.filter((s) => s.status === 'in_chair').length;
  const onDutyCount = availableCount + inChairCount;
  const compliantStaffCount = staffList.filter((s) => {
    const start = s.shiftHours?.start || '09:30';
    const end = s.shiftHours?.end || '19:30';
    const brk = s.breakMinutesDefault ?? 60;
    const sm = start.split(':').map(Number);
    const em = end.split(':').map(Number);
    if (sm.length !== 2 || em.length !== 2) return true;
    const hrs = (em[0] * 60 + em[1] - (sm[0] * 60 + sm[1]) - brk) / 60;
    return hrs <= 9;
  }).length;

  const handleReplacePreviewedDocument = useCallback(
    async (file: File) => {
      if (!docPreviewState) return;
      const slotKey = docPreviewState.target.slotKey as keyof NonNullable<SalonStaff['documents']>;
      try {
        const attachment = await readFileAsAttachment(file);
        if (docPreviewState.source === 'form') {
          setFormData((prev) => ({
            ...prev,
            documents: {
              ...prev.documents,
              [slotKey]: attachment,
            },
          }));
        } else if (selectedStaff) {
          await handleUploadStaffDocument(selectedStaff, slotKey, attachment);
        }
        setDocPreviewState((prev) =>
          prev ? { ...prev, target: { ...prev.target, doc: attachment } } : null
        );
      } catch (err: unknown) {
        showNotification(err instanceof Error ? err.message : 'Could not read selected file', 'error');
      }
    },
    [docPreviewState, handleUploadStaffDocument, selectedStaff, showNotification]
  );

  const formBlocks = useMemo(
    () =>
      buildSalonStaffFormBlocks({
        formData,
        setFormData,
        servicesCatalog,
        onSectionNotice: (msg) => showNotification(msg, 'error'),
        onPreviewDocument: (target) => setDocPreviewState({ source: 'form', target }),
      }),
    [formData, servicesCatalog, showNotification]
  );

  const staffPulse = useMemo(() => {
    const safeStaffTotal = Math.max(totalStaffCount, 1);
    const kycPendingCount = Math.max(0, totalStaffCount - kycVerifiedCount);
    const kycPct = Math.round((kycVerifiedCount / safeStaffTotal) * 100);
    const customRulesCount = staffList.filter(
      (s) => (s.commissionRules && s.commissionRules.length > 0) || Number(s.commissionRate || 0) > 0
    ).length;
    const rulesPct = Math.round((customRulesCount / safeStaffTotal) * 100);
    const compliancePct = Math.round((compliantStaffCount / safeStaffTotal) * 100);
    const loggedHours = Math.round(
      attendanceRecords.reduce((sum, r) => sum + Number(r.workingHours || 0), 0) * 10
    ) / 10;
    const scheduledHours = Math.round(
      attendanceRecords.reduce((sum, r) => sum + Number(r.scheduledHours || 9), 0) * 10
    ) / 10;
    const hoursPct = scheduledHours > 0 ? Math.min(100, Math.round((loggedHours / scheduledHours) * 100)) : 100;
    const lopRecordsCount = attendanceRecords.filter((r) => r.leaveType === 'LOP').length;
    return {
      kycPendingCount,
      kycPct,
      customRulesCount,
      rulesPct,
      compliancePct,
      loggedHours,
      scheduledHours,
      hoursPct,
      lopRecordsCount,
    };
  }, [totalStaffCount, kycVerifiedCount, staffList, compliantStaffCount, attendanceRecords]);

  return (
    <div className="space-y-3 lg:space-y-0 lg:flex-1 lg:h-full lg:min-h-0 lg:flex lg:flex-col lg:overflow-y-clip lg:overflow-x-visible @container">
      <SalonNoticeToast notice={notice} onDismiss={() => setNotice(null)} />

      {isExplicitSalonPersona && salonPersona === 'stylist' && myCommissions && (
        <div className="mb-3 rounded-2xl border border-slate-200/80 dark:border-white/[0.1] bg-white/90 dark:bg-[#14161c]/95 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-xs font-semibold text-slate-900 dark:text-zinc-100">
              My Commissions ({myCommissions.month})
            </div>
            <div className="text-[11px] text-slate-500 dark:text-zinc-400 tabular-nums mt-0.5">
              {myCommissions.serviceCount} services · {myCommissions.productCount} retail sales · Status: {myCommissions.status}
            </div>
          </div>
          <div className="flex items-center gap-4 text-xs tabular-nums">
            <div className="text-right">
              <div className="text-[11px] text-slate-500 dark:text-zinc-400">Service</div>
              <div className="font-semibold text-slate-800 dark:text-zinc-200">
                ₹{myCommissions.serviceCommissionEarned.toLocaleString('en-IN')}
              </div>
            </div>
            <div className="text-right">
              <div className="text-[11px] text-slate-500 dark:text-zinc-400">Retail</div>
              <div className="font-semibold text-slate-800 dark:text-zinc-200">
                ₹{myCommissions.productCommissionEarned.toLocaleString('en-IN')}
              </div>
            </div>
            <div className="text-right pl-3 border-l border-slate-200/80 dark:border-white/[0.08]">
              <div className="text-[11px] text-slate-500 dark:text-zinc-400">Total Earned</div>
              <div className="text-sm font-bold text-[#0f766e] dark:text-teal-400">
                ₹{myCommissions.totalCommissionEarned.toLocaleString('en-IN')}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Context-Aware Staff & Attendance Bento KPI Row */}
      <SalonKpiStrip visible={showKpiWidgets}>
        {activeTab === 'roster' ? (
          <>
            <SalonKpiCard
              label="Floor Load Balance"
              value={`${onDutyCount} / ${totalStaffCount}`}
              tone="teal"
              badge={`${inChairCount} in chair`}
              subtext={`${availableCount} open · ${Math.max(0, totalStaffCount - onDutyCount)} off duty`}
              tooltip={`On duty: ${onDutyCount} of ${totalStaffCount} · Seated in chair: ${inChairCount} · Available: ${availableCount}`}
              bottomVisual={
                <MicroProportionalTrack
                  segments={[
                    { pct: (inChairCount / Math.max(totalStaffCount, 1)) * 100, tone: 'purple', label: 'In Chair' },
                    { pct: (availableCount / Math.max(totalStaffCount, 1)) * 100, tone: 'teal', label: 'Available' },
                    { pct: (Math.max(0, totalStaffCount - onDutyCount) / Math.max(totalStaffCount, 1)) * 100, tone: 'slate', label: 'Off Duty' },
                  ]}
                />
              }
              onClick={() => {
                setActiveTab('roster');
                setFloorStatusFilter((prev) => (prev === 'on_duty' ? 'all' : 'on_duty'));
              }}
              isActive={floorStatusFilter === 'on_duty'}
            />
            <SalonKpiCard
              label="Statutory KYC Gaps"
              value={staffPulse.kycPendingCount > 0 ? `${staffPulse.kycPendingCount} Pending` : 'All Clear'}
              tone={staffPulse.kycPendingCount > 0 ? 'amber' : 'teal'}
              badge={`${kycVerifiedCount}/${totalStaffCount} verified`}
              subtext="Aadhaar & PAN compliance"
              tooltip={`Statutory KYC status: ${kycVerifiedCount} verified, ${staffPulse.kycPendingCount} pending document verification`}
              microVisual={
                <MicroGradientRing
                  pct={staffPulse.kycPct}
                  tone={staffPulse.kycPendingCount > 0 ? 'amber' : 'teal'}
                />
              }
              onClick={() => {
                setActiveTab('roster');
                setKycFilter((prev) => (prev === 'pending' ? 'all' : 'pending'));
              }}
              isActive={kycFilter === 'pending'}
            />
            <SalonKpiCard
              label="Commission Coverage"
              value={`${staffPulse.customRulesCount} / ${totalStaffCount}`}
              tone="teal"
              badge={`${staffPulse.rulesPct}% active`}
              subtext="Staff with service/category incentives"
              tooltip={`${staffPulse.customRulesCount} of ${totalStaffCount} team members have commission rules or base incentive rates configured`}
              microVisual={
                <MicroStepDots
                  filled={Math.round((staffPulse.rulesPct / 100) * 5)}
                  tone="teal"
                />
              }
              onClick={() => {
                setActiveTab('roster');
                setSelectedRole('All');
                setFloorStatusFilter('all');
                setEmploymentTypeFilter('all');
                setKycFilter('all');
              }}
            />
            <SalonKpiCard
              label="9h / 48h Shift Compliance"
              value={`${compliantStaffCount} / ${totalStaffCount}`}
              tone={attendanceSummary.totalOvertimeHours > 0 ? 'coral' : 'teal'}
              badge={`${attendanceSummary.totalOvertimeHours}h OT`}
              subtext="Within 9h/day & 48h/week cap"
              tooltip={`Compliance within Indian statutory 9h/day & 48h/week cap: ${compliantStaffCount}/${totalStaffCount} · Total overtime logged: ${attendanceSummary.totalOvertimeHours}h`}
              microVisual={
                <MicroGradientRing
                  pct={staffPulse.compliancePct}
                  tone={attendanceSummary.totalOvertimeHours > 0 ? 'coral' : 'teal'}
                />
              }
              onClick={() => {
                setActiveTab('attendance');
                setComplianceFilter((prev) => (prev === 'overtime' ? 'all' : 'overtime'));
              }}
            />
          </>
        ) : (
          <>
            <SalonKpiCard
              label="Daily Punch Discipline"
              value={`${attendanceSummary.present} Present`}
              tone={attendanceSummary.late > 0 ? 'amber' : 'teal'}
              badge={`${attendanceSummary.late} late`}
              subtext={`${attendanceSummary.away} off/leave · ${activeAttendanceDateWindow ? activeAttendanceDateWindow.summaryLabel : 'All Dates'}`}
              tooltip={`Attendance mix — Present: ${attendanceSummary.present}, Late: ${attendanceSummary.late}, Absent/Leave: ${attendanceSummary.away}`}
              microVisual={
                <MicroCapsuleBars
                  values={[attendanceSummary.present, attendanceSummary.late, attendanceSummary.away]}
                  labels={['Present', 'Late', 'Absent']}
                  tone="teal"
                />
              }
              onClick={() => {
                setAttendanceStatusFilter((prev) => (prev === 'Late' ? 'all' : 'Late'));
              }}
              isActive={attendanceStatusFilter === 'Late'}
            />
            <SalonKpiCard
              label="Overtime Cap (>9h/48h)"
              value={`${attendanceSummary.totalOvertimeHours}h OT`}
              tone={attendanceSummary.totalOvertimeHours > 0 ? 'coral' : 'teal'}
              badge={`${compliantStaffCount}/${totalStaffCount} compliant`}
              subtext="2× statutory overtime wage"
              tooltip={`Overtime hours logged beyond 9h/day statutory cap: ${attendanceSummary.totalOvertimeHours}h`}
              microVisual={
                <MicroGradientRing
                  pct={staffPulse.compliancePct}
                  tone={attendanceSummary.totalOvertimeHours > 0 ? 'coral' : 'teal'}
                />
              }
              onClick={() => {
                setComplianceFilter((prev) => (prev === 'overtime' ? 'all' : 'overtime'));
              }}
              isActive={complianceFilter === 'overtime'}
            />
            <SalonKpiCard
              label="Logged vs Scheduled Hrs"
              value={`${staffPulse.loggedHours}h`}
              tone="teal"
              badge={`${staffPulse.hoursPct}% logged`}
              subtext={`vs ${staffPulse.scheduledHours}h scheduled floor hours`}
              tooltip={`Total logged shift hours: ${staffPulse.loggedHours}h against ${staffPulse.scheduledHours}h scheduled`}
              bottomVisual={
                <MicroProportionalTrack
                  segments={[
                    { pct: staffPulse.hoursPct, tone: 'teal', label: 'Logged' },
                    { pct: Math.max(0, 100 - staffPulse.hoursPct), tone: 'slate', label: 'Gap' },
                  ]}
                />
              }
              onClick={() => {
                setAttendanceStatusFilter('all');
                setComplianceFilter('all');
              }}
            />
            <SalonKpiCard
              label="Absence & LOP Exposure"
              value={`${attendanceSummary.absent} Absent`}
              tone={staffPulse.lopRecordsCount > 0 ? 'coral' : 'neutral'}
              badge={`${staffPulse.lopRecordsCount} LOP`}
              subtext={
                attendanceSummary.onLeave > 0
                  ? `${attendanceSummary.onLeave} on leave · Unplanned absences`
                  : 'Unplanned absences & unpaid leaves'
              }
              tooltip={`Absent entries: ${attendanceSummary.absent} · On leave: ${attendanceSummary.onLeave} · Loss-of-Pay (LOP) tags: ${staffPulse.lopRecordsCount}`}
              microVisual={
                <MicroStepDots
                  filled={Math.min(5, Math.max(attendanceSummary.absent > 0 ? 1 : 0, attendanceSummary.absent))}
                  tone="coral"
                />
              }
              onClick={() => {
                setAttendanceStatusFilter((prev) => (prev === 'Absent' ? 'all' : 'Absent'));
              }}
              isActive={attendanceStatusFilter === 'Absent'}
            />
          </>
        )}
      </SalonKpiStrip>

      {/* Tri-Pane Workspace */}
      <MotionConfig reducedMotion="user">
        <div className="relative flex items-start lg:items-stretch lg:flex-1 lg:min-h-0 lg:overflow-y-clip lg:overflow-x-visible w-full min-w-0">
          {/* Left Adaptive Filter Rail (NO search inside drawer per ui-design-rules) */}
          <SalonAdaptiveFilterDrawer
            mode={filterController.mode}
            isDockedOpen={filterController.isDockedOpen}
            isOverlayOpen={filterController.isOverlayOpen}
            onCloseOverlay={filterController.closeOverlay}
            ariaLabel="Staff and Shift Filters"
          >
            <div className="flex flex-col h-full min-h-0 overflow-hidden">
              <div className="p-3 pb-2 shrink-0 flex items-center justify-between gap-2">
                <h3 className="text-[13.5px] font-semibold text-slate-900 dark:text-white">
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
                      data-tahoe-tooltip="Close Filters"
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

              <div className="px-3 pt-1 pb-3 space-y-2.5 min-h-0 overflow-y-auto overscroll-contain scrollbar-none">
                <SalonAtlasFilterSection
                  layoutId="salon-staff-atlas"
                  domainLabel="Role"
                  isVisible={activeTab === 'roster' && rosterViewMode === 'atlas'}
                />

                {activeTab === 'attendance' && (
                  <SalonDateFilterSection
                    state={attendanceDateFilter}
                    onChange={(next) => {
                      setAttendanceDateFilter(next);
                      setAttendancePage(1);
                    }}
                    isOpen={openFilterSections.date}
                    onToggle={() => setOpenFilterSections((p) => ({ ...p, date: !p.date }))}
                    getCountForWindow={(win) =>
                      attendanceRecords.filter((rec) => matchesAttendanceDateWindow(rec, win)).length
                    }
                    ariaLabelPrefix="attendance"
                  />
                )}

                {activeTab === 'roster' && (
                  <SalonFilterDisclosureSection
                    title="Floor Status"
                    summary={
                      floorStatusFilter !== 'all'
                        ? floorStatusFilter === 'on_duty'
                          ? 'On Duty'
                          : floorStatusFilter.replace('_', ' ')
                        : undefined
                    }
                    isOpen={openFilterSections.floorStatus}
                    onToggle={() => setOpenFilterSections((p) => ({ ...p, floorStatus: !p.floorStatus }))}
                  >
                    <div className="space-y-0.5">
                      {(
                        [
                          { id: 'all', label: 'All Staff', count: staffList.length },
                          { id: 'on_duty', label: 'On Duty', count: onDutyCount },
                          { id: 'available', label: 'Available', count: availableCount },
                          { id: 'in_chair', label: 'On Chair', count: inChairCount },
                          { id: 'break', label: 'On Break', count: staffList.filter((s) => s.status === 'break').length },
                          { id: 'off_duty', label: 'Off Duty', count: staffList.filter((s) => s.status === 'off_duty').length },
                        ] as const
                      ).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setFloorStatusFilter(opt.id)}
                          className={`w-full min-h-[30px] px-2.5 py-1.5 rounded-xl flex items-center justify-between text-left text-[12.5px] transition cursor-pointer ${
                            floorStatusFilter === opt.id
                              ? 'bg-white/88 dark:bg-white/[0.11] text-[#0f766e] dark:text-teal-300 font-semibold shadow-2xs'
                              : 'text-slate-700 dark:text-slate-300 hover:bg-white/55 dark:hover:bg-white/[0.06]'
                          }`}
                        >
                          <span>{opt.label}</span>
                          <span className="text-[11px] tabular-nums opacity-70">{opt.count}</span>
                        </button>
                      ))}
                    </div>
                  </SalonFilterDisclosureSection>
                )}

                {activeTab === 'attendance' && (
                  <>
                    <SalonFilterDisclosureSection
                      title="Attendance Status"
                      summary={attendanceStatusFilter !== 'all' ? attendanceStatusFilter.replace('_', ' ') : undefined}
                      isOpen={openFilterSections.attStatus}
                      onToggle={() => setOpenFilterSections((p) => ({ ...p, attStatus: !p.attStatus }))}
                    >
                      <div className="space-y-0.5">
                        {(
                          [
                            { id: 'all', label: 'All Punches' },
                            { id: 'unmarked', label: 'Unmarked Today' },
                            { id: 'Present', label: 'Present' },
                            { id: 'Late', label: 'Late' },
                            { id: 'Half_Day', label: 'Half Day' },
                            { id: 'On_Leave', label: 'On Leave' },
                            { id: 'Weekly_Off', label: 'Weekly Off' },
                            { id: 'Absent', label: 'Absent (LOP)' },
                          ] as const
                        ).map((opt) => (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => setAttendanceStatusFilter(opt.id)}
                            className={`w-full min-h-[28px] px-2.5 py-1 rounded-xl flex items-center justify-between text-[12px] transition cursor-pointer ${
                              attendanceStatusFilter === opt.id
                                ? 'bg-white/88 dark:bg-white/[0.11] text-[#0f766e] dark:text-teal-300 font-semibold shadow-2xs'
                                : 'text-slate-700 dark:text-slate-300 hover:bg-white/55 dark:hover:bg-white/[0.06]'
                            }`}
                          >
                            <span>{opt.label}</span>
                          </button>
                        ))}
                      </div>
                    </SalonFilterDisclosureSection>

                    <SalonFilterDisclosureSection
                      title="9h / 48h Compliance"
                      summary={complianceFilter !== 'all' ? complianceFilter : undefined}
                      isOpen={openFilterSections.compliance}
                      onToggle={() => setOpenFilterSections((p) => ({ ...p, compliance: !p.compliance }))}
                    >
                      <div className="grid grid-cols-3 gap-1">
                        {(
                          [
                            { id: 'all', label: 'All' },
                            { id: 'compliant', label: '<= 9h' },
                            { id: 'overtime', label: '> 9h OT' },
                          ] as const
                        ).map((opt) => (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => setComplianceFilter(opt.id)}
                            className={`h-7 rounded-lg text-[11px] font-semibold cursor-pointer ${
                              complianceFilter === opt.id
                                ? 'bg-white/90 dark:bg-white/[0.14] text-[#0f766e] dark:text-teal-300 shadow-2xs'
                                : 'text-slate-600 dark:text-slate-400 hover:bg-white/55 dark:hover:bg-white/[0.06]'
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    </SalonFilterDisclosureSection>
                  </>
                )}

                <SalonFilterDisclosureSection
                  title="Role & Specialization"
                  summary={!openFilterSections.role && selectedRole !== 'All' ? selectedRole : undefined}
                  isOpen={openFilterSections.role}
                  onToggle={() => setOpenFilterSections((p) => ({ ...p, role: !p.role }))}
                >
                  <div className="space-y-0.5">
                    {activeRoleOptions.map(
                      (role) => (
                        <button
                          key={role}
                          type="button"
                          onClick={() => setSelectedRole(role)}
                          className={`w-full min-h-[30px] px-2.5 py-1.5 rounded-xl flex items-center justify-between gap-2 text-left text-[12px] transition cursor-pointer ${
                            selectedRole === role
                              ? 'bg-white/88 dark:bg-white/[0.11] text-[#0f766e] dark:text-teal-300 font-semibold shadow-2xs'
                              : 'text-slate-700 dark:text-slate-300 hover:bg-white/55 dark:hover:bg-white/[0.06]'
                          }`}
                        >
                          <span className="whitespace-normal break-words leading-snug">
                            {role === 'All' ? 'All Roles' : role}
                          </span>
                          <span className="text-[11px] tabular-nums opacity-70 shrink-0">
                            {activeRoleCounts[role] || 0}
                          </span>
                        </button>
                      )
                    )}
                  </div>
                </SalonFilterDisclosureSection>

                {activeTab === 'roster' && (
                  <SalonFilterDisclosureSection
                    title="Employment & KYC"
                    summary={
                      employmentTypeFilter !== 'all' || kycFilter !== 'all'
                        ? `${employmentTypeFilter !== 'all' ? employmentTypeFilter : ''} ${kycFilter !== 'all' ? kycFilter : ''}`.trim()
                        : undefined
                    }
                    isOpen={openFilterSections.kyc}
                    onToggle={() => setOpenFilterSections((p) => ({ ...p, kyc: !p.kyc }))}
                  >
                    <div className="space-y-1.5">
                      <div className="grid grid-cols-2 gap-1">
                        {(['all', 'Full-Time', 'Part-Time', 'Consultant'] as const).map((et) => (
                          <button
                            key={et}
                            type="button"
                            onClick={() => setEmploymentTypeFilter(et)}
                            className={`h-7 px-2 rounded-lg text-[11px] font-semibold cursor-pointer transition ${
                              employmentTypeFilter === et
                                ? 'bg-white/90 dark:bg-white/[0.14] text-[#0f766e] dark:text-teal-300 shadow-2xs'
                                : 'text-slate-600 dark:text-slate-400 hover:bg-white/55 dark:hover:bg-white/[0.06]'
                            }`}
                          >
                            {et === 'all' ? 'All Types' : et}
                          </button>
                        ))}
                      </div>
                      <div className="grid grid-cols-3 gap-1 pt-1 border-t border-slate-200/70 dark:border-white/10">
                        {(
                          [
                            { id: 'all', label: 'All KYC' },
                            { id: 'verified', label: 'Verified' },
                            { id: 'pending', label: 'Pending' },
                          ] as const
                        ).map((k) => (
                          <button
                            key={k.id}
                            type="button"
                            onClick={() => setKycFilter(k.id)}
                            className={`h-7 rounded-lg text-[11px] font-semibold cursor-pointer transition ${
                              kycFilter === k.id
                                ? 'bg-white/90 dark:bg-white/[0.14] text-[#0f766e] dark:text-teal-300 shadow-2xs'
                                : 'text-slate-600 dark:text-slate-400 hover:bg-white/55 dark:hover:bg-white/[0.06]'
                            }`}
                          >
                            {k.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  </SalonFilterDisclosureSection>
                )}

                {activeTab === 'roster' ? (
                  <SalonFilterSortSection
                    isOpen={openFilterSections.sort}
                    onToggle={() => setOpenFilterSections((p) => ({ ...p, sort: !p.sort }))}
                    activeValue={rosterSort.field}
                    activeDirection={rosterSort.direction}
                    defaultValue="name"
                    onSelect={(field) =>
                      setRosterSort((prev) =>
                        toggleSalonSortState(prev, field, field === 'salary' ? 'desc' : 'asc')
                      )
                    }
                    options={[
                      { value: 'name', label: 'Stylist Name' },
                      { value: 'role', label: 'Role & Credentials' },
                      { value: 'salary', label: 'Base Salary' },
                      { value: 'status', label: 'Floor Status' },
                    ]}
                  />
                ) : (
                  <SalonFilterSortSection
                    isOpen={openFilterSections.sort}
                    onToggle={() => setOpenFilterSections((p) => ({ ...p, sort: !p.sort }))}
                    activeValue={attendanceSort.field}
                    activeDirection={attendanceSort.direction}
                    defaultValue="date"
                    onSelect={(field) =>
                      setAttendanceSort((prev) =>
                        toggleSalonSortState(prev, field, field === 'date' || field === 'hours' ? 'desc' : 'asc')
                      )
                    }
                    options={[
                      { value: 'date', label: 'Date & Shift' },
                      { value: 'name', label: 'Stylist Name' },
                      { value: 'checkIn', label: 'Check-In Time' },
                      { value: 'hours', label: 'Hours Worked' },
                      { value: 'status', label: 'Status' },
                    ]}
                  />
                )}
              </div>
            </div>
          </SalonAdaptiveFilterDrawer>

          {/* Center Main Area */}
          <div className="flex-1 min-w-0 space-y-3 lg:space-y-0 lg:flex lg:flex-col lg:min-h-0 lg:overflow-y-clip lg:overflow-x-visible lg:gap-3 @container">
            <SalonToolbarBar compactThreshold={840} className="shrink-0">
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
                  ariaLabel="Staff workspace tabs"
                  equalWidth={false}
                  className="w-fit self-start max-w-full shrink-0"
                  buttonClassName="whitespace-nowrap px-2.5 sm:px-3"
                  value={activeTab}
                  onChange={setActiveTab}
                  options={[
                    { value: 'roster', label: 'Roster' },
                    { value: 'attendance', label: 'Attendance & Shifts' },
                  ]}
                />

                {filterController.showToolbarSearch && (
                  <SalonToolbarSearch
                    value={searchQuery}
                    onChange={setSearchQuery}
                    placeholder={
                      activeTab === 'roster'
                        ? 'Search stylist, PAN, station'
                        : 'Search attendance, leave, role'
                    }
                    enableSlashShortcut={false}
                    compact={filterController.isSearchCompact}
                    className="flex-1 min-w-0 max-w-[320px]"
                  />
                )}
                <SalonDrilldownFilterPill
                  label={activeDrilldownLabel}
                  onClear={handleResetStaffFilters}
                />
              </div>

              <div className="flex items-center gap-1.5 shrink-0 ml-auto">
                <SalonListPagination
                  totalItems={
                    activeTab === 'roster' ? filteredStaff.length : filteredAttendance.length
                  }
                  currentPage={activeTab === 'roster' ? safeRosterPage : safeAttendancePage}
                  pageSize={dynamicPageSize}
                  onPageChange={(next) =>
                    activeTab === 'roster' ? setCurrentPage(next) : setAttendancePage(next)
                  }
                  onOpenAtlas={
                    activeTab === 'roster' ? () => setRosterViewMode('atlas') : undefined
                  }
                />
                <SalonToolbarOverflowMenu
                  items={[
                    {
                      id: 'refresh-staff',
                      label: 'Refresh Staff & Attendance',
                      title: 'Refresh Staff & Attendance',
                      icon: (
                        <RefreshCw
                          className={`w-4 h-4 shrink-0 ${isLoading ? 'animate-spin text-teal-700' : ''}`}
                        />
                      ),
                      onClick: () => void loadAllData(true),
                    },
                  ]}
                  viewToggle={
                    activeTab === 'roster'
                      ? {
                          layoutId: 'salon-staff-roster-view-mode',
                          ariaLabel: 'Staff roster view mode',
                          value: rosterViewMode,
                          onChange: (next) => setRosterViewMode(next as SalonViewMode),
                          options: appendAtlasViewOption([
                            { value: 'table', label: 'Table View', icon: <List className="w-3.5 h-3.5 shrink-0" /> },
                            { value: 'grid', label: 'Grid View', icon: <LayoutGrid className="w-3.5 h-3.5 shrink-0" /> },
                          ]),
                        }
                      : undefined
                  }
                />
                {!(panelMode === 'form' && !editingStaff) && staffList.length > 0 && (
                  <SalonToolbarPrimaryButton
                    icon={<Plus className="w-3.5 h-3.5" />}
                    label="Add Stylist"
                    mobileLabel="Add"
                    compact={filterController.isToolbarCompact || isRightInspectorOpen}
                    onClick={() => handleOpenAdd()}
                    isActive={panelMode === 'form' && !editingStaff}
                  />
                )}
              </div>
            </SalonToolbarBar>

            <div
              ref={staffCanvasRef}
              data-salon-scroll-canvas="true"
              className="space-y-3 lg:space-y-0 lg:flex-1 lg:min-h-0 lg:flex lg:flex-col lg:overflow-y-clip lg:overflow-x-visible @container"
            >
            {/* TAB 1: STAFF DIRECTORY & STATUTORY ROSTER */}
            {activeTab === 'roster' && (
              <div className="space-y-3 lg:space-y-0 lg:flex-1 lg:min-h-0 lg:flex lg:flex-col lg:overflow-y-clip lg:overflow-x-visible">
                {isLoading ? (
                  <div className="p-12 text-center text-xs text-slate-400">
                    <span className="salon-active-shimmer">Loading staff roster</span>
                  </div>
                ) : filteredStaff.length === 0 ? (
                  <SalonEmptyState
                    icon={<Users className="w-5 h-5" />}
                    title={staffList.length === 0 ? 'No staff members added yet' : 'No matching staff found'}
                    hint={
                      staffList.length === 0
                        ? 'Add your first stylist, therapist, or reception lead with station assignment, commission rules, and shift hours'
                        : 'Adjust your search query, branch role, or duty status filter to view matching team members'
                    }
                    actionLabel={staffList.length === 0 ? 'Add First Staff Member' : undefined}
                    onAction={staffList.length === 0 ? () => handleOpenAdd() : undefined}
                    secondaryLabel={staffList.length > 0 ? 'Clear Filters' : undefined}
                    onSecondaryAction={staffList.length > 0 ? handleResetStaffFilters : undefined}
                  />
                ) : rosterViewMode === 'atlas' ? (
                  <div className="salon-grid-shadow-canvas lg:flex-1 lg:min-h-0 lg:overflow-y-auto overscroll-contain scrollbar-none pb-2 @container">
                    <SalonSemanticAtlas
                      layoutId="salon-staff-atlas"
                      domainLabel="Role"
                      gridPageSize={dynamicPageSize}
                      items={filteredStaff.map((st, index) => {
                        const floorMeta = getFloorStatusDisplay(st.status);
                        return {
                          id: st._id,
                          index,
                          title: st.name,
                          subtitle: [formatSalonPhone(st.phone, ''), st.chairNumber || st.role]
                            .filter(Boolean)
                            .join(' · '),
                          metric: `₹${Math.round(st.salaryBase || 0).toLocaleString('en-IN')}`,
                          statusLabel: floorMeta.label,
                          statusBadgeClass: floorMeta.badgeClass,
                          secondaryBadge: st.chairNumber || formatStaffCommissionSummary(st),
                          statusTone:
                            st.status === 'available' || st.status === 'in_chair'
                              ? 'teal'
                              : st.status === 'off_duty'
                              ? 'neutral'
                              : 'amber',
                          domainGroup: st.role || 'Staff',
                          dateValue: st.joiningDate,
                          isSelected: selectedStaff?._id === st._id && panelMode !== null,
                        };
                      })}
                      onSelectItem={(item, targetPage) => {
                        const target = filteredStaff[item.index];
                        setCurrentPage(targetPage);
                        setRosterViewMode('grid');
                        triggerStaffPulse(item.id);
                        if (target) handleOpenDossier(target);
                      }}
                      onFocusGroup={(groupKey) => {
                        setSelectedRole(groupKey === 'Staff' ? 'All' : groupKey);
                        setCurrentPage(1);
                        setRosterViewMode('grid');
                      }}
                      onExitAtlas={() => setRosterViewMode('grid')}
                    />
                  </div>
                ) : rosterViewMode === 'table' ? (
                  <div className="@container lg:flex-1 lg:min-h-0 flex flex-col">
                    <SalonMobileListContainer>
                      {paginatedStaff.map((st) => {
                        const isPresent = st.status === 'available' || st.status === 'in_chair';
                        const floorMeta = getFloorStatusDisplay(st.status);
                        const isSelected = selectedStaff?._id === st._id && panelMode !== null;
                        return (
                          <SalonMobileListRow
                            key={`mob_list_staff_${st._id}`}
                            isSelected={isSelected}
                            onClick={() => handleOpenDossier(st)}
                            title={st.name}
                            subtitle={`${st.role} · Stn ${st.chairNumber} · ${formatSalonPhone(st.phone)}`}
                            trailingMetric={`₹${Number(st.salaryBase || 0).toLocaleString('en-IN')}`}
                            statusPill={<span className={floorMeta.badgeClass}>{floorMeta.label}</span>}
                            actions={[
                              {
                                id: 'view',
                                label: 'View Dossier',
                                icon: <Eye className="w-3.5 h-3.5" />,
                                onClick: () => handleOpenDossier(st),
                              },
                              {
                                id: 'clock',
                                label: isPresent ? 'Clock Out' : 'Clock In',
                                icon: isPresent ? <LogOut className="w-3.5 h-3.5" /> : <LogIn className="w-3.5 h-3.5" />,
                                tone: isPresent ? 'default' : 'primary',
                                onClick: () =>
                                  isPresent ? handleClockOut(st._id, st.name) : handleClockIn(st._id, st.name),
                              },
                              {
                                id: 'edit',
                                label: 'Edit Staff',
                                icon: <Edit2 className="w-3.5 h-3.5" />,
                                onClick: () => handleOpenEdit(st),
                              },
                            ]}
                          />
                        );
                      })}
                    </SalonMobileListContainer>
                    <div className={`hidden md:grid ${SALON_MOBILE_CARD_GRID_CLASS} salon-grid-shadow-canvas md:pb-2`}>
                      {paginatedStaff.map((st) => {
                        const isPresent = st.status === 'available' || st.status === 'in_chair';
                        const floorMeta = getFloorStatusDisplay(st.status);
                        const kycOk = isStaffKycVerified(st);
                        const earnedLeft = Math.max(0, (st.leaveLedger?.earnedTotal ?? 15) - (st.leaveLedger?.earnedUsed ?? 0));
                        const casualLeft = Math.max(0, (st.leaveLedger?.casualTotal ?? 12) - (st.leaveLedger?.casualUsed ?? 0));
                        const isSelected = selectedStaff?._id === st._id && panelMode !== null;

                        return (
                          <div
                            key={`mob-staff-${st._id}`}
                            data-salon-selected={isSelected ? 'true' : undefined}
                            onClick={() => handleOpenDossier(st)}
                            className={`p-2.5 rounded-xl salon-tahoe-grid-card flex flex-col justify-between gap-1.5 cursor-pointer ${
                              isSelected ? 'salon-card-selected' : ''
                            }`}
                          >
                            <div className="space-y-1.5">
                              <div className="flex items-start justify-between gap-1.5">
                                <div className="min-w-0">
                                  <div className="text-xs font-bold text-slate-900 dark:text-white whitespace-normal break-words leading-snug">
                                    {st.name}
                                  </div>
                                  <div className="text-[10.5px] text-slate-500 dark:text-slate-400 whitespace-normal break-words leading-snug flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                                    <span>{st.role}</span>
                                    <SalonPhoneInline phone={st.phone} />
                                  </div>
                                </div>
                                <span className={floorMeta.badgeClass}>
                                  {floorMeta.label}
                                </span>
                              </div>
                              <div className="grid grid-cols-2 gap-1 text-[10.5px] tabular-nums pt-1.5 border-t border-slate-200/60 dark:border-white/[0.08]">
                                <div>
                                  <span className="text-slate-500">Station:</span>{' '}
                                  <span className="font-semibold text-slate-800 dark:text-zinc-200">
                                    {st.chairNumber} ({st.shiftHours?.start || '09:30'}–{st.shiftHours?.end || '19:30'})
                                  </span>
                                </div>
                                <div>
                                  <span className="text-slate-500">Salary:</span>{' '}
                                  <span className="font-semibold text-slate-800 dark:text-zinc-200">
                                    ₹{Number(st.salaryBase || 0).toLocaleString('en-IN')}
                                  </span>
                                </div>
                                <div>
                                  <span className="text-slate-500">KYC:</span>{' '}
                                  <span className={`font-semibold ${kycOk ? 'text-emerald-700 dark:text-zinc-300' : 'text-amber-700 dark:text-amber-300'}`}>
                                    {kycOk ? 'Verified' : 'Pending'}
                                  </span>
                                </div>
                                <div>
                                  <span className="text-slate-500">Leaves:</span>{' '}
                                  <span className="font-medium text-slate-700 dark:text-zinc-300">
                                    EL {earnedLeft} · CL {casualLeft}
                                  </span>
                                </div>
                              </div>
                            </div>
                            <div
                              className="flex items-center gap-1.5 pt-2 border-t border-slate-100 dark:border-white/[0.07]"
                              onClick={(e) => e.stopPropagation()}
                            >
                              {isPresent ? (
                                <button
                                  type="button"
                                  onClick={() => handleClockOut(st._id, st.name)}
                                  className="tahoe-touch-target relative flex-1 min-w-0 min-h-[36px] px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-white/85 dark:bg-white/[0.06] text-slate-700 dark:text-zinc-200 border border-slate-200 dark:border-white/[0.12] inline-flex items-center justify-center gap-1.5 cursor-pointer"
                                >
                                  <LogOut className="w-3 h-3 shrink-0" />
                                  <span>Clock Out</span>
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => handleClockIn(st._id, st.name)}
                                  className="tahoe-touch-target relative flex-1 min-w-0 min-h-[36px] px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-teal-700 text-white inline-flex items-center justify-center gap-1.5 cursor-pointer"
                                >
                                  <LogIn className="w-3 h-3 shrink-0" />
                                  <span>Clock In</span>
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => handleOpenEdit(st)}
                                aria-label={`Edit ${st.name}`}
                                className="tahoe-touch-target relative w-9 h-9 rounded-lg border border-slate-200/85 dark:border-white/[0.12] bg-white/90 dark:bg-white/[0.06] flex items-center justify-center text-slate-600 dark:text-zinc-300 hover:bg-sky-50/85 hover:border-sky-300/85 hover:text-sky-700 dark:hover:bg-sky-500/15 dark:hover:text-sky-300 transition cursor-pointer shrink-0"
                              >
                                <Edit2 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setStaffToDelete({
                                    staff: st,
                                    anchorRect: e.currentTarget.getBoundingClientRect(),
                                  });
                                }}
                                aria-label={`Delete ${st.name}`}
                                className="tahoe-touch-target relative w-9 h-9 rounded-lg border border-slate-200/85 dark:border-white/[0.12] bg-white/90 dark:bg-white/[0.06] flex items-center justify-center text-rose-500 dark:text-rose-400 hover:bg-rose-50/90 hover:border-rose-300/85 hover:text-rose-600 dark:hover:bg-rose-500/15 dark:hover:text-rose-300 transition cursor-pointer shrink-0"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                    <div className="hidden lg:flex h-fit max-h-full lg:min-h-0 flex-col rounded-2xl salon-tahoe-table-shell overflow-hidden">
                    <div className="overflow-x-auto flex-initial min-h-0 lg:overflow-y-auto overscroll-contain scrollbar-none">
                      <table className="w-full text-left text-xs border-collapse">
                        <thead className="sticky top-0 z-10 bg-slate-50/95 dark:bg-[#16171e]/95 backdrop-blur-sm">
                          <tr className="border-b border-slate-100 dark:border-white/[0.08] text-slate-500 dark:text-slate-400 font-semibold text-[11px]">
                            <th className="px-3 py-2.5 text-center align-middle whitespace-nowrap">
                              <SalonSortableHeader
                                label="Stylist & Contact"
                                direction={rosterSort.field === 'name' ? rosterSort.direction : null}
                                onClick={() => setRosterSort((prev) => toggleSalonSortState(prev, 'name', 'asc'))}
                              />
                            </th>
                            <th className="hidden @[640px]:table-cell px-2.5 py-2.5 text-center align-middle whitespace-nowrap">
                              <SalonSortableHeader
                                label="Role & Credentials"
                                direction={rosterSort.field === 'role' ? rosterSort.direction : null}
                                onClick={() => setRosterSort((prev) => toggleSalonSortState(prev, 'role', 'asc'))}
                              />
                            </th>
                            <th className="hidden @[860px]:table-cell px-2.5 py-2.5 text-center align-middle whitespace-nowrap">Station &amp; Shift</th>
                            <th className="hidden @[980px]:table-cell px-2.5 py-2.5 text-center align-middle whitespace-nowrap">
                              <SalonSortableHeader
                                label="Salary & Commission"
                                direction={rosterSort.field === 'salary' ? rosterSort.direction : null}
                                onClick={() => setRosterSort((prev) => toggleSalonSortState(prev, 'salary', 'desc'))}
                              />
                            </th>
                            <th className="hidden @[1120px]:table-cell px-2.5 py-2.5 text-center align-middle whitespace-nowrap">KYC &amp; Leaves</th>
                            <th className="px-2.5 py-2.5 text-center align-middle whitespace-nowrap">
                              <SalonSortableHeader
                                label="Status"
                                direction={rosterSort.field === 'status' ? rosterSort.direction : null}
                                onClick={() => setRosterSort((prev) => toggleSalonSortState(prev, 'status', 'asc'))}
                              />
                            </th>
                            <th className="px-3 py-2.5 text-center align-middle whitespace-nowrap">Actions</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-white/[0.06]">
                          {paginatedStaff.map((st) => {
                            const isPresent = st.status === 'available' || st.status === 'in_chair';
                            const floorMeta = getFloorStatusDisplay(st.status);
                            const kycOk = isStaffKycVerified(st);
                            const earnedLeft = Math.max(0, (st.leaveLedger?.earnedTotal ?? 15) - (st.leaveLedger?.earnedUsed ?? 0));
                            const casualLeft = Math.max(0, (st.leaveLedger?.casualTotal ?? 12) - (st.leaveLedger?.casualUsed ?? 0));
                            const isSelected = selectedStaff?._id === st._id && panelMode !== null;

                            return (
                              <tr
                                key={st._id}
                                data-salon-selected={isSelected ? 'true' : undefined}
                                onClick={() => handleOpenDossier(st)}
                                className={`cursor-pointer ${isSelected ? 'salon-row-selected' : ''}`}
                              >
                                <td className="px-3 py-2.5 text-left align-middle">
                                  <div className="min-w-0">
                                    <div className="font-bold text-slate-900 dark:text-white whitespace-normal break-words leading-snug">
                                      {st.name}
                                    </div>
                                    <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums mt-0.5 whitespace-normal break-words">
                                      {st.phone}
                                      {st.employeeCode ? ` · ${st.employeeCode}` : ''}
                                    </div>
                                    <div className="text-[10.5px] text-slate-500 dark:text-slate-400 whitespace-normal break-words leading-snug mt-0.5 @[640px]:hidden">
                                      <span className="font-semibold text-slate-600 dark:text-slate-300">Role &amp; Credentials:</span> {st.role}
                                    </div>
                                    <div className="text-[10.5px] text-slate-500 dark:text-slate-400 tabular-nums leading-snug mt-0.5 @[860px]:hidden">
                                      <span className="font-semibold text-slate-600 dark:text-slate-300">Station &amp; Shift:</span> {st.chairNumber} ({st.shiftHours?.start || '09:30'}–{st.shiftHours?.end || '19:30'}, Off: {st.weeklyOffDay || 'Wed'})
                                    </div>
                                    <div className="text-[10.5px] text-slate-500 dark:text-slate-400 tabular-nums leading-snug mt-0.5 @[980px]:hidden">
                                      <span className="font-semibold text-slate-600 dark:text-slate-300">Salary &amp; Commission:</span> ₹{Number(st.salaryBase || 0).toLocaleString('en-IN')} · {formatStaffCommissionSummary(st)}
                                    </div>
                                    <div className="text-[10.5px] text-slate-500 dark:text-slate-400 tabular-nums leading-snug mt-0.5 @[1120px]:hidden">
                                      <span className="font-semibold text-slate-600 dark:text-slate-300">KYC &amp; Leaves:</span> {kycOk ? 'KYC Verified' : 'KYC Pending'} · EL {earnedLeft} / CL {casualLeft}
                                    </div>
                                  </div>
                                </td>
                                <td className="hidden @[640px]:table-cell px-2.5 py-2.5 text-center align-middle">
                                  <div className="font-medium text-slate-700 dark:text-zinc-300 whitespace-normal break-words leading-snug">
                                    {st.role}
                                  </div>
                                  <div className="text-[10.5px] text-slate-500 dark:text-zinc-400 whitespace-normal break-words leading-snug mt-0.5">
                                    {st.employmentType || 'Full-Time'} · {st.experience?.totalYears ?? 2} yrs exp
                                  </div>
                                </td>
                                <td className="hidden @[860px]:table-cell px-2.5 py-2.5 text-center align-middle tabular-nums">
                                  <div className="font-semibold text-slate-800 dark:text-zinc-200">
                                    {st.chairNumber}
                                  </div>
                                  <div className="text-[10.5px] text-slate-500 dark:text-zinc-400 mt-0.5">
                                    {st.shiftHours?.start || '09:30'}–{st.shiftHours?.end || '19:30'} · Off: {st.weeklyOffDay || 'Wednesday'}
                                  </div>
                                </td>
                                <td className="hidden @[980px]:table-cell px-2.5 py-2.5 text-center align-middle tabular-nums">
                                  <div className="font-bold text-slate-900 dark:text-zinc-200">
                                    ₹{Number(st.salaryBase || 0).toLocaleString('en-IN')}
                                  </div>
                                  <div className="text-[10.5px] font-medium text-slate-500 dark:text-zinc-400 mt-0.5">
                                    {formatStaffCommissionSummary(st)}
                                  </div>
                                </td>
                                <td className="hidden @[1120px]:table-cell px-2.5 py-2.5 text-center align-middle tabular-nums">
                                  <div
                                    className={`text-[11px] font-semibold ${
                                      kycOk
                                        ? 'text-emerald-700 dark:text-zinc-300'
                                        : 'text-amber-700 dark:text-amber-300/85'
                                    }`}
                                  >
                                    {kycOk ? 'KYC Verified' : 'KYC Pending'}
                                  </div>
                                  <div className="text-[10.5px] text-slate-500 dark:text-slate-400 mt-0.5">
                                    EL {earnedLeft} · CL {casualLeft} left
                                  </div>
                                </td>
                                <td className="px-2.5 py-2.5 text-center align-middle">
                                  <span className={floorMeta.badgeClass}>
                                    {floorMeta.label}
                                  </span>
                                </td>
                                <td
                                  className="px-3 py-2.5 text-center align-middle whitespace-nowrap"
                                  onClick={(e) => e.stopPropagation()}
                                >
                                  <div className={SALON_TABLE_ACTION_GROUP_CLASS}>
                                    <SalonViewActionButton
                                      isSelected={isSelected}
                                      onClick={() => handleOpenDossier(st)}
                                      label={`View dossier for ${st.name}`}
                                    />
                                    {isPresent ? (
                                      <button
                                        type="button"
                                        onClick={() => handleClockOut(st._id, st.name)}
                                        className="tahoe-touch-target relative h-7 px-2 rounded-lg text-[10.5px] font-semibold bg-white/90 hover:bg-rose-50/85 hover:border-rose-300/85 dark:bg-white/[0.05] dark:hover:bg-rose-500/15 dark:hover:border-rose-500/40 text-slate-700 hover:text-rose-700 dark:text-zinc-300 dark:hover:text-rose-300 border border-slate-200/85 dark:border-white/[0.12] transition cursor-pointer shrink-0"
                                      >
                                        Clock Out
                                      </button>
                                    ) : (
                                      <button
                                        type="button"
                                        onClick={() => handleClockIn(st._id, st.name)}
                                        className="tahoe-touch-target relative h-7 px-2 rounded-lg text-[10.5px] font-semibold bg-white/90 hover:bg-emerald-50/85 hover:border-emerald-300/85 dark:bg-white/[0.05] dark:hover:bg-emerald-500/15 dark:hover:border-emerald-500/40 text-slate-700 hover:text-emerald-700 dark:text-zinc-200 dark:hover:text-emerald-300 border border-slate-200/85 dark:border-white/[0.12] transition cursor-pointer shrink-0"
                                      >
                                        Clock In
                                      </button>
                                    )}
                                    <button
                                      type="button"
                                      onClick={() => handleOpenEdit(st)}
                                      data-tahoe-tooltip="Edit Profile"
                                      aria-label={`Edit ${st.name}`}
                                      className={getSalonTableIconBtnClass('sky')}
                                    >
                                      <Edit2 className="w-3.5 h-3.5" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        setStaffToDelete({
                                          staff: st,
                                          anchorRect: e.currentTarget.getBoundingClientRect(),
                                        });
                                      }}
                                      data-tahoe-tooltip="Delete Stylist"
                                      aria-label={`Delete ${st.name}`}
                                      className={getSalonTableIconBtnClass('rose')}
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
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
                  </div>
                ) : (
                  <div className="salon-grid-shadow-canvas lg:flex-1 lg:min-h-0 lg:overflow-y-auto overscroll-contain scrollbar-none pb-2 @container">
                    <SalonZoomCanvas modeKey="staff-roster-grid">
                    <div className={SALON_STANDARD_GRID_COLS_CLASS}>
                      {paginatedStaff.map((st) => {
                        const isPresent = st.status === 'available' || st.status === 'in_chair';
                        const floorMeta = getFloorStatusDisplay(st.status);
                        const kycOk = isStaffKycVerified(st);
                        const earnedLeft = Math.max(0, (st.leaveLedger?.earnedTotal ?? 15) - (st.leaveLedger?.earnedUsed ?? 0));
                        const casualLeft = Math.max(0, (st.leaveLedger?.casualTotal ?? 12) - (st.leaveLedger?.casualUsed ?? 0));

                        const isSelected = selectedStaff?._id === st._id && panelMode !== null;

                        return (
                          <div
                            key={st._id}
                            data-salon-selected={isSelected ? 'true' : undefined}
                            onClick={() => handleOpenDossier(st)}
                            className={`h-full p-2.5 rounded-2xl salon-tahoe-grid-card flex flex-col justify-between gap-1.5 text-left cursor-pointer ${
                              isSelected ? 'salon-card-selected' : ''
                            } ${highlightedStaffId === st._id ? 'salon-atlas-target-ring' : ''}`}
                          >
                            <div className="space-y-0.5 min-w-0 text-[11px] leading-snug tabular-nums">
                              <div className="pb-1.5 mb-0.5 border-b border-slate-100 dark:border-white/[0.06] flex items-center justify-between gap-2 min-w-0">
                                <h3 className="text-xs font-bold text-slate-900 dark:text-zinc-100 whitespace-normal break-words leading-snug min-w-0 flex-1">
                                  {st.name}
                                </h3>
                                <span className={`${floorMeta.badgeClass} shrink-0`}>
                                  {floorMeta.label}
                                </span>
                              </div>

                              <SalonPhoneInline
                                phone={st.phone}
                                className="text-slate-700 dark:text-zinc-200 font-medium"
                                iconClassName="w-3 h-3 text-slate-500 dark:text-zinc-400 shrink-0"
                              />

                              <div className="text-slate-800 dark:text-zinc-200 whitespace-normal break-words">
                                <span className="text-slate-500 dark:text-zinc-400 font-normal">Role &amp; Emp: </span>
                                <span className="font-medium">
                                  {st.role} | {st.employmentType || 'Full-Time'}
                                </span>
                              </div>

                              <div className="text-slate-800 dark:text-zinc-200 whitespace-normal break-words">
                                <span className="text-slate-500 dark:text-zinc-400 font-normal">Station &amp; Shift: </span>
                                <span className="font-medium">
                                  {st.chairNumber} |{' '}
                                  <span className="whitespace-nowrap">
                                    {formatShiftTime12h(st.shiftHours?.start || '09:30')} - {formatShiftTime12h(st.shiftHours?.end || '19:30', '7:30 PM')}
                                  </span>
                                </span>
                              </div>

                              <div className="text-slate-800 dark:text-zinc-200 whitespace-normal break-words">
                                <span className="text-slate-500 dark:text-zinc-400 font-normal">Off: </span>
                                <span className="font-medium">{st.weeklyOffDay || 'Wednesday'}</span>
                              </div>

                              <div className="whitespace-normal break-words">
                                <span className="text-slate-500 dark:text-zinc-400 font-normal">KYC &amp; Leaves: </span>
                                <span
                                  className={`font-semibold ${
                                    kycOk
                                      ? 'text-emerald-700 dark:text-emerald-300'
                                      : 'text-amber-700 dark:text-amber-300/85'
                                  }`}
                                >
                                  <span className="whitespace-nowrap">{kycOk ? 'KYC OK' : 'Pending'}</span>
                                  {' | '}
                                  <span className="whitespace-nowrap">EL {earnedLeft}/CL {casualLeft}</span>
                                </span>
                              </div>

                              <div className="text-slate-900 dark:text-white whitespace-normal break-words">
                                <span className="text-slate-500 dark:text-zinc-400 font-normal">Fixed &amp; Comm: </span>
                                <span className="font-semibold">
                                  ₹{Number(st.salaryBase || 0).toLocaleString('en-IN')} | {formatStaffCommissionSummary(st)}
                                </span>
                              </div>

                              <div className="text-slate-700 dark:text-zinc-300 whitespace-normal break-words">
                                <span className="text-slate-500 dark:text-zinc-400 font-normal">Specialties: </span>
                                <span className="font-medium">
                                  {st.specialties && st.specialties.length > 0
                                    ? st.specialties.slice(0, 3).join(', ')
                                    : 'General'}
                                </span>
                              </div>
                            </div>

                            <div
                              className="mt-auto pt-2.5 border-t border-slate-100 dark:border-white/[0.06] flex items-center gap-1.5"
                              onClick={(e) => e.stopPropagation()}
                            >
                              {isPresent ? (
                                <button
                                  type="button"
                                  onClick={() => handleClockOut(st._id, st.name)}
                                  className="tahoe-touch-target relative flex-1 min-w-0 min-h-[36px] sm:min-h-0 sm:h-[30px] px-2 rounded-lg border border-slate-200/85 dark:border-white/[0.12] bg-slate-50/85 dark:bg-white/[0.06] flex items-center justify-center gap-1.5 text-[11px] font-semibold text-slate-700 dark:text-zinc-200 hover:bg-slate-100 hover:border-slate-300/80 dark:hover:bg-white/[0.11] transition cursor-pointer whitespace-nowrap"
                                >
                                  <LogOut className="w-3 h-3 shrink-0" />
                                  <span>Clock Out</span>
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => handleClockIn(st._id, st.name)}
                                  className="tahoe-touch-target relative flex-1 min-w-0 min-h-[36px] sm:min-h-0 sm:h-[30px] px-2 rounded-lg border border-slate-200/85 dark:border-white/[0.12] bg-slate-50/85 dark:bg-white/[0.06] flex items-center justify-center gap-1.5 text-[11px] font-semibold text-slate-800 dark:text-zinc-100 hover:bg-teal-50/80 hover:border-teal-300/70 hover:text-teal-800 dark:hover:bg-teal-500/15 dark:hover:text-teal-300 transition cursor-pointer whitespace-nowrap"
                                >
                                  <LogIn className="w-3 h-3 shrink-0" />
                                  <span>Clock In</span>
                                </button>
                              )}

                              <button
                                type="button"
                                onClick={() => handleOpenEdit(st)}
                                data-tahoe-tooltip="Edit Profile"
                                aria-label={`Edit ${st.name}`}
                                className="tahoe-touch-target relative min-h-[36px] sm:min-h-0 sm:h-[30px] px-2.5 rounded-lg border border-slate-200/85 dark:border-white/[0.12] bg-slate-50/85 dark:bg-white/[0.06] flex items-center justify-center gap-1 text-[11px] font-semibold text-slate-600 dark:text-zinc-300 hover:bg-sky-50/85 hover:border-sky-300/85 hover:text-sky-700 dark:hover:bg-sky-500/15 dark:hover:border-sky-500/40 dark:hover:text-sky-300 transition cursor-pointer shrink-0"
                              >
                                <Edit2 className="w-3 h-3 shrink-0" />
                                <span>Edit</span>
                              </button>

                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setStaffToDelete({
                                    staff: st,
                                    anchorRect: e.currentTarget.getBoundingClientRect(),
                                  });
                                }}
                                data-tahoe-tooltip="Delete Stylist"
                                aria-label={`Delete ${st.name}`}
                                className="tahoe-touch-target relative w-9 h-9 sm:w-[30px] sm:h-[30px] rounded-lg border border-slate-200/85 dark:border-white/[0.12] bg-slate-50/85 dark:bg-white/[0.06] flex items-center justify-center text-rose-500 dark:text-rose-400 hover:bg-rose-50/90 hover:border-rose-300/85 hover:text-rose-600 dark:hover:bg-rose-500/15 dark:hover:border-rose-500/40 dark:hover:text-rose-300 transition cursor-pointer shrink-0"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                    </SalonZoomCanvas>
                  </div>
                )}
              </div>
            )}

            {/* TAB 2: ATTENDANCE, SHIFTS & LEAVE LEDGER */}
            {activeTab === 'attendance' && (
              <div className="@container space-y-3 lg:space-y-0 lg:flex-1 lg:min-h-0 lg:flex lg:flex-col lg:overflow-y-clip lg:overflow-x-visible">
                {filteredAttendance.length === 0 ? (
                  <SalonEmptyState
                    icon={<Users className="w-5 h-5" />}
                    title={staffList.length === 0 ? 'No staff added for attendance yet' : 'No attendance records for this view'}
                    hint={
                      staffList.length === 0
                        ? 'Add your first salon staff member to track daily check-ins, late marks, overtime, and leave'
                        : 'No clock-ins match the selected date or active filters'
                    }
                    actionLabel={staffList.length === 0 ? 'Add First Staff Member' : undefined}
                    onAction={staffList.length === 0 ? () => handleOpenAdd() : undefined}
                    secondaryLabel={staffList.length > 0 ? 'Clear Filters' : undefined}
                    onSecondaryAction={staffList.length > 0 ? handleResetStaffFilters : undefined}
                  />
                ) : (
                  <>
                  <div className={`${SALON_MOBILE_CARD_GRID_CLASS} salon-grid-shadow-canvas pb-[calc(96px+env(safe-area-inset-bottom))] md:pb-2`}>
                    {paginatedAttendance.map((rec) => {
                      const isOff =
                        rec.status === 'Absent' ||
                        rec.status === 'On_Leave' ||
                        rec.status === 'Weekly_Off';
                      const checkInFormatted =
                        !isOff && rec.checkInTime
                          ? new Date(rec.checkInTime).toLocaleTimeString([], {
                              hour: '2-digit',
                              minute: '2-digit',
                            })
                          : '-';
                      const checkOutFormatted = isOff
                        ? '-'
                        : rec.checkOutTime
                        ? new Date(rec.checkOutTime).toLocaleTimeString([], {
                            hour: '2-digit',
                            minute: '2-digit',
                          })
                        : rec.checkInTime
                        ? 'In Progress'
                        : '-';
                      const effectiveHours = isOff ? 0 : Number(rec.workingHours || 0);
                      const overtimeHrs = isOff
                        ? 0
                        : Number(rec.overtimeHours ?? Math.max(0, Math.round((effectiveHours - 9) * 10) / 10));
                      const statusMeta = getAttendanceStatusDisplay(rec.status, rec.leaveType);
                      const isSelected = panelMode === 'attendance' && selectedAttendance?._id === rec._id;

                      return (
                        <div
                          key={`mob-att-${rec._id}`}
                          data-salon-selected={isSelected ? 'true' : undefined}
                          onClick={() => handleOpenAttendanceInspector(rec)}
                          className={`p-2.5 rounded-xl salon-tahoe-grid-card flex flex-col justify-between gap-1.5 cursor-pointer ${
                            isSelected ? 'salon-card-selected' : ''
                          }`}
                        >
                          <div className="space-y-1.5">
                            <div className="flex items-start justify-between gap-1.5">
                              <div className="min-w-0">
                                <div className="text-xs font-bold text-slate-900 dark:text-white whitespace-normal break-words leading-snug">
                                  {rec.staffName}
                                </div>
                                <div className="text-[10.5px] text-slate-500 dark:text-slate-400">
                                  {rec.staffRole || 'Stylist'} · {formatIsoToDisplay(rec.date)}
                                </div>
                              </div>
                              <div onClick={(e) => e.stopPropagation()} className="shrink-0">
                                <SalonSelect
                                  value={rec.status}
                                  onChange={(e) =>
                                    handleUpdateAttendanceStatus(
                                      rec,
                                      e.target.value as SalonAttendanceStatus
                                    )
                                  }
                                  className={`${statusMeta.badgeClass} min-h-[34px] !py-1 cursor-pointer`}
                                >
                                  <option value="Present">Present</option>
                                  <option value="Late">Late</option>
                                  <option value="Half_Day">Half Day</option>
                                  <option value="On_Leave">
                                    {rec.leaveType ? `On Leave (${rec.leaveType})` : 'On Leave'}
                                  </option>
                                  <option value="Weekly_Off">Weekly Off</option>
                                  <option value="Absent">Absent</option>
                                </SalonSelect>
                              </div>
                            </div>
                            <div className="grid grid-cols-2 gap-1 text-[10.5px] tabular-nums pt-1.5 border-t border-slate-200/60 dark:border-white/[0.08]">
                              <div>
                                <span className="text-slate-500">In:</span>{' '}
                                <span className="font-semibold text-slate-800 dark:text-zinc-200">{checkInFormatted}</span>
                              </div>
                              <div>
                                <span className="text-slate-500">Out:</span>{' '}
                                <span className="font-semibold text-slate-800 dark:text-zinc-200">{checkOutFormatted}</span>
                              </div>
                              <div className="col-span-2">
                                <span className="text-slate-500">Hours:</span>{' '}
                                <span className="font-semibold text-slate-800 dark:text-zinc-200">
                                  {effectiveHours.toFixed(1)} hrs{overtimeHrs > 0 ? ` (+${overtimeHrs}h OT)` : ''}
                                </span>
                              </div>
                            </div>
                          </div>
                          <div
                            className="flex items-center justify-end gap-1.5 pt-2 border-t border-slate-100 dark:border-white/[0.07]"
                            onClick={(e) => e.stopPropagation()}
                          >
                            {isOff || !rec.checkInTime || Boolean(rec.checkOutTime) ? (
                              <button
                                type="button"
                                onClick={() => handleClockIn(rec.staffId, rec.staffName, rec.date)}
                                className="tahoe-touch-target relative flex-1 min-w-0 min-h-[36px] px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-emerald-600 text-white inline-flex items-center justify-center gap-1.5 cursor-pointer"
                              >
                                <LogIn className="w-3 h-3 shrink-0" />
                                <span>{rec.checkOutTime ? 'Re-Clock In' : 'Clock In'}</span>
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => handleClockOut(rec.staffId, rec.staffName, rec.date)}
                                className="tahoe-touch-target relative flex-1 min-w-0 min-h-[36px] px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-slate-800 text-white inline-flex items-center justify-center gap-1.5 cursor-pointer"
                              >
                                <LogOut className="w-3 h-3 shrink-0" />
                                <span>Clock Out</span>
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => handleOpenAttendanceInspector(rec, 'edit')}
                              aria-label={`Edit timecard for ${rec.staffName}`}
                              className="tahoe-touch-target relative w-9 h-9 rounded-lg border border-slate-200/85 dark:border-white/[0.12] bg-white/90 dark:bg-white/[0.06] flex items-center justify-center text-slate-600 dark:text-zinc-300 hover:bg-sky-50/85 hover:border-sky-300/85 hover:text-sky-700 dark:hover:bg-sky-500/15 dark:hover:text-sky-300 transition cursor-pointer shrink-0"
                            >
                              <Edit2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                <div className="hidden lg:flex h-fit max-h-full lg:min-h-0 flex-col rounded-2xl salon-tahoe-table-shell overflow-hidden">
                  <div className="overflow-x-auto flex-initial min-h-0 lg:overflow-y-auto overscroll-contain scrollbar-none">
                    <table className="w-full text-left text-xs border-collapse">
                      <thead className="sticky top-0 z-10 bg-slate-50/95 dark:bg-[#16171e]/95 backdrop-blur-sm">
                        <tr className="border-b border-slate-100 dark:border-white/[0.08] text-slate-500 dark:text-slate-400 text-[11px] font-semibold">
                          <th className="px-3 py-2.5 text-center align-middle whitespace-nowrap">
                            <SalonSortableHeader
                              label="Stylist & Role"
                              direction={attendanceSort.field === 'name' ? attendanceSort.direction : null}
                              onClick={() => setAttendanceSort((prev) => toggleSalonSortState(prev, 'name', 'asc'))}
                            />
                          </th>
                          <th className="hidden @[560px]:table-cell px-2.5 py-2.5 text-center align-middle whitespace-nowrap">
                            <SalonSortableHeader
                              label="Date & Shift"
                              direction={attendanceSort.field === 'date' ? attendanceSort.direction : null}
                              onClick={() => setAttendanceSort((prev) => toggleSalonSortState(prev, 'date', 'desc'))}
                            />
                          </th>
                          <th className="hidden @[680px]:table-cell px-2.5 py-2.5 text-center align-middle whitespace-nowrap">
                            <SalonSortableHeader
                              label="Check-In"
                              direction={attendanceSort.field === 'checkIn' ? attendanceSort.direction : null}
                              onClick={() => setAttendanceSort((prev) => toggleSalonSortState(prev, 'checkIn', 'asc'))}
                            />
                          </th>
                          <th className="hidden @[840px]:table-cell px-2.5 py-2.5 text-center align-middle whitespace-nowrap">Check-Out</th>
                          <th className="hidden @[960px]:table-cell px-2.5 py-2.5 text-center align-middle whitespace-nowrap">
                            <SalonSortableHeader
                              label="Hours & 9h Cap"
                              direction={attendanceSort.field === 'hours' ? attendanceSort.direction : null}
                              onClick={() => setAttendanceSort((prev) => toggleSalonSortState(prev, 'hours', 'desc'))}
                            />
                          </th>
                          <th className="px-2.5 py-2.5 text-center align-middle whitespace-nowrap">
                            <SalonSortableHeader
                              label="Status & Leave"
                              direction={attendanceSort.field === 'status' ? attendanceSort.direction : null}
                              onClick={() => setAttendanceSort((prev) => toggleSalonSortState(prev, 'status', 'asc'))}
                            />
                          </th>
                          <th className="px-3 py-2.5 text-center align-middle whitespace-nowrap">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-white/[0.06] text-slate-700 dark:text-slate-300">
                        {filteredAttendance.length === 0 ? (
                          <tr>
                            <td colSpan={7} className="px-4 py-10 text-center text-xs text-slate-400">
                              No attendance records match the selected date or filters
                            </td>
                          </tr>
                        ) : (
                          paginatedAttendance.map((rec) => {
                            const isOff =
                              rec.status === 'Absent' ||
                              rec.status === 'On_Leave' ||
                              rec.status === 'Weekly_Off';
                            const checkInFormatted =
                              !isOff && rec.checkInTime
                                ? new Date(rec.checkInTime).toLocaleTimeString([], {
                                    hour: '2-digit',
                                    minute: '2-digit',
                                  })
                                : '-';
                            const checkOutFormatted = isOff
                              ? '-'
                              : rec.checkOutTime
                              ? new Date(rec.checkOutTime).toLocaleTimeString([], {
                                  hour: '2-digit',
                                  minute: '2-digit',
                                })
                              : rec.checkInTime
                              ? 'In Progress'
                              : '-';
                            const effectiveHours = isOff ? 0 : Number(rec.workingHours || 0);
                            const overtimeHrs = isOff
                              ? 0
                              : Number(rec.overtimeHours ?? Math.max(0, Math.round((effectiveHours - 9) * 10) / 10));
                            const statusMeta = getAttendanceStatusDisplay(rec.status, rec.leaveType);
                            const isSelected = panelMode === 'attendance' && selectedAttendance?._id === rec._id;

                            return (
                              <tr
                                key={rec._id}
                                data-salon-selected={isSelected ? 'true' : undefined}
                                onClick={() => handleOpenAttendanceInspector(rec)}
                                className={`cursor-pointer ${isSelected ? 'salon-row-selected' : ''}`}
                              >
                                <td className="px-3 py-2.5 text-left align-middle">
                                  <div className="font-bold text-slate-900 dark:text-white whitespace-normal break-words leading-snug">
                                    {rec.staffName}
                                  </div>
                                  <div className="text-[11px] text-slate-500 dark:text-slate-400 whitespace-normal break-words leading-snug">
                                    {rec.staffRole || 'Stylist'}
                                  </div>
                                  <div className="text-[10.5px] text-slate-500 dark:text-slate-400 tabular-nums leading-snug mt-0.5 @[560px]:hidden">
                                    <span className="font-semibold text-slate-600 dark:text-slate-300">Date &amp; Shift:</span> {formatIsoToDisplay(rec.date)}
                                  </div>
                                  <div className="text-[10.5px] text-slate-500 dark:text-slate-400 tabular-nums leading-snug mt-0.5 @[680px]:hidden">
                                    <span className="font-semibold text-slate-600 dark:text-slate-300">Check-In:</span> {checkInFormatted}
                                  </div>
                                  <div className="text-[10.5px] text-slate-500 dark:text-slate-400 tabular-nums leading-snug mt-0.5 @[840px]:hidden">
                                    <span className="font-semibold text-slate-600 dark:text-slate-300">Check-Out:</span> {checkOutFormatted}
                                  </div>
                                  <div className="text-[10.5px] text-slate-500 dark:text-slate-400 tabular-nums leading-snug mt-0.5 @[960px]:hidden">
                                    <span className="font-semibold text-slate-600 dark:text-slate-300">Hours &amp; 9h Cap:</span> {effectiveHours.toFixed(1)} hrs{overtimeHrs > 0 ? ` (+${overtimeHrs}h OT)` : ''}
                                  </div>
                                </td>
                                <td className="hidden @[560px]:table-cell px-2.5 py-2.5 text-center align-middle tabular-nums">
                                  <div className="font-semibold text-slate-800 dark:text-slate-200">
                                    {formatIsoToDisplay(rec.date)}
                                  </div>
                                  <div className="text-[10.5px] text-slate-400">
                                    {rec.shiftStart || '09:30'}–{rec.shiftEnd || '19:30'}
                                  </div>
                                </td>
                                <td className="hidden @[680px]:table-cell px-2.5 py-2.5 text-center align-middle tabular-nums text-[11px]">
                                  {checkInFormatted}
                                </td>
                                <td className="hidden @[840px]:table-cell px-2.5 py-2.5 text-center align-middle tabular-nums text-[11px]">
                                  {checkOutFormatted}
                                </td>
                                <td className="hidden @[960px]:table-cell px-2.5 py-2.5 text-center align-middle tabular-nums">
                                  <div className="font-semibold text-slate-800 dark:text-slate-200">
                                    {effectiveHours.toFixed(1)} hrs
                                  </div>
                                  <div
                                    className={`text-[10.5px] font-medium ${
                                      isOff
                                        ? 'text-slate-400'
                                        : overtimeHrs > 0
                                        ? 'text-amber-700 dark:text-amber-400'
                                        : 'text-emerald-700 dark:text-emerald-400'
                                    }`}
                                  >
                                    {isOff ? 'Zero Hours' : overtimeHrs > 0 ? `+${overtimeHrs}h OT (>9h)` : '9h Compliant'}
                                  </div>
                                </td>
                                <td
                                  className="px-2.5 py-2.5 text-center align-middle"
                                  onClick={(e) => e.stopPropagation()}
                                >
                                  <SalonSelect
                                    value={rec.status}
                                    onChange={(e) =>
                                      handleUpdateAttendanceStatus(
                                        rec,
                                        e.target.value as SalonAttendanceStatus
                                      )
                                    }
                                    className={`${statusMeta.badgeClass} min-h-[28px] [@media(pointer:coarse)]:min-h-[38px] !py-1 cursor-pointer mx-auto`}
                                  >
                                    <option value="Present">Present</option>
                                    <option value="Late">Late</option>
                                    <option value="Half_Day">Half Day</option>
                                    <option value="On_Leave">
                                      {rec.leaveType ? `On Leave (${rec.leaveType})` : 'On Leave'}
                                    </option>
                                    <option value="Weekly_Off">Weekly Off</option>
                                    <option value="Absent">Absent</option>
                                  </SalonSelect>
                                </td>
                                <td
                                  className="px-3 py-2.5 text-center align-middle whitespace-nowrap"
                                  onClick={(e) => e.stopPropagation()}
                                >
                                  <div className={SALON_TABLE_ACTION_GROUP_CLASS}>
                                    <SalonViewActionButton
                                      isSelected={
                                        panelMode === 'attendance' &&
                                        selectedAttendance?._id === rec._id &&
                                        attendanceInspectorMode === 'view'
                                      }
                                      onClick={() => handleOpenAttendanceInspector(rec, 'view')}
                                      label={`View attendance for ${rec.staffName}`}
                                    />
                                    {isOff || !rec.checkInTime || Boolean(rec.checkOutTime) ? (
                                      <button
                                        type="button"
                                        onClick={() => handleClockIn(rec.staffId, rec.staffName, rec.date)}
                                        className="tahoe-touch-target relative h-7 px-2 rounded-lg text-[10.5px] font-semibold bg-emerald-50/90 hover:bg-emerald-100/90 text-emerald-700 border border-emerald-200/75 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800/60 transition cursor-pointer shrink-0"
                                      >
                                        {rec.checkOutTime ? 'Re-Clock In' : 'Clock In'}
                                      </button>
                                    ) : (
                                      <button
                                        type="button"
                                        onClick={() => handleClockOut(rec.staffId, rec.staffName, rec.date)}
                                        className="tahoe-touch-target relative h-7 px-2 rounded-lg text-[10.5px] font-semibold bg-white/90 hover:bg-rose-50/85 hover:border-rose-300/85 border border-slate-200/85 dark:border-white/[0.12] dark:bg-white/[0.05] dark:hover:bg-rose-500/15 text-slate-700 hover:text-rose-700 dark:text-slate-300 dark:hover:text-rose-300 transition cursor-pointer shrink-0"
                                      >
                                        Clock Out
                                      </button>
                                    )}
                                    <button
                                      type="button"
                                      onClick={() => handleOpenAttendanceInspector(rec, 'edit')}
                                      data-tahoe-tooltip="Edit Timecard"
                                      aria-label={`Edit timecard for ${rec.staffName}`}
                                      className={getSalonTableIconBtnClass('sky')}
                                    >
                                      <Edit2 className="w-3.5 h-3.5" />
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
                </div>
                  </>
                )}
              </div>
            )}
            </div>
          </div>

          {/* Right Operational Slate Inspector (3 Seamless Modes) */}
          <SalonSplitInspector
            isOpen={isRightInspectorOpen}
            panelKey={
              panelMode === 'dossier' && selectedStaff
                ? `staff-dossier-${selectedStaff._id}`
                : panelMode === 'form'
                ? `staff-form-${editingStaff?._id || 'new'}`
                : panelMode === 'attendance' && selectedAttendance
                ? `staff-att-${selectedAttendance._id}`
                : null
            }
            onClose={closeInspector}
            surface={
              panelMode === 'dossier' || (panelMode === 'attendance' && attendanceInspectorMode === 'view')
                ? 'slate'
                : 'glass'
            }
            size="wide"
            ariaLabel={
              panelMode === 'dossier'
                ? 'Staff Statutory Dossier'
                : panelMode === 'attendance'
                ? 'Attendance Timecard Inspector'
                : 'Stylist Profile Form'
            }
          >
            {panelMode === 'dossier' && selectedStaff && (
              <SalonStaffDossierPanel
                staff={selectedStaff}
                isBusy={isSubmitting}
                onClose={closeInspector}
                onUploadDocument={handleUploadStaffDocument}
                onPreviewDocument={(target) => setDocPreviewState({ source: 'dossier', target })}
                onNavigateToPayroll={
                  onNavigateToPayroll ? (st) => onNavigateToPayroll(st) : undefined
                }
              />
            )}

            {panelMode === 'form' && (
              <div className="flex flex-col flex-1 min-h-0 max-h-full overflow-hidden">
                <div className="px-4 pt-4 pb-2 flex items-center justify-between shrink-0">
                  <div className="flex items-center gap-2 min-w-0">
                    {editingStaff ? (
                      <button
                        type="button"
                        onClick={() => {
                          setFormError(null);
                          setSelectedStaff(editingStaff);
                          setEditingStaff(null);
                          setPanelMode('dossier');
                        }}
                        aria-label="Back to staff dossier"
                        className="tahoe-touch-target p-1.5 rounded-lg text-slate-500 hover:text-slate-800 dark:text-slate-300 dark:hover:text-white hover:bg-white/70 dark:hover:bg-white/[0.08] transition cursor-pointer shrink-0"
                      >
                        <ArrowLeft className="w-4 h-4" />
                      </button>
                    ) : (
                      <div className="w-8 h-8 rounded-xl bg-teal-50 dark:bg-teal-950/60 text-teal-600 dark:text-teal-400 flex items-center justify-center shrink-0">
                        <Scissors className="w-4 h-4" />
                      </div>
                    )}
                    <div className="min-w-0">
                      <h3 className="text-xs font-bold text-slate-900 dark:text-white whitespace-normal break-words leading-snug">
                        {editingStaff ? 'Edit Staff Statutory Profile' : 'Add New Staff Member'}
                      </h3>
                      <p className="text-[10.5px] text-slate-500 dark:text-slate-400 whitespace-normal break-words leading-snug">
                        Shifts, Statutory KYC, 50% Basic Payroll &amp; Docs
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={closeInspector}
                    aria-label="Close form drawer"
                    className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-white/70 dark:hover:bg-white/[0.08] transition shrink-0 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <SalonPagedForm
                  resetKey={`${panelMode}-${editingStaff?._id || 'new'}`}
                  onSubmit={handleSaveStaff}
                  onCancel={closeInspector}
                  submitLabel={editingStaff ? 'Update Full Profile' : 'Save Staff Profile'}
                  submittingLabel="Saving"
                  isSubmitting={isSubmitting}
                  topBanner={
                    formError ? (
                      <div className="rounded-xl bg-rose-50/90 dark:bg-rose-950/50 border border-rose-200/80 dark:border-rose-800/60 px-3 py-2 text-[11px] font-medium text-rose-700 dark:text-rose-300">
                        {formError}
                      </div>
                    ) : undefined
                  }
                  footerClassName="!bg-transparent !border-t-0"
                  blocks={formBlocks}
                />
              </div>
            )}

            {panelMode === 'attendance' && selectedAttendance && (
              <SalonAttendanceInspectorPanel
                key={selectedAttendance._id}
                record={selectedAttendance}
                staffMember={
                  staffByIdOrName.get(selectedAttendance.staffId) ||
                  staffByIdOrName.get(selectedAttendance.staffName.trim().toLowerCase()) ||
                  null
                }
                weeklyLoggedHours={
                  weeklyHoursByStaff.get(selectedAttendance.staffId) ||
                  weeklyHoursByStaff.get(selectedAttendance.staffName) ||
                  0
                }
                defaultDate={activePunchDate}
                mode={attendanceInspectorMode}
                onModeChange={setAttendanceInspectorMode}
                isBusy={isSubmitting}
                onClose={closeInspector}
                onSaveTimecard={handleSaveTimecard}
              />
            )}
          </SalonSplitInspector>
        </div>
      </MotionConfig>

      <SalonConfirmDialog
        open={Boolean(staffToDelete)}
        title="Remove Stylist From Roster"
        description={
          staffToDelete
            ? `Archive ${staffToDelete.staff.name} (${staffToDelete.staff.role}) from the active schedule and roster? Existing payroll and historical invoices stay intact.`
            : ''
        }
        confirmLabel="Remove Stylist"
        tone="danger"
        isBusy={isDeletingStaff}
        anchorRect={staffToDelete?.anchorRect ?? null}
        onCancel={() => setStaffToDelete(null)}
        onConfirm={handleDeleteStaff}
      />

      <SalonDocumentPreviewModal
        target={docPreviewState?.target ?? null}
        onClose={() => setDocPreviewState(null)}
        onReplaceFile={handleReplacePreviewedDocument}
      />
    </div>
  );
};

export default SalonStaffView;
