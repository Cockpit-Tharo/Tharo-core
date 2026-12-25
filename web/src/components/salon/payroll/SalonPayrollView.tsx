'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { MotionConfig } from 'framer-motion';
import { RoleGuard } from '@/components/auth/RoleGuard';
import { escapeCsvCell } from '@/lib/sanitizeCsv';
import { apiClient } from '@/lib/api';
import {
  buildSalonCacheKey,
  getSalonCached,
  setSalonCached,
} from '../shared/salonDataCache';
import { Tenant } from '@/types';
import {
  SalonPayrollPaymentMode,
  SalonPayrollRecord,
  SalonPayrollStatus,
  SalonPayrollSummary,
  SalonStaff,
} from '@/types/salon';
import { SalonKpiCard, SalonKpiStrip } from '../shared/SalonKpiStrip';
import {
  MicroCapsuleBars,
  MicroGradientRing,
  MicroProportionalTrack,
  MicroStepDots,
} from '@/components/widgets/SalonBentoCharts';
import { SalonSplitInspector } from '../shared/SalonSplitInspector';
import {
  SALON_TABLE_ACTION_GROUP_CLASS,
  SalonInspectorKvRow,
  SalonInspectorOverviewCard,
  SalonViewActionButton,
  getSalonTableIconBtnClass,
} from '../shared/SalonInspectorPrimitives';
import { SalonSegmentedControl } from '../shared/SalonSegmentedControl';
import { SalonPagedForm, SalonPagedFormBlock } from '../shared/SalonPagedForm';
import { SalonSelect } from '../shared/SalonSelect';
import { SalonNoticeToast } from '../shared/SalonConfirmPopover';
import { getPayrollStatusMeta } from '../shared/SalonStatusTheme';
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
  Check,
  ChevronLeft,
  ChevronRight,
  Download,
  LayoutGrid,
  List,
  PanelLeftClose,
  Printer,
  RefreshCw,
  RotateCcw,
  Send,
  Wallet,
  X,
  Eye,
} from 'lucide-react';
import { SalonMobileListContainer, SalonMobileListRow } from '../shared/SalonMobileListRow';
import { SalonDrilldownPayload } from '../shared/salonDrilldown';
import { SalonDrilldownFilterPill } from '../shared/SalonDrilldownFilterPill';

interface SalonPayrollViewProps {
  tenant: Tenant | null;
  isDarkMode: boolean;
  showKpiWidgets?: boolean;
  initialStaffFilter?: { staffId?: string; staffName: string } | null;
  onConsumeInitialStaffFilter?: () => void;
  onNavigateToStaff?: () => void;
  onNavigateToExpenses?: () => void;
  drilldown?: SalonDrilldownPayload<'payroll'> | null;
  onConsumeDrilldown?: () => void;
}

const PAYROLL_LEFT_RAIL_STORAGE_KEY = 'salon_payroll_left_rail_open';

const MONTH_SHORT_LABELS = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
] as const;

function matchesPayrollStaffFilter(
  rec: SalonPayrollRecord,
  staffFilter: { staffId?: string; staffName: string } | null
): boolean {
  if (!staffFilter) return true;
  if (staffFilter.staffId && String(rec.staffId) === String(staffFilter.staffId)) {
    return true;
  }
  return rec.staffName.trim().toLowerCase() === staffFilter.staffName.trim().toLowerCase();
}

function formatPayrollMonthLabel(yyyyMm: string): string {
  if (yyyyMm === 'all') return 'All Months';
  const m = yyyyMm.match(/^(\d{4})-(\d{2})$/);
  if (!m) return yyyyMm;
  const idx = Math.max(0, Math.min(11, Number(m[2]) - 1));
  return `${MONTH_SHORT_LABELS[idx]} ${m[1]}`;
}

function escapeHtml(val?: string | number | null): string {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function getPayrollStatusBadge(status: SalonPayrollStatus): { label: string; cls: string } {
  const meta = getPayrollStatusMeta(status);
  return {
    label: meta.label,
    cls: meta.badgeClass,
  };
}

export const SalonPayrollView: React.FC<SalonPayrollViewProps> = ({
  tenant,
  showKpiWidgets = true,
  initialStaffFilter = null,
  onConsumeInitialStaffFilter,
  drilldown,
  onConsumeDrilldown,
}) => {
  const tenantCacheId = tenant?.id || tenant?.slug;
  const staffCacheKey = buildSalonCacheKey(tenantCacheId, '/api/salon/staff');
  const [activeDrilldownLabel, setActiveDrilldownLabel] = useState<string | null>(null);
  const [{ year: maxYear, monthIndex: maxMonthIndex }] = useState(() => {
    const now = new Date();
    return { year: now.getFullYear(), monthIndex: now.getMonth() };
  });
  const [selectedMonth, setSelectedMonth] = useState<string>(
    () => `${maxYear}-${String(maxMonthIndex + 1).padStart(2, '0')}`
  );
  const [pickerYear, setPickerYear] = useState<number>(() => maxYear);
  const initialPayrollCacheKey = buildSalonCacheKey(tenantCacheId, `/api/salon/payroll?month=${selectedMonth}`);
  const initialPayrollCached = getSalonCached<{ records: SalonPayrollRecord[]; summary: SalonPayrollSummary | null }>(
    initialPayrollCacheKey
  );
  const [records, setRecords] = useState<SalonPayrollRecord[]>(() => initialPayrollCached?.records || []);
  const [staffDirectory, setStaffDirectory] = useState<SalonStaff[]>(
    () => getSalonCached<SalonStaff[]>(staffCacheKey) || []
  );
  const [summary, setSummary] = useState<SalonPayrollSummary | null>(() => initialPayrollCached?.summary || null);
  const [isLoading, setIsLoading] = useState<boolean>(() => !initialPayrollCached);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedStaffFilter, setSelectedStaffFilter] = useState<{
    staffId?: string;
    staffName: string;
  } | null>(() => initialStaffFilter || null);
  const [statusFilter, setStatusFilter] = useState<'all' | SalonPayrollStatus>('all');
  const [employmentFilter, setEmploymentFilter] = useState<'all' | 'Full-Time' | 'Part-Time' | 'Consultant'>('all');
  const [selectedRole, setSelectedRole] = useState<string>('All');
  const [payrollSort, setPayrollSort] = useState<SalonSortState<'name' | 'month' | 'fixed' | 'commission' | 'net' | 'status'>>({
    field: 'name',
    direction: 'asc',
  });
  const [viewMode, setViewMode] = useState<SalonViewMode>('table');
  const [pageState, setPageState] = useState<{ key: string; page: number }>({ key: '', page: 1 });
  const staffFilterKey = selectedStaffFilter ? `${selectedStaffFilter.staffId || ''}:${selectedStaffFilter.staffName}` : 'all';
  const filterKey = `${selectedMonth}|${staffFilterKey}|${statusFilter}|${employmentFilter}|${selectedRole}|${searchQuery}|${payrollSort.field}:${payrollSort.direction}`;
  const currentPage = pageState.key === filterKey ? pageState.page : 1;
  const setCurrentPage = useCallback(
    (next: number) => setPageState({ key: filterKey, page: next }),
    [filterKey]
  );
  const handleResetPayrollFilters = () => {
    setSelectedMonth(`${maxYear}-${String(maxMonthIndex + 1).padStart(2, '0')}`);
    setSelectedStaffFilter(null);
    setStatusFilter('all');
    setEmploymentFilter('all');
    setSelectedRole('All');
    setSearchQuery('');
    setPayrollSort({ field: 'name', direction: 'asc' });
    setActiveDrilldownLabel(null);
  };

  useEffect(() => {
    if (!drilldown) return;
    const timer = window.setTimeout(() => {
      if (drilldown.status) setStatusFilter(drilldown.status);
      if (drilldown.month) setSelectedMonth(drilldown.month);
      if (drilldown.staffId) {
        const matched = staffDirectory.find((s) => s._id === drilldown.staffId);
        setSelectedStaffFilter({ staffId: drilldown.staffId, staffName: matched?.name || 'Stylist' });
      }
      setActiveDrilldownLabel(drilldown.label || null);
      onConsumeDrilldown?.();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [drilldown, staffDirectory, onConsumeDrilldown]);

  const [openSections, setOpenSections] = useState({
    period: true,
    staff: Boolean(initialStaffFilter),
    status: false,
    empType: false,
    role: false,
    sort: true,
  });

  useEffect(() => {
    if (!initialStaffFilter) return;
    onConsumeInitialStaffFilter?.();
  }, [initialStaffFilter, onConsumeInitialStaffFilter]);

  // Right Inspector State
  const [selectedRecord, setSelectedRecord] = useState<SalonPayrollRecord | null>(null);
  const [inspectorTab, setInspectorTab] = useState<'payslip' | 'disburse'>('payslip');
  const [attributedPageState, setAttributedPageState] = useState<{ recordId: string; page: number }>({
    recordId: '',
    page: 1,
  });
  const [disburseError, setDisburseError] = useState<string | null>(null);
  const [adjustForm, setAdjustForm] = useState({
    bonus: 0,
    advanceDeduction: 0,
    overtimePay: 0,
    tdsRate: 0,
    paymentMode: 'NEFT/IMPS' as SalonPayrollPaymentMode,
    transactionRef: '',
    notes: '',
  });
  const [isBusy, setIsBusy] = useState<boolean>(false);
  const [notice, setNotice] = useState<{ id?: string; message: string; tone?: 'success' | 'error' } | null>(null);

  const showNotice = useCallback((message: string, tone: 'success' | 'error' = 'success') => {
    setNotice({ id: `${Date.now()}`, message, tone });
  }, []);

  const syncAdjustFromRecord = useCallback((rec: SalonPayrollRecord) => {
    setAdjustForm({
      bonus: Number(rec.bonus || 0),
      advanceDeduction: Number(rec.advanceDeduction || 0),
      overtimePay: Number(rec.overtimePay || 0),
      tdsRate: Number(rec.tdsRate || 0),
      paymentMode: (rec.paymentMode as SalonPayrollPaymentMode) || 'NEFT/IMPS',
      transactionRef: rec.transactionRef || '',
      notes: (rec.notes || '').replace(/\[(ot_override|tds_override)\]\s*/g, '').trim(),
    });
  }, []);

  const fetchPayroll = useCallback(
    async (monthStr: string, showSpinner = true) => {
      const monthCacheKey = buildSalonCacheKey(tenantCacheId, `/api/salon/payroll?month=${monthStr}`);
      if (showSpinner && !getSalonCached(monthCacheKey)) setIsLoading(true);
      try {
        const res = await apiClient<{
          success: boolean;
          month: string;
          summary: SalonPayrollSummary;
          records: SalonPayrollRecord[];
        }>(`/api/salon/payroll?month=${encodeURIComponent(monthStr)}`);
        if (res?.success) {
          const nextRecords = res.records || [];
          const nextSummary = res.summary || null;
          setSalonCached(monthCacheKey, { records: nextRecords, summary: nextSummary });
          setRecords(nextRecords);
          setSummary(nextSummary);
          setSelectedRecord((prev) => {
            if (!prev) return null;
            const refreshed = nextRecords.find((r) => r._id === prev._id) || null;
            if (refreshed) syncAdjustFromRecord(refreshed);
            return refreshed;
          });
        }
      } catch (err) {
        console.error('Failed to fetch salon payroll:', err);
      } finally {
        setIsLoading(false);
      }
    },
    [syncAdjustFromRecord, tenantCacheId]
  );

  useEffect(() => {
    let active = true;
    apiClient<{ success: boolean; staff?: SalonStaff[] }>('/api/salon/staff')
      .then((res) => {
        if (!active || !res?.staff) return;
        setSalonCached(staffCacheKey, res.staff);
        setStaffDirectory(res.staff);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [staffCacheKey]);

  useEffect(() => {
    let active = true;
    const monthCacheKey = buildSalonCacheKey(tenantCacheId, `/api/salon/payroll?month=${selectedMonth}`);
    apiClient<{
      success: boolean;
      month: string;
      summary: SalonPayrollSummary;
      records: SalonPayrollRecord[];
    }>(`/api/salon/payroll?month=${encodeURIComponent(selectedMonth)}`)
      .then((res) => {
        if (!active || !res?.success) return;
        const nextRecords = res.records || [];
        const nextSummary = res.summary || null;
        setSalonCached(monthCacheKey, { records: nextRecords, summary: nextSummary });
        setRecords(nextRecords);
        setSummary(nextSummary);
        setSelectedRecord((prev) => {
          if (!prev) return null;
          const refreshed = nextRecords.find((r) => r._id === prev._id) || null;
          if (refreshed) syncAdjustFromRecord(refreshed);
          return refreshed;
        });
      })
      .catch((err) => {
        console.error('Failed to fetch salon payroll:', err);
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [selectedMonth, syncAdjustFromRecord, tenantCacheId]);

  useEffect(() => {
    const onRefresh = () => {
      void fetchPayroll(selectedMonth, false);
    };
    window.addEventListener('salon-data-updated', onRefresh);
    window.addEventListener('salon-staff-updated', onRefresh);
    return () => {
      window.removeEventListener('salon-data-updated', onRefresh);
      window.removeEventListener('salon-staff-updated', onRefresh);
    };
  }, [fetchPayroll, selectedMonth]);

  const handleOpenInspector = (rec: SalonPayrollRecord) => {
    if (selectedRecord?._id === rec._id) {
      setSelectedRecord(null);
      return;
    }
    setSelectedRecord(rec);
    setInspectorTab('payslip');
    setDisburseError(null);
    syncAdjustFromRecord(rec);
  };

  const handleSaveAdjustments = useCallback(
    async (nextStatus?: 'draft' | 'approved') => {
      if (!selectedRecord) return;
      setIsBusy(true);
      setDisburseError(null);
      try {
        const res = await apiClient<{ success: boolean; record?: SalonPayrollRecord }>(
          `/api/salon/payroll/${selectedRecord._id}`,
          {
            method: 'PUT',
            body: JSON.stringify({
              bonus: Number(adjustForm.bonus || 0),
              advanceDeduction: Number(adjustForm.advanceDeduction || 0),
              overtimePay: Number(adjustForm.overtimePay || 0),
              tdsRate: Number(adjustForm.tdsRate || 0),
              paymentMode: adjustForm.paymentMode,
              notes: adjustForm.notes,
              ...(nextStatus ? { status: nextStatus } : {}),
            }),
          }
        );
        if (res?.success) {
          showNotice(`Updated payroll adjustments for ${selectedRecord.staffName}`);
          await fetchPayroll(selectedMonth);
          window.dispatchEvent(new CustomEvent('salon-data-updated'));
        }
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : 'Failed to update payroll adjustments';
        setDisburseError(msg);
        showNotice(msg, 'error');
      } finally {
        setIsBusy(false);
      }
    },
    [selectedRecord, adjustForm, fetchPayroll, selectedMonth, showNotice]
  );

  const handleDisbursePayout = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedRecord) return;
    setIsBusy(true);
    setDisburseError(null);
    try {
      const res = await apiClient<{
        success: boolean;
        record?: SalonPayrollRecord;
        expense?: { expenseId?: string };
      }>(`/api/salon/payroll/${selectedRecord._id}/pay`, {
        method: 'POST',
        body: JSON.stringify({
          ...(selectedRecord.status !== 'paid'
            ? {
                bonus: Number(adjustForm.bonus || 0),
                advanceDeduction: Number(adjustForm.advanceDeduction || 0),
                overtimePay: Number(adjustForm.overtimePay || 0),
                tdsRate: Number(adjustForm.tdsRate || 0),
              }
            : {}),
          paymentMode: adjustForm.paymentMode,
          transactionRef: adjustForm.transactionRef.trim(),
          notes: adjustForm.notes.trim(),
        }),
      });
      if (res?.success) {
        const paidNet = res.record?.netPayable ?? selectedRecord.netPayable;
        showNotice(
          `Disbursed ₹${paidNet.toLocaleString('en-IN')} to ${selectedRecord.staffName} & logged Expense`
        );
        await fetchPayroll(selectedMonth);
        window.dispatchEvent(new CustomEvent('salon-data-updated'));
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to disburse payroll';
      setDisburseError(msg);
      showNotice(msg, 'error');
    } finally {
      setIsBusy(false);
    }
  };

  const handleApproveAllDrafts = async () => {
    setIsBusy(true);
    try {
      const res = await apiClient<{ success: boolean; modifiedCount: number }>(
        '/api/salon/payroll/approve-all',
        {
          method: 'POST',
          body: JSON.stringify({
            month: selectedMonth,
            ...(selectedStaffFilter?.staffId ? { staffId: selectedStaffFilter.staffId } : {}),
          }),
        }
      );
      if (res?.success) {
        showNotice(`Approved ${res.modifiedCount} draft payslips for ${formatPayrollMonthLabel(selectedMonth)}`);
        await fetchPayroll(selectedMonth);
        window.dispatchEvent(new CustomEvent('salon-data-updated'));
      }
    } catch (err: unknown) {
      showNotice(err instanceof Error ? err.message : 'Batch approval failed', 'error');
    } finally {
      setIsBusy(false);
    }
  };

  const handlePrintPayslip = (rec: SalonPayrollRecord) => {
    const win = window.open('', '_blank', 'width=780,height=900');
    if (!win) {
      showNotice('Allow popups to print or save payslip PDF', 'error');
      return;
    }
    const orgName = escapeHtml(tenant?.name || 'Aura Luxury Salon & Spa LLP');
    const staffNameHtml = escapeHtml(rec.staffName);
    const empCodeHtml = escapeHtml(rec.employeeCode || 'Staff');
    const roleHtml = escapeHtml(rec.role);
    const panHtml = escapeHtml(rec.panNumber || 'N/A');
    const refHtml = rec.transactionRef ? ` · Ref: ${escapeHtml(rec.transactionRef)}` : '';
    const basicPct = rec.salaryBase > 0 ? Math.round((rec.basicWage / rec.salaryBase) * 100) : 0;
    const epfPctLabel =
      rec.epfEmployee > 0 && rec.basicWage > 0
        ? `${Math.round((rec.epfEmployee / Math.max(Math.min(rec.basicWage, 15000), 1)) * 1000) / 10}%`
        : 'Exempt';
    const esicPctLabel =
      rec.esicEmployee > 0 && rec.salaryBase > 0
        ? `${Math.round((rec.esicEmployee / rec.salaryBase) * 10000) / 100}%`
        : 'Exempt';
    win.document.write(`
      <!doctype html>
      <html>
      <head>
        <title>Payslip - ${staffNameHtml} (${escapeHtml(rec.month)})</title>
        <style>
          body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; color: #0f172a; padding: 32px; max-width: 720px; margin: auto; }
          .head { display: flex; justify-content: space-between; border-bottom: 2px solid #0f766e; padding-bottom: 12px; margin-bottom: 18px; }
          h1 { margin: 0; font-size: 18px; }
          .sub { font-size: 12px; color: #475569; margin-top: 4px; }
          table { width: 100%; border-collapse: collapse; margin-top: 14px; font-size: 12.5px; }
          th, td { border: 1px solid #e2e8f0; padding: 8px 10px; text-align: left; }
          th { background: #f8fafc; font-weight: 600; }
          .num { text-align: right; font-variant-numeric: tabular-nums; }
          .net { background: #f0fdfa; font-size: 15px; font-weight: 700; color: #0f766e; }
        </style>
      </head>
      <body>
        <div class="head">
          <div>
            <h1>${orgName}</h1>
            <div class="sub">Statutory Salary &amp; Commission Slip — ${escapeHtml(formatPayrollMonthLabel(rec.month))}</div>
          </div>
          <div style="text-align:right;font-size:12px;">
            <div><strong>${staffNameHtml}</strong> (${empCodeHtml})</div>
            <div class="sub">${roleHtml} · PAN: ${panHtml}</div>
          </div>
        </div>
        <table>
          <tr><th>Attendance</th><th>Present: ${rec.presentDays + rec.lateDays}d</th><th>Paid Leave: ${rec.paidLeaveDays}d</th><th>LOP Days: ${rec.lopDays}d · OT: ${rec.overtimeHours}h</th></tr>
        </table>
        <table>
          <thead><tr><th>Earnings</th><th class="num">Amount (₹)</th><th>Deductions</th><th class="num">Amount (₹)</th></tr></thead>
          <tbody>
            <tr><td>Basic Wage (${basicPct}% Rule)</td><td class="num">${rec.basicWage.toLocaleString('en-IN')}</td><td>Professional Tax (PT)</td><td class="num">${rec.professionalTax.toLocaleString('en-IN')}</td></tr>
            <tr><td>HRA Allowance</td><td class="num">${rec.hraAllowance.toLocaleString('en-IN')}</td><td>Employee EPF (${epfPctLabel})</td><td class="num">${rec.epfEmployee.toLocaleString('en-IN')}</td></tr>
            <tr><td>Special &amp; Other Allowances</td><td class="num">${rec.otherAllowance.toLocaleString('en-IN')}</td><td>Employee ESIC (${esicPctLabel})</td><td class="num">${rec.esicEmployee.toLocaleString('en-IN')}</td></tr>
            <tr><td>Service Commission (${rec.serviceCommissionRate}%)</td><td class="num">${rec.serviceCommissionEarned.toLocaleString('en-IN')}</td><td>TDS (${rec.tdsRate}%)</td><td class="num">${rec.tdsAmount.toLocaleString('en-IN')}</td></tr>
            <tr><td>Retail Product Comm (${rec.productCommissionRate > 0 ? `${rec.productCommissionRate}%` : 'Inventory Fixed'})</td><td class="num">${rec.productCommissionEarned.toLocaleString('en-IN')}</td><td>LOP Deduction (${rec.lopDays}d)</td><td class="num">${rec.lopDeduction.toLocaleString('en-IN')}</td></tr>
            <tr><td>Overtime &amp; Bonus</td><td class="num">${(rec.overtimePay + rec.bonus).toLocaleString('en-IN')}</td><td>Advance Recovery</td><td class="num">${rec.advanceDeduction.toLocaleString('en-IN')}</td></tr>
            <tr><th>Gross Earnings</th><th class="num">₹${rec.grossEarnings.toLocaleString('en-IN')}</th><th>Total Deductions</th><th class="num">₹${rec.totalDeductions.toLocaleString('en-IN')}</th></tr>
            <tr class="net"><td colspan="3">Net Take-Home Payable (${escapeHtml(rec.paymentMode)}${refHtml})</td><td class="num">₹${rec.netPayable.toLocaleString('en-IN')}</td></tr>
          </tbody>
        </table>
      </body>
      </html>
    `);
    win.document.close();
    let printed = false;
    const triggerPrint = () => {
      if (printed || win.closed) return;
      printed = true;
      win.focus();
      win.print();
    };
    const waitForPrintAssets = async () => {
      try {
        const links = Array.from(
          win.document.querySelectorAll('link[rel="stylesheet"]')
        ) as HTMLLinkElement[];
        await Promise.all(
          links.map((link) => {
            if (link.sheet) return Promise.resolve();
            return new Promise<void>((resolve) => {
              link.addEventListener('load', () => resolve(), { once: true });
              link.addEventListener('error', () => resolve(), { once: true });
              window.setTimeout(resolve, 500);
            });
          })
        );
        const fontsReady = (win.document as Document & { fonts?: { ready: Promise<unknown> } }).fonts?.ready;
        if (fontsReady) {
          await Promise.race([
            fontsReady,
            new Promise<void>((resolve) => window.setTimeout(resolve, 500)),
          ]);
        }
      } catch {
        // Proceed cleanly to print
      }
      win.requestAnimationFrame(() => {
        win.requestAnimationFrame(triggerPrint);
      });
    };
    if (win.document.readyState === 'complete') {
      void waitForPrintAssets();
    } else {
      win.addEventListener('load', () => void waitForPrintAssets(), { once: true });
      window.setTimeout(() => void waitForPrintAssets(), 250);
    }
  };

  const staffOptions = useMemo(() => {
    const byKey = new Map<
      string,
      { staffId?: string; staffName: string; role?: string; count: number }
    >();
    staffDirectory.forEach((st) => {
      const key = st.name.trim().toLowerCase();
      if (!key) return;
      byKey.set(key, {
        staffId: st._id,
        staffName: st.name.trim(),
        role: st.role,
        count: 0,
      });
    });
    records.forEach((rec) => {
      const key = rec.staffName.trim().toLowerCase();
      if (!key) return;
      const existing = byKey.get(key);
      if (existing) {
        existing.count += 1;
        if (!existing.staffId && rec.staffId) existing.staffId = rec.staffId;
        if (!existing.role && rec.role) existing.role = rec.role;
      } else {
        byKey.set(key, {
          staffId: rec.staffId,
          staffName: rec.staffName.trim(),
          role: rec.role,
          count: 1,
        });
      }
    });
    return Array.from(byKey.values()).sort((a, b) =>
      a.staffName.localeCompare(b.staffName)
    );
  }, [staffDirectory, records]);

  const staffScopedRecords = useMemo(
    () => (selectedStaffFilter ? records.filter((rec) => matchesPayrollStaffFilter(rec, selectedStaffFilter)) : records),
    [records, selectedStaffFilter]
  );

  const roleCounts = useMemo(() => {
    const map: Record<string, number> = { All: staffScopedRecords.length };
    staffScopedRecords.forEach((r) => {
      map[r.role] = (map[r.role] || 0) + 1;
    });
    return map;
  }, [staffScopedRecords]);

  const filteredRecords = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = records.filter((r) => {
      if (selectedStaffFilter && !matchesPayrollStaffFilter(r, selectedStaffFilter)) return false;
      if (statusFilter !== 'all' && r.status !== statusFilter) return false;
      if (employmentFilter !== 'all' && (r.employmentType || 'Full-Time') !== employmentFilter) return false;
      if (selectedRole !== 'All' && r.role !== selectedRole) return false;
      if (!q) return true;
      return (
        r.staffName.toLowerCase().includes(q) ||
        r.role.toLowerCase().includes(q) ||
        (r.employeeCode || '').toLowerCase().includes(q) ||
        (r.panNumber || '').toLowerCase().includes(q) ||
        (r.bankDetails?.bankName || '').toLowerCase().includes(q) ||
        (r.bankDetails?.upiId || '').toLowerCase().includes(q) ||
        (r.month || '').toLowerCase().includes(q)
      );
    });
    const dir = payrollSort.direction === 'asc' ? 1 : -1;
    return [...list].sort((a, b) => {
      if (payrollSort.field === 'month') {
        const cmp = (a.month || '').localeCompare(b.month || '') * dir;
        if (cmp !== 0) return cmp;
        return (a.staffName || '').localeCompare(b.staffName || '');
      }
      if (payrollSort.field === 'fixed') {
        const aFixed = Number(a.salaryBase || 0);
        const bFixed = Number(b.salaryBase || 0);
        return (aFixed - bFixed) * dir;
      }
      if (payrollSort.field === 'commission') {
        const aComm = Number(a.serviceCommissionEarned || 0) + Number(a.productCommissionEarned || 0);
        const bComm = Number(b.serviceCommissionEarned || 0) + Number(b.productCommissionEarned || 0);
        return (aComm - bComm) * dir;
      }
      if (payrollSort.field === 'net') {
        return (Number(a.netPayable || 0) - Number(b.netPayable || 0)) * dir;
      }
      if (payrollSort.field === 'status') {
        return (a.status || '').localeCompare(b.status || '') * dir;
      }
      const nameCmp = (a.staffName || '').localeCompare(b.staffName || '') * dir;
      if (nameCmp !== 0) return nameCmp;
      return (b.month || '').localeCompare(a.month || '');
    });
  }, [records, selectedStaffFilter, statusFilter, employmentFilter, selectedRole, searchQuery, payrollSort]);

  const activeFilterCount =
    (selectedMonth === 'all' ? 1 : 0) +
    (selectedStaffFilter ? 1 : 0) +
    (statusFilter !== 'all' ? 1 : 0) +
    (employmentFilter !== 'all' ? 1 : 0) +
    (selectedRole !== 'All' ? 1 : 0) +
    (payrollSort.field !== 'name' || payrollSort.direction !== 'asc' ? 1 : 0);

  const handleExportCsv = () => {
    if (filteredRecords.length === 0) {
      showNotice(`No payroll rows for ${formatPayrollMonthLabel(selectedMonth)}`);
      return;
    }
    const headers = [
      'Month', 'Emp Code', 'Staff Name', 'Role', 'PAN', 'Bank', 'Account', 'IFSC',
      'Present Days', 'Paid Leave', 'LOP Days', 'OT Hours',
      'Basic Wage', 'HRA', 'Other Allow', 'Overtime Pay', 'Bonus',
      'Service Sales', 'Service Comm', 'Retail Sales', 'Retail Comm',
      'PT', 'EPF (Emp)', 'ESIC (Emp)', 'TDS', 'LOP Ded', 'Advance Ded',
      'Net Payable', 'Status', 'Payment Mode', 'UTR / Ref',
    ];
    const rows = filteredRecords.map((r) =>
      [
        r.month,
        r.employeeCode || '',
        r.staffName,
        r.role,
        r.panNumber || '',
        r.bankDetails?.bankName || '',
        r.bankDetails?.accountNumber || '',
        r.bankDetails?.ifscCode || '',
        r.presentDays + r.lateDays,
        r.paidLeaveDays,
        r.lopDays,
        r.overtimeHours,
        r.basicWage,
        r.hraAllowance,
        r.otherAllowance,
        r.overtimePay,
        r.bonus,
        r.serviceRevenue,
        r.serviceCommissionEarned,
        r.productRevenue,
        r.productCommissionEarned,
        r.professionalTax,
        r.epfEmployee,
        r.esicEmployee,
        r.tdsAmount,
        r.lopDeduction,
        r.advanceDeduction,
        r.netPayable,
        r.status,
        r.paymentMode,
        r.transactionRef || '',
      ].map(escapeCsvCell)
    );
    const csv = [headers.map(escapeCsvCell).join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `salon_indian_payroll_${selectedMonth}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    showNotice(`Exported Indian payroll register (${filteredRecords.length} slips)`);
  };

  const effectiveSummary = useMemo<SalonPayrollSummary | null>(() => {
    if (!selectedStaffFilter && summary && selectedMonth !== 'all') {
      return summary;
    }
    const baseList = staffScopedRecords;
    return {
      month: selectedMonth,
      totalStaff: baseList.length,
      paidCount: baseList.filter((r) => r.status === 'paid').length,
      approvedCount: baseList.filter((r) => r.status === 'approved').length,
      draftCount: baseList.filter((r) => r.status === 'draft').length,
      totalFixedBase: baseList.reduce((s, r) => s + Number(r.salaryBase || 0), 0),
      totalBasicWage: baseList.reduce((s, r) => s + Number(r.basicWage || 0), 0),
      totalServiceCommission: baseList.reduce((s, r) => s + Number(r.serviceCommissionEarned || 0), 0),
      totalProductCommission: baseList.reduce((s, r) => s + Number(r.productCommissionEarned || 0), 0),
      totalCommissionsPayable: baseList.reduce(
        (s, r) => s + Number(r.serviceCommissionEarned || 0) + Number(r.productCommissionEarned || 0),
        0
      ),
      totalDeductions: baseList.reduce((s, r) => s + Number(r.totalDeductions || 0), 0),
      totalNetPayoutPool: baseList.reduce((s, r) => s + Number(r.netPayable || 0), 0),
      totalGrossSales: baseList.reduce(
        (s, r) => s + Number(r.serviceRevenue || 0) + Number(r.productRevenue || 0),
        0
      ),
    };
  }, [selectedStaffFilter, summary, selectedMonth, staffScopedRecords]);

  const isRightInspectorOpen = selectedRecord !== null;
  const [highlightedPayrollId, triggerPayrollPulse] = useSalonAtlasReturnPulse();
  const payrollCanvasRef = useRef<HTMLDivElement>(null);
  const filterController = useSalonFilterController(
    PAYROLL_LEFT_RAIL_STORAGE_KEY,
    false,
    isRightInspectorOpen
  );
  useSalonGridZoomGesture({
    containerRef: payrollCanvasRef,
    isGrid: viewMode === 'grid',
    isAtlas: viewMode === 'atlas',
    onZoomOut: () => setViewMode('atlas'),
    onZoomIn: () => setViewMode('grid'),
  });

  const dynamicPageSize = useSalonDynamicPageSize({
    layoutKey: `payroll-${viewMode}`,
    viewMode,
    isFilterRailDocked: filterController.isInlineDocked,
    isRightInspectorOpen: filterController.isRightDocked,
    rightInspectorSize: 'wide',
    hasKpiRow: showKpiWidgets,
    tableRowHeight: 62,
    gridCardHeight: 215,
    mobileCardHeight: 112,
    maxGridCols: 4,
    rowFillTolerance: 0.75,
    tableFillTolerance: 0.85,
    deterministicTransition: true,
    containerRef: payrollCanvasRef,
    gridBreakpoints: SALON_STANDARD_GRID_BREAKPOINTS,
  });

  const liveAdjustPreview = useMemo(() => {
    if (!selectedRecord) return null;
    const gross = Math.round(
      Number(selectedRecord.salaryBase || 0) +
        Number(adjustForm.overtimePay || 0) +
        Number(adjustForm.bonus || 0) +
        Number(selectedRecord.serviceCommissionEarned || 0) +
        Number(selectedRecord.productCommissionEarned || 0)
    );
    const tdsAmount = Math.round((gross * Number(adjustForm.tdsRate || 0)) / 100);
    const deductions = Math.round(
      Number(selectedRecord.professionalTax || 0) +
        Number(selectedRecord.epfEmployee || 0) +
        Number(selectedRecord.esicEmployee || 0) +
        tdsAmount +
        Number(selectedRecord.lopDeduction || 0) +
        Number(adjustForm.advanceDeduction || 0)
    );
    return {
      gross,
      tdsAmount,
      deductions,
      netPayable: Math.max(0, gross - deductions),
    };
  }, [selectedRecord, adjustForm.overtimePay, adjustForm.bonus, adjustForm.tdsRate, adjustForm.advanceDeduction]);

  const attributedLines = useMemo(
    () => selectedRecord?.attributedItems || [],
    [selectedRecord]
  );
  const ATTRIBUTED_PAGE_SIZE = 25;
  const attributedTotalCount = selectedRecord?.attributedItemsTotalCount || attributedLines.length;
  const totalAttributedPages = Math.max(1, Math.ceil(attributedLines.length / ATTRIBUTED_PAGE_SIZE));
  const rawAttributedPage =
    selectedRecord && attributedPageState.recordId === selectedRecord._id
      ? attributedPageState.page
      : 1;
  const safeAttributedPage = Math.min(Math.max(1, rawAttributedPage), totalAttributedPages);
  const pagedAttributedLines = useMemo(() => {
    const start = (safeAttributedPage - 1) * ATTRIBUTED_PAGE_SIZE;
    return attributedLines.slice(start, start + ATTRIBUTED_PAGE_SIZE);
  }, [attributedLines, safeAttributedPage]);

  const disburseFormBlocks = useMemo<SalonPagedFormBlock[]>(() => {
    if (!selectedRecord) return [];
    const isLockedPaid = selectedRecord.status === 'paid';
    return [
      {
        id: 'bonus-advance',
        content: (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
              <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                Bonus / Incentive (₹)
              </label>
              <input
                type="number"
                min="0"
                disabled={isLockedPaid}
                value={adjustForm.bonus}
                onChange={(e) => setAdjustForm((p) => ({ ...p, bonus: Number(e.target.value) }))}
                className="w-full min-h-[44px] sm:min-h-[34px] px-3 rounded-xl text-base sm:text-xs bg-white/82 focus:bg-white dark:bg-white/[0.06] border border-slate-200/85 dark:border-white/10 tabular-nums text-slate-900 dark:text-white disabled:opacity-60"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                Advance Recovery (₹)
              </label>
              <input
                type="number"
                min="0"
                disabled={isLockedPaid}
                value={adjustForm.advanceDeduction}
                onChange={(e) => setAdjustForm((p) => ({ ...p, advanceDeduction: Number(e.target.value) }))}
                className="w-full min-h-[44px] sm:min-h-[34px] px-3 rounded-xl text-base sm:text-xs bg-white/82 focus:bg-white dark:bg-white/[0.06] border border-slate-200/85 dark:border-white/10 tabular-nums text-slate-900 dark:text-white disabled:opacity-60"
              />
            </div>
          </div>
        ),
      },
      {
        id: 'ot-tds',
        content: (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
              <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                2x Overtime Pay (₹)
              </label>
              <input
                type="number"
                min="0"
                disabled={isLockedPaid}
                value={adjustForm.overtimePay}
                onChange={(e) => setAdjustForm((p) => ({ ...p, overtimePay: Number(e.target.value) }))}
                className="w-full min-h-[44px] sm:min-h-[34px] px-3 rounded-xl text-base sm:text-xs bg-white/82 focus:bg-white dark:bg-white/[0.06] border border-slate-200/85 dark:border-white/10 tabular-nums text-slate-900 dark:text-white disabled:opacity-60"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                TDS Deduction (%)
              </label>
              <input
                type="number"
                min="0"
                max="30"
                disabled={isLockedPaid}
                value={adjustForm.tdsRate}
                onChange={(e) => setAdjustForm((p) => ({ ...p, tdsRate: Number(e.target.value) }))}
                className="w-full min-h-[44px] sm:min-h-[34px] px-3 rounded-xl text-base sm:text-xs bg-white/82 focus:bg-white dark:bg-white/[0.06] border border-slate-200/85 dark:border-white/10 tabular-nums text-slate-900 dark:text-white disabled:opacity-60"
              />
            </div>
          </div>
        ),
      },
      {
        id: 'preview-net',
        content: (
          <div className="space-y-2">
            {liveAdjustPreview && (
              <div className="p-2.5 rounded-xl bg-white/75 dark:bg-white/[0.05] border border-slate-200/85 dark:border-white/10 flex items-center justify-between gap-2 text-[11px] tabular-nums">
                <div>
                  <span className="text-slate-500 dark:text-slate-400 block text-[10.5px]">
                    Gross ₹{liveAdjustPreview.gross.toLocaleString('en-IN')} · Ded -₹{liveAdjustPreview.deductions.toLocaleString('en-IN')}
                  </span>
                  <span className="font-semibold text-slate-800 dark:text-slate-200">
                    Preview Net Payable
                  </span>
                </div>
                <span className="text-sm font-bold text-teal-700 dark:text-teal-300">
                  ₹{liveAdjustPreview.netPayable.toLocaleString('en-IN')}
                </span>
              </div>
            )}
            {!isLockedPaid && (
              <RoleGuard allowed={['TENANT_ADMIN', 'SUPER_ADMIN']}>
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => void handleSaveAdjustments('approved')}
                  className="w-full min-h-[44px] sm:min-h-[34px] rounded-xl bg-white/85 hover:bg-white dark:bg-white/[0.08] border border-slate-200/85 dark:border-white/10 text-xs font-semibold text-slate-800 dark:text-slate-200 transition cursor-pointer disabled:opacity-60"
                >
                  Save Adjustments &amp; Approve
                </button>
              </RoleGuard>
            )}
          </div>
        ),
      },
      {
        id: 'payment-mode-utr',
        content: (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
              <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                Payment Mode
              </label>
              <SalonSelect
                value={adjustForm.paymentMode}
                onChange={(e) =>
                  setAdjustForm((p) => ({
                    ...p,
                    paymentMode: e.target.value as SalonPayrollPaymentMode,
                  }))
                }
                className="w-full min-h-[44px] sm:min-h-[34px] px-2.5 rounded-xl text-base sm:text-xs bg-white/82 focus:bg-white dark:bg-white/[0.06] border border-slate-200/85 dark:border-white/10 text-slate-900 dark:text-white cursor-pointer"
              >
                <option value="NEFT/IMPS">NEFT / IMPS</option>
                <option value="UPI">UPI Transfer</option>
                <option value="Cash">Cash Voucher</option>
                <option value="Cheque">Cheque</option>
              </SalonSelect>
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                UTR / Reference ID
              </label>
              <input
                type="text"
                placeholder="UTR / Bank Ref"
                value={adjustForm.transactionRef}
                onChange={(e) =>
                  setAdjustForm((p) => ({ ...p, transactionRef: e.target.value }))
                }
                className="w-full min-h-[44px] sm:min-h-[34px] px-3 rounded-xl text-base sm:text-xs bg-white/82 focus:bg-white dark:bg-white/[0.06] border border-slate-200/85 dark:border-white/10 tabular-nums text-slate-900 dark:text-white"
              />
            </div>
          </div>
        ),
      },
      {
        id: 'disburse-notes',
        content: (
          <div>
            <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
              Disbursement Note
            </label>
            <textarea
              rows={2}
              placeholder="Settlement remarks for expense ledger"
              value={adjustForm.notes}
              onChange={(e) => setAdjustForm((p) => ({ ...p, notes: e.target.value }))}
              className="w-full px-3 py-2 rounded-xl text-base sm:text-xs bg-white/82 focus:bg-white dark:bg-white/[0.06] border border-slate-200/85 dark:border-white/10 text-slate-900 dark:text-white resize-none"
            />
          </div>
        ),
      },
    ];
  }, [selectedRecord, adjustForm, liveAdjustPreview, isBusy, handleSaveAdjustments]);

  useSalonAnchorPage({
    items: filteredRecords,
    getItemId: (rec) => rec._id,
    activeId: isRightInspectorOpen && selectedRecord ? selectedRecord._id : null,
    pageSize: dynamicPageSize,
    currentPage,
    onPageChange: setCurrentPage,
    isActive: viewMode === 'table' || viewMode === 'grid',
  });

  useSalonScrollSelectedIntoView(
    payrollCanvasRef,
    isRightInspectorOpen && selectedRecord ? selectedRecord._id : null,
    viewMode === 'grid'
  );

  const { pagedItems, safePage: safePayrollPage } = useMemo(
    () => paginateSalonItems(filteredRecords, currentPage, dynamicPageSize),
    [filteredRecords, currentPage, dynamicPageSize]
  );

  const handleCloseDrawer = () => {
    if (filterController.mode === 'docked') filterController.toggleFilters();
    else filterController.closeOverlay();
  };

  const payrollPulse = useMemo(() => {
    let unpaidAmount = 0;
    let totalOvertimePay = 0;
    let totalBonus = 0;
    let totalLopAndAdvance = 0;
    let employerBurden = 0;
    staffScopedRecords.forEach((r) => {
      if (r.status !== 'paid') unpaidAmount += Number(r.netPayable || 0);
      totalOvertimePay += Number(r.overtimePay || 0);
      totalBonus += Number(r.bonus || 0);
      totalLopAndAdvance += Number(r.lopDeduction || 0) + Number(r.advanceDeduction || 0);
      employerBurden += Number(r.epfEmployer || 0) + Number(r.esicEmployer || 0);
    });
    const totalStaff = Math.max(effectiveSummary?.totalStaff ?? staffScopedRecords.length, 1);
    const paidPct = Math.round(((effectiveSummary?.paidCount ?? 0) / totalStaff) * 100);
    const approvedPct = Math.round(((effectiveSummary?.approvedCount ?? 0) / totalStaff) * 100);
    const draftPct = Math.max(0, 100 - paidPct - approvedPct);
    const commRatioPct =
      (effectiveSummary?.totalGrossSales ?? 0) > 0
        ? Math.min(100, Math.round(((effectiveSummary?.totalCommissionsPayable ?? 0) / (effectiveSummary?.totalGrossSales || 1)) * 100))
        : 0;
    return {
      unpaidAmount,
      totalOvertimePay,
      totalBonus,
      totalLopAndAdvance,
      employerBurden,
      paidPct,
      approvedPct,
      draftPct,
      commRatioPct,
    };
  }, [staffScopedRecords, effectiveSummary]);

  return (
    <div className="space-y-3 lg:space-y-0 lg:flex-1 lg:h-full lg:min-h-0 lg:flex lg:flex-col lg:overflow-y-clip lg:overflow-x-visible @container">
      <SalonNoticeToast notice={notice} onDismiss={() => setNotice(null)} />

      {/* 4 Indian Payroll & Statutory Bento KPI Cards */}
      <SalonKpiStrip visible={showKpiWidgets}>
        <SalonKpiCard
          label={`Net Pool (${
            selectedStaffFilter
              ? `${selectedStaffFilter.staffName} · ${formatPayrollMonthLabel(selectedMonth)}`
              : formatPayrollMonthLabel(selectedMonth)
          })`}
          value={`₹${(effectiveSummary?.totalNetPayoutPool ?? 0).toLocaleString('en-IN')}`}
          tone={payrollPulse.unpaidAmount > 0 ? 'amber' : 'teal'}
          badge={
            payrollPulse.unpaidAmount > 0
              ? `₹${payrollPulse.unpaidAmount.toLocaleString('en-IN')} due`
              : '100% settled'
          }
          subtext={`${effectiveSummary?.paidCount ?? 0} paid · ${effectiveSummary?.approvedCount ?? 0} approved · ${effectiveSummary?.draftCount ?? 0} draft`}
          tooltip={`Net payout pool: ₹${(effectiveSummary?.totalNetPayoutPool ?? 0).toLocaleString('en-IN')} · Unpaid balance: ₹${payrollPulse.unpaidAmount.toLocaleString('en-IN')} · Settled: ${effectiveSummary?.paidCount ?? 0}/${effectiveSummary?.totalStaff ?? 0}`}
          bottomVisual={
            <MicroProportionalTrack
              segments={[
                { pct: payrollPulse.paidPct, tone: 'teal', label: 'Paid' },
                { pct: payrollPulse.approvedPct, tone: 'blue', label: 'Approved' },
                { pct: payrollPulse.draftPct, tone: 'amber', label: 'Draft' },
              ]}
            />
          }
          onClick={() => setStatusFilter('all')}
          isActive={statusFilter === 'all'}
        />
        <SalonKpiCard
          label="Commission Efficiency"
          value={`₹${(effectiveSummary?.totalCommissionsPayable ?? 0).toLocaleString('en-IN')}`}
          tone="teal"
          badge={`₹${(effectiveSummary?.totalGrossSales ?? 0).toLocaleString('en-IN')} sales`}
          subtext={`Svc ₹${(effectiveSummary?.totalServiceCommission ?? 0).toLocaleString('en-IN')} · Retail ₹${(effectiveSummary?.totalProductCommission ?? 0).toLocaleString('en-IN')}`}
          tooltip={`Attributed sales: ₹${(effectiveSummary?.totalGrossSales ?? 0).toLocaleString('en-IN')} · Commission ratio: ${payrollPulse.commRatioPct}% · Service: ₹${(effectiveSummary?.totalServiceCommission ?? 0).toLocaleString('en-IN')} · Retail: ₹${(effectiveSummary?.totalProductCommission ?? 0).toLocaleString('en-IN')}`}
          microVisual={<MicroGradientRing pct={payrollPulse.commRatioPct} tone="teal" />}
        />
        <SalonKpiCard
          label="OT, Bonus & LOP Variance"
          value={`+₹${(payrollPulse.totalOvertimePay + payrollPulse.totalBonus).toLocaleString('en-IN')}`}
          tone={payrollPulse.totalOvertimePay > 0 ? 'amber' : 'teal'}
          badge={`-₹${payrollPulse.totalLopAndAdvance.toLocaleString('en-IN')} LOP/Adv`}
          subtext={`OT ₹${payrollPulse.totalOvertimePay.toLocaleString('en-IN')} · Bonus ₹${payrollPulse.totalBonus.toLocaleString('en-IN')}`}
          tooltip={`Overtime pay: ₹${payrollPulse.totalOvertimePay.toLocaleString('en-IN')} · Bonuses: ₹${payrollPulse.totalBonus.toLocaleString('en-IN')} · LOP & salary advances recovered: ₹${payrollPulse.totalLopAndAdvance.toLocaleString('en-IN')}`}
          microVisual={
            <MicroCapsuleBars
              values={[
                payrollPulse.totalOvertimePay,
                payrollPulse.totalBonus,
                payrollPulse.totalLopAndAdvance,
              ]}
              labels={['Overtime', 'Bonus', 'LOP/Adv']}
              tone="teal"
            />
          }
        />
        <SalonKpiCard
          label={`Statutory Burden (${(effectiveSummary?.totalFixedBase ?? 0) > 0 ? Math.round(((effectiveSummary?.totalBasicWage ?? 0) / Math.max(effectiveSummary?.totalFixedBase ?? 1, 1)) * 100) : 0}% Basic)`}
          value={`₹${(effectiveSummary?.totalDeductions ?? 0).toLocaleString('en-IN')}`}
          tone="blue"
          badge={`+₹${payrollPulse.employerBurden.toLocaleString('en-IN')} emp`}
          subtext={`Base ₹${(effectiveSummary?.totalFixedBase ?? 0).toLocaleString('en-IN')} · EPF · ESIC · PT · TDS`}
          tooltip={`Employee deductions (EPF/ESIC/PT/TDS/LOP): ₹${(effectiveSummary?.totalDeductions ?? 0).toLocaleString('en-IN')} · Employer EPF+ESIC contribution: ₹${payrollPulse.employerBurden.toLocaleString('en-IN')} · Statutory ${(effectiveSummary?.totalFixedBase ?? 0) > 0 ? Math.round(((effectiveSummary?.totalBasicWage ?? 0) / Math.max(effectiveSummary?.totalFixedBase ?? 1, 1)) * 100) : 0}% Basic: ₹${(effectiveSummary?.totalBasicWage ?? 0).toLocaleString('en-IN')}`}
          microVisual={<MicroStepDots filled={5} tone="blue" />}
        />
      </SalonKpiStrip>

      <MotionConfig reducedMotion="user">
        <div className="relative flex items-start lg:items-stretch lg:flex-1 lg:min-h-0 lg:overflow-y-clip lg:overflow-x-visible w-full min-w-0">
          {/* Left Adaptive Filter Rail (Tahoe Month/Year picker — ZERO native input type="month") */}
          <SalonAdaptiveFilterDrawer
            mode={filterController.mode}
            isDockedOpen={filterController.isDockedOpen}
            isOverlayOpen={filterController.isOverlayOpen}
            onCloseOverlay={filterController.closeOverlay}
            ariaLabel="Payroll Filters"
          >
            <div className="flex flex-col h-full min-h-0 overflow-hidden">
              <div className="p-3 pb-2 shrink-0 flex items-center justify-between gap-2">
                <h3 className="text-[13.5px] font-semibold text-slate-900 dark:text-white">
                  Filters
                </h3>
                <div className="flex items-center gap-1 shrink-0">
                  {(activeFilterCount > 0 || searchQuery.trim() !== '') && (
                    <button
                      type="button"
                      onClick={handleResetPayrollFilters}
                      className="text-[11px] font-medium text-teal-700 dark:text-teal-400 hover:underline px-1.5 py-0.5 rounded-lg cursor-pointer"
                    >
                      Reset
                    </button>
                  )}
                  {filterController.mode !== 'overlay' && (
                    <button
                      type="button"
                      onClick={handleCloseDrawer}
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
                  layoutId="salon-payroll-atlas"
                  domainLabel="Status"
                  isVisible={viewMode === 'atlas'}
                />

                <SalonFilterDisclosureSection
                  title="Payroll Month"
                  summary={formatPayrollMonthLabel(selectedMonth)}
                  isOpen={openSections.period}
                  onToggle={() => setOpenSections((p) => ({ ...p, period: !p.period }))}
                >
                  <div className="space-y-2">
                    <button
                      type="button"
                      onClick={() => setSelectedMonth('all')}
                      className={`w-full h-7 rounded-lg text-[11px] font-semibold transition cursor-pointer ${
                        selectedMonth === 'all'
                          ? 'bg-teal-700 text-white dark:bg-teal-600 shadow-2xs'
                          : 'bg-white/60 dark:bg-white/[0.05] text-slate-700 dark:text-slate-300 hover:bg-white dark:hover:bg-white/[0.08]'
                      }`}
                    >
                      All Months
                    </button>
                    <div className="flex items-center justify-between gap-1 h-7 px-1 rounded-lg bg-white/70 dark:bg-white/[0.06] border border-slate-200/75 dark:border-white/10">
                      <button
                        type="button"
                        onClick={() => setPickerYear((y) => Math.max(2000, y - 1))}
                        aria-label="Previous year"
                        data-tahoe-tooltip="Previous year"
                        className="h-5 w-6 rounded-md flex items-center justify-center text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-100 hover:bg-white/80 dark:hover:bg-white/[0.08] cursor-pointer transition-colors"
                      >
                        <ChevronLeft className="w-3.5 h-3.5" />
                      </button>
                      <span className="text-[11.5px] font-semibold tabular-nums text-slate-800 dark:text-slate-100 select-none">
                        {pickerYear}
                      </span>
                      <button
                        type="button"
                        disabled={pickerYear >= maxYear}
                        onClick={() => setPickerYear((y) => Math.min(maxYear, y + 1))}
                        aria-label="Next year"
                        data-tahoe-tooltip="Next year"
                        className="h-5 w-6 rounded-md flex items-center justify-center text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-100 hover:bg-white/80 dark:hover:bg-white/[0.08] cursor-pointer transition-colors disabled:opacity-35 disabled:cursor-not-allowed disabled:hover:bg-transparent disabled:hover:text-slate-500"
                      >
                        <ChevronRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <div className="grid grid-cols-4 gap-1">
                      {MONTH_SHORT_LABELS.map((lbl, idx) => {
                        const mm = String(idx + 1).padStart(2, '0');
                        const val = `${pickerYear}-${mm}`;
                        const active = selectedMonth === val;
                        const isFutureMonth =
                          pickerYear > maxYear || (pickerYear === maxYear && idx > maxMonthIndex);
                        return (
                          <button
                            key={val}
                            type="button"
                            disabled={isFutureMonth}
                            onClick={() => {
                              if (!isFutureMonth) setSelectedMonth(val);
                            }}
                            className={`h-7 rounded-lg text-[11px] font-semibold transition ${
                              isFutureMonth
                                ? 'bg-white/30 dark:bg-white/[0.02] text-slate-400/60 dark:text-slate-600 cursor-not-allowed opacity-55'
                                : active
                                ? 'bg-teal-700 text-white dark:bg-teal-600 shadow-2xs cursor-pointer'
                                : 'bg-white/60 dark:bg-white/[0.05] text-slate-700 dark:text-slate-300 hover:bg-white dark:hover:bg-white/[0.08] cursor-pointer'
                            }`}
                          >
                            {lbl}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </SalonFilterDisclosureSection>

                <SalonFilterDisclosureSection
                  title="Staff Member"
                  summary={selectedStaffFilter?.staffName}
                  isOpen={openSections.staff}
                  onToggle={() => setOpenSections((p) => ({ ...p, staff: !p.staff }))}
                >
                  <div className="space-y-0.5 max-h-48 overflow-y-auto overscroll-contain scrollbar-none">
                    <button
                      type="button"
                      onClick={() => setSelectedStaffFilter(null)}
                      className={`w-full min-h-[30px] px-2.5 py-1.5 rounded-xl flex items-center justify-between text-left text-[12px] transition cursor-pointer ${
                        selectedStaffFilter === null
                          ? 'bg-white/88 dark:bg-white/[0.11] text-[#0f766e] dark:text-teal-300 font-semibold shadow-2xs'
                          : 'text-slate-700 dark:text-slate-300 hover:bg-white/55'
                      }`}
                    >
                      <span>All Staff</span>
                      <span className="text-[11px] tabular-nums opacity-70">{records.length}</span>
                    </button>
                    {staffOptions.map((st) => {
                      const isSel =
                        selectedStaffFilter !== null &&
                        ((st.staffId &&
                          selectedStaffFilter.staffId &&
                          String(st.staffId) === String(selectedStaffFilter.staffId)) ||
                          st.staffName.toLowerCase() ===
                            selectedStaffFilter.staffName.trim().toLowerCase());
                      return (
                        <button
                          key={st.staffId || st.staffName}
                          type="button"
                          onClick={() =>
                            setSelectedStaffFilter({
                              staffId: st.staffId,
                              staffName: st.staffName,
                            })
                          }
                          className={`w-full min-h-[30px] px-2.5 py-1.5 rounded-xl flex items-center justify-between gap-2 text-left text-[12px] transition cursor-pointer ${
                            isSel
                              ? 'bg-white/88 dark:bg-white/[0.11] text-[#0f766e] dark:text-teal-300 font-semibold shadow-2xs'
                              : 'text-slate-700 dark:text-slate-300 hover:bg-white/55'
                          }`}
                        >
                          <span className="whitespace-normal break-words leading-snug">
                            {st.staffName}
                          </span>
                          <span className="text-[11px] tabular-nums opacity-70 shrink-0">
                            {st.count}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </SalonFilterDisclosureSection>

                <SalonFilterDisclosureSection
                  title="Settlement Status"
                  summary={statusFilter !== 'all' ? statusFilter : undefined}
                  isOpen={openSections.status}
                  onToggle={() => setOpenSections((p) => ({ ...p, status: !p.status }))}
                >
                  <div className="space-y-0.5">
                    {(
                      [
                        { id: 'all', label: 'All Payslips', count: staffScopedRecords.length },
                        { id: 'draft', label: 'Draft Calculation', count: effectiveSummary?.draftCount ?? 0 },
                        { id: 'approved', label: 'Approved Ready', count: effectiveSummary?.approvedCount ?? 0 },
                        { id: 'paid', label: 'Paid / Disbursed', count: effectiveSummary?.paidCount ?? 0 },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setStatusFilter(opt.id)}
                        className={`w-full min-h-[30px] px-2.5 py-1.5 rounded-xl flex items-center justify-between text-left text-[12px] transition cursor-pointer ${
                          statusFilter === opt.id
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

                <SalonFilterDisclosureSection
                  title="Role & Department"
                  summary={selectedRole !== 'All' ? selectedRole : undefined}
                  isOpen={openSections.role}
                  onToggle={() => setOpenSections((p) => ({ ...p, role: !p.role }))}
                >
                  <div className="space-y-0.5">
                    {Object.entries(roleCounts).map(([role, count]) => (
                      <button
                        key={role}
                        type="button"
                        onClick={() => setSelectedRole(role)}
                        className={`w-full min-h-[28px] px-2.5 py-1 rounded-xl flex items-center justify-between gap-2 text-left text-[12px] cursor-pointer ${
                          selectedRole === role
                            ? 'bg-white/88 dark:bg-white/[0.11] text-[#0f766e] dark:text-teal-300 font-semibold shadow-2xs'
                            : 'text-slate-700 dark:text-slate-300 hover:bg-white/55 dark:hover:bg-white/[0.06]'
                        }`}
                      >
                        <span className="whitespace-normal break-words leading-snug">
                          {role === 'All' ? 'All Roles' : role}
                        </span>
                        <span className="text-[11px] tabular-nums opacity-70 shrink-0">{count}</span>
                      </button>
                    ))}
                  </div>
                </SalonFilterDisclosureSection>

                <SalonFilterDisclosureSection
                  title="Employment Type"
                  summary={employmentFilter !== 'all' ? employmentFilter : undefined}
                  isOpen={openSections.empType}
                  onToggle={() => setOpenSections((p) => ({ ...p, empType: !p.empType }))}
                >
                  <div className="grid grid-cols-2 gap-1">
                    {(['all', 'Full-Time', 'Part-Time', 'Consultant'] as const).map((et) => (
                      <button
                        key={et}
                        type="button"
                        onClick={() => setEmploymentFilter(et)}
                        className={`h-7 px-2 rounded-lg text-[11px] font-semibold cursor-pointer ${
                          employmentFilter === et
                            ? 'bg-white/90 dark:bg-white/[0.14] text-[#0f766e] dark:text-teal-300 shadow-2xs'
                            : 'text-slate-600 dark:text-slate-400 hover:bg-white/55 dark:hover:bg-white/[0.06]'
                        }`}
                      >
                        {et === 'all' ? 'All Types' : et}
                      </button>
                    ))}
                  </div>
                </SalonFilterDisclosureSection>

                <SalonFilterSortSection
                  isOpen={openSections.sort}
                  onToggle={() => setOpenSections((p) => ({ ...p, sort: !p.sort }))}
                  activeValue={payrollSort.field}
                  activeDirection={payrollSort.direction}
                  defaultValue="name"
                  onSelect={(field) =>
                    setPayrollSort((prev) =>
                      toggleSalonSortState(
                        prev,
                        field,
                        field === 'net' || field === 'fixed' || field === 'commission' || field === 'month' ? 'desc' : 'asc'
                      )
                    )
                  }
                  options={[
                    { value: 'name', label: 'Stylist Name' },
                    { value: 'month', label: 'Payroll Month' },
                    { value: 'net', label: 'Net Payable' },
                    { value: 'fixed', label: 'Fixed Salary' },
                    { value: 'commission', label: 'Total Commission' },
                    { value: 'status', label: 'Payout Status' },
                  ]}
                />
              </div>
            </div>
          </SalonAdaptiveFilterDrawer>

          {/* Center Payroll Workspace */}
          <div className="flex-1 min-w-0 space-y-3 lg:space-y-0 lg:flex lg:flex-col lg:min-h-0 lg:overflow-y-clip lg:overflow-x-visible lg:gap-3 @container">
            <SalonToolbarBar className="shrink-0">
              <div className="flex items-center gap-2 min-w-0 flex-1">
                {!filterController.isInlineDocked && (
                  <SalonFiltersToggleButton
                    isOpen={filterController.isFilterVisible}
                    onClick={filterController.toggleFilters}
                    activeCount={activeFilterCount}
                    compact={filterController.isToolbarCompact}
                  />
                )}

                {filterController.showToolbarSearch && (
                  <SalonToolbarSearch
                    value={searchQuery}
                    onChange={setSearchQuery}
                    placeholder="Search staff, PAN, bank, UPI"
                    enableSlashShortcut={false}
                    compact={filterController.isSearchCompact}
                    className="flex-1 min-w-0 max-w-[320px]"
                  />
                )}
                <SalonDrilldownFilterPill
                  label={activeDrilldownLabel}
                  onClear={handleResetPayrollFilters}
                />
              </div>

              <div className="flex items-center gap-1.5 shrink-0 ml-auto">
                <SalonListPagination
                  totalItems={filteredRecords.length}
                  currentPage={safePayrollPage}
                  pageSize={dynamicPageSize}
                  onPageChange={setCurrentPage}
                  onOpenAtlas={() => setViewMode('atlas')}
                />
                <SalonToolbarOverflowMenu
                  items={[
                    {
                      id: 'export-payroll-csv',
                      label: 'Export Indian Payroll CSV',
                      title: 'Export Indian Payroll CSV',
                      icon: <Download className="w-4 h-4 shrink-0 text-teal-600 dark:text-teal-400" />,
                      onClick: handleExportCsv,
                    },
                    {
                      id: 'refresh-payroll',
                      label: 'Recalculate Live Commissions',
                      title: 'Recalculate Live Commissions',
                      icon: (
                        <RefreshCw
                          className={`w-4 h-4 shrink-0 ${isLoading ? 'animate-spin text-teal-700' : ''}`}
                        />
                      ),
                      onClick: () => fetchPayroll(selectedMonth),
                    },
                  ]}
                  viewToggle={{
                    layoutId: 'salon-payroll-view-mode',
                    ariaLabel: 'Payroll view mode',
                    value: viewMode,
                    onChange: (next) => setViewMode(next as SalonViewMode),
                    options: appendAtlasViewOption([
                      { value: 'table', label: 'Table View', icon: <List className="w-3.5 h-3.5 shrink-0" /> },
                      { value: 'grid', label: 'Grid View', icon: <LayoutGrid className="w-3.5 h-3.5 shrink-0" /> },
                    ]),
                  }}
                />
                {(effectiveSummary?.draftCount ?? 0) > 0 && (
                  <RoleGuard allowed={['TENANT_ADMIN', 'SUPER_ADMIN']}>
                    <SalonToolbarPrimaryButton
                      icon={<Check className="w-3.5 h-3.5" />}
                      label={`Approve Drafts (${effectiveSummary?.draftCount})`}
                      mobileLabel="Approve"
                      compact={filterController.isToolbarCompact || isRightInspectorOpen}
                      onClick={handleApproveAllDrafts}
                      disabled={isBusy}
                    />
                  </RoleGuard>
                )}
              </div>
            </SalonToolbarBar>

            {/* Payroll Table or Grid (Unified Persistent Container Ref) */}
            <div ref={payrollCanvasRef} data-salon-scroll-canvas="true" className="lg:flex-1 lg:min-h-0 lg:flex lg:flex-col lg:overflow-y-clip lg:overflow-x-visible @container">
            {isLoading ? (
              <div className="p-12 text-center text-xs text-slate-400">
                <span className="salon-active-shimmer">Reconciling attendance, commissions &amp; taxes</span>
              </div>
            ) : filteredRecords.length === 0 ? (
              <SalonEmptyState
                icon={<Wallet className="w-5 h-5" />}
                title={
                  records.length === 0
                    ? `No payroll slips for ${formatPayrollMonthLabel(selectedMonth)}`
                    : 'No matching payroll slips found'
                }
                hint={
                  records.length === 0
                    ? 'Add active staff members and settle invoices to compute monthly base salaries, commissions, and statutory deductions'
                    : 'Adjust your search query or payroll status filter to view matching staff slips'
                }
                actionLabel={records.length === 0 ? 'Recalculate Live Commissions' : undefined}
                actionIcon={records.length === 0 ? <RefreshCw className="w-3.5 h-3.5 shrink-0" /> : undefined}
                onAction={records.length === 0 ? () => fetchPayroll(selectedMonth) : undefined}
                secondaryLabel={records.length > 0 ? 'Clear Filters' : undefined}
                onSecondaryAction={
                  records.length > 0
                    ? () => {
                        setStatusFilter('all');
                        setSearchQuery('');
                      }
                    : undefined
                }
              />
            ) : viewMode === 'atlas' ? (
              <div className="salon-grid-shadow-canvas lg:flex-1 lg:min-h-0 lg:overflow-y-auto overscroll-contain scrollbar-none pb-2 @container">
                <SalonSemanticAtlas
                  layoutId="salon-payroll-atlas"
                  domainLabel="Status"
                  gridPageSize={dynamicPageSize}
                  items={filteredRecords.map((rec, index) => {
                    const statusMeta = getPayrollStatusBadge(rec.status);
                    return {
                      id: rec._id,
                      index,
                      title: rec.staffName,
                      subtitle: [
                        selectedMonth === 'all' ? formatPayrollMonthLabel(rec.month) : null,
                        rec.role,
                        rec.bankDetails?.bankName || 'UPI',
                      ]
                        .filter(Boolean)
                        .join(' · '),
                      metric: `₹${Math.round(rec.netPayable || 0).toLocaleString('en-IN')}`,
                      statusLabel: statusMeta.label,
                      statusBadgeClass: statusMeta.cls,
                      secondaryBadge: `${rec.serviceCount || 0} ${
                        (rec.serviceCount || 0) === 1 ? 'service' : 'services'
                      }`,
                      statusTone:
                        rec.status === 'paid'
                          ? 'teal'
                          : rec.status === 'approved'
                          ? 'amber'
                          : 'neutral',
                      domainGroup: statusMeta.label,
                      isSelected: selectedRecord?._id === rec._id,
                    };
                  })}
                  onSelectItem={(item, targetPage) => {
                    const target = filteredRecords[item.index];
                    setCurrentPage(targetPage);
                    setViewMode('grid');
                    triggerPayrollPulse(item.id);
                    if (target) handleOpenInspector(target);
                  }}
                  onFocusGroup={(groupKey) => {
                    const normalized = groupKey.toLowerCase();
                    if (normalized === 'draft' || normalized === 'approved' || normalized === 'paid') {
                      setStatusFilter(normalized);
                      setCurrentPage(1);
                    }
                    setViewMode('grid');
                  }}
                  onExitAtlas={() => setViewMode('grid')}
                />
              </div>
            ) : viewMode === 'table' ? (
              <div className="@container lg:flex-1 lg:min-h-0 flex flex-col">
                <SalonMobileListContainer>
                  {pagedItems.map((rec) => {
                    const totalComm = rec.serviceCommissionEarned + rec.productCommissionEarned;
                    const statusMeta = getPayrollStatusBadge(rec.status);
                    const isSel = selectedRecord?._id === rec._id;
                    return (
                      <SalonMobileListRow
                        key={`mob_list_pay_${rec._id}`}
                        isSelected={isSel}
                        onClick={() => handleOpenInspector(rec)}
                        title={rec.staffName}
                        subtitle={`${selectedMonth === 'all' ? `${formatPayrollMonthLabel(rec.month)} · ` : ''}${rec.role} · +₹${totalComm.toLocaleString('en-IN')} comm`}
                        trailingMetric={`₹${rec.netPayable.toLocaleString('en-IN')}`}
                        statusPill={<span className={statusMeta.cls}>{statusMeta.label}</span>}
                        actions={[
                          {
                            id: 'inspect',
                            label: 'Inspect Payout',
                            icon: <Eye className="w-3.5 h-3.5" />,
                            onClick: () => handleOpenInspector(rec),
                          },
                          {
                            id: 'payslip',
                            label: 'Print Payslip',
                            icon: <Printer className="w-3.5 h-3.5" />,
                            tone: 'primary',
                            onClick: () => handlePrintPayslip(rec),
                          },
                        ]}
                      />
                    );
                  })}
                </SalonMobileListContainer>
                <div className={`hidden md:grid ${SALON_MOBILE_CARD_GRID_CLASS} salon-grid-shadow-canvas md:pb-2`}>
                  {pagedItems.map((rec) => {
                    const totalComm = rec.serviceCommissionEarned + rec.productCommissionEarned;
                    const statusMeta = getPayrollStatusBadge(rec.status);
                    const isSel = selectedRecord?._id === rec._id;
                    return (
                      <div
                        key={`mob-${rec._id}`}
                        data-salon-selected={isSel ? 'true' : undefined}
                        onClick={() => handleOpenInspector(rec)}
                        className={`p-2.5 rounded-xl salon-tahoe-grid-card flex flex-col justify-between gap-1.5 cursor-pointer ${
                          isSel ? 'salon-card-selected' : ''
                        } ${highlightedPayrollId === rec._id ? 'salon-atlas-target-ring' : ''}`}
                      >
                        <div className="space-y-1.5">
                          <div className="flex items-start justify-between gap-1.5">
                            <div className="min-w-0">
                              <div className="text-xs font-bold text-slate-900 dark:text-white whitespace-normal break-words leading-snug">
                                {rec.staffName}
                              </div>
                              <div className="text-[10.5px] text-slate-500 dark:text-slate-400 whitespace-normal break-words leading-snug">
                                {selectedMonth === 'all' ? `${formatPayrollMonthLabel(rec.month)} · ` : ''}
                                {rec.role} · {rec.bankDetails?.bankName || 'UPI'}
                              </div>
                            </div>
                            <div className="text-right shrink-0 space-y-0.5">
                              <div className="text-xs font-bold text-slate-900 dark:text-zinc-100 tabular-nums">
                                ₹{rec.netPayable.toLocaleString('en-IN')}
                              </div>
                              <span className={statusMeta.cls}>
                                {statusMeta.label}
                              </span>
                            </div>
                          </div>
                          <div className="grid grid-cols-2 gap-1 text-[10.5px] tabular-nums pt-1.5 border-t border-slate-100/90 dark:border-white/[0.06]">
                            <div>
                              <span className="text-slate-500">Fixed:</span>{' '}
                              <span className="font-semibold text-slate-800 dark:text-zinc-200">
                                ₹{rec.salaryBase.toLocaleString('en-IN')}
                              </span>
                            </div>
                            <div>
                              <span className="text-slate-500">Comm:</span>{' '}
                              <span className="font-semibold text-teal-700 dark:text-teal-300">
                                +₹{totalComm.toLocaleString('en-IN')}
                              </span>
                            </div>
                            <div>
                              <span className="text-slate-500">Ded:</span>{' '}
                              <span className="font-semibold text-slate-700 dark:text-zinc-300">
                                -₹{rec.totalDeductions.toLocaleString('en-IN')}
                              </span>
                            </div>
                            <div>
                              <span className="text-slate-500">Att:</span>{' '}
                              <span className="font-medium text-slate-700 dark:text-zinc-300">
                                {rec.presentDays + rec.lateDays}d · {rec.lopDays} LOP
                              </span>
                            </div>
                          </div>
                        </div>
                        <div
                          className="flex items-center justify-between gap-1.5 pt-1 border-t border-slate-100 dark:border-white/[0.07]"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <span className="text-[10.5px] text-slate-500 dark:text-slate-400 tabular-nums">
                            {rec.paymentMode}
                          </span>
                          <button
                            type="button"
                            onClick={() => handlePrintPayslip(rec)}
                            className="tahoe-touch-target relative min-h-[34px] px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-teal-700 text-white inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Printer className="w-3 h-3" />
                            <span>Payslip</span>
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
                            label="Stylist & Payout Account"
                            direction={payrollSort.field === 'name' ? payrollSort.direction : null}
                            onClick={() => setPayrollSort((prev) => toggleSalonSortState(prev, 'name', 'asc'))}
                          />
                        </th>
                        <th className="hidden @[760px]:table-cell px-2.5 py-2.5 text-center align-middle whitespace-nowrap">
                          <SalonSortableHeader
                            label="Fixed (Basic + HRA)"
                            direction={payrollSort.field === 'fixed' ? payrollSort.direction : null}
                            onClick={() => setPayrollSort((prev) => toggleSalonSortState(prev, 'fixed', 'desc'))}
                          />
                        </th>
                        <th className="hidden @[640px]:table-cell px-2.5 py-2.5 text-center align-middle whitespace-nowrap">
                          <SalonSortableHeader
                            label="Service & Retail Comm."
                            direction={payrollSort.field === 'commission' ? payrollSort.direction : null}
                            onClick={() => setPayrollSort((prev) => toggleSalonSortState(prev, 'commission', 'desc'))}
                          />
                        </th>
                        <th className="hidden @[1040px]:table-cell px-2.5 py-2.5 text-center align-middle whitespace-nowrap">Attendance &amp; OT</th>
                        <th className="hidden @[880px]:table-cell px-2.5 py-2.5 text-center align-middle whitespace-nowrap">Statutory &amp; LOP</th>
                        <th className="px-2.5 py-2.5 text-center align-middle whitespace-nowrap">
                          <SalonSortableHeader
                            label="Net Payable"
                            direction={payrollSort.field === 'net' ? payrollSort.direction : null}
                            onClick={() => setPayrollSort((prev) => toggleSalonSortState(prev, 'net', 'desc'))}
                          />
                        </th>
                        <th className="px-2.5 py-2.5 text-center align-middle whitespace-nowrap">
                          <SalonSortableHeader
                            label="Status"
                            direction={payrollSort.field === 'status' ? payrollSort.direction : null}
                            onClick={() => setPayrollSort((prev) => toggleSalonSortState(prev, 'status', 'asc'))}
                          />
                        </th>
                        <th className="px-3 py-2.5 text-center align-middle whitespace-nowrap">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-white/[0.06] text-slate-700 dark:text-slate-300">
                      {pagedItems.map((rec) => {
                        const totalComm = rec.serviceCommissionEarned + rec.productCommissionEarned;
                        const statusMeta = getPayrollStatusBadge(rec.status);
                        const isSel = selectedRecord?._id === rec._id;
                        return (
                          <tr
                            key={rec._id}
                            data-salon-selected={isSel ? 'true' : undefined}
                            onClick={() => handleOpenInspector(rec)}
                            className={`cursor-pointer ${isSel ? 'salon-row-selected' : ''}`}
                          >
                            <td className="px-3 py-2.5 text-left align-middle">
                              <div className="font-bold text-slate-900 dark:text-white whitespace-normal break-words leading-snug">
                                {rec.staffName}
                              </div>
                              <div className="text-[11px] text-slate-500 dark:text-slate-400 whitespace-normal break-words leading-snug">
                                {rec.role}
                              </div>
                              <div className="text-[10.5px] text-slate-400 tabular-nums mt-0.5">
                                {selectedMonth === 'all' ? `${formatPayrollMonthLabel(rec.month)} · ` : ''}
                                {rec.bankDetails?.bankName || 'UPI'} · {rec.panNumber || rec.employeeCode}
                              </div>
                              <div className="text-[10.5px] text-slate-500 tabular-nums leading-snug mt-0.5 @[760px]:hidden">
                                <span className="font-semibold text-slate-600 dark:text-slate-300">
                                  Fixed ({rec.salaryBase > 0 ? Math.round((rec.basicWage / rec.salaryBase) * 100) : 0}% Basic):
                                </span>{' '}
                                ₹{rec.salaryBase.toLocaleString('en-IN')}
                              </div>
                              <div className="text-[10.5px] text-slate-600 dark:text-zinc-400 tabular-nums leading-snug mt-0.5 @[640px]:hidden">
                                <span className="font-semibold text-slate-600 dark:text-zinc-300">Commissions:</span> ₹{totalComm.toLocaleString('en-IN')} ({rec.serviceCount} Svc · {rec.productCount} Retail)
                              </div>
                              <div className="text-[10.5px] text-slate-500 tabular-nums leading-snug mt-0.5 @[880px]:hidden">
                                <span className="font-semibold text-slate-600 dark:text-zinc-300">Statutory &amp; LOP:</span> -₹{rec.totalDeductions.toLocaleString('en-IN')}
                              </div>
                              <div className="text-[10.5px] text-slate-500 tabular-nums leading-snug mt-0.5 @[1040px]:hidden">
                                <span className="font-semibold text-slate-600 dark:text-zinc-300">Attendance &amp; OT:</span> {rec.presentDays + rec.lateDays}d Present · {rec.lopDays} LOP · {rec.overtimeHours}h OT
                              </div>
                            </td>
                            <td className="hidden @[760px]:table-cell px-2.5 py-2.5 text-center align-middle tabular-nums">
                              <div className="font-semibold text-slate-900 dark:text-zinc-200">
                                ₹{rec.salaryBase.toLocaleString('en-IN')}
                              </div>
                              <div className="text-[10.5px] text-slate-500">
                                Basic ₹{rec.basicWage.toLocaleString('en-IN')} · HRA ₹{rec.hraAllowance.toLocaleString('en-IN')}
                              </div>
                            </td>
                            <td className="hidden @[640px]:table-cell px-2.5 py-2.5 text-center align-middle tabular-nums">
                              <div className="font-semibold text-slate-900 dark:text-zinc-200">
                                +₹{totalComm.toLocaleString('en-IN')}
                              </div>
                              <div className="text-[10.5px] text-slate-500">
                                Svc ₹{rec.serviceCommissionEarned.toLocaleString('en-IN')} · Retail ₹{rec.productCommissionEarned.toLocaleString('en-IN')}
                              </div>
                            </td>
                            <td className="hidden @[1040px]:table-cell px-2.5 py-2.5 text-center align-middle tabular-nums">
                              <div className="font-semibold text-slate-800 dark:text-zinc-200">
                                {rec.presentDays + rec.lateDays}d Present · {rec.lopDays} LOP
                              </div>
                              <div className="text-[10.5px] text-slate-500">
                                {rec.overtimeHours > 0 ? `+${rec.overtimeHours}h OT (₹${rec.overtimePay})` : `${rec.totalWorkedHours}h logged`}
                              </div>
                            </td>
                            <td className="hidden @[880px]:table-cell px-2.5 py-2.5 text-center align-middle tabular-nums">
                              <div className="font-semibold text-slate-700 dark:text-zinc-300">
                                -₹{rec.totalDeductions.toLocaleString('en-IN')}
                              </div>
                              <div className="text-[10.5px] text-slate-500">
                                PT ₹{rec.professionalTax} · PF ₹{rec.epfEmployee}{rec.tdsAmount > 0 ? ` · TDS ₹${rec.tdsAmount}` : ''}
                              </div>
                            </td>
                            <td className="px-2.5 py-2.5 text-center align-middle tabular-nums font-bold text-slate-900 dark:text-zinc-100">
                              ₹{rec.netPayable.toLocaleString('en-IN')}
                            </td>
                            <td className="px-2.5 py-2.5 text-center align-middle">
                              <span className={statusMeta.cls}>
                                {statusMeta.label}
                              </span>
                            </td>
                            <td
                              className="px-3 py-2.5 text-center align-middle whitespace-nowrap"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <div className={SALON_TABLE_ACTION_GROUP_CLASS}>
                                <SalonViewActionButton
                                  isSelected={isSel}
                                  onClick={() => handleOpenInspector(rec)}
                                  label={`View payslip for ${rec.staffName}`}
                                />
                                <button
                                  type="button"
                                  onClick={() => handlePrintPayslip(rec)}
                                  data-tahoe-tooltip="Print Indian Payslip"
                                  aria-label={`Print payslip for ${rec.staffName}`}
                                  className={getSalonTableIconBtnClass('sky')}
                                >
                                  <Printer className="w-3.5 h-3.5" />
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
                <SalonZoomCanvas modeKey="payroll-grid">
                <div className={SALON_STANDARD_GRID_COLS_CLASS}>
                  {pagedItems.map((rec) => {
                    const totalComm = rec.serviceCommissionEarned + rec.productCommissionEarned;
                    const statusMeta = getPayrollStatusBadge(rec.status);
                    const isSel = selectedRecord?._id === rec._id;
                    return (
                      <div
                        key={rec._id}
                        data-salon-selected={isSel ? 'true' : undefined}
                        onClick={() => handleOpenInspector(rec)}
                        className={`h-full rounded-2xl salon-tahoe-grid-card flex flex-col justify-between overflow-hidden cursor-pointer ${
                          isSel ? 'salon-card-selected' : ''
                        } ${highlightedPayrollId === rec._id ? 'salon-atlas-target-ring' : ''}`}
                      >
                        <div>
                          <div className="px-3 py-2 border-b border-slate-200/75 dark:border-white/[0.08] flex items-center justify-between gap-2">
                            <h3 className="text-xs font-bold text-slate-900 dark:text-zinc-100 whitespace-normal break-words leading-snug min-w-0 flex-1">
                              {rec.staffName}
                            </h3>
                            <div className="flex items-center gap-1 shrink-0">
                              <span className={statusMeta.cls}>
                                {statusMeta.label}
                              </span>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handlePrintPayslip(rec);
                                }}
                                data-tahoe-tooltip="Print Payslip"
                                aria-label={`Print payslip for ${rec.staffName}`}
                                className="tahoe-touch-target relative w-6 h-6 rounded-md inline-flex items-center justify-center text-slate-500 hover:text-slate-800 dark:text-zinc-400 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/[0.08] transition-colors cursor-pointer shrink-0"
                              >
                                <Printer className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>

                          <div className="px-3 py-1.5 border-b border-slate-200/75 dark:border-white/[0.08] space-y-0.5 text-[11px] leading-snug">
                            {selectedMonth === 'all' && (
                              <div className="text-slate-800 dark:text-zinc-200 font-medium whitespace-normal break-words tabular-nums">
                                <span className="text-slate-500 dark:text-zinc-400">Month:</span>{' '}
                                {formatPayrollMonthLabel(rec.month)}
                              </div>
                            )}
                            <div className="text-slate-800 dark:text-zinc-200 font-medium whitespace-normal break-words">
                              <span className="text-slate-500 dark:text-zinc-400">Role:</span> {rec.role}
                            </div>
                            <div className="text-slate-800 dark:text-zinc-200 font-medium whitespace-normal break-words tabular-nums">
                              <span className="text-slate-500 dark:text-zinc-400">Bank Name:</span>{' '}
                              {rec.bankDetails?.bankName?.trim() || rec.paymentMode || 'UPI'}
                            </div>
                          </div>
                        </div>

                        <div className="p-2.5 flex-1 flex flex-col">
                          <div className="flex-1 flex flex-col justify-between rounded-xl border border-slate-200/80 dark:border-white/[0.1] bg-slate-50/50 dark:bg-white/[0.025] overflow-hidden tabular-nums">
                            <div className="px-2.5 py-2 space-y-1 text-[11px]">
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-slate-500 dark:text-zinc-400">
                                  Fixed ({rec.salaryBase > 0 ? Math.round((rec.basicWage / rec.salaryBase) * 100) : 0}% Basic)
                                </span>
                                <span className="font-semibold text-slate-800 dark:text-zinc-200">
                                  ₹{rec.salaryBase.toLocaleString('en-IN')}
                                </span>
                              </div>
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-slate-500 dark:text-zinc-400">Svc + Retail Comm</span>
                                <span className="font-semibold text-slate-800 dark:text-zinc-200">
                                  +₹{totalComm.toLocaleString('en-IN')}
                                </span>
                              </div>
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-slate-500 dark:text-zinc-400">Statutory &amp; LOP</span>
                                <span className="font-semibold text-slate-700 dark:text-zinc-300">
                                  -₹{rec.totalDeductions.toLocaleString('en-IN')}
                                </span>
                              </div>
                            </div>

                            <div className="mt-auto px-2.5 py-1.5 border-t border-slate-200/80 dark:border-white/[0.08] bg-white/60 dark:bg-white/[0.02] flex items-center justify-between gap-2 text-xs font-bold text-slate-900 dark:text-white">
                              <span>Net Payable</span>
                              <span>₹{rec.netPayable.toLocaleString('en-IN')}</span>
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
                </SalonZoomCanvas>
              </div>
            )}
            </div>
          </div>

          {/* Right Operational Slate Inspector: Payslip, Adjustments & Disbursement */}
          <SalonSplitInspector
            isOpen={isRightInspectorOpen}
            panelKey={selectedRecord ? `payroll-slip-${selectedRecord._id}` : null}
            onClose={() => setSelectedRecord(null)}
            surface={inspectorTab === 'payslip' ? 'slate' : 'glass'}
            size="wide"
            ariaLabel="Payslip and Disbursement Inspector"
          >
            {selectedRecord && (
              <div className="flex flex-col flex-1 min-h-0 max-h-full overflow-hidden">
                {/* Header */}
                <div className="px-4 pt-3.5 pb-2 flex items-start justify-between gap-2 shrink-0">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <h3 className="text-[15px] font-bold tracking-tight text-slate-900 dark:text-white whitespace-normal break-words leading-snug">
                        {selectedRecord.staffName}
                      </h3>
                      <span className={getPayrollStatusBadge(selectedRecord.status).cls}>
                        {getPayrollStatusBadge(selectedRecord.status).label}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-zinc-400 whitespace-normal break-words leading-snug mt-0.5 tabular-nums">
                      {selectedRecord.employeeCode ? `${selectedRecord.employeeCode} | ` : ''}
                      {selectedRecord.role} | {formatPayrollMonthLabel(selectedRecord.month)}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedRecord(null)}
                    aria-label="Close payslip inspector"
                    className="tahoe-touch-target relative p-1.5 rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-white/70 dark:hover:bg-white/[0.08] transition shrink-0 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                {/* 2-Tab Segmented Pill Bar */}
                <div className="px-4 pb-2.5 shrink-0">
                  <SalonSegmentedControl<'payslip' | 'disburse'>
                    layoutId={`payroll-inspector-tabs-${selectedRecord._id}`}
                    ariaLabel="Payslip inspector tabs"
                    compact={false}
                    shape="rect"
                    equalWidth={true}
                    className="w-full"
                    buttonClassName="text-[11px] min-h-[38px] sm:min-h-0 whitespace-nowrap"
                    value={inspectorTab}
                    onChange={(nextTab) => {
                      setDisburseError(null);
                      setInspectorTab(nextTab);
                    }}
                    options={[
                      { value: 'payslip', label: 'Payslip & Splits' },
                      { value: 'disburse', label: 'Adjust & Disburse' },
                    ]}
                  />
                </div>

                {inspectorTab === 'payslip' ? (
                  <>
                    <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain scrollbar-none px-4 pb-2 space-y-2.5">
                      <SalonInspectorOverviewCard
                        title="Indian Statutory Earnings & Deductions"
                        footerRows={
                          <SalonInspectorKvRow
                            label="Net Take-Home Payable"
                            value={
                              selectedRecord.netPayable > 0 ? (
                                <span className="text-teal-700 dark:text-teal-300 font-semibold">
                                  ₹{selectedRecord.netPayable.toLocaleString('en-IN')}
                                </span>
                              ) : (
                                `₹${selectedRecord.netPayable.toLocaleString('en-IN')}`
                              )
                            }
                            emphasis
                            tabular
                          />
                        }
                      >
                        <SalonInspectorKvRow
                          label="Attendance"
                          value={`${selectedRecord.presentDays + selectedRecord.lateDays}d present | ${selectedRecord.paidLeaveDays}d PL | ${selectedRecord.lopDays}d LOP${selectedRecord.overtimeHours > 0 ? ` | ${selectedRecord.overtimeHours}h OT` : ''}`}
                          tabular
                        />
                        <SalonInspectorKvRow
                          label={`Basic Wage (${selectedRecord.salaryBase > 0 ? Math.round((selectedRecord.basicWage / selectedRecord.salaryBase) * 100) : 0}%)`}
                          value={`₹${selectedRecord.basicWage.toLocaleString('en-IN')}`}
                          tabular
                        />
                        <SalonInspectorKvRow
                          label="HRA + Allowances"
                          value={`₹${(selectedRecord.hraAllowance + selectedRecord.otherAllowance).toLocaleString('en-IN')}`}
                          tabular
                        />
                        <SalonInspectorKvRow
                          label={`Service Comm (${selectedRecord.serviceCommissionRate}% | ${selectedRecord.serviceCount})`}
                          value={
                            selectedRecord.serviceCommissionEarned > 0 ? (
                              <span className="font-semibold text-teal-700 dark:text-teal-400">
                                +₹{selectedRecord.serviceCommissionEarned.toLocaleString('en-IN')}
                              </span>
                            ) : (
                              '₹0'
                            )
                          }
                          tabular
                        />
                        <SalonInspectorKvRow
                          label={`Retail Comm (${selectedRecord.productCommissionRate > 0 ? `${selectedRecord.productCommissionRate}% | ` : ''}${selectedRecord.productCount})`}
                          value={
                            selectedRecord.productCommissionEarned > 0 ? (
                              <span className="font-semibold text-teal-700 dark:text-teal-400">
                                +₹{selectedRecord.productCommissionEarned.toLocaleString('en-IN')}
                              </span>
                            ) : (
                              '₹0'
                            )
                          }
                          tabular
                        />
                        <SalonInspectorKvRow
                          label={`2x OT (${selectedRecord.overtimeHours}h) & Bonus`}
                          value={
                            selectedRecord.overtimePay + selectedRecord.bonus > 0 ? (
                              <span className="font-semibold text-teal-700 dark:text-teal-400">
                                +₹{(selectedRecord.overtimePay + selectedRecord.bonus).toLocaleString('en-IN')}
                              </span>
                            ) : (
                              '₹0'
                            )
                          }
                          tabular
                        />
                        <SalonInspectorKvRow
                          label="PT / EPF / ESIC"
                          value={
                            selectedRecord.professionalTax + selectedRecord.epfEmployee + selectedRecord.esicEmployee > 0 ? (
                              <span className="text-rose-700 dark:text-rose-400 font-medium">
                                -₹{(selectedRecord.professionalTax + selectedRecord.epfEmployee + selectedRecord.esicEmployee).toLocaleString('en-IN')}
                              </span>
                            ) : (
                              '₹0'
                            )
                          }
                          tabular
                        />
                        <SalonInspectorKvRow
                          label={`TDS (${selectedRecord.tdsRate}%) | LOP (${selectedRecord.lopDays}d) | Adv`}
                          value={
                            selectedRecord.tdsAmount + selectedRecord.lopDeduction + selectedRecord.advanceDeduction > 0 ? (
                              <span className="text-rose-700 dark:text-rose-400 font-medium">
                                -₹{(selectedRecord.tdsAmount + selectedRecord.lopDeduction + selectedRecord.advanceDeduction).toLocaleString('en-IN')}
                              </span>
                            ) : (
                              '₹0'
                            )
                          }
                          tabular
                        />
                      </SalonInspectorOverviewCard>

                      <SalonInspectorOverviewCard title="Payout Destination & Audit">
                        <SalonInspectorKvRow
                          label={selectedRecord.bankDetails?.bankName || 'Bank Account'}
                          value={`${selectedRecord.bankDetails?.accountNumber || '—'} (${selectedRecord.bankDetails?.ifscCode || '—'})`}
                          tabular
                        />
                        <SalonInspectorKvRow
                          label="UPI / PAN"
                          value={`${selectedRecord.bankDetails?.upiId || '—'} | ${selectedRecord.panNumber || '—'}`}
                          tabular
                        />
                        <SalonInspectorKvRow
                          label="Payment Mode"
                          value={selectedRecord.paymentMode || 'NEFT/IMPS'}
                        />
                        <SalonInspectorKvRow
                          label="Paid On"
                          value={
                            selectedRecord.paidAt
                              ? new Date(selectedRecord.paidAt).toLocaleDateString('en-IN', {
                                  day: '2-digit',
                                  month: 'short',
                                  year: 'numeric',
                                })
                              : null
                          }
                          tabular
                        />
                        <SalonInspectorKvRow
                          label="Settled UTR / Ref"
                          value={selectedRecord.transactionRef?.trim() || null}
                          tabular
                        />
                        <SalonInspectorKvRow
                          label="Expense Ledger"
                          value={selectedRecord.linkedExpenseId ? 'Synced to Operating Expenses' : 'Pending Settlement'}
                        />
                        <SalonInspectorKvRow
                          label="Disbursement Note"
                          value={selectedRecord.notes?.trim() || null}
                        />
                      </SalonInspectorOverviewCard>

                      <div className="rounded-2xl bg-white/80 dark:bg-white/[0.05] border border-slate-200/80 dark:border-white/10 px-3.5 py-2.5 space-y-1.5">
                        <div className="text-[11.5px] font-semibold text-slate-500 dark:text-zinc-400 pb-1.5 border-b border-slate-200/70 dark:border-white/10 flex items-center justify-between gap-2">
                          <span>Attributed Service &amp; Retail Lines</span>
                          <span className="tabular-nums">
                            {attributedTotalCount} {attributedTotalCount === 1 ? 'item' : 'items'}
                          </span>
                        </div>
                        {attributedLines.length > 0 ? (
                          <>
                            <div className="max-h-36 overflow-y-auto overscroll-contain scrollbar-none space-y-1 text-xs tabular-nums">
                              {pagedAttributedLines.map((it, idx) => (
                                <div
                                  key={`${it.invoiceId}-${safeAttributedPage}-${idx}`}
                                  className="flex items-center justify-between gap-2 py-1 border-b border-slate-200/50 dark:border-white/[0.06] last:border-b-0"
                                >
                                  <div className="min-w-0">
                                    <div className="font-semibold text-slate-800 dark:text-slate-200 whitespace-normal break-words">
                                      {it.itemName}
                                    </div>
                                    <div className="text-[11px] text-slate-500 dark:text-zinc-400">
                                      {it.invoiceId} | {it.itemType === 'product' ? 'Retail' : 'Service'} ({it.rate}%)
                                    </div>
                                  </div>
                                  <div className="text-right shrink-0">
                                    <div className="font-bold text-teal-700 dark:text-teal-400">
                                      +₹{it.commission.toLocaleString('en-IN')}
                                    </div>
                                    <div className="text-[11px] text-slate-500 dark:text-zinc-400">
                                      on ₹{it.amount.toLocaleString('en-IN')}
                                    </div>
                                  </div>
                                </div>
                              ))}
                            </div>
                            {totalAttributedPages > 1 && selectedRecord && (
                              <div className="pt-1.5 border-t border-slate-200/70 dark:border-white/10 flex items-center justify-between gap-2 text-[11px] tabular-nums">
                                <span className="text-slate-500 dark:text-zinc-400">
                                  Page {safeAttributedPage} of {totalAttributedPages}
                                </span>
                                <div className="flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    disabled={safeAttributedPage <= 1}
                                    onClick={() =>
                                      setAttributedPageState({
                                        recordId: selectedRecord._id,
                                        page: Math.max(1, safeAttributedPage - 1),
                                      })
                                    }
                                    className="tahoe-touch-target px-2 py-1 rounded-lg border border-slate-200/80 dark:border-white/10 bg-white/80 dark:bg-white/[0.06] text-slate-700 dark:text-zinc-200 font-semibold inline-flex items-center gap-0.5 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                                  >
                                    <ChevronLeft className="w-3 h-3" />
                                    <span>Previous</span>
                                  </button>
                                  <button
                                    type="button"
                                    disabled={safeAttributedPage >= totalAttributedPages}
                                    onClick={() =>
                                      setAttributedPageState({
                                        recordId: selectedRecord._id,
                                        page: Math.min(totalAttributedPages, safeAttributedPage + 1),
                                      })
                                    }
                                    className="tahoe-touch-target px-2 py-1 rounded-lg border border-slate-200/80 dark:border-white/10 bg-white/80 dark:bg-white/[0.06] text-slate-700 dark:text-zinc-200 font-semibold inline-flex items-center gap-0.5 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                                  >
                                    <span>Next</span>
                                    <ChevronRight className="w-3 h-3" />
                                  </button>
                                </div>
                              </div>
                            )}
                          </>
                        ) : (
                          <p className="text-xs text-slate-500 dark:text-zinc-400 py-1">
                            No completed POS lines or treatments attributed yet this month.
                          </p>
                        )}
                      </div>
                    </div>

                    {/* Seamless Borderless Footer with Evenly Aligned Single-Row Actions */}
                    <div
                      className={`px-4 py-3 pb-3 sm:pb-4 lg:pb-3 grid ${
                        selectedRecord.status === 'draft' || selectedRecord.status === 'paid'
                          ? 'grid-cols-2'
                          : 'grid-cols-1'
                      } gap-2 shrink-0 !bg-transparent !border-t-0`}
                    >
                      {selectedRecord.status === 'draft' && (
                        <RoleGuard allowed={['TENANT_ADMIN', 'SUPER_ADMIN']}>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleSaveAdjustments('approved')}
                            className="tahoe-touch-target w-full min-h-[44px] lg:min-h-[36px] px-3 rounded-xl bg-white/85 hover:bg-white dark:bg-white/[0.08] dark:hover:bg-white/[0.14] border border-slate-200/85 dark:border-white/12 text-xs font-semibold text-slate-800 dark:text-slate-100 inline-flex items-center justify-center gap-1.5 transition cursor-pointer disabled:opacity-55 whitespace-nowrap"
                          >
                            <Check className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400 shrink-0" />
                            <span>Approve</span>
                          </button>
                        </RoleGuard>
                      )}
                      {selectedRecord.status === 'paid' && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleSaveAdjustments('approved')}
                          className="tahoe-touch-target w-full min-h-[44px] lg:min-h-[36px] px-3 rounded-xl bg-white/85 hover:bg-white dark:bg-white/[0.08] dark:hover:bg-white/[0.14] border border-slate-200/85 dark:border-white/12 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center justify-center gap-1.5 transition cursor-pointer disabled:opacity-55 whitespace-nowrap"
                        >
                          <RotateCcw className="w-3.5 h-3.5 shrink-0" />
                          <span>Reopen</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setDisburseError(null);
                          setInspectorTab('disburse');
                        }}
                        className="tahoe-touch-target w-full min-h-[44px] lg:min-h-[36px] px-3 rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-700 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 shadow-2xs transition cursor-pointer whitespace-nowrap"
                      >
                        <Send className="w-3.5 h-3.5 shrink-0" />
                        <span>{selectedRecord.status === 'paid' ? 'View Settlement' : 'Settle & Pay'}</span>
                      </button>
                    </div>
                  </>
                ) : (
                  <SalonPagedForm
                    resetKey={`payroll-disburse-${selectedRecord._id}-${selectedRecord.status}`}
                    blocks={disburseFormBlocks}
                    onSubmit={handleDisbursePayout}
                    onCancel={() => {
                      setDisburseError(null);
                      setInspectorTab('payslip');
                    }}
                    cancelLabel="Back"
                    submitLabel={selectedRecord.status === 'paid' ? 'Update Settlement' : 'Disburse & Log Expense'}
                    submittingLabel="Disbursing..."
                    isSubmitting={isBusy}
                    footerClassName="!bg-transparent !border-t-0"
                    topBanner={
                      selectedRecord.status === 'paid' || disburseError ? (
                        <div className="space-y-1.5">
                          {selectedRecord.status === 'paid' && (
                            <div className="p-2.5 rounded-xl bg-white/85 dark:bg-white/[0.07] border border-amber-300/70 dark:border-amber-500/30 text-[11px] text-amber-900 dark:text-amber-200 flex items-center justify-between gap-2">
                              <span>Payslip settled &amp; locked to Expense ledger.</span>
                              <button
                                type="button"
                                onClick={() => void handleSaveAdjustments('approved')}
                                className="font-bold underline shrink-0 cursor-pointer"
                              >
                                Reopen
                              </button>
                            </div>
                          )}
                          {disburseError && (
                            <div className="p-2.5 rounded-xl bg-rose-50/90 dark:bg-rose-950/35 border border-rose-200 dark:border-rose-500/30 text-[11px] text-rose-700 dark:text-rose-200">
                              {disburseError}
                            </div>
                          )}
                        </div>
                      ) : undefined
                    }
                  />
                )}
              </div>
            )}
          </SalonSplitInspector>
        </div>
      </MotionConfig>
    </div>
  );
};

export default SalonPayrollView;
